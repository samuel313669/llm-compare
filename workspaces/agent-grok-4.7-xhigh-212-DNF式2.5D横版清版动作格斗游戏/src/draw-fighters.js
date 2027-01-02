/**
 * Steel Alley — procedural Canvas 2D fighter drawing.
 * Pure drawing helpers; attach to global SteelAlleyDraw.
 */
(function (root) {
  'use strict';

  var SteelAlleyDraw = root.SteelAlleyDraw || {};

  var DEFAULT_FIGHTER = {
    skin: '#c9a07a',
    suit: '#31445c',
    accent: '#3ce0d2',
    dark: '#121820',
    hair: '#1a1410'
  };

  var DEFAULT_THUG = {
    skin: '#c08a5c',
    suit: '#c45a22',
    accent: '#e8a23a',
    dark: '#3a1c0c',
    hair: '#2a160c'
  };

  var JOINTS = [
    'hip', 'chest', 'head',
    'shB', 'shF', 'elB', 'elF', 'haB', 'haF',
    'knB', 'knF', 'ftB', 'ftF'
  ];

  function clamp(v, a, b) {
    return v < a ? a : v > b ? b : v;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function smooth(t) {
    t = clamp(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  function wrap01(t) {
    t = t % 1;
    return t < 0 ? t + 1 : t;
  }

  function hypot(x, y) {
    return Math.sqrt(x * x + y * y);
  }

  function num(v, d) {
    return typeof v === 'number' && isFinite(v) ? v : d;
  }

  function flashAmt(v) {
    if (v === true) return 1;
    return clamp(num(v, 0), 0, 1);
  }

  function parseColor(c, fallback) {
    if (!c) return parseColor(fallback || '#888888');
    if (typeof c !== 'string') return [160, 160, 160];
    var s = c.trim();
    if (s.charAt(0) === '#') {
      var h = s.slice(1);
      if (h.length === 3) {
        h = h.charAt(0) + h.charAt(0) + h.charAt(1) + h.charAt(1) + h.charAt(2) + h.charAt(2);
      }
      if (h.length >= 6) {
        return [
          parseInt(h.slice(0, 2), 16) || 0,
          parseInt(h.slice(2, 4), 16) || 0,
          parseInt(h.slice(4, 6), 16) || 0
        ];
      }
    }
    var m = s.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)/i);
    if (m) return [+m[1], +m[2], +m[3]];
    return parseColor(fallback || '#888888');
  }

  function rgba(rgb, a) {
    return 'rgba(' + (rgb[0] | 0) + ',' + (rgb[1] | 0) + ',' + (rgb[2] | 0) + ',' + a + ')';
  }

  function mixRgb(a, b, t) {
    return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
  }

  function shadeRgb(rgb, amt) {
    if (amt >= 0) return mixRgb(rgb, [255, 255, 255], amt);
    return mixRgb(rgb, [0, 0, 0], -amt);
  }

  function flashRgb(rgb, flash) {
    if (!flash) return rgb;
    return mixRgb(rgb, [255, 255, 255], flash * 0.88);
  }

  function palRgb(palette, key, fallback, flash) {
    var src = (palette && palette[key]) || fallback;
    return flashRgb(parseColor(src, fallback), flash);
  }

  function resolvePalette(palette, defaults, flash) {
    var p = palette || {};
    return {
      skin: palRgb(p, 'skin', defaults.skin, flash),
      suit: palRgb(p, 'suit', defaults.suit, flash),
      accent: palRgb(p, 'accent', defaults.accent, flash),
      dark: palRgb(p, 'dark', defaults.dark, flash),
      hair: palRgb(p, 'hair', defaults.hair, flash)
    };
  }

  function P(hip, chest, head, shB, shF, elB, elF, haB, haF, knB, knF, ftB, ftF) {
    return {
      hip: hip, chest: chest, head: head,
      shB: shB, shF: shF, elB: elB, elF: elF, haB: haB, haF: haF,
      knB: knB, knF: knF, ftB: ftB, ftF: ftF
    };
  }

  function clonePose(src) {
    var o = {};
    for (var i = 0; i < JOINTS.length; i++) {
      var k = JOINTS[i];
      o[k] = [src[k][0], src[k][1]];
    }
    return o;
  }

  function lerpPose(a, b, t) {
    var o = {};
    t = smooth(t);
    for (var i = 0; i < JOINTS.length; i++) {
      var k = JOINTS[i];
      o[k] = [lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t)];
    }
    return o;
  }

  function sampleKeys(keys, t) {
    if (!keys || !keys.length) return clonePose(POSES.idle[0].pose);
    if (keys.length === 1) return clonePose(keys[0].pose);
    t = clamp(t, 0, 1);
    var i = 0;
    while (i < keys.length - 2 && t > keys[i + 1].t) i++;
    var a = keys[i];
    var b = keys[i + 1] || keys[i];
    var span = (b.t - a.t) || 1;
    return lerpPose(a.pose, b.pose, (t - a.t) / span);
  }

  function sampleLoop(keys, t) {
    t = wrap01(t);
    var wrapped = keys.slice();
    var last = keys[keys.length - 1];
    if (last.t < 1) wrapped.push({ t: 1, pose: keys[0].pose });
    return sampleKeys(wrapped, t);
  }

  var POSES = {
    idle: [
      { t: 0, pose: P(
        [0, 0], [3.2, -21.2], [6.0, -41.0],
        [-5.4, -18.6], [11.2, -17.8],
        [-9.6, -5.0], [15.4, -4.2],
        [-8.2, 7.6], [16.8, 7.4],
        [-8.2, 16.4], [8.6, 16.6],
        [-11.4, 34.4], [11.6, 34.4]
      ) },
      { t: 0.5, pose: P(
        [0, -0.7], [3.4, -22.1], [6.2, -42.0],
        [-5.6, -19.4], [11.4, -18.6],
        [-9.8, -5.8], [15.6, -5.0],
        [-8.4, 6.8], [17.0, 6.6],
        [-8.2, 16.2], [8.6, 16.4],
        [-11.4, 34.4], [11.6, 34.4]
      ) }
    ],
    walk: [
      { t: 0, pose: P(
        [1.0, -0.6], [4.4, -21.4], [7.2, -41.0],
        [-5.0, -18.8], [12.0, -17.6],
        [-4.8, -6.4], [18.6, -2.0],
        [-2.4, 5.2], [20.4, 9.2],
        [-14.8, 15.2], [14.8, 15.4],
        [-20.6, 33.6], [19.4, 33.8]
      ) },
      { t: 0.25, pose: P(
        [0.6, 1.0], [3.8, -20.0], [6.6, -39.6],
        [-5.6, -17.6], [11.4, -16.8],
        [-10.8, -3.6], [14.2, -5.2],
        [-9.4, 8.4], [15.2, 6.4],
        [-5.0, 17.6], [10.4, 13.8],
        [-6.4, 34.6], [13.2, 27.8]
      ) },
      { t: 0.5, pose: P(
        [1.0, -0.6], [4.4, -21.4], [7.2, -41.0],
        [-5.0, -18.8], [12.0, -17.6],
        [-13.8, -2.2], [11.6, -6.6],
        [-16.4, 9.0], [9.2, 5.0],
        [13.6, 15.4], [-13.8, 15.2],
        [18.4, 33.8], [-19.6, 33.6]
      ) },
      { t: 0.75, pose: P(
        [0.6, 1.0], [3.8, -20.0], [6.6, -39.6],
        [-5.6, -17.6], [11.4, -16.8],
        [-8.2, -5.4], [16.8, -3.4],
        [-6.4, 6.6], [18.4, 8.0],
        [10.0, 14.0], [-4.6, 17.4],
        [12.6, 28.0], [-6.0, 34.6]
      ) }
    ],
    attack0: [
      { t: 0, pose: P(
        [0, 0], [3.2, -21.2], [6.0, -41.0],
        [-5.4, -18.6], [11.2, -17.8],
        [-9.6, -5.0], [15.4, -4.2],
        [-8.2, 7.6], [16.8, 7.4],
        [-8.2, 16.4], [8.6, 16.6],
        [-11.4, 34.4], [11.6, 34.4]
      ) },
      { t: 0.22, pose: P(
        [-1.6, 0.5], [1.0, -20.8], [3.6, -40.4],
        [-7.2, -18.4], [8.8, -17.8],
        [-11.4, -4.2], [6.4, -10.2],
        [-10.0, 7.8], [1.6, -8.0],
        [-9.0, 16.6], [7.6, 16.4],
        [-12.4, 34.4], [10.4, 34.4]
      ) },
      { t: 0.52, pose: P(
        [3.0, -0.4], [7.4, -21.4], [10.2, -41.0],
        [-3.2, -19.0], [14.6, -18.6],
        [-7.4, -6.2], [27.8, -13.6],
        [-5.8, 6.0], [44.2, -14.4],
        [-10.6, 16.2], [12.2, 16.8],
        [-14.0, 34.4], [15.6, 34.4]
      ) },
      { t: 1, pose: P(
        [0.6, 0], [3.8, -21.0], [6.6, -40.8],
        [-5.2, -18.6], [11.6, -17.8],
        [-9.4, -4.8], [16.8, -5.6],
        [-8.0, 7.4], [20.2, 1.6],
        [-8.4, 16.4], [9.0, 16.6],
        [-11.6, 34.4], [12.0, 34.4]
      ) }
    ],
    attack1: [
      { t: 0, pose: P(
        [0.6, 0], [3.8, -21.0], [6.6, -40.8],
        [-5.2, -18.6], [11.6, -17.8],
        [-9.4, -4.8], [16.8, -5.6],
        [-8.0, 7.4], [20.2, 1.6],
        [-8.4, 16.4], [9.0, 16.6],
        [-11.6, 34.4], [12.0, 34.4]
      ) },
      { t: 0.24, pose: P(
        [-1.2, 0.7], [1.4, -20.4], [4.0, -40.0],
        [-8.0, -18.0], [8.2, -17.0],
        [-12.2, -3.2], [4.8, -16.2],
        [-10.8, 8.2], [-4.2, -9.6],
        [-9.6, 16.8], [7.2, 16.2],
        [-13.0, 34.4], [10.0, 34.4]
      ) },
      { t: 0.55, pose: P(
        [3.4, 0.2], [7.8, -20.8], [10.6, -40.2],
        [-2.8, -19.2], [15.4, -16.6],
        [-6.8, -7.0], [25.6, -20.4],
        [-5.0, 5.0], [40.4, -7.2],
        [-11.2, 16.4], [13.0, 17.0],
        [-14.6, 34.4], [16.4, 34.4]
      ) },
      { t: 1, pose: P(
        [0.8, 0], [4.0, -21.0], [6.8, -40.8],
        [-5.2, -18.6], [11.8, -17.6],
        [-9.4, -5.0], [16.2, -4.8],
        [-8.0, 7.2], [18.4, 5.8],
        [-8.4, 16.4], [9.2, 16.6],
        [-11.6, 34.4], [12.2, 34.4]
      ) }
    ],
    attack2: [
      { t: 0, pose: P(
        [0.8, 0], [4.0, -21.0], [6.8, -40.8],
        [-5.2, -18.6], [11.8, -17.6],
        [-9.4, -5.0], [16.2, -4.8],
        [-8.0, 7.2], [18.4, 5.8],
        [-8.4, 16.4], [9.2, 16.6],
        [-11.6, 34.4], [12.2, 34.4]
      ) },
      { t: 0.22, pose: P(
        [-2.0, 1.4], [-0.4, -19.6], [2.2, -39.2],
        [-8.8, -17.4], [8.0, -16.6],
        [-12.6, -2.6], [10.2, -11.8],
        [-11.2, 8.6], [5.4, -6.0],
        [-6.2, 17.0], [5.0, 12.0],
        [-9.0, 34.4], [2.8, 21.4]
      ) },
      { t: 0.5, pose: P(
        [-3.0, -1.6], [-2.2, -22.2], [0.4, -41.6],
        [-10.4, -20.0], [7.2, -19.2],
        [-14.4, -7.2], [12.4, -15.4],
        [-13.0, 3.8], [9.0, -9.8],
        [-12.4, 15.6], [19.2, 1.8],
        [-16.0, 33.8], [42.4, -3.6]
      ) },
      { t: 0.72, pose: P(
        [-1.6, -0.4], [-0.6, -21.2], [2.0, -40.8],
        [-9.0, -19.0], [8.6, -18.2],
        [-12.8, -5.8], [13.8, -11.4],
        [-11.4, 5.4], [11.2, -3.6],
        [-10.8, 16.0], [16.6, 7.4],
        [-14.0, 34.2], [34.8, 7.2]
      ) },
      { t: 1, pose: P(
        [0, 0], [3.2, -21.2], [6.0, -41.0],
        [-5.4, -18.6], [11.2, -17.8],
        [-9.6, -5.0], [15.4, -4.2],
        [-8.2, 7.6], [16.8, 7.4],
        [-8.2, 16.4], [8.6, 16.6],
        [-11.4, 34.4], [11.6, 34.4]
      ) }
    ],
    jump: [
      { t: 0, pose: P(
        [0.4, 1.8], [3.4, -19.0], [6.2, -38.6],
        [-5.2, -16.8], [11.0, -16.0],
        [-9.4, -3.2], [15.0, -2.6],
        [-8.0, 8.6], [16.4, 8.4],
        [-9.0, 14.6], [9.4, 14.4],
        [-11.2, 27.6], [12.0, 27.4]
      ) },
      { t: 0.45, pose: P(
        [0.8, -1.4], [4.0, -22.4], [6.8, -42.0],
        [-6.4, -20.2], [12.2, -19.4],
        [-12.8, -11.6], [18.0, -10.8],
        [-11.4, -3.4], [19.6, -2.6],
        [-10.2, 11.8], [11.0, 11.2],
        [-7.4, 21.4], [13.8, 20.6]
      ) },
      { t: 1, pose: P(
        [0.6, 0.4], [3.6, -20.8], [6.4, -40.4],
        [-5.8, -18.4], [11.6, -17.6],
        [-11.0, -7.2], [16.4, -6.4],
        [-9.6, 4.0], [18.0, 4.4],
        [-9.2, 14.6], [10.0, 14.2],
        [-8.8, 26.0], [12.8, 25.6]
      ) }
    ],
    airkick: [
      { t: 0, pose: P(
        [0.8, -1.4], [4.0, -22.4], [6.8, -42.0],
        [-6.4, -20.2], [12.2, -19.4],
        [-12.8, -11.6], [18.0, -10.8],
        [-11.4, -3.4], [19.6, -2.6],
        [-10.2, 11.8], [11.0, 11.2],
        [-7.4, 21.4], [13.8, 20.6]
      ) },
      { t: 0.28, pose: P(
        [-1.8, -0.6], [0.0, -21.6], [2.6, -41.2],
        [-9.2, -19.4], [8.6, -18.6],
        [-13.8, -9.6], [12.0, -13.6],
        [-12.4, -0.4], [9.4, -7.4],
        [-11.2, 12.4], [9.6, 7.6],
        [-9.2, 22.6], [12.0, 15.0]
      ) },
      { t: 0.58, pose: P(
        [-3.2, -2.0], [-2.4, -22.8], [0.2, -42.2],
        [-11.0, -20.6], [7.0, -19.8],
        [-15.2, -10.4], [12.8, -16.0],
        [-13.8, -1.4], [10.2, -9.6],
        [-13.0, 11.8], [18.8, 0.6],
        [-11.2, 22.0], [41.2, -6.2]
      ) },
      { t: 1, pose: P(
        [0.6, 0.2], [3.6, -21.0], [6.4, -40.8],
        [-6.0, -18.8], [11.6, -18.0],
        [-11.2, -8.0], [16.6, -7.2],
        [-9.8, 3.4], [18.2, 3.8],
        [-9.4, 14.0], [10.4, 13.4],
        [-8.6, 24.6], [13.2, 24.0]
      ) }
    ],
    dash: [
      { t: 0, pose: P(
        [3.4, 1.6], [9.0, -18.6], [12.4, -37.2],
        [-2.6, -16.8], [15.4, -16.0],
        [-12.4, -8.0], [8.6, -12.2],
        [-17.6, 1.4], [4.2, -6.0],
        [-13.2, 15.0], [15.0, 13.6],
        [-20.0, 32.6], [20.4, 30.2]
      ) },
      { t: 0.5, pose: P(
        [4.2, 0.8], [10.2, -19.4], [13.6, -38.0],
        [-1.8, -17.6], [16.4, -16.8],
        [-14.0, -9.4], [7.4, -13.8],
        [-20.2, -0.4], [2.6, -8.0],
        [-16.6, 14.2], [17.4, 12.8],
        [-24.2, 31.4], [23.6, 29.0]
      ) },
      { t: 1, pose: P(
        [2.2, 0.5], [6.8, -20.2], [9.8, -39.4],
        [-3.8, -18.0], [13.4, -17.0],
        [-11.6, -6.4], [11.4, -9.6],
        [-14.4, 4.4], [8.0, -2.4],
        [-10.6, 15.8], [12.2, 15.0],
        [-14.8, 33.8], [15.8, 33.0]
      ) }
    ],
    block: [
      { t: 0, pose: P(
        [0.2, 1.6], [2.4, -19.4], [4.8, -38.6],
        [-5.0, -17.2], [10.4, -16.6],
        [-3.8, -10.2], [12.6, -12.0],
        [7.2, -14.6], [15.4, -17.2],
        [-9.0, 16.2], [9.2, 16.4],
        [-12.2, 34.4], [12.2, 34.4]
      ) },
      { t: 0.5, pose: P(
        [0.2, 1.2], [2.6, -19.8], [5.0, -39.0],
        [-5.2, -17.6], [10.6, -17.0],
        [-4.0, -10.6], [12.8, -12.4],
        [7.0, -15.0], [15.6, -17.6],
        [-9.0, 16.2], [9.2, 16.4],
        [-12.2, 34.4], [12.2, 34.4]
      ) }
    ],
    hurt: [
      { t: 0, pose: P(
        [-2.4, 0.9], [-2.0, -19.8], [-5.4, -38.8],
        [-9.4, -17.4], [7.0, -16.6],
        [-15.2, -7.2], [9.4, -9.6],
        [-17.6, 3.4], [7.2, 1.8],
        [-10.0, 16.6], [7.4, 16.2],
        [-13.6, 34.4], [9.6, 34.4]
      ) },
      { t: 0.4, pose: P(
        [-4.0, 1.8], [-4.6, -18.6], [-8.8, -37.2],
        [-12.0, -16.4], [4.6, -15.6],
        [-17.6, -5.4], [7.2, -7.0],
        [-20.2, 5.6], [4.8, 5.0],
        [-11.4, 17.0], [6.0, 16.6],
        [-15.2, 34.4], [8.2, 34.4]
      ) },
      { t: 1, pose: P(
        [-1.2, 0.4], [0.6, -20.4], [-1.0, -39.8],
        [-7.4, -18.0], [9.0, -17.2],
        [-12.4, -5.8], [12.2, -6.2],
        [-12.4, 6.2], [13.6, 5.8],
        [-8.8, 16.4], [8.0, 16.4],
        [-12.0, 34.4], [10.6, 34.4]
      ) }
    ],
    grapple: [
      { t: 0, pose: P(
        [0.2, 0.4], [3.2, -20.8], [6.0, -40.6],
        [-5.6, -18.4], [11.0, -17.6],
        [-9.8, -4.8], [14.6, -7.0],
        [-8.4, 7.6], [16.2, 1.6],
        [-8.4, 16.4], [8.8, 16.6],
        [-11.6, 34.4], [11.8, 34.4]
      ) },
      { t: 0.28, pose: P(
        [-1.8, 0.9], [0.8, -20.2], [3.4, -40.0],
        [-7.6, -18.0], [8.8, -17.2],
        [-11.6, -3.8], [6.0, -13.8],
        [-10.2, 8.0], [0.6, -12.2],
        [-9.2, 16.6], [7.8, 16.4],
        [-12.4, 34.4], [10.6, 34.4]
      ) },
      { t: 0.55, pose: P(
        [2.8, -0.3], [7.2, -21.4], [10.0, -41.0],
        [-3.6, -19.0], [14.4, -18.4],
        [-7.8, -6.4], [28.2, -17.8],
        [-6.2, 5.8], [46.0, -19.6],
        [-10.2, 16.2], [12.0, 16.8],
        [-13.4, 34.4], [15.2, 34.4]
      ) },
      { t: 1, pose: P(
        [1.6, 0], [5.2, -21.0], [8.0, -40.8],
        [-4.6, -18.6], [12.8, -18.0],
        [-8.8, -5.4], [23.4, -14.0],
        [-7.2, 6.6], [37.2, -13.8],
        [-9.0, 16.4], [10.4, 16.6],
        [-12.2, 34.4], [13.4, 34.4]
      ) }
    ]
  };

  var THUG_BIAS = {
    hip: [0, 0.6], chest: [0.6, 0.8], head: [0.8, 1.0],
    shB: [-2.4, 0.6], shF: [2.6, 0.6],
    elB: [-2.0, 0.8], elF: [2.2, 0.8],
    haB: [-1.8, 1.0], haF: [2.0, 1.0],
    knB: [-1.2, 0.3], knF: [1.2, 0.3],
    ftB: [-1.6, 0], ftF: [1.6, 0]
  };

  function applyBias(pose, bias, amount) {
    var o = clonePose(pose);
    for (var i = 0; i < JOINTS.length; i++) {
      var k = JOINTS[i];
      o[k][0] += bias[k][0] * amount;
      o[k][1] += bias[k][1] * amount;
    }
    return o;
  }

  function breathe(pose, time, amp) {
    var o = clonePose(pose);
    var w = Math.sin(time * 2.4) * amp;
    o.chest[1] -= w;
    o.head[1] -= w * 1.15;
    o.shB[1] -= w * 0.7;
    o.shF[1] -= w * 0.7;
    return o;
  }

  function resolveState(opts) {
    if (opts && opts.block) return 'block';
    var s = (opts && opts.state) || 'idle';
    if (POSES[s]) return s;
    if (s === 'attack') return 'attack0';
    if (s === 'kick') return 'attack2';
    return 'idle';
  }

  function stateClock(opts, looping, period) {
    var st = num(opts && opts.stateT, 0);
    var tm = num(opts && opts.time, 0);
    if (looping) {
      if (st > 1) return wrap01(st / period);
      if (st > 0) return wrap01(st + tm / period);
      return wrap01(tm / period);
    }
    if (st > 1) return clamp(st / period, 0, 1);
    return clamp(st, 0, 1);
  }

  function poseFor(opts, kind) {
    var state = resolveState(opts);
    var looping = state === 'idle' || state === 'walk' || state === 'block' || state === 'dash';
    var period = state === 'walk' ? 0.52 : state === 'dash' ? 0.28 : state === 'block' ? 0.7 : 0.9;
    var t = stateClock(opts, looping, period);
    var pose;
    if (state === 'idle' || state === 'walk' || state === 'block' || state === 'dash') {
      pose = sampleLoop(POSES[state], t);
    } else {
      pose = sampleKeys(POSES[state], t);
    }
    var time = num(opts && opts.time, num(opts && opts.stateT, 0));
    if (state === 'idle' || state === 'block') pose = breathe(pose, time, state === 'block' ? 0.35 : 0.7);
    if (kind === 'thug') pose = applyBias(pose, THUG_BIAS, 1);
    return { pose: pose, state: state, t: t, time: time };
  }

  function capsule(ctx, x0, y0, x1, y1, r0, r1) {
    var dx = x1 - x0;
    var dy = y1 - y0;
    var len = hypot(dx, dy) || 0.0001;
    var nx = -dy / len;
    var ny = dx / len;
    var a0 = Math.atan2(ny, nx);
    ctx.beginPath();
    ctx.moveTo(x0 + nx * r0, y0 + ny * r0);
    ctx.lineTo(x1 + nx * r1, y1 + ny * r1);
    ctx.arc(x1, y1, r1, a0, a0 + Math.PI, false);
    ctx.lineTo(x0 - nx * r0, y0 - ny * r0);
    ctx.arc(x0, y0, r0, a0 + Math.PI, a0 + Math.PI * 2, false);
    ctx.closePath();
  }

  function fillStroke(ctx, fill, stroke, lw) {
    ctx.fillStyle = fill;
    ctx.fill();
    if (stroke) {
      ctx.strokeStyle = stroke;
      ctx.lineWidth = lw || 1.15;
      ctx.stroke();
    }
  }

  function poly(ctx, pts, fill, stroke, lw) {
    if (!pts.length) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (var i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    fillStroke(ctx, fill, stroke, lw);
  }

  function oval(ctx, x, y, rx, ry, rot, fill, stroke, lw) {
    ctx.beginPath();
    ctx.ellipse(x, y, Math.max(0.4, rx), Math.max(0.4, ry), rot || 0, 0, Math.PI * 2);
    fillStroke(ctx, fill, stroke, lw);
  }

  function drawLimb(ctx, a, b, r0, r1, fill, dark, light) {
    capsule(ctx, a[0], a[1], b[0], b[1], r0 + 1.15, r1 + 1.15);
    ctx.fillStyle = rgba(dark, 0.96);
    ctx.fill();
    capsule(ctx, a[0], a[1], b[0], b[1], r0, r1);
    ctx.fillStyle = rgba(fill, 1);
    ctx.fill();
    var dx = b[0] - a[0];
    var dy = b[1] - a[1];
    var len = hypot(dx, dy) || 1;
    var nx = -dy / len;
    var ny = dx / len;
    capsule(
      ctx,
      a[0] + nx * r0 * 0.3, a[1] + ny * r0 * 0.3,
      b[0] + nx * r1 * 0.3, b[1] + ny * r1 * 0.3,
      r0 * 0.36, r1 * 0.34
    );
    ctx.fillStyle = rgba(light, 0.4);
    ctx.fill();
  }

  function muscleBulge(ctx, a, b, r, fill, dark) {
    var mx = lerp(a[0], b[0], 0.4);
    var my = lerp(a[1], b[1], 0.4);
    oval(ctx, mx, my, r * 1.18, r * 0.98, 0, rgba(dark, 0.9), null);
    oval(ctx, mx, my, r * 1.05, r * 0.88, 0, rgba(fill, 1), null);
    oval(ctx, mx - r * 0.22, my - r * 0.24, r * 0.34, r * 0.26, 0, rgba(shadeRgb(fill, 0.28), 0.45), null);
  }

  function jointBall(ctx, p, r, fill, dark) {
    oval(ctx, p[0], p[1], r + 0.85, r + 0.85, 0, rgba(dark, 1), null);
    oval(ctx, p[0], p[1], r, r, 0, rgba(fill, 1), rgba(dark, 0.7), 0.8);
    oval(ctx, p[0] - r * 0.25, p[1] - r * 0.28, r * 0.32, r * 0.26, 0, rgba(shadeRgb(fill, 0.35), 0.55), null);
  }

  function drawBoot(ctx, knee, foot, pal, bulk) {
    var dx = foot[0] - knee[0];
    var dy = foot[1] - knee[1];
    var ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(foot[0], foot[1]);
    ctx.rotate(ang * 0.18);
    var w = 8.6 * bulk;
    var h = 5.4 * bulk;
    poly(ctx, [
      [-w * 0.46, -h * 0.62],
      [w * 0.78, -h * 0.46],
      [w * 1.02, h * 0.16],
      [w * 0.58, h * 0.68],
      [-w * 0.62, h * 0.62],
      [-w * 0.78, h * 0.04]
    ], rgba(pal.dark, 1), rgba(shadeRgb(pal.dark, -0.2), 1), 1);
    poly(ctx, [
      [-w * 0.3, -h * 0.32],
      [w * 0.54, -h * 0.24],
      [w * 0.64, h * 0.14],
      [-w * 0.24, h * 0.2]
    ], rgba(pal.suit, 1), null);
    ctx.fillStyle = rgba(pal.accent, 0.88);
    ctx.fillRect(-w * 0.08, -h * 0.1, w * 0.48, 1.5);
    ctx.restore();
  }

  function drawFist(ctx, elbow, hand, pal, bulk, open, armored) {
    var dx = hand[0] - elbow[0];
    var dy = hand[1] - elbow[1];
    var ang = Math.atan2(dy, dx);
    var r = 5.2 * bulk;
    ctx.save();
    ctx.translate(hand[0], hand[1]);
    ctx.rotate(ang);
    oval(ctx, 0.5, 0, r + 1.0, r * 0.96, 0, rgba(pal.dark, 1), null);
    oval(ctx, 0.3, 0, r, r * 0.88, 0, rgba(armored ? shadeRgb(pal.suit, 0.08) : pal.skin, 1), rgba(pal.dark, 0.75), 0.9);
    if (open) {
      ctx.strokeStyle = rgba(pal.dark, 0.85);
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(r * 0.2, -r * 0.55);
      ctx.lineTo(r * 1.2, -r * 0.9);
      ctx.moveTo(r * 0.35, -r * 0.1);
      ctx.lineTo(r * 1.4, -r * 0.12);
      ctx.moveTo(r * 0.3, r * 0.28);
      ctx.lineTo(r * 1.25, r * 0.58);
      ctx.stroke();
      oval(ctx, r * 0.9, 0, 2.2, 2.2, 0, rgba(pal.accent, 0.9), null);
    } else {
      ctx.fillStyle = rgba(shadeRgb(armored ? pal.suit : pal.skin, -0.18), 0.95);
      ctx.fillRect(-r * 0.12, -r * 0.64, r * 1.02, r * 0.3);
      ctx.fillRect(-r * 0.12, -r * 0.22, r * 1.12, r * 0.28);
      ctx.fillRect(-r * 0.12, r * 0.18, r * 1.02, r * 0.28);
      oval(ctx, -r * 0.12, r * 0.58, r * 0.44, r * 0.34, 0.4, rgba(shadeRgb(pal.skin, -0.08), 1), null);
    }
    ctx.fillStyle = rgba(pal.accent, 0.78);
    ctx.fillRect(-r * 0.92, -r * 0.2, r * 0.62, r * 0.4);
    ctx.restore();
  }

  function drawPipe(ctx, elbow, hand, pal) {
    var dx = hand[0] - elbow[0];
    var dy = hand[1] - elbow[1];
    var ang = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(hand[0], hand[1]);
    ctx.rotate(ang);
    ctx.fillStyle = rgba(shadeRgb(pal.dark, 0.12), 1);
    ctx.fillRect(-3, -3.1, 32, 6.2);
    ctx.fillStyle = rgba([176, 180, 186], 1);
    ctx.fillRect(-1, -2.2, 29, 4.4);
    ctx.fillStyle = rgba([96, 100, 108], 1);
    ctx.fillRect(26.4, -3.4, 5.2, 6.8);
    ctx.fillStyle = rgba(pal.accent, 0.85);
    ctx.fillRect(8, -2.2, 2.6, 4.4);
    ctx.fillStyle = rgba([210, 214, 218], 0.55);
    ctx.fillRect(2, -1.6, 18, 1.2);
    ctx.restore();
  }

  function drawHeadFighter(ctx, pose, pal, time) {
    var hx = pose.head[0];
    var hy = pose.head[1];
    drawLimb(ctx, [pose.chest[0] + 0.6, pose.chest[1] - 1.4], [hx - 0.4, hy + 8.0], 3.8, 4.1, pal.skin, pal.dark, shadeRgb(pal.skin, 0.25));
    oval(ctx, hx + 0.5, hy + 0.7, 9.4, 10.2, 0.06, rgba(pal.dark, 1), null);
    oval(ctx, hx + 0.3, hy + 0.5, 8.5, 9.4, 0.06, rgba(pal.skin, 1), rgba(pal.dark, 0.7), 1);
    poly(ctx, [
      [hx - 7.6, hy - 5.6],
      [hx + 8.4, hy - 6.4],
      [hx + 9.0, hy - 1.6],
      [hx - 7.2, hy - 0.8]
    ], rgba(shadeRgb(pal.suit, -0.08), 1), rgba(pal.dark, 0.85), 1);
    poly(ctx, [
      [hx - 7.0, hy - 1.4],
      [hx + 8.2, hy - 2.6],
      [hx + 8.6, hy + 1.8],
      [hx - 6.6, hy + 2.6]
    ], rgba(pal.dark, 1), null);
    ctx.fillStyle = rgba(pal.accent, 0.96);
    ctx.fillRect(hx - 5.4, hy - 0.55, 12.6, 1.9);
    ctx.fillStyle = rgba(shadeRgb(pal.accent, 0.45), 0.75);
    ctx.fillRect(hx + 4.0, hy - 0.4, 2.6, 1.5);
    poly(ctx, [
      [hx + 4.8, hy + 3.0],
      [hx + 8.6, hy + 3.4],
      [hx + 8.2, hy + 6.6],
      [hx + 4.4, hy + 6.2]
    ], rgba(shadeRgb(pal.skin, -0.1), 1), rgba(pal.dark, 0.5), 0.8);
    poly(ctx, [
      [hx - 8.0, hy - 4.0],
      [hx - 5.4, hy - 11.0],
      [hx - 1.4, hy - 8.0],
      [hx + 1.8, hy - 11.8],
      [hx + 5.4, hy - 7.8],
      [hx + 8.4, hy - 9.8],
      [hx + 8.8, hy - 3.6],
      [hx - 7.4, hy - 2.6]
    ], rgba(pal.hair, 1), rgba(pal.dark, 0.8), 0.9);
    ctx.strokeStyle = rgba(pal.accent, 0.6);
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(hx - 8.2, hy + 1.4);
    ctx.quadraticCurveTo(hx - 10.4, hy + 3.8, hx - 7.8, hy + 6.2);
    ctx.stroke();
    oval(ctx, hx - 8.0, hy + 2.2, 1.7, 2.2, 0, rgba(pal.dark, 1), rgba(pal.accent, 0.5), 0.8);
    var blink = (Math.sin(time * 1.7) > 0.96) ? 0.15 : 1;
    ctx.fillStyle = rgba(pal.dark, 0.28 * blink);
    ctx.fillRect(hx + 2.0, hy + 3.6, 3.4, 0.8);
  }

  function drawHeadThug(ctx, pose, pal) {
    var hx = pose.head[0];
    var hy = pose.head[1];
    drawLimb(ctx, [pose.chest[0] + 0.4, pose.chest[1] - 1.0], [hx, hy + 8.2], 4.6, 4.9, pal.skin, pal.dark, shadeRgb(pal.skin, 0.2));
    oval(ctx, hx + 0.4, hy + 0.9, 10.4, 10.8, 0.03, rgba(pal.dark, 1), null);
    oval(ctx, hx + 0.3, hy + 0.7, 9.5, 10.0, 0.03, rgba(pal.skin, 1), rgba(pal.dark, 0.7), 1);
    poly(ctx, [
      [hx - 8.8, hy - 5.2],
      [hx - 2.6, hy - 10.2],
      [hx + 3.8, hy - 9.4],
      [hx + 9.2, hy - 4.8],
      [hx + 8.2, hy - 2.4],
      [hx - 8.0, hy - 2.8]
    ], rgba(pal.hair, 1), null);
    ctx.fillStyle = rgba(pal.dark, 0.92);
    ctx.fillRect(hx + 1.4, hy - 0.5, 5.2, 1.7);
    ctx.fillRect(hx - 4.0, hy - 0.3, 3.8, 1.5);
    ctx.fillStyle = rgba(shadeRgb(pal.skin, -0.28), 1);
    ctx.fillRect(hx + 2.2, hy + 1.3, 1.5, 1.5);
    ctx.fillRect(hx - 2.6, hy + 1.4, 1.4, 1.4);
    ctx.strokeStyle = rgba(pal.dark, 0.88);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(hx + 1.6, hy + 6.0);
    ctx.quadraticCurveTo(hx + 4.8, hy + 7.4, hx + 7.4, hy + 5.4);
    ctx.stroke();
    oval(ctx, hx - 8.6, hy + 1.8, 2.1, 2.7, 0, rgba(shadeRgb(pal.skin, -0.1), 1), rgba(pal.dark, 0.6), 0.8);
    ctx.fillStyle = rgba(shadeRgb(pal.skin, -0.2), 0.7);
    ctx.fillRect(hx + 1.0, hy + 7.6, 6.4, 2.0);
    ctx.fillStyle = rgba(pal.accent, 0.8);
    ctx.fillRect(hx - 1.4, hy + 8.6, 6.2, 1.6);
  }

  function drawTorso(ctx, pose, pal, bulk, armored) {
    var hip = pose.hip;
    var chest = pose.chest;
    var shB = pose.shB;
    var shF = pose.shF;
    var w = 11.6 * bulk;

    poly(ctx, [
      [chest[0] - w * 0.82, chest[1] + 0.6],
      [shB[0] - 2.0, shB[1] + 1.6],
      [shF[0] + 2.2, shF[1] + 1.4],
      [chest[0] + w * 0.98, chest[1] + 1.8],
      [hip[0] + w * 0.78, hip[1] + 4.0],
      [hip[0] - w * 0.76, hip[1] + 3.8]
    ], rgba(pal.dark, 1), null);

    poly(ctx, [
      [chest[0] - w * 0.72, chest[1] + 1.2],
      [shB[0] - 1.0, shB[1] + 2.4],
      [shF[0] + 1.2, shF[1] + 2.2],
      [chest[0] + w * 0.86, chest[1] + 2.4],
      [hip[0] + w * 0.66, hip[1] + 3.0],
      [hip[0] - w * 0.64, hip[1] + 2.8]
    ], rgba(pal.suit, 1), rgba(pal.dark, 0.85), 1.15);

    if (armored) {
      poly(ctx, [
        [chest[0] - 7.6 * bulk, chest[1] - 2.0],
        [chest[0] + 1.0, chest[1] - 2.6],
        [chest[0] + 0.4, chest[1] + 5.4],
        [chest[0] - 7.0 * bulk, chest[1] + 5.8]
      ], rgba(shadeRgb(pal.suit, 0.16), 1), rgba(pal.dark, 0.9), 1);
      poly(ctx, [
        [chest[0] + 1.2, chest[1] - 2.6],
        [chest[0] + 8.6 * bulk, chest[1] - 2.2],
        [chest[0] + 8.0 * bulk, chest[1] + 5.6],
        [chest[0] + 0.6, chest[1] + 5.4]
      ], rgba(shadeRgb(pal.suit, 0.1), 1), rgba(pal.dark, 0.9), 1);
      poly(ctx, [
        [chest[0] - 6.4 * bulk, chest[1] + 6.4],
        [chest[0] + 7.4 * bulk, chest[1] + 6.0],
        [chest[0] + 6.6 * bulk, chest[1] + 11.4],
        [chest[0] - 5.8 * bulk, chest[1] + 11.8]
      ], rgba(shadeRgb(pal.suit, -0.04), 1), rgba(pal.dark, 0.8), 1);
      ctx.fillStyle = rgba(pal.accent, 0.92);
      ctx.fillRect(chest[0] - 1.2, chest[1] - 0.4, 2.4, 10.4);
      ctx.fillStyle = rgba(shadeRgb(pal.accent, 0.3), 0.55);
      ctx.fillRect(chest[0] - 6.0 * bulk, chest[1] + 0.6, 12.2 * bulk, 1.4);
      poly(ctx, [
        [hip[0] - 8.0 * bulk, hip[1] - 1.8],
        [hip[0] + 8.2 * bulk, hip[1] - 2.0],
        [hip[0] + 7.2 * bulk, hip[1] + 4.2],
        [hip[0] - 7.0 * bulk, hip[1] + 4.0]
      ], rgba(pal.dark, 1), rgba(pal.accent, 0.5), 1);
      ctx.fillStyle = rgba(pal.accent, 0.7);
      ctx.fillRect(hip[0] - 2.0, hip[1] - 0.4, 4.0, 2.2);
    } else {
      oval(ctx, chest[0] - 3.4 * bulk, chest[1] + 3.4, 5.4 * bulk, 4.6 * bulk, -0.2, rgba(shadeRgb(pal.suit, 0.08), 1), rgba(pal.dark, 0.55), 0.9);
      oval(ctx, chest[0] + 4.2 * bulk, chest[1] + 3.2, 5.8 * bulk, 4.8 * bulk, 0.18, rgba(shadeRgb(pal.suit, 0.12), 1), rgba(pal.dark, 0.55), 0.9);
      ctx.strokeStyle = rgba(pal.dark, 0.5);
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(chest[0] - 5.2, chest[1] + 9.0);
      ctx.lineTo(chest[0] + 6.0, chest[1] + 8.8);
      ctx.moveTo(chest[0] - 4.4, chest[1] + 12.0);
      ctx.lineTo(chest[0] + 5.2, chest[1] + 11.8);
      ctx.stroke();
      ctx.fillStyle = rgba(pal.accent, 0.85);
      ctx.fillRect(hip[0] - 8.0 * bulk, hip[1] + 0.2, 16.0 * bulk, 2.6);
      ctx.fillStyle = rgba(pal.dark, 0.8);
      ctx.fillRect(hip[0] - 1.6, hip[1] + 0.2, 3.2, 2.6);
    }

    oval(ctx, shB[0], shB[1], 5.6 * bulk, 4.6 * bulk, -0.35, rgba(armored ? pal.dark : shadeRgb(pal.suit, -0.06), 1), rgba(pal.dark, 0.8), 1);
    oval(ctx, shF[0], shF[1], 6.2 * bulk, 5.0 * bulk, 0.28, rgba(armored ? shadeRgb(pal.suit, 0.1) : pal.suit, 1), rgba(pal.dark, 0.8), 1);
    if (armored) {
      poly(ctx, [
        [shF[0] - 4.4, shF[1] - 3.4],
        [shF[0] + 5.2, shF[1] - 2.6],
        [shF[0] + 4.6, shF[1] + 2.8],
        [shF[0] - 4.0, shF[1] + 3.2]
      ], rgba(shadeRgb(pal.suit, 0.14), 1), rgba(pal.dark, 0.85), 1);
      ctx.fillStyle = rgba(pal.accent, 0.8);
      ctx.fillRect(shF[0] - 1.6, shF[1] - 0.7, 3.6, 1.5);
    }
  }

  function drawArm(ctx, pose, front, pal, bulk, open, pipe, armored) {
    var sh = front ? pose.shF : pose.shB;
    var el = front ? pose.elF : pose.elB;
    var ha = front ? pose.haF : pose.haB;
    var skin = front ? pal.skin : shadeRgb(pal.skin, -0.12);
    var suit = front ? pal.suit : shadeRgb(pal.suit, -0.1);
    var upperFill = armored ? suit : skin;
    var upperR0 = (front ? 5.8 : 5.1) * bulk;
    var upperR1 = (front ? 4.8 : 4.2) * bulk;
    var lowerR0 = (front ? 4.6 : 4.1) * bulk;
    var lowerR1 = (front ? 4.0 : 3.6) * bulk;
    drawLimb(ctx, sh, el, upperR0, upperR1, upperFill, pal.dark, shadeRgb(upperFill, 0.28));
    muscleBulge(ctx, sh, el, upperR0 * 0.92, upperFill, pal.dark);
    jointBall(ctx, el, (front ? 4.2 : 3.7) * bulk, armored ? suit : skin, pal.dark);
    drawLimb(ctx, el, ha, lowerR0, lowerR1, skin, pal.dark, shadeRgb(skin, 0.22));
    if (armored) {
      var mx = lerp(el[0], ha[0], 0.45);
      var my = lerp(el[1], ha[1], 0.45);
      oval(ctx, mx, my, 4.4 * bulk, 3.5 * bulk, 0, rgba(suit, 0.92), rgba(pal.dark, 0.7), 0.8);
    }
    if (pipe && front) drawPipe(ctx, el, ha, pal);
    drawFist(ctx, el, ha, pal, bulk * (front ? 1 : 0.92), open && front, armored && !open);
  }

  function drawLeg(ctx, pose, front, pal, bulk) {
    var hip = pose.hip;
    var kn = front ? pose.knF : pose.knB;
    var ft = front ? pose.ftF : pose.ftB;
    var hipJ = [hip[0] + (front ? 3.8 : -3.6) * bulk, hip[1] + 2.4];
    var suit = front ? pal.suit : shadeRgb(pal.suit, -0.12);
    drawLimb(ctx, hipJ, kn, (front ? 6.6 : 5.8) * bulk, (front ? 5.4 : 4.8) * bulk, suit, pal.dark, shadeRgb(suit, 0.25));
    muscleBulge(ctx, hipJ, kn, (front ? 6.0 : 5.2) * bulk, suit, pal.dark);
    jointBall(ctx, kn, (front ? 4.6 : 4.0) * bulk, suit, pal.dark);
    drawLimb(ctx, kn, ft, (front ? 5.2 : 4.6) * bulk, (front ? 4.4 : 3.9) * bulk, shadeRgb(suit, -0.06), pal.dark, shadeRgb(suit, 0.2));
    drawBoot(ctx, kn, ft, pal, bulk * (front ? 1 : 0.92));
  }

  function drawGuardAura(ctx, pose, pal, time) {
    var cx = (pose.haF[0] + pose.chest[0]) * 0.5 + 5;
    var cy = (pose.haF[1] + pose.chest[1]) * 0.5;
    var pulse = 0.55 + Math.sin(time * 8) * 0.12;
    ctx.save();
    ctx.globalAlpha = 0.3 * pulse;
    oval(ctx, cx, cy, 18, 20, 0, rgba(pal.accent, 0.35), rgba(pal.accent, 0.9), 1.7);
    ctx.restore();
    ctx.strokeStyle = rgba(pal.accent, 0.75);
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(cx, cy, 15.5 + Math.sin(time * 6) * 1.2, -0.95, 0.95);
    ctx.stroke();
  }

  function drawAttackTrail(ctx, pose, state, t, pal) {
    if (t < 0.35 || t > 0.78) return;
    ctx.save();
    ctx.strokeStyle = rgba(pal.accent, 0.5);
    ctx.lineWidth = 2.6;
    ctx.lineCap = 'round';
    ctx.beginPath();
    if (state === 'attack2' || state === 'airkick') {
      ctx.moveTo(pose.knF[0], pose.knF[1]);
      ctx.quadraticCurveTo(pose.ftF[0] - 10, pose.ftF[1] - 12, pose.ftF[0] + 5, pose.ftF[1]);
    } else if (state === 'grapple') {
      ctx.moveTo(pose.haF[0] - 12, pose.haF[1] + 4);
      ctx.lineTo(pose.haF[0] + 10, pose.haF[1] - 2);
    } else {
      ctx.moveTo(pose.elF[0], pose.elF[1]);
      ctx.quadraticCurveTo(pose.haF[0] - 4, pose.haF[1] - 9, pose.haF[0] + 7, pose.haF[1]);
    }
    ctx.stroke();
    ctx.restore();
  }

  function drawHumanoid(ctx, opts, kind) {
    if (!ctx) return;
    opts = opts || {};
    var flash = flashAmt(opts.flash);
    var pal = resolvePalette(opts.palette, kind === 'thug' ? DEFAULT_THUG : DEFAULT_FIGHTER, flash);
    var scale = num(opts.scale, num(opts.zScale, 1));
    var facing = num(opts.facing, 1) >= 0 ? 1 : -1;
    var footY = num(opts.footY, num(opts.bodyY, 0) + 34 * scale);
    var bodyY = num(opts.bodyY, footY - 34 * scale);
    var x = num(opts.x, 0);
    var info = poseFor(opts, kind);
    var pose = info.pose;
    var bulk = kind === 'thug' ? 1.38 : 1.08;
    var armored = kind !== 'thug';
    var weapon = opts.weapon;
    if (kind === 'thug' && weapon == null) weapon = (info.state.indexOf('attack') === 0) ? 'pipe' : 'fist';
    var usePipe = kind === 'thug' && weapon === 'pipe';
    var openHand = info.state === 'grapple' && info.t > 0.35;

    ctx.save();
    ctx.translate(x, bodyY);
    ctx.scale(facing * scale, scale);
    ctx.lineJoin = 'round';
    ctx.lineCap = 'round';

    if (info.state === 'dash') {
      ctx.save();
      ctx.globalAlpha = 0.18;
      ctx.translate(-10, 0);
      drawLeg(ctx, pose, false, pal, bulk);
      drawTorso(ctx, pose, pal, bulk, armored);
      ctx.restore();
    }

    drawArm(ctx, pose, false, pal, bulk, false, false, armored);
    drawLeg(ctx, pose, false, pal, bulk);
    drawTorso(ctx, pose, pal, bulk, armored);
    drawLeg(ctx, pose, true, pal, bulk);
    if (kind === 'thug') drawHeadThug(ctx, pose, pal);
    else drawHeadFighter(ctx, pose, pal, info.time);
    drawArm(ctx, pose, true, pal, bulk, openHand, usePipe, armored);
    drawAttackTrail(ctx, pose, info.state, info.t, pal);
    if (info.state === 'block') drawGuardAura(ctx, pose, pal, info.time);

    if (flash > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = flash * 0.28;
      oval(ctx, pose.chest[0], pose.chest[1] + 4, 18 * bulk, 26 * bulk, 0, 'rgba(255,255,255,0.7)', null);
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
    }

    ctx.restore();
  }

  function drawRotor(ctx, x, y, spin, len, palDark, accent) {
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(spin);
    ctx.fillStyle = rgba(accent, 0.18);
    ctx.beginPath();
    ctx.ellipse(0, 0, len * 1.05, len * 0.42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = rgba(palDark, 0.95);
    ctx.lineWidth = 2.6;
    ctx.beginPath();
    ctx.moveTo(-len, 0);
    ctx.lineTo(len, 0);
    ctx.moveTo(0, -len * 0.72);
    ctx.lineTo(0, len * 0.72);
    ctx.stroke();
    ctx.fillStyle = rgba(accent, 0.62);
    ctx.beginPath();
    ctx.ellipse(len * 0.55, 0, len * 0.46, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(-len * 0.55, 0, len * 0.46, 1.8, 0, 0, Math.PI * 2);
    ctx.fill();
    oval(ctx, 0, 0, 2.6, 2.6, 0, rgba(accent, 0.95), rgba(palDark, 1), 0.8);
    ctx.restore();
  }

  SteelAlleyDraw.shadow = function (ctx, x, footY, zScale, jumpY) {
    if (!ctx) return;
    var zs = num(zScale, 1);
    var lift = Math.max(0, num(jumpY, 0));
    var shrink = 1 / (1 + lift * 0.014);
    var rx = 24 * zs * shrink;
    var ry = 7.6 * zs * shrink;
    var alpha = 0.48 * shrink * shrink;
    ctx.save();
    ctx.translate(num(x, 0), num(footY, 0));
    var g = ctx.createRadialGradient(0, 0, 1, 0, 0, rx);
    g.addColorStop(0, 'rgba(8,10,14,' + (alpha + 0.08) + ')');
    g.addColorStop(0.55, 'rgba(8,10,14,' + alpha + ')');
    g.addColorStop(1, 'rgba(8,10,14,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.ellipse(0, 0, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  SteelAlleyDraw.fighter = function (ctx, opts) {
    drawHumanoid(ctx, opts, 'fighter');
  };

  SteelAlleyDraw.thug = function (ctx, opts) {
    drawHumanoid(ctx, opts, 'thug');
  };

  SteelAlleyDraw.drone = function (ctx, opts) {
    if (!ctx) return;
    opts = opts || {};
    var flash = flashAmt(opts.flash);
    var scale = num(opts.scale, num(opts.zScale, 1));
    var facing = num(opts.facing, 1) >= 0 ? 1 : -1;
    var x = num(opts.x, 0);
    var footY = num(opts.footY, num(opts.bodyY, 0) + 48 * scale);
    var time = num(opts.time, num(opts.stateT, 0));
    var hover = 36 * scale + Math.sin(time * 3.2) * 3.2 * scale;
    var bodyY = num(opts.bodyY, footY - hover);
    var charge = clamp(num(opts.charge, opts.state === 'charge' || opts.state === 'attack' ? clamp(num(opts.stateT, 0), 0, 1) : 0), 0, 1);
    var dark = flashRgb(parseColor('#1a222c'), flash);
    var metal = flashRgb(parseColor('#4a5868'), flash);
    var accent = flashRgb(parseColor('#3ce0d2'), flash);
    var hot = flashRgb(parseColor('#ff4a3a'), flash);
    var spin = time * 18;

    SteelAlleyDraw.shadow(ctx, x, footY, scale * 0.9, Math.max(0, footY - bodyY - 18 * scale));

    ctx.save();
    ctx.translate(x, bodyY);
    ctx.scale(facing * scale, scale);

    ctx.strokeStyle = rgba(metal, 0.95);
    ctx.lineWidth = 3.0;
    ctx.beginPath();
    ctx.moveTo(-16, -2);
    ctx.lineTo(-24, -13);
    ctx.moveTo(16, -2);
    ctx.lineTo(24, -13);
    ctx.moveTo(-13, 5);
    ctx.lineTo(-20, 13);
    ctx.moveTo(13, 5);
    ctx.lineTo(20, 13);
    ctx.stroke();

    drawRotor(ctx, -24, -14, spin, 10.5, dark, accent);
    drawRotor(ctx, 24, -14, -spin, 10.5, dark, accent);
    drawRotor(ctx, -20, 14, -spin * 1.05, 9.2, dark, accent);
    drawRotor(ctx, 20, 14, spin * 1.05, 9.2, dark, accent);

    poly(ctx, [
      [-16, -9], [12, -11], [18, -2], [16, 9], [-14, 10], [-19, 1]
    ], rgba(dark, 1), rgba(shadeRgb(dark, -0.2), 1), 1.3);
    poly(ctx, [
      [-13, -7], [10, -8.4], [14, -1], [12, 7], [-11, 7.6], [-15, 0.4]
    ], rgba(metal, 1), rgba(dark, 0.8), 1);
    ctx.fillStyle = rgba(accent, 0.88);
    ctx.fillRect(-9, -1.4, 14, 2.5);
    ctx.strokeStyle = rgba(dark, 0.7);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(-10, 3.4);
    ctx.lineTo(8, 3.2);
    ctx.moveTo(-8, -4.4);
    ctx.lineTo(7, -4.6);
    ctx.stroke();
    oval(ctx, 13.2, 0.2, 5.0, 5.0, 0, rgba(dark, 1), rgba(metal, 1), 1.1);
    oval(ctx, 14.0, 0.2, 3.0, 3.0, 0, rgba(charge > 0.15 ? hot : accent, 1), null);

    ctx.strokeStyle = rgba(metal, 1);
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-2, -10);
    ctx.lineTo(-1, -18);
    ctx.stroke();
    oval(ctx, -1, -19, 1.8, 1.8, 0, rgba(accent, 0.95), null);

    if (charge > 0.02) {
      var glow = ctx.createRadialGradient(16, 0, 1, 16, 0, 12 + charge * 18);
      glow.addColorStop(0, rgba(hot, 0.55 + charge * 0.35));
      glow.addColorStop(1, rgba(hot, 0));
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(16, 0, 12 + charge * 18, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = rgba(hot, 0.4 + charge * 0.5);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(18, 0);
      ctx.lineTo(32 + charge * 20, Math.sin(time * 20) * 1.4);
      ctx.stroke();
    }

    if (flash > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = flash * 0.3;
      oval(ctx, 0, 0, 20, 14, 0, 'rgba(255,255,255,0.8)', null);
    }
    ctx.restore();
  };

  function drawBossHammer(ctx, hx, hy, ang, pal) {
    ctx.save();
    ctx.translate(hx, hy);
    ctx.rotate(ang);
    ctx.fillStyle = rgba(pal.dark, 1);
    ctx.fillRect(-4.0, -4.0, 38, 8.0);
    ctx.fillStyle = rgba(pal.metal, 1);
    ctx.fillRect(-2.4, -2.8, 35, 5.6);
    ctx.fillStyle = rgba(shadeRgb(pal.metal, 0.25), 0.45);
    ctx.fillRect(2, -2.0, 22, 1.4);
    poly(ctx, [
      [30, -16], [52, -18], [57, -9], [57, 12], [50, 18], [30, 16]
    ], rgba(pal.dark, 1), null);
    poly(ctx, [
      [32, -14], [50, -15.4], [54.2, -8], [54.2, 10.2], [48.4, 15.4], [32, 14]
    ], rgba(pal.metal, 1), rgba(pal.dark, 0.85), 1.3);
    ctx.fillStyle = rgba(pal.accent, 0.9);
    ctx.fillRect(37, -2.2, 13, 3.6);
    ctx.fillStyle = rgba(pal.dark, 0.85);
    ctx.fillRect(35, -11.4, 2.6, 2.6);
    ctx.fillRect(48, -11.4, 2.6, 2.6);
    ctx.fillRect(35, 9.2, 2.6, 2.6);
    ctx.fillRect(48, 9.2, 2.6, 2.6);
    ctx.restore();
  }

  SteelAlleyDraw.boss = function (ctx, opts) {
    if (!ctx) return;
    opts = opts || {};
    var flash = flashAmt(opts.flash);
    var scale = num(opts.scale, num(opts.zScale, 1.85));
    var facing = num(opts.facing, 1) >= 0 ? 1 : -1;
    var x = num(opts.x, 0);
    var footY = num(opts.footY, num(opts.bodyY, 0) + 62 * scale);
    var bodyY = num(opts.bodyY, footY - 58 * scale);
    var time = num(opts.time, num(opts.stateT, 0));
    var phase = num(opts.phase, 1);
    var shield = num(opts.shield, 0);
    var warn = !!opts.warn;
    var state = opts.state || 'idle';
    var st = num(opts.stateT, 0);
    if (st > 1) st = wrap01(st / 0.8);
    var rage = phase >= 2;
    var metal = flashRgb(parseColor(rage ? '#3a3034' : '#4a5562'), flash);
    var dark = flashRgb(parseColor('#16181e'), flash);
    var accent = flashRgb(parseColor(rage ? '#ff3a32' : '#d4a24a'), flash);
    var eye = flashRgb(parseColor(rage ? '#ff2420' : '#ffb040'), flash);
    var pal = { metal: metal, dark: dark, accent: accent };

    var bob = Math.sin(time * 2.1) * 1.6;
    var lean = 0;
    var hammerAng = -0.35 + Math.sin(time * 1.6) * 0.08;
    var armReach = 0;
    if (state === 'walk') {
      bob = Math.sin(time * 6) * 2.2;
      hammerAng = -0.2 + Math.sin(time * 6) * 0.25;
    } else if (state === 'attack' || state === 'attack0' || state === 'slam') {
      var u = clamp(st, 0, 1);
      if (u < 0.35) hammerAng = -1.4 * (u / 0.35);
      else if (u < 0.62) hammerAng = -1.4 + 2.3 * ((u - 0.35) / 0.27);
      else hammerAng = 0.9 - 1.1 * ((u - 0.62) / 0.38);
      lean = u > 0.35 && u < 0.7 ? 4 : 0;
    } else if (state === 'dash') {
      lean = 8;
      hammerAng = 0.4;
      armReach = 6;
    } else if (state === 'hurt') {
      lean = -6;
      hammerAng = -0.8;
    }

    ctx.save();
    ctx.translate(x, bodyY + bob);
    ctx.scale(facing * scale, scale);
    ctx.lineJoin = 'round';

    if (warn) {
      ctx.save();
      ctx.globalAlpha = 0.28 + Math.sin(time * 14) * 0.12;
      oval(ctx, 8, 58, 36, 11, 0, 'rgba(255,40,30,0.45)', 'rgba(255,70,50,0.9)', 1.6);
      ctx.restore();
    }

    var hipY = 10;
    var chestY = -18;
    var headY = -40;

    drawLimb(ctx, [-11, hipY], [-15, 34], 8.2, 7.0, metal, dark, shadeRgb(metal, 0.25));
    drawLimb(ctx, [-15, 34], [-17, 56], 6.8, 6.0, shadeRgb(metal, -0.08), dark, shadeRgb(metal, 0.2));
    poly(ctx, [[-26, 54], [-8, 53], [-6, 61], [-28, 62]], rgba(dark, 1), rgba(metal, 0.6), 1);
    drawLimb(ctx, [11, hipY], [17, 34], 8.6, 7.4, metal, dark, shadeRgb(metal, 0.28));
    drawLimb(ctx, [17, 34], [19, 56], 7.2, 6.3, shadeRgb(metal, -0.06), dark, shadeRgb(metal, 0.22));
    poly(ctx, [[8, 54], [28, 53], [30, 61], [6, 62]], rgba(dark, 1), rgba(metal, 0.6), 1);
    jointBall(ctx, [-15, 34], 5.8, metal, dark);
    jointBall(ctx, [17, 34], 6.0, metal, dark);
    ctx.strokeStyle = rgba(accent, 0.55);
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(-18, 40);
    ctx.lineTo(-16, 50);
    ctx.moveTo(20, 40);
    ctx.lineTo(22, 50);
    ctx.stroke();

    poly(ctx, [
      [-20, chestY + 3], [22, chestY + 1], [24, hipY + 9], [-22, hipY + 11]
    ], rgba(dark, 1), null);
    poly(ctx, [
      [-18, chestY + 4.4], [20, chestY + 2.8], [21.4, hipY + 7.2], [-19.4, hipY + 8.8]
    ], rgba(metal, 1), rgba(dark, 0.9), 1.3);
    poly(ctx, [
      [-13, chestY + 7], [15, chestY + 6], [13, chestY + 21], [-11, chestY + 22]
    ], rgba(shadeRgb(metal, 0.1), 1), rgba(dark, 0.8), 1);
    ctx.fillStyle = rgba(accent, 0.92);
    ctx.fillRect(-2.2, chestY + 8.4, 4.4, 13);
    ctx.fillStyle = rgba(dark, 0.85);
    ctx.fillRect(-11, hipY + 1, 24, 4.4);
    oval(ctx, -20, chestY + 6, 9.2, 7.8, -0.3, rgba(dark, 1), rgba(metal, 0.7), 1);
    oval(ctx, 22, chestY + 5, 9.8, 8.2, 0.28, rgba(shadeRgb(metal, 0.06), 1), rgba(dark, 0.8), 1);
    ctx.fillStyle = rgba(shadeRgb(metal, -0.15), 1);
    ctx.fillRect(-8, chestY - 2, 4, 6);
    ctx.fillRect(6, chestY - 2, 4, 6);

    ctx.fillStyle = rgba(dark, 1);
    ctx.fillRect(-9, headY + 10, 18, 9);
    poly(ctx, [
      [-15, headY - 3], [13, headY - 5], [17.4, headY + 6], [13, headY + 17], [-13, headY + 17], [-17.4, headY + 6]
    ], rgba(dark, 1), null);
    poly(ctx, [
      [-13, headY - 0.6], [11, headY - 2.6], [14.6, headY + 6], [11, headY + 15], [-11, headY + 15], [-14.6, headY + 6]
    ], rgba(metal, 1), rgba(dark, 0.85), 1.2);
    oval(ctx, -4.6, headY + 6.2, 3.4, 2.6, 0, rgba(eye, 1), rgba(dark, 0.8), 0.8);
    oval(ctx, 5.8, headY + 6.0, 3.4, 2.6, 0, rgba(eye, 1), rgba(dark, 0.8), 0.8);
    if (rage) {
      ctx.fillStyle = rgba(eye, 0.5);
      ctx.fillRect(-9, headY + 5.0, 18, 2.4);
    }
    ctx.fillStyle = rgba(dark, 1);
    ctx.fillRect(-7, headY + 11.4, 14, 2.4);
    ctx.strokeStyle = rgba(metal, 1);
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-6, headY - 3);
    ctx.lineTo(-9, headY - 13);
    ctx.moveTo(7, headY - 3);
    ctx.lineTo(10, headY - 14);
    ctx.stroke();
    oval(ctx, -9, headY - 14, 2.2, 2.2, 0, rgba(accent, 0.95), null);
    oval(ctx, 10, headY - 15, 2.2, 2.2, 0, rgba(accent, 0.95), null);

    drawLimb(ctx, [-20, chestY + 8], [-29, chestY + 23], 6.2, 5.3, metal, dark, shadeRgb(metal, 0.22));
    drawLimb(ctx, [-29, chestY + 23], [-27, chestY + 36], 5.1, 4.6, shadeRgb(metal, -0.05), dark, shadeRgb(metal, 0.18));
    oval(ctx, -27, chestY + 38, 6.0, 5.2, 0, rgba(dark, 1), rgba(metal, 0.7), 1);

    var shx = 24 + lean;
    var shy = chestY + 6;
    var elx = 36 + armReach + lean;
    var ely = chestY + 16 + Math.sin(hammerAng) * 6;
    var hax = 42 + armReach + lean + Math.cos(hammerAng) * 8;
    var hay = chestY + 18 + Math.sin(hammerAng) * 18;
    drawLimb(ctx, [shx, shy], [elx, ely], 7.0, 6.1, metal, dark, shadeRgb(metal, 0.25));
    jointBall(ctx, [elx, ely], 5.4, metal, dark);
    drawLimb(ctx, [elx, ely], [hax, hay], 5.8, 5.2, shadeRgb(metal, -0.04), dark, shadeRgb(metal, 0.2));
    oval(ctx, hax, hay, 5.4, 4.8, 0, rgba(dark, 1), rgba(metal, 0.7), 1);
    drawBossHammer(ctx, hax, hay, hammerAng, pal);

    if (rage) {
      ctx.strokeStyle = rgba(eye, 0.6);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-9, chestY + 10);
      ctx.lineTo(-2, chestY + 18);
      ctx.lineTo(-7, hipY);
      ctx.moveTo(9, chestY + 12);
      ctx.lineTo(13, hipY - 2);
      ctx.stroke();
    }

    if (shield > 0) {
      var sa = shield > 1 ? clamp(shield / 100, 0.15, 1) : clamp(shield, 0.15, 1);
      ctx.save();
      ctx.globalAlpha = 0.22 + sa * 0.28;
      var gold = flashRgb(parseColor('#f0c85a'), flash);
      for (var i = 0; i < 6; i++) {
        var a0 = time * 1.4 + i * Math.PI / 3;
        ctx.beginPath();
        for (var k = 0; k < 6; k++) {
          var aa = a0 + k * Math.PI / 3;
          var rr = 40 + Math.sin(time * 3 + i) * 1.5;
          var px = Math.cos(aa) * rr;
          var py = Math.sin(aa) * rr * 0.78 - 6;
          if (k === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = rgba(gold, 0.85);
        ctx.lineWidth = 1.7;
        ctx.stroke();
      }
      var aura = ctx.createRadialGradient(0, -6, 8, 0, -6, 48);
      aura.addColorStop(0, rgba(gold, 0));
      aura.addColorStop(0.7, rgba(gold, 0.12 * sa));
      aura.addColorStop(1, rgba(gold, 0.28 * sa));
      ctx.fillStyle = aura;
      ctx.beginPath();
      ctx.ellipse(0, -6, 48, 40, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    if (flash > 0.05) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = flash * 0.28;
      oval(ctx, 0, -4, 30, 42, 0, 'rgba(255,255,255,0.75)', null);
    }
    ctx.restore();
  };

  SteelAlleyDraw.crate = function (ctx, x, footY, hp) {
    if (!ctx) return;
    x = num(x, 0);
    footY = num(footY, 0);
    var dmg = 0;
    if (typeof hp === 'number') {
      if (hp <= 1) dmg = 1 - clamp(hp, 0, 1);
      else dmg = clamp(1 - hp / 3, 0, 1);
    }
    var wood = parseColor('#8a5a2c');
    var woodL = parseColor('#b0783c');
    var woodD = parseColor('#5a3818');
    var iron = parseColor('#4a4e54');
    var w = 34;
    var h = 28;
    var d = 12;

    ctx.save();
    ctx.translate(x, footY);
    ctx.lineJoin = 'round';

    ctx.fillStyle = 'rgba(8,10,14,0.28)';
    ctx.beginPath();
    ctx.ellipse(2, 1, 20, 5.5, 0, 0, Math.PI * 2);
    ctx.fill();

    poly(ctx, [
      [-w * 0.5, -h],
      [w * 0.5, -h],
      [w * 0.5 + d * 0.55, -h - d * 0.45],
      [-w * 0.5 + d * 0.55, -h - d * 0.45]
    ], rgba(woodL, 1), rgba(woodD, 1), 1.1);
    poly(ctx, [
      [w * 0.5, -h],
      [w * 0.5 + d * 0.55, -h - d * 0.45],
      [w * 0.5 + d * 0.55, -d * 0.45],
      [w * 0.5, 0]
    ], rgba(woodD, 1), rgba(shadeRgb(woodD, -0.15), 1), 1.1);
    poly(ctx, [
      [-w * 0.5, -h],
      [w * 0.5, -h],
      [w * 0.5, 0],
      [-w * 0.5, 0]
    ], rgba(wood, 1), rgba(woodD, 1), 1.2);

    ctx.strokeStyle = rgba(woodD, 0.75);
    ctx.lineWidth = 1.1;
    for (var i = 1; i < 4; i++) {
      var yy = -h + (h / 4) * i;
      ctx.beginPath();
      ctx.moveTo(-w * 0.5 + 1, yy);
      ctx.lineTo(w * 0.5 - 1, yy);
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.moveTo(-w * 0.16, -h);
    ctx.lineTo(-w * 0.16, 0);
    ctx.moveTo(w * 0.18, -h);
    ctx.lineTo(w * 0.18, 0);
    ctx.stroke();

    ctx.strokeStyle = rgba(iron, 0.95);
    ctx.lineWidth = 2.2;
    ctx.strokeRect(-w * 0.5, -h, w, h);
    ctx.fillStyle = rgba(iron, 1);
    ctx.fillRect(-w * 0.5, -h, 4.4, 4.4);
    ctx.fillRect(w * 0.5 - 4.4, -h, 4.4, 4.4);
    ctx.fillRect(-w * 0.5, -4.4, 4.4, 4.4);
    ctx.fillRect(w * 0.5 - 4.4, -4.4, 4.4, 4.4);

    ctx.fillStyle = rgba(woodL, 0.38);
    ctx.fillRect(-w * 0.42, -h + 3.2, w * 0.3, 3.2);

    if (dmg > 0.15) {
      ctx.strokeStyle = rgba(woodD, 0.95);
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(-7, -20);
      ctx.lineTo(-1, -13);
      ctx.lineTo(-5, -6);
      if (dmg > 0.45) {
        ctx.moveTo(9, -22);
        ctx.lineTo(4, -11);
        ctx.lineTo(10, -3);
      }
      if (dmg > 0.75) {
        ctx.moveTo(-12, -9);
        ctx.lineTo(3, -4);
      }
      ctx.stroke();
    }
    ctx.restore();
  };

  SteelAlleyDraw.pickup = function (ctx, x, footY, t) {
    if (!ctx) return;
    x = num(x, 0);
    footY = num(footY, 0);
    t = num(t, 0);
    var bob = Math.sin(t * 3.4) * 3.2;
    var pulse = 0.55 + Math.sin(t * 5.2) * 0.2;
    var cy = footY - 18 + bob;
    var glow = parseColor('#5dff9a');
    var pack = parseColor('#e8f4ea');
    var cross = parseColor('#e23a3a');
    var dark = parseColor('#1a2a22');

    ctx.save();
    ctx.translate(x, cy);
    var g = ctx.createRadialGradient(0, 0, 2, 0, 0, 24);
    g.addColorStop(0, rgba(glow, 0.45 * pulse));
    g.addColorStop(1, rgba(glow, 0));
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.fill();

    poly(ctx, [
      [-10, -9], [10, -9], [11, 9], [-11, 9]
    ], rgba(dark, 1), null);
    poly(ctx, [
      [-9, -8], [9, -8], [9.6, 8], [-9.6, 8]
    ], rgba(pack, 1), rgba(dark, 0.7), 1.1);
    ctx.fillStyle = rgba(cross, 1);
    ctx.fillRect(-2.3, -5.8, 4.6, 11.6);
    ctx.fillRect(-5.8, -2.3, 11.6, 4.6);
    ctx.fillStyle = rgba(glow, 0.7);
    ctx.fillRect(-8, -7.0, 16, 1.5);
    ctx.restore();

    ctx.save();
    ctx.globalAlpha = 0.28;
    ctx.fillStyle = 'rgba(10,16,12,0.7)';
    ctx.beginPath();
    ctx.ellipse(x, footY, 13, 4.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  };

  SteelAlleyDraw.chain = function (ctx, x0, y0, x1, y1, t) {
    if (!ctx) return;
    x0 = num(x0, 0);
    y0 = num(y0, 0);
    x1 = num(x1, 0);
    y1 = num(y1, 0);
    t = num(t, 0);
    var dx = x1 - x0;
    var dy = y1 - y0;
    var len = hypot(dx, dy);
    if (len < 1) return;
    var ang = Math.atan2(dy, dx);
    var n = Math.max(5, Math.round(len / 9));
    var steel = parseColor('#9aa4ae');
    var dark = parseColor('#2a3038');
    var spark = parseColor('#5cf0ff');

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle = rgba(spark, 0.28 + Math.sin(t * 16) * 0.1);
    ctx.lineWidth = 3.4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();

    for (var i = 0; i <= n; i++) {
      var u = i / n;
      var sag = Math.sin(u * Math.PI) * Math.min(10, len * 0.06);
      var x = x0 + dx * u;
      var y = y0 + dy * u + sag;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(ang + (i % 2 ? Math.PI / 2 : 0.08));
      ctx.beginPath();
      ctx.ellipse(0, 0, 5.1, 3.1, 0, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(dark, 1);
      ctx.lineWidth = 2.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0, 0, 4.4, 2.5, 0, 0, Math.PI * 2);
      ctx.strokeStyle = rgba(steel, 1);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
    }

    ctx.strokeStyle = rgba(spark, 0.75);
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    var segs = Math.max(6, n);
    ctx.moveTo(x0, y0);
    for (var s = 1; s <= segs; s++) {
      var uu = s / segs;
      var jx = Math.sin(t * 22 + s * 1.7) * 3.2;
      var jy = Math.cos(t * 19 + s * 1.3) * 3.2;
      ctx.lineTo(x0 + dx * uu + jx, y0 + dy * uu + jy);
    }
    ctx.stroke();

    oval(ctx, x1, y1, 4.2, 4.2, 0, rgba(spark, 0.9), rgba(dark, 1), 1);
    ctx.restore();
  };

  root.SteelAlleyDraw = SteelAlleyDraw;
})(typeof window !== 'undefined' ? window : typeof globalThis !== 'undefined' ? globalThis : this);
