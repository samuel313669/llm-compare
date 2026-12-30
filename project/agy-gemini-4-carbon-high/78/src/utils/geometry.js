import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm3, ridge3, mulberry32, clamp, lerp, smoothstep } from './math.js';

const _m4 = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _pos = new THREE.Vector3();
const _scl = new THREE.Vector3();
const _euler = new THREE.Euler();
const _up = new THREE.Vector3(0, 1, 0);

export function composeMatrix(x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
  _pos.set(x, y, z);
  _euler.set(rx, ry, rz);
  _q.setFromEuler(_euler);
  _scl.set(sx, sy, sz);
  return new THREE.Matrix4().compose(_pos, _q, _scl);
}

/**
 * Normalizes any BufferGeometry to non-indexed { position, normal, uv }
 * so mergeGeometries never encounters mismatched attributes or index presence.
 */
export function normalizeGeometry(geom) {
  const g = geom.index ? geom.toNonIndexed() : geom.clone();
  if (!g.attributes.normal) {
    g.computeVertexNormals();
  }
  const count = g.attributes.position.count;
  if (!g.attributes.uv) {
    const pos = g.attributes.position;
    const uvs = new Float32Array(count * 2);
    for (let i = 0; i < count; i++) {
      uvs[i * 2] = (pos.getX(i) + pos.getZ(i)) * 0.12;
      uvs[i * 2 + 1] = pos.getY(i) * 0.12;
    }
    g.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  }
  for (const name of Object.keys(g.attributes)) {
    if (name !== 'position' && name !== 'normal' && name !== 'uv') {
      g.deleteAttribute(name);
    }
  }
  g.morphAttributes = {};
  return g;
}

// Cached normalized primitive unit geometries for fast architectural assembly
const UNIT_PRIMITIVES = new Map();
export function getUnitBox() {
  if (!UNIT_PRIMITIVES.has('box')) {
    UNIT_PRIMITIVES.set('box', normalizeGeometry(new THREE.BoxGeometry(1, 1, 1)));
  }
  return UNIT_PRIMITIVES.get('box');
}

export function getUnitCyl(segs = 12) {
  const key = `cyl_${segs}`;
  if (!UNIT_PRIMITIVES.has(key)) {
    UNIT_PRIMITIVES.set(
      key,
      normalizeGeometry(new THREE.CylinderGeometry(1, 1, 1, segs, 1))
    );
  }
  return UNIT_PRIMITIVES.get(key);
}

export function getUnitCone(segs = 12) {
  const key = `cone_${segs}`;
  if (!UNIT_PRIMITIVES.has(key)) {
    UNIT_PRIMITIVES.set(key, normalizeGeometry(new THREE.ConeGeometry(1, 1, segs, 1)));
  }
  return UNIT_PRIMITIVES.get(key);
}

export function getUnitSphere(wSeg = 12, hSeg = 8) {
  const key = `sph_${wSeg}_${hSeg}`;
  if (!UNIT_PRIMITIVES.has(key)) {
    UNIT_PRIMITIVES.set(
      key,
      normalizeGeometry(new THREE.SphereGeometry(1, wSeg, hSeg))
    );
  }
  return UNIT_PRIMITIVES.get(key);
}

export class GeometryCollector {
  constructor() {
    this.buckets = new Map();
  }

  add(matKey, geometry, matrix) {
    const norm = normalizeGeometry(geometry);
    if (matrix) {
      norm.applyMatrix4(matrix);
    }
    if (!this.buckets.has(matKey)) {
      this.buckets.set(matKey, []);
    }
    this.buckets.get(matKey).push(norm);
  }

  addBox(matKey, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
    const g = getUnitBox().clone();
    _m4.copy(composeMatrix(x, y, z, rx, ry, rz, w, h, d));
    g.applyMatrix4(_m4);
    if (!this.buckets.has(matKey)) this.buckets.set(matKey, []);
    this.buckets.get(matKey).push(g);
  }

  addBoxBetween(matKey, p0, p1, width, height, upHint = _up) {
    const dir = new THREE.Vector3().subVectors(p1, p0);
    const len = dir.length();
    if (len < 1e-4) return;
    const mid = new THREE.Vector3().addVectors(p0, p1).multiplyScalar(0.5);
    const zAxis = dir.clone().divideScalar(len);
    let xAxis = new THREE.Vector3().crossVectors(upHint, zAxis);
    if (xAxis.lengthSq() < 1e-5) xAxis.set(1, 0, 0);
    else xAxis.normalize();
    const yAxis = new THREE.Vector3().crossVectors(zAxis, xAxis).normalize();

    const m = new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis);
    m.scale(new THREE.Vector3(width, height, len));
    m.setPosition(mid);

    const g = getUnitBox().clone();
    g.applyMatrix4(m);
    if (!this.buckets.has(matKey)) this.buckets.set(matKey, []);
    this.buckets.get(matKey).push(g);
  }

  addCylinder(matKey, x, y, z, rTop, rBot, h, segs = 12, rx = 0, ry = 0, rz = 0) {
    let g;
    if (Math.abs(rTop - rBot) < 1e-4) {
      g = getUnitCyl(segs).clone();
      _m4.copy(composeMatrix(x, y, z, rx, ry, rz, rTop, h, rTop));
    } else {
      g = normalizeGeometry(new THREE.CylinderGeometry(rTop, rBot, h, segs, 1));
      _m4.copy(composeMatrix(x, y, z, rx, ry, rz, 1, 1, 1));
    }
    g.applyMatrix4(_m4);
    if (!this.buckets.has(matKey)) this.buckets.set(matKey, []);
    this.buckets.get(matKey).push(g);
  }

  addCone(matKey, x, y, z, r, h, segs = 12, rx = 0, ry = 0, rz = 0) {
    const g = getUnitCone(segs).clone();
    _m4.copy(composeMatrix(x, y, z, rx, ry, rz, r, h, r));
    g.applyMatrix4(_m4);
    if (!this.buckets.has(matKey)) this.buckets.set(matKey, []);
    this.buckets.get(matKey).push(g);
  }

  addSphere(matKey, x, y, z, sx, sy = sx, sz = sx, segs = 12) {
    const g = getUnitSphere(segs, Math.max(6, Math.round(segs * 0.7))).clone();
    _m4.copy(composeMatrix(x, y, z, 0, 0, 0, sx, sy, sz));
    g.applyMatrix4(_m4);
    if (!this.buckets.has(matKey)) this.buckets.set(matKey, []);
    this.buckets.get(matKey).push(g);
  }

  buildGroup(materials, { castShadow = true, receiveShadow = true, shadowSkipKeys = [] } = {}) {
    const group = new THREE.Group();
    const skip = new Set(shadowSkipKeys);
    for (const [key, list] of this.buckets.entries()) {
      if (!list.length) continue;
      const mat = materials[key];
      if (!mat) continue;
      const merged = mergeGeometries(list, false);
      for (const item of list) item.dispose();
      if (!merged) continue;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.name = `merged_${key}`;
      const doShadow = !skip.has(key);
      mesh.castShadow = castShadow && doShadow;
      mesh.receiveShadow = receiveShadow;
      group.add(mesh);
    }
    this.buckets.clear();
    return group;
  }
}

/**
 * Stratified inverted-cone floating island rock with geological ledges, fissures,
 * mossy upper rim, damp dark streaks, and craggy bare tip.
 */
export function createInvertedRockGeometry({
  rTop = 34,
  depth = 52,
  radialSegs = 48,
  heightSegs = 26,
  seed = 101,
  waterfallAngles = [],
  carveFrontNiche = false,
}) {
  const geom = new THREE.CylinderGeometry(rTop, 0.8, depth, radialSegs, heightSegs, false);
  // Shift so top face is at Y = 0 and tip is at Y = -depth
  geom.translate(0, -depth * 0.5, 0);

  const pos = geom.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const cMoss = new THREE.Color(0x5d7849);
  const cUpperRock = new THREE.Color(0x887d70);
  const cMidRock = new THREE.Color(0x6d6157);
  const cDeepRock = new THREE.Color(0x4b4544);
  const cWetRock = new THREE.Color(0x3a3d42);
  const tmpCol = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    let x = pos.getX(i);
    let y = pos.getY(i);
    let z = pos.getZ(i);

    const tDown = clamp(-y / depth, 0, 1); // 0 at top rim, 1 at bottom apex
    const rHoriz = Math.hypot(x, z);

    if (y > -0.25 && rHoriz < rTop * 0.96) {
      // Top interior surface cap
      tmpCol.copy(cMoss).lerp(cUpperRock, 0.35);
    } else {
      const ang = Math.atan2(x, z);
      // Taper curve: fuller upper shoulder, concave mid-cliff, sharp bottom spire
      const profileScale =
        (1 - Math.pow(tDown, 1.32)) * 0.82 + (1 - tDown) * 0.18 + 0.015;
      const baseR = rTop * profileScale;

      // Geological strata ledges (stepped horizontal bedding planes)
      const strataWave = Math.sin(tDown * Math.PI * 15.0 + fbm3(x * 0.03, 0, z * 0.03, 2) * 2.4);
      const strataLedge = strataWave * (1.8 * (1 - tDown * 0.7)) * (rTop / 100 + 0.35);

      // Angular crags & vertical fissures
      const crag =
        fbm3(x * 0.035 + seed, y * 0.045, z * 0.035 - seed, 4) * (rTop * 0.13) * (1 - tDown * 0.35);
      const ridge =
        (ridge3(x * 0.06 - seed, y * 0.03, z * 0.06 + seed, 3) - 0.55) * (rTop * 0.09);

      let targetR = Math.max(0.7, baseR + strataLedge + crag + ridge);

      // Keep top rim ring clean so walls/paths sit neatly
      if (tDown < 0.06) {
        const blend = smoothstep(0.0, 0.06, tDown);
        targetR = lerp(rTop, targetR, blend);
      }

      // Carve recessed Guardian Statue niche on Main Island front cliff (+Z, y around -26..-66)
      let nicheDarken = 0;
      if (carveFrontNiche && z > 0) {
        const dAng = Math.abs(ang); // 0 is +Z front
        const yCenter = -46;
        const ySpan = 21;
        if (dAng < 0.24 && Math.abs(y - yCenter) < ySpan) {
          const wMask = 1 - smoothstep(0.13, 0.24, dAng);
          const hNorm = (y - (yCenter - ySpan)) / (2 * ySpan); // 0 bottom, 1 top
          // Pointed arch top profile
          const archWidthFactor = hNorm > 0.65 ? 1 - (hNorm - 0.65) / 0.35 : 1;
          if (dAng < 0.22 * Math.max(0.25, archWidthFactor)) {
            const carveDepth = 11.5 * wMask * smoothstep(0, 0.12, hNorm) * smoothstep(1.0, 0.82, hNorm);
            targetR = Math.max(12, targetR - carveDepth);
            nicheDarken = 0.35 * wMask;
          }
        }
      }

      if (rHoriz > 1e-4) {
        const scale = targetR / rHoriz;
        x *= scale;
        z *= scale;
      }

      // Slightly craggy bottom tip
      if (tDown > 0.94) {
        y -= (tDown - 0.94) * depth * 0.14;
      }

      pos.setXYZ(i, x, y, z);

      // Vertex coloring: mossy top ledges -> stratified grey-brown -> bare deep slate + wet waterfall streaks
      tmpCol.copy(cUpperRock).lerp(cMidRock, smoothstep(0.12, 0.58, tDown));
      tmpCol.lerp(cDeepRock, smoothstep(0.58, 0.98, tDown));

      const mossMask =
        (1 - smoothstep(0.04, 0.34, tDown)) *
        clamp(0.55 + strataWave * 0.45 + crag * 0.08, 0, 1);
      tmpCol.lerp(cMoss, mossMask * 0.72);

      // Darken Strata crevices & niche interior
      if (strataWave < -0.35) {
        tmpCol.multiplyScalar(0.84);
      }
      if (nicheDarken > 0) {
        tmpCol.multiplyScalar(1 - nicheDarken);
      }

      // Wet darkening under waterfalls
      for (const wfAng of waterfallAngles) {
        let da = Math.abs(ang - wfAng);
        if (da > Math.PI) da = Math.PI * 2 - da;
        if (da < 0.16) {
          tmpCol.lerp(cWetRock, (1 - da / 0.16) * 0.65);
        }
      }
    }

    colors[i * 3] = tmpCol.r;
    colors[i * 3 + 1] = tmpCol.g;
    colors[i * 3 + 2] = tmpCol.b;
  }

  geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geom.computeVertexNormals();
  return geom;
}

/**
 * Adds a ribbed Byzantine dome with windowed drum, copper dome shell, golden ribs, and optional lantern cupola.
 */
export function addRibbedDome(
  collector,
  {
    x = 0,
    y = 0,
    z = 0,
    radius = 14,
    drumHeight = 9,
    domeHeight = 14,
    ribCount = 16,
    windowCount = 16,
    hasLantern = true,
  }
) {
  // Base cornice molding
  collector.addCylinder('whiteStone', x, y + 0.6, z, radius * 1.06, radius * 1.08, 1.2, 24);
  // Drum wall
  collector.addCylinder(
    'whiteStone',
    x,
    y + 1.2 + drumHeight * 0.5,
    z,
    radius * 0.98,
    radius * 1.01,
    drumHeight,
    24
  );

  // Arched clerestory windows + pilasters around drum
  const winY = y + 1.2 + drumHeight * 0.52;
  const winH = drumHeight * 0.54;
  for (let i = 0; i < windowCount; i++) {
    const a = (i / windowCount) * Math.PI * 2;
    const wx = x + Math.sin(a) * (radius * 0.985);
    const wz = z + Math.cos(a) * (radius * 0.985);
    collector.addBox('warmWindow', wx, winY, wz, radius * 0.16, winH, 0.45, 0, a, 0);

    // Pilaster between windows
    const pa = a + Math.PI / windowCount;
    const px = x + Math.sin(pa) * (radius * 1.01);
    const pz = z + Math.cos(pa) * (radius * 1.01);
    collector.addBox('creamStone', px, y + 1.2 + drumHeight * 0.5, pz, radius * 0.09, drumHeight, 0.6, 0, pa, 0);
  }

  const domeBaseY = y + 1.2 + drumHeight;
  collector.addCylinder('creamStone', x, domeBaseY + 0.45, z, radius * 1.04, radius * 1.02, 0.9, 24);

  // Copper-green dome shell (hemisphere scaled to domeHeight)
  const domeGeo = new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.5);
  collector.add(
    'copperRoof',
    domeGeo,
    composeMatrix(x, domeBaseY + 0.7, z, 0, 0, 0, radius, domeHeight, radius)
  );

  // Golden ribs arcing from drum cornice to dome crown
  const ribSegs = 8;
  for (let r = 0; r < ribCount; r++) {
    const a = (r / ribCount) * Math.PI * 2;
    const sx = Math.sin(a);
    const sz = Math.cos(a);
    for (let s = 0; s < ribSegs; s++) {
      const phi0 = (s / ribSegs) * (Math.PI * 0.47);
      const phi1 = ((s + 1) / ribSegs) * (Math.PI * 0.47);
      const p0 = new THREE.Vector3(
        x + sx * Math.cos(phi0) * (radius * 1.015),
        domeBaseY + 0.7 + Math.sin(phi0) * (domeHeight * 1.015),
        z + sz * Math.cos(phi0) * (radius * 1.015)
      );
      const p1 = new THREE.Vector3(
        x + sx * Math.cos(phi1) * (radius * 1.015),
        domeBaseY + 0.7 + Math.sin(phi1) * (domeHeight * 1.015),
        z + sz * Math.cos(phi1) * (radius * 1.015)
      );
      collector.addBoxBetween('goldTrim', p0, p1, radius * 0.045, radius * 0.045);
    }
  }

  const apexY = domeBaseY + 0.7 + domeHeight;
  if (hasLantern) {
    const lr = radius * 0.22;
    const lh = domeHeight * 0.34;
    collector.addCylinder('whiteStone', x, apexY + lh * 0.45, z, lr, lr * 1.08, lh, 12);
    collector.addCone('copperRoof', x, apexY + lh + lh * 0.45, z, lr * 1.18, lh * 0.9, 12);
    collector.addSphere('goldTrim', x, apexY + lh * 1.98, z, lr * 0.28);
    collector.addCylinder('goldTrim', x, apexY + lh * 2.35, z, 0.05, 0.14, lh * 0.75, 8);
  }
  return apexY;
}

/**
 * Adds an ornate street/bridge lamp post with warm golden lantern.
 */
export function addLampPost(collector, x, y, z, scale = 1.0) {
  const h = 3.6 * scale;
  collector.addBox('whiteStone', x, y + 0.35 * scale, z, 0.55 * scale, 0.7 * scale, 0.55 * scale);
  collector.addCylinder('darkIron', x, y + 0.7 * scale + h * 0.5, z, 0.08 * scale, 0.12 * scale, h, 8);
  const ly = y + 0.7 * scale + h + 0.28 * scale;
  collector.addBox('warmWindow', x, ly, z, 0.36 * scale, 0.48 * scale, 0.36 * scale);
  collector.addCone('goldTrim', x, ly + 0.38 * scale, z, 0.34 * scale, 0.32 * scale, 6);
}

/**
 * Adds a heroic statue standing on a high carved pedestal (6 distinct poses for Plaza & Portal).
 */
export function addStatueOnPedestal(collector, x, y, z, rotY = 0, pose = 0, scale = 1.0) {
  // High tiered pedestal
  const pedH = 3.4 * scale;
  collector.addBox('whiteStone', x, y + 0.35 * scale, z, 2.2 * scale, 0.7 * scale, 2.2 * scale, 0, rotY, 0);
  collector.addBox('creamStone', x, y + 0.7 * scale + pedH * 0.5, z, 1.55 * scale, pedH, 1.55 * scale, 0, rotY, 0);
  collector.addBox('whiteStone', x, y + 0.7 * scale + pedH + 0.22 * scale, z, 1.85 * scale, 0.44 * scale, 1.85 * scale, 0, rotY, 0);

  const sy = y + 1.14 * scale + pedH;
  const figS = scale;
  const fwdX = Math.sin(rotY);
  const fwdZ = Math.cos(rotY);
  const rightX = Math.cos(rotY);
  const rightZ = -Math.sin(rotY);

  // Robed lower & upper torso
  collector.addCylinder('whiteStone', x, sy + 1.15 * figS, z, 0.42 * figS, 0.62 * figS, 2.3 * figS, 10);
  collector.addBox('whiteStone', x, sy + 2.55 * figS, z, 1.05 * figS, 0.95 * figS, 0.58 * figS, 0, rotY, 0);
  // Head & halo/crown
  collector.addSphere('whiteStone', x, sy + 3.38 * figS, z, 0.32 * figS, 0.36 * figS, 0.32 * figS, 10);
  collector.addCylinder('goldTrim', x, sy + 3.66 * figS, z, 0.26 * figS, 0.22 * figS, 0.16 * figS, 10);

  // Pose-specific arms & emblem
  const p = pose % 6;
  if (p === 0) {
    // Guardian sword planted in front
    collector.addBox('whiteStone', x + fwdX * 0.42 * figS, sy + 2.3 * figS, z + fwdZ * 0.42 * figS, 0.7 * figS, 0.28 * figS, 0.5 * figS, 0, rotY, 0);
    collector.addBox('goldTrim', x + fwdX * 0.58 * figS, sy + 1.25 * figS, z + fwdZ * 0.58 * figS, 0.12 * figS, 2.3 * figS, 0.08 * figS, 0, rotY, 0);
    collector.addBox('goldTrim', x + fwdX * 0.58 * figS, sy + 2.15 * figS, z + fwdZ * 0.58 * figS, 0.62 * figS, 0.12 * figS, 0.12 * figS, 0, rotY, 0);
  } else if (p === 1) {
    // Scholar holding open scroll & raised right arm
    collector.addBox('whiteStone', x - rightX * 0.55 * figS + fwdX * 0.25 * figS, sy + 2.45 * figS, z - rightZ * 0.55 * figS + fwdZ * 0.25 * figS, 0.26 * figS, 0.75 * figS, 0.26 * figS, -0.5, rotY, 0);
    collector.addBox('goldTrim', x + fwdX * 0.45 * figS, sy + 2.35 * figS, z + fwdZ * 0.45 * figS, 0.65 * figS, 0.42 * figS, 0.15 * figS, -0.4, rotY, 0);
  } else if (p === 2) {
    // Astronomer holding golden astrolabe sphere aloft
    const ax = x + rightX * 0.56 * figS + fwdX * 0.22 * figS;
    const az = z + rightZ * 0.56 * figS + fwdZ * 0.22 * figS;
    collector.addCylinder('whiteStone', ax, sy + 3.15 * figS, az, 0.13 * figS, 0.15 * figS, 1.3 * figS, 8);
    collector.addSphere('goldTrim', ax, sy + 3.95 * figS, az, 0.34 * figS, 0.34 * figS, 0.34 * figS, 10);
  } else if (p === 3) {
    // Sentinel with tall shield & spear
    collector.addBox('creamStone', x - rightX * 0.58 * figS + fwdX * 0.24 * figS, sy + 1.65 * figS, z - rightZ * 0.58 * figS + fwdZ * 0.24 * figS, 0.18 * figS, 1.9 * figS, 0.85 * figS, 0, rotY + 0.3, 0);
    collector.addCylinder('goldTrim', x + rightX * 0.62 * figS, sy + 2.35 * figS, z + rightZ * 0.62 * figS, 0.05 * figS, 0.06 * figS, 4.4 * figS, 6);
  } else if (p === 4) {
    // Bard / Muse cradling golden lyre
    collector.addBox('goldTrim', x + rightX * 0.35 * figS + fwdX * 0.38 * figS, sy + 2.55 * figS, z + rightZ * 0.35 * figS + fwdZ * 0.38 * figS, 0.52 * figS, 0.72 * figS, 0.14 * figS, 0, rotY, 0.2);
  } else {
    // Light-bearer holding raised lantern staff
    const lx = x - rightX * 0.56 * figS + fwdX * 0.28 * figS;
    const lz = z - rightZ * 0.56 * figS + fwdZ * 0.28 * figS;
    collector.addCylinder('goldTrim', lx, sy + 2.2 * figS, lz, 0.06 * figS, 0.07 * figS, 4.1 * figS, 6);
    collector.addBox('warmWindow', lx, sy + 4.35 * figS, lz, 0.34 * figS, 0.44 * figS, 0.34 * figS);
  }
}

/**
 * Builds a faceted glowing pale-blue crystal cluster group.
 */
export function createCrystalClusterMesh(material, { count = 16, spread = 4.5, minLen = 5, maxLen = 18, pointDown = true, seed = 303 } = {}) {
  const rng = mulberry32(seed);
  const parts = [];
  const dirSign = pointDown ? -1 : 1;

  for (let i = 0; i < count; i++) {
    const t = i / Math.max(1, count - 1);
    const isHero = i < 3;
    const len = isHero ? lerp(maxLen * 0.78, maxLen, rng()) : lerp(minLen, maxLen * 0.72, rng());
    const rad = len * lerp(0.13, 0.22, rng());

    // Hexagonal crystal shaft + pointed pyramid tip
    const shaftLen = len * 0.72;
    const tipLen = len * 0.28;
    const shaft = normalizeGeometry(new THREE.CylinderGeometry(rad, rad * 0.85, shaftLen, 6, 1));
    shaft.translate(0, (dirSign * shaftLen) * 0.5, 0);

    const tip = normalizeGeometry(new THREE.ConeGeometry(rad, tipLen, 6, 1));
    if (pointDown) {
      tip.rotateX(Math.PI);
    }
    tip.translate(0, dirSign * (shaftLen + tipLen * 0.5), 0);

    const ang = t * Math.PI * 2 * 2.4 + rng() * 0.8;
    const dist = isHero ? rng() * spread * 0.25 : lerp(0.2, 1.0, rng()) * spread;
    const tilt = isHero ? rng() * 0.22 : 0.24 + rng() * 0.58;

    const m = composeMatrix(
      Math.cos(ang) * dist,
      0,
      Math.sin(ang) * dist,
      Math.sin(ang) * tilt * dirSign,
      rng() * Math.PI,
      -Math.cos(ang) * tilt * dirSign
    );
    shaft.applyMatrix4(m);
    tip.applyMatrix4(m);
    parts.push(shaft, tip);
  }

  const merged = mergeGeometries(parts, false);
  for (const p of parts) p.dispose();
  const mesh = new THREE.Mesh(merged, material);
  mesh.castShadow = false;
  mesh.receiveShadow = false;
  return mesh;
}

/**
 * Adds a continuous masonry arch bridge / causeway segment between p0 and p1
 * with arched openings, piers, deck, balustrades, and optional missing parapet gaps (for weathered Ruins segment).
 */
export function addStoneArchSegment(
  collector,
  p0,
  p1,
  {
    width = 4.6,
    archSpan = 12,
    pierHeight = 11,
    taperPiersToCones = false,
    doubleTier = false,
    hasWaterChannel = false,
    weathered = false,
    lampEvery = 2,
    seed = 77,
  } = {}
) {
  const rng = mulberry32(seed);
  const delta = new THREE.Vector3().subVectors(p1, p0);
  const horizLen = Math.hypot(delta.x, delta.z);
  const totalLen = delta.length();
  if (totalLen < 1) return;

  const spans = Math.max(1, Math.round(horizLen / archSpan));
  const yaw = Math.atan2(delta.x, delta.z);
  const rightX = Math.cos(yaw);
  const rightZ = -Math.sin(yaw);

  // Deck slab + side cornices (broken into sub-slabs so inclined ramps follow p0->p1 smoothly)
  for (let i = 0; i < spans; i++) {
    const t0 = i / spans;
    const t1 = (i + 1) / spans;
    const tm = (t0 + t1) * 0.5;
    const a = new THREE.Vector3().lerpVectors(p0, p1, t0);
    const b = new THREE.Vector3().lerpVectors(p0, p1, t1);
    const mid = new THREE.Vector3().lerpVectors(p0, p1, tm);

    const deckMat = weathered && rng() < 0.45 ? 'weatheredStone' : 'whiteStone';
    if (hasWaterChannel) {
      // Aqueduct channel walls (water mesh sits inside at mid.y + 0.35)
      const chHalf = width * 0.38;
      const offL = new THREE.Vector3(rightX * -chHalf, 0.55, rightZ * -chHalf);
      const offR = new THREE.Vector3(rightX * chHalf, 0.55, rightZ * chHalf);
      collector.addBoxBetween(deckMat, a.clone().add(offL), b.clone().add(offL), 0.65, 1.35);
      collector.addBoxBetween(deckMat, a.clone().add(offR), b.clone().add(offR), 0.65, 1.35);
      collector.addBoxBetween('creamStone', a.clone().add(new THREE.Vector3(0, -0.25, 0)), b.clone().add(new THREE.Vector3(0, -0.25, 0)), width, 0.9);
    } else {
      collector.addBoxBetween(deckMat, a.clone().add(new THREE.Vector3(0, -0.35, 0)), b.clone().add(new THREE.Vector3(0, -0.35, 0)), width, 0.85);
      // Loosened paving stones on weathered segment
      if (weathered) {
        for (let k = 0; k < 3; k++) {
          const pk = new THREE.Vector3().lerpVectors(a, b, (k + 0.5) / 3);
          const lat = (rng() - 0.5) * (width * 0.55);
          collector.addBox(
            'weatheredStone',
            pk.x + rightX * lat,
            pk.y + 0.08,
            pk.z + rightZ * lat,
            1.2,
            0.18,
            1.4,
            (rng() - 0.5) * 0.12,
            yaw + (rng() - 0.5) * 0.25,
            (rng() - 0.5) * 0.12
          );
        }
      }
      // Side balustrades / parapets
      for (const side of [-1, 1]) {
        if (weathered && rng() < 0.38) continue; // Missing parapet gap on ruins road!
        const off = new THREE.Vector3(rightX * side * (width * 0.46), 0.52, rightZ * side * (width * 0.46));
        collector.addBoxBetween(
          weathered ? 'weatheredStone' : 'creamStone',
          a.clone().add(off),
          b.clone().add(off),
          0.34,
          0.95
        );
      }
    }

    // Arch spandrel curve beneath each span
    const archSegs = 6;
    const archRise = Math.min(pierHeight * 0.52, (horizLen / spans) * 0.42);
    for (let s = 0; s < archSegs; s++) {
      const u0 = s / archSegs;
      const u1 = (s + 1) / archSegs;
      const ang0 = Math.PI * u0;
      const ang1 = Math.PI * u1;
      const pa = new THREE.Vector3().lerpVectors(a, b, u0);
      const pb = new THREE.Vector3().lerpVectors(a, b, u1);
      pa.y -= 0.75 + archRise * (1 - Math.sin(ang0));
      pb.y -= 0.75 + archRise * (1 - Math.sin(ang1));
      collector.addBoxBetween('creamStone', pa, pb, width * 0.84, 0.95);
    }

    // Lower tier arch for multi-tier viaduct
    if (doubleTier) {
      const lowOff = pierHeight * 0.52;
      for (let s = 0; s < archSegs; s++) {
        const u0 = s / archSegs;
        const u1 = (s + 1) / archSegs;
        const pa = new THREE.Vector3().lerpVectors(a, b, u0);
        const pb = new THREE.Vector3().lerpVectors(a, b, u1);
        pa.y -= lowOff + archRise * 0.85 * (1 - Math.sin(Math.PI * u0));
        pb.y -= lowOff + archRise * 0.85 * (1 - Math.sin(Math.PI * u1));
        collector.addBoxBetween('whiteStone', pa, pb, width * 0.9, 1.05);
      }
    }

    // Intermediate pier at t1 (skip very ends where abutments sit on island rock)
    if (i < spans - 1) {
      const pyTop = b.y - 0.65;
      const ph = doubleTier ? pierHeight * 1.15 : pierHeight * 0.78;
      collector.addBox(
        weathered ? 'weatheredStone' : 'whiteStone',
        b.x,
        pyTop - ph * 0.5,
        b.z,
        width * 0.88,
        ph,
        1.85,
        0,
        yaw,
        0
      );
      if (taperPiersToCones) {
        // Section 9.1: 桥墩向下收成尖锥，悬在半空
        const coneH = 7.5;
        const coneG = normalizeGeometry(new THREE.ConeGeometry(width * 0.56, coneH, 6, 1));
        coneG.rotateX(Math.PI);
        collector.add(
          'creamStone',
          coneG,
          composeMatrix(b.x, pyTop - ph - coneH * 0.5 + 0.1, b.z, 0, yaw, 0)
        );
      }

      // Equidistant lamp posts
      if (!hasWaterChannel && lampEvery > 0 && (i + 1) % lampEvery === 0) {
        for (const side of [-1, 1]) {
          if (weathered && side === 1) continue;
          addLampPost(
            collector,
            b.x + rightX * side * (width * 0.44),
            b.y,
            b.z + rightZ * side * (width * 0.44),
            0.78
          );
        }
      }
    }

    // Occasional cantilevered viewing balcony (几处有凸出的小观景台)
    if (!hasWaterChannel && spans >= 5 && i === Math.floor(spans * 0.5)) {
      const side = 1;
      const bx = mid.x + rightX * side * (width * 0.78);
      const bz = mid.z + rightZ * side * (width * 0.78);
      collector.addCylinder('whiteStone', bx, mid.y - 0.35, bz, 2.6, 1.4, 1.1, 10);
      collector.addCylinder('creamStone', bx, mid.y + 0.45, bz, 2.55, 2.55, 0.85, 10);
      addLampPost(collector, bx + rightX * 1.6, mid.y + 0.2, bz + rightZ * 1.6, 0.8);
    }

    // Aqueduct maintenance platform (石拱渡槽：几处有检修的小平台)
    if (hasWaterChannel && (i === Math.floor(spans * 0.33) || i === Math.floor(spans * 0.68))) {
      const side = i % 2 === 0 ? 1 : -1;
      const px = mid.x + rightX * side * (width * 0.78);
      const pz = mid.z + rightZ * side * (width * 0.78);
      collector.addBox('oldWood', px, mid.y + 0.1, pz, 2.6, 0.28, 3.8, 0, yaw, 0);
      collector.addBox('oldWood', px + rightX * side * 1.15, mid.y + 0.7, pz + rightZ * side * 1.15, 0.16, 1.0, 3.8, 0, yaw, 0);
    }
  }
}
