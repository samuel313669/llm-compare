(function (global) {
  "use strict";

  const TF = global.TopoFloodCore;

  // bits: 1=tl, 2=tr, 4=br, 8=bl ; edges: T, R, B, L
  const TABLE = [
    [],
    [["L", "B"]],
    [["B", "R"]],
    [["L", "R"]],
    [["T", "R"]],
    [["L", "T"], ["B", "R"]],
    [["T", "B"]],
    [["L", "T"]],
    [["L", "T"]],
    [["T", "B"]],
    [["L", "B"], ["T", "R"]],
    [["T", "R"]],
    [["L", "R"]],
    [["B", "R"]],
    [["L", "B"]],
    [],
  ];

  function lerpEdge(z0, z1, level) {
    const d = z1 - z0;
    if (Math.abs(d) < 1e-9) return 0.5;
    return TF.clamp((level - z0) / d, 0, 1);
  }

  function edgePoint(x, y, edge, tl, tr, br, bl, level) {
    if (edge === "T") return { x: x + lerpEdge(tl, tr, level), y: y };
    if (edge === "R") return { x: x + 1, y: y + lerpEdge(tr, br, level) };
    if (edge === "B") return { x: x + lerpEdge(bl, br, level), y: y + 1 };
    return { x: x, y: y + lerpEdge(tl, bl, level) };
  }

  function keyOf(p) {
    return (Math.round(p.x * 200) / 200).toFixed(3) + "," + (Math.round(p.y * 200) / 200).toFixed(3);
  }

  function stitch(segments) {
    const unused = segments.map(function (s, i) {
      return i;
    });
    const adj = new Map();
    function add(k, idx, end) {
      if (!adj.has(k)) adj.set(k, []);
      adj.get(k).push({ idx: idx, end: end });
    }
    for (let i = 0; i < segments.length; i++) {
      add(keyOf(segments[i][0]), i, 0);
      add(keyOf(segments[i][1]), i, 1);
    }
    const used = new Uint8Array(segments.length);
    const lines = [];

    function walk(startIdx, startEnd) {
      const line = [];
      let idx = startIdx;
      let end = startEnd;
      while (idx != null && !used[idx]) {
        used[idx] = 1;
        const seg = segments[idx];
        const a = end === 0 ? seg[0] : seg[1];
        const b = end === 0 ? seg[1] : seg[0];
        if (!line.length) line.push(a);
        line.push(b);
        const nexts = adj.get(keyOf(b)) || [];
        idx = null;
        for (let n = 0; n < nexts.length; n++) {
          if (!used[nexts[n].idx]) {
            idx = nexts[n].idx;
            end = nexts[n].end;
            break;
          }
        }
      }
      return line;
    }

    for (let i = 0; i < unused.length; i++) {
      if (used[i]) continue;
      const line = walk(i, 0);
      if (line.length >= 2) lines.push(line);
    }
    return lines;
  }

  function extractLevel(dem, level) {
    const n = TF.N;
    const segments = [];
    for (let y = 0; y < n - 1; y++) {
      for (let x = 0; x < n - 1; x++) {
        const tl = dem[y * n + x];
        const tr = dem[y * n + x + 1];
        const br = dem[(y + 1) * n + x + 1];
        const bl = dem[(y + 1) * n + x];
        let c = 0;
        if (tl >= level) c |= 1;
        if (tr >= level) c |= 2;
        if (br >= level) c |= 4;
        if (bl >= level) c |= 8;
        const pairs = TABLE[c];
        for (let p = 0; p < pairs.length; p++) {
          const a = edgePoint(x, y, pairs[p][0], tl, tr, br, bl, level);
          const b = edgePoint(x, y, pairs[p][1], tl, tr, br, bl, level);
          segments.push([a, b]);
        }
      }
    }
    return { level: level, segments: segments, lines: stitch(segments) };
  }

  TF.rebuildContours = function (state) {
    const zmin = Math.ceil(state.elevMin / TF.MINOR_CONTOUR) * TF.MINOR_CONTOUR;
    const zmax = Math.floor(state.elevMax / TF.MINOR_CONTOUR) * TF.MINOR_CONTOUR;
    const minor = [];
    const major = [];
    const labels = [];
    for (let z = zmin; z <= zmax; z += TF.MINOR_CONTOUR) {
      const pack = extractLevel(state.dem, z);
      if (!pack.segments.length) continue;
      if (Math.abs(z / TF.MAJOR_CONTOUR - Math.round(z / TF.MAJOR_CONTOUR)) < 1e-6) {
        major.push(pack);
        for (let li = 0; li < pack.lines.length; li++) {
          const line = pack.lines[li];
          if (line.length < 8) continue;
          const mid = line[Math.floor(line.length * 0.45)];
          labels.push({ x: mid.x, y: mid.y, text: String(Math.round(z)), level: z });
        }
      } else {
        minor.push(pack);
      }
    }
    state.contours = { minor: minor, major: major, labels: labels };
    return state.contours;
  };

  TF.extractLevel = extractLevel;
})(window);
