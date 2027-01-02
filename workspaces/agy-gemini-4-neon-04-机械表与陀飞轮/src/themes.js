/**
 * Haute-Horlogerie Color & Material Palettes
 * Openworked Tourbillon Mechanical Watch Simulator
 *
 * Pure vanilla JS IIFE attaching to `window.WatchApp`:
 *   - WatchApp.THEME_ORDER : ordered list of theme IDs
 *   - WatchApp.THEMES      : complete material & lighting palettes keyed by ID
 *   - WatchApp.getTheme(id): safe accessor falling back to 'blue-gold'
 */
(function (global) {
  'use strict';

  var WatchApp = (global.WatchApp = global.WatchApp || {});

  var THEME_ORDER = ['blue-gold', 'black-steel', 'ivory-vintage'];

  var THEMES = {
    /**
     * 1. Midnight Blue & Rose Gold (经典蓝金)
     * Deep midnight royal blue openworked dial & PVD bridges,
     * 18K 5N brushed/polished rose gold case, bevels & faceted dauphine hands,
     * Swiss BGW9 ice-blue Super-LumiNova (#52e5ff).
     */
    'blue-gold': {
      id: 'blue-gold',
      name: '经典蓝金',
      englishName: 'Midnight Blue & Rose Gold',
      isLightDial: false,

      pageBg: {
        normal: ['#132240', '#0a1224', '#04070f'],
        lume: ['#06101c', '#030810', '#010306']
      },

      case: {
        outerLight: '#f6d5b8',
        outerMid: '#c98c63',
        outerDark: '#6d4128',
        outerEdge: '#3c2113',
        bezelLight: '#fce2c8',
        bezelMid: '#d4976e',
        bezelDark: '#7a4a2e',
        bezelHighlight: '#fff1e2',
        innerRehautLight: '#1c325e',
        innerRehautDark: '#081124',
        lugLight: '#f2cda9',
        lugMid: '#be8058',
        lugDark: '#5e3620',
        crownLight: '#f7d9bc',
        crownMid: '#c5865d',
        crownDark: '#6a3e25',
        crownGroove: '#3a1f12'
      },

      dial: {
        cavityBg: '#071022',
        cavityEdge: '#030812',
        perlageLight: '#162a50',
        perlageDark: '#081226',
        chapterOuter: '#152a54',
        chapterMid: '#0f2042',
        chapterInner: '#0a1630',
        chapterBorder: '#d89d74',
        bridgeBase: '#102145',
        bridgeStripeLight: '#1c366b',
        bridgeStripeDark: '#0b1833',
        bridgeBevelLight: '#f0c7a4',
        bridgeBevelDark: '#73462c',
        minuteTick: 'rgba(232, 204, 178, 0.55)',
        fiveMinTick: '#f4d1b0',
        numeralColor: '#f2cfb0',
        brandColor: '#f5d6b8',
        subtextColor: 'rgba(218, 192, 168, 0.72)',
        swissColor: 'rgba(218, 192, 168, 0.58)'
      },

      markers: {
        bezelLight: '#fde5cd',
        bezelMid: '#cf9268',
        bezelDark: '#714228',
        lumeDayFill: '#eef7fc',
        lumeGlowColor: '#52e5ff',
        lumeCoreColor: '#dffaff',
        shadowColor: 'rgba(2, 6, 16, 0.65)'
      },

      dateWindow: {
        frameOuter: '#e5b38c',
        frameInner: '#7c4c30',
        frameHighlight: '#fff0e0',
        recessBg: '#0a152b',
        recessShadow: 'rgba(1, 4, 12, 0.82)',
        textColor: '#f6ede2',
        borderLine: 'rgba(244, 209, 176, 0.45)'
      },

      powerReserve: {
        trackBg: 'rgba(6, 14, 30, 0.68)',
        arcNormal: '#dfb088',
        arcLow: '#e05252',
        tickColor: 'rgba(240, 212, 186, 0.65)',
        labelColor: 'rgba(235, 205, 178, 0.80)',
        handLight: '#fde3c9',
        handDark: '#a66a44',
        handTip: '#ff6b6b',
        hubColor: '#e3ad84'
      },

      gears: {
        finishes: {
          gold: {
            light: '#f6df9d',
            mid: '#c99c49',
            dark: '#75541d',
            stroke: '#593d12',
            spoke: '#b68838',
            hubLight: '#fce8b2',
            hubDark: '#7a5820'
          },
          rose: {
            light: '#f5cbb0',
            mid: '#c4825c',
            dark: '#6e3e24',
            stroke: '#522c18',
            spoke: '#b0704b',
            hubLight: '#fad9c3',
            hubDark: '#734227'
          },
          steel: {
            light: '#e4ebf4',
            mid: '#98a7bc',
            dark: '#4b586b',
            stroke: '#333d4d',
            spoke: '#8393a8',
            hubLight: '#f2f6fb',
            hubDark: '#485568'
          }
        },
        rubyBase: '#c81d4e',
        rubyGlow: '#ff477e',
        rubyHighlight: '#ffc2d4',
        chatonColor: '#e6bb78',
        screwLight: '#5d8ef0',
        screwDark: '#1a356e',
        screwSlot: '#09142e',
        barrelWall: '#8f6a47',
        mainspringCoil: '#3d4f6d',
        mainspringHighlight: '#8ea8cc'
      },

      tourbillon: {
        apertureBg: '#040916',
        apertureRimLight: '#f4cea8',
        apertureRimDark: '#6d4026',
        bridgeLight: '#f9dec2',
        bridgeMid: '#cc8f65',
        bridgeDark: '#6f4228',
        bridgeBevel: '#fff2e3',
        cageLight: '#eef3fa',
        cageMid: '#a5b3c6',
        cageDark: '#505e72',
        balanceRimLight: '#fce39e',
        balanceRimDark: '#9e7329',
        balanceWeight: '#fff2c6',
        hairspringColor: '#4e94ff',
        hairspringGlow: 'rgba(82, 180, 255, 0.45)',
        escapeWheel: '#e09d6e',
        palletFork: '#d8e2ef',
        jewelColor: '#e0245e'
      },

      hands: {
        hourLight: '#fde6cf',
        hourDark: '#9a5f3c',
        minuteLight: '#fff0df',
        minuteDark: '#a36641',
        lumeInlay: '#eef7fc',
        secondColor: '#f2c59c',
        secondHighlight: '#fff3e6',
        secondTip: '#52e5ff',
        counterweight: '#d4956b',
        shadow: 'rgba(2, 6, 16, 0.58)',
        capLight: '#fce4cb',
        capMid: '#c98b62',
        capDark: '#663b22'
      },

      crystal: {
        arTint: 'rgba(56, 130, 246, 0.065)',
        glareTopLeft: 'rgba(255, 255, 255, 0.22)',
        glareBottomRight: 'rgba(165, 210, 255, 0.09)',
        edgeRim: 'rgba(230, 242, 255, 0.34)',
        sheenOpacity: 0.16
      },

      lume: {
        ambientDimAlpha: 0.78,
        glowColor: '#52e5ff',
        coreColor: '#e3fcff',
        secondaryGlow: 'rgba(42, 186, 255, 0.42)',
        glowRadius: 18,
        textDimAlpha: 0.22
      },

      ui: {
        panelBg: 'rgba(10, 19, 38, 0.72)',
        panelBorder: 'rgba(218, 160, 118, 0.28)',
        textPrimary: '#f4ece2',
        textMuted: '#9aa9c2',
        accent: '#dfa377',
        activeBg: 'rgba(218, 160, 118, 0.20)',
        activeBorder: 'rgba(236, 184, 144, 0.62)',
        activeText: '#fce6d2',
        pillBg: 'rgba(16, 30, 58, 0.78)',
        lumeButtonGlow: 'rgba(82, 229, 255, 0.45)'
      }
    },

    /**
     * 2. Obsidian & Brushed Steel (暗夜黑钢)
     * Obsidian charcoal/anthracite NAC-coated openworked mainplate & bridges,
     * satin 316L stainless steel/titanium case & mirror-faceted rhodium hands,
     * Swiss C3 emerald-green Super-LumiNova (#4dff91).
     */
    'black-steel': {
      id: 'black-steel',
      name: '暗夜黑钢',
      englishName: 'Obsidian & Brushed Steel',
      isLightDial: false,

      pageBg: {
        normal: ['#1c2026', '#0e1014', '#050608'],
        lume: ['#07140d', '#030a06', '#010402']
      },

      case: {
        outerLight: '#eceff4',
        outerMid: '#9aa3ae',
        outerDark: '#434a54',
        outerEdge: '#1e2228',
        bezelLight: '#f5f7fa',
        bezelMid: '#a6b0bc',
        bezelDark: '#4c545f',
        bezelHighlight: '#ffffff',
        innerRehautLight: '#2e333c',
        innerRehautDark: '#0d0f13',
        lugLight: '#e2e6ec',
        lugMid: '#9099a4',
        lugDark: '#3d434d',
        crownLight: '#eef1f5',
        crownMid: '#98a1ac',
        crownDark: '#414852',
        crownGroove: '#1c2026'
      },

      dial: {
        cavityBg: '#090b0e',
        cavityEdge: '#030406',
        perlageLight: '#20242c',
        perlageDark: '#0d0f14',
        chapterOuter: '#1c2027',
        chapterMid: '#13161c',
        chapterInner: '#0c0e12',
        chapterBorder: '#adb6c2',
        bridgeBase: '#181b21',
        bridgeStripeLight: '#282d36',
        bridgeStripeDark: '#101217',
        bridgeBevelLight: '#dfe5ed',
        bridgeBevelDark: '#565f6b',
        minuteTick: 'rgba(210, 218, 228, 0.50)',
        fiveMinTick: '#e5ebf2',
        numeralColor: '#e6ecf4',
        brandColor: '#eef2f7',
        subtextColor: 'rgba(186, 196, 210, 0.72)',
        swissColor: 'rgba(186, 196, 210, 0.56)'
      },

      markers: {
        bezelLight: '#f6f8fb',
        bezelMid: '#a5aeb9',
        bezelDark: '#4a525e',
        lumeDayFill: '#edf6ec',
        lumeGlowColor: '#4dff91',
        lumeCoreColor: '#e2ffec',
        shadowColor: 'rgba(0, 0, 0, 0.72)'
      },

      dateWindow: {
        frameOuter: '#cfd6df',
        frameInner: '#525b67',
        frameHighlight: '#ffffff',
        recessBg: '#0b0d11',
        recessShadow: 'rgba(0, 0, 0, 0.88)',
        textColor: '#f2f5f9',
        borderLine: 'rgba(216, 224, 234, 0.42)'
      },

      powerReserve: {
        trackBg: 'rgba(10, 12, 16, 0.72)',
        arcNormal: '#c6d0dc',
        arcLow: '#ef4444',
        tickColor: 'rgba(212, 220, 230, 0.62)',
        labelColor: 'rgba(205, 214, 226, 0.78)',
        handLight: '#f5f8fc',
        handDark: '#6d7785',
        handTip: '#ff4d5a',
        hubColor: '#c8d1dc'
      },

      gears: {
        finishes: {
          gold: {
            light: '#f3db94',
            mid: '#c29747',
            dark: '#6c4f1d',
            stroke: '#4f3812',
            spoke: '#ad8337',
            hubLight: '#fae6a8',
            hubDark: '#6e511e'
          },
          rose: {
            light: '#ecc0a4',
            mid: '#b87c5b',
            dark: '#643c27',
            stroke: '#4a2a1a',
            spoke: '#a36b4c',
            hubLight: '#f4ceb6',
            hubDark: '#663e28'
          },
          steel: {
            light: '#eef2f7',
            mid: '#9ea8b5',
            dark: '#4a525e',
            stroke: '#2e343d',
            spoke: '#8892a0',
            hubLight: '#f7f9fc',
            hubDark: '#444c57'
          }
        },
        rubyBase: '#d41945',
        rubyGlow: '#ff3b6b',
        rubyHighlight: '#ffc4d2',
        chatonColor: '#d8dfe8',
        screwLight: '#e4eaf2',
        screwDark: '#5c6572',
        screwSlot: '#1c2026',
        barrelWall: '#5c6470',
        mainspringCoil: '#3b424d',
        mainspringHighlight: '#8e98a6'
      },

      tourbillon: {
        apertureBg: '#06070a',
        apertureRimLight: '#dce2ea',
        apertureRimDark: '#4b535f',
        bridgeLight: '#eceff4',
        bridgeMid: '#9aa3b0',
        bridgeDark: '#474f5b',
        bridgeBevel: '#ffffff',
        cageLight: '#f0f4f8',
        cageMid: '#9da7b4',
        cageDark: '#4a525e',
        balanceRimLight: '#f7df94',
        balanceRimDark: '#966f26',
        balanceWeight: '#f5f7fa',
        hairspringColor: '#7cc2ff',
        hairspringGlow: 'rgba(124, 194, 255, 0.35)',
        escapeWheel: '#d69b6c',
        palletFork: '#e2e8f0',
        jewelColor: '#e61e4d'
      },

      hands: {
        hourLight: '#f7f9fc',
        hourDark: '#687280',
        minuteLight: '#ffffff',
        minuteDark: '#727d8c',
        lumeInlay: '#edf6ec',
        secondColor: '#dce4ee',
        secondHighlight: '#ffffff',
        secondTip: '#4dff91',
        counterweight: '#a3adb9',
        shadow: 'rgba(0, 0, 0, 0.65)',
        capLight: '#f4f7fa',
        capMid: '#9ea8b5',
        capDark: '#454d58'
      },

      crystal: {
        arTint: 'rgba(110, 168, 255, 0.055)',
        glareTopLeft: 'rgba(255, 255, 255, 0.24)',
        glareBottomRight: 'rgba(185, 212, 245, 0.09)',
        edgeRim: 'rgba(240, 246, 255, 0.36)',
        sheenOpacity: 0.18
      },

      lume: {
        ambientDimAlpha: 0.80,
        glowColor: '#4dff91',
        coreColor: '#e5ffef',
        secondaryGlow: 'rgba(42, 232, 122, 0.40)',
        glowRadius: 20,
        textDimAlpha: 0.20
      },

      ui: {
        panelBg: 'rgba(15, 18, 23, 0.76)',
        panelBorder: 'rgba(182, 194, 210, 0.24)',
        textPrimary: '#f0f4f8',
        textMuted: '#929dac',
        accent: '#cfd8e3',
        activeBg: 'rgba(198, 210, 224, 0.16)',
        activeBorder: 'rgba(224, 232, 242, 0.56)',
        activeText: '#ffffff',
        pillBg: 'rgba(22, 26, 33, 0.80)',
        lumeButtonGlow: 'rgba(77, 255, 145, 0.45)'
      }
    },

    /**
     * 3. Grand Feu Ivory & Champagne Gold (复古象牙白)
     * Warm Grand Feu ivory enamel/guilloché chapter ring with 18K champagne gold case,
     * antique gilt-brass skeleton movement, thermally heat-blued steel hands,
     * warm vintage radium-green Super-LumiNova (#b8ff70).
     */
    'ivory-vintage': {
      id: 'ivory-vintage',
      name: '复古象牙白',
      englishName: 'Grand Feu Ivory & Champagne Gold',
      isLightDial: true,

      pageBg: {
        normal: ['#2b231a', '#17120d', '#0a0806'],
        lume: ['#0c1208', '#060a04', '#020401']
      },

      case: {
        outerLight: '#faf0cf',
        outerMid: '#d4b36a',
        outerDark: '#7a5e27',
        outerEdge: '#423112',
        bezelLight: '#fff6da',
        bezelMid: '#dec07a',
        bezelDark: '#876a2e',
        bezelHighlight: '#fffcf0',
        innerRehautLight: '#e5d6b5',
        innerRehautDark: '#9a8255',
        lugLight: '#f6e8be',
        lugMid: '#caa75e',
        lugDark: '#6e5421',
        crownLight: '#f9ecc6',
        crownMid: '#cfa960',
        crownDark: '#755924',
        crownGroove: '#3f2e10'
      },

      dial: {
        cavityBg: '#231b13',
        cavityEdge: '#130e09',
        perlageLight: '#453626',
        perlageDark: '#201810',
        chapterOuter: '#f6efe0',
        chapterMid: '#ede2ca',
        chapterInner: '#e0d1b3',
        chapterBorder: '#b89348',
        bridgeBase: '#c9ad76',
        bridgeStripeLight: '#dfca9c',
        bridgeStripeDark: '#a68952',
        bridgeBevelLight: '#fff5d6',
        bridgeBevelDark: '#6d5528',
        minuteTick: 'rgba(62, 46, 28, 0.58)',
        fiveMinTick: '#2e2114',
        numeralColor: '#2a1e12',
        brandColor: '#2b1f13',
        subtextColor: 'rgba(68, 50, 32, 0.78)',
        swissColor: 'rgba(78, 58, 38, 0.65)'
      },

      markers: {
        bezelLight: '#fff4d2',
        bezelMid: '#cfa95c',
        bezelDark: '#785a22',
        lumeDayFill: '#f4ecd0',
        lumeGlowColor: '#b8ff70',
        lumeCoreColor: '#f2ffd9',
        shadowColor: 'rgba(42, 28, 12, 0.34)'
      },

      dateWindow: {
        frameOuter: '#e4c783',
        frameInner: '#806229',
        frameHighlight: '#fff8e0',
        recessBg: '#f8f1e0',
        recessShadow: 'rgba(46, 32, 14, 0.42)',
        textColor: '#24190e',
        borderLine: 'rgba(154, 122, 62, 0.58)'
      },

      powerReserve: {
        trackBg: 'rgba(244, 235, 214, 0.84)',
        arcNormal: '#a37c34',
        arcLow: '#b8322a',
        tickColor: 'rgba(56, 40, 22, 0.68)',
        labelColor: 'rgba(52, 37, 20, 0.85)',
        handLight: '#3a72bc',
        handDark: '#0d2244',
        handTip: '#b8322a',
        hubColor: '#cca65a'
      },

      gears: {
        finishes: {
          gold: {
            light: '#fae5a2',
            mid: '#cca14a',
            dark: '#78571c',
            stroke: '#543b10',
            spoke: '#b88d3a',
            hubLight: '#fff0be',
            hubDark: '#73531a'
          },
          rose: {
            light: '#f2c5a2',
            mid: '#bf7f54',
            dark: '#6d4023',
            stroke: '#4e2c16',
            spoke: '#aa6d44',
            hubLight: '#f8d4b8',
            hubDark: '#6b3e22'
          },
          steel: {
            light: '#eef2f6',
            mid: '#a4aeb9',
            dark: '#555f6b',
            stroke: '#363e47',
            spoke: '#8d97a3',
            hubLight: '#f8fafc',
            hubDark: '#4e5763'
          }
        },
        rubyBase: '#b81840',
        rubyGlow: '#f03a68',
        rubyHighlight: '#ffbfd0',
        chatonColor: '#e8c77b',
        screwLight: '#4b84d6',
        screwDark: '#142e5c',
        screwSlot: '#08152e',
        barrelWall: '#9c7a42',
        mainspringCoil: '#3a495e',
        mainspringHighlight: '#8ca1bd'
      },

      tourbillon: {
        apertureBg: '#1a130c',
        apertureRimLight: '#f6e3b0',
        apertureRimDark: '#7d6028',
        bridgeLight: '#faecc2',
        bridgeMid: '#cfa95c',
        bridgeDark: '#755822',
        bridgeBevel: '#fff9e6',
        cageLight: '#f2f5f8',
        cageMid: '#aab3be',
        cageDark: '#565f6b',
        balanceRimLight: '#fae29c',
        balanceRimDark: '#9e7427',
        balanceWeight: '#fff6d6',
        hairspringColor: '#3c82e0',
        hairspringGlow: 'rgba(60, 130, 224, 0.40)',
        escapeWheel: '#d4925e',
        palletFork: '#e4e9ef',
        jewelColor: '#d41b4b'
      },

      hands: {
        hourLight: '#3e78c4',
        hourDark: '#0d2346',
        minuteLight: '#4c88d6',
        minuteDark: '#102952',
        lumeInlay: '#f4ecd0',
        secondColor: '#24569c',
        secondHighlight: '#6aa4eb',
        secondTip: '#b8322a',
        counterweight: '#1c447e',
        shadow: 'rgba(38, 26, 12, 0.36)',
        capLight: '#f8e8ba',
        capMid: '#c9a255',
        capDark: '#6e531f'
      },

      crystal: {
        arTint: 'rgba(255, 232, 185, 0.045)',
        glareTopLeft: 'rgba(255, 252, 244, 0.20)',
        glareBottomRight: 'rgba(245, 224, 184, 0.09)',
        edgeRim: 'rgba(255, 248, 232, 0.34)',
        sheenOpacity: 0.12
      },

      lume: {
        ambientDimAlpha: 0.86,
        glowColor: '#b8ff70',
        coreColor: '#f3ffdb',
        secondaryGlow: 'rgba(156, 235, 76, 0.38)',
        glowRadius: 16,
        textDimAlpha: 0.18
      },

      ui: {
        panelBg: 'rgba(26, 20, 14, 0.78)',
        panelBorder: 'rgba(214, 180, 108, 0.30)',
        textPrimary: '#f6efe0',
        textMuted: '#b8aa92',
        accent: '#dfc07a',
        activeBg: 'rgba(214, 180, 108, 0.20)',
        activeBorder: 'rgba(236, 206, 138, 0.62)',
        activeText: '#fff4d4',
        pillBg: 'rgba(34, 26, 18, 0.82)',
        lumeButtonGlow: 'rgba(184, 255, 112, 0.45)'
      }
    }
  };

  /**
   * Retrieve a theme configuration by ID, falling back to 'blue-gold'.
   * @param {string} id
   * @returns {object}
   */
  function getTheme(id) {
    if (typeof id === 'string' && Object.prototype.hasOwnProperty.call(THEMES, id)) {
      return THEMES[id];
    }
    return THEMES['blue-gold'];
  }

  WatchApp.THEME_ORDER = THEME_ORDER;
  WatchApp.THEMES = THEMES;
  WatchApp.getTheme = getTheme;
})(window);
