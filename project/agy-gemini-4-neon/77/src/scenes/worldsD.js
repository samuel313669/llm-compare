/**
 * Worlds 18 – 22:
 *  W18: 街头涂鸦 (Graffiti) — Continuous panning brick mural wall, painted character comes alive tagging letter, pelican sprays own name + cheeky arrow!
 *  W19: 像素艺术 (Pixel Art) — 16-bit side-scrolling platformer, leaps pit, stomps pixel gremlin, bumps ? block catching letter + 「1UP」!
 *  W20: 赛博朋克 (Cyberpunk) — High-altitude dive to rain-puddle reflections, patrol drone 「地址不存在」 -> skyscraper live feed -> 「已授权」!
 *  W21: 蒸汽波 (Vaporwave) — Retro Win95 desktop, cursor drags LETTER.MSG into Recycle Bin, pelican rides out of window to rescue it + tape-skip stutter!
 *  W22: 故障艺术 (Glitch Art) — Corrupted video player, torn RGB strips, frozen fatal dialog 「信件无法投递」, pelican smashes out restoring text!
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
  applyTapeStutter,
  starPoints,
  hash1,
} from '../core/math.js';
import { renderStamp } from '../core/stamps.js';
import { renderEvolvingLetter, renderOrigamiDove, renderTitleCard } from '../core/motifs.js';
import {
  drawW18GraffitiPelican,
  drawW19PixelPelican,
  drawW20CyberpunkPelican,
  drawW21VaporwavePelican,
  drawW22GlitchPelican,
} from './pelicans.js';

// ============================================================================
// WORLD 18: 街头涂鸦 (Graffiti)
// ============================================================================
export function renderW18Graffiti(ctx, world) {
  const { u, localBeat } = ctx;
  const ride = evalRideProfile(u, [
    [0, 1.15],
    [3.8, 1.15],
    [4.05, 0.25], // Pauses briefly to spray a cheeky arrow pointing at itself!
    [4.65, 0.25],
    [4.95, 1.35],
    [6.0, 1.4],
  ]);
  const wheelR = 38 * 1.14;
  const dist = ride.distance(wheelR, 1.15);
  // Seamless long lateral camera pan along the entire brick mural & corrugated shutters!
  const wallX = -dist * 0.92;
  const pelX = 680 + Math.sin(u * 1.4) * 35;
  const pelY = 820;

  // Painted graffiti boombox-hoodie character peels off the brick wall & sprints chasing the pelican! [1.2 .. 3.4]
  const runnerRelX = u < 1.2 ? 320 + wallX + 640 : lerp(pelX - 280, pelX - 105, smoothstep(1.2, 2.35, u)) - smoothstep(3.2, 4.1, u) * 380;
  const tagLetter = smoothstep(2.25, 2.65, u);

  // Pelican pulls out cyan spray can and sprays "PELICAN" across the brick wall while riding [2.7 .. 4.3]!
  const sprayName = smoothstep(2.7, 3.9, u);
  // Last stroke squiggles crooked downward -> pelican sprays cheeky neon arrow pointing back at itself! [4.05 .. 4.65]
  const arrowPop = smoothstep(4.05, 4.5, u);
  const stampPop = smoothstep(4.7, 5.1, u);

  return `
    <!-- Whole Screen IS a Sprawling Urban Brick Wall + Roll-Up Shutters + Underpass -->
    <rect width="1920" height="1080" fill="#3B231E"/>
    <g transform="translate(${f(wallX)},0)">
      <rect x="-200" y="0" width="4400" height="870" fill="url(#pat-brick)"/>

      <!-- Corrugated Metal Roll-Up Shop Shutters Along the Mural Street -->
      ${[340, 1480, 2640]
        .map(
          (sx) => `<g transform="translate(${sx},220)">
            <rect x="0" y="0" width="480" height="645" fill="#434952" stroke="#1B1E22" stroke-width="8"/>
            ${Array.from({ length: 18 }, (_, k) => `<line x1="6" y1="${28 + k * 34}" x2="474" y2="${28 + k * 34}" stroke="#2B3038" stroke-width="4"/>`).join('')}
          </g>`
        )
        .join('')}

      <!-- Wildstyle Layered Background Graffiti Murals & Dripping Neon Paint -->
      <g font-family="'DejaVu Sans',sans-serif" font-weight="900">
        <text x="160" y="420" fill="#FF2A85" stroke="#111" stroke-width="14" paint-order="stroke" font-size="145" transform="rotate(-7 160 420)">WILD</text>
        <text x="920" y="370" fill="#A6FF00" stroke="#111" stroke-width="14" paint-order="stroke" font-size="135" transform="rotate(5 920 370)">STYLE!</text>
        <text x="2080" y="420" fill="#FF6B00" stroke="#111" stroke-width="14" paint-order="stroke" font-size="150" transform="rotate(-6 2080 420)">POSTAL</text>
      </g>
      <!-- Paint drips running down brick wall -->
      <g stroke-linecap="round">
        <line x1="250" y1="430" x2="250" y2="540" stroke="#FF2A85" stroke-width="9"/>
        <line x1="1080" y1="380" x2="1080" y2="510" stroke="#A6FF00" stroke-width="8"/>
        <line x1="1260" y1="390" x2="1260" y2="480" stroke="#00F0FF" stroke-width="7"/>
      </g>

      <!-- PELICAN SPRAYING ITS OWN NAME ON THE WALL (with crooked last stroke + cheeky self-pointing arrow!) -->
      <g transform="translate(${f(-wallX + pelX - 380)},495)">
        <g clip-path="url(#clip-w18-spray)">
          <text x="0" y="90" fill="#00F0FF" stroke="#111114" stroke-width="14" paint-order="stroke"
            font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="112" letter-spacing="6" transform="rotate(-4)">PELICA</text>
          <!-- Crooked N trailing sharply downward! -->
          <path d="M475,55 L482,-18 L528,62 L542,148" fill="none" stroke="#111114" stroke-width="24" stroke-linecap="round" stroke-linejoin="round"/>
          <path d="M475,55 L482,-18 L528,62 L542,148" fill="none" stroke="#00F0FF" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
        </g>
        <defs>
          <clipPath id="clip-w18-spray">
            <rect x="-20" y="-60" width="${f(sprayName * 640)}" height="240"/>
          </clipPath>
        </defs>
        <!-- Cheeky Neon Arrow Pointing Straight Down at the Pelican Itself! -->
        ${
          arrowPop > 0.02
            ? `<g opacity="${f(arrowPop)}" transform="translate(530,152)">
                 <path d="M12,0 Q26,56 -22,95" fill="none" stroke="#A6FF00" stroke-width="11" stroke-linecap="round" filter="url(#f-glow)"/>
                 <polygon points="-38,108 -24,72 2,96" fill="#A6FF00" stroke="#111" stroke-width="4"/>
                 <text x="48" y="64" fill="#A6FF00" stroke="#111" stroke-width="5" paint-order="stroke" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="30">← 是我!</text>
               </g>`
            : ''
        }
      </g>

      <!-- Concrete Sidewalk & Curb -->
      <rect x="-200" y="865" width="4400" height="215" fill="#2A2D33" stroke="#15171A" stroke-width="6"/>
      <line x1="-200" y1="888" x2="4200" y2="888" stroke="#A6FF00" stroke-width="4" stroke-dasharray="60 40" opacity="0.5"/>
    </g>

    <!-- Alive Painted Graffiti Character Sprinting With Rattling Spray Can! -->
    <g transform="translate(${f(runnerRelX)},810)">
      <path d="M-28,40 L-18,-56 L26,-56 L36,40 Z" fill="#FF2A85" stroke="#111" stroke-width="6"/>
      <circle cx="4" cy="-84" r="32" fill="#A6FF00" stroke="#111" stroke-width="6"/>
      <!-- Wild graffiti crown & shades -->
      <polygon points="-24,-108 -12,-136 4,-114 20,-136 30,-108" fill="#FFE100" stroke="#111" stroke-width="4"/>
      <rect x="-12" y="-92" width="38" height="14" rx="4" fill="#111"/>
      <!-- Running legs -->
      <path d="M-8,38 L${f(-28 + Math.sin(u * 18) * 26)},80 M14,38 L${f(34 - Math.sin(u * 18) * 26)},80" stroke="#111" stroke-width="11" stroke-linecap="round"/>
      <!-- Outstretched Arm Holding Spray Can Tagging the Envelope! -->
      <line x1="22" y1="-28" x2="72" y2="-48" stroke="#FF2A85" stroke-width="11" stroke-linecap="round"/>
      <rect x="68" y="-68" width="18" height="32" rx="3" fill="#FF2A85" stroke="#111" stroke-width="3"/>
      ${tagLetter > 0.1 && u < 3.1 ? `<circle cx="105" cy="-58" r="26" fill="#FF2A85" opacity="0.48" filter="url(#f-glow)"/>` : ''}
    </g>

    <!-- Spray-Painted Street Pelican Holding Cyan Can! -->
    ${drawW18GraffitiPelican({
      x: pelX,
      y: pelY,
      scale: 1.15,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.15),
      holdingCan: u >= 2.65 && u < 4.7,
      showLetter: true,
    })}

    <!-- Stencil Spray Stamp Popup in Bar 3 -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1590,260) scale(${f(easeOutBack(stampPop, 1.5))})">
             ${renderStamp(18, { x: 0, y: 0, scale: 1.65, rot: -8, glow: true })}
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Street Neon Spray Edition) -->
    ${renderOrigamiDove({
      x: 1350 - u * 40,
      y: 235,
      scale: 0.9,
      beat: localBeat,
      fill: '#A6FF00',
      accent: '#FF2A85',
      stroke: '#111114',
    })}

    ${renderTitleCard(world, u, 'graffiti')}
  `;
}

// ============================================================================
// WORLD 19: 像素艺术 (Pixel Art)
// ============================================================================
export function renderW19Pixel(ctx, world) {
  const { u, localBeat } = ctx;
  // 16-bit Side-Scrolling Platformer! Crisp integer-stepped sprite animation!
  const uStep = steppedTime(u, 10);
  const ride = evalRideProfile(uStep, [
    [0, 1.2],
    [6.0, 1.2],
  ]);

  // Platformer scroll distance
  const scrollX = uStep * 285;
  const pelScreenX = 560;
  const worldPelX = scrollX + pelScreenX;

  // Key Platformer Choreography:
  // Pit is at worldX ∈ [980, 1170] (u ≈ 1.45..2.15): Pelican LEAPS cleanly across the pit!
  // Pixel Gremlin stealing the letter runs ahead at worldX = 1340 -> STOMPED flat at u ≈ 2.65!
  // Letter bounces upward -> Pelican jumps to HEADBUTT the 「?」 block at worldX = 1580 (u ≈ 3.45)!
  // Exact beat u = 3.5: 「1UP」 floats up & HUD Lives ticks ×3 -> ×4!
  let jumpY = 0;
  if (uStep >= 1.35 && uStep < 2.2) {
    const jp = (uStep - 1.35) / 0.85;
    jumpY = -Math.sin(jp * Math.PI) * 195;
  } else if (uStep >= 2.35 && uStep < 2.95) {
    // Stomp bounce off pixel monster!
    const jp = (uStep - 2.35) / 0.6;
    jumpY = -Math.sin(jp * Math.PI) * 155;
  } else if (uStep >= 3.15 && uStep < 3.85) {
    // Jump up to headbutt ? block and catch bouncing letter!
    const jp = (uStep - 3.15) / 0.7;
    jumpY = -Math.sin(jp * Math.PI) * 185;
  }

  const stomped = uStep >= 2.65;
  const blockHit = uStep >= 3.48;
  const letterRecovered = uStep >= 3.52;
  const lives = blockHit ? 4 : 3;
  const score = 12400 + Math.floor(uStep * 900) + (stomped ? 500 : 0) + (blockHit ? 1000 : 0);

  // Pixel Slime-Gremlin position
  const mobWorldX = stomped ? 1315 : lerp(1040, 1315, clamp(uStep / 2.65));
  const mobScreenX = mobWorldX - scrollX;

  // Floating bouncing pixel letter between stomp (2.65) and ?-block catch (3.52)!
  const letterAir = stomped && !letterRecovered;
  const airP = clamp((uStep - 2.65) / 0.87);
  const airX = lerp(mobScreenX, pelScreenX + 55, airP);
  const airY = 740 - Math.sin(airP * Math.PI) * 265;

  const stampPop = smoothstep(4.55, 4.95, u);

  return `
    <g shape-rendering="crispEdges">
      <!-- Iconic 16-bit Sky Blue Background -->
      <rect width="1920" height="1080" fill="#5C94FC"/>

      <!-- Parallax Pixel Clouds & Distant Green Hills -->
      <g transform="translate(${f(-(scrollX * 0.28) % 640)},0)">
        ${[0, 1, 2, 3]
          .map(
            (i) => `<g transform="translate(${i * 640},0)">
              <rect x="120" y="210" width="128" height="32" fill="#FFFFFF"/>
              <rect x="152" y="186" width="64" height="24" fill="#FFFFFF"/>
              <rect x="440" y="260" width="160" height="32" fill="#FFFFFF"/>
              <rect x="472" y="236" width="96" height="24" fill="#FFFFFF"/>
              <!-- Chunky 16-bit Pixel Hills -->
              <rect x="40" y="710" width="256" height="130" fill="#00A800"/>
              <rect x="88" y="662" width="160" height="48" fill="#00A800"/>
              <rect x="136" y="630" width="64" height="32" fill="#00C800"/>
              <rect x="380" y="750" width="208" height="90" fill="#009000"/>
            </g>`
          )
          .join('')}
      </g>

      <!-- World-Space Scrolling Brick Ground (With Bottomless Pit at [980..1170]!) -->
      <g transform="translate(${f(-scrollX)},0)">
        <!-- Ground Left of Pit -->
        <rect x="-160" y="836" width="1140" height="32" fill="#00C800"/>
        <rect x="-160" y="868" width="1140" height="212" fill="#C84C0C"/>
        <!-- Ground Right of Pit -->
        <rect x="1170" y="836" width="1880" height="32" fill="#00C800"/>
        <rect x="1170" y="868" width="1880" height="212" fill="#C84C0C"/>
        <!-- Pixel Brick Mortar Pattern Lines -->
        ${Array.from({ length: 34 }, (_, k) => {
          const gx = k * 88;
          if (gx > 960 && gx < 1165) return '';
          return `<rect x="${gx}" y="868" width="4" height="212" fill="#7C2804"/><rect x="${gx}" y="924" width="88" height="4" fill="#7C2804"/>`;
        }).join('')}

        <!-- Floating Brick Platform + Iconic Golden 「?」 Block at worldX = 1550! -->
        <g transform="translate(1410,${blockHit && uStep < 3.65 ? 500 : 524})">
          <rect x="0" y="0" width="64" height="64" fill="#C84C0C" stroke="#1B2236" stroke-width="6"/>
          <rect x="64" y="0" width="64" height="64" fill="${blockHit ? '#9E7856' : '#F8D830'}" stroke="#1B2236" stroke-width="6"/>
          <text x="96" y="48" text-anchor="middle" fill="${blockHit ? '#4D3826' : '#1B2236'}" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="42">?</text>
          <rect x="128" y="0" width="64" height="64" fill="#C84C0C" stroke="#1B2236" stroke-width="6"/>
        </g>

        <!-- Spinning Golden Pixel Coins Hovering Over the Pit! -->
        ${[1020, 1075, 1130]
          .map((cx, idx) => {
            if (uStep > 1.7 + idx * 0.14) return ''; // Collected mid-leap!
            const cw = Math.floor(localBeat * 4) % 2 === 0 ? 24 : 12;
            return `<rect x="${cx - cw / 2}" y="585" width="${cw}" height="36" fill="#F8D830" stroke="#1B2236" stroke-width="4"/>`;
          })
          .join('')}

        <!-- Pixel Slime-Gremlin Running Away With Letter -> STOMPED FLAT! -->
        <g transform="translate(${f(mobWorldX)},836)">
          ${
            stomped
              ? `<rect x="-36" y="-14" width="72" height="14" fill="#9E28B8"/>
                 <rect x="-24" y="-10" width="12" height="6" fill="#FFFFFF"/>
                 <rect x="12" y="-10" width="12" height="6" fill="#FFFFFF"/>`
              : `<rect x="-28" y="-56" width="56" height="44" fill="#9E28B8"/>
                 <rect x="-20" y="-64" width="40" height="8" fill="#C848E8"/>
                 <rect x="-14" y="-44" width="10" height="12" fill="#FFFFFF"/>
                 <rect x="6" y="-44" width="10" height="12" fill="#FFFFFF"/>
                 <rect x="-10" y="-40" width="6" height="6" fill="#1B2236"/>
                 <rect x="10" y="-40" width="6" height="6" fill="#1B2236"/>
                 <rect x="-24" y="-12" width="16" height="12" fill="#1B2236"/>
                 <rect x="8" y="-12" width="16" height="12" fill="#1B2236"/>
                 <!-- Stolen Pixel Letter Item held in mouth! -->
                 <rect x="20" y="-42" width="36" height="24" fill="#FFFFFF" stroke="#1B2236" stroke-width="4"/>
                 <rect x="26" y="-34" width="24" height="4" fill="#E83828"/>`
          }
        </g>
      </g>

      <!-- 16-bit Pixel Pelican Sprite Hopping Across Platforms! -->
      ${drawW19PixelPelican({
        x: pelScreenX,
        y: 804 + jumpY,
        scale: 1.15,
        frame: Math.floor(uStep * 8),
        showLetter: letterRecovered,
      })}

      <!-- Bouncing Pixel Letter Item Caught Mid-Air! -->
      ${
        letterAir
          ? `<g transform="translate(${f(airX)},${f(airY)})">
               <rect x="-24" y="-16" width="48" height="32" fill="#FFFFFF" stroke="#1B2236" stroke-width="5"/>
               <rect x="-16" y="-6" width="32" height="6" fill="#E83828"/>
             </g>`
          : ''
      }

      <!-- Iconic Floating 「1UP」 Green Pixel Callout on Strong Beat! -->
      ${
        blockHit
          ? `<text x="${f(pelScreenX + 50)}" y="${f(460 - clamp((uStep - 3.48) / 1.2) * 140)}" text-anchor="middle"
               fill="#4CFF6B" stroke="#1B2236" stroke-width="8" paint-order="stroke"
               font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="68">1UP!</text>`
          : ''
      }

      <!-- Retro 16-bit Top Arcade HUD (SCORE / COINS / WORLD / LIVES) -->
      <rect x="0" y="0" width="1920" height="86" fill="#111626"/>
      <rect x="0" y="82" width="1920" height="6" fill="#F8D830"/>
      <g font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="28" fill="#FFFFFF">
        <text x="64" y="54">SCORE <tspan fill="#F8D830">${String(score).padStart(6, '0')}</tspan></text>
        <text x="580" y="54">COINS <tspan fill="#F8D830">×${12 + (uStep > 2.0 ? 3 : 0)}</tspan></text>
        <text x="1020" y="54">WORLD <tspan fill="#00F0FF">19-1</tspan></text>
        <text x="1500" y="54">LIVES <tspan fill="${blockHit ? '#4CFF6B' : '#FF5C8D'}">×${lives}</tspan></text>
      </g>

      <!-- Hidden Origami Dove (Crisp 16-bit Pixel Edition) -->
      ${renderOrigamiDove({
        x: 1380 - uStep * 35,
        y: 230,
        scale: 1.2,
        beat: localBeat,
        fill: '#FFFFFF',
        accent: '#F8D830',
        stroke: '#1B2236',
        pixel: true,
      })}

      <!-- STAGE CLEAR Pixel Stamp in Bar 3 -->
      ${
        stampPop > 0.05
          ? `<g transform="translate(1580,320) scale(${f(easeOutBack(stampPop, 1.5))})">
               ${renderStamp(19, { x: 0, y: 0, scale: 1.75 })}
             </g>`
          : ''
      }
    </g>

    ${renderTitleCard(world, u, 'pixel')}
  `;
}

// ============================================================================
// WORLD 20: 赛博朋克 (Cyberpunk)
// ============================================================================
export function renderW20Cyberpunk(ctx, world) {
  const { u, localBeat } = ctx;
  // Bar 1: Thrilling high-altitude dive-down from skyscraper canyon onto rain-slicked neon street!
  const diveP = easeOutCubic(clamp(u / 1.35));
  const camY = lerp(240, 0, diveP);

  const ride = evalRideProfile(u, [
    [0, 1.15],
    [1.65, 1.15],
    [1.95, 0.0], // Intercepted by hovering patrol drone scanning the letter!
    [4.25, 0.0],
    [4.55, 1.35], // Authorized! Rockets down the wet neon boulevard!
    [6.0, 1.45],
  ]);

  const zApproach = clamp(ride.s / 3.8);
  const pelX = lerp(520, 1180, zApproach);
  const pelY = 640;
  const pelScale = lerp(0.84, 1.2, zApproach);

  // Event Choreography:
  // u ∈ [1.8 .. 3.15]: Patrol drone scans envelope -> red warning 「地址不存在」
  // u >= 3.1: Giant 5-story skyscraper holographic billboard switches to LIVE FEED of the pelican!
  // Pedestrians tilt umbrellas up staring; pelican tilts visor head up staring at itself (`lookUp`)!
  // u >= 3.85: Patrol drone flips red -> emerald green 「已授权」 + Glowing QR-code stamp!
  const droneScan = smoothstep(1.75, 2.2, u) * (1 - smoothstep(4.5, 5.0, u));
  const billboardLive = u >= 3.05;
  const authorized = u >= 3.85;
  const lookUp = smoothstep(3.15, 3.55, u) * (1 - smoothstep(4.4, 4.8, u));
  const stampPop = smoothstep(4.15, 4.55, u);

  // Diagonal neon rain streaks
  let rain = '';
  for (let r = 0; r < 46; r++) {
    const rx = ((hash1(r * 19.3) * 2100 - u * 420) % 2000 + 2000) % 2000 - 40;
    const ry = ((hash1(r * 7.7) * 1100 + u * 1180) % 1120);
    rain += `<line x1="${f(rx)}" y1="${f(ry)}" x2="${f(rx - 14)}" y2="${f(ry + 44)}" stroke="${r % 3 === 0 ? '#FF1E8E' : '#00F5FF'}" stroke-width="1.6" opacity="0.34"/>`;
  }

  return `
    <rect width="1920" height="1080" fill="url(#g-cyber-sky)"/>
    <g transform="translate(0,${f(camY)})">
      <!-- Towering Cyberpunk Skyscraper Canyon & Elevated Maglev Rail -->
      <g fill="#0A0E24" stroke="#1C2952" stroke-width="2">
        <rect x="40" y="80" width="280" height="580"/><rect x="340" y="160" width="230" height="500"/>
        <rect x="1390" y="120" width="250" height="540"/><rect x="1660" y="60" width="230" height="600"/>
      </g>
      <!-- Elevated Maglev Track -->
      <rect x="0" y="455" width="1920" height="18" fill="#131D3E" stroke="#00F5FF" stroke-width="2"/>
      <rect x="${f(((u * 680) % 2400) - 320)}" y="434" width="320" height="22" rx="8" fill="#FF1E8E" filter="url(#f-glow)"/>

      <!-- COLOSSAL 5-STORY HOLOGRAPHIC SKYSCRAPER BILLBOARD! -->
      <g transform="translate(650,95)">
        <rect x="0" y="0" width="640" height="350" rx="10" fill="rgba(8,14,34,0.92)" stroke="${billboardLive ? '#00F5FF' : '#FF1E8E'}" stroke-width="5" filter="url(#f-glow)"/>
        ${
          billboardLive
            ? `<!-- LIVE CAMERA FEED OF THE PELICAN ITSELF! -->
               <rect x="12" y="12" width="616" height="326" fill="#0B1836"/>
               <g transform="translate(300,265) scale(1.22)">
                 ${drawW20CyberpunkPelican({ x: 0, y: 0, scale: 1, pedalRad: ride.pedalRad, wheelRad: ride.wheelRad(1.1), lookUp, showLetter: false })}
               </g>
               <rect x="26" y="24" width="176" height="32" fill="#FF1E8E"/>
               <text x="114" y="46" text-anchor="middle" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="16">● LIVE FEED 077</text>
               <text x="604" y="324" text-anchor="end" fill="#00F5FF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="24">全城直播：神秘送信鹈鹕</text>`
            : `<text x="320" y="155" text-anchor="middle" fill="#FF1E8E" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="64" letter-spacing="8">NEON CORP</text>
               <text x="320" y="235" text-anchor="middle" fill="#00F5FF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="700" font-size="34" letter-spacing="6">新东京二十二区 · 雨夜特快</text>`
        }
        <rect x="0" y="0" width="640" height="350" fill="url(#pat-scanlines)" opacity="0.35"/>
      </g>

      <!-- Glossy Wet Asphalt Boulevard (Lower HALF Occupied by Neon Puddle Reflections!) -->
      <rect x="0" y="655" width="1920" height="425" fill="#070A18"/>
      <!-- Shimmering Neon Reflections in Rain Puddles Across Lower Half -->
      <g opacity="0.46" filter="url(#f-bokeh)">
        <rect x="670" y="695" width="600" height="295" rx="45" fill="${billboardLive ? '#00F5FF' : '#FF1E8E'}" opacity="0.34"/>
        <ellipse cx="320" cy="840" rx="180" ry="38" fill="#FF1E8E"/>
        <ellipse cx="1580" cy="860" rx="220" ry="44" fill="#00F5FF"/>
        <ellipse cx="${f(pelX)}" cy="785" rx="130" ry="32" fill="#00F5FF"/>
      </g>
      <!-- Mirrored Reflection of Pelican in Wet Puddle! -->
      <g transform="translate(${f(pelX)},745) scale(${f(pelScale)},${f(-pelScale * 0.62)})" opacity="0.36" filter="url(#f-bokeh)">
        ${drawW20CyberpunkPelican({ x: 0, y: 0, scale: 1, pedalRad: ride.pedalRad, wheelRad: ride.wheelRad(1.1), lookUp, showLetter: false })}
      </g>

      <!-- Rain-Coated Street Pedestrians Tilting Neon Umbrellas Up Staring at Billboard! -->
      ${[240, 410, 1520, 1690]
        .map((px, idx) => {
          const tilt = billboardLive ? (idx < 2 ? -24 : 24) : 0;
          return `<g transform="translate(${px},675)">
            <path d="M-20,50 L-16,-20 L16,-20 L20,50 Z" fill="#101830" stroke="#00F5FF" stroke-width="2"/>
            <circle cx="0" cy="-38" r="14" fill="#1B2748"/>
            <g transform="translate(0,-58) rotate(${tilt})">
              <path d="M-56,8 C-48,-36 48,-36 56,8 Z" fill="rgba(0,245,255,0.22)" stroke="${idx % 2 === 0 ? '#00F5FF' : '#FF1E8E'}" stroke-width="3"/>
              <line x1="0" y1="8" x2="0" y2="52" stroke="#DCE5F2" stroke-width="3"/>
            </g>
          </g>`;
        })
        .join('')}

      <!-- Cyberpunk Neon-Rimmed Pelican Looking Up at Its Own Giant Billboard Face! -->
      ${drawW20CyberpunkPelican({
        x: pelX,
        y: pelY,
        scale: pelScale,
        pedalRad: ride.pedalRad,
        wheelRad: ride.wheelRad(1.15),
        lookUp,
        showLetter: true,
      })}

      <!-- Hovering Patrol Drone + Laser Scan Cone + Holographic Status Readout! -->
      ${
        droneScan > 0.02
          ? `<g transform="translate(${f(pelX + 225)},${f(pelY - 135 + Math.sin(u * 5) * 10)})" opacity="${f(droneScan)}">
               <!-- Laser Scan Cone hitting envelope -->
               <polygon points="-14,16 -145,58 -135,108" fill="${authorized ? '#2CE89B' : '#FF2E43'}" opacity="0.28"/>
               <!-- Drone Chassis -->
               <polygon points="-48,0 -24,-22 24,-22 48,0 24,22 -24,22" fill="#121830" stroke="${authorized ? '#2CE89B' : '#FF2E43'}" stroke-width="3.5" filter="url(#f-glow)"/>
               <circle cx="-12" cy="0" r="10" fill="${authorized ? '#2CE89B' : '#FF2E43'}" filter="url(#f-bloom)"/>
               <!-- Holographic Warning -> Authorized Projection -->
               <g transform="translate(105,-58)">
                 <rect x="-110" y="-34" width="248" height="68" rx="6" fill="rgba(7,10,24,0.9)" stroke="${authorized ? '#2CE89B' : '#FF2E43'}" stroke-width="3"/>
                 <text x="14" y="10" text-anchor="middle" fill="${authorized ? '#2CE89B' : '#FF2E43'}" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="30" filter="url(#f-glow)">
                   ${authorized ? '已授权 ✓' : '地址不存在 ✕'}
                 </text>
               </g>
             </g>`
          : ''
      }

      <!-- Glowing Neon QR-Code Stamp -->
      ${
        stampPop > 0.05
          ? `<g transform="translate(1660,780) scale(${f(easeOutBack(stampPop, 1.5))})">
               ${renderStamp(20, { x: 0, y: 0, scale: 1.65, glow: true })}
             </g>`
          : ''
      }

      <!-- Hidden Origami Dove (Neon Holo Wireframe Edition) -->
      ${renderOrigamiDove({
        x: 340 + u * 55,
        y: 265,
        scale: 0.9,
        beat: localBeat,
        fill: '#070B1C',
        accent: '#FF1E8E',
        stroke: '#00F5FF',
      })}

      ${rain}
    </g>

    ${renderTitleCard(world, u, 'cyberpunk')}
  `;
}

// ============================================================================
// WORLD 21: 蒸汽波 (Vaporwave)
// ============================================================================
export function renderW21Vaporwave(ctx, world) {
  const { u, localBeat } = ctx;
  // CASSETTE TAPE-SKIP STUTTER right at the highlight [2.75 .. 3.625] (3.5 jagged loops!)
  const { uEff, stuttering, repIdx } = applyTapeStutter(u, 2.75, 0.25, 3.5);

  const ride = evalRideProfile(uEff, [
    [0, 0.9],
    [6.0, 0.9],
  ]);

  // Event Choreography on the Retro Win95 Desktop:
  // 1) Main window `PELICAN_DRIVE.EXE` shows Vaporwave sunset grid + palm trees + marble bust + pelican!
  // 2) Cursor swoops in [1.1 .. 2.2] and DRAGS desktop icon `LETTER.MSG` straight into the `回收站 (Recycle Bin)`!
  // 3) Pelican literally RIDES OUT of its desktop window [2.1 .. 3.9], dives into Recycle Bin, and drags LETTER.MSG back out!
  // 4) During [2.75..3.625], cassette tape stutters 3.5x — Greek marble bust nods in jagged stepped beats!
  const dragP = smoothstep(1.15, 2.05, uEff);
  const rescueP = smoothstep(2.1, 3.15, uEff);
  const returned = uEff >= 3.25;

  // Desktop cursor dragging LETTER.MSG into Recycle Bin (x=185, y=820)
  const curX = lerp(940, 195, dragP) + (uEff > 2.2 ? (uEff - 2.2) * 260 : 0);
  const curY = lerp(520, 810, dragP);

  // Pelican rides out of the main window toward Recycle Bin then returns victorious!
  let pelX = 960;
  let pelY = 675;
  let pelScale = 1.05;
  if (uEff >= 2.05 && uEff < 3.45) {
    const outP = smoothstep(2.05, 2.75, uEff);
    pelX = lerp(960, 290, outP);
    pelY = lerp(675, 815, outP);
    pelScale = lerp(1.05, 0.92, outP);
  } else if (uEff >= 3.45) {
    const backP = smoothstep(3.45, 4.45, uEff);
    pelX = lerp(290, 1140, backP);
    pelY = lerp(815, 660, backP);
    pelScale = lerp(0.92, 1.12, backP);
  }

  // Greek Marble Bust nodding in choppy tape-skip rhythm!
  const bustNod = stuttering ? (repIdx % 2 === 0 ? 14 : -10) : Math.sin(localBeat * Math.PI) * 5;
  const stampPop = smoothstep(4.35, 4.75, u);

  // Perspective neon magenta wireframe grid lines inside main vaporwave window
  let vGrid = '';
  for (let i = -8; i <= 8; i++) {
    vGrid += `<line x1="${f(570 + i * 28)}" y1="350" x2="${f(570 + i * 165)}" y2="710" stroke="#FF71CE" stroke-width="2" opacity="0.72"/>`;
  }
  for (let r = 0; r < 9; r++) {
    const t = ((r / 9) + ((uEff * 0.45) % (1 / 9)));
    const gy = 350 + t * t * 360;
    vGrid += `<line x1="0" y1="${f(gy)}" x2="1140" y2="${f(gy)}" stroke="#01CDFE" stroke-width="2" opacity="0.7"/>`;
  }

  return `
    <!-- Classic Retro Win95 Teal Desktop Wallpaper -->
    <rect width="1920" height="1080" fill="#008080"/>
    <rect width="1920" height="1080" fill="url(#pat-scanlines)" opacity="0.16"/>

    <!-- Desktop Icons Left Column: Recycle Bin (回收站) & My Computer -->
    <g transform="translate(120,210)" font-family="'Noto Sans CJK SC',sans-serif" font-size="22" fill="#FFFFFF" text-anchor="middle">
      <rect x="-32" y="-34" width="64" height="52" fill="#C0C0C0" stroke="#111" stroke-width="3"/>
      <rect x="-24" y="-26" width="48" height="32" fill="#01CDFE"/>
      <text x="0" y="46">我的电脑</text>
    </g>
    <!-- RECYCLE BIN (回收站) Target Icon -->
    <g transform="translate(185,800)" font-family="'Noto Sans CJK SC',sans-serif" font-size="24" fill="#FFFFFF" text-anchor="middle">
      <polygon points="-38,-46 38,-46 30,36 -30,36" fill="${dragP > 0.85 && !returned ? '#FF71CE' : '#C0C0C0'}" stroke="#111" stroke-width="3.5"/>
      <rect x="-44" y="-56" width="88" height="12" fill="#E0E0E0" stroke="#111" stroke-width="3"/>
      <line x1="-14" y1="-34" x2="-10" y2="24" stroke="#404040" stroke-width="3"/>
      <line x1="0" y1="-34" x2="0" y2="24" stroke="#404040" stroke-width="3"/>
      <line x1="14" y1="-34" x2="10" y2="24" stroke="#404040" stroke-width="3"/>
      <text x="0" y="68" font-weight="700">回收站</text>
    </g>

    <!-- Cascading Aesthetic Pop-Up Window #2 (Top-Right): Classical Greek Marble Bust Nodding! -->
    <g transform="translate(1390,120)">
      <rect x="0" y="0" width="450" height="430" fill="#C0C0C0" stroke="#FFFFFF" stroke-width="3"/>
      <polyline points="0,430 450,430 450,0" fill="none" stroke="#404040" stroke-width="3.5"/>
      <rect x="6" y="6" width="438" height="36" fill="#800080"/>
      <text x="18" y="30" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="17">HELIOS_BUST.BMP</text>
      <rect x="12" y="50" width="426" height="368" fill="#1F0B3B"/>
      <!-- Classical Marble Bust Nodding with Cassette Skip! -->
      <g transform="translate(225,295) rotate(${f(bustNod)})">
        <polygon points="-78,110 -52,24 52,24 78,110" fill="#ECE6F7" stroke="#8C7CB6" stroke-width="3"/>
        <ellipse cx="0" cy="-42" rx="54" ry="70" fill="#F5F1FC" stroke="#8C7CB6" stroke-width="3"/>
        <!-- Sculpted Classical Curly Hair & Blank Marble Eyes -->
        <path d="M-56,-56 C-72,-115 72,-115 56,-56 C42,-82 -42,-82 -56,-56 Z" fill="#D9D0EE" stroke="#8C7CB6" stroke-width="2.5"/>
        <ellipse cx="-20" cy="-42" rx="10" ry="6" fill="#C4B8DF"/>
        <ellipse cx="20" cy="-42" rx="10" ry="6" fill="#C4B8DF"/>
        <path d="M0,-44 L-6,-18 L8,-18" fill="none" stroke="#8C7CB6" stroke-width="3"/>
        <path d="M-16,0 Q0,8 16,0" fill="none" stroke="#8C7CB6" stroke-width="3"/>
      </g>
      <text x="225" y="400" text-anchor="middle" fill="#01CDFE" font-family="'Noto Sans CJK SC',sans-serif" font-weight="700" font-size="22">ＡＥＳＴＨＥＴＩＣ</text>
    </g>

    <!-- Main Vaporwave Viewport Window (PELICAN_DRIVE.EXE) -->
    <g transform="translate(360,150)">
      <rect x="0" y="0" width="1164" height="752" fill="#C0C0C0" stroke="#FFFFFF" stroke-width="3.5"/>
      <polyline points="0,752 1164,752 1164,0" fill="none" stroke="#404040" stroke-width="4"/>
      <rect x="6" y="6" width="1152" height="38" fill="#000080"/>
      <text x="18" y="31" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="18">PELICAN_DRIVE.EXE — 1988 MALL SOFT TAPE</text>
      <!-- Window Close/Min Buttons -->
      <rect x="1124" y="12" width="26" height="26" fill="#C0C0C0" stroke="#404040" stroke-width="2"/>
      <text x="1137" y="31" text-anchor="middle" fill="#111" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="18">×</text>

      <!-- Inside Vaporwave Canvas -->
      <g transform="translate(12,50)">
        <defs><clipPath id="clip-w21-win"><rect x="0" y="0" width="1140" height="690"/></clipPath></defs>
        <g clip-path="url(#clip-w21-win)">
          <rect width="1140" height="350" fill="url(#g-vapor-sky)"/>
          <rect y="350" width="1140" height="340" fill="#170932"/>
          <!-- Iconic Striped Vaporwave Sunset Sun -->
          <circle cx="570" cy="255" r="145" fill="url(#g-vapor-sun)"/>
          <g fill="#2B0E4E">
            <rect x="420" y="265" width="300" height="8"/><rect x="420" y="288" width="300" height="12"/>
            <rect x="420" y="314" width="300" height="16"/><rect x="420" y="342" width="300" height="20"/>
          </g>
          <!-- Perspective Neon Wireframe Horizon Grid -->
          ${vGrid}
          <!-- Low-Poly Palm Tree Silhouettes -->
          <g fill="#120628">
            <polygon points="150,360 170,360 190,150 176,150"/>
            <path d="M180,155 Q110,120 75,168 M180,155 Q245,115 280,165 M180,155 Q130,175 95,215 M180,155 Q235,175 268,210"
              stroke="#120628" stroke-width="18" stroke-linecap="round"/>
            <polygon points="965,360 985,360 955,165 940,165"/>
            <path d="M948,170 Q880,130 845,175 M948,170 Q1015,130 1055,178" stroke="#120628" stroke-width="18" stroke-linecap="round"/>
          </g>
        </g>
      </g>
    </g>

    <!-- Desktop File Icon LETTER.MSG Being Dragged Into Recycle Bin! -->
    ${
      uEff < 2.15
        ? `<g transform="translate(${f(curX - 18)},${f(curY - 12)})">
             <rect x="-26" y="-30" width="52" height="62" fill="#FFFFFF" stroke="#000080" stroke-width="3"/>
             <polygon points="12,-30 26,-16 12,-16" fill="#C0C0C0" stroke="#000080" stroke-width="2"/>
             <text x="0" y="10" text-anchor="middle" fill="#000080" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="13">MSG</text>
             <text x="0" y="50" text-anchor="middle" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-size="14">LETTER.MSG</text>
           </g>`
        : ''
    }

    <!-- Classical Marble + Wireframe Pelican LITERALLY RIDING OUT OF ITS WINDOW INTO THE RECYCLE BIN! -->
    ${drawW21VaporwavePelican({
      x: pelX,
      y: pelY,
      scale: pelScale,
      pedalRad: ride.pedalRad,
      wheelRad: ride.wheelRad(1.15),
      showLetter: returned,
    })}

    <!-- Pixelated Arrow Cursor -->
    <g transform="translate(${f(curX)},${f(curY)})">
      <polygon points="0,0 0,34 9,26 18,40 24,36 15,22 28,20" fill="#FFFFFF" stroke="#111" stroke-width="2.5"/>
    </g>

    <!-- Cassette Tape-Skip Visual Banner During Stutter! -->
    ${
      stuttering
        ? `<g transform="translate(960,115)">
             <rect x="-240" y="-28" width="480" height="52" fill="#FF71CE" stroke="#FFFFFF" stroke-width="3"/>
             <text x="0" y="9" text-anchor="middle" fill="#170932" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="24">▐▐ TAPE SKIP LOOP ×${repIdx + 1}</text>
           </g>`
        : ''
    }

    <!-- Retro Dialog Box Stamp 「邮件已发送」 in Bar 3 -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1595,775) scale(${f(easeOutBack(stampPop, 1.5))})">
             ${renderStamp(21, { x: 0, y: 0, scale: 2.1 })}
           </g>`
        : ''
    }

    <!-- Hidden Origami Dove (Wireframe Vaporwave Edition) -->
    ${renderOrigamiDove({
      x: 560 + uEff * 40,
      y: 280,
      scale: 0.9,
      beat: localBeat,
      fill: '#F2EEF8',
      accent: '#FF71CE',
      stroke: '#01CDFE',
    })}

    <!-- Classic Win95 Bottom Taskbar -->
    <rect x="0" y="1028" width="1920" height="52" fill="#C0C0C0" stroke="#FFFFFF" stroke-width="2"/>
    <rect x="10" y="1036" width="124" height="36" fill="#D4D4D4" stroke="#404040" stroke-width="2"/>
    <text x="72" y="1061" text-anchor="middle" fill="#111" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="20">⊞ 开始</text>
    <text x="1880" y="1060" text-anchor="end" fill="#111" font-family="'DejaVu Sans Mono',monospace" font-size="18">PM 04:20 // 1988</text>

    ${renderTitleCard(world, u, 'vaporwave')}
  `;
}

// ============================================================================
// WORLD 22: 故障艺术 (Glitch Art)
// ============================================================================
export function renderW22Glitch(ctx, world) {
  const { u, localBeat } = ctx;
  // Deliberately choppy frame-dropping glitch cadence!
  const uDrop = steppedTime(u, 8);
  const jitter = (hash1(Math.floor(u * 14) * 9.7) - 0.5) * 2;

  // Event Choreography:
  // u ∈ [0 .. 1.95]: Corrupted video player tears & frame-skips as envelope address corrupts into mojibake!
  // u ∈ [1.95 .. 3.25]: HARD FREEZE! Fatal corrupted error box slams center screen: 「信件无法投递」!
  // u >= 3.25: Pelican SMASHES & RIDES STRAIGHT OUT OF THE ERROR DIALOG shattering its frame —
  //            as it bursts out, every corrupted mojibake character snaps cleanly back into readable text!
  const frozen = u >= 1.95 && u < 3.25;
  const burstOut = smoothstep(3.25, 4.1, u);
  const ride = evalRideProfile(uDrop, [
    [0, 1.15],
    [1.9, 1.15],
    [1.95, 0.0], // Frozen solid!
    [3.25, 0.0],
    [3.35, 1.6], // Smashes out of the error box!
    [6.0, 1.65],
  ]);

  const pelX = frozen ? 960 : u < 1.95 ? 260 + uDrop * 340 : lerp(960, 1820, smoothstep(3.25, 5.75, u));
  const pelY = 665 + (frozen ? 0 : jitter * 12);

  // Address garbling -> restoring one character at a time!
  const cleanChars = ['收', '件', '人', '：', '画', '风', '尽', '头'];
  const garbageChars = ['#', '▓', '%', 'Ø', '@', '!', '░', '¤'];
  let displayAddr = '';
  for (let i = 0; i < cleanChars.length; i++) {
    const isClean = u < 0.8 || u >= 3.55 + i * 0.16;
    displayAddr += isClean ? cleanChars[i] : garbageChars[(i + Math.floor(u * 12)) % garbageChars.length];
  }

  // Torn horizontal glitch scan-strips & digital macroblock artifacts
  let blocks = '';
  for (let i = 0; i < 20; i++) {
    const seed = Math.floor(u * 10) * 19 + i;
    const bx = hash1(seed * 3.1) * 1920;
    const by = hash1(seed * 7.3) * 960;
    const bw = 45 + hash1(seed * 5.9) * 320;
    const bh = 8 + hash1(seed * 11.1) * 36;
    const col = ['#FF0055', '#00FFFF', '#00FF9C', '#FFFFFF', '#7B2CBF'][i % 5];
    blocks += `<rect x="${f(bx)}" y="${f(by)}" width="${f(bw)}" height="${f(bh)}" fill="${col}" opacity="${f(frozen ? 0.42 : 0.25)}" shape-rendering="crispEdges"/>`;
  }

  const stampPop = smoothstep(4.5, 4.9, u);

  return `
    <!-- Corrupted Digital Video Player Canvas -->
    <rect width="1920" height="1080" fill="#080A10"/>
    <!-- Horizontal Torn RGB Signal Stripes -->
    <g opacity="0.28">
      <rect x="0" y="185" width="1920" height="44" fill="#FF0055" transform="translate(${f(jitter * 40)},0)"/>
      <rect x="0" y="510" width="1920" height="62" fill="#00FFFF" transform="translate(${f(-jitter * 55)},0)"/>
      <rect x="0" y="790" width="1920" height="32" fill="#00FF9C" transform="translate(${f(jitter * 30)},0)"/>
    </g>
    ${blocks}

    <!-- Corrupted Address Packet Banner Showing Mojibake -> Snap-Back Restoration! -->
    <g transform="translate(960,215)">
      <rect x="-390" y="-44" width="780" height="84" fill="rgba(12,16,28,0.92)" stroke="${u >= 4.7 ? '#00FF9C' : '#FF0055'}" stroke-width="3.5"/>
      <text x="-4" y="14" text-anchor="middle" fill="#FF0055" opacity="0.7" font-family="'Noto Sans CJK SC',monospace" font-weight="900" font-size="42" letter-spacing="8">${displayAddr}</text>
      <text x="4" y="14" text-anchor="middle" fill="#00FFFF" opacity="0.7" font-family="'Noto Sans CJK SC',monospace" font-weight="900" font-size="42" letter-spacing="8">${displayAddr}</text>
      <text x="0" y="14" text-anchor="middle" fill="${u >= 4.7 ? '#00FF9C' : '#FFFFFF'}" font-family="'Noto Sans CJK SC',monospace" font-weight="900" font-size="42" letter-spacing="8">${displayAddr}</text>
    </g>

    <!-- FATAL ERROR DIALOG BOX 「信件无法投递」 (Shatters Open as Pelican Rides Straight Out of It!) -->
    ${
      u >= 1.95
        ? `<g transform="translate(960,555)">
             <!-- RGB Offset Shadow Frames -->
             <rect x="${f(-368 - burstOut * 65)}" y="-178" width="736" height="330" fill="none" stroke="#FF0055" stroke-width="6" opacity="0.8"/>
             <rect x="${f(-352 + burstOut * 65)}" y="-162" width="736" height="330" fill="none" stroke="#00FFFF" stroke-width="6" opacity="0.8"/>
             <!-- Main Error Box (splits apart right side when pelican bursts through!) -->
             <rect x="-360" y="-170" width="${f(720 - burstOut * 210)}" height="330" fill="#12141E" stroke="#FFFFFF" stroke-width="4"/>
             <rect x="-360" y="-170" width="${f(720 - burstOut * 210)}" height="48" fill="#FF0055"/>
             <text x="-336" y="-138" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="22">FATAL_ERROR // 0x00000077</text>
             <text x="-18" y="8" text-anchor="middle" fill="#FFFFFF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="60" opacity="${f(1 - burstOut * 0.7)}">信件无法投递</text>
             <text x="-18" y="64" text-anchor="middle" fill="#00FFFF" font-family="'DejaVu Sans Mono',monospace" font-size="20" opacity="${f(1 - burstOut * 0.8)}">ERR_STYLE_OVERFLOW :: RETRYING...</text>
             <!-- Shattered Floating Error Shards Flying Right! -->
             ${
               burstOut > 0.05
                 ? `<g fill="#FF0055" stroke="#00FFFF" stroke-width="3">
                      <polygon points="${f(260 + burstOut * 280)},-120 ${f(340 + burstOut * 340)},-80 ${f(280 + burstOut * 300)},-20"/>
                      <polygon points="${f(290 + burstOut * 360)},20 ${f(380 + burstOut * 420)},65 ${f(310 + burstOut * 350)},120"/>
                      <rect x="${f(230 + burstOut * 310)}" y="-45" width="74" height="24" fill="#00FF9C"/>
                    </g>`
                 : ''
             }
           </g>`
        : ''
    }

    <!-- RGB-Split Deconstructed Glitch Pelican Smashing Out of the Error Box! -->
    ${drawW22GlitchPelican({
      x: pelX,
      y: pelY,
      scale: 1.24,
      wheelRad: ride.wheelRad(1.15),
      jitter: frozen ? 0 : jitter,
      showLetter: true,
    })}

    <!-- Hidden Origami Dove (RGB-Split Glitch Edition) -->
    ${renderOrigamiDove({
      x: 340 + uDrop * 65,
      y: 350,
      scale: 0.95,
      beat: localBeat,
      fill: '#080A10',
      accent: '#FF0055',
      stroke: '#00FFFF',
    })}

    <!-- Chromatic Error-Icon Stamp in Bar 3 -->
    ${
      stampPop > 0.05
        ? `<g transform="translate(1610,335) scale(${f(easeOutBack(stampPop, 1.5))})">
             ${renderStamp(22, { x: 0, y: 0, scale: 1.65, glow: true })}
           </g>`
        : ''
    }

    <!-- Corrupted Fake Video Player Bottom HUD Bar (Part of World 22's Carrier!) -->
    <g transform="translate(0,956)" pointer-events="none">
      <rect x="0" y="0" width="1920" height="124" fill="rgba(8,10,16,0.88)"/>
      <rect x="64" y="28" width="1792" height="10" fill="#2A2F42"/>
      <rect x="64" y="28" width="${f(clamp(u / 6) * 1792)}" height="10" fill="#FF0055"/>
      <rect x="${f(64 + clamp(u / 6) * 1792)}" y="20" width="14" height="26" fill="#00FFFF"/>
      <text x="64" y="84" fill="#00FF9C" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="22">
        ${frozen ? '⏸ BUFFER_HALTED [99%]' : '▶ SIGNAL_RECOVERING // FRAME_DROP: TRUE'}
      </text>
      <text x="1856" y="84" text-anchor="end" fill="#FF0055" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="22">
        02:1${Math.min(7, Math.floor(1 + u))} / 02:29 :: ERR_22
      </text>
    </g>
    <rect width="1920" height="1080" fill="url(#pat-scanlines)" opacity="0.28" pointer-events="none"/>

    ${renderTitleCard(world, u, 'glitch')}
  `;
}
