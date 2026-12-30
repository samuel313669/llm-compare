/**
 * Unified Pelican Registry (Naive + All 22 Distinct World Styles)
 * Allows both individual world scenes and the grand 22-pelican Outro group photo
 * to render every pelican in its genuine art style!
 */

import {
  drawNaivePelican,
  drawW01CollagePelican,
  drawW02RailwayPelican,
  drawW03FantasyPelican,
  drawW04CampusPelican,
  drawW05GalgamePelican,
  drawW06ChibiPelican,
  drawW07IdolPelican,
  drawW08RubberHosePelican,
  drawW09AnimePelican,
  drawW10OccultPelican,
  drawW11IndustrialPelican,
} from './pelicansA.js';

import {
  drawW12BlueprintPelican,
  drawW13InkPelican,
  drawW14UkiyoePelican,
  drawW15PaperCutPelican,
  drawW16ImpressionismPelican,
  drawW17PopArtPelican,
  drawW18GraffitiPelican,
  drawW19PixelPelican,
  drawW20CyberpunkPelican,
  drawW21VaporwavePelican,
  drawW22GlitchPelican,
} from './pelicansB.js';

export {
  drawNaivePelican,
  drawW01CollagePelican,
  drawW02RailwayPelican,
  drawW03FantasyPelican,
  drawW04CampusPelican,
  drawW05GalgamePelican,
  drawW06ChibiPelican,
  drawW07IdolPelican,
  drawW08RubberHosePelican,
  drawW09AnimePelican,
  drawW10OccultPelican,
  drawW11IndustrialPelican,
  drawW12BlueprintPelican,
  drawW13InkPelican,
  drawW14UkiyoePelican,
  drawW15PaperCutPelican,
  drawW16ImpressionismPelican,
  drawW17PopArtPelican,
  drawW18GraffitiPelican,
  drawW19PixelPelican,
  drawW20CyberpunkPelican,
  drawW21VaporwavePelican,
  drawW22GlitchPelican,
};

/** Render any world's stylized pelican by worldNum (1..22) — used in Outro 22-Pelican Group Photo! */
export function drawWorldPelicanForGroup(num, opts = {}) {
  const o = { showLetter: false, ...opts };
  switch (num) {
    case 1: return drawW01CollagePelican({ ...o, poseIdx: 0 });
    case 2: return drawW02RailwayPelican(o);
    case 3: return drawW03FantasyPelican({ ...o, glider: 0 });
    case 4: return drawW04CampusPelican(o);
    case 5: return drawW05GalgamePelican({ ...o, scale: (o.scale || 1) * 0.56, y: (o.y || 0) - 18 });
    case 6: return drawW06ChibiPelican({ ...o, scale: (o.scale || 1) * 1.15 });
    case 7: return drawW07IdolPelican(o);
    case 8: return drawW08RubberHosePelican({ ...o, beatFrac: (o.pedalRad || 0) / 6.28 });
    case 9: return drawW09AnimePelican(o);
    case 10: return drawW10OccultPelican(o);
    case 11: return drawW11IndustrialPelican({ ...o, equipped: 1 });
    case 12:
      return `<g transform="translate(${o.x || 0},${o.y || 0}) scale(${o.scale || 1})">
        <rect x="-118" y="-154" width="236" height="214" rx="10" fill="#0B3670" stroke="#8CD4FF" stroke-width="3"/>
        <rect x="-118" y="-154" width="236" height="214" rx="10" fill="url(#pat-blueprint)" opacity="0.65"/>
        ${drawW12BlueprintPelican({ ...o, x: 0, y: 0, scale: 1, showDims: false })}
      </g>`;
    case 13: return drawW13InkPelican(o);
    case 14: return drawW14UkiyoePelican(o);
    case 15: return drawW15PaperCutPelican(o);
    case 16: return drawW16ImpressionismPelican(o);
    case 17: return drawW17PopArtPelican(o);
    case 18: return drawW18GraffitiPelican(o);
    case 19: return drawW19PixelPelican({ ...o, frame: Math.floor((o.pedalRad || 0) * 1.5) });
    case 20: return drawW20CyberpunkPelican(o);
    case 21: return drawW21VaporwavePelican(o);
    case 22:
    default:
      return drawW22GlitchPelican({ ...o, jitter: Math.sin((o.pedalRad || 0) * 3) * 0.35 });
  }
}
