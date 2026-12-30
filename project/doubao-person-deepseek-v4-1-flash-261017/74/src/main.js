// 入口：初始化 WebGL2、后期管线、舰船模型、场景与循环；提供确定性渲染与视频导出接口
import { PostStack } from './post.js';
import { BackgroundRenderer } from './background.js';
import { VoxelRenderer, buildVoxelMesh } from './voxelRender.js';
import { EffectsRenderer } from './effects.js';
import { buildFlagship, buildEscort, buildVanguard, buildCraft, buildTurretHead, buildCiwsHead } from './ships.js';
import { FleetRenderer } from './fleet.js';
import { ExteriorScene } from './exterior.js';
import { DURATION, sceneAt } from './timeline.js';

const canvas = document.getElementById('view');
const gl = canvas.getContext('webgl2', {
  antialias: false,
  alpha: false,
  depth: false,
  stencil: false,
  powerPreference: 'high-performance',
  preserveDrawingBuffer: false,
});

if (!gl) {
  document.body.innerHTML = '<div style="color:#fff;font-family:sans-serif;padding:24px">需要支持 WebGL 2 的 Chrome 浏览器。</div>';
  throw new Error('WebGL2 not available');
}
gl.getExtension('EXT_color_buffer_float');
gl.getExtension('EXT_color_buffer_half_float');
gl.getExtension('OES_texture_float_linear');

const post = new PostStack(gl, { samples: 4, bloomLevels: 5, width: 1280, height: 720 });
const bg = new BackgroundRenderer(gl);
const voxel = new VoxelRenderer(gl);
const effects = new EffectsRenderer(gl);

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  let w = Math.floor(canvas.clientWidth * dpr);
  let h = Math.floor(canvas.clientHeight * dpr);
  const maxW = 3840, maxH = 2160;
  if (w > maxW || h > maxH) {
    const k = Math.min(maxW / w, maxH / h);
    w = Math.floor(w * k); h = Math.floor(h * k);
  }
  w = Math.max(320, w); h = Math.max(180, h);
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w; canvas.height = h;
    post.resize(w, h);
  }
}

// ---------------- 模型构建 ----------------
const buildInfo = {};
const tBuild0 = performance.now();
function reg(name, built) {
  const t0 = performance.now();
  const mesh = buildVoxelMesh(gl, built.grid);
  models[name] = { spec: built.spec, mesh, grid: built.grid };
  buildInfo[name] = {
    ms: Math.round(performance.now() - t0),
    tris: (mesh.opaque.count + (mesh.glass ? mesh.glass.count : 0)) / 3,
  };
}
const models = {};
reg('flagship', buildFlagship());
reg('escort', buildEscort());
reg('vanguard', buildVanguard());
reg('craft', buildCraft());
reg('turretHead', buildTurretHead());
reg('ciwsHead', buildCiwsHead());
buildInfo.totalMs = Math.round(performance.now() - tBuild0);
console.log('[voxel build]', JSON.stringify(buildInfo));

const appCtx = { gl, models, voxel, effects, bg };
const fleetRenderer = new FleetRenderer(gl, voxel, effects, models);
appCtx.fleetRenderer = fleetRenderer;
const exterior = new ExteriorScene(gl, appCtx);

let paused = false;
let videoTime = 0;
let fixedTime = 0;
let startTs = performance.now();

function renderSceneAt(t, opts = {}) {
  t = ((t % DURATION) + DURATION) % DURATION;
  resize();
  const w = canvas.width, h = canvas.height;
  const scene = sceneAt(t);
  if (scene === 'exterior' || scene === 'attack' || scene === 'shield' || scene === 'accel') {
    exterior.draw(t, w, h, opts);
  } else {
    // Phase 3 舰内场景尚未接入时退回到外部镜头
    exterior.draw(t, w, h, opts);
  }
}

function drawFrameAt(t, opts = {}) {
  t = ((t % DURATION) + DURATION) % DURATION;
  resize();
  const w = canvas.width, h = canvas.height;
  const scene = sceneAt(t);
  post.render((sw, sh) => {
    if (opts.sceneOverride) {
      opts.sceneOverride(t, sw, sh);
      return;
    }
    if (scene === 'hangar' || scene === 'bridge' || scene === 'core' || scene === 'corridor') {
      // Phase 3：舰内场景（暂回退外部）
      exterior.draw(t, sw, sh, opts);
    } else {
      exterior.draw(t, sw, sh, opts);
    }
  }, null, w, h, {
    time: t,
    exposure: opts.exposure ?? (scene === 'interior' ? 1.0 : 1.04),
    bloomStrength: opts.bloomStrength ?? 0.82,
    vignette: opts.vignette ?? 0.42,
    grain: opts.grain ?? 0.016,
    saturation: opts.saturation ?? 1.07,
  });
}

function frame(now) {
  requestAnimationFrame(frame);
  if (paused) return;
  drawFrameAt(fixedTime + (now - startTs) / 1000);
}

resize();
drawFrameAt(0);
window.__app = {
  ready: true,
  renderAt(t) { paused = true; drawFrameAt(t); gl.finish(); },
  shotAt(t) { paused = true; drawFrameAt(t); gl.finish(); },
  resume() { paused = false; startTs = performance.now(); },
  debugSetTime(t) { fixedTime = t; startTs = performance.now(); },
  get time() { return ((fixedTime + (performance.now() - startTs) / 1000) % DURATION + DURATION) % DURATION; },
  gl, post, canvas, models, appCtx, drawFrameAt, buildInfo,
};
requestAnimationFrame(frame);