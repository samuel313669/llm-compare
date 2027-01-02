import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { SSAOPass } from 'three/addons/postprocessing/SSAOPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { createMaterials } from './palette.js';
import { buildMainIsland, buildDebris, MAIN } from './island.js';
import { buildCity } from './city.js';
import { buildTemple } from './temple.js';
import { buildSatellites } from './satellites.js';
import { buildBridges } from './bridges.js';
import { buildSkyAndClouds, buildWaterfalls, buildGodRays, buildBirds, updateNature } from './nature.js';
import { createViewpoints, createTour } from './views.js';

const viewsEl = document.getElementById('views');
const mats = createMaterials();
const anim = { flags: [] };

const scene = new THREE.Scene();
scene.fog = new THREE.FogExp2(0xc5d2de, 0.0007);

const camera = new THREE.PerspectiveCamera(46, window.innerWidth / window.innerHeight, 0.4, 2400);
const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 0.88;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
document.body.appendChild(renderer.domElement);

const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
scene.environmentIntensity = 0.32;

const hemi = new THREE.HemisphereLight(0xffe0b8, 0x8a7d9a, 0.7);
scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffcc90, 2.6);
sun.position.set(-90, 110, 70);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.camera.near = 10;
sun.shadow.camera.far = 420;
sun.shadow.camera.left = -180;
sun.shadow.camera.right = 180;
sun.shadow.camera.top = 180;
sun.shadow.camera.bottom = -180;
sun.shadow.bias = -0.00025;
scene.add(sun);
scene.add(sun.target);
const fill = new THREE.DirectionalLight(0x8aa4c8, 0.38);
fill.position.set(60, 40, -80);
scene.add(fill);
const bounce = new THREE.PointLight(0xd8c8ff, 1.4, 180, 1.6);
bounce.position.set(0, -36, 20);
scene.add(bounce);

buildSkyAndClouds(scene, mats, anim);
buildMainIsland(scene, mats, anim);
buildCity(scene, mats, anim);
buildTemple(scene, mats, anim);
buildSatellites(scene, mats, anim);
buildBridges(scene, mats, anim);
buildDebris(scene, mats, anim);
buildWaterfalls(scene, mats, anim);
buildGodRays(scene, mats, anim);
buildBirds(scene, mats, anim);

const viewpoints = createViewpoints();
const tour = createTour();
let viewIndex = 0;
let flying = null;
let exportMode = false;
let worldTime = 0;
let lastNow = performance.now();

const controls = new OrbitControls(camera, renderer.domElement);
controls.enableDamping = true;
controls.dampingFactor = 0.06;
controls.enablePan = true;
controls.screenSpacePanning = false;
controls.maxPolarAngle = Math.PI * 0.92;

function applyViewLimits(v) {
  controls.minDistance = v.min;
  controls.maxDistance = v.max;
  controls.minPolarAngle = v.minPolar;
  controls.maxPolarAngle = v.maxPolar;
}

function setView(i, instant = false) {
  viewIndex = (i + viewpoints.length) % viewpoints.length;
  const v = viewpoints[viewIndex];
  applyViewLimits(v);
  [...viewsEl.children].forEach((b, idx) => b.classList.toggle('active', idx === viewIndex));
  if (instant) {
    camera.position.copy(v.pos);
    controls.target.copy(v.target);
    flying = null;
    controls.update();
  } else {
    flying = {
      t: 0,
      dur: 1.45,
      fromPos: camera.position.clone(),
      toPos: v.pos.clone(),
      fromT: controls.target.clone(),
      toT: v.target.clone(),
    };
  }
}

viewpoints.forEach((v, i) => {
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.textContent = v.name;
  btn.addEventListener('click', () => setView(i));
  viewsEl.appendChild(btn);
});

window.addEventListener('keydown', (e) => {
  if (exportMode) return;
  if (e.key === ']' || e.key === 'ArrowRight') setView(viewIndex + 1);
  if (e.key === '[' || e.key === 'ArrowLeft') setView(viewIndex - 1);
  const n = Number(e.key);
  if (n >= 1 && n <= 9) setView(n - 1);
});

setView(0, true);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
let ssao = null;
try {
  ssao = new SSAOPass(scene, camera, window.innerWidth, window.innerHeight);
  ssao.kernelRadius = 8;
  ssao.minDistance = 0.0015;
  ssao.maxDistance = 0.08;
  ssao.output = SSAOPass.OUTPUT.Default;
  composer.addPass(ssao);
} catch (err) {
  console.warn('SSAO unavailable', err);
}
const bloom = new UnrealBloomPass(new THREE.Vector2(window.innerWidth, window.innerHeight), 0.18, 0.55, 0.88);
composer.addPass(bloom);
composer.addPass(new OutputPass());

function clampSize(w, h) {
  const maxW = 3840;
  const maxH = 2160;
  const s = Math.min(1, maxW / w, maxH / h);
  return { w: Math.max(1, Math.round(w * s)), h: Math.max(1, Math.round(h * s)) };
}

function resize() {
  const { w, h } = clampSize(window.innerWidth, window.innerHeight);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setSize(w, h, false);
  composer.setSize(w, h);
  if (ssao) ssao.setSize(w, h);
  bloom.setSize(w, h);
}
window.addEventListener('resize', resize);
resize();

function eventWindow(t, period, start, dur) {
  const u = ((t % period) + period) % period;
  return u >= start && u < start + dur ? (u - start) / dur : -1;
}

function updateWorld(t) {
  updateNature(anim, t, 0.016);

  anim.flags.forEach((f) => {
    const gust = eventWindow(t, 36, 26, 2.8);
    const amp = gust >= 0 ? 0.55 : 0.22;
    f.mesh.rotation.y = Math.sin(t * 1.6 + f.phase) * amp + (gust >= 0 ? 0.45 : 0);
    f.mesh.rotation.z = Math.sin(t * 2.1 + f.phase) * 0.08;
  });

  if (anim.rings) {
    anim.rings.forEach((r) => {
      r.obj.rotation.y += 0; 
      r.obj.rotation.z = r.dir * t * r.speed;
      r.obj.rotation.x = 0.4 + Math.sin(t * 0.2 + r.speed) * 0.15;
    });
  }
  if (anim.crystalBall) {
    const pulse = 1.15 + Math.sin(t * 1.3) * 0.25;
    anim.crystalBall.material.emissiveIntensity = pulse;
  }
  if (anim.crystals) {
    anim.crystals.forEach((c, i) => {
      c.material.emissiveIntensity = 1.1 + Math.sin(t * 0.9 + i) * 0.35;
    });
  }
  if (anim.waterWheel) anim.waterWheel.rotation.x = t * 0.55;
  if (anim.wheelDrops) {
    anim.wheelDrops.forEach((d) => {
      const u = (t * 0.55 + d.phase) % 1;
      d.mesh.position.set(Math.sin(u * 4) * 0.4, 8 - u * 6, 8 + u * 1.5);
      d.mesh.visible = u < 0.85;
    });
  }
  if (anim.airship) {
    anim.airship.position.y = 16 + Math.sin(t * 0.7) * 0.45;
    anim.airship.rotation.z = Math.sin(t * 0.55) * 0.04;
    anim.airship.rotation.x = Math.sin(t * 0.4) * 0.03;
  }
  if (anim.propeller) anim.propeller.rotation.x = t * 6;
  if (anim.crane) {
    const cyc = eventWindow(t, 36, 12, 5);
    const k = cyc < 0 ? 0 : Math.sin(cyc * Math.PI);
    anim.crane.crate.position.y = anim.crane.baseY + k * 2.4;
  }
  if (anim.lighthouseBeam && anim.lighthouse) {
    anim.lighthouseBeam.rotation.y = t * 0.35;
  }
  if (anim.debris) {
    anim.debris.forEach((d) => {
      d.obj.rotation.y = t * d.spin;
      d.obj.position.y = d.baseY + Math.sin(t * 0.4 + d.phase) * 0.8;
    });
  }
  if (anim.floaters) {
    anim.floaters.forEach((d) => {
      d.obj.rotation.y = t * d.spin;
      d.obj.rotation.x = t * d.spin * 0.4;
      d.obj.position.y = d.baseY + Math.sin(t * 0.5 + d.phase) * 0.7;
    });
  }
  if (anim.vines) {
    anim.vines.forEach((v) => {
      v.mesh.rotation.z = v.base + Math.sin(t * 0.8 + v.phase) * 0.08;
    });
  }
  if (anim.grapeLeaves) {
    anim.grapeLeaves.forEach((m, i) => {
      m.rotation.z = Math.sin(t * 1.1 + i) * 0.08;
    });
  }
  if (anim.cypress) {
    anim.cypress.rotation.z = Math.sin(t * 0.5) * 0.015;
  }

  const bell = eventWindow(t, 36, 0.2, 2.4);
  if (anim.clockBell) {
    anim.clockBell.hammer.rotation.z = bell >= 0 ? Math.sin(bell * Math.PI * 6) * 0.5 : 0;
  }
  if (anim.birds) {
    anim.birds.forEach((b) => {
      b.scare = bell >= 0 && b.flock === 1 ? Math.sin(bell * Math.PI) : 0;
    });
  }

  const shadowShift = Math.sin(t * 0.07) * 18;
  sun.position.set(-90 + shadowShift, 110, 70);
}

function clampCamera() {
  if (camera.position.y < -52) camera.position.y = -52;
  const v = viewpoints[viewIndex];
  if (v.id !== 'bottom' && v.id !== 'pano' && v.id !== 'ring' && v.id !== 'light') {
    if (camera.position.y < v.target.y - 6) camera.position.y = v.target.y - 6;
  }
}

function renderFrame() {
  composer.render();
}

function tickInteractive(now) {
  const dt = Math.min(0.05, (now - lastNow) / 1000);
  lastNow = now;
  if (!exportMode) {
    worldTime += dt;
    if (flying) {
      flying.t += dt;
      const u = Math.min(1, flying.t / flying.dur);
      const s = u * u * (3 - 2 * u);
      camera.position.lerpVectors(flying.fromPos, flying.toPos, s);
      controls.target.lerpVectors(flying.fromT, flying.toT, s);
      if (u >= 1) flying = null;
    } else {
      controls.update();
    }
    clampCamera();
    updateWorld(worldTime);
    renderFrame();
  }
  requestAnimationFrame(tickInteractive);
}

requestAnimationFrame(tickInteractive);

window.videoExport = {
  runs: ['tour'],
  async begin(name, { fps } = { fps: 60 }) {
    if (name !== 'tour') throw new Error('unknown run');
    exportMode = true;
    viewsEl.classList.add('hidden');
    controls.enabled = false;
    flying = null;
    worldTime = 0;
    const frames = Math.round(tour.duration * fps);
    const pose = tour.sample(0);
    camera.position.copy(pose.pos);
    camera.lookAt(pose.look);
    updateWorld(0);
    renderFrame();
    return { frames };
  },
  async frame(i) {
    const fps = this._fps || 60;
    const t = i / fps;
    worldTime = t;
    const pose = tour.sample(t);
    camera.position.copy(pose.pos);
    camera.up.set(0, 1, 0);
    camera.lookAt(pose.look);
    updateWorld(t);
    renderFrame();
  },
  end() {
    exportMode = false;
    viewsEl.classList.remove('hidden');
    controls.enabled = true;
    setView(viewIndex, true);
  },
};

const _begin = window.videoExport.begin.bind(window.videoExport);
window.videoExport.begin = async (name, opts = {}) => {
  window.videoExport._fps = opts.fps || 60;
  return _begin(name, opts);
};
