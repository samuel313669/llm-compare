(function (root) {
  "use strict";

  const MIN_SHAFTS = 2;
  const MAX_SHAFTS = 16;
  const MIN_ENDS = 4;
  const MAX_ENDS = 64;
  const MIN_PICKS = 4;
  const MAX_PICKS = 64;

  function clampInt(v, lo, hi) {
    const n = Math.round(Number(v));
    if (!Number.isFinite(n)) return lo;
    return Math.max(lo, Math.min(hi, n));
  }

  function zeros(n, fill) {
    const a = new Array(n);
    for (let i = 0; i < n; i++) a[i] = fill;
    return a;
  }

  function matrix(rows, cols, fill) {
    const m = new Array(rows);
    for (let r = 0; r < rows; r++) m[r] = zeros(cols, fill);
    return m;
  }

  function cloneMatrix(m) {
    return m.map((row) => row.slice());
  }

  function cloneDraft(d) {
    return {
      name: d.name,
      preset: d.preset,
      ends: d.ends,
      picks: d.picks,
      shafts: d.shafts,
      treadles: d.treadles,
      threading: cloneMatrix(d.threading),
      tieup: cloneMatrix(d.tieup),
      treadling: d.treadling.slice(),
      warpColors: d.warpColors.slice(),
      weftColors: d.weftColors.slice(),
      metallicWarp: d.metallicWarp ? d.metallicWarp.slice() : zeros(d.ends, 0),
      metallicWeft: d.metallicWeft ? d.metallicWeft.slice() : zeros(d.picks, 0),
      physics: Object.assign({}, d.physics),
    };
  }

  function emptyThreading(shafts, ends) {
    const t = matrix(shafts, ends, 0);
    for (let c = 0; c < ends; c++) t[c % shafts][c] = 1;
    return t;
  }

  function createDraft(opts) {
    const ends = clampInt(opts.ends ?? 16, MIN_ENDS, MAX_ENDS);
    const picks = clampInt(opts.picks ?? 16, MIN_PICKS, MAX_PICKS);
    const shafts = clampInt(opts.shafts ?? 4, MIN_SHAFTS, MAX_SHAFTS);
    const treadles = clampInt(opts.treadles ?? 4, MIN_SHAFTS, MAX_SHAFTS);
    const warpColor = opts.warpColor || "#d9cbb3";
    const weftColor = opts.weftColor || "#efe6d6";
    return {
      name: opts.name || "未命名织谱",
      preset: opts.preset || "custom",
      ends,
      picks,
      shafts,
      treadles,
      threading: opts.threading ? cloneMatrix(opts.threading) : emptyThreading(shafts, ends),
      tieup: opts.tieup ? cloneMatrix(opts.tieup) : matrix(treadles, shafts, 0),
      treadling: opts.treadling ? opts.treadling.slice() : zeros(picks, 0).map((_, r) => r % treadles),
      warpColors: opts.warpColors ? opts.warpColors.slice() : zeros(ends, warpColor),
      weftColors: opts.weftColors ? opts.weftColors.slice() : zeros(picks, weftColor),
      metallicWarp: opts.metallicWarp ? opts.metallicWarp.slice() : zeros(ends, 0),
      metallicWeft: opts.metallicWeft ? opts.metallicWeft.slice() : zeros(picks, 0),
      physics: Object.assign(
        { thickness: 0.82, sett: 0.16, twist: 0.7, lightAngle: 38 },
        opts.physics || {}
      ),
    };
  }

  function shaftOfEnd(threading, c) {
    for (let s = 0; s < threading.length; s++) {
      if (threading[s][c]) return s;
    }
    return 0;
  }

  function setThreading(draft, end, shaft) {
    const c = clampInt(end, 0, draft.ends - 1);
    const s = clampInt(shaft, 0, draft.shafts - 1);
    for (let i = 0; i < draft.shafts; i++) draft.threading[i][c] = i === s ? 1 : 0;
  }

  function setTreadling(draft, pick, treadle) {
    const r = clampInt(pick, 0, draft.picks - 1);
    draft.treadling[r] = clampInt(treadle, 0, draft.treadles - 1);
  }

  function setTieup(draft, treadle, shaft, value) {
    const t = clampInt(treadle, 0, draft.treadles - 1);
    const s = clampInt(shaft, 0, draft.shafts - 1);
    draft.tieup[t][s] = value ? 1 : 0;
  }

  function toggleTieup(draft, treadle, shaft) {
    const t = clampInt(treadle, 0, draft.treadles - 1);
    const s = clampInt(shaft, 0, draft.shafts - 1);
    draft.tieup[t][s] = draft.tieup[t][s] ? 0 : 1;
  }

  /**
   * Drawdown[r, c] = OR_s (TieUp[treadle[r], s] AND Threading[s, c])
   * 1 = warp on top (black cell), 0 = weft on top (white cell).
   */
  function computeDrawdown(draft) {
    const { ends, picks, shafts, threading, tieup, treadling } = draft;
    const dd = matrix(picks, ends, 0);
    let warpUp = 0;
    for (let r = 0; r < picks; r++) {
      const t = treadling[r];
      const lifted = tieup[t] || zeros(shafts, 0);
      for (let c = 0; c < ends; c++) {
        let up = 0;
        for (let s = 0; s < shafts; s++) {
          if (lifted[s] && threading[s][c]) {
            up = 1;
            break;
          }
        }
        dd[r][c] = up;
        warpUp += up;
      }
    }
    const total = ends * picks;
    return {
      drawdown: dd,
      warpUpRatio: total ? warpUp / total : 0.5,
      weftUpRatio: total ? 1 - warpUp / total : 0.5,
    };
  }

  function analyzeFloats(drawdown, threshold) {
    const picks = drawdown.length;
    const ends = drawdown[0] ? drawdown[0].length : 0;
    const hazard = matrix(picks, ends, 0);
    const limit = Math.max(1, threshold | 0);
    let maxWarp = 0;
    let maxWeft = 0;
    let hazardCount = 0;

    function markRun(cells, run, kindMax) {
      if (run > kindMax.v) kindMax.v = run;
      if (run > limit) {
        for (let i = 0; i < cells.length; i++) {
          const p = cells[i];
          if (!hazard[p.r][p.c]) {
            hazard[p.r][p.c] = 1;
            hazardCount++;
          }
        }
      }
    }

    const warpMax = { v: 0 };
    for (let c = 0; c < ends; c++) {
      let run = 0;
      let cells = [];
      let seenBreak = false;
      for (let r = 0; r < picks; r++) {
        if (drawdown[r][c] === 1) {
          run++;
          cells.push({ r, c });
        } else {
          seenBreak = true;
          if (run) markRun(cells, run, warpMax);
          run = 0;
          cells = [];
        }
      }
      if (run) {
        if (!seenBreak) {
          markRun(cells, run, warpMax);
        } else {
          let wrap = run;
          const wrapCells = cells.slice();
          for (let r = 0; r < picks && drawdown[r][c] === 1; r++) {
            wrap++;
            wrapCells.push({ r, c });
          }
          markRun(wrapCells, wrap, warpMax);
        }
      }
    }
    maxWarp = warpMax.v;

    const weftMax = { v: 0 };
    for (let r = 0; r < picks; r++) {
      let run = 0;
      let cells = [];
      let seenBreak = false;
      for (let c = 0; c < ends; c++) {
        if (drawdown[r][c] === 0) {
          run++;
          cells.push({ r, c });
        } else {
          seenBreak = true;
          if (run) markRun(cells, run, weftMax);
          run = 0;
          cells = [];
        }
      }
      if (run) {
        if (!seenBreak) {
          markRun(cells, run, weftMax);
        } else {
          let wrap = run;
          const wrapCells = cells.slice();
          for (let c = 0; c < ends && drawdown[r][c] === 0; c++) {
            wrap++;
            wrapCells.push({ r, c });
          }
          markRun(wrapCells, wrap, weftMax);
        }
      }
    }
    maxWeft = weftMax.v;

    return { hazard, maxWarp, maxWeft, maxFloat: Math.max(maxWarp, maxWeft), hazardCount };
  }

  function resizeDraft(draft, next) {
    const ends = clampInt(next.ends ?? draft.ends, MIN_ENDS, MAX_ENDS);
    const picks = clampInt(next.picks ?? draft.picks, MIN_PICKS, MAX_PICKS);
    const shafts = clampInt(next.shafts ?? draft.shafts, MIN_SHAFTS, MAX_SHAFTS);
    const treadles = clampInt(next.treadles ?? draft.treadles, MIN_SHAFTS, MAX_SHAFTS);

    const threading = matrix(shafts, ends, 0);
    for (let c = 0; c < ends; c++) {
      let shaft = 0;
      if (c < draft.ends) {
        shaft = shaftOfEnd(draft.threading, c);
        if (shaft >= shafts) shaft = shaft % shafts;
      } else {
        shaft = c % shafts;
      }
      threading[shaft][c] = 1;
    }

    const tieup = matrix(treadles, shafts, 0);
    for (let t = 0; t < treadles; t++) {
      for (let s = 0; s < shafts; s++) {
        if (t < draft.treadles && s < draft.shafts) tieup[t][s] = draft.tieup[t][s];
        else if (t === s) tieup[t][s] = 1;
      }
    }

    const treadling = zeros(picks, 0);
    for (let r = 0; r < picks; r++) {
      if (r < draft.picks) treadling[r] = Math.min(draft.treadling[r], treadles - 1);
      else treadling[r] = r % treadles;
    }

    const warpColors = zeros(ends, draft.warpColors[0] || "#d9cbb3");
    const metallicWarp = zeros(ends, 0);
    for (let c = 0; c < ends; c++) {
      warpColors[c] = draft.warpColors[c % draft.ends];
      metallicWarp[c] = draft.metallicWarp[c % draft.ends] || 0;
    }
    const weftColors = zeros(picks, draft.weftColors[0] || "#efe6d6");
    const metallicWeft = zeros(picks, 0);
    for (let r = 0; r < picks; r++) {
      weftColors[r] = draft.weftColors[r % draft.picks];
      metallicWeft[r] = draft.metallicWeft[r % draft.picks] || 0;
    }

    draft.ends = ends;
    draft.picks = picks;
    draft.shafts = shafts;
    draft.treadles = treadles;
    draft.threading = threading;
    draft.tieup = tieup;
    draft.treadling = treadling;
    draft.warpColors = warpColors;
    draft.weftColors = weftColors;
    draft.metallicWarp = metallicWarp;
    draft.metallicWeft = metallicWeft;
    draft.preset = "custom";
    return draft;
  }

  function rotateArray(arr, delta) {
    const n = arr.length;
    if (!n) return arr;
    const k = ((delta % n) + n) % n;
    return arr.slice(k).concat(arr.slice(0, k));
  }

  function shiftWarp(draft, delta) {
    const n = draft.ends;
    const k = ((delta % n) + n) % n;
    if (!k) return;
    for (let s = 0; s < draft.shafts; s++) draft.threading[s] = rotateArray(draft.threading[s], k);
    draft.warpColors = rotateArray(draft.warpColors, k);
    draft.metallicWarp = rotateArray(draft.metallicWarp, k);
    draft.preset = "custom";
  }

  function shiftWeft(draft, delta) {
    const n = draft.picks;
    const k = ((delta % n) + n) % n;
    if (!k) return;
    draft.treadling = rotateArray(draft.treadling, k);
    draft.weftColors = rotateArray(draft.weftColors, k);
    draft.metallicWeft = rotateArray(draft.metallicWeft, k);
    draft.preset = "custom";
  }

  function flipHorizontal(draft) {
    for (let s = 0; s < draft.shafts; s++) draft.threading[s].reverse();
    draft.warpColors.reverse();
    draft.metallicWarp.reverse();
    draft.preset = "custom";
  }

  function flipVertical(draft) {
    draft.treadling.reverse();
    draft.weftColors.reverse();
    draft.metallicWeft.reverse();
    draft.preset = "custom";
  }

  function invertWeave(draft) {
    for (let t = 0; t < draft.treadles; t++) {
      for (let s = 0; s < draft.shafts; s++) draft.tieup[t][s] = draft.tieup[t][s] ? 0 : 1;
    }
    draft.preset = "custom";
  }

  function randomJacquard(draft, rng) {
    const rand = rng || Math.random;
    for (let c = 0; c < draft.ends; c++) {
      const s = Math.floor(rand() * draft.shafts);
      setThreading(draft, c, s);
    }
    for (let t = 0; t < draft.treadles; t++) {
      let any = 0;
      for (let s = 0; s < draft.shafts; s++) {
        const bit = rand() > 0.48 ? 1 : 0;
        draft.tieup[t][s] = bit;
        any += bit;
      }
      if (!any) draft.tieup[t][Math.floor(rand() * draft.shafts)] = 1;
      if (any === draft.shafts) draft.tieup[t][Math.floor(rand() * draft.shafts)] = 0;
    }
    for (let r = 0; r < draft.picks; r++) {
      draft.treadling[r] = Math.floor(rand() * draft.treadles);
    }
    draft.preset = "custom";
    draft.name = "随机提花";
  }

  function fillStripe(colors, metallic, periodA, periodB, colorA, colorB, metalA, metalB) {
    const a = Math.max(1, periodA | 0);
    const b = Math.max(0, periodB | 0);
    const period = a + b || 1;
    for (let i = 0; i < colors.length; i++) {
      const m = i % period;
      if (m < a) {
        colors[i] = colorA;
        metallic[i] = metalA ? 1 : 0;
      } else {
        colors[i] = colorB;
        metallic[i] = metalB ? 1 : 0;
      }
    }
  }

  function yarnStats(draft) {
    const map = new Map();
    function add(hex, metal) {
      const key = (hex || "#000000").toLowerCase() + (metal ? "*" : "");
      map.set(key, (map.get(key) || 0) + 1);
    }
    for (let c = 0; c < draft.ends; c++) add(draft.warpColors[c], draft.metallicWarp[c]);
    for (let r = 0; r < draft.picks; r++) add(draft.weftColors[r], draft.metallicWeft[r]);
    const total = draft.ends + draft.picks;
    const colors = [];
    map.forEach((count, key) => {
      const metallic = key.endsWith("*");
      const hex = metallic ? key.slice(0, -1) : key;
      colors.push({ hex, metallic, count, ratio: total ? count / total : 0 });
    });
    colors.sort((a, b) => b.count - a.count);
    return colors;
  }

  function serializeDraft(draft) {
    return {
      version: 1,
      name: draft.name,
      preset: draft.preset,
      ends: draft.ends,
      picks: draft.picks,
      shafts: draft.shafts,
      treadles: draft.treadles,
      threading: cloneMatrix(draft.threading),
      tieup: cloneMatrix(draft.tieup),
      treadling: draft.treadling.slice(),
      warpColors: draft.warpColors.slice(),
      weftColors: draft.weftColors.slice(),
      metallicWarp: draft.metallicWarp.slice(),
      metallicWeft: draft.metallicWeft.slice(),
      physics: Object.assign({}, draft.physics),
    };
  }

  function parseDraft(raw) {
    if (!raw || typeof raw !== "object") throw new Error("无效织谱 JSON");
    const ends = clampInt(raw.ends, MIN_ENDS, MAX_ENDS);
    const picks = clampInt(raw.picks, MIN_PICKS, MAX_PICKS);
    const shafts = clampInt(raw.shafts, MIN_SHAFTS, MAX_SHAFTS);
    const treadles = clampInt(raw.treadles, MIN_SHAFTS, MAX_SHAFTS);
    const draft = createDraft({
      name: raw.name || "导入织谱",
      preset: raw.preset || "custom",
      ends,
      picks,
      shafts,
      treadles,
      physics: raw.physics,
    });
    if (Array.isArray(raw.threading) && raw.threading.length === shafts) {
      draft.threading = raw.threading.map((row) => {
        const out = zeros(ends, 0);
        for (let c = 0; c < ends; c++) out[c] = row[c] ? 1 : 0;
        return out;
      });
      for (let c = 0; c < ends; c++) {
        if (shaftOfEnd(draft.threading, c) === 0 && !draft.threading[0][c]) {
          let found = false;
          for (let s = 0; s < shafts; s++) if (draft.threading[s][c]) found = true;
          if (!found) draft.threading[c % shafts][c] = 1;
        }
      }
    }
    if (Array.isArray(raw.tieup) && raw.tieup.length === treadles) {
      draft.tieup = raw.tieup.map((row) => {
        const out = zeros(shafts, 0);
        for (let s = 0; s < shafts; s++) out[s] = row[s] ? 1 : 0;
        return out;
      });
    }
    if (Array.isArray(raw.treadling)) {
      for (let r = 0; r < picks; r++) {
        draft.treadling[r] = clampInt(raw.treadling[r] ?? 0, 0, treadles - 1);
      }
    }
    if (Array.isArray(raw.warpColors)) {
      for (let c = 0; c < ends; c++) draft.warpColors[c] = raw.warpColors[c] || draft.warpColors[c];
    }
    if (Array.isArray(raw.weftColors)) {
      for (let r = 0; r < picks; r++) draft.weftColors[r] = raw.weftColors[r] || draft.weftColors[r];
    }
    if (Array.isArray(raw.metallicWarp)) {
      for (let c = 0; c < ends; c++) draft.metallicWarp[c] = raw.metallicWarp[c] ? 1 : 0;
    }
    if (Array.isArray(raw.metallicWeft)) {
      for (let r = 0; r < picks; r++) draft.metallicWeft[r] = raw.metallicWeft[r] ? 1 : 0;
    }
    return draft;
  }

  const api = {
    MIN_SHAFTS,
    MAX_SHAFTS,
    MIN_ENDS,
    MAX_ENDS,
    MIN_PICKS,
    MAX_PICKS,
    clampInt,
    zeros,
    matrix,
    cloneDraft,
    createDraft,
    shaftOfEnd,
    setThreading,
    setTreadling,
    setTieup,
    toggleTieup,
    computeDrawdown,
    analyzeFloats,
    resizeDraft,
    shiftWarp,
    shiftWeft,
    flipHorizontal,
    flipVertical,
    invertWeave,
    randomJacquard,
    fillStripe,
    yarnStats,
    serializeDraft,
    parseDraft,
  };

  root.LoomCore = api;
  if (typeof module !== "undefined" && module.exports) module.exports = api;
})(typeof globalThis !== "undefined" ? globalThis : this);
