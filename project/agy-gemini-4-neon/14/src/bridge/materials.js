import * as THREE from 'three';
import { BRIDGE_CONFIG } from '../config.js';

/**
 * Generates a subtle procedural riveted-steel bump/roughness canvas texture so the
 * International Orange metallic paint catches raking golden sunset light realistically.
 */
function _createPaintedSteelMaps() {
  const size = 256;
  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d');

  // Base satin-gloss marine lacquer roughness (~0.42)
  rctx.fillStyle = '#6c6c6c';
  rctx.fillRect(0, 0, size, size);

  // Subtle horizontal & vertical riveted steel plate seams
  rctx.strokeStyle = '#929292';
  rctx.lineWidth = 2;
  for (let y = 0; y < size; y += 64) {
    rctx.beginPath();
    rctx.moveTo(0, y);
    rctx.lineTo(size, y);
    rctx.stroke();
  }
  for (let x = 0; x < size; x += 64) {
    rctx.beginPath();
    rctx.moveTo(x, 0);
    rctx.lineTo(x, size);
    rctx.stroke();
  }

  // Subtle micro-grain for coastal salt-air lacquer sheen variation
  for (let i = 0; i < 1600; i++) {
    const x = (i * 73) % size;
    const y = (i * 137) % size;
    const v = 96 + ((i * 29) % 34);
    rctx.fillStyle = `rgb(${v},${v},${v})`;
    rctx.fillRect(x, y, 2, 2);
  }

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d');
  bctx.fillStyle = '#808080';
  bctx.fillRect(0, 0, size, size);
  bctx.strokeStyle = '#505050';
  bctx.lineWidth = 2;
  for (let y = 0; y < size; y += 64) {
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.lineTo(size, y);
    bctx.stroke();
  }
  // Tiny rivet dots along plate seams
  bctx.fillStyle = '#b4b4b4';
  for (let y = 4; y < size; y += 64) {
    for (let x = 6; x < size; x += 12) {
      bctx.fillRect(x, y, 2, 2);
    }
  }

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = THREE.RepeatWrapping;
  roughnessMap.wrapT = THREE.RepeatWrapping;
  roughnessMap.repeat.set(3, 6);

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(3, 6);

  return { roughnessMap, bumpMap };
}

/**
 * Generates an authentic 6-lane asphalt roadway texture with double yellow median,
 * dashed white lane markings, and subtle tire-wear darkening.
 */
function _createRoadwayTexture() {
  const w = 512;
  const h = 512;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');

  // Rich weathered dark asphalt base
  ctx.fillStyle = '#25282e';
  ctx.fillRect(0, 0, w, h);

  // Subtle longitudinal tire wear bands across 6 lanes
  const laneW = w / 6;
  for (let lane = 0; lane < 6; lane++) {
    const cx = (lane + 0.5) * laneW;
    const grad = ctx.createLinearGradient(cx - laneW * 0.4, 0, cx + laneW * 0.4, 0);
    grad.addColorStop(0, 'rgba(0,0,0,0)');
    grad.addColorStop(0.28, 'rgba(10,12,16,0.28)');
    grad.addColorStop(0.5, 'rgba(30,34,40,0.08)');
    grad.addColorStop(0.72, 'rgba(10,12,16,0.28)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(lane * laneW, 0, laneW, h);
  }

  // Asphalt micro-speckle
  for (let i = 0; i < 4500; i++) {
    const x = (i * 97) % w;
    const y = (i * 193) % h;
    const c = 30 + ((i * 17) % 24);
    ctx.fillStyle = `rgb(${c},${c + 1},${c + 3})`;
    ctx.fillRect(x, y, 2, 2);
  }

  // Outer solid white shoulder lines
  ctx.fillStyle = '#d9dce0';
  ctx.fillRect(10, 0, 5, h);
  ctx.fillRect(w - 15, 0, 5, h);

  // Double yellow median barrier markings at center
  ctx.fillStyle = '#e5a92b';
  ctx.fillRect(w * 0.5 - 6, 0, 4, h);
  ctx.fillRect(w * 0.5 + 2, 0, 4, h);

  // Dashed white lane dividers (lanes 1|2, 2|3, 4|5, 5|6)
  ctx.fillStyle = 'rgba(232, 236, 240, 0.85)';
  const dividerCols = [1, 2, 4, 5];
  for (const col of dividerCols) {
    const x = Math.round(col * laneW - 2);
    for (let y = 16; y < h; y += 64) {
      ctx.fillRect(x, y, 4, 30);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 56);
  tex.anisotropy = 8;
  return tex;
}

/**
 * Generates weathered coastal concrete texture for piers, pylons, and anchorages.
 */
function _createConcreteTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#a49b8f';
  ctx.fillRect(0, 0, size, size);

  // Horizontal concrete formwork bands
  for (let y = 0; y < size; y += 32) {
    ctx.fillStyle = y % 64 === 0 ? 'rgba(80,74,66,0.14)' : 'rgba(220,214,204,0.08)';
    ctx.fillRect(0, y, size, 14);
    ctx.fillStyle = 'rgba(60,55,48,0.22)';
    ctx.fillRect(0, y, size, 2);
  }
  for (let i = 0; i < 2000; i++) {
    const x = (i * 53) % size;
    const y = (i * 113) % size;
    const v = 135 + ((i * 23) % 42);
    ctx.fillStyle = `rgba(${v},${v - 5},${v - 12},0.35)`;
    ctx.fillRect(x, y, 2, 2);
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(2, 2);
  return tex;
}

/**
 * Creates the shared PBR material library for the entire Golden Gate Bridge structure.
 */
export function createBridgeMaterials() {
  const { roughnessMap, bumpMap } = _createPaintedSteelMaps();
  const roadTex = _createRoadwayTexture();
  const concreteTex = _createConcreteTexture();

  // Iconic International Orange (#C0362C) metallic lacquer steel paint
  const orangeSteel = new THREE.MeshStandardMaterial({
    color: BRIDGE_CONFIG.COLORS.INTERNATIONAL_ORANGE,
    metalness: 0.42,
    roughness: 0.46,
    roughnessMap,
    bumpMap,
    bumpScale: 0.08,
  });

  // Slightly richer specular trim for Art Deco moldings, caps & portals
  const orangeTrim = new THREE.MeshStandardMaterial({
    color: 0xc93e32,
    metalness: 0.52,
    roughness: 0.36,
    bumpMap,
    bumpScale: 0.05,
  });

  // Main suspension cables (wrapped steel wire painted International Orange)
  const orangeCable = new THREE.MeshStandardMaterial({
    color: BRIDGE_CONFIG.COLORS.INTERNATIONAL_ORANGE,
    metalness: 0.55,
    roughness: 0.38,
  });

  // Galvanized steel suspender ropes (subtle metallic silver-orange tint)
  const suspenderWire = new THREE.MeshStandardMaterial({
    color: 0xb99d95,
    metalness: 0.72,
    roughness: 0.32,
  });

  // Dark weathered structural steel for deep shadow recessed web plates & cable clamp bolts
  const darkSteel = new THREE.MeshStandardMaterial({
    color: BRIDGE_CONFIG.COLORS.STEEL_DARK,
    metalness: 0.58,
    roughness: 0.52,
  });

  // Coastal reinforced concrete for piers, Art Deco pylons, and anchorages
  const concrete = new THREE.MeshStandardMaterial({
    color: 0xb7aea2,
    map: concreteTex,
    metalness: 0.04,
    roughness: 0.88,
  });

  // Wet tide-line concrete near bay water level
  const concreteWet = new THREE.MeshStandardMaterial({
    color: 0x625d55,
    map: concreteTex,
    metalness: 0.08,
    roughness: 0.62,
  });

  // 6-lane asphalt roadway
  const asphalt = new THREE.MeshStandardMaterial({
    map: roadTex,
    metalness: 0.05,
    roughness: 0.82,
  });

  // Pedestrian sidewalks & median barrier
  const sidewalk = new THREE.MeshStandardMaterial({
    color: 0x7e7a74,
    metalness: 0.05,
    roughness: 0.86,
  });

  // Warm golden streetlamp lanterns (emissive intensity scaled dynamically by lighting preset)
  const lanternEmissive = new THREE.MeshStandardMaterial({
    color: 0xffe6b8,
    emissive: new THREE.Color(0xffb454),
    emissiveIntensity: 2.2,
    roughness: 0.2,
    metalness: 0.0,
  });

  // Tower summit aviation warning beacons (pulsing red in animation loop)
  const beaconEmissive = new THREE.MeshStandardMaterial({
    color: 0xff4030,
    emissive: new THREE.Color(0xff2218),
    emissiveIntensity: 3.2,
    roughness: 0.2,
    metalness: 0.0,
  });

  // Subtle decorative tower floodlight fixtures (illuminated in sunset/night modes)
  const floodFixtureEmissive = new THREE.MeshStandardMaterial({
    color: 0xffd5a0,
    emissive: new THREE.Color(0xff9c4a),
    emissiveIntensity: 1.6,
    roughness: 0.3,
    metalness: 0.1,
  });

  return {
    orangeSteel,
    orangeTrim,
    orangeCable,
    suspenderWire,
    darkSteel,
    concrete,
    concreteWet,
    asphalt,
    sidewalk,
    lanternEmissive,
    beaconEmissive,
    floodFixtureEmissive,
  };
}
