/**
 * 代理引擎
 * 管理 chrome.proxy API，实现三种代理模式切换
 */

import { PROXY_MODE } from '../shared/constants.js';
import { configStore } from './config-store.js';
import { generatePAC } from './pac-generator.js';

class ProxyEngine {
  constructor() {
    this._currentMode = PROXY_MODE.DIRECT;
    this._errorCount = 0;
    this._lastError = null;
  }

  /**
   * 初始化代理状态
   */
  async init() {
    const mode = configStore.getMode();
    await this.setMode(mode, false);
  }

  /**
   * 设置代理模式
   * @param {string} mode - PROXY_MODE 枚举值
   * @param {boolean} persist - 是否持久化到存储
   */
  async setMode(mode, persist = true) {
    this._currentMode = mode;
    this._errorCount = 0;
    this._lastError = null;

    try {
      switch (mode) {
        case PROXY_MODE.DIRECT:
          await this._setDirect();
          break;
        case PROXY_MODE.GLOBAL:
          await this._setGlobal();
          break;
        case PROXY_MODE.RULE:
          await this._setRule();
          break;
        case PROXY_MODE.SYSTEM:
          await this._setSystem();
          break;
        default:
          await this._setDirect();
      }

      if (persist) {
        await configStore.set('dt_current_mode', mode);
      }

      this._updateBadge(mode);
      console.log(`[穹顶穿越] 代理模式切换: ${mode}`);

    } catch (err) {
      this._lastError = err.message;
      this._errorCount++;
      console.error(`[穹顶穿越] 代理设置失败:`, err);
      // 失败时回退到直连
      if (mode !== PROXY_MODE.DIRECT) {
        await this._setDirect();
        this._currentMode = PROXY_MODE.DIRECT;
      }
      throw err;
    }
  }

  /**
   * 获取当前模式
   */
  getMode() {
    return this._currentMode;
  }

  /**
   * 切换到下一个模式
   */
  async cycleMode() {
    const modes = [PROXY_MODE.DIRECT, PROXY_MODE.RULE, PROXY_MODE.GLOBAL];
    const currentIndex = modes.indexOf(this._currentMode);
    const nextMode = modes[(currentIndex + 1) % modes.length];
    await this.setMode(nextMode);
    return nextMode;
  }

  /**
   * 获取代理状态信息
   */
  getStatus() {
    return {
      mode: this._currentMode,
      errorCount: this._errorCount,
      lastError: this._lastError,
      proxy: configStore.getActiveProxy()
    };
  }

  /**
   * 测试代理延迟
   * @param {object} proxy - 代理配置
   * @returns {Promise<number>} 延迟(ms)，-1 表示失败
   */
  async testProxyLatency(proxy) {
    const testUrl = 'https://www.google.com/generate_204';
    const start = Date.now();

    try {
      // 临时设置代理
      const originalMode = this._currentMode;
      await this._applyProxyConfig({
        mode: 'fixed_servers',
        rules: {
          singleProxy: this._buildProxyConfig(proxy)
        }
      });

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 10000);

      await fetch(testUrl, {
        method: 'HEAD',
        signal: controller.signal,
        mode: 'no-cors'
      });

      clearTimeout(timeout);
      const latency = Date.now() - start;

      // 恢复原模式
      await this.setMode(originalMode, false);

      return latency;
    } catch {
      // 恢复原模式
      await this.setMode(this._currentMode, false);
      return -1;
    }
  }

  // === 私有方法 ===

  /**
   * 直连模式
   */
  async _setDirect() {
    await this._applyProxyConfig({ mode: 'direct' });
  }

  /**
   * 全局代理模式
   */
  async _setGlobal() {
    const proxy = configStore.getActiveProxy();
    if (!proxy) {
      throw new Error('没有可用的代理服务器，请先添加代理');
    }

    await this._applyProxyConfig({
      mode: 'fixed_servers',
      rules: {
        singleProxy: this._buildProxyConfig(proxy)
      }
    });
  }

  /**
   * 规则模式（PAC）
   */
  async _setRule() {
    const proxy = configStore.getActiveProxy();
    const ruleGroup = configStore.getActiveRuleGroup();

    if (!proxy) {
      throw new Error('没有可用的代理服务器，请先添加代理');
    }

    // 生成 PAC 脚本
    const pacScript = generatePAC(ruleGroup, proxy);

    await this._applyProxyConfig({
      mode: 'pac_script',
      pacScript: {
        data: pacScript
      }
    });
  }

  /**
   * 系统代理模式
   */
  async _setSystem() {
    await this._applyProxyConfig({ mode: 'system' });
  }

  /**
   * 应用代理配置到 Chrome
   */
  _applyProxyConfig(config) {
    return new Promise((resolve, reject) => {
      chrome.proxy.settings.set({ value: config, scope: 'regular' }, () => {
        if (chrome.runtime.lastError) {
          reject(new Error(chrome.runtime.lastError.message));
        } else {
          resolve();
        }
      });
    });
  }

  /**
   * 构建 Chrome 代理配置对象
   */
  _buildProxyConfig(proxy) {
    const scheme = proxy.protocol || 'socks5';
    return {
      scheme: scheme === 'socks5' ? 'socks5' : scheme === 'socks4' ? 'socks4' : scheme,
      host: proxy.host,
      port: parseInt(proxy.port)
    };
  }

  /**
   * 更新扩展图标角标
   */
  _updateBadge(mode) {
    const labels = {
      [PROXY_MODE.DIRECT]: '',
      [PROXY_MODE.GLOBAL]: 'G',
      [PROXY_MODE.RULE]: 'R',
      [PROXY_MODE.SYSTEM]: 'S'
    };

    const colors = {
      [PROXY_MODE.DIRECT]: '#4CAF50',
      [PROXY_MODE.GLOBAL]: '#F44336',
      [PROXY_MODE.RULE]: '#2196F3',
      [PROXY_MODE.SYSTEM]: '#9E9E9E'
    };

    chrome.action.setBadgeText({ text: labels[mode] || '' });
    chrome.action.setBadgeBackgroundColor({ color: colors[mode] || '#666' });
  }
}

// 单例
export const proxyEngine = new ProxyEngine();
