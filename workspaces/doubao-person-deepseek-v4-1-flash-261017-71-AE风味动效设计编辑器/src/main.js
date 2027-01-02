// 应用入口：加载内嵌字体 → 构建工程 / 场景宿主 / WebGL2 渲染器 / 音频 → 启动编辑器界面
import { createProject, addComp, addLayer, deserializeProject, serializeProject } from './core/project.js';
import { registerFont, parseFontBuffer } from './core/text.js';
import { SceneHost } from './scene/host.js';
import { Renderer } from './render/renderer.js';
import { audioEngine } from './core/audio.js';
import { EditorApp } from './ui/app.js';
import './ui/video-export.js';   // 安装 window.videoExport（逐帧导出接口，启动即可用；begin 会等待示例就绪）

const BOOT_KEY = 'forge-motion-autosave';
const bootText = (s) => { const el = document.getElementById('bootText'); if (el) el.textContent = s; };

async function loadBundledFont() {
  const urls = ['./assets/fonts/ForgeSerif-Bold.ttf', 'assets/fonts/ForgeSerif-Bold.ttf'];
  for (const url of urls) {
    try {
      const res = await fetch(url);
      if (!res.ok) continue;
      const buf = await res.arrayBuffer();
      const font = parseFontBuffer(buf);
      registerFont('ForgeSerif', font);
      return true;
    } catch (e) { /* 尝试下一个相对路径 */ }
  }
  return false;
}

function makeEmptyProject() {
  const p = createProject();
  p.name = '未命名工程';
  const comp = addComp(p, { name: '合成 1', width: 1920, height: 1080, fps: 30, duration: 10 });
  p.activeCompId = comp.id;
  const star = addLayer(p, comp, 'text', { name: '文字', text: { content: '锻', fontSize: 360 } });
  star.transform.position.value = [comp.width / 2, comp.height / 2, 0];
  return p;
}

function readAutosave() {
  try {
    const s = localStorage.getItem(BOOT_KEY);
    if (!s) return null;
    const p = deserializeProject(s);
    if (p && Array.isArray(p.comps) && p.comps.length) return p;
  } catch (e) { /* 损坏的自动保存直接忽略 */ }
  return null;
}

async function boot() {
  bootText('正在加载内嵌字体（思源宋体子集）…');
  const fontOk = await loadBundledFont();
  if (!fontOk) console.warn('内嵌字体加载失败：文字图层将无法排版，请检查 assets/fonts/ForgeSerif-Bold.ttf');

  bootText('正在初始化 WebGL2 渲染器…');
  const viewCanvas = document.getElementById('view');
  let renderer;
  try {
    renderer = new Renderer(viewCanvas);
  } catch (e) {
    bootText('无法初始化 WebGL2：' + (e && e.message ? e.message : e));
    window.__error = 'WebGL2: ' + (e && e.message ? e.message : e);
    throw e;
  }

  // 示例构造器（阶段 6 提供 src/demo/forge.js；缺失时不影响编辑器其它功能）
  let demoBuilder = null;
  bootText('正在准备默认示例「锻字」…');
  try {
    const mod = await import('./demo/forge.js');
    if (mod && typeof mod.buildForgeDemo === 'function') demoBuilder = (opts) => mod.buildForgeDemo(opts);
  } catch (e) { /* 示例模块尚未安装时安静跳过 */ }

  const params = new URLSearchParams(location.search);
  const fresh = params.has('fresh');
  let project = null;
  if (!fresh) project = readAutosave();
  if (!project) {
    if (demoBuilder) {
      try { project = demoBuilder(); } catch (e) { console.error('示例构建失败', e); project = null; }
    }
    if (!project) project = makeEmptyProject();
  } else {
    // 旧工程仍缺少示例入口时也保持可用
  }
  if (params.has('demo') && demoBuilder) project = demoBuilder();

  const host = new SceneHost(project);
  const app = new EditorApp({ project, host, renderer, audio: audioEngine });
  if (demoBuilder) app.demoBuilder = demoBuilder;
  app.fontLoaded = fontOk;
  app.init();
  window.app = app;
  window.__editorReady = true;
  window.__ready = true;

  const boot = document.getElementById('boot');
  const appEl = document.getElementById('app');
  if (appEl) appEl.classList.remove('hidden');
  if (boot) boot.classList.add('hidden');
}

boot().catch((err) => {
  console.error('启动失败', err);
  bootText('启动失败：' + (err && err.message ? err.message : err));
  window.__error = String(err && err.stack || err);
});