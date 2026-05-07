// 代理模式
export const PROXY_MODE = {
  DIRECT: 'direct',       // 直连
  GLOBAL: 'global',       // 全局代理
  RULE: 'rule',           // 规则模式（PAC）
  SYSTEM: 'system'        // 系统代理
};

// 代理协议
export const PROXY_PROTOCOL = {
  HTTP: 'http',
  HTTPS: 'https',
  SOCKS5: 'socks5',
  SOCKS4: 'socks4'
};

// 存储键名
export const STORAGE_KEYS = {
  CONFIG: 'dt_config',
  RULES: 'dt_rules',
  PROXIES: 'dt_proxies',
  SUBSCRIPTIONS: 'dt_subscriptions',
  CURRENT_MODE: 'dt_current_mode',
  ACTIVE_PROXY: 'dt_active_proxy',
  ACTIVE_RULE_GROUP: 'dt_active_rule_group'
};

// 默认配置
export const DEFAULT_CONFIG = {
  mode: PROXY_MODE.DIRECT,
  activeProxyId: null,
  activeRuleGroupId: 'default',
  autoSwitch: true,
  showBadge: true,
  enableShortcut: true,
  pacUpdateInterval: 24, // 小时
  theme: 'auto' // auto / light / dark
};

// 默认代理列表（内置可用节点）
export const DEFAULT_PROXIES = [
  {
    id: 'built-in-uk1',
    name: '🇬🇧 英国 V2CROSS-1',
    protocol: 'socks5',
    host: '82.198.246.233',
    port: 180
  },
  {
    id: 'built-in-uk2',
    name: '🇬🇧 英国 V2CROSS-2',
    protocol: 'socks5',
    host: '82.198.246.250',
    port: 180
  },
  {
    id: 'built-in-uk3',
    name: '🇬🇧 英国 V2CROSS-3',
    protocol: 'socks5',
    host: '82.198.246.9',
    port: 180
  },
  {
    id: 'built-in-ca',
    name: '🇨🇦 加拿大 SS',
    protocol: 'socks5',
    host: '144.217.164.29',
    port: 12000
  },
  {
    id: 'built-in-us',
    name: '🇺🇸 美国 SS',
    protocol: 'socks5',
    host: '15.204.247.49',
    port: 12000
  }
];

// 默认规则组
export const DEFAULT_RULE_GROUPS = [
  {
    id: 'default',
    name: '默认规则',
    rules: [
      // 直连国内常见域名
      { type: 'domain', pattern: 'baidu.com', action: 'direct' },
      { type: 'domain', pattern: 'taobao.com', action: 'direct' },
      { type: 'domain', pattern: 'jd.com', action: 'direct' },
      { type: 'domain', pattern: 'bilibili.com', action: 'direct' },
      { type: 'domain', pattern: 'qq.com', action: 'direct' },
      { type: 'domain', pattern: 'weixin.qq.com', action: 'direct' },
      { type: 'domain', pattern: 'zhihu.com', action: 'direct' },
      { type: 'domain', pattern: 'douyin.com', action: 'direct' },
      { type: 'domain', pattern: '163.com', action: 'direct' },
      { type: 'domain', pattern: 'sina.com', action: 'direct' },
      { type: 'domain', pattern: 'alipay.com', action: 'direct' },
      { type: 'domain', pattern: 'tmall.com', action: 'direct' },
      { type: 'domain', pattern: 'xiaomi.com', action: 'direct' },
      { type: 'domain', pattern: 'huawei.com', action: 'direct' },
      { type: 'domain', pattern: 'csdn.net', action: 'direct' },
      { type: 'domain', pattern: 'cnblogs.com', action: 'direct' },
      { type: 'domain', pattern: 'gitee.com', action: 'direct' },
      { type: 'domain', pattern: 'aliyun.com', action: 'direct' },
      { type: 'domain', pattern: 'tencent.com', action: 'direct' },
      { type: 'domain', pattern: 'weibo.com', action: 'direct' },
      // 代理常见域名
      { type: 'domain', pattern: 'google.com', action: 'proxy' },
      { type: 'domain', pattern: 'youtube.com', action: 'proxy' },
      { type: 'domain', pattern: 'twitter.com', action: 'proxy' },
      { type: 'domain', pattern: 'x.com', action: 'proxy' },
      { type: 'domain', pattern: 'facebook.com', action: 'proxy' },
      { type: 'domain', pattern: 'instagram.com', action: 'proxy' },
      { type: 'domain', pattern: 'wikipedia.org', action: 'proxy' },
      { type: 'domain', pattern: 'github.com', action: 'proxy' },
      { type: 'domain', pattern: 'stackoverflow.com', action: 'proxy' },
      { type: 'domain', pattern: 'reddit.com', action: 'proxy' },
      { type: 'domain', pattern: 'medium.com', action: 'proxy' },
      { type: 'domain', pattern: 'telegram.org', action: 'proxy' },
      { type: 'domain', pattern: 'whatsapp.com', action: 'proxy' },
      { type: 'domain', pattern: 'netflix.com', action: 'proxy' },
      { type: 'domain', pattern: 'spotify.com', action: 'proxy' },
      { type: 'domain', pattern: 'openai.com', action: 'proxy' },
      { type: 'domain', pattern: 'anthropic.com', action: 'proxy' },
      { type: 'domain', pattern: 'discord.com', action: 'proxy' },
      { type: 'domain', pattern: 'twitch.tv', action: 'proxy' },
      { type: 'domain', pattern: 'nytimes.com', action: 'proxy' },
      { type: 'domain', pattern: 'bbc.com', action: 'proxy' }
    ]
  }
];

// 图标颜色
export const ICON_COLORS = {
  [PROXY_MODE.DIRECT]: '#4CAF50',   // 绿色
  [PROXY_MODE.GLOBAL]: '#F44336',   // 红色
  [PROXY_MODE.RULE]: '#2196F3',     // 蓝色
  [PROXY_MODE.SYSTEM]: '#9E9E9E'    // 灰色
};

// 模式显示名
export const MODE_LABELS = {
  [PROXY_MODE.DIRECT]: '直连',
  [PROXY_MODE.GLOBAL]: '全局代理',
  [PROXY_MODE.RULE]: '规则模式',
  [PROXY_MODE.SYSTEM]: '系统代理'
};
