import { PAL } from '../core/voxel.js';
import { addSignPlane, makeSignTexture, makeWideSignTexture } from './signs.js';
import { addLamp, addPlanter, addTableSet, addTrashBin, addBench, addPalm, addFlowerBed } from './props.js';
import { paveTiles } from './grounds.js';

function addGiantIceCream(V, x, y, z, scale = 1) {
  const s = scale;
  const coneCols = [0xf0b16f, 0xe4a05f];
  for (let i = 0; i < 6; i++) {
    const w = (1.15 - i * 0.14) * s;
    V.box(x - w / 2, y + i * 0.34 * s, z - w / 2, x + w / 2, y + (i + 1) * 0.34 * s, z + w / 2, coneCols[i % 2], 'matte');
  }
  const yb = y + 6 * 0.34 * s;
  V.box(x - 1.12 * s, yb, z - 1.05 * s, x + 1.12 * s, yb + 0.72 * s, z + 1.05 * s, 0xffe6c8, 'gloss');
  V.box(x - 1.42 * s, yb + 0.72 * s, z - 1.32 * s, x + 1.42 * s, yb + 1.42 * s, z + 1.32 * s, PAL.pink, 'gloss');
  V.box(x - 1.0 * s, yb + 1.42 * s, z - 0.95 * s, x + 1.0 * s, yb + 2.05 * s, z + 0.95 * s, 0xfff2a8, 'gloss');
  V.box(x - 0.42 * s, yb + 2.05 * s, z - 0.4 * s, x + 0.42 * s, yb + 2.52 * s, z + 0.4 * s, PAL.coral, 'gloss');
  V.box(x + 0.75 * s, yb + 1.2 * s, z - 0.1 * s, x + 1.5 * s, yb + 1.45 * s, z + 0.15 * s, 0xffd27a, 'matte');
  for (const [dx, dz] of [[-0.9, 0.9], [0.5, 1.05], [0.85, -0.7]]) {
    V.box(x + dx * s - 0.15 * s, yb + 0.35 * s, z + dz * s - 0.15 * s, x + dx * s + 0.15 * s, yb + 0.85 * s, z + dz * s + 0.15 * s, PAL.pink, 'gloss');
  }
}

function addGiantDrink(V, x, y, z) {
  V.box(x - 1.1, y, z - 1.1, x + 1.1, y + 2.9, z + 1.1, PAL.warmWhite, 'gloss');
  V.box(x - 1.2, y, z - 1.2, x + 1.2, y + 0.42, z + 1.2, PAL.orange, 'gloss');
  V.box(x - 1.15, y + 1.1, z - 1.15, x + 1.15, y + 1.55, z + 1.15, PAL.lemon, 'gloss');
  V.box(x - 1.22, y + 2.9, z - 1.22, x + 1.22, y + 3.18, z + 1.22, PAL.white, 'gloss');
  V.box(x - 0.9, y + 3.18, z - 0.9, x + 0.9, y + 3.28, z + 0.9, PAL.yellow, 'gloss');
  for (let i = 0; i < 6; i++) {
    V.box(x + 0.25 + i * 0.14, y + 3.2 + i * 0.34, z - 0.12, x + 0.55 + i * 0.14, y + 3.55 + i * 0.34, z + 0.12, i % 2 ? PAL.white : PAL.coral, 'gloss');
  }
  V.ringAxis(x - 0.45, y + 2.0, z + 1.2, 0.62, 0.2, PAL.lemon, 'gloss', 'z', 14);
  V.ringAxis(x - 0.45, y + 2.0, z + 1.28, 0.24, 0.12, PAL.white, 'gloss', 'z', 8);
  V.box(x - 1.25, y + 2.82, z + 0.45, x - 0.9, y + 3.2, z + 0.85, PAL.orange, 'gloss');
}

function addGiantBurger(V, x, y, z) {
  V.box(x - 1.9, y, z - 1.7, x + 1.9, y + 0.62, z + 1.7, 0xf0b66e, 'gloss');
  V.box(x - 1.55, y + 0.62, z - 1.4, x + 1.55, y + 1.0, z + 1.4, 0x7a4c32, 'matte');
  V.box(x - 2.0, y + 1.0, z - 1.8, x + 2.0, y + 1.24, z + 1.8, PAL.lemon, 'gloss');
  V.box(x - 1.55, y + 0.8, z + 1.5, x - 1.1, y + 1.04, z + 2.0, PAL.lemon, 'gloss');
  for (let i = 0; i < 7; i++) {
    const lx = x - 1.8 + i * 0.6;
    V.box(lx - 0.38, y + 1.24, z - 1.95, lx + 0.38, y + 1.58, z + 1.95, i % 2 ? PAL.green : PAL.leafLight, 'gloss');
  }
  V.box(x - 1.55, y + 1.58, z - 1.4, x + 1.55, y + 1.88, z + 1.4, PAL.coral, 'gloss');
  V.box(x - 1.95, y + 1.88, z - 1.65, x + 1.95, y + 2.45, z + 1.65, 0xf3b76d, 'gloss');
  V.box(x - 1.55, y + 2.45, z - 1.3, x + 1.55, y + 2.95, z + 1.3, 0xf7c27e, 'gloss');
  V.box(x - 0.95, y + 2.95, z - 0.8, x + 0.95, y + 3.28, z + 0.8, 0xf9ca8c, 'gloss');
  const seeds = [[-0.9, 0.8], [0.1, 1.2], [0.9, 0.3], [-0.3, -0.6], [0.7, -1.1]];
  seeds.forEach(([dx, dz], i) => V.vox(x + dx * 1.2, y + 3.0 + (i % 2) * 0.16, z + dz * 0.85, PAL.cream, 'gloss', 0.34));
}

function addGiantSkewer(V, x, y, z) {
  V.box(x - 1.9, y, z - 0.9, x + 1.9, y + 0.9, z + 0.9, PAL.charcoal, 'matte');
  V.box(x - 1.5, y + 0.9, z - 0.65, x + 1.5, y + 1.05, z + 0.65, 0xff7d57, 'gloss');
  for (let i = 0; i < 9; i++) {
    V.box(x - 2.2 + i * 0.5, y + 1.1 + i * 0.43, z - 0.12, x - 1.65 + i * 0.5, y + 1.6 + i * 0.43, z + 0.12, PAL.wood, 'matte');
    if (i === 1 || i === 3 || i === 5 || i === 7) {
      V.box(x - 2.5 + i * 0.5, y + 0.9 + i * 0.43, z - 0.6, x - 1.4 + i * 0.5, y + 2.0 + i * 0.43, z + 0.6, i % 4 === 1 ? PAL.coral : 0xc76039, 'gloss');
      V.box(x - 2.38 + i * 0.5, y + 1.98 + i * 0.43, z - 0.42, x - 1.95 + i * 0.5, y + 2.18 + i * 0.43, z + 0.42, PAL.orange, 'gloss');
    }
  }
  V.box(x + 1.1, y + 1.05, z - 0.5, x + 1.7, y + 2.0, z + 0.5, PAL.orange, 'gloss');
  V.box(x + 1.28, y + 2.0, z - 0.3, x + 1.55, y + 2.65, z + 0.3, PAL.lemon, 'gloss');
}

function addGiantShavedIce(V, x, y, z) {
  V.box(x - 2.0, y + 0.8, z - 1.9, x + 2.0, y + 1.55, z + 1.9, PAL.skyPale, 'gloss');
  V.box(x - 1.65, y + 0.3, z - 1.55, x + 1.65, y + 0.8, z + 1.55, PAL.white, 'gloss');
  V.box(x - 1.15, y, z - 1.05, x + 1.15, y + 0.3, z + 1.05, PAL.chrome, 'gloss');
  V.box(x - 1.6, y + 1.55, z - 1.5, x + 1.6, y + 1.72, z + 1.5, PAL.sky, 'gloss');
  const tiers = [
    [3.6, 1.7, 0xfff8ff], [3.0, 1.02, 0xffe7f3], [2.25, 0.92, 0xfff4d8], [1.35, 0.78, 0xe8f8ff],
  ];
  let ty = y + 1.72;
  for (const [w, h, col] of tiers) {
    V.box(x - w / 2, ty, z - w / 2, x + w / 2, ty + h, z + w / 2, col, 'gloss');
    ty += h;
  }
  V.box(x - 1.2, y + 2.1, z + 0.95, x - 0.65, y + 2.8, z + 1.4, PAL.pink, 'gloss');
  V.box(x + 0.4, y + 2.3, z + 0.9, x + 1.15, y + 3.0, z + 1.35, PAL.mint, 'gloss');
  V.box(x - 0.2, y + 3.4, z + 0.5, x + 0.5, y + 3.9, z + 1.0, PAL.purple, 'gloss');
  for (let i = 0; i < 4; i++) {
    V.box(x + 1.1 + i * 0.1, y + 3.2 + i * 0.5, z - 0.2 - i * 0.05, x + 1.42 + i * 0.1, y + 3.65 + i * 0.5, z + 0.15 - i * 0.05, PAL.skyDeep, 'gloss');
  }
}

function addGiantGift(V, x, y, z) {
  V.box(x - 1.9, y, z - 1.7, x + 1.9, y + 1.9, z + 1.7, PAL.mint, 'gloss');
  V.box(x - 2.05, y + 1.9, z - 1.85, x + 2.05, y + 2.35, z + 1.85, PAL.purple, 'gloss');
  V.box(x - 0.32, y, z - 1.74, x + 0.32, y + 2.35, z + 1.74, PAL.lemon, 'gloss');
  V.box(x - 1.95, y, z - 0.3, x + 1.95, y + 2.35, z + 0.3, PAL.lemon, 'gloss');
  V.box(x - 1.1, y + 2.35, z - 0.48, x - 0.15, y + 2.95, z + 0.48, PAL.lemon, 'gloss');
  V.box(x + 0.15, y + 2.35, z - 0.48, x + 1.1, y + 2.95, z + 0.48, PAL.lemon, 'gloss');
  V.box(x - 0.28, y + 2.35, z - 0.62, x + 0.28, y + 2.6, z + 0.62, PAL.gold, 'gloss');
  V.box(x + 1.25, y, z + 1.2, x + 2.45, y + 1.2, z + 2.4, PAL.white, 'gloss');
  V.box(x + 1.13, y + 1.2, z + 1.08, x + 2.57, y + 1.68, z + 2.52, PAL.coral, 'gloss');
  V.box(x + 1.4, y + 1.68, z + 1.35, x + 2.3, y + 2.0, z + 2.25, PAL.lemon, 'gloss');
}

function addShop(V, scene, opts) {
  const { cx, cz, facing, title, subtitle, number, accentHex, accentCss, accent2Hex, icon, prop } = opts;
  const w = 9, d = 5, h = 3.9;
  const z0 = cz - d / 2, z1 = cz + d / 2;
  const x0 = cx - w / 2, x1 = cx + w / 2;
  const zFront = facing > 0 ? z1 : z0;

  V.box(x0, 0.12, z0, x1, h, z1, PAL.warmWhite, 'matte');
  V.box(x0 - 0.25, 0.12, z0 - 0.25, x1 + 0.25, 0.48, z1 + 0.25, PAL.sandLight, 'gloss');
  V.box(x0, 3.0, z0 - 0.05, x1, 3.55, z1 + 0.05, accentHex, 'matte');
  V.box(x0 - 0.08, 1.0, z0 + 0.3, x0, 2.9, z1 - 0.3, accentHex, 'matte');
  V.box(x1, 1.0, z0 + 0.3, x1 + 0.08, 2.9, z1 - 0.3, accentHex, 'matte');

  const frontOut = zFront + facing * 0.24;
  // shopfront counter recess
  V.box(x0 + 0.9, 1.12, facing > 0 ? zFront : zFront - 0.24, x1 - 0.9, 2.45, facing > 0 ? zFront + 0.24 : zFront, PAL.ink, 'matte');
  V.box(x0 + 1.0, 1.0, facing > 0 ? zFront + 0.02 : zFront - 0.5, x1 - 1.0, 1.42, facing > 0 ? zFront + 0.5 : zFront - 0.02, PAL.woodLight, 'matte');
  for (let i = 0; i < 4; i++) {
    const ix = x0 + 2.0 + i * 1.7;
    V.box(ix - 0.45, 1.62, facing > 0 ? zFront + 0.1 : zFront - 0.5, ix + 0.45, 2.22, facing > 0 ? zFront + 0.5 : zFront - 0.1, i % 2 === 0 ? PAL.skyPale : accent2Hex, 'emissive');
  }
  for (const fx of [x0 + 0.25, cx - 0.18, cx + 0.18, x1 - 0.25]) {
    V.box(fx - 0.18, 0.9, facing > 0 ? zFront : zFront - 0.62, fx + 0.18, 2.95, facing > 0 ? zFront + 0.62 : zFront, PAL.white, 'matte');
  }
  V.box(x0 + 0.25, 2.42, facing > 0 ? zFront : zFront - 0.62, x1 - 0.25, 2.62, facing > 0 ? zFront + 0.62 : zFront, PAL.white, 'matte');
  V.box(x0 + 1.1, 0.45, facing > 0 ? zFront + 0.2 : zFront - 0.86, x1 - 1.1, 1.05, facing > 0 ? zFront + 0.86 : zFront - 0.2, accentHex, 'gloss');
  // menu board
  V.box(x1 - 1.55, 1.3, frontOut - 0.12, x1 - 0.75, 2.25, frontOut + 0.12, PAL.ink, 'matte');
  for (let i = 0; i < 3; i++) {
    V.box(x1 - 1.42, 1.52 + i * 0.22, frontOut + (facing > 0 ? 0.12 : -0.16), x1 - 0.88, 1.59 + i * 0.22, frontOut + (facing > 0 ? 0.16 : -0.12), i === 0 ? PAL.lemon : PAL.white, 'emissive', { flat: true });
  }

  // striped awning
  const nStripes = 8;
  const stripeW = w / nStripes;
  for (let i = 0; i < nStripes; i++) {
    const ax0 = x0 + i * stripeW;
    const ax1 = ax0 + stripeW;
    const col = i % 2 === 0 ? accent2Hex : PAL.white;
    if (facing > 0) {
      V.box(ax0, 2.75, zFront, ax1, 3.02, zFront + 1.45, col, 'matte');
      V.box(ax0, 2.5, zFront + 1.35, ax1, 2.78, zFront + 1.48, col, 'matte');
    } else {
      V.box(ax0, 2.75, zFront - 1.45, ax1, 3.02, zFront, col, 'matte');
      V.box(ax0, 2.5, zFront - 1.48, ax1, 2.78, zFront - 1.35, col, 'matte');
    }
  }

  V.box(x0 - 0.35, h, z0 - 0.35, x1 + 0.35, h + 0.32, z1 + 0.35, PAL.white, 'matte');
  V.box(x0 - 0.5, h + 0.32, z0 - 0.5, x1 + 0.5, h + 0.56, z1 + 0.5, accentHex, 'gloss');
  V.box(x0 + 0.2, h + 0.56, z0 + 0.2, x1 - 0.2, h + 0.72, z1 - 0.2, PAL.white, 'matte');

  const signY = 5.8;
  const signZ = facing > 0 ? z1 + 0.52 : z0 - 0.52;
  const signFaceZ = facing > 0 ? signZ + 0.18 : signZ - 0.18;
  V.box(cx - 3.35, 4.5, signZ - 0.18, cx + 3.35, 7.0, signZ + 0.18, PAL.white, 'matte');
  V.box(cx - 3.55, 6.9, signZ - 0.28, cx + 3.55, 7.2, signZ + 0.28, accentHex, 'matte');
  V.box(cx - 1.6, 4.15, signZ - 0.14, cx - 1.2, 4.5, signZ + 0.14, PAL.white, 'metal');
  V.box(cx + 1.2, 4.15, signZ - 0.14, cx + 1.6, 4.5, signZ + 0.14, PAL.white, 'metal');
  const tex = makeSignTexture({
    title, subtitle, number, icon, accent: accentCss, accent2: '#ffdf55', width: 640, height: 240,
  });
  addSignPlane(scene, tex, { x: cx, y: signY, z: signFaceZ, w: 6.35, h: 2.38, rotY: facing > 0 ? 0 : Math.PI });

  const propZ = cz + (facing > 0 ? -0.2 : 0.2);
  if (prop === 'icecream') addGiantIceCream(V, cx + 0.4, 4.4, propZ, 0.95);
  else if (prop === 'juice') addGiantDrink(V, cx + 0.5, 4.35, propZ);
  else if (prop === 'burger') addGiantBurger(V, cx, 4.32, propZ);
  else if (prop === 'bbq') addGiantSkewer(V, cx - 0.2, 4.35, propZ);
  else if (prop === 'shaved') addGiantShavedIce(V, cx, 4.35, propZ);
  else if (prop === 'gift') addGiantGift(V, cx - 0.2, 4.35, propZ);

  // A-board on the sidewalk
  const abZ = zFront + facing * 1.6;
  V.box(x0 + 0.7, 0.2, abZ - 0.15, x0 + 1.45, 1.2, abZ + 0.15, PAL.woodDark, 'matte');
  V.box(x0 + 0.82, 0.62, abZ + facing * 0.14, x0 + 1.33, 1.1, abZ + facing * 0.2, PAL.ink, 'matte');
}

function addIceCreamTruck(V, scene, cx, cz) {
  const w = 5.6, d = 2.4;
  V.box(cx - w / 2, 0.55, cz - d / 2 + 0.12, cx + w / 2, 2.85, cz + d / 2 + 0.12, PAL.white, 'gloss');
  V.box(cx - w / 2 - 0.1, 0.55, cz - d / 2, cx + w / 2 + 0.1, 0.92, cz + d / 2 + 0.1, PAL.pink, 'gloss');
  V.box(cx - w / 2 - 0.1, 2.55, cz - d / 2, cx + w / 2 + 0.1, 2.9, cz + d / 2 + 0.1, PAL.sky, 'gloss');
  V.box(cx - w / 2 - 0.05, 1.35, cz - d / 2 + 0.2, cx - w / 2 + 0.12, 2.35, cz + d / 2 + 0.05, PAL.glassBlue, 'glass');
  // serving window + counter
  V.box(cx - 1.0, 1.22, cz + d / 2 + 0.08, cx + 1.45, 2.32, cz + d / 2 + 0.28, PAL.ink, 'matte');
  V.box(cx - 0.95, 1.16, cz + d / 2 + 0.28, cx + 1.4, 1.3, cz + d / 2 + 0.75, PAL.woodLight, 'matte');
  for (let i = 0; i < 6; i++) {
    const ax0 = cx - 1.15 + i * 0.46;
    V.box(ax0, 2.45, cz + d / 2 + 0.12, ax0 + 0.46, 2.66, cz + d / 2 + 1.1, i % 2 === 0 ? PAL.pink : PAL.white, 'matte');
  }
  for (const wx of [cx - 1.8, cx + 1.7]) {
    for (const wz of [cz - d / 2 - 0.05, cz + d / 2 + 0.12]) {
      V.box(wx - 0.55, 0.16, wz - 0.34, wx + 0.55, 1.0, wz + 0.34, PAL.night, 'matte');
      V.box(wx - 0.28, 0.34, wz - 0.38, wx + 0.28, 0.82, wz + 0.38, PAL.chrome, 'metal');
    }
  }
  addGiantIceCream(V, cx + 0.3, 2.9, cz + 0.1, 0.58);
  V.box(cx - 1.7, 2.75, cz + d / 2 + 0.12, cx + 2.1, 3.82, cz + d / 2 + 0.26, PAL.white, 'matte');
  const tex = makeSignTexture({ title: '冰淇淋', subtitle: 'ICE CREAM TRUCK', icon: 'icecream', accent: '#ff8fb6', width: 576, height: 192 });
  addSignPlane(scene, tex, { x: cx + 0.2, y: 3.28, z: cz + d / 2 + 0.29, w: 3.5, h: 1.18 });
}

function addFlagString(V, x, z0, z1, y, colors) {
  const n = Math.floor((z1 - z0) / 1.1);
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const z = z0 + (z1 - z0) * t;
    const sag = Math.sin(t * Math.PI) * 0.6;
    if (i % 2 === 0) {
      V.box(x - 0.045, y - sag - 0.04, z - 0.55, x + 0.045, y - sag + 0.04, z + 0.55, 0xf2ead8, 'matte', { jitter: 0.01 });
    }
    if (i < n) {
      const col = colors[i % colors.length];
      const zz = z + 0.55;
      V.box(x - 0.06, y - sag - 0.55, zz - 0.34, x + 0.06, y - sag - 0.05, zz + 0.34, col, 'matte', { flat: true });
      V.box(x - 0.06, y - sag - 0.85, zz - 0.2, x + 0.06, y - sag - 0.55, zz + 0.2, col, 'matte', { flat: true });
      V.box(x - 0.06, y - sag - 1.05, zz - 0.09, x + 0.06, y - sag - 0.85, zz + 0.09, col, 'matte', { flat: true });
    }
  }
}

export function buildFoodStreet(V, scene, colliders) {
  const x0 = 52, x1 = 112, z0 = 97.2, z1 = 108.8;
  paveTiles(V, x0, x1, z0, z1, {
    tile: 1.5,
    colorFn: (x, z, ix, iz) => {
      const stripe = Math.floor((z - z0) / 1.5);
      if (stripe % 4 === 0) return PAL.peach;
      if (stripe % 4 === 2) return PAL.sandLight;
      return (ix + iz) % 2 === 0 ? PAL.cream : PAL.warmWhite;
    },
  });
  V.box(x0, 0.13, 102.0, x1, 0.16, 104.0, PAL.skyPale, 'gloss', { noBottom: true });
  V.box(x0, 0.16, 102.7, x1, 0.17, 103.3, PAL.lemon, 'gloss', { noBottom: true, flat: true });

  // Street gateway arch at the west entrance
  const ax = 51.2;
  for (const z of [97.2, 108.8]) {
    V.box(ax - 0.45, 0.1, z - 0.45, ax + 0.45, 5.35, z + 0.45, PAL.white, 'matte');
    V.box(ax - 0.62, 5.35, z - 0.62, ax + 0.62, 5.85, z + 0.62, PAL.sky, 'gloss');
    V.box(ax - 0.7, 0.1, z - 0.7, ax + 0.7, 0.6, z + 0.7, PAL.lemon, 'gloss');
  }
  V.box(ax - 0.45, 5.2, 97.6, ax + 0.45, 6.3, 108.4, PAL.white, 'matte');
  V.box(ax - 0.6, 6.3, 97.2, ax + 0.6, 6.8, 108.8, PAL.sky, 'gloss');
  const streetTitle = makeWideSignTexture('夏日餐饮街', { accent: '#ff9fc0', accent2: '#ffdc3f' });
  addSignPlane(scene, streetTitle, { x: ax - 0.5, y: 5.78, z: 103.0, w: 10.2, h: 1.55, rotY: -Math.PI / 2 });
  addSignPlane(scene, streetTitle, { x: ax + 0.5, y: 5.78, z: 103.0, w: 10.2, h: 1.55, rotY: Math.PI / 2 });

  addShop(V, scene, {
    cx: 61.5, cz: 111.3, facing: -1, title: '冰淇淋', subtitle: 'ICE CREAM', number: '01',
    accentHex: PAL.pink, accentCss: '#ff8fb6', accent2Hex: PAL.sakura, icon: 'icecream', prop: 'icecream',
  });
  addShop(V, scene, {
    cx: 77.5, cz: 111.3, facing: -1, title: '鲜榨果汁', subtitle: 'FRESH JUICE', number: '02',
    accentHex: PAL.lemon, accentCss: '#ffc93f', accent2Hex: PAL.orange, icon: 'juice', prop: 'juice',
  });
  addShop(V, scene, {
    cx: 93.5, cz: 111.3, facing: -1, title: '汉堡', subtitle: 'BURGER', number: '03',
    accentHex: PAL.coral, accentCss: '#ff746f', accent2Hex: PAL.lemon, icon: 'burger', prop: 'burger',
  });
  addShop(V, scene, {
    cx: 109.0, cz: 111.3, facing: -1, title: '烧烤', subtitle: 'BBQ GRILL', number: '04',
    accentHex: PAL.orange, accentCss: '#ff8b45', accent2Hex: PAL.red, icon: 'bbq', prop: 'bbq',
  });
  addShop(V, scene, {
    cx: 65.0, cz: 94.2, facing: 1, title: '刨冰', subtitle: 'SHAVED ICE', number: '05',
    accentHex: PAL.sky, accentCss: '#35c6ff', accent2Hex: PAL.pink, icon: 'shaved', prop: 'shaved',
  });
  addShop(V, scene, {
    cx: 84.5, cz: 94.2, facing: 1, title: '纪念品', subtitle: 'SOUVENIRS', number: '06',
    accentHex: PAL.purple, accentCss: '#a98cff', accent2Hex: PAL.lemon, icon: 'gift', prop: 'gift',
  });
  colliders.push({ x0: 57, x1: 66, y0: 0, y1: 9, z0: 108.8, z1: 113.8 });
  colliders.push({ x0: 73, x1: 82, y0: 0, y1: 8, z0: 108.8, z1: 113.8 });
  colliders.push({ x0: 89, x1: 98, y0: 0, y1: 8, z0: 108.8, z1: 113.8 });
  colliders.push({ x0: 104.5, x1: 113.5, y0: 0, y1: 9, z0: 108.8, z1: 113.8 });
  colliders.push({ x0: 60.5, x1: 69.5, y0: 0, y1: 8, z0: 91.7, z1: 96.7 });
  colliders.push({ x0: 80, x1: 89, y0: 0, y1: 8, z0: 91.7, z1: 96.7 });

  addIceCreamTruck(V, scene, 100.5, 105.0);

  const flagCols = [PAL.sky, PAL.lemon, PAL.pink, PAL.mint, PAL.coral, PAL.purple];
  for (const x of [58, 68, 78, 88, 100]) {
    addFlagString(V, x, 97.6, 108.4, 5.4, flagCols);
  }

  for (const x of [56, 72, 90, 106]) addLamp(V, x, 97.6, 0.16, 3.5);
  addPlanter(V, 70.5, 107.3, 1.2, 0.16);
  addPlanter(V, 86.2, 97.8, 1.2, 0.16);
  addBench(V, 70.0, 98.0, 'x', 0.16);
  addTrashBin(V, 72.4, 98.2);
  addTrashBin(V, 57.2, 107.6);

  // Viewing terrace at the east end
  const tx0 = 112.5, tx1 = 122, tz0 = 92.5, tz1 = 109;
  V.box(tx0, 0.1, tz0, tx1, 0.34, tz1, PAL.deck, 'matte', { noBottom: true });
  for (let z = tz0 + 1.5; z < tz1; z += 1.5) {
    V.box(tx0, 0.34, z - 0.05, tx1, 0.36, z + 0.05, PAL.woodDark, 'matte', { noBottom: true });
  }
  const rail = (xa, za, xb, zb) => {
    const dx = xb - xa, dz = zb - za;
    const n = Math.max(1, Math.round(Math.hypot(dx, dz) / 2.7));
    for (let i = 0; i <= n; i++) {
      const px = xa + dx * (i / n), pz = za + dz * (i / n);
      V.box(px - 0.13, 0.34, pz - 0.13, px + 0.13, 1.45, pz + 0.13, PAL.white, 'matte');
      V.box(px - 0.19, 1.45, pz - 0.19, px + 0.19, 1.62, pz + 0.19, PAL.sky, 'gloss');
    }
    if (Math.abs(dx) > Math.abs(dz)) {
      V.box(Math.min(xa, xb), 1.15, za - 0.07, Math.max(xa, xb), 1.3, za + 0.07, PAL.white, 'matte');
      V.box(Math.min(xa, xb), 0.62, za - 0.05, Math.max(xa, xb), 0.72, za + 0.05, PAL.white, 'matte');
    } else {
      V.box(xa - 0.07, 1.15, Math.min(za, zb), xa + 0.07, 1.3, Math.max(za, zb), PAL.white, 'matte');
      V.box(xa - 0.05, 0.62, Math.min(za, zb), xa + 0.05, 0.72, Math.max(za, zb), PAL.white, 'matte');
    }
  };
  rail(tx0, tz0, tx1, tz0);
  rail(tx1, tz0, tx1, tz1);
  rail(tx0, tz1, tx1, tz1);
  const tables = [
    [116.0, 96.0, PAL.sky], [119.4, 100.2, PAL.lemon], [116.0, 104.2, PAL.pink], [119.4, 107.0, PAL.mint],
  ];
  for (const [x, z, col] of tables) addTableSet(V, x, z, 0.35, col);
  addFlowerBed(V, 113.6, 95.0, 1.2, 3.2, 61, 0.35, PAL.white);
  addPalm(V, 121.0, 93.8, 0.35, 7.2, 600);
  addPalm(V, 113.4, 108.2, 0.35, 6.6, 601);

  const terraceTex = makeSignTexture({ title: '观景露台', subtitle: 'TERRACE', icon: 'food', accent: '#ffb347', width: 576, height: 192 });
  V.box(tx0 - 0.2, 3.2, tz0 + 1.2, tx0 + 0.2, 4.8, tz0 + 5.4, PAL.white, 'matte');
  addSignPlane(scene, terraceTex, { x: tx0 - 0.23, y: 4.0, z: tz0 + 3.3, w: 4.0, h: 1.4, rotY: -Math.PI / 2 });
  colliders.push({ x0: tx0, x1: tx1, y0: 0, y1: 5, z0: tz0, z1: tz1 });

  // Front-row garden between plaza and food street
  addFlowerBed(V, 44.5, 109.5, 3.6, 4.0, 72, 0.16);
  addPalm(V, 45.0, 102.0, 0.14, 8.0, 610);
  addPalm(V, 46.2, 92.8, 0.14, 7.2, 611);
  addFlowerBed(V, 89.5, 98.9, 2.0, 1.8, 73, 0.16);
  addFlowerBed(V, 76.2, 107.4, 2.2, 1.6, 74, 0.16);
}