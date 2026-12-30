const DEG = Math.PI / 180;

function V(x = 0, y = 0, z = 0) { return { x, y, z }; }
function add(a, b) { return V(a.x + b.x, a.y + b.y, a.z + b.z); }
function sub(a, b) { return V(a.x - b.x, a.y - b.y, a.z - b.z); }
function mul(a, s) { return V(a.x * s, a.y * s, a.z * s); }
function dot(a, b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
function cross(a, b) { return V(a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x); }
function len(a) { return Math.hypot(a.x, a.y, a.z); }
function dist(a, b) { return len(sub(a, b)); }
function norm(a) { const l = len(a) || 1; return mul(a, 1 / l); }
function lerp(a, b, t) { return add(a, mul(sub(b, a), t)); }

function rotateAround(p, axis, ang) {
  const k = norm(axis);
  const c = Math.cos(ang), s = Math.sin(ang);
  return add(add(mul(p, c), mul(cross(k, p), s)), mul(k, dot(k, p) * (1 - c)));
}

function ortho(n) {
  const a = Math.abs(n.x) < 0.9 ? V(1, 0, 0) : V(0, 1, 0);
  return norm(cross(n, a));
}

function mol() {
  return { atoms: [], bonds: [], hbonds: [], aromaticRings: [] };
}
function addAtom(m, el, name, p, extra = {}) {
  m.atoms.push({ el, name, x: p.x, y: p.y, z: p.z, ...extra });
  return m.atoms.length - 1;
}
function addBond(m, a, b, order = 1, extra = {}) {
  m.bonds.push({ a, b, order, ...extra });
}
function pos(m, i) { const a = m.atoms[i]; return V(a.x, a.y, a.z); }

function tetraRemain(center, known) {
  // known: array of unit directions from center along existing bonds
  if (known.length === 1) {
    const d0 = known[0];
    const u = ortho(d0);
    const v = norm(cross(d0, u));
    const tilt = Math.acos(-1 / 3);
    const out = [];
    for (let k = 0; k < 3; k++) {
      const phi = k * 2 * Math.PI / 3;
      const radial = add(mul(u, Math.cos(phi)), mul(v, Math.sin(phi)));
      out.push(norm(add(mul(d0, Math.cos(tilt)), mul(radial, Math.sin(tilt)))));
    }
    return out;
  }
  if (known.length === 2) {
    const d0 = known[0], d1 = known[1];
    const bis = norm(mul(add(d0, d1), -1));
    const n = norm(cross(d0, d1));
    const half = Math.acos(-1 / 3) * 0.5;
    // place two dirs completing tetrahedron
    const open = Math.acos(Math.max(-1, Math.min(1, dot(d0, d1))));
    const target = Math.acos(-1 / 3);
    const outOfPlane = Math.sqrt(Math.max(0, (Math.cos(target) - Math.cos(open) * Math.cos(0)) ));
    const a = norm(add(mul(bis, Math.cos(0.61548)), mul(n, Math.sin(0.61548))));
    const b = norm(add(mul(bis, Math.cos(0.61548)), mul(n, -Math.sin(0.61548))));
    return [a, b];
  }
  if (known.length === 3) {
    return [norm(mul(add(add(known[0], known[1]), known[2]), -1))];
  }
  return [];
}

function addMethyl(m, parent, parentPos, awayDir, cName, hPrefix, bondLen = 1.47) {
  const cPos = add(parentPos, mul(norm(awayDir), bondLen));
  const c = addAtom(m, "C", cName, cPos);
  addBond(m, parent, c, 1);
  const dirs = tetraRemain(cPos, [mul(norm(awayDir), -1)]);
  dirs.forEach((d, i) => {
    const h = addAtom(m, "H", `${hPrefix}${i + 1}`, add(cPos, mul(d, 1.09)));
    addBond(m, c, h, 1);
  });
  return c;
}

function addH(m, parent, parentPos, dir, name, bondLen = 1.09) {
  const h = addAtom(m, "H", name, add(parentPos, mul(norm(dir), bondLen)));
  addBond(m, parent, h, 1);
  return h;
}

function stats(m) {
  const counts = {};
  for (const a of m.atoms) counts[a.el] = (counts[a.el] || 0) + 1;
  const formula = ["C", "H", "N", "O", "P", "S"].filter(e => counts[e]).map(e => e + (counts[e] > 1 ? counts[e] : "")).join("");
  return { n: m.atoms.length, bonds: m.bonds.length, formula, counts };
}

function bondLens(m) {
  return m.bonds.map(b => dist(pos(m, b.a), pos(m, b.b)));
}

function angle(m, i, j, k) {
  const a = sub(pos(m, i), pos(m, j));
  const b = sub(pos(m, k), pos(m, j));
  const c = dot(norm(a), norm(b));
  return Math.acos(Math.max(-1, Math.min(1, c))) / DEG;
}

// ---------- C60 ----------
function buildC60() {
  const m = mol();
  const phi = (1 + Math.sqrt(5)) / 2;
  const raw = [];
  for (const s1 of [-1, 1]) for (const s2 of [-1, 1]) {
    raw.push(V(0, s1, s2 * phi), V(s1, s2 * phi, 0), V(s2 * phi, 0, s1));
  }
  const ico = raw.map(p => norm(p));
  let minD = Infinity;
  for (let i = 0; i < ico.length; i++) for (let j = i + 1; j < ico.length; j++) minD = Math.min(minD, dist(ico[i], ico[j]));
  const verts = [];
  for (let i = 0; i < ico.length; i++) {
    for (let j = i + 1; j < ico.length; j++) {
      if (Math.abs(dist(ico[i], ico[j]) - minD) < 1e-6) {
        verts.push(lerp(ico[i], ico[j], 1 / 3), lerp(ico[i], ico[j], 2 / 3));
      }
    }
  }
  let nn = Infinity;
  for (let i = 0; i < verts.length; i++) for (let j = i + 1; j < verts.length; j++) nn = Math.min(nn, dist(verts[i], verts[j]));
  const scale = 1.45 / nn;
  verts.forEach((p, i) => addAtom(m, "C", `C${i + 1}`, mul(p, scale)));
  const adj = Array.from({ length: 60 }, () => []);
  for (let i = 0; i < 60; i++) for (let j = i + 1; j < 60; j++) {
    if (Math.abs(dist(pos(m, i), pos(m, j)) - 1.45) < 0.02) {
      addBond(m, i, j, 1);
      adj[i].push(j); adj[j].push(i);
    }
  }
  // faces
  const used = new Set();
  const faces = [];
  function key(a, b) { return a < b ? `${a}-${b}` : `${b}-${a}`; }
  for (let i = 0; i < 60; i++) {
    for (const j of adj[i]) {
      if (used.has(key(i, j) + "dir" + i)) continue;
      const face = [i];
      let prev = i, cur = j;
      for (let step = 0; step < 8; step++) {
        face.push(cur);
        used.add(key(prev, cur) + "dir" + prev);
        const nbrs = adj[cur].filter(n => n !== prev);
        const nrm = norm(pos(m, cur));
        let best = nbrs[0], bestScore = -Infinity;
        const incoming = norm(sub(pos(m, cur), pos(m, prev)));
        for (const n of nbrs) {
          const out = norm(sub(pos(m, n), pos(m, cur)));
          const score = dot(cross(incoming, out), nrm);
          if (score > bestScore) { bestScore = score; best = n; }
        }
        prev = cur; cur = best;
        if (cur === i) break;
      }
      const uniq = [...new Set(face)];
      if (uniq.length === 5 || uniq.length === 6) {
        const id = uniq.slice().sort((a, b) => a - b).join(",");
        if (!faces.find(f => f.id === id)) faces.push({ id, verts: uniq, n: uniq.length });
      }
    }
  }
  const pents = faces.filter(f => f.n === 5);
  const hexs = faces.filter(f => f.n === 6);
  const hexSet = hexs.map(f => new Set(f.verts));
  m.bonds.forEach(b => {
    const inHex = hexSet.filter(s => s.has(b.a) && s.has(b.b)).length;
    if (inHex === 2) { b.order = 2; b.aromatic = true; }
  });
  m.aromaticRings = hexs.map(f => f.verts);
  m._faces = { pents: pents.length, hexs: hexs.length, faces: faces.length };
  return m;
}

console.log("C60", stats(buildC60()), buildC60()._faces, "bond min/max", Math.min(...bondLens(buildC60())), Math.max(...bondLens(buildC60())));

// ---------- Caffeine planar ----------
function buildCaffeine() {
  const m = mol();
  // pyrimidine hexagon, bond ~1.38
  const r6 = 1.38;
  const py = [];
  for (let i = 0; i < 6; i++) {
    const a = Math.PI / 2 + i * Math.PI / 3;
    py.push(V(r6 * Math.cos(a), r6 * Math.sin(a), 0));
  }
  // labels around ring: N1, C2, N3, C4, C5, C6
  const N1 = addAtom(m, "N", "N1", py[0], { aromatic: true });
  const C2 = addAtom(m, "C", "C2", py[1], { aromatic: true });
  const N3 = addAtom(m, "N", "N3", py[2], { aromatic: true });
  const C4 = addAtom(m, "C", "C4", py[3], { aromatic: true });
  const C5 = addAtom(m, "C", "C5", py[4], { aromatic: true });
  const C6 = addAtom(m, "C", "C6", py[5], { aromatic: true });
  addBond(m, N1, C2, 1, { aromatic: true });
  addBond(m, C2, N3, 1, { aromatic: true });
  addBond(m, N3, C4, 1, { aromatic: true });
  addBond(m, C4, C5, 2, { aromatic: true });
  addBond(m, C5, C6, 1, { aromatic: true });
  addBond(m, C6, N1, 1, { aromatic: true });
  m.aromaticRings.push([N1, C2, N3, C4, C5, C6]);

  // carbonyls outward
  const c2o = norm(sub(py[1], V(0, 0, 0)));
  const O2 = addAtom(m, "O", "O2", add(py[1], mul(c2o, 1.22)));
  addBond(m, C2, O2, 2);
  const c6o = norm(sub(py[5], V(0, 0, 0)));
  const O6 = addAtom(m, "O", "O6", add(py[5], mul(c6o, 1.22)));
  addBond(m, C6, O6, 2);

  // imidazole fused on C4-C5
  const mid = mul(add(py[3], py[4]), 0.5);
  const out = norm(sub(mid, V(0, 0, 0)));
  const edge = sub(py[4], py[3]);
  const side = norm(cross(V(0, 0, 1), edge));
  const out2 = dot(side, out) > 0 ? side : mul(side, -1);
  // regular pentagon from shared edge C4-C5
  const el = dist(py[3], py[4]);
  const pentH = el * (Math.sqrt(5) + 1) / (2 * Math.sqrt(3) * 0.5) ; // placeholder
  // Use exact: two atoms N9 from C4 and N7 from C5, then C8
  const n9dir = norm(add(mul(out2, Math.cos(36 * DEG) * 0 + 1), mul(norm(sub(py[3], py[4])), 0)));
  // Place N9 by rotating C5-C4 outward by 108°? 
  // From C4, bond C4-C5, exterior for pentagon: rotate C4->C5 by -(180-108)= -72? Let's compute properly.
  const c4 = py[3], c5 = py[4];
  const v45 = norm(sub(c5, c4));
  const v54 = mul(v45, -1);
  // rotate around z
  function rotz(v, ang) { return V(v.x * Math.cos(ang) - v.y * Math.sin(ang), v.x * Math.sin(ang) + v.y * Math.cos(ang), 0); }
  // determine rotation sign so we go outward
  let s1 = rotz(mul(v45, -1), 108 * DEG); // from C4, reverse of C4->C5 is toward? wait from C4 incoming from? 
  // At C4, previous ring atom is N3 (py[2]), next is C5. For fused pentagon we leave the hexagon.
  // Interior hexagon angle 120, pentagon 108. Outward continuation.
  const n3 = py[2];
  const fromN3 = norm(sub(c4, n3));
  let n9p = add(c4, mul(rotz(norm(sub(c5, c4)), -120 * DEG), 1.37));
  if (dot(sub(n9p, mid), out) < 0) n9p = add(c4, mul(rotz(norm(sub(c5, c4)), 120 * DEG), 1.37));
  // Better: rotate the C4->C5 vector by ±108°? Let's search both 108 and 120.
  const cand = [];
  for (const ang of [108, -108, 120, -120, 72, -72]) {
    const p = add(c4, mul(rotz(norm(sub(c5, c4)), ang * DEG), 1.37));
    cand.push({ ang, p, out: dot(sub(p, mid), out) });
  }
  cand.sort((a, b) => b.out - a.out);
  n9p = cand[0].p;
  const n7cands = [];
  for (const ang of [108, -108, 120, -120, 72, -72]) {
    const p = add(c5, mul(rotz(norm(sub(c4, c5)), ang * DEG), 1.38));
    n7cands.push({ ang, p, out: dot(sub(p, mid), out) });
  }
  n7cands.sort((a, b) => b.out - a.out);
  const n7p = n7cands[0].p;
  const N9 = addAtom(m, "N", "N9", n9p, { aromatic: true });
  const N7 = addAtom(m, "N", "N7", n7p, { aromatic: true });
  // C8 between N7 and N9
  const n9n7 = sub(n7p, n9p);
  const midN = mul(add(n9p, n7p), 0.5);
  const perp = norm(cross(V(0, 0, 1), n9n7));
  const perpOut = dot(perp, out) > 0 ? perp : mul(perp, -1);
  const half = dist(n9p, n7p) / 2;
  const hC = Math.sqrt(Math.max(0.01, 1.34 * 1.34 - half * half));
  const c8p = add(midN, mul(perpOut, hC));
  const C8 = addAtom(m, "C", "C8", c8p, { aromatic: true });
  addBond(m, C4, N9, 1, { aromatic: true });
  addBond(m, C5, N7, 1, { aromatic: true });
  addBond(m, N7, C8, 1, { aromatic: true });
  addBond(m, C8, N9, 2, { aromatic: true });
  m.aromaticRings.push([C4, C5, N7, C8, N9]);

  addH(m, C8, c8p, sub(c8p, mid), "H8", 1.08);

  addMethyl(m, N1, py[0], sub(py[0], V(0, 0, 0)), "C1M", "H1M", 1.47);
  addMethyl(m, N3, py[2], sub(py[2], V(0, 0, 0)), "C3M", "H3M", 1.47);
  addMethyl(m, N7, n7p, sub(n7p, mid), "C7M", "H7M", 1.47);
  m._debug = { cand: cand[0], n7: n7cands[0], n9n7: dist(n9p, n7p), c8n7: dist(c8p, n7p), c8n9: dist(c8p, n9p), c4n9: dist(c4, n9p), c5n7: dist(c5, n7p) };
  return m;
}

const caf = buildCaffeine();
console.log("CAF", stats(caf), caf._debug);
console.log("CAF bonds", bondLens(caf).map(x => x.toFixed(3)).join(","));
console.log("CAF z range", Math.min(...caf.atoms.map(a => a.z)), Math.max(...caf.atoms.map(a => a.z)));
const names = Object.fromEntries(caf.atoms.map((a, i) => [a.name, i]));
console.log("CAF angles C4C5N7", angle(caf, names.C4, names.C5, names.N7).toFixed(1),
  "C5C4N9", angle(caf, names.C5, names.C4, names.N9).toFixed(1),
  "N7C8N9", angle(caf, names.N7, names.C8, names.N9).toFixed(1),
  "C5N7C8", angle(caf, names.C5, names.N7, names.C8).toFixed(1),
  "C4N9C8", angle(caf, names.C4, names.N9, names.C8).toFixed(1));

function buildAspirin() {
  const m = mol();
  const R = 1.397;
  const ring = [];
  for (let i = 0; i < 6; i++) {
    const a = -Math.PI / 2 + i * Math.PI / 3;
    ring.push(V(R * Math.cos(a), R * Math.sin(a), 0));
  }
  const Cidx = ring.map((p, i) => addAtom(m, "C", `C${i + 1}`, p, { aromatic: true }));
  for (let i = 0; i < 6; i++) addBond(m, Cidx[i], Cidx[(i + 1) % 6], i % 2 === 0 ? 2 : 1, { aromatic: true });
  m.aromaticRings.push(Cidx.slice());
  // benzene H on C3-C6
  for (let i = 2; i < 6; i++) {
    addH(m, Cidx[i], ring[i], ring[i], `H${i + 1}`, 1.08);
  }
  // carboxyl on C1, coplanar
  const c1 = ring[0];
  const out1 = norm(c1);
  const Ccarb = addAtom(m, "C", "C7", add(c1, mul(out1, 1.49)));
  addBond(m, Cidx[0], Ccarb, 1);
  const carbP = pos(m, Ccarb);
  const perp = V(-out1.y, out1.x, 0);
  const Ocarb = addAtom(m, "O", "O7", add(carbP, mul(norm(add(out1, mul(perp, 0.95))), 1.21)));
  addBond(m, Ccarb, Ocarb, 2);
  const Ohyd = addAtom(m, "O", "O8", add(carbP, mul(norm(add(out1, mul(perp, -0.95))), 1.34)));
  addBond(m, Ccarb, Ohyd, 1);
  addH(m, Ohyd, pos(m, Ohyd), sub(pos(m, Ohyd), carbP), "H8", 0.97);

  // acetoxy on C2, rotated out of plane
  const c2 = ring[1];
  const out2 = norm(c2);
  const Oac = addAtom(m, "O", "O2", add(c2, mul(norm(add(mul(out2, 0.92), V(0, 0, 0.38))), 1.38)));
  addBond(m, Cidx[1], Oac, 1);
  const o2p = pos(m, Oac);
  const Cac = addAtom(m, "C", "C8", add(o2p, mul(norm(add(out2, V(0, 0, 0.55))), 1.36)));
  addBond(m, Oac, Cac, 1);
  const cacp = pos(m, Cac);
  const O2c = addAtom(m, "O", "O9", add(cacp, mul(norm(add(V(-out2.y, out2.x, 0.15), mul(out2, 0.2))), 1.20)));
  addBond(m, Cac, O2c, 2);
  addMethyl(m, Cac, cacp, norm(add(out2, V(0, 0, 0.25))), "C9", "H9", 1.50);
  return m;
}

function buildGlucose() {
  const m = mol();
  const cc = 1.525;
  const h = cc / 6;
  const R = (2 * Math.SQRT2 / 3) * cc;
  const ringP = [];
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    ringP.push(V(R * Math.cos(a), R * Math.sin(a), (i % 2 === 0) ? h : -h));
  }
  // assign: i=0 C1, 1 C2, 2 C3, 3 C4, 4 C5, 5 O5  -- may need flip after check
  const labels = [
    ["C", "C1"], ["C", "C2"], ["C", "C3"], ["C", "C4"], ["C", "C5"], ["O", "O5"]
  ];
  const idx = labels.map((lb, i) => addAtom(m, lb[0], lb[1], ringP[i]));
  for (let i = 0; i < 6; i++) addBond(m, idx[i], idx[(i + 1) % 6], 1);

  function axialDir(i) {
    return V(0, 0, ringP[i].z > 0 ? 1 : -1);
  }
  function equatorialDir(i) {
    const radial = norm(V(ringP[i].x, ringP[i].y, 0));
    const zsign = ringP[i].z > 0 ? -1 : 1;
    return norm(add(radial, V(0, 0, zsign * 0.34)));
  }

  // Target alpha-D-glc 4C1: C1-OH axial, C2/C3/C4 OH equatorial, C5-CH2OH equatorial
  // We'll attach and later print which OH is axial.
  const subst = [];
  function addOH(ci, dir, oName, hName, axial) {
    const op = add(ringP[ci], mul(dir, 1.43));
    const oi = addAtom(m, "O", oName, op);
    addBond(m, idx[ci], oi, 1);
    const hd = tetraRemain(op, [mul(dir, -1)])[0];
    addH(m, oi, op, hd, hName, 0.97);
    subst.push({ oName, axial, z: op.z });
  }
  function addCH(ci, dir, name) {
    addH(m, idx[ci], ringP[ci], dir, name, 1.09);
  }

  // C1: OH axial (alpha if opposite CH2OH), H equatorial
  addOH(0, axialDir(0), "O1", "HO1", true);
  addCH(0, equatorialDir(0), "H1");
  // C2 C3 C4 OH equatorial, H axial
  addOH(1, equatorialDir(1), "O2", "HO2", false);
  addCH(1, axialDir(1), "H2");
  addOH(2, equatorialDir(2), "O3", "HO3", false);
  addCH(2, axialDir(2), "H3");
  addOH(3, equatorialDir(3), "O4", "HO4", false);
  addCH(3, axialDir(3), "H4");
  // C5 CH2OH equatorial, H axial
  const c6dir = equatorialDir(4);
  const C6p = add(ringP[4], mul(c6dir, 1.52));
  const C6 = addAtom(m, "C", "C6", C6p);
  addBond(m, idx[4], C6, 1);
  addCH(4, axialDir(4), "H5");
  const o6dir = tetraRemain(C6p, [mul(c6dir, -1)])[0];
  const O6p = add(C6p, mul(o6dir, 1.43));
  const O6 = addAtom(m, "O", "O6", O6p);
  addBond(m, C6, O6, 1);
  tetraRemain(C6p, [mul(c6dir, -1)]).slice(1).forEach((d, i) => addH(m, C6, C6p, d, `H6${i + 1}`, 1.09));
  addH(m, O6, O6p, tetraRemain(O6p, [mul(o6dir, -1)])[0], "HO6", 0.97);

  m._subst = subst;
  m._ringZ = ringP.map(p => +p.z.toFixed(3));
  m._cc = dist(ringP[0], ringP[1]);
  m._ang = angle({ atoms: ringP.map(p => ({ x: p.x, y: p.y, z: p.z })) }, 0, 1, 2);
  return m;
}

function buildEthanolWater() {
  const m = mol();
  // ethanol
  const C1 = addAtom(m, "C", "C1", V(-0.76, 0, 0));
  const C2 = addAtom(m, "C", "C2", V(0.76, 0, 0));
  addBond(m, C1, C2, 1);
  const c1 = pos(m, C1), c2 = pos(m, C2);
  tetraRemain(c1, [norm(sub(c2, c1))]).forEach((d, i) => addH(m, C1, c1, d, `H1${i + 1}`));
  const oDir = tetraRemain(c2, [norm(sub(c1, c2))])[0];
  const Op = add(c2, mul(oDir, 1.43));
  const O = addAtom(m, "O", "O1", Op);
  addBond(m, C2, O, 1);
  tetraRemain(c2, [norm(sub(c1, c2)), oDir]).forEach((d, i) => addH(m, C2, c2, d, `H2${i + 1}`));
  const hOdir = tetraRemain(Op, [mul(oDir, -1)])[0];
  const HO = addAtom(m, "H", "HO", add(Op, mul(hOdir, 0.97)));
  addBond(m, O, HO, 1);

  function addWater(oPos, h1dir, planeN, tag) {
    const oi = addAtom(m, "O", `${tag}O`, oPos);
    const u = norm(h1dir);
    const n = norm(planeN);
    const v = norm(cross(n, u));
    const half = 104.5 * DEG / 2;
    const d1 = norm(add(mul(u, Math.cos(half)), mul(v, Math.sin(half))));
    const d2 = norm(add(mul(u, Math.cos(half)), mul(v, -Math.sin(half))));
    // actually both H should be 104.5 apart; put bisector along u
    const b1 = norm(add(mul(u, Math.cos(52.25 * DEG)), mul(v, Math.sin(52.25 * DEG))));
    const b2 = norm(add(mul(u, Math.cos(52.25 * DEG)), mul(v, -Math.sin(52.25 * DEG))));
    const h1 = addAtom(m, "H", `${tag}H1`, add(oPos, mul(b1, 0.957)));
    const h2 = addAtom(m, "H", `${tag}H2`, add(oPos, mul(b2, 0.957)));
    addBond(m, oi, h1, 1); addBond(m, oi, h2, 1);
    return { oi, h1, h2 };
  }

  // water accepting ethanol H-bond: O_w along O-H
  const ethanolO = pos(m, O);
  const ethanolH = pos(m, HO);
  const donDir = norm(sub(ethanolH, ethanolO));
  const w1O = add(ethanolH, mul(donDir, 1.85));
  addWater(w1O, mul(donDir, -1), ortho(donDir), "W1");

  // water donating to ethanol O
  const accDir = tetraRemain(ethanolO, [mul(oDir, -1), hOdir])[0] || ortho(oDir);
  const w2O = add(ethanolO, mul(accDir, 2.80));
  addWater(w2O, mul(accDir, -1), ortho(accDir), "W2");

  // extra waters around W1/W2
  const w1 = pos(m, m.atoms.findIndex(a => a.name === "W1O"));
  const w3O = add(w1, V(2.4, 1.6, 0.8));
  addWater(w3O, norm(sub(w1, w3O)), V(0, 0, 1), "W3");
  const w2 = pos(m, m.atoms.findIndex(a => a.name === "W2O"));
  const w4O = add(w2, V(-1.8, 2.2, -0.9));
  addWater(w4O, norm(sub(w2, w4O)), V(0.2, 0, 1), "W4");
  const w5O = add(w1, V(-2.2, -1.5, 1.1));
  addWater(w5O, norm(sub(w1, w5O)), V(1, 0, 0.2), "W5");
  const w6O = add(w2, V(1.5, -2.3, 1.0));
  addWater(w6O, norm(sub(ethanolO, w6O)), V(0, 1, 0.3), "W6");

  // detect H-bonds
  const hyd = [];
  m.atoms.forEach((a, i) => {
    if (a.el !== "H") return;
    const bonded = m.bonds.filter(b => b.a === i || b.b === i).map(b => b.a === i ? b.b : b.a);
    const donor = bonded.find(j => m.atoms[j].el === "O" || m.atoms[j].el === "N");
    if (donor == null) return;
    m.atoms.forEach((acc, k) => {
      if (k === donor || (acc.el !== "O" && acc.el !== "N")) return;
      const dHA = dist(pos(m, i), pos(m, k));
      const dDA = dist(pos(m, donor), pos(m, k));
      if (dHA > 1.5 && dHA < 2.4 && dDA > 2.4 && dDA < 3.3) {
        hyd.push({ h: i, d: donor, a: k, dHA: +dHA.toFixed(2), dDA: +dDA.toFixed(2) });
      }
    });
  });
  m.hbonds = hyd;
  return m;
}

const asp = buildAspirin();
console.log("ASP", stats(asp), "benzene z", asp.atoms.filter(a => /^C[1-6]$/.test(a.name)).map(a => a.z));
console.log("ASP ring bonds", asp.bonds.slice(0, 6).map(b => dist(pos(asp, b.a), pos(asp, b.b)).toFixed(3)));
console.log("ASP C1 angle", angle(asp, asp.atoms.findIndex(a => a.name === "C6"), asp.atoms.findIndex(a => a.name === "C1"), asp.atoms.findIndex(a => a.name === "C2")).toFixed(1));

const glu = buildGlucose();
console.log("GLU", stats(glu), "cc", glu._cc.toFixed(3), "ringAngle", glu._ang.toFixed(1), "ringZ", glu._ringZ, "subst", glu._subst);
console.log("GLU C1-O1", dist(pos(glu, glu.atoms.findIndex(a => a.name === "C1")), pos(glu, glu.atoms.findIndex(a => a.name === "O1"))).toFixed(3));
console.log("GLU names", glu.atoms.map(a => a.name).join(","));

const ew = buildEthanolWater();
console.log("ETOH+W", stats(ew), "hbonds", ew.hbonds.length, ew.hbonds);
console.log("water angle", angle(ew, ew.atoms.findIndex(a => a.name === "W1H1"), ew.atoms.findIndex(a => a.name === "W1O"), ew.atoms.findIndex(a => a.name === "W1H2")).toFixed(1));
console.log("ethanol CCO", angle(ew, ew.atoms.findIndex(a => a.name === "C1"), ew.atoms.findIndex(a => a.name === "C2"), ew.atoms.findIndex(a => a.name === "O1")).toFixed(1));
console.log("GLU O1 z", pos(glu, glu.atoms.findIndex(a => a.name === "O1")).z.toFixed(3),
  "C6 z", pos(glu, glu.atoms.findIndex(a => a.name === "C6")).z.toFixed(3),
  "O5 z", pos(glu, glu.atoms.findIndex(a => a.name === "O5")).z.toFixed(3));

function rotZ(p, ang) {
  const c = Math.cos(ang), s = Math.sin(ang);
  return V(p.x * c - p.y * s, p.x * s + p.y * c, p.z);
}

function baseTemplate(type) {
  // local: glycosidic N at origin, +x toward pairing partner, xy plane
  const A = [];
  const B = [];
  const add = (el, name, x, y) => { A.push({ el, name, x, y, z: 0 }); return A.length - 1; };
  const bond = (i, j, order = 1, aromatic = true) => B.push({ a: i, b: j, order, aromatic });
  if (type === "A") {
    const N9 = add("N", "N9", 0, 0);
    const C8 = add("C", "C8", 0.70, 1.18);
    const N7 = add("N", "N7", 2.02, 0.72);
    const C5 = add("C", "C5", 2.12, -0.64);
    const C4 = add("C", "C4", 0.86, -1.10);
    const N3 = add("N", "N3", 0.42, -2.42);
    const C2 = add("C", "C2", 1.48, -3.28);
    const N1 = add("N", "N1", 2.82, -2.78);
    const C6 = add("C", "C6", 3.22, -1.46);
    const N6 = add("N", "N6", 4.52, -0.92);
    bond(N9, C8, 2); bond(C8, N7, 1); bond(N7, C5, 1); bond(C5, C4, 2); bond(C4, N9, 1);
    bond(C4, N3, 1); bond(N3, C2, 2); bond(C2, N1, 1); bond(N1, C6, 2); bond(C6, C5, 1); bond(C6, N6, 1);
    const H8 = add("H", "H8", 0.42, 2.22);
    const H61 = add("H", "H61", 5.28, -1.62);
    const H62 = add("H", "H62", 4.78, 0.04);
    const H2 = add("H", "H2", 1.22, -4.34);
    bond(C8, H8, 1, false); bond(N6, H61, 1, false); bond(N6, H62, 1, false); bond(C2, H2, 1, false);
    return { atoms: A, bonds: B, pair: { donor: [H61, H62], acc: [N1] } };
  }
  if (type === "G") {
    const N9 = add("N", "N9", 0, 0);
    const C8 = add("C", "C8", 0.70, 1.18);
    const N7 = add("N", "N7", 2.02, 0.72);
    const C5 = add("C", "C5", 2.12, -0.64);
    const C4 = add("C", "C4", 0.86, -1.10);
    const N3 = add("N", "N3", 0.42, -2.42);
    const C2 = add("C", "C2", 1.48, -3.28);
    const N1 = add("N", "N1", 2.82, -2.78);
    const C6 = add("C", "C6", 3.22, -1.46);
    const O6 = add("O", "O6", 4.40, -0.92);
    const N2 = add("N", "N2", 1.22, -4.60);
    bond(N9, C8, 2); bond(C8, N7, 1); bond(N7, C5, 1); bond(C5, C4, 2); bond(C4, N9, 1);
    bond(C4, N3, 1); bond(N3, C2, 2); bond(C2, N1, 1); bond(N1, C6, 1); bond(C6, C5, 2); bond(C6, O6, 2); bond(C2, N2, 1);
    const H8 = add("H", "H8", 0.42, 2.22);
    const H1 = add("H", "H1", 3.52, -3.62);
    const H21 = add("H", "H21", 1.92, -5.38);
    const H22 = add("H", "H22", 0.28, -4.92);
    bond(C8, H8, 1, false); bond(N1, H1, 1, false); bond(N2, H21, 1, false); bond(N2, H22, 1, false);
    return { atoms: A, bonds: B, pair: { donor: [H1, H21], acc: [O6, N3] } };
  }
  if (type === "T") {
    const N1 = add("N", "N1", 0, 0);
    const C2 = add("C", "C2", 1.22, -0.78);
    const N3 = add("N", "N3", 2.48, -0.12);
    const C4 = add("C", "C4", 2.52, 1.26);
    const C5 = add("C", "C5", 1.28, 1.98);
    const C6 = add("C", "C6", 0.08, 1.28);
    const O2 = add("O", "O2", 1.18, -2.00);
    const O4 = add("O", "O4", 3.62, 1.88);
    const C7 = add("C", "C7", 1.32, 3.48);
    bond(N1, C2, 1); bond(C2, N3, 1); bond(N3, C4, 1); bond(C4, C5, 1); bond(C5, C6, 2); bond(C6, N1, 1);
    bond(C2, O2, 2); bond(C4, O4, 2); bond(C5, C7, 1, false);
    const H3 = add("H", "H3", 3.38, -0.68);
    const H6 = add("H", "H6", -0.92, 1.78);
    const H71 = add("H", "H71", 2.28, 3.92);
    const H72 = add("H", "H72", 0.52, 3.98);
    const H73 = add("H", "H73", 1.42, 3.78);
    bond(N3, H3, 1, false); bond(C6, H6, 1, false); bond(C7, H71, 1, false); bond(C7, H72, 1, false); bond(C7, H73, 1, false);
    return { atoms: A, bonds: B, pair: { donor: [H3], acc: [O4] } };
  }
  // C
  const N1 = add("N", "N1", 0, 0);
  const C2 = add("C", "C2", 1.22, -0.78);
  const N3 = add("N", "N3", 2.48, -0.12);
  const C4 = add("C", "C4", 2.52, 1.26);
  const C5 = add("C", "C5", 1.28, 1.98);
  const C6 = add("C", "C6", 0.08, 1.28);
  const O2 = add("O", "O2", 1.18, -2.00);
  const N4 = add("N", "N4", 3.70, 1.92);
  bond(N1, C2, 1); bond(C2, N3, 2); bond(N3, C4, 1); bond(C4, C5, 2); bond(C5, C6, 1); bond(C6, N1, 1);
  bond(C2, O2, 2); bond(C4, N4, 1);
  const H5 = add("H", "H5", 1.32, 3.06);
  const H6 = add("H", "H6", -0.92, 1.78);
  const H41 = add("H", "H41", 4.52, 1.38);
  const H42 = add("H", "H42", 3.82, 2.92);
  bond(C5, H5, 1, false); bond(C6, H6, 1, false); bond(N4, H41, 1, false); bond(N4, H42, 1, false);
  return { atoms: A, bonds: B, pair: { donor: [H41], acc: [O2, N3] } };
}

function buildDNA() {
  const m = mol();
  const nBP = 12;
  const rise = 3.38;
  const twist = 36 * DEG;
  const seq = "CGCGAATTCGCG".split("");
  const comp = { A: "T", T: "A", G: "C", C: "G" };
  m.sequence = seq.join("");
  m.pairs = [];

  function addSugarPhos(strand, i, theta, z, c1Target) {
    const sign = strand === "A" ? 1 : -1;
    const Ppos = V(8.95 * Math.cos(theta - sign * 1.15), 8.95 * Math.sin(theta - sign * 1.15), z + sign * 1.55);
    const P = addAtom(m, "P", `${strand}${i + 1}P`, Ppos, { strand, nt: i });
    const op1 = addAtom(m, "O", `${strand}${i + 1}OP1`, add(Ppos, V(0.85 * Math.cos(theta), 0.85 * Math.sin(theta), 0.72)), { strand });
    const op2 = addAtom(m, "O", `${strand}${i + 1}OP2`, add(Ppos, V(0.85 * Math.cos(theta + 2.1), 0.85 * Math.sin(theta + 2.1), -0.72)), { strand });
    addBond(m, P, op1, 2); addBond(m, P, op2, 1);
    const O5 = addAtom(m, "O", `${strand}${i + 1}O5'`, V(7.55 * Math.cos(theta - sign * 0.72), 7.55 * Math.sin(theta - sign * 0.72), z + sign * 0.85), { strand });
    addBond(m, P, O5, 1);
    const C5 = addAtom(m, "C", `${strand}${i + 1}C5'`, V(6.55 * Math.cos(theta - sign * 0.48), 6.55 * Math.sin(theta - sign * 0.48), z + sign * 0.42), { strand });
    addBond(m, O5, C5, 1);
    const C4 = addAtom(m, "C", `${strand}${i + 1}C4'`, V(5.95 * Math.cos(theta - sign * 0.22), 5.95 * Math.sin(theta - sign * 0.22), z + sign * 0.18), { strand });
    addBond(m, C5, C4, 1);
    const O4 = addAtom(m, "O", `${strand}${i + 1}O4'`, V(5.15 * Math.cos(theta - sign * 0.08), 5.15 * Math.sin(theta - sign * 0.08), z - sign * 0.55), { strand });
    addBond(m, C4, O4, 1);
    const C1 = addAtom(m, "C", `${strand}${i + 1}C1'`, c1Target, { strand });
    addBond(m, O4, C1, 1);
    const C3 = addAtom(m, "C", `${strand}${i + 1}C3'`, V(6.35 * Math.cos(theta + sign * 0.18), 6.35 * Math.sin(theta + sign * 0.18), z - sign * 0.72), { strand });
    addBond(m, C4, C3, 1);
    const C2 = addAtom(m, "C", `${strand}${i + 1}C2'`, V(5.55 * Math.cos(theta + sign * 0.28), 5.55 * Math.sin(theta + sign * 0.28), z - sign * 1.15), { strand });
    addBond(m, C3, C2, 1); addBond(m, C2, C1, 1);
    const O3 = addAtom(m, "O", `${strand}${i + 1}O3'`, V(7.35 * Math.cos(theta + sign * 0.42), 7.35 * Math.sin(theta + sign * 0.42), z - sign * 1.35), { strand });
    addBond(m, C3, O3, 1);
    return { P, O5, C5, C4, O4, C1, C2, C3, O3 };
  }

  const backA = [], backB = [];
  for (let i = 0; i < nBP; i++) {
    const theta = i * twist;
    const z = (i - (nBP - 1) / 2) * rise;
    const baseA = seq[i];
    const baseB = comp[baseA];
    const c1A = V(5.35 * Math.cos(theta), 5.35 * Math.sin(theta), z);
    const c1B = V(5.35 * Math.cos(theta + Math.PI), 5.35 * Math.sin(theta + Math.PI), z);
    const ntA = addSugarPhos("A", i, theta, z, c1A);
    const ntB = addSugarPhos("B", i, theta + Math.PI, z, c1B);
    backA.push(ntA); backB.push(ntB);

    function attachBase(nt, type, thetaBase, flip) {
      const tpl = baseTemplate(type);
      const origin = pos(m, nt.C1);
      const outward = norm(V(origin.x, origin.y, 0));
      const inward = mul(outward, -1);
      const yAxis = V(-Math.sin(thetaBase), Math.cos(thetaBase), 0);
      const map = {};
      tpl.atoms.forEach((a, k) => {
        let x = a.x, y = a.y;
        if (flip) y = -y;
        const p = add(origin, add(mul(inward, 1.47 + x), mul(yAxis, y)));
        map[k] = addAtom(m, a.el, `${nt.C1}:${a.name}`, p, { strand: nt.strand, base: type, aromatic: a.el !== "H" });
      });
      addBond(m, nt.C1, map[0], 1);
      tpl.bonds.forEach(b => addBond(m, map[b.a], map[b.b], b.order, { aromatic: b.aromatic, base: type }));
      const ring = tpl.atoms.map((a, k) => a.el !== "H" && a.name !== "O2" && a.name !== "O4" && a.name !== "O6" && a.name !== "N6" && a.name !== "N2" && a.name !== "N4" && a.name !== "C7" ? map[k] : null).filter(x => x != null);
      m.aromaticRings.push(ring);
      return { map, tpl };
    }
    const bA = attachBase({ ...ntA, strand: "A" }, baseA, theta, false);
    const bB = attachBase({ ...ntB, strand: "B" }, baseB, theta + Math.PI, true);
    m.pairs.push({ i, a: baseA, b: baseB, z, theta });
    m._lastPair = { bA, bB, baseA, baseB };
  }
  // connect backbone O3'(i) - P(i+1) for A; B antiparallel: O3' of i with P of i-1? 
  // Strand A 5'->3' increasing i: O3'(i) to P(i+1)
  for (let i = 0; i < nBP - 1; i++) {
    addBond(m, backA[i].O3, backA[i + 1].P, 1);
    addBond(m, backB[i + 1].O3, backB[i].P, 1);
  }
  // H-bonds: pair complementary heteroatoms by proximity
  for (let i = 0; i < nBP; i++) {
    const aAtoms = m.atoms.map((a, idx) => ({ a, idx })).filter(x => x.a.strand === "A" && x.a.base && Math.abs(x.a.z - m.pairs[i].z) < 0.2);
    const bAtoms = m.atoms.map((a, idx) => ({ a, idx })).filter(x => x.a.strand === "B" && x.a.base && Math.abs(x.a.z - m.pairs[i].z) < 0.2);
    const donorsA = aAtoms.filter(x => x.a.el === "H");
    // explicit: find N/O pairs across strands with 2.5-3.2 Å
    for (const xa of aAtoms) {
      if (xa.a.el !== "N" && xa.a.el !== "O") continue;
      for (const xb of bAtoms) {
        if (xb.a.el !== "N" && xb.a.el !== "O") continue;
        const d = dist(pos(m, xa.idx), pos(m, xb.idx));
        if (d > 2.5 && d < 3.25) m.hbonds.push({ a: xa.idx, b: xb.idx, d: +d.toFixed(2), pair: i });
      }
    }
  }
  m.backboneA = backA.map(n => n.P);
  m.backboneB = backB.map(n => n.P);
  return m;
}

const dna = buildDNA();
console.log("DNA", stats(dna), "bp", dna.pairs.length, "hbonds", dna.hbonds.length);
console.log("DNA P-P rise A", dist(pos(dna, dna.backboneA[0]), pos(dna, dna.backboneA[1])).toFixed(2));
const p0 = pos(dna, dna.backboneA[0]), p1 = pos(dna, dna.backboneA[1]);
console.log("DNA theta step", (Math.atan2(p1.y, p1.x) - Math.atan2(p0.y, p0.x)) / DEG);
console.log("DNA hb per pair", dna.pairs.map((_, i) => dna.hbonds.filter(h => h.pair === i).length).join(","));
console.log("DNA hbonds sample", dna.hbonds.slice(0, 8));
console.log("DNA C1A-C1B", dist(
  pos(dna, dna.atoms.findIndex(a => a.name === "A1C1'")),
  pos(dna, dna.atoms.findIndex(a => a.name === "B1C1'"))
).toFixed(2));
const pair0A = dna.atoms.map((a,i)=>({a,i})).filter(x => x.a.strand==="A" && x.a.base && Math.abs(x.a.z-dna.pairs[0].z)<0.2);
const pair0B = dna.atoms.map((a,i)=>({a,i})).filter(x => x.a.strand==="B" && x.a.base && Math.abs(x.a.z-dna.pairs[0].z)<0.2);
console.log("pair0 A", pair0A.map(x => `${x.a.name}:${x.a.el}(${x.a.x.toFixed(2)},${x.a.y.toFixed(2)})`).join(" | "));
console.log("pair0 B", pair0B.map(x => `${x.a.name}:${x.a.el}(${x.a.x.toFixed(2)},${x.a.y.toFixed(2)})`).join(" | "));
for (const xa of pair0A.filter(x => x.a.el==="N"||x.a.el==="O")) {
  for (const xb of pair0B.filter(x => x.a.el==="N"||x.a.el==="O")) {
    const d = dist(pos(dna, xa.i), pos(dna, xb.i));
    if (d < 4.0) console.log("  close", xa.a.name, xb.a.name, d.toFixed(2));
  }
}
const sugarBonds = dna.bonds.filter(b => {
  const A = dna.atoms[b.a], B = dna.atoms[b.b];
  return !A.base && !B.base;
}).slice(0, 20).map(b => `${dna.atoms[b.a].name}-${dna.atoms[b.b].name}:${dist(pos(dna,b.a),pos(dna,b.b)).toFixed(2)}`);
console.log("sugar bonds", sugarBonds.join(" | "));
const allSugar = dna.bonds.filter(b => !dna.atoms[b.a].base && !dna.atoms[b.b].base).map(b => dist(pos(dna,b.a),pos(dna,b.b)));
console.log("sugar bond min/max", Math.min(...allSugar).toFixed(2), Math.max(...allSugar).toFixed(2));


