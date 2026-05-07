# 🛡️ 穹顶穿越 (DomeTraverse)

一款轻量、快速、智能的 Chrome 浏览器代理管理插件。

> 穿透穹顶，自由互联

## ✨ 功能特性

- **三种代理模式** — 直连 / 规则(PAC) / 全局代理，一键切换
- **多协议支持** — SOCKS5 / SOCKS4 / HTTP / HTTPS
- **智能分流** — 基于域名、关键词、CIDR、正则的规则匹配
- **订阅管理** — 支持远程代理节点和规则订阅（base64 / Clash / V2Ray）
- **快捷键** — Alt+Shift+P 切换代理，Alt+Shift+S 快速切换模式
- **配置导入导出** — JSON 格式备份恢复
- **延迟测试** — 测试代理节点响应速度
- **深色主题** — 默认深色 UI，护眼且美观

## 🚀 快速开始

### 开发模式

```bash
# 安装依赖
npm install

# 启动开发服务器（支持热更新）
npm run dev
```

### 构建发布

```bash
# 构建生产版本
npm run build

# 打包为 ZIP（用于 Chrome Web Store 提交）
npm run package
```

### 加载到 Chrome

1. 打开 `chrome://extensions/`
2. 开启「开发者模式」
3. 点击「加载已解压的扩展程序」
4. 选择 `dist/` 目录

## 📁 项目结构

```
dome-traverse/
├── manifest.json              # Manifest V3 配置
├── src/
│   ├── background/            # Service Worker
│   │   ├── service-worker.js  # 主入口
│   │   ├── proxy-engine.js    # 代理切换引擎
│   │   ├── rule-engine.js     # 规则匹配引擎
│   │   ├── pac-generator.js   # PAC 脚本生成器
│   │   ├── config-store.js    # 配置存储
│   │   └── subscription.js    # 订阅解析器
│   ├── popup/                 # 弹出面板
│   │   ├── index.html
│   │   └── App.jsx
│   ├── options/               # 设置页面
│   │   ├── index.html
│   │   └── App.jsx
│   ├── shared/                # 公共模块
│   │   ├── constants.js
│   │   └── utils.js
│   └── assets/                # 静态资源
├── scripts/
│   └── build.js               # 构建脚本
└── vite.config.js
```

## 🏗️ 技术栈

| 层 | 选型 |
|----|------|
| 清单 | Manifest V3 |
| UI | Preact (3KB) |
| 构建 | Vite + CRXJS |
| 存储 | chrome.storage API |
| 代理 | chrome.proxy API |

## 📋 快捷键

| 快捷键 | 功能 |
|--------|------|
| `Alt+Shift+P` | 切换代理开/关 |
| `Alt+Shift+S` | 快速切换下一模式 |

## 📄 License

MIT
