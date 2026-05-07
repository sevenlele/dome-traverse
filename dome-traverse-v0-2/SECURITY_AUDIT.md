# 穹顶穿越 - 安全审查报告

审查日期：2026-05-08
审查版本：v0.1.0

## 1. 权限审查

### 当前权限
```json
"permissions": ["proxy", "storage", "alarms", "tabs", "activeTab"],
"host_permissions": ["<all_urls>"]
```

### 权限必要性

| 权限 | 必要性 | 说明 |
|------|--------|------|
| `proxy` | ✅ 必须 | 核心功能：设置代理 |
| `storage` | ✅ 必须 | 存储配置、规则、代理列表 |
| `alarms` | ✅ 必须 | 定时刷新订阅 |
| `tabs` | ⚠️ 可优化 | 用于打开设置页，可改为 `tabs.create` 无需权限 |
| `activeTab` | ✅ 推荐 | 获取当前标签页信息 |
| `<all_urls>` | ⚠️ 可优化 | Content Script 注入范围，可缩小为特定域名 |

### 优化建议
1. **移除 `tabs` 权限**：`chrome.tabs.create()` 和 `chrome.runtime.openOptionsPage()` 不需要 `tabs` 权限
2. **缩小 `host_permissions`**：Content Script 不需要注入所有网站，可移除 content_scripts 或限制为特定域名

## 2. Content Security Policy (CSP)

### 当前状态
- ✅ 无 `eval()` 使用
- ✅ 无内联脚本（除 DevTools panel.html）
- ✅ 无远程代码加载
- ⚠️ DevTools panel.html 包含内联 `<style>` 和 `<script>` 标签

### 建议
- DevTools panel.html 的内联样式可接受（Chrome 允许）
- panel.js 使用 IIFE 模式，无安全风险

## 3. 数据安全

### 存储分析
| 数据 | 存储位置 | 敏感度 | 分析 |
|------|----------|--------|------|
| 代理配置 | chrome.storage.local | 中 | 包含代理地址和端口 |
| 代理密码 | chrome.storage.local | 高 | SS/VMess 密码（如有） |
| 规则列表 | chrome.storage.local | 低 | 公开规则 |
| 订阅 URL | chrome.storage.local | 中 | 订阅链接可能含 token |

### 安全措施
- ✅ 所有数据存储在 chrome.storage.local（本地，不上传）
- ✅ 无网络请求到第三方服务器（除用户配置的订阅 URL）
- ✅ 无数据收集或分析
- ✅ 无远程代码执行

### 建议
1. 对存储的代理密码做加密处理（可选，Chrome storage 本身有保护）
2. 订阅 URL 中的 token 在日志中脱敏

## 4. 网络安全

### 网络请求分析
| 请求目标 | 用途 | 安全性 |
|----------|------|--------|
| 用户配置的订阅 URL | 拉取订阅 | ✅ 用户主动配置 |
| 测试 URL (google.com/generate_204) | 延迟测试 | ✅ 公开 URL |
| 代理服务器 | 代理流量 | ✅ 用户主动配置 |

### 安全措施
- ✅ 无硬编码的外部 URL
- ✅ 无自动上报或遥测
- ✅ fetch 请求使用 AbortController 超时控制

## 5. 代码安全

### 审查结果
- ✅ 无 `eval()` 或 `Function()` 动态执行
- ✅ 无 `innerHTML` 赋值（使用 Preact JSX 自动转义）
- ✅ 正则表达式无 ReDoS 风险（均为简单模式）
- ✅ JSON.parse 使用 try-catch 包裹
- ✅ 无原型链污染风险
- ✅ 无文件系统访问

### 已知限制
- PAC 脚本生成使用字符串拼接（安全，因为规则来自用户输入）
- YAML 解析为自研轻量实现，非完整 YAML 解析器（对常见格式足够）

## 6. Manifest V3 合规性

- ✅ 使用 Service Worker（非 Background Page）
- ✅ 无远程代码托管
- ✅ 无 `unsafe-eval` CSP
- ✅ 最小权限原则（待优化 tabs 权限）

## 7. 总结

| 类别 | 评级 | 说明 |
|------|------|------|
| 权限 | ⚠️ 良好 | 可移除 tabs 权限 |
| CSP | ✅ 通过 | 无违规 |
| 数据安全 | ✅ 通过 | 本地存储，无泄露 |
| 网络安全 | ✅ 通过 | 无第三方请求 |
| 代码安全 | ✅ 通过 | 无注入风险 |
| MV3 合规 | ✅ 通过 | 符合规范 |

### 优先修复项
1. [ ] 移除 `tabs` 权限（低风险，优化审核通过率）
2. [ ] 评估是否需要 `host_permissions: <all_urls>`（可移除 content_scripts）
