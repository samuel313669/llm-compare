#!/usr/bin/env node
// Render index.html (or a standalone SVG part) in headless Chrome and save a PNG.
//
// Examples:
//   node scripts/screenshot.mjs --out screenshots/desktop.png
//   node scripts/screenshot.mjs --out screenshots/t08.png --time 0.8 --width 1440 --height 900
//   node scripts/screenshot.mjs --svg src/parts/backdrop.svg --out screenshots/backdrop.png --width 1200 --height 800
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';
import { launchBrowser, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function parseArgs(argv) {
  const args = {};
  for (let i = 0; i < argv.length; i++) {
    const token = argv[i];
    if (!token.startsWith('--')) continue;
    const eq = token.indexOf('=');
    if (eq !== -1) {
      args[token.slice(2, eq)] = token.slice(eq + 1);
    } else {
      const next = argv[i + 1];
      if (next !== undefined && !next.startsWith('--')) {
        args[token.slice(2)] = next;
        i++;
      } else {
        args[token.slice(2)] = true;
      }
    }
  }
  return args;
}

const args = parseArgs(process.argv.slice(2));
if (!args.out) {
  console.error('Usage: node scripts/screenshot.mjs --out <file.png> [--html index.html | --svg src/parts/x.svg] [--time 0.8] [--width 1400] [--height 900] [--dpr 1] [--wait 150] [--eval "js"] [--full]');
  process.exit(2);
}

const width = Number(args.width ?? 1400);
const height = Number(args.height ?? 900);
const dpr = Number(args.dpr ?? 1);
const wait = Number(args.wait ?? 140);
const outPath = path.resolve(ROOT, args.out);
await mkdir(path.dirname(outPath), { recursive: true });

let tempDir = null;
let targetUrl;

if (args.svg) {
  const svgPath = path.resolve(ROOT, args.svg);
  const svg = await readFile(svgPath, 'utf8');
  tempDir = await mkdtemp(path.join(os.tmpdir(), 'pelican-preview-'));
  const htmlPath = path.join(tempDir, 'preview.html');
  const bg = typeof args.bg === 'string' ? args.bg : '#f4f1ea';
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>html,body{margin:0;height:100%;background:${bg};display:grid;place-items:center}svg{width:100vw;height:100vh;display:block}</style></head><body><svg viewBox="0 0 1200 800" preserveAspectRatio="xMidYMid meet">${svg}</svg></body></html>`;
  await writeFile(htmlPath, html, 'utf8');
  targetUrl = pathToFileURL(htmlPath).href;
} else if (args.url) {
  targetUrl = String(args.url);
} else {
  const htmlPath = path.resolve(ROOT, args.html ?? 'index.html');
  targetUrl = pathToFileURL(htmlPath).href;
}

const browser = await launchBrowser();
try {
  const page = await browser.newPage({ width, height, deviceScaleFactor: dpr });
  await page.goto(targetUrl, { settle: wait });
  if (args.time !== undefined) {
    const applied = await page.evaluate(`(() => {
      const api = window.__pelicanRide;
      if (!api) return false;
      api.pause();
      api.setTime(${Number(args.time)});
      return true;
    })()`);
    if (!applied) console.error('[screenshot] warning: --time given but window.__pelicanRide is not available');
    await page.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
    await sleep(40);
  }
  if (args.eval) {
    await page.evaluate(String(args.eval));
  }
  await page.screenshot(outPath, { captureBeyondViewport: Boolean(args.full) });
  await sleep(20);
  const errors = [...page.errors];
  if (errors.length) {
    console.error('[screenshot] page errors:');
    for (const err of errors) console.error(`  - [${err.type}] ${err.text}`);
  }
  console.log(`Saved ${path.relative(ROOT, outPath)} (${width}x${height} @${dpr}x)`);
  await page.close();
  if (errors.length) process.exitCode = 1;
} finally {
  await browser.close();
  if (tempDir) await rm(tempDir, { recursive: true, force: true, maxRetries: 3, retryDelay: 100 });
}
