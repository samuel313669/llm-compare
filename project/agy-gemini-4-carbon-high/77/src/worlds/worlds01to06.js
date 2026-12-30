// Worlds 01 - 06 Pure SVG Scene Renderers
// 01 Red-Black Collage | 02 Interstellar Railway | 03 Fantasy Adventure
// 04 Bright Campus     | 05 Galgame Art          | 06 Chibi Isometric Town

import {
  clamp,
  lerp,
  smoothstep,
  easeOutCubic,
  easeOutBack,
  easeInOutCubic,
  integrateRide,
  SPEED_PROFILES,
  hash01,
  f1,
} from '../data/timeline.js';
import { renderStyledPelican } from '../svg/pelicans.js';
import { renderPostmark, renderWorldLetter } from '../svg/stamps.js';

// ============================================================================
// 4.1 红黑拼贴风 (Red-Black Collage) - Strictly #e6192e, #0d0d0d, #f7f5f0
// ============================================================================
export function renderWorld01(u) {
  const kin = integrateRide(u, SPEED_PROFILES.slowMoHighlight, {
    totalDistPx: 1750,
    wheelRadius: 40,
    quantizeFps: 8,
  });

  // Diagonal sprint from bottom-left (180, 920) to top-right (1740, 290)
  const px = lerp(160, 1760, kin.progress);
  const py = lerp(935, 310, kin.progress);

  // Flying placard characters converging diagonally at u in [1.9 .. 2.8]
  const scatterT = smoothstep(1.85, 2.65, u);
  const chars = ['急', '件', '·', '鹈', '鹕'];
  const startOffsets = [
    [-620, -340, -65],
    [540, -380, 72],
    [-420, 420, 48],
    [680, 310, -52],
    [0, -490, 95],
  ];
  let flyingCharsSvg = '';
  if (u >= 1.82) {
    chars.forEach((ch, idx) => {
      const [ox, oy, orot] = startOffsets[idx];
      const tx = 650 + idx * 124;
      const ty = 250 - idx * 24;
      const cx = lerp(tx + ox, tx, easeOutBack(scatterT, 1.3));
      const cy = lerp(ty + oy, ty, easeOutCubic(scatterT));
      const rot = lerp(orot, -12, easeOutCubic(scatterT));
      const bgCol = idx % 2 === 0 ? '#0d0d0d' : '#e6192e';
      flyingCharsSvg += `
        <g transform="translate(${f1(cx)},${f1(cy)}) rotate(${f1(rot)})">
          <polygon points="-50,-54 52,-48 48,52 -54,46" fill="#f7f5f0" stroke="#0d0d0d" stroke-width="4" />
          <polygon points="-44,-46 45,-42 42,44 -46,40" fill="${bgCol}" />
          <text x="0" y="18" text-anchor="middle" font-size="60" font-weight="900" fill="#f7f5f0" font-family="sans-serif">${ch}</text>
        </g>`;
    });
  }

  // Giant Red Stamp slamming down from offscreen onto envelope at u in [3.15 .. 3.9]
  const slamT = smoothstep(3.1, 3.42, u);
  const stampRetract = smoothstep(4.05, 4.55, u);
  const stamped = u >= 3.4;
  const shakeX = u >= 3.38 && u <= 3.65 ? Math.sin(u * 90) * 14 : 0;
  const shakeY = u >= 3.38 && u <= 3.65 ? Math.cos(u * 85) * 14 : 0;

  // Alternate diagonal split panels (close-up inset in Bar 2!)
  const insetShow = smoothstep(1.4, 1.75, u) * (1 - smoothstep(4.5, 4.85, u));

  return `
    <g transform="translate(${f1(shakeX)},${f1(shakeY)})">
      <!-- Strictly Red, Black, White background collage -->
      <rect width="1920" height="1080" fill="#0d0d0d" />
      <!-- Giant red diagonal slash band & white torn paper strips -->
      <polygon points="0,680 1920,40 1920,540 0,1080" fill="#e6192e" />
      <polygon points="0,715 1920,82 1920,122 0,765" fill="#f7f5f0" />
      <polygon points="0,1035 1920,490 1920,535 0,1080" fill="#f7f5f0" />

      <!-- Radiating speed bursts & jagged stars -->
      <g fill="#f7f5f0" opacity="0.9">
        <polygon points="290,280 315,340 380,340 326,378 346,442 290,402 234,442 254,378 200,340 265,340" />
        <polygon points="1590,710 1610,758 1662,758 1620,788 1635,838 1590,808 1545,838 1560,788 1518,758 1570,758" fill="#e6192e" />
      </g>

      <!-- Razor-sharp angular city rooftop silhouettes along bottom -->
      <polygon points="0,1080 0,890 120,810 190,880 310,740 430,850 560,700 670,820 840,660 960,790 1150,610 1290,750 1490,570 1660,700 1830,520 1920,610 1920,1080"
               fill="#0d0d0d" stroke="#f7f5f0" stroke-width="4" />

      <!-- Crowd of Cutout Citizens Holding Placards Parting the Way! -->
      ${[0, 1, 2, 3, 4, 5]
        .map((i) => {
          const cx = 330 + i * 235;
          const cy = 910 - i * 82;
          const partShift = smoothstep(0.8 + i * 0.35, 1.4 + i * 0.35, u) * (i % 2 === 0 ? -36 : 36);
          const placardEmpty = u >= 1.95;
          return `
            <g transform="translate(${f1(cx)},${f1(cy + partShift)}) rotate(-18)">
              <!-- Silhouette citizen -->
              <polygon points="-24,0 -16,-66 16,-66 24,0" fill="#0d0d0d" stroke="#f7f5f0" stroke-width="3" />
              <circle cx="0" cy="-84" r="15" fill="#0d0d0d" stroke="#f7f5f0" stroke-width="3" />
              <!-- Raised Placard -->
              <line x1="16" y1="-54" x2="26" y2="-135" stroke="#f7f5f0" stroke-width="4" />
              <polygon points="-14,-175 64,-182 60,-130 -18,-125" fill="${i % 2 === 0 ? '#f7f5f0' : '#e6192e'}" stroke="#0d0d0d" stroke-width="3.5" />
              ${
                !placardEmpty
                  ? `<text x="23" y="-145" text-anchor="middle" font-size="24" font-weight="900" fill="${i % 2 === 0 ? '#0d0d0d' : '#f7f5f0'}">${chars[i % 5]}</text>`
                  : ''
              }
            </g>`;
        })
        .join('')}

      <!-- Diagonal Split Panel Close-Up Inset (alternating near/far collage framing) -->
      ${
        insetShow > 0.02
          ? `<g opacity="${f1(insetShow)}" transform="translate(1355, 815) rotate(-14) scale(${f1(lerp(0.8, 1, insetShow))})">
               <polygon points="-290,-150 280,-170 260,150 -310,165" fill="#f7f5f0" stroke="#0d0d0d" stroke-width="8" />
               <polygon points="-274,-136 264,-154 246,136 -294,150" fill="#e6192e" />
               <g transform="translate(-20, 30) scale(1.65)">
                 ${renderWorldLetter(1, { stamped })}
               </g>
               <text x="-245" y="-96" font-size="24" font-weight="900" fill="#f7f5f0" font-family="sans-serif">CLOSE-UP // 急件特写</text>
             </g>`
          : ''
      }

      <!-- Diagonal Ramp Track & Sprinting Cutout Pelican -->
      <g transform="translate(${f1(px)},${f1(py)}) rotate(-19.5)">
        ${renderStyledPelican(1, kin, { u, scale: 1.32, hasLetter: true, stamped })}
      </g>

      <!-- Wind Lines blowing placard characters into the diagonal headline -->
      ${
        u >= 1.75 && u <= 3.1
          ? `<g stroke="#f7f5f0" stroke-width="4" fill="none" opacity="${f1(1 - smoothstep(2.6, 3.1, u))}">
               <path d="M120,420 Q560,260 1120,210" stroke-dasharray="36 18" />
               <path d="M240,560 Q760,340 1340,260" stroke="#0d0d0d" stroke-dasharray="48 20" />
             </g>`
          : ''
      }

      ${flyingCharsSvg}

      <!-- Giant Offscreen Red Stamp Slamming Down! -->
      ${
        slamT > 0.01 && stampRetract < 0.99
          ? `<g transform="translate(${f1(px + 68)}, ${f1(lerp(-320, py - 140, easeOutCubic(slamT)) - stampRetract * 420)}) rotate(-18)">
               <rect x="-54" y="-280" width="108" height="230" fill="#0d0d0d" stroke="#f7f5f0" stroke-width="5" />
               <polygon points="-96,-54 96,-54 108,8 -108,8" fill="#e6192e" stroke="#0d0d0d" stroke-width="6" />
               <text x="0" y="-14" text-anchor="middle" font-size="36" font-weight="900" fill="#f7f5f0">急件方章</text>
               ${
                 stamped && u < 3.85
                   ? `<g stroke="#f7f5f0" stroke-width="5">
                        <line x1="-130" y1="10" x2="-190" y2="-25" /><line x1="130" y1="10" x2="190" y2="-25" />
                        <line x1="-125" y1="30" x2="-195" y2="45" /><line x1="125" y1="30" x2="195" y2="45" />
                      </g>`
                   : ''
               }
             </g>`
          : ''
      }

      <!-- World 01 Poster Cutout Title Card -->
      <g transform="translate(88, 98) rotate(-4)">
        <polygon points="-14,-48 486,-56 474,56 -24,48" fill="#f7f5f0" stroke="#0d0d0d" stroke-width="6" />
        <polygon points="-4,-38 472,-44 462,44 -12,38" fill="#0d0d0d" />
        <rect x="10" y="-26" width="66" height="52" fill="#e6192e" />
        <text x="43" y="11" text-anchor="middle" font-size="32" font-weight="900" fill="#f7f5f0" font-family="sans-serif">01</text>
        <text x="94" y="-1" font-size="30" font-weight="900" fill="#f7f5f0" font-family="sans-serif" letter-spacing="2">红黑拼贴风</text>
        <text x="94" y="28" font-size="18" font-weight="900" fill="#e6192e" font-family="sans-serif" letter-spacing="3">RED-BLACK COLLAGE</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.2 星际列车风 (Interstellar Railway) - Star-Chart Navigation HUD & Parallax
// ============================================================================
export function renderWorld02(u) {
  const kin = integrateRide(u, SPEED_PROFILES.steadyCruise, {
    totalDistPx: 1900,
    wheelRadius: 38,
  });

  // 3-layer parallax stars
  let starsFar = '';
  let starsNear = '';
  for (let i = 0; i < 42; i++) {
    const sx = ((hash01(i * 7.1) * 2200 - u * 45) % 2100 + 2100) % 2100 - 90;
    const sy = hash01(i * 13.3) * 980 + 40;
    const r = 1.0 + hash01(i * 3.7) * 1.8;
    starsFar += `<circle cx="${f1(sx)}" cy="${f1(sy)}" r="${f1(r)}" fill="#d8ecff" opacity="${f1(0.45 + 0.45 * Math.sin(u * 3 + i))}" />`;
  }
  for (let i = 0; i < 18; i++) {
    const sx = ((hash01(i * 19.7 + 5) * 2200 - u * 155) % 2100 + 2100) % 2100 - 90;
    const sy = hash01(i * 23.1 + 2) * 960 + 50;
    starsNear += `<circle cx="${f1(sx)}" cy="${f1(sy)}" r="2.6" fill="#ffd479" opacity="0.85" />`;
  }

  // Pelican catches up to train and rides side-by-side in lateral tracking shot
  const pelicanX = lerp(420, 1140, smoothstep(0, 2.2, u)) + smoothstep(4.2, 6.0, u) * 420;
  const pelicanY = 748 + Math.sin(pelicanX * 0.0024) * 26;
  const trainX = lerp(640, 560, smoothstep(0, 6.0, u));

  // Conductor leans out at u in [2.1 .. 4.3], punches star hole at u = 2.9, inserts ticket at u = 3.5!
  const conductorOut = smoothstep(2.0, 2.55, u) * (1 - smoothstep(4.3, 4.8, u));
  const punched = u >= 2.9;
  const ticketFly = smoothstep(3.25, 3.95, u);

  return `
    <g>
      <rect width="1920" height="1080" fill="url(#grad-star-sky)" />
      ${starsFar}

      <!-- Distant Ringed Planet & Nebula Arcs -->
      <g transform="translate(${f1(1470 - u * 18)}, 245)">
        <circle cx="0" cy="0" r="96" fill="#1e2f6e" stroke="#ffd479" stroke-width="1.5" opacity="0.85" />
        <ellipse cx="0" cy="0" rx="178" ry="38" transform="rotate(-18)" fill="none" stroke="#ffd479" stroke-width="2.4" opacity="0.72" />
        <ellipse cx="0" cy="0" rx="152" ry="29" transform="rotate(-18)" fill="none" stroke="#6ee7ff" stroke-width="1.2" stroke-dasharray="8 6" />
      </g>

      <!-- Star-Chart Astrolabe HUD Grid & Constellation Lines -->
      <g stroke="#ffd479" fill="none" opacity="0.34">
        <circle cx="960" cy="540" r="430" stroke-width="1.2" stroke-dasharray="10 8" />
        <circle cx="960" cy="540" r="560" stroke-width="0.9" />
        <line x1="80" y1="540" x2="1840" y2="540" stroke-width="0.8" stroke-dasharray="4 8" />
        <polyline points="290,220 420,165 535,235 640,180" stroke="#6ee7ff" stroke-width="1.5" />
      </g>
      <g fill="#ffd479" opacity="0.8">
        <circle cx="290" cy="220" r="4" /><circle cx="420" cy="165" r="4.5" /><circle cx="535" cy="235" r="4" /><circle cx="640" cy="180" r="4" />
      </g>

      <!-- Interstellar Express Train Running Along Upper Luminous Track -->
      <path d="M-60,645 Q960,595 1980,645" fill="none" stroke="#6ee7ff" stroke-width="5" filter="url(#flt-glow)" />
      <g transform="translate(${f1(trainX)}, 470)">
        <!-- Art-Deco Space Train Carriages -->
        <rect x="-520" y="0" width="470" height="152" rx="18" fill="#101b42" stroke="#ffd479" stroke-width="2.6" />
        <path d="M-20,0 H530 C595,0 635,55 650,152 H-20 Z" fill="#132152" stroke="#ffd479" stroke-width="3" />
        <line x1="-510" y1="112" x2="635" y2="112" stroke="#ffd479" stroke-width="2" />
        <!-- Warm Illuminated Passenger Windows + Curious Passengers Crowding to Watch! -->
        ${[-450, -330, -210, 40, 165, 290, 415]
          .map((wx, idx) => {
            const lean = smoothstep(1.0 + idx * 0.18, 1.7 + idx * 0.18, u);
            return `
              <g transform="translate(${wx}, 32)">
                <rect x="0" y="0" width="88" height="58" rx="10" fill="#ffcf77" stroke="#ffd479" stroke-width="2" />
                <!-- Passenger silhouette pressing close to window to watch pelican! -->
                <g transform="translate(${f1(44 + lean * 12)}, ${f1(56 - lean * 10)})" opacity="${f1(0.45 + lean * 0.5)}">
                  <circle cx="0" cy="-24" r="11" fill="#2c1d11" />
                  <path d="M-16,2 C-14,-14 14,-14 16,2 Z" fill="#2c1d11" />
                </g>
              </g>`;
          })
          .join('')}

        <!-- Vestibule Door & Conductor Leaning Out with Brass Ticket Puncher! -->
        <rect x="505" y="24" width="56" height="122" rx="6" fill="#091029" stroke="#ffd479" stroke-width="2" />
        ${
          conductorOut > 0.02
            ? `<g transform="translate(${f1(535 + conductorOut * 38)}, 86)">
                 <!-- Conductor in Star-Cap -->
                 <path d="M-18,36 L-8,-14 L18,-10 L36,28" fill="#1d3273" stroke="#ffd479" stroke-width="2.2" />
                 <circle cx="14" cy="-28" r="13" fill="#ffe1b8" stroke="#ffd479" stroke-width="1.8" />
                 <path d="M0,-36 H32 L26,-46 H4 Z" fill="#101b42" stroke="#ffd479" stroke-width="1.8" />
                 <!-- Extended Arm & Brass Ticket Pliers -->
                 <line x1="16" y1="-4" x2="58" y2="34" stroke="#ffd479" stroke-width="4" stroke-linecap="round" />
                 <g transform="translate(64, 38) rotate(${f1(punched && u < 3.25 ? 22 : 0)})">
                   <path d="M-8,-8 L16,-3 L16,5 L-8,8 Z" fill="#ffd479" />
                   ${
                     u >= 2.85 && u <= 3.3
                       ? `<polygon points="24,0 29,-12 34,0 46,0 36,8 40,20 29,12 18,20 22,8 12,0" fill="#ffd479" filter="url(#flt-glow)" />`
                       : ''
                   }
                 </g>
               </g>`
            : ''
        }
      </g>

      <!-- Foreground Glowing Pelican Track -->
      <path d="M-60,760 Q960,715 1980,760" fill="none" stroke="#ffd479" stroke-width="4" filter="url(#flt-glow)" />
      <path d="M-60,772 Q960,727 1980,772" fill="none" stroke="#6ee7ff" stroke-width="1.6" stroke-dasharray="18 14" />

      <!-- Astral Gold-Outline Pelican Riding Alongside Train -->
      <g transform="translate(${f1(pelicanX)}, ${f1(pelicanY)})">
        ${renderStyledPelican(2, kin, { u, scale: 1.26, hasLetter: true, stamped: punched })}
      </g>

      <!-- Golden Star-Ticket HUD Zoom Callout: 「终点站：下一种画法」 -->
      ${
        u >= 3.2
          ? `<g transform="translate(${f1(lerp(pelicanX + 40, 1460, easeOutCubic(ticketFly)))}, ${f1(lerp(pelicanY - 120, 885, easeOutCubic(ticketFly)))}) scale(${f1(lerp(0.35, 1.0, easeOutBack(ticketFly, 1.1)))})"
                opacity="${f1(smoothstep(3.2, 3.45, u))}">
               <rect x="-250" y="-58" width="500" height="116" rx="12" fill="#0d183b" stroke="#ffd479" stroke-width="3" />
               <circle cx="-250" cy="0" r="16" fill="#0b132e" stroke="#ffd479" stroke-width="2" />
               <circle cx="250" cy="0" r="16" fill="#0b132e" stroke="#ffd479" stroke-width="2" />
               <line x1="-165" y1="-56" x2="-165" y2="56" stroke="#ffd479" stroke-width="1.6" stroke-dasharray="6 5" />
               <g transform="translate(-206, 0) scale(0.95)">${renderPostmark(2)}</g>
               <text x="-140" y="-14" font-size="17" fill="#6ee7ff" font-family="monospace" letter-spacing="2">ASTRA RAIL EXPRESS // NO.02->03</text>
               <text x="-140" y="25" font-size="28" font-weight="800" fill="#ffd479" font-family="sans-serif">终点站：下一种画法</text>
             </g>`
          : ''
      }

      ${starsNear}

      <!-- Celestial Station Nameplate Title Card -->
      <g transform="translate(86, 86)">
        <rect x="0" y="0" width="520" height="94" rx="47" fill="rgba(9,16,44,0.86)" stroke="#ffd479" stroke-width="2.6" />
        <circle cx="48" cy="47" r="30" fill="none" stroke="#6ee7ff" stroke-width="1.8" />
        <text x="48" y="56" text-anchor="middle" font-size="26" font-weight="800" fill="#ffd479" font-family="monospace">02</text>
        <text x="98" y="43" font-size="28" font-weight="800" fill="#fff6db" font-family="sans-serif" letter-spacing="2">星际列车风</text>
        <text x="98" y="72" font-size="16" font-weight="700" fill="#6ee7ff" font-family="monospace" letter-spacing="2.5">INTERSTELLAR RAILWAY</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.3 奇幻冒险金饰风 (Fantasy Adventure) - High Overview -> Rear-Side Cliff Glider!
// ============================================================================
export function renderWorld03(u) {
  const isGlidingShot = u >= 3.35;
  const stamped = u >= 3.1;

  let sceneBody = '';
  if (!isGlidingShot) {
    // Shot A (u < 3.35s): High bird's-eye overview of emerald plains, distant castle, lake & cliff gate!
    const kin = integrateRide(
      u,
      [
        [0.0, 1.3],
        [1.55, 1.1],
        [1.95, 0.0], // Halted by cliff knight!
        [2.75, 0.0], // Shows letter, knight kneels!
        [2.95, 1.6],
        [3.35, 2.0], // Launches off cliff edge!
      ],
      { totalDistPx: 980, wheelRadius: 36 }
    );

    const tPath = kin.progress;
    const px = lerp(220, 1320, tPath);
    const py = 740 - Math.sin(tPath * Math.PI * 1.4) * 90 + tPath * 30;
    const knightKneel = smoothstep(2.42, 2.75, u);

    sceneBody = `
      <rect width="1920" height="1080" fill="url(#grad-fantasy-sky)" />
      <!-- Shimmering Lake Below the Cliff on Right -->
      <rect x="1150" y="520" width="770" height="560" fill="#3da5d9" />
      <path d="M1280,620 H1520 M1420,730 H1750 M1310,850 H1640" stroke="#9be8ff" stroke-width="4" stroke-linecap="round" opacity="0.65" />

      <!-- Distant Turreted White Castle & Mountain Peaks -->
      <polygon points="760,470 920,230 1090,470" fill="#89b0ae" />
      <polygon points="950,470 1140,185 1330,470" fill="#6c9a9e" />
      <g transform="translate(1090, 270)" fill="#fbf7ee" stroke="#5b6d7d" stroke-width="2">
        <rect x="-55" y="20" width="110" height="80" />
        <rect x="-72" y="-10" width="28" height="110" />
        <rect x="44" y="-10" width="28" height="110" />
        <rect x="-18" y="-36" width="36" height="136" />
        <polygon points="-76,-10 -58,-42 -40,-10" fill="#3b7dd8" />
        <polygon points="40,-10 58,-42 76,-10" fill="#3b7dd8" />
        <polygon points="-24,-36 0,-82 24,-36" fill="#d99b26" />
      </g>

      <!-- High Emerald Cliff & Winding Path -->
      <path d="M0,450 Q720,420 1355,545 L1295,1080 H0 Z" fill="#6fcf67" stroke="#3f8f42" stroke-width="4" />
      <path d="M1355,545 L1390,620 L1325,1080 L1295,1080 Z" fill="#8d775f" />
      <path d="M120,765 C460,620 790,820 1335,755" fill="none" stroke="#e9d3a3" stroke-width="58" stroke-linecap="round" />

      <!-- Cliff-Edge Guard Knight with Halberd (raises lance -> kneels cleanly!) -->
      <g transform="translate(1195, ${f1(735 + knightKneel * 18)})">
        <!-- Silver armor body -->
        <rect x="-16" y="${f1(-68 + knightKneel * 14)}" width="32" height="${f1(48 - knightKneel * 10)}" rx="6" fill="#cfd8e3" stroke="#394858" stroke-width="2.6" />
        <path d="M-18,-48 Q-42,-36 -48,-12" fill="#c0392b" stroke="#6e1b13" stroke-width="2" />
        <circle cx="0" cy="${f1(-84 + knightKneel * 14)}" r="15" fill="#dfe6ed" stroke="#394858" stroke-width="2.6" />
        <path d="M-14,${f1(-84 + knightKneel * 14)} H12" stroke="#394858" stroke-width="3.5" />
        <!-- Halberd Lance: horizontal block -> vertical salute! -->
        <g transform="translate(-8, ${f1(-52 + knightKneel * 14)}) rotate(${f1(lerp(-74, 6, easeInOutCubic(knightKneel)))})">
          <line x1="0" y1="36" x2="0" y2="-95" stroke="#6e4726" stroke-width="4.5" />
          <polygon points="0,-115 14,-85 0,-78 -8,-88" fill="#e8eef5" stroke="#394858" stroke-width="2" />
        </g>
      </g>

      <!-- Small Pelican Riding Winding Path Toward Cliff (High Wide Overview) -->
      <g transform="translate(${f1(px)}, ${f1(py)}) scale(0.68)">
        ${renderStyledPelican(3, kin, { u, hasLetter: true, stamped })}
        ${
          u >= 2.0 && u <= 2.85
            ? `<!-- Holding up golden scroll pass! -->
               <g transform="translate(88, -172) scale(1.15)">
                 <circle cx="0" cy="0" r="46" fill="#ffe680" opacity="0.45" />
                 ${renderWorldLetter(3, { stamped: true })}
               </g>`
            : ''
        }
      </g>`;
  } else {
    // Shot B (u >= 3.35s): Dramatic Rear-Quarter Chase Camera Soaring Over Lake with V-Flock of Birds!
    const gU = (u - 3.35) / 2.65;
    const bank = Math.sin(gU * Math.PI * 2) * 5;
    const glideX = lerp(640, 1080, easeOutCubic(gU));
    const glideY = lerp(470, 560, gU) + Math.sin(gU * 7) * 18;

    let flock = '';
    const birdOffsets = [
      [-260, -85],
      [-170, -45],
      [185, -55],
      [285, -98],
      [375, -142],
    ];
    birdOffsets.forEach(([bx, by], i) => {
      const flap = Math.sin(u * 11 + i * 1.1) * 16;
      flock += `
        <g transform="translate(${f1(glideX + bx)}, ${f1(glideY + by)})">
          <path d="M-28,${f1(flap)} Q-10,-12 0,0 Q10,-12 28,${f1(flap)}" fill="none" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" />
        </g>`;
    });

    sceneBody = `
      <rect width="1920" height="1080" fill="url(#grad-fantasy-sky)" />
      <!-- Sunlit Horizon Mountains & Expansive Shimmering Lake Below -->
      <polygon points="0,530 340,320 690,530" fill="#7fb5b5" />
      <polygon points="560,530 980,275 1380,530" fill="#6b9fa8" />
      <polygon points="1220,530 1640,310 1920,530" fill="#84b8b4" />
      <rect x="0" y="520" width="1920" height="560" fill="#2b95d6" />
      <ellipse cx="980" cy="760" rx="680" ry="140" fill="#6ad2ff" opacity="0.28" />
      <!-- Wind Streamlines Past Camera -->
      <g stroke="#ffffff" stroke-width="2.5" opacity="0.55" stroke-linecap="round">
        <line x1="180" y1="310" x2="480" y2="370" />
        <line x1="1580" y1="280" x2="1320" y2="355" />
        <line x1="250" y1="820" x2="620" y2="735" />
      </g>
      ${flock}
      <!-- Rear-Quarter Close Follow of Gliding Pelican & Bike -->
      <g transform="translate(${f1(glideX)}, ${f1(glideY)}) rotate(${f1(bank)}) scale(1.48)">
        ${renderStyledPelican(3, { wheelDeg: u * 120, crankRad: 0.4, speed: 0.3 }, { u, gliding: true, hasLetter: true, stamped: true })}
      </g>`;
  }

  // Ornate Golden Filigree Banner Border + Elemental Crest Icons
  return `
    <g>
      ${sceneBody}
      <!-- Golden Filigree Frame & Elemental Emblems -->
      <rect x="34" y="34" width="1852" height="1012" rx="18" fill="none" stroke="#f0c35b" stroke-width="7" />
      <rect x="48" y="48" width="1824" height="984" rx="12" fill="none" stroke="#fff0b8" stroke-width="2" />
      <!-- Corner Golden Filigree Flourishes -->
      ${[
        [34, 34, 1, 1],
        [1886, 34, -1, 1],
        [34, 1046, 1, -1],
        [1886, 1046, -1, -1],
      ]
        .map(
          ([cx, cy, sx, sy]) => `
          <g transform="translate(${cx},${cy}) scale(${sx},${sy})" fill="#f0c35b" stroke="#6e4a10" stroke-width="1.5">
            <path d="M0,0 H110 C75,16 55,34 44,58 C34,36 16,22 0,110 Z" />
            <circle cx="32" cy="32" r="10" fill="#46d29a" />
          </g>`
        )
        .join('')}

      <!-- Elemental Rune Badges Top-Right -->
      <g transform="translate(1540, 88)">
        ${[
          ['#46d29a', 'M0,-10 C8,-4 8,6 0,11 C-8,6 -8,-4 0,-10 Z'],
          ['#48b8ff', 'M0,-11 C7,0 10,5 0,12 C-10,5 -7,0 0,-11 Z'],
          ['#f4b942', 'M0,-12 L11,0 L0,12 L-11,0 Z'],
          ['#ff6b57', 'M0,-12 L8,8 L0,3 L-8,8 Z'],
        ]
          .map(
            ([col, d], idx) => `
            <g transform="translate(${idx * 64}, 0)">
              <circle cx="0" cy="0" r="22" fill="rgba(22,30,46,0.72)" stroke="#f0c35b" stroke-width="2.2" />
              <path d="${d}" fill="${col}" />
            </g>`
          )
          .join('')}
      </g>

      <!-- Ornate Fantasy Title Card -->
      <g transform="translate(106, 78)">
        <polygon points="0,0 530,0 560,46 530,92 0,92 -24,46" fill="rgba(28,36,54,0.86)" stroke="#f0c35b" stroke-width="3" />
        <text x="34" y="42" font-size="29" font-weight="800" fill="#fff4d2" font-family="serif" letter-spacing="3">03 · 奇幻冒险金饰风</text>
        <text x="36" y="72" font-size="16" font-weight="700" fill="#f0c35b" font-family="serif" letter-spacing="3">FANTASY ADVENTURE</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.4 清爽蓝白校园风 (Bright Campus) - Front Perspective Coming Toward Camera!
// ============================================================================
export function renderWorld04(u) {
  const kin = integrateRide(u, SPEED_PROFILES.stopAndGo, {
    totalDistPx: 1200,
    wheelRadius: 36,
  });

  // Pelican approaches straight toward viewer along Z-axis!
  const zProg = kin.progress;
  const pScale = lerp(0.42, 1.55, zProg);
  const py = lerp(585, 975, zProg);
  const px = 960 + Math.sin(zProg * Math.PI) * 18;

  const stamped = u >= 2.85;
  const gateOpen = smoothstep(3.0, 3.6, u);
  const studentsOut = smoothstep(3.15, 4.1, u);
  const toastPop = easeOutBack(smoothstep(3.45, 3.95, u), 1.3);

  return `
    <g>
      <rect width="1920" height="1080" fill="url(#grad-campus-sky)" />

      <!-- Elevated Monorail Viaduct & Passing Blue-White Light Rail in Background -->
      <rect x="0" y="258" width="1920" height="16" fill="#d7eaf8" stroke="#9ec7e6" stroke-width="2" />
      <g transform="translate(${f1(1600 - u * 240)}, 206)">
        <rect x="0" y="0" width="460" height="50" rx="14" fill="#ffffff" stroke="#2aa8ff" stroke-width="2.5" />
        <rect x="18" y="12" width="424" height="16" rx="4" fill="#77c9ff" />
        <line x1="0" y1="36" x2="460" y2="36" stroke="#2aa8ff" stroke-width="4" />
      </g>

      <!-- Clean White Modernist Academy Campus Buildings -->
      <g fill="#ffffff" stroke="#b6d8f2" stroke-width="2.4">
        <rect x="180" y="290" width="520" height="270" rx="8" />
        <rect x="1220" y="290" width="520" height="270" rx="8" />
        <rect x="680" y="220" width="560" height="310" rx="10" />
      </g>
      <!-- Glass Windows & School Clock Tower Emblem -->
      <circle cx="960" cy="310" r="42" fill="#eef8ff" stroke="#2aa8ff" stroke-width="4" />
      <path d="M960,310 V282 M960,310 L982,310" stroke="#2aa8ff" stroke-width="3.5" stroke-linecap="round" />
      ${
        u >= 1.75 && u <= 2.9
          ? `<!-- School Bell Chime Ripples -->
             <circle cx="960" cy="310" r="${f1(50 + ((u - 1.75) * 140) % 130)}" fill="none" stroke="#2aa8ff" stroke-width="3" opacity="0.55" />`
          : ''
      }

      <!-- Perspective Campus Avenue Road -->
      <polygon points="730,540 1190,540 1760,1080 160,1080" fill="#e5f1fa" />
      <polygon points="760,540 1160,540 1620,1080 300,1080" fill="#f7fbff" />
      <line x1="960" y1="550" x2="960" y2="1080" stroke="#9cd3ff" stroke-width="5" stroke-dasharray="28 22" />

      <!-- Academy Front Gate Pillars & Sliding Barrier -->
      <rect x="590" y="430" width="64" height="230" rx="8" fill="#ffffff" stroke="#8abce6" stroke-width="3" />
      <rect x="1266" y="430" width="64" height="230" rx="8" fill="#ffffff" stroke="#8abce6" stroke-width="3" />
      <line x1="654" y1="595" x2="${f1(lerp(950, 680, gateOpen))}" y2="595" stroke="#2aa8ff" stroke-width="9" stroke-linecap="round" />
      <line x1="1266" y1="595" x2="${f1(lerp(970, 1240, gateOpen))}" y2="595" stroke="#2aa8ff" stroke-width="9" stroke-linecap="round" />

      <!-- Student Hall Monitor on Duty Inspecting & Stamping Visitor Pass -->
      <g transform="translate(${f1(835 - gateOpen * 85)}, 705)">
        <ellipse cx="0" cy="4" rx="28" ry="8" fill="#b7d7f0" />
        <path d="M-20,0 L-15,-74 L15,-74 L20,0 Z" fill="#1e3a5f" />
        <path d="M-22,-74 L-18,-132 L18,-132 L22,-74 Z" fill="#ffffff" stroke="#7ab8e8" stroke-width="2" />
        <!-- Red/Cyan Duty Armband 「风纪/值日」 -->
        <rect x="-23" y="-110" width="12" height="16" fill="#ff6b8b" />
        <circle cx="0" cy="-152" r="18" fill="#ffe6d4" stroke="#5b7691" stroke-width="2" />
        <ellipse cx="0" cy="-180" rx="18" ry="4" fill="none" stroke="#5cc8ff" stroke-width="2.5" />
        ${
          u >= 2.0 && u <= 3.1
            ? `<g transform="translate(52, -106)">
                 <circle cx="0" cy="0" r="34" fill="#d9f1ff" opacity="0.7" />
                 ${renderPostmark(4, 0.9, 1)}
               </g>`
            : ''
        }
      </g>

      <!-- Surging Students Raising Smartphones to Photograph the Pelican! -->
      ${
        studentsOut > 0.02
          ? [-2, -1, 1, 2]
              .map((side, idx) => {
                const sx = 960 + side * (175 + studentsOut * 95);
                const sy = 675 + Math.abs(side) * 35;
                const flash = Math.sin(u * 18 + idx * 2.3) > 0.72;
                return `
                  <g transform="translate(${f1(sx)}, ${f1(sy)})" opacity="${f1(studentsOut)}">
                    <path d="M-18,0 L-14,-96 L14,-96 L18,0 Z" fill="#ffffff" stroke="#6aaee6" stroke-width="2" />
                    <circle cx="0" cy="-115" r="16" fill="#ffe6d4" stroke="#5b7691" stroke-width="2" />
                    <ellipse cx="0" cy="-140" rx="16" ry="3.8" fill="none" stroke="#69cbff" stroke-width="2.2" />
                    <!-- Raised Smartphone -->
                    <rect x="${side < 0 ? 18 : -30}" y="-132" width="13" height="22" rx="3" fill="#25384d" stroke="#ffffff" stroke-width="1.5" />
                    ${
                      flash
                        ? `<g transform="translate(${side < 0 ? 24 : -24}, -126)">
                             <polygon points="0,-20 4,-4 20,0 4,4 0,20 -4,4 -20,0 -4,-4" fill="#ffffff" />
                           </g>`
                        : ''
                    }
                  </g>`;
              })
              .join('')
          : ''
      }

      <!-- Front-Foreshortened Pelican with Pale-Blue Halo Riding Toward Camera -->
      <g transform="translate(${f1(px)}, ${f1(py)})">
        ${renderStyledPelican(4, kin, { u, scale: pScale, hasLetter: true, stamped })}
      </g>

      <!-- Rounded Semi-Transparent Campus MomoTalk/Chat Toast Notification! -->
      ${
        toastPop > 0.02
          ? `<g transform="translate(${f1(lerp(1960, 1345, clamp(toastPop, 0, 1.08)))}, 102)">
               <rect x="0" y="0" width="490" height="106" rx="24" fill="rgba(255,255,255,0.92)" stroke="#2aa8ff" stroke-width="2.8" />
               <rect x="18" y="18" width="70" height="70" rx="18" fill="#e6f5ff" stroke="#7ccaff" stroke-width="2" />
               <circle cx="53" cy="50" r="18" fill="#ffffff" stroke="#2aa8ff" stroke-width="2.5" />
               <path d="M53,50 L74,54 C70,64 56,64 51,56 Z" fill="#ffb833" />
               <text x="108" y="42" font-size="16" font-weight="800" fill="#2aa8ff" font-family="sans-serif">SCHALE CAMPUS_MSG · 刚刚</text>
               <text x="108" y="76" font-size="26" font-weight="800" fill="#1e354d" font-family="sans-serif">「鹈鹕骑车来送信了」</text>
             </g>`
          : ''
      }

      <!-- Clean Frosted-Glass Academy Title Card -->
      <g transform="translate(76, 76)">
        <g transform="skewX(-10)">
          <rect x="0" y="0" width="495" height="92" rx="20" fill="rgba(255,255,255,0.88)" stroke="#2aa8ff" stroke-width="2.8" />
          <rect x="14" y="14" width="68" height="64" rx="14" fill="#2aa8ff" />
        </g>
        <text x="40" y="57" text-anchor="middle" font-size="28" font-weight="900" fill="#ffffff" font-family="sans-serif">04</text>
        <text x="102" y="44" font-size="28" font-weight="800" fill="#1a334d" font-family="sans-serif" letter-spacing="1.5">清爽蓝白校园风</text>
        <text x="102" y="72" font-size="15" font-weight="800" fill="#2aa8ff" font-family="sans-serif" letter-spacing="3">BRIGHT CAMPUS</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.5 Galgame 美术风 (Galgame Art) - Tachi-e Visual Novel Dialogue & Choice!
// ============================================================================
export function renderWorld05(u) {
  const bgPan = -u * 38;
  const heroineEnter = easeOutCubic(smoothstep(0.65, 1.35, u));
  const fullLine = '……那个，这封信是给我的吗？';
  const typedCount = Math.floor(clamp((u - 1.3) / 1.35, 0, 1) * fullLine.length);
  const shownLine = fullLine.slice(0, typedCount);

  const showChoices = u >= 2.55 && u < 4.55;
  const cursorMove = smoothstep(2.85, 3.45, u);
  const selectedNo = u >= 3.55; // Cursor selects "不是，借过", heroine puffs cheeks!
  const stamped = u >= 4.2;

  // Falling cherry blossom petals
  let petals = '';
  for (let i = 0; i < 26; i++) {
    const px = ((hash01(i * 9.3) * 2050 - u * (75 + (i % 5) * 18)) % 2000 + 2000) % 2000 - 40;
    const py = ((hash01(i * 15.7) * 1080 + u * (55 + (i % 4) * 14)) % 1100);
    const rot = u * 80 + i * 27;
    petals += `
      <ellipse cx="${f1(px)}" cy="${f1(py)}" rx="9" ry="5" transform="rotate(${f1(rot)} ${f1(px)} ${f1(py)})"
               fill="#ffb3c9" opacity="0.82" />`;
  }

  return `
    <g>
      <rect width="1920" height="1080" fill="url(#grad-galgame-sky)" />

      <!-- Slowly Panning Sunlit Sakura Campus Slope Background -->
      <g transform="translate(${f1(bgPan)}, 0)">
        <!-- Soft distant hills & sakura canopies -->
        <circle cx="280" cy="310" r="240" fill="#ffc2d4" opacity="0.72" />
        <circle cx="620" cy="260" r="210" fill="#ffd4e2" opacity="0.82" />
        <circle cx="1450" cy="270" r="260" fill="#ffc2d4" opacity="0.75" />
        <circle cx="1820" cy="310" r="230" fill="#ffd6e3" opacity="0.8" />
        <!-- School gate wall & sunlit slope path -->
        <polygon points="0,780 2200,650 2200,1080 0,1080" fill="#f5e6df" />
        <polygon points="0,760 2200,630 2200,660 0,790" fill="#e2c8be" />
        <!-- Tree trunks -->
        <path d="M320,760 L300,380 M1510,695 L1490,340" stroke="#7d5852" stroke-width="34" stroke-linecap="round" />
      </g>

      <!-- Warm Sunbeam Bokeh Circles -->
      <circle cx="980" cy="180" r="140" fill="#ffffff" opacity="0.28" />
      <circle cx="760" cy="310" r="65" fill="#fff6d6" opacity="0.25" />

      <!-- Left Side: Heroine Tachi-e (swaps to Puffed-Cheeks Pout when rejected!) -->
      <g transform="translate(${f1(lerp(220, 500, heroineEnter))}, 820)" opacity="${f1(heroineEnter)}">
        <!-- Long Twin-Tail Hair Back -->
        <path d="M-85,-250 C-145,-160 -150,-30 -115,30 C-80,-10 -75,-120 -55,-210 Z" fill="#6b3e52" stroke="#472434" stroke-width="3" />
        <path d="M85,-250 C145,-160 150,-30 115,30 C80,-10 75,-120 55,-210 Z" fill="#6b3e52" stroke="#472434" stroke-width="3" />
        <!-- Sailor Uniform Blazer -->
        <path d="M-92,30 L-68,-145 C-36,-172 36,-172 68,-145 L92,30 Z" fill="#3a4470" stroke="#242947" stroke-width="3" />
        <polygon points="-46,-156 0,-78 46,-156" fill="#fff8fa" stroke="#242947" stroke-width="2.5" />
        <polygon points="0,-102 -24,-74 0,-84 24,-74" fill="#ff5d8f" />
        <!-- Neck & Face -->
        <rect x="-16" y="-182" width="32" height="36" fill="#ffe6dc" />
        <path d="M-58,-245 C-60,-184 -36,-162 0,-162 C36,-162 60,-184 58,-245 C56,-296 -56,-296 -58,-245 Z"
              fill="#ffe9e0" stroke="#593342" stroke-width="2.8" />
        <!-- Bangs & Hair Ribbons -->
        <path d="M-64,-242 C-54,-308 54,-308 64,-242 C42,-266 20,-240 6,-262 C-10,-238 -36,-264 -64,-242 Z"
              fill="#6b3e52" stroke="#472434" stroke-width="2.8" />
        <polygon points="-68,-262 -96,-282 -88,-246" fill="#ff6f9c" />
        <polygon points="68,-262 96,-282 88,-246" fill="#ff6f9c" />

        ${
          !selectedNo
            ? `<!-- Shy hopeful expression -->
               <ellipse cx="-24" cy="-222" rx="10" ry="12" fill="#5c2c45" />
               <circle cx="-27" cy="-227" r="4" fill="#ffffff" />
               <ellipse cx="24" cy="-222" rx="10" ry="12" fill="#5c2c45" />
               <circle cx="21" cy="-227" r="4" fill="#ffffff" />
               <path d="M-34,-244 Q-22,-250 -12,-242 M12,-242 Q22,-250 34,-244" fill="none" stroke="#472434" stroke-width="2.4" />
               <ellipse cx="-36" cy="-204" rx="10" ry="5" fill="#ff8fb1" opacity="0.55" />
               <ellipse cx="36" cy="-204" rx="10" ry="5" fill="#ff8fb1" opacity="0.55" />
               <path d="M-7,-188 Q0,-182 7,-188" fill="none" stroke="#8a4457" stroke-width="2.4" stroke-linecap="round" />`
            : `<!-- PUFFED CHEEKS POUTING EXPRESSION! (鼓起脸颊的表情) -->
               <path d="M-36,-232 L-12,-222 M36,-232 L12,-222" stroke="#472434" stroke-width="3.4" stroke-linecap="round" />
               <ellipse cx="-23" cy="-219" rx="9" ry="10" fill="#5c2c45" />
               <circle cx="-25" cy="-223" r="3.5" fill="#ffffff" />
               <ellipse cx="23" cy="-219" rx="9" ry="10" fill="#5c2c45" />
               <circle cx="21" cy="-223" r="3.5" fill="#ffffff" />
               <!-- Puffed round rosy cheeks! -->
               <circle cx="-38" cy="-195" r="15" fill="#ffccd8" stroke="#c96b84" stroke-width="2.2" />
               <circle cx="38" cy="-195" r="15" fill="#ffccd8" stroke="#c96b84" stroke-width="2.2" />
               <path d="M-12,-191 Q0,-199 12,-191" fill="none" stroke="#8a4457" stroke-width="2.8" stroke-linecap="round" />
               <!-- Cute anger puff mark -->
               <path d="M52,-276 L44,-268 L52,-260 M62,-276 L54,-268 L62,-260" fill="none" stroke="#ff4d79" stroke-width="3" stroke-linecap="round" />`
        }
      </g>

      <!-- Right Side: Pelican Tachi-e Bust Gently Bobbing -->
      <g transform="translate(1415, 790) scale(1.22)">
        ${renderStyledPelican(5, { speed: 1 }, { u, hasLetter: true, stamped })}
      </g>

      ${petals}

      <!-- Two Choice Options + Self-Moving Cursor Picking 「不是，借过」 -->
      ${
        showChoices
          ? `<g transform="translate(960, 420)">
               <!-- Option 1: 是的 -->
               <rect x="-230" y="-82" width="460" height="64" rx="32"
                     fill="${cursorMove < 0.45 ? 'rgba(255,143,177,0.94)' : 'rgba(255,255,255,0.88)'}"
                     stroke="#d96b90" stroke-width="3" />
               <text x="0" y="-41" text-anchor="middle" font-size="26" font-weight="700"
                     fill="${cursorMove < 0.45 ? '#ffffff' : '#5e3547'}">是的</text>

               <!-- Option 2: 不是，借过 (Selected!) -->
               <g transform="scale(${selectedNo ? f1(lerp(1.08, 1.0, clamp((u - 3.55) / 0.3, 0, 1))) : '1'})">
                 <rect x="-230" y="10" width="460" height="64" rx="32"
                       fill="${cursorMove >= 0.45 ? '#ff6f9c' : 'rgba(255,255,255,0.88)'}"
                       stroke="${selectedNo ? '#ffe66d' : '#d96b90'}" stroke-width="${selectedNo ? '4.5' : '3'}" />
                 <text x="0" y="51" text-anchor="middle" font-size="26" font-weight="800"
                       fill="${cursorMove >= 0.45 ? '#ffffff' : '#5e3547'}">不是，借过</text>
               </g>

               <!-- Animated Pointer Cursor -->
               <g transform="translate(${f1(lerp(145, 168, cursorMove))}, ${f1(lerp(-42, 48, easeInOutCubic(cursorMove)))})">
                 <polygon points="0,0 0,32 9,24 17,38 24,34 16,20 28,20" fill="#ffffff" stroke="#4a2535" stroke-width="2.5" />
               </g>
             </g>`
          : ''
      }

      <!-- Galgame Bottom Semi-Transparent Dialogue Window & Nameplate -->
      <g transform="translate(140, 765)">
        <rect x="0" y="0" width="1640" height="250" rx="22" fill="rgba(46, 26, 42, 0.84)" stroke="#ffb8d0" stroke-width="3" />
        <rect x="14" y="14" width="1612" height="222" rx="16" fill="none" stroke="rgba(255,255,255,0.28)" stroke-width="1.5" />
        <!-- Nameplate -->
        <rect x="42" y="-28" width="230" height="54" rx="27" fill="#ff7aa8" stroke="#ffffff" stroke-width="3" />
        <text x="157" y="8" text-anchor="middle" font-size="26" font-weight="800" fill="#ffffff" font-family="sans-serif">
          ${selectedNo ? '鹈鹕信使' : '坂道上的少女'}
        </text>
        <!-- VN System Buttons -->
        <g transform="translate(1250, 26)" font-size="15" font-weight="700" fill="#ffd4e4" font-family="sans-serif">
          <text x="0" y="16">AUTO</text><text x="76" y="16">SKIP</text><text x="148" y="16">BACKLOG</text><text x="256" y="16">SAVE</text>
        </g>
        <!-- Dialogue Text -->
        <text x="66" y="106" font-size="34" font-weight="600" fill="#fff7fa" font-family="sans-serif" letter-spacing="2">
          ${selectedNo ? '「抱歉啦，这封信要送到画风的尽头——借过！」' : `「${shownLine}」`}
        </text>
        <!-- Blinking Sakura Next-Page Indicator -->
        <g transform="translate(1568, ${f1(196 + Math.sin(u * 8) * 6)})">
          ${renderPostmark(5, 0.68)}
        </g>
      </g>

      <!-- Galgame Chapter Ribbon Title Card -->
      <g transform="translate(80, 68)">
        <rect x="0" y="0" width="490" height="86" rx="43" fill="rgba(255,245,249,0.92)" stroke="#ff8fb1" stroke-width="3" />
        <circle cx="45" cy="43" r="28" fill="#ff8fb1" />
        <text x="45" y="52" text-anchor="middle" font-size="24" font-weight="800" fill="#ffffff">05</text>
        <text x="92" y="40" font-size="27" font-weight="800" fill="#6b354b" font-family="sans-serif">Galgame 美术风</text>
        <text x="92" y="68" font-size="15" font-weight="700" fill="#e0638e" font-family="sans-serif" letter-spacing="3">GALGAME ART</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.6 萌系 Q 版 (Chibi) - Isometric Top-Down Candy Town Map & 360° Patisserie Chase!
// ============================================================================
export function renderWorld06(u) {
  const stamped = u >= 4.45;
  const bitten = u >= 1.75;
  const chasing = u >= 1.8 && u < 4.25;

  // Isometric Pelican Path:
  // u in [0 .. 1.8]: rides in from top-left lane toward central Patisserie (960, 560)
  // u in [1.8 .. 4.25]: chases Dango citizen in a full 360-degree circle around the Patisserie!
  // u in [4.25 .. 6.0]: snatches bitten letter back and rides out bottom-right lane!
  let px = 960;
  let py = 560;
  let facing = 1;
  let dangoX = 940;
  let dangoY = 675;

  if (u < 1.8) {
    const t1 = u / 1.8;
    px = lerp(280, 820, t1);
    py = lerp(410, 680, t1);
    dangoX = lerp(980, 895, t1);
    dangoY = 685;
  } else if (u < 4.25) {
    const loopT = (u - 1.8) / 2.45; // 0 -> 1 full 360 circle around patisserie (980, 520)!
    const ang = Math.PI * 0.72 + loopT * Math.PI * 2.15;
    px = 980 + Math.cos(ang) * 290;
    py = 535 + Math.sin(ang) * 185;
    facing = -Math.sin(ang) >= 0 ? 1 : -1;

    const dangoAng = ang + 0.45 * (1 - smoothstep(0.75, 1.0, loopT));
    dangoX = 980 + Math.cos(dangoAng) * 285;
    dangoY = 535 + Math.sin(dangoAng) * 182;
  } else {
    const t3 = (u - 4.25) / 1.75;
    px = lerp(900, 1740, t3);
    py = lerp(705, 855, t3);
    dangoX = 830;
    dangoY = 710;
  }

  // Camera pans gently following the chibi pelican across the town map!
  const camX = clamp((960 - px) * 0.16, -90, 90);
  const camY = clamp((560 - py) * 0.14, -60, 60);

  const renderCupcakeHouse = (hx, hy, roofCol, wallCol) => `
    <g transform="translate(${hx},${hy})">
      <ellipse cx="0" cy="48" rx="92" ry="38" fill="rgba(130,90,70,0.16)" />
      <rect x="-68" y="-32" width="136" height="78" rx="34" fill="${wallCol}" stroke="#6d4330" stroke-width="4" />
      <path d="M-84,-24 C-88,-92 88,-92 84,-24 C56,-8 28,-26 0,-10 C-28,-26 -56,-8 -84,-24 Z"
            fill="${roofCol}" stroke="#6d4330" stroke-width="4" />
      <rect x="-18" y="8" width="36" height="38" rx="16" fill="#9c6644" stroke="#6d4330" stroke-width="3" />
      <circle cx="-40" cy="12" r="13" fill="#fff3b0" stroke="#6d4330" stroke-width="3" />
      <circle cx="40" cy="12" r="13" fill="#fff3b0" stroke="#6d4330" stroke-width="3" />
    </g>`;

  return `
    <g>
      <!-- Candy Mint-Pastel Isometric Town Map Backdrop -->
      <rect width="1920" height="1080" fill="#dff8e8" />
      <!-- Map Border Dashed Stitch -->
      <rect x="28" y="28" width="1864" height="1024" rx="34" fill="none" stroke="#9be3b8" stroke-width="6" stroke-dasharray="18 14" />

      <g transform="translate(${f1(camX)}, ${f1(camY)})">
        <!-- Winding Pastry Cobblestone Path & Loop Ring Around Central Patisserie -->
        <path d="M-80,320 Q480,460 760,670 M1160,695 Q1540,790 2020,900"
              fill="none" stroke="#ffe5b4" stroke-width="115" stroke-linecap="round" />
        <ellipse cx="980" cy="535" rx="292" ry="185" fill="none" stroke="#ffe5b4" stroke-width="106" />
        <ellipse cx="980" cy="535" rx="292" ry="185" fill="none" stroke="#f4c784" stroke-width="4" stroke-dasharray="16 14" />

        <!-- Round Cupcake Houses Around Town -->
        ${renderCupcakeHouse(390, 260, '#ff9ebb', '#fff9ec')}
        ${renderCupcakeHouse(1540, 290, '#80ed99', '#fff9ec')}
        ${renderCupcakeHouse(360, 810, '#a0c4ff', '#fff9ec')}
        ${renderCupcakeHouse(1590, 610, '#ffd166', '#fff9ec')}

        <!-- Background Bouncy Mochi/Dango Citizens Strolling -->
        ${[
          [560, 340, '#ffc6ff'],
          [1350, 330, '#caffbf'],
          [590, 860, '#fdffb6'],
        ]
          .map(
            ([mx, my, mcol], i) => `
            <g transform="translate(${mx}, ${f1(my - Math.abs(Math.sin(u * 5 + i)) * 14)})">
              <ellipse cx="0" cy="0" rx="26" ry="21" fill="${mcol}" stroke="#6d4330" stroke-width="3" />
              <circle cx="-8" cy="-3" r="3" fill="#42261b" /><circle cx="8" cy="-3" r="3" fill="#42261b" />
            </g>`
          )
          .join('')}

        <!-- Central Strawberry Patisserie (甜点店) -->
        <g transform="translate(980, 505)">
          <ellipse cx="0" cy="68" rx="148" ry="58" fill="rgba(130,90,70,0.18)" />
          <rect x="-116" y="-44" width="232" height="106" rx="42" fill="#fff5f7" stroke="#6d4330" stroke-width="4.5" />
          <!-- Striped Awning -->
          <path d="M-126,-20 H126 L112,14 H-112 Z" fill="#ff6b8b" stroke="#6d4330" stroke-width="3.5" />
          <!-- Whipped Cream Roof & Giant Strawberry Topper -->
          <path d="M-128,-38 C-124,-128 124,-128 128,-38 Z" fill="#ffcad4" stroke="#6d4330" stroke-width="4.5" />
          <path d="M0,-152 C28,-152 34,-112 0,-98 C-34,-112 -28,-152 0,-152 Z" fill="#ff3b5c" stroke="#6d4330" stroke-width="3.5" />
          <rect x="-54" y="-82" width="108" height="32" rx="12" fill="#fff3b0" stroke="#6d4330" stroke-width="2.5" />
          <text x="0" y="-60" text-anchor="middle" font-size="18" font-weight="900" fill="#7c4d3a">甜点店</text>
        </g>

        <!-- Culprit Dango Citizen Chomp-Biting & Running Away With the Cookie-Letter! -->
        <g transform="translate(${f1(dangoX)}, ${f1(dangoY - Math.abs(Math.sin(u * 14)) * 18)})">
          <ellipse cx="0" cy="0" rx="32" ry="26" fill="#ffadad" stroke="#6d4330" stroke-width="3.5" />
          <circle cx="-10" cy="-5" r="3.5" fill="#42261b" />
          <circle cx="10" cy="-5" r="3.5" fill="#42261b" />
          <path d="M-6,4 Q0,12 6,4" fill="#ff5d8f" stroke="#42261b" stroke-width="2" />
          ${
            chasing
              ? `<!-- Carrying the bitten cookie-letter! -->
                 <g transform="translate(26, -18) scale(0.55) rotate(14)">
                   ${renderWorldLetter(6, { hasBite: true })}
                 </g>`
              : ''
          }
          ${
            u >= 1.55 && u <= 2.35
              ? `<text x="0" y="-42" text-anchor="middle" font-size="28" font-weight="900" fill="#e63946" stroke="#fff" stroke-width="1">啊呜！</text>`
              : ''
          }
        </g>

        <!-- 2-Head-Tall Chibi Pelican Wiggling on Tiny Pocket Bike! -->
        <g transform="translate(${f1(px)}, ${f1(py)}) scale(${facing * 1.18}, 1.18)">
          ${renderStyledPelican(
            6,
            { wheelDeg: u * 420, crankRad: u * 6, speed: 1.2 },
            {
              u,
              hasLetter: !chasing,
              stamped,
              hasBite: bitten,
              sweat: chasing,
            }
          )}
        </g>

        <!-- Fluffy Cotton-Candy Clouds Floating in Foreground Isometric Air -->
        <g fill="#ffffff" stroke="#ffd6e8" stroke-width="3" opacity="0.88">
          <g transform="translate(${f1(280 + Math.sin(u * 1.5) * 20)}, 140)">
            <circle cx="0" cy="0" r="36" /><circle cx="34" cy="-8" r="42" /><circle cx="72" cy="2" r="32" />
          </g>
          <g transform="translate(${f1(1620 - Math.sin(u * 1.3) * 22)}, 155)">
            <circle cx="0" cy="0" r="34" /><circle cx="36" cy="-6" r="40" /><circle cx="70" cy="4" r="30" />
          </g>
        </g>
      </g>

      <!-- Puffy Candy Map Sign Title Card -->
      <g transform="translate(82, 74)">
        <rect x="0" y="0" width="445" height="92" rx="46" fill="#fff8eb" stroke="#ff8fab" stroke-width="5" />
        <circle cx="48" cy="46" r="30" fill="#ffb347" stroke="#ffffff" stroke-width="3" />
        <text x="48" y="56" text-anchor="middle" font-size="26" font-weight="900" fill="#ffffff">06</text>
        <text x="96" y="44" font-size="29" font-weight="900" fill="#7c4d3a" font-family="sans-serif">萌系 Q 版</text>
        <text x="98" y="72" font-size="16" font-weight="800" fill="#ff7597" font-family="sans-serif" letter-spacing="3">CHIBI TOWN MAP</text>
      </g>
    </g>`;
}
