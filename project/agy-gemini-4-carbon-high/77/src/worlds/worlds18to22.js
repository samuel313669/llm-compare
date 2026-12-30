// Worlds 18 - 22 Pure SVG Scene Renderers
// 18 Street Graffiti Long-Take | 19 16-Bit Pixel Platformer | 20 Rainy Cyberpunk Metropolis
// 21 Retro Desktop Vaporwave   | 22 Corrupted Player Glitch Art

import {
  clamp,
  lerp,
  smoothstep,
  easeOutCubic,
  easeOutBack,
  integrateRide,
  SPEED_PROFILES,
  hash01,
  f1,
} from '../data/timeline.js';
import { renderStyledPelican } from '../svg/pelicans.js';
import { renderPostmark, renderWorldLetter } from '../svg/stamps.js';

// ============================================================================
// 4.18 街头涂鸦 (Graffiti) - Continuous Long-Take Brick Wall, Living Tag & Crooked Stroke!
// ============================================================================
export function renderWorld18(u) {
  const kin = integrateRide(u, SPEED_PROFILES.steadyCruise, {
    totalDistPx: 2200,
    wheelRadius: 37,
  });

  // Long-take camera panning continuously along a 4200px urban wall!
  const wallPan = -lerp(0, 2100, clamp(u / 6.0, 0, 1));
  const pelicanWorldX = 520 + kin.distPx;

  // Living wall character peels off at u >= 0.8s, chases pelican & sprays signature at u=2.3s!
  const charAlive = smoothstep(0.75, 1.25, u);
  const stamped = u >= 2.4;

  // Pelican sprays "PELICAN" across the wall [2.4 .. 3.9], last stroke goes crooked!
  // At u >= 4.05, pelican sprays an arrow pointing back at itself!
  const sprayProg = clamp((u - 2.35) / 1.45, 0, 1);
  const arrowShow = smoothstep(4.0, 4.4, u);

  return `
    <g>
      <!-- Continuous Scrolling Urban Wall: Brick Wall + Corrugated Roller Shutter + Underpass -->
      <g transform="translate(${f1(wallPan)}, 0)">
        <rect x="0" y="0" width="4300" height="880" fill="url(#pat-bricks)" />
        <!-- Corrugated Roller Shutter Section -->
        <rect x="1180" y="180" width="680" height="700" fill="url(#pat-shutter)" stroke="#232629" stroke-width="8" />
        <!-- Concrete Subway Underpass Arch Section -->
        <rect x="2780" y="0" width="1400" height="880" fill="#3a3d42" />
        <path d="M2950,880 V360 A360,240 0 0,1 3670,360 V880 Z" fill="#1e2024" stroke="#585d66" stroke-width="14" />

        <!-- Layered Background Wildstyle Tags, Wheatpaste Stickers & Dripping Paint -->
        <g opacity="0.88" filter="url(#flt-spray)">
          <text x="260" y="420" font-size="150" font-weight="900" fill="#ff2e93" stroke="#111" stroke-width="8" transform="rotate(-8 260 420)">FLOW</text>
          <path d="M310,430 V520 M450,415 V545 M590,410 V495" stroke="#ff2e93" stroke-width="8" stroke-linecap="round" />
          <rect x="860" y="250" width="220" height="140" transform="rotate(7 860 250)" fill="#ffde00" stroke="#111" stroke-width="5" />
          <text x="970" y="335" text-anchor="middle" font-size="42" font-weight="900" fill="#111" transform="rotate(7 860 250)">STREET!</text>
        </g>

        <!-- Pelican's Own Spray-Painted Tag on the Wall — With Crooked Final Stroke & Cheeky Arrow! -->
        ${
          sprayProg > 0.02
            ? `<g transform="translate(1920, 390)">
                 <!-- Crisp Neon Spray Letters + Hilariously Crooked Last Stroke Dropping Down! -->
                 <path d="M0,0 V-110 H55 V-55 H0
                          M95,0 V-110 H155 M95,-55 H145 M95,0 H155
                          M195,-110 V0 H255
                          M295,-110 V0
                          M395,-105 C330,-110 330,5 395,0
                          M435,0 L468,-110 L502,0 M446,-38 H490
                          M545,0 V-110 L605,-10 L605,-95 L655,145"
                       fill="none" stroke="#39ff88" stroke-width="16" stroke-linecap="round" stroke-linejoin="round"
                       stroke-dasharray="${f1(sprayProg * 1950)} 2100" filter="url(#flt-spray)" />
                 ${
                   arrowShow > 0.02
                     ? `<!-- Pelican's Follow-up Arrow Pointing Right at Itself! -->
                        <g opacity="${f1(arrowShow)}" stroke="#ffde00" stroke-width="10" fill="none" stroke-linecap="round">
                          <path d="M675,150 Q785,205 ${f1(pelicanWorldX - 1920 - 60)},295" />
                          <polyline points="${f1(pelicanWorldX - 1920 - 95)},268 ${f1(pelicanWorldX - 1920 - 55)},298 ${f1(pelicanWorldX - 1920 - 98)},315" />
                          <text x="720" y="135" font-size="38" font-weight="900" fill="#ffde00" stroke="#111" stroke-width="2">是我！↗</text>
                        </g>`
                     : ''
                 }
               </g>`
            : ''
        }

        <!-- Asphalt Sidewalk -->
        <rect x="0" y="880" width="4300" height="200" fill="#232528" stroke="#111" stroke-width="6" />

        <!-- 2D Painted Wall Graffiti Character Coming Alive & Chasing With Spray Can! -->
        <g transform="translate(${f1(lerp(720, pelicanWorldX - 195, charAlive))}, ${f1(lerp(660, 865, charAlive))})">
          <!-- Crowned Boombox/B-Boy Painted Character -->
          <polygon points="-24,-148 -14,-128 0,-152 14,-128 24,-148 20,-118 -20,-118" fill="#ffde00" stroke="#111" stroke-width="3" />
          <circle cx="0" cy="-94" r="26" fill="#ff2e93" stroke="#111" stroke-width="4.5" />
          <circle cx="9" cy="-98" r="5" fill="#fff" />
          <path d="M-26,-68 L24,-68 L32,-16 L-22,-16 Z" fill="#a855f7" stroke="#111" stroke-width="4.5" />
          <line x1="-10" y1="-16" x2="${f1(-26 + Math.sin(u * 18) * 26)}" y2="14" stroke="#39ff88" stroke-width="8" stroke-linecap="round" />
          <line x1="12" y1="-16" x2="${f1(26 - Math.sin(u * 18) * 26)}" y2="14" stroke="#39ff88" stroke-width="8" stroke-linecap="round" />
          <!-- Shaking Spray Can + Neon Mist Cone Tagging the Letter! -->
          <rect x="34" y="-76" width="18" height="32" rx="3" fill="#ffffff" stroke="#111" stroke-width="3" />
          ${
            u >= 1.9 && u <= 2.7
              ? `<polygon points="52,-68 135,-96 135,-40" fill="#39ff88" opacity="0.48" />`
              : ''
          }
        </g>

        <!-- Aerosol Graffiti Pelican Riding & Tagging the Wall! -->
        <g transform="translate(${f1(pelicanWorldX)}, 880) scale(1.26)">
          ${renderStyledPelican(18, kin, { u, hasLetter: true, stamped })}
          ${
            u >= 2.35 && u <= 4.35
              ? `<!-- Pelican Holding Its Own Spray Can Aimed at the Brick Wall! -->
                 <g transform="translate(-8, -142)">
                   <rect x="-8" y="-16" width="16" height="28" rx="3" fill="#ffde00" stroke="#111" stroke-width="2.5" />
                   <polygon points="-8,-14 -72,-56 -52,-20" fill="#39ff88" opacity="0.52" />
                 </g>`
              : ''
          }
        </g>
      </g>

      <!-- Dripping Slap-Sticker Graffiti Title Card -->
      <g transform="translate(76, 68) rotate(-3)">
        <rect x="0" y="0" width="490" height="98" rx="14" fill="#111111" stroke="#39ff88" stroke-width="5" />
        <rect x="12" y="12" width="68" height="74" rx="8" fill="#ff2e93" />
        <text x="46" y="61" text-anchor="middle" font-size="34" font-weight="900" fill="#ffffff" font-family="Impact, sans-serif">18</text>
        <text x="102" y="48" font-size="31" font-weight="900" fill="#39ff88" font-family="sans-serif">街头涂鸦</text>
        <text x="102" y="79" font-size="18" font-weight="900" fill="#ffde00" font-family="Impact, sans-serif" letter-spacing="4">STREET GRAFFITI</text>
        <path d="M56,98 V124 M395,98 V132 M430,98 V116" stroke="#39ff88" stroke-width="6" stroke-linecap="round" />
      </g>
    </g>`;
}

// ============================================================================
// 4.19 像素艺术 (Pixel Art) - 16-Bit Side-Scroller, Pit Jump, Stomp, Brick Bump & 1UP!
// ============================================================================
export function renderWorld19(u) {
  // Quantized 15fps retro console step clock for authentic 16-bit feel!
  const qU = Math.floor(u * 16) / 16;
  const worldX = lerp(260, 2180, clamp(qU / 6.0, 0, 1));
  const camX = -clamp(worldX - 680, 0, 1100);

  // Action choreography along worldX:
  // Pit spans [840 .. 1040]; Pixel Critter at x=1160 gets stomped at u ~ 2.55s!
  // Floating Brick Block at x=1380 gets bumped at u ~ 3.45s to catch the airborne letter -> 1UP!
  let jumpY = 0;
  if (u >= 1.75 && u < 2.6) {
    // Jump cleanly over pit directly onto the spiky/purple pixel critter!
    jumpY = -Math.sin(((u - 1.75) / 0.85) * Math.PI) * 190;
  } else if (u >= 2.6 && u < 3.1) {
    // Bounce off stomped critter!
    jumpY = -Math.sin(((u - 2.6) / 0.5) * Math.PI) * 105;
  } else if (u >= 3.15 && u < 3.85) {
    // Jump up to bonk the floating brick block!
    jumpY = -Math.sin(((u - 3.15) / 0.7) * Math.PI) * 165;
  }

  const critterStomped = u >= 2.55;
  const brickBump = u >= 3.42 && u < 3.7 ? -24 : 0;
  const got1Up = u >= 3.5;
  const lives = got1Up ? 4 : 3;
  const score = got1Up ? 87700 : critterStomped ? 78500 : 77000;

  // Pixel letter stolen by critter until stomped [0.8 .. 2.55], pops high into air [2.55 .. 3.5], caught at 3.5!
  const stolen = u >= 0.6 && u < 2.55;
  const letterPopup = u >= 2.55 && u < 3.52;

  return `
    <g shape-rendering="crispEdges">
      <!-- 16-Bit Sky Palette -->
      <rect width="1920" height="1080" fill="#5c94fc" />

      <!-- Parallax Pixel Clouds & Distant Stepped Pixel Hills -->
      <g transform="translate(${f1(camX * 0.35)}, 0)">
        ${[220, 760, 1340, 1880]
          .map(
            (cx, i) => `
            <g transform="translate(${cx}, ${190 + (i % 2) * 70})" fill="#ffffff">
              <rect x="0" y="16" width="128" height="32" />
              <rect x="24" y="0" width="80" height="16" />
            </g>
            <g transform="translate(${cx - 90}, 840)" fill="#00a800" stroke="#005800" stroke-width="8">
              <rect x="0" y="-96" width="240" height="96" />
              <rect x="40" y="-144" width="160" height="48" />
              <rect x="80" y="-176" width="80" height="32" />
            </g>`
          )
          .join('')}
      </g>

      <!-- Main Scrolling Level Geometry -->
      <g transform="translate(${f1(camX)}, 0)">
        <!-- Left Platform [0 .. 840] & Right Platform [1040 .. 2900] with Bottomless Pit Gap [840 .. 1040]! -->
        <rect x="0" y="840" width="840" height="240" fill="#c84c0c" stroke="#181425" stroke-width="8" />
        <rect x="0" y="840" width="840" height="32" fill="#00b800" />

        <rect x="1040" y="840" width="1900" height="240" fill="#c84c0c" stroke="#181425" stroke-width="8" />
        <rect x="1040" y="840" width="1900" height="32" fill="#00b800" />

        <!-- Spinning Pixel Coins -->
        ${[520, 620, 940, 1680, 1780]
          .map(
            (cx, idx) =>
              worldX < cx + 20
                ? `<g transform="translate(${cx}, ${idx === 2 ? 620 : 740})">
                     <rect x="-12" y="-20" width="24" height="40" fill="#ffde00" stroke="#181425" stroke-width="4" />
                     <rect x="-4" y="-12" width="8" height="24" fill="#ff9e00" />
                   </g>`
                : ''
          )
          .join('')}

        <!-- Floating Brick Row & Bumpable Brick Block at x = 1380! -->
        <g transform="translate(1300, 560)">
          <rect x="0" y="0" width="64" height="64" fill="#c84c0c" stroke="#181425" stroke-width="6" />
          <g transform="translate(64, ${brickBump})">
            <rect x="0" y="0" width="64" height="64" fill="${got1Up ? '#9b8c7c' : '#ffbe0b'}" stroke="#181425" stroke-width="6" />
            <text x="32" y="46" text-anchor="middle" font-size="42" font-weight="900" fill="#181425" font-family="monospace">?</text>
          </g>
          <rect x="128" y="0" width="64" height="64" fill="#c84c0c" stroke="#181425" stroke-width="6" />
        </g>

        <!-- Purple Pixel Critter Running With Letter -> Squished Flat When Stomped! -->
        <g transform="translate(${f1(critterStomped ? 1160 : lerp(740, 1160, clamp(u / 2.55, 0, 1)))}, 840)">
          <g transform="scale(1, ${critterStomped ? '0.28' : '1'})">
            <rect x="-32" y="-56" width="64" height="44" fill="#9b5de5" stroke="#181425" stroke-width="6" />
            <rect x="-20" y="-42" width="10" height="12" fill="#ffffff" />
            <rect x="10" y="-42" width="10" height="12" fill="#ffffff" />
            <rect x="-28" y="-12" width="18" height="12" fill="#181425" />
            <rect x="10" y="-12" width="18" height="12" fill="#181425" />
          </g>
          ${
            stolen
              ? `<g transform="translate(36, -46) scale(0.55)">${renderWorldLetter(19)}</g>`
              : ''
          }
        </g>

        <!-- Airborne Bouncing Pixel Letter Item Between Stomp & Brick Catch! -->
        ${
          letterPopup
            ? `<g transform="translate(${f1(lerp(1160, 1396, (u - 2.55) / 0.97))}, ${f1(480 - Math.sin(((u - 2.55) / 0.97) * Math.PI) * 140)}) scale(0.85)">
                 ${renderWorldLetter(19)}
               </g>`
            : ''
        }

        <!-- Rising Green Pixel "1UP" Badge on Strong Beat! -->
        ${
          got1Up
            ? `<g transform="translate(1396, ${f1(495 - clamp((u - 3.5) * 90, 0, 120))})">
                 <rect x="-58" y="-28" width="116" height="48" fill="#181425" stroke="#5cff5c" stroke-width="4" />
                 <text x="0" y="7" text-anchor="middle" font-size="34" font-weight="900" fill="#5cff5c" font-family="monospace">1UP!</text>
               </g>`
            : ''
        }

        <!-- 16-Bit Pixel Pelican Sprite -->
        <g transform="translate(${f1(worldX)}, ${f1(856 + jumpY)}) scale(1.22)">
          ${renderStyledPelican(19, { speed: 1 }, { u: qU, hasLetter: !stolen && !letterPopup, stamped: got1Up })}
        </g>
      </g>

      <!-- Top 16-Bit Arcade HUD Bar (Serves as Authentic Game HUD & World 19 Title Card!) -->
      <rect x="0" y="0" width="1920" height="114" fill="#181425" />
      <rect x="0" y="110" width="1920" height="6" fill="#ffffff" />
      <g font-family="monospace" font-weight="900">
        <text x="64" y="48" font-size="26" fill="#ffde00">19 · 像素艺术</text>
        <text x="64" y="86" font-size="22" fill="#5cff5c">PIXEL ART [WORLD 19-1]</text>

        <text x="760" y="46" font-size="22" fill="#ffffff">SCORE</text>
        <text x="760" y="86" font-size="32" fill="#ffde00">${String(score).padStart(7, '0')}</text>

        <text x="1140" y="46" font-size="22" fill="#ffffff">COINS</text>
        <text x="1140" y="86" font-size="32" fill="#ffbe0b">🪙×22</text>

        <text x="1480" y="46" font-size="22" fill="#ff4d6d">LIVES</text>
        <text x="1480" y="88" font-size="34" fill="${got1Up ? '#5cff5c' : '#ffffff'}">♥ × 0${lives}</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.20 赛博朋克 (Cyberpunk) - Crane Dive to Rain Street, Lower-Half Puddle Reflection & Drone/Billboard!
// ============================================================================
export function renderWorld20(u) {
  // Crane camera dives from high neon skyline down to street level in Bar 1!
  const craneDrop = easeOutCubic(smoothstep(0.0, 1.35, u));
  const horizonY = lerp(740, 555, craneDrop); // Puddle reflection occupies lower half y >= 555!

  const kin = integrateRide(u, SPEED_PROFILES.stopAndGo, {
    totalDistPx: 1280,
    wheelRadius: 37,
  });
  const px = 310 + kin.distPx;

  const droneIn = smoothstep(1.3, 1.85, u);
  const billboardCut = u >= 2.55; // Giant hologram billboard cuts to live feed of Pelican!
  const authorized = u >= 3.55; // Drone red "地址不存在" flips to green "已授权"!
  const pelicanLookUp = u >= 2.65 && u < 3.75;

  // Synthesize crisp diagonal rain streaks
  let rain = '';
  for (let i = 0; i < 36; i++) {
    const rx = ((i * 97 - u * 420) % 2050 + 2050) % 2050 - 60;
    const ry = ((i * 151 + u * 880) % 1080);
    rain += `<line x1="${f1(rx)}" y1="${f1(ry)}" x2="${f1(rx - 22)}" y2="${f1(ry + 54)}" stroke="#7de8ff" stroke-width="1.4" opacity="0.38" />`;
  }

  // Reusable upper-street group so we can mirror it cleanly into the lower-half wet asphalt puddle reflection!
  const streetUpper = (isReflection = false) => `
    <!-- Megastructure Skyscrapers & Elevated Maglev Viaduct -->
    <g fill="#0c0e1d" stroke="#1e2a4a" stroke-width="2">
      <rect x="80" y="${horizonY - 510}" width="260" height="510" />
      <rect x="390" y="${horizonY - 450}" width="220" height="450" />
      <rect x="1340" y="${horizonY - 520}" width="310" height="520" />
      <rect x="1680" y="${horizonY - 420}" width="190" height="420" />
    </g>
    <!-- Neon Vertical Kanji/Hanzi Signs -->
    <rect x="135" y="${horizonY - 430}" width="54" height="210" fill="none" stroke="#ff2a85" stroke-width="3" />
    <text x="162" y="${horizonY - 370}" text-anchor="middle" font-size="30" font-weight="900" fill="#ff2a85">霓</text>
    <text x="162" y="${horizonY - 320}" text-anchor="middle" font-size="30" font-weight="900" fill="#ff2a85">虹</text>
    <text x="162" y="${horizonY - 270}" text-anchor="middle" font-size="30" font-weight="900" fill="#00f0ff">邮</text>

    <!-- Colossal Skyscraper Holographic Billboard (Cuts to Live Feed of Pelican!) -->
    <g transform="translate(680, ${horizonY - 485})">
      <rect x="0" y="0" width="560" height="310" rx="8" fill="#081426" stroke="${billboardCut ? '#00f0ff' : '#ff2a85'}" stroke-width="5" />
      ${
        !billboardCut
          ? `<text x="280" y="135" text-anchor="middle" font-size="52" font-weight="900" fill="#ff2a85" font-family="sans-serif">CYBER CORP</text>
             <text x="280" y="198" text-anchor="middle" font-size="24" fill="#00f0ff" font-family="monospace">NEURAL NETWORK ONLINE</text>`
          : `<!-- Giant Live Feed of Pelican Himself! -->
             <rect x="14" y="14" width="532" height="282" fill="#062238" />
             <text x="34" y="48" font-size="20" font-family="monospace" font-weight="900" fill="#ff2a55">● LIVE CAM // VIP COURIER</text>
             <g transform="translate(220, 355) scale(1.85)">
               ${renderStyledPelican(20, { wheelDeg: 0, crankRad: 0, speed: 0 }, { u, hasLetter: false, lookUp: pelicanLookUp })}
             </g>`
      }
    </g>

    <!-- Raincoat Pedestrians Under Neon Umbrellas Looking Up at the Giant Billboard! -->
    ${[490, 610, 1290, 1420]
      .map(
        (ux, i) => `
        <g transform="translate(${ux}, ${horizonY})">
          <rect x="-12" y="-68" width="24" height="68" fill="#141a2e" />
          <circle cx="0" cy="-78" r="10" fill="#7be0ff" />
          <path d="M-38,-92 Q0,-122 38,-92 Z" fill="rgba(0,240,255,0.28)" stroke="${i % 2 === 0 ? '#00f0ff' : '#ff2a85'}" stroke-width="2.5" />
        </g>`
      )
      .join('')}

    <!-- Quad-Rotor Patrol Drone Scanning Envelope: Red 「地址不存在」 -> Green 「已授权」! -->
    ${
      droneIn > 0.02
        ? `<g transform="translate(${f1(px + 145)}, ${f1(horizonY - 235 + Math.sin(u * 8) * 10)})" opacity="${f1(droneIn)}">
             <ellipse cx="0" cy="0" rx="46" ry="16" fill="#1a2238" stroke="#00f0ff" stroke-width="2.5" />
             <circle cx="0" cy="2" r="9" fill="${authorized ? '#29ff7a' : '#ff1e42'}" />
             ${
               !isReflection && u < 4.3
                 ? `<polygon points="0,10 -78,135 -18,135" fill="${authorized ? '#29ff7a' : '#ff1e42'}" opacity="0.24" />
                    <g transform="translate(15, -58)">
                      <rect x="-110" y="-32" width="220" height="48" rx="6" fill="rgba(6,14,26,0.92)"
                            stroke="${authorized ? '#29ff7a' : '#ff1e42'}" stroke-width="2.8" />
                      <text x="0" y="0" text-anchor="middle" font-size="22" font-weight="900"
                            fill="${authorized ? '#29ff7a' : '#ff1e42'}" font-family="sans-serif">
                        ${authorized ? '✓ 已授权' : '✕ 地址不存在'}
                      </text>
                    </g>`
                 : ''
             }
           </g>`
        : ''
    }

    <!-- Neon-Edged Cyberpunk Pelican -->
    <g transform="translate(${f1(px)}, ${horizonY}) scale(1.22)">
      ${renderStyledPelican(20, kin, { u, hasLetter: true, stamped: authorized, lookUp: pelicanLookUp })}
    </g>`;

  return `
    <g>
      <rect width="1920" height="1080" fill="url(#grad-cyber-sky)" />

      <!-- Upper Metropolis Street -->
      ${streetUpper(false)}

      <!-- Lower-Half Wet Rain-Puddle Asphalt Mirror Reflection (Occupies Lower Half of Screen!) -->
      <rect x="0" y="${f1(horizonY)}" width="1920" height="${f1(1080 - horizonY)}" fill="#070814" />
      <g transform="translate(0, ${f1(horizonY * 2)}) scale(1, -0.92)" opacity="0.46">
        ${streetUpper(true)}
      </g>
      <!-- Shimmering Puddle Ripple Streaks Across Lower Half -->
      ${[0, 1, 2, 3, 4, 5, 6]
        .map(
          (r) => `
          <ellipse cx="${320 + r * 230}" cy="${f1(horizonY + 70 + (r % 3) * 140)}"
                   rx="${f1(95 + Math.sin(u * 5 + r) * 28)}" ry="7"
                   fill="none" stroke="${r % 2 === 0 ? '#00f0ff' : '#ff2a85'}" stroke-width="1.8" opacity="0.45" />`
        )
        .join('')}
      <line x1="0" y1="${f1(horizonY)}" x2="1920" y2="${f1(horizonY)}" stroke="#00f0ff" stroke-width="3" opacity="0.7" />

      ${rain}

      <!-- Cyberpunk Neon Hologram Title Card -->
      <g transform="translate(76, 68)">
        <polygon points="0,0 470,0 495,25 495,92 0,92" fill="rgba(7,12,26,0.88)" stroke="#00f0ff" stroke-width="2.8" />
        <rect x="0" y="0" width="12" height="92" fill="#ff2a85" />
        <text x="34" y="44" font-size="28" font-weight="900" fill="#ffffff" font-family="sans-serif" letter-spacing="2">20 · 赛博朋克</text>
        <text x="34" y="74" font-size="16" font-weight="800" fill="#00f0ff" font-family="monospace" letter-spacing="4">CYBERPUNK // 2099</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.21 蒸汽波 (Vaporwave) - Retro Win95 Desktop, Recycle Bin Rescue & 4x Tape Stutter!
// ============================================================================
export function renderWorld21(rawU) {
  // Exact 4x Half-Beat Vinyl/Tape Stutter Loop at rawU in [3.40 .. 4.40] (4 loops of 0.25s)!
  // "画面卡住半拍、循环三四次，像唱片跳针，大理石胸像跟着一卡一卡地点头。"
  const isStuttering = rawU >= 3.4 && rawU < 4.4;
  const u = isStuttering ? 3.4 + ((rawU - 3.4) % 0.25) : rawU;

  // Marble bust nods smoothly normally, and jerks in choppy loop during the stutter!
  const bustNod = isStuttering ? (((rawU - 3.4) % 0.25) * 72 - 8) : Math.sin(u * 2.5) * 4;

  // Choreography:
  // [0 .. 1.6]: Pelican rides along perspective grid inside Navigator.exe window; mouse drags LETTER.MSG into Recycle Bin on right!
  // [1.6 .. 3.3]: Pelican rides RIGHT OUT of its window border onto the desktop, dives into Recycle Bin, and hauls LETTER.MSG back!
  // [3.4 .. 4.4]: Stutter loop + "邮件已发送" retro dialog!
  const mouseDragT = smoothstep(0.55, 1.55, u);
  const breakOutT = smoothstep(1.65, 2.55, u) * (1 - smoothstep(2.9, 3.45, u));
  const rescued = u >= 2.75;
  const stamped = u >= 3.4;

  const pelicanX = lerp(640, 1655, breakOutT) + (u >= 3.45 ? (u - 3.45) * 90 : 0);
  const pelicanY = lerp(740, 815, breakOutT) - (u >= 3.45 ? (u - 3.45) * 65 : 0);
  const pelicanScale = lerp(1.05, 0.72, clamp(u / 6, 0, 0.45)) * lerp(1, 1.15, breakOutT);

  const renderWin95Frame = (x, y, w, h, title, active = true) => `
    <g transform="translate(${x},${y})">
      <rect x="0" y="0" width="${w}" height="${h}" fill="#c0c0c0" stroke="#000000" stroke-width="2" />
      <line x1="2" y1="2" x2="${w - 2}" y2="2" stroke="#ffffff" stroke-width="3" />
      <line x1="2" y1="2" x2="2" y2="${h - 2}" stroke="#ffffff" stroke-width="3" />
      <rect x="6" y="6" width="${w - 12}" height="34" fill="${active ? '#000080' : '#7f7f7f'}" />
      <text x="16" y="29" font-size="18" font-weight="700" fill="#ffffff" font-family="monospace">${title}</text>
      <rect x="${w - 36}" y="10" width="24" height="24" fill="#c0c0c0" stroke="#000" stroke-width="1.5" />
      <text x="${w - 24}" y="28" text-anchor="middle" font-size="16" font-weight="900" fill="#000">×</text>
    </g>`;

  return `
    <g>
      <!-- Classic Win95 Teal Retro Desktop Wallpaper & Taskbar -->
      <rect width="1920" height="1080" fill="#008080" />
      <rect x="0" y="1028" width="1920" height="52" fill="#c0c0c0" stroke="#ffffff" stroke-width="2" />
      <rect x="10" y="1035" width="118" height="38" fill="#c0c0c0" stroke="#000000" stroke-width="2" />
      <text x="69" y="1061" text-anchor="middle" font-size="20" font-weight="900" fill="#000000" font-family="sans-serif">❖ Start</text>

      <!-- Desktop Icons on Right: My Computer & Recycle Bin (回收站) -->
      <g transform="translate(1720, 175)">
        <rect x="-34" y="-30" width="68" height="52" fill="#dfdfdf" stroke="#000" stroke-width="2" />
        <rect x="-26" y="-22" width="52" height="34" fill="#01cdfe" />
        <text x="0" y="46" text-anchor="middle" font-size="17" fill="#ffffff" font-family="monospace">My PC</text>
      </g>
      <g transform="translate(1720, 760)">
        <!-- Retro Recycle Bin Icon -->
        <polygon points="-38,-45 38,-45 28,45 -28,45" fill="#d8e2eb" stroke="#000000" stroke-width="2.5" />
        <text x="0" y="8" text-anchor="middle" font-size="26" fill="#008080" font-weight="900">♻</text>
        <text x="0" y="74" text-anchor="middle" font-size="19" fill="#ffffff" font-weight="700" font-family="sans-serif">回收站</text>
      </g>

      <!-- Cascading Pop-Up Vaporwave Windows in Background -->
      ${renderWin95Frame(1180, 78, 430, 250, 'AESTHETIC_SUNSET.BMP', false)}
      <circle cx="1395" cy="215" r="72" fill="#ff71ce" />
      <rect x="1310" y="210" width="170" height="8" fill="#2b0f54" />
      <rect x="1310" y="232" width="170" height="12" fill="#2b0f54" />

      <!-- Main Vaporwave Navigator Window (Serves as World 21 Desktop Window & Title Card!) -->
      ${renderWin95Frame(238, 126, 1204, 756, '21 · 蒸汽波 - VAPORWAVE_GRID.EXE', true)}

      <g clip-path="url(#clip-vapor-win)">
        <rect x="250" y="170" width="1180" height="700" fill="url(#grad-vapor-sky)" />
        <!-- Striated Vaporwave Sun at Vanishing Point -->
        <circle cx="840" cy="465" r="135" fill="#fffb96" />
        <rect x="695" y="485" width="290" height="10" fill="#b8338a" />
        <rect x="695" y="512" width="290" height="14" fill="#b8338a" />
        <rect x="695" y="544" width="290" height="18" fill="#b8338a" />

        <!-- Magenta Perspective Synth Grid Floor Receding to (840, 520) -->
        <rect x="250" y="520" width="1180" height="350" fill="#1b0838" />
        <g stroke="#ff71ce" stroke-width="2" opacity="0.8">
          ${[-6, -4, -2, -1, 0, 1, 2, 4, 6]
            .map((k) => `<line x1="840" y1="520" x2="${840 + k * 210}" y2="870" />`)
            .join('')}
          ${[0, 1, 2, 3, 4, 5, 6]
            .map((r) => {
              const gy = 525 + Math.pow(((r + (u * 1.6) % 1) / 7), 2.1) * 345;
              return `<line x1="250" y1="${f1(gy)}" x2="1430" y2="${f1(gy)}" stroke="#01cdfe" />`;
            })
            .join('')}
        </g>

        <!-- Low-Poly Wireframe Palm Trees -->
        ${[360, 1310]
          .map(
            (tx, s) => `
            <g transform="translate(${tx}, 790) scale(${s === 0 ? 1 : -1}, 1)">
              <polygon points="-14,0 14,0 32,-230 10,-230" fill="#2b0f54" stroke="#01cdfe" stroke-width="2" />
              <polygon points="22,-230 -95,-205 -35,-255" fill="#05ffa1" opacity="0.82" />
              <polygon points="22,-230 125,-195 65,-255" fill="#01cdfe" opacity="0.82" />
              <polygon points="22,-230 -45,-295 45,-285" fill="#ff71ce" opacity="0.82" />
            </g>`
          )
          .join('')}

        <!-- Classical Greco-Roman Marble Bust Nodding in Choppy Stutter Sync! -->
        <g transform="translate(455, 765)">
          <rect x="-65" y="-55" width="130" height="55" fill="#dcd6e4" stroke="#8f849e" stroke-width="2.5" />
          <path d="M-82,-55 L-55,-145 L55,-145 L82,-55 Z" fill="#eeeaf4" stroke="#8f849e" stroke-width="2.5" />
          <g transform="translate(0, -165) rotate(${f1(bustNod)})">
            <ellipse cx="0" cy="-42" rx="44" ry="54" fill="#f7f4fb" stroke="#8f849e" stroke-width="2.5" />
            <!-- Sculpted Classical Curls & Nose -->
            <circle cx="-32" cy="-76" r="16" fill="#e6e0ee" /><circle cx="-8" cy="-88" r="18" fill="#e6e0ee" />
            <circle cx="18" cy="-86" r="17" fill="#e6e0ee" /><circle cx="36" cy="-70" r="15" fill="#e6e0ee" />
            <polyline points="12,-58 26,-32 12,-28" fill="none" stroke="#8f849e" stroke-width="3" />
          </g>
        </g>
      </g>

      <!-- Pop-up Recycle Bin Folder Window & Sent Mail Dialog -->
      ${
        u >= 1.9
          ? `${renderWin95Frame(1465, 420, 390, 250, 'Recycle Bin (回收站)', true)}
             <rect x="1480" y="468" width="360" height="186" fill="#ffffff" stroke="#808080" stroke-width="2" />`
          : ''
      }

      <!-- File Icon LETTER.MSG Dragged by Mouse Pointer Into Recycle Bin -> Rescued by Pelican! -->
      ${
        !rescued
          ? `<g transform="translate(${f1(lerp(1310, 1690, mouseDragT))}, ${f1(lerp(360, 560, mouseDragT))})">
               ${renderWorldLetter(21, { scale: 1.25 })}
               <!-- Retro Pixel Mouse Cursor Dragging It -->
               <polygon points="8,6 8,42 18,33 27,48 34,44 25,29 39,29" fill="#ffffff" stroke="#000000" stroke-width="2.5" />
             </g>`
          : ''
      }

      <!-- Marble-Wireframe Pelican Riding RIGHT OUTSIDE Its Own Window Frame to Rescue the File! -->
      <g transform="translate(${f1(pelicanX)}, ${f1(pelicanY)}) scale(${f1(pelicanScale)})">
        ${renderStyledPelican(21, { wheelDeg: u * 360, crankRad: u * 6, speed: 1 }, { u, hasLetter: rescued, stamped })}
      </g>

      <!-- Retro Dialog Stamp Popup During Stutter Climax: 「邮件已发送」 -->
      ${
        u >= 3.38
          ? `<g transform="translate(980, 305)">
               ${renderWin95Frame(-190, -75, 380, 150, 'MAIL_SERVICE.EXE', true)}
               <text x="0" y="10" text-anchor="middle" font-size="28" font-weight="900" fill="#000000" font-family="sans-serif">
                 ✉ 邮件已发送！
               </text>
               <rect x="-52" y="30" width="104" height="32" fill="#dfdfdf" stroke="#000" stroke-width="2" />
               <text x="0" y="52" text-anchor="middle" font-size="18" font-weight="800" fill="#000">OK</text>
             </g>`
          : ''
      }

      <!-- Subtle VHS Tape Scanlines -->
      <rect width="1920" height="1080" fill="url(#pat-scanlines)" opacity="0.55" pointer-events="none" />
    </g>`;
}

// ============================================================================
// 4.22 故障艺术 (Glitch Art) - Torn Corrupted Player, Freeze Error Modal & Smash-Out!
// ============================================================================
export function renderWorld22(u) {
  const frozen = u >= 2.05 && u < 3.15;
  const smashedOut = u >= 3.15;
  const garbled = u >= 1.2 && !smashedOut;
  const stamped = smashedOut;

  const evalU = frozen ? 2.05 : Math.floor(u * 9) / 9;
  const kin = integrateRide(evalU, SPEED_PROFILES.freezeClimax, {
    totalDistPx: 1450,
    wheelRadius: 36,
    quantizeFps: 9,
  });

  const px = smashedOut ? lerp(960, 1740, (u - 3.15) / 2.85) : lerp(220, 910, clamp(evalU / 2.1, 0, 1));
  const py = 740 + (frozen ? 0 : (hash01(Math.floor(u * 14)) - 0.5) * 46);

  // Procedural Datamosh Compression Macroblocks & Horizontal Tear Strips
  let glitchBlocks = '';
  const gSeed = Math.floor(u * 15);
  const gCols = ['#ff0044', '#00ff88', '#0066ff', '#ffde00', '#ff00cc', '#00f0ff'];
  for (let i = 0; i < 24; i++) {
    const bx = hash01(gSeed * 31 + i * 7) * 1820;
    const by = hash01(gSeed * 17 + i * 13) * 980;
    const bw = 50 + hash01(gSeed + i * 19) * 340;
    const bh = 8 + hash01(gSeed + i * 29) * 46;
    const col = gCols[i % gCols.length];
    glitchBlocks += `<rect x="${f1(bx)}" y="${f1(by)}" width="${f1(bw)}" height="${f1(bh)}" fill="${col}" opacity="${frozen ? '0.65' : '0.36'}" />`;
  }

  return `
    <g shape-rendering="crispEdges">
      <rect width="1920" height="1080" fill="#0d0814" />

      <!-- Horizontally Torn Video Strips & Chromatic Offset Grid -->
      ${[0, 1, 2, 3, 4, 5]
        .map((band) => {
          const shift = (hash01(gSeed * 11 + band * 23) - 0.5) * 140;
          const y0 = 130 + band * 140;
          return `
            <g transform="translate(${f1(shift)}, 0)">
              <rect x="-120" y="${y0}" width="2160" height="136" fill="${band % 2 === 0 ? '#160f24' : '#111827'}" />
              <line x1="-120" y1="${y0}" x2="2040" y2="${y0}" stroke="#00ff88" stroke-width="2" opacity="0.4" />
            </g>`;
        })
        .join('')}

      ${glitchBlocks}

      <!-- Central Fatal Delivery Error Modal — Shattered When Pelican Rides Out of It! -->
      ${
        u >= 1.85
          ? `<g transform="translate(960, 520)">
               ${
                 !smashedOut
                   ? `<!-- Intact Frozen Error Box: 「信件无法投递」 -->
                      <rect x="-338" y="-168" width="676" height="336" fill="#ff0044" opacity="0.5" transform="translate(-10,-6)" />
                      <rect x="-338" y="-168" width="676" height="336" fill="#0066ff" opacity="0.5" transform="translate(10,6)" />
                      <rect x="-338" y="-168" width="676" height="336" fill="#180e24" stroke="#ffffff" stroke-width="6" />
                      <rect x="-338" y="-168" width="676" height="54" fill="#ff0044" />
                      <text x="-312" y="-131" font-size="24" font-weight="900" fill="#ffffff" font-family="monospace">
                        FATAL_ERROR // 0x00000077
                      </text>
                      <text x="0" y="-22" text-anchor="middle" font-size="54" font-weight="900" fill="#ffffff" font-family="sans-serif">
                        ⚠ 信件无法投递
                      </text>
                      <text x="0" y="38" text-anchor="middle" font-size="22" fill="#00ff88" font-family="monospace">
                        ADDRESS_CORRUPTED: #%&amp;@?!▓▒░
                      </text>
                      <rect x="-95" y="78" width="190" height="52" fill="#ff0044" stroke="#ffffff" stroke-width="3" />
                      <text x="0" y="112" text-anchor="middle" font-size="24" font-weight="900" fill="#ffffff" font-family="monospace">ABORT</text>`
                   : `<!-- Shattered Error Box Shards Flying Apart as Pelican Rides Straight Out of It! -->
                      ${[
                        [-240, -130, -28],
                        [230, -125, 34],
                        [-220, 120, -42],
                        [245, 115, 26],
                      ]
                        .map(([sx, sy, srot]) => {
                          const burst = clamp((u - 3.15) * 1.8, 0, 2.2);
                          return `
                            <g transform="translate(${f1(sx * (1 + burst))}, ${f1(sy * (1 + burst))}) rotate(${f1(srot * burst)})"
                               opacity="${f1(Math.max(0, 1 - burst * 0.45))}">
                              <polygon points="-110,-65 120,-45 85,75 -95,55" fill="#180e24" stroke="#ff0044" stroke-width="5" />
                              <text x="0" y="10" text-anchor="middle" font-size="22" fill="#ffffff" font-family="monospace">ERR_SHARD</text>
                            </g>`;
                        })
                        .join('')}`
               }
             </g>`
          : ''
      }

      <!-- RGB-Channel Split Glitch Pelican Jumping Frames & Breaking Out of Error Modal! -->
      ${
        !frozen || smashedOut
          ? `<g transform="translate(${f1(px)}, ${f1(py)}) scale(1.32)">
               ${renderStyledPelican(22, kin, { u, hasLetter: true, stamped, garbled })}
             </g>`
          : ''
      }

      <!-- Reassembled Address Characters Snapping Cleanly Back Into Place After Breakout! -->
      ${
        smashedOut
          ? `<g transform="translate(${f1(px + 60)}, ${f1(py - 235)})">
               <rect x="-185" y="-32" width="370" height="58" fill="#081c16" stroke="#00ff88" stroke-width="3" />
               <text x="0" y="6" text-anchor="middle" font-size="26" font-weight="900" fill="#00ff88" font-family="monospace">
                 ${u < 3.7 ? '收#人：画▒的尽头' : '✓ 地址已归位：画风的尽头'}
               </text>
             </g>`
          : ''
      }

      <!-- Corrupted Video Player Chrome Top & Bottom OSD (Serves as World 22 Medium & Title Card!) -->
      <rect x="0" y="0" width="1920" height="92" fill="rgba(12,6,20,0.9)" />
      <text x="64" y="42" font-size="28" font-weight="900" fill="#ff0044" font-family="monospace">22 · 故障艺术 // GLITCH_ART.MP4</text>
      <text x="66" y="74" font-size="18" font-weight="800" fill="#00ff88" font-family="monospace">
        CODEC_ERR: FRAME_DROP [${frozen ? 'BUFFER_DEADLOCK' : smashedOut ? 'RECOVERED_OK' : 'DECODING...'}]
      </text>
      <text x="1850" y="56" text-anchor="end" font-size="28" font-weight="900" fill="#00f0ff" font-family="monospace">
        TC 99:22:${frozen ? '??' : String(Math.floor(u * 24)).padStart(2, '0')}
      </text>

      <!-- Broken Bottom Video Player Scrubber Bar (Part of World 22's In-Universe Medium!) -->
      <g transform="translate(80, 965)">
        <rect x="0" y="0" width="1760" height="44" fill="#1b1228" stroke="#ff0044" stroke-width="3" />
        <rect x="14" y="12" width="${f1(clamp(u / 6, 0, 1) * 1420)}" height="20" fill="#00ff88" />
        <rect x="780" y="6" width="140" height="32" fill="#ff0044" />
        <text x="1610" y="29" font-size="19" font-weight="900" fill="#ffffff" font-family="monospace">ERR_EOF</text>
      </g>
    </g>`;
}
