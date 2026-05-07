/**
 * 穹顶穿越 - Content Script
 * 注入到网页中，用于标记请求路由类型
 */

// 监听来自 background 的消息
chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (message.action === 'get-page-info') {
    sendResponse({
      url: location.href,
      host: location.hostname,
      title: document.title
    });
  }
  return true;
});

// 在页面头部注入标记脚本（用于 fetch/XHR 拦截）
const script = document.createElement('script');
script.textContent = `
(function() {
  // 拦截 fetch
  const originalFetch = window.fetch;
  window.fetch = function(...args) {
    const url = typeof args[0] === 'string' ? args[0] : args[0]?.url || '';
    return originalFetch.apply(this, args).then(response => {
      // 标记响应（通过自定义 header 检测）
      return response;
    });
  };

  // 拦截 XMLHttpRequest
  const originalOpen = XMLHttpRequest.prototype.open;
  XMLHttpRequest.prototype.open = function(method, url, ...rest) {
    this._domeTraverseUrl = url;
    return originalOpen.apply(this, [method, url, ...rest]);
  };
})();
`;
document.documentElement.prepend(script);
script.remove();
