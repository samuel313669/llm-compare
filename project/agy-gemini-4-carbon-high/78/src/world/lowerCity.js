import * as THREE from 'three';
import { WORLD, getMainIslandGroundY } from './constants.js';
import { mulberry32, lerp, clamp } from '../utils/math.js';
import { GeometryCollector, addLampPost, composeMatrix } from '../utils/geometry.js';

export const CANAL_ARC = {
  radius: 71.5,
  angStart: -2.05,
  angEnd: -0.68,
  width: 3.2,
};

export function createLowerCity(scene, materials, flagAnchors) {
  const group = new THREE.Group();
  group.name = 'lowerCity';

  // Expose canopy sub-materials on a combined map for GeometryCollector
  const matRegistry = {
    ...materials,
    canopy0: materials.canopies[0],
    canopy1: materials.canopies[1],
    canopy2: materials.canopies[2],
    canopy3: materials.canopies[3],
  };

  const col = new GeometryCollector();
  const rng = mulberry32(5502);

  // 1. Terraced Ground Surface Mesh (Outer sloped hillside + Inner terrace + Retaining Walls)
  {
    const rSegs = 28;
    const aSegs = 72;
    const groundGeo = new THREE.RingGeometry(36.0, WORLD.WALL_RADIUS + 0.5, aSegs, rSegs);
    groundGeo.rotateX(-Math.PI / 2);
    const pos = groundGeo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const z = pos.getZ(i);
      const r = Math.hypot(x, z);
      // Keep outer hillside smoothly paved
      let y;
      if (r <= WORLD.INNER_TERRACE_R) {
        y = WORLD.INNER_TERRACE_Y;
      } else if (r <= 97.5) {
        const t = clamp((r - WORLD.INNER_TERRACE_R) / (97.5 - WORLD.INNER_TERRACE_R), 0, 1);
        y = lerp(13.6, 1.8, t * t * (3 - 2 * t));
      } else {
        const t = clamp((r - 97.5) / (WORLD.WALL_RADIUS + 0.5 - 97.5), 0, 1);
        y = lerp(1.8, 0.4, t);
      }
      pos.setY(i, y);
    }
    groundGeo.computeVertexNormals();
    const groundMesh = new THREE.Mesh(groundGeo, materials.creamStone);
    groundMesh.receiveShadow = true;
    group.add(groundMesh);

    // Inner Terrace Retaining Wall at R = 57m (rising from ~13.5m to 17.0m, with pilasters)
    const wallSegs = 56;
    for (let i = 0; i < wallSegs; i++) {
      const a = (i / wallSegs) * Math.PI * 2 - Math.PI;
      // Opening for Grand Staircase corridor at +Z front
      if (Math.abs(a) < 0.21) continue;
      const wx = Math.sin(a) * WORLD.INNER_TERRACE_R;
      const wz = Math.cos(a) * WORLD.INNER_TERRACE_R;
      const segW = ((2 * Math.PI * WORLD.INNER_TERRACE_R) / wallSegs) + 0.25;
      col.addBox('whiteStone', wx, 15.1, wz, segW, 4.2, 1.6, 0, a, 0);
      col.addBox('creamStone', wx, 17.25, wz, segW, 0.45, 2.0, 0, a, 0);
      if (i % 2 === 0) {
        col.addBox(
          'whiteStone',
          Math.sin(a) * (WORLD.INNER_TERRACE_R + 0.85),
          15.1,
          Math.cos(a) * (WORLD.INNER_TERRACE_R + 0.85),
          0.95,
          4.2,
          0.75,
          0,
          a,
          0
        );
      }
    }
  }

  // 2. Lower City Stone Canal Curbs & 5 Small Stone Arch Footbridges (水渠与几座小石拱桥)
  {
    const cSegs = 34;
    const R = CANAL_ARC.radius;
    for (let i = 0; i < cSegs; i++) {
      const t0 = i / cSegs;
      const t1 = (i + 1) / cSegs;
      const a0 = lerp(CANAL_ARC.angStart, CANAL_ARC.angEnd, t0);
      const a1 = lerp(CANAL_ARC.angStart, CANAL_ARC.angEnd, t1);
      for (const side of [-1, 1]) {
        const rr = R + side * (CANAL_ARC.width * 0.5 + 0.35);
        const p0 = new THREE.Vector3(Math.sin(a0) * rr, 0, Math.cos(a0) * rr);
        const p1 = new THREE.Vector3(Math.sin(a1) * rr, 0, Math.cos(a1) * rr);
        p0.y = getMainIslandGroundY(p0.x, p0.z) + 0.45;
        p1.y = getMainIslandGroundY(p1.x, p1.z) + 0.45;
        col.addBoxBetween('whiteStone', p0, p1, 0.7, 1.15);
      }
      // Stone canal bed floor
      const am = (a0 + a1) * 0.5;
      const mx = Math.sin(am) * R;
      const mz = Math.cos(am) * R;
      const my = getMainIslandGroundY(mx, mz) + 0.08;
      col.addBox('weatheredStone', mx, my, mz, 3.5, 0.25, CANAL_ARC.width + 0.6, 0, am + Math.PI * 0.5, 0);
    }

    // 5 charming small stone arch footbridges crossing the canal
    const bridgeFracs = [0.12, 0.32, 0.52, 0.72, 0.90];
    for (const bf of bridgeFracs) {
      const ba = lerp(CANAL_ARC.angStart, CANAL_ARC.angEnd, bf);
      const bx = Math.sin(ba) * R;
      const bz = Math.cos(ba) * R;
      const by = getMainIslandGroundY(bx, bz);
      // Curved arch span radially across R
      for (let s = -3; s <= 3; s++) {
        const dr = s * 0.85;
        const archH = Math.cos((s / 3.5) * Math.PI * 0.5) * 1.45;
        const sx = Math.sin(ba) * (R + dr);
        const sz = Math.cos(ba) * (R + dr);
        col.addBox('whiteStone', sx, by + 0.45 + archH, sz, 2.4, 0.45, 1.0, 0, ba, 0);
        for (const pSide of [-1, 1]) {
          const px = sx + Math.cos(ba) * pSide * 1.08;
          const pz = sz - Math.sin(ba) * pSide * 1.08;
          col.addBox('creamStone', px, by + 0.98 + archH, pz, 0.24, 0.65, 0.95, 0, ba, 0);
        }
      }
    }
  }

  // 3. Market Square (5.1: 集市广场 — 彩色布篷摊位、水果/布匹/陶罐、中央小喷泉)
  const marketCenter = { x: -21.5, z: 77.5 };
  const marketY = getMainIslandGroundY(marketCenter.x, marketCenter.z);
  {
    // Level circular market plaza stone dais
    col.addCylinder('whiteStone', marketCenter.x, marketY + 0.15, marketCenter.z, 13.5, 14.2, 0.8, 24);

    // Central Tiered Market Fountain (小喷泉)
    const fy = marketY + 0.55;
    col.addCylinder('whiteStone', marketCenter.x, fy + 0.45, marketCenter.z, 3.1, 3.3, 0.9, 18);
    col.addCylinder('waterSurface', marketCenter.x, fy + 0.72, marketCenter.z, 2.75, 2.75, 0.25, 16);
    col.addCylinder('creamStone', marketCenter.x, fy + 1.45, marketCenter.z, 0.55, 0.75, 1.8, 12);
    col.addCylinder('whiteStone', marketCenter.x, fy + 2.35, marketCenter.z, 1.45, 0.6, 0.45, 14);
    col.addSphere('goldTrim', marketCenter.x, fy + 3.05, marketCenter.z, 0.35);

    // 8 Colorful Canopy Stalls ringing the plaza stocked with fruits, cloth bolts & clay jars
    const stallCount = 8;
    for (let s = 0; s < stallCount; s++) {
      const sa = (s / stallCount) * Math.PI * 2 + 0.2;
      // Leave avenue entrances open
      if (Math.abs(sa - 1.55) < 0.35 || Math.abs(sa - 4.7) < 0.35) continue;
      const sx = marketCenter.x + Math.cos(sa) * 9.2;
      const sz = marketCenter.z + Math.sin(sa) * 9.2;
      const sy = marketY + 0.55;
      const rot = -sa + Math.PI * 0.5;

      // Wooden counter & 4 corner poles
      col.addBox('oldWood', sx, sy + 0.5, sz, 3.2, 0.95, 1.6, 0, rot, 0);
      for (const px of [-1.45, 1.45]) {
        for (const pz of [-0.68, 0.68]) {
          const wx = sx + Math.cos(rot) * px + Math.sin(rot) * pz;
          const wz = sz - Math.sin(rot) * px + Math.cos(rot) * pz;
          col.addCylinder('oldWood', wx, sy + 1.35, wz, 0.07, 0.07, 2.7, 6);
        }
      }
      // Sloped colorful fabric canopy
      const canopyKey = `canopy${s % 4}`;
      col.addBox(canopyKey, sx, sy + 2.72, sz, 3.6, 0.14, 2.2, 0.18, rot, 0);

      // Goods on counter: fruits, cloth bolts, or terracotta jars (水果、布匹和陶罐)
      for (let g = -1; g <= 1; g++) {
        const gx = sx + Math.cos(rot) * (g * 0.88);
        const gz = sz - Math.sin(rot) * (g * 0.88);
        if (s % 3 === 0) {
          // Crate of colorful fruits
          col.addBox('oldWood', gx, sy + 1.08, gz, 0.68, 0.22, 0.68, 0, rot, 0);
          col.addSphere(g === 0 ? 'canopy2' : 'canopy0', gx, sy + 1.24, gz, 0.24);
        } else if (s % 3 === 1) {
          // Terracotta clay jars / amphorae
          col.addCylinder('terracottaRoof', gx, sy + 1.28, gz, 0.18, 0.26, 0.62, 8);
        } else {
          // Rolled bolts of colorful cloth
          col.addCylinder(`canopy${(s + g + 4) % 4}`, gx, sy + 1.15, gz, 0.18, 0.18, 0.78, 8, Math.PI * 0.5, rot, 0);
        }
      }
    }
    addLampPost(col, marketCenter.x + 5.2, marketY + 0.55, marketCenter.z + 3.2, 0.85);
    addLampPost(col, marketCenter.x - 5.2, marketY + 0.55, marketCenter.z - 3.2, 0.85);
  }

  // 4. Artisan Workshops bordering Market Square: Blacksmith Forge (冒烟铁匠铺) & Bakery (摆篮子面包坊)
  let forgeChimneyPos = new THREE.Vector3(-34.5, 19.5, 75.0);
  {
    // Blacksmith Forge (铁匠铺：大门、挂招牌、炉火、铁砧、冒烟烟囱)
    const fx = -35.5;
    const fz = 74.5;
    const fy = getMainIslandGroundY(fx, fz);
    col.addBox('creamStone', fx, fy + 3.2, fz, 8.2, 7.2, 6.8, 0, 0.35, 0);
    col.addCone('terracottaRoof', fx, fy + 8.3, fz, 6.2, 3.4, 4, 0, 0.35 + Math.PI * 0.25, 0);
    // Wide open workshop doorway + glowing forge hearth inside
    col.addBox('darkOpening', fx + 2.8, fy + 1.9, fz + 1.8, 2.8, 3.4, 1.4, 0, 0.35, 0);
    col.addSphere('warmWindow', fx + 2.2, fy + 1.5, fz + 1.4, 0.85);
    // Iron anvil outside door
    col.addBox('darkIron', fx + 4.5, fy + 0.75, fz + 2.8, 1.1, 0.75, 0.55, 0, 0.35, 0);
    // Hanging iron signboard (挂出的招牌)
    col.addBox('darkIron', fx + 4.1, fy + 4.3, fz + 2.5, 1.5, 0.12, 0.12, 0, 0.35, 0);
    col.addBox('goldTrim', fx + 4.6, fy + 3.7, fz + 2.7, 0.85, 0.75, 0.1, 0, 0.35, 0);
    // Tall stone forge chimney
    col.addBox('weatheredStone', fx - 2.2, fy + 6.4, fz - 1.6, 1.6, 9.6, 1.6);
    forgeChimneyPos.set(fx - 2.2, fy + 11.4, fz - 1.6);

    // Bakery (面包坊：大门、挂招牌、门口摆着一排面包篮子)
    const bx = -13.5;
    const bz = 88.5;
    const by = getMainIslandGroundY(bx, bz);
    col.addBox('whiteStone', bx, by + 3.5, bz, 7.6, 7.8, 6.4, 0, -0.25, 0);
    col.addCone('copperRoof', bx, by + 8.9, bz, 5.8, 3.3, 4, 0, -0.25 + Math.PI * 0.25, 0);
    // Bakery doorway & warm oven window + awning
    col.addBox('oldWood', bx - 0.6, by + 1.7, bz - 3.25, 2.1, 3.1, 0.35, 0, -0.25, 0);
    col.addBox('warmWindow', bx + 1.9, by + 2.1, bz - 2.8, 1.4, 1.5, 0.35, 0, -0.25, 0);
    col.addBox('canopy2', bx + 0.5, by + 3.5, bz - 3.9, 5.6, 0.15, 1.8, -0.25, -0.25, 0);
    // Hanging golden loaf signboard
    col.addBox('darkIron', bx - 2.4, by + 4.6, bz - 3.6, 0.12, 0.12, 1.5, 0, -0.25, 0);
    col.addBox('goldTrim', bx - 2.6, by + 4.0, bz - 4.1, 0.12, 0.75, 0.95, 0, -0.25, 0);
    // Woven bread baskets stacked outside bakery doorway (门口摆着篮子)
    for (let k = 0; k < 5; k++) {
      const kx = bx - 1.8 + k * 0.95;
      const kz = bz - 4.2 + (k % 2) * 0.45;
      const ky = getMainIslandGroundY(kx, kz);
      col.addCylinder('oldWood', kx, ky + 0.38, kz, 0.42, 0.3, 0.55, 8);
      col.addSphere('goldTrim', kx, ky + 0.68, kz, 0.34, 0.22, 0.34, 8);
    }
  }

  // 5. Winding Stepped Avenue from Main City Gate (+Z) through Lower City to Grand Staircase + Street Arches & Skybridges
  {
    const avenuePts = [
      new THREE.Vector3(0, 0, 98),
      new THREE.Vector3(-9, 0, 88),
      new THREE.Vector3(-14, 0, 77),
      new THREE.Vector3(-8, 0, 69),
      new THREE.Vector3(0, 0, 66),
    ];
    const aveCurve = new THREE.CatmullRomCurve3(avenuePts);
    const stepCount = 30;
    for (let i = 0; i < stepCount; i++) {
      const pt = aveCurve.getPoint(i / (stepCount - 1));
      const tan = aveCurve.getTangent(i / (stepCount - 1));
      const yaw = Math.atan2(tan.x, tan.z);
      const gy = getMainIslandGroundY(pt.x, pt.z);
      col.addBox('whiteStone', pt.x, gy + 0.18, pt.z, 5.4, 0.45, 1.8, 0, yaw, 0);
    }

    // Street Archways (拱门) & Overhead Bridge-Houses (过街楼) across winding alleys
    const archSpots = [
      { x: -6.5, z: 89.5, yaw: -0.5, isSkybridge: false },
      { x: -9.5, z: 70.5, yaw: 0.45, isSkybridge: true },
      { x: 24.0, z: 79.0, yaw: 0.35, isSkybridge: true },
      { x: -56.0, z: 54.0, yaw: -0.8, isSkybridge: true },
      { x: 64.0, z: -42.0, yaw: 1.9, isSkybridge: false },
      { x: -62.0, z: -48.0, yaw: -2.2, isSkybridge: true },
    ];
    for (const sp of archSpots) {
      const gy = getMainIslandGroundY(sp.x, sp.z);
      const c = Math.cos(sp.yaw);
      const s = Math.sin(sp.yaw);
      // Side piers leaving clear 4.8m street passage underneath
      for (const side of [-1, 1]) {
        col.addBox('whiteStone', sp.x + c * side * 3.1, gy + 2.6, sp.z - s * side * 3.1, 1.5, 5.2, 3.2, 0, sp.yaw, 0);
      }
      // Arch lintel
      col.addBox('creamStone', sp.x, gy + 5.1, sp.z, 7.6, 1.2, 3.2, 0, sp.yaw, 0);
      if (sp.isSkybridge) {
        // Overhead habitable skybridge room (过街楼) with windows & pitched roof
        col.addBox('whiteStone', sp.x, gy + 7.2, sp.z, 7.8, 3.2, 3.6, 0, sp.yaw, 0);
        col.addBox('warmWindow', sp.x, gy + 7.3, sp.z, 1.2, 1.3, 3.75, 0, sp.yaw, 0);
        col.addCone('copperRoof', sp.x, gy + 9.8, sp.z, 5.2, 2.2, 4, 0, sp.yaw + Math.PI * 0.25, 0);
      }
    }
  }

  // 6. Seventy-Eight Varied 2–3 Story Townhouses in Outer Lower City (5.1: 两三层民居，老虎窗、烟囱、阳台)
  {
    const ringRadii = [63.5, 78.5, 90.5];
    for (let rIdx = 0; rIdx < ringRadii.length; rIdx++) {
      const baseR = ringRadii[rIdx];
      const count = rIdx === 0 ? 22 : rIdx === 1 ? 26 : 30;
      for (let i = 0; i < count; i++) {
        const ang = (i / count) * Math.PI * 2 - Math.PI + (rng() - 0.5) * 0.05;
        const rad = baseR + (rng() - 0.5) * 3.2;
        const hx = Math.sin(ang) * rad;
        const hz = Math.cos(ang) * rad;

        // Keep avenues, Main Gate corridor, Market Square, Workshops & Canal clear!
        if (Math.abs(hx) < 11.5 && hz > 54) continue; // Main Gate & Grand Staircase corridor
        if (Math.hypot(hx - marketCenter.x, hz - marketCenter.z) < 18.5) continue; // Market Square
        if (Math.hypot(hx - -35.5, hz - 74.5) < 8.5) continue; // Blacksmith
        if (Math.hypot(hx - -13.5, hz - 88.5) < 8.0) continue; // Bakery
        if (Math.abs(rad - CANAL_ARC.radius) < 5.6 && ang >= CANAL_ARC.angStart - 0.08 && ang <= CANAL_ARC.angEnd + 0.08) {
          continue; // Canal corridor
        }
        // Leave radial street alleys every 5th slot so roofs don't merge into one sheet
        if (i % 5 === 0) continue;

        const gy = getMainIslandGroundY(hx, hz);
        const stories = rng() < 0.48 ? 3 : 2;
        const w = lerp(5.4, 8.2, rng());
        const d = lerp(5.0, 7.4, rng());
        const h = stories * 3.15 + lerp(0.2, 0.9, rng());
        const yaw = ang + (rng() - 0.5) * 0.25;

        const wallMat = rng() < 0.58 ? 'whiteStone' : 'creamStone';
        const roofMat = rng() < 0.52 ? 'copperRoof' : 'terracottaRoof';

        // Foundation plinth so house sits level on sloped hillside
        col.addBox('weatheredStone', hx, gy + 0.6, hz, w + 0.4, 2.8, d + 0.4, 0, yaw, 0);
        // Main house body
        col.addBox(wallMat, hx, gy + 1.8 + h * 0.5, hz, w, h, d, 0, yaw, 0);
        // Mid-story cornice band
        col.addBox('creamStone', hx, gy + 1.8 + 3.2, hz, w + 0.3, 0.28, d + 0.3, 0, yaw, 0);

        // Pitched hip/gable roof
        const roofH = lerp(2.4, 3.8, rng());
        const roofR = Math.hypot(w, d) * 0.54;
        col.addCone(roofMat, hx, gy + 1.8 + h + roofH * 0.5, hz, roofR, roofH, 4, 0, yaw + Math.PI * 0.25, 0);

        const fwdX = Math.sin(yaw);
        const fwdZ = Math.cos(yaw);
        const rtX = Math.cos(yaw);
        const rtZ = -Math.sin(yaw);

        // Chimney (烟囱)
        if (rng() < 0.78) {
          const cx = hx + rtX * (w * 0.28) - fwdX * (d * 0.18);
          const cz = hz + rtZ * (w * 0.28) - fwdZ * (d * 0.18);
          col.addBox('creamStone', cx, gy + 1.8 + h + roofH * 0.65, cz, 0.85, roofH * 0.95, 0.85, 0, yaw, 0);
        }

        // Dormer window on roof (老虎窗)
        if (rng() < 0.65) {
          const dx = hx + fwdX * (d * 0.28);
          const dz = hz + fwdZ * (d * 0.28);
          const dy = gy + 1.8 + h + roofH * 0.34;
          col.addBox(wallMat, dx, dy, dz, 1.5, 1.4, 1.6, 0, yaw, 0);
          col.addCone(roofMat, dx, dy + 1.05, dz, 1.25, 0.9, 4, 0, yaw + Math.PI * 0.25, 0);
          col.addBox('warmWindow', dx + fwdX * 0.82, dy, dz + fwdZ * 0.82, 0.75, 0.85, 0.12, 0, yaw, 0);
        }

        // Upper-story Balcony (阳台) & warm glowing windows
        if (stories >= 2 && rng() < 0.6) {
          const bx = hx + fwdX * (d * 0.5 + 0.65);
          const bz = hz + fwdZ * (d * 0.5 + 0.65);
          const by = gy + 1.8 + 3.4;
          col.addBox('oldWood', bx, by, bz, w * 0.52, 0.22, 1.3, 0, yaw, 0);
          col.addBox('darkIron', bx + fwdX * 0.55, by + 0.52, bz + fwdZ * 0.55, w * 0.52, 0.82, 0.12, 0, yaw, 0);
        }
        // Lit windows & wooden front door
        col.addBox('oldWood', hx + fwdX * (d * 0.5 + 0.04), gy + 2.9, hz + fwdZ * (d * 0.5 + 0.04), 1.3, 2.2, 0.16, 0, yaw, 0);
        for (const wxOff of [-w * 0.24, w * 0.24]) {
          col.addBox(
            rng() < 0.65 ? 'warmWindow' : 'darkOpening',
            hx + fwdX * (d * 0.5 + 0.04) + rtX * wxOff,
            gy + 6.4,
            hz + fwdZ * (d * 0.5 + 0.04) + rtZ * wxOff,
            1.05,
            1.35,
            0.14,
            0,
            yaw,
            0
          );
        }
      }
    }
  }

  // 7. Inner Ring: The Academy Cloister Courtyard & Lower City Bell Tower (5.2: 学院与下城钟楼)
  {
    const acX = 33.5;
    const acZ = 25.0;
    const acY = WORLD.INNER_TERRACE_Y;
    const acRot = 0.68;
    const cosR = Math.cos(acRot);
    const sinR = Math.sin(acRot);
    const toWorld = (lx, lz) => ({
      x: acX + lx * cosR + lz * sinR,
      z: acZ - lx * sinR + lz * cosR,
    });

    // Emerald Grass Lawn Courtyard (回廊庭院草坪 15m × 15m)
    col.addBox('grassLawn', acX, acY + 0.14, acZ, 15.2, 0.28, 15.2, 0, acRot, 0);

    // Four surrounding Cloister Arcade Wings (拱廊环绕回廊庭院)
    const halfSpan = 10.2;
    for (let side = 0; side < 4; side++) {
      const sRot = acRot + side * (Math.PI * 0.5);
      const wPos =
        side === 0
          ? toWorld(0, halfSpan)
          : side === 1
          ? toWorld(halfSpan, 0)
          : side === 2
          ? toWorld(0, -halfSpan)
          : toWorld(-halfSpan, 0);

      // Two-story outer academic hall wing (back wing taller library hall)
      const wingH = side === 2 ? 10.5 : 8.2;
      col.addBox('whiteStone', wPos.x, acY + wingH * 0.5, wPos.z, 23.6, wingH, 4.2, 0, sRot, 0);
      // Pitched copper roof along wing
      col.addBox('copperRoof', wPos.x, acY + wingH + 1.2, wPos.z, 24.0, 2.4, 4.7, 0, sRot, 0);

      // Inner Cloister Colonnade Pillars & Arches facing courtyard
      const arcadeOffset = 7.4;
      for (let c = -3; c <= 3; c++) {
        const lx = side % 2 === 0 ? c * 2.3 : (side === 1 ? arcadeOffset : -arcadeOffset);
        const lz = side % 2 === 0 ? (side === 0 ? arcadeOffset : -arcadeOffset) : c * 2.3;
        const cp = toWorld(lx, lz);
        col.addCylinder('creamStone', cp.x, acY + 2.1, cp.z, 0.24, 0.28, 4.2, 10);
        col.addBox('whiteStone', cp.x, acY + 4.35, cp.z, 0.85, 0.35, 0.85, 0, sRot, 0);
      }
      const arcBar =
        side === 0
          ? toWorld(0, arcadeOffset)
          : side === 1
          ? toWorld(arcadeOffset, 0)
          : side === 2
          ? toWorld(0, -arcadeOffset)
          : toWorld(-arcadeOffset, 0);
      col.addBox('creamStone', arcBar.x, acY + 5.1, arcBar.z, 15.6, 1.2, 0.85, 0, sRot, 0);
    }

    // Bronze-and-Stone Sundial in Courtyard (日晷)
    const sdPos = toWorld(-2.4, 2.2);
    col.addCylinder('whiteStone', sdPos.x, acY + 0.75, sdPos.z, 0.55, 0.72, 1.2, 12);
    col.addCylinder('goldTrim', sdPos.x, acY + 1.42, sdPos.z, 0.85, 0.85, 0.14, 16);
    // Angled bronze gnomon triangle
    col.addBox('bronzeBell', sdPos.x, acY + 1.82, sdPos.z, 0.08, 0.75, 0.65, -0.55, acRot, 0);

    // Grand Spreading Ancient Tree in Courtyard (一棵大树)
    const trPos = toWorld(2.8, -2.0);
    col.addCylinder('oldWood', trPos.x, acY + 2.8, trPos.z, 0.52, 0.88, 5.6, 10);
    col.addSphere('oliveGreen', trPos.x, acY + 6.8, trPos.z, 4.2, 3.1, 4.2, 12);
    col.addSphere('cypressGreen', trPos.x - 1.6, acY + 6.1, trPos.z + 1.4, 2.8, 2.3, 2.8, 10);
    col.addSphere('oliveGreen', trPos.x + 1.8, acY + 6.3, trPos.z - 1.2, 2.7, 2.2, 2.7, 10);

    // Lower City Bell Tower (5.2: 下城制高点钟楼，钟面、钟室和可见的大钟)
    const btX = 46.5;
    const btZ = 7.5;
    const btY = WORLD.INNER_TERRACE_Y;
    // Tiered square shaft (22m shaft + 5.5m open belfry + 7.5m spire = 35m tall -> apex Y = 52m!)
    col.addBox('whiteStone', btX, btY + 6.0, btZ, 6.8, 12.0, 6.8);
    col.addBox('creamStone', btX, btY + 12.3, btZ, 7.3, 0.7, 7.3);
    col.addBox('whiteStone', btX, btY + 17.2, btZ, 6.1, 9.2, 6.1);
    col.addBox('creamStone', btX, btY + 22.1, btZ, 6.7, 0.75, 6.7);

    // 4 Clock Dials on upper shaft (塔身有钟面)
    for (let d = 0; d < 4; d++) {
      const da = d * (Math.PI * 0.5);
      const dx = btX + Math.sin(da) * 3.12;
      const dz = btZ + Math.cos(da) * 3.12;
      col.addCylinder('clockFace', dx, btY + 18.8, dz, 1.55, 1.55, 0.16, 18, Math.PI * 0.5, da, 0);
    }

    // Open Arched Belfry Chamber with Visible Bronze Great Bell (钟室里看得见大钟)
    const belfryY = btY + 22.5;
    for (const cx of [-2.4, 2.4]) {
      for (const cz of [-2.4, 2.4]) {
        col.addBox('whiteStone', btX + cx, belfryY + 2.8, btZ + cz, 1.15, 5.6, 1.15);
      }
    }
    col.addBox('creamStone', btX, belfryY + 5.9, btZ, 6.6, 0.8, 6.6);
    // Hanging Great Bronze Bell inside open belfry!
    col.addCylinder('bronzeBell', btX, belfryY + 3.5, btZ, 0.68, 1.45, 2.3, 16);
    col.addSphere('goldTrim', btX, belfryY + 2.25, btZ, 0.34);

    // Steep Copper-Green Spire & Banner
    col.addCone('copperRoof', btX, belfryY + 6.3 + 4.1, btZ, 4.7, 8.2, 4, 0, Math.PI * 0.25, 0);
    col.addCylinder('goldTrim', btX, belfryY + 14.5 + 1.4, btZ, 0.08, 0.14, 2.8, 6);
    flagAnchors.push({
      x: btX,
      y: belfryY + 16.8,
      z: btZ,
      width: 3.2,
      height: 1.3,
      color: 0xd9a13b,
    });
  }

  // 8. Hanging Gardens, Rows of Cypress Trees & Olive Trees (5.3: 空中花园、花丛藤蔓、成排柏树与橄榄树)
  {
    // Hanging garden planter boxes, flower clusters & trailing vines along Inner Terrace rim (R=57) & Upper Sanctuary wall (R=39)
    const gardenRings = [
      { r: WORLD.INNER_TERRACE_R + 0.4, y: WORLD.INNER_TERRACE_Y, zOff: 0, count: 44 },
      { r: WORLD.UPPER_TERRACE_R + 0.6, y: WORLD.UPPER_TERRACE_Y, zOff: WORLD.UPPER_TERRACE_Z_OFFSET, count: 36 },
    ];
    for (const gr of gardenRings) {
      for (let i = 0; i < gr.count; i++) {
        const a = (i / gr.count) * Math.PI * 2 - Math.PI;
        if (Math.abs(a) < 0.24) continue; // Skip front Grand Staircase opening
        if (gr.zOff !== 0 && Math.abs(Math.abs(a) - Math.PI) < 0.22) continue; // Skip rear reservoir opening
        const gx = Math.sin(a) * gr.r;
        const gz = gr.zOff + Math.cos(a) * (gr.zOff !== 0 ? gr.r / 0.92 : gr.r);

        // Lush foliage cushion + colorful flower clusters + hanging vines trailing down retaining wall
        col.addSphere('vineLeaf', gx, gr.y - 0.15, gz, 1.8, 0.75, 1.5, 8);
        if (i % 2 === 0) {
          col.addSphere('flowerCluster', gx + 0.4, gr.y + 0.25, gz + 0.3, 0.75, 0.55, 0.75, 8);
        }
        const vineLen = 2.6 + rng() * 2.8;
        col.addCone('vineLeaf', gx + Math.sin(a) * 0.6, gr.y - vineLen * 0.5, gz + Math.cos(a) * 0.6, 0.55, vineLen, 6, Math.PI, 0, 0);
      }
    }

    // Rows of slender dark-green Cypress Trees along terrace rims (沿台地边缘种着成排的柏树)
    const cypressCount = 34;
    for (let i = 0; i < cypressCount; i++) {
      const a = (i / cypressCount) * Math.PI * 2 - Math.PI;
      if (Math.abs(a) < 0.24) continue;
      const rad = i % 2 === 0 ? WORLD.INNER_TERRACE_R - 2.2 : 95.8;
      const tx = Math.sin(a) * rad;
      const tz = Math.cos(a) * rad;
      const ty = getMainIslandGroundY(tx, tz);
      const ch = 6.2 + rng() * 2.8;
      col.addCylinder('oldWood', tx, ty + 0.9, tz, 0.22, 0.3, 1.8, 6);
      col.addCone('cypressGreen', tx, ty + 1.6 + ch * 0.48, tz, 1.15, ch, 8);
    }

    // Silver-green Olive Trees in courtyards & street corners (庭院和街角有橄榄树)
    const oliveCount = 24;
    for (let i = 0; i < oliveCount; i++) {
      const a = (i / oliveCount) * Math.PI * 2 - Math.PI + 0.13;
      if (Math.abs(a) < 0.22) continue;
      const rad = lerp(60, 86, (i * 0.37) % 1);
      const ox = Math.sin(a) * rad;
      const oz = Math.cos(a) * rad;
      if (Math.hypot(ox - marketCenter.x, oz - marketCenter.z) < 12) continue;
      const oy = getMainIslandGroundY(ox, oz);
      col.addCylinder('oldWood', ox, oy + 1.2, oz, 0.26, 0.38, 2.4, 7);
      col.addSphere('oliveGreen', ox, oy + 3.1, oz, 2.1, 1.55, 2.1, 9);
    }
  }

  group.add(col.buildGroup(matRegistry));

  // 9. Animated Blacksmith Chimney Smoke Puffs (一处铁匠铺冒着烟)
  const smokeCount = 12;
  const smokeGeo = new THREE.IcosahedronGeometry(1, 1);
  const smokeMat = new THREE.MeshLambertMaterial({
    color: 0xd8d3cc,
    transparent: true,
    opacity: 0.48,
  });
  const forgeSmoke = new THREE.InstancedMesh(smokeGeo, smokeMat, smokeCount);
  for (let i = 0; i < smokeCount; i++) {
    forgeSmoke.setMatrixAt(
      i,
      composeMatrix(forgeChimneyPos.x, forgeChimneyPos.y + i * 1.1, forgeChimneyPos.z, 0, 0, 0, 0.8, 0.8, 0.8)
    );
  }
  forgeSmoke.instanceMatrix.needsUpdate = true;
  group.add(forgeSmoke);

  scene.add(group);
  return {
    group,
    forgeSmoke,
    forgeChimneyPos,
    marketCenter: new THREE.Vector3(marketCenter.x, marketY, marketCenter.z),
  };
}
