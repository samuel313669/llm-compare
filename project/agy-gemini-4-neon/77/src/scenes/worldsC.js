/**
 * Worlds 12 – 17:
 *  W12: 蓝图工程绘图 (Blueprint) — 3-view CAD projections, live dimension lines, giant compass & T-square, BOM「材料：不详 ?」!
 *  W13: 水墨国风 (Chinese Ink Painting) — Vertical silk-mounted hanging scroll panning down, pavilion scholar paints a pelican painting!
 *  W14: 浮世绘 (Ukiyo-e) — Right-to-left Tōkaidō woodblock race with Hikyaku courier under frozen Great Wave claws!
 *  W15: 剪纸艺术 (Paper Cut) — 6-layer shadow-box forest, paper fox steals letter, wind flips pelican to blank paper backside!
 *  W16: 印象派 (Impressionism) — Easel zoom-in to Monet water-lily garden, pelican dabs letter onto painter's canvas, lagging reflection!
 *  W17: 波普艺术 (Pop Art) — Multi-panel comic page (bell close-up + 「叮！」 burst) -> 2x2 Warhol silkscreen tossing letter & backwards rider!
 */

import {
  f,
  clamp,
  lerp,
  smoothstep,
  easeOutBack,
  easeOutCubic,
  easeInOutCubic,
  evalRideProfile,
  starPoints,
  hash1,
} from '../core/math.js';
import { renderStamp } from '../core/stamps.js';
import { renderEvolvingLetter, renderOrigamiDove, renderTitleCard } from '../core/motifs.js';
import {
  drawW12BlueprintPelican,
  drawW13InkPelican,
  drawW14UkiyoePelican,
  drawW15PaperCutPelican,
  drawW16ImpressionismPelican,
  drawW17PopArtPelican,
} from './pelicans.js';

// ============================================================================
// WORLD 12: 蓝图工程绘图 (Blueprint)
// ============================================================================
export function renderW12Blueprint(ctx, world) {
  const { u, localBeat } = ctx;
  const ride = evalRideProfile(u, [
    [0, 0.0],
    [1.15, 0.0], // Holds crisp orthographic 3-view pose in Bar 1 before riding along dimension line!
    [1.45, 1.05],
    [2.5, 1.05],
    [2.75, 0.35], // Slows while giant compass & T-square measure it!
    [4.15, 0.35],
    [4.45, 1.35],
    [6.0, 1.45],
  ]);
  const wheelR = 38 * 1.15;
  const dist = ride.distance(wheelR, 1.15);
  const pelX = 520 + dist;
  const pelY = 670;

  // Draftsman's Compass & T-Square reach into blueprint [1.85 .. 4.35]
  const toolIn = smoothstep(1.85, 2.4, u) * (1 - smoothstep(4.2, 4.75, u));
  const bomRows = [
    ['01', '车架 FRAME', '1', '合金钢', 1.6],
    ['02', '链条 CHAIN', '1', '碳钢', 2.05],
    ['03', '车铃 BELL', '1', '黄铜', 2.5],
    ['04', '信件 LETTER', '1', '纤维纸', 2.95],
    ['05', '鹈鹕 PELICAN', '1', '材料：不详', 3.4],
  ];
  const qMarkPop = smoothstep(3.85, 4.2, u);
  const stampPop = smoothstep(4.4, 4.8, u);

  return `
    <!-- Classic Prussian-Blue Engineering Blueprint Sheet -->
    <rect width="1920" height="1080" fill="#0B3670"/>
    <rect width="1920" height="1080" fill="url(#pat-blueprint)"/>

    <!-- Technical Drawing Double Border & Alphanumeric Margin Indices -->
    <rect x="34" y="34" width="1852" height="1012" fill="none" stroke="#FFFFFF" stroke-width="3"/>
    <rect x="48" y="48" width="1824" height="984" fill="none" stroke="#8CD4FF" stroke-width="1.2"/>
    <g fill="#8CD4FF" font-family="'DejaVu Sans Mono',monospace" font-size="14" text-anchor="middle">
      <text x="320" y="44">A</text><text x="640" y="44">B</text><text x="960" y="44">C</text>
      <text x="1280" y="44">D</text><text x="1600" y="44">E</text>
      <text x="41" y="280">1</text><text x="41" y="540">2</text><text x="41" y="800">3</text>
    </g>

    <!-- Orthographic TOP VIEW & FRONT VIEW Blueprint Projections (Top-Left Quadrant!) -->
    <g transform="translate(115,96)" stroke="#FFFFFF" fill="none" opacity="${f(1 - smoothstep(4.8, 5.6, u) * 0.4)}">
      <rect x="0" y="0" width="520" height="260" stroke="#8CD4FF" stroke-width="1.4" stroke-dasharray="8 5"/>
      <text x="16" y="26" fill="#8CD4FF" stroke="none" font-family="'DejaVu Sans Mono',monospace" font-size="15">TOP VIEW (俯视图) // SCALE 1:10</text>
      <!-- Top-down bicycle + pelican wing span schematic -->
      <line x1="60" y1="145" x2="455" y2="145" stroke="#8CD4FF" stroke-width="1" stroke-dasharray="12 4 3 4"/>
      <rect x="92" y="136" width="90" height="18" rx="8" stroke-width="2.2"/>
      <rect x="328" y="136" width="90" height="18" rx="8" stroke-width="2.2"/>
      <line x1="365" y1="78" x2="365" y2="212" stroke-width="3"/>
      <ellipse cx="242" cy="145" rx="76" ry="38" stroke-width="2.2"/>
      <polygon points="315,134 432,145 315,156" stroke-width="2"/>
    </g>

    <g transform="translate(680,96)" stroke="#FFFFFF" fill="none">
      <rect x="0" y="0" width="350" height="260" stroke="#8CD4FF" stroke-width="1.4" stroke-dasharray="8 5"/>
      <text x="16" y="26" fill="#8CD4FF" stroke="none" font-family="'DejaVu Sans Mono',monospace" font-size="15">FRONT VIEW (正视图)</text>
      <line x1="175" y1="45" x2="175" y2="242" stroke="#8CD4FF" stroke-width="1" stroke-dasharray="10 4 3 4"/>
      <rect x="166" y="156" width="18" height="76" rx="8" stroke-width="2.2"/>
      <line x1="112" y1="138" x2="238" y2="138" stroke-width="3"/>
      <circle cx="175" cy="96" r="24" stroke-width="2.2"/>
      <polygon points="164,104 186,104 175,146" stroke-width="2"/>
      <ellipse cx="175" cy="134" rx="44" ry="26" stroke-width="1.6" stroke-dasharray="5 4"/>
    </g>

    <!-- Main Horizontal Dimension Baseline Track Along Which Pelican Rides! -->
    <g stroke="#8CD4FF" stroke-width="2">
      <line x1="88" y1="722" x2="1245" y2="722"/>
      <line x1="88" y1="704" x2="88" y2="740"/>
      <line x1="1245" y1="704" x2="1245" y2="740"/>
      <!-- Live updating horizontal travel distance readout! -->
      <line x1="88" y1="818" x2="${f(Math.min(1245, pelX))}" y2="818" stroke="#FFFFFF" stroke-width="2"/>
      <text x="${f(88 + Math.min(1157, pelX - 88) * 0.5)}" y="808" text-anchor="middle" fill="#FFFFFF" stroke="none" font-family="'DejaVu Sans Mono',monospace" font-size="16">
        X = ${Math.round(pelX - 88)}.0 mm
      </text>
    </g>

    <!-- Pelican Riding Directly Along the Blueprint Dimension Line! -->
    ${drawW12BlueprintPelican({
      x: pelX,
      y: pelY,
      scale: 1.15,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.15),
      showDims: true,
      showLetter: true,
    })}

    <!-- Giant Draftsman's Brass Compass & T-Square Reaching Into the Blueprint! -->
    ${
      toolIn > 0.01
        ? `<g opacity="${f(toolIn)}">
             <!-- Drafting T-Square sliding from left margin -->
             <g transform="translate(${f(lerp(-380, 120, easeOutCubic(toolIn)))},754)">
               <rect x="0" y="-22" width="46" height="190" rx="4" fill="#D8A763" stroke="#FFFFFF" stroke-width="2.5"/>
               <rect x="46" y="42" width="840" height="34" fill="rgba(216,167,99,0.28)" stroke="#F4D37C" stroke-width="2.2"/>
               ${Array.from({ length: 16 }, (_, k) => `<line x1="${80 + k * 48}" y1="42" x2="${80 + k * 48}" y2="58" stroke="#FFFFFF" stroke-width="1.5"/>`).join('')}
             </g>
             <!-- Giant Brass Engineering Compass Measuring Beak Span -->
             <g transform="translate(${f(pelX + 64)},${f(lerp(-180, pelY - 210, easeOutCubic(toolIn)))}) rotate(${f(Math.sin(u * 4) * 6)})">
               <circle cx="0" cy="-125" r="18" fill="#E5B952" stroke="#FFFFFF" stroke-width="2.5"/>
               <line x1="-6" y1="-110" x2="-48" y2="54" stroke="#E5B952" stroke-width="10" stroke-linecap="round"/>
               <line x1="6" y1="-110" x2="48" y2="54" stroke="#E5B952" stroke-width="10" stroke-linecap="round"/>
               <path d="M-32,-20 Q0,-4 32,-20" fill="none" stroke="#FFFFFF" stroke-width="2.5"/>
               <circle cx="-48" cy="54" r="4" fill="#FFFFFF"/><circle cx="48" cy="54" r="4" fill="#FFFFFF"/>
             </g>
           </g>`
        : ''
    }

    <!-- Right-Hand Bill of Materials (BOM 零件表) Typing Out Row by Row! -->
    <g transform="translate(1310,96)">
      <rect x="0" y="0" width="540" height="445" fill="rgba(8,36,78,0.88)" stroke="#FFFFFF" stroke-width="2.5"/>
      <rect x="0" y="0" width="540" height="46" fill="#1A549E" stroke="#FFFFFF" stroke-width="2"/>
      <text x="270" y="31" text-anchor="middle" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="22" letter-spacing="4">零件表 · BILL OF MATERIALS</text>
      <g fill="#8CD4FF" font-family="'DejaVu Sans Mono',monospace" font-size="14">
        <text x="20" y="76">NO.</text><text x="82" y="76">ITEM</text><text x="300" y="76">QTY</text><text x="368" y="76">MATERIAL</text>
      </g>
      <line x1="0" y1="88" x2="540" y2="88" stroke="#FFFFFF" stroke-width="1.5"/>
      ${bomRows
        .map(([no, item, qty, mat, tShow], idx) => {
          const op = smoothstep(tShow, tShow + 0.25, u);
          const ry = 132 + idx * 54;
          const isPel = idx === 4;
          return `<g opacity="${f(op)}">
            <text x="22" y="${ry}" fill="#8CD4FF" font-family="'DejaVu Sans Mono',monospace" font-size="19">${no}</text>
            <text x="82" y="${ry}" fill="${isPel ? '#FFE94D' : '#FFFFFF'}" font-family="'Noto Sans CJK SC',sans-serif" font-weight="${isPel ? 900 : 600}" font-size="21">${item}</text>
            <text x="308" y="${ry}" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-size="19">${qty}</text>
            <text x="368" y="${ry}" fill="${isPel ? '#FFE94D' : '#BCE4FF'}" font-family="'Noto Sans CJK SC',sans-serif" font-weight="${isPel ? 900 : 600}" font-size="20">${mat}</text>
            <line x1="16" y1="${ry + 16}" x2="524" y2="${ry + 16}" stroke="#8CD4FF" stroke-width="0.9" opacity="0.45"/>
          </g>`;
        })
        .join('')}
      <!-- Puzzled Hand-Drawn Draftsman Question Mark 「?」 Beneath 「材料：不详」! -->
      ${
        qMarkPop > 0.02
          ? `<g transform="translate(455,408) scale(${f(easeOutBack(qMarkPop, 1.7))})">
               <circle cx="0" cy="0" r="32" fill="none" stroke="#FFE94D" stroke-width="3" stroke-dasharray="6 4"/>
               <text x="0" y="16" text-anchor="middle" fill="#FFE94D" font-family="'DejaVu Serif',serif" font-weight="900" font-size="48">?</text>
             </g>`
          : ''
      }
    </g>

    <!-- Title-Block Approval Stamp in Bar 3 -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1580,785) scale(${f(easeOutBack(stampPop, 1.5))})">
             ${renderStamp(12, { x: 0, y: 0, scale: 1.55, rot: -6 })}
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Wireframe CAD Blueprint Edition) -->
    ${renderOrigamiDove({
      x: 1120 + u * 24,
      y: 235,
      scale: 0.9,
      beat: localBeat,
      fill: '#0B3670',
      accent: '#8CD4FF',
      stroke: '#FFFFFF',
      wireframe: true,
    })}

    ${renderTitleCard(world, u, 'blueprint')}
  `;
}

// ============================================================================
// WORLD 13: 水墨国风 (Chinese Ink Painting)
// ============================================================================
export function renderW13Ink(ctx, world) {
  const { u, localBeat } = ctx;
  // Vertical Hanging Scroll (山水立轴) mounted inside warm museum gallery silk border!
  // Camera smoothly tilts DOWN from distant mountain mist -> bamboo -> mountain footpath -> pavilion!
  const scrollPanY = lerp(340, -140, easeInOutCubic(clamp(u / 4.2)));

  const ride = evalRideProfile(u, [
    [0, 0.95],
    [1.85, 0.95],
    [2.15, 0.0], // Stops beside the cliffside pavilion where literati scholar is painting!
    [4.15, 0.0],
    [4.45, 1.05], // Resumes riding over the arched stone bridge!
    [6.0, 1.15],
  ]);
  const wheelR = 37 * 0.68;
  const dist = ride.distance(wheelR, 1.1);
  // Pelican is delicately small on the winding mountain footpath
  const pelX = 595 + dist * 0.85;
  const pelY = 825 - Math.sin(clamp((pelX - 595) / 560) * Math.PI) * 46;

  // Scholar inscribes colophon & stamps cinnabar seal [2.2 .. 3.4], then looks at his own painting [3.2 .. 5.2]!
  const brushWrite = smoothstep(2.15, 2.95, u);
  const sealStamp = smoothstep(2.95, 3.35, u);
  const revealScroll = smoothstep(3.3, 3.8, u) * (1 - smoothstep(5.35, 5.85, u));

  // Gentle drifting mountain mist clouds
  const mistDrift = u * 28;

  return `
    <!-- Warm Antique Silk Mounting Background Outside Vertical Hanging Scroll -->
    <rect width="1920" height="1080" fill="#CFC4AE"/>
    <rect width="1920" height="1080" fill="url(#pat-paper-fiber)"/>

    <!-- Hanging Scroll Silk Brocade Border & Dark Rosewood Rollers -->
    <rect x="425" y="0" width="1070" height="1080" fill="#DFD5C0" stroke="#9E9077" stroke-width="3"/>
    <rect x="470" y="0" width="980" height="1080" fill="url(#g-xuan)" stroke="#B0A289" stroke-width="2"/>

    <defs>
      <clipPath id="clip-w13-scroll">
        <rect x="470" y="0" width="980" height="1080"/>
      </clipPath>
    </defs>

    <!-- Inside the Vertical Xuan-Paper Landscape Scroll (Slow Vertical Camera Tilt-Down!) -->
    <g clip-path="url(#clip-w13-scroll)">
      <rect x="470" y="0" width="980" height="1080" fill="url(#pat-paper-fiber)"/>

      <g transform="translate(0,${f(scrollPanY)})">
        <!-- Pale Ink Distant Mountain Peaks (Top of Scroll) -->
        <path d="M450,240 Q620,-180 790,110 Q960,-230 1160,95 Q1310,-120 1480,210 L1480,480 L450,480 Z"
          fill="#8E9697" opacity="0.34" filter="url(#f-ink-bleed)"/>
        <path d="M450,360 Q680,10 890,260 Q1120,-30 1320,240 L1480,360 L1480,620 L450,620 Z"
          fill="#555C5E" opacity="0.48"/>

        <!-- Flowing Mid-Mountain Cloud Mist (留白 Liubai) -->
        <g fill="#F6EFE0" opacity="0.78">
          <ellipse cx="${f(760 + mistDrift)}" cy="385" rx="340" ry="62"/>
          <ellipse cx="${f(1180 - mistDrift * 0.7)}" cy="470" rx="310" ry="54"/>
        </g>

        <!-- Foreground Craggy Ink Cliff, Bamboo Grove & Arched Stone Bridge -->
        <path d="M450,760 Q680,680 860,775 Q1020,855 1240,760 L1480,720 L1480,1260 L450,1260 Z" fill="#2E3235" opacity="0.22"/>
        <!-- Graceful Bamboo Stalks & Ink Leaves (Left Cliff) -->
        <g stroke="#242729" stroke-linecap="round">
          <path d="M545,860 Q535,640 562,470" fill="none" stroke-width="6"/>
          <path d="M582,880 Q578,660 608,510" fill="none" stroke-width="4.5"/>
          <path d="M555,580 L510,565 M555,580 L520,545 M598,620 L645,602 M598,620 L638,635 M562,490 L520,475 M562,490 L608,472"
            stroke-width="4" opacity="0.88"/>
        </g>

        <!-- Mountain Stream & Arched Ink Stone Bridge -->
        <path d="M980,860 Q1110,770 1245,860" fill="none" stroke="#1E2022" stroke-width="14"/>
        <path d="M990,850 Q1110,766 1235,850" fill="none" stroke="#EFE5CE" stroke-width="6"/>
        <path d="M940,940 Q1090,910 1280,960 Q1380,985 1470,955" fill="none" stroke="#6E7C80" stroke-width="3" opacity="0.55"/>

        <!-- Octagonal Timber Mountain Pavilion & Literati Scholar Painting! -->
        <g transform="translate(970,695)">
          <!-- Swept Pagoda Eaves -->
          <path d="M-128,-54 Q0,-128 128,-54 Q62,-44 0,-48 Q-62,-44 -128,-54 Z" fill="#1F2124"/>
          <path d="M-98,-82 Q0,-148 98,-82 Z" fill="#2C2F33"/>
          <!-- Slender Pavilion Pillars -->
          <line x1="-88" y1="-48" x2="-88" y2="82" stroke="#242628" stroke-width="6"/>
          <line x1="88" y1="-48" x2="88" y2="82" stroke="#242628" stroke-width="6"/>
          <line x1="-98" y1="82" x2="98" y2="82" stroke="#242628" stroke-width="8"/>
          <!-- Stone Painting Desk & Unrolled Painting Scroll -->
          <rect x="-20" y="34" width="92" height="10" fill="#464A4D"/>
          <rect x="-12" y="28" width="76" height="6" fill="#FAF4E6" stroke="#242628" stroke-width="1.5"/>
          <!-- Robed Literati Scholar Holding Ink Brush -->
          <path d="M10,80 C12,32 22,8 42,6 C58,8 66,34 68,80 Z" fill="#2B3034"/>
          <circle cx="40" cy="-10" r="14" fill="#EFE4CC" stroke="#1E2022" stroke-width="2.2"/>
          <path d="M28,-22 L52,-22 L46,-36 L34,-36 Z" fill="#1E2022"/>
          <!-- Moving Brush Arm Inscribing Letter / Pointing at Scroll -->
          <line x1="26" y1="22" x2="${f(-18 - brushWrite * 24)}" y2="${f(18 + Math.sin(u * 12) * 5)}" stroke="#2B3034" stroke-width="7" stroke-linecap="round"/>
          <line x1="${f(-18 - brushWrite * 24)}" y1="${f(18 + Math.sin(u * 12) * 5)}" x2="${f(-34 - brushWrite * 24)}" y2="${f(30 + Math.sin(u * 12) * 5)}" stroke="#141516" stroke-width="3"/>
        </g>

        <!-- Winding Mountain Path + Delicately Small Ink Pelican! -->
        <path d="M460,860 Q680,790 880,820 Q1080,850 1470,795" fill="none" stroke="#8F8572" stroke-width="12" opacity="0.45"/>
        ${drawW13InkPelican({
          x: pelX,
          y: pelY,
          scale: 0.68,
          pedalRad: ride.pedalRad,
          wheelRad: ride.wheelRad(1.1),
          showLetter: true,
        })}

        <!-- Hidden Origami Dove (Sumi Ink Silhouette Edition) -->
        ${renderOrigamiDove({
          x: 780 + u * 35,
          y: 260,
          scale: 0.78,
          beat: localBeat,
          fill: '#F6EFE0',
          accent: '#B82A24',
          stroke: '#1E2022',
        })}
      </g>

      <!-- Recursive Meta-Inset: The Scholar's Own Painting ALREADY Depicts the Cycling Pelican! -->
      ${
        revealScroll > 0.02
          ? `<g transform="translate(960,260)" opacity="${f(revealScroll)}">
               <rect x="-270" y="-128" width="540" height="256" rx="6" fill="#F8F2E4" stroke="#362F28" stroke-width="4" filter="url(#f-card-shadow)"/>
               <rect x="-256" y="-114" width="512" height="228" fill="none" stroke="#8C7E6A" stroke-width="1.4"/>
               <!-- Mini recursive ink sketch of the cycling pelican already dried on his scroll! -->
               ${drawW13InkPelican({ x: -30, y: 46, scale: 0.82, pedalRad: 0.5, wheelRad: 0.5, showLetter: true })}
               <text x="196" y="-68" text-anchor="middle" fill="#242628" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="22">画</text>
               <text x="196" y="-38" text-anchor="middle" fill="#242628" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="22">中</text>
               <text x="196" y="-8" text-anchor="middle" fill="#242628" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="22">早</text>
               <text x="196" y="22" text-anchor="middle" fill="#242628" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="22">有</text>
               <text x="196" y="52" text-anchor="middle" fill="#B82A24" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="22">此</text>
               <text x="196" y="82" text-anchor="middle" fill="#B82A24" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="22">鸟</text>
             </g>`
          : ''
      }

      <!-- Cinnabar Red Carved Seal Stamped onto Letter -->
      ${
        sealStamp > 0.05
          ? `<g transform="translate(625,215) scale(${f(easeOutBack(sealStamp, 1.5))})">
               ${renderStamp(13, { x: 0, y: 0, scale: 1.45, rot: -4 })}
             </g>`
          : ''
      }
    </g>

    ${renderTitleCard(world, u, 'ink')}
  `;
}

// ============================================================================
// WORLD 14: 浮世绘 (Ukiyo-e)
// ============================================================================
export function renderW14Ukiyoe(ctx, world) {
  const { u, localBeat } = ctx;
  // RIGHT-TO-LEFT coastal Tōkaidō highway race!
  // Great Wave rises to apex and FREEZES for a breathtaking beat at u ∈ [2.5 .. 3.45]
  // while Pelican & Hikyaku courier dash right beneath its foaming claws!
  const ride = evalRideProfile(u, [
    [0, 1.25],
    [2.45, 1.25],
    [2.65, 0.35], // Breath-holding slow-mo right underneath the frozen Great Wave claws!
    [3.45, 0.35],
    [3.7, 1.45],
    [6.0, 1.5],
  ]);
  const wheelR = 37 * 1.02;
  const dist = ride.distance(wheelR, 1.15);
  // Traveling RIGHT -> LEFT!
  const pelX = 1690 - dist;
  const roadY = 825;

  // Rival Hikyaku (飞脚) traditional sprint courier with lacquered mail-box racing alongside!
  const runnerX = pelX + 165 - Math.sin(u * 2.2) * 58;
  const runStride = Math.sin(ride.pedalRad * 2) * 24;

  // Great Wave crest rise & dramatic freeze [2.5 .. 3.45]
  const waveLift = u < 2.5 ? smoothstep(0.4, 2.5, u) : u < 3.45 ? 1.0 : 1.0 - smoothstep(3.45, 5.2, u) * 0.25;
  const waveY = lerp(240, 0, waveLift);

  const stampPop = smoothstep(4.35, 4.75, u);

  return `
    <!-- Warm Cream Woodblock Deckle Paper Margin -->
    <rect width="1920" height="1080" fill="#E6D9BD"/>
    <rect x="44" y="34" width="1832" height="1012" fill="#EFE4CA" stroke="#142947" stroke-width="5"/>
    <rect x="44" y="34" width="1832" height="1012" fill="url(#pat-woodgrain)"/>

    <!-- Ukiyo-e Banded Ochre-to-Cream Sky & Distant Snow-Capped Mount Fuji! -->
    <rect x="48" y="38" width="1824" height="235" fill="#E3C896" opacity="0.65"/>
    <g transform="translate(990,610)">
      <path d="M-380,140 Q-160,40 -52,-195 L52,-195 Q160,40 380,140 Z" fill="#1B4571" stroke="#0E1C30" stroke-width="4"/>
      <!-- Snow-capped Fuji peak -->
      <path d="M-52,-195 L52,-195 L112,-76 L62,-112 L24,-66 L-18,-108 L-68,-70 L-108,-98 Z" fill="#FAF4E4" stroke="#0E1C30" stroke-width="3"/>
    </g>

    <!-- Drifting Woodblock Cherry Blossom Branches (Top-Right) -->
    <g stroke="#2C201C" stroke-width="6" fill="none">
      <path d="M1870,130 Q1620,180 1440,265"/>
      <path d="M1680,168 Q1580,245 1485,310"/>
    </g>
    <g fill="#F0AEB6" stroke="#8C3640" stroke-width="1.8">
      <circle cx="1510" cy="235" r="22"/><circle cx="1565" cy="205" r="26"/><circle cx="1630" cy="180" r="22"/>
      <circle cx="1465" cy="272" r="20"/><circle cx="1540" cy="285" r="24"/><circle cx="1740" cy="155" r="25"/>
    </g>

    <!-- Coastal Tōkaidō Post-Road Sandy Highway -->
    <path d="M48,735 Q960,700 1872,745 L1872,1042 L48,1042 Z" fill="#DEC89A" stroke="#0E1C30" stroke-width="4"/>
    <path d="M48,780 Q960,750 1872,790" fill="none" stroke="#B69966" stroke-width="4" stroke-dasharray="28 22"/>

    <!-- Rival Hikyaku (飞脚) Courier Sprinting Right-to-Left Holding Lacquered Letter-Box! -->
    <g transform="translate(${f(runnerX)},${roadY - 22})">
      <!-- Expressive running legs -->
      <path d="M-4,10 L${f(-26 - runStride)},56 L${f(-12 - runStride)},60 M8,10 L${f(28 + runStride)},54 L${f(44 + runStride)},50"
        fill="none" stroke="#142947" stroke-width="10" stroke-linecap="round"/>
      <!-- Indigo kimono & crimson sash -->
      <path d="M-24,14 L-16,-56 L22,-56 L30,14 Z" fill="#265B8E" stroke="#0E1C30" stroke-width="3.5"/>
      <rect x="-20" y="-18" width="44" height="12" fill="#C84630" stroke="#0E1C30" stroke-width="2"/>
      <!-- Head with headband -->
      <circle cx="2" cy="-76" r="18" fill="#F2DEC2" stroke="#0E1C30" stroke-width="3"/>
      <line x1="-16" y1="-84" x2="28" y2="-84" stroke="#EFE4CA" stroke-width="6"/>
      <!-- Pole over shoulder carrying lacquered red letter-box (文箱) -->
      <line x1="-54" y1="-52" x2="72" y2="-76" stroke="#5E3A1E" stroke-width="6"/>
      <rect x="46" y="-66" width="38" height="24" fill="#C84630" stroke="#0E1C30" stroke-width="3"/>
      <line x1="65" y1="-66" x2="65" y2="-42" stroke="#F4D37C" stroke-width="3"/>
    </g>

    <!-- Prussian-Blue Woodblock Pelican Racing Right-to-Left! -->
    ${drawW14UkiyoePelican({
      x: pelX,
      y: roadY,
      scale: 1.02,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.15),
      flipX: true,
      showLetter: true,
    })}

    <!-- IMMENSE HOKUSAI GREAT WAVE Arching Overhead with Foaming Claws Grazing Both Couriers! -->
    <g transform="translate(0,${f(waveY)})">
      <!-- Outer Prussian Blue Wave Arch -->
      <path d="M48,1042 L48,540 C180,290 540,180 860,260 C1080,315 1190,440 1235,540 C1085,485 950,490 835,555 C620,675 560,860 590,1042 Z"
        fill="#1B4571" stroke="#0E1C30" stroke-width="5"/>
      <!-- Deep Indigo Inner Curve -->
      <path d="M48,1042 L48,680 C210,450 530,340 835,415 C640,515 510,740 530,1042 Z"
        fill="#0F294A" stroke="#0E1C30" stroke-width="3"/>
      <!-- Iconic Foaming Wave "Claws" Grazing Just Millimeters Above Their Heads! -->
      <g fill="#FAF4E4" stroke="#0E1C30" stroke-width="3.5" stroke-linejoin="round">
        <path d="M845,255 C945,260 1055,310 1125,380 L1185,425 L1140,420 L1215,478 L1162,474 L1248,542 L1175,526 L1212,576 L1132,542 L1154,592 L1075,544 C1030,505 975,495 920,510 C980,445 940,365 845,255 Z"/>
        <!-- Foam spray dots suspended in mid-air during freeze! -->
        <circle cx="1272" cy="520" r="8"/><circle cx="1310" cy="555" r="6"/><circle cx="1255" cy="596" r="7"/>
        <circle cx="1190" cy="618" r="5"/><circle cx="1110" cy="605" r="6"/>
      </g>
    </g>

    <!-- Post-Station Cartouche Stamp & Artist Red Seal (落款) -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1745,595) scale(${f(easeOutBack(stampPop, 1.5))})">
             ${renderStamp(14, { x: 0, y: 0, scale: 1.45 })}
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Prussian Woodblock Edition) -->
    ${renderOrigamiDove({
      x: 1320 - u * 45,
      y: 235,
      scale: 0.85,
      beat: localBeat,
      fill: '#FAF4E4',
      accent: '#C84630',
      stroke: '#0E1C30',
      flipX: true,
    })}

    ${renderTitleCard(world, u, 'ukiyoe')}
  `;
}

// ============================================================================
// WORLD 15: 剪纸艺术 (Paper Cut)
// ============================================================================
export function renderW15PaperCut(ctx, world) {
  const { u, localBeat } = ctx;
  // Open Multi-Layered Shadow-Box Diorama with smooth horizontal parallax dolly!
  const dolly = (u - 3) * 32;

  const ride = evalRideProfile(u, [
    [0, 1.05],
    [2.1, 1.05],
    [2.35, 1.35], // Chases paper fox into deeper layer!
    [3.1, 0.2], // Gust of wind FLIPS thin paper pelican showing its BLANK backside!
    [3.85, 0.2],
    [4.15, 1.25],
    [6.0, 1.3],
  ]);
  const wheelR = 37 * 0.95;
  const dist = ride.distance(wheelR, 1.1);
  const pelX = 340 + dist;
  const pelY = 740;

  // Gust of wind flips thin paper pelican flat over (1 -> -1 BLANK BACKSIDE -> 1)! [2.95 .. 3.95]
  let flipScale = 1;
  if (u >= 2.95 && u < 3.95) {
    const fp = (u - 2.95) / 1.0;
    flipScale = Math.cos(fp * Math.PI * 2); // passes cleanly through 0 -> -1 (blank back!) -> 0 -> +1
  }

  // Crimson Paper Fox pokes out from behind mushroom [1.5..2.4], steals letter [2.1..3.9], amusedly hands it back with paw cutout [4.0..5.6]!
  const foxHasLetter = u >= 2.15 && u < 4.05;
  const foxX = u < 2.15 ? 1050 : u < 3.9 ? lerp(1050, 1340, smoothstep(2.15, 3.0, u)) : lerp(1340, 1180, smoothstep(3.9, 4.4, u));
  const foxY = u >= 2.15 && u < 3.9 ? 690 : 735;
  const hasFoxPaw = u >= 4.05;
  const stampPop = smoothstep(4.35, 4.75, u);

  return `
    <!-- Warm Glowing Backlight Deep Inside Paper-Cut Shadow Box -->
    <rect width="1920" height="1080" fill="url(#g-papercut-back)"/>

    <!-- LAYER 1 (Deepest): Paper Crescent Moon & Cutout Stars -->
    <g transform="translate(${f(-dolly * 0.15)},0)" filter="url(#f-paper-shadow)">
      <path d="M1440,145 A105,105 0 1,0 1560,295 A82,82 0 1,1 1440,145 Z" fill="#FFF8E2"/>
      <polygon points="${starPoints(1180, 195, 22, 8, 5)}" fill="#FFF8E2"/>
      <polygon points="${starPoints(1640, 260, 18, 7, 5)}" fill="#FFF8E2"/>
      <polygon points="${starPoints(680, 185, 20, 7, 5)}" fill="#FFF8E2"/>
      <!-- Distant purple-paper mountain ridge -->
      <path d="M-80,680 L240,420 L540,580 L920,380 L1320,560 L1680,390 L2020,620 L2020,1080 L-80,1080 Z" fill="#6E4A8C"/>
    </g>

    <!-- LAYER 2: Storybook Paper Cottage & Distant Forest Trees -->
    <g transform="translate(${f(-dolly * 0.35)},0)" filter="url(#f-paper-shadow)">
      <path d="M-80,740 Q320,620 740,700 T1560,670 L2020,730 L2020,1080 L-80,1080 Z" fill="#8C5978"/>
      <!-- Fairytale Cutout Cottage with Glowing Backlit Windows -->
      <g transform="translate(1390,580)">
        <rect x="-90" y="-20" width="180" height="130" fill="#B66B6B"/>
        <polygon points="-118,-15 0,-126 118,-15" fill="#9E4852"/>
        <rect x="-54" y="18" width="38" height="44" rx="18" fill="#FFF3C4"/>
        <rect x="18" y="18" width="38" height="44" rx="18" fill="#FFF3C4"/>
      </g>
    </g>

    <!-- LAYER 3 (Deeper Corridor Behind Pelican): Crimson Paper Fox & Forest Silhouettes -->
    <g transform="translate(${f(-dolly * 0.55)},0)" filter="url(#f-paper-shadow)">
      <!-- Mischievous Crimson Paper Fox! -->
      <g transform="translate(${f(foxX)},${f(foxY)}) scale(${u >= 3.9 ? -1 : 1},1)">
        <path d="M-65,20 C-95,-12 -85,-48 -46,-36 C-56,-12 -46,6 -28,12 Z" fill="#D94336"/>
        <polygon points="-40,26 42,26 28,-22 -24,-22" fill="#D94336"/>
        <polygon points="18,-20 66,-34 46,-60 22,-44" fill="#D94336"/>
        <polygon points="48,-36 68,-34 52,-24" fill="#FFF8E2"/>
        <circle cx="42" cy="-38" r="3.5" fill="#2A162C"/>
        ${
          foxHasLetter
            ? renderEvolvingLetter({
                x: 68,
                y: -26,
                scale: 0.45,
                rot: -14,
                worldNum: 16,
                hasFoxPaw: true,
                fill: '#FFFBF2',
                stroke: '#D94336',
                stampTint: '#D94336',
              })
            : ''
        }
        ${
          u >= 3.35 && u < 4.35
            ? `<text x="20" y="-76" text-anchor="middle" fill="#FFF8E2" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="26">哈哈哈!</text>`
            : ''
        }
      </g>
      <path d="M-80,795 L2020,795 L2020,1080 L-80,1080 Z" fill="#4E2D59"/>
    </g>

    <!-- PELICAN RIDING SANDWICHED BETWEEN LAYER 3 AND LAYER 4 (Flips to Blank Paper Backside in Gust!) -->
    <g transform="translate(${f(-dolly * 0.72)},0)">
      ${drawW15PaperCutPelican({
        x: pelX,
        y: pelY,
        scale: 0.96,
        wheelRad: ride.wheelRad(1.1),
        flipXScale: flipScale,
        showLetter: !foxHasLetter,
        worldNum: 15,
        hasFoxPaw,
      })}
      ${
        flipScale < -0.2
          ? `<text x="${f(pelX)}" y="${f(pelY - 178)}" text-anchor="middle" fill="#FFF8E2" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="28">（背面是空白的纸！）</text>`
          : ''
      }
      <!-- Gust of Paper-Cut Wind Swirls during Flip -->
      ${
        u >= 2.85 && u < 3.95
          ? `<g stroke="#FFF8E2" stroke-width="3.5" fill="none" opacity="0.72">
               <path d="M${f(pelX - 240)},${f(pelY - 110)} Q${f(pelX)},${f(pelY - 150)} ${f(pelX + 190)},${f(pelY - 90)}"/>
               <path d="M${f(pelX - 180)},${f(pelY - 40)} Q${f(pelX + 40)},${f(pelY - 80)} ${f(pelX + 220)},${f(pelY - 30)}"/>
             </g>`
          : ''
      }
    </g>

    <!-- LAYER 4 (Foreground Frame Silhouettes): Giant Paper-Cut Mushrooms & Forest Canopy -->
    <g transform="translate(${f(-dolly * 1.0)},0)" filter="url(#f-paper-shadow)">
      <!-- Left Storybook Paper Mushroom & Tree Arch -->
      <path d="M-80,0 L320,0 C220,180 280,360 150,520 C110,720 180,860 360,920 L1980,920 L1980,1080 L-80,1080 Z" fill="#2A173B"/>
      <g transform="translate(260,860)">
        <rect x="-24" y="-75" width="48" height="105" rx="14" fill="#FFF4E2"/>
        <path d="M-92,-65 C-88,-165 88,-165 92,-65 Z" fill="#D94336"/>
        <circle cx="-36" cy="-108" r="14" fill="#FFF4E2"/><circle cx="28" cy="-120" r="18" fill="#FFF4E2"/><circle cx="48" cy="-84" r="10" fill="#FFF4E2"/>
      </g>
      <!-- Right Foreground Mushroom Cluster -->
      <g transform="translate(1660,865)">
        <rect x="-28" y="-95" width="56" height="130" rx="16" fill="#FFF4E2"/>
        <path d="M-108,-82 C-102,-196 102,-196 108,-82 Z" fill="#D94336"/>
        <circle cx="-42" cy="-132" r="16" fill="#FFF4E2"/><circle cx="34" cy="-144" r="20" fill="#FFF4E2"/>
      </g>
    </g>

    <!-- Window-Flower Cutout Stamp Popup in Bar 3 -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1610,340) scale(${f(easeOutBack(stampPop, 1.5))})" filter="url(#f-paper-shadow)">
             ${renderStamp(15, { x: 0, y: 0, scale: 1.55 })}
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Pure White Scissor-Cut Edition) -->
    ${renderOrigamiDove({
      x: 920 + u * 35,
      y: 235,
      scale: 0.9,
      beat: localBeat,
      fill: '#FFF9EE',
      accent: '#D94336',
      stroke: '#D8CEBC',
    })}

    <!-- Deep Wooden Shadow-Box Outer Frame -->
    <rect x="0" y="0" width="1920" height="1080" fill="none" stroke="#1A0E24" stroke-width="52"/>
    <rect x="26" y="26" width="1868" height="1028" fill="none" stroke="#FFF4E2" stroke-width="3" opacity="0.45"/>

    ${renderTitleCard(world, u, 'papercut')}
  `;
}

// ============================================================================
// WORLD 16: 印象派 (Impressionism)
// ============================================================================
export function renderW16Impressionism(ctx, world) {
  const { u, localBeat } = ctx;
  // Bar 1 starts showing the oil painting on a wooden studio easel, then zooms INTO the painting!
  const zoomP = easeInOutCubic(clamp(u / 1.45));
  const canvasScale = lerp(0.76, 1.0, zoomP);

  // Pelican rides diagonally from foreground-left deep toward the Monet arched green bridge!
  const ride = evalRideProfile(u, [
    [0, 1.0],
    [1.7, 1.0],
    [1.95, 0.0], // Stops beside the plein-air painter to dab a letter onto his canvas!
    [3.25, 0.0],
    [3.55, 1.15], // Rides onto the arched Giverny bridge while its reflection lags half a beat behind!
    [6.0, 1.2],
  ]);

  const pathP = clamp(ride.s / 3.9);
  const pelX = lerp(320, 1420, pathP);
  const pelY = lerp(800, 525, pathP) - (pathP > 0.65 ? Math.sin(clamp((pathP - 0.65) / 0.35) * Math.PI) * 58 : 0);
  const pelScale = lerp(1.18, 0.72, pathP);

  // LAGGING WATER REFLECTION: evaluates the ride 0.55s EARLIER so the reflection hesitates below while pelican is already on the bridge!
  const lagRide = evalRideProfile(Math.max(0, u - 0.58), [
    [0, 1.0],
    [1.7, 1.0],
    [1.95, 0.0],
    [3.25, 0.0],
    [3.55, 1.15],
    [6.0, 1.2],
  ]);
  const lagP = clamp(lagRide.s / 3.9);
  const refX = lerp(320, 1420, lagP);
  const refScale = lerp(1.18, 0.72, lagP);

  // Pelican dips wingtip & daubs a painted envelope onto painter's canvas at u >= 2.55!
  const dabbed = smoothstep(2.55, 3.0, u);
  const sigPop = smoothstep(4.5, 4.95, u);

  // Short directional Monet sky & water brushstrokes
  let brushBg = '';
  const skyCols = ['#7DB4DF', '#A4D0ED', '#F6DF78', '#E9C9C9', '#99B8DE'];
  for (let i = 0; i < 42; i++) {
    const bx = hash1(i * 13.7) * 1920;
    const by = hash1(i * 7.1) * 440;
    const col = skyCols[i % skyCols.length];
    brushBg += `<ellipse cx="${f(bx)}" cy="${f(by)}" rx="${f(42 + (i % 4) * 18)}" ry="12" fill="${col}" opacity="0.62" transform="rotate(${f((i % 5) * 4 - 8)} ${f(bx)} ${f(by)})"/>`;
  }
  // Shimmering water-lily pond brushstrokes & blossoms
  let lilies = '';
  for (let i = 0; i < 16; i++) {
    const lx = 560 + hash1(i * 23.1) * 1240;
    const ly = 695 + hash1(i * 11.9) * 310;
    lilies += `<g transform="translate(${f(lx)},${f(ly)})">
      <ellipse cx="0" cy="0" rx="36" ry="13" fill="#468B66" opacity="0.82"/>
      ${i % 2 === 0 ? `<ellipse cx="4" cy="-5" rx="13" ry="7" fill="#F8C8D8"/><ellipse cx="4" cy="-6" rx="6" ry="4" fill="#FFF4A8"/>` : ''}
    </g>`;
  }

  return `
    <!-- Wooden Painter Studio Wall & Easel (Visible in Bar 1 before Pushing Into Painting!) -->
    <rect width="1920" height="1080" fill="#D4C7B2"/>
    <g opacity="${f(1 - zoomP)}">
      <!-- Wooden Studio Easel Legs & Shelf -->
      <line x1="680" y1="80" x2="540" y2="1080" stroke="#7A5130" stroke-width="34"/>
      <line x1="1240" y1="80" x2="1380" y2="1080" stroke="#7A5130" stroke-width="34"/>
      <rect x="210" y="940" width="1500" height="32" fill="#8C5E38" stroke="#4D311B" stroke-width="4"/>
    </g>

    <!-- The Oil Painting Canvas Zooming Smoothly to Full Viewport -->
    <g transform="translate(960,540) scale(${f(canvasScale)}) translate(-960,-540)">
      <rect x="0" y="0" width="1920" height="1080" fill="#8ABCE0" stroke="${zoomP < 0.98 ? '#FAF3E3' : 'none'}" stroke-width="26"/>
      ${brushBg}

      <!-- Lush Weeping Willow Trees (Dappled Impressionist Paint Clusters) -->
      <g opacity="0.88">
        <ellipse cx="260" cy="240" rx="280" ry="150" fill="#4E9970"/>
        <ellipse cx="380" cy="280" rx="190" ry="120" fill="#7CC27A"/>
        <ellipse cx="220" cy="200" rx="160" ry="90" fill="#F6DF78" opacity="0.65"/>
        <ellipse cx="1640" cy="260" rx="290" ry="155" fill="#4E9970"/>
        <ellipse cx="1520" cy="295" rx="200" ry="110" fill="#8CD482"/>
      </g>

      <!-- Shimmering Monet Water-Lily Pond (Lower-Right Half) -->
      <path d="M520,620 Q1180,580 1920,630 L1920,1080 L420,1080 Z" fill="#5A92B8"/>
      <ellipse cx="1220" cy="840" rx="580" ry="160" fill="#8CBEE0" opacity="0.48"/>
      <ellipse cx="1140" cy="760" rx="420" ry="85" fill="#9D8EC4" opacity="0.35"/>

      <!-- LAGGING WATER REFLECTION (Half a Beat Behind!) -->
      <g transform="translate(${f(refX)},${f(845)}) scale(${f(refScale)},${f(-refScale * 0.55)})" opacity="0.42" filter="url(#f-bokeh)">
        ${drawW16ImpressionismPelican({ x: 0, y: 0, scale: 1, wheelRad: lagRide.wheelRad(1.1), dapple: 0.4, showLetter: true })}
      </g>
      ${lilies}

      <!-- Sunlit Diagonal Garden Path Leading Toward the Arched Giverny Bridge -->
      <path d="M0,700 Q460,640 880,595 Q1160,565 1380,545 L1080,680 Q520,860 0,1040 Z" fill="#E8D8A6"/>
      <!-- Dappled Sunlight Spots Dancing on the Path -->
      <g fill="#FFF5AD" opacity="0.52">
        <ellipse cx="420" cy="785" rx="85" ry="26"/><ellipse cx="740" cy="705" rx="75" ry="24"/><ellipse cx="990" cy="635" rx="68" ry="22"/>
      </g>

      <!-- Iconic Arched Green Giverny Japanese Bridge! -->
      <g transform="translate(1420,565)">
        <path d="M-210,35 Q0,-90 210,35" fill="none" stroke="#3F7D5E" stroke-width="26"/>
        <path d="M-210,-18 Q0,-142 210,-18" fill="none" stroke="#5EA67F" stroke-width="10"/>
        <path d="M-160,12 L-160,-36 M-80,-22 L-80,-74 M0,-34 L0,-86 M80,-22 L80,-74 M160,12 L160,-36" stroke="#3F7D5E" stroke-width="7"/>
      </g>

      <!-- Plein-Air Painter with Straw Hat & Mini Easel by the Bank! -->
      <g transform="translate(765,675)">
        <!-- Mini Studio Easel Showing Painted Pelican + Dabbed Letter! -->
        <line x1="60" y1="-95" x2="36" y2="38" stroke="#7A5130" stroke-width="6"/>
        <line x1="92" y1="-95" x2="116" y2="38" stroke="#7A5130" stroke-width="6"/>
        <rect x="26" y="-110" width="98" height="78" fill="#FAF4E4" stroke="#7A5130" stroke-width="4"/>
        <!-- Mini dabbed pelican on his painting -->
        <ellipse cx="66" cy="-68" rx="18" ry="11" fill="#DCE8F5"/>
        <circle cx="80" cy="-84" r="9" fill="#FFFDF0"/>
        <ellipse cx="94" cy="-82" rx="12" ry="4" fill="#F0B85A"/>
        ${
          dabbed > 0.05
            ? `<rect x="86" y="-72" width="18" height="13" fill="#FFFDF0" stroke="#C85D3B" stroke-width="2.5" opacity="${f(dabbed)}"/>`
            : ''
        }
        <!-- Straw-Hatted Impressionist Painter -->
        <path d="M-34,34 C-32,-24 -12,-50 8,-50 C26,-50 38,-22 36,34 Z" fill="#466DA6"/>
        <circle cx="4" cy="-70" r="18" fill="#F5D6BA"/>
        <ellipse cx="4" cy="-84" rx="34" ry="9" fill="#F2D06B" stroke="#9E7634" stroke-width="2"/>
        <path d="M-16,-86 C-14,-104 22,-104 24,-86 Z" fill="#F2D06B"/>
      </g>

      <!-- Monet Brushstroke Pelican Shimmering in Sunlight Dapples! -->
      ${drawW16ImpressionismPelican({
        x: pelX,
        y: pelY,
        scale: pelScale,
        wheelRad: ride.wheelRad(1.1),
        dapple: 0.5 + 0.5 * Math.sin(u * 4.5),
        showLetter: true,
      })}

      <!-- Hidden Origami Dove (Oil-Dab Edition) -->
      ${renderOrigamiDove({
        x: 1120 + u * 35,
        y: 230,
        scale: 0.85,
        beat: localBeat,
        fill: '#FFFDF0',
        accent: '#F6DF78',
        stroke: '#4D6E94',
      })}

      <!-- Oil-Paint Artist Signature Stamp in Bar 3 -->
      ${
        sigPop > 0.05
          ? `<g transform="translate(1660,940) scale(${f(easeOutBack(sigPop, 1.4))})">
               ${renderStamp(16, { x: 0, y: 0, scale: 1.75 })}
             </g>`
          : ''
      }
    </g>

    ${renderTitleCard(world, u, 'impressionism')}
  `;
}

// ============================================================================
// WORLD 17: 波普艺术 (Pop Art)
// ============================================================================
export function renderW17PopArt(ctx, world) {
  const { u, localBeat, beatPulse } = ctx;
  const ride = evalRideProfile(u, [
    [0, 1.2],
    [6.0, 1.2],
  ]);

  // Split into two iconic Pop-Art layouts!
  // Phase 1 (u < 3.0): Multi-Panel Comic Page (Bell Close-Up + Hero Shouting 「等等！那是我的信吗？」 + Giant 「叮！」 Burst + Pelican Crossing Gutter!)
  // Phase 2 (u >= 3.0): Andy Warhol 2x2 Four-Color Silkscreen Grid tossing the letter across panels — with Panel 4 riding BACKWARDS!
  const isWarhol = u >= 3.0;

  if (!isWarhol) {
    const pelX = lerp(240, 1520, u / 3.0);
    const dingPop = smoothstep(1.55, 1.85, u);

    return `
      <!-- Thick White Comic-Page Paper Gutters -->
      <rect width="1920" height="1080" fill="#FFFDF8"/>

      <!-- PANEL 1 (Top-Left): EXTREME CLOSE-UP OF SHINY BICYCLE BELL! -->
      <g>
        <rect x="40" y="36" width="840" height="474" fill="#008CFF" stroke="#0D0D0F" stroke-width="10"/>
        <rect x="45" y="41" width="830" height="464" fill="url(#pat-benday-blue)"/>
        <!-- Giant Chrome/Yellow Comic Bicycle Bell with Ring Impact Lines -->
        <g transform="translate(460,315) scale(${f(1 + (dingPop > 0 ? beatPulse * 0.14 : 0))})">
          <path d="M-165,30 C-165,-135 165,-135 165,30 Z" fill="#FFE100" stroke="#0D0D0F" stroke-width="12"/>
          <path d="M-110,-48 C-80,-92 -10,-105 45,-92" fill="none" stroke="#FFFFFF" stroke-width="18" stroke-linecap="round"/>
          <rect x="-185" y="25" width="370" height="36" rx="14" fill="#F22929" stroke="#0D0D0F" stroke-width="10"/>
          <circle cx="0" cy="-98" r="24" fill="#0D0D0F"/>
          <!-- Lever being thumbed -->
          <rect x="132" y="-12" width="95" height="28" rx="10" fill="#FFFFFF" stroke="#0D0D0F" stroke-width="8" transform="rotate(${dingPop > 0 ? 18 : -10} 132 0)"/>
        </g>
      </g>

      <!-- PANEL 2 (Top-Right): Comic Protagonist Shouting 「等等！那是我的信吗？」 -->
      <g>
        <rect x="916" y="36" width="964" height="474" fill="#FFE100" stroke="#0D0D0F" stroke-width="10"/>
        <rect x="921" y="41" width="954" height="464" fill="url(#pat-benday-red)"/>
        <!-- Lichtenstein-style Blonde Comic Hero Shouting -->
        <g transform="translate(1660,380)">
          <path d="M-135,126 L-95,-40 L95,-40 L135,126 Z" fill="#F22929" stroke="#0D0D0F" stroke-width="8"/>
          <circle cx="0" cy="-110" r="88" fill="#FFE2C8" stroke="#0D0D0F" stroke-width="8"/>
          <!-- Iconic sweeping yellow comic hair -->
          <path d="M-98,-118 C-112,-235 112,-235 104,-108 L68,-145 L24,-128 L-28,-154 L-76,-125 Z" fill="#FFE100" stroke="#0D0D0F" stroke-width="8"/>
          <circle cx="-28" cy="-112" r="10" fill="#0D0D0F"/><circle cx="28" cy="-112" r="10" fill="#0D0D0F"/>
          <ellipse cx="0" cy="-64" rx="22" ry="28" fill="#0D0D0F"/>
        </g>
        <!-- Jagged Comic Speech Bubble -->
        <g transform="translate(1255,245)">
          <polygon points="-290,-105 260,-105 260,65 115,65 190,130 45,65 -290,65" fill="#FFFFFF" stroke="#0D0D0F" stroke-width="8" stroke-linejoin="round"/>
          <text x="-15" y="-32" text-anchor="middle" fill="#0D0D0F" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="40">等等！</text>
          <text x="-15" y="28" text-anchor="middle" fill="#F22929" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="40">那是我的信吗？</text>
        </g>
      </g>

      <!-- PANEL 3 (Bottom-Wide): Mid-Shot Cycling Across the Comic Gutter! -->
      <g>
        <rect x="40" y="544" width="1840" height="498" fill="#F22929" stroke="#0D0D0F" stroke-width="10"/>
        <rect x="45" y="549" width="1830" height="488" fill="url(#pat-benday-black)"/>
        <!-- Comic Speed Lines -->
        <g stroke="#FFE100" stroke-width="6">
          <line x1="70" y1="650" x2="1840" y2="650" stroke-dasharray="140 80"/>
          <line x1="70" y1="770" x2="1840" y2="770" stroke-dasharray="220 90"/>
          <line x1="70" y1="905" x2="1840" y2="905" stroke="#0D0D0F" stroke-width="12"/>
        </g>
      </g>

      <!-- Pelican Literally Riding ACROSS the Comic Panel Gutter Border! -->
      ${drawW17PopArtPelican({
        x: pelX,
        y: 865,
        scale: 1.38,
        pedalRad: ride.pedalRad,
        wheelRad: ride.wheelRad(1.15),
        showLetter: true,
      })}

      <!-- COLOSSAL Half-Page Explosive Onomatopoeia Burst: 「叮！」 -->
      ${
        dingPop > 0.02
          ? `<g transform="translate(880,535) scale(${f(easeOutBack(dingPop, 1.55))}) rotate(-8)">
               <polygon points="${starPoints(0, 0, 320, 185, 14)}" fill="#FFE100" stroke="#0D0D0F" stroke-width="12"/>
               <polygon points="${starPoints(0, 0, 260, 150, 14)}" fill="url(#pat-benday-red)"/>
               <text x="0" y="72" text-anchor="middle" fill="#F22929" stroke="#0D0D0F" stroke-width="14" paint-order="stroke"
                 font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="210">叮！</text>
             </g>`
          : ''
      }

      ${renderTitleCard(world, u, 'popart')}
    `;
  }

  // PHASE 2 (u >= 3.0): ANDY WARHOL 2×2 FOUR-COLOR SILKSCREEN GRID!
  const wp = clamp((u - 3.0) / 3.0);
  const quadConfigs = [
    { x: 40, y: 36, bg: '#F22929', pal: { body: '#FFE100', beak: '#008CFF', bike: '#FFFFFF', shadow: '#FF29A8' }, flip: false },
    { x: 978, y: 36, bg: '#008CFF', pal: { body: '#FF29A8', beak: '#FFE100', bike: '#A6FF00', shadow: '#0D0D0F' }, flip: false },
    { x: 40, y: 554, bg: '#FFE100', pal: { body: '#00C853', beak: '#F22929', bike: '#7B2CBF', shadow: '#008CFF' }, flip: false },
    // Panel 4 (Bottom-Right): Cheekily Riding BACKWARDS!
    { x: 978, y: 554, bg: '#FF29A8', pal: { body: '#00F5FF', beak: '#FFE100', bike: '#F22929', shadow: '#0D0D0F' }, flip: true },
  ];

  // Envelope tossed between the 4 silkscreen quadrants: Q0 -> Q1 -> Q2 -> Q3!
  const tossStage = Math.min(3, Math.floor(wp * 4));
  const tossFrac = (wp * 4) % 1;
  const centers = [
    [490, 320],
    [1430, 320],
    [490, 835],
    [1430, 835],
  ];
  const fromC = centers[tossStage];
  const toC = centers[(tossStage + 1) % 4];
  const letterX = lerp(fromC[0], toC[0], tossFrac);
  const letterY = lerp(fromC[1], toC[1], tossFrac) - Math.sin(tossFrac * Math.PI) * 145;

  const stampPop = smoothstep(4.55, 4.95, u);

  return `
    <rect width="1920" height="1080" fill="#FFFDF8"/>
    ${quadConfigs
      .map((q, idx) => {
        const px = q.flip ? lerp(690, 260, wp) : lerp(260, 690, wp);
        return `<g transform="translate(${q.x},${q.y})">
          <rect x="0" y="0" width="902" height="488" fill="${q.bg}" stroke="#0D0D0F" stroke-width="10"/>
          <rect x="5" y="5" width="892" height="478" fill="url(#pat-benday-black)"/>
          ${drawW17PopArtPelican({
            x: px,
            y: 350,
            scale: 1.15,
            pedalRad: ride.pedalRad + idx * 0.8,
            wheelRad: ride.wheelRad(1.15) * (q.flip ? -1 : 1),
            flipX: q.flip,
            palette: q.pal,
            showLetter: false,
          })}
          ${
            q.flip
              ? `<text x="855" y="64" text-anchor="end" fill="#FFE100" stroke="#0D0D0F" stroke-width="5" paint-order="stroke"
                   font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="30">◀ 骑反了!</text>`
              : ''
          }
        </g>`;
      })
      .join('')}

    <!-- Letter Flying Parabolically Across the 2x2 Silkscreen Quadrants! -->
    <g transform="translate(${f(letterX)},${f(letterY)}) rotate(${f(wp * 720)})">
      <rect x="-54" y="-36" width="108" height="72" fill="#FFE100" stroke="#0D0D0F" stroke-width="6"/>
      <polyline points="-54,-36 0,8 54,-36" fill="none" stroke="#F22929" stroke-width="5"/>
    </g>

    <!-- Hidden Origami Dove (Pop-Art Halftone Edition) -->
    ${renderOrigamiDove({
      x: 960,
      y: 540,
      scale: 0.95,
      beat: localBeat,
      fill: '#FFE100',
      accent: '#F22929',
      stroke: '#0D0D0F',
    })}

    <!-- Net-Dot 「POW!」 Stamp Centerburst -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1690,895) scale(${f(easeOutBack(stampPop, 1.55))})">
             ${renderStamp(17, { x: 0, y: 0, scale: 1.65 })}
           </g>`
        : ''
    }

    ${renderTitleCard(world, u, 'popart')}
  `;
}
