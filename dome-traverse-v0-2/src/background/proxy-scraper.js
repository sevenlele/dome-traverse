/**
 * 代理抓取模块
 * 从公开源自动收集免费代理节点
 */

import { generateId } from '../shared/utils.js';

// 抓取源配置
const PROXY_SOURCES = [
  {
    name: 'freefq',
    url: 'https://raw.githubusercontent.com/freefq/free/master/v2',
    format: 'base64',
    interval: 6
  },
  {
    name: 'mfuu-v2ray',
    url: 'https://raw.githubusercontent.com/mfuu/v2ray/master/v2ray',
    format: 'base64',
    interval: 6
  },
  {
    name: 'ermaozi',
    url: 'https://raw.githubusercontent.com/ermaozi/get_subscribe/main/subscribe/v2ray.txt',
    format: 'base64',
    interval: 6
  },
  {
    name: 'mahdibland',
    url: 'https://raw.githubusercontent.com/mahdibland/V2RayAggregator/master/sub/sub_merge.txt',
    format: 'base64',
    interval: 6
  },
  {
    name: 'Leon406',
    url: 'https://raw.githubusercontent.com/Leon406/SubCrawler/master/sub/base64/all',
    format: 'base64',
    interval: 6
  },
  {
    name: 'aiboboxx',
    url: 'https://raw.githubusercontent.com/aiboboxx/clashfree/main/clash.yml',
    format: 'clash',
    interval: 6
  },
  {
    name: 'peasoft',
    url: 'https://raw.githubusercontent.com/peassoft/NoMoreWalls/master/list.txt',
    format: 'base64',
    interval: 3
  },
  {
    name: 'miancang',
    url: 'https://raw.githubusercontent.com/miancang/miancang/main/miancang',
    format: 'base64',
    interval: 4
  },
  {
    name: 'soroushmirzaei',
    url: 'https://raw.githubusercontent.com/soroushmirzaei/telegram-protocols-collector/main/protocols/vless',
    format: 'uri-list',
    interval: 6
  },
  {
    name: 'yebekhe',
    url: 'https://raw.githubusercontent.com/yebekhe/TelegramV2rayCollector/main/sub/normal/vless',
    format: 'uri-list',
    interval: 6
  },
  {
    name: '4n0nymou3',
    url: 'https://raw.githubusercontent.com/4n0nymou3/multi-proxy-config-collector/main/combined_proxies.txt',
    format: 'uri-list',
    interval: 6
  },
  {
    name: 'MrPooyaX',
    url: 'https://raw.githubusercontent.com/MrPooyaX/Vpns/main/All.txt',
    format: 'uri-list',
    interval: 6
  },
  {
    name: 'Emad17pro',
    url: 'https://raw.githubusercontent.com/Emad17pro/V2RayCollector/main/normal/configs.txt',
    format: 'uri-list',
    interval: 6
  },
  {
    name: 'barry-far',
    url: 'https://raw.githubusercontent.com/barry-far/V2ray-Configs/main/Sub1.txt',
    format: 'base64',
    interval: 6
  },
  {
    name: 'barry-far-clash',
    url: 'https://raw.githubusercontent.com/barry-far/V2ray-Configs/main/Clash.yml',
    format: 'clash',
    interval: 6
  },
  {
    name: 'peassoft-singbox',
    url: 'https://raw.githubusercontent.com/peassoft/NoMoreWalls/master/singbox.json',
    format: 'v2ray-json',
    interval: 3
  },
  {
    name: 'SnowWind-',
    url: 'https://raw.githubusercontent.com/SnowWind-/V2rayCollector/main/sub/base64/all',
    format: 'base64',
    interval: 6
  },
  {
    name: 'Epodonios',
    url: 'https://raw.githubusercontent.com/Epodonios/v2ray-config/main/Sub1.txt',
    format: 'base64',
    interval: 6
  }
];

// 格式解析器
const PARSERS = {
  /**
   * Base64 编码的 URI 列表
   */
  base64(content) {
    const nodes = [];
    let decoded = content.trim();

    // 尝试 base64 解码
    try {
      decoded = atob(decoded.replace(/-/g, '+').replace(/_/g, '/'));
    } catch {
      // 已经是明文
    }

    const lines = decoded.split('\n').map(l => l.trim()).filter(Boolean);
    for (const line of lines) {
      const node = parseUri(line);
      if (node) nodes.push(node);
    }
    return nodes;
  },

  /**
   * 纯 URI 列表（非 base64）
   */
  'uri-list'(content) {
    const nodes = [];
    const lines = content.split('\n').map(l => l.trim()).filter(Boolean);
    for (const line of lines) {
      // 跳过注释
      if (line.startsWith('#') || line.startsWith('//')) continue;
      const node = parseUri(line);
      if (node) nodes.push(node);
    }
    return nodes;
  },

  /**
   * Clash YAML 格式
   */
  clash(content) {
    const nodes = [];
    // 简易提取 proxies 块
    const match = content.match(/proxies:\s*\n([\s\S]*?)(?=\n[a-zA-Z]|\n$)/);
    if (!match) return nodes;

    const entries = match[1].split(/\n\s*-\s+/).filter(Boolean);
    for (const entry of entries) {
      const cleaned = entry.replace(/^-\s+/, '');
      const fields = {};
      const lines = cleaned.split('\n');
      for (const line of lines) {
        const m = line.match(/^\s*(\w[\w-]*)\s*:\s*(?:"([^"]+)"|([^\s#]+))/);
        if (m) fields[m[1].trim()] = (m[2] ?? m[3]).trim();
      }
      if (fields.server && fields.port) {
        const type = (fields.type || '').toLowerCase();
        const protocolMap = {
          'socks5': 'socks5', 'socks': 'socks5',
          'http': 'http', 'https': 'https',
          'ss': 'socks5', 'shadowsocks': 'socks5',
          'vmess': 'socks5', 'vless': 'socks5',
          'trojan': 'socks5', 'hysteria': 'socks5',
          'hysteria2': 'socks5', 'tuic': 'socks5'
        };
        nodes.push({
          id: generateId(),
          name: fields.name || fields.server,
          protocol: protocolMap[type] || 'socks5',
          host: fields.server,
          port: parseInt(fields.port),
          _source: 'clash',
          _original: { type, ...fields }
        });
      }
    }
    return nodes;
  },

  /**
   * V2Ray JSON 格式
   */
  'v2ray-json'(content) {
    const nodes = [];
    try {
      const config = JSON.parse(content);
      const outbounds = config.outbounds || [];
      for (const ob of outbounds) {
        if (ob.protocol === 'freedom' || ob.protocol === 'blackhole') continue;
        const vnext = ob.settings?.vnext?.[0];
        const servers = ob.settings?.servers?.[0];
        if (vnext) {
          nodes.push({
            id: generateId(),
            name: ob.tag || vnext.address,
            protocol: 'socks5',
            host: vnext.address,
            port: vnext.port,
            _source: 'v2ray',
            _original: { protocol: ob.protocol, ...vnext }
          });
        } else if (servers) {
          nodes.push({
            id: generateId(),
            name: ob.tag || servers.address,
            protocol: ob.protocol === 'http' ? 'http' : 'socks5',
            host: servers.address,
            port: servers.port,
            _source: 'v2ray'
          });
        }
      }
    } catch {}
    return nodes;
  }
};

// ========== 公共 API ==========

/**
 * 从单个源抓取代理
 * @param {object} source - { name, url, format }
 * @param {number} timeoutMs - 超时时间
 * @returns {Promise<{ source: string, nodes: Array, error?: string }>}
 */
export async function fetchFromSource(source, timeoutMs = 15000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const resp = await fetch(source.url, {
      signal: controller.signal,
      headers: { 'Accept': 'text/plain, */*' }
    });
    clearTimeout(timer);

    if (!resp.ok) {
      return { source: source.name, nodes: [], error: `HTTP ${resp.status}` };
    }

    const content = await resp.text();
    const parser = PARSERS[source.format];
    if (!parser) {
      return { source: source.name, nodes: [], error: `未知格式: ${source.format}` };
    }

    const nodes = parser(content);
    return { source: source.name, nodes, count: nodes.length };
  } catch (err) {
    clearTimeout(timer);
    return {
      source: source.name,
      nodes: [],
      error: err.name === 'AbortError' ? '超时' : err.message
    };
  }
}

/**
 * 从所有配置的源批量抓取
 * @param {object} options
 * @param {number} options.concurrency - 并发数
 * @param {number} options.timeoutMs - 单源超时
 * @param {function} options.onProgress - 进度回调
 * @returns {Promise<{ allNodes: Array, results: Array, stats: object }>}
 */
export async function fetchFromAllSources(options = {}) {
  const {
    concurrency = 4,
    timeoutMs = 15000,
    onProgress = null
  } = options;

  const results = [];
  const queue = [...PROXY_SOURCES];
  let completed = 0;

  // 并发抓取
  const workers = [];
  for (let i = 0; i < Math.min(concurrency, queue.length); i++) {
    workers.push((async () => {
      while (queue.length > 0) {
        const source = queue.shift();
        const result = await fetchFromSource(source, timeoutMs);
        results.push(result);
        completed++;
        if (onProgress) {
          onProgress({
            completed,
            total: PROXY_SOURCES.length,
            source: source.name,
            count: result.nodes.length,
            error: result.error
          });
        }
      }
    })());
  }

  await Promise.all(workers);

  // 合并所有节点
  const allNodes = results.flatMap(r => r.nodes);

  // 去重（host:port）
  const seen = new Set();
  const uniqueNodes = [];
  for (const node of allNodes) {
    const key = `${node.host}:${node.port}`;
    if (!seen.has(key)) {
      seen.add(key);
      uniqueNodes.push(node);
    }
  }

  // 统计
  const stats = {
    sourcesTotal: PROXY_SOURCES.length,
    sourcesSuccess: results.filter(r => r.nodes.length > 0).length,
    sourcesFailed: results.filter(r => r.error).length,
    nodesTotal: allNodes.length,
    nodesUnique: uniqueNodes.length
  };

  return { allNodes: uniqueNodes, results, stats };
}

/**
 * 获取所有可用源列表
 */
export function getSources() {
  return PROXY_SOURCES.map(s => ({
    name: s.name,
    url: s.url,
    format: s.format,
    interval: s.interval
  }));
}

/**
 * 测试抓取到的节点可用性
 * @param {Array} nodes
 * @param {object} options
 * @returns {Promise<Array>} 带延迟信息的节点列表
 */
export async function testScrapedNodes(nodes, options = {}) {
  const { concurrency = 5, testUrl = 'https://www.google.com/generate_204', timeoutMs = 8000 } = options;
  const results = [];
  const queue = [...nodes];

  const workers = [];
  for (let i = 0; i < Math.min(concurrency, queue.length); i++) {
    workers.push((async () => {
      while (queue.length > 0) {
        const node = queue.shift();
        const start = Date.now();
        try {
          const controller = new AbortController();
          const timer = setTimeout(() => controller.abort(), timeoutMs);
          await fetch(testUrl, { method: 'HEAD', mode: 'no-cors', signal: controller.signal, cache: 'no-store' });
          clearTimeout(timer);
          results.push({ ...node, latency: Date.now() - start, reachable: true });
        } catch {
          results.push({ ...node, latency: -1, reachable: false });
        }
      }
    })());
  }

  await Promise.all(workers);
  return results.filter(n => n.reachable).sort((a, b) => a.latency - b.latency);
}

// ========== 内部工具 ==========

/**
 * 解析代理 URI
 */
function parseUri(uri) {
  uri = uri.trim();
  try {
    if (uri.startsWith('socks5://') || uri.startsWith('socks4://')) {
      const url = new URL(uri);
      return {
        id: generateId(),
        name: decodeURIComponent(url.hash?.slice(1) || url.hostname),
        protocol: url.protocol === 'socks5:' ? 'socks5' : 'socks4',
        host: url.hostname,
        port: parseInt(url.port) || 1080,
        _source: 'uri'
      };
    }
    if (uri.startsWith('http://') || uri.startsWith('https://')) {
      const url = new URL(uri);
      return {
        id: generateId(),
        name: decodeURIComponent(url.hash?.slice(1) || url.hostname),
        protocol: 'http',
        host: url.hostname,
        port: parseInt(url.port) || 80,
        _source: 'uri'
      };
    }
    if (uri.startsWith('ss://')) {
      return parseShadowsocks(uri);
    }
    if (uri.startsWith('vmess://')) {
      return parseVmess(uri);
    }
    if (uri.startsWith('vless://')) {
      return parseVless(uri);
    }
    if (uri.startsWith('trojan://')) {
      return parseTrojan(uri);
    }
    if (uri.startsWith('hysteria2://') || uri.startsWith('hy2://')) {
      return parseHysteria2(uri);
    }
  } catch {}
  return null;
}

function parseShadowsocks(uri) {
  const hashIdx = uri.indexOf('#');
  const name = hashIdx !== -1 ? decodeURIComponent(uri.slice(hashIdx + 1)) : 'SS';
  const main = hashIdx !== -1 ? uri.slice(0, hashIdx) : uri;
  const atIdx = main.indexOf('@');

  if (atIdx !== -1) {
    const userInfo = atob(main.slice(5, atIdx).replace(/-/g, '+').replace(/_/g, '/'));
    const [method, password] = userInfo.split(':');
    const serverPart = main.slice(atIdx + 1);
    const [host, port] = serverPart.split(':');
    return {
      id: generateId(), name, protocol: 'socks5',
      host, port: parseInt(port) || 1080,
      _source: 'ss', _original: { method, password }
    };
  } else {
    const decoded = atob(main.slice(5).replace(/-/g, '+').replace(/_/g, '/'));
    const [auth, server] = decoded.split('@');
    const [method, password] = auth.split(':');
    const [host, port] = server.split(':');
    return {
      id: generateId(), name, protocol: 'socks5',
      host, port: parseInt(port) || 1080,
      _source: 'ss', _original: { method, password }
    };
  }
}

function parseVmess(uri) {
  const decoded = atob(uri.slice(8));
  const vmess = JSON.parse(decoded);
  return {
    id: generateId(),
    name: vmess.ps || vmess.add || 'VMess',
    protocol: 'socks5',
    host: vmess.add,
    port: parseInt(vmess.port),
    _source: 'vmess',
    _original: { uuid: vmess.id, alterId: parseInt(vmess.aid) || 0, network: vmess.net, tls: vmess.tls }
  };
}

function parseVless(uri) {
  const url = new URL(uri);
  return {
    id: generateId(),
    name: decodeURIComponent(url.hash?.slice(1) || 'VLess'),
    protocol: 'socks5',
    host: url.hostname,
    port: parseInt(url.port) || 443,
    _source: 'vless',
    _original: { uuid: url.password, params: Object.fromEntries(url.searchParams) }
  };
}

function parseTrojan(uri) {
  const url = new URL(uri);
  return {
    id: generateId(),
    name: decodeURIComponent(url.hash?.slice(1) || 'Trojan'),
    protocol: 'socks5',
    host: url.hostname,
    port: parseInt(url.port) || 443,
    _source: 'trojan',
    _original: { password: url.password }
  };
}

function parseHysteria2(uri) {
  const url = new URL(uri);
  return {
    id: generateId(),
    name: decodeURIComponent(url.hash?.slice(1) || 'Hysteria2'),
    protocol: 'socks5',
    host: url.hostname,
    port: parseInt(url.port) || 443,
    _source: 'hysteria2',
    _original: { password: url.password, params: Object.fromEntries(url.searchParams) }
  };
}
