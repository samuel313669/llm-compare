// Pure SVG DOM helpers and shared procedural texture/filter definitions.

export const SVG_NS = 'http://www.w3.org/2000/svg';

export function el(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === null || v === undefined) continue;
    node.setAttribute(k, String(v));
  }
  if (parent) parent.appendChild(node);
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function g(attrs = {}, parent = null) { return el('g', attrs, parent); }
export function path(d, attrs = {}, parent = null) { return el('path', { d, ...attrs }, parent); }
export function rect(x, y, width, height, attrs = {}, parent = null) {
  return el('rect', { x, y, width, height, ...attrs }, parent);
}
export function circle(cx, cy, r, attrs = {}, parent = null) {
  return el('circle', { cx, cy, r, ...attrs }, parent);
}
export function ellipse(cx, cy, rx, ry, attrs = {}, parent = null) {
  return el('ellipse', { cx, cy, rx, ry, ...attrs }, parent);
}
export function line(x1, y1, x2, y2, attrs = {}, parent = null) {
  return el('line', { x1, y1, x2, y2, ...attrs }, parent);
}
export function polyline(points, attrs = {}, parent = null) {
  return el('polyline', { points, ...attrs }, parent);
}
export function polygon(points, attrs = {}, parent = null) {
  return el('polygon', { points, ...attrs }, parent);
}

export function text(x, y, content, attrs = {}, parent = null) {
  const t = el('text', { x, y, ...attrs }, parent);
  t.textContent = content;
  return t;
}

export function addGrad(defs, id, type, attrs, stops) {
  const gr = el(type, { id, ...attrs }, defs);
  for (const [offset, color, opacity] of stops) {
    const s = { offset, 'stop-color': color };
    if (opacity !== undefined) s['stop-opacity'] = opacity;
    el('stop', s, gr);
  }
  return gr;
}

/**
 * Generates pure SVG procedural textures, halftone patterns, woodgrain,
 * scanlines, ink displacement filters, RGB splits, and gradients.
 */
export function buildSharedDefs(defs) {
  clear(defs);

  // --- Gradients ---
  addGrad(defs, 'gradPaperWarm', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
    ['0%', '#FBF7EE'], ['50%', '#F5EFE1'], ['100%', '#EDE3CF'],
  ]);
  addGrad(defs, 'gradSpaceSky', 'linearGradient', { x1: 0, y1: 0, x2: 0.4, y2: 1 }, [
    ['0%', '#050814'], ['48%', '#0C1738'], ['100%', '#1C1E4A'],
  ]);
  addGrad(defs, 'gradStarTrack', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 0 }, [
    ['0%', '#FFE39D', 0.15], ['35%', '#FFE8A6', 1], ['75%', '#69C6FF', 1], ['100%', '#FFE39D', 0.2],
  ]);
  addGrad(defs, 'gradFantasySky', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#3B8FD2'], ['52%', '#7EC8EE'], ['100%', '#EBF7FF'],
  ]);
  addGrad(defs, 'gradFantasyMeadow', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#8FD160'], ['55%', '#5CA843'], ['100%', '#3E7B34'],
  ]);
  addGrad(defs, 'gradGoldFrame', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
    ['0%', '#FFF0B8'], ['30%', '#D8A845'], ['65%', '#9A6C1F'], ['100%', '#F4CE71'],
  ]);
  addGrad(defs, 'gradCampusSky', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#2E8BF2'], ['60%', '#89C8FF'], ['100%', '#EAF6FF'],
  ]);
  addGrad(defs, 'gradGalgameSky', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#6EA5F5'], ['48%', '#BCE0FF'], ['82%', '#FFE5EE'], ['100%', '#FFD2DE'],
  ]);
  addGrad(defs, 'gradIdolStage', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#0E0628'], ['45%', '#261059'], ['100%', '#150830'],
  ]);
  addGrad(defs, 'gradAnimeSky', 'linearGradient', { x1: 0, y1: 0, x2: 0.2, y2: 1 }, [
    ['0%', '#1547A8'], ['42%', '#3D84DE'], ['74%', '#A8D4FF'], ['90%', '#FFD59E'], ['100%', '#FFB673'],
  ]);
  addGrad(defs, 'gradAnimeSun', 'radialGradient', { cx: '62%', cy: '36%', r: '45%' }, [
    ['0%', '#FFFFFF', 1], ['15%', '#FFF4C8', 0.9], ['40%', '#FFB86B', 0.38], ['100%', '#FFB86B', 0],
  ]);
  addGrad(defs, 'gradNewsprint', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
    ['0%', '#EDE2C9'], ['50%', '#E4D5B5'], ['100%', '#D7C59F'],
  ]);
  addGrad(defs, 'gradBlueprint', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
    ['0%', '#0C4374'], ['50%', '#11538C'], ['100%', '#0B3B66'],
  ]);
  addGrad(defs, 'gradXuanPaper', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#F5EEDD'], ['45%', '#F0E6D0'], ['100%', '#E7DAC0'],
  ]);
  addGrad(defs, 'gradUkiyoSky', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#D4B98A'], ['35%', '#EFE1C0'], ['100%', '#F5E9CE'],
  ]);
  addGrad(defs, 'gradCyberSky', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#070416'], ['48%', '#160B36'], ['82%', '#2D0F4E'], ['100%', '#0B0E24'],
  ]);
  addGrad(defs, 'gradVaporSky', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#401873'], ['36%', '#B8349D'], ['68%', '#FF77B4'], ['100%', '#49E3FF'],
  ]);
  addGrad(defs, 'gradVaporSun', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#FFF59C'], ['45%', '#FF9854'], ['100%', '#FF2B8D'],
  ]);
  addGrad(defs, 'gradPixelSky', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#4A88F7'], ['100%', '#78B4FF'],
  ]);
  addGrad(defs, 'gradImpSky', 'linearGradient', { x1: 0, y1: 0, x2: 1, y2: 1 }, [
    ['0%', '#87BFD9'], ['50%', '#C4DCE0'], ['100%', '#F5E2B8'],
  ]);
  addGrad(defs, 'gradImpWater', 'linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 }, [
    ['0%', '#6DA09F'], ['45%', '#507F8C'], ['100%', '#3F6575'],
  ]);
  addGrad(defs, 'gradIrisMask', 'radialGradient', { cx: '50%', cy: '50%', r: '60%' }, [
    ['0%', '#FFFFFF', 0], ['72%', '#FFFFFF', 0], ['100%', '#000000', 0.55],
  ]);

  // --- Patterns ---
  const pDotBlack = el('pattern', { id: 'patHalftoneBlack', width: 10, height: 10, patternUnits: 'userSpaceOnUse' }, defs);
  circle(5, 5, 2.1, { fill: '#111111', opacity: 0.42 }, pDotBlack);

  const pDotRed = el('pattern', { id: 'patHalftoneRed', width: 12, height: 12, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(20)' }, defs);
  circle(6, 6, 3.0, { fill: '#E52222', opacity: 0.45 }, pDotRed);

  const pDotBlue = el('pattern', { id: 'patHalftoneBlue', width: 12, height: 12, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(15)' }, defs);
  circle(6, 6, 2.8, { fill: '#0057FF', opacity: 0.38 }, pDotBlue);

  const pDotYellow = el('pattern', { id: 'patHalftoneYellow', width: 10, height: 10, patternUnits: 'userSpaceOnUse' }, defs);
  circle(5, 5, 2.2, { fill: '#FF9900', opacity: 0.42 }, pDotYellow);

  const pSepia = el('pattern', { id: 'patSepiaDots', width: 7, height: 7, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(35)' }, defs);
  circle(3.5, 3.5, 1.35, { fill: '#3A2E20', opacity: 0.35 }, pSepia);

  const pScan = el('pattern', { id: 'patScanlines', width: 8, height: 6, patternUnits: 'userSpaceOnUse' }, defs);
  rect(0, 0, 8, 2.2, { fill: '#000000', opacity: 0.28 }, pScan);

  const pBp = el('pattern', { id: 'patBlueprintGrid', width: 100, height: 100, patternUnits: 'userSpaceOnUse' }, defs);
  for (let i = 20; i < 100; i += 20) {
    line(i, 0, i, 100, { stroke: '#8ED0FF', 'stroke-width': 0.5, opacity: 0.24 }, pBp);
    line(0, i, 100, i, { stroke: '#8ED0FF', 'stroke-width': 0.5, opacity: 0.24 }, pBp);
  }
  path('M 100 0 L 0 0 0 100', { fill: 'none', stroke: '#BFE6FF', 'stroke-width': 1.2, opacity: 0.42 }, pBp);

  const pBrick = el('pattern', { id: 'patBrickWall', width: 120, height: 60, patternUnits: 'userSpaceOnUse' }, defs);
  rect(0, 0, 120, 60, { fill: '#2B2428' }, pBrick);
  rect(2, 2, 56, 26, { rx: 2, fill: '#574345' }, pBrick);
  rect(62, 2, 56, 26, { rx: 2, fill: '#4E3C3E' }, pBrick);
  rect(-28, 32, 56, 26, { rx: 2, fill: '#4B3A3D' }, pBrick);
  rect(32, 32, 56, 26, { rx: 2, fill: '#5B4647' }, pBrick);
  rect(92, 32, 56, 26, { rx: 2, fill: '#4A393C' }, pBrick);

  const pWood = el('pattern', { id: 'patWoodgrain', width: 220, height: 48, patternUnits: 'userSpaceOnUse' }, defs);
  path('M 0 8 Q 55 3 110 9 T 220 7', { fill: 'none', stroke: '#9E8560', 'stroke-width': 1.1, opacity: 0.22 }, pWood);
  path('M 0 22 Q 70 28 140 20 T 220 23', { fill: 'none', stroke: '#8E7550', 'stroke-width': 0.9, opacity: 0.16 }, pWood);
  path('M 0 38 Q 48 33 115 41 T 220 37', { fill: 'none', stroke: '#A68D66', 'stroke-width': 1.0, opacity: 0.18 }, pWood);

  const pHazard = el('pattern', { id: 'patHazard', width: 28, height: 28, patternUnits: 'userSpaceOnUse', patternTransform: 'rotate(45)' }, defs);
  rect(0, 0, 14, 28, { fill: '#F2C200' }, pHazard);
  rect(14, 0, 14, 28, { fill: '#1C1E21' }, pHazard);

  const pAirmail = el('pattern', { id: 'patAirmailBorder', width: 56, height: 24, patternUnits: 'userSpaceOnUse', patternTransform: 'skewX(-28)' }, defs);
  rect(0, 0, 20, 24, { fill: '#C83B32' }, pAirmail);
  rect(20, 0, 8, 24, { fill: '#F7F1E2' }, pAirmail);
  rect(28, 0, 20, 24, { fill: '#2B5B8E' }, pAirmail);
  rect(48, 0, 8, 24, { fill: '#F7F1E2' }, pAirmail);

  // --- Filters ---
  const fPaper = el('filter', { id: 'fltPaperGrain', x: '0%', y: '0%', width: '100%', height: '100%' }, defs);
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.78', numOctaves: 3, seed: 11, result: 'n' }, fPaper);
  el('feColorMatrix', { type: 'matrix', values: '0 0 0 0 0.45  0 0 0 0 0.38  0 0 0 0 0.28  0 0 0 0.09 0', in: 'n', result: 'grain' }, fPaper);
  el('feComposite', { operator: 'over', in: 'grain', in2: 'SourceGraphic' }, fPaper);

  const fInk = el('filter', { id: 'fltInkSpread', x: '-8%', y: '-8%', width: '116%', height: '116%' }, defs);
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.04', numOctaves: 2, seed: 5, result: 'turb' }, fInk);
  el('feDisplacementMap', { in: 'SourceGraphic', in2: 'turb', scale: 4.5, xChannelSelector: 'R', yChannelSelector: 'G' }, fInk);

  const fPaperCut = el('filter', { id: 'fltPaperShadow', x: '-15%', y: '-15%', width: '130%', height: '135%' }, defs);
  el('feDropShadow', { dx: 5, dy: 9, stdDeviation: 7, 'flood-color': '#0C1620', 'flood-opacity': 0.38 }, fPaperCut);

  const fGlowGold = el('filter', { id: 'fltGlowGold', x: '-30%', y: '-30%', width: '160%', height: '160%' }, defs);
  el('feGaussianBlur', { stdDeviation: 6, result: 'blur' }, fGlowGold);
  const mg1 = el('feMerge', {}, fGlowGold);
  el('feMergeNode', { in: 'blur' }, mg1);
  el('feMergeNode', { in: 'SourceGraphic' }, mg1);

  const fGlowCyan = el('filter', { id: 'fltGlowCyan', x: '-35%', y: '-35%', width: '170%', height: '170%' }, defs);
  el('feGaussianBlur', { stdDeviation: 7, result: 'blur' }, fGlowCyan);
  const mg2 = el('feMerge', {}, fGlowCyan);
  el('feMergeNode', { in: 'blur' }, mg2);
  el('feMergeNode', { in: 'SourceGraphic' }, mg2);

  const fGlowPink = el('filter', { id: 'fltGlowPink', x: '-35%', y: '-35%', width: '170%', height: '170%' }, defs);
  el('feGaussianBlur', { stdDeviation: 8, result: 'blur' }, fGlowPink);
  const mg3 = el('feMerge', {}, fGlowPink);
  el('feMergeNode', { in: 'blur' }, mg3);
  el('feMergeNode', { in: 'SourceGraphic' }, mg3);

  const fSoftShadow = el('filter', { id: 'fltSoftShadow', x: '-20%', y: '-20%', width: '140%', height: '140%' }, defs);
  el('feDropShadow', { dx: 0, dy: 6, stdDeviation: 8, 'flood-color': '#000000', 'flood-opacity': 0.3 }, fSoftShadow);

  const fRgb = el('filter', { id: 'fltRgbSplit', x: '-10%', y: '-5%', width: '120%', height: '110%' }, defs);
  el('feOffset', { in: 'SourceGraphic', dx: -9, dy: 0, result: 'rOff' }, fRgb);
  el('feColorMatrix', { in: 'rOff', type: 'matrix', values: '1 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 0.85 0', result: 'red' }, fRgb);
  el('feOffset', { in: 'SourceGraphic', dx: 9, dy: 0, result: 'cOff' }, fRgb);
  el('feColorMatrix', { in: 'cOff', type: 'matrix', values: '0 0 0 0 0  0 1 0 0 0  0 0 1 0 0  0 0 0 0.85 0', result: 'cyan' }, fRgb);
  const mg4 = el('feMerge', {}, fRgb);
  el('feMergeNode', { in: 'red' }, mg4);
  el('feMergeNode', { in: 'cyan' }, mg4);
  el('feMergeNode', { in: 'SourceGraphic' }, mg4);

  const fSpray = el('filter', { id: 'fltSprayEdge', x: '-10%', y: '-10%', width: '120%', height: '120%' }, defs);
  el('feTurbulence', { type: 'fractalNoise', baseFrequency: '0.28', numOctaves: 2, seed: 23, result: 'sp' }, fSpray);
  el('feDisplacementMap', { in: 'SourceGraphic', in2: 'sp', scale: 3.8, xChannelSelector: 'R', yChannelSelector: 'G' }, fSpray);

  // Clip paths
  const cStage = el('clipPath', { id: 'clipStage' }, defs);
  rect(0, 0, 1920, 1080, {}, cStage);

  const cCinema = el('clipPath', { id: 'clipCinemascope' }, defs);
  rect(0, 128, 1920, 824, {}, cCinema);

  const c43 = el('clipPath', { id: 'clipFilm43' }, defs);
  rect(240, 0, 1440, 1080, {}, c43);
}
