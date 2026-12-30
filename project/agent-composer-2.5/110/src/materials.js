/** @typedef {{ id: string, name: string, alpha: number, color: string, lineWidth: number }} Material */

/** @type {Material[]} */
export const MATERIALS = [
  { id: 'concrete', name: '高反射混凝土', alpha: 0.02, color: '#78716c', lineWidth: 5 },
  { id: 'glass', name: '玻璃幕墙', alpha: 0.06, color: '#38bdf8', lineWidth: 4 },
  { id: 'wood', name: '实木护墙板', alpha: 0.16, color: '#a16207', lineWidth: 4 },
  { id: 'velvet', name: '厚重丝绒幕布', alpha: 0.55, color: '#7c3aed', lineWidth: 3 },
  { id: 'foam', name: '金字塔吸音棉', alpha: 0.88, color: '#1f2937', lineWidth: 2 },
];

/** @type {Record<string, Material>} */
export const MATERIAL_BY_ID = Object.fromEntries(MATERIALS.map((m) => [m.id, m]));

/**
 * @param {string} materialId
 */
export function getMaterial(materialId) {
  return MATERIAL_BY_ID[materialId] ?? MATERIAL_BY_ID.concrete;
}

/**
 * Cycle to next material in list.
 * @param {string} materialId
 */
export function nextMaterial(materialId) {
  const idx = MATERIALS.findIndex((m) => m.id === materialId);
  const next = MATERIALS[(idx + 1) % MATERIALS.length];
  return next.id;
}

/**
 * @param {number} alpha
 */
export function materialLineWidth(alpha) {
  return 2 + (1 - alpha) * 4;
}

/**
 * @param {number} alpha
 */
export function alphaToColor(alpha) {
  const t = Math.max(0, Math.min(1, alpha));
  const r = Math.round(120 + 80 * (1 - t));
  const g = Math.round(130 - 90 * t);
  const b = Math.round(140 - 100 * t);
  return `rgb(${r},${g},${b})`;
}