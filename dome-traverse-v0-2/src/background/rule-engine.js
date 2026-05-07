/**
 * 规则引擎
 * 负责域名/IP/URL 规则匹配
 */

import { matchDomain, matchCIDR, matchKeyword, matchRegex } from '../shared/utils.js';

class RuleEngine {
  /**
   * 匹配 URL 对应的动作
   * @param {object} ruleGroup - 规则组
   * @param {string} url - 完整 URL
   * @param {string} host - 主机名
   * @returns {{ action: 'proxy'|'direct', matchedRule: object|null }}
   */
  match(ruleGroup, url, host) {
    if (!ruleGroup || !ruleGroup.rules) {
      return { action: 'direct', matchedRule: null };
    }

    for (const rule of ruleGroup.rules) {
      if (this._matchRule(rule, url, host)) {
        return { action: rule.action, matchedRule: rule };
      }
    }

    // 默认直连
    return { action: 'direct', matchedRule: null };
  }

  /**
   * 批量匹配
   */
  matchBatch(ruleGroup, urls) {
    return urls.map(({ url, host }) => this.match(ruleGroup, url, host));
  }

  /**
   * 验证规则语法
   */
  validateRule(rule) {
    const errors = [];

    if (!rule.type) errors.push('缺少规则类型');
    if (!rule.pattern) errors.push('缺少匹配模式');
    if (!rule.action || !['proxy', 'direct'].includes(rule.action)) {
      errors.push('动作必须是 proxy 或 direct');
    }

    if (rule.type === 'cidr') {
      const parts = rule.pattern.split('/');
      if (parts.length !== 2 || isNaN(parseInt(parts[1]))) {
        errors.push('CIDR 格式不正确，应为 IP/掩码位数');
      }
    }

    if (rule.type === 'regex') {
      try {
        new RegExp(rule.pattern);
      } catch (e) {
        errors.push(`正则表达式语法错误: ${e.message}`);
      }
    }

    return { valid: errors.length === 0, errors };
  }

  // === 私有方法 ===

  _matchRule(rule, url, host) {
    switch (rule.type) {
      case 'domain':
        return matchDomain(rule.pattern, host);

      case 'keyword':
        return matchKeyword(rule.pattern, url);

      case 'cidr':
        // 需要从 host 解析 IP，这里简化处理
        // 实际场景需要 DNS 解析
        return matchCIDR(rule.pattern, host);

      case 'regex':
        return matchRegex(rule.pattern, url);

      default:
        return false;
    }
  }
}

export const ruleEngine = new RuleEngine();
