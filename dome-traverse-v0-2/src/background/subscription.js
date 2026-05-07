/**
 * 订阅解析器
 * 支持 base64 编码的代理列表和规则订阅
 */

import { base64Decode, generateId } from '../shared/utils.js';

/**
 * 订阅类型
 */
export const SUB_TYPE = {
  PROXY: 'proxy',     // 代理节点订阅
  RULE: 'rule'        // 规则订阅
};

/**
 * 解析代理节点订阅
 * 支持格式：
 * - ss://  Shadowsocks
 * - vmess://  V2Ray
 * - trojan://  Trojan
 * - socks5://  SOCKS5
 * - http://  HTTP 代理
 * @param {string} content - 订阅内容（可能是 base64 编码）
 * @returns {Array} 代理节点列表
 */
export function parseProxySubscription(content) {
  // 尝试 base64 解码
  let decoded = base64Decode(content.trim());
  if (!decoded) decoded = content.trim();

  const lines = decoded.split('\n').map(l => l.trim()).filter(Boolean);
  const proxies = [];

  for (const line of lines) {
    const proxy = parseProxyUri(line);
    if (proxy) proxies.push(proxy);
  }

  return proxies;
}

/**
 * 解析规则订阅
 * 支持格式：每行一条规则，格式为 TYPE,PATTERN,ACTION
 * @param {string} content - 订阅内容
 * @returns {Array} 规则列表
 */
export function parseRuleSubscription(content) {
  let decoded = base64Decode(content.trim());
  if (!decoded) decoded = content.trim();

  const lines = decoded.split('\n').map(l => l.trim()).filter(Boolean);
  const rules = [];

  for (const line of lines) {
    // 跳过注释
    if (line.startsWith('#') || line.startsWith('//')) continue;

    const rule = parseRuleLine(line);
    if (rule) rules.push(rule);
  }

  return rules;
}

/**
 * 获取远程订阅内容
 * @param {string} url - 订阅 URL
 * @returns {Promise<string>} 订阅内容
 */
export async function fetchSubscription(url) {
  const response = await fetch(url, {
    headers: {
      'User-Agent': 'DomeTraverse/0.1.0'
    }
  });

  if (!response.ok) {
    throw new Error(`订阅获取失败: ${response.status} ${response.statusText}`);
  }

  return response.text();
}

// === 私有方法 ===

/**
 * 解析代理 URI
 */
function parseProxyUri(uri) {
  try {
    if (uri.startsWith('socks5://') || uri.startsWith('socks4://')) {
      return parseSocksUri(uri);
    }
    if (uri.startsWith('http://') || uri.startsWith('https://')) {
      return parseHttpUri(uri);
    }
    if (uri.startsWith('ss://')) {
      return parseShadowsocksUri(uri);
    }
    if (uri.startsWith('vmess://')) {
      return parseVmessUri(uri);
    }
    if (uri.startsWith('trojan://')) {
      return parseTrojanUri(uri);
    }
  } catch (e) {
    console.warn('[穹顶穿越] 代理 URI 解析失败:', uri, e);
  }
  return null;
}

function parseSocksUri(uri) {
  const url = new URL(uri);
  return {
    id: generateId(),
    name: decodeURIComponent(url.hash?.slice(1) || url.hostname),
    protocol: url.protocol === 'socks5:' ? 'socks5' : 'socks4',
    host: url.hostname,
    port: parseInt(url.port) || 1080,
    username: url.username || null,
    password: url.password || null
  };
}

function parseHttpUri(uri) {
  const url = new URL(uri);
  return {
    id: generateId(),
    name: decodeURIComponent(url.hash?.slice(1) || url.hostname),
    protocol: 'http',
    host: url.hostname,
    port: parseInt(url.port) || 80,
    username: url.username || null,
    password: url.password || null
  };
}

function parseShadowsocksUri(uri) {
  // ss://base64(method:password)@host:port#name
  // 或 ss://base64(method:password@host:port)#name
  try {
    const hashIdx = uri.indexOf('#');
    const name = hashIdx !== -1 ? decodeURIComponent(uri.slice(hashIdx + 1)) : 'SS节点';
    const main = hashIdx !== -1 ? uri.slice(0, hashIdx) : uri;

    const atIdx = main.indexOf('@');
    if (atIdx !== -1) {
      // 新格式 ss://base64(method:password)@host:port
      const userInfo = base64Decode(main.slice(5, atIdx));
      const [method, password] = (userInfo || '').split(':');
      const serverPart = main.slice(atIdx + 1);
      const [host, port] = serverPart.split(':');
      return {
        id: generateId(),
        name,
        protocol: 'socks5', // SS 本地通常监听 SOCKS5
        host,
        port: parseInt(port) || 1080,
        _ss: { method, password }
      };
    } else {
      // 旧格式 ss://base64(method:password@host:port)
      const decoded = base64Decode(main.slice(5));
      const [auth, server] = (decoded || '').split('@');
      const [method, password] = (auth || '').split(':');
      const [host, port] = (server || '').split(':');
      return {
        id: generateId(),
        name,
        protocol: 'socks5',
        host,
        port: parseInt(port) || 1080,
        _ss: { method, password }
      };
    }
  } catch {
    return null;
  }
}

function parseVmessUri(uri) {
  try {
    const decoded = base64Decode(uri.slice(8));
    const vmess = JSON.parse(decoded);
    return {
      id: generateId(),
      name: vmess.ps || vmess.add || 'VMess节点',
      protocol: 'socks5', // VMess 需要本地客户端
      host: vmess.add || '127.0.0.1',
      port: parseInt(vmess.port) || 1080,
      _vmess: {
        uuid: vmess.id,
        alterId: parseInt(vmess.aid) || 0,
        network: vmess.net || 'tcp',
        tls: vmess.tls || ''
      }
    };
  } catch {
    return null;
  }
}

function parseTrojanUri(uri) {
  try {
    const url = new URL(uri);
    return {
      id: generateId(),
      name: decodeURIComponent(url.hash?.slice(1) || 'Trojan节点'),
      protocol: 'socks5', // Trojan 需要本地客户端
      host: url.hostname,
      port: parseInt(url.port) || 443,
      _trojan: {
        password: url.password
      }
    };
  } catch {
    return null;
  }
}

/**
 * 解析规则行
 * 支持格式：
 * - DOMAIN,example.com,proxy
 * - DOMAIN-SUFFIX,example.com,direct
 * - KEYWORD,google,proxy
 * - IP-CIDR,192.168.0.0/16,direct
 */
function parseRuleLine(line) {
  const parts = line.split(',').map(s => s.trim());
  if (parts.length < 3) return null;

  const [type, pattern, action] = parts;
  const normalizedAction = action.toLowerCase() === 'proxy' ? 'proxy' : 'direct';

  const typeMap = {
    'DOMAIN': 'domain',
    'DOMAIN-SUFFIX': 'domain',
    'DOMAIN-KEYWORD': 'keyword',
    'KEYWORD': 'keyword',
    'IP-CIDR': 'cidr',
    'IP-CIDR6': 'cidr',
    'REGEX': 'regex'
  };

  const normalizedType = typeMap[type.toUpperCase()];
  if (!normalizedType) return null;

  return {
    type: normalizedType,
    pattern,
    action: normalizedAction
  };
}
