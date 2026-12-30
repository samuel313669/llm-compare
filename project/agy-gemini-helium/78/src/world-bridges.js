// 5 distinct bridges/aqueducts linking main island to satellites + unified Outer Ring Road

import { MeshBuilder } from './mesh.js';
import { WORLD } from './config.js';
import { MAT, lerp, v3, TAU, createRng } from './math.js';

function bridgeBasis(pA, pB) {
  const diff = v3.sub(pB, pA);
  const flatLen = Math.hypot(diff[0], diff[2]) || 1e-4;
  const ry = Math.atan2(diff[0], diff[2]);
  const right = [diff[2] / flatLen, 0, -diff[0] / flatLen];
  const fwd = [diff[0] / flatLen, 0, diff[2] / flatLen];
  return { flatLen, ry, right, fwd, slope: Math.atan2(-diff[1], flatLen) };
}

function addGatehouse(mb, pos, ry, stone, copper, gold) {
  mb.boxBase(pos[0] - Math.cos(ry) * 2.1, pos[1], pos[2] + Math.sin(ry) * 2.1, 1.15, 4.2, 2.2, stone, MAT.STONE, { ry });
  mb.boxBase(pos[0] + Math.cos(ry) * 2.1, pos[1], pos[2] - Math.sin(ry) * 2.1, 1.15, 4.2, 2.2, stone, MAT.STONE, { ry });
  mb.arch(pos[0], pos[1] + 3.0, pos[2], 1.55, 0.72, 2.15, 10, stone, MAT.STONE, { ry, voussoirs: true });
  mb.boxBase(pos[0], pos[1] + 4.9, pos[2], 5.4, 0.45, 2.6, stone, MAT.STONE, { ry });
  mb.sphere(pos[0], pos[1] + 5.3, pos[2], 1.65, 1.5, 1.65, 12, 7, copper, MAT.COPPER, { thetaStart: 0, thetaEnd: Math.PI * 0.5 });
  mb.sphere(pos[0], pos[1] + 6.9, pos[2], 0.16, 0.22, 0.16, 6, 4, gold, MAT.GOLD);
}

// Unified white-stone arched Outer Ring Road span between two 3D points
function addRingSpan(mb, pA, pB, opts = {}) {
  const { ruined = false, rng = null, stone, cream, deckW = 3.2, includeLamps = true, includeBalcony = false } = opts;
  const { flatLen, ry, right } = bridgeBasis(pA, pB);
  const segs = Math.max(4, Math.round(flatLen / 7.5));
  const segLen = flatLen / segs;

  // High elevation changes use stepped ramp transitions & flat landings (§9.2)
  const dy = pB[1] - pA[1];
  const needsSteps = Math.abs(dy) > 9.0;

  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs, tm = (t0 + t1) * 0.5;
    const x0 = lerp(pA[0], pB[0], t0), z0 = lerp(pA[2], pB[2], t0);
    const x1 = lerp(pA[0], pB[0], t1), z1 = lerp(pA[2], pB[2], t1);
    const xm = (x0 + x1) * 0.5, zm = (z0 + z1) * 0.5;
    const y0 = lerp(pA[1], pB[1], t0), y1 = lerp(pA[1], pB[1], t1);
    const ym = (y0 + y1) * 0.5;
    const slope = Math.atan2(-(y1 - y0), segLen);
    const len3 = Math.hypot(segLen, y1 - y0);

    const drop = (ruined && rng && i === 1) ? -0.18 : 0;
    const tiltZ = (ruined && rng && i === 1) ? 0.08 : 0;

    if (needsSteps) {
      mb.stairs([x0, y0, z0], [x1, y1, z1], deckW, 4, stone, MAT.STONE, { fillUnder: false });
      mb.box(xm, ym - 0.55, zm, deckW + 0.15, 0.9, len3 + 0.25, cream, MAT.STONE, { ry, rx: slope });
    } else {
      mb.box(xm, ym - 0.35 + drop, zm, deckW, 0.72, len3 + 0.35, stone, MAT.STONE, { ry, rx: slope, rz: tiltZ });
    }

    // Continuous uniform stone under-arch between piers
    mb.arch(xm, ym - 3.6, zm, segLen * 0.42, 0.72, deckW - 0.25, 10, cream, MAT.STONE, {
      ry: ry + Math.PI * 0.5,
      voussoirs: false,
    });
    // Tapered floating hanging stone pier under each joint
    if (i > 0) {
      mb.boxBase(x0, y0 - 4.2, z0, deckW + 0.2, 4.0, 1.35, stone, MAT.STONE, { ry });
      mb.frustum(x0, y0 - 8.0, z0, 0.18, 1.1, 3.8, 6, cream, MAT.STONE);
    }

    // Balustrades (partially broken along Ruins section!)
    for (const sgn of [-1, 1]) {
      const broken = ruined && ((i === 1 && sgn === 1) || (i === 2 && sgn === -1));
      if (broken) {
        // Broken short stump
        mb.boxBase(xm + right[0] * sgn * (deckW * 0.5 - 0.2), ym, zm + right[2] * sgn * (deckW * 0.5 - 0.2), 0.35, 0.48, len3 * 0.38, stone, MAT.STONE, { ry });
      } else {
        mb.box(xm + right[0] * sgn * (deckW * 0.5 - 0.2), ym + 0.55, zm + right[2] * sgn * (deckW * 0.5 - 0.2), 0.34, 0.92, len3 + 0.1, stone, MAT.STONE, { ry, rx: slope });
      }
    }

    // Evenly spaced brass lamp posts along unified ring road
    if (includeLamps && i % 2 === 1) {
      const lx = xm + right[0] * (deckW * 0.5 - 0.22);
      const lz = zm + right[2] * (deckW * 0.5 - 0.22);
      mb.lampPost(lx, ym + 0.95, lz, 2.35);
    }
    // Small cantilevered semicircular viewing balcony mid-span
    if (includeBalcony && i === Math.floor(segs / 2)) {
      const ox = xm + right[0] * (deckW * 0.5 + 1.85);
      const oz = zm + right[2] * (deckW * 0.5 + 1.85);
      mb.frustum(ox, ym - 2.4, oz, 0.35, 2.15, 2.2, 10, cream, MAT.STONE);
      mb.frustum(ox, ym - 0.2, oz, 2.35, 2.35, 0.32, 12, stone, MAT.STONE);
      mb.lampPost(ox + right[0] * 1.4, ym + 0.12, oz + right[2] * 1.4, 2.2);
    }
    void tm;
  }
}

export function buildBridges() {
  const mb = new MeshBuilder();
  const rng = createRng(7805);

  const whiteStone = [0.92, 0.89, 0.82];
  const cream = [0.87, 0.81, 0.70];
  const ruinsStone = [0.74, 0.71, 0.64];
  const copper = [0.33, 0.61, 0.56];
  const gold = [0.92, 0.75, 0.38];
  const wood = [0.46, 0.34, 0.23];
  const iron = [0.24, 0.25, 0.28];
  const rope = [0.58, 0.47, 0.33];

  // =========================================================================
  // 1. 白石高架桥 (Multi-tier White Stone Viaduct -> Airship Port, 8 o'clock)
  // =========================================================================
  const vA = [-26.8, 3.0, 15.6];
  const vB = [-53.2, 3.0, 30.8];
  {
    const { flatLen, ry, right } = bridgeBasis(vA, vB);
    const spans = 3;
    const spLen = flatLen / spans;
    // Top roadway deck
    const mid = v3.lerp(vA, vB, 0.5);
    mb.box(mid[0], mid[1] - 0.45, mid[2], 5.2, 0.9, flatLen + 1.8, whiteStone, MAT.STONE, { ry });
    for (const sgn of [-1, 1]) {
      mb.box(mid[0] + right[0] * sgn * 2.35, mid[1] + 0.6, mid[2] + right[2] * sgn * 2.35, 0.42, 1.15, flatLen + 1.2, whiteStone, MAT.STONE, { ry });
    }
    for (let i = 0; i <= spans; i++) {
      const t = i / spans;
      const px = lerp(vA[0], vB[0], t), pz = lerp(vA[2], vB[2], t);
      if (i > 0 && i < spans) {
        // Tall multi-tier piers tapering downward to hanging pointed stone cones!
        mb.boxBase(px, vA[1] - 11.2, pz, 5.4, 11.0, 1.9, cream, MAT.STONE, { ry });
        mb.frustum(px, vA[1] - 17.5, pz, 0.24, 2.2, 6.4, 8, [0.68, 0.64, 0.56], MAT.ROCK);
        // Lamp posts + cantilevered overlook balconies on piers
        mb.lampPost(px + right[0] * 2.3, vA[1] + 1.15, pz + right[2] * 2.3, 2.6);
        mb.lampPost(px - right[0] * 2.3, vA[1] + 1.15, pz - right[2] * 2.3, 2.6);
        const sgn = i === 1 ? 1 : -1;
        const ox = px + right[0] * sgn * 3.8, oz = pz + right[2] * sgn * 3.8;
        mb.frustum(ox, vA[1] - 2.8, oz, 0.35, 2.1, 2.5, 10, cream, MAT.STONE);
        mb.frustum(ox, vA[1] - 0.3, oz, 2.25, 2.25, 0.4, 12, whiteStone, MAT.STONE);
      }
      if (i < spans) {
        const tm = (i + 0.5) / spans;
        const mx = lerp(vA[0], vB[0], tm), mz = lerp(vA[2], vB[2], tm);
        // Upper tier arch
        mb.arch(mx, vA[1] - 4.4, mz, spLen * 0.40, 0.9, 4.7, 12, whiteStone, MAT.STONE, { ry: ry + Math.PI * 0.5, voussoirs: true });
        // Lower stacked arch tier!
        mb.arch(mx, vA[1] - 9.8, mz, spLen * 0.35, 0.8, 3.8, 10, cream, MAT.STONE, { ry: ry + Math.PI * 0.5, voussoirs: false });
        mb.box(mx, vA[1] - 5.4, mz, 4.2, 0.65, spLen, cream, MAT.STONE, { ry });
      }
    }
  }

  // =========================================================================
  // 2. 钢索悬索桥 (Steel-Cable Suspension Bridge -> Bell Tower Island, 2 o'clock)
  // =========================================================================
  const sA = [27.0, 3.0, -15.6];
  const sB = [55.4, 3.0, -32.2];
  {
    const { flatLen, ry, right } = bridgeBasis(sA, sB);
    // Twin stone anchor bridge towers at both ends
    for (const p of [sA, sB]) {
      for (const sgn of [-1, 1]) {
        const tx = p[0] + right[0] * sgn * 2.2;
        const tz = p[2] + right[2] * sgn * 2.2;
        mb.boxBase(tx, p[1] - 1.2, tz, 1.45, 11.4, 1.65, whiteStone, MAT.STONE, { ry });
        mb.frustum(tx, p[1] + 10.2, tz, 0.85, 0.14, 2.0, 6, copper, MAT.COPPER);
      }
      mb.boxBase(p[0], p[1] + 7.8, p[2], 5.8, 1.15, 1.45, cream, MAT.STONE, { ry });
    }
    // Weathered wooden plank deck with slight graceful camber
    const planks = 18;
    for (let i = 0; i < planks; i++) {
      const t = (i + 0.5) / planks;
      const px = lerp(sA[0], sB[0], t), pz = lerp(sA[2], sB[2], t);
      const py = lerp(sA[1], sB[1], t) - Math.sin(t * Math.PI) * 0.55;
      mb.box(px, py - 0.18, pz, 3.6, 0.34, flatLen / planks * 0.86, wood, MAT.WOOD, { ry });
    }
    // Parabolic main suspension cables + vertical suspender rods + side rope guardrails!
    for (const sgn of [-1, 1]) {
      const mainPts = [];
      const railPts = [];
      const samples = 16;
      for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const cx = lerp(sA[0], sB[0], t) + right[0] * sgn * 2.2;
        const cz = lerp(sA[2], sB[2], t) + right[2] * sgn * 2.2;
        const sag = 6.2 * 4 * t * (1 - t); // catenary dip down toward deck mid-span!
        const cy = sA[1] + 9.4 - sag;
        mainPts.push([cx, cy, cz]);
        const deckY = sA[1] - Math.sin(t * Math.PI) * 0.55;
        railPts.push([cx - right[0] * sgn * 0.3, deckY + 1.05, cz - right[2] * sgn * 0.3]);
        if (i > 0 && i < samples && i % 2 === 0) {
          mb.tube([[cx, cy, cz], [cx - right[0] * sgn * 0.25, deckY, cz - right[2] * sgn * 0.25]], 0.055, 4, iron, MAT.DARK_IRON);
        }
      }
      mb.tube(mainPts, 0.16, 6, iron, MAT.DARK_IRON);
      mb.tube(railPts, 0.065, 4, rope, MAT.WOOD);
    }
  }

  // =========================================================================
  // 3. 单跨石拱桥 (Single-span Voussoir Stone Arch Bridge -> Monastery, 10 o'clock)
  // =========================================================================
  const mA = [-27.0, 1.4, -15.6];
  const mB = [-55.6, -0.5, -31.8];
  {
    const { flatLen, ry, right, slope } = bridgeBasis(mA, mB);
    const mid = v3.lerp(mA, mB, 0.5);
    // Graceful narrow arch deck
    mb.box(mid[0], mid[1] + 1.2, mid[2], 3.4, 0.65, flatLen + 1.6, whiteStone, MAT.STONE, { ry, rx: slope });
    // Single wide parabolic masonry arch with carved voussoirs!
    const archSteps = 18;
    const archPts = [];
    for (let i = 0; i <= archSteps; i++) {
      const t = i / archSteps;
      const ax = lerp(mA[0], mB[0], t);
      const az = lerp(mA[2], mB[2], t);
      const ay = lerp(mA[1], mB[1], t) - 6.8 + Math.sin(t * Math.PI) * 7.6;
      archPts.push([ax, ay, az]);
      if (i < archSteps) {
        const t1 = (i + 1) / archSteps;
        const nX = lerp(mA[0], mB[0], t1), nZ = lerp(mA[2], mB[2], t1);
        const nY = lerp(mA[1], mB[1], t1) - 6.8 + Math.sin(t1 * Math.PI) * 7.6;
        const blockC = i % 2 === 0 ? whiteStone : cream;
        const bm = [(ax + nX) * 0.5, (ay + nY) * 0.5, (az + nZ) * 0.5];
        const bAng = Math.atan2(-(nY - ay), Math.hypot(nX - ax, nZ - az));
        mb.box(bm[0], bm[1], bm[2], 3.1, 1.35, Math.hypot(nX - ax, nY - ay, nZ - az) + 0.12, blockC, MAT.STONE, { ry, rx: bAng });
        // Spandrel wall infill connecting arch to roadway deck
        const deckY = lerp(mA[1], mB[1], (t + t1) * 0.5) + 1.1;
        const fillH = Math.max(0.2, deckY - bm[1] - 0.5);
        mb.boxBase(bm[0], bm[1] + 0.4, bm[2], 2.7, fillH, flatLen / archSteps + 0.15, cream, MAT.STONE, { ry });
      }
    }
    // Low stone parapets
    for (const sgn of [-1, 1]) {
      mb.box(mid[0] + right[0] * sgn * 1.52, mid[1] + 1.9, mid[2] + right[2] * sgn * 1.52, 0.34, 0.92, flatLen + 1.2, whiteStone, MAT.STONE, { ry, rx: slope });
    }
    void archPts;
  }

  // =========================================================================
  // 4. 石拱渡槽 (Stone Arch Aqueduct -> Waterwheel Island, 12 o'clock)
  // =========================================================================
  const aqA = [0, 21.8, -64.0]; // Waterwheel cistern outlet
  const aqB = [0, 18.8, -24.5]; // Cathedral rear reservoir inlet!
  {
    const { flatLen, ry, slope } = bridgeBasis(aqA, aqB);
    const spans = 5;
    const spLen = flatLen / spans;
    const mid = v3.lerp(aqA, aqB, 0.5);
    // Side stone trough walls enclosing flowing animated water channel
    mb.box(mid[0], mid[1] - 0.45, mid[2], 3.6, 0.72, flatLen + 1.6, whiteStone, MAT.STONE, { ry, rx: slope });
    mb.box(mid[0] - 1.52, mid[1] + 0.35, mid[2], 0.56, 1.1, flatLen + 1.4, cream, MAT.STONE, { ry, rx: slope });
    mb.box(mid[0] + 1.52, mid[1] + 0.35, mid[2], 0.56, 1.1, flatLen + 1.4, cream, MAT.STONE, { ry, rx: slope });
    for (let i = 0; i <= spans; i++) {
      const t = i / spans;
      const px = lerp(aqA[0], aqB[0], t), py = lerp(aqA[1], aqB[1], t), pz = lerp(aqA[2], aqB[2], t);
      if (i > 0 && i < spans) {
        mb.boxBase(px, py - 9.8, pz, 3.8, 9.5, 1.35, whiteStone, MAT.STONE, { ry });
        mb.frustum(px, py - 14.5, pz, 0.22, 1.5, 4.8, 6, [0.65, 0.62, 0.56], MAT.ROCK);
        // Side maintenance inspection platforms (§9.1)
        if (i === 1 || i === 3) {
          const sx = i === 1 ? -2.9 : 2.9;
          mb.boxBase(px + sx, py - 0.5, pz, 2.4, 0.35, 2.4, wood, MAT.WOOD);
          mb.boxBase(px + sx * 1.32, py - 0.15, pz, 0.18, 1.0, 2.4, wood, MAT.WOOD);
        }
      }
      if (i < spans) {
        const tm = (i + 0.5) / spans;
        const my = lerp(aqA[1], aqB[1], tm), mz = lerp(aqA[2], aqB[2], tm);
        mb.arch(px, my - 4.0, mz, spLen * 0.42, 0.72, 3.3, 12, cream, MAT.STONE, { ry: ry + Math.PI * 0.5, voussoirs: true });
      }
    }
  }

  // =========================================================================
  // 5. 断开的旧石桥 (Collapsed Ancient Stone Bridge -> Ruins Island, 4 o'clock)
  // =========================================================================
  const rA = [27.5, 0.4, 14.8];
  const rB = [56.2, -3.0, 29.8];
  {
    const { ry, right } = bridgeBasis(rA, rB);
    // Intact ancient stub from Main Island (0..0.34)
    const stubAEnd = v3.lerp(rA, rB, 0.34);
    const midA = v3.lerp(rA, stubAEnd, 0.5);
    const lenA = v3.dist(rA, stubAEnd);
    mb.box(midA[0], midA[1] - 0.45, midA[2], 3.8, 1.1, lenA, ruinsStone, MAT.STONE, { ry });
    mb.arch(midA[0], midA[1] - 4.2, midA[2], lenA * 0.36, 0.85, 3.5, 10, ruinsStone, MAT.STONE, { ry: ry + Math.PI * 0.5 });

    // Intact ancient stub from Ruins Island (0.64..1.0)
    const stubBStart = v3.lerp(rA, rB, 0.64);
    const midB = v3.lerp(stubBStart, rB, 0.5);
    const lenB = v3.dist(stubBStart, rB);
    mb.box(midB[0], midB[1] - 0.45, midB[2], 3.8, 1.1, lenB, ruinsStone, MAT.STONE, { ry });
    mb.arch(midB[0], midB[1] - 4.2, midB[2], lenB * 0.36, 0.85, 3.5, 10, ruinsStone, MAT.STONE, { ry: ry + Math.PI * 0.5 });

    // Temporary timber plank bridge + sagging hemp ropes across collapsed mid-gap!
    const planks = 9;
    for (let i = 0; i < planks; i++) {
      const t = (i + 0.5) / planks;
      const p = v3.lerp(stubAEnd, stubBStart, t);
      const sag = Math.sin(t * Math.PI) * 0.85;
      mb.box(p[0], p[1] - sag, p[2], 2.1, 0.22, 0.82, wood, MAT.WOOD, { ry: ry + (rng() - 0.5) * 0.14, rz: (rng() - 0.5) * 0.06 });
    }
    for (const sgn of [-1, 1]) {
      const rpPts = [];
      for (let i = 0; i <= 8; i++) {
        const t = i / 8;
        const p = v3.lerp(stubAEnd, stubBStart, t);
        rpPts.push([p[0] + right[0] * sgn * 1.12, p[1] + 1.0 - Math.sin(t * Math.PI) * 1.15, p[2] + right[2] * sgn * 1.12]);
      }
      mb.tube(rpPts, 0.065, 4, rope, MAT.WOOD);
    }
    // Dangling fallen stone masonry chunks beneath gap!
    const gapMid = v3.lerp(stubAEnd, stubBStart, 0.5);
    mb.box(gapMid[0] + 0.8, gapMid[1] - 4.2, gapMid[2] - 0.4, 2.2, 1.5, 1.8, ruinsStone, MAT.STONE, { rx: 0.42, rz: -0.35 });
    mb.box(gapMid[0] - 1.4, gapMid[1] - 6.8, gapMid[2] + 0.8, 1.6, 1.2, 1.5, ruinsStone, MAT.STONE, { rx: -0.5, rz: 0.4 });
    mb.tube([[stubAEnd[0], stubAEnd[1] - 0.8, stubAEnd[2]], [gapMid[0] + 0.8, gapMid[1] - 4.0, gapMid[2] - 0.4]], 0.055, 4, [0.24, 0.42, 0.22], MAT.FOLIAGE);
  }

  // =========================================================================
  // 6. Outer Ring Road (Unified White-Stone Arched Viaduct + Gatehouses!)
  // =========================================================================
  const sats = WORLD.satellites;
  const fp = WORLD.frontPier;
  // Build front waypoint mini floating rock pier (keeps front 5->8 arch clear of Guardian Statue!)
  mb.rockCone(fp.pos[0], fp.pos[1], fp.pos[2], fp.radius, fp.radius * 0.9, fp.depth, 14, 7, 401, {
    flatTop: true,
    grassCol: [0.42, 0.56, 0.30],
    rockCol: [0.49, 0.44, 0.40],
    mossCol: [0.33, 0.46, 0.26],
  });
  mb.frustum(fp.pos[0], fp.pos[1], fp.pos[2], 4.4, 4.4, 0.45, 16, cream, MAT.STONE);
  addGatehouse(mb, [fp.pos[0], fp.pos[1] + 0.4, fp.pos[2]], Math.PI * 0.48, whiteStone, copper, gold);

  // Outer perimeter anchors for clean entry/exit gatehouses on each satellite
  const edgePt = (sat, targetPos) => {
    const dir = v3.norm([targetPos[0] - sat.pos[0], 0, targetPos[2] - sat.pos[2]]);
    return [sat.pos[0] + dir[0] * (sat.radius - 1.2), sat.pos[1] + 0.3, sat.pos[2] + dir[2] * (sat.radius - 1.2)];
  };

  const pairs = [
    [sats.airship, sats.monastery, false, true],
    [sats.monastery, sats.waterwheel, false, false],
    [sats.waterwheel, sats.belltower, false, false],
    [sats.belltower, sats.ruins, false, true],
    [sats.ruins, sats.lighthouse, true, false],   // Ruins exit weathered section!
    [sats.lighthouse, fp, false, false],
    [fp, sats.airship, false, true],
  ];
  for (const [A, B, isRuined, balcony] of pairs) {
    const pA = A.radius ? edgePt(A, B.pos) : [A.pos[0], A.pos[1] + 0.3, A.pos[2]];
    const pB = B.radius ? edgePt(B, A.pos) : [B.pos[0], B.pos[1] + 0.3, B.pos[2]];
    const { ry } = bridgeBasis(pA, pB);
    addRingSpan(mb, pA, pB, {
      ruined: isRuined,
      rng,
      stone: isRuined ? ruinsStone : whiteStone,
      cream,
      includeLamps: !isRuined,
      includeBalcony: balcony,
    });
    if (A.id) addGatehouse(mb, pA, ry, isRuined ? ruinsStone : whiteStone, copper, gold);
    if (B.id) addGatehouse(mb, pB, ry, isRuined ? ruinsStone : whiteStone, copper, gold);
  }

  // Note: Lighthouse Island intentionally has NO direct bridge back to Main Island (§2.3)!

  return {
    staticMesh: mb.build(),
    aqueductWater: { start: aqA, end: aqB },
  };
}
