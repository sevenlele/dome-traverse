/**
 * 穹顶穿越 - 单元测试
 */

import { describe, it, expect } from 'vitest';
import {
  matchDomain,
  matchCIDR,
  matchKeyword,
  matchRegex,
  generateId,
  base64Decode,
  extractRootDomain
} from '../src/shared/utils.js';

import { generatePAC } from '../src/background/pac-generator.js';
import { ruleEngine } from '../src/background/rule-engine.js';
import { parseSubscription, parseClashYaml, parseV2RayJson } from '../src/background/clash-parser.js';
import { parseProxySubscription, parseRuleSubscription } from '../src/background/subscription.js';
import { getLatencyLevel } from '../src/background/speed-test.js';

// ==================== utils.js ====================

describe('matchDomain', () => {
  it('精确匹配', () => {
    expect(matchDomain('google.com', 'google.com')).toBe(true);
    expect(matchDomain('google.com', 'example.com')).toBe(false);
  });

  it('子域名匹配', () => {
    expect(matchDomain('google.com', 'www.google.com')).toBe(true);
    expect(matchDomain('google.com', 'mail.google.com')).toBe(true);
    expect(matchDomain('google.com', 'google.com')).toBe(true);
  });

  it('通配符匹配', () => {
    expect(matchDomain('*.google.com', 'www.google.com')).toBe(true);
    expect(matchDomain('*.google.com', 'google.com')).toBe(false);
    expect(matchDomain('*.google.com', 'a.b.google.com')).toBe(true);
  });

  it('空值处理', () => {
    expect(matchDomain('', 'google.com')).toBe(false);
    expect(matchDomain('google.com', '')).toBe(false);
    expect(matchDomain(null, 'google.com')).toBe(false);
  });
});

describe('matchCIDR', () => {
  it('匹配内网地址', () => {
    expect(matchCIDR('192.168.0.0/16', '192.168.1.1')).toBe(true);
    expect(matchCIDR('192.168.0.0/16', '10.0.0.1')).toBe(false);
  });

  it('匹配 /24', () => {
    expect(matchCIDR('10.0.1.0/24', '10.0.1.50')).toBe(true);
    expect(matchCIDR('10.0.1.0/24', '10.0.2.1')).toBe(false);
  });
});

describe('matchKeyword', () => {
  it('关键词匹配', () => {
    expect(matchKeyword('google', 'https://www.google.com/search')).toBe(true);
    expect(matchKeyword('GOOGLE', 'https://www.google.com')).toBe(true);
    expect(matchKeyword('facebook', 'https://www.google.com')).toBe(false);
  });
});

describe('matchRegex', () => {
  it('正则匹配', () => {
    expect(matchRegex('\\.google\\.com$', 'www.google.com')).toBe(true);
    expect(matchRegex('^https?://', 'https://example.com')).toBe(true);
  });

  it('无效正则不崩溃', () => {
    expect(matchRegex('[invalid', 'test')).toBe(false);
  });
});

describe('base64Decode', () => {
  it('标准 base64', () => {
    const encoded = btoa('hello world');
    expect(base64Decode(encoded)).toBe('hello world');
  });

  it('URL-safe base64', () => {
    // 替换 +/ 为 -_
    const encoded = btoa('test+data/here').replace(/\+/g, '-').replace(/\//g, '_');
    expect(base64Decode(encoded)).toBe('test+data/here');
  });

  it('无效输入返回 null', () => {
    expect(base64Decode('!!!invalid')).toBe(null);
  });
});

describe('extractRootDomain', () => {
  it('普通域名', () => {
    expect(extractRootDomain('www.google.com')).toBe('google.com');
    expect(extractRootDomain('mail.google.com')).toBe('google.com');
  });

  it('双后缀 TLD', () => {
    expect(extractRootDomain('www.bbc.co.uk')).toBe('bbc.co.uk');
    expect(extractRootDomain('news.qq.com.cn')).toBe('qq.com.cn');
  });

  it('裸域名', () => {
    expect(extractRootDomain('google.com')).toBe('google.com');
  });
});

describe('generateId', () => {
  it('生成唯一 ID', () => {
    const ids = new Set();
    for (let i = 0; i < 100; i++) ids.add(generateId());
    expect(ids.size).toBe(100);
  });

  it('ID 是字符串', () => {
    expect(typeof generateId()).toBe('string');
    expect(generateId().length).toBeGreaterThan(0);
  });
});

// ==================== pac-generator.js ====================

describe('generatePAC', () => {
  it('生成有效 PAC 脚本', () => {
    const ruleGroup = {
      name: 'test',
      rules: [
        { type: 'domain', pattern: 'google.com', action: 'proxy' },
        { type: 'domain', pattern: 'baidu.com', action: 'direct' }
      ]
    };
    const proxy = { protocol: 'socks5', host: '127.0.0.1', port: 1080 };

    const pac = generatePAC(ruleGroup, proxy);
    expect(pac).toContain('FindProxyForURL');
    expect(pac).toContain('google.com');
    expect(pac).toContain('baidu.com');
    expect(pac).toContain('SOCKS5');
  });

  it('无规则时生成直连 PAC', () => {
    const pac = generatePAC(null, null);
    expect(pac).toContain('DIRECT');
    expect(pac).toContain('FindProxyForURL');
  });

  it('包含 localhost 直连', () => {
    const pac = generatePAC({ name: 'test', rules: [] }, { protocol: 'http', host: '1.2.3.4', port: 8080 });
    expect(pac).toContain('localhost');
    expect(pac).toContain('127.0.0.1');
  });
});

// ==================== rule-engine.js ====================

describe('ruleEngine', () => {
  const ruleGroup = {
    rules: [
      { type: 'domain', pattern: 'google.com', action: 'proxy' },
      { type: 'domain', pattern: 'baidu.com', action: 'direct' },
      { type: 'keyword', pattern: 'youtube', action: 'proxy' },
      { type: 'regex', pattern: '\\.cn$', action: 'direct' }
    ]
  };

  it('域名规则匹配', () => {
    const r = ruleEngine.match(ruleGroup, 'https://www.google.com', 'www.google.com');
    expect(r.action).toBe('proxy');
  });

  it('关键词规则匹配', () => {
    const r = ruleEngine.match(ruleGroup, 'https://www.youtube.com/watch', 'www.youtube.com');
    expect(r.action).toBe('proxy');
  });

  it('正则规则匹配', () => {
    const r = ruleEngine.match(ruleGroup, 'https://example.cn', 'example.cn');
    expect(r.action).toBe('direct');
  });

  it('无匹配时默认直连', () => {
    const r = ruleEngine.match(ruleGroup, 'https://unknown.site', 'unknown.site');
    expect(r.action).toBe('direct');
  });

  it('规则验证 - 有效', () => {
    const r = ruleEngine.validateRule({ type: 'domain', pattern: 'google.com', action: 'proxy' });
    expect(r.valid).toBe(true);
  });

  it('规则验证 - 缺少字段', () => {
    const r = ruleEngine.validateRule({ type: 'domain' });
    expect(r.valid).toBe(false);
    expect(r.errors.length).toBeGreaterThan(0);
  });
});

// ==================== subscription.js ====================

describe('parseProxySubscription', () => {
  it('解析 SOCKS5 URI', () => {
    const content = 'socks5://user:pass@1.2.3.4:1080#MyProxy';
    const proxies = parseProxySubscription(content);
    expect(proxies.length).toBe(1);
    expect(proxies[0].protocol).toBe('socks5');
    expect(proxies[0].host).toBe('1.2.3.4');
    expect(proxies[0].port).toBe(1080);
    expect(proxies[0].name).toBe('MyProxy');
  });

  it('解析 HTTP URI', () => {
    const content = 'http://proxy.example.com:8080';
    const proxies = parseProxySubscription(content);
    expect(proxies.length).toBe(1);
    expect(proxies[0].protocol).toBe('http');
  });

  it('解析 base64 编码的列表', () => {
    const list = 'socks5://1.2.3.4:1080\nhttp://5.6.7.8:8080';
    const encoded = btoa(list);
    const proxies = parseProxySubscription(encoded);
    expect(proxies.length).toBe(2);
  });

  it('空内容返回空数组', () => {
    expect(parseProxySubscription('').length).toBe(0);
    expect(parseProxySubscription('   ').length).toBe(0);
  });
});

describe('parseRuleSubscription', () => {
  it('解析 DOMAIN 规则', () => {
    const content = 'DOMAIN,google.com,proxy\nDOMAIN,baidu.com,direct';
    const rules = parseRuleSubscription(content);
    expect(rules.length).toBe(2);
    expect(rules[0].type).toBe('domain');
    expect(rules[0].action).toBe('proxy');
  });

  it('跳过注释行', () => {
    const content = '# comment\n// another\nDOMAIN,google.com,proxy';
    const rules = parseRuleSubscription(content);
    expect(rules.length).toBe(1);
  });
});

// ==================== clash-parser.js ====================

describe('parseClashYaml', () => {
  it('解析 Clash proxies', () => {
    const yaml = `
proxies:
  - name: "US Server"
    type: socks5
    server: 1.2.3.4
    port: 1080
  - name: "JP Server"
    type: http
    server: 5.6.7.8
    port: 8080
`;
    const result = parseClashYaml(yaml);
    expect(result.proxies.length).toBe(2);
    expect(result.proxies[0].name).toBe('US Server');
    expect(result.proxies[0].host).toBe('1.2.3.4');
    expect(result.proxies[1].protocol).toBe('http');
  });

  it('解析 Clash rules', () => {
    const yaml = `
rules:
  - DOMAIN,google.com,proxy
  - DOMAIN-SUFFIX,baidu.com,DIRECT
  - DOMAIN-KEYWORD,youtube,proxy
`;
    const result = parseClashYaml(yaml);
    expect(result.rules.length).toBe(3);
    expect(result.rules[0].action).toBe('proxy');
    expect(result.rules[1].action).toBe('direct');
  });
});

describe('parseV2RayJson', () => {
  it('解析 V2Ray outbounds', () => {
    const json = JSON.stringify({
      outbounds: [
        {
          protocol: 'vmess',
          tag: 'proxy',
          settings: {
            vnext: [{
              address: '1.2.3.4',
              port: 443,
              users: [{ id: 'uuid-here', alterId: 0 }]
            }]
          }
        },
        { protocol: 'freedom', tag: 'direct' }
      ]
    });
    const result = parseV2RayJson(json);
    expect(result.proxies.length).toBe(1);
    expect(result.proxies[0].host).toBe('1.2.3.4');
    expect(result.proxies[0]._v2ray.protocol).toBe('vmess');
  });

  it('解析 V2Ray routing rules', () => {
    const json = JSON.stringify({
      outbounds: [],
      routing: {
        rules: [
          {
            type: 'field',
            domain: ['google.com', 'youtube.com'],
            outboundTag: 'proxy'
          }
        ]
      }
    });
    const result = parseV2RayJson(json);
    expect(result.rules.length).toBe(2);
  });
});

// ==================== speed-test.js ====================

describe('getLatencyLevel', () => {
  it('极快', () => {
    expect(getLatencyLevel(50).level).toBe('excellent');
  });

  it('快', () => {
    expect(getLatencyLevel(150).level).toBe('fast');
  });

  it('中等', () => {
    expect(getLatencyLevel(300).level).toBe('medium');
  });

  it('慢', () => {
    expect(getLatencyLevel(600).level).toBe('slow');
  });

  it('超时', () => {
    expect(getLatencyLevel(-1).level).toBe('timeout');
  });
});
