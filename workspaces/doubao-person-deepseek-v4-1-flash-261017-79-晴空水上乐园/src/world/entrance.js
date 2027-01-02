import { PAL } from '../core/voxel.js';
import {
  addSignPlane, makeWideSignTexture, makeRooftopSignTexture, makeCircularLogoTexture,
  makeMapTexture, makeSignTexture,
} from './signs.js';
import { addPalm, addBench, addFlowerBed, addPlanter, addTrashBin, addLamp, addFenceLine } from './props.js';

function addServiceBuilding(V, scene, cx, cz, accent, roofTex, isWest, colliders) {
  const w = 13, d = 10.5;
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const z0 = cz - d / 2, z1 = cz + d / 2;

  // plinth + main two-storey white body
  V.box(x0 - 0.5, 0.12, z0 - 0.5, x1 + 0.5, 0.55, z1 + 0.5, PAL.skyPale, 'gloss');
  V.box(x0, 0.55, z0, x1, 7.2, z1, PAL.white, 'matte');
  // soft accent band between floors
  V.box(x0 - 0.05, 3.72, z0 - 0.05, x1 + 0.05, 4.08, z1 + 0.1, accent, 'matte');

  // ground-floor glass shopfront on the plaza-facing +z side
  V.box(x0 + 0.8, 1.15, z1, x1 - 0.8, 3.55, z1 + 0.16, PAL.glassBlue, 'glass', { noBottom: true });
  V.box(x0 + 0.8, 1.15, z1 + 0.05, x1 - 0.8, 1.38, z1 + 0.32, PAL.white, 'matte');
  for (let x = x0 + 0.8; x <= x1 - 0.7; x += 2.35) {
    V.box(x - 0.16, 1.1, z1, x + 0.16, 3.65, z1 + 0.34, PAL.white, 'matte');
  }
  // door
  const doorX = isWest ? cx + 2.2 : cx - 2.2;
  V.box(doorX - 1.15, 0.55, z1, doorX + 1.15, 3.15, z1 + 0.36, PAL.skyMid, 'glass', { noBottom: true });
  V.box(doorX - 1.3, 3.15, z1, doorX + 1.3, 3.45, z1 + 0.5, PAL.white, 'matte');
  V.box(doorX - 0.93, 0.55, z1 + 0.36, doorX - 0.78, 3.05, z1 + 0.44, PAL.white, 'metal');
  V.box(doorX + 0.78, 0.55, z1 + 0.36, doorX + 0.93, 3.05, z1 + 0.44, PAL.white, 'metal');

  // first-floor windows and sunshade louvers
  V.box(x0 + 0.8, 4.35, z1, x1 - 0.8, 6.35, z1 + 0.16, PAL.glassDark, 'glass', { noBottom: true });
  for (let x = x0 + 0.8; x <= x1 - 0.7; x += 2.35) {
    V.box(x - 0.14, 4.3, z1, x + 0.14, 6.4, z1 + 0.32, PAL.white, 'matte');
  }
  for (let k = 0; k < 5; k++) {
    const y = 4.45 + k * 0.38;
    V.box(x0 - 0.4, y, z1 + 0.32, x1 + 0.4, y + 0.16, z1 + 0.95, k % 2 === 0 ? PAL.woodLight : PAL.white, 'matte');
  }
  // side windows
  V.box(isWest ? x0 - 0.15 : x1, 1.25, z0 + 1.2, isWest ? x0 : x1 + 0.15, 3.4, z1 - 1.2, PAL.glassBlue, 'glass');
  V.box(isWest ? x0 - 0.15 : x1, 4.5, z0 + 1.4, isWest ? x0 : x1 + 0.15, 6.2, z1 - 1.4, PAL.glassBlue, 'glass');
  // rear wall vent + service door
  V.box(cx - 1.0, 0.55, z0 - 0.05, cx + 1.0, 2.83, z0, PAL.skyPale, 'matte');
  // entrance awning with alternating stripes
  for (let i = 0; i < 8; i++) {
    const ax0 = x0 + 0.1 + i * ((w - 0.2) / 8);
    const ax1 = ax0 + (w - 0.2) / 8;
    V.box(ax0, 3.5, z1 + 0.36, ax1, 3.72, z1 + 1.75, i % 2 === 0 ? accent : PAL.white, 'matte');
  }
  V.box(x0 + 0.2, 3.28, z1 + 1.63, x1 - 0.2, 3.5, z1 + 1.78, PAL.white, 'matte');

  // roof slab and coloured fascia
  V.box(x0 - 0.8, 7.2, z0 - 0.8, x1 + 0.8, 7.65, z1 + 0.8, PAL.white, 'matte');
  V.box(x0 - 1.0, 7.65, z0 - 1.0, x1 + 1.0, 8.05, z1 + 1.0, accent, 'matte');
  V.box(x0 - 0.3, 8.05, z0 - 0.3, x1 + 0.3, 8.28, z1 + 0.3, PAL.white, 'matte');

  // rooftop big sign mounted on an edge truss
  V.box(cx - 6.2, 8.25, z1 - 0.1, cx - 5.6, 11.2, z1 + 0.35, PAL.white, 'metal');
  V.box(cx + 5.6, 8.25, z1 - 0.1, cx + 6.2, 11.2, z1 + 0.35, PAL.white, 'metal');
  V.box(cx - 6.35, 8.2, z1 - 0.08, cx + 6.35, 11.35, z1 + 0.12, PAL.white, 'matte');
  V.box(cx - 6.55, 11.1, z1 - 0.15, cx + 6.55, 11.5, z1 + 0.25, accent, 'matte');
  addSignPlane(scene, roofTex, { x: cx, y: 9.8, z: z1 + 0.24, w: 11.8, h: 2.95 });

  // roof props: AC unit + water tank + little palms/planter
  V.box(x0 + 1.0, 8.28, z0 + 1.0, x0 + 3.0, 9.3, z0 + 3.0, PAL.chrome, 'metal');
  V.box(x0 + 1.25, 9.3, z0 + 1.25, x0 + 2.75, 9.42, z0 + 2.75, PAL.ink, 'matte');
  V.cylY(x1 - 2.4, z0 + 2.0, 1.05, 8.28, 10.2, PAL.skyPale, 'gloss', { step: 0.5 });
  V.cylY(x1 - 2.4, z0 + 2.0, 1.15, 10.2, 10.55, PAL.sky, 'gloss', { step: 0.5 });

  // steps and two planters framing the entrance
  V.box(x0 + 0.3, 0.12, z1 + 0.5, x1 - 0.3, 0.38, z1 + 2.0, PAL.warmWhite, 'gloss');
  V.box(x0 + 1.0, 0.38, z1 + 1.3, x1 - 1.0, 0.55, z1 + 2.2, PAL.white, 'gloss');
  addPlanter(V, cx - 4.9, z1 + 2.0, 1.2, 0.12, PAL.white);
  addPlanter(V, cx + 4.9, z1 + 2.0, 1.2, 0.12, PAL.white);

  colliders.push({ x0: x0 - 1, x1: x1 + 1, y0: 0, y1: 11.8, z0: z0 - 1, z1: z1 + 2.2 });
}

export function buildEntrance(V, scene, colliders) {
  const accentSky = '#2ec4ff';
  const accentPink = '#ff93b8';

  // -------------------------------------------------------------------------
  // 1. Grand entrance portal across the plaza front (z = 111)
  // -------------------------------------------------------------------------
  const gz = 111;
  for (const sx of [-1, 1]) {
    const px = sx * 14.6;
    // pillar base and white shaft
    V.box(px - 1.75, 0.12, gz - 1.75, px + 1.75, 1.35, gz + 1.75, PAL.white, 'gloss');
    V.box(px - 1.45, 1.35, gz - 1.45, px + 1.45, 7.7, gz + 1.45, PAL.white, 'matte');
    V.box(px - 1.55, 7.7, gz - 1.55, px + 1.55, 8.25, gz + 1.55, PAL.sky, 'gloss');
    V.box(px - 1.35, 8.25, gz - 1.35, px + 1.35, 10.3, gz + 1.35, PAL.white, 'matte');
    // sky blue trim and glass slit
    V.box(px - 1.65, 1.35, gz - 1.65, px + 1.65, 1.62, gz + 1.65, PAL.sky, 'gloss');
    V.box(px - 0.5, 2.2, gz + 1.42, px + 0.5, 6.85, gz + 1.53, PAL.glassBlue, 'glass');
    V.box(px - 0.68, 2.0, gz + 1.4, px + 0.68, 2.2, gz + 1.58, PAL.skyPale, 'matte');
    V.box(px - 0.68, 6.85, gz + 1.4, px + 0.68, 7.05, gz + 1.58, PAL.skyPale, 'matte');
    // crown
    V.box(px - 1.9, 10.3, gz - 1.9, px + 1.9, 10.85, gz + 1.9, PAL.sky, 'gloss');
    V.box(px - 1.35, 10.85, gz - 1.35, px + 1.35, 11.35, gz + 1.35, PAL.white, 'matte');
    V.box(px - 0.65, 11.35, gz - 0.65, px + 0.65, 11.8, gz + 0.65, PAL.lemon, 'gloss');
    // wall lamps
    V.box(px - 0.22, 5.0, gz + 1.45, px + 0.22, 5.75, gz + 1.68, 0xfff3bd, 'emissive');
    // flag pole
    V.box(px - 0.1, 11.8, gz - 0.1, px + 0.1, 15.0, gz + 0.1, PAL.white, 'metal');
    V.box(px + 0.1, 14.2, gz - 0.08, px + 2.1, 14.95, gz + 0.08, sx > 0 ? PAL.coral : PAL.lemon, 'matte', { flat: true });
  }

  // crossbeam and roof
  V.box(-15.2, 8.95, gz - 0.9, 15.2, 10.95, gz + 0.9, PAL.white, 'matte');
  V.box(-15.2, 8.55, gz - 0.75, 15.2, 8.95, gz + 0.75, PAL.sky, 'gloss');
  V.box(-14.2, 9.15, gz + 0.9, 14.2, 9.4, gz + 1.0, PAL.lemon, 'gloss', { flat: true });
  V.box(-18.2, 10.95, gz - 1.65, 18.2, 11.65, gz + 1.65, PAL.sky, 'gloss');
  V.box(-17.0, 11.65, gz - 1.15, 17.0, 12.08, gz + 1.15, PAL.white, 'matte');
  V.box(-13.6, 12.08, gz - 0.65, 13.6, 12.38, gz + 0.65, PAL.sky, 'gloss');
  // decorative roof wave crest
  for (let i = 0; i < 7; i++) {
    const x = -9 + i * 3;
    V.box(x - 0.7, 12.38, gz - 0.25, x + 0.7, 12.42 + (i % 2 === 0 ? 0.55 : 0.3), gz + 0.25, PAL.white, 'matte');
  }

  // circular ring emblem at gate centre, front and back
  V.ringAxis(0, 10.05, gz + 1.2, 2.75, 0.65, PAL.white, 'gloss', 'z', 30);
  V.ringAxis(0, 10.05, gz + 1.55, 2.3, 0.34, PAL.sky, 'gloss', 'z', 26);
  V.ringAxis(0, 10.05, gz + 1.72, 1.65, 0.22, PAL.lemon, 'gloss', 'z', 22);
  const logoTexture = makeCircularLogoTexture();
  addSignPlane(scene, logoTexture, { x: 0, y: 10.05, z: gz + 1.94, w: 4.55, h: 4.55 });
  addSignPlane(scene, logoTexture, { x: 0, y: 10.05, z: gz - 1.12, w: 4.1, h: 4.1, rotY: Math.PI });

  // giant title board above the roof
  V.box(-9.2, 12.3, gz - 0.6, 9.2, 15.55, gz + 0.25, PAL.white, 'matte');
  V.box(-9.6, 15.45, gz - 0.7, 9.6, 15.85, gz + 0.4, PAL.sky, 'gloss');
  V.box(-9.6, 12.1, gz - 0.7, 9.6, 12.35, gz + 0.4, PAL.lemon, 'gloss');
  V.box(-6.5, 12.0, gz - 0.35, -5.9, 12.35, gz + 0.35, PAL.white, 'metal');
  V.box(5.9, 12.0, gz - 0.35, 6.5, 12.35, gz + 0.35, PAL.white, 'metal');
  const gateTitle = makeWideSignTexture('晴空水上乐园');
  addSignPlane(scene, gateTitle, { x: 0, y: 13.95, z: gz + 0.36, w: 17.6, h: 3.15 });
  addSignPlane(scene, gateTitle, { x: 0, y: 13.95, z: gz - 0.72, w: 16.8, h: 3.0, rotY: Math.PI });

  // ticket booths
  const ticketTex = makeSignTexture({ title: '售票', subtitle: 'TICKETS', icon: 'ring', accent: accentSky, width: 512, height: 180 });
  for (const sx of [-1, 1]) {
    const bx = sx * 10.6;
    V.box(bx - 1.4, 0.12, gz - 1.0, bx + 1.4, 3.35, gz + 1.4, PAL.white, 'matte');
    V.box(bx - 1.6, 2.35, gz - 1.2, bx + 1.6, 2.55, gz + 1.8, PAL.sky, 'gloss');
    V.box(bx - 1.45, 2.55, gz - 1.05, bx + 1.45, 2.85, gz + 1.65, PAL.white, 'matte');
    V.box(bx - 1.5, 3.35, gz - 1.1, bx + 1.5, 3.75, gz + 1.5, sx < 0 ? PAL.lemon : PAL.sky, 'gloss');
    V.box(bx - 0.95, 1.15, gz + 1.4, bx + 0.95, 2.1, gz + 1.52, PAL.glassBlue, 'glass');
    V.box(bx - 1.0, 2.1, gz + 1.4, bx + 1.0, 2.2, gz + 1.65, PAL.white, 'matte');
    V.box(bx - 0.9, 0.75, gz + 1.4, bx + 0.9, 0.92, gz + 1.7, PAL.woodLight, 'matte');
    addSignPlane(scene, ticketTex, { x: bx, y: 4.35, z: gz + 1.65, w: 2.6, h: 0.92 });
    V.box(bx - 1.45, 3.75, gz + 1.45, bx + 1.45, 4.82, gz + 1.58, PAL.sky, 'matte');
    V.box(bx - 0.16, 1.36, gz - 1.05, bx + 0.16, 1.58, gz - 0.15, PAL.white, 'matte');
  }

  // turnstiles across the entrance
  const turnX = [-6.6, -3.3, 0, 3.3, 6.6];
  for (const x of turnX) {
    V.box(x - 0.34, 0.2, gz - 0.42, x + 0.34, 1.45, gz + 0.42, PAL.chrome, 'metal');
    V.box(x - 0.28, 1.45, gz - 0.36, x + 0.28, 1.68, gz + 0.36, PAL.sky, 'gloss');
    V.box(x - 0.12, 1.68, gz - 0.12, x + 0.12, 1.86, gz + 0.12, 0x7dffb2, 'emissive');
    // plus-shaped turnstile arms
    V.box(x - 0.95, 1.06, gz - 0.11, x + 0.95, 1.25, gz + 0.11, PAL.steel, 'metal');
    V.box(x - 0.11, 1.06, gz - 0.95, x + 0.11, 1.25, gz + 0.95, PAL.steel, 'metal');
    // lane dividers
    V.box(x - 1.55, 0.16, gz - 0.12, x - 1.42, 1.12, gz + 0.12, PAL.white, 'matte');
    V.box(x + 1.42, 0.16, gz - 0.12, x + 1.55, 1.12, gz + 0.12, PAL.white, 'matte');
  }
  // gate side walls with blue wave mosaic
  for (const sx of [-1, 1]) {
    const xa = sx * 16.5;
    const xb = sx * 39.0;
    const x0 = Math.min(xa, xb), x1 = Math.max(xa, xb);
    V.box(x0, 0.12, gz - 0.45, x1, 1.25, gz + 0.45, PAL.white, 'matte');
    V.box(x0, 1.25, gz - 0.55, x1, 1.55, gz + 0.55, PAL.sky, 'gloss');
    for (let x = x0 + 2; x < x1 - 1; x += 4.5) {
      V.box(x - 0.35, 0.2, gz - 0.5, x + 0.35, 1.25, gz + 0.5, PAL.white, 'matte');
      V.box(x - 0.5, 1.3, gz - 0.68, x + 0.5, 2.9, gz + 0.68, PAL.white, 'matte');
      V.box(x - 0.56, 2.9, gz - 0.74, x + 0.56, 3.2, gz + 0.74, PAL.sky, 'gloss');
      V.box(x - 0.14, 3.2, gz - 0.14, x + 0.14, 3.55, gz + 0.14, 0xfff2b2, 'emissive');
    }
  }
  colliders.push({ x0: -19, x1: 19, y0: 0, y1: 12, z0: gz - 2, z1: gz + 2 });

  // -------------------------------------------------------------------------
  // 2. Central plaza fountain (basin + pedestal; animated jets live in water.js)
  // -------------------------------------------------------------------------
  const fx = 0, fz = 98;
  V.ringY(fx, fz, 5.5, 4.35, 0.16, 0.86, PAL.white, 'gloss', { step: 0.5 });
  V.ringY(fx, fz, 5.72, 4.2, 0.86, 1.02, PAL.sky, 'gloss', { step: 0.5 });
  V.ringY(fx, fz, 5.42, 4.55, 1.02, 1.1, PAL.white, 'gloss', { step: 0.5 });
  V.cylY(fx, fz, 4.35, 0.16, 0.23, PAL.skyPale, 'gloss', { step: 0.5 });
  V.ringY(fx, fz, 4.3, 3.65, 0.23, 0.62, PAL.sky, 'gloss', { step: 0.5 });
  V.cylY(fx, fz, 1.35, 0.2, 1.35, PAL.white, 'gloss', { step: 0.45 });
  V.cylY(fx, fz, 1.0, 1.35, 1.95, PAL.skyPale, 'gloss', { step: 0.45 });
  V.ringY(fx, fz, 1.75, 1.1, 1.95, 2.2, PAL.white, 'gloss', { step: 0.45 });
  V.ringY(fx, fz, 1.68, 1.22, 2.2, 2.3, PAL.sky, 'gloss', { step: 0.45 });
  V.cylY(fx, fz, 0.55, 2.2, 2.95, PAL.white, 'gloss', { step: 0.4 });
  V.cylY(fx, fz, 0.36, 2.95, 3.38, PAL.lemon, 'gloss', { step: 0.3 });

  // benches around the fountain
  addBench(V, -8.8, 90.4, 'x');
  addBench(V, 8.8, 90.4, 'x');
  addBench(V, -19.2, 98.5, 'z');
  addBench(V, 19.2, 98.5, 'z');
  addBench(V, -8.0, 107.4, 'x');
  addBench(V, 8.0, 107.4, 'x');
  addTrashBin(V, -10.8, 91.3);
  addTrashBin(V, 10.8, 91.3);

  // flower beds and palms around the plaza
  addFlowerBed(V, -16.0, 89.3, 6.0, 2.6, 11, 0.16);
  addFlowerBed(V, 16.0, 89.3, 6.0, 2.6, 12, 0.16);
  addFlowerBed(V, -21.2, 105.0, 4.8, 3.0, 13, 0.16);
  addFlowerBed(V, 21.2, 104.8, 4.2, 2.6, 14, 0.16);
  const palmSpots = [
    [-22.0, 90.0, 8.4], [22.0, 90.0, 8.8], [-8.4, 86.2, 7.4], [8.4, 86.2, 7.8],
    [-24.0, 108.2, 8.0], [24.0, 108.2, 8.3], [-40.0, 93.0, 8.0], [40.0, 93.0, 8.6],
  ];
  palmSpots.forEach(([x, z, h], i) => addPalm(V, x, z, 0.14, h, 100 + i));
  for (const sx of [-1, 1]) {
    addLamp(V, sx * 12.8, 88.3, 0.14, 3.9);
    addLamp(V, sx * 7.6, 108.8, 0.14, 3.7);
  }

  // big park map board on the left-front corner of the plaza
  const mapTex = makeMapTexture();
  const mx = -22.8, mz = 92.6, my = 3.9, mrot = 0.24;
  V.box(mx - 2.9, 0.14, mz - 0.5, mx - 2.25, 3.0, mz + 0.25, PAL.white, 'metal');
  V.box(mx + 2.25, 0.14, mz - 0.5, mx + 2.9, 3.0, mz + 0.25, PAL.white, 'metal');
  V.box(mx - 3.2, 1.75, mz - 0.45, mx + 3.2, 5.85, mz - 0.12, PAL.white, 'matte');
  V.box(mx - 3.45, 5.62, mz - 0.55, mx + 3.45, 6.2, mz + 0.05, PAL.sky, 'gloss');
  V.box(mx - 3.45, 1.5, mz - 0.55, mx + 3.45, 1.82, mz + 0.05, PAL.lemon, 'gloss');
  // angled picture plane (slightly clear of frame)
  const mapMesh = addSignPlane(scene, mapTex, { x: mx, y: my, z: mz + 0.18, w: 5.75, h: 3.6, rotY: mrot });
  mapMesh.renderOrder = 5;
  addLamp(V, mx - 3.8, mz + 0.4, 0.14, 2.5, true);
  colliders.push({ x0: mx - 3.5, x1: mx + 3.5, y0: 0, y1: 6.2, z0: mz - 0.7, z1: mz + 0.5 });

  // -------------------------------------------------------------------------
  // 3. Two-storey service buildings flanking the plaza
  // -------------------------------------------------------------------------
  const westSign = makeRooftopSignTexture('更衣室 · 储物柜', '#35c6ff');
  const eastSign = makeRooftopSignTexture('游客中心 · 泳圈租借', '#ff93b8');
  addServiceBuilding(V, scene, -30.0, 98.6, PAL.sky, westSign, true, colliders);
  addServiceBuilding(V, scene, 30.0, 98.6, PAL.pink, eastSign, false, colliders);

  // small secondary facade signs
  const rentTex = makeSignTexture({ title: '泳圈租借', subtitle: 'RING RENTAL', icon: 'ring', accent: '#ff8fb6' });
  const lockerTex = makeSignTexture({ title: '储物柜', subtitle: 'LOCKERS', icon: 'gift', accent: '#2ec4ff' });
  addSignPlane(scene, lockerTex, { x: -26.2, y: 2.95, z: 103.86, w: 3.5, h: 1.22 });
  addSignPlane(scene, rentTex, { x: 26.2, y: 2.95, z: 103.86, w: 3.5, h: 1.22 });

  // -------------------------------------------------------------------------
  // 4. Tree-lined avenue outside the gate
  // -------------------------------------------------------------------------
  for (let i = 0; i < 9; i++) {
    const z = 123 + i * 13.5;
    addPalm(V, -17.0, z, 0.02, 8.8 + (i % 3) * 0.7, 300 + i);
    addPalm(V, 17.0, z, 0.02, 9.0 + (i % 2) * 0.8, 340 + i);
    if (i < 8) {
      addFlowerBed(V, -10.8, z + 6.6, 2.4, 4.2, 350 + i, 0.02);
      addFlowerBed(V, 10.8, z + 6.6, 2.4, 4.2, 370 + i, 0.02);
    }
  }
  for (let z = 124; z <= 236; z += 28) {
    addLamp(V, -9.6, z, 0.04, 4.4);
    addLamp(V, 9.6, z, 0.04, 4.4);
  }
  // low white avenue walls
  addFenceLine(V, -23, 118, -23, 240, { spacing: 4.5, height: 1.05 });
  addFenceLine(V, 23, 118, 23, 240, { spacing: 4.5, height: 1.05 });
  // decorative welcome arch over the avenue far end
  for (const sx of [-1, 1]) {
    V.box(sx * 12.5 - 0.8, 0, 238, sx * 12.5 + 0.8, 8.5, 239.6, PAL.white, 'matte');
    V.box(sx * 12.5 - 1.05, 8.5, 238, sx * 12.5 + 1.05, 9.4, 239.7, PAL.sky, 'gloss');
  }
  V.box(-13.5, 7.2, 238.3, 13.5, 8.5, 239.3, PAL.sky, 'gloss');
  V.box(-12.0, 8.5, 238.5, 12.0, 8.95, 239.1, PAL.white, 'matte');
}