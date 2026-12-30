import { shellCount } from './electron.js';

/**
 * @param {object} a element
 * @param {object} b element
 */
export function buildComparison(a, b) {
  return {
    left: summaryRow(a),
    right: summaryRow(b),
    bars: {
      mass: barPair(a.mass, b.mass, '相对原子质量'),
      mp: barPair(a.mp, b.mp, '熔点 K'),
      bp: barPair(a.bp, b.bp, '沸点 K'),
      shells: barPair(shellCount(a.shells), shellCount(b.shells), '电子层数'),
    },
  };
}

function summaryRow(el) {
  return {
    z: el.z,
    symbol: el.symbol,
    nameZh: el.nameZh,
    nameEn: el.nameEn,
    mass: el.mass,
    mp: el.mp,
    bp: el.bp,
    shells: el.shells,
    shellCount: shellCount(el.shells),
  };
}

function barPair(va, vb, label) {
  const a = va == null ? null : Number(va);
  const b = vb == null ? null : Number(vb);
  let max = 1;
  if (a != null && b != null) max = Math.max(a, b, 1);
  else if (a != null) max = Math.max(a, 1);
  else if (b != null) max = Math.max(b, 1);
  return {
    label,
    a,
    b,
    ratioA: a == null ? 0 : a / max,
    ratioB: b == null ? 0 : b / max,
  };
}

/** Match search query against element */
export function matchElementQuery(el, query) {
  const q = String(query).trim().toLowerCase();
  if (!q) return true;
  if (/^\d+$/.test(q)) return String(el.z) === q || String(el.z).startsWith(q);
  return (
    el.symbol.toLowerCase().startsWith(q) ||
    el.nameEn.toLowerCase().includes(q) ||
    el.nameZh.includes(q)
  );
}