"use strict";

const UPM = 1000;
const METRICS = {
  ascender: 800,
  capHeight: 700,
  xHeight: 500,
  baseline: 0,
  descender: -200,
  overshoot: 12,
};
const KAPPA = 0.5522847498307936;
const STEM = 82;
const GRID = 10;
const HANDLE_HIT = 9;
const ANCHOR_HIT = 8;
const KERN_PAIRS = ["AV", "AT", "To", "Ta", "PA", "LT", "Ro", "ge", "VA", "Yo"];
const WATERFALL_SIZES = [96, 56, 32, 18, 14];
const PRESETS = {
  thin: { weight: 100, width: 100, slant: 0 },
  light: { weight: 300, width: 100, slant: 0 },
  regular: { weight: 400, width: 100, slant: 0 },
  medium: { weight: 500, width: 100, slant: 0 },
  bold: { weight: 700, width: 100, slant: 0 },
  black: { weight: 900, width: 100, slant: 0 },
  condensed: { weight: 400, width: 78, slant: 0 },
  wideItalic: { weight: 400, width: 118, slant: -10 },
};
