/**
 * Bespoke Pelican + Bicycle Drawers — Part B:
 * Worlds 12 through 22
 *
 * Blueprint CAD white-line, Calligraphic Ink Wash, Prussian-Blue Ukiyo-e Woodblock,
 * Thin Flip-able Scissor Paper-Cut, Monet Short-Brushstroke Impressionism,
 * Ben-Day Pop Art Comic, Spray-Dripping Graffiti, 16-bit Crisp Pixel Sprite,
 * Neon Visor Cyberpunk, Classical Marble + Wireframe Vaporwave, RGB-Split Glitch!
 */

import { f, svgSpokes } from '../core/math.js';
import { renderEvolvingLetter } from '../core/motifs.js';
import { pedalLeg } from './pelicansA.js';

/**
 * W12: 蓝图工程绘图 (Blueprint)
 * Orthographic CAD white-line drawing with centerlines, radius callouts, part bubbles,
 * and live stretching dimension lines!
 */
export function drawW12BlueprintPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  showDims = true,
  showLetter = true,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  const legLen = Math.round(62 + Math.sin(pedalRad) * 14);
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})" stroke="#FFFFFF" fill="none" stroke-linecap="round">
    <!-- Technical Wheel Circles + Centerlines -->
    <circle cx="-64" cy="6" r="38" stroke-width="2.4"/>
    <circle cx="-64" cy="6" r="32" stroke-width="1" stroke-dasharray="6 4"/>
    ${svgSpokes(-64, 6, 36, wheelRad, 8, '#8CD4FF', 1.1, 0.7)}
    <circle cx="64" cy="6" r="38" stroke-width="2.4"/>
    <circle cx="64" cy="6" r="32" stroke-width="1" stroke-dasharray="6 4"/>
    ${svgSpokes(64, 6, 36, wheelRad, 8, '#8CD4FF', 1.1, 0.7)}
    <!-- Crosshair axes -->
    <line x1="-112" y1="6" x2="112" y2="6" stroke="#8CD4FF" stroke-width="1" stroke-dasharray="12 4 3 4"/>
    <line x1="-64" y1="-44" x2="-64" y2="54" stroke="#8CD4FF" stroke-width="1" stroke-dasharray="10 4 2 4"/>
    <line x1="64" y1="-44" x2="64" y2="54" stroke="#8CD4FF" stroke-width="1" stroke-dasharray="10 4 2 4"/>
    <!-- Truss Frame & Dashed Hidden Geometry -->
    <path d="M-64,6 L-8,6 L42,-42 L-24,-42 Z M64,6 L40,-56 L58,-54" stroke-width="2.5"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" stroke="#8CD4FF" stroke-width="2.2"/>
    <!-- Pelican CAD Contour + Construction Circles -->
    <ellipse cx="-18" cy="-64" rx="36" ry="23" stroke-width="2.2"/>
    <ellipse cx="-18" cy="-64" rx="22" ry="13" stroke="#8CD4FF" stroke-width="1" stroke-dasharray="4 4"/>
    <path d="M8,-78 Q18,-102 14,-122" stroke-width="2.2"/>
    <circle cx="16" cy="-126" r="18" stroke-width="2.2"/>
    <path d="M32,-132 L92,-120 L86,-114 L30,-116 Z M30,-116 Q60,-92 26,-106" stroke-width="2.2"/>
    <circle cx="22" cy="-128" r="3" fill="#FFFFFF"/>
    ${
      showDims
        ? `<g stroke="#8CD4FF" stroke-width="1.2" font-family="'DejaVu Sans Mono',monospace" font-size="11" fill="#8CD4FF">
             <!-- Dynamic stretching wheelbase & leg dimension lines -->
             <line x1="-64" y1="62" x2="64" y2="62"/>
             <line x1="-64" y1="54" x2="-64" y2="68"/>
             <line x1="64" y1="54" x2="64" y2="68"/>
             <text x="0" y="76" text-anchor="middle" stroke="none">L=128.0mm</text>
             <line x1="34" y1="-152" x2="92" y2="-152"/>
             <text x="64" y="-158" text-anchor="middle" stroke="none">BEAK:${legLen}</text>
             <!-- Part callout bubble -->
             <line x1="-24" y1="-84" x2="-58" y2="-122"/>
             <circle cx="-68" cy="-130" r="11" fill="#0C3B78" stroke="#FFFFFF" stroke-width="1.5"/>
             <text x="-68" y="-126" text-anchor="middle" fill="#FFFFFF" stroke="none" font-weight="700">05</text>
           </g>`
        : ''
    }
    ${
      showLetter
        ? `<g transform="translate(70,-48) rotate(8)">
             <rect x="-20" y="-14" width="40" height="28" stroke="#FFFFFF" stroke-width="2" fill="rgba(140,212,255,0.16)"/>
             <polyline points="-20,-14 0,3 20,-14" stroke="#8CD4FF" stroke-width="1.4" stroke-dasharray="3 2"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W13: 水墨国风 (Chinese Ink Painting)
 * Calligraphic pine-soot ink strokes, Zen ensō single-brushstroke wheels, dry-brush feibai wingtips!
 */
export function drawW13InkPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  showLetter = true,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  const wDeg = (wheelRad * 180) / Math.PI;
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})" fill="none" stroke-linecap="round" stroke-linejoin="round">
    <!-- Single-brushstroke Zen Ensō wheels -->
    <g transform="rotate(${f(wDeg)} -62 6)">
      <path d="M-62,-32 C-38,-32 -24,-14 -25,8 C-26,28 -44,44 -64,43 C-86,42 -100,24 -99,3 C-98,-14 -86,-28 -70,-31"
        stroke="#1C1D1F" stroke-width="5.2"/>
      <path d="M-62,-24 L-62,34 M-90,6 L-34,6" stroke="#5A5D60" stroke-width="1.5" opacity="0.55"/>
    </g>
    <g transform="rotate(${f(wDeg)} 62 6)">
      <path d="M62,-32 C86,-32 100,-14 99,8 C98,28 80,44 60,43 C38,42 24,24 25,3 C26,-14 38,-28 54,-31"
        stroke="#1C1D1F" stroke-width="5.2"/>
      <path d="M62,-24 L62,34 M34,6 L90,6" stroke="#5A5D60" stroke-width="1.5" opacity="0.55"/>
    </g>
    <!-- Expressive sparse ink bike frame -->
    <path d="M-60,6 Q-30,8 -8,6 L42,-42 Q12,-46 -22,-42 Z M60,6 Q48,-24 40,-56 L58,-54" stroke="#2D2F32" stroke-width="3.8"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" stroke="#4A4E52" stroke-width="3"/>
    <!-- Pale ink-wash body & expressive dark calligraphy wing with dry-brush feibai streaks -->
    <ellipse cx="-18" cy="-64" rx="38" ry="24" fill="#2A2D30" fill-opacity="0.16" stroke="none"/>
    <path d="M-66,-56 C-48,-88 -4,-90 12,-74 C-8,-66 -38,-46 -66,-56 Z" fill="#1C1D1F" fill-opacity="0.82"/>
    <!-- Feibai (dry-brush) white gaps across wingtip -->
    <path d="M-60,-60 Q-38,-72 -18,-68 M-56,-53 Q-36,-62 -20,-61" stroke="#F4ECDA" stroke-width="2.4" opacity="0.85"/>
    <!-- Neck & serene calligraphic beak -->
    <path d="M4,-76 C16,-94 18,-116 14,-130 C24,-140 36,-136 42,-126" stroke="#1C1D1F" stroke-width="5.5"/>
    <path d="M32,-130 Q68,-126 94,-118 Q64,-96 28,-108" fill="#8C7E66" fill-opacity="0.28" stroke="#1C1D1F" stroke-width="3.6"/>
    <circle cx="24" cy="-128" r="3.4" fill="#1C1D1F"/>
    ${
      showLetter
        ? `<g transform="translate(68,-48) rotate(8)">
             <rect x="-20" y="-13" width="40" height="26" fill="#F6EFE0" stroke="#2B2926" stroke-width="2"/>
             <rect x="6" y="-5" width="9" height="9" fill="#B82A24"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W14: 浮世绘 (Ukiyo-e)
 * Bold sumizuri-e woodblock key-lines & flat Prussian-blue + cream color blocks!
 * Note: rides RIGHT-TO-LEFT in World 14 (pass flipX: true when riding left!).
 */
export function drawW14UkiyoePelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  flipX = false,
  showLetter = true,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  const sx = flipX ? -scale : scale;
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(sx)},${f(scale)})">
    <!-- Woodblock Carriage-style Wheels -->
    <circle cx="-62" cy="6" r="37" fill="none" stroke="#142947" stroke-width="6.5"/>
    <circle cx="-62" cy="6" r="29" fill="none" stroke="#C84630" stroke-width="2.2"/>
    ${svgSpokes(-62, 6, 33, wheelRad, 10, '#142947', 2, 0.9)}
    <circle cx="62" cy="6" r="37" fill="none" stroke="#142947" stroke-width="6.5"/>
    <circle cx="62" cy="6" r="29" fill="none" stroke="#C84630" stroke-width="2.2"/>
    ${svgSpokes(62, 6, 33, wheelRad, 10, '#142947', 2, 0.9)}
    <!-- Vermilion & Indigo Frame -->
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 Z M62,6 L40,-56 L58,-54" fill="none" stroke="#C84630" stroke-width="5.5" stroke-linejoin="round"/>
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 Z M62,6 L40,-56 L58,-54" fill="none" stroke="#0E1C30" stroke-width="1.8"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#C84630" stroke-width="4.5" stroke-linecap="round"/>
    <!-- Prussian-Blue Woodblock Pelican with Bold Black Key-Lines -->
    <path d="M-66,-56 C-50,-88 -4,-92 14,-74 C22,-98 20,-122 14,-134 C24,-144 38,-138 44,-126 L98,-116 C82,-92 42,-88 26,-104 C24,-76 16,-44 -20,-42 C-44,-40 -60,-46 -66,-56 Z"
      fill="#265B8E" stroke="#0E1C30" stroke-width="4.2" stroke-linejoin="round"/>
    <!-- Flat Cream-Paper Belly & Layered Wave-Feather Pattern -->
    <path d="M-54,-58 C-34,-72 -6,-72 10,-62 C6,-46 -22,-42 -54,-58 Z" fill="#EFE4CA" stroke="#0E1C30" stroke-width="2.8"/>
    <path d="M32,-128 L94,-116 Q72,-96 30,-106 Z" fill="#DFB062" stroke="#0E1C30" stroke-width="3.2"/>
    <circle cx="26" cy="-126" r="4" fill="#0E1C30"/>
    <!-- Traditional Blue Hachimaki headband streaming behind! -->
    <path d="M4,-134 Q-26,-142 -48,-130 M4,-130 Q-22,-132 -40,-118" fill="none" stroke="#EFE4CA" stroke-width="4.5" stroke-linecap="round"/>
    <path d="M4,-134 Q-26,-142 -48,-130" fill="none" stroke="#142947" stroke-width="2"/>
    ${
      showLetter
        ? `<g transform="translate(68,-46) rotate(8)">
             <rect x="-22" y="-14" width="44" height="28" fill="#EFE4CA" stroke="#0E1C30" stroke-width="2.8"/>
             <line x1="-22" y1="0" x2="22" y2="0" stroke="#C84630" stroke-width="3.5"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W15: 剪纸艺术 (Paper Cut)
 * Crisp ivory scissor-cut paper silhouette with visible snipped notches & drop shadow!
 * `flipXScale` smoothly passes through 0 to show its paper-thin BLANK white backside!
 */
export function drawW15PaperCutPelican({
  x = 0,
  y = 0,
  scale = 1,
  wheelRad = 0,
  flipXScale = 1, // < 0 renders the BLANK unprinted paper backside!
  showLetter = true,
  worldNum = 15,
  hasFoxPaw = false,
} = {}) {
  const isBack = flipXScale < 0;
  const sx = Math.abs(flipXScale) < 0.04 ? (isBack ? -0.04 : 0.04) : flipXScale;
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale * sx)},${f(scale)})" filter="url(#f-paper-shadow)">
    <!-- Thin Paper Cutout Unified Silhouette (with tiny scissor snips!) -->
    <circle cx="-62" cy="6" r="37" fill="none" stroke="${isBack ? '#EFE8D8' : '#FFF9EE'}" stroke-width="8"/>
    ${svgSpokes(-62, 6, 33, wheelRad, 6, isBack ? '#E6DEC8' : '#FFF9EE', 3.2, 1)}
    <circle cx="62" cy="6" r="37" fill="none" stroke="${isBack ? '#EFE8D8' : '#FFF9EE'}" stroke-width="8"/>
    ${svgSpokes(62, 6, 33, wheelRad, 6, isBack ? '#E6DEC8' : '#FFF9EE', 3.2, 1)}
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 Z M62,6 L40,-56 L58,-54" fill="none" stroke="${isBack ? '#EFE8D8' : '#FFF9EE'}" stroke-width="6.5" stroke-linejoin="miter"/>
    <!-- Paper Pelican Body with scissor-snipped feather edges -->
    <polygon points="-70,-54 -56,-76 -46,-70 -36,-86 -24,-80 -10,-90 12,-78 20,-108 14,-134 26,-142 40,-134 44,-126 98,-116 84,-104 60,-96 32,-102 24,-70 16,-44 -20,-40 -52,-44"
      fill="${isBack ? '#EDE5D4' : '#FFF9EE'}" stroke="#D8CEBC" stroke-width="1.6"/>
    ${
      isBack
        ? `<!-- Completely blank reverse side of paper, just faint paper fold crease! -->
           <line x1="-18" y1="-84" x2="-8" y2="-42" stroke="#D8CEBC" stroke-width="1.5" stroke-dasharray="4 4"/>`
        : `<!-- Front decorative cutout slits (letting warm box light shine through) -->
           <polygon points="-38,-68 -14,-74 -20,-58 -42,-56" fill="#51346E"/>
           <polygon points="-4,-68 12,-66 6,-54 -8,-58" fill="#D94336"/>
           <circle cx="26" cy="-126" r="4.5" fill="#3B233D"/>
           <path d="M40,-118 L82,-114" stroke="#D94336" stroke-width="2.5"/>`
    }
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 68,
            y: -48,
            scale: 0.42,
            rot: 10,
            worldNum,
            hasFoxPaw,
            fill: '#FFFBF2',
            stroke: '#D94336',
            stampTint: '#D94336',
          })
        : ''
    }
  </g>`;
}

/**
 * W16: 印象派 (Impressionism)
 * Built entirely from short directional Monet paint-dab brushstrokes shimmering in dappled sunlight!
 */
export function drawW16ImpressionismPelican({
  x = 0,
  y = 0,
  scale = 1,
  wheelRad = 0,
  dapple = 0.5, // sunlight dapple brightness modulation
  showLetter = true,
} = {}) {
  const hi = dapple > 0.5 ? '#FFF7B8' : '#E2ECFA';
  const wDeg = (wheelRad * 180) / Math.PI;
  const dabs = [
    [-50, -64, 16, 7, -18, '#DCE8F5'],
    [-34, -74, 18, 8, -12, '#FFFDF0'],
    [-16, -70, 20, 9, 8, hi],
    [-26, -54, 19, 8, -5, '#9FB8D8'],
    [-4, -56, 17, 7, 14, '#C8D9EE'],
    [10, -76, 16, 8, -68, '#FFFDF0'],
    [15, -100, 18, 8, -80, '#E8F0FA'],
    [18, -124, 19, 13, -10, hi],
    [24, -128, 12, 8, 12, '#FFF9D4'],
    [48, -122, 22, 7, 12, '#F0B85A'],
    [72, -118, 20, 6, 14, '#F7D27C'],
    [52, -110, 20, 8, -8, '#E69F4E'],
    [-8, -64, 22, 8, 20, '#F5E7A8'],
  ];
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    <!-- Painterly Broken-Brushstroke Wheels -->
    <g transform="rotate(${f(wDeg)} -62 6)">
      <circle cx="-62" cy="6" r="36" fill="none" stroke="#4D6E94" stroke-width="6" stroke-dasharray="18 7 12 6"/>
      <circle cx="-62" cy="6" r="34" fill="none" stroke="#F6DF78" stroke-width="3" stroke-dasharray="10 18"/>
    </g>
    <g transform="rotate(${f(wDeg)} 62 6)">
      <circle cx="62" cy="6" r="36" fill="none" stroke="#4D6E94" stroke-width="6" stroke-dasharray="18 7 12 6"/>
      <circle cx="62" cy="6" r="34" fill="none" stroke="#F6DF78" stroke-width="3" stroke-dasharray="10 18"/>
    </g>
    <!-- Loose Viridian & Lilac Bike Frame Strokes -->
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 M62,6 L40,-56" fill="none" stroke="#4E8A6E" stroke-width="5.5" stroke-linecap="round" stroke-dasharray="22 5"/>
    <path d="M-24,-42 L-8,6" stroke="#8F7BB5" stroke-width="4.5" stroke-linecap="round"/>
    <!-- Clustered Directional Impressionist Oil Dabs -->
    ${dabs
      .map(
        ([dx, dy, rx, ry, rot, col]) =>
          `<ellipse cx="${dx}" cy="${dy}" rx="${rx}" ry="${ry}" fill="${col}" opacity="0.92" transform="rotate(${rot} ${dx} ${dy})"/>`
      )
      .join('')}
    <circle cx="24" cy="-126" r="3.4" fill="#2A4066"/>
    ${
      showLetter
        ? `<g transform="translate(68,-46) rotate(8)">
             <rect x="-18" y="-12" width="36" height="24" rx="4" fill="#FFFDF0" stroke="#C85D3B" stroke-width="2.5" stroke-dasharray="12 4"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W17: 波普艺术 (Pop Art)
 * Bold comic-hero black outlines, Ben-Day halftone shading, customizable Warhol silkscreen palette!
 */
export function drawW17PopArtPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  flipX = false,
  palette = { body: '#FFFFFF', beak: '#FFE100', bike: '#F22929', shadow: '#008CFF' },
  showLetter = true,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  const sx = flipX ? -scale : scale;
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(sx)},${f(scale)})">
    <!-- Comic Bold Wheels -->
    <circle cx="-62" cy="6" r="38" fill="${palette.beak}" stroke="#0D0D0F" stroke-width="6"/>
    ${svgSpokes(-62, 6, 34, wheelRad, 6, '#0D0D0F', 3.5, 1)}
    <circle cx="62" cy="6" r="38" fill="${palette.beak}" stroke="#0D0D0F" stroke-width="6"/>
    ${svgSpokes(62, 6, 34, wheelRad, 6, '#0D0D0F', 3.5, 1)}
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 Z M62,6 L40,-56 L58,-54" fill="none" stroke="${palette.bike}" stroke-width="9" stroke-linejoin="round"/>
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 Z M62,6 L40,-56 L58,-54" fill="none" stroke="#0D0D0F" stroke-width="3.5" stroke-linejoin="round"/>
    <!-- Big Shiny Comic Bicycle Bell -->
    <circle cx="50" cy="-64" r="9" fill="#FFE100" stroke="#0D0D0F" stroke-width="3.5"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#0D0D0F" stroke-width="6" stroke-linecap="round"/>
    <!-- Comic Hero Pelican + Ben-Day Shadow -->
    <path d="M-64,-58 C-48,-90 -2,-92 14,-74 C22,-98 20,-122 14,-134 C24,-144 38,-138 44,-126 L98,-116 C82,-92 42,-88 26,-104 C24,-76 16,-44 -20,-42 C-44,-40 -60,-46 -64,-58 Z"
      fill="${palette.body}" stroke="#0D0D0F" stroke-width="5" stroke-linejoin="round"/>
    <ellipse cx="-20" cy="-58" rx="30" ry="16" fill="${palette.shadow}" opacity="0.5"/>
    <ellipse cx="-20" cy="-58" rx="30" ry="16" fill="url(#pat-benday-black)"/>
    <path d="M30,-130 L96,-116 Q72,-92 28,-106 Z" fill="${palette.beak}" stroke="#0D0D0F" stroke-width="4.5"/>
    <!-- Dramatic comic eye & gleam -->
    <circle cx="24" cy="-126" r="6" fill="#0D0D0F"/>
    <circle cx="26" cy="-128" r="2.2" fill="#FFFFFF"/>
    ${
      showLetter
        ? `<g transform="translate(70,-46) rotate(10)">
             <rect x="-22" y="-15" width="44" height="30" fill="#FFE100" stroke="#0D0D0F" stroke-width="4"/>
             <polyline points="-22,-15 0,4 22,-15" fill="none" stroke="#F22929" stroke-width="3.5"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W18: 街头涂鸦 (Graffiti)
 * Aerosol wildstyle outline, glossy white spray highlights, splatter edge, dripping wet neon paint!
 */
export function drawW18GraffitiPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  holdingCan = false,
  showLetter = true,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    <!-- Overspray neon mist aura -->
    <ellipse cx="0" cy="-42" rx="108" ry="88" fill="#FF2A85" opacity="0.18" filter="url(#f-glow)"/>
    <!-- Wildstyle Spray Wheels with Neon Paint Drips -->
    <circle cx="-64" cy="6" r="38" fill="#18161C" stroke="#A6FF00" stroke-width="7"/>
    ${svgSpokes(-64, 6, 32, wheelRad, 5, '#00F0FF', 3.5, 1)}
    <circle cx="64" cy="6" r="38" fill="#18161C" stroke="#FF2A85" stroke-width="7"/>
    ${svgSpokes(64, 6, 32, wheelRad, 5, '#A6FF00', 3.5, 1)}
    <!-- Wet drips hanging from tires & frame -->
    <path d="M-76,42 L-76,66 M-54,43 L-54,58 M58,43 L58,68 M74,40 L74,56" stroke="#A6FF00" stroke-width="4.5" stroke-linecap="round"/>
    <!-- Chunky Graffiti Frame -->
    <path d="M-64,6 L-8,6 L42,-42 L-24,-42 Z M64,6 L40,-56 L58,-54" fill="none" stroke="#00F0FF" stroke-width="8" stroke-linejoin="round"/>
    <path d="M-64,6 L-8,6 L42,-42 L-24,-42" fill="none" stroke="#111" stroke-width="3"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#FF6B00" stroke-width="6" stroke-linecap="round"/>
    <!-- Spray-Painted Street Pelican wearing backwards cap -->
    <path d="M-64,-58 C-48,-90 -2,-92 14,-74 C22,-98 20,-122 14,-134 C24,-144 38,-138 44,-126 L98,-116 C82,-92 42,-88 26,-104 C24,-76 16,-44 -20,-42 C-44,-40 -60,-46 -64,-58 Z"
      fill="#FFFFFF" stroke="#111114" stroke-width="6" stroke-linejoin="round"/>
    <!-- Neon spray accents & glossy bubble highlights -->
    <path d="M-48,-72 Q-18,-80 4,-66" fill="none" stroke="#FF2A85" stroke-width="8" stroke-linecap="round"/>
    <path d="M32,-128 L94,-116 Q72,-94 30,-106 Z" fill="#FF6B00" stroke="#111114" stroke-width="4.5"/>
    <path d="M40,-122 L80,-115" stroke="#FFFFFF" stroke-width="3.2" stroke-linecap="round"/>
    <!-- Backwards street cap -->
    <path d="M4,-138 C8,-154 32,-152 34,-136 L-12,-136 Z" fill="#A6FF00" stroke="#111114" stroke-width="3.5"/>
    <!-- Cool shades -->
    <rect x="18" y="-133" width="18" height="9" rx="2" fill="#111114"/>
    <line x1="20" y1="-130" x2="26" y2="-126" stroke="#00F0FF" stroke-width="2"/>
    <!-- Optional Spray Can in wing! -->
    ${
      holdingCan
        ? `<g transform="translate(-54,-82) rotate(-25)">
             <rect x="-8" y="-18" width="16" height="28" rx="3" fill="#00F0FF" stroke="#111" stroke-width="2.5"/>
             <rect x="-4" y="-24" width="8" height="6" fill="#FFFFFF" stroke="#111" stroke-width="2"/>
             <circle cx="-18" cy="-24" r="6" fill="#00F0FF" opacity="0.55" filter="url(#f-glow)"/>
           </g>`
        : ''
    }
    ${
      showLetter
        ? `<g transform="translate(70,-46) rotate(8)">
             <rect x="-22" y="-14" width="44" height="28" fill="#FFFDF5" stroke="#111" stroke-width="3.5"/>
             <path d="M-12,4 Q0,-10 14,6" fill="none" stroke="#FF2A85" stroke-width="4" stroke-linecap="round"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W19: 像素艺术 (Pixel Art)
 * Crisp 16-bit integer-grid SVG pixel sprite (`shape-rendering="crispEdges"`) with 4-frame stepped animation!
 */
export function drawW19PixelPelican({
  x = 0,
  y = 0,
  scale = 1,
  frame = 0, // 0..3 stepped pixel sprite frame
  showLetter = true,
} = {}) {
  const fIdx = Math.abs(Math.floor(frame)) % 4;
  const bob = fIdx % 2 === 1 ? -6 : 0;
  const spoke = fIdx % 2 === 0;
  return `<g transform="translate(${f(x)},${f(y + bob)}) scale(${f(scale)})" shape-rendering="crispEdges">
    <!-- Left Pixel Wheel -->
    <rect x="-80" y="-16" width="32" height="8" fill="#1B2236"/>
    <rect x="-80" y="24" width="32" height="8" fill="#1B2236"/>
    <rect x="-88" y="-8" width="8" height="32" fill="#1B2236"/>
    <rect x="-48" y="-8" width="8" height="32" fill="#1B2236"/>
    <rect x="${spoke ? -68 : -76}" y="${spoke ? -8 : 0}" width="8" height="32" fill="#C8D4E8"/>
    <rect x="${spoke ? -80 : -76}" y="${spoke ? 4 : 4}" width="32" height="8" fill="#C8D4E8"/>
    <!-- Right Pixel Wheel -->
    <rect x="40" y="-16" width="32" height="8" fill="#1B2236"/>
    <rect x="40" y="24" width="32" height="8" fill="#1B2236"/>
    <rect x="32" y="-8" width="8" height="32" fill="#1B2236"/>
    <rect x="72" y="-8" width="8" height="32" fill="#1B2236"/>
    <rect x="${spoke ? 52 : 44}" y="${spoke ? -8 : 0}" width="8" height="32" fill="#C8D4E8"/>
    <rect x="${spoke ? 40 : 44}" y="${spoke ? 4 : 4}" width="32" height="8" fill="#C8D4E8"/>
    <!-- Red Pixel Bike Frame -->
    <rect x="-64" y="0" width="64" height="8" fill="#E83828"/>
    <rect x="-32" y="-40" width="8" height="40" fill="#E83828"/>
    <rect x="-32" y="-40" width="72" height="8" fill="#E83828"/>
    <rect x="36" y="-56" width="8" height="64" fill="#E83828"/>
    <rect x="36" y="-56" width="24" height="8" fill="#F8D830"/>
    <!-- Stepped Pixel Legs -->
    <rect x="${fIdx < 2 ? -20 : -8}" y="-32" width="8" height="32" fill="#F89820"/>
    <rect x="${fIdx < 2 ? -12 : -24}" y="-24" width="8" height="24" fill="#C86810"/>
    <!-- 16-bit White Pelican Sprite -->
    <rect x="-56" y="-72" width="64" height="32" fill="#FFFFFF"/>
    <rect x="-64" y="-64" width="16" height="16" fill="#C8D8F0"/>
    <rect x="-48" y="-48" width="48" height="8" fill="#C8D8F0"/>
    <!-- Neck & Head -->
    <rect x="-8" y="-128" width="32" height="64" fill="#FFFFFF"/>
    <rect x="0" y="-136" width="24" height="8" fill="#FFFFFF"/>
    <!-- Eye -->
    <rect x="12" y="-120" width="8" height="8" fill="#1B2236"/>
    <!-- Giant Orange Pixel Beak -->
    <rect x="24" y="-124" width="56" height="12" fill="#F89820"/>
    <rect x="24" y="-112" width="48" height="16" fill="#F8D830"/>
    <rect x="32" y="-96" width="32" height="8" fill="#E88018"/>
    ${
      showLetter
        ? `<g transform="translate(64,-44)">
             <rect x="-16" y="-12" width="32" height="24" fill="#FFFFFF"/>
             <rect x="-16" y="-12" width="32" height="4" fill="#1B2236"/>
             <rect x="-16" y="8" width="32" height="4" fill="#1B2236"/>
             <rect x="-16" y="-12" width="4" height="24" fill="#1B2236"/>
             <rect x="12" y="-12" width="4" height="24" fill="#1B2236"/>
             <rect x="-8" y="-4" width="16" height="4" fill="#E83828"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W20: 赛博朋克 (Cyberpunk)
 * Matte obsidian cyber-pelican rimmed in electric cyan/magenta neon, luminous HUD visor goggles,
 * glowing hubless LED Tron-style bicycle rims!
 */
export function drawW20CyberpunkPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  lookUp = 0, // 0..1 looking up at the giant hologram billboard!
  showLetter = true,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  const wDeg = (wheelRad * 180) / Math.PI;
  const headTilt = -lookUp * 26;
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    <!-- Glowing Hubless LED Wheels -->
    <circle cx="-66" cy="6" r="40" fill="#070914" stroke="#00F5FF" stroke-width="5.5" filter="url(#f-glow)"/>
    <circle cx="-66" cy="6" r="29" fill="none" stroke="#FF1E8E" stroke-width="3" stroke-dasharray="18 12" transform="rotate(${f(wDeg)} -66 6)"/>
    <circle cx="66" cy="6" r="40" fill="#070914" stroke="#FF1E8E" stroke-width="5.5" filter="url(#f-glow)"/>
    <circle cx="66" cy="6" r="29" fill="none" stroke="#00F5FF" stroke-width="3" stroke-dasharray="18 12" transform="rotate(${f(wDeg)} 66 6)"/>
    <!-- Angular Cyber Bike Frame -->
    <polygon points="-66,6 -8,8 46,-42 -28,-46" fill="#0D1226" stroke="#00F5FF" stroke-width="3.5"/>
    <line x1="66" y1="6" x2="40" y2="-60" stroke="#FF1E8E" stroke-width="5"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#00F5FF" stroke-width="4.5" stroke-linecap="round"/>
    <!-- Dark Techwear Body with Neon Edge Strips -->
    <path d="M-64,-54 L-36,-88 L14,-82 L22,-48 L-24,-40 Z" fill="#0A0F24" stroke="#00F5FF" stroke-width="3"/>
    <path d="M-46,-74 L4,-68" stroke="#FF1E8E" stroke-width="4" filter="url(#f-glow)"/>
    <!-- Head & Glowing HUD Visor (tilts up when seeing itself on the skyscraper billboard!) -->
    <g transform="translate(14,-84) rotate(${f(headTilt)})">
      <path d="M-6,4 L2,-40" stroke="#0A0F24" stroke-width="18" stroke-linecap="round"/>
      <path d="M-12,4 L-4,-40 M2,4 L10,-40" stroke="#00F5FF" stroke-width="2.2"/>
      <circle cx="4" cy="-44" r="19" fill="#0A0F24" stroke="#00F5FF" stroke-width="2.8"/>
      <!-- Glowing Cyber Beak -->
      <polygon points="18,-52 84,-40 78,-32 18,-36" fill="#121B3A" stroke="#FF1E8E" stroke-width="2.8"/>
      <polygon points="18,-36 74,-32 52,-14 14,-24" fill="#0D1530" stroke="#00F5FF" stroke-width="2.4"/>
      <!-- Luminous Visor Goggles -->
      <polygon points="4,-53 26,-50 24,-39 2,-42" fill="#00F5FF" filter="url(#f-glow)"/>
      <line x1="6" y1="-46" x2="23" y2="-44" stroke="#FFFFFF" stroke-width="2"/>
    </g>
    ${
      showLetter
        ? `<g transform="translate(72,-48) rotate(8)" filter="url(#f-glow)">
             <rect x="-22" y="-14" width="44" height="28" fill="rgba(0,245,255,0.2)" stroke="#00F5FF" stroke-width="2.5"/>
             <polyline points="-22,-14 0,4 22,-14" fill="none" stroke="#FF1E8E" stroke-width="2.2"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W21: 蒸汽波 (Vaporwave)
 * Classical Greek sculpted marble pelican + glowing cyan/magenta wireframe bicycle!
 */
export function drawW21VaporwavePelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  showLetter = true,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    <!-- Cyan Wireframe Wheels -->
    <circle cx="-62" cy="6" r="37" fill="none" stroke="#01CDFE" stroke-width="3.5" filter="url(#f-glow)"/>
    ${svgSpokes(-62, 6, 35, wheelRad, 8, '#FF71CE', 1.8, 0.9)}
    <circle cx="62" cy="6" r="37" fill="none" stroke="#01CDFE" stroke-width="3.5" filter="url(#f-glow)"/>
    ${svgSpokes(62, 6, 35, wheelRad, 8, '#FF71CE', 1.8, 0.9)}
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 Z M62,6 L40,-56 L58,-54" fill="none" stroke="#01CDFE" stroke-width="3.5"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#FF71CE" stroke-width="3.2"/>
    <!-- Sculpted Classical White-Lavender Marble Pelican -->
    <path d="M-64,-56 C-48,-88 -2,-90 14,-74 C22,-98 20,-122 14,-134 C24,-144 38,-138 44,-126 L96,-116 C82,-92 42,-88 26,-104 C24,-76 16,-44 -20,-42 C-44,-40 -60,-46 -64,-56 Z"
      fill="#F2EEF8" stroke="#9B8CC2" stroke-width="2.6"/>
    <!-- Chiseled marble shadow facets -->
    <path d="M-56,-56 C-34,-68 -8,-68 12,-58 C8,-44 -24,-40 -56,-56 Z" fill="#C7BEDE"/>
    <path d="M30,-116 L90,-114 Q68,-94 28,-104 Z" fill="#D9D1EB"/>
    <!-- Classical stone pupil-less statue eye & laurel crown -->
    <ellipse cx="24" cy="-126" rx="4.5" ry="3.2" fill="#B2A6D0" stroke="#7E70A6" stroke-width="1.2"/>
    <path d="M4,-138 Q16,-148 34,-140" fill="none" stroke="#05FFA1" stroke-width="3" stroke-dasharray="6 3"/>
    <!-- Wireframe polygon overlay hint -->
    <polyline points="-44,-66 -12,-76 12,-62 -24,-46 -44,-66" fill="none" stroke="#01CDFE" stroke-width="1.2" opacity="0.65"/>
    ${
      showLetter
        ? `<g transform="translate(68,-48)">
             <rect x="-18" y="-20" width="36" height="40" fill="#FFFFFF" stroke="#000080" stroke-width="2.2"/>
             <polygon points="8,-20 18,-10 8,-10" fill="#C0C0C0" stroke="#000080" stroke-width="1.4"/>
             <text x="0" y="10" text-anchor="middle" fill="#000080" font-family="'DejaVu Sans Mono',monospace" font-size="9" font-weight="700">MSG</text>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W22: 故障艺术 (Glitch Art)
 * Deconstructed RGB-split chromatic mosaic of shifted scan-blocks, deliberately jittering!
 */
export function drawW22GlitchPelican({
  x = 0,
  y = 0,
  scale = 1,
  wheelRad = 0,
  jitter = 0,
  showLetter = true,
} = {}) {
  const split = 6 + Math.abs(jitter) * 10;
  const drawLayer = (col, dx, dy, op) => `<g transform="translate(${f(dx)},${f(dy)})" opacity="${op}" shape-rendering="crispEdges">
    <rect x="-86" y="-20" width="48" height="48" fill="none" stroke="${col}" stroke-width="6" stroke-dasharray="18 8" transform="rotate(${f((wheelRad * 180) / Math.PI)} -62 4)"/>
    <rect x="38" y="-20" width="48" height="48" fill="none" stroke="${col}" stroke-width="6" stroke-dasharray="18 8" transform="rotate(${f((wheelRad * 180) / Math.PI)} 62 4)"/>
    <rect x="-62" y="-2" width="124" height="7" fill="${col}"/>
    <rect x="-28" y="-44" width="76" height="7" fill="${col}"/>
    <rect x="40" y="-60" width="8" height="66" fill="${col}"/>
    <!-- Fragmented scan-strip pelican body -->
    <rect x="${f(-60 + jitter * 12)}" y="-76" width="74" height="14" fill="${col}"/>
    <rect x="${f(-50 - jitter * 10)}" y="-62" width="68" height="14" fill="${col}"/>
    <rect x="-36" y="-48" width="46" height="10" fill="${col}"/>
    <rect x="${f(4 + jitter * 8)}" y="-128" width="26" height="54" fill="${col}"/>
    <rect x="${f(28 - jitter * 14)}" y="-124" width="66" height="12" fill="${col}"/>
    <rect x="${f(26 + jitter * 6)}" y="-112" width="54" height="14" fill="${col}"/>
  </g>`;

  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    ${drawLayer('#FF0055', -split, -2, 0.78)}
    ${drawLayer('#00FFFF', split, 2, 0.78)}
    ${drawLayer('#FFFFFF', 0, 0, 0.94)}
    <rect x="18" y="-122" width="8" height="8" fill="#00FF9C"/>
    ${
      showLetter
        ? `<g transform="translate(70,-46)">
             <rect x="-20" y="-14" width="40" height="28" fill="#0B0D14" stroke="#00FF9C" stroke-width="2.5"/>
             <line x1="-14" y1="-2" x2="14" y2="-2" stroke="#FF0055" stroke-width="3"/>
             <line x1="-10" y1="6" x2="10" y2="6" stroke="#00FFFF" stroke-width="3"/>
           </g>`
        : ''
    }
  </g>`;
}
