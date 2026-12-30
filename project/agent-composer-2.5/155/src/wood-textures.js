import { TEXTURE_SIZE } from "./constants.js";
import { makeNoise2D, fbm, fineClamp, fineClamp255, lerp } from "./noise.js";

export const WOODS = {
  huanghuali: {
    id: "huanghuali",
    name: "黄花梨",
    sub: "鬼脸行云",
    baseRough: 0.34,
    metalness: 0.03,
    bumpScale: 0.018,
  },
  zitan: {
    id: "zitan",
    name: "小叶紫檀",
    sub: "绛紫牛毛纹",
    baseRough: 0.3,
    metalness: 0.05,
    bumpScale: 0.015,
  },
  walnut: {
    id: "walnut",
    name: "黑胡桃木",
    sub: "巧克力直纹",
    baseRough: 0.46,
    metalness: 0.02,
    bumpScale: 0.022,
  },
  pine: {
    id: "pine",
    name: "天然松木",
    sub: "浅暖节疤纹",
    baseRough: 0.56,
    metalness: 0.01,
    bumpScale: 0.026,
  },
};

const pineKnots = [
  { cx: 0.34, cy: 0.3, rx: 0.085, ry: 0.042 },
  { cx: 0.76, cy: 0.72, rx: 0.072, ry: 0.036 },
];

const ghostFaces = [
  { cx: 0.42, cy: 0.35, r: 0.16 },
  { cx: 0.74, cy: 0.76, r: 0.12 },
];

/**
 * Fill RGBA buffers for diffuse / roughness / bump at 512×512 (Node + browser).
 */
export function renderWoodPixelBuffers(woodId, isEndGrain = false, size = TEXTURE_SIZE) {
  const spec = WOODS[woodId];
  if (!spec) throw new Error(`Unknown wood: ${woodId}`);

  const n1 = makeNoise2D(woodId.charCodeAt(0) * 17 + woodId.length * 31);
  const n2 = makeNoise2D(woodId.charCodeAt(1) * 43 + 97);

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
      let darkSpot = 0;
      let fleck = 0;
      let fineFiber = 0;

      if (isEndGrain) {
        const dx = nx - 0.48;
        const dy = ny - 0.52;
        const dist = Math.hypot(dx, dy);
        const ang = Math.atan2(dy, dx);
        const warp = (fbm(n1, nx * 5.2, ny * 5.2, 3) - 0.5) * 0.055;
        const ray = Math.sin(ang * 38 + n2(nx * 14, ny * 14) * 3.0) * 0.5 + 0.5;
        const ringFreq =
          woodId === "pine" ? 16 : woodId === "zitan" ? 28 : 22;
        const rPhase = (dist + warp) * ringFreq * Math.PI * 2;
        ringVal = Math.pow(
          0.5 + 0.5 * Math.sin(rPhase),
          woodId === "pine" ? 1.8 : 1.15
        );
        pore = ray * 0.18 + n2(nx * 44, ny * 44) * 0.12;
        if (woodId === "zitan" && n2(nx * 88, ny * 88) > 0.965) fleck = 1;
      } else {
        const baseWarp = fbm(n1, nx * 2.4, ny * 5.2, 4) - 0.5;
        fineFiber = fbm(n2, nx * 22.0, ny * 58.0, 2);

        if (woodId === "huanghuali") {
          let swirl = 0;
          for (const g of ghostFaces) {
            const dx = (nx - g.cx) * 1.1;
            const dy = (ny - g.cy) * 1.8;
            const r = Math.hypot(dx, dy);
            if (r < g.r * 1.9) {
              const fall = 1 - r / (g.r * 1.9);
              swirl += fall * fall * Math.sin(r * 52 + baseWarp * 4.5);
              if (r < g.r * 0.45) {
                darkSpot = Math.max(darkSpot, (1 - r / (g.r * 0.45)) * 0.65);
              }
            }
          }
          const gVal = ny * 15.0 + baseWarp * 3.6 + swirl * 1.4;
          ringVal = 0.5 + 0.5 * Math.sin(gVal * Math.PI);
          pore = fineFiber * 0.25;
        } else if (woodId === "zitan") {
          const gVal = ny * 18.0 + baseWarp * 2.4;
          ringVal = 0.5 + 0.5 * Math.sin(gVal * Math.PI);
          const oxHair = Math.sin(nx * 95 + Math.sin(ny * 42 + baseWarp * 6) * 4.0);
          pore = oxHair > 0.86 ? 0.85 : 0.12 * fineFiber;
          if (n2(nx * 110, ny * 90) > 0.972) fleck = 0.85;
        } else if (woodId === "walnut") {
          const gVal =
            ny * 22.0 + baseWarp * 2.1 + Math.sin(nx * Math.PI * 2) * 0.45;
          ringVal = 0.48 + 0.52 * Math.sin(gVal * Math.PI);
          pore = fineFiber > 0.72 ? 0.45 : fineFiber * 0.18;
        } else {
          let knotDeflect = 0;
          for (const k of pineKnots) {
            const dx = (nx - k.cx) / k.rx;
            const dy = (ny - k.cy) / k.ry;
            const dist = Math.hypot(dx, dy);
            if (dist < 1.0) {
              darkSpot = Math.max(darkSpot, (1 - dist * dist) * 0.92);
            } else if (dist < 2.8) {
              knotDeflect += Math.sign(dy) * Math.exp(-(dist - 1.0) * 1.4) * 1.8;
            }
          }
          const gVal = ny * 13.0 + baseWarp * 1.6 + knotDeflect;
          ringVal = Math.pow(0.5 + 0.5 * Math.sin(gVal * Math.PI), 2.1);
          pore = fineFiber * 0.14;
        }
      }

      let r;
      let g;
      let b;
      if (woodId === "huanghuali") {
        const t = ringVal * 0.82 + fineClamp(pore * 0.25);
        r = lerp(136, 226, t) - darkSpot * 62;
        g = lerp(66, 154, t) - darkSpot * 48;
        b = lerp(22, 68, t) - darkSpot * 24;
      } else if (woodId === "zitan") {
        const t = ringVal * 0.78;
        r = lerp(34, 96, t) * (1 - pore * 0.35) + fleck * 115;
        g = lerp(11, 31, t) * (1 - pore * 0.35) + fleck * 85;
        b = lerp(15, 39, t) * (1 - pore * 0.35) + fleck * 34;
      } else if (woodId === "walnut") {
        const t = ringVal * 0.85;
        r = lerp(52, 126, t) * (1 - pore * 0.22);
        g = lerp(34, 88, t) * (1 - pore * 0.22);
        b = lerp(23, 62, t) * (1 - pore * 0.22);
      } else {
        const t = ringVal * 0.88;
        r = lerp(186, 240, t) * (1 - darkSpot * 0.58);
        g = lerp(132, 206, t) * (1 - darkSpot * 0.65);
        b = lerp(74, 150, t) * (1 - darkSpot * 0.72);
      }

      diffuse[idx] = fineClamp255(r);
      diffuse[idx + 1] = fineClamp255(g);
      diffuse[idx + 2] = fineClamp255(b);
      diffuse[idx + 3] = 255;

      const roughByte = fineClamp255(
        (spec.baseRough +
          (1 - ringVal) * 0.14 +
          pore * 0.18 +
          (isEndGrain ? 0.14 : 0)) *
          255
      );
      roughness[idx] = roughByte;
      roughness[idx + 1] = roughByte;
      roughness[idx + 2] = roughByte;
      roughness[idx + 3] = 255;

      const bumpByte = fineClamp255(
        (0.5 + (ringVal - 0.5) * 0.32 - pore * 0.38 - darkSpot * 0.15) * 255
      );
      bump[idx] = bumpByte;
      bump[idx + 1] = bumpByte;
      bump[idx + 2] = bumpByte;
      bump[idx + 3] = 255;
    }
  }

  return { diffuse, roughness, bump, size };
}