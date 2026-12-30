import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

/* ==========================================================================
   AURELIA ATELIER 33 · 3D 互动黑胶唱片机
   单文件实现：Three.js 程序化建模 + 离屏 Canvas 贴图 + 原生 Web Audio API
   ========================================================================== */

const RPM_33 = 100 / 3;
const RPM_45 = 45;
const RATE_45 = RPM_45 / RPM_33; // 1.35
const PLATTER_CENTER = new THREE.Vector3(-0.95, 0, -0.18);
const BASE_TOP = 1.07;
const PLATTER_Y = BASE_TOP + 0.006;
const PLATTER_H = 0.2;
const PLATTER_TOP = PLATTER_Y + PLATTER_H;
const PLATTER_RADIUS = 2.78;
const RECORD_RADIUS = 2.34;
const LABEL_RADIUS = 0.78;
const RECORD_THICKNESS = 0.038;
const RECORD_BOTTOM = PLATTER_TOP + 0.022;
const RECORD_TOP = RECORD_BOTTOM + RECORD_THICKNESS;
const ARM_PIVOT = new THREE.Vector3(3.15, 1.615, -1.68);
const ARM_TIP = { x: 3.63, z: 0.085 };
const ARM_TIP_Y = -0.236;
const ARM_LENGTH = Math.hypot(ARM_TIP.x, ARM_TIP.z);
const ARM_PHI = Math.atan2(ARM_TIP.z, ARM_TIP.x);
const ARM_REST_YAW = -1.54;
const ARM_PITCH_DOWN = -0.012;
const ARM_PITCH_UP = 0.068;
const GROOVE_OUTER_R = 2.1;
const GROOVE_INNER_R = 0.71;
const PICKUP_LIGHT = new THREE.Vector3(1.6, 5.2, 7.4);

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => t * t * (3 - 2 * t);
const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const damp = (cur, target, lambda, dt) => cur + (target - cur) * (1 - Math.exp(-lambda * dt));
const fmtTime = (sec) => {
  if (!isFinite(sec) || sec < 0) sec = 0;
  const s = Math.floor(sec);
  return `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
};

const $ = (sel) => document.querySelector(sel);
const dom = {
  stage: $('#stage'),
  loading: $('#loadingScreen'),
  loadingText: $('#loadingText'),
  statusPill: $('#playStatusPill'),
  statusText: $('#statusText'),
  resetViewBtn: $('#resetViewBtn'),
  sourceBadge: $('#sourceBadge'),
  trackTitle: $('#trackTitle'),
  trackSubtitle: $('#trackSubtitle'),
  progressTrack: $('#progressTrack'),
  progressFill: $('#progressFill'),
  progressKnob: $('#progressKnob'),
  timeCurrent: $('#timeCurrent'),
  timeTotal: $('#timeTotal'),
  recordSpec: $('#recordSpec'),
  trackList: $('#trackList'),
  trackBtn0: $('#trackBtn0'),
  trackBtn1: $('#trackBtn1'),
  trackDur0: $('#trackDur0'),
  trackDur1: $('#trackDur1'),
  localTrackBtn: $('#localTrackBtn'),
  localTrackTitle: $('#localTrackTitle'),
  localTrackMeta: $('#localTrackMeta'),
  trackDur2: $('#trackDur2'),
  playBtn: $('#playBtn'),
  prevBtn: $('#prevBtn'),
  nextBtn: $('#nextBtn'),
  rpmNote: $('#rpmNote'),
  rpmSwitch: $('#rpmSwitch'),
  albumSwatches: $('#albumSwatches'),
  albumName: $('#albumName'),
  volumeControl: $('#volumeControl'),
  volumeValue: $('#volumeValue'),
  noiseToggle: $('#noiseToggle'),
  noiseControl: $('#noiseControl'),
  noiseValue: $('#noiseValue'),
  noiseGroup: $('.noise-group'),
  importBtn: $('#importBtn'),
  fileInput: $('#fileInput'),
  gestureHint: $('#gestureHint'),
  sceneTooltip: $('#sceneTooltip'),
  toast: $('#toast'),
};

const state = {
  playing: false,
  pausedOnce: false,
  ended: false,
  rpm: RPM_33,
  volume: 0.72,
  noiseEnabled: true,
  noiseVolume: 0.38,
  album: 'classic',
  trackIndex: 0,
  sourceKind: 'procedural',
  localLoaded: false,
  localFileName: '',
};

const ALBUMS = {
  classic: {
    name: '经典黑胶',
    en: 'CLASSIC BLACK',
    base: 0x111114,
    edge: 0x0a0a0d,
    roughness: 0.27,
    metalness: 0.34,
    clearcoat: 1.0,
    clearcoatRoughness: 0.1,
    opacity: 1,
    transparent: false,
    normalScale: 0.9,
    overlay: 0xffd8a2,
    secondary: 0x9fb3cf,
    overlayIntensity: 1.0,
    labelVariant: 'classic',
    ring: 0x1a1a22,
  },
  amber: {
    name: '琥珀透明彩胶',
    en: 'AMBER VINYL',
    base: 0xc97220,
    edge: 0x8f4a11,
    roughness: 0.22,
    metalness: 0.12,
    clearcoat: 1.0,
    clearcoatRoughness: 0.06,
    opacity: 0.84,
    transparent: true,
    normalScale: 0.8,
    overlay: 0xffd28c,
    secondary: 0xffa57d,
    overlayIntensity: 0.95,
    labelVariant: 'amber',
    ring: 0x1a3a2f,
  },
  cream: {
    name: '奶油白胶',
    en: 'CREAM VINYL',
    base: 0xead9bb,
    edge: 0xcfb894,
    roughness: 0.29,
    metalness: 0.04,
    clearcoat: 0.92,
    clearcoatRoughness: 0.13,
    opacity: 1,
    transparent: false,
    normalScale: 0.78,
    overlay: 0xfff3d8,
    secondary: 0xffbea1,
    overlayIntensity: 0.9,
    labelVariant: 'cream',
    ring: 0x8e3836,
  },
};

let toastTimer = 0;
function showToast(message, type = 'info') {
  dom.toast.textContent = message;
  dom.toast.classList.toggle('is-error', type === 'error');
  dom.toast.classList.add('is-visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => dom.toast.classList.remove('is-visible'), 2800);
}

function hideGestureHint() {
  dom.gestureHint.classList.add('is-hidden');
}