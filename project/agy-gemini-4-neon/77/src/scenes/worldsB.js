/**
 * Worlds 6 – 11:
 *  W06: 萌系 Q 版 (Chibi) — Isometric candy town map, mochi resident bites letter, chase loop around bakery!
 *  W07: 偶像音游风 (Idol Rhythm Game) — Perspective note highway, PERFECT combo streak, idol light-bridge, cheeky MISS!
 *  W08: 1930 年代黑白橡皮管卡通 (Rubber Hose) — 4:3 iris-in/out film, bouncy town, postman cat catapult,「好家伙！」intertitle!
 *  W09: 现代数码动画 (Modern Digital Anime) — Widescreen letterbox, backlit crossing, train wind sweeps letter, heroic mid-air catch!
 *  W10: 复古神秘学印刷风 (Retro Occult Print) — Overhead vintage front page, lead-type headline, developing photo, astrologer's hand!
 *  W11: 工业机能风 (Industrial Tech) — High-angle CCTV monitor, robotic arm X-ray scan reveals pelican, equips helmet & goggles!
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
  typeText,
} from '../core/math.js';
import { renderStamp } from '../core/stamps.js';
import { renderEvolvingLetter, renderOrigamiDove, renderTitleCard } from '../core/motifs.js';
import {
  drawW06ChibiPelican,
  drawW07IdolPelican,
  drawW08RubberHosePelican,
  drawW09AnimePelican,
  drawW10OccultPelican,
  drawW11IndustrialPelican,
} from './pelicans.js';

// ============================================================================
// WORLD 06: 萌系 Q 版 (Chibi)
// ============================================================================
export function renderW06Chibi(ctx, world) {
  const { u, localBeat } = ctx;
  const ride = evalRideProfile(u, [
    [0, 1.05],
    [1.8, 1.05],
    [2.1, 1.85], // Frantic chibi chase around the bakery!
    [4.2, 1.85],
    [4.6, 1.15],
    [6.0, 1.2],
  ]);

  // Isometric candy town map path:
  // u ∈ [0, 1.85]: approaches center bakery (960, 560) from bottom-left (260, 820)
  // u ∈ [1.85, 4.15]: full frantic oval chase loop AROUND the pastel dessert shop!
  // u ∈ [4.15, 6.0]: rides happily off toward upper-right (1780, 340) with bitten letter & candy stamp!
  let pelX, pelY, pelFlip = false;
  let mochiX, mochiY, mochiHasLetter = false;
  const bitten = u >= 2.05;
  const chased = u >= 2.05 && u < 4.15;

  if (u < 1.95) {
    const t = clamp(u / 1.95);
    pelX = lerp(240, 740, t);
    pelY = lerp(820, 650, t) + Math.sin(t * Math.PI) * 35;
    mochiX = lerp(930, 820, t);
    mochiY = lerp(640, 655, t);
  } else if (u < 4.15) {
    const loopT = (u - 1.95) / 2.2;
    const angPel = Math.PI * 0.92 - loopT * Math.PI * 2;
    const angMochi = angPel - 0.58; // mochi stays just ahead fleeing around the shop!
    pelX = 960 + Math.cos(angPel) * 330;
    pelY = 560 + Math.sin(angPel) * 180;
    pelFlip = Math.sin(angPel) < 0;
    mochiX = 960 + Math.cos(angMochi) * 330;
    mochiY = 560 + Math.sin(angMochi) * 180;
    mochiHasLetter = u < 4.02;
  } else {
    const t = clamp((u - 4.15) / 1.85);
    pelX = lerp(650, 1780, t);
    pelY = lerp(600, 340, t) + Math.sin(t * Math.PI) * -40;
    mochiX = 760 - t * 60;
    mochiY = 665;
  }

  // Gentle camera pan tracking the candy town map
  const camX = (960 - pelX) * 0.14;
  const camY = (560 - pelY) * 0.1;

  // Stamp pops when pelican snatches letter back!
  const stampPop = smoothstep(4.2, 4.65, u);

  // Cute round dumpling townsfolk watching from around the town
  const bystanders = [
    [360, 440, '#FFFDF4', '#FF9EBB'],
    [1520, 470, '#D9F8E6', '#7AD8B2'],
    [1460, 810, '#E8DCFF', '#B39BFF'],
    [430, 860, '#FFE4EC', '#FF85A6'],
  ];

  return `
    <!-- Soft Pastel Candy-Map Ground -->
    <rect width="1920" height="1080" fill="#FFF6DC"/>
    <g transform="translate(${f(camX)},${f(camY)})">
      <!-- Isometric Pastel Lawn & Winding Cream Cobblestone Loop Road -->
      <ellipse cx="960" cy="560" rx="880" ry="440" fill="#DDF7E3"/>
      <!-- Winding Road + Roundabout Loop around Dessert Shop -->
      <path d="M-80,920 Q420,800 660,660" fill="none" stroke="#FFFDF5" stroke-width="96" stroke-linecap="round"/>
      <path d="M1260,480 Q1540,420 2020,280" fill="none" stroke="#FFFDF5" stroke-width="96" stroke-linecap="round"/>
      <ellipse cx="960" cy="560" rx="330" ry="180" fill="none" stroke="#FFFDF5" stroke-width="94"/>
      <ellipse cx="960" cy="560" rx="330" ry="180" fill="none" stroke="#FFD6E4" stroke-width="6" stroke-dasharray="18 16"/>

      <!-- Cotton-Candy Floating Clouds -->
      <g fill="#FFFFFF" stroke="#FFD2E2" stroke-width="4" opacity="0.9">
        <path d="M210,190 Q240,140 290,170 Q340,130 390,175 Q430,175 420,215 L200,215 Z"/>
        <path d="M1480,170 Q1520,120 1580,155 Q1630,125 1670,170 L1470,195 Z"/>
      </g>

      <!-- Plump Round Cupcake Houses (Background) -->
      <g transform="translate(360,310)">
        <rect x="-78" y="0" width="156" height="96" rx="26" fill="#FFE6B8" stroke="#4D3546" stroke-width="4.5"/>
        <path d="M-92,10 C-92,-56 92,-56 92,10 Q66,30 40,12 Q16,30 -8,12 Q-34,30 -58,12 Q-78,28 -92,10 Z" fill="#FF9EBB" stroke="#4D3546" stroke-width="4.5"/>
        <circle cx="0" cy="-42" r="14" fill="#FF5978" stroke="#4D3546" stroke-width="3.5"/>
        <rect x="-22" y="38" width="44" height="58" rx="22" fill="#FFFDF4" stroke="#4D3546" stroke-width="4"/>
      </g>
      <g transform="translate(1540,680)">
        <rect x="-74" y="0" width="148" height="90" rx="24" fill="#D9F5FF" stroke="#4D3546" stroke-width="4.5"/>
        <path d="M-86,10 C-86,-52 86,-52 86,10 Z" fill="#C5B9FF" stroke="#4D3546" stroke-width="4.5"/>
        <circle cx="0" cy="46" r="22" fill="#FFFDF4" stroke="#4D3546" stroke-width="4"/>
      </g>

      <!-- Centerpiece Striped Pastry Bakery (Chased Around!) -->
      <g transform="translate(960,545)">
        <ellipse cx="0" cy="72" rx="140" ry="44" fill="#C4E8CE"/>
        <rect x="-112" y="-44" width="224" height="114" rx="30" fill="#FFFDF4" stroke="#4D3546" stroke-width="5"/>
        <!-- Striped Awning -->
        <path d="M-126,-42 C-120,-108 120,-108 126,-42 Z" fill="#FF9EBB" stroke="#4D3546" stroke-width="5"/>
        <path d="M-84,-42 C-76,-98 -32,-98 -36,-42 M-18,-42 C-14,-104 18,-104 22,-42 M40,-42 C36,-98 80,-98 84,-42" fill="#FFF6DC" stroke="#4D3546" stroke-width="3"/>
        <!-- Giant Rooftop Macaron Sign -->
        <ellipse cx="0" cy="-112" rx="48" ry="20" fill="#A8EED0" stroke="#4D3546" stroke-width="4"/>
        <rect x="-44" y="-114" width="88" height="8" fill="#FFFDF4"/>
        <text x="0" y="6" text-anchor="middle" fill="#E86E98" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="24">甜点屋</text>
        <rect x="-32" y="20" width="64" height="50" rx="14" fill="#FFD6E4" stroke="#4D3546" stroke-width="4"/>
      </g>

      <!-- Bystander Dumpling Residents cheering/bouncing on beat -->
      ${bystanders
        .map(([bx, by, col, blush], idx) => {
          const hop = Math.abs(Math.sin(localBeat * Math.PI + idx)) * -12;
          return `<g transform="translate(${bx},${f(by + hop)})">
            <ellipse cx="0" cy="0" rx="34" ry="28" fill="${col}" stroke="#4D3546" stroke-width="4"/>
            <circle cx="-11" cy="-4" r="4" fill="#4D3546"/><circle cx="11" cy="-4" r="4" fill="#4D3546"/>
            <ellipse cx="-19" cy="3" rx="6" ry="3.5" fill="${blush}" opacity="0.7"/>
            <ellipse cx="19" cy="3" rx="6" ry="3.5" fill="${blush}" opacity="0.7"/>
            <path d="M-4,3 Q0,8 4,3" fill="none" stroke="#4D3546" stroke-width="2.5" stroke-linecap="round"/>
          </g>`;
        })
        .join('')}

      <!-- The Cheeky Mochi Resident Who Bites the Envelope! -->
      <g transform="translate(${f(mochiX)},${f(mochiY + Math.abs(Math.sin(localBeat * Math.PI * 2)) * -16)})">
        <ellipse cx="0" cy="0" rx="36" ry="30" fill="#FFFDF4" stroke="#4D3546" stroke-width="4.2"/>
        <circle cx="-11" cy="-5" r="4.5" fill="#4D3546"/><circle cx="11" cy="-5" r="4.5" fill="#4D3546"/>
        <ellipse cx="-20" cy="2" rx="7" ry="4" fill="#FF9EBB" opacity="0.8"/>
        <ellipse cx="20" cy="2" rx="7" ry="4" fill="#FF9EBB" opacity="0.8"/>
        <!-- Chewing happy mouth -->
        <circle cx="0" cy="6" r="6" fill="#FF739B" stroke="#4D3546" stroke-width="2.5"/>
        ${
          mochiHasLetter
            ? renderEvolvingLetter({
                x: 24,
                y: -26,
                scale: 0.48,
                rot: -18,
                worldNum: 7,
                hasChibiBite: true,
                fill: '#FFF6D8',
                stroke: '#4D3546',
                stampTint: '#FF9EBB',
              })
            : ''
        }
        ${
          u >= 1.9 && u < 2.55
            ? `<g transform="translate(0,-58)">
                 <rect x="-56" y="-26" width="112" height="38" rx="19" fill="#FF9EBB" stroke="#4D3546" stroke-width="3.5"/>
                 <text x="0" y="0" text-anchor="middle" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="22">啊呜！</text>
               </g>`
            : ''
        }
      </g>

      <!-- Wiggling 2-Head-Tall Chibi Pelican! -->
      <g transform="translate(${f(pelX)},${f(pelY)}) scale(${pelFlip ? -1 : 1},1)">
        ${drawW06ChibiPelican({
          x: 0,
          y: 0,
          scale: 1.15,
          pedalRad: ride.pedalRad,
          wheelRad: ride.wheelRad(1.1),
          sweat: chased,
          showLetter: !mochiHasLetter,
          worldNum: 6,
          hasChibiBite: bitten,
        })}
      </g>

      <!-- Hidden Origami Dove (Pastel Candy Edition) -->
      ${renderOrigamiDove({
        x: 1380 - u * 35,
        y: 265,
        scale: 0.85,
        beat: localBeat,
        fill: '#FFFDF4',
        accent: '#FF9EBB',
        stroke: '#4D3546',
      })}
    </g>

    <!-- Close-Up Bitten Letter + Candy Sticker Popup in Bar 3! -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1540,860) scale(${f(easeOutBack(stampPop, 1.5))})">
             <rect x="-250" y="-96" width="500" height="172" rx="34" fill="#FFFDF4" stroke="#4D3546" stroke-width="5" filter="url(#f-card-shadow)"/>
             ${renderEvolvingLetter({
               x: -80,
               y: -10,
               scale: 1.32,
               rot: -6,
               worldNum: 7,
               hasChibiBite: true,
               fill: '#FFF6D8',
               stroke: '#4D3546',
               stampTint: '#FF9EBB',
             })}
             ${renderStamp(6, { x: 118, y: -12, scale: 1.25, rot: 12 })}
             <text x="118" y="48" text-anchor="middle" fill="#E86E98" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="18">缺了一口牙印!</text>
           </g>`
        : ''
    }

    ${renderTitleCard(world, u, 'chibi')}
  `;
}

// ============================================================================
// WORLD 07: 偶像音游风 (Idol Rhythm Game)
// ============================================================================
export function renderW07Idol(ctx, world) {
  const { u, localBeat, beatPulse } = ctx;
  const ride = evalRideProfile(u, [
    [0, 1.1],
    [6.0, 1.1],
  ]);

  // Unified glowstick color switch when the stage idol reads the address into the mic [2.85 .. 6.0]!
  const unifiedLight = u >= 2.85;
  const missTrigger = u >= 4.45 && u < 5.35;
  const combo = u < 4.45 ? Math.min(48, Math.floor(localBeat * 5.2)) : 0;
  const score = Math.floor(u * 42580);

  // Audience glowstick ocean (bottom left & right flanks!)
  let glowsticks = '';
  const cols = ['#FF3EB5', '#00F0FF', '#FFE94D', '#B26BFF'];
  for (let side = -1; side <= 1; side += 2) {
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 8; c++) {
        const gx = side < 0 ? 70 + c * 68 + r * 20 : 1850 - c * 68 - r * 20;
        const gy = 630 + r * 110;
        const sway = Math.sin(localBeat * Math.PI * 2 + c * 0.5) * 16;
        // When idol announces address, ALL glowsticks snap to unified golden-cyan forming a guiding light-road!
        const stickCol = unifiedLight ? (r % 2 === 0 ? '#00F5FF' : '#FFE94D') : cols[(c + r) % 4];
        glowsticks += `<g transform="translate(${f(gx)},${f(gy)}) rotate(${f(unifiedLight ? side * -28 : sway)})">
          <rect x="-5" y="-58" width="10" height="58" rx="5" fill="${stickCol}" opacity="0.92"/>
          <rect x="-4" y="0" width="8" height="16" rx="2" fill="#2A1C3F"/>
        </g>`;
      }
    }
  }

  // Falling rhythm notes down the 4 perspective lanes toward judgment line (y = 870)
  const laneTopX = [855, 925, 995, 1065];
  const laneBotX = [560, 825, 1095, 1360];
  let notes = '';
  for (let n = 0; n < 14; n++) {
    const hitTime = n * 0.5 + 0.5;
    const dt = hitTime - u; // 0 = right on judgment line!
    if (dt > -0.15 && dt < 1.55) {
      const z = 1 - dt / 1.55; // 0 at horizon -> 1 at judgment line
      const zp = z * z;
      const lane = n % 4;
      const nx = lerp(laneTopX[lane], laneBotX[lane], zp);
      const ny = lerp(455, 870, zp);
      const nw = lerp(34, 155, zp);
      const nh = lerp(10, 28, zp);
      const isMissNote = n === 8;
      notes += `<rect x="${f(nx - nw * 0.5)}" y="${f(ny - nh * 0.5)}" width="${f(nw)}" height="${f(nh)}" rx="10"
        fill="${isMissNote ? '#4794FF' : lane % 2 === 0 ? '#FF3EB5' : '#00F5FF'}" stroke="#FFFFFF" stroke-width="3"/>`;
    }
  }

  const stampPop = smoothstep(4.85, 5.25, u);

  return `
    <!-- Dazzling Idol Concert Arena -->
    <rect width="1920" height="1080" fill="#130826"/>
    <!-- Sweeping Concert Spotlights -->
    <g opacity="${f(0.28 + beatPulse * 0.14)}">
      <polygon points="960,440 240,0 560,0" fill="#FF3EB5"/>
      <polygon points="960,440 1360,0 1680,0" fill="#00F5FF"/>
      <polygon points="960,440 780,0 1140,0" fill="#FFE94D"/>
    </g>

    <!-- Backlit Idol Concert Stage & Center-Stage Star Idol! -->
    <ellipse cx="960" cy="465" rx="460" ry="52" fill="#2F1359" stroke="#FF3EB5" stroke-width="4"/>
    <g transform="translate(960,340)">
      <!-- Glowing Halo Ring Behind Stage Idol -->
      <circle cx="0" cy="-15" r="${f(108 + beatPulse * 14)}" fill="none" stroke="${unifiedLight ? '#00F5FF' : '#FFE94D'}" stroke-width="5" opacity="0.8"/>
      <!-- Center-Stage Idol Silhouette with Microphone & Envelope! -->
      <path d="M-42,106 L-26,18 L26,18 L48,106 Z" fill="#FF3EB5" stroke="#FFFFFF" stroke-width="3"/>
      <circle cx="0" cy="-22" r="28" fill="#FFE8DC" stroke="#2D1252" stroke-width="3"/>
      <!-- Sparkling twin-tails -->
      <path d="M-26,-32 Q-68,-44 -60,26 M26,-32 Q68,-44 60,26" fill="none" stroke="#FFE94D" stroke-width="18" stroke-linecap="round"/>
      <!-- Arm holding glowing microphone reading out the letter's address! -->
      <line x1="22" y1="24" x2="54" y2="-10" stroke="#FFE8DC" stroke-width="10" stroke-linecap="round"/>
      <circle cx="58" cy="-18" r="9" fill="#00F5FF" stroke="#FFFFFF" stroke-width="2.5"/>
      ${
        u >= 2.2 && u < 4.0
          ? `${renderEvolvingLetter({ x: -46, y: 12, scale: 0.45, rot: -15, worldNum: 7, fill: '#FFFDF5', stroke: '#FF3EB5', stampTint: '#FFE94D' })}
             <g transform="translate(0,-105)">
               <rect x="-250" y="-32" width="500" height="52" rx="26" fill="rgba(255,255,255,0.94)" stroke="#FF3EB5" stroke-width="3.5"/>
               <text x="0" y="3" text-anchor="middle" fill="#2B0E4E" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="24">♪ 大家举起荧光棒！为鹈鹕照亮航道！ ♪</text>
             </g>`
          : ''
      }
    </g>

    <!-- Perspective Rhythm Game Note Highway -->
    <polygon points="815,455 1105,455 1510,1080 410,1080" fill="rgba(22,12,48,0.88)" stroke="${unifiedLight ? '#00F5FF' : '#FF3EB5'}" stroke-width="5"/>
    ${
      unifiedLight
        ? `<!-- Unified Luminous Guiding Light-Band Down the Runway! -->
           <polygon points="845,455 1075,455 1420,1080 500,1080" fill="#00F5FF" opacity="0.22" filter="url(#f-glow)"/>`
        : ''
    }
    <!-- Lane Dividers -->
    <line x1="890" y1="455" x2="690" y2="1080" stroke="rgba(255,255,255,0.35)" stroke-width="2.5"/>
    <line x1="960" y1="455" x2="960" y2="1080" stroke="rgba(255,255,255,0.45)" stroke-width="3"/>
    <line x1="1030" y1="455" x2="1230" y2="1080" stroke="rgba(255,255,255,0.35)" stroke-width="2.5"/>

    <!-- Glowing Judgment Line -->
    <line x1="470" y1="870" x2="1450" y2="870" stroke="#FFE94D" stroke-width="${f(8 + beatPulse * 6)}" filter="url(#f-glow)"/>
    <line x1="470" y1="870" x2="1450" y2="870" stroke="#FFFFFF" stroke-width="3"/>

    <!-- Falling Notes -->
    ${notes}

    <!-- Roaring Audience Glowsticks -->
    ${glowsticks}

    <!-- Idol-Costumed Pelican Riding Down the Center Runway on the Beat! -->
    ${drawW07IdolPelican({
      x: 960,
      y: lerp(640, 825, smoothstep(0, 6, u)),
      scale: lerp(0.95, 1.38, smoothstep(0, 6, u)),
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.1),
      beatPulse,
      showLetter: u < 2.2 || u >= 4.0,
      worldNum: 7,
    })}

    <!-- Rhythm Judgment Callouts: Continuous PERFECT! -> Cheeky final MISS! -->
    <g transform="translate(960,605) scale(${f(1 + beatPulse * 0.16)})">
      ${
        missTrigger
          ? `<text x="0" y="0" text-anchor="middle" fill="#6CC8FF" stroke="#130826" stroke-width="8" paint-order="stroke"
               font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="78" letter-spacing="4">MISS</text>
             <text x="0" y="42" text-anchor="middle" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="700" font-size="22">（若无其事继续蹬车…）</text>`
          : `<text x="0" y="0" text-anchor="middle" fill="#FFE94D" stroke="#FF3EB5" stroke-width="8" paint-order="stroke"
               font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="74" letter-spacing="3" filter="url(#f-glow)">PERFECT!</text>`
      }
    </g>

    <!-- Arcade Rhythm HUD: Score & Combo Counter -->
    <g transform="translate(1480,44)">
      <rect x="0" y="0" width="380" height="122" rx="16" fill="rgba(26,10,54,0.88)" stroke="#00F5FF" stroke-width="3"/>
      <text x="24" y="34" fill="#00F5FF" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="16">SCORE</text>
      <text x="356" y="38" text-anchor="end" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="30">${String(score).padStart(7, '0')}</text>
      <text x="24" y="96" fill="#FF3EB5" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="22">COMBO</text>
      <text x="356" y="102" text-anchor="end" fill="#FFE94D" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="52">${combo}</text>
    </g>

    <!-- PERFECT Star Rank Stamp in Bar 3 -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1580,260) scale(${f(easeOutBack(stampPop, 1.6))})">
             ${renderStamp(7, { x: 0, y: 0, scale: 1.5, rot: 12, glow: true })}
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Neon Stage Edition) -->
    ${renderOrigamiDove({
      x: 340 + u * 45,
      y: 230,
      scale: 0.9,
      beat: localBeat,
      fill: '#FFF8FE',
      accent: '#FF3EB5',
      stroke: '#00F5FF',
    })}

    ${renderTitleCard(world, u, 'idol')}
  `;
}

// ============================================================================
// WORLD 08: 1930 年代黑白橡皮管卡通 (Rubber Hose Cartoon)
// ============================================================================
export function renderW08RubberHose(ctx, world) {
  const { u, localBeat, beatFrac } = ctx;
  const ride = evalRideProfile(u, [
    [0, 1.2],
    [3.1, 1.2],
    [3.15, 0.0], // Intertitle card freeze!
    [3.82, 0.0],
    [3.9, 1.25],
    [6.0, 1.25],
  ]);
  const wheelR = 38 * 1.12;
  const dist = ride.distance(wheelR, 1.15);

  // Vintage projector gate jitter & iris aperture open/close!
  const jx = (hash1(Math.floor(u * 24) * 3.1) - 0.5) * 3.5;
  const jy = (hash1(Math.floor(u * 24) * 7.7) - 0.5) * 3.5;
  const irisIn = smoothstep(0.0, 0.48, u);
  const irisOut = 1 - smoothstep(5.48, 5.98, u);
  const irisR = Math.min(irisIn, irisOut) * 1180;

  // Classic Silent-Film Intertitle Card flash: 「好家伙！」 [3.15 .. 3.82]
  const isIntertitle = u >= 3.15 && u < 3.82;

  // Bouncing vintage background street (scrolling left smoothly at exact ground speed!)
  const bounce = Math.sin(localBeat * Math.PI * 2);
  const scrollX = -(dist % 540);
  let street = '';
  for (let i = -1; i < 5; i++) {
    const bx = 240 + i * 540 + scrollX;
    const sway = bounce * 8;
    street += `<g transform="translate(${f(bx)},0)">
      <!-- Dancing 1930s Vintage House -->
      <g transform="translate(120,660) skewX(${f(sway * 0.5)}) scale(${f(1 + bounce * 0.03)},${f(1 - bounce * 0.04)})">
        <rect x="-85" y="-210" width="170" height="210" fill="#CFC8B8" stroke="#141312" stroke-width="6"/>
        <polygon points="-102,-210 0,-290 102,-210" fill="#524E48" stroke="#141312" stroke-width="6"/>
        <!-- Smiling Cartoon Windows! -->
        <ellipse cx="-34" cy="-138" rx="18" ry="26" fill="#141312"/>
        <polygon points="-34,-138 -14,-150 -14,-132" fill="#EAE4D7"/>
        <ellipse cx="34" cy="-138" rx="18" ry="26" fill="#141312"/>
        <polygon points="34,-138 54,-150 54,-132" fill="#EAE4D7"/>
        <path d="M-36,-86 Q0,-60 36,-86" fill="none" stroke="#141312" stroke-width="6" stroke-linecap="round"/>
      </g>
      <!-- Swaying Rubber-Hose Lamppost -->
      <g transform="translate(360,660)">
        <path d="M0,0 Q${f(sway * 2.5)},-120 ${f(sway)},-240" fill="none" stroke="#141312" stroke-width="11" stroke-linecap="round"/>
        <circle cx="${f(sway)}" cy="-255" r="24" fill="#F2ECE0" stroke="#141312" stroke-width="5"/>
      </g>
    </g>`;
  }

  // Event Bar 2: Mischievous Rubber-Hose Postman Cat races, bumps, then gets catapulted by its own mailbag!
  const catIn = smoothstep(0.9, 1.5, u);
  const bumpPhase = u >= 1.5 && u < 2.65 ? Math.sin((u - 1.5) * 14) * 28 : 0;
  const catLaunch = smoothstep(2.62, 3.15, u);
  const catX = lerp(1640, 1080, catIn) + bumpPhase + catLaunch * 320;
  const catY = 720 - catLaunch * 680;
  const catRot = catLaunch * 420;

  // Raining letters after mailbag explosion! [2.7 .. 5.2]
  let mailRain = '';
  if (u >= 2.7 && !isIntertitle) {
    for (let m = 0; m < 16; m++) {
      const mx = 340 + hash1(m * 17.3) * 1240;
      const my = ((u - 2.7) * (240 + hash1(m * 9.1) * 180) + hash1(m * 5.7) * 520) % 900 - 40;
      const mr = (u * 140 + m * 55) % 360;
      mailRain += `<g transform="translate(${f(mx)},${f(my)}) rotate(${f(mr)})">
        <rect x="-24" y="-15" width="48" height="30" fill="#F2ECE0" stroke="#141312" stroke-width="3.5"/>
        <polyline points="-24,-15 0,4 24,-15" fill="none" stroke="#141312" stroke-width="2.5"/>
      </g>`;
    }
  }

  const reachGrab = u >= 3.82 && u < 4.85 ? Math.sin(clamp((u - 3.82) / 1.0) * Math.PI) : 0;
  const stampPop = smoothstep(4.6, 5.05, u);

  // Film scratches & dust flecks
  const scratchX = 320 + hash1(Math.floor(u * 15) * 13.7) * 1280;

  return `
    <!-- Pitch-Black 4:3 Cinema Pillarbox Background -->
    <rect width="1920" height="1080" fill="#0A0A09"/>
    <defs>
      <clipPath id="clip-w08-iris">
        <circle cx="960" cy="540" r="${f(irisR)}"/>
      </clipPath>
      <clipPath id="clip-w08-43">
        <rect x="240" y="0" width="1440" height="1080"/>
      </clipPath>
    </defs>

    <!-- 4:3 Vintage Film Viewport with Iris Mask & Gate Jitter -->
    <g clip-path="url(#clip-w08-43)">
      <g clip-path="url(#clip-w08-iris)" transform="translate(${f(jx)},${f(jy)})">
        ${
          isIntertitle
            ? `<!-- Classic Ornate Silent-Film Intertitle Card: 「好家伙！」 -->
               <rect x="240" y="0" width="1440" height="1080" fill="#141311"/>
               <rect x="330" y="130" width="1260" height="820" fill="none" stroke="#EAE4D7" stroke-width="8"/>
               <rect x="358" y="158" width="1204" height="764" fill="none" stroke="#EAE4D7" stroke-width="2.5"/>
               <circle cx="358" cy="158" r="24" fill="#EAE4D7"/>
               <circle cx="1562" cy="158" r="24" fill="#EAE4D7"/>
               <circle cx="358" cy="922" r="24" fill="#EAE4D7"/>
               <circle cx="1562" cy="922" r="24" fill="#EAE4D7"/>
               <text x="960" y="575" text-anchor="middle" fill="#EAE4D7" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="146" letter-spacing="16">「好家伙！」</text>
               <text x="960" y="690" text-anchor="middle" fill="#B8B1A2" font-family="'DejaVu Serif',serif" font-style="italic" font-size="34" letter-spacing="6">WELL, I NEVER! — 1932</text>`
            : `<!-- Monochrome Sepia-Gray 1930s Cartoon World -->
               <rect x="240" y="0" width="1440" height="1080" fill="#E6E0D2"/>
               <!-- Rolling cartoon clouds & grinning vintage sun -->
               <g transform="translate(1420,210) rotate(${f(bounce * 12)})">
                 <circle cx="0" cy="0" r="64" fill="#F4EFE4" stroke="#141312" stroke-width="5"/>
                 <ellipse cx="-18" cy="-10" rx="7" ry="11" fill="#141312"/><ellipse cx="18" cy="-10" rx="7" ry="11" fill="#141312"/>
                 <path d="M-24,14 Q0,38 24,14" fill="none" stroke="#141312" stroke-width="5" stroke-linecap="round"/>
               </g>
               <!-- Bouncing Vintage Houses & Lampposts -->
               ${street}
               <!-- Cobblestone Road -->
               <rect x="240" y="655" width="1440" height="425" fill="#7D786F" stroke="#141312" stroke-width="6"/>
               <line x1="240" y1="790" x2="1680" y2="790" stroke="#EAE4D7" stroke-width="8" stroke-dasharray="48 44" stroke-dashoffset="${f(dist * 1.1)}"/>

               <!-- Raining Envelopes -->
               ${mailRain}

               <!-- Rubber-Hose Postman Cat (Bumps Pelican -> Catapulted by Overstuffed Mailbag!) -->
               ${
                 catIn > 0.02 && catLaunch < 0.98
                   ? `<g transform="translate(${f(catX)},${f(catY)}) rotate(${f(catRot)})">
                        <!-- Accordion Spring Mailbag Boing! -->
                        <ellipse cx="44" cy="-58" rx="${f(44 + catLaunch * 32)}" ry="${f(34 + catLaunch * 24)}" fill="#D2CBB9" stroke="#141312" stroke-width="5"/>
                        <text x="44" y="-50" text-anchor="middle" fill="#141312" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="18">MAIL</text>
                        <!-- Cat body & pie-eye face -->
                        <ellipse cx="0" cy="-42" rx="28" ry="34" fill="#141312"/>
                        <circle cx="-4" cy="-92" r="24" fill="#141312"/>
                        <polygon points="-24,-108 -14,-134 -2,-112" fill="#141312"/>
                        <polygon points="4,-112 16,-134 22,-108" fill="#141312"/>
                        <ellipse cx="-10" cy="-94" rx="7" ry="10" fill="#EAE4D7"/>
                        <circle cx="-12" cy="-94" r="3.5" fill="#141312"/>
                        <!-- White gloved noodle fists bumping! -->
                        <path d="M-24,-52 Q-52,-48 -68,-64" fill="none" stroke="#141312" stroke-width="8" stroke-linecap="round"/>
                        <circle cx="-68" cy="-64" r="12" fill="#FFFFFF" stroke="#141312" stroke-width="3.5"/>
                        <!-- Running rubber-hose legs -->
                        <path d="M-8,-12 Q-26,18 -14,34 M8,-12 Q28,16 18,34" fill="none" stroke="#141312" stroke-width="8" stroke-linecap="round"/>
                      </g>`
                   : ''
               }

               <!-- Rubber-Hose Pelican Stretching Arm to Snatch Its Letter Back! -->
               ${drawW08RubberHosePelican({
                 x: 780 - bumpPhase * 0.55,
                 y: 745,
                 scale: 1.15,
                 pedalRad: ride.pedalRad,
                 wheelRad: ride.wheelRad(1.15),
                 beatFrac,
                 reachArm: reachGrab,
                 showLetter: u < 2.65 || u >= 4.25,
                 worldNum: 8,
               })}

               <!-- Plucked Letter Floating Right at Stretched Glove Apex -->
               ${
                 reachGrab > 0.35 && u < 4.25
                   ? renderEvolvingLetter({
                       x: 780 + 66 + reachGrab * 80,
                       y: 745 - 110 - reachGrab * 95,
                       scale: 0.56,
                       rot: -18,
                       worldNum: 8,
                       fill: '#F2ECE0',
                       stroke: '#141312',
                       stampTint: '#7A756B',
                     })
                   : ''
               }

               <!-- Hidden Origami Dove (1930s Pie-Eye Monochrome Edition) -->
               ${renderOrigamiDove({
                 x: 420 + u * 50,
                 y: 250,
                 scale: 0.85,
                 beat: localBeat,
                 fill: '#F2ECE0',
                 accent: '#7D786F',
                 stroke: '#141312',
               })}

               <!-- Silent Film Stamp Pop in Bar 3 -->
               ${
                 stampPop > 0.05
                   ? `<g transform="translate(1410,360) scale(${f(easeOutBack(stampPop, 1.5))})">
                        ${renderStamp(8, { x: 0, y: 0, scale: 1.45, rot: -8 })}
                      </g>`
                   : ''
               }`
        }

        <!-- Vintage Film Grain, Vertical Scratch & Vignette Overlay -->
        <line x1="${f(scratchX)}" y1="0" x2="${f(scratchX + 3)}" y2="1080" stroke="#FFFFFF" stroke-width="1.5" opacity="0.28"/>
        <rect x="240" y="0" width="1440" height="1080" fill="url(#pat-newsprint)" opacity="0.24" pointer-events="none"/>
      </g>
    </g>

    ${renderTitleCard(world, u, 'rubberhose')}
  `;
}

// ============================================================================
// WORLD 09: 现代数码动画 (Modern Digital Anime) — EMOTIONAL CLIMAX!
// ============================================================================
export function renderW09Anime(ctx, world) {
  const { u, localBeat } = ctx;
  // Widescreen cinematic shot at Japanese railway crossing (踏切):
  // Bar 1 (0..2s): Pelican rides up & brakes smoothly to full stop as crossing bar drops!
  // Bar 2 (2..4s): Commuter train streaks across foreground; wind lifts the letter soaring in golden backlit slow-motion!
  // Bar 3 (4..6s): Train clears -> Pelican LEAPS heroically off the bike into backlit silhouette catching the letter!
  const ride = evalRideProfile(u, [
    [0, 1.05],
    [1.1, 1.05],
    [1.45, 0.0], // Smooth full stop at crossing barrier!
    [4.65, 0.0],
    [4.95, 1.25], // Resumes riding after catching letter & landing back on saddle!
    [6.0, 1.35],
  ]);
  const wheelR = 39 * 1.15;
  const dist = ride.distance(wheelR, 1.15);
  const pelX = 360 + dist;

  // Crossing barrier arm drops [0.85 .. 1.45], rises [4.45 .. 5.05]
  const barDown = smoothstep(0.85, 1.45, u) * (1 - smoothstep(4.45, 5.05, u));
  const barAngle = lerp(-82, 0, barDown);
  const lampAlt = Math.floor(localBeat * 2) % 2 === 0;

  // Commuter train roars across foreground [2.0 .. 3.45] with dramatic motion blur!
  const trainProg = clamp((u - 1.95) / 1.45);
  const trainVisible = u >= 1.92 && u < 3.45;
  const trainX = lerp(2250, -2900, trainProg);

  // Letter swept high into the golden backlit sky [2.35 .. 4.15], then caught!
  const letterAir = u >= 2.35 && u < 4.15;
  const airP = clamp((u - 2.35) / 1.8);
  // Sweeping graceful backlit arc soaring upward then hovering in slow-mo!
  const airX = pelX + 90 + Math.sin(airP * Math.PI * 0.85) * 165;
  const airY = 740 - Math.sin(airP * Math.PI * 0.72) * 380;
  const airRot = lerp(12, 340, airP);

  // Heroic Mid-Air Leap Catch! [3.55 .. 4.55]
  const leapP = clamp((u - 3.55) / 1.0);
  const leapVal = leapP > 0 && leapP < 1 ? Math.sin(leapP * Math.PI) : 0;

  const stampPop = smoothstep(4.6, 5.05, u);

  return `
    <!-- Dramatic Makoto Shinkai Backlit Sapphire & Golden Cumulonimbus Sky -->
    <rect width="1920" height="1080" fill="url(#g-anime-sky)"/>
    <rect width="1920" height="1080" fill="url(#g-anime-sun)"/>

    <!-- Towering Luminous Cumulonimbus Thunderhead Clouds -->
    <g>
      <circle cx="1220" cy="480" r="240" fill="#FFFDF5"/>
      <circle cx="1410" cy="420" r="210" fill="#FFFFFF"/>
      <circle cx="1050" cy="540" r="190" fill="#F2F7FF"/>
      <circle cx="1580" cy="530" r="220" fill="#FFE8CE"/>
      <circle cx="1310" cy="300" r="155" fill="#FFFFFF"/>
      <!-- Deep atmospheric cool blue cloud under-shadows -->
      <ellipse cx="1280" cy="610" rx="460" ry="135" fill="#8BB6E6" opacity="0.65"/>
      <ellipse cx="420" cy="480" rx="220" ry="90" fill="#DCEEFF" opacity="0.72"/>
    </g>

    <!-- Crisp Japanese Utility Poles & Overhead Catenary Power Lines -->
    <g stroke="#1E355E" stroke-linecap="round">
      <line x1="280" y1="140" x2="265" y2="850" stroke-width="11"/>
      <line x1="230" y1="220" x2="325" y2="220" stroke-width="6"/>
      <line x1="240" y1="265" x2="315" y2="265" stroke-width="5"/>
      <line x1="1640" y1="150" x2="1655" y2="850" stroke-width="10"/>
      <!-- Sagging telephone wires catching golden sunlight -->
      <path d="M0,210 Q960,340 1920,235" fill="none" stroke-width="2.4" opacity="0.8"/>
      <path d="M0,248 Q960,382 1920,275" fill="none" stroke-width="2" opacity="0.75"/>
      <path d="M0,285 Q960,418 1920,310" fill="none" stroke-width="1.6" opacity="0.65"/>
    </g>

    <!-- Distant Suburban Roofline Silhouette -->
    <path d="M0,740 L180,680 L340,700 L520,655 L740,710 L1020,660 L1320,695 L1620,645 L1920,705 L1920,960 L0,960 Z" fill="#2A4678" opacity="0.78"/>
    <!-- Asphalt Road & Railway Crossing Ground -->
    <rect x="0" y="795" width="1920" height="200" fill="#22304D"/>
    <line x1="0" y1="848" x2="1920" y2="848" stroke="#FFE2A8" stroke-width="3" opacity="0.45"/>

    <!-- Japanese Fumikiri (Railway Crossing Post + Flashing Red Lamps + Striped Arm) -->
    <g transform="translate(1150,805)">
      <rect x="-12" y="-330" width="24" height="330" fill="#F2C830" stroke="#182238" stroke-width="3"/>
      <g fill="#182238">
        <rect x="-12" y="-300" width="24" height="24"/><rect x="-12" y="-240" width="24" height="24"/>
        <rect x="-12" y="-180" width="24" height="24"/><rect x="-12" y="-120" width="24" height="24"/>
        <rect x="-12" y="-60" width="24" height="24"/>
      </g>
      <!-- Crossbuck X Sign -->
      <line x1="-58" y1="-315" x2="58" y2="-235" stroke="#FFFDF5" stroke-width="14"/>
      <line x1="58" y1="-315" x2="-58" y2="-235" stroke="#FFFDF5" stroke-width="14"/>
      <!-- Alternating Flashing Red Warning Lamps -->
      <circle cx="-36" cy="-196" r="18" fill="${barDown > 0.1 && lampAlt ? '#FF2E43' : '#4A1822'}" filter="${barDown > 0.1 && lampAlt ? 'url(#f-bloom)' : ''}"/>
      <circle cx="36" cy="-196" r="18" fill="${barDown > 0.1 && !lampAlt ? '#FF2E43' : '#4A1822'}" filter="${barDown > 0.1 && !lampAlt ? 'url(#f-bloom)' : ''}"/>
      <!-- Striped Crossing Barrier Arm -->
      <g transform="translate(0,-98) rotate(${f(barAngle)})">
        <rect x="-320" y="-10" width="335" height="20" rx="5" fill="#F2C830" stroke="#182238" stroke-width="3"/>
        <rect x="-290" y="-10" width="26" height="20" fill="#182238"/>
        <rect x="-220" y="-10" width="26" height="20" fill="#182238"/>
        <rect x="-150" y="-10" width="26" height="20" fill="#182238"/>
        <rect x="-80" y="-10" width="26" height="20" fill="#182238"/>
      </g>
    </g>

    <!-- Backlit Pelican Waiting -> Heroic Mid-Air Silhouette Catch! -->
    ${drawW09AnimePelican({
      x: pelX,
      y: 785,
      scale: 1.15,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.15),
      leap: leapVal,
      showLetter: !letterAir,
      worldNum: 9,
    })}

    <!-- Tumbling Letter Catching Golden Rimlight High in the Sky! -->
    ${
      letterAir
        ? `<g filter="url(#f-glow)">
             ${renderEvolvingLetter({
               x: airX,
               y: airY,
               scale: 0.92,
               rot: airRot,
               worldNum: 9,
               fill: '#FFFDF5',
               stroke: '#FF9F5A',
               stampTint: '#E84A3A',
             })}
           </g>`
        : ''
    }

    <!-- Roaring Commuter Train Streaking Across Foreground with Motion Blur! -->
    ${
      trainVisible
        ? `<g transform="translate(${f(trainX)},495)" filter="url(#f-blur-x)">
             <rect x="0" y="0" width="2600" height="335" rx="18" fill="#DCE5F2" stroke="#182848" stroke-width="6"/>
             <rect x="0" y="195" width="2600" height="44" fill="#2A7CE0"/>
             <rect x="0" y="239" width="2600" height="16" fill="#FF9F5A"/>
             ${[0, 1, 2, 3, 4, 5, 6, 7]
               .map(
                 (w) =>
                   `<rect x="${120 + w * 305}" y="48" width="225" height="118" rx="12" fill="#1A2C4E" stroke="#FFFFFF" stroke-width="3"/>`
               )
               .join('')}
           </g>`
        : ''
    }

    <!-- Hexagonal Golden Lens Flare & Floating Depth-of-Field Bokeh! -->
    <g pointer-events="none" opacity="0.55">
      <circle cx="1190" cy="345" r="88" fill="#FFF7D6" filter="url(#f-bloom)"/>
      <circle cx="960" cy="480" r="38" fill="#FFE0A3" opacity="0.45" filter="url(#f-bokeh)"/>
      <circle cx="760" cy="610" r="56" fill="#7FD7FF" opacity="0.32" filter="url(#f-bokeh)"/>
      <circle cx="520" cy="755" r="78" fill="#FFA86B" opacity="0.28" filter="url(#f-bokeh)"/>
    </g>

    <!-- Hidden Origami Dove (Backlit Rimlight Edition) -->
    ${renderOrigamiDove({
      x: 1450 - u * 42,
      y: 255,
      scale: 0.9,
      beat: localBeat,
      fill: '#FFF4D6',
      accent: '#FF9F5A',
      stroke: '#263E6B',
    })}

    <!-- Railway Commemorative Station Stamp in Bar 3 -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1590,740) scale(${f(easeOutBack(stampPop, 1.5))})">
             ${renderStamp(9, { x: 0, y: 0, scale: 1.45, rot: -10, glow: true })}
           </g>`
        : ''
    }

    <!-- Cinematic 2.39:1 Widescreen Matte Black Letterbox Bars! -->
    <rect x="0" y="0" width="1920" height="106" fill="#07080C"/>
    <rect x="0" y="974" width="1920" height="106" fill="#07080C"/>

    ${renderTitleCard(world, u, 'anime')}
  `;
}

// ============================================================================
// WORLD 10: 复古神秘学印刷风 (Retro Occult Print)
// ============================================================================
export function renderW10Occult(ctx, world) {
  const { u, localBeat } = ctx;
  const ride = evalRideProfile(u, [
    [0, 1.05],
    [2.2, 1.05],
    [2.5, 0.25], // Slows inside the developing darkroom photo & astrology column!
    [4.1, 0.25],
    [4.4, 1.25],
    [6.0, 1.3],
  ]);
  const wheelR = 37 * 0.92;
  const dist = ride.distance(wheelR, 1.1);
  // Pelican rides straight across newspaper columns & photo boxes!
  const pelX = 240 + dist;
  const pelY = 672;

  // Movable metal-type headline clacking in char-by-char: 「神秘信使穿越画风」 [0.6 .. 2.2]
  const headline = typeText('神秘信使穿越画风', (u - 0.55) / 1.65);

  // Darkroom developing fluid sweeps over central photo box revealing engraved pelican portrait! [1.6 .. 3.0]
  const devProg = smoothstep(1.55, 3.05, u);

  // Astrologer's etched hand reaches OUT of the right-hand astrology column to stamp astrolabe seal! [2.8 .. 4.6]
  const handReach = smoothstep(2.75, 3.45, u) * (1 - smoothstep(4.35, 4.85, u));
  const sealStamped = smoothstep(3.55, 3.9, u);

  return `
    <!-- Overhead Aged Rag Newsprint Broadsheet Front Page -->
    <rect width="1920" height="1080" fill="#E6DAC1"/>
    <rect width="1920" height="1080" fill="url(#pat-paper-fiber)"/>
    <rect width="1920" height="1080" fill="url(#pat-newsprint)" opacity="0.35"/>

    <!-- Newspaper Outer Border & Broadsheet Masthead -->
    <rect x="44" y="30" width="1832" height="1020" fill="none" stroke="#241C17" stroke-width="5"/>
    <rect x="54" y="40" width="1812" height="1000" fill="none" stroke="#241C17" stroke-width="1.6"/>

    <!-- Top Broadsheet Banner -->
    <line x1="68" y1="142" x2="1852" y2="142" stroke="#241C17" stroke-width="4"/>
    <line x1="68" y1="150" x2="1852" y2="150" stroke="#241C17" stroke-width="1.5"/>
    <text x="1220" y="102" text-anchor="middle" fill="#241C17" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="48" letter-spacing="10">秘境邮报 · THE OCCULT GAZETTE</text>
    <text x="1220" y="132" text-anchor="middle" fill="#6E2620" font-family="'DejaVu Serif',serif" font-size="16" letter-spacing="4">VOL. XXII  ·  NO. 077  ·  ASTRAL EDITION  ·  EST. 1924</text>

    <!-- Movable Metal-Type Lead Headline Setting Live! -->
    <rect x="68" y="166" width="1784" height="114" fill="#DDD0B4" stroke="#241C17" stroke-width="2.5"/>
    <text x="960" y="246" text-anchor="middle" fill="#241C17" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="78" letter-spacing="18">${headline}</text>

    <!-- 3-Column Rules -->
    <line x1="560" y1="300" x2="560" y2="1018" stroke="#241C17" stroke-width="2.5"/>
    <line x1="1290" y1="300" x2="1290" y2="1018" stroke="#241C17" stroke-width="2.5"/>

    <!-- Left Column: Faux Vintage Lead-Type Copy & Mystic Moon Phases -->
    <g transform="translate(88,324)" fill="#241C17">
      <text x="0" y="28" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="26">星象快讯：奇鸟跨界</text>
      <line x1="0" y1="42" x2="440" y2="42" stroke="#241C17" stroke-width="2"/>
      ${[0, 1, 2, 3, 4, 5, 6, 7]
        .map(
          (l) =>
            `<rect x="0" y="${64 + l * 32}" width="${l % 3 === 2 ? 320 : 435}" height="10" fill="#241C17" opacity="0.28"/>`
        )
        .join('')}
      <!-- Moon phase diagram -->
      <g transform="translate(220,420)" stroke="#241C17" stroke-width="2.2">
        <circle cx="-130" cy="0" r="24" fill="#241C17"/>
        <circle cx="-65" cy="0" r="24" fill="#E6DAC1"/><path d="M-65,-24 A24,24 0 0,1 -65,24 Z" fill="#241C17"/>
        <circle cx="0" cy="0" r="26" fill="#E6DAC1"/>
        <circle cx="65" cy="0" r="24" fill="#E6DAC1"/><path d="M65,-24 A24,24 0 0,0 65,24 Z" fill="#241C17"/>
        <circle cx="130" cy="0" r="24" fill="#241C17"/>
      </g>
      <text x="0" y="510" font-family="'DejaVu Serif',serif" font-size="16" opacity="0.72">FIG. 10 — LUNAR TRANSIT CYCLE</text>
    </g>

    <!-- Center Column: Darkroom Developing Photograph Box! -->
    <g transform="translate(590,318)">
      <rect x="0" y="0" width="670" height="470" fill="#2B231E" stroke="#241C17" stroke-width="4"/>
      <!-- Developing Sepia Liquid Wash -->
      <rect x="14" y="14" width="642" height="442" fill="#D4C6A8" opacity="${f(devProg)}"/>
      <rect x="14" y="14" width="642" height="442" fill="url(#pat-newsprint)" opacity="${f(devProg * 0.5)}"/>
      <!-- Gradually Emerging Engraved Pelican Portrait inside Photo Frame -->
      <g opacity="${f(devProg * 0.85)}">
        <circle cx="335" cy="220" r="175" fill="none" stroke="#6E2620" stroke-width="2" stroke-dasharray="6 4"/>
        <polygon points="${starPoints(335, 220, 165, 58, 8, u * 18)}" fill="none" stroke="#34595E" stroke-width="1.6" opacity="0.6"/>
        <text x="335" y="425" text-anchor="middle" fill="#241C17" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="22">显影档案 #077：未知水鸟骑行影像</text>
      </g>
      <!-- Chemical liquid meniscus ripple line rising during development -->
      ${
        devProg > 0.02 && devProg < 0.98
          ? `<rect x="14" y="${f(14 + (1 - devProg) * 442)}" width="642" height="14" fill="#34595E" opacity="0.55"/>`
          : ''
      }
      <text x="0" y="515" fill="#241C17" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="22">本报暗房显影室实拍 · 信封印记清晰可辨</text>
      <rect x="0" y="538" width="660" height="10" fill="#241C17" opacity="0.25"/>
      <rect x="0" y="564" width="540" height="10" fill="#241C17" opacity="0.25"/>
    </g>

    <!-- Right Column: Astrology Column Engraving with Robed Astrologer! -->
    <g transform="translate(1320,318)">
      <rect x="0" y="0" width="516" height="680" fill="#DFD2B6" stroke="#241C17" stroke-width="3.5"/>
      <text x="258" y="46" text-anchor="middle" fill="#6E2620" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="30">占星专栏 · ASTROLOGY</text>
      <line x1="28" y1="62" x2="488" y2="62" stroke="#241C17" stroke-width="2"/>
      <!-- Ornate Spinning Brass Astrolabe Background -->
      <g transform="translate(258,280) rotate(${f(u * 22)})" stroke="#6E2620" fill="none" opacity="0.65">
        <circle cx="0" cy="0" r="155" stroke-width="3"/>
        <circle cx="0" cy="0" r="122" stroke-width="1.5" stroke-dasharray="8 6"/>
        <polygon points="${starPoints(0, 0, 120, 42, 6)}" stroke-width="2"/>
      </g>
      <!-- Etched Robed Astrologer Portrait -->
      <g transform="translate(305,360)">
        <path d="M-75,260 L-42,-12 L58,-12 L88,260 Z" fill="#2B231E" stroke="#241C17" stroke-width="3"/>
        <circle cx="8" cy="-54" r="34" fill="#EFE4CC" stroke="#241C17" stroke-width="3"/>
        <!-- Pointed Star Wizard/Astrologer Hat -->
        <polygon points="-44,-74 60,-74 14,-175" fill="#34595E" stroke="#241C17" stroke-width="3"/>
        <polygon points="${starPoints(10, -112, 12, 5, 5)}" fill="#EFE4CC"/>
        <!-- Beard & spectacles -->
        <path d="M-16,-32 Q8,22 32,-32 Z" fill="#DFD2B6" stroke="#241C17" stroke-width="2"/>
        <circle cx="-6" cy="-56" r="8" fill="none" stroke="#241C17" stroke-width="2.2"/>
        <circle cx="18" cy="-56" r="8" fill="none" stroke="#241C17" stroke-width="2.2"/>
      </g>
      <text x="258" y="648" text-anchor="middle" fill="#241C17" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="22">「此信合该跨越廿二界」</text>
    </g>

    <!-- Pelican Riding Right Across Column Borders & Newspaper Photo Frames! -->
    ${drawW10OccultPelican({
      x: pelX,
      y: pelY,
      scale: 0.96,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.1),
      showLetter: true,
      worldNum: 10,
    })}

    <!-- Astrologer's Engraved Hand Reaching OUT of the Column Box to Stamp the Astrolabe Seal! -->
    ${
      handReach > 0.02
        ? `<g transform="translate(${f(lerp(1580, pelX + 102, handReach))},${f(lerp(660, pelY - 52, handReach))})">
             <path d="M260,36 L42,20 L-10,4 L6,-16 L46,-8 L260,-10 Z" fill="#2B231E" stroke="#EFE4CC" stroke-width="2.5"/>
             <!-- Hand holding brass astrolabe stamp -->
             <ellipse cx="-6" cy="-4" rx="22" ry="15" fill="#EFE4CC" stroke="#241C17" stroke-width="2.5"/>
             <circle cx="-26" cy="4" r="24" fill="#6E2620" stroke="#EFE4CC" stroke-width="2.5"/>
           </g>`
        : ''
    }

    <!-- Astrolabe Seal Stamped Boldly on the Broadsheet -->
    ${
      sealStamped > 0.05
        ? `<g transform="translate(1070,635) scale(${f(easeOutBack(sealStamped, 1.5))})">
             ${renderStamp(10, { x: 0, y: 0, scale: 1.55, rot: 14 })}
           </g>`
        : ''
    }

    <!-- Authentic Horizontal Newspaper Center Fold Crease -->
    <line x1="0" y1="540" x2="1920" y2="540" stroke="#241C17" stroke-width="3" opacity="0.16"/>
    <line x1="0" y1="543" x2="1920" y2="543" stroke="#FFFFFF" stroke-width="2" opacity="0.22"/>

    <!-- Hidden Origami Dove (Sepia Etching Edition) -->
    ${renderOrigamiDove({
      x: 420 + u * 40,
      y: 350,
      scale: 0.85,
      beat: localBeat,
      fill: '#EFE4CC',
      accent: '#8C352C',
      stroke: '#241C17',
    })}

    ${renderTitleCard(world, u, 'occult')}
  `;
}

// ============================================================================
// WORLD 11: 工业机能风 (Industrial Tech)
// ============================================================================
export function renderW11Industrial(ctx, world) {
  const { u, localBeat } = ctx;
  // High-angle CCTV camera feed overlooking rusted industrial checkpoint gantry!
  const ride = evalRideProfile(u, [
    [0, 1.05],
    [1.45, 1.05],
    [1.75, 0.0], // Halted by security gate amber beacon & barrier!
    [4.25, 0.0],
    [4.55, 1.35], // Cleared & newly equipped with helmet/goggles/hi-vis!
    [6.0, 1.45],
  ]);
  const wheelR = 39 * 1.08;
  const dist = ride.distance(wheelR, 1.15);
  const pelX = 280 + dist;
  const pelY = 735;

  // Security Gate phases:
  // u ∈ [1.5..3.5]: Alert Red/Yellow beacon spinning, gate closed, robotic arm grabs letter to X-Ray!
  // u >= 3.5: Green CLEAR! Gate opens, robotic arms equip helmet/goggles/reflective strips!
  const alertMode = u >= 1.45 && u < 3.55;
  const cleared = u >= 3.55;
  const xrayOpen = smoothstep(2.05, 2.38, u) * (1 - smoothstep(4.5, 4.9, u));
  const scanLineY = 18 + ((u * 210) % 210);
  const armGrab = smoothstep(1.8, 2.25, u) * (1 - smoothstep(3.4, 3.75, u));
  const equipProg = smoothstep(3.55, 4.15, u);
  const gateOpen = smoothstep(3.6, 4.2, u);
  const stampPop = smoothstep(3.8, 4.2, u);

  return `
    <!-- Concrete & Rusted Steel Industrial Factory Bay (High Oblique CCTV View) -->
    <rect width="1920" height="1080" fill="#1C2024"/>
    <!-- Back Concrete & Corrugated Rust-Steel Wall -->
    <rect x="0" y="0" width="1920" height="580" fill="#2A3036"/>
    <rect x="0" y="0" width="520" height="580" fill="#523326" opacity="0.58"/>
    <!-- Exposed Industrial Conduit Pipes -->
    <g stroke="#454E57" stroke-width="18" fill="none">
      <line x1="0" y1="165" x2="1920" y2="165"/>
      <line x1="0" y1="205" x2="1920" y2="205" stroke="#8C4A2B" stroke-width="12"/>
      <line x1="420" y1="165" x2="420" y2="580" stroke-width="14"/>
      <line x1="1520" y1="165" x2="1520" y2="580" stroke-width="14"/>
    </g>
    <!-- Concrete Floor with Yellow Industrial Hazard Lanes -->
    <polygon points="0,580 1920,580 1920,1080 0,1080" fill="#32383F"/>
    <rect x="0" y="790" width="1920" height="28" fill="url(#pat-hazard)" opacity="0.9"/>
    <line x1="0" y1="620" x2="1920" y2="620" stroke="#5A646E" stroke-width="3"/>

    <!-- Heavy Industrial Security Inspection Gantry Arch -->
    <g transform="translate(1060,260)">
      <rect x="-110" y="0" width="220" height="44" fill="#181B1F" stroke="#F5C700" stroke-width="3"/>
      <rect x="-95" y="44" width="38" height="485" fill="#3B424A" stroke="#14171B" stroke-width="3"/>
      <rect x="57" y="44" width="38" height="485" fill="#3B424A" stroke="#14171B" stroke-width="3"/>
      <!-- Rotating Security Beacon Lamp (Red Alert -> Green Clear!) -->
      <rect x="-32" y="-36" width="64" height="36" rx="10"
        fill="${cleared ? '#2CE89B' : alertMode ? (Math.floor(u * 10) % 2 === 0 ? '#FF3B30' : '#F5C700') : '#555E68'}"
        filter="${alertMode || cleared ? 'url(#f-bloom)' : ''}"/>
      <text x="0" y="29" text-anchor="middle" fill="${cleared ? '#2CE89B' : '#F5C700'}" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="20">
        ${cleared ? 'GATE CLEAR' : alertMode ? 'HOLD // SCAN' : 'SECTOR-11'}
      </text>
      <!-- Hydraulic Security Barrier Arm -->
      <g transform="translate(-76,340) rotate(${f(lerp(0, -82, gateOpen))})">
        <rect x="-260" y="-12" width="280" height="24" fill="url(#pat-hazard)" stroke="#14171B" stroke-width="3"/>
      </g>
    </g>

    <!-- Articulated Robotic Inspection Arm Clamping Letter to Scanner -->
    <g transform="translate(1060,305)">
      <line x1="0" y1="0" x2="${f(-120 * armGrab)}" y2="${f(165 * armGrab + 60)}" stroke="#9AA4AE" stroke-width="18" stroke-linecap="round"/>
      <line x1="${f(-120 * armGrab)}" y1="${f(165 * armGrab + 60)}" x2="${f(lerp(-60, 120, armGrab))}" y2="${f(lerp(180, 295, armGrab))}" stroke="#F5C700" stroke-width="14" stroke-linecap="round"/>
      <circle cx="${f(-120 * armGrab)}" cy="${f(165 * armGrab + 60)}" r="14" fill="#14171B" stroke="#F5C700" stroke-width="4"/>
    </g>

    <!-- Secondary Overhead Equipping Arms Snapping on Helmet & Goggles! -->
    ${
      equipProg > 0.05 && equipProg < 0.98
        ? `<g stroke="#F5C700" stroke-width="10" stroke-linecap="round">
             <line x1="${f(pelX - 40)}" y1="260" x2="${f(pelX + 18)}" y2="${f(lerp(360, 560, equipProg))}"/>
             <line x1="${f(pelX + 80)}" y1="260" x2="${f(pelX + 26)}" y2="${f(lerp(360, 580, equipProg))}"/>
           </g>`
        : ''
    }

    <!-- Pelican in Modular Industrial Gear (Equips Helmet, Goggles & Reflective Strips!) -->
    ${drawW11IndustrialPelican({
      x: pelX,
      y: pelY,
      scale: 1.08,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.15),
      equipped: equipProg,
      showLetter: armGrab < 0.35,
      worldNum: 11,
    })}

    <!-- Live CCTV Tracking Bounding Box Locked onto Pelican -->
    <g transform="translate(${f(pelX - 125)},${f(pelY - 195)})" stroke="${cleared ? '#2CE89B' : '#F5C700'}" stroke-width="3" fill="none">
      <path d="M0,32 L0,0 L32,0 M220,0 L252,0 L252,32 M252,226 L252,258 L220,258 M32,258 L0,258 L0,226"/>
      <rect x="0" y="-30" width="190" height="24" fill="${cleared ? '#2CE89B' : '#F5C700'}" stroke="none"/>
      <text x="10" y="-12" fill="#14171B" stroke="none" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="14">TRK: PELICAN_077</text>
    </g>

    <!-- X-Ray Scanner Inset Monitor Revealing a Wireframe PELICAN Drawn Inside the Letter! -->
    ${
      xrayOpen > 0.02
        ? `<g transform="translate(1310,270)" opacity="${f(xrayOpen)}">
             <polygon points="0,0 520,0 546,26 546,350 0,350" fill="rgba(10,16,22,0.94)" stroke="${cleared ? '#2CE89B' : '#F5C700'}" stroke-width="3.5"/>
             <rect x="0" y="0" width="520" height="38" fill="${cleared ? '#2CE89B' : '#F5C700'}"/>
             <text x="18" y="26" fill="#14171B" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="18">X-RAY SCAN // CONTENTS DETECTED</text>
             <!-- X-Ray Letter Frame -->
             <rect x="44" y="64" width="458" height="244" fill="#071821" stroke="#2CE89B" stroke-width="2"/>
             <!-- X-Ray Skeleton Drawing of a Pelican Inside the Letter! -->
             <g transform="translate(270,225) scale(1.1)" stroke="#2CE89B" fill="none" stroke-width="2.6" filter="url(#f-glow)">
               <ellipse cx="-24" cy="-16" rx="44" ry="28"/>
               <path d="M12,-34 Q24,-64 18,-86"/>
               <circle cx="20" cy="-90" r="20"/>
               <path d="M36,-96 L102,-84 L94,-74 L34,-80 Z M34,-80 Q68,-54 30,-68"/>
               <circle cx="26" cy="-92" r="3" fill="#2CE89B"/>
               <line x1="-22" y1="12" x2="-30" y2="48"/><line x1="-6" y1="12" x2="2" y2="48"/>
             </g>
             <!-- Sweeping X-Ray Laser Line -->
             <line x1="46" y1="${f(64 + scanLineY)}" x2="500" y2="${f(64 + scanLineY)}" stroke="#00F5FF" stroke-width="3.5" filter="url(#f-glow)"/>
             <text x="44" y="334" fill="#2CE89B" font-family="'DejaVu Sans Mono',monospace" font-size="15">MATCH: AVIAN COURIER // STATUS: ${cleared ? 'CLEARED ✓' : 'SCANNING...'}</text>
           </g>`
        : ''
    }

    <!-- Barcode Label Stamp 「已检」 -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1580,730) scale(${f(easeOutBack(stampPop, 1.5))})">
             ${renderStamp(11, { x: 0, y: 0, scale: 1.65, rot: -5 })}
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Tactical Hazard Edition) -->
    ${renderOrigamiDove({
      x: 560 + u * 55,
      y: 290,
      scale: 0.85,
      beat: localBeat,
      fill: '#DCE2E8',
      accent: '#F5C700',
      stroke: '#14171B',
    })}

    <!-- CCTV Surveillance Overlay Frame, Reticle, Timecode & Scanlines -->
    <g pointer-events="none">
      <rect width="1920" height="1080" fill="url(#pat-scanlines)" opacity="0.28"/>
      <g transform="translate(1540,46)">
        <circle cx="18" cy="18" r="10" fill="#FF3B30" opacity="${Math.floor(localBeat * 2) % 2 === 0 ? 1 : 0.25}"/>
        <text x="40" y="26" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="22">REC 00:01:${String(Math.floor(5 + u)).padStart(2, '0')}</text>
      </g>
      <!-- Bottom Technical Scale Bar -->
      <line x1="64" y1="1018" x2="1856" y2="1018" stroke="#F5C700" stroke-width="2" opacity="0.55"/>
      <text x="64" y="1006" fill="#F5C700" font-family="'DejaVu Sans Mono',monospace" font-size="14">CAM-11 // INDUSTRIAL GATE B // 3840x2160-SVG // TELEMETRY ACTIVE</text>
    </g>

    ${renderTitleCard(world, u, 'industrial')}
  `;
}
