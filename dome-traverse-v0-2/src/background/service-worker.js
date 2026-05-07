/**
 * 穹顶穿越 - Background Service Worker
 * 主入口，协调各模块工作
 */

import { PROXY_MODE, STORAGE_KEYS } from '../shared/constants.js';
import { configStore } from './config-store.js';
import { proxyEngine } from './proxy-engine.js';
import { generateId } from '../shared/utils.js';
import { fetchSubscription, parseProxySubscription, parseRuleSubscription, SUB_TYPE } from './subscription.js';
import { parseSubscription } from './clash-parser.js';
import { batchTestProxies, getLatencyLevel } from './speed-test.js';
import { fetchFromAllSources, getSources } from './proxy-scraper.js';

// === 初始化 ===

async function initialize() {
  console.log('[穹顶穿越] Service Worker 启动');
  await configStore.init();
  await proxyEngine.init();
  setupAlarms();
  setupMessageHandlers();
  setupCommandHandlers();
  setupInstallHandler();
}

// === 消息处理 ===

function setupMessageHandlers() {
  chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
    handleMessage(message, sender).then(sendResponse).catch(err => {
      console.error('[穹顶穿越] 消息处理错误:', err);
      sendResponse({ error: err.message });
    });
    return true; // 保持消息通道开放（异步响应）
  });
}

async function handleMessage(message, sender) {
  const { action, payload } = message;

  switch (action) {
    // 代理相关
    case 'get-status':
      return proxyEngine.getStatus();

    case 'set-mode':
      await proxyEngine.setMode(payload.mode);
      return { success: true, mode: payload.mode };

    case 'cycle-mode':
      const newMode = await proxyEngine.cycleMode();
      return { success: true, mode: newMode };

    case 'test-latency':
      return { latency: await proxyEngine.testProxyLatency(payload.proxy) };

    // 代理服务器管理
    case 'get-proxies':
      return configStore.getProxies();

    case 'add-proxy':
      const newProxy = { id: generateId(), ...payload.proxy };
      await configStore.addProxy(newProxy);
      return newProxy;

    case 'remove-proxy':
      await configStore.removeProxy(payload.proxyId);
      return { success: true };

    case 'update-proxy':
      await configStore.updateProxy(payload.proxyId, payload.updates);
      return { success: true };

    case 'set-active-proxy':
      await configStore.set(STORAGE_KEYS.ACTIVE_PROXY, payload.proxyId);
      // 如果当前是代理模式，重新应用
      if (proxyEngine.getMode() !== PROXY_MODE.DIRECT) {
        await proxyEngine.setMode(proxyEngine.getMode(), false);
      }
      return { success: true };

    // 规则管理
    case 'get-rule-groups':
      return configStore.getRuleGroups();

    case 'get-active-rule-group':
      return configStore.getActiveRuleGroup();

    case 'add-rule':
      await configStore.addRule(payload.rule);
      return { success: true };

    case 'remove-rule':
      await configStore.removeRule(payload.index);
      return { success: true };

    case 'set-active-rule-group':
      await configStore.set(STORAGE_KEYS.ACTIVE_RULE_GROUP, payload.groupId);
      return { success: true };

    // 订阅管理
    case 'get-subscriptions':
      return configStore.get(STORAGE_KEYS.SUBSCRIPTIONS) || [];

    case 'add-subscription':
      return await addSubscription(payload);

    case 'refresh-subscription':
      return await refreshSubscription(payload.id);

    case 'remove-subscription':
      return await removeSubscription(payload.id);

    // 配置导入导出
    case 'export-config':
      return configStore.exportAll();

    case 'import-config':
      await configStore.importAll(payload);
      await proxyEngine.init();
      return { success: true };

    // 设置
    case 'get-config':
      return configStore.get(STORAGE_KEYS.CONFIG);

    case 'update-config':
      await configStore.set(STORAGE_KEYS.CONFIG, {
        ...configStore.get(STORAGE_KEYS.CONFIG),
        ...payload
      });
      return { success: true };

    // Clash/V2Ray 订阅导入
    case 'import-clash-subscription':
      return await importClashSubscription(payload.content, payload.name);

    // 批量测速
    case 'batch-test-proxies':
      return await handleBatchTest(payload.proxyIds);

    // 获取延迟等级
    case 'get-latency-level':
      return getLatencyLevel(payload.latency);

    // 代理抓取
    case 'scrape-proxies':
      return await handleScrapeProxies(payload);

    case 'get-scrape-sources':
      return getSources();

    default:
      throw new Error(`未知操作: ${action}`);
  }
}

// === 订阅管理 ===

async function addSubscription({ url, name, type }) {
  const subscription = {
    id: generateId(),
    name: name || url,
    url,
    type: type || SUB_TYPE.PROXY,
    lastUpdate: null,
    autoRefresh: true,
    refreshInterval: 24 // 小时
  };

  const subs = configStore.get(STORAGE_KEYS.SUBSCRIPTIONS) || [];
  subs.push(subscription);
  await configStore.set(STORAGE_KEYS.SUBSCRIPTIONS, subs);

  // 立即拉取
  await refreshSubscription(subscription.id);

  return subscription;
}

async function refreshSubscription(subId) {
  const subs = configStore.get(STORAGE_KEYS.SUBSCRIPTIONS) || [];
  const sub = subs.find(s => s.id === subId);
  if (!sub) throw new Error('订阅不存在');

  try {
    const content = await fetchSubscription(sub.url);

    if (sub.type === SUB_TYPE.PROXY) {
      const proxies = parseProxySubscription(content);
      if (proxies.length > 0) {
        // 合并到现有代理列表（避免重复）
        const existing = configStore.getProxies();
        const existingKeys = new Set(existing.map(p => `${p.host}:${p.port}`));
        const newProxies = proxies.filter(p => !existingKeys.has(`${p.host}:${p.port}`));
        if (newProxies.length > 0) {
          await configStore.set(STORAGE_KEYS.PROXIES, [...existing, ...newProxies]);
        }
      }
    } else if (sub.type === SUB_TYPE.RULE) {
      const rules = parseRuleSubscription(content);
      if (rules.length > 0) {
        // 替换当前规则组的规则
        const groups = [...configStore.getRuleGroups()];
        const group = groups.find(g => g.id === sub.id) || {
          id: sub.id,
          name: sub.name,
          rules: []
        };
        group.rules = rules;
        if (!groups.find(g => g.id === sub.id)) groups.push(group);
        await configStore.set(STORAGE_KEYS.RULES, groups);
      }
    }

    // 更新订阅时间
    const updatedSubs = subs.map(s =>
      s.id === subId ? { ...s, lastUpdate: Date.now() } : s
    );
    await configStore.set(STORAGE_KEYS.SUBSCRIPTIONS, updatedSubs);

    return { success: true, count: content.split('\n').length };
  } catch (err) {
    throw new Error(`订阅刷新失败: ${err.message}`);
  }
}

async function removeSubscription(subId) {
  const subs = configStore.get(STORAGE_KEYS.SUBSCRIPTIONS) || [];
  await configStore.set(STORAGE_KEYS.SUBSCRIPTIONS, subs.filter(s => s.id !== subId));
  return { success: true };
}

// === Clash/V2Ray 导入 ===

async function importClashSubscription(content, name) {
  const parsed = parseSubscription(content);
  let imported = 0;

  if (parsed.proxies.length > 0) {
    const existing = configStore.getProxies();
    const existingKeys = new Set(existing.map(p => `${p.host}:${p.port}`));
    const newProxies = parsed.proxies.filter(p => !existingKeys.has(`${p.host}:${p.port}`));
    if (newProxies.length > 0) {
      await configStore.set(STORAGE_KEYS.PROXIES, [...existing, ...newProxies]);
      imported += newProxies.length;
    }
  }

  if (parsed.rules.length > 0) {
    const groups = [...configStore.getRuleGroups()];
    const groupId = generateId();
    groups.push({
      id: groupId,
      name: name || `导入规则 (${parsed.format})`,
      rules: parsed.rules
    });
    await configStore.set(STORAGE_KEYS.RULES, groups);
  }

  return {
    success: true,
    format: parsed.format,
    proxyCount: parsed.proxies.length,
    ruleCount: parsed.rules.length,
    imported
  };
}

// === 批量测速 ===

async function handleBatchTest(proxyIds) {
  const allProxies = configStore.getProxies();
  const targets = proxyIds
    ? allProxies.filter(p => proxyIds.includes(p.id))
    : allProxies;

  if (targets.length === 0) return { results: {} };

  const results = await batchTestProxies(targets, {
    concurrency: 3,
    onProgress: ({ completed, total, current, result }) => {
      // 广播进度到 popup
      chrome.runtime.sendMessage({
        action: 'speed-test-progress',
        payload: { completed, total, proxyId: current.id, result }
      }).catch(() => {});
    }
  });

  // 转换为普通对象
  const resultsObj = {};
  for (const [id, result] of results) {
    resultsObj[id] = result;
  }

  return { results: resultsObj };
}

// === 代理抓取 ===

async function handleScrapeProxies({ testAfterScrape = false } = {}) {
  // 1. 从所有源抓取
  const { allNodes, results, stats } = await fetchFromAllSources({
    concurrency: 4,
    timeoutMs: 15000,
    onProgress: ({ completed, total, source, count, error }) => {
      chrome.runtime.sendMessage({
        action: 'scrape-progress',
        payload: { completed, total, source, count, error }
      }).catch(() => {});
    }
  });

  // 2. 合并到现有代理列表（去重）
  const existing = configStore.getProxies();
  const existingKeys = new Set(existing.map(p => `${p.host}:${p.port}`));
  const newNodes = allNodes.filter(n => !existingKeys.has(`${n.host}:${n.port}`));

  if (newNodes.length > 0) {
    // 清理内部字段后存储
    const cleanNodes = newNodes.map(n => ({
      id: n.id,
      name: n.name,
      protocol: n.protocol,
      host: n.host,
      port: n.port
    }));
    await configStore.set(STORAGE_KEYS.PROXIES, [...existing, ...cleanNodes]);
  }

  // 3. 可选：抓取后自动测速
  let tested = null;
  if (testAfterScrape && newNodes.length > 0) {
    const testTargets = newNodes.slice(0, 20); // 最多测 20 个
    const testResults = await batchTestProxies(testTargets, { concurrency: 5 });
    tested = [];
    for (const [id, result] of testResults) {
      if (result.reachable) {
        tested.push({ id, latency: result.latency });
      }
    }
    tested.sort((a, b) => a.latency - b.latency);
  }

  return {
    stats,
    newCount: newNodes.length,
    totalCount: existing.length + newNodes.length,
    tested
  };
}

// === 定时任务 ===

function setupAlarms() {
  // 每小时检查订阅更新
  chrome.alarms.create('refresh-subscriptions', { periodInMinutes: 60 });

  chrome.alarms.onAlarm.addListener(async (alarm) => {
    if (alarm.name === 'refresh-subscriptions') {
      await autoRefreshSubscriptions();
    }
  });
}

async function autoRefreshSubscriptions() {
  const subs = configStore.get(STORAGE_KEYS.SUBSCRIPTIONS) || [];
  const now = Date.now();

  for (const sub of subs) {
    if (!sub.autoRefresh) continue;
    const intervalMs = (sub.refreshInterval || 24) * 3600 * 1000;
    if (!sub.lastUpdate || (now - sub.lastUpdate) > intervalMs) {
      try {
        await refreshSubscription(sub.id);
        console.log(`[穹顶穿越] 自动刷新订阅: ${sub.name}`);
      } catch (e) {
        console.warn(`[穹顶穿越] 自动刷新订阅失败: ${sub.name}`, e);
      }
    }
  }
}

// === 快捷键 ===

function setupCommandHandlers() {
  chrome.commands.onCommand.addListener(async (command) => {
    switch (command) {
      case 'toggle-proxy':
        const currentMode = proxyEngine.getMode();
        const nextMode = currentMode === PROXY_MODE.DIRECT ? PROXY_MODE.RULE : PROXY_MODE.DIRECT;
        await proxyEngine.setMode(nextMode);
        showNotification(`代理已${nextMode === PROXY_MODE.DIRECT ? '关闭' : '开启'}`);
        break;

      case 'quick-switch':
        const mode = await proxyEngine.cycleMode();
        showNotification(`切换到: ${mode}`);
        break;
    }
  });
}

// === 安装事件 ===

function setupInstallHandler() {
  chrome.runtime.onInstalled.addListener(async (details) => {
    if (details.reason === 'install') {
      console.log('[穹顶穿越] 首次安装');
      await configStore.init();
      // 打开设置页面
      chrome.tabs.create({ url: 'src/options/index.html' });
    } else if (details.reason === 'update') {
      console.log('[穹顶穿越] 更新完成');
    }
  });
}

// === 通知 ===

function showNotification(message) {
  // 使用 badge 文字临时显示
  chrome.action.setBadgeText({ text: '✓' });
  chrome.action.setBadgeBackgroundColor({ color: '#4CAF50' });
  setTimeout(() => {
    proxyEngine.setMode(proxyEngine.getMode(), false); // 恢复正常 badge
  }, 1500);
}

// === 启动 ===

initialize().catch(err => {
  console.error('[穹顶穿越] 初始化失败:', err);
});
