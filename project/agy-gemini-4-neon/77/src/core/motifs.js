/**
 * Recurring Narrative Motifs & Original Expansions:
 *
 * 1) Evolving Envelope (`renderEvolvingLetter`): carries cumulative journey marks
 *    across worlds — star punch hole (from W2), circular chibi bite (from W6),
 *    cinnabar ink colophon (from W13), paper-fox paw cutout (from W15)!
 * 2) Hidden Origami Courier Dove (`renderOrigamiDove`): Creative Expansion #1 —
 *    a tiny stylized origami courier dove hidden in every world that adapts to
 *    that world's art style and secretly guides the pelican!
 * 3) Unified Envelope-Fold Downbeat Transition (`renderFoldTransition`):
 *    a crisp diagonal postal-envelope fold wipe with airmail border trim and
 *    wax-seal pulse centered strictly on every musical downbeat.
 */

import { f, clamp, easeInOutCubic, starPoints } from './math.js';

/**
 * Draw the letter/envelope with cumulative physical marks gained up to `worldNum`
 * (worldNum = 0 for Intro, 1..22 for worlds, 23 for Outro).
 */
export function renderEvolvingLetter({
  x = 0,
  y = 0,
  scale = 1,
  rot = 0,
  worldNum = 0,
  fill = '#FFFDF5',
  stroke = '#2C2A29',
  strokeWidth = 2.6,
  showRecipient = false,
  stampTint = '#D9483B',
  hasStarHole = worldNum > 2,
  hasChibiBite = worldNum > 6,
  hasInkNote = worldNum > 13,
  hasFoxPaw = worldNum > 15,
} = {}) {
  // Base envelope 104x68 centered at (0,0)
  // If Chibi bite occurred, carve a cute circular bite out of top-right corner!
  const bodyPath = hasChibiBite
    ? 'M-52,-34 L34,-34 A14,14 0 0,0 52,-16 L52,34 L-52,34 Z'
    : 'M-52,-34 L52,-34 L52,34 L-52,34 Z';

  return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(rot)}) scale(${f(scale)})">
    <path d="${bodyPath}" fill="${fill}" stroke="${stroke}" stroke-width="${strokeWidth}" stroke-linejoin="round"/>
    <path d="M-50,-32 L0,4 L48,-32" fill="none" stroke="${stroke}" stroke-width="${strokeWidth * 0.78}" stroke-linejoin="round" opacity="0.65"/>
    <!-- Postage stamp top-right -->
    ${
      hasChibiBite
        ? `<rect x="14" y="-26" width="16" height="20" fill="${stampTint}" opacity="0.85" stroke="${stroke}" stroke-width="1.2"/>`
        : `<rect x="27" y="-26" width="18" height="22" fill="${stampTint}" opacity="0.88" stroke="${stroke}" stroke-width="1.2"/>`
    }
    <!-- Folded corner hiding the recipient name -->
    ${
      showRecipient
        ? `<text x="-12" y="21" text-anchor="middle" fill="${stroke}" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="22">你</text>`
        : `<line x1="-38" y1="14" x2="-12" y2="14" stroke="${stroke}" stroke-width="2" opacity="0.55"/>
           <line x1="-38" y1="22" x2="-18" y2="22" stroke="${stroke}" stroke-width="1.6" opacity="0.4"/>
           <polygon points="-24,6 10,6 10,28 -10,28" fill="#EFE4CE" stroke="${stroke}" stroke-width="1.5"/>
           <polygon points="-24,6 -10,28 -24,28" fill="#DFD1B4" stroke="${stroke}" stroke-width="1.2"/>`
    }
    <!-- Cumulative W2 Star Punch Hole -->
    ${
      hasStarHole
        ? `<polygon points="${starPoints(-37, -18, 9, 4, 5)}" fill="#182038" stroke="#F4C96B" stroke-width="1.3"/>`
        : ''
    }
    <!-- Cumulative W13 Ink Brush Colophon -->
    ${
      hasInkNote
        ? `<g opacity="0.72">
             <line x1="34" y1="2" x2="34" y2="24" stroke="#222" stroke-width="2" stroke-dasharray="4 2"/>
             <rect x="29" y="22" width="8" height="8" fill="#B82A24"/>
           </g>`
        : ''
    }
    <!-- Cumulative W15 Paper-Fox Paw Cutout -->
    ${
      hasFoxPaw
        ? `<g transform="translate(15,18) scale(0.55)" fill="#D94336" opacity="0.78">
             <ellipse cx="0" cy="4" rx="8" ry="6"/>
             <circle cx="-8" cy="-5" r="3"/>
             <circle cx="-2" cy="-8" r="3"/>
             <circle cx="4" cy="-8" r="3"/>
             <circle cx="9" cy="-4" r="2.8"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * Creative Expansion #1: Hidden Origami Courier Dove
 * Adapts palette & line style to each world, gently flapping along the beat.
 */
export function renderOrigamiDove({
  x = 0,
  y = 0,
  scale = 1,
  beat = 0,
  fill = '#FFFDF5',
  accent = '#D9483B',
  stroke = '#222',
  flipX = false,
  pixel = false,
  wireframe = false,
} = {}) {
  const flap = Math.sin(beat * Math.PI * 2) * 14;
  const bob = Math.cos(beat * Math.PI * 2) * 4;
  const sx = flipX ? -scale : scale;
  if (pixel) {
    return `<g transform="translate(${f(x)},${f(y + bob)}) scale(${f(sx)},${f(scale)})" shape-rendering="crispEdges">
      <rect x="-12" y="-4" width="20" height="8" fill="${fill}"/>
      <rect x="8" y="-8" width="8" height="8" fill="${fill}"/>
      <rect x="16" y="-4" width="6" height="4" fill="${accent}"/>
      <rect x="-6" y="${flap > 0 ? -16 : -10}" width="12" height="8" fill="${fill}"/>
      <rect x="-18" y="-8" width="8" height="6" fill="${accent}"/>
    </g>`;
  }
  return `<g transform="translate(${f(x)},${f(y + bob)}) scale(${f(sx)},${f(scale)})">
    <polygon points="-24,2 4,-6 22,0 0,10" fill="${wireframe ? 'none' : fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round"/>
    <polygon points="-4,-3 -14,${f(-22 + flap * 0.55)} 10,-6" fill="${wireframe ? 'none' : fill}" stroke="${stroke}" stroke-width="1.8" stroke-linejoin="round"/>
    <polygon points="0,1 -6,${f(-17 - flap * 0.45)} 13,-2" fill="${wireframe ? 'none' : accent}" fill-opacity="0.85" stroke="${stroke}" stroke-width="1.6" stroke-linejoin="round"/>
    <polygon points="18,-2 28,0 18,4" fill="${accent}" stroke="${stroke}" stroke-width="1.4"/>
    <circle cx="14" cy="-1" r="1.6" fill="${stroke}"/>
  </g>`;
}

/**
 * Unified Diagonal Postal-Envelope Fold Transition
 *
 * `progress` goes 0 -> 1 over 0.44s centered at exact downbeat (progress = 0.5).
 * Returns { clipPathDef, creaseOverlay } so `toScene` is cleanly revealed via a
 * sweeping diagonal envelope-flap cut with crisp folded paper flap & airmail trim!
 */
export function buildFoldTransition(progress, fromAccent = '#D9483B', toAccent = '#F4C96B') {
  const e = easeInOutCubic(clamp(progress));
  // Diagonal fold line sweeps from right-top (x=2450) to left-bottom (x=-530)
  // At e=0.5 (exact downbeat), line passes squarely through viewport center (960, 540).
  const slant = 380;
  const cx = 2320 - e * 2720; // e=0 -> 2320 (off right), e=0.5 -> 960 (center), e=1 -> -400 (off left)
  const xTop = cx + slant;
  const xBot = cx - slant;

  // Clip polygon revealing incoming world on the right side of the sweeping crease
  const clipPoly = `${f(xTop)},0 1980,0 1980,1080 ${f(xBot)},1080`;

  // Folded paper flap edge riding along the diagonal seam (widest right on the downbeat!)
  const bell = Math.sin(e * Math.PI); // 0 -> 1 -> 0
  const flapW = 16 + bell * 68;
  const shadowPoly = `${f(xTop - 26)},0 ${f(xTop + 8)},0 ${f(xBot + 8)},1080 ${f(xBot - 26)},1080`;
  const flapPoly = `${f(xTop)},0 ${f(xTop + flapW)},0 ${f(xBot + flapW)},1080 ${f(xBot)},1080`;
  const trimPoly = `${f(xTop + flapW - 10)},0 ${f(xTop + flapW)},0 ${f(xBot + flapW)},1080 ${f(xBot + flapW - 10)},1080`;

  // Postal seal flash pulsing right on the center downbeat
  const sealScale = 0.55 + bell * 0.65;
  const sealOpacity = clamp(bell * 1.15);

  const clipPathDef = `<clipPath id="clip-fold-wipe"><polygon points="${clipPoly}"/></clipPath>`;
  const creaseOverlay = `
    <g pointer-events="none">
      <polygon points="${shadowPoly}" fill="#090A10" opacity="${f(0.32 * bell)}"/>
      <polygon points="${flapPoly}" fill="#FAF5E8" stroke="#221E1A" stroke-width="2.5"/>
      <polygon points="${trimPoly}" fill="url(#pat-airmail)" opacity="0.92"/>
      <line x1="${f(xTop)}" y1="0" x2="${f(xBot)}" y2="1080" stroke="${fromAccent}" stroke-width="4" opacity="${f(0.85 * bell)}"/>
      <g transform="translate(${f(cx + flapW * 0.5)},540) rotate(${f(-25 + e * 50)}) scale(${f(sealScale)})" opacity="${f(sealOpacity)}">
        <circle cx="0" cy="0" r="34" fill="${toAccent}" stroke="#FAF5E8" stroke-width="3.5"/>
        <circle cx="0" cy="0" r="24" fill="none" stroke="#FAF5E8" stroke-width="1.8" stroke-dasharray="5 3"/>
        <polygon points="${starPoints(0, 0, 14, 6, 5)}" fill="#FAF5E8"/>
      </g>
    </g>
  `;
  return { clipPathDef, creaseOverlay };
}

/**
 * Reusable Styled Title Card Helper (1920x1080 readable typography, tailored per medium)
 */
export function renderTitleCard(world, u, style = 'banner') {
  // Smooth entrance [0.15..0.55], hold, subtle exit [5.3..5.75]
  const inA = clamp((u - 0.12) / 0.38);
  const outA = clamp((5.85 - u) / 0.35);
  const alpha = Math.min(inA, outA);
  if (alpha <= 0.01) return '';

  const numStr = String(world.num).padStart(2, '0');
  const zh = world.nameZh;
  const en = world.nameEn.toUpperCase();

  switch (style) {
    case 'collage':
      return `<g transform="translate(76,56) rotate(-4)" opacity="${f(alpha)}">
        <polygon points="-14,-8 470,-18 456,82 -22,90" fill="#0D0D0F"/>
        <polygon points="0,0 456,-8 444,72 -8,78" fill="#D91E2A"/>
        <rect x="8" y="8" width="58" height="58" fill="#0D0D0F"/>
        <text x="37" y="49" text-anchor="middle" fill="#F5F2EB" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="32">${numStr}</text>
        <text x="84" y="42" fill="#F5F2EB" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="34">${zh}</text>
        <text x="84" y="67" fill="#0D0D0F" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="16" letter-spacing="2">${en}</text>
      </g>`;

    case 'starplate':
      return `<g transform="translate(72,48)" opacity="${f(alpha)}">
        <path d="M0,14 L14,0 L470,0 L484,14 L484,74 L470,88 L14,88 L0,74 Z" fill="rgba(8,14,34,0.84)" stroke="#F4C96B" stroke-width="2.2"/>
        <path d="M12,18 L20,10 L464,10 L472,18 L472,70 L464,78 L20,78 L12,70 Z" fill="none" stroke="#F4C96B" stroke-width="0.9" opacity="0.65"/>
        <text x="32" y="54" fill="#F4C96B" font-family="'DejaVu Serif',serif" font-weight="700" font-size="30">${numStr}</text>
        <line x1="82" y1="18" x2="82" y2="70" stroke="#F4C96B" stroke-width="1.2" opacity="0.6"/>
        <text x="100" y="44" fill="#FFF8E2" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="30">${zh}</text>
        <text x="100" y="68" fill="#90D5FF" font-family="'DejaVu Sans Mono',monospace" font-size="14" letter-spacing="2.4">${en}</text>
      </g>`;

    case 'fantasy':
      return `<g transform="translate(650,36)" opacity="${f(alpha)}">
        <path d="M0,40 L28,6 L592,6 L620,40 L592,74 L28,74 Z" fill="rgba(26,42,72,0.86)" stroke="url(#g-gold)" stroke-width="3.2"/>
        <text x="310" y="39" text-anchor="middle" fill="#FFF8DD" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="30">${numStr} · ${zh}</text>
        <text x="310" y="63" text-anchor="middle" fill="#F4D37C" font-family="'DejaVu Serif',serif" font-size="15" letter-spacing="3">${en}</text>
      </g>`;

    case 'campus':
      return `<g transform="translate(64,44)" opacity="${f(alpha)}" filter="url(#f-card-shadow)">
        <rect x="0" y="0" width="465" height="84" rx="22" fill="rgba(255,255,255,0.9)" stroke="#2AA8FF" stroke-width="2.5"/>
        <rect x="14" y="14" width="56" height="56" rx="14" fill="#2AA8FF"/>
        <text x="42" y="52" text-anchor="middle" fill="#FFFFFF" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="26">${numStr}</text>
        <text x="88" y="43" fill="#173859" font-family="'Noto Sans CJK SC',sans-serif" font-weight="800" font-size="30">${zh}</text>
        <text x="88" y="68" fill="#2AA8FF" font-family="'DejaVu Sans',sans-serif" font-weight="700" font-size="14" letter-spacing="2">${en}</text>
      </g>`;

    case 'galgame':
      return `<g transform="translate(56,42)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="440" height="76" rx="38" fill="rgba(255,244,248,0.88)" stroke="#FF85A6" stroke-width="2.5"/>
        <circle cx="40" cy="38" r="24" fill="#FF85A6"/>
        <text x="40" y="46" text-anchor="middle" fill="#FFFFFF" font-family="'DejaVu Sans',sans-serif" font-weight="800" font-size="22">${numStr}</text>
        <text x="78" y="38" fill="#5E2942" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="28">${zh}</text>
        <text x="78" y="61" fill="#D4577C" font-family="'DejaVu Sans',sans-serif" font-size="13.5" letter-spacing="2.2">${en}</text>
      </g>`;

    case 'chibi':
      return `<g transform="translate(64,40)" opacity="${f(alpha)}">
        <rect x="0" y="6" width="380" height="78" rx="39" fill="#4D3546"/>
        <rect x="0" y="0" width="380" height="78" rx="39" fill="#FFFDF4" stroke="#4D3546" stroke-width="4"/>
        <circle cx="42" cy="39" r="25" fill="#FF9EBB" stroke="#4D3546" stroke-width="3"/>
        <text x="42" y="48" text-anchor="middle" fill="#FFF" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="23">${numStr}</text>
        <text x="82" y="38" fill="#4D3546" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="29">${zh}</text>
        <text x="82" y="62" fill="#E86E98" font-family="'DejaVu Sans',sans-serif" font-weight="800" font-size="14" letter-spacing="2">${en}</text>
      </g>`;

    case 'idol':
      return `<g transform="translate(56,36)" opacity="${f(alpha)}">
        <polygon points="0,0 450,0 426,78 -12,78" fill="rgba(26,10,54,0.88)" stroke="#FF3EB5" stroke-width="3"/>
        <polygon points="8,8 70,8 58,70 -2,70" fill="#FFE94D"/>
        <text x="34" y="50" text-anchor="middle" fill="#1A0A36" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="28">${numStr}</text>
        <text x="86" y="40" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="29">${zh}</text>
        <text x="86" y="64" fill="#00F0FF" font-family="'DejaVu Sans',sans-serif" font-weight="800" font-size="14" letter-spacing="2">${en}</text>
      </g>`;

    case 'rubberhose':
      return `<g transform="translate(274,32)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="520" height="82" rx="4" fill="#161513" stroke="#ECE6D8" stroke-width="3.2"/>
        <rect x="7" y="7" width="506" height="68" fill="none" stroke="#ECE6D8" stroke-width="1.2"/>
        <text x="24" y="40" fill="#ECE6D8" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="25">${numStr} · ${zh}</text>
        <text x="24" y="64" fill="#CFC8B8" font-family="'DejaVu Serif',serif" font-size="14" letter-spacing="2.2">${en}</text>
      </g>`;

    case 'anime':
      // Minimalist cinematic typography resting in top letterbox bar
      return `<g transform="translate(88,24)" opacity="${f(alpha)}">
        <text x="0" y="34" fill="#FFFFFF" font-family="'Noto Serif CJK SC',serif" font-weight="600" font-size="28" letter-spacing="4">${numStr}　${zh}</text>
        <text x="420" y="33" fill="rgba(255,230,184,0.85)" font-family="'DejaVu Sans',sans-serif" font-size="15" letter-spacing="4">${en}</text>
      </g>`;

    case 'occult':
      return `<g transform="translate(76,34)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="530" height="82" fill="#EFE4CC" stroke="#261E19" stroke-width="3.5"/>
        <line x1="8" y1="8" x2="522" y2="8" stroke="#261E19" stroke-width="1.4"/>
        <line x1="8" y1="74" x2="522" y2="74" stroke="#261E19" stroke-width="1.4"/>
        <text x="26" y="46" fill="#261E19" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="29">${numStr} · ${zh}</text>
        <text x="26" y="67" fill="#7B2D26" font-family="'DejaVu Serif',serif" font-weight="700" font-size="14" letter-spacing="3">${en}</text>
      </g>`;

    case 'industrial':
      return `<g transform="translate(56,42)" opacity="${f(alpha)}">
        <polygon points="0,0 448,0 472,24 472,82 0,82" fill="rgba(20,23,27,0.9)" stroke="#F5C700" stroke-width="2.5"/>
        <rect x="0" y="0" width="68" height="82" fill="#F5C700"/>
        <text x="34" y="52" text-anchor="middle" fill="#14171B" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="30">${numStr}</text>
        <text x="86" y="42" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="800" font-size="29">${zh}</text>
        <text x="86" y="68" fill="#F5C700" font-family="'DejaVu Sans Mono',monospace" font-size="14" letter-spacing="2.2">${en} // CAM-11</text>
      </g>`;

    case 'blueprint':
      return `<g transform="translate(1310,910)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="540" height="112" fill="#0B336B" stroke="#FFFFFF" stroke-width="2.5"/>
        <line x1="0" y1="42" x2="540" y2="42" stroke="#FFFFFF" stroke-width="1.4"/>
        <line x1="100" y1="0" x2="100" y2="112" stroke="#FFFFFF" stroke-width="1.4"/>
        <text x="50" y="30" text-anchor="middle" fill="#8CD4FF" font-family="'DejaVu Sans Mono',monospace" font-size="15">DWG NO.</text>
        <text x="50" y="88" text-anchor="middle" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="34">${numStr}</text>
        <text x="122" y="30" fill="#8CD4FF" font-family="'DejaVu Sans Mono',monospace" font-size="15" letter-spacing="2">${en}</text>
        <text x="122" y="87" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="800" font-size="34">${zh}</text>
      </g>`;

    case 'ink':
      // Traditional vertical scroll title slip (题签)
      return `<g transform="translate(1690,64)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="94" height="390" fill="#F6EFE0" stroke="#362F28" stroke-width="2.5"/>
        <rect x="7" y="7" width="80" height="376" fill="none" stroke="#8C7E6A" stroke-width="1"/>
        <text x="47" y="42" text-anchor="middle" fill="#B82A24" font-family="'DejaVu Serif',serif" font-weight="700" font-size="18">${numStr}</text>
        <text x="47" y="102" text-anchor="middle" fill="#1E1D1B" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="36">水</text>
        <text x="47" y="150" text-anchor="middle" fill="#1E1D1B" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="36">墨</text>
        <text x="47" y="198" text-anchor="middle" fill="#1E1D1B" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="36">国</text>
        <text x="47" y="246" text-anchor="middle" fill="#1E1D1B" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="36">风</text>
        <text x="47" y="305" text-anchor="middle" fill="#5A5349" font-family="'DejaVu Serif',serif" font-size="11.5" letter-spacing="0.8">CHINESE</text>
        <text x="47" y="323" text-anchor="middle" fill="#5A5349" font-family="'DejaVu Serif',serif" font-size="11.5" letter-spacing="0.8">INK</text>
        <rect x="33" y="340" width="28" height="28" fill="#B82A24"/>
        <text x="47" y="360" text-anchor="middle" fill="#F6EFE0" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="16">墨</text>
      </g>`;

    case 'ukiyoe':
      return `<g transform="translate(88,68)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="112" height="312" fill="#EFE4CA" stroke="#1B4571" stroke-width="4"/>
        <rect x="8" y="8" width="96" height="296" fill="none" stroke="#C84630" stroke-width="2"/>
        <rect x="14" y="14" width="84" height="44" fill="#C84630"/>
        <text x="56" y="45" text-anchor="middle" fill="#EFE4CA" font-family="'DejaVu Serif',serif" font-weight="900" font-size="24">${numStr}</text>
        <text x="56" y="114" text-anchor="middle" fill="#142947" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="38">浮</text>
        <text x="56" y="164" text-anchor="middle" fill="#142947" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="38">世</text>
        <text x="56" y="214" text-anchor="middle" fill="#142947" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="38">绘</text>
        <text x="56" y="264" text-anchor="middle" fill="#C84630" font-family="'DejaVu Serif',serif" font-weight="700" font-size="15" letter-spacing="1.5">UKIYO-E</text>
      </g>`;

    case 'papercut':
      return `<g transform="translate(76,52)" opacity="${f(alpha)}" filter="url(#f-paper-shadow)">
        <rect x="0" y="0" width="400" height="84" rx="10" fill="#FFF7EB" stroke="#D94336" stroke-width="3.5"/>
        <circle cx="42" cy="42" r="24" fill="#D94336"/>
        <text x="42" y="51" text-anchor="middle" fill="#FFF7EB" font-family="'DejaVu Serif',serif" font-weight="900" font-size="24">${numStr}</text>
        <text x="82" y="41" fill="#3B233D" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="30">${zh}</text>
        <text x="82" y="66" fill="#D94336" font-family="'DejaVu Serif',serif" font-weight="700" font-size="14" letter-spacing="2.4">${en}</text>
      </g>`;

    case 'impressionism':
      return `<g transform="translate(68,48)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="388" height="84" rx="4" fill="#2A241E" stroke="url(#g-gold)" stroke-width="4"/>
        <text x="26" y="41" fill="#F8EBBE" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="30">${numStr} · ${zh}</text>
        <text x="26" y="67" fill="#D9C182" font-family="'DejaVu Serif',serif" font-style="italic" font-size="16" letter-spacing="2.5">${world.nameEn}</text>
      </g>`;

    case 'popart':
      return `<g transform="translate(46,34) rotate(-2)" opacity="${f(alpha)}">
        <rect x="8" y="8" width="406" height="78" fill="#0D0D0F"/>
        <rect x="0" y="0" width="406" height="78" fill="#FFE100" stroke="#0D0D0F" stroke-width="4.5"/>
        <rect x="10" y="10" width="58" height="58" fill="#F22929" stroke="#0D0D0F" stroke-width="3"/>
        <text x="39" y="50" text-anchor="middle" fill="#FFE100" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="28">${numStr}</text>
        <text x="84" y="42" fill="#0D0D0F" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="32">${zh}</text>
        <text x="84" y="66" fill="#0066CC" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="16" letter-spacing="3">${en}</text>
      </g>`;

    case 'graffiti':
      return `<g transform="translate(64,46) rotate(-3)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="420" height="84" rx="10" fill="rgba(22,18,24,0.88)" stroke="#A6FF00" stroke-width="3.5"/>
        <text x="26" y="46" fill="#A6FF00" stroke="#111" stroke-width="2" paint-order="stroke" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="34">${numStr} ${zh}</text>
        <text x="28" y="71" fill="#FF2A85" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="16" letter-spacing="3.5">${en}</text>
      </g>`;

    case 'pixel':
      return `<g transform="translate(64,106)" opacity="${f(alpha)}" shape-rendering="crispEdges">
        <rect x="0" y="0" width="416" height="72" fill="#111626"/>
        <rect x="4" y="4" width="408" height="64" fill="#1F3678"/>
        <rect x="4" y="4" width="408" height="4" fill="#F8D830"/>
        <rect x="4" y="64" width="408" height="4" fill="#F8D830"/>
        <text x="24" y="38" fill="#F8D830" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="26">${numStr} ${zh}</text>
        <text x="24" y="58" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="14" letter-spacing="2">${en}</text>
      </g>`;

    case 'cyberpunk':
      return `<g transform="translate(64,44)" opacity="${f(alpha)}">
        <polygon points="0,0 426,0 448,22 448,84 22,84 0,62" fill="rgba(7,10,28,0.86)" stroke="#00F5FF" stroke-width="2.5"/>
        <line x1="20" y1="68" x2="430" y2="68" stroke="#FF1E8E" stroke-width="2"/>
        <text x="24" y="44" fill="#00F5FF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="32" filter="url(#f-glow)">${numStr} // ${zh}</text>
        <text x="24" y="62" fill="#FF1E8E" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="13.5" letter-spacing="3">${en}</text>
      </g>`;

    case 'vaporwave':
      return `<g transform="translate(64,34)" opacity="${f(alpha)}">
        <rect x="0" y="0" width="460" height="78" fill="#C0C0C0" stroke="#FFFFFF" stroke-width="2.5"/>
        <polyline points="0,78 460,78 460,0" fill="none" stroke="#404040" stroke-width="2.5"/>
        <rect x="5" y="5" width="450" height="24" fill="#000080"/>
        <text x="14" y="22" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-size="13.5" font-weight="700">WORLD_${numStr}.EXE — ${en}</text>
        <text x="18" y="62" fill="#1A1136" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="28">${zh}</text>
      </g>`;

    case 'glitch':
    default:
      return `<g transform="translate(64,46)" opacity="${f(alpha)}">
        <rect x="-4" y="-2" width="456" height="82" fill="none" stroke="#FF0055" stroke-width="2.5" opacity="0.8"/>
        <rect x="4" y="2" width="456" height="82" fill="none" stroke="#00FFFF" stroke-width="2.5" opacity="0.8"/>
        <rect x="0" y="0" width="456" height="82" fill="rgba(10,12,18,0.9)" stroke="#FFFFFF" stroke-width="2"/>
        <text x="22" y="43" fill="#00FF9C" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="31">${numStr} // ${zh}</text>
        <text x="22" y="68" fill="#FF3B7F" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="14" letter-spacing="3">${en} :: ERR_077</text>
      </g>`;
  }
}
