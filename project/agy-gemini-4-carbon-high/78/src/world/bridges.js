import * as THREE from 'three';
import { WORLD, SATELLITE_ISLANDS, SATELLITE_MAP } from './constants.js';
import {
  GeometryCollector,
  addStoneArchSegment,
  addLampPost,
  composeMatrix,
} from '../utils/geometry.js';
import { lerp, smootherstep, mulberry32 } from '../utils/math.js';

export const AQUEDUCT_PATH = {
  start: new THREE.Vector3(0, 44.6, -214.0),
  end: new THREE.Vector3(0, 32.8, -42.5),
  width: 2.3,
};

function addDomedGatePavilion(col, x, y, z, yaw, weathered = false) {
  const matWall = weathered ? 'weatheredStone' : 'whiteStone';
  const matTrim = weathered ? 'weatheredStone' : 'creamStone';
  const c = Math.cos(yaw);
  const s = Math.sin(yaw);

  // 4 corner stone piers leaving clear 4.2m roadway through pavilion
  for (const lx of [-2.2, 2.2]) {
    for (const lz of [-2.0, 2.0]) {
      const px = x + lx * c + lz * s;
      const pz = z - lx * s + lz * c;
      col.addBox(matWall, px, y + 2.3, pz, 0.9, 4.6, 0.9, 0, yaw, 0);
    }
  }
  // Entablature architrave cornice
  col.addBox(matTrim, x, y + 5.0, z, 5.6, 0.85, 5.2, 0, yaw, 0);
  // Drum & small copper-green dome (拱门加小穹顶)
  col.addCylinder(matWall, x, y + 5.7, z, 2.25, 2.4, 0.7, 14);
  const domeGeo = new THREE.SphereGeometry(2.22, 14, 9, 0, Math.PI * 2, 0, Math.PI * 0.5);
  col.add('copperRoof', domeGeo, composeMatrix(x, y + 6.0, z, 0, 0, 0, 1, 0.92, 1));
  domeGeo.dispose();
  if (!weathered) {
    col.addSphere('goldTrim', x, y + 8.2, z, 0.25);
  }
}

export function createBridgesAndRingRoad(scene, materials) {
  const group = new THREE.Group();
  group.name = 'bridgesAndRingRoad';

  const col = new GeometryCollector();
  const rng = mulberry32(9904);

  // =========================================================================
  // 9.1 FIVE DISTINCT RADIAL CONNECTIONS TO MAIN ISLAND
  // =========================================================================

  // 1. 白石高架桥 (Multi-tier White Stone Viaduct — Airship Port Island, 8h)
  {
    const isl = SATELLITE_MAP.airship;
    const pMain = new THREE.Vector3(isl.ux * (WORLD.WALL_RADIUS + 1.0), 9.4, isl.uz * (WORLD.WALL_RADIUS + 1.0));
    const pSat = new THREE.Vector3(isl.ux * (isl.dist - isl.rTop + 3.0), isl.yTop + 0.4, isl.uz * (isl.dist - isl.rTop + 3.0));
    addStoneArchSegment(col, pMain, pSat, {
      width: 5.8,
      archSpan: 13.5,
      pierHeight: 15.5,
      taperPiersToCones: true,
      doubleTier: true,
      lampEvery: 1,
      seed: 101,
    });
    // Extra second cantilevered semicircular viewing balcony at 25% span
    const yaw = Math.atan2(pSat.x - pMain.x, pSat.z - pMain.z);
    const rtX = Math.cos(yaw);
    const rtZ = -Math.sin(yaw);
    const bPt = new THREE.Vector3().lerpVectors(pMain, pSat, 0.25);
    col.addCylinder('whiteStone', bPt.x - rtX * 4.4, bPt.y - 0.35, bPt.z - rtZ * 4.4, 2.7, 1.3, 1.2, 12);
    col.addCylinder('creamStone', bPt.x - rtX * 4.4, bPt.y + 0.45, bPt.z - rtZ * 4.4, 2.65, 2.65, 0.85, 12);
  }

  // 2. 单跨石拱桥 (Single-Span Stone Arch Bridge — Monastery Island, 10h)
  {
    const isl = SATELLITE_MAP.monastery;
    const pMain = new THREE.Vector3(isl.ux * (WORLD.WALL_RADIUS + 1.5), 3.0, isl.uz * (WORLD.WALL_RADIUS + 1.5));
    const pSat = new THREE.Vector3(isl.ux * (isl.dist - isl.rTop + 3.0), isl.yTop + 0.5, isl.uz * (isl.dist - isl.rTop + 3.0));
    const yaw = Math.atan2(pSat.x - pMain.x, pSat.z - pMain.z);
    const rtX = Math.cos(yaw);
    const rtZ = -Math.sin(yaw);
    const bridgeW = 3.5; // Narrow stone deck (桥面窄而带矮栏)
    const archRise = 15.5; // Soaring single arch leaping cleanly across the chasm!
    const segs = 26;

    for (let i = 0; i < segs; i++) {
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const um = (u0 + u1) * 0.5;

      // Parabolic arch ring curve beneath gently arched roadway deck
      const archY = (u) => lerp(pMain.y - 10.5, pSat.y - 10.5, u) + Math.sin(u * Math.PI) * (archRise + 9.5);
      const deckY = (u) => lerp(pMain.y, pSat.y, u) + Math.sin(u * Math.PI) * 9.5;

      const a0 = new THREE.Vector3(lerp(pMain.x, pSat.x, u0), archY(u0), lerp(pMain.z, pSat.z, u0));
      const a1 = new THREE.Vector3(lerp(pMain.x, pSat.x, u1), archY(u1), lerp(pMain.z, pSat.z, u1));
      // Alternating stone colors so voussoir stone joints (拱石的分缝) are distinctly visible!
      const voussoirMat = i % 2 === 0 ? 'whiteStone' : 'creamStone';
      col.addBoxBetween(voussoirMat, a0, a1, bridgeW * 0.96, 1.55);

      const d0 = new THREE.Vector3(a0.x, deckY(u0), a0.z);
      const d1 = new THREE.Vector3(a1.x, deckY(u1), a1.z);
      col.addBoxBetween('whiteStone', d0, d1, bridgeW, 0.55);

      // Low stone parapets (带矮栏)
      for (const side of [-1, 1]) {
        const off = new THREE.Vector3(rtX * side * (bridgeW * 0.45), 0.48, rtZ * side * (bridgeW * 0.45));
        col.addBoxBetween('creamStone', d0.clone().add(off), d1.clone().add(off), 0.28, 0.58);
      }

      // Open spandrel vertical struts connecting main arch ring up to roadway deck near abutments
      const gap = deckY(um) - archY(um);
      if (gap > 1.3 && i % 2 === 0) {
        const mx = lerp(pMain.x, pSat.x, um);
        const mz = lerp(pMain.z, pSat.z, um);
        for (const side of [-1.1, 1.1]) {
          col.addCylinder(
            'creamStone',
            mx + rtX * side,
            (deckY(um) + archY(um)) * 0.5,
            mz + rtZ * side,
            0.28,
            0.32,
            gap,
            8
          );
        }
      }
    }
  }

  // 3. 石拱渡槽 (Continuous Stone Arch Aqueduct — Waterwheel Island 12h to Main Island Upper Reservoir)
  {
    addStoneArchSegment(col, AQUEDUCT_PATH.start, AQUEDUCT_PATH.end, {
      width: 4.4,
      archSpan: 12.0,
      pierHeight: 16.5,
      taperPiersToCones: true,
      doubleTier: true,
      hasWaterChannel: true,
      seed: 303,
    });
  }

  // 4. 钢索悬索桥 (Steel Cable Suspension Bridge — Bell Tower Island, 2h)
  {
    const isl = SATELLITE_MAP.belltower;
    const pMain = new THREE.Vector3(isl.ux * (WORLD.WALL_RADIUS + 1.5), 8.2, isl.uz * (WORLD.WALL_RADIUS + 1.5));
    const pSat = new THREE.Vector3(isl.ux * (isl.dist - isl.rTop + 4.5), isl.yTop + 0.3, isl.uz * (isl.dist - isl.rTop + 4.5));
    const yaw = Math.atan2(pSat.x - pMain.x, pSat.z - pMain.z);
    const rtX = Math.cos(yaw);
    const rtZ = -Math.sin(yaw);
    const fwdX = Math.sin(yaw);
    const fwdZ = Math.cos(yaw);
    const deckW = 4.6;
    const towerH = 14.8;

    // Stone Masonry Bridge Towers at Both Ends (两端是石砌桥塔)
    const pTowerA = pMain.clone().addScaledVector(new THREE.Vector3(fwdX, 0, fwdZ), 4.5);
    const pTowerB = pSat.clone().addScaledVector(new THREE.Vector3(fwdX, 0, fwdZ), -4.5);
    for (const tw of [pTowerA, pTowerB]) {
      for (const side of [-1, 1]) {
        col.addBox(
          'whiteStone',
          tw.x + rtX * side * (deckW * 0.56),
          tw.y + towerH * 0.5 - 2.0,
          tw.z + rtZ * side * (deckW * 0.56),
          1.9,
          towerH + 4.0,
          2.4,
          0,
          yaw,
          0
        );
      }
      // Stone cross-arch portal connecting twin pylon legs
      col.addBox('creamStone', tw.x, tw.y + towerH - 2.2, tw.z, deckW + 2.4, 1.8, 2.2, 0, yaw, 0);
      col.addBox('whiteStone', tw.x, tw.y + towerH + 0.2, tw.z, deckW + 2.8, 0.7, 2.5, 0, yaw, 0);
    }

    // Wooden Plank Deck, Catenary Main Steel Cables, Vertical Suspender Rods & Rope-Mesh Guardrails
    const segs = 24;
    for (let i = 0; i < segs; i++) {
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const um = (u0 + u1) * 0.5;

      const deckPos = (u) => {
        const p = new THREE.Vector3().lerpVectors(pTowerA, pTowerB, u);
        p.y -= Math.sin(u * Math.PI) * 1.1; // Slight graceful suspension sag
        return p;
      };
      const cablePos = (u, side) => {
        const p = new THREE.Vector3().lerpVectors(pTowerA, pTowerB, u);
        const sag = 11.4 * 4 * u * (1 - u); // Parabolic catenary sag from tower saddles down near mid-deck
        p.y += towerH - 0.1 - sag;
        p.x += rtX * side * (deckW * 0.54);
        p.z += rtZ * side * (deckW * 0.54);
        return p;
      };

      const d0 = deckPos(u0);
      const d1 = deckPos(u1);
      const dm = deckPos(um);

      // Transverse wooden planks & longitudinal steel deck stringers
      col.addBox('oldWood', dm.x, dm.y, dm.z, deckW, 0.26, pTowerA.distanceTo(pTowerB) / segs * 0.88, 0, yaw, 0);

      for (const side of [-1, 1]) {
        const c0 = cablePos(u0, side);
        const c1 = cablePos(u1, side);
        const cm = cablePos(um, side);
        // Thick catenary steel main cable (主缆垂成弧线)
        col.addBoxBetween('darkIron', c0, c1, 0.22, 0.22);

        // Vertical steel suspender hanger rod (吊杆挂起木板桥面)
        const deckEdge = new THREE.Vector3(
          dm.x + rtX * side * (deckW * 0.52),
          dm.y,
          dm.z + rtZ * side * (deckW * 0.52)
        );
        const rodLen = Math.max(0.4, cm.y - deckEdge.y);
        col.addCylinder('darkIron', deckEdge.x, deckEdge.y + rodLen * 0.5, deckEdge.z, 0.055, 0.055, rodLen, 6);

        // Rope-Mesh Side Guardrails (两侧护栏绳网: posts + top/mid rails + diagonal X-rope netting)
        const rEdge0 = new THREE.Vector3(d0.x + rtX * side * (deckW * 0.48), d0.y, d0.z + rtZ * side * (deckW * 0.48));
        const rEdge1 = new THREE.Vector3(d1.x + rtX * side * (deckW * 0.48), d1.y, d1.z + rtZ * side * (deckW * 0.48));
        col.addCylinder('oldWood', rEdge0.x, rEdge0.y + 0.65, rEdge0.z, 0.07, 0.07, 1.3, 5);
        col.addBoxBetween('ropeMat', rEdge0.clone().add(new THREE.Vector3(0, 1.2, 0)), rEdge1.clone().add(new THREE.Vector3(0, 1.2, 0)), 0.08, 0.08);
        col.addBoxBetween('ropeMat', rEdge0.clone().add(new THREE.Vector3(0, 0.65, 0)), rEdge1.clone().add(new THREE.Vector3(0, 0.65, 0)), 0.06, 0.06);
        col.addBoxBetween('ropeMat', rEdge0.clone().add(new THREE.Vector3(0, 0.1, 0)), rEdge1.clone().add(new THREE.Vector3(0, 1.15, 0)), 0.05, 0.05);
        col.addBoxBetween('ropeMat', rEdge0.clone().add(new THREE.Vector3(0, 1.15, 0)), rEdge1.clone().add(new THREE.Vector3(0, 0.1, 0)), 0.05, 0.05);
      }
    }

    // Backstay anchor cables behind both stone bridge towers into island rock
    for (const side of [-1, 1]) {
      const off = new THREE.Vector3(rtX * side * (deckW * 0.54), 0, rtZ * side * (deckW * 0.54));
      col.addBoxBetween(
        'darkIron',
        pTowerA.clone().add(off).add(new THREE.Vector3(0, towerH, 0)),
        pMain.clone().add(off).addScaledVector(new THREE.Vector3(fwdX, 0, fwdZ), -7.5),
        0.2,
        0.2
      );
      col.addBoxBetween(
        'darkIron',
        pTowerB.clone().add(off).add(new THREE.Vector3(0, towerH, 0)),
        pSat.clone().add(off).addScaledVector(new THREE.Vector3(fwdX, 0, fwdZ), 7.5),
        0.2,
        0.2
      );
    }
  }

  // 5. 断开的旧石桥 (Broken Ancient Stone Bridge with Plank/Rope Patch & Dangling Stone Blocks — Ruins Island, 4h)
  {
    const isl = SATELLITE_MAP.ruins;
    const pMain = new THREE.Vector3(isl.ux * (WORLD.WALL_RADIUS + 1.5), 1.5, isl.uz * (WORLD.WALL_RADIUS + 1.5));
    const pSat = new THREE.Vector3(isl.ux * (isl.dist - isl.rTop + 3.0), isl.yTop + 0.4, isl.uz * (isl.dist - isl.rTop + 3.0));
    const yaw = Math.atan2(pSat.x - pMain.x, pSat.z - pMain.z);
    const rtX = Math.cos(yaw);
    const rtZ = -Math.sin(yaw);

    // Intact-but-weathered stone arch stubs on Main Island side (0..0.34) and Ruins side (0.66..1.0)
    const pGapA = new THREE.Vector3().lerpVectors(pMain, pSat, 0.35);
    const pGapB = new THREE.Vector3().lerpVectors(pMain, pSat, 0.65);

    addStoneArchSegment(col, pMain, pGapA, {
      width: 4.8,
      archSpan: 12.0,
      pierHeight: 11.5,
      taperPiersToCones: true,
      weathered: true,
      lampEvery: 0,
      seed: 501,
    });
    addStoneArchSegment(col, pGapB, pSat, {
      width: 4.8,
      archSpan: 12.0,
      pierHeight: 11.5,
      taperPiersToCones: true,
      weathered: true,
      lampEvery: 0,
      seed: 502,
    });

    // Jagged fractured masonry teeth at both broken breach edges
    for (const breach of [pGapA, pGapB]) {
      for (let j = -1; j <= 1; j++) {
        col.addBox(
          'weatheredStone',
          breach.x + rtX * j * 1.4,
          breach.y - 0.6 - Math.abs(j) * 0.4,
          breach.z + rtZ * j * 1.4,
          1.3,
          1.4,
          1.9,
          0.2 * j,
          yaw + 0.15,
          -0.15 * j
        );
      }
    }

    // Makeshift Wooden Plank-and-Rope Patch spanning the collapsed middle gap (断口处用木板和绳索临时接上)
    const patchPlanks = 18;
    for (let k = 0; k < patchPlanks; k++) {
      const u0 = k / patchPlanks;
      const u1 = (k + 1) / patchPlanks;
      const um = (u0 + u1) * 0.5;
      const sag = (u) => Math.sin(u * Math.PI) * 2.2;

      const a = new THREE.Vector3().lerpVectors(pGapA, pGapB, u0);
      a.y -= sag(u0);
      const b = new THREE.Vector3().lerpVectors(pGapA, pGapB, u1);
      b.y -= sag(u1);
      const m = new THREE.Vector3().lerpVectors(pGapA, pGapB, um);
      m.y -= sag(um);

      // Slightly crooked timber plank slat
      col.addBox(
        'oldWood',
        m.x,
        m.y,
        m.z,
        2.5,
        0.2,
        1.25,
        (rng() - 0.5) * 0.06,
        yaw + (rng() - 0.5) * 0.12,
        (rng() - 0.5) * 0.06
      );

      // Twin load-bearing underside ropes & handrail ropes
      for (const side of [-1.15, 1.15]) {
        const off = new THREE.Vector3(rtX * side, -0.1, rtZ * side);
        col.addBoxBetween('ropeMat', a.clone().add(off), b.clone().add(off), 0.11, 0.11);
        const hOff = new THREE.Vector3(rtX * side, 1.05, rtZ * side);
        col.addBoxBetween('ropeMat', a.clone().add(hOff), b.clone().add(hOff), 0.08, 0.08);
        if (k % 3 === 0) {
          col.addCylinder('oldWood', a.x + rtX * side, a.y + 0.52, a.z + rtZ * side, 0.06, 0.06, 1.1, 5);
        }
      }
    }

    // Dangling Broken Stone Masonry Blocks suspended on ropes/roots beneath the breach (桥下挂着断落的石块)
    const hangFracs = [0.28, 0.37, 0.63, 0.72];
    hangFracs.forEach((hf, idx) => {
      const anchor = new THREE.Vector3().lerpVectors(pMain, pSat, hf);
      anchor.y -= 1.5;
      const dropLen = 5.5 + (idx % 2) * 3.8;
      const lat = (idx % 2 === 0 ? -1 : 1) * 1.1;
      const blockPos = new THREE.Vector3(
        anchor.x + rtX * lat,
        anchor.y - dropLen,
        anchor.z + rtZ * lat
      );
      col.addBoxBetween('ropeMat', anchor, blockPos, 0.12, 0.12);
      col.addBox(
        'weatheredStone',
        blockPos.x,
        blockPos.y - 0.8,
        blockPos.z,
        2.3,
        1.8,
        2.1,
        0.35 + idx * 0.2,
        yaw + idx * 0.5,
        -0.28
      );
    });
  }

  // =========================================================================
  // 9.2 CLOSED OUTER RING ROAD (外环道路：依次连接六座卫星岛闭合成一圈 + 12座门亭)
  // =========================================================================
  {
    const N = SATELLITE_ISLANDS.length;

    // Precompute entry (CCW side) & exit (CW side) Gate Pavilion anchors on each satellite island
    const islandPortals = SATELLITE_ISLANDS.map((isl) => {
      // Tangential clockwise vector around Main Island: t_cw = (cos(theta), sin(theta))
      // Wait: theta increases clockwise: x = R sin(theta), z = -R cos(theta)
      // dx/dtheta = R cos(theta), dz/dtheta = R sin(theta) -> unit CW tangent = (cos(theta), sin(theta))!
      const cwX = Math.cos(isl.theta);
      const cwZ = Math.sin(isl.theta);
      const portalOffset = isl.rTop * 0.80;
      const outwardNudge = 3.5;

      const entry = new THREE.Vector3(
        isl.center.x - cwX * portalOffset + isl.ux * outwardNudge,
        isl.yTop + 0.35,
        isl.center.z - cwZ * portalOffset + isl.uz * outwardNudge
      );
      const exit = new THREE.Vector3(
        isl.center.x + cwX * portalOffset + isl.ux * outwardNudge,
        isl.yTop + 0.35,
        isl.center.z + cwZ * portalOffset + isl.uz * outwardNudge
      );
      const tangentYaw = Math.atan2(cwX, cwZ);
      return { isl, entry, exit, tangentYaw, cwX, cwZ };
    });

    for (let i = 0; i < N; i++) {
      const cur = islandPortals[i];
      const nxt = islandPortals[(i + 1) % N];
      const isCurRuins = cur.isl.id === 'ruins';
      const isNxtRuins = nxt.isl.id === 'ruins';

      // 1. Entry & Exit Domed Gate Pavilions on Island i (落地处小门亭：拱门加小穹顶)
      addDomedGatePavilion(col, cur.entry.x, cur.entry.y, cur.entry.z, cur.tangentYaw, isCurRuins);
      addDomedGatePavilion(col, cur.exit.x, cur.exit.y, cur.exit.z, cur.tangentYaw, isCurRuins);

      // On-island outer paved boulevard connecting Entry Pavilion around outer margin of island to Exit Pavilion
      const onIslMid = new THREE.Vector3(
        cur.isl.center.x + cur.isl.ux * (cur.isl.rTop * 0.72),
        cur.isl.yTop + 0.25,
        cur.isl.center.z + cur.isl.uz * (cur.isl.rTop * 0.72)
      );
      const islRoadCurve = new THREE.QuadraticBezierCurve3(cur.entry, onIslMid, cur.exit);
      for (let s = 0; s < 6; s++) {
        const a = islRoadCurve.getPoint(s / 6);
        const b = islRoadCurve.getPoint((s + 1) / 6);
        col.addBoxBetween(isCurRuins ? 'weatheredStone' : 'whiteStone', a, b, 4.2, 0.35);
      }

      // 2. Curved Sky Causeway from cur.exit -> nxt.entry (全程统一样式：连续白石拱券、带栏杆桥面、等距灯柱、小观景台)
      let ang0 = Math.atan2(cur.exit.x, -cur.exit.z);
      let ang1 = Math.atan2(nxt.entry.x, -nxt.entry.z);
      if (ang0 < 0) ang0 += Math.PI * 2;
      if (ang1 < 0) ang1 += Math.PI * 2;
      if (ang1 <= ang0) ang1 += Math.PI * 2;

      const r0 = Math.hypot(cur.exit.x, cur.exit.z);
      const r1 = Math.hypot(nxt.entry.x, nxt.entry.z);
      const rBulge = Math.max(r0, r1) * 0.045 + 9.0; // Gentle outward circular arc
      const dyTotal = Math.abs(nxt.entry.y - cur.exit.y);
      const subChords = Math.max(6, Math.round(((ang1 - ang0) * ((r0 + r1) * 0.5)) / 24));

      const pts = [];
      for (let c = 0; c <= subChords; c++) {
        const u = c / subChords;
        const ang = lerp(ang0, ang1, u);
        const rad = lerp(r0, r1, smootherstep(0, 1, u)) + Math.sin(u * Math.PI) * rBulge;

        // Smooth elevation profile with level terrace landings on steep climbs (高差大的地方用台阶或坡道加平台过渡)
        let yInterp;
        if (dyTotal > 22) {
          // Two-stage ramp with flat intermediate rest landing at u in [0.44, 0.56]
          let su;
          if (u < 0.44) su = smootherstep(0, 0.44, u) * 0.5;
          else if (u <= 0.56) su = 0.5;
          else su = 0.5 + smootherstep(0.56, 1.0, u) * 0.5;
          yInterp = lerp(cur.exit.y, nxt.entry.y, su);
        } else {
          yInterp = lerp(cur.exit.y, nxt.entry.y, smootherstep(0, 1, u));
        }
        pts.push(new THREE.Vector3(Math.sin(ang) * rad, yInterp, -Math.cos(ang) * rad));
      }

      for (let c = 0; c < subChords; c++) {
        // Weathered dilapidation near Ruins Island (经过废墟岛的一段同样年久失修：栏杆缺损，铺路石松动，仍可通行)
        const nearRuins = (isCurRuins && c < 3) || (isNxtRuins && c >= subChords - 3);
        addStoneArchSegment(col, pts[c], pts[c + 1], {
          width: 4.5,
          archSpan: 11.5,
          pierHeight: 9.5,
          taperPiersToCones: true,
          doubleTier: false,
          weathered: nearRuins,
          lampEvery: 2,
          seed: 700 + i * 41 + c,
        });

        // Level intermediate rest platform + beacons on high-elevation-change climbs
        if (dyTotal > 22 && c === Math.floor(subChords * 0.5)) {
          const midP = pts[c];
          col.addCylinder('whiteStone', midP.x, midP.y - 0.35, midP.z, 4.2, 2.4, 1.3, 14);
          addLampPost(col, midP.x, midP.y + 0.25, midP.z, 0.9);
        }
      }
    }
  }

  group.add(col.buildGroup(materials));
  scene.add(group);
  return { group };
}
