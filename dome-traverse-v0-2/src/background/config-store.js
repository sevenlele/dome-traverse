/**
 * 配置存储模块
 * 封装 chrome.storage API，提供类型安全的读写接口
 */

import { STORAGE_KEYS, DEFAULT_CONFIG, DEFAULT_PROXIES, DEFAULT_RULE_GROUPS } from '../shared/constants.js';

class ConfigStore {
  constructor() {
    this._cache = {};
    this._listeners = new Map();
  }

  /**
   * 初始化：加载所有配置到缓存
   */
  async init() {
    const keys = Object.values(STORAGE_KEYS);
    const data = await this._get(keys);

    this._cache = {
      [STORAGE_KEYS.CONFIG]: data[STORAGE_KEYS.CONFIG] || { ...DEFAULT_CONFIG },
      [STORAGE_KEYS.RULES]: data[STORAGE_KEYS.RULES] || [...DEFAULT_RULE_GROUPS],
      [STORAGE_KEYS.PROXIES]: data[STORAGE_KEYS.PROXIES] || [...DEFAULT_PROXIES],
      [STORAGE_KEYS.SUBSCRIPTIONS]: data[STORAGE_KEYS.SUBSCRIPTIONS] || [],
      [STORAGE_KEYS.CURRENT_MODE]: data[STORAGE_KEYS.CURRENT_MODE] || DEFAULT_CONFIG.mode,
      [STORAGE_KEYS.ACTIVE_PROXY]: data[STORAGE_KEYS.ACTIVE_PROXY] || null,
      [STORAGE_KEYS.ACTIVE_RULE_GROUP]: data[STORAGE_KEYS.ACTIVE_RULE_GROUP] || 'default'
    };

    return this._cache;
  }

  /**
   * 获取配置项
   */
  get(key) {
    return this._cache[key];
  }

  /**
   * 设置配置项
   */
  async set(key, value) {
    this._cache[key] = value;
    await this._set({ [key]: value });
    this._notify(key, value);
  }

  /**
   * 批量更新
   */
  async update(updates) {
    Object.assign(this._cache, updates);
    await this._set(updates);
    Object.keys(updates).forEach(key => this._notify(key, updates[key]));
  }

  /**
   * 获取代理列表
   */
  getProxies() {
    return this._cache[STORAGE_KEYS.PROXIES] || [];
  }

  /**
   * 添加代理
   */
  async addProxy(proxy) {
    const proxies = [...this.getProxies(), proxy];
    await this.set(STORAGE_KEYS.PROXIES, proxies);
    return proxies;
  }

  /**
   * 删除代理
   */
  async removeProxy(proxyId) {
    const proxies = this.getProxies().filter(p => p.id !== proxyId);
    await this.set(STORAGE_KEYS.PROXIES, proxies);
    // 如果删除的是当前激活的代理，清除激活状态
    if (this._cache[STORAGE_KEYS.ACTIVE_PROXY] === proxyId) {
      await this.set(STORAGE_KEYS.ACTIVE_PROXY, null);
    }
    return proxies;
  }

  /**
   * 更新代理
   */
  async updateProxy(proxyId, updates) {
    const proxies = this.getProxies().map(p =>
      p.id === proxyId ? { ...p, ...updates } : p
    );
    await this.set(STORAGE_KEYS.PROXIES, proxies);
    return proxies;
  }

  /**
   * 获取规则组列表
   */
  getRuleGroups() {
    return this._cache[STORAGE_KEYS.RULES] || [];
  }

  /**
   * 获取当前激活的规则组
   */
  getActiveRuleGroup() {
    const groupId = this._cache[STORAGE_KEYS.ACTIVE_RULE_GROUP] || 'default';
    return this.getRuleGroups().find(g => g.id === groupId) || this.getRuleGroups()[0];
  }

  /**
   * 添加规则到当前规则组
   */
  async addRule(rule) {
    const groups = [...this.getRuleGroups()];
    const activeId = this._cache[STORAGE_KEYS.ACTIVE_RULE_GROUP] || 'default';
    const group = groups.find(g => g.id === activeId);
    if (group) {
      group.rules.push(rule);
      await this.set(STORAGE_KEYS.RULES, groups);
    }
    return groups;
  }

  /**
   * 删除规则
   */
  async removeRule(ruleIndex) {
    const groups = [...this.getRuleGroups()];
    const activeId = this._cache[STORAGE_KEYS.ACTIVE_RULE_GROUP] || 'default';
    const group = groups.find(g => g.id === activeId);
    if (group) {
      group.rules.splice(ruleIndex, 1);
      await this.set(STORAGE_KEYS.RULES, groups);
    }
    return groups;
  }

  /**
   * 获取当前模式
   */
  getMode() {
    return this._cache[STORAGE_KEYS.CURRENT_MODE];
  }

  /**
   * 获取当前激活的代理
   */
  getActiveProxy() {
    const proxyId = this._cache[STORAGE_KEYS.ACTIVE_PROXY];
    if (!proxyId) return null;
    return this.getProxies().find(p => p.id === proxyId) || null;
  }

  /**
   * 监听存储变化
   */
  onChanged(key, callback) {
    if (!this._listeners.has(key)) {
      this._listeners.set(key, new Set());
    }
    this._listeners.get(key).add(callback);
    return () => this._listeners.get(key)?.delete(callback);
  }

  /**
   * 导出全部配置
   */
  exportAll() {
    return {
      version: '0.1.0',
      exportedAt: Date.now(),
      config: this._cache[STORAGE_KEYS.CONFIG],
      proxies: this._cache[STORAGE_KEYS.PROXIES],
      rules: this._cache[STORAGE_KEYS.RULES],
      subscriptions: this._cache[STORAGE_KEYS.SUBSCRIPTIONS]
    };
  }

  /**
   * 导入配置
   */
  async importAll(data) {
    if (!data || data.version !== '0.1.0') {
      throw new Error('配置格式不兼容');
    }
    await this.update({
      [STORAGE_KEYS.CONFIG]: data.config || DEFAULT_CONFIG,
      [STORAGE_KEYS.PROXIES]: data.proxies || [],
      [STORAGE_KEYS.RULES]: data.rules || DEFAULT_RULE_GROUPS,
      [STORAGE_KEYS.SUBSCRIPTIONS]: data.subscriptions || []
    });
  }

  // === 内部方法 ===

  _get(keys) {
    return new Promise(resolve => {
      chrome.storage.local.get(keys, resolve);
    });
  }

  _set(data) {
    return new Promise(resolve => {
      chrome.storage.local.set(data, resolve);
    });
  }

  _notify(key, value) {
    this._listeners.get(key)?.forEach(cb => {
      try { cb(value); } catch (e) { console.error('ConfigStore listener error:', e); }
    });
  }
}

// 单例
export const configStore = new ConfigStore();
