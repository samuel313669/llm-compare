import * as THREE from 'three';
import { WORLD, RIM_WATERFALLS } from './constants.js';
import { GeometryCollector, addLampPost } from '../utils/geometry.js';
import { lerp } from '../utils/math.js';

export function createCityWall(scene, materials, flagAnchors) {
  const group = new THREE.Group();
  group.name = 'cityWall';

  const col = new GeometryCollector();
  const R = WORLD.WALL_RADIUS;
  const H = WORLD.WALL_HEIGHT;
  const segments = 72;

  const wfAngles = RIM_WATERFALLS.map((w) => Math.atan2(w.x, w.z));

  const angleDiff = (a, b) => {
    let d = Math.abs(a - b) % (Math.PI * 2);
    return d > Math.PI ? Math.PI * 2 - d : d;
  };

  // 1. Curtain Wall Ring, Patrol Walkway (巡道), Battlements (雉堞), and Exterior Buttresses (扶壁)
  for (let i = 0; i < segments; i++) {
    const a0 = (i / segments) * Math.PI * 2 - Math.PI;
    const a1 = ((i + 1) / segments) * Math.PI * 2 - Math.PI;
    const am = (a0 + a1) * 0.5;

    // Leave clear portal opening at Main City Gate (am near 0, i.e., +Z front)
    if (Math.abs(am) < 0.085) continue;

    // Check if segment crosses a rim waterfall spillway -> build arched water-gate culvert!
    const isSpillway = wfAngles.some((wa) => angleDiff(am, wa) < 0.055);

    const p0 = new THREE.Vector3(Math.sin(a0) * R, 0, Math.cos(a0) * R);
    const p1 = new THREE.Vector3(Math.sin(a1) * R, 0, Math.cos(a1) * R);
    const segLen = p0.distanceTo(p1) + 0.35;
    const mx = Math.sin(am) * R;
    const mz = Math.cos(am) * R;

    if (isSpillway) {
      // Upper wall lintel above water culvert opening
      col.addBox('whiteStone', mx, H * 0.72, mz, segLen, H * 0.56, 4.3, 0, am, 0);
      col.addBox('creamStone', mx, H + 0.25, mz, segLen, 0.5, 4.6, 0, am, 0);
    } else {
      // Full solid curtain wall + patrol walkway slab
      col.addBox('whiteStone', mx, H * 0.5, mz, segLen, H, 4.2, 0, am, 0);
      col.addBox('creamStone', mx, H + 0.22, mz, segLen, 0.45, 4.6, 0, am, 0);

      // Exterior stone buttress (墙身扶壁)
      const bx = Math.sin(am) * (R + 2.35);
      const bz = Math.cos(am) * (R + 2.35);
      col.addBox('creamStone', bx, H * 0.42, bz, 1.5, H * 0.84, 1.6, -0.1, am, 0);
    }

    // Outer crenellated merlons (雉堞) & low inner parapet along patrol walk
    const ox = Math.sin(am) * (R + 1.9);
    const oz = Math.cos(am) * (R + 1.9);
    col.addBox('whiteStone', ox, H + 0.8, oz, segLen, 0.75, 0.65, 0, am, 0);
    for (const mOff of [-0.26, 0.26]) {
      const ma = lerp(a0, a1, 0.5 + mOff);
      col.addBox(
        'whiteStone',
        Math.sin(ma) * (R + 1.9),
        H + 1.55,
        Math.cos(ma) * (R + 1.9),
        segLen * 0.34,
        0.85,
        0.68,
        0,
        ma,
        0
      );
    }
    const ix = Math.sin(am) * (R - 1.95);
    const iz = Math.cos(am) * (R - 1.95);
    col.addBox('creamStone', ix, H + 0.72, iz, segLen, 0.65, 0.45, 0, am, 0);
  }

  // 2. Fourteen Perimeter Round Towers with Copper-Green Conical Roofs & Flags (圆塔 + 铜绿圆锥顶 + 旗帜)
  const towerCount = 14;
  for (let t = 0; t < towerCount; t++) {
    // Offset by half step so t=0 & t=13 flank the front without blocking Main Gate at ang=0
    const ang = ((t + 0.5) / towerCount) * Math.PI * 2 - Math.PI;
    if (Math.abs(ang) < 0.16) continue;
    const tx = Math.sin(ang) * (R + 0.9);
    const tz = Math.cos(ang) * (R + 0.9);
    const th = 17.5;
    const tr = 4.3;

    col.addCylinder('whiteStone', tx, th * 0.5 - 0.5, tz, tr * 0.94, tr * 1.06, th + 1.0, 16);
    // Corbelled stone collar & belfry/watch slits
    col.addCylinder('creamStone', tx, th + 0.35, tz, tr * 1.12, tr * 0.98, 1.3, 16);
    for (let w = 0; w < 4; w++) {
      const wa = ang + (w - 1.5) * 0.65;
      col.addBox(
        'darkOpening',
        tx + Math.sin(wa) * (tr * 0.97),
        th - 2.1,
        tz + Math.cos(wa) * (tr * 0.97),
        0.75,
        1.8,
        0.4,
        0,
        wa,
        0
      );
    }
    // Conical copper-green roof + golden finial pole
    const roofH = 6.8;
    col.addCone('copperRoof', tx, th + 1.0 + roofH * 0.5, tz, tr * 1.24, roofH, 16);
    col.addCylinder('goldTrim', tx, th + 1.0 + roofH + 1.4, tz, 0.08, 0.12, 3.0, 6);

    flagAnchors.push({
      x: tx,
      y: th + 1.0 + roofH + 2.2,
      z: tz,
      width: 3.1,
      height: 1.3,
      color: t % 2 === 0 ? 0xc84638 : 0x2f6ba8,
    });
  }

  // 3. Main City Gate at Front (+Z, 6 o'clock): Deep Archway, Relief Frieze, Twin Gate Towers & Exterior Forecourt Stairs
  {
    const gz = R;
    // Twin Flanking Gate Towers (两侧门塔)
    for (const side of [-1, 1]) {
      const gx = side * 9.2;
      const gth = 21.5;
      const gtr = 5.1;
      col.addCylinder('whiteStone', gx, gth * 0.5 - 1.0, gz + 2.0, gtr * 0.95, gtr * 1.08, gth + 2.0, 18);
      col.addCylinder('creamStone', gx, gth + 0.5, gz + 2.0, gtr * 1.14, gtr, 1.5, 18);
      col.addCone('copperRoof', gx, gth + 1.25 + 4.4, gz + 2.0, gtr * 1.26, 8.8, 18);
      col.addCylinder('goldTrim', gx, gth + 10.0 + 1.8, gz + 2.0, 0.1, 0.15, 3.8, 8);
      addLampPost(col, side * 5.4, 1.2, gz + 5.2, 1.05);

      flagAnchors.push({
        x: gx,
        y: gth + 12.8,
        z: gz + 2.0,
        width: 3.8,
        height: 1.55,
        color: 0xdba038,
      });
    }

    // Gatehouse central bridge & deep barrel-vaulted portal (深拱门洞: clear width 7.8m, arch crown Y=10.2m)
    col.addBox('whiteStone', -5.4, 5.5, gz + 1.2, 3.0, 11.0, 7.6);
    col.addBox('whiteStone', 5.4, 5.5, gz + 1.2, 3.0, 11.0, 7.6);
    // Upper gatehouse superstructure above arch (Y = 10.6..16.8)
    col.addBox('whiteStone', 0, 13.7, gz + 1.2, 13.8, 6.2, 7.4);
    col.addBox('creamStone', 0, 17.1, gz + 1.2, 14.6, 0.8, 8.0);
    // Gatehouse crenellations
    for (let m = -2; m <= 2; m++) {
      col.addBox('whiteStone', m * 2.7, 18.0, gz + 4.6, 1.6, 1.1, 0.7);
    }

    // Deep arch barrel voussoirs
    const archR = 3.9;
    for (let v = 0; v < 9; v++) {
      const va = Math.PI * ((v + 0.5) / 9);
      col.addBox(
        'creamStone',
        -Math.cos(va) * (archR + 0.45),
        6.4 + Math.sin(va) * (archR + 0.45),
        gz + 1.2,
        1.4,
        1.2,
        7.8,
        0,
        0,
        va - Math.PI * 0.5
      );
    }

    // Carved Relief Lintel Frieze above archway (门楣有浮雕)
    col.addBox('creamStone', 0, 12.8, gz + 5.05, 10.6, 2.5, 0.55);
    col.addBox('goldTrim', 0, 12.8, gz + 5.38, 1.6, 1.6, 0.25, 0, 0, Math.PI * 0.25);
    for (const side of [-1, 1]) {
      // Sculpted relief wings & pilasters
      col.addBox('whiteStone', side * 2.4, 12.9, gz + 5.35, 2.2, 0.55, 0.28, 0, 0, side * 0.16);
      col.addBox('whiteStone', side * 2.7, 12.3, gz + 5.35, 1.8, 0.45, 0.25, 0, 0, side * 0.08);
      col.addCylinder('goldTrim', side * 4.5, 12.8, gz + 5.35, 0.25, 0.25, 2.1, 8);
    }

    // Exterior Stone Staircase leading out to Cantilevered Forecourt Platform (门前一段石阶通向城外的平台)
    const steps = 9;
    for (let s = 0; s < steps; s++) {
      const t = s / (steps - 1);
      const sy = lerp(0.9, -1.8, t);
      const sz = lerp(gz + 3.2, gz + 9.4, t);
      col.addBox('whiteStone', 0, sy - 0.4, sz, 8.6, 0.8, 1.1);
    }
    // Side stair parapets
    for (const side of [-1, 1]) {
      col.addBoxBetween(
        'creamStone',
        new THREE.Vector3(side * 4.5, 1.6, gz + 3.2),
        new THREE.Vector3(side * 4.5, -1.0, gz + 9.6),
        0.55,
        1.15
      );
    }
    // Cantilevered semicircular forecourt platform outside the gate + stone corbel brackets underneath
    const platZ = gz + 13.0;
    const platY = -2.2;
    col.addCylinder('whiteStone', 0, platY, platZ, 7.8, 6.2, 1.4, 16);
    col.addCylinder('creamStone', 0, platY - 1.8, platZ - 1.0, 5.4, 2.0, 2.4, 12);
    // Forecourt balustrade segments & twin welcome beacons
    for (let b = -4; b <= 4; b++) {
      const ba = (b / 4) * 1.25;
      const bx = Math.sin(ba) * 7.3;
      const bz = platZ + Math.cos(ba) * 7.3 * 0.65;
      col.addBox('creamStone', bx, platY + 1.15, bz, 1.5, 0.95, 0.4, 0, ba, 0);
    }
    addLampPost(col, -5.8, platY + 0.7, platZ + 1.2, 0.95);
    addLampPost(col, 5.8, platY + 0.7, platZ + 1.2, 0.95);
  }

  // 4. Two Cantilevered Circular Viewing Platforms with Stone Corbel Brackets, Railings & Benches (悬挑圆形观景平台)
  for (const belvAng of [-0.46, 0.46]) {
    const rad = R + 6.4;
    const bx = Math.sin(belvAng) * rad;
    const bz = Math.cos(belvAng) * rad;
    const by = H - 0.6;
    const pr = 5.4;

    // Platform deck
    col.addCylinder('whiteStone', bx, by, bz, pr, pr * 0.92, 1.1, 18);
    // Connecting neck back to curtain wall patrol walk
    col.addBox(
      'whiteStone',
      Math.sin(belvAng) * (R + 3.2),
      by,
      Math.cos(belvAng) * (R + 3.2),
      5.2,
      1.1,
      4.4,
      0,
      belvAng,
      0
    );

    // Carved radial stone corbel brackets beneath platform (由石托架托住)
    for (let k = -2; k <= 2; k++) {
      const ka = belvAng + k * 0.34;
      const pTop = new THREE.Vector3(bx + Math.sin(ka) * (pr * 0.82), by - 0.5, bz + Math.cos(ka) * (pr * 0.82));
      const pWall = new THREE.Vector3(Math.sin(belvAng) * (R + 1.2), by - 5.8, Math.cos(belvAng) * (R + 1.2));
      col.addBoxBetween('creamStone', pWall, pTop, 0.75, 1.05);
    }

    // Curved balustrade around outer arc
    for (let s = -4; s <= 4; s++) {
      const sa = belvAng + (s / 4) * 1.65;
      col.addBox(
        'creamStone',
        bx + Math.sin(sa) * (pr - 0.35),
        by + 1.05,
        bz + Math.cos(sa) * (pr - 0.35),
        1.7,
        0.95,
        0.36,
        0,
        sa,
        0
      );
    }

    // Two stone & wood benches on the viewing platform (台上有栏杆和长椅)
    for (const side of [-1, 1]) {
      const benchX = bx + Math.cos(belvAng) * side * 2.2;
      const benchZ = bz - Math.sin(belvAng) * side * 2.2;
      col.addBox('oldWood', benchX, by + 0.92, benchZ, 0.7, 0.14, 2.2, 0, belvAng + Math.PI * 0.5, 0);
      col.addBox('whiteStone', benchX, by + 0.7, benchZ, 0.55, 0.4, 1.9, 0, belvAng + Math.PI * 0.5, 0);
    }
    addLampPost(col, bx + Math.sin(belvAng) * 3.8, by + 0.55, bz + Math.cos(belvAng) * 3.8, 0.82);
  }

  // 5. Interior Wall Access Stairs & Horse Ramps (城墙内侧有登城的石阶和马道)
  const rampAngles = [-0.24, 0.24, -1.65, 1.65, 2.65, -2.65];
  rampAngles.forEach((ra, idx) => {
    const isHorseRamp = idx < 2; // Wide sloped cavalry ramps near Main City Gate, stone stairs elsewhere
    const rInner = R - 3.4;
    const spanAng = isHorseRamp ? 0.22 : 0.16;
    const steps = isHorseRamp ? 12 : 18;
    for (let s = 0; s < steps; s++) {
      const u0 = s / steps;
      const u1 = (s + 1) / steps;
      const a0 = ra + u0 * spanAng;
      const a1 = ra + u1 * spanAng;
      const y0 = lerp(1.8, H + 0.1, u0);
      const y1 = lerp(1.8, H + 0.1, u1);
      if (isHorseRamp) {
        const p0 = new THREE.Vector3(Math.sin(a0) * rInner, y0 * 0.5, Math.cos(a0) * rInner);
        const p1 = new THREE.Vector3(Math.sin(a1) * rInner, y1 * 0.5, Math.cos(a1) * rInner);
        col.addBoxBetween('creamStone', new THREE.Vector3(p0.x, y0 - 0.3, p0.z), new THREE.Vector3(p1.x, y1 - 0.3, p1.z), 3.1, 0.7);
        // Solid masonry ramp wedge underneath
        const am = (a0 + a1) * 0.5;
        const ym = (y0 + y1) * 0.5;
        col.addBox('whiteStone', Math.sin(am) * rInner, ym * 0.5, Math.cos(am) * rInner, 2.6, ym, 3.0, 0, am, 0);
      } else {
        const am = (a0 + a1) * 0.5;
        const ym = (y0 + y1) * 0.5;
        col.addBox('whiteStone', Math.sin(am) * rInner, ym * 0.5, Math.cos(am) * rInner, 2.1, ym, 1.8, 0, am, 0);
      }
    }
  });

  group.add(col.buildGroup(materials));
  scene.add(group);
  return { group };
}
