// Worlds 07 - 12 Pure SVG Scene Renderers
// 07 Idol Rhythm Game      | 08 1930s Rubber Hose Cartoon | 09 Modern Digital Anime
// 10 Retro Occult Print    | 11 Industrial Tech           | 12 Engineering Blueprint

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
// 4.7 偶像音游风 (Idol Rhythm Game) - Perspective Note Highway & Glowstick Sea
// ============================================================================
export function renderWorld07(u) {
  const kin = integrateRide(u, SPEED_PROFILES.steadyCruise, {
    totalDistPx: 1400,
    wheelRadius: 36,
  });

  // Pelican advances down the central note track toward foreground judgment line!
  const zT = clamp(u / 6.0, 0, 1);
  const px = 960 + Math.sin(u * Math.PI * 2) * 55;
  const py = lerp(520, 915, zT);
  const pScale = lerp(0.58, 1.38, zT);

  // Beat hits at every 0.5s beat! Final beat (u >= 5.0s) is a comical MISS!
  const beatIdx = Math.floor(u * 2);
  const beatFrac = (u * 2) % 1;
  const isMiss = u >= 4.95;
  const combo = isMiss ? 0 : 24 + beatIdx;
  const score = 942000 + Math.min(10, beatIdx) * 8500;
  const unifiedGlowsticks = u >= 2.85; // Idol announces address -> sea of glowsticks unifies into guiding runway!
  const stamped = u >= 3.3;

  // Sea of audience glowsticks waving to the beat
  let glowsticks = '';
  const multiColors = ['#ff4fd8', '#00f5d4', '#ffe66d', '#7b2cbf', '#ff6b6b', '#4cc9f0'];
  for (let i = 0; i < 44; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const row = Math.floor(i / 2);
    const gx = 960 + side * (310 + (row % 7) * 88 + Math.floor(row / 7) * 35);
    const gy = 540 + (row % 6) * 78;
    const wave = Math.sin(u * Math.PI * 4 + (unifiedGlowsticks ? 0 : i * 0.7)) * 22;
    const col = unifiedGlowsticks ? '#00f5d4' : multiColors[i % multiColors.length];
    glowsticks += `
      <g transform="translate(${gx},${gy}) rotate(${f1(wave)})">
        <line x1="0" y1="0" x2="0" y2="-42" stroke="${col}" stroke-width="6" stroke-linecap="round" />
      </g>`;
  }

  // Incoming rhythm notes sliding down 5 lanes toward y = 890 judgment line
  let notesSvg = '';
  for (let n = 0; n < 9; n++) {
    const hitTime = 0.5 + n * 0.5;
    const dt = hitTime - u;
    if (dt > -0.15 && dt < 2.2) {
      const ny = lerp(890, 445, clamp(dt / 2.2, 0, 1));
      const nScale = lerp(1.0, 0.34, clamp(dt / 2.2, 0, 1));
      const lane = n === 8 ? 1.4 : ((n % 3) - 1) * 0.7; // Note #8 shifts slightly right so pelican whiffs it (MISS)!
      const nx = 960 + lane * 180 * nScale;
      notesSvg += `
        <g transform="translate(${f1(nx)},${f1(ny)}) scale(${f1(nScale)})">
          <rect x="-54" y="-12" width="108" height="24" rx="12" fill="${n === 8 ? '#ffbe0b' : '#00f5d4'}" stroke="#ffffff" stroke-width="3" />
        </g>`;
    }
  }

  return `
    <g>
      <rect width="1920" height="1080" fill="url(#grad-idol-stage)" />

      <!-- Sweeping Stage Spotlights -->
      <polygon points="620,0 240,1080 540,1080" fill="#ff4fd8" opacity="0.16" />
      <polygon points="1300,0 1380,1080 1680,1080" fill="#00f5d4" opacity="0.16" />
      <polygon points="960,0 740,620 1180,620" fill="#ffe66d" opacity="0.2" />

      <!-- Back Concert Stage Arch & Center Idol Singing Address into Mic! -->
      <ellipse cx="960" cy="430" rx="430" ry="72" fill="#2b0c52" stroke="#ff4fd8" stroke-width="4" />
      <path d="M590,430 A370,290 0 0,1 1330,430" fill="none" stroke="#00f5d4" stroke-width="6" />
      <g transform="translate(960, 405)">
        <!-- Center Stage Idol -->
        <polygon points="-32,0 0,-78 32,0" fill="#ff4fd8" stroke="#ffffff" stroke-width="2.5" />
        <circle cx="0" cy="-96" r="18" fill="#ffe6dc" />
        <path d="M-20,-102 Q0,-124 20,-102" fill="#ff85c0" />
        <!-- Holding Letter & Singing Address into Microphone -->
        <line x1="12" y1="-68" x2="36" y2="-86" stroke="#ffffff" stroke-width="3" />
        <circle cx="39" cy="-89" r="5" fill="#00f5d4" />
        ${
          u >= 2.1 && u <= 3.5
            ? `<g transform="translate(-48, -82) scale(0.55)">${renderWorldLetter(7, { stamped: true })}</g>
               <g transform="translate(0, -148)">
                 <rect x="-170" y="-26" width="340" height="44" rx="22" fill="rgba(0,245,212,0.92)" />
                 <text x="0" y="3" text-anchor="middle" font-size="21" font-weight="900" fill="#190836">♪ 下一站：画风的尽头！ ♪</text>
               </g>`
            : ''
        }
      </g>

      ${glowsticks}

      <!-- 3D Perspective 5-Lane Rhythm Note Highway -->
      <polygon points="750,435 1170,435 1620,1080 300,1080" fill="rgba(16,6,36,0.86)" stroke="#ff4fd8" stroke-width="4" />
      ${[-0.6, -0.2, 0.2, 0.6]
        .map(
          (f) =>
            `<line x1="${960 + f * 350}" y1="435" x2="${960 + f * 1100}" y2="1080" stroke="#7b2cbf" stroke-width="2" />`
        )
        .join('')}

      ${
        unifiedGlowsticks
          ? `<!-- Unified Guiding Runway Light Strip! -->
             <polygon points="880,435 1040,435 1220,1080 700,1080" fill="#00f5d4" opacity="0.24" />`
          : ''
      }

      <!-- Foreground Glowing Judgment Line -->
      <line x1="375" y1="890" x2="1545" y2="890" stroke="#ffe66d" stroke-width="7" filter="url(#flt-glow)" />
      <circle cx="960" cy="890" r="26" fill="none" stroke="#ffffff" stroke-width="3" />

      ${notesSvg}

      <!-- Idol-Costume Pelican Riding Forward Down the Note Track -->
      <g transform="translate(${f1(px)}, ${f1(py)})">
        ${renderStyledPelican(7, kin, { u, scale: pScale, hasLetter: !(u >= 2.1 && u <= 3.3), stamped })}
      </g>

      <!-- PERFECT! / MISS! Judgment Popups -->
      <g transform="translate(960, ${f1(745 - (1 - beatFrac) * 24)})">
        ${
          !isMiss
            ? `<text x="0" y="0" text-anchor="middle" font-size="64" font-weight="900" fill="#ffe66d"
                     stroke="#ff2a9d" stroke-width="3" font-family="Impact, sans-serif" letter-spacing="4">PERFECT!!</text>`
            : `<text x="0" y="0" text-anchor="middle" font-size="64" font-weight="900" fill="#a8b2c1"
                     stroke="#1d2430" stroke-width="3" font-family="Impact, sans-serif" letter-spacing="4">MISS...</text>`
        }
      </g>

      <!-- Rhythm Game Fictional Score & Combo HUD -->
      <g transform="translate(1485, 86)">
        <rect x="0" y="0" width="355" height="145" rx="18" fill="rgba(25,8,54,0.88)" stroke="#00f5d4" stroke-width="2.6" />
        <text x="26" y="42" font-size="18" font-weight="800" fill="#00f5d4" font-family="monospace">SCORE</text>
        <text x="328" y="46" text-anchor="end" font-size="34" font-weight="900" fill="#ffffff" font-family="monospace">${String(score).padStart(7, '0')}</text>
        <text x="26" y="108" font-size="22" font-weight="800" fill="#ff4fd8" font-family="monospace">COMBO</text>
        <text x="328" y="116" text-anchor="end" font-size="54" font-weight="900" fill="${isMiss ? '#8d99ae' : '#ffe66d'}" font-family="Impact, sans-serif">${combo}</text>
      </g>

      <!-- Idol Rhythm Game Song-Jacket Title Card -->
      <g transform="translate(76, 76)">
        <rect x="0" y="0" width="500" height="96" rx="16" fill="rgba(28,9,58,0.9)" stroke="#ff4fd8" stroke-width="3" />
        <polygon points="48,18 57,38 78,38 61,50 67,72 48,59 29,72 35,50 18,38 39,38" fill="#ffe66d" />
        <text x="98" y="44" font-size="28" font-weight="900" fill="#ffffff" font-family="sans-serif">07 · 偶像音游风</text>
        <text x="98" y="74" font-size="16" font-weight="800" fill="#00f5d4" font-family="monospace" letter-spacing="2.5">IDOL RHYTHM GAME</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.8 1930 年代黑白橡皮管卡通 (Rubber Hose Cartoon) - 4:3, Iris Mask & Silent Intertitle!
// ============================================================================
export function renderWorld08(u) {
  // Silent-film Intertitle Card cut right at u in [3.55 .. 4.30]: 「好家伙！」
  const isIntertitle = u >= 3.55 && u < 4.3;

  // Projector gate jitter + vertical film scratches
  const jitX = (hash01(Math.floor(u * 24)) - 0.5) * 5;
  const jitY = (hash01(Math.floor(u * 24) + 9) - 0.5) * 5;
  const beat = Math.abs(Math.sin(u * Math.PI * 2));
  const bounceY = 1 - beat * 0.08;

  const kin = integrateRide(u, SPEED_PROFILES.steadyCruise, {
    totalDistPx: 1950,
    wheelRadius: 36,
  });

  // Circular Iris-In at opening (u in [0 .. 0.7]) and Iris-Out at close (u in [5.35 .. 6.0])
  let irisRadius = 1100;
  if (u < 0.7) {
    irisRadius = lerp(20, 1050, easeOutCubic(u / 0.7));
  } else if (u > 5.35) {
    irisRadius = lerp(1050, 35, (u - 5.35) / 0.65);
  }

  // Postman Cat rivalry & elastic mailbag launch at u >= 2.95s!
  const catLaunch = smoothstep(2.95, 3.55, u);
  const catX = 740 + Math.sin(u * 7) * 55 - catLaunch * 260;
  const catY = 820 - catLaunch * 680;
  const stamped = u >= 4.55;

  let inner4x3 = '';
  if (isIntertitle) {
    inner4x3 = `
      <rect x="240" y="30" width="1440" height="1020" fill="#141414" />
      <rect x="330" y="110" width="1260" height="860" fill="none" stroke="#ebe7dc" stroke-width="6" />
      <rect x="354" y="134" width="1212" height="812" fill="none" stroke="#ebe7dc" stroke-width="2" stroke-dasharray="14 10" />
      <!-- Vintage Corner Filigree -->
      <circle cx="354" cy="134" r="18" fill="#141414" stroke="#ebe7dc" stroke-width="4" />
      <circle cx="1566" cy="134" r="18" fill="#141414" stroke="#ebe7dc" stroke-width="4" />
      <circle cx="354" cy="946" r="18" fill="#141414" stroke="#ebe7dc" stroke-width="4" />
      <circle cx="1566" cy="946" r="18" fill="#141414" stroke="#ebe7dc" stroke-width="4" />
      <text x="960" y="565" text-anchor="middle" font-size="126" font-weight="900" fill="#f3efe6" font-family="serif" letter-spacing="14">
        “好家伙！”
      </text>
      <text x="960" y="665" text-anchor="middle" font-size="30" font-style="italic" fill="#c7c3b8" font-family="serif" letter-spacing="4">
        "GOOD GRIEF! WHAT A COURIER!"
      </text>`;
  } else {
    const scrollX = -((u * 340) % 720);
    // Flying scattered letters in the sky after Cat gets launched!
    let scatteredLetters = '';
    if (u >= 3.0) {
      for (let i = 0; i < 14; i++) {
        const lx = 540 + i * 74 + Math.sin(u * 4 + i) * 45;
        const ly = 230 + (i % 4) * 95 + Math.cos(u * 5 + i) * 35;
        scatteredLetters += `
          <g transform="translate(${f1(lx)},${f1(ly)}) rotate(${f1(u * 90 + i * 33)})">
            <rect x="-24" y="-15" width="48" height="30" fill="#f4f1e8" stroke="#141414" stroke-width="2.5" />
            <polyline points="-24,-15 0,3 24,-15" fill="none" stroke="#141414" stroke-width="2" />
          </g>`;
      }
    }

    inner4x3 = `
      <rect x="240" y="30" width="1440" height="1020" fill="#eae6dc" />
      <!-- Looping Bouncing 1930s Houses, Pie-Eyed Trees & Streetlamps! -->
      <g transform="translate(${f1(scrollX)}, 0)">
        ${[0, 1, 2, 3]
          .map(
            (k) => `
            <g transform="translate(${360 + k * 720}, 790) scale(1, ${f1(bounceY)})">
              <!-- Smiling Bouncing Building -->
              <rect x="-130" y="-340" width="240" height="340" rx="14" fill="#cfcBC0" stroke="#151515" stroke-width="4.5" />
              <polygon points="-150,-340 -10,-440 130,-340" fill="#3a3a3a" stroke="#151515" stroke-width="4.5" />
              <!-- Pie-cut Cartoon Eyes on the House! -->
              <ellipse cx="-48" cy="-240" rx="18" ry="26" fill="#151515" />
              <polygon points="-48,-240 -30,-252 -30,-228" fill="#cfcBC0" />
              <ellipse cx="28" cy="-240" rx="18" ry="26" fill="#151515" />
              <polygon points="28,-240 46,-252 46,-228" fill="#cfcBC0" />
              <path d="M-55,-175 Q-10,-140 35,-175" fill="none" stroke="#151515" stroke-width="5" stroke-linecap="round" />

              <!-- Swaying Rubber-Hose Tree & Streetlamp -->
              <g transform="translate(260, 0) rotate(${f1(Math.sin(u * Math.PI * 4) * 9)})">
                <path d="M0,0 Q-16,-95 0,-185" fill="none" stroke="#151515" stroke-width="22" stroke-linecap="round" />
                <circle cx="0" cy="-225" r="72" fill="#7a7770" stroke="#151515" stroke-width="4.5" />
                <circle cx="-18" cy="-230" r="9" fill="#151515" /><circle cx="18" cy="-230" r="9" fill="#151515" />
              </g>
              <g transform="translate(450, 0) rotate(${f1(-Math.sin(u * Math.PI * 4) * 11)})">
                <path d="M0,0 Q14,-110 0,-210" fill="none" stroke="#151515" stroke-width="9" />
                <circle cx="0" cy="-226" r="22" fill="#f7f4ec" stroke="#151515" stroke-width="4" />
              </g>
            </g>`
          )
          .join('')}
      </g>

      <!-- Sidewalk Ground Line -->
      <rect x="240" y="790" width="1440" height="260" fill="#b8b4aa" stroke="#151515" stroke-width="4.5" />

      ${scatteredLetters}

      <!-- Rival Rubber-Hose Postman Cat Getting Launched by Elastic Mailbag! -->
      ${
        u >= 0.9 && u < 3.55
          ? `<g transform="translate(${f1(catX)}, ${f1(catY)}) rotate(${f1(catLaunch * -140)})">
               <!-- Coiled spring launch under cat! -->
               ${
                 catLaunch > 0.05
                   ? `<path d="M0,0 L-18,30 L18,55 L-18,80 L18,105 L0,130" fill="none" stroke="#151515" stroke-width="4" />`
                   : ''
               }
               <!-- Rubber-Hose Cat Body, Pointy Ears, White Gloves & Bulging Mailbag -->
               <ellipse cx="0" cy="-68" rx="28" ry="34" fill="#151515" />
               <circle cx="10" cy="-118" r="22" fill="#151515" />
               <polygon points="-6,-132 0,-156 12,-136" fill="#151515" />
               <polygon points="14,-136 26,-156 30,-130" fill="#151515" />
               <ellipse cx="16" cy="-116" rx="12" ry="11" fill="#f2efe9" />
               <circle cx="19" cy="-118" r="4" fill="#151515" />
               <!-- Bulging Mailbag -->
               <ellipse cx="-32" cy="-72" rx="28" ry="24" fill="#8c887e" stroke="#151515" stroke-width="3.5" />
               <!-- Noodle Legs Running -->
               <path d="M-8,-36 Q-34,-12 ${f1(Math.sin(u * 18) * 28)},0" fill="none" stroke="#151515" stroke-width="6.5" stroke-linecap="round" />
               <path d="M8,-36 Q34,-12 ${f1(-Math.sin(u * 18) * 28)},0" fill="none" stroke="#151515" stroke-width="6.5" stroke-linecap="round" />
               <!-- White Gloved Fist Jostling! -->
               <circle cx="44" cy="-78" r="11" fill="#f2efe9" stroke="#151515" stroke-width="3" />
             </g>`
          : ''
      }

      <!-- Rubber-Hose Pelican Snatching Its Letter Out of the Sky After Intertitle! -->
      <g transform="translate(1030, 825) scale(1.26)">
        ${renderStyledPelican(8, kin, { u, hasLetter: u < 3.0 || u >= 4.3, stamped })}
        ${
          u >= 4.3 && u < 4.95
            ? `<!-- Stretched Long Rubber-Hose Arm Catching Letter High Overhead! -->
               <path d="M-6,-122 C18,-210 -24,-260 28,-310" fill="none" stroke="#111111" stroke-width="7" stroke-linecap="round" />
               <circle cx="30" cy="-314" r="12" fill="#f2efe9" stroke="#111111" stroke-width="3" />
               <g transform="translate(46, -328) scale(0.55)">${renderWorldLetter(8, { stamped: true })}</g>`
            : ''
        }
      </g>`;
  }

  // Vintage vertical scratches & film dust specks
  const scratchX1 = 420 + ((Math.floor(u * 19) * 317) % 1050);
  const scratchX2 = 380 + ((Math.floor(u * 13) * 571) % 1080);

  return `
    <g>
      <!-- Black 16:9 Pillarboxes outside the 4:3 Vintage Academy Aperture -->
      <rect width="1920" height="1080" fill="#090909" />

      <g clip-path="url(#clip-4x3-film)">
        <g transform="translate(${f1(jitX)}, ${f1(jitY)})">
          ${inner4x3}
        </g>

        <!-- Film Scratches & Flicker Overlay -->
        <line x1="${scratchX1}" y1="30" x2="${scratchX1 + 4}" y2="1050" stroke="#ffffff" stroke-width="1.4" opacity="0.45" />
        <line x1="${scratchX2}" y1="30" x2="${scratchX2 - 3}" y2="1050" stroke="#111111" stroke-width="1.8" opacity="0.38" />

        <!-- Circular Iris-In / Iris-Out Aperture Mask! -->
        ${
          irisRadius < 980
            ? `<path d="M200,0 H1720 V1080 H200 Z M960,540 m-${f1(irisRadius)},0 a${f1(irisRadius)},${f1(irisRadius)} 0 1,0 ${f1(irisRadius * 2)},0 a${f1(irisRadius)},${f1(irisRadius)} 0 1,0 -${f1(irisRadius * 2)},0"
                     fill="#090909" fill-rule="evenodd" />`
            : ''
        }

        <!-- 1930s Theatrical Ribbon Title Card Inside 4:3 Frame -->
        <g transform="translate(284, 68)">
          <rect x="0" y="0" width="540" height="88" rx="6" fill="#141414" stroke="#f0ece1" stroke-width="3.5" />
          <rect x="8" y="8" width="524" height="72" fill="none" stroke="#f0ece1" stroke-width="1.2" stroke-dasharray="6 4" />
          <text x="270" y="42" text-anchor="middle" font-size="25" font-weight="800" fill="#f0ece1" font-family="serif">08 · 1930年代黑白橡皮管卡通</text>
          <text x="270" y="69" text-anchor="middle" font-size="15" font-weight="700" fill="#cfcac0" font-family="serif" letter-spacing="3">RUBBER HOSE CARTOON</text>
        </g>
      </g>
    </g>`;
}

// ============================================================================
// 4.9 现代数码动画 (Modern Digital Anime) - 2.39:1 Widescreen Backlit Crossing!
// ============================================================================
export function renderWorld09(u) {
  const kin = integrateRide(
    u,
    [
      [0.0, 1.2],
      [1.2, 0.0], // Stops at lowered railway crossing barrier
      [4.55, 0.0],
      [4.95, 1.25],
      [6.0, 1.45],
    ],
    { totalDistPx: 780, wheelRadius: 38 }
  );

  const px = 490 + kin.distPx;
  const barrierAngle = u < 4.45 ? lerp(-42, 0, smoothstep(0.35, 1.05, u)) : lerp(0, -68, smoothstep(4.45, 5.0, u));

  // Foreground Express Commuter Train roaring across [1.65 .. 3.35]!
  const trainActive = u >= 1.65 && u <= 3.4;
  const trainX = lerp(2400, -3200, clamp((u - 1.65) / 1.7, 0, 1));

  // Letter sucked high into the backlit sky [2.25 .. 4.15], Pelican heroic leap at [3.55 .. 4.45]!
  const letterInAir = u >= 2.25 && u < 4.12;
  const leapArc = u >= 3.5 && u < 4.5 ? Math.sin(clamp((u - 3.5) / 1.0, 0, 1) * Math.PI) : 0;
  const leapOffset = -leapArc * 215;
  const stamped = u >= 4.25;

  let airborneLetter = '';
  if (letterInAir) {
    const lt = clamp((u - 2.25) / 1.87, 0, 1);
    const lx = lerp(px + 72, px + 35, lt) + Math.sin(lt * Math.PI * 3) * 75;
    const ly = 800 - Math.sin(lt * Math.PI) * 380 - lt * 85;
    const lrot = lt * 520;
    airborneLetter = `
      <g transform="translate(${f1(lx)}, ${f1(ly)}) rotate(${f1(lrot)}) scale(0.95)" filter="url(#flt-sun-bloom)">
        ${renderWorldLetter(9, { stamped: false })}
      </g>`;
  }

  return `
    <g>
      <rect width="1920" height="1080" fill="#050608" />

      <!-- 2.39:1 Anamorphic Widescreen Viewport -->
      <g clip-path="url(#clip-widescreen-239)">
        <rect x="0" y="138" width="1920" height="804" fill="url(#grad-anime-sky)" />

        <!-- Towering Luminous Cumulonimbus Clouds (积雨云) with Golden Rim Lining -->
        <g fill="#ffffff">
          <circle cx="1140" cy="430" r="190" /><circle cx="1310" cy="390" r="220" /><circle cx="1490" cy="460" r="175" />
          <circle cx="960" cy="510" r="160" /><circle cx="1220" cy="260" r="155" /><circle cx="1390" cy="250" r="135" />
        </g>
        <g fill="#d5e9ff" opacity="0.68">
          <circle cx="1180" cy="485" r="155" /><circle cx="1380" cy="495" r="165" />
        </g>

        <!-- Blazing Backlit Sun & Anamorphic Lens Flare -->
        <circle cx="1115" cy="465" r="390" fill="url(#grad-anime-sun)" />
        <line x1="520" y1="465" x2="1710" y2="465" stroke="#fff9d6" stroke-width="4" opacity="0.7" filter="url(#flt-sun-bloom)" />

        <!-- Detailed Power Poles, Catenery Wires & Suburban Crossing Horizon -->
        <path d="M0,745 H1920 V942 H0 Z" fill="#233148" />
        <line x1="0" y1="240" x2="1920" y2="335" stroke="#182842" stroke-width="2" opacity="0.75" />
        <line x1="0" y1="275" x2="1920" y2="365" stroke="#182842" stroke-width="1.6" opacity="0.75" />
        <rect x="290" y="190" width="16" height="580" fill="#1a2940" />
        <rect x="1560" y="240" width="14" height="530" fill="#1a2940" />

        <!-- Railway Crossing Signal Post (踏切) & Lowering Yellow-Black Barrier -->
        <g transform="translate(815, 765)">
          <rect x="-10" y="-295" width="20" height="295" fill="#2b3340" />
          <!-- Crossbuck X Sign -->
          <g transform="translate(0, -245)">
            <rect x="-48" y="-10" width="96" height="20" transform="rotate(32)" fill="#ffd000" stroke="#111" stroke-width="2" />
            <rect x="-48" y="-10" width="96" height="20" transform="rotate(-32)" fill="#ffd000" stroke="#111" stroke-width="2" />
          </g>
          <!-- Alternating Red Flashing Warning Lights -->
          <circle cx="-22" cy="-180" r="12" fill="${Math.floor(u * 4) % 2 === 0 && u < 4.5 ? '#ff2a2a' : '#4a1212'}" />
          <circle cx="22" cy="-180" r="12" fill="${Math.floor(u * 4) % 2 === 1 && u < 4.5 ? '#ff2a2a' : '#4a1212'}" />
          <!-- Barrier Bar -->
          <g transform="translate(0, -118) rotate(${f1(barrierAngle)})">
            <rect x="-430" y="-7" width="440" height="14" fill="#ffd000" stroke="#1a1a1a" stroke-width="2" />
            <rect x="-360" y="-7" width="45" height="14" fill="#1a1a1a" />
            <rect x="-250" y="-7" width="45" height="14" fill="#1a1a1a" />
            <rect x="-140" y="-7" width="45" height="14" fill="#1a1a1a" />
          </g>
        </g>

        <!-- Backlit Pelican Waiting, Leaping Heroically Into Sky, & Catching Letter! -->
        <g transform="translate(${f1(px)}, 855) scale(1.3)">
          ${renderStyledPelican(9, kin, {
            u,
            hasLetter: !letterInAir,
            stamped,
            leapOffset,
          })}
        </g>

        ${airborneLetter}

        <!-- Roaring Foreground Commuter Train Streaking Across Frame! -->
        ${
          trainActive
            ? `<g transform="translate(${f1(trainX)}, 385)">
                 <rect x="0" y="0" width="2850" height="395" rx="22" fill="#1e3252" stroke="#9ad4ff" stroke-width="4" />
                 <rect x="0" y="210" width="2850" height="36" fill="#29b6f6" />
                 <rect x="0" y="246" width="2850" height="14" fill="#fff59d" />
                 ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
                   .map(
                     (w) =>
                       `<rect x="${90 + w * 275}" y="58" width="210" height="118" rx="10" fill="#dff6ff" opacity="0.86" />`
                   )
                   .join('')}
               </g>`
            : ''
        }

        <!-- Anamorphic Bokeh Light Orbs Floating in Foreground -->
        <circle cx="${f1(380 + u * 24)}" cy="785" r="54" fill="#ffe9a8" opacity="0.18" />
        <circle cx="${f1(1490 - u * 30)}" cy="310" r="76" fill="#a8e6ff" opacity="0.2" />
        <circle cx="${f1(1280 - u * 18)}" cy="830" r="42" fill="#ffffff" opacity="0.16" />
      </g>

      <!-- Clean Cinema Widescreen Title Credit in Top Letterbox/Corner -->
      <g transform="translate(84, 168)">
        <rect x="0" y="0" width="490" height="78" rx="8" fill="rgba(10,20,38,0.62)" stroke="rgba(255,255,255,0.45)" stroke-width="1.5" />
        <text x="26" y="36" font-size="25" font-weight="700" fill="#ffffff" font-family="sans-serif" letter-spacing="3">09 · 现代数码动画</text>
        <text x="28" y="62" font-size="14" font-weight="600" fill="#9ee4ff" font-family="sans-serif" letter-spacing="4">MODERN DIGITAL ANIME</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.10 复古神秘学印刷风 (Retro Occult Print) - Broadsheet Newspaper Front Page!
// ============================================================================
export function renderWorld10(u) {
  const headline = '神秘信使穿越画风';
  const typesetCount = Math.floor(clamp((u - 0.5) / 1.6, 0, 1) * headline.length);
  const developOpacity = smoothstep(1.4, 3.1, u);
  const astrologerHand = smoothstep(2.6, 3.3, u) * (1 - smoothstep(4.5, 5.1, u));
  const stamped = u >= 3.35;

  const kin = integrateRide(u, SPEED_PROFILES.slowMoHighlight, {
    totalDistPx: 1480,
    wheelRadius: 35,
  });

  // Pelican weaves across newspaper columns & photo borders!
  const px = lerp(210, 1680, kin.progress);
  const py = u < 2.2 ? 565 : lerp(565, 885, smoothstep(2.2, 3.1, u));

  return `
    <g>
      <!-- Aged Sepia Newspaper Broadsheet Paper & Fold Creases -->
      <rect width="1920" height="1080" fill="url(#pat-newsprint)" />
      <line x1="960" y1="0" x2="960" y2="1080" stroke="#bfa77f" stroke-width="4" opacity="0.55" />
      <line x1="0" y1="540" x2="1920" y2="540" stroke="#bfa77f" stroke-width="3" opacity="0.45" />
      <rect x="46" y="42" width="1828" height="996" fill="none" stroke="#3d2b19" stroke-width="4" />
      <rect x="56" y="52" width="1808" height="976" fill="none" stroke="#3d2b19" stroke-width="1.5" />

      <!-- Broadsheet Masthead (Serves as World 10 Authentic Newspaper Title Card!) -->
      <g transform="translate(960, 118)">
        <text x="0" y="-12" text-anchor="middle" font-size="48" font-weight="900" fill="#2b1d10" font-family="serif" letter-spacing="8">
          10 · 复古神秘学印刷风 · THE OCCULT CHRONICLE
        </text>
        <line x1="-860" y1="10" x2="860" y2="10" stroke="#3d2b19" stroke-width="3" />
        <text x="0" y="34" text-anchor="middle" font-size="17" font-weight="700" fill="#593e25" font-family="serif" letter-spacing="5">
          VOL. XXII — RETRO OCCULT PRINT EDITION — ANNO 1926
        </text>
        <line x1="-860" y1="46" x2="860" y2="46" stroke="#3d2b19" stroke-width="1.5" />
      </g>

      <!-- Lead Movable-Type Blocks Setting the Banner Headline Row-by-Row! -->
      <g transform="translate(120, 200)">
        ${headline
          .split('')
          .map((ch, i) => {
            const set = i < typesetCount;
            return `
              <g transform="translate(${i * 116}, ${set ? 0 : -28})" opacity="${set ? '1' : '0.18'}">
                <rect x="0" y="0" width="102" height="96" fill="#2c1e12" />
                <text x="51" y="69" text-anchor="middle" font-size="64" font-weight="900" fill="#eadbc0" font-family="serif">${ch}</text>
              </g>`;
          })
          .join('')}
      </g>

      <!-- 3-Column Newspaper Layout Rules & Faux Lead Text Lines -->
      <line x1="680" y1="320" x2="680" y2="1000" stroke="#3d2b19" stroke-width="2" />
      <line x1="1280" y1="320" x2="1280" y2="1000" stroke="#3d2b19" stroke-width="2" />

      <!-- Column 1: Esoteric Runes & Alchemical Astrolabe Diagram -->
      <g transform="translate(370, 740)" stroke="#4b341e" fill="none">
        <circle cx="0" cy="0" r="175" stroke-width="2.5" />
        <circle cx="0" cy="0" r="142" stroke-width="1.4" stroke-dasharray="8 5" />
        <polygon points="0,-140 121,70 -121,70" stroke-width="2" />
        <polygon points="0,140 121,-70 -121,-70" stroke-width="2" />
        <circle cx="0" cy="0" r="42" stroke-width="2" />
        <text x="0" y="8" text-anchor="middle" font-size="22" fill="#4b341e" stroke="none" font-family="serif">☽ ☉ ⚝</text>
      </g>

      <!-- Column 2: Darkroom Developing Photograph Frame! -->
      <g transform="translate(715, 340)">
        <rect x="0" y="0" width="530" height="360" fill="#cbb58e" stroke="#2c1e12" stroke-width="3.5" />
        <rect x="14" y="14" width="502" height="332" fill="url(#pat-halftone-sepia)" />
        <!-- Developing Image of the Pelican Emerging Slowly in Developer Ripples! -->
        <g transform="translate(250, 275) scale(1.25)" opacity="${f1(developOpacity)}">
          ${renderStyledPelican(10, { wheelDeg: 25, crankRad: 0.6, speed: 0 }, { u, hasLetter: true, stamped })}
        </g>
        <!-- Developer Tray Chemical Wave Lines -->
        <path d="M18,${f1(180 + Math.sin(u * 4) * 14)} Q265,${f1(155 + Math.cos(u * 4) * 16)} 512,${f1(180 + Math.sin(u * 4) * 14)}"
              fill="none" stroke="#6b4e31" stroke-width="2" opacity="${f1(1 - developOpacity * 0.6)}" />
        <text x="265" y="392" text-anchor="middle" font-size="20" font-weight="700" fill="#3d2b19" font-family="serif">
          图一：显影液中浮现之骑行鹈鹕影像
        </text>
      </g>

      <!-- Column 3: Astrology Column Woodcut & Astrologer Reaching Hand Across Border! -->
      <g transform="translate(1315, 340)">
        <rect x="0" y="0" width="510" height="620" fill="none" stroke="#3d2b19" stroke-width="3" />
        <rect x="0" y="0" width="510" height="58" fill="#2c1e12" />
        <text x="255" y="39" text-anchor="middle" font-size="26" font-weight="800" fill="#eadbc0" font-family="serif">占星秘闻专栏 · ASTROLOGIA</text>
        <!-- Hooded Astrologer Woodcut Illustration -->
        <g transform="translate(275, 420)" stroke="#2c1e12" stroke-width="3" fill="#d9c39e">
          <path d="M-110,180 L-75,-35 L0,-95 L75,-35 L110,180 Z" fill="#3a291a" />
          <path d="M-45,-40 L0,-145 L45,-40 Z" fill="#2c1e12" />
          <circle cx="0" cy="-62" r="28" fill="#eadbc0" />
          <path d="M-16,-48 L0,-12 L16,-48" fill="#c7b28e" />
        </g>

        <!-- Astrologer's Hand Reaching Out Across Column Rule to Stamp Astrolabe Seal! -->
        ${
          astrologerHand > 0.02
            ? `<g transform="translate(${f1(lerp(180, -85, astrologerHand))}, 465)">
                 <path d="M220,-18 L24,0 L0,18 L28,28 L220,24 Z" fill="#eadbc0" stroke="#2c1e12" stroke-width="3" />
                 <g transform="translate(-14, 14) scale(1.15)">
                   ${renderPostmark(10, 1, 1)}
                 </g>
               </g>`
            : ''
        }
      </g>

      <!-- Live Pelican Riding Across Newspaper Column Rules! -->
      <g transform="translate(${f1(px)}, ${f1(py)}) scale(1.05)">
        ${renderStyledPelican(10, kin, { u, hasLetter: true, stamped })}
      </g>
    </g>`;
}

// ============================================================================
// 4.11 工业机能风 (Industrial Tech) - Oblique CCTV Monitor, X-Ray Scan & Robo-Equip!
// ============================================================================
export function renderWorld11(u) {
  const kin = integrateRide(u, SPEED_PROFILES.stopAndGo, {
    totalDistPx: 1420,
    wheelRadius: 38,
  });

  const px = lerp(240, 1660, kin.progress);
  const py = lerp(630, 815, kin.progress);

  const halted = u >= 1.75 && u < 3.85;
  const greenClear = u >= 3.25;
  const armored = u >= 3.55;
  const stamped = u >= 3.3;
  const xrayShow = smoothstep(1.95, 2.35, u) * (1 - smoothstep(3.65, 4.05, u));

  return `
    <g>
      <!-- Concrete & Weathered Steel Industrial Sector Floor (High-Angle Oblique CCTV) -->
      <rect width="1920" height="1080" fill="#23272c" />
      <polygon points="0,340 1920,520 1920,1080 0,1080" fill="#32383f" />
      <!-- Rusty I-Beams & Exposed Conduit Pipes Alongside Sterile Modular Units -->
      <rect x="0" y="180" width="1920" height="36" fill="#6b3e26" stroke="#181a1d" stroke-width="3" />
      <rect x="0" y="232" width="1920" height="18" fill="#8f969e" />
      <rect x="140" y="250" width="54" height="460" fill="#5e3722" stroke="#181a1d" stroke-width="3" />
      <!-- Hazard Stripe Lane Marking -->
      <polygon points="0,585 1920,785 1920,820 0,620" fill="url(#pat-hazard)" opacity="0.82" />

      <!-- Security Checkpoint Gantry & Rotating Beacon Light -->
      <g transform="translate(960, 720)">
        <rect x="-150" y="-360" width="36" height="360" fill="#d4d9de" stroke="#181a1d" stroke-width="3" />
        <rect x="114" y="-360" width="36" height="360" fill="#d4d9de" stroke="#181a1d" stroke-width="3" />
        <polygon points="-166,-360 166,-360 146,-420 -146,-420" fill="#181a1d" stroke="#f5b800" stroke-width="3" />
        <text x="0" y="-382" text-anchor="middle" font-size="22" font-family="monospace" font-weight="900" fill="#f5b800">
          GATE-11 // AUTO-INSPECT
        </text>
        <!-- Beacon Light: Flashing Amber Alert -> Solid Emerald Green! -->
        <circle cx="0" cy="-444" r="24" fill="${greenClear ? '#29ff7a' : Math.floor(u * 8) % 2 === 0 ? '#ffaa00' : '#663d00'}" stroke="#111" stroke-width="3" />
        ${
          halted && !greenClear
            ? `<polygon points="0,-444 -140,-530 -90,-560" fill="#ffaa00" opacity="0.32" transform="rotate(${f1(u * 360)} 0 -444)" />`
            : ''
        }

        <!-- Multi-Axis Robotic Arms Clamping Letter & Equipping Helmet/Visor! -->
        ${
          u >= 1.85 && u <= 4.15
            ? `<g stroke="#f5b800" stroke-width="8" fill="none" stroke-linecap="round">
                 <polyline points="-114,-310 -55,-240 -10,${f1(-165 + Math.sin(u * 14) * 14)}" />
                 <polyline points="114,-310 62,-235 22,${f1(-172 + Math.cos(u * 14) * 14)}" />
                 <circle cx="-55" cy="-240" r="10" fill="#181a1d" />
                 <circle cx="62" cy="-235" r="10" fill="#181a1d" />
               </g>`
            : ''
        }
      </g>

      <!-- Pelican in Modular Workwear & Utility Equipment Rig -->
      <g transform="translate(${f1(px)}, ${f1(py)}) rotate(6) scale(1.22)">
        ${renderStyledPelican(11, kin, { u, hasLetter: xrayShow < 0.3, stamped, armored })}
      </g>

      <!-- X-Ray Platen Popup Revealing a Pelican Drawn Inside the Folded Letter! -->
      ${
        xrayShow > 0.02
          ? `<g transform="translate(1385, 365) scale(${f1(lerp(0.85, 1, xrayShow))})" opacity="${f1(xrayShow)}">
               <polygon points="-240,-160 220,-160 250,-130 250,160 -240,160" fill="#071a12" stroke="#39ff88" stroke-width="3" />
               <text x="-215" y="-124" font-size="18" font-family="monospace" font-weight="800" fill="#39ff88">X-RAY_SCAN // PAYLOAD_VERIFIED</text>
               <rect x="-170" y="-95" width="340" height="215" fill="none" stroke="#1f7a4c" stroke-width="2" />
               <!-- X-Ray Phosphor Wireframe Pelican Drawn on the Letter Inside! -->
               <g transform="translate(0, 82) scale(0.92)" stroke="#39ff88" fill="none" opacity="0.9">
                 <circle cx="-48" cy="-30" r="26" stroke-width="2.2" />
                 <circle cx="48" cy="-30" r="26" stroke-width="2.2" />
                 <path d="M-48,-30 L0,-30 L32,-68 L-20,-68 Z M32,-68 L48,-30" stroke-width="2" />
                 <ellipse cx="-16" cy="-94" rx="26" ry="16" stroke-width="2.2" />
                 <path d="M4,-104 L16,-142 L64,-134 L54,-120 L18,-126" stroke-width="2.2" />
               </g>
               <!-- Scanning Laser Sweep Bar -->
               <line x1="-168" y1="${f1(-90 + ((u * 190) % 205))}" x2="168" y2="${f1(-90 + ((u * 190) % 205))}" stroke="#7dffb3" stroke-width="4" />
             </g>`
          : ''
      }

      <!-- CCTV Scanlines & Chamfered Industrial Tactical HUD Frame -->
      <rect width="1920" height="1080" fill="url(#pat-scanlines)" pointer-events="none" />
      <g stroke="#f5b800" stroke-width="3" fill="none">
        <polyline points="48,136 48,48 148,48" />
        <polyline points="1872,136 1872,48 1772,48" />
        <polyline points="48,944 48,1032 148,1032" />
        <polyline points="1872,944 1872,1032 1772,1032" />
      </g>
      <text x="1835" y="96" text-anchor="end" font-size="22" font-family="monospace" font-weight="800" fill="${greenClear ? '#39ff88' : '#f5b800'}">
        ● CAM-11 [SECTOR-G] // STATUS: ${greenClear ? 'CLEARED_EQUIPPED' : 'INSPECTING'}
      </text>

      <!-- Chamfered Industrial Title Card -->
      <g transform="translate(82, 74)">
        <polygon points="0,0 475,0 505,30 505,92 26,92 0,66" fill="#16191d" stroke="#f5b800" stroke-width="3" />
        <rect x="18" y="18" width="58" height="56" fill="#f5b800" />
        <text x="47" y="57" text-anchor="middle" font-size="28" font-weight="900" fill="#16191d" font-family="monospace">11</text>
        <text x="96" y="44" font-size="27" font-weight="900" fill="#eceff4" font-family="sans-serif" letter-spacing="2">工业机能风</text>
        <text x="96" y="73" font-size="16" font-weight="800" fill="#f5b800" font-family="monospace" letter-spacing="3">INDUSTRIAL TECH</text>
      </g>
    </g>`;
}

// ============================================================================
// 4.12 蓝图工程绘图 (Blueprint) - 3-View Orthographic -> Riding Dimension Line + BOM!
// ============================================================================
export function renderWorld12(u) {
  const kin = integrateRide(u, SPEED_PROFILES.steadyCruise, {
    totalDistPx: 1120,
    wheelRadius: 38,
  });

  const px = 250 + kin.distPx;
  const py = 740;
  const explode = Math.max(0, 1 - smoothstep(0.6, 1.5, u)) * 0.85;
  const toolsIn = smoothstep(1.3, 2.0, u) * (1 - smoothstep(4.4, 5.1, u));
  const stamped = u >= 4.1;

  const bomRows = [
    ['01', '车架 FRAME', '1', '铝合金 7005'],
    ['02', '链条 CHAIN', '1', '高碳钢 C45'],
    ['03', '车铃 BELL', '1', '黄铜 H62'],
    ['04', '急件信 LETTER', '1', '特种纤维纸'],
    ['05', '鹈鹕 PELICAN', '1', '不详 UNKNOWN'],
  ];

  return `
    <g>
      <!-- Prussian Blue Orthographic Blueprint Grid -->
      <rect width="1920" height="1080" fill="url(#pat-blueprint-grid)" />
      <rect x="36" y="36" width="1848" height="1008" fill="none" stroke="#ffffff" stroke-width="3.5" />
      <rect x="48" y="48" width="1824" height="984" fill="none" stroke="#8fd0ff" stroke-width="1.2" />

      <!-- Top-Left Three-View Orthographic Projection Boxes (主视图 / 俯视图 / 左视图) -->
      <g transform="translate(96, 195)" stroke="#ffffff" fill="none">
        <!-- Front View -->
        <rect x="0" y="0" width="320" height="230" stroke="#8fd0ff" stroke-width="1.6" />
        <text x="14" y="26" font-size="15" fill="#8fd0ff" stroke="none" font-family="monospace">VIEW A: SIDE ELEVATION</text>
        <g transform="translate(155, 200) scale(0.76)">
          ${renderStyledPelican(12, { wheelDeg: 0, crankRad: 0, speed: 0 }, { u, hasLetter: true })}
        </g>

        <!-- Top View -->
        <rect x="345" y="0" width="320" height="230" stroke="#8fd0ff" stroke-width="1.6" />
        <text x="359" y="26" font-size="15" fill="#8fd0ff" stroke="none" font-family="monospace">VIEW B: PLAN (TOP)</text>
        <line x1="395" y1="125" x2="615" y2="125" stroke-width="2.5" />
        <ellipse cx="485" cy="125" rx="46" ry="24" stroke-width="2" />
        <line x1="485" y1="82" x2="485" y2="168" stroke-width="2" />
        <polygon points="531,120 596,125 531,130" stroke-width="1.8" />

        <!-- Left Front Section View -->
        <rect x="690" y="0" width="230" height="230" stroke="#8fd0ff" stroke-width="1.6" />
        <text x="704" y="26" font-size="15" fill="#8fd0ff" stroke="none" font-family="monospace">SEC C-C</text>
        <ellipse cx="805" cy="168" rx="9" ry="38" stroke-width="2" />
        <circle cx="805" cy="96" r="24" stroke-width="2" />
        <circle cx="805" cy="54" r="14" stroke-width="2" />
      </g>

      <!-- Main Stretching Dimension Line That the Pelican Rides Along! -->
      <g stroke="#ffffff" fill="none">
        <line x1="150" y1="742" x2="1460" y2="742" stroke-width="2.4" />
        <line x1="150" y1="710" x2="150" y2="830" stroke="#8fd0ff" stroke-width="1.6" />
        <line x1="${f1(px)}" y1="710" x2="${f1(px)}" y2="830" stroke="#8fd0ff" stroke-width="1.6" />
        <!-- Live Stretching Dimension Measurement -->
        <line x1="155" y1="806" x2="${f1(px - 5)}" y2="806" stroke="#7dffb3" stroke-width="2" />
        <polygon points="150,806 166,800 166,812" fill="#7dffb3" stroke="none" />
        <polygon points="${f1(px)},806 ${f1(px - 16)},800 ${f1(px - 16)},812" fill="#7dffb3" stroke="none" />
        <text x="${f1((150 + px) / 2)}" y="796" text-anchor="middle" font-size="20" fill="#7dffb3" stroke="none" font-family="monospace" font-weight="700">
          X = ${Math.round(kin.distPx * 1.5)} mm
        </text>
      </g>

      <!-- Pelican Riding Along the Dimension Line -->
      <g transform="translate(${f1(px)}, ${f1(py)}) scale(1.22)">
        ${renderStyledPelican(12, kin, { u, explode, hasLetter: true, stamped })}
      </g>

      <!-- Draughtsman's Giant T-Square & Compass Reaching Into the Blueprint to Measure! -->
      ${
        toolsIn > 0.02
          ? `<g opacity="${f1(toolsIn)}">
               <!-- T-Square (丁字尺) -->
               <g transform="translate(${f1(lerp(-320, 90, toolsIn))}, 530)">
                 <rect x="0" y="0" width="520" height="36" fill="rgba(255,255,255,0.16)" stroke="#ffffff" stroke-width="2" />
                 ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9]
                   .map((m) => `<line x1="${40 + m * 48}" y1="0" x2="${40 + m * 48}" y2="14" stroke="#ffffff" stroke-width="1.6" />`)
                   .join('')}
               </g>
               <!-- Drafting Compass (圆规) measuring Pelican! -->
               <g transform="translate(${f1(px + 18)}, ${f1(lerp(140, 465, toolsIn))})">
                 <circle cx="0" cy="-140" r="14" fill="#0b3b73" stroke="#ffffff" stroke-width="3" />
                 <line x1="-4" y1="-126" x2="-58" y2="30" stroke="#ffffff" stroke-width="4" />
                 <line x1="4" y1="-126" x2="58" y2="30" stroke="#ffffff" stroke-width="4" />
                 <path d="M-70,30 A80,80 0 0,0 70,30" fill="none" stroke="#7dffb3" stroke-width="1.8" stroke-dasharray="5 4" />
               </g>
             </g>`
          : ''
      }

      <!-- Right-Side Bill of Materials (零件表) + Question Mark '?' Below Material: Unknown! -->
      <g transform="translate(1155, 195)">
        <rect x="0" y="0" width="685" height="340" fill="rgba(8,38,76,0.9)" stroke="#ffffff" stroke-width="2.5" />
        <line x1="0" y1="48" x2="685" y2="48" stroke="#ffffff" stroke-width="2" />
        <text x="20" y="32" font-size="20" font-weight="800" fill="#8fd0ff" font-family="monospace">
          BILL OF MATERIALS // 零件明细表
        </text>
        ${bomRows
          .map(([no, name, qty, mat], idx) => {
            const rowShow = smoothstep(1.2 + idx * 0.42, 1.55 + idx * 0.42, u);
            const y = 92 + idx * 46;
            const isPelicanRow = idx === 4;
            return `
              <g opacity="${f1(rowShow)}">
                <line x1="0" y1="${y + 12}" x2="685" y2="${y + 12}" stroke="#4688cc" stroke-width="1" />
                <text x="22" y="${y}" font-size="19" fill="#8fd0ff" font-family="monospace">${no}</text>
                <text x="82" y="${y}" font-size="20" font-weight="700" fill="#ffffff" font-family="sans-serif">${name}</text>
                <text x="335" y="${y}" font-size="19" fill="#ffffff" font-family="monospace">数量:${qty}</text>
                <text x="445" y="${y}" font-size="20" font-weight="${isPelicanRow ? '900' : '600'}" fill="${isPelicanRow ? '#ffe66d' : '#d6ecff'}" font-family="sans-serif">材料：${mat}</text>
              </g>`;
          })
          .join('')}
        ${
          u >= 3.45
            ? `<!-- Draughtsman draws a big '?' below the Pelican row! -->
               <g transform="translate(555, 395) scale(${f1(easeOutBack(clamp((u - 3.45) / 0.4, 0, 1), 1.6))})">
                 <circle cx="0" cy="-18" r="38" fill="rgba(255,230,109,0.16)" stroke="#ffe66d" stroke-width="2" stroke-dasharray="6 4" />
                 <text x="0" y="6" text-anchor="middle" font-size="68" font-weight="900" fill="#ffe66d" font-family="monospace">?</text>
               </g>`
            : ''
        }
      </g>

      <!-- Engineering Blueprint Title Block (Bottom-Right + Top-Left ISO Header) -->
      <g transform="translate(1235, 865)">
        <rect x="0" y="0" width="635" height="155" fill="#082f5e" stroke="#ffffff" stroke-width="2.5" />
        <line x1="0" y1="54" x2="635" y2="54" stroke="#ffffff" stroke-width="1.6" />
        <line x1="430" y1="0" x2="430" y2="155" stroke="#ffffff" stroke-width="1.6" />
        <text x="20" y="36" font-size="24" font-weight="800" fill="#ffffff" font-family="sans-serif">12 · 蓝图工程绘图 // BLUEPRINT</text>
        <text x="20" y="92" font-size="17" fill="#8fd0ff" font-family="monospace">DWG NO: PLC-012-REV.A   SCALE: 1:10</text>
        <text x="20" y="128" font-size="17" fill="#8fd0ff" font-family="monospace">UNIT: MM   PROJECTION: ISO-E</text>
        ${
          stamped
            ? `<g transform="translate(532, 82) scale(1.65)">${renderPostmark(12, 1, 1)}</g>`
            : `<text x="532" y="95" text-anchor="middle" font-size="16" fill="#5aa9f5" font-family="monospace">PENDING SIGN</text>`
        }
      </g>
    </g>`;
}
