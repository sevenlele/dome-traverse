/**
 * 穹顶穿越 - DevTools 入口
 * 创建 DevTools 面板
 */

chrome.devtools.panels.create(
  '穹顶穿越',           // 面板标题
  null,                  // 图标（使用默认）
  'src/devtools/panel.html',  // 面板页面
  (panel) => {
    console.log('[穹顶穿越] DevTools 面板已创建');
  }
);
