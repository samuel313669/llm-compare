/** @typedef {{ re: number, im: number }} Complex */

/** @returns {Complex} */
export function complex(re = 0, im = 0) {
  return { re, im };
}

export const C0 = complex(0, 0);
export const C1 = complex(1, 0);
export const CI = complex(0, 1);

/** @param {Complex} a @param {Complex} b */
export function cadd(a, b) {
  return { re: a.re + b.re, im: a.im + b.im };
}

/** @param {Complex} a @param {Complex} b */
export function csub(a, b) {
  return { re: a.re - b.re, im: a.im - b.im };
}

/** @param {Complex} a @param {Complex} b */
export function cmul(a, b) {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

/** @param {Complex} a */
export function cconj(a) {
  return { re: a.re, im: -a.im };
}

/** @param {Complex} a @param {number} s */
export function cscale(a, s) {
  return { re: a.re * s, im: a.im * s };
}

/** @param {Complex} a */
export function cabs2(a) {
  return a.re * a.re + a.im * a.im;
}

/** @param {Complex} a */
export function cabs(a) {
  return Math.sqrt(cabs2(a));
}

/** @param {Complex} a */
export function carg(a) {
  return Math.atan2(a.im, a.re);
}

/** @param {number} theta */
export function cexpI(theta) {
  return { re: Math.cos(theta), im: Math.sin(theta) };
}

/** @param {Complex} a @param {Complex} b */
export function cinner(a, b) {
  return a.re * b.re + a.im * b.im;
}

/** Format for display */
export function formatComplex(a, digits = 4) {
  const r = a.re.toFixed(digits);
  const i = Math.abs(a.im).toFixed(digits);
  const sign = a.im >= 0 ? '+' : '-';
  if (Math.abs(a.im) < 1e-12) return r;
  if (Math.abs(a.re) < 1e-12) return `${a.im >= 0 ? '' : '-'}${i}i`;
  return `${r}${sign}${i}i`;
}