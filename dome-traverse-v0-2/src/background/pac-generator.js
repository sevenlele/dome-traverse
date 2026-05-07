/**
 * PAC 脚本生成器
 * 根据规则组和代理配置动态生成 PAC 文件内容
 */

/**
 * 生成 PAC 脚本
 * @param {object} ruleGroup - 规则组 { id, name, rules: [...] }
 * @param {object} proxy - 代理配置 { protocol, host, port }
 * @returns {string} PAC 脚本内容
 */
export function generatePAC(ruleGroup, proxy) {
  if (!ruleGroup || !proxy) {
    return generateDirectPAC();
  }

  const rules = ruleGroup.rules || [];
  const proxyStr = buildProxyString(proxy);

  // 将规则分为代理规则和直连规则
  const proxyRules = rules.filter(r => r.action === 'proxy');
  const directRules = rules.filter(r => r.action === 'direct');

  // 生成匹配函数
  const proxyChecks = proxyRules.map((rule, i) => generateMatchCode(rule, `proxy`)).join('\n    ');
  const directChecks = directRules.map((rule, i) => generateMatchCode(rule, `direct`)).join('\n    ');

  return `
// 穹顶穿越 - PAC 自动生成
// 规则组: ${ruleGroup.name || '未命名'}
// 生成时间: ${new Date().toISOString()}
// 代理: ${proxyStr}

var proxyStr = "${proxyStr}";

function FindProxyForURL(url, host) {
  // localhost 和本地地址直连
  if (isPlainHostName(host) ||
      host === "localhost" ||
      host === "127.0.0.1" ||
      host === "::1" ||
      host.endsWith(".local")) {
    return "DIRECT";
  }

  // 内网地址直连
  if (isInNet(host, "10.0.0.0", "255.0.0.0") ||
      isInNet(host, "172.16.0.0", "255.240.0.0") ||
      isInNet(host, "192.168.0.0", "255.255.0.0")) {
    return "DIRECT";
  }

  // 直连规则（优先级高）
  ${directChecks || '// 无直连规则'}

  // 代理规则
  ${proxyChecks || '// 无代理规则'}

  // 默认直连
  return "DIRECT";
}
`.trim();
}

/**
 * 生成纯直连 PAC
 */
function generateDirectPAC() {
  return `
// 穹顶穿越 - 直连模式
function FindProxyForURL(url, host) {
  return "DIRECT";
}
`.trim();
}

/**
 * 构建代理字符串
 */
function buildProxyString(proxy) {
  const protocol = (proxy.protocol || 'socks5').toUpperCase();
  return `${protocol} ${proxy.host}:${proxy.port}`;
}

/**
 * 根据规则类型生成匹配代码
 */
function generateMatchCode(rule, label) {
  const returnVal = rule.action === 'proxy' ? `"PROXY_STR"` : `"DIRECT"`;

  switch (rule.type) {
    case 'domain':
      return `// ${label}: domain ${rule.pattern}
  if (dnsDomainIs(host, ".${rule.pattern}") || host === "${rule.pattern}") return ${rule.action === 'proxy' ? 'proxyStr' : '"DIRECT"'};
  if (shExpMatch(host, "*.${rule.pattern}")) return ${rule.action === 'proxy' ? 'proxyStr' : '"DIRECT"'};`;

    case 'keyword':
      return `// ${label}: keyword ${rule.pattern}
  if (url.indexOf("${rule.pattern}") !== -1) return ${rule.action === 'proxy' ? 'proxyStr' : '"DIRECT"'};`;

    case 'cidr': {
      const [range, bits] = rule.pattern.split('/');
      const mask = ~(2 ** (32 - parseInt(bits)) - 1);
      return `// ${label}: cidr ${rule.pattern}
  if (isInNet(host, "${range}", "${intToMask(mask)}")) return ${rule.action === 'proxy' ? 'proxyStr' : '"DIRECT"'};`;
    }

    case 'regex':
      return `// ${label}: regex ${rule.pattern}
  try { if (new RegExp("${rule.pattern.replace(/"/g, '\\"')}").test(url)) return ${rule.action === 'proxy' ? 'proxyStr' : '"DIRECT"'}; } catch(e) {}`;

    default:
      return `// ${label}: unknown type "${rule.type}"`;
  }
}

/**
 * 整数转子网掩码字符串
 */
function intToMask(int) {
  return [
    (int >>> 24) & 255,
    (int >>> 16) & 255,
    (int >>> 8) & 255,
    int & 255
  ].join('.');
}
