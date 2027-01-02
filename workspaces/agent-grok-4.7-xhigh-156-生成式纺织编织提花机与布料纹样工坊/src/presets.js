(function (root) {
  "use strict";

  const Core = root.LoomCore;

  const CLOUD_MOTIF = [
    "0000111100001100",
    "0001111110011110",
    "0011111111111111",
    "0011111111011110",
    "0001111110001100",
    "0110011000000000",
    "1111000000011110",
    "1111100000111111",
    "0111110000011110",
    "0001100000001100",
    "0000000111100000",
    "0000001111110000",
    "0000011111111000",
    "0000001111110000",
    "0001100111100110",
    "0011110000001111",
  ];

  function straightThreading(shafts, ends) {
    const t = Core.matrix(shafts, ends, 0);
    for (let c = 0; c < ends; c++) t[c % shafts][c] = 1;
    return t;
  }

  function pointThreading(shafts, ends) {
    const t = Core.matrix(shafts, ends, 0);
    const span = shafts * 2 - 2;
    for (let c = 0; c < ends; c++) {
      const m = c % span;
      const s = m < shafts ? m : span - m;
      t[s][c] = 1;
    }
    return t;
  }

  function twillTieup(shafts, rise) {
    const tie = Core.matrix(shafts, shafts, 0);
    for (let t = 0; t < shafts; t++) {
      for (let k = 0; k < rise; k++) tie[t][(t + k) % shafts] = 1;
    }
    return tie;
  }

  function colorsRepeat(n, palette) {
    const out = new Array(n);
    for (let i = 0; i < n; i++) out[i] = palette[i % palette.length];
    return out;
  }

  function blocks(n, pairs) {
    const seq = [];
    for (let i = 0; i < pairs.length; i++) {
      for (let k = 0; k < pairs[i][1]; k++) seq.push(pairs[i][0]);
    }
    return colorsRepeat(n, seq);
  }

  function metalFlags(colors, goldHex) {
    return colors.map((hex) => (hex.toLowerCase() === goldHex.toLowerCase() ? 1 : 0));
  }

  function buildPreset(key) {
    if (key === "plain") {
      const ends = 24;
      const picks = 24;
      const shafts = 2;
      const treadles = 2;
      const threading = straightThreading(2, ends);
      const tieup = [
        [1, 0],
        [0, 1],
      ];
      const treadling = Core.zeros(picks, 0).map((_, r) => r % 2);
      const warpColors = colorsRepeat(ends, ["#d8cbb4", "#cfc0a6"]);
      const weftColors = colorsRepeat(picks, ["#e7dcc8", "#ddd0ba"]);
      return Core.createDraft({
        name: "平纹",
        preset: "plain",
        ends,
        picks,
        shafts,
        treadles,
        threading,
        tieup,
        treadling,
        warpColors,
        weftColors,
        physics: { thickness: 0.8, sett: 0.18, twist: 0.62, lightAngle: 36 },
      });
    }

    if (key === "twill") {
      const ends = 24;
      const picks = 24;
      const shafts = 4;
      const treadles = 4;
      const threading = straightThreading(4, ends);
      const tieup = twillTieup(4, 2);
      const treadling = Core.zeros(picks, 0).map((_, r) => r % 4);
      const warpColors = Core.zeros(ends, "#1f3b5c");
      const weftColors = Core.zeros(picks, "#efe6d4");
      return Core.createDraft({
        name: "2/2 斜纹",
        preset: "twill",
        ends,
        picks,
        shafts,
        treadles,
        threading,
        tieup,
        treadling,
        warpColors,
        weftColors,
        physics: { thickness: 0.9, sett: 0.08, twist: 0.82, lightAngle: 42 },
      });
    }

    if (key === "satin") {
      const ends = 30;
      const picks = 30;
      const shafts = 5;
      const treadles = 5;
      const threading = straightThreading(5, ends);
      const tieup = Core.matrix(5, 5, 1);
      for (let t = 0; t < 5; t++) {
        const sink = (t * 2) % 5;
        tieup[t][sink] = 0;
      }
      const treadling = Core.zeros(picks, 0).map((_, r) => r % 5);
      const silk = ["#f0e2d4", "#e7d0c4", "#dcb8b0", "#e7d0c4"];
      const warpColors = colorsRepeat(ends, silk);
      const weftColors = colorsRepeat(picks, ["#6a4554", "#543646", "#6a4554", "#4a3040", "#5c3c4c"]);
      return Core.createDraft({
        name: "五枚二飞缎纹",
        preset: "satin",
        ends,
        picks,
        shafts,
        treadles,
        threading,
        tieup,
        treadling,
        warpColors,
        weftColors,
        physics: { thickness: 0.92, sett: 0.05, twist: 0.38, lightAngle: 30 },
      });
    }

    if (key === "houndstooth") {
      const ends = 32;
      const picks = 32;
      const shafts = 4;
      const treadles = 4;
      const threading = straightThreading(4, ends);
      const tieup = twillTieup(4, 2);
      const treadling = Core.zeros(picks, 0).map((_, r) => r % 4);
      const warpColors = blocks(ends, [
        ["#1b1916", 4],
        ["#f0e8d8", 4],
      ]);
      const weftColors = blocks(picks, [
        ["#1b1916", 4],
        ["#f0e8d8", 4],
      ]);
      return Core.createDraft({
        name: "千鸟格",
        preset: "houndstooth",
        ends,
        picks,
        shafts,
        treadles,
        threading,
        tieup,
        treadling,
        warpColors,
        weftColors,
        physics: { thickness: 0.86, sett: 0.1, twist: 0.76, lightAngle: 38 },
      });
    }

    if (key === "tartan") {
      const ends = 40;
      const picks = 40;
      const shafts = 4;
      const treadles = 4;
      const threading = straightThreading(4, ends);
      const tieup = twillTieup(4, 2);
      const treadling = Core.zeros(picks, 0).map((_, r) => r % 4);
      const sett = [
        ["#8e1c22", 6],
        ["#1a1714", 2],
        ["#1d4a34", 8],
        ["#c9a227", 2],
        ["#1c2944", 4],
        ["#c9a227", 2],
        ["#1d4a34", 8],
        ["#1a1714", 2],
        ["#8e1c22", 6],
      ];
      const warpColors = blocks(ends, sett);
      const weftColors = blocks(picks, sett);
      return Core.createDraft({
        name: "苏格兰格纹",
        preset: "tartan",
        ends,
        picks,
        shafts,
        treadles,
        threading,
        tieup,
        treadling,
        warpColors,
        weftColors,
        physics: { thickness: 0.85, sett: 0.11, twist: 0.74, lightAngle: 40 },
      });
    }

    const ends = 32;
    const picks = 32;
    const shafts = 16;
    const treadles = 16;
    const threading = pointThreading(16, ends);
    const tieup = Core.matrix(16, 16, 0);
    for (let t = 0; t < 16; t++) {
      const row = CLOUD_MOTIF[t];
      for (let s = 0; s < 16; s++) tieup[t][s] = row[s] === "1" ? 1 : 0;
    }
    const treadling = Core.zeros(picks, 0).map((_, r) => {
      const m = r % 30;
      return m < 16 ? m : 30 - m;
    });
    const gold = "#d4af57";
    const warpColors = colorsRepeat(ends, ["#8f1d24", "#7a1820", "#8f1d24", "#9a242c"]);
    const weftColors = Core.zeros(picks, "#1a1d26");
    for (let r = 0; r < picks; r++) {
      weftColors[r] = r % 8 === 3 ? gold : "#1a1d26";
    }
    return Core.createDraft({
      name: "云锦提花",
      preset: "brocade",
      ends,
      picks,
      shafts,
      treadles,
      threading,
      tieup,
      treadling,
      warpColors,
      weftColors,
      metallicWeft: metalFlags(weftColors, gold),
      physics: { thickness: 0.84, sett: 0.1, twist: 0.55, lightAngle: 34 },
    });
  }

  const PRESET_LIST = [
    { key: "plain", name: "平纹" },
    { key: "twill", name: "2/2 斜纹" },
    { key: "satin", name: "五枚二飞缎纹" },
    { key: "houndstooth", name: "千鸟格" },
    { key: "tartan", name: "苏格兰格纹" },
    { key: "brocade", name: "云锦提花" },
  ];

  const api = { buildPreset, PRESET_LIST, CLOUD_MOTIF };
  root.LoomPresets = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
