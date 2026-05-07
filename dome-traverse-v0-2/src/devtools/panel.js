/**
 * 穹顶穿越 - DevTools Panel
 * 拦截网络请求，展示代理路由信息
 */

(function() {
  'use strict';

  // === 状态 ===
  let requests = [];
  let nextId = 1;
  let currentFilter = 'all';
  let selectedId = null;
  let totalSize = 0;

  // === DOM 引用 ===
  const tbody = document.getElementById('request-tbody');
  const emptyState = document.getElementById('empty-state');
  const detailPanel = document.getElementById('detail-panel');
  const detailRequest = document.getElementById('detail-request');
  const detailResponse = document.getElementById('detail-response');
  const detailRouting = document.getElementById('detail-routing');
  const statTotal = document.getElementById('stat-total');
  const statProxy = document.getElementById('stat-proxy');
  const statDirect = document.getElementById('stat-direct');
  const statSize = document.getElementById('stat-size');
  const statusText = document.getElementById('status-text');

  // === 网络请求监听 ===

  // 使用 chrome.devtools.network API
  if (typeof chrome !== 'undefined' && chrome.devtools && chrome.devtools.network) {
    chrome.devtools.network.onRequestFinished.addListener((entry) => {
      processEntry(entry);
    });

    // 也加载已有的请求
    chrome.devtools.network.getHAR((harLog) => {
      if (harLog && harLog.entries) {
        harLog.entries.forEach(entry => processEntry(entry));
      }
    });
  }

  function processEntry(entry) {
    const request = entry.request;
    const response = entry.response;
    const timings = entry.timings;

    // 判断路由类型（通过自定义 header 或 URL 模式推断）
    const routingType = detectRoutingType(request, response);

    const record = {
      id: nextId++,
      method: request.method,
      url: request.url,
      host: new URL(request.url).hostname,
      status: response ? response.status : 0,
      statusText: response ? response.statusText : '',
      size: response ? (response.content?.size || response.bodySize || 0) : 0,
      time: timings ? Math.round(timings.receive - timings.send + (timings.wait || 0)) : 0,
      routing: routingType,
      mimeType: response?.content?.mimeType || '',
      request,
      response,
      timings,
      entry
    };

    requests.push(record);
    totalSize += Math.max(0, record.size);
    updateStats();
    renderRow(record);
  }

  /**
   * 检测请求路由类型
   */
  function detectRoutingType(request, response) {
    // 检查自定义 header（如果 content script 注入了标记）
    const routingHeader = request.headers.find(h =>
      h.name.toLowerCase() === 'x-dome-traverse-route'
    );
    if (routingHeader) {
      return routingHeader.value;
    }

    // 基于 URL 模式推断
    const host = new URL(request.url).hostname;
    const directDomains = [
      'baidu.com', 'taobao.com', 'jd.com', 'bilibili.com',
      'qq.com', 'zhihu.com', 'douyin.com', '163.com',
      'sina.com', 'alipay.com', 'weibo.com', 'gitee.com',
      'csdn.net', 'cnblogs.com', 'aliyun.com', 'tencent.com'
    ];

    if (directDomains.some(d => host.endsWith(d))) return 'direct';

    const proxyDomains = [
      'google.com', 'youtube.com', 'twitter.com', 'x.com',
      'facebook.com', 'instagram.com', 'github.com',
      'stackoverflow.com', 'reddit.com', 'medium.com',
      'openai.com', 'anthropic.com', 'discord.com',
      'netflix.com', 'spotify.com', 'wikipedia.org'
    ];

    if (proxyDomains.some(d => host.endsWith(d))) return 'proxy';

    return 'unknown';
  }

  // === 渲染 ===

  function renderRow(record) {
    emptyState.style.display = 'none';

    const tr = document.createElement('tr');
    tr.dataset.id = record.id;
    tr.className = selectedId === record.id ? 'selected' : '';

    // 可见性过滤
    if (currentFilter !== 'all' && record.routing !== currentFilter && record.routing !== 'unknown') {
      tr.style.display = 'none';
    }

    const statusClass = record.status >= 400 ? 'color:var(--red)' :
                        record.status >= 300 ? 'color:var(--orange)' : '';
    const routeClass = record.routing === 'proxy' ? 'tag-proxy' :
                       record.routing === 'direct' ? 'tag-direct' : 'tag-blocked';
    const routeLabel = record.routing === 'proxy' ? '代理' :
                       record.routing === 'direct' ? '直连' : '未知';

    const url = shortenUrl(record.url);
    const size = formatSize(record.size);
    const time = record.time > 0 ? `${record.time}ms` : '-';

    tr.innerHTML = `
      <td style="color:var(--muted)">${record.id}</td>
      <td style="${statusClass}">${record.status || '...'}</td>
      <td>${record.method}</td>
      <td title="${record.url}">${url}</td>
      <td><span class="tag ${routeClass}">${routeLabel}</span></td>
      <td>${time}</td>
      <td>${size}</td>
    `;

    tr.addEventListener('click', () => selectRequest(record.id));
    tbody.appendChild(tr);
  }

  function selectRequest(id) {
    selectedId = id;
    const record = requests.find(r => r.id === id);
    if (!record) return;

    // 高亮选中行
    document.querySelectorAll('#request-tbody tr').forEach(tr => {
      tr.classList.toggle('selected', parseInt(tr.dataset.id) === id);
    });

    // 显示详情面板
    detailPanel.classList.add('visible');

    // 请求详情
    detailRequest.innerHTML = `
      <div class="detail-row"><span class="detail-key">方法</span><span class="detail-value">${record.method}</span></div>
      <div class="detail-row"><span class="detail-key">URL</span><span class="detail-value" style="word-break:break-all;max-width:200px">${record.url}</span></div>
      <div class="detail-row"><span class="detail-key">主机</span><span class="detail-value">${record.host}</span></div>
      <div class="detail-row"><span class="detail-key">类型</span><span class="detail-value">${record.mimeType}</span></div>
      ${record.request.headers.slice(0, 8).map(h =>
        `<div class="detail-row"><span class="detail-key">${h.name}</span><span class="detail-value" style="word-break:break-all;max-width:180px">${shortenValue(h.value)}</span></div>`
      ).join('')}
    `;

    // 响应详情
    detailResponse.innerHTML = `
      <div class="detail-row"><span class="detail-key">状态</span><span class="detail-value">${record.status} ${record.statusText}</span></div>
      <div class="detail-row"><span class="detail-key">大小</span><span class="detail-value">${formatSize(record.size)}</span></div>
      <div class="detail-row"><span class="detail-key">耗时</span><span class="detail-value">${record.time}ms</span></div>
      ${record.response?.headers?.slice(0, 6).map(h =>
        `<div class="detail-row"><span class="detail-key">${h.name}</span><span class="detail-value" style="word-break:break-all;max-width:180px">${shortenValue(h.value)}</span></div>`
      ).join('') || ''}
    `;

    // 路由信息
    const routeClass = record.routing === 'proxy' ? 'color:var(--red)' :
                       record.routing === 'direct' ? 'color:var(--green)' : 'color:var(--muted)';
    const routeLabel = record.routing === 'proxy' ? '🌐 经过代理' :
                       record.routing === 'direct' ? '⚡ 直连' : '❓ 未知路由';

    detailRouting.innerHTML = `
      <div class="detail-row"><span class="detail-key">路由</span><span class="detail-value" style="${routeClass}">${routeLabel}</span></div>
      <div class="detail-row"><span class="detail-key">目标主机</span><span class="detail-value">${record.host}</span></div>
      ${record.timings ? `
        <div class="detail-row"><span class="detail-key">DNS</span><span class="detail-value">${Math.round(record.timings.dns || 0)}ms</span></div>
        <div class="detail-row"><span class="detail-key">连接</span><span class="detail-value">${Math.round(record.timings.connect || 0)}ms</span></div>
        <div class="detail-row"><span class="detail-key">TLS</span><span class="detail-value">${Math.round(record.timings.ssl || 0)}ms</span></div>
        <div class="detail-row"><span class="detail-key">等待</span><span class="detail-value">${Math.round(record.timings.wait || 0)}ms</span></div>
      ` : ''}
    `;
  }

  // === 过滤 ===

  document.querySelectorAll('[data-filter]').forEach(btn => {
    btn.addEventListener('click', () => {
      currentFilter = btn.dataset.filter;
      document.querySelectorAll('[data-filter]').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      applyFilter();
    });
  });

  function applyFilter() {
    document.querySelectorAll('#request-tbody tr').forEach(tr => {
      const id = parseInt(tr.dataset.id);
      const record = requests.find(r => r.id === id);
      if (!record) return;
      if (currentFilter === 'all') {
        tr.style.display = '';
      } else if (record.routing === currentFilter || record.routing === 'unknown') {
        tr.style.display = '';
      } else {
        tr.style.display = 'none';
      }
    });
  }

  // === 统计 ===

  function updateStats() {
    const proxyCount = requests.filter(r => r.routing === 'proxy').length;
    const directCount = requests.filter(r => r.routing === 'direct').length;

    statTotal.textContent = requests.length;
    statProxy.textContent = proxyCount;
    statDirect.textContent = directCount;
    statSize.textContent = formatSize(totalSize);
  }

  // === 工具按钮 ===

  document.getElementById('btn-clear').addEventListener('click', () => {
    requests = [];
    nextId = 1;
    totalSize = 0;
    selectedId = null;
    tbody.innerHTML = '';
    emptyState.style.display = '';
    detailPanel.classList.remove('visible');
    updateStats();
  });

  document.getElementById('btn-export').addEventListener('click', () => {
    const har = {
      log: {
        version: '1.2',
        creator: { name: 'DomeTraverse', version: '0.1.0' },
        entries: requests.map(r => r.entry).filter(Boolean)
      }
    };
    const blob = new Blob([JSON.stringify(har, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dome-traverse-har-${new Date().toISOString().slice(0, 19)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  });

  // === 工具函数 ===

  function shortenUrl(url) {
    try {
      const u = new URL(url);
      const path = u.pathname.length > 30 ? u.pathname.slice(0, 30) + '...' : u.pathname;
      return u.hostname + path;
    } catch {
      return url.slice(0, 50);
    }
  }

  function shortenValue(val) {
    if (!val) return '';
    return val.length > 60 ? val.slice(0, 60) + '...' : val;
  }

  function formatSize(bytes) {
    if (bytes <= 0) return '-';
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  }

  statusText.textContent = '监听中 · ' + new Date().toLocaleTimeString();
})();
