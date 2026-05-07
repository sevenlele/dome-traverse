#!/usr/bin/env node

/**
 * 穹顶穿越 - 构建脚本
 * 打包为可发布的 CRX 扩展
 */

import { execSync } from 'child_process';
import { readFileSync, writeFileSync, mkdirSync, existsSync, cpSync } from 'fs';
import { join } from 'path';

const ROOT = process.cwd();
const DIST = join(ROOT, 'dist');

console.log('🛡️  穹顶穿越 - 构建开始\n');

// 1. 清理
console.log('📦 清理旧构建...');
if (existsSync(DIST)) {
  execSync(`rm -rf ${DIST}`);
}
mkdirSync(DIST, { recursive: true });

// 2. 构建
console.log('⚡ Vite 构建...');
try {
  execSync('npx vite build', { stdio: 'inherit' });
} catch (err) {
  console.error('❌ 构建失败:', err.message);
  process.exit(1);
}

// 3. 复制 DevTools panel.js（非模块脚本，Vite 不处理）
const devtoolsPanel = join(ROOT, 'src', 'devtools', 'panel.js');
const distDevtools = join(DIST, 'src', 'devtools');
if (existsSync(devtoolsPanel)) {
  if (!existsSync(distDevtools)) mkdirSync(distDevtools, { recursive: true });
  cpSync(devtoolsPanel, join(distDevtools, 'panel.js'));
  console.log('📋 复制 DevTools panel.js');
}

// 4. 复制 manifest（Vite CRX 插件会自动处理，这里做备份检查）
const manifestPath = join(DIST, 'manifest.json');
if (!existsSync(manifestPath)) {
  console.log('📋 复制 manifest.json...');
  cpSync(join(ROOT, 'manifest.json'), manifestPath);
}

// 4. 生成 ZIP（用于 Chrome Web Store 提交）
console.log('📁 打包 ZIP...');
try {
  execSync(`cd ${DIST} && zip -r ../dome-traverse.zip .`, { stdio: 'inherit' });
  console.log('✅ ZIP 包已生成: dome-traverse.zip');
} catch {
  console.log('⚠️  ZIP 打包跳过（需要 zip 命令）');
}

console.log('\n🎉 构建完成！');
console.log(`📂 输出目录: ${DIST}`);
