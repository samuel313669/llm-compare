import { TEXTURE_SIZE } from "./constants.js";
import { makeNoise2D, fbm, clamp01, clamp255, lerp, smoothstep } from "./noise.js";

export const WOODS = {
  huanghuali: {
    id: "huanghuali",
    name: "黄花梨",
    sub: "鬼脸行云",
    baseRough: 0.32,
    metalness: 0.04,
    bumpScale: 0.02,
  },
  zitan: {
    id: "zitan",
    name: "小叶紫檀",
    sub: "绛紫牛毛纹",
    baseRough: 0.28,
    metalness: 0.06,
    bumpScale: 0.014,
  },
  walnut: {
    id: "walnut",
    name: "黑胡桃木",
    sub: "巧克力直纹",
    baseRough: 0.44,
    metalness: 0.02,
    bumpScale: 0.022,
  },
  pine: {
    id: "pine",
    name: "天然松木",
    sub: "浅暖节疤纹",
    baseRough: 0.58,
    metalness: 0.01,
    bumpScale: 0.028,
  },
};

const PINE_KNOTS = [
  { cx: 0.31, cy: 0.28, rx: 0.09, ry: 0.046 },
  { cx: 0.73, cy: 0.69, rx: 0.078, ry: 0.038 },
  { cx: 0.52, cy: 0.86, rx: 0.055, ry: 0.03 },
];

const GHOST_FACES = [
  { cx: 0.38, cy: 0.34, r: 0.17 },
  { cx: 0.71, cy: 0.73, r: 0.13 },
];

function mix3(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function woodPalette(woodId, t, fleck) {
  if (woodId === "huanghuali") {
    const deep = [118, 58, 18];
    const mid = [186, 112, 42];
    const hi = [226, 168, 86];
    const c = t < 0.5 ? mix3(deep, mid, t * 2) : mix3(mid, hi, (t - 0.5) * 2);
    return mix3(c, [92, 36, 14], fleck * 0.45);
  }
  if (woodId === "zitan") {
    const deep = [42, 12, 16];
    const mid = [92, 28, 36];
    const hi = [138, 52, 58];
    const c = t < 0.5 ? mix3(deep, mid, t * 2) : mix3(mid, hi, (t - 0.5) * 2);
    return mix3(c, [28, 8, 12], fleck * 0.35);
  }
  if (woodId === "walnut") {
    const deep = [62, 36, 22];
    const mid = [112, 70, 42];
    const hi = [158, 108, 68];
    const c = t < 0.5 ? mix3(deep, mid, t * 2) : mix3(mid, hi, (t - 0.5) * 2);
    return mix3(c, [48, 26, 16], fleck * 0.3);
  }
  const deep = [168, 122, 72];
  const mid = [214, 172, 112];
  const hi = [236, 206, 154];
  const c = t < 0.5 ? mix3(deep, mid, t * 2) : mix3(mid, hi, (t - 0.5) * 2);
  return mix3(c, [120, 78, 38], fleck * 0.55);
}

/**
 * Fill RGBA buffers for diffuse / roughness / bump (Node + browser).
 */
export function renderWoodPixelBuffers(woodId, isEndGrain = false, size = TEXTURE_SIZE) {
  const spec = WOODS[woodId];
  if (!spec) throw new Error(`Unknown wood: ${woodId}`);

  const n1 = makeNoise2D(woodId.charCodeAt(0) * 19 + woodId.length * 37);
  const n2 = makeNoise2D(woodId.charCodeAt(1) * 47 + 113);
  const n3 = makeNoise2D(woodId.charCodeAt(0) * 7 + 401);

  const diffuse = new Uint8ClampedArray(size * size * 4);
  const roughness = new Uint8ClampedArray(size * size * 4);
  const bump = new Uint8ClampedArray(size * size * 4);

  for (let py = 0; py < size; py++) {
    const ny = py / size;
    for (let px = 0; px < size; px++) {
      const nx = px / size;
      const idx = (py * size + px) * 4;

      let ringVal = 0;
      let pore = 0;
      let fleck = 0;
      let darkSpot = 0;

      if (isEndGrain) {
        const dx = nx - 0.49;
        const dy = ny - 0.51;
        const dist = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const warp = (fbm(n1, nx * 4.8, ny * 4.8, 4) - 0.5) * 0.06;
        const ray = Math.sin(ang * 42 + n2(nx * 12, ny * 12) * 2.6) * 0.5 + 0.5;
        const ringFreq = woodId === "pine" ? 15 : woodId === "zitan" ? 30 : 22;
        const phase = (dist + warp) * ringFreq * Math.PI * 2;
        ringVal = 0.5 + 0.5 * Math.sin(phase);
        ringVal = ringVal * 0.78 + ray * 0.12 + fbm(n3, nx * 9, ny * 9, 3) * 0.1;
        pore = woodId === "zitan" ? 0.08 : 0.16;
        fleck = clamp01((0.42 - dist) * 0.4);
      } else {
        const warp = fbm(n1, nx * 2.2, ny * 5.4, 5) - 0.5;
        const fiber = fbm(n2, nx * 26, ny * 64, 3);
        pore = clamp01(fiber * 0.85 + (n3(nx * 80, ny * 18) - 0.5) * 0.25);

        if (woodId === "huanghuali") {
          let swirl = 0;
          for (const g of GHOST_FACES) {
            const dx = (nx - g.cx) * 1.15;
            const dy = (ny - g.cy) * 1.85;
            const r = Math.hypot(dx, dy);
            if (r < g.r * 1.9) {
              const fall = 1 - r / (g.r * 1.9);
              swirl += fall * fall * Math.sin(r * 46 + warp * 8);
            }
          }
          const gVal = ny * 14.5 + warp * 3.8 + swirl * 1.55;
          ringVal = 0.5 + 0.5 * Math.sin(gVal * Math.PI * 2);
          fleck = clamp01(smoothstep(0.62, 0.9, fbm(n3, nx * 6.5, ny * 6.5, 4)));
        } else if (woodId === "zitan") {
          const hair = Math.sin(nx * 108 + Math.sin(ny * 38 + warp * 7) * 4.4);
          const gVal = ny * 19 + warp * 2.2;
          ringVal = 0.5 + 0.5 * Math.sin(gVal * Math.PI * 2);
          ringVal = ringVal * 0.72 + (hair * 0.5 + 0.5) * 0.28;
          fleck = clamp01(pore * 0.4);
        } else if (woodId === "walnut") {
          const gVal = ny * 21 + warp * 1.9 + Math.sin(nx * Math.PI * 2) * 0.35;
          ringVal = 0.5 + 0.5 * Math.sin(gVal * Math.PI * 2);
          fleck = clamp01(smoothstep(0.7, 0.95, fiber) * 0.5);
        } else {
          let knotDeflect = 0;
          for (const k of PINE_KNOTS) {
            const dx = (nx - k.cx) / k.rx;
            const dy = (ny - k.cy) / k.ry;
            const dist = Math.hypot(dx, dy);
            if (dist < 2.4) {
              const fall = 1 - dist / 2.4;
              knotDeflect += fall * fall * 1.8;
              darkSpot = Math.max(darkSpot, smoothstep(1.15, 0.15, dist));
            }
          }
          const gVal = ny * 12.4 + warp * 1.5 + knotDeflect;
          ringVal = 0.5 + 0.5 * Math.sin(gVal * Math.PI * 2);
          fleck = darkSpot;
        }
        ringVal = clamp01(ringVal * 0.82 + fiber * 0.18);
      }

      const t = clamp01(ringVal * 0.86 + (1 - pore) * 0.08 - darkSpot * 0.35);
      const rgb = woodPalette(woodId, t, fleck);
      diffuse[idx] = clamp255(rgb[0]);
      diffuse[idx + 1] = clamp255(rgb[1]);
      diffuse[idx + 2] = clamp255(rgb[2]);
      diffuse[idx + 3] = 255;

      const rough = clamp01(spec.baseRough + (1 - ringVal) * 0.16 + pore * 0.2 + (isEndGrain ? 0.12 : 0) + darkSpot * 0.1);
      const rb = clamp255(rough * 255);
      roughness[idx] = rb;
      roughness[idx + 1] = rb;
      roughness[idx + 2] = rb;
      roughness[idx + 3] = 255;

      const bumpV = clamp01(0.5 + (ringVal - 0.5) * 0.34 - pore * 0.36 - darkSpot * 0.18);
      const bb = clamp255(bumpV * 255);
      bump[idx] = bb;
      bump[idx + 1] = bb;
      bump[idx + 2] = bb;
      bump[idx + 3] = 255;
    }
  }

  return { diffuse, roughness, bump, size };
}
