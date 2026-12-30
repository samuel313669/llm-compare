(function (global) {
  'use strict';

  var App = global.FluidApp = global.FluidApp || {};

  App.Defaults = {
    simResolution: 128,
    dyeResolution: 1024,
    densityDissipation: 0.58,
    velocityDissipation: 0.28,
    pressureDissipation: 0.80,
    pressureIterations: 18,
    curl: 28,
    splatRadius: 0.22,
    splatForce: 6200,
    shading: true,
    bloom: true,
    bloomIterations: 6,
    bloomResolution: 256,
    bloomIntensity: 0.58,
    bloomThreshold: 0.52,
    bloomSoftKnee: 0.68,
    paused: false,
    presetId: 'aurora'
  };

  App.SliderLimits = {
    densityDissipation: { min: 0.0, max: 3.5, step: 0.01 },
    velocityDissipation: { min: 0.0, max: 3.5, step: 0.01 },
    curl: { min: 0, max: 60, step: 1 },
    splatRadius: { min: 0.06, max: 0.85, step: 0.01 }
  };

  // Each preset defines palette stops (0..1 RGB), background color, and rendering mode.
  // 'emissive': additive HDR luminous smoke on dark ground with bloom & ACES tone mapping.
  // 'ink': subtractive Beer-Lambert rice-paper ink wash with subtle fiber grain & edge darkening.
  App.Presets = [
    {
      id: 'aurora',
      name: '霓虹极光',
      englishName: 'Aurora',
      mode: 'emissive',
      uiTheme: 'dark',
      bgColor: [0.012, 0.019, 0.044],
      bloomIntensity: 0.42,
      bloomThreshold: 0.58,
      shadingStrength: 0.34,
      dyeBoost: 0.92,
      exposure: 1.04,
      swatch: 'linear-gradient(135deg, #00f5d4 0%, #3b82f6 52%, #d946ef 100%)',
      colors: [
        [0.04, 0.96, 0.82],
        [0.10, 0.86, 0.52],
        [0.18, 0.56, 1.00],
        [0.58, 0.24, 1.00],
        [0.98, 0.22, 0.72],
        [0.16, 0.92, 1.00]
      ]
    },
    {
      id: 'lava',
      name: '炽热熔岩',
      englishName: 'Molten Lava',
      mode: 'emissive',
      uiTheme: 'dark',
      bgColor: [0.032, 0.010, 0.007],
      bloomIntensity: 0.48,
      bloomThreshold: 0.54,
      shadingStrength: 0.38,
      dyeBoost: 0.94,
      exposure: 1.06,
      swatch: 'linear-gradient(135deg, #fef08a 0%, #f97316 48%, #b91c1c 100%)',
      colors: [
        [1.00, 0.84, 0.22],
        [1.00, 0.46, 0.08],
        [0.96, 0.22, 0.06],
        [0.82, 0.09, 0.14],
        [1.00, 0.62, 0.12],
        [0.68, 0.06, 0.22]
      ]
    },
    {
      id: 'ocean',
      name: '幽蓝深海',
      englishName: 'Abyssal',
      mode: 'emissive',
      uiTheme: 'dark',
      bgColor: [0.005, 0.021, 0.060],
      bloomIntensity: 0.40,
      bloomThreshold: 0.60,
      shadingStrength: 0.38,
      dyeBoost: 0.88,
      exposure: 1.04,
      swatch: 'linear-gradient(135deg, #67e8f9 0%, #0284c7 52%, #4338ca 100%)',
      colors: [
        [0.10, 0.88, 0.96],
        [0.04, 0.64, 0.98],
        [0.08, 0.34, 0.94],
        [0.02, 0.78, 0.72],
        [0.28, 0.24, 0.92],
        [0.16, 0.58, 0.98]
      ]
    },
    {
      id: 'ink',
      name: '水墨丹青',
      englishName: 'Ink Wash',
      mode: 'ink',
      uiTheme: 'light',
      bgColor: [0.953, 0.933, 0.894], // warm Xuan rice paper #f3eee4
      bloomIntensity: 0.0,
      bloomThreshold: 1.0,
      shadingStrength: 0.18,
      dyeBoost: 1.0,
      exposure: 1.0,
      swatch: 'linear-gradient(135deg, #1c2226 0%, #315c74 58%, #b93a2e 100%)',
      // In ink mode, dye RGB stores *absorption pigment tint* (higher value = darker/stronger absorption of complementary channels).
      // Neutral charcoal ink absorbs R/G/B nearly equally; cinnabar absorbs G/B leaving warm red; indigo absorbs R/G leaving slate blue.
      colors: [
        [0.92, 0.90, 0.84], // Pine-soot ink (松烟墨)
        [0.72, 0.74, 0.76], // Soft mist ink (淡墨)
        [0.86, 0.56, 0.36], // Mineral azurite/indigo (石青花青)
        [0.18, 0.82, 0.86], // Cinnabar accent (朱砂)
        [0.78, 0.82, 0.78], // Deep charcoal teal (青黛)
        [0.54, 0.68, 0.60]  // Subtle ochre-slate (赭石青灰)
      ],
      colorWeights: [0.34, 0.24, 0.18, 0.08, 0.10, 0.06]
    }
  ];

  App.getPreset = function (id) {
    for (var i = 0; i < App.Presets.length; i++) {
      if (App.Presets[i].id === id) {
        return App.Presets[i];
      }
    }
    return App.Presets[0];
  };

  App.samplePresetColor = function (preset, t, brightness) {
    var cols = preset.colors;
    var n = cols.length;
    var scaled = (((t % 1) + 1) % 1) * n;
    var i0 = Math.floor(scaled) % n;
    var i1 = (i0 + 1) % n;
    var f = scaled - Math.floor(scaled);
    // Smoothstep blend for velvety color transitions
    var s = f * f * (3 - 2 * f);
    var c0 = cols[i0];
    var c1 = cols[i1];
    var b = brightness === undefined ? 1.0 : brightness;
    return [
      (c0[0] + (c1[0] - c0[0]) * s) * b,
      (c0[1] + (c1[1] - c0[1]) * s) * b,
      (c0[2] + (c1[2] - c0[2]) * s) * b
    ];
  };

  App.pickPresetColor = function (preset, indexHint, brightness) {
    var cols = preset.colors;
    var b = brightness === undefined ? 1.0 : brightness;
    var c;
    if (preset.colorWeights && preset.colorWeights.length === cols.length && indexHint === undefined) {
      var r = Math.random();
      var acc = 0;
      c = cols[0];
      for (var i = 0; i < cols.length; i++) {
        acc += preset.colorWeights[i];
        if (r <= acc) {
          c = cols[i];
          break;
        }
      }
    } else if (typeof indexHint === 'number') {
      c = cols[((indexHint % cols.length) + cols.length) % cols.length];
    } else {
      c = cols[Math.floor(Math.random() * cols.length)];
    }
    // Slight organic luminance variation without losing palette identity
    var jitter = 0.90 + Math.random() * 0.22;
    return [c[0] * b * jitter, c[1] * b * jitter, c[2] * b * jitter];
  };

  App.getQueryOverrides = function () {
    var params;
    try {
      params = new URLSearchParams(global.location.search || '');
    } catch (e) {
      return { backend: null, format: null, noLinear: false };
    }
    return {
      backend: params.get('backend'),
      format: params.get('format'),
      noLinear: params.get('nolinear') === '1'
    };
  };
})(window);
