(function (root) {
  'use strict';

  var WatchApp = root.WatchApp || (root.WatchApp = {});

  function deepFreeze(obj) {
    if (!obj || typeof obj !== 'object' || Object.isFrozen(obj)) {
      return obj;
    }
    var keys = Object.keys(obj);
    for (var i = 0; i < keys.length; i += 1) {
      deepFreeze(obj[keys[i]]);
    }
    return Object.freeze(obj);
  }

  var DEFAULT_THEME = 'classic-blue-gold';

  var CLASSIC_BLUE_GOLD = deepFreeze({
    id: 'classic-blue-gold',
    label: '经典蓝金',
    subtitle: 'Midnight Sunburst & 18K Rose Gold',
    swatch: 'linear-gradient(135deg, #0d2b54 0%, #19457d 48%, #d9a074 52%, #f0c9a4 100%)',
    ui: {
      bgOuter: '#030811',
      bgMid: '#081426',
      bgInner: '#132946',
      dockBg: 'rgba(9, 20, 38, 0.78)',
      dockBorder: 'rgba(217, 160, 116, 0.28)',
      textPrimary: '#f3f0e8',
      textMuted: '#9ab0cc',
      accent: '#e0a87b',
      accentSoft: 'rgba(224, 168, 123, 0.16)',
      activeText: '#0a1524'
    },
    strap: {
      base: '#0d1829',
      ridge: '#182a45',
      shadow: '#050a13',
      stitch: '#c89b72',
      border: '#243b5c'
    },
    case: {
      outerLight: '#dce3ec',
      outerMid: '#8d9aab',
      outerDark: '#3c4654',
      lugLight: '#cfd8e3',
      lugDark: '#485463',
      bezelHighlight: '#f6d4b3',
      bezelMid: '#c98c60',
      bezelShadow: '#6d4026',
      innerShadow: '#030914',
      crownBase: '#a6b2c2',
      crownLight: '#edf2f7',
      crownDark: '#525d6d'
    },
    dial: {
      bgCenter: '#1c4b82',
      bgMid: '#0e2b52',
      bgEdge: '#051122',
      rehautTop: '#193a66',
      rehautBottom: '#07172c',
      plateBg: '#091629',
      plateShadow: '#030812',
      bridgeLight: '#28466e',
      bridgeMid: '#172d4c',
      bridgeDark: '#0b182b',
      bridgeEdge: '#cfa076',
      genevaLight: 'rgba(132, 168, 212, 0.16)',
      genevaDark: 'rgba(3, 10, 22, 0.34)',
      perlageColor: 'rgba(148, 182, 224, 0.16)',
      brandColor: '#f3d1af',
      brandSubColor: '#9cb8d9'
    },
    gears: {
      barrelLight: '#6d7e94',
      barrelMid: '#435266',
      barrelDark: '#1c2533',
      goldLight: '#e8bc86',
      goldMid: '#b87f42',
      goldDark: '#66411b',
      steelLight: '#d5dee8',
      steelMid: '#8d9cad',
      steelDark: '#465261',
      pinion: '#a9b6c7',
      screw: '#3b7dd8',
      screwHighlight: '#9cc6ff',
      jewelCenter: '#ff4a7e',
      jewelEdge: '#8c0e35',
      jewelHighlight: '#ffc2d4'
    },
    hands: {
      hourLight: '#fce4c7',
      hourDark: '#aa6a3c',
      minLight: '#fff0dc',
      minDark: '#a56537',
      sec: '#f3cca4',
      secTip: '#8ce9ff',
      counterweight: '#c98b5b',
      pinionLight: '#f7d9ba',
      pinionDark: '#7f4b27',
      shadowColor: '#01050d',
      shadowOpacity: 0.58
    },
    indices: {
      metalLight: '#f7d9b8',
      metalMid: '#cf9363',
      metalDark: '#7a4a29',
      tickMajor: '#f0d4b6',
      tickMinor: '#7ea0c7',
      fontColor: '#e6eef7'
    },
    complications: {
      dateBgTop: '#081529',
      dateBgCenter: '#132a4a',
      dateBgBottom: '#061020',
      dateText: '#f8f4ec',
      dateFrameLight: '#f5d2b0',
      dateFrameDark: '#7d4b29',
      powerBg: 'rgba(6, 17, 34, 0.72)',
      powerTrack: '#325078',
      powerLow: '#e06256',
      powerText: '#d4e1f0',
      powerNeedle: '#f6cfa8',
      powerCap: '#cf9363'
    },
    tourbillon: {
      cavityCenter: '#0a1a30',
      cavityEdge: '#02060e',
      cageLight: '#edf3fa',
      cageMid: '#9aa8ba',
      cageDark: '#434e5e',
      balanceLight: '#f7d4a1',
      balanceDark: '#a66f30',
      hairspring: '#5da9ff',
      escapeLight: '#e0c29e',
      escapeDark: '#8c6239',
      bridgeLight: '#f2cc9f',
      bridgeDark: '#8a542d',
      trackTick: '#8fb0d6'
    },
    crystal: {
      arTint: 'rgba(72, 148, 255, 0.08)',
      glareTop: 'rgba(225, 240, 255, 0.34)',
      glareMid: 'rgba(190, 222, 255, 0.09)',
      glareBottom: 'rgba(155, 200, 255, 0.0)',
      glareOpacity: 0.55,
      rimSheen: 'rgba(182, 218, 255, 0.38)'
    },
    lume: {
      fill: '#7ce8ff',
      core: '#e8fbff',
      glow: '#24c8ff',
      dimOpacity: 0.78,
      tintOverlay: '#020914'
    }
  });

  var OBSIDIAN_STEEL = deepFreeze({
    id: 'obsidian-steel',
    label: '暗夜黑钢',
    subtitle: 'Matte Obsidian & Brushed Rhodium Steel',
    swatch: 'linear-gradient(135deg, #111317 0%, #2a2f38 47%, #c9d2dc 53%, #ef4444 100%)',
    ui: {
      bgOuter: '#050608',
      bgMid: '#0e1116',
      bgInner: '#1d222b',
      dockBg: 'rgba(15, 18, 23, 0.80)',
      dockBorder: 'rgba(205, 214, 224, 0.22)',
      textPrimary: '#f1f5f9',
      textMuted: '#94a3b8',
      accent: '#dde3ea',
      accentSoft: 'rgba(221, 227, 234, 0.14)',
      activeText: '#0d1117'
    },
    strap: {
      base: '#121418',
      ridge: '#22262e',
      shadow: '#07080a',
      stitch: '#6d7684',
      border: '#2f3540'
    },
    case: {
      outerLight: '#eef2f6',
      outerMid: '#9aa4b2',
      outerDark: '#3d4450',
      lugLight: '#e0e6ed',
      lugDark: '#434b57',
      bezelHighlight: '#f6f8fb',
      bezelMid: '#8d96a4',
      bezelShadow: '#272c35',
      innerShadow: '#040507',
      crownBase: '#a2acb9',
      crownLight: '#f4f7fa',
      crownDark: '#424954'
    },
    dial: {
      bgCenter: '#23272f',
      bgMid: '#12151a',
      bgEdge: '#060709',
      rehautTop: '#262b34',
      rehautBottom: '#0d0f13',
      plateBg: '#0b0d11',
      plateShadow: '#030405',
      bridgeLight: '#363c46',
      bridgeMid: '#21252d',
      bridgeDark: '#111318',
      bridgeEdge: '#7b8696',
      genevaLight: 'rgba(210, 220, 232, 0.11)',
      genevaDark: 'rgba(0, 0, 0, 0.42)',
      perlageColor: 'rgba(180, 190, 205, 0.12)',
      brandColor: '#eef2f7',
      brandSubColor: '#98a2b2'
    },
    gears: {
      barrelLight: '#636b78',
      barrelMid: '#3c424c',
      barrelDark: '#181b20',
      goldLight: '#9ca5b2',
      goldMid: '#67707d',
      goldDark: '#363c45',
      steelLight: '#c6ced8',
      steelMid: '#7d8694',
      steelDark: '#3c434e',
      pinion: '#96a0ad',
      screw: '#b6c0cc',
      screwHighlight: '#ffffff',
      jewelCenter: '#ff3b5c',
      jewelEdge: '#820d26',
      jewelHighlight: '#ffc9d4'
    },
    hands: {
      hourLight: '#fbfdff',
      hourDark: '#7a8594',
      minLight: '#ffffff',
      minDark: '#707b8a',
      sec: '#e4e9ef',
      secTip: '#ff3b30',
      counterweight: '#98a3b2',
      pinionLight: '#f6f9fc',
      pinionDark: '#525b68',
      shadowColor: '#000000',
      shadowOpacity: 0.68
    },
    indices: {
      metalLight: '#f4f7fb',
      metalMid: '#adb6c4',
      metalDark: '#555f6d',
      tickMajor: '#e8edf3',
      tickMinor: '#6e7785',
      fontColor: '#dce2ea'
    },
    complications: {
      dateBgTop: '#0b0d11',
      dateBgCenter: '#1a1e26',
      dateBgBottom: '#080a0d',
      dateText: '#f5f7fa',
      dateFrameLight: '#e2e8f0',
      dateFrameDark: '#4a5260',
      powerBg: 'rgba(10, 12, 16, 0.78)',
      powerTrack: '#3d4552',
      powerLow: '#ff3b30',
      powerText: '#cfd6e0',
      powerNeedle: '#ff453a',
      powerCap: '#cfd6df'
    },
    tourbillon: {
      cavityCenter: '#14181f',
      cavityEdge: '#030406',
      cageLight: '#f4f7fa',
      cageMid: '#949eab',
      cageDark: '#3e4550',
      balanceLight: '#ded8cb',
      balanceDark: '#7a7368',
      hairspring: '#72d6a0',
      escapeLight: '#b6bfcc',
      escapeDark: '#525a66',
      bridgeLight: '#dde3ec',
      bridgeDark: '#525b68',
      trackTick: '#8d97a6'
    },
    crystal: {
      arTint: 'rgba(180, 196, 218, 0.05)',
      glareTop: 'rgba(255, 255, 255, 0.30)',
      glareMid: 'rgba(220, 230, 242, 0.07)',
      glareBottom: 'rgba(200, 212, 228, 0.0)',
      glareOpacity: 0.50,
      rimSheen: 'rgba(224, 232, 242, 0.32)'
    },
    lume: {
      fill: '#7cff95',
      core: '#ecfff0',
      glow: '#22e55b',
      dimOpacity: 0.80,
      tintOverlay: '#020805'
    }
  });

  var VINTAGE_IVORY = deepFreeze({
    id: 'vintage-ivory',
    label: '复古象牙白',
    subtitle: 'Enamel Ivory, Gilt Brass & Blued Steel',
    swatch: 'linear-gradient(135deg, #f3ebd6 0%, #d8be8f 48%, #215199 52%, #133163 100%)',
    ui: {
      bgOuter: '#110c08',
      bgMid: '#1f1710',
      bgInner: '#332518',
      dockBg: 'rgba(28, 21, 15, 0.82)',
      dockBorder: 'rgba(208, 173, 114, 0.30)',
      textPrimary: '#f7efe2',
      textMuted: '#c4b092',
      accent: '#d8b478',
      accentSoft: 'rgba(216, 180, 120, 0.16)',
      activeText: '#1c140d'
    },
    strap: {
      base: '#3c2415',
      ridge: '#5a3721',
      shadow: '#1d1008',
      stitch: '#e3cfa8',
      border: '#6d452a'
    },
    case: {
      outerLight: '#eedcb8',
      outerMid: '#b6925e',
      outerDark: '#5b4322',
      lugLight: '#e6cfa3',
      lugDark: '#654b27',
      bezelHighlight: '#f7e6c4',
      bezelMid: '#bd9659',
      bezelShadow: '#5d431e',
      innerShadow: '#2e2214',
      crownBase: '#c29f66',
      crownLight: '#f7e8cb',
      crownDark: '#634823'
    },
    dial: {
      bgCenter: '#f8f1e0',
      bgMid: '#eadec2',
      bgEdge: '#d4c096',
      rehautTop: '#efe3c8',
      rehautBottom: '#cbb58b',
      plateBg: '#c4ae86',
      plateShadow: '#785e36',
      bridgeLight: '#ebd9b6',
      bridgeMid: '#d4bc90',
      bridgeDark: '#9c8052',
      bridgeEdge: '#6e532b',
      genevaLight: 'rgba(255, 248, 228, 0.36)',
      genevaDark: 'rgba(110, 82, 42, 0.18)',
      perlageColor: 'rgba(255, 246, 222, 0.38)',
      brandColor: '#2f2113',
      brandSubColor: '#6b5336'
    },
    gears: {
      barrelLight: '#a69a88',
      barrelMid: '#736859',
      barrelDark: '#3d352b',
      goldLight: '#ecc074',
      goldMid: '#a16724',
      goldDark: '#52300a',
      steelLight: '#cdd4de',
      steelMid: '#6e7785',
      steelDark: '#363d47',
      pinion: '#786c5a',
      screw: '#1d4f94',
      screwHighlight: '#7eb2f5',
      jewelCenter: '#e62e5c',
      jewelEdge: '#730d2a',
      jewelHighlight: '#ffbfd0'
    },
    hands: {
      hourLight: '#2c68ba',
      hourDark: '#091a38',
      minLight: '#3370c4',
      minDark: '#071630',
      sec: '#143e7a',
      secTip: '#b53324',
      counterweight: '#183c73',
      pinionLight: '#3d76c4',
      pinionDark: '#0a1c3b',
      shadowColor: '#2b1e0e',
      shadowOpacity: 0.38
    },
    indices: {
      metalLight: '#d4af6a',
      metalMid: '#87632f',
      metalDark: '#3b2811',
      tickMajor: '#2c2013',
      tickMinor: '#6d5639',
      fontColor: '#2f2112'
    },
    complications: {
      dateBgTop: '#dfd1b2',
      dateBgCenter: '#fbf6e9',
      dateBgBottom: '#d4c29c',
      dateText: '#221910',
      dateFrameLight: '#e6c98e',
      dateFrameDark: '#6b4c22',
      powerBg: 'rgba(247, 239, 220, 0.78)',
      powerTrack: '#8d7550',
      powerLow: '#b83a2c',
      powerText: '#362717',
      powerNeedle: '#143e7a',
      powerCap: '#8e6a35'
    },
    tourbillon: {
      cavityCenter: '#403121',
      cavityEdge: '#1a120a',
      cageLight: '#f3ede0',
      cageMid: '#aba08c',
      cageDark: '#4d4232',
      balanceLight: '#f5d593',
      balanceDark: '#9e7029',
      hairspring: '#4d8fe8',
      escapeLight: '#d9bc86',
      escapeDark: '#7a5926',
      bridgeLight: '#edd39f',
      bridgeDark: '#7c5928',
      trackTick: '#d6c29d'
    },
    crystal: {
      arTint: 'rgba(255, 240, 206, 0.06)',
      glareTop: 'rgba(255, 250, 235, 0.36)',
      glareMid: 'rgba(250, 238, 210, 0.09)',
      glareBottom: 'rgba(245, 228, 190, 0.0)',
      glareOpacity: 0.48,
      rimSheen: 'rgba(255, 243, 214, 0.42)'
    },
    lume: {
      fill: '#f5dfa0',
      core: '#fff9e6',
      glow: '#e8b34a',
      dimOpacity: 0.88,
      tintOverlay: '#0a0703'
    }
  });

  var ORDER = Object.freeze([
    'classic-blue-gold',
    'obsidian-steel',
    'vintage-ivory'
  ]);

  var LIST = Object.freeze([
    CLASSIC_BLUE_GOLD,
    OBSIDIAN_STEEL,
    VINTAGE_IVORY
  ]);

  var MAP = Object.freeze({
    'classic-blue-gold': CLASSIC_BLUE_GOLD,
    'obsidian-steel': OBSIDIAN_STEEL,
    'vintage-ivory': VINTAGE_IVORY
  });

  function getTheme(id) {
    if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(MAP, id)) {
      return MAP[id];
    }
    return MAP[DEFAULT_THEME];
  }

  WatchApp.Themes = Object.freeze({
    DEFAULT_THEME: DEFAULT_THEME,
    ORDER: ORDER,
    LIST: LIST,
    MAP: MAP,
    getTheme: getTheme
  });
})(typeof window !== 'undefined' ? window : globalThis);
