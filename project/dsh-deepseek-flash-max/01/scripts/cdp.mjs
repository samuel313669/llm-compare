// Minimal zero-dependency Chrome DevTools Protocol driver used by tests & screenshots.
// Requires Node >= 22 (global WebSocket + fetch) and an installed Chrome / Edge / Chromium.
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import net from 'node:net';
import os from 'node:os';
import path from 'node:path';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const BROWSER_CANDIDATES = [
  process.env.CHROME_PATH,
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(os.homedir(), 'AppData\\Local\\Google\\Chrome\\Application\\chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
].filter(Boolean);

export function resolveBrowserPath(explicit) {
  const candidates = [explicit, ...BROWSER_CANDIDATES].filter(Boolean);
  for (const candidate of candidates) {
    if (existsSync(candidate)) return candidate;
  }
  throw new Error(`No Chrome/Edge browser found. Tried:\n${candidates.join('\n')}`);
}

async function getFreePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.unref();
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
  });
}

class CdpConnection {
  constructor(wsUrl) {
    this.wsUrl = wsUrl;
    this.nextId = 1;
    this.pending = new Map();
    this.listeners = new Map();
    this.closed = false;
  }

  async open() {
    await new Promise((resolve, reject) => {
      const ws = new WebSocket(this.wsUrl);
      this.ws = ws;
      const onOpen = () => {
        ws.removeEventListener('error', onError);
        resolve();
      };
      const onError = () => {
        ws.removeEventListener('open', onOpen);
        reject(new Error(`Failed to connect to CDP WebSocket: ${this.wsUrl}`));
      };
      ws.addEventListener('open', onOpen, { once: true });
      ws.addEventListener('error', onError, { once: true });
    });
    this.ws.addEventListener('message', (event) => {
      let msg;
      try {
        msg = JSON.parse(typeof event.data === 'string' ? event.data : String(event.data));
      } catch {
        return;
      }
      if (msg.id != null) {
        const entry = this.pending.get(msg.id);
        if (!entry) return;
        this.pending.delete(msg.id);
        clearTimeout(entry.timer);
        if (msg.error) entry.reject(new Error(`${entry.method}: ${msg.error.message || JSON.stringify(msg.error)}`));
        else entry.resolve(msg.result);
        return;
      }
      if (msg.method) {
        const set = this.listeners.get(msg.method);
        if (set) for (const cb of [...set]) cb(msg.params || {});
        const any = this.listeners.get('*');
        if (any) for (const cb of [...any]) cb(msg);
      }
    });
    this.ws.addEventListener('close', () => {
      this.closed = true;
      for (const entry of this.pending.values()) {
        clearTimeout(entry.timer);
        entry.reject(new Error('CDP connection closed'));
      }
      this.pending.clear();
    });
  }

  send(method, params = {}, timeoutMs = 30000) {
    if (this.closed) return Promise.reject(new Error(`CDP connection closed (${method})`));
    const id = this.nextId++;
    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`CDP timeout after ${timeoutMs}ms: ${method}`));
      }, timeoutMs);
      this.pending.set(id, { resolve, reject, method, timer });
      this.ws.send(JSON.stringify({ id, method, params }));
    });
  }

  on(method, cb) {
    if (!this.listeners.has(method)) this.listeners.set(method, new Set());
    this.listeners.get(method).add(cb);
    return () => this.listeners.get(method)?.delete(cb);
  }

  close() {
    if (this.closed) return;
    this.closed = true;
    try {
      this.ws.close();
    } catch {}
  }
}

class Page {
  constructor(connection, targetId, browser) {
    this.cdp = connection;
    this.targetId = targetId;
    this.browser = browser;
    this.errors = [];
    this.consoleMessages = [];
    this.requests = [];
    this._closed = false;
  }

  async init({ width = 1280, height = 900, deviceScaleFactor = 1, mobile = false, URL } = {}) {
    const cdp = this.cdp;
    cdp.on('Runtime.exceptionThrown', ({ exceptionDetails }) => {
      const text = exceptionDetails?.exception?.description || exceptionDetails?.text || 'Unknown exception';
      this.errors.push({ type: 'exception', text });
    });
    cdp.on('Runtime.consoleAPICalled', (params) => {
      const text = (params.args || [])
        .map((arg) => (arg.value !== undefined ? String(arg.value) : arg.description || arg.type || ''))
        .join(' ');
      this.consoleMessages.push({ type: params.type, text });
      if (params.type === 'error') this.errors.push({ type: 'console.error', text });
      if (params.type === 'assert') this.errors.push({ type: 'console.assert', text });
    });
    cdp.on('Log.entryAdded', ({ entry }) => {
      if (entry?.level === 'error') this.errors.push({ type: 'log.error', text: entry.text || entry.url || 'log error' });
    });
    cdp.on('Network.requestWillBeSent', ({ request }) => {
      if (request?.url) this.requests.push(request.url);
    });
    await cdp.send('Page.enable');
    await cdp.send('Runtime.enable');
    await cdp.send('Log.enable');
    await cdp.send('Network.enable');
    await this.setViewport({ width, height, deviceScaleFactor, mobile });
    return this;
  }

  async setViewport({ width, height, deviceScaleFactor = 1, mobile = false, screenWidth, screenHeight }) {
    await this.cdp.send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor,
      mobile,
      screenWidth: screenWidth ?? width,
      screenHeight: screenHeight ?? height,
    });
  }

  async emulateMedia(features) {
    await this.cdp.send('Emulation.setEmulatedMedia', { features });
  }

  async goto(url, { timeout = 20000, settle = 120 } = {}) {
    await this.cdp.send('Page.navigate', { url });
    const deadline = Date.now() + timeout;
    while (Date.now() < deadline) {
      try {
        const state = await this.evaluate('document.readyState');
        if (state === 'complete') break;
      } catch {}
      await sleep(30);
    }
    if (Date.now() >= deadline) throw new Error(`Timed out loading ${url}`);
    // Let layout + first animation frame settle.
    try {
      await this.evaluate('new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(true))))');
    } catch {}
    if (settle) await sleep(settle);
    return this;
  }

  async evaluate(expression, { awaitPromise = true, returnByValue = true, timeout = 30000 } = {}) {
    const result = await this.cdp.send(
      'Runtime.evaluate',
      { expression, awaitPromise, returnByValue, userGesture: true },
      timeout,
    );
    if (result.exceptionDetails) {
      const desc =
        result.exceptionDetails.exception?.description ||
        result.exceptionDetails.text ||
        'Evaluation failed';
      throw new Error(`Page evaluation failed: ${desc}`);
    }
    const remote = result.result;
    if (!remote) return undefined;
    if (remote.type === 'undefined') return undefined;
    return remote.value;
  }

  async call(fn, ...args) {
    const serialized = args.map((arg) => JSON.stringify(arg)).join(', ');
    return this.evaluate(`(${fn.toString()})(${serialized})`);
  }

  async waitForFunction(expression, { timeout = 6000, interval = 40 } = {}) {
    const deadline = Date.now() + timeout;
    let lastError;
    while (Date.now() < deadline) {
      try {
        const value = await this.evaluate(expression);
        if (value) return value;
      } catch (err) {
        lastError = err;
      }
      await sleep(interval);
    }
    throw new Error(`waitForFunction timed out: ${expression}${lastError ? ` (${lastError.message})` : ''}`);
  }

  async screenshot(filePath, { format = 'png', captureBeyondViewport = false } = {}) {
    const { data } = await this.cdp.send('Page.captureScreenshot', {
      format,
      fromSurface: true,
      captureBeyondViewport,
    });
    await writeFile(filePath, Buffer.from(data, 'base64'));
    return filePath;
  }

  clearErrors() {
    this.errors.length = 0;
    this.consoleMessages.length = 0;
  }

  async close() {
    if (this._closed) return;
    this._closed = true;
    this.cdp.close();
    try {
      await fetch(`${this.browser.baseUrl}/json/close/${this.targetId}`);
    } catch {}
  }
}

export class BrowserSession {
  constructor({ chromePath, port, proc, userDataDir, version }) {
    this.chromePath = chromePath;
    this.port = port;
    this.proc = proc;
    this.userDataDir = userDataDir;
    this.version = version;
    this.baseUrl = `http://127.0.0.1:${port}`;
    this.pages = new Set();
    this._closed = false;
    this.launchArgs = [];
  }

  async newPage(options = {}) {
    const res = await fetch(`${this.baseUrl}/json/new?${encodeURIComponent('about:blank')}`, { method: 'PUT' });
    if (!res.ok) throw new Error(`Could not create page target: ${res.status}`);
    const target = await res.json();
    const connection = new CdpConnection(target.webSocketDebuggerUrl);
    await connection.open();
    const page = new Page(connection, target.id, this);
    this.pages.add(page);
    await page.init(options);
    if (options.url) await page.goto(options.url);
    return page;
  }

  async close() {
    if (this._closed) return;
    this._closed = true;
    for (const page of this.pages) {
      try {
        page.cdp.close();
      } catch {}
    }
    this.pages.clear();
    try {
      const browserConnection = new CdpConnection(this.version.webSocketDebuggerUrl);
      await browserConnection.open();
      await browserConnection.send('Browser.close', {}, 4000).catch(() => {});
      browserConnection.close();
    } catch {}
    const exited = new Promise((resolve) => {
      if (this.proc.exitCode !== null) return resolve();
      const timer = setTimeout(() => {
        try {
          this.proc.kill();
        } catch {}
        resolve();
      }, 3000);
      this.proc.once('exit', () => {
        clearTimeout(timer);
        resolve();
      });
    });
    await exited;
    for (let attempt = 0; attempt < 6; attempt++) {
      try {
        await rm(this.userDataDir, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 });
        break;
      } catch {
        await sleep(150);
      }
    }
  }
}

export async function launchBrowser({ browserPath, extraArgs = [] } = {}) {
  const chromePath = resolveBrowserPath(browserPath);
  const port = await getFreePort();
  const userDataDir = await mkdtemp(path.join(os.tmpdir(), 'pelican-browser-'));
  const args = [
    '--headless=new',
    '--disable-gpu',
    '--hide-scrollbars',
    '--mute-audio',
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-extensions',
    '--disable-background-networking',
    '--disable-component-update',
    '--disable-sync',
    '--disable-features=Translate,MediaRouter,OptimizationHints',
    '--force-color-profile=srgb',
    '--font-render-hinting=none',
    '--allow-file-access-from-files',
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${userDataDir}`,
    ...extraArgs,
    'about:blank',
  ];
  const proc = spawn(chromePath, args, { stdio: 'ignore', windowsHide: true });
  let spawnError = null;
  proc.once('error', (err) => {
    spawnError = err;
  });
  const baseUrl = `http://127.0.0.1:${port}`;
  let version = null;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    if (spawnError) throw spawnError;
    if (proc.exitCode !== null) throw new Error(`Browser exited early (code ${proc.exitCode}) before CDP was ready`);
    try {
      const res = await fetch(`${baseUrl}/json/version`);
      if (res.ok) {
        version = await res.json();
        break;
      }
    } catch {}
    await sleep(100);
  }
  if (!version) {
    try {
      proc.kill();
    } catch {}
    throw new Error('Timed out waiting for Chrome DevTools endpoint');
  }
  const session = new BrowserSession({ chromePath, port, proc, userDataDir, version });
  session.launchArgs = args;
  return session;
}

export { sleep };
