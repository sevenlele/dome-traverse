/**
 * 工具函数集
 */

/**
 * 生成唯一 ID
 */
export function generateId() {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
}

/**
 * 域名匹配（支持通配符和子域名）
 * @param {string} pattern - 匹配模式 (e.g., "google.com", "*.google.com")
 * @param {string} host - 目标主机名
 * @returns {boolean}
 */
export function matchDomain(pattern, host) {
  if (!pattern || !host) return false;

  pattern = pattern.toLowerCase().trim();
  host = host.toLowerCase().trim();

  // 通配符模式 *.example.com
  if (pattern.startsWith('*.')) {
    const suffix = pattern.slice(1); // .google.com
    return host.endsWith(suffix);
  }

  // 精确匹配
  if (pattern === host) return true;

  // 子域名匹配: pattern "google.com" 匹配 "www.google.com", "mail.google.com"
  return host.endsWith('.' + pattern);
}

/**
 * CIDR 匹配
 * @param {string} cidr - CIDR 表示法 (e.g., "192.168.0.0/16")
 * @param {string} ip - 目标 IP
 * @returns {boolean}
 */
export function matchCIDR(cidr, ip) {
  const [range, bits] = cidr.split('/');
  const mask = ~(2 ** (32 - parseInt(bits)) - 1);
  const rangeInt = ipToInt(range);
  const ipInt = ipToInt(ip);
  return (rangeInt & mask) === (ipInt & mask);
}

function ipToInt(ip) {
  return ip.split('.').reduce((acc, octet) => (acc << 8) + parseInt(octet), 0) >>> 0;
}

/**
 * URL 关键词匹配
 * @param {string} keyword
 * @param {string} url
 * @returns {boolean}
 */
export function matchKeyword(keyword, url) {
  return url.toLowerCase().includes(keyword.toLowerCase());
}

/**
 * 正则匹配
 * @param {string} pattern - 正则表达式字符串
 * @param {string} text
 * @returns {boolean}
 */
export function matchRegex(pattern, text) {
  try {
    return new RegExp(pattern, 'i').test(text);
  } catch {
    return false;
  }
}

/**
 * 安全解析 JSON
 */
export function safeJsonParse(str, fallback = null) {
  try {
    return JSON.parse(str);
  } catch {
    return fallback;
  }
}

/**
 * Base64 解码（支持 UTF-8）
 */
export function base64Decode(str) {
  try {
    // 处理标准 base64 和 URL-safe base64
    let base64 = str.replace(/-/g, '+').replace(/_/g, '/');
    // 补齐 padding
    while (base64.length % 4) base64 += '=';
    const bytes = Uint8Array.from(atob(base64), c => c.charCodeAt(0));
    return new TextDecoder().decode(bytes);
  } catch {
    return null;
  }
}

/**
 * 延迟
 */
export function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * 防抖
 */
export function debounce(fn, delay = 300) {
  let timer;
  return (...args) => {
    clearTimeout(timer);
    timer = setTimeout(() => fn(...args), delay);
  };
}

/**
 * 格式化日期
 */
export function formatDate(ts) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')} ${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

/**
 * 将 host 提取为域名（去掉子域名）
 */
export function extractRootDomain(host) {
  const parts = host.split('.');
  if (parts.length <= 2) return host;
  // 处理 .co.uk, .com.cn 等
  const twoPartTlds = ['co.uk', 'com.cn', 'com.tw', 'com.hk', 'co.jp', 'co.kr', 'com.au'];
  const lastTwo = parts.slice(-2).join('.');
  if (twoPartTlds.includes(lastTwo)) {
    return parts.slice(-3).join('.');
  }
  return lastTwo;
}
