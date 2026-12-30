'use strict';

const CONSTANTS = {
  MAX_DPR: 1.5,
  MAX_PIXELS: 1920 * 1080 * 1.5,
  FOV_DEG: 52,
  MIN_DISTANCE: 4.2,
  MAX_DISTANCE: 28,
  DEFAULT_DISTANCE: 13.5,
  DEFAULT_YAW: 0.42,
  DEFAULT_PITCH: 0.16,
  PITCH_LIMIT: 1.42,
  DEFAULT_MASS: 1.0,
  MIN_MASS: 0.55,
  MAX_MASS: 1.85,
  DEFAULT_SPIN: 1.0,
  DEFAULT_EXPOSURE: 1.12,
  DEFAULT_BLOOM: 0.72,
  SCHEMES: ['classic', 'blueshift', 'infrared'],
  SCHEME_LABELS: {
    classic: '经典炽金',
    blueshift: '蓝移星云',
    infrared: '红外热像'
  }
};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function clampDpr(devicePixelRatio, maxDpr) {
  const raw = Number(devicePixelRatio);
  const dpr = Number.isFinite(raw) && raw > 0 ? raw : 1;
  const cap = Number.isFinite(maxDpr) && maxDpr > 0 ? maxDpr : CONSTANTS.MAX_DPR;
  return Math.min(dpr, cap);
}

function computeBackingStoreSize(cssWidth, cssHeight, devicePixelRatio, options) {
  const opts = options || {};
  const maxDpr = opts.maxDpr == null ? CONSTANTS.MAX_DPR : opts.maxDpr;
  const maxPixels = opts.maxPixels == null ? CONSTANTS.MAX_PIXELS : opts.maxPixels;
  const width = Math.max(1, Math.floor(cssWidth));
  const height = Math.max(1, Math.floor(cssHeight));
  let dpr = clampDpr(devicePixelRatio, maxDpr);
  let pixelW = Math.max(1, Math.round(width * dpr));
  let pixelH = Math.max(1, Math.round(height * dpr));
  let pixels = pixelW * pixelH;
  if (pixels > maxPixels) {
    dpr *= Math.sqrt(maxPixels / pixels);
    pixelW = Math.max(1, Math.floor(width * dpr));
    pixelH = Math.max(1, Math.floor(height * dpr));
    pixels = pixelW * pixelH;
    while (pixels > maxPixels && (pixelW > 1 || pixelH > 1)) {
      if (pixelW >= pixelH && pixelW > 1) pixelW -= 1;
      else if (pixelH > 1) pixelH -= 1;
      else break;
      pixels = pixelW * pixelH;
    }
    dpr = Math.min(pixelW / width, pixelH / height);
  }
  return { cssWidth: width, cssHeight: height, dpr, pixelW, pixelH };
}

function schwarzschildRadius(mass) {
  return Math.max(0.05, Number(mass) || CONSTANTS.DEFAULT_MASS);
}

function photonSphereRadius(mass) {
  return 1.5 * schwarzschildRadius(mass);
}

function criticalImpactParameter(mass) {
  return 1.5 * Math.sqrt(3) * schwarzschildRadius(mass);
}

function iscoRadius(mass) {
  return 3 * schwarzschildRadius(mass);
}

const api = {
  CONSTANTS,
  clamp,
  clampDpr,
  computeBackingStoreSize,
  schwarzschildRadius,
  photonSphereRadius,
  criticalImpactParameter,
  iscoRadius
};

if (typeof module !== 'undefined' && module.exports) {
  module.exports = api;
}

if (typeof window !== 'undefined') {
  window.GargantuaConstants = api;
}
