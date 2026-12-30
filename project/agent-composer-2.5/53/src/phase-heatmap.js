import { CATEGORIES } from './elements-data.js';

export const VIEW_MODES = {
  category: 'category',
  phase: 'phase',
  en: 'en',
  radius: 'radius',
  melting: 'melting',
};

/**
 * @param {{ mp: number|null, bp: number|null }} el
 * @param {number} tempK
 * @returns {'solid'|'liquid'|'gas'|'unknown'}
 */
export function phaseAtTemperature(el, tempK) {
  const { mp, bp } = el;
  if (mp == null && bp == null) return 'unknown';
  if (mp != null && tempK < mp) return 'solid';
  if (bp != null && tempK >= bp) return 'gas';
  if (mp != null && tempK >= mp) {
    if (bp == null) return 'unknown';
    return 'liquid';
  }
  if (bp != null && tempK >= bp) return 'gas';
  return 'unknown';
}

/** Elements liquid at temp among those with defined mp & bp */
export function liquidsAtTemperature(elements, tempK) {
  return elements.filter((el) => {
    if (el.mp == null || el.bp == null) return false;
    return phaseAtTemperature(el, tempK) === 'liquid';
  });
}

const PHASE_COLORS = {
  solid: '#5D6D7E',
  liquid: '#3498DB',
  gas: '#E74C3C',
  unknown: '#566573',
};

export function colorForPhase(el, tempK) {
  return PHASE_COLORS[phaseAtTemperature(el, tempK)];
}

function heatColor(t, stops) {
  const n = stops.length;
  if (t <= 0) return stops[0].color;
  if (t >= 1) return stops[n - 1].color;
  for (let i = 0; i < n - 1; i++) {
    const a = stops[i];
    const b = stops[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = (t - a.t) / (b.t - a.t);
      return lerpColor(a.color, b.color, u);
    }
  }
  return stops[n - 1].color;
}

function lerpColor(c1, c2, t) {
  const p = (c) => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
  const [r1, g1, b1] = p(c1);
  const [r2, g2, b2] = p(c2);
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `#${r.toString(16).padStart(2, '0')}${g.toString(16).padStart(2, '0')}${b.toString(16).padStart(2, '0')}`;
}

function scaleValue(elements, pick) {
  const vals = elements.map(pick).filter((v) => v != null && Number.isFinite(v));
  return { min: Math.min(...vals), max: Math.max(...vals) };
}

/**
 * @param {object} el
 * @param {'category'|'phase'|'en'|'radius'|'melting'} mode
 * @param {number} tempK
 * @param {object[]} all
 */
export function colorForElement(el, mode, tempK, all) {
  if (mode === VIEW_MODES.category) {
    return CATEGORIES[el.category]?.color ?? '#7f8c8d';
  }
  if (mode === VIEW_MODES.phase) {
    return colorForPhase(el, tempK);
  }
  if (mode === VIEW_MODES.en) {
    if (el.en == null) return '#34495e';
    const { min, max } = scaleValue(all, (e) => e.en);
    const t = max === min ? 0.5 : (el.en - min) / (max - min);
    return heatColor(t, [
      { t: 0, color: '#2c3e50' },
      { t: 0.5, color: '#f39c12' },
      { t: 1, color: '#e74c3c' },
    ]);
  }
  if (mode === VIEW_MODES.radius) {
    if (el.radius == null) return '#34495e';
    const { min, max } = scaleValue(all, (e) => e.radius);
    const t = max === min ? 0.5 : (el.radius - min) / (max - min);
    return heatColor(1 - t, [
      { t: 0, color: '#8e44ad' },
      { t: 1, color: '#1abc9c' },
    ]);
  }
  if (mode === VIEW_MODES.melting) {
    if (el.mp == null) return '#34495e';
    const { min, max } = scaleValue(all, (e) => e.mp);
    const t = max === min ? 0.5 : (el.mp - min) / (max - min);
    return heatColor(t, [
      { t: 0, color: '#2980b9' },
      { t: 1, color: '#c0392b' },
    ]);
  }
  return '#7f8c8d';
}

export function kelvinToCelsius(k) {
  return k - 273.15;
}