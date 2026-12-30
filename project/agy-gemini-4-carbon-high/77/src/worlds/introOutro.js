// Prologue (0.0s - 5.0s) & Epilogue (137.0s - 149.0s) Pure SVG Scene Renderers
import {
  clamp,
  lerp,
  smoothstep,
  easeOutCubic,
  easeOutBack,
  easeInOutCubic,
  integrateRide,
  f1,
  WORLDS,
} from '../data/timeline.js';
import { renderStyledPelican } from '../svg/pelicans.js';
import { renderPostmark, renderDirectorSeal } from '../svg/stamps.js';

function renderDraughtsmanPencil(x, y, angle = -38, opacity = 1) {
  if (opacity <= 0.01) return '';
  return `
    <g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(angle)})" opacity="${f1(opacity)}">
      <polygon points="0,0 9,-24 -9,-24" fill="#f3d5a5" stroke="#2c2520" stroke-width="1.6" />
      <polygon points="0,0 3.5,-9 -3.5,-9" fill="#23201d" />
      <rect x="-9" y="-118" width="18" height="94" fill="#e6a13c" stroke="#2c2520" stroke-width="1.8" />
      <line x1="-3" y1="-118" x2="-3" y2="-24" stroke="#c78322" stroke-width="1.4" />
      <line x1="3" y1="-118" x2="3" y2="-24" stroke="#ffd27d" stroke-width="1.4" />
      <rect x="-9" y="-128" width="18" height="10" fill="#cfd6de" stroke="#2c2520" stroke-width="1.6" />
      <rect x="-9" y="-142" width="18" height="14" rx="4" fill="#e57a77" stroke="#2c2520" stroke-width="1.6" />
    </g>`;
}

export function renderIntro(u) {
  const prompt1 = '「画一只骑自行车的鹈鹕。」';
  const charCount1 = Math.floor(clamp((u - 0.15) / 1.15, 0, 1) * prompt1.length);
  const shown1 = prompt1.slice(0, charCount1);
  const cursor1 = u < 1.55 && Math.floor(u * 6) % 2 === 0 ? '▍' : '';

  // Pencil drawing progress [1.15 .. 2.75]
  const drawProg = smoothstep(1.15, 2.7, u);
  const guideFade = smoothstep(1.1, 1.4, u) * (1 - smoothstep(3.8, 4.3, u));

  // Pelican starts riding at u = 4.0s (Strong Beat!)
  const rideKin = integrateRide(
    u,
    [
      [0.0, 0.0],
      [3.98, 0.0],
      [4.12, 1.15],
      [5.0, 1.65],
    ],
    { totalDistPx: 620, wheelRadius: 36 }
  );

  const pelicanX = 880 + rideKin.distPx;
  const pelicanY = 740;

  // Falling envelope [2.65 .. 3.78]
  const fallT = clamp((u - 2.65) / 1.1, 0, 1);
  const envInBasket = u >= 3.76;
  let fallingEnvSvg = '';
  if (u >= 2.62 && !envInBasket) {
    const ey = lerp(-90, pelicanY - 134, easeOutCubic(fallT));
    const swayX = pelicanX + 76 + Math.sin(fallT * Math.PI * 3.2) * (1 - fallT) * 95;
    const rot = Math.sin(fallT * Math.PI * 3.2) * (1 - fallT) * 24 + 8 * fallT;
    fallingEnvSvg = `
      <g transform="translate(${f1(swayX)},${f1(ey)}) rotate(${f1(rot)})">
        <!-- Floating trail dashed curve -->
        <rect x="-54" y="-34" width="108" height="68" rx="4" fill="#fffdf7" stroke="#23201d" stroke-width="2.8" />
        <polygon points="-54,-34 0,6 54,-34" fill="#f3ead8" stroke="#23201d" stroke-width="2.4" />
        <!-- Postage stamp -->
        <rect x="28" y="-26" width="17" height="20" fill="#e05a47" stroke="#23201d" stroke-width="1.6" />
        <!-- Folded-over recipient corner hiding who it is addressed to! -->
        <path d="M-36,12 H10" stroke="#23201d" stroke-width="2.2" />
        <polygon points="4,2 44,2 34,26 -6,26" fill="#e8dcc4" stroke="#23201d" stroke-width="2" />
        <path d="M4,2 L34,26" stroke="#c8b89a" stroke-width="1.2" stroke-dasharray="3 2" />
      </g>`;
  }

  // Animated pencil tracing the pelican & pausing on the slightly crooked beak
  let pencilSvg = '';
  if (u >= 1.12 && u <= 3.0) {
    const pt = clamp((u - 1.15) / 1.55, 0, 1);
    const px = pelicanX + lerp(-90, 96, pt) + Math.sin(pt * 18) * 22;
    const py = pelicanY + lerp(-40, -225, pt) + Math.cos(pt * 14) * 16;
    const pOp = smoothstep(1.12, 1.25, u) * (1 - smoothstep(2.72, 2.98, u));
    pencilSvg = renderDraughtsmanPencil(px, py, -35 + Math.sin(u * 12) * 8, pOp);
  }

  // Line 2 lands right on the strong beat u = 4.0s!
  const showLine2 = u >= 3.98;
  const line2Scale = showLine2 ? lerp(1.14, 1.0, easeOutCubic(clamp((u - 3.98) / 0.28, 0, 1))) : 1;
  const line2Flash = showLine2 ? Math.max(0, 1 - (u - 3.98) / 0.35) : 0;

  return `
    <g>
      <!-- Blank Cream Drafting Canvas -->
      <rect width="1920" height="1080" fill="url(#pat-draft-paper)" />
      <rect x="44" y="44" width="1832" height="992" fill="none" stroke="#dfd5c0" stroke-width="2" />

      <!-- Subtle Horizon Sketch Line & Draughtsman Auxiliary Guides (Proactive Expansion #3) -->
      <line x1="160" y1="742" x2="1760" y2="742" stroke="#23201d" stroke-width="2.2"
            stroke-dasharray="${f1(smoothstep(0.9, 2.1, u) * 1650)} 1700" opacity="0.72" />
      ${
        guideFade > 0.01
          ? `<g opacity="${f1(guideFade * 0.42)}" stroke="#5b84b1" stroke-width="1.3" stroke-dasharray="6 6" fill="none">
               <rect x="${f1(pelicanX - 115)}" y="${f1(pelicanY - 260)}" width="245" height="260" />
               <line x1="${f1(pelicanX - 80)}" y1="${f1(pelicanY - 50)}" x2="${f1(pelicanX + 80)}" y2="${f1(pelicanY - 50)}" />
               <circle cx="${f1(pelicanX - 80)}" cy="${f1(pelicanY - 50)}" r="50" />
               <circle cx="${f1(pelicanX + 80)}" cy="${f1(pelicanY - 50)}" r="50" />
             </g>`
          : ''
      }

      <!-- Typed Instruction Line 1 -->
      <g transform="translate(180, 210)">
        <text x="0" y="0" font-size="44" font-weight="600" fill="#23201d"
              font-family="'Noto Serif CJK SC', 'Songti SC', 'SimSun', serif" letter-spacing="3">
          ${shown1}<tspan fill="#d9534f">${cursor1}</tspan>
        </text>
      </g>

      <!-- Second Line landing squarely on Bar 3 Beat 1 (t = 4.0s)! -->
      ${
        showLine2
          ? `<g transform="translate(180, 302) scale(${f1(line2Scale)})">
               ${
                 line2Flash > 0.02
                   ? `<rect x="-16" y="-48" width="730" height="66" rx="8" fill="#e05a47" opacity="${f1(line2Flash * 0.18)}" />`
                   : ''
               }
               <text x="0" y="0" font-size="48" font-weight="800" fill="#1d1a17"
                     font-family="'Noto Serif CJK SC', 'Songti SC', serif" letter-spacing="4">
                 「把这封信送到画风的尽头。」
               </text>
             </g>`
          : ''
      }

      <!-- Naive Line-Art Pelican & Bicycle -->
      ${
        u >= 1.15
          ? `<g transform="translate(${f1(pelicanX)}, ${f1(pelicanY)})">
               ${renderStyledPelican(0, rideKin, {
                 u,
                 scale: 1.38,
                 drawProgress: drawProg,
                 hasLetter: envInBasket,
                 showPennant: envInBasket,
               })}
             </g>`
          : ''
      }

      <!-- Speed breeze lines as Pelican pedals off at u >= 4.0s -->
      ${
        u >= 4.02
          ? `<g stroke="#23201d" stroke-width="2.2" stroke-linecap="round" opacity="${f1(smoothstep(4.02, 4.3, u) * 0.65)}">
               <line x1="${f1(pelicanX - 180)}" y1="670" x2="${f1(pelicanX - 270)}" y2="670" />
               <line x1="${f1(pelicanX - 165)}" y1="708" x2="${f1(pelicanX - 245)}" y2="708" />
               <line x1="${f1(pelicanX - 190)}" y1="628" x2="${f1(pelicanX - 250)}" y2="628" />
             </g>`
          : ''
      }

      ${fallingEnvSvg}
      ${pencilSvg}
    </g>`;
}

/**
 * Epilogue (u in [0..12.0s], global t in [137.0..149.0s]):
 * Bar 1 (0..2s): Rides out back onto blank cream canvas as naive line-art pelican.
 * Bar 2 (2..4s): Close-up push on envelope covered with all 22 authentic postmarks lighting up 1..22!
 * Bar 3 (4..6s): Pelican stops center-canvas facing viewer, hands letter forward; folded recipient unfolds -> 「收件人：你」
 * Bar 4 (6..8s): Letter sheet unfolds -> 「一只鹈鹕，二十二种画法。」
 * Bar 5 (8..10s): All 22 distinct pelicans ride in from all sides behind the courier pelican!
 * Bar 6 (10..12s): All 23 bicycle bells ring in unison + 23rd Director Curtain-Call Seal stamped!
 */
export function renderOutro(u) {
  // Phase 1: Bar 1 (u in [0, 2.2]) & Phase 2: Bar 2 (u in [1.9, 4.2])
  if (u < 4.1) {
    const rideKin = integrateRide(
      u,
      [
        [0.0, 1.35],
        [1.4, 0.9],
        [2.0, 0.0],
        [4.1, 0.0],
      ],
      { totalDistPx: 760, wheelRadius: 36 }
    );
    const px = 200 + rideKin.distPx;
    const zoomEnv = smoothstep(1.75, 2.35, u);

    // Build the 22-postmark journey-map grid on the weathered Living Envelope
    let stampsGrid = '';
    let constellationPath = '';
    const cols = 6;
    const litCount = clamp((u - 2.05) / 1.75, 0, 1) * 22;

    const pts = [];
    for (let i = 0; i < 22; i++) {
      const r = Math.floor(i / cols);
      const c = i % cols;
      const sx = -375 + c * 150 + (r % 2 === 1 ? 18 : -12);
      const sy = -185 + r * 124;
      pts.push([sx, sy]);
    }

    for (let i = 0; i < 21; i++) {
      if (litCount > i + 0.5) {
        constellationPath += `<line x1="${pts[i][0]}" y1="${pts[i][1]}" x2="${pts[i + 1][0]}" y2="${pts[i + 1][1]}"
          stroke="#e09f3e" stroke-width="2.4" stroke-dasharray="6 5" opacity="0.72" />`;
      }
    }

    for (let i = 0; i < 22; i++) {
      const [sx, sy] = pts[i];
      const glow = clamp(1 - Math.abs(litCount - (i + 0.6)) * 1.4, 0, 1);
      const reached = litCount >= i + 0.15;
      const sc = reached ? 1.08 + glow * 0.22 : 0.92;
      const rot = ((i * 37) % 26) - 13;
      stampsGrid += `
        <g transform="translate(${sx},${sy}) rotate(${rot})" opacity="${reached ? '1' : '0.45'}">
          ${renderPostmark(i + 1, sc, glow)}
        </g>`;
    }

    return `
      <g>
        <rect width="1920" height="1080" fill="url(#pat-draft-paper)" />
        <rect x="44" y="44" width="1832" height="992" fill="none" stroke="#dfd5c0" stroke-width="2" />
        <line x1="140" y1="760" x2="1780" y2="760" stroke="#23201d" stroke-width="2.2" opacity="${f1(1 - zoomEnv * 0.7)}" />

        <!-- Returning Line-Art Pelican -->
        <g transform="translate(${f1(px)}, 760)" opacity="${f1(1 - zoomEnv * 0.82)}">
          ${renderStyledPelican(0, rideKin, { u, scale: 1.4, hasLetter: true, stamped: true })}
        </g>

        <!-- Push-In Close-up of the Living Envelope Covered in All 22 Postmarks! -->
        ${
          zoomEnv > 0.01
            ? `<g transform="translate(960, 540) scale(${f1(lerp(0.18, 1.0, easeOutCubic(zoomEnv)))})" opacity="${f1(zoomEnv)}">
                 <!-- Soft shadow -->
                 <rect x="-524" y="-324" width="1064" height="664" rx="18" fill="#cbbda2" opacity="0.45" />
                 <!-- Weathered Envelope with Star Punch Hole (W02), Cookie Bite Notch (W06), & Fox Paw (W15) -->
                 <path d="M-520,-330 H520 V-45 A38,38 0 0,0 520,35 V330 H-520 Z"
                       fill="#fffdf7" stroke="#23201d" stroke-width="4" />
                 <polygon points="-520,-330 0,-110 520,-330" fill="#f5ecda" stroke="#23201d" stroke-width="3" opacity="0.65" />
                 <!-- Star ticket punch hole -->
                 <polygon points="-465,-275 -457,-255 -436,-255 -452,-242 -446,-222 -465,-234 -484,-222 -478,-242 -494,-255 -473,-255"
                          fill="#e7dec9" stroke="#23201d" stroke-width="2" />
                 <!-- Journey Constellation & 22 Authentic Postmarks -->
                 ${constellationPath}
                 ${stampsGrid}
                 <!-- Folded Recipient Corner -->
                 <g transform="translate(330, 260)">
                   <polygon points="-140,-34 140,-34 115,34 -165,34" fill="#efe3ca" stroke="#23201d" stroke-width="2.6" />
                   <text x="-12" y="7" text-anchor="middle" font-size="22" fill="#6b6154" font-family="serif">收件人（折起）</text>
                 </g>
               </g>`
            : ''
        }
      </g>`;
  }

  // Phase 3..6: Bars 3..6 (u in [4.1 .. 12.0])
  // Group Portrait Convergence + Recipient Unfold ("收件人：你") + Letter Unfold ("一只鹈鹕，二十二种画法。") + 23 Bells!
  const enterGroup = smoothstep(7.8, 9.85, u);
  const bellTime = u >= 10.0;
  const bellPulse = bellTime ? Math.sin((u - 10.0) * 28) * Math.exp(-(u - 10.0) * 1.4) : 0;

  // 22 Styled Pelicans arranged in two lively semicircular tiers behind center courier pelican!
  let crowdPelicans = '';
  let fishArc = '';
  if (u >= 7.75) {
    for (let i = 0; i < 22; i++) {
      const styleId = i + 1;
      const tier = i < 11 ? 0 : 1; // back row (11) & mid row (11)
      const idxInTier = i % 11;
      const norm = (idxInTier - 5) / 5; // -1 .. 1
      const targetX = 960 + norm * (tier === 0 ? 740 : 820) + (tier === 0 ? 28 : -28);
      const targetY = tier === 0 ? 590 + Math.abs(norm) * 55 : 755 + Math.abs(norm) * 45;

      // Ride in from left, right, or top diagonals!
      const fromLeft = norm < 0;
      const startX = fromLeft ? -260 - (5 - idxInTier) * 80 : 2180 + (idxInTier - 5) * 80;
      const startY = targetY + (tier === 0 ? -120 : 60);

      const delay = (i % 7) * 0.06;
      const localT = easeOutCubic(clamp((u - 7.85 - delay) / 1.85, 0, 1));
      const cx = lerp(startX, targetX, localT);
      const cy = lerp(startY, targetY, localT);
      const facing = fromLeft ? 1 : -1;
      // World 14 naturally rides right-to-left or left-to-right based on flip; adjust scale neatly
      const sc = styleId === 5 ? 0.56 : styleId === 6 ? 0.88 : tier === 0 ? 0.68 : 0.76;

      const miniKin = {
        wheelDeg: localT * 540 * facing,
        crankRad: localT * Math.PI * 4,
        speed: 1 - localT,
      };

      const bellShake = bellPulse * ((i % 2 === 0 ? 1 : -1) * 3.5);
      crowdPelicans += `
        <g transform="translate(${f1(cx)}, ${f1(cy + bellShake)}) scale(${f1(facing * sc)}, ${f1(sc)})">
          ${renderStyledPelican(styleId, miniKin, {
            u,
            hasLetter: false,
            armored: true,
            gliding: styleId === 3 && localT < 0.85,
          })}
        </g>`;

      // Proactive Expansion #1: 22 style-colored Origami Fish forming a celebratory arc overhead!
      const arcAngle = Math.PI + ((i + 0.5) / 22) * Math.PI;
      const fx = 960 + Math.cos(arcAngle) * 680;
      const fy = 430 + Math.sin(arcAngle) * 290;
      const fishAppear = smoothstep(8.7 + i * 0.04, 9.6 + i * 0.03, u);
      if (fishAppear > 0.01) {
        const col = WORLDS[i].accent;
        fishArc += `
          <g transform="translate(${f1(fx)}, ${f1(fy + bellShake * 0.8)}) scale(${f1(fishAppear)}) rotate(${f1((arcAngle + Math.PI / 2) * (180 / Math.PI))})">
            <polygon points="14,0 -10,-8 -6,0 -10,8" fill="${col}" stroke="#23201d" stroke-width="1.5" />
            <polygon points="-8,0 -17,-6 -17,6" fill="#23201d" />
          </g>`;
      }
    }
  }

  // Center Front-Facing Naive Line-Art Courier Pelican offering the letter to viewer!
  const unfoldRecipient = smoothstep(4.55, 5.35, u);
  const unfoldSheet = smoothstep(6.05, 6.95, u);
  const cardLift = lerp(0, -115, enterGroup);
  const cardScale = lerp(1.0, 0.84, enterGroup);

  // Sound wave rings when all 23 bicycle bells ring in unison at Bar 6 (u >= 10.0s)!
  let bellRingsSvg = '';
  if (bellTime) {
    for (let k = 0; k < 4; k++) {
      const bt = clamp((u - 10.0 - k * 0.18) / 1.4, 0, 1);
      if (bt > 0 && bt < 1) {
        const rad = 120 + bt * 760;
        bellRingsSvg += `<circle cx="960" cy="560" r="${f1(rad)}" fill="none" stroke="#e05a47" stroke-width="${f1(4 * (1 - bt))}" opacity="${f1((1 - bt) * 0.68)}" stroke-dasharray="18 12" />`;
      }
    }
  }

  // Proactive Expansion #3: Draughtsman's Pencil stamps the 23rd Curtain-Call Director Seal!
  const sealAppear = smoothstep(10.35, 10.75, u);
  const pencilExit = 1 - smoothstep(11.1, 11.7, u);

  return `
    <g>
      <rect width="1920" height="1080" fill="url(#pat-draft-paper)" />
      <rect x="44" y="44" width="1832" height="992" fill="none" stroke="#dfd5c0" stroke-width="2" />
      <ellipse cx="960" cy="845" rx="780" ry="54" fill="#ebe2cf" opacity="0.65" />

      ${bellRingsSvg}
      ${fishArc}
      ${crowdPelicans}

      <!-- Center Front-Facing Naive Line-Art Courier Pelican Stopped Facing Camera -->
      <g transform="translate(960, ${f1(850 + bellPulse * 4)})">
        <!-- Front wheel & handlebars in clean naive line-art -->
        <ellipse cx="0" cy="-54" rx="11" ry="52" fill="#fbf8f1" stroke="#23201d" stroke-width="3.6" />
        <line x1="-16" y1="-54" x2="-16" y2="-132" stroke="#23201d" stroke-width="3.4" />
        <line x1="16" y1="-54" x2="16" y2="-132" stroke="#23201d" stroke-width="3.4" />
        <path d="M-66,-152 L-34,-140 L34,-140 L66,-152" fill="none" stroke="#23201d" stroke-width="4" stroke-linecap="round" />
        <!-- Brass Bike Bell on Handlebar ringing! -->
        <g transform="translate(46, ${f1(-154 + bellPulse * 5)})">
          <ellipse cx="0" cy="0" rx="11" ry="8" fill="#f0c35b" stroke="#23201d" stroke-width="2.4" />
          ${
            bellTime
              ? `<path d="M-18,-10 Q-24,-18 -14,-24 M18,-10 Q24,-18 14,-24" fill="none" stroke="#d9534f" stroke-width="2.5" stroke-linecap="round" />`
              : ''
          }
        </g>
        <!-- Naive Front-Facing Oval Body, Slightly Crooked Beak & Wings Offering the Letter -->
        <ellipse cx="0" cy="-182" rx="48" ry="54" fill="#fbf8f1" stroke="#23201d" stroke-width="3.6" />
        <circle cx="0" cy="-256" r="26" fill="#fbf8f1" stroke="#23201d" stroke-width="3.6" />
        <circle cx="-10" cy="-262" r="3.2" fill="#23201d" />
        <circle cx="11" cy="-261" r="3.2" fill="#23201d" />
        <!-- Charming slightly asymmetrical front beak -->
        <path d="M-16,-250 L4,-244 L17,-250 C20,-222 4,-216 -3,-218 C-14,-220 -19,-232 -16,-250 Z"
              fill="#fbf8f1" stroke="#23201d" stroke-width="3.2" />
        <!-- Wings holding the letter forward -->
        <path d="M-46,-190 C-78,-172 -72,-142 -42,-142" fill="none" stroke="#23201d" stroke-width="3.6" stroke-linecap="round" />
        <path d="M46,-190 C78,-172 72,-142 42,-142" fill="none" stroke="#23201d" stroke-width="3.6" stroke-linecap="round" />
      </g>

      <!-- Offered Envelope & Unfolding Letter Sheet -->
      <g transform="translate(960, ${f1(435 + cardLift)}) scale(${f1(cardScale)})">
        <!-- Envelope Body behind Letter Sheet -->
        <g transform="translate(0, ${f1(unfoldSheet * 105)}) scale(${f1(lerp(1, 0.86, unfoldSheet))})">
          <rect x="-250" y="-150" width="500" height="300" rx="10" fill="#fffdf7" stroke="#23201d" stroke-width="3.5" />
          <polygon points="-250,-150 0,-28 250,-150" fill="#f3ead8" stroke="#23201d" stroke-width="2.8" />
          <!-- Mini row of colorful postmark badges -->
          ${[1, 2, 3, 6, 9, 13, 14, 17, 19, 20, 22]
            .map(
              (wid, idx) =>
                `<g transform="translate(${-205 + idx * 41}, -108) scale(0.46)">${renderPostmark(wid)}</g>`
            )
            .join('')}

          <!-- Unfolding Recipient Line: 「收件人：你」 -->
          <g transform="translate(0, 56)">
            <rect x="-190" y="-38" width="380" height="76" rx="6" fill="#fbf5e8" stroke="#23201d" stroke-width="2.4" />
            <text x="0" y="12" text-anchor="middle" font-size="38" font-weight="800" fill="#1e1b18"
                  font-family="'Noto Serif CJK SC', 'Songti SC', serif" opacity="${f1(unfoldRecipient)}">
              收件人：<tspan fill="#d94436">你</tspan>
            </text>
            ${
              unfoldRecipient < 0.99
                ? `<polygon points="-190,-38 190,-38 175,${f1(lerp(38, -36, unfoldRecipient))} -175,${f1(lerp(38, -36, unfoldRecipient))}"
                            fill="#e7dac0" stroke="#23201d" stroke-width="2.4" />`
                : ''
            }
          </g>
        </g>

        <!-- Unfolded Letter Sheet: 「一只鹈鹕，二十二种画法。」 -->
        ${
          unfoldSheet > 0.02
            ? `<g transform="translate(0, ${f1(lerp(60, -45, easeOutBack(unfoldSheet, 1.1)))}) scale(1, ${f1(easeInOutCubic(unfoldSheet))})"
                  opacity="${f1(smoothstep(0.02, 0.25, unfoldSheet))}">
                 <rect x="-390" y="-128" width="780" height="236" rx="6" fill="#ffffff" stroke="#23201d" stroke-width="3.4" />
                 <rect x="-372" y="-110" width="744" height="200" fill="none" stroke="#e5dcc8" stroke-width="1.6" />
                 <text x="0" y="12" text-anchor="middle" font-size="46" font-weight="800" fill="#1c1917"
                       font-family="'Noto Serif CJK SC', 'Songti SC', serif" letter-spacing="4">
                   一只鹈鹕，二十二种画法。
                 </text>
               </g>`
            : ''
        }
      </g>

      <!-- Proactive Expansion #3: 23rd Director Curtain-Call Seal & Pencil in Bottom-Right -->
      ${
        sealAppear > 0.01
          ? `<g transform="translate(1748, 926) scale(${f1(lerp(1.4, 1.0, easeOutCubic(sealAppear)))})" opacity="${f1(sealAppear)}">
               ${renderDirectorSeal(1)}
             </g>`
          : ''
      }
      ${
        u >= 10.15 && pencilExit > 0.01
          ? renderDraughtsmanPencil(1766, lerp(820, 910, sealAppear), -28, smoothstep(10.15, 10.35, u) * pencilExit)
          : ''
      }
    </g>`;
}
