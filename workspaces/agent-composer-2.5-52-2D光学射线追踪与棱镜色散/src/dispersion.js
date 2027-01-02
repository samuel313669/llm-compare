/** Cauchy dispersion: n(λ) ≈ A + B/λ² with λ in micrometers */

export const SPECTRUM = [
  { name: '红', wavelengthNm: 700, rgb: [255, 60, 40] },
  { name: '橙', wavelengthNm: 610, rgb: [255, 140, 30] },
  { name: '黄', wavelengthNm: 580, rgb: [255, 220, 50] },
  { name: '绿', wavelengthNm: 530, rgb: [60, 255, 90] },
  { name: '青', wavelengthNm: 490, rgb: [40, 220, 255] },
  { name: '蓝', wavelengthNm: 450, rgb: [50, 100, 255] },
  { name: '紫', wavelengthNm: 420, rgb: [160, 60, 255] },
];

/** Fit so ~700 nm → 1.50, ~420 nm → 1.58 (λ in μm). */
const CAUCHY_A = 1.455;
const CAUCHY_B = 0.022;

function cauchyRaw(wavelengthNm, offset = 0) {
  const um = wavelengthNm / 1000;
  const n = CAUCHY_A + offset + CAUCHY_B / (um * um);
  return Math.min(1.58, Math.max(1.5, n));
}

/**
 * @param {number} wavelengthNm
 */
export function refractiveIndexGlass(wavelengthNm, baseN = 1.54) {
  const ref550 = cauchyRaw(550, 0);
  const offset = baseN - ref550;
  return cauchyRaw(wavelengthNm, offset);
}

/**
 * Glass block uses adjustable n; map white light components proportionally.
 * @param {number} blockN user n in [1.1, 2.4]
 */
export function spectrumIndicesForBlock(blockN, wavelengthNm) {
  const center = refractiveIndexGlass(550, 1.54);
  const delta = blockN - center;
  return refractiveIndexGlass(wavelengthNm, 1.54 + delta);
}

export function rgbToCss([r, g, b], alpha = 1) {
  return `rgba(${r},${g},${b},${alpha})`;
}