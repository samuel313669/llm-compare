/**
 * Worlds 1 – 5:
 *  W01: 红黑拼贴风 (Red-Black Collage) — Tilted poster, diagonal sprint, flying ransom letters, red stamp slam!
 *  W02: 星际列车风 (Interstellar Railway) — Star-chart HUD, parallel glowing train, star-punch conductor & ticket!
 *  W03: 奇幻冒险金饰风 (Fantasy Adventure) — Gold-filigree vista -> knight salute -> cliff hang-glider & birds!
 *  W04: 清爽蓝白校园风 (Bright Campus) — Front-view riding toward camera, duty student pass, phone crowd & toast!
 *  W05: Galgame 美术风 (Galgame Art) — Visual novel sakura scroll, pelican & heroine tachie, auto-cursor choice!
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
  steppedTime,
  starPoints,
  hash1,
  typeText,
} from '../core/math.js';
import { renderStamp } from '../core/stamps.js';
import { renderEvolvingLetter, renderOrigamiDove, renderTitleCard } from '../core/motifs.js';
import {
  drawW01CollagePelican,
  drawW02RailwayPelican,
  drawW03FantasyPelican,
  drawW04CampusPelican,
  drawW05GalgamePelican,
} from './pelicans.js';

// ============================================================================
// WORLD 01: 红黑拼贴风 (Red-Black Collage)
// ============================================================================
export function renderW01Collage(ctx, world) {
  const { u, localBeat, beatPulse } = ctx;
  // Stepped 6fps cutout cadence for the pelican!
  const uStep = steppedTime(u, 6);
  const ride = evalRideProfile(u, [
    [0, 1.15],
    [2.1, 1.15],
    [2.35, 0.25], // dramatic freeze-slow as letters fly & stamp slams
    [3.85, 0.25],
    [4.15, 1.35],
    [6.0, 1.45],
  ]);
  const wheelR = 40 * 1.18;
  const dist = ride.distance(wheelR, 1.1);
  // Diagonal sprint line from bottom-left (220, 880) up-right to (1720, 290)
  const diagAngle = -21.5;
  const diagProgress = clamp(0.12 + dist / 1850, 0, 1.15);
  const px = lerp(190, 1740, diagProgress);
  const py = lerp(890, 275, diagProgress);
  const poseIdx = Math.floor(uStep * 6) % 3;

  // Flying ransom headline characters 「急件·鹈鹕」 blowing from placards into center diagonal [2.0..3.1]
  const chars = ['急', '件', '·', '鹈', '鹕'];
  const origins = [
    [180, 960],
    [1680, 920],
    [960, 80],
    [1750, 180],
    [160, 220],
  ];
  const flyP = smoothstep(2.0, 2.85, u);

  // Huge red stamp slamming down onto letter from off-screen [3.05..3.55]
  const stampP = clamp((u - 3.05) / 0.32);
  const stampScale = stampP > 0 ? lerp(3.4, 1.0, easeOutCubic(stampP)) : 0;
  const slamShake = u >= 3.35 && u < 3.65 ? Math.sin((u - 3.35) * 90) * Math.exp(-(u - 3.35) * 14) * 14 : 0;

  // Diagonal split inset panel alternating close-up / wide beat cuts
  const showInset = (u > 0.7 && u < 1.95) || (u > 4.2 && u < 5.35);
  const insetZoom = u > 4.2 ? 'wheel' : 'beak';

  // Radial starburst lines strictly red/black/white
  let rays = '';
  for (let i = 0; i < 18; i++) {
    const a1 = (i * 20 * Math.PI) / 180;
    const a2 = ((i * 20 + 8) * Math.PI) / 180;
    rays += `<polygon points="1040,520 ${f(1040 + Math.cos(a1) * 1500)},${f(520 + Math.sin(a1) * 1500)} ${f(1040 + Math.cos(a2) * 1500)},${f(520 + Math.sin(a2) * 1500)}" fill="${i % 2 === 0 ? '#D91E2A' : '#18171B'}" opacity="0.45"/>`;
  }

  // Cheering crowd silhouettes holding placards along bottom-right rooftop ridge
  let crowd = '';
  for (let i = 0; i < 7; i++) {
    const cx = 420 + i * 210;
    const cy = 965 - i * 48;
    const wave = Math.sin(localBeat * Math.PI + i * 1.1) * 12;
    const blown = u > 2.0 ? 1 : 0;
    crowd += `<g transform="translate(${cx},${cy})">
      <circle cx="0" cy="-58" r="22" fill="#0D0D0F"/>
      <polygon points="-28,60 -20,-34 20,-34 30,60" fill="#0D0D0F"/>
      <line x1="16" y1="-20" x2="${f(34 + wave)}" y2="-112" stroke="#0D0D0F" stroke-width="8"/>
      <g transform="translate(${f(34 + wave)},-126) rotate(${f(wave * 0.8 - 10)})">
        <polygon points="-44,-28 48,-24 44,26 -48,22" fill="#F5F2EB" stroke="#0D0D0F" stroke-width="4"/>
        ${
          !blown
            ? `<text x="0" y="9" text-anchor="middle" fill="#D91E2A" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="24">${chars[i % 5]}</text>`
            : `<line x1="-26" y1="0" x2="26" y2="0" stroke="#D91E2A" stroke-width="4" stroke-dasharray="6 4"/>`
        }
      </g>
    </g>`;
  }

  return `
    <g transform="translate(${f(slamShake)},${f(slamShake * 0.6)})">
      <!-- Strictly Red / Black / White Collage Base -->
      <rect width="1920" height="1080" fill="#0D0D0F"/>
      ${rays}

      <!-- Torn-paper stark red & white diagonal panels -->
      <polygon points="-40,180 1960,-80 1960,460 -40,720" fill="#D91E2A"/>
      <polygon points="-40,705 160,675 340,715 580,660 880,695 1190,635 1510,670 1960,595 1960,1120 -40,1120" fill="#F5F2EB"/>
      <!-- Sharp jagged black rooftop skyline silhouette -->
      <polygon points="0,780 130,620 260,660 360,510 510,590 650,430 820,520 980,360 1160,450 1320,290 1520,380 1720,200 1920,280 1920,1080 0,1080"
        fill="#0D0D0F" opacity="0.24"/>

      <!-- Diagonal Sprint Track Strip -->
      <polygon points="-120,970 1980,145 2040,260 -60,1095" fill="#0D0D0F"/>
      <line x1="-80" y1="1015" x2="2010" y2="195" stroke="#F5F2EB" stroke-width="6" stroke-dasharray="36 22"/>

      <!-- Giant Decorative Collage Stars -->
      <polygon points="${starPoints(1680, 155, 68 + beatPulse * 14, 28, 5, -18)}" fill="#F5F2EB" stroke="#0D0D0F" stroke-width="5"/>
      <polygon points="${starPoints(230, 340, 52 + beatPulse * 10, 22, 5, 14)}" fill="#0D0D0F" stroke="#F5F2EB" stroke-width="4"/>

      <!-- Cheering Crowd with Placards -->
      ${crowd}

      <!-- Pelican Sprinting Diagonally Up-Right in Stepped Cutout Poses! -->
      <g transform="translate(${f(px)},${f(py)}) rotate(${diagAngle})">
        ${drawW01CollagePelican({
          x: 0,
          y: 0,
          scale: 1.18,
          wheelRad: ride.wheelRad(1.1),
          poseIdx,
          showLetter: true,
        })}
      </g>

      <!-- Diagonal Split Inset Panel (Close-up Action Cut!) -->
      ${
        showInset
          ? `<g transform="translate(1310,630) rotate(-6)">
               <polygon points="-24,-18 540,-34 516,320 -36,336" fill="#0D0D0F"/>
               <polygon points="-10,-8 524,-22 504,304 -20,318" fill="#F5F2EB" stroke="#D91E2A" stroke-width="8"/>
               <clipPath id="clip-w01-inset"><polygon points="0,2 512,-10 494,292 -8,304"/></clipPath>
               <g clip-path="url(#clip-w01-inset)">
                 <rect x="-20" y="-20" width="560" height="340" fill="#D91E2A"/>
                 ${
                   insetZoom === 'beak'
                     ? drawW01CollagePelican({ x: 165, y: 390, scale: 2.35, wheelRad: ride.wheelRad(1.1), poseIdx, showLetter: false })
                     : drawW01CollagePelican({ x: 350, y: 145, scale: 2.25, wheelRad: ride.wheelRad(1.1), poseIdx, showLetter: true })
                 }
               </g>
               <text x="20" y="34" fill="#F5F2EB" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="22" letter-spacing="3">CLOSE-UP // CUT</text>
             </g>`
          : ''
      }

      <!-- Event Bar 2: Flying Ransom-Note Characters Forming 「急件·鹈鹕」 -->
      ${
        u >= 1.95
          ? `<g>
               ${chars
                 .map((ch, idx) => {
                   const tx = 580 + idx * 145;
                   const ty = 435 - idx * 46;
                   const cx = lerp(origins[idx][0], tx, easeOutBack(flyP, 1.35));
                   const cy = lerp(origins[idx][1], ty, easeOutBack(flyP, 1.35));
                   const rot = lerp((idx - 2) * 58, (idx % 2 === 0 ? -9 : 7), flyP);
                   const bg = idx % 2 === 0 ? '#0D0D0F' : '#F5F2EB';
                   const fg = idx % 2 === 0 ? '#F5F2EB' : '#D91E2A';
                   return `<g transform="translate(${f(cx)},${f(cy)}) rotate(${f(rot)})">
                     <rect x="-56" y="-56" width="112" height="112" fill="${bg}" stroke="${idx % 2 === 0 ? '#F5F2EB' : '#0D0D0F'}" stroke-width="5"/>
                     <text x="0" y="24" text-anchor="middle" fill="${fg}" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="70">${ch}</text>
                   </g>`;
                 })
                 .join('')}
             </g>`
          : ''
      }

      <!-- Giant Red Stamp Slamming onto Featured Collage Letter! -->
      ${
        stampP > 0
          ? `<g transform="translate(1280,580) rotate(-10)">
               <rect x="-155" y="-102" width="310" height="204" fill="#F5F2EB" stroke="#0D0D0F" stroke-width="7"/>
               <polyline points="-155,-102 0,14 155,-102" fill="none" stroke="#0D0D0F" stroke-width="5"/>
               ${renderStamp(1, { x: 24, y: 8, scale: 1.75 * stampScale, rot: -12 })}
             </g>`
          : ''
      }

      <!-- Hidden Origami Courier Dove (Red-Black Cutout Edition) -->
      ${renderOrigamiDove({
        x: 1620 - u * 40,
        y: 340,
        scale: 0.9,
        beat: localBeat,
        fill: '#F5F2EB',
        accent: '#D91E2A',
        stroke: '#0D0D0F',
      })}

      ${renderTitleCard(world, u, 'collage')}
    </g>
  `;
}

// ============================================================================
// WORLD 02: 星际列车风 (Interstellar Railway)
// ============================================================================
export function renderW02Railway(ctx, world) {
  const { u, localBeat } = ctx;
  const ride = evalRideProfile(u, [
    [0, 1.35],
    [1.8, 1.15],
    [2.2, 0.95], // matches exact train speed side-by-side!
    [4.4, 0.95],
    [4.8, 1.4],
    [6.0, 1.5],
  ]);
  const wheelR = 38 * 1.1;
  const dist = ride.distance(wheelR, 1.15);

  // Train rides steady left-to-right while camera tracks alongside!
  const trainX = lerp(900, 1080, smoothstep(0, 6, u));
  // Pelican catches up from left to ride right beside the vestibule!
  const pelX = lerp(260, 810, easeOutCubic(clamp(u / 1.9))) + (u > 4.4 ? (u - 4.4) * 520 : 0);
  const trackY = 678;

  // Multi-layer parallax starfield
  let stars = '';
  for (let i = 0; i < 65; i++) {
    const layer = (i % 3) + 1;
    const sx = (((hash1(i * 11.3) * 2200 - dist * (0.06 * layer)) % 2040) + 2040) % 2040 - 60;
    const sy = 50 + hash1(i * 23.7) * 760;
    const r = layer === 3 ? 2.8 : layer === 2 ? 1.8 : 1.1;
    const twinkle = 0.55 + 0.45 * Math.sin(localBeat * Math.PI + i);
    stars += `<circle cx="${f(sx)}" cy="${f(sy)}" r="${r}" fill="${i % 5 === 0 ? '#F4C96B' : '#EBF4FF'}" opacity="${f(twinkle)}"/>`;
  }

  // Stardust ribbon trailing from pelican's spinning wheels!
  let stardust = '';
  for (let i = 0; i < 16; i++) {
    const dx = i * 24 + ((dist * 0.9) % 24);
    const dy = Math.sin(i * 1.4 + u * 5) * 14;
    const op = clamp(1 - i / 16) * 0.85;
    stardust += `<polygon points="${starPoints(pelX - 75 - dx, trackY - 4 + dy, 7 - i * 0.3, 3, 4)}" fill="${i % 2 === 0 ? '#F4C96B' : '#90D5FF'}" opacity="${f(op)}"/>`;
  }

  // Passengers leaning forward to the warm train windows staring at the pelican!
  const lean = smoothstep(1.6, 2.5, u);
  let trainCars = '';
  for (let c = 0; c < 3; c++) {
    const cx = trainX - 240 + c * 390;
    trainCars += `<g transform="translate(${f(cx)},${trackY - 196})">
      <rect x="0" y="0" width="368" height="148" rx="14" fill="#131C3E" stroke="#F4C96B" stroke-width="3"/>
      <rect x="8" y="10" width="352" height="18" fill="#1E2D5E"/>
      <line x1="0" y1="120" x2="368" y2="120" stroke="#F4C96B" stroke-width="2.5"/>
      <!-- Warm glowing passenger windows -->
      ${[0, 1, 2, 3]
        .map((w) => {
          const wx = 26 + w * 84;
          const pLean = lean * (1 + (w % 2) * 0.3);
          return `<g transform="translate(${wx},38)">
            <rect x="0" y="0" width="64" height="66" rx="10" fill="#FFE099" stroke="#F4C96B" stroke-width="2.2" filter="url(#f-glow)"/>
            <!-- Passenger silhouette leaning eagerly toward window -->
            <circle cx="${f(32 - pLean * 12)}" cy="${f(34 + pLean * 4)}" r="12" fill="#2A1F38"/>
            <path d="M${f(14 - pLean * 8)},66 Q${f(32 - pLean * 10)},42 ${f(50 - pLean * 8)},66 Z" fill="#2A1F38"/>
            <circle cx="${f(27 - pLean * 12)}" cy="${f(33 + pLean * 4)}" r="2" fill="#FFF8DD"/>
          </g>`;
        })
        .join('')}
      <!-- Train Bogie Wheels -->
      <circle cx="62" cy="158" r="16" fill="#0B1126" stroke="#F4C96B" stroke-width="2.5"/>
      <circle cx="306" cy="158" r="16" fill="#0B1126" stroke="#F4C96B" stroke-width="2.5"/>
    </g>`;
  }

  // Event Bar 2: Conductor leans out of front vestibule, punches a STAR HOLE & inserts ticket!
  const punchReach = smoothstep(2.1, 2.7, u) * (1 - smoothstep(4.2, 4.7, u));
  const punchSnap = smoothstep(2.85, 3.05, u);
  const ticketSlide = smoothstep(3.25, 3.9, u);

  return `
    <!-- Deep Starry Cosmos -->
    <rect width="1920" height="1080" fill="url(#g-space)"/>
    ${stars}

    <!-- Distant Ringed Planet & Constellation Lines -->
    <g transform="translate(1520,255)" opacity="0.9">
      <circle cx="0" cy="0" r="96" fill="#1F2E62" stroke="#F4C96B" stroke-width="2"/>
      <path d="M-85,-32 Q0,-65 85,-22" fill="none" stroke="#90D5FF" stroke-width="1.5" opacity="0.5"/>
      <ellipse cx="0" cy="4" rx="168" ry="34" fill="none" stroke="#F4C96B" stroke-width="3" transform="rotate(-16)"/>
      <ellipse cx="0" cy="4" rx="142" ry="26" fill="none" stroke="#90D5FF" stroke-width="1.4" stroke-dasharray="10 6" transform="rotate(-16)"/>
    </g>

    <!-- Star-Chart Celestial Astrolabe & Route HUD Overlay -->
    <g stroke="#F4C96B" fill="none" opacity="0.34">
      <circle cx="960" cy="540" r="460" stroke-width="1.2" stroke-dasharray="8 8"/>
      <circle cx="960" cy="540" r="680" stroke-width="1"/>
      <polyline points="210,270 360,210 510,260 660,175 820,235" stroke-width="1.4"/>
      <circle cx="210" cy="270" r="4" fill="#F4C96B"/>
      <circle cx="360" cy="210" r="5" fill="#F4C96B"/>
      <circle cx="510" cy="260" r="4" fill="#90D5FF"/>
      <circle cx="660" cy="175" r="5" fill="#F4C96B"/>
    </g>

    <!-- Station Sign Plaque top-right -->
    <g transform="translate(1390,48)">
      <rect x="0" y="0" width="460" height="68" rx="6" fill="rgba(8,14,34,0.82)" stroke="#F4C96B" stroke-width="2"/>
      <text x="24" y="29" fill="#90D5FF" font-family="'DejaVu Sans Mono',monospace" font-size="13" letter-spacing="2">ORBITAL LINE 02 // EXPRESS</text>
      <text x="24" y="54" fill="#FFF8E2" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="22">星海驿站 ──▶ 下一画风</text>
    </g>

    <!-- Luminous Starlight Elevated Rail -->
    <line x1="0" y1="${trackY + 46}" x2="1920" y2="${trackY + 46}" stroke="#90D5FF" stroke-width="12" opacity="0.28" filter="url(#f-glow)"/>
    <line x1="0" y1="${trackY + 46}" x2="1920" y2="${trackY + 46}" stroke="#F4C96B" stroke-width="3.5"/>
    <line x1="0" y1="${trackY + 62}" x2="1920" y2="${trackY + 62}" stroke="#F4C96B" stroke-width="1.5" stroke-dasharray="28 18" stroke-dashoffset="${f(dist * 0.9)}" opacity="0.7"/>

    <!-- Interstellar Express Train -->
    ${trainCars}

    <!-- Conductor leaning out of front vestibule with golden ticket punch! -->
    ${
      punchReach > 0.02
        ? `<g transform="translate(${f(trainX - 245 - punchReach * 42)},${trackY - 122})">
             <!-- Conductor cap & uniform silhouette -->
             <path d="M22,80 C16,20 8,-6 -16,-14 L18,-20 L38,80 Z" fill="#1E2C5E" stroke="#F4C96B" stroke-width="2"/>
             <circle cx="-16" cy="-24" r="16" fill="#FFE6B8"/>
             <path d="M-34,-34 L6,-38 L2,-48 L-30,-46 Z" fill="#131C3E" stroke="#F4C96B" stroke-width="2"/>
             <!-- Outstretched arm holding brass star-puncher -->
             <line x1="-14" y1="-4" x2="${f(-76 * punchReach)}" y2="${f(10 * punchReach)}" stroke="#1E2C5E" stroke-width="11" stroke-linecap="round"/>
             <g transform="translate(${f(-82 * punchReach)},${f(12 * punchReach)})">
               <rect x="-14" y="-8" width="24" height="16" rx="4" fill="#F4C96B" stroke="#7A5310" stroke-width="2"/>
               ${punchSnap > 0.4 ? `<polygon points="${starPoints(-14, 0, 14, 6, 5)}" fill="#FFF8C4" filter="url(#f-glow)"/>` : ''}
             </g>
           </g>`
        : ''
    }

    <!-- Stardust trail + Pelican Riding Parallel to the Interstellar Train -->
    ${stardust}
    ${drawW02RailwayPelican({
      x: pelX,
      y: trackY,
      scale: 1.12,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.15),
      showLetter: true,
      worldNum: punchSnap > 0.5 ? 3 : 2,
    })}

    <!-- Highlight Inset Card: Star-Punched Envelope + Golden Ticket 「终点站：下一种画法」 -->
    ${
      punchSnap > 0.05
        ? `<g transform="translate(960,895)" opacity="${f(smoothstep(2.85, 3.1, u) * (1 - smoothstep(5.2, 5.7, u)))}">
             <rect x="-350" y="-88" width="700" height="156" rx="12" fill="rgba(8,14,34,0.9)" stroke="#F4C96B" stroke-width="2.5"/>
             ${renderEvolvingLetter({
               x: -205,
               y: -10,
               scale: 1.1,
               rot: -4,
               worldNum: 3,
               hasStarHole: true,
               fill: '#13204A',
               stroke: '#F4C96B',
               stampTint: '#90D5FF',
             })}
             ${renderStamp(2, { x: -245, y: -28, scale: 0.9, glow: true })}
             <!-- Golden Star Ticket sliding neatly into view! -->
             <g transform="translate(${f(lerp(280, 95, easeOutBack(ticketSlide, 1.3)))},-10)">
               <path d="M-210,-48 L195,-48 L195,-14 A14,14 0 0,0 195,14 L195,48 L-210,48 L-210,14 A14,14 0 0,0 -210,-14 Z"
                 fill="url(#g-gold)" stroke="#5E3E0B" stroke-width="2.5"/>
               <line x1="-150" y1="-44" x2="-150" y2="44" stroke="#7A5310" stroke-width="1.6" stroke-dasharray="5 4"/>
               <polygon points="${starPoints(-180, 0, 14, 6, 5)}" fill="#0A1026"/>
               <text x="18" y="-12" text-anchor="middle" fill="#2A1C05" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="13" letter-spacing="2">INTERSTELLAR TICKET</text>
               <text x="18" y="22" text-anchor="middle" fill="#0D1530" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="25">终点站：下一种画法</text>
             </g>
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Gold Star-Wire Edition) -->
    ${renderOrigamiDove({
      x: 420 + u * 60,
      y: 255,
      scale: 0.85,
      beat: localBeat,
      fill: '#13204A',
      accent: '#F4C96B',
      stroke: '#F4C96B',
    })}

    ${renderTitleCard(world, u, 'starplate')}
  `;
}

// ============================================================================
// WORLD 03: 奇幻冒险金饰风 (Fantasy Adventure)
// ============================================================================
export function renderW03Fantasy(ctx, world) {
  const { u, localBeat } = ctx;
  // Two distinct shots!
  // Shot A (u < 3.65): High panoramic bird's-eye vista of grassland, castle & cliffside knight checkpoint!
  // Shot B (u >= 3.65): Rear-side close-follow GLIDING shot soaring over the sunlit emerald lake with escort birds!
  const isGlidingShot = u >= 3.65;

  const ride = evalRideProfile(u, [
    [0, 1.0],
    [1.85, 1.0],
    [2.1, 0.0], // Halted by sentinel knight's raised halberd!
    [2.95, 0.0],
    [3.15, 1.35], // Launches off the cliff!
    [6.0, 1.35],
  ]);

  // Knight kneeling animation after seeing the envelope [2.55 .. 3.0]
  const kneel = smoothstep(2.55, 2.95, u);
  const sealProg = smoothstep(2.6, 2.95, u);

  // Ornate Golden Filigree Fantasy Frame + 4 Elemental Corner Symbols (Wind/Sun/Water/Earth)
  const goldFrame = `
    <g pointer-events="none">
      <rect x="24" y="24" width="1872" height="1032" rx="18" fill="none" stroke="url(#g-gold)" stroke-width="10"/>
      <rect x="40" y="40" width="1840" height="1000" rx="10" fill="none" stroke="#FFF4C2" stroke-width="2" opacity="0.8"/>
      <!-- 4 Corner Elemental Medallions -->
      <g transform="translate(68,68)">
        <circle cx="0" cy="0" r="32" fill="#1C3A5E" stroke="url(#g-gold)" stroke-width="4"/>
        <path d="M-12,-4 Q0,-18 12,-4 Q0,4 -12,-4 M-10,8 Q0,0 14,8" fill="none" stroke="#7AE8FF" stroke-width="3" stroke-linecap="round"/>
      </g>
      <g transform="translate(1852,68)">
        <circle cx="0" cy="0" r="32" fill="#5E231C" stroke="url(#g-gold)" stroke-width="4"/>
        <polygon points="${starPoints(0, 0, 16, 7, 6)}" fill="#FFE066"/>
      </g>
      <g transform="translate(68,1012)">
        <circle cx="0" cy="0" r="32" fill="#1E5238" stroke="url(#g-gold)" stroke-width="4"/>
        <path d="M0,-14 Q14,-2 0,14 Q-14,-2 0,-14 Z" fill="#78E89A"/>
      </g>
      <g transform="translate(1852,1012)">
        <circle cx="0" cy="0" r="32" fill="#1B4670" stroke="url(#g-gold)" stroke-width="4"/>
        <path d="M0,-15 C10,-2 13,6 0,15 C-13,6 -10,-2 0,-15 Z" fill="#6CC8FF"/>
      </g>
    </g>
  `;

  if (!isGlidingShot) {
    // SHOT A: High-Altitude Panoramic Vista (Pelican small winding up cliff path to Knight)
    const pathT = clamp(ride.s / 2.25);
    const px = lerp(240, 1260, pathT) + (u > 3.0 ? (u - 3.0) * 620 : 0);
    const py = lerp(740, 596, pathT) + Math.sin(pathT * Math.PI * 2) * 32 - (u > 3.25 ? (u - 3.25) * 140 : 0);
    const pScale = lerp(0.54, 0.86, pathT);
    const gliderOpen = smoothstep(3.15, 3.6, u);

    return `
      <!-- Bright Fantasy Sky -->
      <rect width="1920" height="1080" fill="url(#g-fantasy-sky)"/>
      <!-- Fluffy Cel Clouds -->
      <g fill="#FFFFFF" opacity="0.9">
        <ellipse cx="380" cy="210" rx="135" ry="48"/><ellipse cx="470" cy="195" rx="95" ry="42"/>
        <ellipse cx="1480" cy="185" rx="165" ry="54"/><ellipse cx="1370" cy="205" rx="105" ry="38"/>
      </g>
      <!-- Distant Royal White Castle & Turquoise Lake -->
      <g transform="translate(1420,420)">
        <rect x="-85" y="-50" width="170" height="90" fill="#FFFDF5" stroke="#8A9AB5" stroke-width="2"/>
        <rect x="-62" y="-120" width="38" height="110" fill="#FFFDF5" stroke="#8A9AB5" stroke-width="2"/>
        <polygon points="-70,-120 -43,-172 -16,-120" fill="#2A7CE0"/>
        <rect x="20" y="-138" width="42" height="128" fill="#FFFDF5" stroke="#8A9AB5" stroke-width="2"/>
        <polygon points="10,-138 41,-195 72,-138" fill="#D63B3B"/>
        <rect x="-18" y="-96" width="36" height="90" fill="#F4F0E2" stroke="#8A9AB5" stroke-width="2"/>
        <polygon points="-24,-96 0,-142 24,-96" fill="#2A7CE0"/>
      </g>
      <!-- Sparkling Azure Valley Lake -->
      <ellipse cx="1480" cy="790" rx="520" ry="185" fill="#3BA7F0"/>
      <ellipse cx="1510" cy="765" rx="340" ry="70" fill="#7FD7FF" opacity="0.45"/>
      <!-- Rolling Emerald Grasslands & Cliff Promontory -->
      <path d="M0,620 Q360,480 840,560 Q1140,610 1560,645 L1460,1080 L0,1080 Z" fill="#63C464"/>
      <path d="M0,710 Q480,610 1050,640 L1520,660 L1410,1080 L0,1080 Z" fill="#46A64F"/>
      <!-- Winding Golden Dirt Road toward Cliff Edge -->
      <path d="M0,840 Q420,690 760,720 T1525,650" fill="none" stroke="#F0D89C" stroke-width="64" stroke-linecap="round"/>
      <path d="M0,840 Q420,690 760,720 T1525,650" fill="none" stroke="#DFC078" stroke-width="4" stroke-dasharray="18 16"/>

      <!-- Sentinel Cliff Knight (Raises Halberd -> Kneels on One Knee in Salute!) -->
      <g transform="translate(1410,630)">
        <!-- Knight armor & blue plume -->
        <g transform="translate(0,${f(kneel * 28)})">
          <rect x="-20" y="${f(-88 + kneel * 16)}" width="40" height="58" rx="8" fill="#DCE5F2" stroke="#2B3648" stroke-width="3"/>
          <path d="M-20,-74 L20,-74 L0,-44 Z" fill="#2A7CE0"/>
          <circle cx="0" cy="${f(-106 + kneel * 14)}" r="19" fill="#DCE5F2" stroke="#2B3648" stroke-width="3"/>
          <rect x="-14" y="${f(-110 + kneel * 14)}" width="28" height="7" fill="#2B3648"/>
          <path d="M0,${f(-124 + kneel * 14)} Q26,${f(-144 + kneel * 14)} 40,${f(-116 + kneel * 14)}" fill="none" stroke="#D63B3B" stroke-width="9" stroke-linecap="round"/>
          <!-- Kneeling vs standing legs -->
          ${
            kneel > 0.5
              ? `<path d="M-12,-14 L-32,8 L-4,8 M10,-14 L26,2 L16,12" stroke="#7A8CA6" stroke-width="11" stroke-linecap="round" fill="none"/>`
              : `<line x1="-10" y1="-26" x2="-12" y2="18" stroke="#7A8CA6" stroke-width="11" stroke-linecap="round"/>
                 <line x1="10" y1="-26" x2="12" y2="18" stroke="#7A8CA6" stroke-width="11" stroke-linecap="round"/>`
          }
          <!-- Gleaming Halberd: blocks path diagonally, then tilts respectfully aside! -->
          <g transform="translate(-26,-42) rotate(${f(lerp(-58, 36, kneel))})">
            <line x1="0" y1="68" x2="0" y2="-135" stroke="#6E4724" stroke-width="6"/>
            <polygon points="0,-142 12,-112 0,-104 -18,-122" fill="#F2F7FF" stroke="#2B3648" stroke-width="2.4"/>
          </g>
        </g>
        <!-- Speech bubble "通行证!" -> "请进!" -->
        ${
          u > 1.85 && u < 3.1
            ? `<g transform="translate(-28,-178)">
                 <rect x="-78" y="-32" width="156" height="48" rx="14" fill="#FFFDF5" stroke="#B88224" stroke-width="3"/>
                 <text x="0" y="0" text-anchor="middle" fill="#2B3648" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="22">${kneel > 0.4 ? '请通行！' : '出示通行证!'}</text>
               </g>`
            : ''
        }
      </g>

      <!-- Pelican Riding & Holding Up Letter -> Launching Off Cliff! -->
      ${drawW03FantasyPelican({
        x: px,
        y: py,
        scale: pScale,
        pedalRad: ride.pedalRad,
        wheelRad: ride.wheelRad(1.1),
        glider: gliderOpen,
        windPhase: u,
        showLetter: true,
        worldNum: 3,
      })}

      <!-- Gold-Crest Wax Seal Popup when Knight salutes -->
      ${
        sealProg > 0.05
          ? `<g transform="translate(1150,410) scale(${f(easeOutBack(sealProg, 1.6))})">
               ${renderStamp(3, { x: 0, y: 0, scale: 1.25, glow: true })}
             </g>`
          : ''
      }

      ${goldFrame}
      ${renderTitleCard(world, u, 'fantasy')}
    `;
  }

  // SHOT B (u >= 3.65): Side-Rear Soaring Hang-Glider Follow Shot Over Sunlit Lake!
  const gT = clamp((u - 3.65) / 2.35);
  const glideX = lerp(480, 1520, gT);
  const glideY = 470 + Math.sin(gT * Math.PI * 1.4) * -55;

  // V-Formation of White Sky-Birds Escorting the Gliding Pelican!
  const birds = [
    [220, -90, 0.9],
    [160, 70, 0.85],
    [-210, -110, 0.78],
    [320, -15, 1.0],
    [-160, 95, 0.72],
  ];
  const birdSvg = birds
    .map(([bx, by, bs], idx) => {
      const flap = Math.sin(localBeat * Math.PI * 2 + idx * 1.3) * 18;
      return `<g transform="translate(${f(glideX + bx)},${f(glideY + by)}) scale(${bs})">
        <path d="M-32,${f(-flap)} Q-10,-16 0,0 Q10,-16 32,${f(-flap)}" fill="none" stroke="#FFFFFF" stroke-width="5.5" stroke-linecap="round"/>
        <path d="M-32,${f(-flap)} Q-10,-16 0,0 Q10,-16 32,${f(-flap)}" fill="none" stroke="#2B3648" stroke-width="2" stroke-linecap="round"/>
      </g>`;
    })
    .join('');

  return `
    <!-- Expansive High-Sky Aerial Lake Panorama -->
    <rect width="1920" height="1080" fill="url(#g-fantasy-sky)"/>
    <!-- Sunlit Sea of Clouds Below & Shimmering Lake -->
    <rect x="0" y="650" width="1920" height="430" fill="#2F9AE8"/>
    <ellipse cx="${f(1150 - gT * 380)}" cy="820" rx="680" ry="90" fill="#82DBFF" opacity="0.45"/>
    <path d="M0,660 Q320,560 660,640 T1380,620 T1920,660 L1920,730 L0,730 Z" fill="#54B85B"/>
    <!-- Speed Wind Ribbons -->
    <g stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" opacity="0.55">
      <line x1="${f(1800 - gT * 1400)}" y1="260" x2="${f(1520 - gT * 1400)}" y2="260"/>
      <line x1="${f(2100 - gT * 1600)}" y1="540" x2="${f(1740 - gT * 1600)}" y2="540"/>
      <line x1="${f(1950 - gT * 1500)}" y1="740" x2="${f(1660 - gT * 1500)}" y2="740"/>
    </g>

    <!-- Escort Sky-Birds + Hidden Origami Dove joining the V-Formation! -->
    ${birdSvg}
    ${renderOrigamiDove({
      x: glideX + 250,
      y: glideY - 145,
      scale: 0.95,
      beat: localBeat,
      fill: '#FFF6DC',
      accent: '#E5B952',
      stroke: '#7A5310',
    })}

    <!-- Pelican Soaring with Full Unfurled Golden Hang-Glider! -->
    <g transform="translate(${f(glideX)},${f(glideY)}) rotate(${f(-6 + Math.sin(u * 4) * 3)})">
      ${drawW03FantasyPelican({
        x: 0,
        y: 0,
        scale: 1.28,
        pedalRad: ride.pedalRad,
        wheelRad: ride.wheelRad(1.1),
        glider: 1.0,
        windPhase: u * 1.4,
        showLetter: true,
        worldNum: 3,
      })}
      ${renderStamp(3, { x: 112, y: -90, scale: 0.85, rot: -10, glow: true })}
    </g>

    ${goldFrame}
    ${renderTitleCard(world, u, 'fantasy')}
  `;
}

// ============================================================================
// WORLD 04: 清爽蓝白校园风 (Bright Campus)
// ============================================================================
export function renderW04Campus(ctx, world) {
  const { u, localBeat } = ctx;
  // Front-facing slight high-angle view of the gleaming white school gate:
  // Pelican rides straight TOWARD the camera (growing cleanly in Z-perspective)!
  const ride = evalRideProfile(u, [
    [0, 1.0],
    [1.7, 1.0],
    [1.95, 0.0], // Halted at school gate by duty student!
    [3.35, 0.0],
    [3.6, 1.25], // Cleared with visitor stamp — rides forward past camera!
    [6.0, 1.4],
  ]);

  const zProg = clamp(ride.s / 4.2);
  const pelScale = lerp(0.42, 1.85, zProg * zProg * 0.65 + zProg * 0.35);
  const pelY = lerp(520, 920, zProg);
  const pelX = 960 + Math.sin(zProg * Math.PI * 2) * 18;

  // Monorail gliding across elevated skybridge in background
  const monoX = lerp(-420, 2180, u / 6);

  // Dismissal bell rings at u = 1.6..2.4
  const bellWave = u >= 1.55 && u < 2.55 ? (u - 1.55) : -1;

  // Duty student steps in to inspect [1.8 .. 3.4], stamps Visitor Pass at u = 2.85
  const dutyStep = smoothstep(1.7, 2.1, u) * (1 - smoothstep(3.4, 3.8, u));
  const stampPop = smoothstep(2.75, 3.05, u);

  // Students surge out raising smartphones snapping photos [3.2 .. 5.8]!
  const crowdProg = smoothstep(3.15, 3.85, u);
  const toastProg = smoothstep(3.85, 4.25, u);

  let phoneCrowd = '';
  if (crowdProg > 0.01) {
    const spots = [
      [250, 760, 0.95],
      [420, 790, 1.05],
      [580, 735, 0.85],
      [1350, 740, 0.88],
      [1520, 790, 1.06],
      [1690, 765, 0.96],
    ];
    phoneCrowd = spots
      .map(([sx, sy, sc], idx) => {
        const flash = Math.sin(localBeat * Math.PI * 2 + idx * 1.9) > 0.72;
        const slideX = idx < 3 ? lerp(sx - 240, sx, easeOutCubic(crowdProg)) : lerp(sx + 240, sx, easeOutCubic(crowdProg));
        return `<g transform="translate(${f(slideX)},${sy}) scale(${sc})">
          <!-- Cute uniform student silhouette -->
          <path d="M-28,110 L-22,12 L22,12 L28,110 Z" fill="#FFFFFF" stroke="#2AA8FF" stroke-width="3"/>
          <polygon points="-14,12 14,12 0,44" fill="#2AA8FF"/>
          <circle cx="0" cy="-16" r="22" fill="#FFE6D4" stroke="#173859" stroke-width="2.6"/>
          <path d="M-24,-18 C-24,-44 24,-44 24,-18 Z" fill="#264066"/>
          <!-- Raised arm holding smartphone taking photo! -->
          <line x1="${idx < 3 ? 20 : -20}" y1="22" x2="${idx < 3 ? 46 : -46}" y2="-28" stroke="#FFFFFF" stroke-width="10" stroke-linecap="round"/>
          <rect x="${idx < 3 ? 38 : -54}" y="-52" width="18" height="30" rx="4" fill="#173859" stroke="#2AA8FF" stroke-width="2"/>
          ${flash ? `<polygon points="${starPoints(idx < 3 ? 47 : -45, -42, 22, 6, 4)}" fill="#FFFFFF" filter="url(#f-glow)"/>` : ''}
        </g>`;
      })
      .join('');
  }

  return `
    <!-- Bright Clear Academy Sky -->
    <rect width="1920" height="1080" fill="url(#g-campus-sky)"/>
    <!-- Gleaming White Academy Buildings & Clock Tower -->
    <g fill="#FFFFFF" stroke="#B6DEF8" stroke-width="2.5">
      <rect x="110" y="210" width="440" height="320" rx="10"/>
      <rect x="1370" y="190" width="440" height="340" rx="10"/>
      <rect x="860" y="120" width="200" height="390" rx="10"/>
    </g>
    <!-- Academy Clock Face + Bell Chime Waves -->
    <circle cx="960" cy="210" r="46" fill="#F4FAFF" stroke="#2AA8FF" stroke-width="4"/>
    <line x1="960" y1="210" x2="960" y2="180" stroke="#173859" stroke-width="4" stroke-linecap="round"/>
    <line x1="960" y1="210" x2="982" y2="218" stroke="#FF7A59" stroke-width="3.5" stroke-linecap="round"/>
    ${
      bellWave >= 0
        ? `<circle cx="960" cy="210" r="${f(54 + bellWave * 190)}" fill="none" stroke="#FFFFFF" stroke-width="4" opacity="${f(clamp(1 - bellWave))}"/>
           <circle cx="960" cy="210" r="${f(54 + bellWave * 120)}" fill="none" stroke="#2AA8FF" stroke-width="3" opacity="${f(clamp(1 - bellWave))}"/>`
        : ''
    }

    <!-- Elevated Skybridge & Sleek White Monorail -->
    <rect x="0" y="346" width="1920" height="22" fill="#E3F3FF" stroke="#85C9FA" stroke-width="2"/>
    <g transform="translate(${f(monoX)},298)">
      <rect x="0" y="0" width="460" height="48" rx="22" fill="#FFFFFF" stroke="#2AA8FF" stroke-width="3"/>
      <rect x="24" y="12" width="412" height="16" rx="6" fill="#2AA8FF" opacity="0.82"/>
    </g>

    <!-- Front Perspective Bright Avenue & Gleaming School Gate -->
    <polygon points="780,520 1140,520 1660,1080 260,1080" fill="#F8FCFF"/>
    <polygon points="948,520 972,520 1005,1080 915,1080" fill="#D5EEFF"/>
    <!-- Left & right white gate pillars -->
    <rect x="640" y="425" width="76" height="210" rx="8" fill="#FFFFFF" stroke="#2AA8FF" stroke-width="3.5"/>
    <rect x="1204" y="425" width="76" height="210" rx="8" fill="#FFFFFF" stroke="#2AA8FF" stroke-width="3.5"/>
    <rect x="664" y="468" width="28" height="110" rx="4" fill="#2AA8FF"/>
    <text x="678" y="514" text-anchor="middle" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="18">学</text>
    <text x="678" y="544" text-anchor="middle" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="18">园</text>

    <!-- Duty Student Stepping Out with Armband & Stamp! -->
    ${
      dutyStep > 0.02
        ? `<g transform="translate(${f(lerp(1270, 1110, dutyStep))},690)">
             <path d="M-32,120 L-24,8 L24,8 L32,120 Z" fill="#FFFFFF" stroke="#1E7AC7" stroke-width="3"/>
             <rect x="12" y="28" width="16" height="22" rx="3" fill="#FF7A59"/>
             <circle cx="0" cy="-22" r="24" fill="#FFE6D4" stroke="#173859" stroke-width="2.6"/>
             <path d="M-26,-24 C-26,-52 26,-52 26,-24 Z" fill="#173859"/>
             <!-- Raised halt hand / stamp hand -->
             <line x1="-22" y1="24" x2="-74" y2="${f(stampPop > 0.2 ? 6 : -14)}" stroke="#1E7AC7" stroke-width="11" stroke-linecap="round"/>
             <rect x="-92" y="-12" width="26" height="34" rx="4" fill="#2AA8FF"/>
           </g>`
        : ''
    }

    <!-- Pelican Riding Straight Toward the Camera with Pale-Blue Halo! -->
    ${drawW04CampusPelican({
      x: pelX,
      y: pelY,
      scale: pelScale,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.1),
      showLetter: true,
      worldNum: 4,
    })}

    <!-- Rounded Pale-Blue Visitor Stamp Flash -->
    ${
      stampPop > 0.05 && u < 4.8
        ? `<g transform="translate(960,460) scale(${f(easeOutBack(stampPop, 1.5))})">
             ${renderStamp(4, { x: 0, y: 0, scale: 1.45, rot: -6 })}
           </g>`
        : ''
    }

    <!-- Students Swarming Out Raising Phones! -->
    ${phoneCrowd}

    <!-- Clean Rounded Translucent Game-UI Status Pill (Top-Right) -->
    <g transform="translate(1480,44)" filter="url(#f-card-shadow)">
      <rect x="0" y="0" width="376" height="68" rx="34" fill="rgba(255,255,255,0.88)" stroke="#2AA8FF" stroke-width="2"/>
      <circle cx="38" cy="34" r="14" fill="#2CE89B"/>
      <text x="66" y="30" fill="#173859" font-family="'DejaVu Sans',sans-serif" font-weight="800" font-size="14">GATE CHECK // CLEAR</text>
      <text x="66" y="51" fill="#2AA8FF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="700" font-size="16">${stampPop > 0.4 ? '已盖访客章 · 放行' : '放学执勤中…'}</text>
    </g>

    <!-- Chat Toast Notification Corner:「鹈鹕骑车来送信了」 -->
    ${
      toastProg > 0.01
        ? `<g transform="translate(${f(lerp(1960, 1340, easeOutBack(toastProg, 1.25)))},870)" filter="url(#f-card-shadow)">
             <rect x="0" y="0" width="520" height="114" rx="26" fill="rgba(255,255,255,0.95)" stroke="#2AA8FF" stroke-width="3"/>
             <circle cx="56" cy="57" r="32" fill="#E3F3FF" stroke="#2AA8FF" stroke-width="2.5"/>
             <text x="56" y="66" text-anchor="middle" fill="#2AA8FF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="26">校</text>
             <text x="108" y="44" fill="#2AA8FF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="800" font-size="18">学园速报 · 刚刚</text>
             <text x="108" y="82" fill="#173859" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="28">「鹈鹕骑车来送信了」</text>
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Campus Sky-Blue Edition) -->
    ${renderOrigamiDove({
      x: 340 + u * 50,
      y: 270,
      scale: 0.85,
      beat: localBeat,
      fill: '#FFFFFF',
      accent: '#2AA8FF',
      stroke: '#1E7AC7',
    })}

    ${renderTitleCard(world, u, 'campus')}
  `;
}

// ============================================================================
// WORLD 05: Galgame 美术风 (Galgame Art)
// ============================================================================
export function renderW05Galgame(ctx, world) {
  const { u, localBeat } = ctx;
  // Gentle horizontal background scroll of sunlit sakura hillside & school gate
  const bgPan = -u * 42;
  // Pelican tachie gentle cycling bob
  const pelBob = Math.sin(localBeat * Math.PI * 2) * 8;

  // Heroine enters right [0.6..1.3]
  const heroIn = easeOutCubic(clamp((u - 0.55) / 0.65));
  const heroX = lerp(1880, 1380, heroIn);

  // Dialogue text types char-by-char [1.1 .. 2.4]
  const line1 = '……那个，这封信是给我的吗？';
  const typed = typeText(line1, (u - 1.05) / 1.3);

  // Choices pop up [2.35 .. 4.15]: "是的" vs "不是，借过"
  const choiceOpen = smoothstep(2.35, 2.65, u) * (1 - smoothstep(4.25, 4.55, u));
  // Cursor glides autonomously onto 「不是，借过」 and clicks at u = 3.55!
  const cursorP = easeInOutCubic(clamp((u - 2.65) / 0.78));
  const cursorX = lerp(1180, 990, cursorP);
  const cursorY = lerp(630, 504, cursorP);
  const clicked = u >= 3.48;
  const pout = u >= 3.6;

  // Sakura heart seal appears after choice [4.3 .. 5.8]
  const heartSeal = smoothstep(4.35, 4.75, u);

  // Floating sakura petals
  let petals = '';
  for (let i = 0; i < 24; i++) {
    const px = (((hash1(i * 7.3) * 2100 - u * 160 + Math.sin(u * 2 + i) * 40) % 2040) + 2040) % 2040 - 60;
    const py = (((hash1(i * 19.1) * 1100 + u * 85) % 1120) + 1120) % 1120 - 40;
    const rot = (u * 70 + i * 37) % 360;
    petals += `<ellipse cx="${f(px)}" cy="${f(py)}" rx="11" ry="6" fill="#FFB3C9" opacity="0.82" transform="rotate(${f(rot)} ${f(px)} ${f(py)})"/>`;
  }

  return `
    <!-- Soft Luminous Sakura Hillside Background Slowly Panning -->
    <rect width="1920" height="1080" fill="url(#g-galgame-sky)"/>
    <g transform="translate(${f(bgPan)},0)">
      <!-- Distant sunlit pastel town & school roof -->
      <path d="M-80,680 L220,560 L660,590 L1180,520 L1760,570 L2360,520 L2360,1080 L-80,1080 Z" fill="#F2DCE8"/>
      <!-- School gate & brick wall along sakura slope -->
      <polygon points="0,780 2360,640 2360,1080 0,1080" fill="#EAD5CF"/>
      <polygon points="0,740 2360,600 2360,650 0,790" fill="#F7EAE5" stroke="#D9B7C4" stroke-width="3"/>
      <!-- Lush Pink Cherry Blossom Trees -->
      <g fill="#FFB8CE" opacity="0.92">
        <circle cx="240" cy="280" r="190"/><circle cx="420" cy="240" r="150"/>
        <circle cx="1140" cy="220" r="180"/><circle cx="1360" cy="250" r="170"/>
        <circle cx="1880" cy="260" r="210"/>
      </g>
      <g fill="#FFDCE8" opacity="0.78">
        <circle cx="290" cy="250" r="110"/><circle cx="1220" cy="195" r="120"/><circle cx="1820" cy="220" r="130"/>
      </g>
      <!-- Soft Sunbeam Rays -->
      <polygon points="620,0 840,0 540,1080 220,1080" fill="#FFFFFF" opacity="0.16"/>
      <polygon points="1040,0 1220,0 920,1080 680,1080" fill="#FFFFFF" opacity="0.12"/>
    </g>

    ${petals}

    <!-- Left Tachie: Half-Body Anime Pelican -->
    ${drawW05GalgamePelican({
      x: 470,
      y: 660,
      scale: 1.32,
      bob: pelBob,
      expression: pout ? 'cool' : clicked ? 'sweat' : 'calm',
      showLetter: true,
      worldNum: 5,
    })}

    <!-- Right Tachie: Anime Heroine (switches to puffed-cheek pout after 「不是，借过」!) -->
    <g transform="translate(${f(heroX)},650) scale(1.26)">
      <!-- Long chestnut hair back -->
      <path d="M-92,-160 C-112,-40 -122,60 -116,160 L116,160 C122,60 112,-40 92,-160 Z" fill="#5E3542" stroke="#361E29" stroke-width="3"/>
      <!-- Sailor uniform shoulders + pink scarf ribbon -->
      <path d="M-98,160 C-94,50 -70,4 -36,-10 L36,-10 C70,4 94,50 98,160 Z" fill="#FFFFFF" stroke="#361E29" stroke-width="3"/>
      <polygon points="-58,-2 58,-2 38,62 -38,62" fill="#3B5382" stroke="#361E29" stroke-width="2.5"/>
      <polygon points="-14,34 14,34 24,78 0,66 -24,78" fill="#FF739B" stroke="#361E29" stroke-width="2.2"/>
      <!-- Neck & Delicate Anime Face -->
      <rect x="-15" y="-44" width="30" height="40" rx="12" fill="#FFE8DE" stroke="#361E29" stroke-width="2.4"/>
      <path d="M-54,-120 C-56,-56 -24,-24 0,-22 C24,-24 56,-56 54,-120 C54,-166 -54,-166 -54,-120 Z"
        fill="#FFF0E8" stroke="#361E29" stroke-width="2.8"/>
      <!-- Bangs & Hair Ribbon -->
      <path d="M-64,-126 C-62,-182 62,-182 64,-126 L44,-106 L28,-132 L8,-102 L-10,-134 L-32,-104 L-48,-130 Z"
        fill="#6B3C4B" stroke="#361E29" stroke-width="2.8"/>
      <polygon points="36,-168 70,-184 62,-146" fill="#FF85A6" stroke="#361E29" stroke-width="2.2"/>
      <!-- Expressive Anime Eyes -->
      <g>
        <ellipse cx="-24" cy="-84" rx="10" ry="${pout ? 10 : 13}" fill="#6E3B5E"/>
        <circle cx="-26" cy="-88" r="3.6" fill="#FFFFFF"/>
        <ellipse cx="24" cy="-84" rx="10" ry="${pout ? 10 : 13}" fill="#6E3B5E"/>
        <circle cx="22" cy="-88" r="3.6" fill="#FFFFFF"/>
        ${
          pout
            ? `<!-- Adorable Puffed-Cheek Sulking Expression! -->
               <path d="M-36,-102 L-12,-96 M36,-102 L12,-96" stroke="#361E29" stroke-width="3.2" stroke-linecap="round"/>
               <ellipse cx="-38" cy="-64" rx="16" ry="11" fill="#FF9EB8" opacity="0.72"/>
               <ellipse cx="38" cy="-64" rx="16" ry="11" fill="#FF9EB8" opacity="0.72"/>
               <path d="M-10,-52 Q0,-58 10,-52" fill="none" stroke="#8C3E54" stroke-width="3" stroke-linecap="round"/>
               <!-- Cute anger cross mark -->
               <path d="M56,-142 Q64,-134 56,-126 M72,-142 Q64,-134 72,-126" fill="none" stroke="#FF4F7B" stroke-width="3.2" stroke-linecap="round"/>`
            : `<!-- Gentle Hopeful Expression -->
               <path d="M-36,-102 Q-24,-108 -12,-102 M12,-102 Q24,-108 36,-102" fill="none" stroke="#361E29" stroke-width="2.8"/>
               <ellipse cx="-32" cy="-66" rx="10" ry="5" fill="#FF9EB8" opacity="0.45"/>
               <ellipse cx="32" cy="-66" rx="10" ry="5" fill="#FF9EB8" opacity="0.45"/>
               <path d="M-6,-52 Q0,-46 6,-52" fill="none" stroke="#8C3E54" stroke-width="2.6" stroke-linecap="round"/>`
        }
      </g>
    </g>

    <!-- Visual Novel Choice Overlay Buttons (Auto-Cursor Selects 「不是，借过」!) -->
    ${
      choiceOpen > 0.02
        ? `<g opacity="${f(choiceOpen)}">
             <!-- Option 1: 是的 -->
             <g transform="translate(960,396)">
               <rect x="-250" y="-36" width="500" height="72" rx="36" fill="rgba(255,255,255,0.88)" stroke="#FF85A6" stroke-width="3"/>
               <text x="0" y="10" text-anchor="middle" fill="#5E2942" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="28">是的</text>
             </g>
             <!-- Option 2: 不是，借过 (Highlighted & Clicked!) -->
             <g transform="translate(960,498) scale(${clicked ? 1.05 : 1})">
               <rect x="-250" y="-36" width="500" height="72" rx="36"
                 fill="${clicked ? '#FF739B' : 'rgba(255,255,255,0.94)'}" stroke="${clicked ? '#FFFFFF' : '#FF85A6'}" stroke-width="4" filter="url(#f-card-shadow)"/>
               <text x="0" y="10" text-anchor="middle" fill="${clicked ? '#FFFFFF' : '#5E2942'}" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="29">不是，借过</text>
             </g>
             <!-- Autonomous Mouse Pointer Cursor -->
             <g transform="translate(${f(cursorX)},${f(cursorY)})">
               <polygon points="0,0 0,38 11,28 22,44 29,40 18,24 32,22" fill="#FFFFFF" stroke="#2B2436" stroke-width="3"/>
               ${clicked ? `<circle cx="0" cy="0" r="24" fill="none" stroke="#FFE166" stroke-width="4" opacity="0.9"/>` : ''}
             </g>
           </g>`
        : ''
    }

    <!-- Translucent Visual Novel Dialogue Box & Nameplate -->
    <g transform="translate(150,765)">
      <!-- Nameplate -->
      <rect x="28" y="-44" width="248" height="54" rx="27" fill="#FF85A6" stroke="#FFFFFF" stroke-width="3"/>
      <text x="152" y="-8" text-anchor="middle" fill="#FFFFFF" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="26">${pout ? '樱坂 葵 (鼓脸)' : '樱坂 葵'}</text>
      <!-- Main frosted glass textbox -->
      <rect x="0" y="0" width="1620" height="235" rx="26" fill="rgba(255,248,252,0.86)" stroke="#FF9EB8" stroke-width="3.5" filter="url(#f-card-shadow)"/>
      <text x="64" y="96" fill="#4A2036" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="40" letter-spacing="2">
        ${pout ? '「哼！什么嘛……那至少贴上樱花封口贴再走啦！」' : `「${typed}」`}
      </text>
      <!-- Classic VN mini controls bottom-right -->
      <text x="1555" y="206" text-anchor="end" fill="#C76A88" font-family="'DejaVu Sans',sans-serif" font-weight="700" font-size="16" letter-spacing="3">AUTO   SKIP   LOG   SAVE</text>
      <polygon points="1540,140 1564,140 1552,158" fill="#FF739B" opacity="${f(0.5 + 0.5 * Math.sin(localBeat * Math.PI * 2))}"/>
    </g>

    <!-- Sakura Heart Seal Sticker Applied in Bar 3! -->
    ${
      heartSeal > 0.05
        ? `<g transform="translate(960,550) scale(${f(easeOutBack(heartSeal, 1.6))})">
             ${renderStamp(5, { x: 0, y: 0, scale: 1.55, rot: 8, glow: true })}
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Sakura Pastel Edition) -->
    ${renderOrigamiDove({
      x: 840 + u * 26,
      y: 205,
      scale: 0.82,
      beat: localBeat,
      fill: '#FFF4F8',
      accent: '#FF85A6',
      stroke: '#7A465C',
    })}

    ${renderTitleCard(world, u, 'galgame')}
  `;
}
