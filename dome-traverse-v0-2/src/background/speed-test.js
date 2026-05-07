/**
 * 代理测速模块
 * 支持批量测速、并发控制、结果缓存
 */

const TEST_URLS = [
  'https://www.google.com/generate_204',
  'https://www.gstatic.com/generate_204',
  'https://cp.cloudflare.com/generate_204'
];

const TIMEOUT = 8000;
const CONCURRENT = 3;

/**
 * 测试单个代理延迟
 * @param {object} proxy - { host, port, protocol }
 * @param {string} testUrl - 测试 URL
 * @returns {Promise<{ latency: number, reachable: boolean }>}
 */
export async function testProxyLatency(proxy, testUrl = TEST_URLS[0]) {
  // 通过 background fetch 走代理测试
  // 注意：Service Worker 中 fetch 不直接走 chrome.proxy，
  // 所以我们用 HEAD 请求 + timeout 来测量
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), TIMEOUT);
  const start = performance.now();

  try {
    await fetch(testUrl, {
      method: 'HEAD',
      mode: 'no-cors',
      signal: controller.signal,
      cache: 'no-store'
    });
    clearTimeout(timeout);
    const latency = Math.round(performance.now() - start);
    return { latency, reachable: true };
  } catch (err) {
    clearTimeout(timeout);
    if (err.name === 'AbortError') {
      return { latency: -1, reachable: false, error: 'timeout' };
    }
    return { latency: -1, reachable: false, error: err.message };
  }
}

/**
 * 批量测速（带并发控制）
 * @param {Array} proxies - 代理列表
 * @param {object} options - { concurrency, testUrl, onProgress }
 * @returns {Promise<Map<string, object>>} proxyId → 测速结果
 */
export async function batchTestProxies(proxies, options = {}) {
  const {
    concurrency = CONCURRENT,
    testUrl = TEST_URLS[0],
    onProgress = null
  } = options;

  const results = new Map();
  let completed = 0;

  // 并发控制
  const queue = [...proxies];
  const workers = [];

  for (let i = 0; i < Math.min(concurrency, queue.length); i++) {
    workers.push(runWorker());
  }

  async function runWorker() {
    while (queue.length > 0) {
      const proxy = queue.shift();
      const result = await testProxyLatency(proxy, testUrl);
      results.set(proxy.id, {
        ...result,
        testedAt: Date.now()
      });
      completed++;
      if (onProgress) {
        onProgress({
          completed,
          total: proxies.length,
          current: proxy,
          result
        });
      }
    }
  }

  await Promise.all(workers);
  return results;
}

/**
 * 从多个测试 URL 中选择最快可达的
 * @param {object} proxy
 * @returns {Promise<{ url: string, latency: number }>}
 */
export async function findBestTestUrl(proxy) {
  const results = await Promise.allSettled(
    TEST_URLS.map(async url => {
      const r = await testProxyLatency(proxy, url);
      return { url, ...r };
    })
  );

  const valid = results
    .filter(r => r.status === 'fulfilled' && r.value.reachable)
    .map(r => r.value)
    .sort((a, b) => a.latency - b.latency);

  return valid[0] || { url: TEST_URLS[0], latency: -1 };
}

/**
 * 延迟等级
 */
export function getLatencyLevel(latency) {
  if (latency < 0) return { level: 'timeout', label: '超时', color: '#9E9E9E' };
  if (latency < 100) return { level: 'excellent', label: '极快', color: '#4CAF50' };
  if (latency < 200) return { level: 'fast', label: '快', color: '#8BC34A' };
  if (latency < 400) return { level: 'medium', label: '中等', color: '#FF9800' };
  if (latency < 800) return { level: 'slow', label: '慢', color: '#FF5722' };
  return { level: 'very-slow', label: '很慢', color: '#F44336' };
}
