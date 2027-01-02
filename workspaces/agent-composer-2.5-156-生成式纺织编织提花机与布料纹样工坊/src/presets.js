import { makeEmptyMatrix } from "./matrix.js";
import { PRESET_KEYS } from "./constants.js";

const BROCADE_TIEUP = [
  "1011011101110110",
  "0101111010011110",
  "0001110100100101",
  "1011101000110110",
  "0111011001110001",
  "1101011011101000",
  "1010000111010011",
  "0101110110100110",
  "1011011101001101",
  "0110111010011101",
  "1101110100111010",
  "1010010000110101",
  "0100100011101011",
  "1001101100010110",
  "0011110100101101",
  "0111101111011011",
];

export function buildPreset(key) {
  if (key === "plain") {
    const W = 16;
    const H = 16;
    const S = 2;
    const T = 2;
    const threading = makeEmptyMatrix(S, W);
    const tieUp = makeEmptyMatrix(S, T);
    const treadling = makeEmptyMatrix(H, T);
    for (let c = 0; c < W; c++) threading[c % 2][c] = 1;
    tieUp[0][0] = 1;
    tieUp[1][1] = 1;
    for (let r = 0; r < H; r++) treadling[r][r % 2] = 1;
    const warpColors = Array.from({ length: W }, (_, c) =>
      c % 2 === 0 ? "#dfd4be" : "#e6dcc8",
    );
    const weftColors = Array.from({ length: H }, (_, r) =>
      r % 2 === 0 ? "#efe7d6" : "#e4d9c4",
    );
    return presetShell(key, "平纹", W, H, S, T, threading, tieUp, treadling, warpColors, weftColors, {
      thickness: 0.78,
      sett: 0.22,
      twist: 0.68,
      lightAngle: 38,
    });
  }

  if (key === "twill") {
    const W = 16;
    const H = 16;
    const S = 4;
    const T = 4;
    const threading = makeEmptyMatrix(S, W);
    const tieUp = makeEmptyMatrix(S, T);
    const treadling = makeEmptyMatrix(H, T);
    for (let c = 0; c < W; c++) threading[c % 4][c] = 1;
    for (let t = 0; t < 4; t++) {
      tieUp[t][t] = 1;
      tieUp[(t + 1) % 4][t] = 1;
    }
    for (let r = 0; r < H; r++) treadling[r][r % 4] = 1;
    const warpColors = Array.from({ length: W }, () => "#243d5c");
    const weftColors = Array.from({ length: H }, () => "#f2ece0");
    return presetShell(key, "2/2 斜纹", W, H, S, T, threading, tieUp, treadling, warpColors, weftColors, {
      thickness: 0.88,
      sett: 0.08,
      twist: 0.8,
      lightAngle: 42,
    });
  }

  if (key === "satin") {
    const W = 20;
    const H = 20;
    const S = 5;
    const T = 5;
    const threading = makeEmptyMatrix(S, W);
    const tieUp = makeEmptyMatrix(S, T);
    const treadling = makeEmptyMatrix(H, T);
    for (let c = 0; c < W; c++) threading[c % 5][c] = 1;
    for (let t = 0; t < 5; t++) {
      const downShaft = (t * 2) % 5;
      for (let s = 0; s < 5; s++) {
        tieUp[s][t] = s === downShaft ? 0 : 1;
      }
    }
    for (let r = 0; r < H; r++) treadling[r][r % 5] = 1;
    const warpGrad = [
      "#efe5d7",
      "#eadbd0",
      "#e2ccc0",
      "#d8bcb2",
      "#cfa8a0",
      "#d8bcb2",
      "#e2ccc0",
      "#eadbd0",
    ];
    const warpColors = Array.from({ length: W }, (_, c) => warpGrad[c % warpGrad.length]);
    const weftColors = Array.from({ length: H }, (_, r) => (r % 5 === 0 ? "#6e4f5c" : "#4a3544"));
    return presetShell(key, "五枚二飞缎纹", W, H, S, T, threading, tieUp, treadling, warpColors, weftColors, {
      thickness: 0.9,
      sett: 0.05,
      twist: 0.42,
      lightAngle: 32,
    });
  }

  if (key === "houndstooth") {
    const W = 24;
    const H = 24;
    const S = 4;
    const T = 4;
    const threading = makeEmptyMatrix(S, W);
    const tieUp = makeEmptyMatrix(S, T);
    const treadling = makeEmptyMatrix(H, T);
    for (let c = 0; c < W; c++) threading[c % 4][c] = 1;
    for (let t = 0; t < 4; t++) {
      tieUp[t][t] = 1;
      tieUp[(t + 1) % 4][t] = 1;
    }
    for (let r = 0; r < H; r++) treadling[r][r % 4] = 1;
    const warpColors = Array.from({ length: W }, (_, c) =>
      Math.floor(c / 4) % 2 === 0 ? "#1e1c1a" : "#f2ece0",
    );
    const weftColors = Array.from({ length: H }, (_, r) =>
      Math.floor(r / 4) % 2 === 0 ? "#1e1c1a" : "#f2ece0",
    );
    return presetShell(key, "千鸟格", W, H, S, T, threading, tieUp, treadling, warpColors, weftColors, {
      thickness: 0.86,
      sett: 0.1,
      twist: 0.76,
      lightAngle: 38,
    });
  }

  if (key === "tartan") {
    const W = 32;
    const H = 32;
    const S = 4;
    const T = 4;
    const threading = makeEmptyMatrix(S, W);
    const tieUp = makeEmptyMatrix(S, T);
    const treadling = makeEmptyMatrix(H, T);
    for (let c = 0; c < W; c++) threading[c % 4][c] = 1;
    for (let t = 0; t < 4; t++) {
      tieUp[t][t] = 1;
      tieUp[(t + 1) % 4][t] = 1;
    }
    for (let r = 0; r < H; r++) treadling[r][r % 4] = 1;
    const R = "#9b1e22";
    const G = "#1d4b37";
    const B = "#1c2942";
    const Y = "#d9a426";
    const WH = "#f2ece0";
    const sett32 = [
      R, R, R, R, R, R, G, G, G, G, B, B, WH, Y, B, B, B, B, Y, WH, B, B, G, G, G, G, R, R, R, R, R, R,
    ];
    return presetShell(key, "苏格兰格纹", W, H, S, T, threading, tieUp, treadling, sett32.slice(), sett32.slice(), {
      thickness: 0.85,
      sett: 0.11,
      twist: 0.74,
      lightAngle: 40,
    });
  }

  const W = 32;
  const H = 32;
  const S = 16;
  const T = 16;
  const threading = makeEmptyMatrix(S, W);
  const tieUp = makeEmptyMatrix(S, T);
  const treadling = makeEmptyMatrix(H, T);
  for (let c = 0; c < W; c++) {
    const s = c < 16 ? c : 31 - c;
    threading[s][c] = 1;
  }
  for (let r = 0; r < H; r++) {
    const t = r < 16 ? r : 31 - r;
    treadling[r][t] = 1;
  }
  for (let s = 0; s < 16; s++) {
    for (let t = 0; t < 16; t++) {
      tieUp[s][t] = BROCADE_TIEUP[s][t] === "1" ? 1 : 0;
    }
  }
  const warpColors = Array.from({ length: W }, (_, c) => (c % 16 === 0 || c % 16 === 15 ? "#a32329" : "#8f1d24"));
  const weftColors = Array.from({ length: H }, (_, r) => {
    const m = r % 4;
    if (m === 1 || m === 2) return "#d6ae4b";
    return "#1a1d26";
  });
  return presetShell(key, "云锦提花", W, H, S, T, threading, tieUp, treadling, warpColors, weftColors, {
    thickness: 0.84,
    sett: 0.12,
    twist: 0.78,
    lightAngle: 38,
  });
}

function presetShell(
  key,
  name,
  warpCount,
  weftCount,
  shafts,
  treadles,
  threading,
  tieUp,
  treadling,
  warpColors,
  weftColors,
  physics,
) {
  return {
    key,
    name,
    warpCount,
    weftCount,
    shafts,
    treadles,
    threading,
    tieUp,
    treadling,
    warpColors,
    weftColors,
    physics,
  };
}

export function listPresetKeys() {
  return PRESET_KEYS.slice();
}