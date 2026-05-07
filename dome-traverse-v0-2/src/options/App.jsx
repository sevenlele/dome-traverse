import { render } from 'preact';
import { useState, useEffect, useCallback } from 'preact/hooks';

// === 通信 ===

function sendMessage(action, payload = {}) {
  return new Promise((resolve, reject) => {
    chrome.runtime.sendMessage({ action, payload }, (response) => {
      if (chrome.runtime.lastError) reject(new Error(chrome.runtime.lastError.message));
      else if (response?.error) reject(new Error(response.error));
      else resolve(response);
    });
  });
}

// === 主应用 ===

function App() {
  const [page, setPage] = useState('proxies');
  const [proxies, setProxies] = useState([]);
  const [ruleGroups, setRuleGroups] = useState([]);
  const [subscriptions, setSubscriptions] = useState([]);
  const [config, setConfig] = useState({});
  const [toast, setToast] = useState(null);

  const showToast = (msg, type = 'success') => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 3000);
  };

  const loadAll = useCallback(async () => {
    try {
      const [p, r, s, c] = await Promise.all([
        sendMessage('get-proxies'),
        sendMessage('get-rule-groups'),
        sendMessage('get-subscriptions'),
        sendMessage('get-config')
      ]);
      setProxies(p || []);
      setRuleGroups(r || []);
      setSubscriptions(s || []);
      setConfig(c || {});
    } catch (err) {
      showToast(`加载失败: ${err.message}`, 'error');
    }
  }, []);

  useEffect(() => { loadAll(); }, [loadAll]);

  return (
    <div class="app">
      {/* 侧边栏 */}
      <div class="sidebar">
        <div class="sidebar-header">
          <h1>🛡️ 穹顶穿越</h1>
          <span class="version">v0.1.0</span>
        </div>
        <div class={`nav-item ${page === 'proxies' ? 'active' : ''}`} onClick={() => setPage('proxies')}>
          <span class="nav-icon">📡</span> 代理服务器
        </div>
        <div class={`nav-item ${page === 'rules' ? 'active' : ''}`} onClick={() => setPage('rules')}>
          <span class="nav-icon">📋</span> 分流规则
        </div>
        <div class={`nav-item ${page === 'subscriptions' ? 'active' : ''}`} onClick={() => setPage('subscriptions')}>
          <span class="nav-icon">🔄</span> 订阅管理
        </div>
        <div class={`nav-item ${page === 'scrape' ? 'active' : ''}`} onClick={() => setPage('scrape')}>
          <span class="nav-icon">🔍</span> 自动抓取
        </div>
        <div class={`nav-item ${page === 'general' ? 'active' : ''}`} onClick={() => setPage('general')}>
          <span class="nav-icon">⚙️</span> 通用设置
        </div>
        <div class={`nav-item ${page === 'about' ? 'active' : ''}`} onClick={() => setPage('about')}>
          <span class="nav-icon">ℹ️</span> 关于
        </div>
      </div>

      {/* 内容区 */}
      <div class="content">
        {page === 'proxies' && <ProxiesPage proxies={proxies} onUpdate={loadAll} showToast={showToast} />}
        {page === 'rules' && <RulesPage ruleGroups={ruleGroups} onUpdate={loadAll} showToast={showToast} />}
        {page === 'subscriptions' && <SubscriptionsPage subscriptions={subscriptions} onUpdate={loadAll} showToast={showToast} />}
        {page === 'scrape' && <ScrapePage onUpdate={loadAll} showToast={showToast} />}
        {page === 'general' && <GeneralPage config={config} onUpdate={loadAll} showToast={showToast} />}
        {page === 'about' && <AboutPage />}
      </div>

      {toast && <div class={`toast ${toast.type}`}>{toast.msg}</div>}
    </div>
  );
}

// === 代理服务器页面 ===

function ProxiesPage({ proxies, onUpdate, showToast }) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ name: '', protocol: 'socks5', host: '', port: '1080' });

  const handleAdd = async () => {
    if (!form.host || !form.port) return showToast('请填写地址和端口', 'error');
    try {
      await sendMessage('add-proxy', { proxy: { ...form, port: parseInt(form.port) } });
      setShowAdd(false);
      setForm({ name: '', protocol: 'socks5', host: '', port: '1080' });
      onUpdate();
      showToast('代理添加成功');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('确定删除此代理？')) return;
    try {
      await sendMessage('remove-proxy', { proxyId: id });
      onUpdate();
      showToast('已删除');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleSetActive = async (id) => {
    try {
      await sendMessage('set-active-proxy', { proxyId: id });
      onUpdate();
      showToast('已设为当前代理');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div>
      <div class="content-header">
        <h2>📡 代理服务器</h2>
        <p>管理你的代理节点，支持 SOCKS5、HTTP 等协议</p>
      </div>

      <button class="btn btn-primary" onClick={() => setShowAdd(true)}>+ 添加代理</button>

      <div style={{ marginTop: '16px' }}>
        {proxies.length === 0 ? (
          <div class="empty">
            <div class="empty-icon">📡</div>
            <p>还没有代理服务器，点击上方按钮添加</p>
          </div>
        ) : proxies.map(proxy => (
          <div class="list-item" key={proxy.id}>
            <div class="item-info">
              <span class="item-icon">
                {proxy.protocol === 'socks5' ? '🧦' : proxy.protocol === 'http' ? '🔗' : '📡'}
              </span>
              <div class="item-details">
                <div class="item-name">{proxy.name || proxy.host}</div>
                <div class="item-meta">{proxy.protocol}://{proxy.host}:{proxy.port}</div>
              </div>
            </div>
            <div class="item-actions">
              <button class="btn btn-sm btn-secondary" onClick={() => handleSetActive(proxy.id)}>使用</button>
              <button class="btn btn-sm btn-danger" onClick={() => handleDelete(proxy.id)}>删除</button>
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <div class="modal-overlay" onClick={() => setShowAdd(false)}>
          <div class="modal" onClick={e => e.stopPropagation()}>
            <div class="modal-title">添加代理服务器</div>
            <div class="form-group">
              <label class="form-label">名称（可选）</label>
              <input class="form-input" placeholder="我的代理" value={form.name} onInput={e => setForm(f => ({ ...f, name: e.target.value }))} />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">协议</label>
                <select class="form-select" value={form.protocol} onChange={e => setForm(f => ({ ...f, protocol: e.target.value }))}>
                  <option value="socks5">SOCKS5</option>
                  <option value="socks4">SOCKS4</option>
                  <option value="http">HTTP</option>
                  <option value="https">HTTPS</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">端口</label>
                <input class="form-input" placeholder="1080" value={form.port} onInput={e => setForm(f => ({ ...f, port: e.target.value }))} />
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">服务器地址</label>
              <input class="form-input" placeholder="127.0.0.1 或 example.com" value={form.host} onInput={e => setForm(f => ({ ...f, host: e.target.value }))} />
            </div>
            <div class="btn-group">
              <button class="btn btn-primary" onClick={handleAdd}>添加</button>
              <button class="btn btn-secondary" onClick={() => setShowAdd(false)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// === 分流规则页面 ===

function RulesPage({ ruleGroups, onUpdate, showToast }) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ type: 'domain', pattern: '', action: 'proxy' });

  const activeGroup = ruleGroups[0];
  const rules = activeGroup?.rules || [];

  const handleAdd = async () => {
    if (!form.pattern) return showToast('请填写匹配模式', 'error');
    try {
      await sendMessage('add-rule', { rule: form });
      setShowAdd(false);
      setForm({ type: 'domain', pattern: '', action: 'proxy' });
      onUpdate();
      showToast('规则添加成功');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (index) => {
    try {
      await sendMessage('remove-rule', { index });
      onUpdate();
      showToast('已删除');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div>
      <div class="content-header">
        <h2>📋 分流规则</h2>
        <p>配置域名/IP/关键词的代理或直连规则</p>
      </div>

      <button class="btn btn-primary" onClick={() => setShowAdd(true)}>+ 添加规则</button>

      <div class="card" style={{ marginTop: '16px' }}>
        {rules.length === 0 ? (
          <div class="empty">
            <div class="empty-icon">📋</div>
            <p>暂无规则</p>
          </div>
        ) : (
          <table class="rule-table">
            <thead>
              <tr>
                <th>类型</th>
                <th>匹配模式</th>
                <th>动作</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {rules.map((rule, i) => (
                <tr key={i}>
                  <td><span class={`tag tag-${rule.type}`}>{rule.type}</span></td>
                  <td>{rule.pattern}</td>
                  <td><span class={`tag tag-${rule.action}`}>{rule.action === 'proxy' ? '代理' : '直连'}</span></td>
                  <td>
                    <button class="btn btn-sm btn-danger" onClick={() => handleDelete(i)}>删除</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {showAdd && (
        <div class="modal-overlay" onClick={() => setShowAdd(false)}>
          <div class="modal" onClick={e => e.stopPropagation()}>
            <div class="modal-title">添加规则</div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">规则类型</label>
                <select class="form-select" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                  <option value="domain">域名</option>
                  <option value="keyword">关键词</option>
                  <option value="cidr">IP CIDR</option>
                  <option value="regex">正则表达式</option>
                </select>
              </div>
              <div class="form-group">
                <label class="form-label">动作</label>
                <select class="form-select" value={form.action} onChange={e => setForm(f => ({ ...f, action: e.target.value }))}>
                  <option value="proxy">走代理</option>
                  <option value="direct">直连</option>
                </select>
              </div>
            </div>
            <div class="form-group">
              <label class="form-label">匹配模式</label>
              <input class="form-input" placeholder={form.type === 'domain' ? 'example.com' : form.type === 'keyword' ? 'google' : form.type === 'cidr' ? '192.168.0.0/16' : '.*\\.example\\.com'} value={form.pattern} onInput={e => setForm(f => ({ ...f, pattern: e.target.value }))} />
            </div>
            <div class="btn-group">
              <button class="btn btn-primary" onClick={handleAdd}>添加</button>
              <button class="btn btn-secondary" onClick={() => setShowAdd(false)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// === 订阅管理页面 ===

function SubscriptionsPage({ subscriptions, onUpdate, showToast }) {
  const [showAdd, setShowAdd] = useState(false);
  const [form, setForm] = useState({ url: '', name: '', type: 'proxy' });

  const handleAdd = async () => {
    if (!form.url) return showToast('请填写订阅地址', 'error');
    try {
      await sendMessage('add-subscription', form);
      setShowAdd(false);
      setForm({ url: '', name: '', type: 'proxy' });
      onUpdate();
      showToast('订阅添加成功，正在拉取数据...');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleRefresh = async (id) => {
    try {
      await sendMessage('refresh-subscription', { id });
      onUpdate();
      showToast('订阅刷新成功');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleDelete = async (id) => {
    if (!confirm('确定删除此订阅？')) return;
    try {
      await sendMessage('remove-subscription', { id });
      onUpdate();
      showToast('已删除');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  return (
    <div>
      <div class="content-header">
        <h2>🔄 订阅管理</h2>
        <p>管理代理和规则的远程订阅链接</p>
      </div>

      <button class="btn btn-primary" onClick={() => setShowAdd(true)}>+ 添加订阅</button>

      <div style={{ marginTop: '16px' }}>
        {subscriptions.length === 0 ? (
          <div class="empty">
            <div class="empty-icon">🔄</div>
            <p>暂无订阅</p>
          </div>
        ) : subscriptions.map(sub => (
          <div class="list-item" key={sub.id}>
            <div class="item-info">
              <span class="item-icon">{sub.type === 'proxy' ? '📡' : '📋'}</span>
              <div class="item-details">
                <div class="item-name">{sub.name}</div>
                <div class="item-meta">
                  {sub.type === 'proxy' ? '代理订阅' : '规则订阅'}
                  {sub.lastUpdate ? ` · 更新于 ${new Date(sub.lastUpdate).toLocaleString()}` : ' · 未更新'}
                </div>
              </div>
            </div>
            <div class="item-actions">
              <button class="btn btn-sm btn-secondary" onClick={() => handleRefresh(sub.id)}>刷新</button>
              <button class="btn btn-sm btn-danger" onClick={() => handleDelete(sub.id)}>删除</button>
            </div>
          </div>
        ))}
      </div>

      {showAdd && (
        <div class="modal-overlay" onClick={() => setShowAdd(false)}>
          <div class="modal" onClick={e => e.stopPropagation()}>
            <div class="modal-title">添加订阅</div>
            <div class="form-group">
              <label class="form-label">订阅地址</label>
              <input class="form-input" placeholder="https://example.com/subscribe" value={form.url} onInput={e => setForm(f => ({ ...f, url: e.target.value }))} />
            </div>
            <div class="form-row">
              <div class="form-group">
                <label class="form-label">名称（可选）</label>
                <input class="form-input" placeholder="我的订阅" value={form.name} onInput={e => setForm(f => ({ ...f, name: e.target.value }))} />
              </div>
              <div class="form-group">
                <label class="form-label">类型</label>
                <select class="form-select" value={form.type} onChange={e => setForm(f => ({ ...f, type: e.target.value }))}>
                  <option value="proxy">代理节点</option>
                  <option value="rule">分流规则</option>
                </select>
              </div>
            </div>
            <div class="btn-group">
              <button class="btn btn-primary" onClick={handleAdd}>添加</button>
              <button class="btn btn-secondary" onClick={() => setShowAdd(false)}>取消</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// === 自动抓取页面 ===

function ScrapePage({ onUpdate, showToast }) {
  const [scraping, setScraping] = useState(false);
  const [progress, setProgress] = useState({ completed: 0, total: 0, source: '', count: 0 });
  const [result, setResult] = useState(null);
  const [testAfter, setTestAfter] = useState(true);

  const handleScrape = async () => {
    setScraping(true);
    setResult(null);
    setProgress({ completed: 0, total: 0, source: '', count: 0 });

    try {
      // 监听进度
      const listener = (msg) => {
        if (msg.action === 'scrape-progress') {
          setProgress(msg.payload);
        }
      };
      chrome.runtime.onMessage.addListener(listener);

      const res = await sendMessage('scrape-proxies', { testAfterScrape: testAfter });

      chrome.runtime.onMessage.removeListener(listener);

      setResult(res);
      onUpdate();
      showToast(`抓取完成！新增 ${res.newCount} 个节点`);
    } catch (err) {
      showToast(`抓取失败: ${err.message}`, 'error');
    } finally {
      setScraping(false);
    }
  };

  return (
    <div>
      <div class="content-header">
        <h2>🔍 自动抓取代理</h2>
        <p>从 GitHub 等公开源自动收集免费代理节点</p>
      </div>

      <div class="card">
        <div class="card-title">📡 抓取设置</div>
        <div class="form-group">
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input type="checkbox" checked={testAfter} onChange={e => setTestAfter(e.target.checked)} />
            <span>抓取后自动测速（推荐，仅保留可用节点）</span>
          </label>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: '12px', marginBottom: '16px' }}>
          将从 16 个公开源抓取节点，包括 base64、Clash YAML、V2Ray JSON 等格式
        </p>
        <button class="btn btn-primary" onClick={handleScrape} disabled={scraping}>
          {scraping ? '⏳ 抓取中...' : '🚀 开始抓取'}
        </button>
      </div>

      {/* 进度 */}
      {scraping && (
        <div class="card">
          <div class="card-title">⏳ 抓取进度</div>
          <div style={{ marginBottom: '8px' }}>
            <div style={{
              height: '6px',
              background: 'var(--bg-input)',
              borderRadius: '3px',
              overflow: 'hidden'
            }}>
              <div style={{
                height: '100%',
                width: `${progress.total > 0 ? (progress.completed / progress.total * 100) : 0}%`,
                background: 'var(--accent)',
                borderRadius: '3px',
                transition: 'width 0.3s'
              }} />
            </div>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-secondary)' }}>
            {progress.completed}/{progress.total} 源 · 当前: {progress.source}
            {progress.count > 0 && ` · ${progress.count} 个节点`}
            {progress.error && <span style={{ color: 'var(--red)' }}> · {progress.error}</span>}
          </div>
        </div>
      )}

      {/* 结果 */}
      {result && (
        <div class="card">
          <div class="card-title">✅ 抓取结果</div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '12px', marginBottom: '16px' }}>
            <div style={{ textAlign: 'center', padding: '12px', background: 'var(--bg-input)', borderRadius: '8px' }}>
              <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--accent)' }}>{result.stats.sourcesSuccess}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>成功源</div>
            </div>
            <div style={{ textAlign: 'center', padding: '12px', background: 'var(--bg-input)', borderRadius: '8px' }}>
              <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--green)' }}>{result.stats.nodesUnique}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>去重节点</div>
            </div>
            <div style={{ textAlign: 'center', padding: '12px', background: 'var(--bg-input)', borderRadius: '8px' }}>
              <div style={{ fontSize: '24px', fontWeight: '700', color: 'var(--blue)' }}>{result.newCount}</div>
              <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>新增入库</div>
            </div>
          </div>

          {result.tested && result.tested.length > 0 && (
            <div>
              <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-muted)', marginBottom: '8px' }}>
                测速结果（可用节点 Top {Math.min(result.tested.length, 10)}）
              </div>
              {result.tested.slice(0, 10).map((t, i) => (
                <div key={t.id} style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '6px 0',
                  borderBottom: '1px solid var(--border)',
                  fontSize: '12px'
                }}>
                  <span>#{i + 1} {t.id.slice(0, 8)}</span>
                  <span style={{ color: t.latency < 200 ? 'var(--green)' : t.latency < 500 ? 'var(--orange)' : 'var(--red)' }}>
                    {t.latency}ms
                  </span>
                </div>
              ))}
            </div>
          )}

          <p style={{ marginTop: '12px', fontSize: '12px', color: 'var(--text-muted)' }}>
            节点已添加到「代理服务器」页面，可在弹出面板中选择使用
          </p>
        </div>
      )}

      {/* 源列表 */}
      <div class="card">
        <div class="card-title">📋 数据源列表</div>
        <SourcesList />
      </div>
    </div>
  );
}

function SourcesList() {
  const [sources, setSources] = useState([]);

  useEffect(() => {
    sendMessage('get-scrape-sources').then(setSources).catch(() => {});
  }, []);

  return (
    <div>
      {sources.map(s => (
        <div key={s.name} style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '8px 0',
          borderBottom: '1px solid var(--border)',
          fontSize: '12px'
        }}>
          <div>
            <span style={{ fontWeight: '500' }}>{s.name}</span>
            <span style={{ color: 'var(--text-muted)', marginLeft: '8px' }}>({s.format})</span>
          </div>
          <span style={{ color: 'var(--text-muted)' }}>每 {s.interval}h 更新</span>
        </div>
      ))}
    </div>
  );
}

// === 通用设置页面 ===

function GeneralPage({ config, onUpdate, showToast }) {
  const [form, setForm] = useState(config);

  useEffect(() => { setForm(config); }, [config]);

  const handleSave = async () => {
    try {
      await sendMessage('update-config', form);
      onUpdate();
      showToast('设置已保存');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleExport = async () => {
    try {
      const data = await sendMessage('export-config');
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `dome-traverse-config-${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('配置已导出');
    } catch (err) {
      showToast(err.message, 'error');
    }
  };

  const handleImport = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json';
    input.onchange = async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        await sendMessage('import-config', data);
        onUpdate();
        showToast('配置导入成功');
      } catch (err) {
        showToast(`导入失败: ${err.message}`, 'error');
      }
    };
    input.click();
  };

  return (
    <div>
      <div class="content-header">
        <h2>⚙️ 通用设置</h2>
        <p>插件行为和外观配置</p>
      </div>

      <div class="card">
        <div class="card-title">🎨 外观</div>
        <div class="form-group">
          <label class="form-label">主题</label>
          <select class="form-select" value={form.theme || 'auto'} onChange={e => setForm(f => ({ ...f, theme: e.target.value }))}>
            <option value="auto">跟随系统</option>
            <option value="dark">深色</option>
            <option value="light">浅色</option>
          </select>
        </div>
      </div>

      <div class="card">
        <div class="card-title">⚡ 行为</div>
        <div class="form-group">
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input type="checkbox" checked={form.showBadge !== false} onChange={e => setForm(f => ({ ...f, showBadge: e.target.checked }))} />
            <span>显示图标角标</span>
          </label>
        </div>
        <div class="form-group">
          <label style={{ display: 'flex', alignItems: 'center', gap: '8px', cursor: 'pointer' }}>
            <input type="checkbox" checked={form.enableShortcut !== false} onChange={e => setForm(f => ({ ...f, enableShortcut: e.target.checked }))} />
            <span>启用快捷键</span>
          </label>
        </div>
      </div>

      <div class="card">
        <div class="card-title">💾 配置管理</div>
        <div class="btn-group">
          <button class="btn btn-secondary" onClick={handleExport}>📤 导出配置</button>
          <button class="btn btn-secondary" onClick={handleImport}>📥 导入配置</button>
        </div>
      </div>

      <div class="btn-group">
        <button class="btn btn-primary" onClick={handleSave}>保存设置</button>
      </div>
    </div>
  );
}

// === 关于页面 ===

function AboutPage() {
  return (
    <div>
      <div class="content-header">
        <h2>ℹ️ 关于穹顶穿越</h2>
        <p>智能代理管理 Chrome 插件</p>
      </div>

      <div class="card">
        <div class="card-title">🛡️ 穹顶穿越 DomeTraverse</div>
        <p style={{ color: 'var(--text-secondary)', marginBottom: '12px' }}>
          一款轻量、快速、智能的浏览器级代理管理工具。
        </p>
        <p style={{ color: 'var(--text-muted)', fontSize: '12px' }}>
          版本: 0.1.0 · Manifest V3 · 开源项目
        </p>
      </div>

      <div class="card">
        <div class="card-title">✨ 功能特性</div>
        <ul style={{ color: 'var(--text-secondary)', fontSize: '13px', paddingLeft: '20px' }}>
          <li>支持 SOCKS5 / HTTP / HTTPS 代理</li>
          <li>三种代理模式：直连 / 规则 / 全局</li>
          <li>PAC 智能分流</li>
          <li>域名 / 关键词 / CIDR / 正则规则</li>
          <li>远程订阅支持</li>
          <li>快捷键切换（Alt+Shift+P）</li>
          <li>配置导入导出</li>
        </ul>
      </div>

      <div class="card">
        <div class="card-title">⌨️ 快捷键</div>
        <table class="rule-table">
          <tbody>
            <tr><td><strong>Alt+Shift+P</strong></td><td>切换代理开/关</td></tr>
            <tr><td><strong>Alt+Shift+S</strong></td><td>快速切换下一模式</td></tr>
          </tbody>
        </table>
      </div>
    </div>
  );
}

// === 渲染 ===

render(<App />, document.getElementById('app'));
