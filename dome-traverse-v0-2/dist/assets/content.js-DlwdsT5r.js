(function(){chrome.runtime.onMessage.addListener((t,r,n)=>(t.action==="get-page-info"&&n({url:location.href,host:location.hostname,title:document.title}),!0));const e=document.createElement("script");e.textContent=`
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
`;document.documentElement.prepend(e);e.remove();
})()
