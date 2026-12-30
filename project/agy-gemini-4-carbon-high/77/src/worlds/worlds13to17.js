// Worlds 13 - 17 Pure SVG Scene Renderers
// 13 Chinese Ink Painting | 14 Ukiyo-e Woodblock | 15 Multi-Layer Paper Cut
// 16 Impressionism        | 17 Pop Art Comic & Warhol 2x2 Silkscreen

import {
  clamp,
  lerp,
  smoothstep,
  easeOutCubic,
  easeInOutCubic,
  integrateRide,
  SPEED_PROFILES,
  f1,
} from '../data/timeline.js';
import { renderStyledPelican } from '../svg/pelicans.js';
import { renderPostmark, renderWorldLetter } from '../svg/stamps.js';

// ============================================================================
// 4.13 水墨国风 (Chinese Ink Painting) - Vertical Hanging Scroll Panning Top->Down!
// ============================================================================
export function renderWorld13(u) {
  // Camera pans slowly down a tall 1850px vertical hanging scroll!
  const scrollPanY = lerp(0, -690, easeInOutCubic(clamp(u / 5.4, 0, 1)));

  const kin = integrateRide(u, SPEED_PROFILES.stopAndGo, {
    totalDistPx: 540,
    wheelRadius: 34,
  });

  // Pelican is delicately small along the winding mountain trail inside the vertical scroll
  const px = 610 + kin.distPx;
  const py = 1265 - Math.sin(kin.progress * Math.PI) * 42;
  const stamped = u >= 3.2;
  const deskScrollZoom = smoothstep(3.15, 3.7, u) * (1 - smoothstep(5.15, 5.65, u));

  return `
    <g>
      <!-- Serene Rosewood Studio Wall Behind the Hanging Scroll -->
      <rect width="1920" height="1080" fill="#2c2824" />
      <!-- Silk Brocade Mounting (绫裱立轴) & Jade Roller Knobs -->
      <rect x="476" y="18" width="968" height="24" rx="10" fill="#5e4b3c" />
      <rect x="488" y="34" width="944" height="1012" fill="#dcd3be" stroke="#8c7d65" stroke-width="3" />
      <rect x="456" y="1038" width="1008" height="28" rx="12" fill="#4a382b" />
      <circle cx="456" cy="1052" r="14" fill="#cad8c8" />
      <circle cx="1464" cy="1052" r="14" fill="#cad8c8" />

      <!-- Vertical Xuan-Paper Scroll Viewport -->
      <g clip-path="url(#clip-ink-scroll)">
        <g transform="translate(0, ${f1(scrollPanY)})">
          <rect x="520" y="44" width="880" height="1750" fill="url(#pat-xuan-paper)" />

          <!-- Top of Scroll: Distant Layered Misty Peaks (远山淡墨 -> 近山浓墨) -->
          <path d="M520,420 Q680,160 830,340 Q1020,90 1190,320 Q1310,180 1400,360 V620 H520 Z"
                fill="rgba(45,44,40,0.16)" filter="url(#flt-ink-wash)" />
          <path d="M520,580 Q650,310 860,510 Q1080,260 1280,490 L1400,410 V820 H520 Z"
                fill="rgba(35,34,31,0.3)" filter="url(#flt-ink-wash)" />

          <!-- Drifting Mountain Waist Mist (流动云雾) -->
          <ellipse cx="${f1(860 + Math.sin(u * 1.4) * 55)}" cy="575" rx="390" ry="62" fill="#f3ecd8" opacity="0.86" />
          <ellipse cx="${f1(1080 - Math.sin(u * 1.1) * 48)}" cy="835" rx="360" ry="56" fill="#f3ecd8" opacity="0.84" />

          <!-- Mid-Scroll Cliff Pines, Waterfall Stream & Stone Arch Bridge -->
          <path d="M520,980 Q740,680 960,940 L1400,820 V1350 H520 Z"
                fill="rgba(28,26,24,0.46)" filter="url(#flt-ink-wash)" />
          <!-- Ink Bamboo Grove on Left -->
          <g stroke="#22201d" stroke-width="3.2" fill="none">
            <path d="M565,1340 Q580,1140 555,960 M595,1340 Q615,1160 605,990" />
            <path d="M572,1080 L540,1065 M575,1140 L608,1122 M610,1060 L642,1045" stroke-width="2.4" />
          </g>
          <!-- Arched Stone Bridge Over Mountain Brook -->
          <path d="M555,1275 Q665,1210 775,1275" fill="none" stroke="#24211e" stroke-width="9" />
          <path d="M520,1272 Q910,1295 1400,1255" fill="none" stroke="#2b2824" stroke-width="4" stroke-dasharray="28 8" />

          <!-- Cliffside Thatched Pavilion (山亭) & Scholar Painting at His Desk -->
          <g transform="translate(980, 1255)">
            <line x1="-85" y1="0" x2="-85" y2="-120" stroke="#2a2622" stroke-width="5" />
            <line x1="85" y1="0" x2="85" y2="-120" stroke="#2a2622" stroke-width="5" />
            <path d="M-125,-118 Q0,-195 125,-118 Q0,-132 -125,-118 Z" fill="#23201d" />
            <!-- Scholar's Painting Table -->
            <rect x="-48" y="-44" width="96" height="8" fill="#2b2723" />
            <rect x="-36" y="-48" width="72" height="5" fill="#fbf7ec" />
            <!-- Robed Scholar Lifting Calligraphy Brush & Pressing Cinnabar Seal! -->
            <path d="M-18,0 L-14,-74 C-4,-86 14,-86 20,-74 L24,0 Z" fill="#3b3733" />
            <circle cx="2" cy="-92" r="12" fill="#e8dec8" stroke="#23201d" stroke-width="2" />
            <line x1="-10" y1="-64" x2="${f1(-32 + Math.sin(u * 8) * 8)}" y2="-52" stroke="#23201d" stroke-width="3.5" />
          </g>

          <!-- Delicately Small Ink-Wash Pelican on Mountain Trail -->
          <g transform="translate(${f1(px)}, ${f1(py)}) scale(0.56)">
            ${renderStyledPelican(13, kin, { u, hasLetter: true, stamped })}
          </g>
        </g>
      </g>

      <!-- Magnified Inset of Scholar's Unrolled Desk Scroll: Already Depicts the Pelican Courier! -->
      ${
        deskScrollZoom > 0.02
          ? `<g transform="translate(960, 415) scale(${f1(lerp(0.75, 1.0, easeOutCubic(deskScrollZoom)))})" opacity="${f1(deskScrollZoom)}">
               <rect x="-270" y="-145" width="540" height="290" rx="6" fill="#f6efe0" stroke="#3a3228" stroke-width="5" />
               <rect x="-284" y="-155" width="14" height="310" rx="5" fill="#4a3728" />
               <rect x="270" y="-155" width="14" height="310" rx="5" fill="#4a3728" />
               <text x="-220" y="-85" font-size="22" fill="#332e29" font-family="serif">文人案头画卷：早已绘就骑车鹈鹕</text>
               <path d="M-210,85 Q-30,55 210,85" fill="none" stroke="#3c3731" stroke-width="3" />
               <g transform="translate(10, 78) scale(0.85)">
                 ${renderStyledPelican(13, { wheelDeg: 40, crankRad: 1, speed: 0 }, { u, hasLetter: true, stamped: true })}
               </g>
               <g transform="translate(185, -55) scale(0.95)">
                 ${renderPostmark(13, 1, 1)}
               </g>
             </g>`
          : ''
      }

      <!-- Vertical Xuan-Paper Calligraphy Title Strip (立轴题签) -->
      <g transform="translate(340, 84)">
        <rect x="0" y="0" width="110" height="440" rx="4" fill="#f4ebd7" stroke="#8c7b62" stroke-width="3" />
        <rect x="10" y="10" width="90" height="420" fill="none" stroke="#c83c2c" stroke-width="1.5" />
        <text x="55" y="64" text-anchor="middle" font-size="28" font-weight="800" fill="#c83c2c" font-family="serif">十三</text>
        <text x="55" y="132" text-anchor="middle" font-size="34" font-weight="800" fill="#1e1c19" font-family="serif">水</text>
        <text x="55" y="178" text-anchor="middle" font-size="34" font-weight="800" fill="#1e1c19" font-family="serif">墨</text>
        <text x="55" y="224" text-anchor="middle" font-size="34" font-weight="800" fill="#1e1c19" font-family="serif">国</text>
        <text x="55" y="270" text-anchor="middle" font-size="34" font-weight="800" fill="#1e1c19" font-family="serif">风</text>
        <text x="55" y="346" text-anchor="middle" font-size="13" font-weight="700" fill="#5e5446" font-family="serif">CHINESE</text>
        <text x="55" y="368" text-anchor="middle" font-size="13" font-weight="700" fill="#5e5446" font-family="serif">INK</text>
        <text x="55" y="390" text-anchor="middle" font-size="13" font-weight="700" fill="#5e5446" font-family="serif">PAINTING</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.14 浮世绘 (Ukiyo-e) - Edo Woodblock Print, Right->Left Ride & Frozen Great Wave!
// ============================================================================
export function renderWorld14(u) {
  // Freeze-climax speed profile when the Great Wave crests overhead in Bar 2!
  const kin = integrateRide(u, SPEED_PROFILES.freezeClimax, {
    totalDistPx: 1460,
    wheelRadius: 35,
    direction: 1,
  });

  // Pelican rides RIGHT TO LEFT along the coastal Tokaido post road!
  const px = 1690 - kin.distPx;
  const py = 845;
  const waveCrest = smoothstep(1.2, 2.85, u);
  const frozenTableau = u >= 2.82 && u <= 3.7;
  const stamped = u >= 3.6;

  return `
    <g>
      <!-- Washi Margin Outside Carved Woodblock Border -->
      <rect width="1920" height="1080" fill="#efe2c6" />
      <rect x="92" y="80" width="1736" height="920" fill="none" stroke="#182232" stroke-width="6" />

      <g clip-path="url(#clip-ukiyoe-print)">
        <!-- Bokashi Gradient Sky -->
        <rect x="96" y="84" width="1728" height="912" fill="url(#grad-ukiyoe-sky)" />

        <!-- Distant Snow-Capped Mt. Fuji & Drifting Sakura -->
        <path d="M520,740 C740,710 865,485 935,380 L1005,380 C1075,485 1200,710 1420,740 Z"
              fill="#274b73" stroke="#162436" stroke-width="3" />
        <path d="M885,455 L935,380 L1005,380 L1055,455 C1025,442 1005,472 985,448 C965,475 940,442 918,465 Z"
              fill="#f8f3e6" stroke="#162436" stroke-width="2.5" />

        <!-- Rolling Prussian-Blue Sea swells -->
        <path d="M96,680 Q440,630 780,685 T1460,675 T1824,690 V860 H96 Z" fill="#1e4873" stroke="#12263d" stroke-width="3" />

        <!-- Coastal Tokaido Post Road -->
        <path d="M96,835 Q960,805 1824,845 V996 H96 Z" fill="#d8ba89" stroke="#162436" stroke-width="3.5" />

        <!-- Rival Edo Hikyaku (飞脚信使) Sprinting Neck-and-Neck Right->Left! -->
        <g transform="translate(${f1(px + 95)}, ${f1(py - 8)})">
          <!-- Shoulder dispatch pole & lacquered letter-box (文箱) -->
          <line x1="-58" y1="-98" x2="62" y2="-86" stroke="#5c3a1e" stroke-width="5" />
          <rect x="24" y="-116" width="44" height="28" fill="#182232" stroke="#d94e34" stroke-width="2.5" />
          <!-- Running Hikyaku Messenger -->
          <path d="M-22,-96 L12,-96 L18,-48 L-16,-48 Z" fill="#23496d" stroke="#132033" stroke-width="2.6" />
          <circle cx="-6" cy="-114" r="14" fill="#eccca2" stroke="#132033" stroke-width="2.5" />
          <path d="M-20,-118 H10" stroke="#f5f0e6" stroke-width="5" />
          <line x1="-8" y1="-48" x2="${f1(-34 + (frozenTableau ? 0 : Math.sin(u * 18) * 24))}" y2="0" stroke="#eccca2" stroke-width="7" stroke-linecap="round" />
          <line x1="8" y1="-48" x2="${f1(28 - (frozenTableau ? 0 : Math.sin(u * 18) * 24))}" y2="0" stroke="#eccca2" stroke-width="7" stroke-linecap="round" />
        </g>

        <!-- Pelican Riding Right-to-Left (scaleX = -1 facing left!) Under the Hollow of the Great Wave! -->
        <g transform="translate(${f1(px)}, ${f1(py)}) scale(-1.18, 1.18)">
          ${renderStyledPelican(14, kin, { u, hasLetter: true, stamped })}
        </g>

        <!-- Towering Hokusai-Style Great Wave Overhead with Foam "Claws" Grazing Above Heads! -->
        <g transform="translate(0, ${f1(lerp(180, 0, waveCrest))})">
          <path d="M96,996 V480 C240,330 480,190 790,205 C1010,215 1140,335 1090,465 C1040,385 880,350 740,415 C550,505 510,735 660,885 L96,996 Z"
                fill="#183d66" stroke="#0f2238" stroke-width="4" />
          <path d="M180,580 C340,390 590,270 865,280" fill="none" stroke="#6393b8" stroke-width="14" />
          <!-- White Foam Wave Claws (浪尖的「爪」) Frozen Just Above the Couriers' Heads! -->
          <g fill="#faf5e8" stroke="#162840" stroke-width="2.6">
            <path d="M770,198 C860,175 960,210 1015,285 C965,260 925,268 895,305 C875,255 825,235 770,198 Z" />
            <path d="M995,282 C1075,280 1145,335 1155,425 C1115,385 1085,392 1065,435 C1058,375 1025,330 995,282 Z" />
            <path d="M1070,425 C1130,445 1160,505 1135,565 C1115,525 1090,525 1065,552 C1078,505 1078,465 1070,425 Z" />
          </g>
        </g>

        <!-- Woodblock Baren Grain Overlay -->
        <rect x="96" y="84" width="1728" height="912" fill="url(#pat-woodgrain)" pointer-events="none" />
      </g>

      <!-- Traditional Ukiyo-e Vertical Cartouche Title Card (题签与落款) -->
      <g transform="translate(1655, 126)">
        <rect x="0" y="0" width="118" height="410" fill="#d64933" stroke="#182232" stroke-width="4" />
        <rect x="10" y="10" width="98" height="108" fill="#f7eedb" stroke="#182232" stroke-width="2" />
        <text x="59" y="52" text-anchor="middle" font-size="24" font-weight="900" fill="#182232" font-family="serif">拾肆</text>
        <text x="59" y="96" text-anchor="middle" font-size="14" font-weight="800" fill="#c23622" font-family="serif">UKIYO-E</text>
        <text x="59" y="186" text-anchor="middle" font-size="42" font-weight="900" fill="#faf4e6" font-family="serif">浮</text>
        <text x="59" y="256" text-anchor="middle" font-size="42" font-weight="900" fill="#faf4e6" font-family="serif">世</text>
        <text x="59" y="326" text-anchor="middle" font-size="42" font-weight="900" fill="#faf4e6" font-family="serif">绘</text>
        <g transform="translate(59, 376) scale(0.55)">${renderPostmark(14)}</g>
      </g>
    </g>`;
}

// ============================================================================
// 4.15 剪纸艺术 (Paper Cut) - Multi-Layer Paper Shadowbox, Fox & Blank Backside Flip!
// ============================================================================
export function renderWorld15(u) {
  const camDrift = (u - 3.0) * 32;
  const kin = integrateRide(u, SPEED_PROFILES.slowMoHighlight, {
    totalDistPx: 1260,
    wheelRadius: 36,
  });

  const px = 310 + kin.distPx;
  const py = 805;

  // Paper Fox steals letter at u=1.45, returns it amused at u=4.05 after wind flips Pelican!
  const foxHasLetter = u >= 1.45 && u < 4.05;
  const hasPaw = u >= 4.05;
  const stamped = u >= 4.25;

  // Wind blows paper pelican 180° showing its completely blank reverse [2.45 .. 3.65]!
  let flipCos = 1;
  if (u >= 2.45 && u <= 3.7) {
    const ft = (u - 2.45) / 1.25;
    flipCos = Math.cos(ft * Math.PI * 2); // +1 -> -1 (blank backside!) -> +1!
  }

  const foxX = foxHasLetter ? px + 185 - smoothstep(3.5, 4.05, u) * 105 : px + 240;
  const foxY = foxHasLetter ? 745 : 785;

  return `
    <g>
      <!-- Craft Wooden Shadowbox Outer Frame -->
      <rect width="1920" height="1080" fill="#3b2c35" />
      <rect x="96" y="54" width="1728" height="972" rx="26" fill="#59414d" stroke="#f4e8d8" stroke-width="4" />

      <g clip-path="url(#clip-papercut-box)">
        <!-- Layer 5 (Deepest Backlit Warm Night Paper + Hanging Paper Crescent Moon) -->
        <rect x="130" y="86" width="1660" height="908" fill="#2c3e66" />
        <g transform="translate(${f1(1420 - camDrift * 0.25)}, 250)" filter="url(#flt-papercut-shadow)">
          <line x1="15" y1="-170" x2="15" y2="-65" stroke="#fff3d1" stroke-width="2" />
          <path d="M40,-70 A78,78 0 1,0 40,70 A58,58 0 1,1 40,-70 Z" fill="#fff5d6" />
        </g>

        <!-- Layer 4 (Distant Lavender Paper Pine Forest) -->
        <g transform="translate(${f1(-camDrift * 0.55)}, 0)" filter="url(#flt-papercut-shadow)">
          <path d="M80,994 V640 L210,420 L310,610 L450,370 L580,620 L740,410 L890,640 L1060,390 L1210,620 L1390,410 L1540,630 L1720,420 L1860,650 V994 Z"
                fill="#5c6f9e" />
        </g>

        <!-- Layer 3 (Fairy-Tale Paper Cottage, Trees & Mischievous Cut-Paper Fox!) -->
        <g transform="translate(${f1(-camDrift * 0.9)}, 0)" filter="url(#flt-papercut-shadow)">
          <path d="M80,994 V750 Q460,690 960,745 T1860,735 V994 Z" fill="#89a894" />
          <!-- Cut-Paper Fairy Cottage -->
          <g transform="translate(680, 735)">
            <rect x="-85" y="-120" width="170" height="120" fill="#f7ede2" />
            <polygon points="-110,-120 0,-215 110,-120" fill="#e07a5f" />
            <rect x="-24" y="-65" width="48" height="65" rx="22" fill="#f2cc8f" />
          </g>

          <!-- Cut-Paper Orange Fox Darting Between Paper Layers! -->
          <g transform="translate(${f1(foxX)}, ${f1(foxY)})">
            <polygon points="-46,0 -28,-44 22,-44 36,0" fill="#f28444" stroke="#fff8f0" stroke-width="2" />
            <polygon points="14,-40 38,-72 56,-42 74,-34 44,-18" fill="#f28444" stroke="#fff8f0" stroke-width="2" />
            <polygon points="24,-65 30,-88 42,-66" fill="#ffffff" />
            <polygon points="-42,-22 -96,-48 -84,-8 -38,-6" fill="#f28444" />
            <polygon points="-96,-48 -76,-40 -84,-8" fill="#ffffff" />
            <circle cx="48" cy="-42" r="3" fill="#2b1e1a" />
            ${
              foxHasLetter
                ? `<g transform="translate(76, -28) scale(0.45) rotate(16)">${renderWorldLetter(15)}</g>`
                : `<!-- Amused Fox Laughing ^_^ -->
                   <path d="M42,-45 Q48,-52 54,-45" fill="none" stroke="#2b1e1a" stroke-width="2.5" />`
            }
          </g>
        </g>

        <!-- Pelican Riding IN BETWEEN Paper Layer 3 and Layer 2! -->
        <g transform="translate(${f1(px - camDrift * 1.15)}, ${f1(py)}) scale(1.22)">
          ${renderStyledPelican(15, kin, {
            u,
            flipCos,
            hasLetter: !foxHasLetter,
            stamped,
            hasPaw,
          })}
        </g>

        <!-- Swirl of Paper Breeze Catching & Flipping the Thin White Paper Pelican -->
        ${
          u >= 2.35 && u <= 3.7
            ? `<path d="M${f1(px - 220)},680 C${f1(px - 60)},590 ${f1(px + 90)},740 ${f1(px + 210)},645"
                     fill="none" stroke="#fff8f0" stroke-width="4" stroke-dasharray="18 12" opacity="0.8" />`
            : ''
        }

        <!-- Layer 2 (Foreground Cut-Paper Mushrooms & Fern Frame) -->
        <g transform="translate(${f1(-camDrift * 1.6)}, 0)" filter="url(#flt-papercut-shadow)">
          <path d="M60,1010 V885 Q520,835 980,890 T1900,865 V1010 Z" fill="#f5ebe0" />
          <!-- Spotted Cut-Paper Mushrooms -->
          <g transform="translate(330, 885)">
            <rect x="-16" y="-65" width="32" height="65" fill="#fffdf9" />
            <path d="M-72,-62 C-68,-132 68,-132 72,-62 Z" fill="#e63946" />
            <circle cx="-26" cy="-92" r="10" fill="#fffdf9" /><circle cx="18" cy="-98" r="12" fill="#fffdf9" />
          </g>
          <g transform="translate(1610, 875)">
            <rect x="-14" y="-54" width="28" height="54" fill="#fffdf9" />
            <path d="M-58,-52 C-54,-112 54,-112 58,-52 Z" fill="#f4a261" />
            <circle cx="-16" cy="-78" r="9" fill="#fffdf9" /><circle cx="20" cy="-82" r="8" fill="#fffdf9" />
          </g>
        </g>
      </g>

      <!-- Layered Cut-Paper Banner Title Card -->
      <g transform="translate(148, 108)" filter="url(#flt-papercut-shadow)">
        <polygon points="0,0 465,0 445,46 465,92 0,92" fill="#fff8f0" />
        <polygon points="10,10 442,10 426,46 442,82 10,82" fill="#e63946" />
        <text x="34" y="45" font-size="28" font-weight="800" fill="#fff8f0" font-family="sans-serif" letter-spacing="2">15 · 剪纸艺术</text>
        <text x="36" y="72" font-size="15" font-weight="800" fill="#ffe5d9" font-family="sans-serif" letter-spacing="3.5">MULTI-LAYER PAPER CUT</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.16 印象派 (Impressionism) - Easel Zoom-In, Riverside Painter & Half-Beat Delayed Reflection!
// ============================================================================
export function renderWorld16(u) {
  // Starts showing wooden easel & canvas edges, then pushes into the oil painting!
  const zoomIn = smoothstep(0.15, 1.45, u);
  const camScale = lerp(0.76, 1.04, easeInOutCubic(zoomIn));

  const getPosAt = (timeVal) => {
    const tClamped = clamp(timeVal, 0, 6.0);
    const k = integrateRide(
      tClamped,
      [
        [0.0, 1.15],
        [1.55, 0.0], // Stops beside plein-air painter to dab a painted letter!
        [2.75, 0.0],
        [3.15, 1.25],
        [6.0, 1.3],
      ],
      { totalDistPx: 1180, wheelRadius: 34 }
    );
    // Recedes from foreground left (360, 860) diagonally into depth up onto the arched bridge (1430, 495)!
    const p = k.progress;
    const x = lerp(340, 1470, p);
    const bridgeArch = p > 0.58 ? Math.sin(((p - 0.58) / 0.42) * Math.PI) * 78 : 0;
    const y = lerp(875, 535, p) - bridgeArch;
    const sc = lerp(1.28, 0.58, p);
    return { x, y, sc, k, p };
  };

  const live = getPosAt(u);
  // Water-lily pond reflection lags HALF A BEAT (0.35s) behind!
  // "睡莲池里的倒影比它慢了半拍，它已经上了桥，倒影还在犹豫。"
  const refl = getPosAt(u - 0.42);
  const painterAddedLetter = u >= 2.25;
  const stamped = u >= 2.65;

  // Generate procedural dappled impressionist brushstrokes for water & foliage
  let dabs = '';
  const dabPalette = ['#7ec4cf', '#9cadce', '#d4afb9', '#a3c9a8', '#f2e8cf', '#ffe599'];
  for (let i = 0; i < 64; i++) {
    const dx = 180 + ((i * 193) % 1620);
    const dy = 520 + ((i * 89) % 440);
    const col = dabPalette[i % dabPalette.length];
    const shimmer = Math.sin(u * 4 + i) * 6;
    dabs += `<ellipse cx="${f1(dx + shimmer)}" cy="${dy}" rx="28" ry="7" fill="${col}" opacity="0.65" />`;
  }

  return `
    <g>
      <!-- Studio Wooden Easel Backdrop (visible before camera pushes into canvas!) -->
      <rect width="1920" height="1080" fill="#d9cfc1" />
      <polygon points="960,10 620,1070 670,1070 960,90 1250,1070 1300,1070" fill="#8c5e35" />

      <g transform="translate(960, 540) scale(${f1(camScale)}) translate(-960, -540)">
        <!-- Gilded Wood & Linen Canvas Border -->
        <rect x="74" y="54" width="1772" height="972" rx="6" fill="#e9dec8" stroke="#b08954" stroke-width="18" />

        <!-- Impressionist Sky, Sunlit Garden Canopy & Water-Lily Pond -->
        <rect x="92" y="72" width="1736" height="936" fill="#c9e4de" />
        <rect x="92" y="485" width="1736" height="523" fill="#6ca6c1" />
        ${dabs}

        <!-- Monet-Style Arched Japanese Footbridge in Mid-Depth -->
        <g transform="translate(1320, 535)">
          <path d="M-240,55 Q0,-125 240,55" fill="none" stroke="#6a994e" stroke-width="22" stroke-dasharray="28 6" />
          <path d="M-230,15 Q0,-165 230,15" fill="none" stroke="#a7c957" stroke-width="10" stroke-dasharray="18 5" />
          <!-- Water Lilies Below Bridge -->
          <ellipse cx="-80" cy="145" rx="34" ry="10" fill="#588157" /><circle cx="-75" cy="141" r="7" fill="#ffb5a7" />
          <ellipse cx="45" cy="175" rx="40" ry="11" fill="#588157" /><circle cx="52" cy="171" r="8" fill="#fff1e6" />
          <ellipse cx="140" cy="135" rx="30" ry="9" fill="#588157" />
        </g>

        <!-- Diagonal Sunlit Riverbank Garden Path -->
        <polygon points="92,990 92,760 1120,545 1220,595 480,1008" fill="#f2e2ba" opacity="0.88" />

        <!-- Delayed Water-Lily Pond Reflection (Lags behind when Pelican climbs onto bridge!) -->
        <g transform="translate(${f1(refl.x + 30)}, ${f1(1170 - refl.y * 0.42)}) scale(${f1(refl.sc * 0.92)}, ${f1(-refl.sc * 0.65)})" opacity="0.46">
          ${renderStyledPelican(16, refl.k, { u: u - 0.42, hasLetter: true })}
        </g>

        <!-- Riverbank Plein-Air Painter & Miniature Canvas! -->
        <g transform="translate(650, 765)">
          <!-- Painter's Easel & Canvas Depicting the Pelican -->
          <line x1="65" y1="25" x2="95" y2="-115" stroke="#7f5539" stroke-width="5" />
          <line x1="125" y1="25" x2="95" y2="-115" stroke="#7f5539" stroke-width="5" />
          <rect x="58" y="-96" width="96" height="68" fill="#fefae0" stroke="#9c6644" stroke-width="3" />
          <!-- Miniature Painted Pelican Inside Painter's Canvas + Wingtip-Dabbed Letter! -->
          <circle cx="96" cy="-58" r="10" fill="#e9edc9" />
          <ellipse cx="114" cy="-68" rx="11" ry="4" fill="#f4a261" />
          ${painterAddedLetter ? `<rect x="115" y="-58" width="14" height="10" fill="#e76f51" />` : ''}

          <!-- Straw-Hatted Painter Looking Up in Delight -->
          <path d="M-24,30 L-16,-58 L22,-58 L28,30 Z" fill="#457b9d" />
          <circle cx="4" cy="-76" r="16" fill="#ffd6ba" />
          <ellipse cx="4" cy="-90" rx="28" ry="8" fill="#e9c46a" stroke="#bc6c25" stroke-width="2" />
          <ellipse cx="38" cy="-36" rx="18" ry="11" fill="#dda15e" />
        </g>

        <!-- Live Impressionist Brushstroke Pelican Receding Toward the Arched Bridge -->
        <g transform="translate(${f1(live.x)}, ${f1(live.y)}) scale(${f1(live.sc)})">
          ${renderStyledPelican(16, live.k, { u, hasLetter: true, stamped })}
        </g>

        <!-- Dappled Canopy Sunbeams (光斑) -->
        <g fill="#fff9c4" opacity="0.28">
          <circle cx="380" cy="210" r="85" /><circle cx="510" cy="260" r="65" />
          <circle cx="840" cy="680" r="46" /><circle cx="1090" cy="610" r="38" />
        </g>
      </g>

      <!-- Brass Museum Plaque Title Card -->
      <g transform="translate(116, 86)">
        <rect x="0" y="0" width="465" height="86" rx="8" fill="#d4af37" stroke="#6e5211" stroke-width="3" />
        <rect x="8" y="8" width="449" height="70" rx="4" fill="#f7e7b4" />
        <text x="232" y="42" text-anchor="middle" font-size="27" font-weight="800" fill="#3a2a0d" font-family="serif">16 · 印象派</text>
        <text x="232" y="68" text-anchor="middle" font-size="15" font-weight="700" fill="#6e5211" font-family="serif" letter-spacing="3.5">IMPRESSIONISM</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.17 波普艺术 (Pop Art) - Multi-Panel Comic -> Giant 「叮！」 -> 2x2 Warhol Silkscreen!
// ============================================================================
export function renderWorld17(u) {
  const isWarholPhase = u >= 3.25;
  const kin = integrateRide(u, SPEED_PROFILES.steadyCruise, {
    totalDistPx: 1400,
    wheelRadius: 36,
  });

  if (!isWarholPhase) {
    // Phase A (u < 3.25s): Multi-Panel Comic Book Page + Giant Half-Screen Onomatopoeia 「叮！」
    const bellPop = easeOutBack(smoothstep(1.75, 2.2, u), 1.5);
    const px = lerp(520, 1680, clamp(u / 3.25, 0, 1));

    return `
      <g>
        <!-- Comic Page Margin & Black Panel Gutters -->
        <rect width="1920" height="1080" fill="#fffdf5" />

        <!-- Panel 1 (Top-Left): Extreme Close-Up of Chrome Bike Bell & Wing Thumb! -->
        <g transform="translate(60, 185)">
          <rect x="0" y="0" width="540" height="410" fill="#00b8ff" stroke="#111111" stroke-width="8" />
          <rect x="0" y="0" width="540" height="410" fill="url(#pat-halftone-cyan)" />
          <line x1="60" y1="320" x2="480" y2="270" stroke="#111111" stroke-width="22" />
          <ellipse cx="280" cy="235" rx="98" ry="68" fill="#ffe100" stroke="#111111" stroke-width="8" />
          <ellipse cx="255" cy="215" rx="36" ry="18" fill="#ffffff" />
          <!-- Thumb Lever Flicking! -->
          <rect x="145" y="${u > 1.7 ? 248 : 215}" width="54" height="22" rx="8" fill="#ff1e56" stroke="#111111" stroke-width="6" />
        </g>

        <!-- Panel 2 (Top-Right): Comic Hero Shouting 「等等！那是我的信吗？」 -->
        <g transform="translate(635, 185)">
          <rect x="0" y="0" width="1225" height="410" fill="#ffe100" stroke="#111111" stroke-width="8" />
          <rect x="0" y="0" width="1225" height="410" fill="url(#pat-halftone-yellow)" />
          <!-- Blonde Pop-Art Comic Hero -->
          <g transform="translate(210, 395)">
            <rect x="-75" y="-155" width="150" height="155" fill="#0066ff" stroke="#111111" stroke-width="7" />
            <circle cx="0" cy="-215" r="58" fill="#ffccb6" stroke="#111111" stroke-width="7" />
            <path d="M-62,-235 Q-10,-305 66,-238 Q25,-255 -62,-235 Z" fill="#ffe100" stroke="#111111" stroke-width="7" />
            <ellipse cx="18" cy="-192" rx="14" ry="20" fill="#111111" />
          </g>
          <!-- Speech Bubble -->
          <g transform="translate(620, 145)">
            <ellipse cx="0" cy="0" rx="285" ry="78" fill="#ffffff" stroke="#111111" stroke-width="6" />
            <polygon points="-210,55 -310,95 -165,70" fill="#ffffff" stroke="#111111" stroke-width="6" />
            <text x="0" y="12" text-anchor="middle" font-size="34" font-weight="900" fill="#111111" font-family="sans-serif">
              等等！那是我的信吗？！
            </text>
          </g>
        </g>

        <!-- Panel 3 (Bottom Wide): Pelican Riding Across Comic Panels Without Looking Back! -->
        <g transform="translate(60, 625)">
          <rect x="0" y="0" width="1800" height="395" fill="#ff2a6d" stroke="#111111" stroke-width="8" />
          <rect x="0" y="0" width="1800" height="395" fill="url(#pat-halftone-magenta)" />
          <line x1="0" y1="330" x2="1800" y2="330" stroke="#111111" stroke-width="8" />
          <g transform="translate(${f1(px - 60)}, 330) scale(1.32)">
            ${renderStyledPelican(17, kin, { u, hasLetter: true })}
          </g>
        </g>

        <!-- Giant Half-Screen Pop-Art Onomatopoeia 「叮！」 Exploding Over the Gutters! -->
        ${
          bellPop > 0.02
            ? `<g transform="translate(1150, 540) scale(${f1(bellPop)}) rotate(-9)">
                 <polygon points="0,-290 75,-140 250,-220 155,-65 340,-10 165,75 265,235 90,145 10,300 -75,145 -255,230 -155,70 -335,0 -155,-75 -245,-230 -75,-140"
                          fill="#ffe100" stroke="#111111" stroke-width="10" />
                 <text x="0" y="54" text-anchor="middle" font-size="168" font-weight="900" fill="#ff1e42"
                       stroke="#111111" stroke-width="8" font-family="sans-serif">叮！</text>
               </g>`
            : ''
        }

        <!-- Comic Issue Masthead Title Card -->
        <g transform="translate(60, 48)">
          <rect x="0" y="0" width="560" height="106" fill="#ffe100" stroke="#111111" stroke-width="7" />
          <rect x="14" y="14" width="90" height="78" fill="#ff1e42" stroke="#111111" stroke-width="4" />
          <text x="59" y="66" text-anchor="middle" font-size="40" font-weight="900" fill="#ffffff" font-family="Impact, sans-serif">17</text>
          <text x="126" y="52" font-size="34" font-weight="900" fill="#111111" font-family="sans-serif">波普艺术</text>
          <text x="126" y="86" font-size="22" font-weight="900" fill="#0055ff" font-family="Impact, sans-serif" letter-spacing="3">POP ART COMICS · 25¢</text>
        </g>
      </g>`;
  }

  // Phase B (u >= 3.25s): 2x2 Warhol Four-Color Silkscreen Grid!
  // 4 pelicans pass the letter from panel 0 -> 1 -> 2 -> 3, and the 4th rides BACKWARDS!
  const wU = (u - 3.25) / 2.75; // 0..1
  const holderIdx = Math.min(3, Math.floor(wU * 4));
  const stamped = u >= 4.7;

  const quadrants = [
    { x: 0, y: 0, bg: '#ff2a6d', pal: { body: '#ffe100', beak: '#00f0ff', bike: '#ffffff', dot: 'url(#pat-halftone-cyan)' }, dir: 1 },
    { x: 960, y: 0, bg: '#00c2ff', pal: { body: '#ff71ce', beak: '#ffe100', bike: '#111111', dot: 'url(#pat-halftone-yellow)' }, dir: 1 },
    { x: 0, y: 540, bg: '#ffe100', pal: { body: '#00f5d4', beak: '#ff1e56', bike: '#5a189a', dot: 'url(#pat-halftone-magenta)' }, dir: 1 },
    // 4th quadrant pelican rides in the OPPOSITE direction (dir: -1)!
    { x: 960, y: 540, bg: '#8338ec', pal: { body: '#ffbe0b', beak: '#39ff88', bike: '#ff006e', dot: 'url(#pat-halftone-red)' }, dir: -1 },
  ];

  return `
    <g>
      ${quadrants
        .map((q, idx) => {
          const localX = q.dir === 1 ? lerp(320, 660, wU) : lerp(660, 290, wU);
          return `
            <g transform="translate(${q.x}, ${q.y})">
              <rect x="0" y="0" width="960" height="540" fill="${q.bg}" stroke="#111111" stroke-width="10" />
              <rect x="0" y="0" width="960" height="540" fill="url(#pat-halftone-dark)" />
              <line x1="0" y1="450" x2="960" y2="450" stroke="#111111" stroke-width="8" />
              <g transform="translate(${f1(localX)}, 450) scale(${q.dir * 1.25}, 1.25)">
                ${renderStyledPelican(17, kin, {
                  u,
                  popPalette: q.pal,
                  hasLetter: holderIdx === idx,
                  stamped,
                })}
              </g>
            </g>`;
        })
        .join('')}

      <!-- Letter Flying Across the Central Silkscreen Crosshair as Pelicans Pass It! -->
      ${
        wU < 0.85
          ? `<g transform="translate(${f1(960 + Math.cos(wU * Math.PI * 3) * 180)}, ${f1(540 + Math.sin(wU * Math.PI * 3) * 120)}) scale(1.15) rotate(${f1(wU * 360)})">
               ${renderWorldLetter(17, { stamped })}
             </g>`
          : ''
      }

      <!-- Center POW! Stamp Badge & Title Overlay -->
      <g transform="translate(960, 540) scale(1.9)">
        ${renderPostmark(17, 1, 1)}
      </g>
      <g transform="translate(48, 42)">
        <rect x="0" y="0" width="460" height="82" fill="#ffe100" stroke="#111111" stroke-width="6" />
        <text x="230" y="52" text-anchor="middle" font-size="28" font-weight="900" fill="#111111" font-family="sans-serif">
          17 · 波普艺术 / POP ART
        </text>
      </g>
    </g>`;
}
