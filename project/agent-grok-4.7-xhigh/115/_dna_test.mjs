const DEG = Math.PI / 180;
function P(x, y) { return { x, y }; }
function rot(p, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return P(p.x * c - p.y * s, p.x * s + p.y * c);
}
function dist(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }

function purine(type) {
  const atoms = [];
  const add = (el, name, p) => { atoms.push({ el, name, x: p.x, y: p.y }); return atoms.length - 1; };
  const r6 = 1.36;
  const py = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + i * Math.PI / 3;
    py.push(P(r6 * Math.cos(a), r6 * Math.sin(a)));
  }
  const N1 = add("N", "N1", py[0]);
  const C2 = add("C", "C2", py[1]);
  const N3 = add("N", "N3", py[2]);
  const C4 = add("C", "C4", py[3]);
  const C5 = add("C", "C5", py[4]);
  const C6 = add("C", "C6", py[5]);
  function outward(p, L) {
    const L0 = Math.hypot(p.x, p.y) || 1;
    return P(p.x + p.x / L0 * L, p.y + p.y / L0 * L);
  }
  if (type === "A") add("N", "N6", outward(py[5], 1.34));
  else {
    add("O", "O6", outward(py[5], 1.23));
    add("N", "N2", outward(py[1], 1.34));
  }
  const c4 = py[3], c5 = py[4];
  const mid = P((c4.x + c5.x) / 2, (c4.y + c5.y) / 2);
  const out = P(mid.x, mid.y);
  function rotz(v, ang) { return P(v.x * Math.cos(ang) - v.y * Math.sin(ang), v.x * Math.sin(ang) + v.y * Math.cos(ang)); }
  const cand = [];
  for (const ang of [108, -108, 120, -120]) {
    const u = P(c5.x - c4.x, c5.y - c4.y);
    const L = Math.hypot(u.x, u.y);
    const p = P(c4.x + rotz(P(u.x / L, u.y / L), ang * DEG).x * 1.37, c4.y + rotz(P(u.x / L, u.y / L), ang * DEG).y * 1.37);
    cand.push({ p, score: (p.x - mid.x) * out.x + (p.y - mid.y) * out.y });
  }
  cand.sort((a, b) => b.score - a.score);
  const n9p = cand[0].p;
  const n7c = [];
  for (const ang of [108, -108, 120, -120]) {
    const u = P(c4.x - c5.x, c4.y - c5.y);
    const L = Math.hypot(u.x, u.y);
    const p = P(c5.x + rotz(P(u.x / L, u.y / L), ang * DEG).x * 1.38, c5.y + rotz(P(u.x / L, u.y / L), ang * DEG).y * 1.38);
    n7c.push({ p, score: (p.x - mid.x) * out.x + (p.y - mid.y) * out.y });
  }
  n7c.sort((a, b) => b.score - a.score);
  const n7p = n7c[0].p;
  const n9n7 = P(n7p.x - n9p.x, n7p.y - n9p.y);
  const midN = P((n9p.x + n7p.x) / 2, (n9p.y + n7p.y) / 2);
  let perp = P(-n9n7.y, n9n7.x);
  const Lp = Math.hypot(perp.x, perp.y) || 1;
  perp = P(perp.x / Lp, perp.y / Lp);
  if ((midN.x - mid.x) * perp.x + (midN.y - mid.y) * perp.y < 0) perp = P(-perp.x, -perp.y);
  const half = dist(n9p, n7p) / 2;
  const hC = Math.sqrt(Math.max(0.01, 1.34 * 1.34 - half * half));
  const c8p = P(midN.x + perp.x * hC, midN.y + perp.y * hC);
  console.log("  n9", n9p, "n7", n7p, "n9n7", dist(n9p, n7p).toFixed(3), "c8", c8p, "c8n9", dist(c8p, n9p).toFixed(3));
  add("N", "N9", n9p);
  add("N", "N7", n7p);
  add("C", "C8", c8p);
  const n9a = atoms.find(a => a.name === "N9");
  const sx = n9a.x, sy = n9a.y;
  for (const a of atoms) { a.x -= sx; a.y -= sy; }
  console.log(type, "pre-orient N9C8", dist(atoms.find(a => a.name === "N9"), atoms.find(a => a.name === "C8")).toFixed(3),
    "N7C8", dist(atoms.find(a => a.name === "N7"), atoms.find(a => a.name === "C8")).toFixed(3),
    "C4N9", dist(atoms.find(a => a.name === "C4"), atoms.find(a => a.name === "N9")).toFixed(3));
  return atoms;
}

function pyrimidine(type) {
  const atoms = [];
  const add = (el, name, p) => { atoms.push({ el, name, x: p.x, y: p.y }); return atoms.length - 1; };
  const b = 1.37;
  const ring = [];
  for (let i = 0; i < 6; i++) ring.push(P(b * Math.cos(i * Math.PI / 3), b * Math.sin(i * Math.PI / 3)));
  const n1p = ring[0];
  for (let i = 0; i < 6; i++) ring[i] = P(ring[i].x - n1p.x, ring[i].y - n1p.y);
  add("N", "N1", ring[0]); add("C", "C2", ring[1]); add("N", "N3", ring[2]);
  add("C", "C4", ring[3]); add("C", "C5", ring[4]); add("C", "C6", ring[5]);
  const cx = ring.reduce((s, p) => s + p.x, 0) / 6;
  const cy = ring.reduce((s, p) => s + p.y, 0) / 6;
  function outward(p, L) {
    const dx = p.x - cx, dy = p.y - cy, L0 = Math.hypot(dx, dy) || 1;
    return P(p.x + dx / L0 * L, p.y + dy / L0 * L);
  }
  add("O", "O2", outward(ring[1], 1.22));
  if (type === "T") {
    add("O", "O4", outward(ring[3], 1.23));
    add("C", "C7", outward(ring[4], 1.50));
  } else add("N", "N4", outward(ring[3], 1.34));
  return atoms;
}

function orient(atoms, type) {
  const wcNames = { A: ["N1", "N6"], T: ["N3", "O4"], G: ["N2", "N1", "O6"], C: ["O2", "N3", "N4"] }[type];
  const wc = atoms.filter(a => wcNames.includes(a.name));
  const cx = wc.reduce((s, a) => s + a.x, 0) / wc.length;
  const cy = wc.reduce((s, a) => s + a.y, 0) / wc.length;
  const ang = Math.atan2(cy, cx);
  for (const a of atoms) {
    const p = rot(P(a.x, a.y), -ang);
    a.x = p.x; a.y = p.y;
  }
  const first = atoms.find(a => a.name === wcNames[0]);
  const last = atoms.find(a => a.name === wcNames[wcNames.length - 1]);
  if (first.y > last.y) for (const a of atoms) a.y = -a.y;
  return atoms;
}

function reach(atoms, type) {
  const wcNames = { A: ["N1", "N6"], T: ["N3", "O4"], G: ["N2", "N1", "O6"], C: ["O2", "N3", "N4"] }[type];
  return Math.max(...atoms.filter(a => wcNames.includes(a.name)).map(a => a.x));
}

const bases = {};
for (const t of ["A", "G", "C", "T"]) {
  bases[t] = orient(t === "A" || t === "G" ? purine(t) : pyrimidine(t), t);
  console.log(t, "reach", reach(bases[t], t).toFixed(2), bases[t].map(a => `${a.name}(${a.x.toFixed(2)},${a.y.toFixed(2)})`).join(" "));
}

function find(arr, n) { return arr.find(a => a.name === n); }
function pairDist(tA, tB, rC1, yShiftB = 0) {
  const gly = 1.47;
  function place(atoms, c1x, towardX, yShift) {
    const n0x = c1x + towardX * gly;
    return atoms.map(a => ({ ...a, X: n0x + towardX * a.x, Y: a.y + yShift }));
  }
  return { A: place(bases[tA], rC1, -1, 0), B: place(bases[tB], -rC1, 1, yShiftB) };
}
function hb(p, n1, n2) {
  const a = find(p.A, n1), b = find(p.B, n2);
  return Math.hypot(a.X - b.X, a.Y - b.Y);
}
function optimize(tA, tB, pairs) {
  let best = { err: 1e9 };
  for (let r = 5.2; r <= 7.6; r += 0.02) {
    for (let ys = -1.2; ys <= 1.2; ys += 0.04) {
      const p = pairDist(tA, tB, r, ys);
      const ds = pairs.map(([a, b]) => hb(p, a, b));
      const err = ds.reduce((s, d) => s + (d - 2.90) ** 2, 0);
      if (err < best.err) best = { err, r, ys, ds };
    }
  }
  return best;
}
console.log("AT opt", optimize("A", "T", [["N1", "N3"], ["N6", "O4"]]));
console.log("GC opt", optimize("C", "G", [["O2", "N2"], ["N3", "N1"], ["N4", "O6"]]));
console.log("TA opt", optimize("T", "A", [["N3", "N1"], ["O4", "N6"]]));
console.log("CG opt", optimize("G", "C", [["N2", "O2"], ["N1", "N3"], ["O6", "N4"]]));
