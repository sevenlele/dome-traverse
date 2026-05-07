/**
 * Clash/V2Ray 订阅解析器
 * 支持 Clash YAML 和 V2Ray JSON 订阅格式
 */

import { generateId } from '../shared/utils.js';

/**
 * 解析订阅内容（自动检测格式）
 * @param {string} content - 原始订阅内容
 * @returns {{ proxies: Array, rules: Array, format: string }}
 */
export function parseSubscription(content) {
  const trimmed = content.trim();

  // 检测格式
  if (trimmed.startsWith('{')) {
    return parseV2RayJson(trimmed);
  }
  if (trimmed.startsWith('proxies:') || trimmed.startsWith('Proxy:') || trimmed.includes('proxy-groups:')) {
    return parseClashYaml(trimmed);
  }
  // 尝试 base64
  if (/^[A-Za-z0-9+/=_\-]+$/.test(trimmed) && trimmed.length > 20) {
    try {
      const decoded = atob(trimmed.replace(/-/g, '+').replace(/_/g, '/'));
      if (decoded.startsWith('{')) return parseV2RayJson(decoded);
      if (decoded.includes('proxies:')) return parseClashYaml(decoded);
    } catch {}
  }

  return { proxies: [], rules: [], format: 'unknown' };
}

// ============================================================
//  Clash YAML 解析（轻量自研，不引入完整 YAML 库）
// ============================================================

/**
 * 解析 Clash 配置 YAML
 * 支持字段：proxies, proxy-groups, rules
 */
export function parseClashYaml(yaml) {
  const result = { proxies: [], rules: [], format: 'clash' };

  // 提取 proxies 块
  const proxiesBlock = extractYamlBlock(yaml, 'proxies') || extractYamlBlock(yaml, 'Proxy');
  if (proxiesBlock) {
    result.proxies = parseClashProxies(proxiesBlock);
  }

  // 提取 proxy-groups 块
  const groupsBlock = extractYamlBlock(yaml, 'proxy-groups') || extractYamlBlock(yaml, 'Proxy Group');
  if (groupsBlock) {
    result.proxyGroups = parseClashProxyGroups(groupsBlock);
  }

  // 提取 rules 块
  const rulesBlock = extractYamlBlock(yaml, 'rules') || extractYamlBlock(yaml, 'Rule');
  if (rulesBlock) {
    result.rules = parseClashRules(rulesBlock);
  }

  return result;
}

/**
 * 提取 YAML 块（简易解析器）
 */
function extractYamlBlock(yaml, key) {
  // 匹配 "key:" 开头，提取到下一个同级 key 或文件末尾
  const regex = new RegExp(`^${key}:\\s*$`, 'm');
  const match = yaml.match(regex);
  if (!match) return null;

  const startIdx = match.index + match[0].length;
  const lines = yaml.slice(startIdx).split('\n');
  const blockLines = [];
  const baseIndent = -1;

  for (const line of lines) {
    // 空行跳过
    if (line.trim() === '') {
      blockLines.push(line);
      continue;
    }
    // 检测缩进：如果缩进级别 <= 0 且不是空行，说明到了下一个顶级 key
    const indent = line.search(/\S/);
    if (indent === 0 && !line.trim().startsWith('-')) {
      break; // 下一个顶级 key
    }
    blockLines.push(line);
  }

  return blockLines.join('\n').trim();
}

/**
 * 解析 Clash proxies 列表
 */
function parseClashProxies(block) {
  const proxies = [];
  // 按 "- " 分割条目，处理首条带前导 "- " 的情况
  const entries = block.split(/\n\s*-\s+/).filter(Boolean);

  for (const entry of entries) {
    // 去掉可能残留的前导 "- "
    const cleaned = entry.replace(/^-\s+/, '');
    const proxy = parseClashProxyEntry(cleaned);
    if (proxy) proxies.push(proxy);
  }

  return proxies;
}

function parseClashProxyEntry(entry) {
  const fields = {};
  const lines = entry.split('\n');

  for (const line of lines) {
    // 支持带引号和不带引号的值
    const m = line.match(/^\s*(\w[\w-]*)\s*:\s*(?:"([^"]+)"|([^\s#][^\s#]*))/);
    if (m) {
      fields[m[1].trim()] = (m[2] ?? m[3]).trim();
    }
  }

  if (!fields.server || !fields.port) return null;

  const type = (fields.type || '').toLowerCase();
  const protocolMap = {
    'socks5': 'socks5',
    'socks': 'socks5',
    'http': 'http',
    'https': 'https',
    'ss': 'socks5',        // Shadowsocks → 本地需要客户端
    'shadowsocks': 'socks5',
    'vmess': 'socks5',
    'trojan': 'socks5',
    'hysteria': 'socks5',
    'hysteria2': 'socks5',
    'tuic': 'socks5',
    'wireguard': 'socks5'
  };

  return {
    id: generateId(),
    name: fields.name || fields.server,
    protocol: protocolMap[type] || 'socks5',
    host: fields.server,
    port: parseInt(fields.port),
    // 保留原始配置（用于高级功能）
    _clash: {
      type,
      password: fields.password || fields.uuid || null,
      cipher: fields.cipher || null,
      udp: fields.udp === 'true' || fields.udp === true,
      tls: fields.tls === 'true' || fields.tls === true,
      sni: fields.sni || fields.servername || null,
      'skip-cert-verify': fields['skip-cert-verify'] === 'true',
      network: fields.network || null,
      wsPath: fields['ws-path'] || null,
      wsHeaders: fields['ws-headers'] || null,
      alterId: parseInt(fields['alter-id']) || 0
    }
  };
}

/**
 * 解析 Clash proxy-groups
 */
function parseClashProxyGroups(block) {
  const groups = [];
  const entries = block.split(/\n\s*-\s+/).filter(Boolean);

  for (const entry of entries) {
    const group = {};
    const lines = entry.split('\n');

    for (const line of lines) {
      const m = line.match(/^\s*(\w[\w-]*)\s*:\s*(.+)/);
      if (m) {
        const key = m[1].trim();
        let value = m[2].trim();
        // 解析列表值 [a, b, c]
        if (value.startsWith('[') && value.endsWith(']')) {
          value = value.slice(1, -1).split(',').map(s => s.trim());
        }
        group[key] = value;
      }
    }

    if (group.name) groups.push(group);
  }

  return groups;
}

/**
 * 解析 Clash rules
 */
function parseClashRules(block) {
  const rules = [];
  const lines = block.split('\n');

  for (const line of lines) {
    const m = line.match(/^\s*-\s+(\w[\w-]*)\s*,\s*(.+?)\s*,\s*(\S+)/);
    if (m) {
      const [, type, pattern, proxy] = m;
      const typeMap = {
        'DOMAIN': 'domain',
        'DOMAIN-SUFFIX': 'domain',
        'DOMAIN-KEYWORD': 'keyword',
        'IP-CIDR': 'cidr',
        'IP-CIDR6': 'cidr',
        'GEOIP': 'cidr',
        'MATCH': 'default'
      };

      const normalizedType = typeMap[type.toUpperCase()];
      if (normalizedType === 'default') {
        // MATCH 规则作为默认动作
        rules.push({ type: 'default', pattern: '*', action: proxy === 'DIRECT' ? 'direct' : 'proxy', _proxy: proxy });
      } else if (normalizedType) {
        rules.push({
          type: normalizedType,
          pattern: pattern.trim(),
          action: proxy === 'DIRECT' ? 'direct' : 'proxy',
          _proxy: proxy
        });
      }
    }
  }

  return rules;
}

// ============================================================
//  V2Ray JSON 解析
// ============================================================

/**
 * 解析 V2Ray 配置 JSON
 */
export function parseV2RayJson(json) {
  const result = { proxies: [], rules: [], format: 'v2ray' };

  try {
    const config = typeof json === 'string' ? JSON.parse(json) : json;

    // 提取 outbounds（V2Ray/Xray 格式）
    if (config.outbounds) {
      for (const outbound of config.outbounds) {
        if (outbound.protocol === 'freedom' || outbound.protocol === 'blackhole') continue;
        const proxy = parseV2RayOutbound(outbound);
        if (proxy) result.proxies.push(proxy);
      }
    }

    // 提取路由规则
    if (config.routing?.rules) {
      for (const rule of config.routing.rules) {
        const parsed = parseV2RayRoutingRule(rule);
        if (parsed) result.rules.push(...parsed);
      }
    }
  } catch (e) {
    console.warn('[穹顶穿越] V2Ray JSON 解析失败:', e);
  }

  return result;
}

function parseV2RayOutbound(outbound) {
  const settings = outbound.settings || {};
  const vnext = settings.vnext?.[0];
  const servers = settings.servers?.[0];

  if (vnext) {
    // VMess / VLess
    return {
      id: generateId(),
      name: outbound.tag || vnext.address,
      protocol: 'socks5',
      host: vnext.address,
      port: vnext.port,
      _v2ray: {
        protocol: outbound.protocol,
        uuid: vnext.users?.[0]?.id,
        alterId: vnext.users?.[0]?.alterId,
        security: vnext.users?.[0]?.security || 'auto'
      }
    };
  }

  if (servers) {
    // SOCKS / HTTP
    return {
      id: generateId(),
      name: outbound.tag || servers.address,
      protocol: outbound.protocol === 'http' ? 'http' : 'socks5',
      host: servers.address,
      port: servers.port,
      username: servers.users?.[0]?.user,
      password: servers.users?.[0]?.pass
    };
  }

  return null;
}

function parseV2RayRoutingRule(rule) {
  const results = [];
  const action = rule.outboundTag === 'direct' ? 'direct' : 'proxy';

  if (rule.domain) {
    for (const d of rule.domain) {
      if (d.startsWith('domain:')) {
        results.push({ type: 'domain', pattern: d.slice(7), action });
      } else if (d.startsWith('regexp:')) {
        results.push({ type: 'regex', pattern: d.slice(7), action });
      } else if (d.includes('keyword:') || d.includes('.')) {
        results.push({ type: 'domain', pattern: d.replace('keyword:', ''), action });
      }
    }
  }

  if (rule.ip) {
    for (const ip of rule.ip) {
      if (ip.includes('/')) {
        results.push({ type: 'cidr', pattern: ip, action });
      }
    }
  }

  return results;
}
