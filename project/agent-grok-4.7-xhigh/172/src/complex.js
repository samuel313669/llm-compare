/** @typedef {{ re: number, im: number }} Complex */

/** @returns {Complex} */
export function complex(re = 0, im = 0) {
  return { re, im };
}

export const C0 = Object.freeze(complex(0, 0));
export const C1 = Object.freeze(complex(1, 0));
export const CI = Object.freeze(complex(0, 1));

/** @param {Complex} a @param {Complex} b @returns {Complex} */
export function cadd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}

/** @param {Complex} a @param {Complex} b @returns {Complex} */
export function csub(a, b) {
  return { re: a.re - b.re, im: a.im - b.im };
}

/** @param {Complex} a @param {Complex} b @returns {Complex} */
export function cmul(a, b) {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

/** @param {Complex} a @returns {Complex} */
export function cconj(a) {
  return { re: a.re, im: -a.im };
}

/** @param {Complex} a @param {number} s @returns {Complex} */
export function cscale(a, s) {
  return { re: a.re * s, im: a.im * s };
}

/** @param {Complex} a @returns {number} */
export function cabs2(a) {
  return a.re * a.re + a.im * a.im;
}

/** @param {Complex} a @returns {number} */
export function cabs(a) {
  return Math.hypot(a.re, a.im);
}

/** @param {Complex} a @returns {number} */
export function carg(a) {
  if (a.re === 0 && a.im === 0) return 0;
  return Math.atan2(a.im, a.re);
}

/** e^{iθ} */
export function cexpI(theta) {
  return { re: Math.cos(theta), im: Math.sin(theta) };
}

/** ⟨a|b⟩ real part of a* · b, used rarely */
export function cdot(a, b) {
  return a.re * b.re + a.im * b.im;
}

export function cloneComplex(a) {
  return { re: a.re, im: a.im };
}

export function nearlyEqual(a, b, eps = 1e-10) {
  return Math.abs(a.re - b.re) < eps && Math.abs(a.im - b.im) < eps;
}

/** Format for display, e.g. 0.7071+0.7071i */
export function formatComplex(a, digits = 4) {
  const re = a.re;
  const im = a.im;
  const r = re.toFixed(digits);
  const iAbs = Math.abs(im).toFixed(digits);
  if (Math.abs(im) < 0.5 * 10 ** -digits) return r;
  if (Math.abs(re) < 0.5 * 10 ** -digits) {
    return `${im < 0 ? '-' : ''}${iAbs}i`;
  }
  return `${r}${im >= 0 ? '+' : '-'}${iAbs}i`;
}

export function formatPhaseDeg(phase, digits = 1) {
  return `${((phase * 180) / Math.PI).toFixed(digits)}°`;
}
