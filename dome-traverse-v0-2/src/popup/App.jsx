import { render } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';

// === 通信工具 ===

function sendMessage(action, payload = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action, payload }, (response) => {
      if (chrome.runtime.lastError) {
        reject(new Error(chrome.runtime.lastError.message));
      } else if (response?.error) {
        reject(new Error(response.error));
      } else {
        resolve(response);
      }
    });
  });
}

// === 常量 ===

const MODES = [
  { id: 'direct', icon: '⚡', label: '直连' },
  { id: 'rule', icon: '📋', label: '规则' },
  { id: 'global', icon: '🌐', label: '全局' }
];

const MODE_COLORS = {
  direct: '#4CAF50',
  rule: '#2196F3',
  global: '#F44336'
};

const MODE_DESCRIPTIONS = {
  direct: '所有流量直连，不经过代理',
  rule: '根据规则智能分流（推荐）',
  global: '所有流量走代理'
};

// === 主应用 ===

function App() {
  const [status, setStatus] = useState({ mode: 'direct', proxy: null });
  const [proxies, setProxies] = useState([]);
  const [loading, setLoading] = useState(true);
  const [testingId, setTestingId] = useState(null);

  // 加载数据
  const loadData = useCallback(async () => {
    try {
      const [statusRes, proxiesRes] = await Promise.all([
        sendMessage('get-status'),
        sendMessage('get-proxies')
      ]);
      setStatus(statusRes);
      setProxies(proxiesRes || []);
    } catch (err) {
      console.error('加载数据失败:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { loadData(); }, [loadData]);

  // 切换模式
  const handleModeChange = async (mode) => {
    try {
      await sendMessage('set-mode', { mode });
      setStatus(prev => ({ ...prev, mode }));
    } catch (err) {
      alert(`切换失败: ${err.message}`);
    }
  };

  // 选择代理
  const handleSelectProxy = async (proxyId) => {
    try {
      await sendMessage('set-active-proxy', { proxyId });
      setStatus(prev => ({ ...prev, proxy: proxies.find(p => p.id === proxyId) }));
    } catch (err) {
      alert(`选择失败: ${err.message}`);
    }
  };

  // 测试延迟
  const handleTestLatency = async (proxy) => {
    setTestingId(proxy.id);
    try {
      const res = await sendMessage('test-latency', { proxy });
      setProxies(prev => prev.map(p =>
        p.id === proxy.id ? { ...p, latency: res.latency } : p
      ));
    } catch {
      setProxies(prev => prev.map(p =>
        p.id === proxy.id ? { ...p, latency: -1 } : p
      ));
    } finally {
      setTestingId(null);
    }
  };

  // 打开设置
  const openOptions = () => {
    chrome.runtime.openOptionsPage();
  };

  if (loading) {
    return (
      <div class="empty-state" style={{ padding: '60px 0' }}>
        <div class="empty-icon">⏳</div>
        <p>加载中...</p>
      </div>
    );
  }

  return (
    <div>
      {/* 头部 */}
      <div class="header">
        <div class="header-title">
          <span class="icon">🛡️</span>
          <h1>穹顶穿越</h1>
          <span class="version">v0.1.0</span>
        </div>
        <div class="header-actions">
          <button class="btn-icon" onClick={openOptions} title="设置">⚙️</button>
          <button class="btn-icon" onClick={loadData} title="刷新">🔄</button>
        </div>
      </div>

      {/* 状态卡片 */}
      <div class="status-card">
        <div class="status-indicator">
          <div class={`status-dot ${status.mode !== 'direct' ? 'active' : 'inactive'}`} />
          <div class="status-info">
            <h2 style={{ color: MODE_COLORS[status.mode] }}>
              {MODES.find(m => m.id === status.mode)?.label || '未知'}
            </h2>
            <div class="proxy-name">
              {status.proxy
                ? `${status.proxy.name} (${status.proxy.host}:${status.proxy.port})`
                : MODE_DESCRIPTIONS[status.mode]}
            </div>
          </div>
        </div>

        {/* 模式切换按钮 */}
        <div class="mode-switcher">
          {MODES.map(m => (
            <button
              key={m.id}
              class={`mode-btn ${status.mode === m.id ? 'active' : ''}`}
              onClick={() => handleModeChange(m.id)}
            >
              <span class="mode-icon">{m.icon}</span>
              {m.label}
            </button>
          ))}
        </div>
      </div>

      {/* 代理列表 */}
      <div class="section">
        <div class="section-header">
          <span class="section-title">代理服务器</span>
          <button class="section-action" onClick={openOptions}>+ 添加</button>
        </div>

        {proxies.length === 0 ? (
          <div class="empty-state">
            <div class="empty-icon">📡</div>
            <p>还没有代理服务器</p>
            <button class="btn-primary" onClick={openOptions}>添加代理</button>
          </div>
        ) : (
          <div class="proxy-list">
            {proxies.map(proxy => (
              <div
                key={proxy.id}
                class={`proxy-item ${status.proxy?.id === proxy.id ? 'active' : ''}`}
                onClick={() => handleSelectProxy(proxy.id)}
              >
                <div class="proxy-info">
                  <span class="proxy-icon">
                    {proxy.protocol === 'socks5' ? '🧦' : proxy.protocol === 'http' ? '🔗' : '📡'}
                  </span>
                  <div class="proxy-details">
                    <div class="proxy-name">{proxy.name}</div>
                    <div class="proxy-address">{proxy.host}:{proxy.port}</div>
                  </div>
                </div>
                <span
                  class={`proxy-latency ${getLatencyClass(proxy.latency)} ${testingId === proxy.id ? 'testing' : ''}`}
                  onClick={(e) => { e.stopPropagation(); handleTestLatency(proxy); }}
                  title="点击测试延迟"
                >
                  {testingId === proxy.id
                    ? '测试中...'
                    : proxy.latency != null
                      ? proxy.latency === -1 ? '超时' : `${proxy.latency}ms`
                      : '点击测速'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* 底部 */}
      <div class="footer">
        <div class="footer-info">
          Alt+Shift+P 切换代理 · Alt+Shift+S 快速切换
        </div>
        <div class="footer-links">
          <button class="footer-link" onClick={openOptions}>设置</button>
        </div>
      </div>
    </div>
  );
}

// === 工具函数 ===

function getLatencyClass(latency) {
  if (latency == null || latency === -1) return 'timeout';
  if (latency < 200) return 'fast';
  if (latency < 500) return 'medium';
  return 'slow';
}

// === 渲染 ===

render(<App />, document.getElementById('app'));
