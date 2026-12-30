#!/usr/bin/env node
/* 截图走查脚本：用系统 Edge 无头模式打开单文件 index.html，输出桌面 / 移动端关键界面截图 */
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { mkdirSync } from 'node:fs';

const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(__dirname, '..');
const OUT = resolve(ROOT, 'docs/screenshots');
mkdirSync(OUT, { recursive: true });

const EDGE = 'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const URL = pathToFileURL(resolve(ROOT, 'index.html')).href;

async function main() {
  const browser = await chromium.launch({
    executablePath: EDGE,
    headless: true,
    args: ['--autoplay-policy=no-user-gesture-required', '--force-color-profile=srgb']
  });
  const errors = [];

  // 1) 桌面初始
  const ctx1 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page = await ctx1.newPage();
  page.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push('CONSOLE ' + m.text()); });
  await page.goto(URL);
  await page.waitForSelector('#layer-pieces .piece');
  await page.waitForTimeout(450);
  await page.screenshot({ path: resolve(OUT, 'desktop-initial.png') });

  // 2) 选子高亮：先走 炮二平五，黑方思考后，再选中过河炮查看可吃标记
  await page.evaluate(() => { XQApp.clickSquare(7, 7); XQApp.clickSquare(7, 4); });
  await page.waitForFunction(() => XQApp.state().aiThinking === false && XQApp.state().history.length === 2, null, { timeout: 10000 });
  await page.waitForTimeout(420);
  await page.evaluate(() => { XQApp.clickSquare(7, 4); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: resolve(OUT, 'desktop-selected.png') });
  await ctx1.close();

  // 3) 将军水墨动画
  const ctx2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page2 = await ctx2.newPage();
  page2.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
  await page2.goto(URL);
  await page2.waitForSelector('#layer-pieces .piece');
  await page2.evaluate(() => {
    XQApp.setPosition('4k4/9/9/9/9/8R/R8/9/9/3K5 w', { mode: 'local' });
    XQApp.clickSquare(5, 8);        // 选红车
    XQApp.clickSquare(0, 8);        // 车一进五，将军
  });
  await page2.waitForTimeout(330);
  await page2.screenshot({ path: resolve(OUT, 'desktop-check.png') });
  await ctx2.close();

  // 4) 将死弹层
  const ctx3 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
  const page3 = await ctx3.newPage();
  page3.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
  await page3.goto(URL);
  await page3.waitForSelector('#layer-pieces .piece');
  await page3.evaluate(() => {
    XQApp.setPosition('4k4/R8/9/8R/9/9/9/9/9/3K5 w', { mode: 'local' });
    XQApp.clickSquare(3, 8);
    XQApp.clickSquare(0, 8);        // 车一进三，将死
  });
  await page3.waitForFunction(() => XQApp.state().resultOpen === true, null, { timeout: 5000 });
  await page3.waitForTimeout(450);
  await page3.screenshot({ path: resolve(OUT, 'desktop-mate.png') });
  await ctx3.close();

  // 5) 移动端（390×844）
  const ctx4 = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  const page4 = await ctx4.newPage();
  page4.on('pageerror', (e) => errors.push('PAGEERR ' + e.message));
  await page4.goto(URL);
  await page4.waitForSelector('#layer-pieces .piece');
  await page4.waitForTimeout(400);
  await page4.screenshot({ path: resolve(OUT, 'mobile-initial.png'), fullPage: true });
  await page4.evaluate(() => { XQApp.setPosition('4k4/R8/9/8R/9/9/9/9/9/3K5 w', { mode: 'ai', humanSide: 1, difficulty: 'easy' }); });
  await page4.evaluate(() => { XQApp.clickSquare(3, 8); XQApp.clickSquare(0, 8); });
  await page4.waitForFunction(() => XQApp.state().resultOpen === true, null, { timeout: 5000 });
  await page4.waitForTimeout(400);
  await page4.screenshot({ path: resolve(OUT, 'mobile-mate.png') });
  await ctx4.close();

  await browser.close();
  if (errors.length) {
    console.error('页面错误：\n' + errors.join('\n'));
    process.exit(1);
  }
  console.log('截图完成：' + OUT);
}

main().catch((e) => { console.error(e); process.exit(1); });