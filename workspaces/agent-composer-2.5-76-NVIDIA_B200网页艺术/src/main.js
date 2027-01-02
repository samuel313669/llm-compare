import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { makeEnvTexture, makeGlyphTexture } from "./textures.js";
import {
  createPackage,
  createServer,
  createGB200,
  createRack,
  createHall,
  createCity,
  createComputeField,
  createParticles,
  createLoom,
  PAL,
} from "./models.js";

const CHAPTERS = [
  { id: "pack", name: "封装", start: 0.0, end: 0.133, kicker: "01", title: "封装", lede: "两颗晶粒并排，八座显存环侍。一层层揭开，看见它们如何成为一颗 GPU。" },
  { id: "city", name: "夜城", start: 0.133, end: 0.25, kicker: "02", title: "夜城", lede: "版图沉入夜里。楼宇是计算的街区，接缝是一条尚未封冻的河。" },
  { id: "deep", name: "深入", start: 0.25, end: 0.375, kicker: "03", title: "深入", lede: "镜头穿过街区，走进成组的单元。一项工作碎成万千碎片，同时落地。" },
  { id: "flow", name: "河流", start: 0.375, end: 0.508, kicker: "04", title: "河流", lede: "光从显存出发，沿中介层走进晶粒。供得上，整片亮起；供不上，单元在暗处空等。" },
  { id: "prec", name: "精度", start: 0.508, end: 0.617, kicker: "05", title: "精度", lede: "同一幅夜城被削薄位数。色阶断裂，轮廓还在。小块各自校准之后，细节重新回来。" },
  { id: "loom", name: "织机", start: 0.617, end: 0.742, kicker: "06", title: "织机", lede: "经线与纬线在核心里交叉。一句话被拆开，穿过层层经纬，成为另一幅图。" },
  { id: "rack", name: "机柜", start: 0.742, end: 0.908, kicker: "07", title: "机柜", lede: "一颗变成八颗，再变成整柜。电从地底升起，液冷把热送走。" },
  { id: "back", name: "回望", start: 0.908, end: 1.001, kicker: "08", title: "", lede: "" },
];

const EXPORT_SECONDS = 64;
const canvas = document.getElementById("stage");
const scrollEl = document.getElementById("scroll");
const copyEl = document.getElementById("copy");
const titleEl = document.getElementById("title");
const ledeEl = document.getElementById("lede");
const kickerEl = document.getElementById("kicker");
const hintEl = document.getElementById("hint");
const fillEl = document.getElementById("progress-fill");
const chapterList = document.getElementById("chapter-list");

const state = {
  progress: 0,
  time: 0,
  exporting: false,
  exportFps: 60,
  chapter: 0,
  pointer: new THREE.Vector2(0, 0),
  dragging: false,
  dragMode: null,
  lastX: 0,
  lastY: 0,
  user: {
    explode: 0.72,
    clip: 0,
    clipOn: false,
    feed: 1,
    bits: 8,
    blockScale: false,
    yaw: 0.55,
    pitch: 0.46,
    loom: 0,
  },
  jump: null,
};

const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: "high-performance" });
renderer.setClearColor(0x07080a, 1);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.92;
renderer.localClippingEnabled = true;
renderer.shadowMap.enabled = false;

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0x07080a, 0.028);
scene.environment = makeEnvTexture();

const camera = new THREE.PerspectiveCamera(38, 1, 0.05, 220);
camera.position.set(6.2, 4.4, 7.4);

const hemi = new THREE.HemisphereLight(0xf0d7a2, 0x0a1210, 0.42);
scene.add(hemi);
const key = new THREE.DirectionalLight(0xffe6c4, 1.05);
key.position.set(6, 10, 4);
scene.add(key);
const rim = new THREE.DirectionalLight(0x4fd1c5, 0.38);
rim.position.set(-6, 3, -5);
scene.add(rim);
const fill = new THREE.DirectionalLight(0x8aa0aa, 0.42);
fill.position.set(0, 4, 8);
scene.add(fill);
const probe = new THREE.PointLight(0xffe6b0, 0.7, 7, 2);
scene.add(probe);
const seamLight = new THREE.PointLight(0xffe6b0, 0.45, 5, 2);
scene.add(seamLight);

const clipPlane = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 4);

const pkg = createPackage();
scene.add(pkg);
applyClip(pkg);

const city = createCity();
city.visible = false;
scene.add(city);

const compute = createComputeField(48);
compute.visible = false;
compute.position.set(-1.12, 0.5, 0);
scene.add(compute);

const dataPts = createParticles(2800, 0xf0d7a2);
scene.add(dataPts);

const flowLines = new THREE.Group();
flowLines.name = "flowLines";
const flowMat = { opacity: 0 };
for (const side of [-1, 1]) {
  for (const z of [-1.42, -0.48, 0.48, 1.42]) {
    const pts = [
      new THREE.Vector3(side * 2.62, 0.62, z),
      new THREE.Vector3(side * 1.9, 0.5, z * 0.45),
      new THREE.Vector3(side * 1.15, 0.48, z * 0.2),
      new THREE.Vector3(side * 0.35, 0.46, 0),
    ];
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(
      new THREE.TubeGeometry(curve, 32, 0.035, 6, false),
      new THREE.MeshBasicMaterial({ color: 0xf0d7a2, transparent: true, opacity: 0.0 })
    );
    tube.userData.flowTube = true;
    flowLines.add(tube);
  }
}
scene.add(flowLines);
const taskPts = createParticles(1800, 0x4fd1c5);
taskPts.visible = false;
scene.add(taskPts);
const powerPts = createParticles(900, 0xe08a3c);
powerPts.visible = false;
scene.add(powerPts);
const coolPts = createParticles(900, 0x6ec8e0);
coolPts.visible = false;
scene.add(coolPts);

const loom = createLoom();
loom.visible = false;
loom.position.set(-1.12, 0.55, 0);
scene.add(loom);

const glyphIn = new THREE.Mesh(
  new THREE.PlaneGeometry(2.4, 0.6),
  new THREE.MeshBasicMaterial({ map: makeGlyphTexture("夜色落在晶粒上"), transparent: true, opacity: 0, depthWrite: false })
);
glyphIn.position.set(-1.12, 1.55, 1.15);
glyphIn.rotation.x = -0.55;
scene.add(glyphIn);
const glyphOut = new THREE.Mesh(
  new THREE.PlaneGeometry(2.4, 0.6),
  new THREE.MeshBasicMaterial({ map: makeGlyphTexture("一座亮起的城"), transparent: true, opacity: 0, depthWrite: false })
);
glyphOut.position.set(-1.12, 1.55, -1.15);
glyphOut.rotation.x = -0.55;
scene.add(glyphOut);

const server = createServer();
server.visible = false;
server.position.set(0, 0, 0);
scene.add(server);

const gb200 = createGB200();
gb200.visible = false;
scene.add(gb200);

const rack = createRack();
rack.visible = false;
scene.add(rack);

const hall = createHall();
hall.visible = false;
scene.add(hall);

const floor = new THREE.Mesh(
  new THREE.CircleGeometry(18, 64),
  new THREE.MeshPhysicalMaterial({ color: 0x090b0d, metalness: 0.4, roughness: 0.5 })
);
floor.rotation.x = -Math.PI / 2;
floor.position.y = -0.08;
scene.add(floor);

const grid = new THREE.GridHelper(24, 48, 0x3a3224, 0x161410);
grid.position.y = -0.07;
grid.material.transparent = true;
grid.material.opacity = 0.28;
scene.add(grid);

const PrecisionShader = {
  uniforms: {
    tDiffuse: { value: null },
    uBits: { value: 8 },
    uBlock: { value: 0 },
    uAmount: { value: 0 },
    uRes: { value: new THREE.Vector2(1, 1) },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uBits;
    uniform float uBlock;
    uniform float uAmount;
    uniform vec2 uRes;
    varying vec2 vUv;
    float luma(vec3 c) { return dot(c, vec3(0.299, 0.587, 0.114)); }
    float bayer(vec2 p) {
      vec2 a = mod(floor(p), 2.0);
      return fract(a.x * 0.5 + a.y * a.y * 0.75);
    }
    void main() {
      vec4 src = texture2D(tDiffuse, vUv);
      if (uAmount < 0.001) { gl_FragColor = src; return; }
      vec3 col = src.rgb;
      float levels = max(2.0, pow(2.0, uBits) - 1.0);
      vec2 px = vUv * uRes;
      if (uBlock > 0.5) {
        vec2 cell = vec2(28.0, 28.0);
        vec2 origin = floor(px / cell) * cell;
        float mn = 1.0;
        float mx = 0.0;
        for (int y = 0; y < 4; y++) {
          for (int x = 0; x < 4; x++) {
            vec2 suv = (origin + vec2(float(x) + 0.5, float(y) + 0.5) * (cell / 4.0)) / uRes;
            float L = luma(texture2D(tDiffuse, suv).rgb);
            mn = min(mn, L);
            mx = max(mx, L);
          }
        }
        float L = luma(col);
        float n = clamp((L - mn) / max(0.04, mx - mn), 0.0, 1.0);
        col = mix(col, col * (0.35 + n * 0.9), 0.85);
      }
      float d = bayer(px) - 0.5;
      col = floor(col * levels + d * 0.65) / levels;
      float bands = smoothstep(0.0, 0.15, abs(fract(luma(src.rgb) * levels) - 0.5));
      col = mix(src.rgb, col, uAmount);
      col *= 0.92 + 0.08 * bands;
      gl_FragColor = vec4(col, src.a);
    }
  `,
};

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.18, 0.42, 0.9);
composer.addPass(bloom);
const precisionPass = new ShaderPass(PrecisionShader);
composer.addPass(precisionPass);
composer.addPass(new OutputPass());

function applyClip(obj) {
  obj.traverse((o) => {
    if (o.isMesh && o.material) {
      const mats = Array.isArray(o.material) ? o.material : [o.material];
      mats.forEach((m) => {
        m.clippingPlanes = [clipPlane];
        m.clipShadows = true;
      });
    }
  });
}

function lerp(a, b, t) { return a + (b - a) * t; }
function clamp(v, a, b) { return Math.max(a, Math.min(b, v)); }
function smooth(t) { return t * t * (3 - 2 * t); }
function invLerp(a, b, v) { return clamp((v - a) / (b - a), 0, 1); }
function chapterAt(p) {
  for (let i = 0; i < CHAPTERS.length; i++) {
    if (p >= CHAPTERS[i].start && p < CHAPTERS[i].end) return i;
  }
  return CHAPTERS.length - 1;
}
function localT(p, ch) {
  return invLerp(ch.start, ch.end, p);
}

function resize() {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const pr = Math.min(window.devicePixelRatio || 1, w >= 3000 ? 1 : 1.75);
  renderer.setPixelRatio(pr);
  renderer.setSize(w, h, false);
  composer.setPixelRatio(pr);
  composer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  bloom.setSize(w * pr, h * pr);
  precisionPass.uniforms.uRes.value.set(w * pr, h * pr);
}

function maxScroll() {
  return Math.max(1, scrollEl.offsetHeight - window.innerHeight);
}

function readScroll() {
  if (state.exporting) return;
  if (state.jump) return;
  state.progress = clamp(window.scrollY / maxScroll(), 0, 1);
}

function setScrollProgress(p) {
  const y = p * maxScroll();
  window.scrollTo(0, y);
  state.progress = p;
}

CHAPTERS.forEach((ch, i) => {
  const li = document.createElement("li");
  const btn = document.createElement("button");
  btn.type = "button";
  btn.textContent = ch.name;
  btn.dataset.index = String(i);
  btn.addEventListener("click", () => jumpTo(i));
  li.appendChild(btn);
  chapterList.appendChild(li);
});

function jumpTo(i) {
  const target = CHAPTERS[i].start + 0.012;
  state.jump = { from: state.progress, to: target, t: 0, dur: 0.9 };
}

function updateCopy(p) {
  const i = chapterAt(p);
  state.chapter = i;
  const ch = CHAPTERS[i];
  const quiet = i === CHAPTERS.length - 1;
  copyEl.classList.toggle("quiet", quiet);
  if (!quiet) {
    kickerEl.textContent = ch.kicker;
    titleEl.textContent = ch.title;
    ledeEl.textContent = ch.lede;
  }
  [...chapterList.querySelectorAll("button")].forEach((b, idx) => {
    b.setAttribute("aria-current", idx === i ? "true" : "false");
  });
  fillEl.style.height = `${p * 100}%`;

  const hints = [
    "拖动揭开封装 · 光标是一束探针",
    "滚动俯视版图 · 接缝仍在发光",
    "尺度继续缩小 · 碎片落入单元",
    "拖动或点按供流 · 看单元亮起或空等",
    "滚动削薄位数 · 点按分块校准",
    "经纬从核心展开 · 再收回去",
    "拖动旋转机柜 · 看见电与液冷",
    "",
  ];
  hintEl.textContent = hints[i];

  const tools = {
    explode: i === 0 || i === 7,
    clip: i === 0 || i === 7,
    feed: i === 3,
    scale: i === 4,
  };
  document.getElementById("btn-explode").hidden = !tools.explode;
  document.getElementById("btn-clip").hidden = !tools.clip;
  document.getElementById("btn-feed").hidden = !tools.feed;
  document.getElementById("btn-scale").hidden = !tools.scale;
}

function setExplode(pkgRoot, amount) {
  const { substrate, interposer, dieA, dieB, seam, hbmGroup, spreader, bumps } = pkgRoot.userData.parts;
  const e = amount;
  substrate.position.y = 0;
  interposer.position.y = 0.18 + e * 0.22;
  dieA.position.y = 0.28 + e * 0.55;
  dieB.position.y = 0.28 + e * 0.55;
  seam.position.y = 0.34 + e * 0.55;
  hbmGroup.position.y = e * 0.72;
  spreader.position.y = 0.92 + e * 1.85;
  spreader.material.opacity = 1 - e * 0.15;
  bumps.position.y = -e * 0.15;
}

function updateCity(amount, time, feed) {
  const { countX, countZ, dummy } = city.userData;
  let i = 0;
  for (const ox of [-1.12, 1.12]) {
    for (let z = 0; z < countZ; z++) {
      for (let x = 0; x < countX; x++) {
        const wave = 0.5 + 0.5 * Math.sin(time * 1.4 + x * 0.4 + z * 0.3 + ox);
        const h = amount * (0.18 + wave * 1.15 * (0.35 + feed * 0.65));
        dummy.position.set(
          ox - 0.95 + (x + 0.5) * (1.9 / countX),
          0.34,
          -1.15 + (z + 0.5) * (2.3 / countZ)
        );
        dummy.scale.set(1.7 / countX, Math.max(0.001, h), 2.1 / countZ);
        dummy.rotation.set(0, 0, 0);
        dummy.updateMatrix();
        city.setMatrixAt(i, dummy.matrix);
        const lit = feed * wave;
        city.setColorAt(i, new THREE.Color().setRGB(0.08 + lit * 0.42, 0.09 + lit * 0.28, 0.07 + lit * 0.08));
        i++;
      }
    }
  }
  city.instanceMatrix.needsUpdate = true;
  if (city.instanceColor) city.instanceColor.needsUpdate = true;
}

function updateCompute(time, feed, scatter) {
  const n = compute.userData.n;
  const dummy = new THREE.Object3D();
  let i = 0;
  const span = 2.2;
  for (let z = 0; z < n; z++) {
    for (let x = 0; x < n; x++) {
      const id = i;
      const wait = feed < 0.45;
      const pulse = wait ? 0.08 : 0.45 + 0.55 * Math.abs(Math.sin(time * 3.0 + id * 0.07));
      dummy.position.set(
        -span / 2 + (x + 0.5) * (span / n),
        0.02 + pulse * 0.05 * scatter,
        -span / 2 + (z + 0.5) * (span / n)
      );
      dummy.scale.set((span / n) * 0.72, (span / n) * (0.35 + pulse * 0.9), (span / n) * 0.72);
      dummy.updateMatrix();
      compute.setMatrixAt(i, dummy.matrix);
      if (wait) compute.setColorAt(i, new THREE.Color(0x14181c));
      else compute.setColorAt(i, new THREE.Color().setRGB(0.25 + pulse * 0.7, 0.22 + pulse * 0.45, 0.12));
      i++;
    }
  }
  compute.instanceMatrix.needsUpdate = true;
  compute.instanceColor.needsUpdate = true;
}

function flowPoint(u, seed) {
  const side = seed > 0.5 ? 1 : -1;
  const stack = Math.floor((seed * 97) % 4);
  const z = -1.42 + stack * 0.94;
  const hx = side * 2.62;
  if (u < 0.22) {
    const t = u / 0.22;
    return [hx, 0.35 + t * 0.2, z];
  }
  if (u < 0.4) {
    const t = (u - 0.22) / 0.18;
    return [lerp(hx, side * 1.9, t), 0.32, lerp(z, z * 0.4, t)];
  }
  if (u < 0.62) {
    const t = (u - 0.4) / 0.22;
    return [lerp(side * 1.9, side * 0.4, t), 0.36, lerp(z * 0.4, (seed - 0.5) * 1.6, t)];
  }
  if (u < 0.82) {
    const t = (u - 0.62) / 0.2;
    return [side * 0.4 + Math.sin(t * 8 + seed * 10) * 0.3, 0.38, (seed - 0.5) * 1.6];
  }
  const t = (u - 0.82) / 0.18;
  return [lerp(side * 0.4, hx, t), 0.36, lerp((seed - 0.5) * 1.6, z, t)];
}

function updateParticles(time, p) {
  const feed = state.user.feed;
  const flowAmt = invLerp(0.34, 0.4, p) * (1 - invLerp(0.74, 0.8, p));
  flowLines.visible = flowAmt > 0.05;
  flowMat.opacity = flowAmt * (0.55 + feed * 0.45);
  flowLines.traverse((o) => {
    if (o.userData.flowTube) o.material.opacity = flowMat.opacity;
  });
  dataPts.visible = (flowAmt > 0.02 && p < 0.74 && !(p > 0.62 && p < 0.75)) || (p > 0.12 && p < 0.28);
  dataPts.material.uniforms.uTime.value = time;
  dataPts.material.uniforms.uOpacity.value = Math.max(flowAmt, p > 0.13 && p < 0.26 ? 0.55 : 0) * (0.35 + feed * 0.65);
  const pos = dataPts.geometry.attributes.position;
  const seed = dataPts.geometry.attributes.seed;
  for (let i = 0; i < pos.count; i++) {
    const s = seed.array[i];
    const u = (s + time * (0.08 + feed * 0.12)) % 1;
    if (p > 0.13 && p < 0.27) {
      const x = (s - 0.5) * 4.8;
      const z = ((s * 13) % 1 - 0.5) * 3.2;
      const along = (u + s) % 1;
      pos.setXYZ(i, lerp(-0.05, 0.05, along), 0.5 + Math.sin(along * 12 + time) * 0.04, z * 0.2 + (along - 0.5) * 2.4);
    } else {
      const pt = flowPoint(u, s);
      pos.setXYZ(i, pt[0], pt[1], pt[2]);
    }
  }
  pos.needsUpdate = true;

  const deep = invLerp(0.25, 0.3, p) * (1 - invLerp(0.37, 0.4, p));
  taskPts.visible = deep > 0.02;
  taskPts.material.uniforms.uOpacity.value = deep * 0.55;
  taskPts.material.uniforms.uTime.value = time;
  const tp = taskPts.geometry.attributes.position;
  const ts = taskPts.geometry.attributes.seed;
  for (let i = 0; i < tp.count; i++) {
    const s = ts.array[i];
    const u = clamp(deep * 1.2 - s * 0.2, 0, 1);
    const ang = s * Math.PI * 2;
    const r = lerp(0.05, 1.05, u);
    tp.setXYZ(i, -1.12 + Math.cos(ang + time * 0.2) * r, 0.7 + (1 - u) * 0.8, Math.sin(ang) * r);
  }
  tp.needsUpdate = true;

  const rackAmt = invLerp(0.8, 0.86, p) * (1 - invLerp(0.92, 0.96, p));
  powerPts.visible = rackAmt > 0.02;
  coolPts.visible = rackAmt > 0.02;
  powerPts.material.uniforms.uOpacity.value = rackAmt * 0.55;
  coolPts.material.uniforms.uOpacity.value = rackAmt * 0.5;
  const pp = powerPts.geometry.attributes.position;
  const ps = powerPts.geometry.attributes.seed;
  for (let i = 0; i < pp.count; i++) {
    const s = ps.array[i];
    const u = (s + time * 0.18) % 1;
    pp.setXYZ(i, (s - 0.5) * 2.4, u * 12.0, 1.15);
  }
  pp.needsUpdate = true;
  const cp = coolPts.geometry.attributes.position;
  const cs = coolPts.geometry.attributes.seed;
  for (let i = 0; i < cp.count; i++) {
    const s = cs.array[i];
    const u = (s + time * 0.22) % 1;
    const side = s > 0.5 ? 1.85 : -1.85;
    cp.setXYZ(i, side, 12.0 - u * 12.0, 0.9);
  }
  cp.needsUpdate = true;
}

const camPos = new THREE.Vector3();
const camLook = new THREE.Vector3();

function cameraFor(p) {
  const keys = [
    { p: 0.0, pos: [7.2, 4.8, 8.0], look: [0.1, 0.55, 0], fov: 34 },
    { p: 0.08, pos: [6.0, 4.0, 6.8], look: [0, 0.7, 0], fov: 32 },
    { p: 0.13, pos: [0.15, 9.4, 0.35], look: [0, 0.4, 0], fov: 30 },
    { p: 0.22, pos: [0.0, 8.2, 0.2], look: [0, 0.5, 0], fov: 28 },
    { p: 0.28, pos: [-1.12, 2.4, 2.1], look: [-1.12, 0.45, 0], fov: 36 },
    { p: 0.35, pos: [-1.12, 1.35, 1.35], look: [-1.12, 0.48, 0], fov: 40 },
    { p: 0.4, pos: [6.0, 4.0, 6.4], look: [0, 0.5, 0], fov: 34 },
    { p: 0.5, pos: [4.6, 3.1, 5.2], look: [0, 0.45, 0], fov: 32 },
    { p: 0.54, pos: [0.1, 8.6, 0.25], look: [0, 0.45, 0], fov: 28 },
    { p: 0.61, pos: [0.0, 7.4, 0.15], look: [0, 0.5, 0], fov: 27 },
    { p: 0.66, pos: [-1.12, 3.4, 3.2], look: [-1.12, 0.55, 0], fov: 34 },
    { p: 0.73, pos: [-1.12, 3.8, 3.6], look: [-1.12, 0.55, 0], fov: 32 },
    { p: 0.77, pos: [11.5, 8.0, 12.0], look: [0, 0.3, 0], fov: 36 },
    { p: 0.82, pos: [5.6, 3.4, 5.2], look: [0, 0.3, 0], fov: 34 },
    { p: 0.86, pos: [11.0, 7.6, 13.5], look: [0, 6.1, 0], fov: 38 },
    { p: 0.91, pos: [18, 11, 20], look: [0, 5.5, 0], fov: 40 },
    { p: 0.95, pos: [9, 6.2, 11], look: [0, 1.0, 0], fov: 36 },
    { p: 1.0, pos: [7.2, 4.8, 8.0], look: [0.1, 0.55, 0], fov: 34 },
  ];
  let a = keys[0];
  let b = keys[keys.length - 1];
  for (let i = 0; i < keys.length - 1; i++) {
    if (p >= keys[i].p && p <= keys[i + 1].p) {
      a = keys[i];
      b = keys[i + 1];
      break;
    }
  }
  const t = smooth(invLerp(a.p, b.p, p));
  camPos.set(lerp(a.pos[0], b.pos[0], t), lerp(a.pos[1], b.pos[1], t), lerp(a.pos[2], b.pos[2], t));
  camLook.set(lerp(a.look[0], b.look[0], t), lerp(a.look[1], b.look[1], t), lerp(a.look[2], b.look[2], t));
  camera.fov = lerp(a.fov, b.fov, t);
  camera.updateProjectionMatrix();

  if (p < 0.14 || p > 0.94) {
    const yaw = state.user.yaw;
    const pitch = state.user.pitch;
    const r = camPos.distanceTo(camLook);
    camPos.x = camLook.x + Math.sin(yaw) * Math.cos(pitch) * r;
    camPos.z = camLook.z + Math.cos(yaw) * Math.cos(pitch) * r;
    camPos.y = camLook.y + Math.sin(pitch) * r + 1.4;
  } else if (p > 0.84 && p < 0.92) {
    const yaw = state.user.yaw;
    camPos.x = Math.sin(yaw) * 13.5;
    camPos.z = Math.cos(yaw) * 13.5;
    camPos.y = 7.8;
  }

  camera.position.copy(camPos);
  camera.lookAt(camLook);
}

function updateWorld(p, time) {
  const ch = chapterAt(p);
  const explodeScroll = p < 0.13 ? 0.55 + localT(p, CHAPTERS[0]) * 0.28 : state.user.explode;
  const explode = p < 0.13 && !state.user._explodeTouched ? explodeScroll : state.user.explode;
  setExplode(pkg, explode);
  pkg.userData.parts.spreader.visible = explode < 0.18;

  clipPlane.constant = state.user.clipOn ? lerp(-3.4, 3.4, state.user.clip) : 8;

  const cityAmt =
    invLerp(0.12, 0.16, p) * (1 - invLerp(0.25, 0.29, p)) +
    invLerp(0.5, 0.53, p) * (1 - invLerp(0.62, 0.66, p));
  city.visible = cityAmt > 0.01;
  if (city.visible) updateCity(cityAmt, time, state.user.feed);

  const deepAmt = invLerp(0.27, 0.33, p) * (1 - invLerp(0.38, 0.42, p));
  const loomAmt = invLerp(0.63, 0.67, p) * (1 - invLerp(0.73, 0.76, p));
  compute.visible = deepAmt > 0.02 || loomAmt > 0.02 || (p > 0.4 && p < 0.52);
  pkg.userData.parts.dieA.visible = deepAmt < 0.2;
  pkg.userData.parts.dieB.visible = true;
  pkg.userData.parts.seam.visible = true;
  compute.position.set(p > 0.4 && p < 0.52 ? 0 : -1.12, p > 0.4 && p < 0.52 ? 0.4 : 0.42, 0);
  if (compute.visible) updateCompute(time, state.user.feed, Math.max(deepAmt, loomAmt, 0.4));

  pkg.visible = p < 0.745 || p > 0.935;
  if (p > 0.12 && p < 0.74) pkg.userData.parts.spreader.visible = false;
  if (explode >= 0.18) pkg.userData.parts.spreader.visible = false;
  pkg.rotation.y = p < 0.12 ? Math.sin(p * 8) * 0.08 : 0;
  const pkgScale = p > 0.74 && p < 0.78 ? lerp(1, 0.18, invLerp(0.74, 0.78, p)) : p > 0.93 ? lerp(0.18, 1, invLerp(0.93, 1, p)) : 1;
  pkg.scale.setScalar(pkgScale);
  if (p > 0.93) pkg.position.set(0, 0, 0);

  server.visible = p > 0.745 && p < 0.805;
  server.scale.setScalar(lerp(0.2, 1, invLerp(0.745, 0.78, p)));
  gb200.visible = p > 0.80 && p < 0.855;
  gb200.scale.setScalar(1.15);
  gb200.position.set(0, 0.2, 0);
  rack.visible = p > 0.84 && p < 0.93;
  rack.scale.set(1.55, 1, 1.55);
  rack.rotation.y = 0.35 + state.user.yaw * 0.2;
  hall.visible = p > 0.885 && p < 0.96;
  hall.scale.setScalar(lerp(0.4, 1, invLerp(0.885, 0.91, p)));

  floor.visible = p < 0.75 || p > 0.93;
  grid.visible = floor.visible;

  loom.visible = loomAmt > 0.01;
  const open = loomAmt * (0.35 + 0.65 * (state.user.loom || localT(p, CHAPTERS[5])));
  loom.scale.setScalar(0.35 + open * 1.35);
  loom.position.set(-1.12, 0.72, 0);
  loom.userData.warpMat.opacity = Math.min(1, open * 1.1);
  loom.userData.weftMat.opacity = Math.min(1, open * 1.1);
  loom.userData.warpMeshMat.opacity = Math.min(0.9, open);
  loom.userData.weftMeshMat.opacity = Math.min(0.85, open);
  loom.position.y = 0.62;
  loom.rotation.y = time * 0.1;

  const inf = localT(p, CHAPTERS[5]);
  glyphIn.material.opacity = loomAmt * (inf < 0.45 ? 1 - inf : 0);
  glyphOut.material.opacity = loomAmt * (inf > 0.55 ? (inf - 0.55) / 0.45 : 0);
  glyphIn.position.y = 1.4 - inf * 0.6;
  glyphOut.position.y = 0.8 + inf * 0.5;

  seamLight.position.set(0, 0.5 + explode * 0.5, 0);
  seamLight.intensity = 0.38 + Math.sin(time * 2.2) * 0.08;

  const ndc = state.pointer;
  probe.position.set(ndc.x * 4.5, 1.6, ndc.y * 3.2);
  probe.intensity = 0.85;

  let bits = 8;
  let block = state.user.blockScale ? 1 : 0;
  let amount = 0;
  if (p > 0.508 && p < 0.617) {
    const t = localT(p, CHAPTERS[4]);
    bits = t < 0.62 ? lerp(8, 2, t / 0.62) : 2;
    if (t > 0.62) block = 1;
    amount = 1;
    if (state.user._bitsTouched) bits = state.user.bits;
  }
  precisionPass.uniforms.uBits.value = bits;
  precisionPass.uniforms.uBlock.value = block;
  precisionPass.uniforms.uAmount.value = amount;

  bloom.strength = p > 0.88 ? 0.24 : 0.16;
  updateParticles(time, p);
  cameraFor(p);
  updateCopy(p);
}

function render() {
  composer.render();
}

function frameTime(now) {
  if (state.exporting) return state.time;
  return now * 0.001;
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  if (state.exporting) return;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  state.time += dt;

  if (state.jump) {
    state.jump.t += dt;
    const u = clamp(state.jump.t / state.jump.dur, 0, 1);
    const e = smooth(u);
    setScrollProgress(lerp(state.jump.from, state.jump.to, e));
    if (u >= 1) state.jump = null;
  } else {
    readScroll();
  }

  updateWorld(state.progress, state.time);
  render();
}

function onPointer(e) {
  const x = e.clientX / window.innerWidth;
  const y = e.clientY / window.innerHeight;
  state.pointer.set(x * 2 - 1, -(y * 2 - 1));
}

canvas.addEventListener("pointerdown", (e) => {
  state.dragging = true;
  state.lastX = e.clientX;
  state.lastY = e.clientY;
  const p = state.progress;
  if (p < 0.14 || p > 0.93) state.dragMode = e.shiftKey ? "clip" : "orbit";
  else if (p > 0.37 && p < 0.51) state.dragMode = "feed";
  else if (p > 0.50 && p < 0.62) state.dragMode = "bits";
  else if (p > 0.61 && p < 0.75) state.dragMode = "loom";
  else if (p > 0.84 && p < 0.93) state.dragMode = "orbit";
  else state.dragMode = "orbit";
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  onPointer(e);
  if (!state.dragging) return;
  const dx = e.clientX - state.lastX;
  const dy = e.clientY - state.lastY;
  state.lastX = e.clientX;
  state.lastY = e.clientY;
  if (state.dragMode === "orbit") {
    if (Math.abs(dy) > Math.abs(dx) && state.progress < 0.14) {
      state.user.explode = clamp(state.user.explode - dy * 0.003, 0, 1);
      state.user._explodeTouched = true;
      document.getElementById("btn-explode").setAttribute("aria-pressed", state.user.explode > 0.4 ? "true" : "false");
    } else {
      state.user.yaw += dx * 0.005;
      state.user.pitch = clamp(state.user.pitch + dy * 0.004, -0.2, 0.9);
    }
  } else if (state.dragMode === "clip") {
    state.user.clipOn = true;
    state.user.clip = clamp(state.user.clip + dx * 0.002, 0, 1);
  } else if (state.dragMode === "feed") {
    state.user.feed = clamp(state.user.feed + dx * 0.003, 0, 1);
    document.getElementById("btn-feed").setAttribute("aria-pressed", state.user.feed > 0.5 ? "true" : "false");
  } else if (state.dragMode === "bits") {
    state.user.bits = clamp(state.user.bits - dy * 0.02, 2, 8);
    state.user._bitsTouched = true;
  } else if (state.dragMode === "loom") {
    state.user.loom = clamp(state.user.loom + dy * -0.003, 0, 1);
  }
});
canvas.addEventListener("pointerup", () => {
  state.dragging = false;
  state.dragMode = null;
});
window.addEventListener("pointermove", onPointer);

document.getElementById("btn-explode").addEventListener("click", () => {
  state.user.explode = state.user.explode > 0.4 ? 0.08 : 1;
  state.user._explodeTouched = true;
  document.getElementById("btn-explode").setAttribute("aria-pressed", state.user.explode > 0.4 ? "true" : "false");
});
document.getElementById("btn-clip").addEventListener("click", () => {
  state.user.clipOn = !state.user.clipOn;
  if (state.user.clipOn && state.user.clip === 0) state.user.clip = 0.5;
  document.getElementById("btn-clip").setAttribute("aria-pressed", state.user.clipOn ? "true" : "false");
});
document.getElementById("btn-feed").addEventListener("click", () => {
  state.user.feed = state.user.feed > 0.5 ? 0.12 : 1;
  document.getElementById("btn-feed").setAttribute("aria-pressed", state.user.feed > 0.5 ? "true" : "false");
});
document.getElementById("btn-scale").addEventListener("click", () => {
  state.user.blockScale = !state.user.blockScale;
  document.getElementById("btn-scale").setAttribute("aria-pressed", state.user.blockScale ? "true" : "false");
});

window.addEventListener("keydown", (e) => {
  if (e.key === "ArrowDown" || e.key === "PageDown") {
    e.preventDefault();
    jumpTo(Math.min(CHAPTERS.length - 1, state.chapter + 1));
  } else if (e.key === "ArrowUp" || e.key === "PageUp") {
    e.preventDefault();
    jumpTo(Math.max(0, state.chapter - 1));
  } else if (e.key === "Home") {
    jumpTo(0);
  } else if (e.key === "End") {
    jumpTo(CHAPTERS.length - 1);
  } else if (e.key === "e" || e.key === "E") {
    document.getElementById("btn-explode").click();
  } else if (e.key === "c" || e.key === "C") {
    document.getElementById("btn-clip").click();
  } else if (e.key === "f" || e.key === "F") {
    document.getElementById("btn-feed").click();
  } else if (e.key === "b" || e.key === "B") {
    document.getElementById("btn-scale").click();
  }
});

window.addEventListener("resize", resize);
window.addEventListener("scroll", readScroll, { passive: true });

function exportProgress(t) {
  const u = clamp(t / EXPORT_SECONDS, 0, 1);
  const pace = [
    [0.0, 0.0],
    [0.14, 0.133],
    [0.27, 0.25],
    [0.4, 0.375],
    [0.53, 0.508],
    [0.64, 0.617],
    [0.76, 0.742],
    [0.92, 0.908],
    [1.0, 1.0],
  ];
  for (let i = 0; i < pace.length - 1; i++) {
    if (u >= pace[i][0] && u <= pace[i + 1][0]) {
      const k = invLerp(pace[i][0], pace[i + 1][0], u);
      return lerp(pace[i][1], pace[i + 1][1], k);
    }
  }
  return 1;
}

window.videoExport = {
  runs: ["page"],
  async begin(name, opts = {}) {
    if (name !== "page") throw new Error("unknown run");
    const fps = opts.fps || 60;
    state.exporting = true;
    state.exportFps = fps;
    state.time = 0;
    state.user.explode = 0.72;
    state.user.clip = 0;
    state.user.clipOn = false;
    state.user.feed = 1;
    state.user.bits = 8;
    state.user.blockScale = false;
    state.user.yaw = 0.55;
    state.user.pitch = 0.46;
    state.user.loom = 0;
    state.user._explodeTouched = false;
    state.user._bitsTouched = false;
    setScrollProgress(0);
    updateWorld(0, 0);
    render();
    return { frames: Math.round(EXPORT_SECONDS * fps) };
  },
  async frame(i) {
    const fps = state.exportFps || 60;
    const t = i / fps;
    state.time = t;
    const p = exportProgress(t);
    setScrollProgress(p);
    if (p < 0.133) state.user.explode = 0.55 + (p / 0.133) * 0.28;
    if (p > 0.508 && p < 0.617) {
      const lt = localT(p, CHAPTERS[4]);
      state.user.blockScale = lt > 0.62;
    }
    updateWorld(p, t);
    render();
    await new Promise((r) => requestAnimationFrame(r));
  },
  end() {
    state.exporting = false;
    last = performance.now();
  },
};

resize();
updateWorld(0, 0);
render();
requestAnimationFrame(loop);
