/**
 * Bespoke Pelican + Bicycle Drawers — Part A:
 * Naive Sketch (Intro / Outro) + Worlds 1 through 11
 *
 * Every pelican has its own distinct proportion, anatomy, linework, shading,
 * perspective, and bicycle structure. Wheel rotation `wheelRad` and crank
 * rotation `pedalRad` come strictly from zero-slip analytic kinematics.
 */

import { f, svgSpokes, clamp, starPoints } from '../core/math.js';
import { renderEvolvingLetter } from '../core/motifs.js';

/** Helper: compute crank + knee + foot joint positions for realistic pedaling */
export function pedalLeg(hipX, hipY, crankX, crankY, crankR, pedalRad, offset = 0) {
  const a = pedalRad + offset;
  const fx = crankX + Math.cos(a) * crankR;
  const fy = crankY + Math.sin(a) * crankR;
  // Simple 2-bone IK knee forward bias
  const mx = (hipX + fx) * 0.5 + 10;
  const my = (hipY + fy) * 0.5 - 10;
  return { fx, fy, kx: mx, ky: my };
}

/**
 * 0. Naive Sketch Pelican (Intro & Outro)
 * Two slightly hand-drawn circles for wheels, straight lines for frame, oval body,
 * slightly crooked beak, charming sketchbook innocence!
 * `drawProg` ∈ [0, 1] reveals strokes progressively during Intro.
 */
export function drawNaivePelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  drawProg = 1,
  showLetter = false,
  letterBounce = 0,
  facingFront = false,
  worldNum = 0,
} = {}) {
  const dp = clamp(drawProg);
  // Segmental reveal thresholds for stroke-by-stroke intro sketching
  const op = (t0, t1) => clamp((dp - t0) / (t1 - t0));
  const ink = '#23201E';

  if (facingFront) {
    // Outro front-facing stop pose: pelican holding letter toward camera!
    return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" fill="none">
      <!-- Front bicycle tire & fork seen head-on -->
      <ellipse cx="0" cy="48" rx="9" ry="44" fill="#FAF8F2" stroke-width="3.6"/>
      <line x1="0" y1="6" x2="0" y2="90" stroke-width="2" stroke-dasharray="6 6"/>
      <path d="M-14,2 L0,-24 L14,2" stroke-width="3.2"/>
      <!-- Handlebar -->
      <path d="M-46,-26 Q0,-34 46,-26" stroke-width="3.8"/>
      <circle cx="28" cy="-31" r="6" fill="#F2C85B" stroke-width="2.4"/>
      <!-- Front wire basket -->
      <path d="M-28,-22 L28,-22 L22,12 L-22,12 Z" fill="#F6F1E5" stroke-width="2.6"/>
      <line x1="-10" y1="-22" x2="-8" y2="12" stroke-width="1.5"/>
      <line x1="10" y1="-22" x2="8" y2="12" stroke-width="1.5"/>
      <!-- Pelican body & wings behind handlebars -->
      <ellipse cx="0" cy="-58" rx="34" ry="40" fill="#FFFDF8" stroke-width="3.2"/>
      <!-- Neck & slightly crooked head/beak -->
      <ellipse cx="2" cy="-112" rx="22" ry="20" fill="#FFFDF8" stroke-width="3.2"/>
      <path d="M-12,-104 Q2,-94 18,-102 L8,-64 Q0,-56 -10,-66 Z" fill="#F5BC58" stroke-width="2.8"/>
      <path d="M-12,-104 L18,-102 L4,-88 Z" fill="#F7D07A" stroke-width="2.2"/>
      <!-- Expressive simple eyes -->
      <circle cx="-8" cy="-116" r="3.4" fill="${ink}" stroke="none"/>
      <circle cx="11" cy="-115" r="3.4" fill="${ink}" stroke="none"/>
      <path d="M-4,-132 Q2,-142 8,-132" stroke-width="2.4"/>
      <!-- Wings holding handlebars / reaching out -->
      <path d="M-32,-64 Q-52,-44 -42,-24" stroke-width="3.2"/>
      <path d="M32,-64 Q52,-44 42,-24" stroke-width="3.2"/>
    </g>`;
  }

  const rearL = pedalLeg(-24, -44, -10, 4, 16, pedalRad, Math.PI);
  const frontL = pedalLeg(-20, -44, -10, 4, 16, pedalRad, 0);
  const bob = Math.sin(pedalRad * 2) * 2.5;

  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round" fill="none">
    <!-- Wheels (2 slightly hand-wobbly circles) -->
    <g opacity="${f(op(0.0, 0.28))}">
      <ellipse cx="-66" cy="4" rx="40" ry="39" stroke-width="3.5" transform="rotate(-3 -66 4)"/>
      ${svgSpokes(-66, 4, 38, wheelRad, 8, ink, 1.5, 0.55)}
      <circle cx="-66" cy="4" r="4" fill="${ink}" stroke="none"/>
      <ellipse cx="66" cy="4" rx="40" ry="39.5" stroke-width="3.5" transform="rotate(2 66 4)"/>
      ${svgSpokes(66, 4, 38, wheelRad, 8, ink, 1.5, 0.55)}
      <circle cx="66" cy="4" r="4" fill="${ink}" stroke="none"/>
    </g>
    <!-- Straight-line bicycle frame -->
    <g opacity="${f(op(0.22, 0.52))}">
      <line x1="-66" y1="4" x2="-10" y2="4" stroke-width="3.2"/>
      <line x1="-66" y1="4" x2="-26" y2="-40" stroke-width="3.2"/>
      <line x1="-10" y1="4" x2="-26" y2="-40" stroke-width="3.2"/>
      <line x1="-26" y1="-40" x2="44" y2="-42" stroke-width="3.2"/>
      <line x1="-10" y1="4" x2="44" y2="-42" stroke-width="3.2"/>
      <line x1="66" y1="4" x2="42" y2="-56" stroke-width="3.4"/>
      <!-- Handlebar + saddle + bell -->
      <path d="M32,-56 L54,-56 Q62,-56 58,-48" stroke-width="3.2"/>
      <line x1="-38" y1="-44" x2="-14" y2="-44" stroke-width="4.2"/>
      <circle cx="46" cy="-62" r="5" fill="#F2C85B" stroke-width="2"/>
      <!-- Front basket -->
      <g transform="translate(0,${f(letterBounce)})">
        <path d="M52,-44 L94,-44 L86,-12 L56,-12 Z" fill="#FAF6EC" stroke-width="2.5"/>
        <line x1="65" y1="-44" x2="64" y2="-12" stroke-width="1.4"/>
        <line x1="78" y1="-44" x2="75" y2="-12" stroke-width="1.4"/>
        ${
          showLetter
            ? renderEvolvingLetter({
                x: 73,
                y: -48,
                scale: 0.44,
                rot: 8,
                worldNum,
                stroke: ink,
                strokeWidth: 3.2,
              })
            : ''
        }
      </g>
    </g>
    <!-- Back leg -->
    <g opacity="${f(op(0.5, 0.78))}">
      <polyline points="-22,-44 ${f(rearL.kx)},${f(rearL.ky)} ${f(rearL.fx)},${f(rearL.fy)}" stroke="#D68E3B" stroke-width="3"/>
      <line x1="-10" y1="4" x2="${f(rearL.fx)}" y2="${f(rearL.fy)}" stroke-width="2.4"/>
    </g>
    <!-- Pelican naive oval body, crooked beak & wing -->
    <g transform="translate(0,${f(bob)})" opacity="${f(op(0.48, 0.92))}">
      <!-- Oval body + tail feathers -->
      <path d="M-56,-56 L-76,-64 L-68,-48 Z" fill="#FFFDF8" stroke-width="2.6"/>
      <ellipse cx="-20" cy="-64" rx="38" ry="25" fill="#FFFDF8" stroke-width="3.2" transform="rotate(-10 -20 -64)"/>
      <!-- Neck & head -->
      <path d="M4,-76 Q14,-104 12,-124" stroke-width="14" stroke="#FFFDF8"/>
      <path d="M-2,-78 Q8,-102 6,-122 M12,-72 Q22,-100 18,-122" stroke-width="3"/>
      <ellipse cx="14" cy="-126" rx="18" ry="15" fill="#FFFDF8" stroke-width="3"/>
      <!-- Tuft -->
      <path d="M6,-139 Q2,-150 12,-142 Q16,-152 20,-139" stroke-width="2.4"/>
      <!-- Slightly crooked big pelican beak & pouch -->
      <g transform="rotate(6 28 -126)" opacity="${f(op(0.68, 1.0))}">
        <path d="M26,-133 L82,-123 Q86,-121 79,-118 L28,-120 Z" fill="#F5BC58" stroke-width="2.8"/>
        <path d="M27,-120 L78,-118 Q62,-90 26,-106 Z" fill="#F9D584" stroke-width="2.8"/>
      </g>
      <circle cx="19" cy="-129" r="3" fill="${ink}" stroke="none"/>
      <!-- Wing gripping handlebar -->
      <path d="M-12,-66 Q18,-72 44,-56" fill="#FAF6EC" stroke-width="3"/>
    </g>
    <!-- Front leg & pedal -->
    <g opacity="${f(op(0.55, 0.85))}">
      <polyline points="-18,-44 ${f(frontL.kx)},${f(frontL.ky)} ${f(frontL.fx)},${f(frontL.fy)}" stroke="#E69B3A" stroke-width="3.4"/>
      <line x1="-10" y1="4" x2="${f(frontL.fx)}" y2="${f(frontL.fy)}" stroke-width="2.6"/>
      <line x1="${f(frontL.fx - 7)}" y1="${f(frontL.fy)}" x2="${f(frontL.fx + 7)}" y2="${f(frontL.fy)}" stroke-width="3.6"/>
    </g>
  </g>`;
}

/**
 * W01: 红黑拼贴风 (Red-Black Collage)
 * Razor-sharp black cutout silhouette with stark crimson highlights, stepped poster poses!
 */
export function drawW01CollagePelican({
  x = 0,
  y = 0,
  scale = 1,
  wheelRad = 0,
  poseIdx = 0,
  showLetter = true,
} = {}) {
  const tilt = [-6, 3, -10][poseIdx % 3];
  const lift = [0, -14, -5][poseIdx % 3];
  return `<g transform="translate(${f(x)},${f(y + lift)}) rotate(${tilt}) scale(${f(scale)})">
    <!-- Jagged white paper cutout offset edge -->
    <g transform="translate(-5,-4)" opacity="0.9">
      <polygon points="-95,46 -110,-10 -66,-98 20,-152 108,-126 116,-30 96,46" fill="#F5F2EB"/>
    </g>
    <!-- Sharp solid black/red cutout wheels -->
    <circle cx="-68" cy="6" r="40" fill="#0D0D0F" stroke="#F5F2EB" stroke-width="4"/>
    <circle cx="-68" cy="6" r="24" fill="none" stroke="#D91E2A" stroke-width="5" stroke-dasharray="14 10" transform="rotate(${f((wheelRad * 180) / Math.PI)} -68 6)"/>
    <circle cx="68" cy="6" r="40" fill="#0D0D0F" stroke="#F5F2EB" stroke-width="4"/>
    <circle cx="68" cy="6" r="24" fill="none" stroke="#D91E2A" stroke-width="5" stroke-dasharray="14 10" transform="rotate(${f((wheelRad * 180) / Math.PI)} 68 6)"/>
    <!-- Angular poster bike frame -->
    <polygon points="-70,6 -12,10 52,-44 44,-54 -34,-48" fill="none" stroke="#D91E2A" stroke-width="8" stroke-linejoin="miter"/>
    <polygon points="-70,6 -12,10 52,-44 44,-54 -34,-48" fill="none" stroke="#0D0D0F" stroke-width="4" stroke-linejoin="miter"/>
    <line x1="68" y1="6" x2="40" y2="-68" stroke="#0D0D0F" stroke-width="8"/>
    <line x1="68" y1="6" x2="40" y2="-68" stroke="#D91E2A" stroke-width="3"/>
    <!-- Razor silhouette pelican body -->
    <polygon points="-86,-72 -44,-92 14,-82 28,-132 108,-120 82,-96 22,-98 28,-56 -44,-36 -66,-56" fill="#0D0D0F"/>
    <!-- Crimson angular highlights -->
    <polygon points="-50,-84 4,-76 -12,-54 -56,-60" fill="#D91E2A"/>
    <polygon points="32,-126 102,-118 76,-106 34,-114" fill="#D91E2A"/>
    <polygon points="10,-128 24,-146 32,-126" fill="#F5F2EB"/>
    <!-- Sharp white cutout eye -->
    <polygon points="16,-128 28,-125 18,-118" fill="#F5F2EB"/>
    <circle cx="22" cy="-124" r="2.6" fill="#0D0D0F"/>
    <!-- Dramatic billowing scarf -->
    <polygon points="-14,-88 -96,-116 -82,-94 -116,-84 -24,-70" fill="#D91E2A"/>
    ${
      showLetter
        ? `<g transform="translate(76,-52) rotate(12)">
             <rect x="-26" y="-18" width="52" height="36" fill="#F5F2EB" stroke="#0D0D0F" stroke-width="3.5"/>
             <polyline points="-26,-18 0,4 26,-18" fill="none" stroke="#D91E2A" stroke-width="3"/>
           </g>`
        : ''
    }
  </g>`;
}

/**
 * W02: 星际列车风 (Interstellar Railway)
 * Deep cosmic navy silhouette traced in delicate luminous gold filigree; wheels shed stardust!
 */
export function drawW02RailwayPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  showLetter = true,
  worldNum = 2,
} = {}) {
  const legF = pedalLeg(-20, -44, -8, 6, 16, pedalRad, 0);
  const legB = pedalLeg(-24, -44, -8, 6, 16, pedalRad, Math.PI);
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    <!-- Celestial Wheels with golden astrolabe rims -->
    <circle cx="-64" cy="6" r="38" fill="#0A1026" fill-opacity="0.72" stroke="#F4C96B" stroke-width="2.4"/>
    <circle cx="-64" cy="6" r="30" fill="none" stroke="#90D5FF" stroke-width="1" stroke-dasharray="6 4" transform="rotate(${f((wheelRad * 180) / Math.PI)} -64 6)"/>
    ${svgSpokes(-64, 6, 36, wheelRad, 6, '#F4C96B', 1.3, 0.85)}
    <circle cx="64" cy="6" r="38" fill="#0A1026" fill-opacity="0.72" stroke="#F4C96B" stroke-width="2.4"/>
    <circle cx="64" cy="6" r="30" fill="none" stroke="#90D5FF" stroke-width="1" stroke-dasharray="6 4" transform="rotate(${f((wheelRad * 180) / Math.PI)} 64 6)"/>
    ${svgSpokes(64, 6, 36, wheelRad, 6, '#F4C96B', 1.3, 0.85)}
    <!-- Filigree Frame -->
    <path d="M-64,6 L-8,6 L42,-44 L-26,-44 Z M64,6 L38,-56 L58,-58" fill="none" stroke="#F4C96B" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Legs -->
    <polyline points="-22,-44 ${f(legB.kx)},${f(legB.ky)} ${f(legB.fx)},${f(legB.fy)}" fill="none" stroke="#B69448" stroke-width="2.2"/>
    <polyline points="-18,-44 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#F4C96B" stroke-width="2.8"/>
    <!-- Graceful dark-indigo pelican with luminous gold filigree outline -->
    <path d="M-66,-58 C-48,-88 0,-90 12,-76 C22,-98 20,-122 14,-134 C24,-144 38,-136 42,-126 L94,-116 C82,-98 42,-92 26,-106 C24,-78 16,-48 -18,-44 C-46,-40 -62,-48 -66,-58 Z"
      fill="#0D1636" stroke="#F4C96B" stroke-width="2.6" stroke-linejoin="round"/>
    <!-- Constellation dots inside body -->
    <circle cx="-32" cy="-64" r="2.4" fill="#FFF2B2"/>
    <circle cx="-8" cy="-58" r="2" fill="#90D5FF"/>
    <circle cx="10" cy="-70" r="2.2" fill="#FFF2B2"/>
    <polyline points="-32,-64 -8,-58 10,-70" fill="none" stroke="#F4C96B" stroke-width="0.9" opacity="0.7"/>
    <!-- Glowing golden star eye -->
    <polygon points="${starPoints(26, -126, 6, 2.5, 4)}" fill="#FFF6C4"/>
    <!-- Wing reaching handlebar -->
    <path d="M-10,-68 Q22,-76 48,-56" fill="none" stroke="#F4C96B" stroke-width="2.4"/>
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 68,
            y: -48,
            scale: 0.42,
            rot: 10,
            worldNum,
            fill: '#13204A',
            stroke: '#F4C96B',
            stampTint: '#90D5FF',
          })
        : ''
    }
  </g>`;
}

/**
 * W03: 奇幻冒险金饰风 (Fantasy Adventure)
 * Bright cel-shaded adventurer pelican with fluttering crimson short cape, brass handlebar lantern,
 * and optional unfurled golden hang-glider wing!
 */
export function drawW03FantasyPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  glider = 0,
  windPhase = 0,
  showLetter = true,
  worldNum = 3,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  const capeWave = Math.sin(windPhase * 6) * 8;
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    ${
      glider > 0.05
        ? `<g transform="translate(-8,-132) scale(${f(glider)})">
             <!-- Ornate Golden Adventurer Hang-Glider -->
             <path d="M0,-24 L-128,16 Q-64,-2 0,10 Q64,-2 128,16 Z" fill="#FFF6DC" stroke="#B88224" stroke-width="4" stroke-linejoin="round"/>
             <path d="M0,-24 L-96,12 M0,-24 L-44,8 M0,-24 L44,8 M0,-24 L96,12" stroke="#E5B952" stroke-width="2.6"/>
             <path d="M-128,16 Q0,-10 128,16" fill="none" stroke="#D63B3B" stroke-width="4"/>
             <line x1="-26" y1="8" x2="-6" y2="56" stroke="#7A5328" stroke-width="3"/>
             <line x1="26" y1="8" x2="18" y2="56" stroke="#7A5328" stroke-width="3"/>
           </g>`
        : ''
    }
    <!-- Wooden/Brass Fantasy Bicycle -->
    <circle cx="-62" cy="6" r="36" fill="none" stroke="#5E3A1E" stroke-width="6"/>
    <circle cx="-62" cy="6" r="32" fill="none" stroke="#E5B952" stroke-width="2"/>
    ${svgSpokes(-62, 6, 32, wheelRad, 8, '#D4A847', 1.8, 0.9)}
    <circle cx="62" cy="6" r="36" fill="none" stroke="#5E3A1E" stroke-width="6"/>
    <circle cx="62" cy="6" r="32" fill="none" stroke="#E5B952" stroke-width="2"/>
    ${svgSpokes(62, 6, 32, wheelRad, 8, '#D4A847', 1.8, 0.9)}
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 Z M62,6 L38,-56 L58,-54" fill="none" stroke="#2D5E8E" stroke-width="5.5" stroke-linejoin="round"/>
    <!-- Dangling Brass Lantern on Handlebar -->
    <g transform="translate(64,-44) rotate(${f(capeWave * 0.7)})">
      <line x1="0" y1="-10" x2="0" y2="4" stroke="#8F5E10" stroke-width="2.2"/>
      <polygon points="-9,4 9,4 12,24 -12,24" fill="#FFE680" stroke="#8F5E10" stroke-width="2.4" filter="url(#f-glow)"/>
      <rect x="-10" y="2" width="20" height="4" fill="#8F5E10"/>
      <rect x="-12" y="23" width="24" height="4" fill="#8F5E10"/>
    </g>
    <!-- Fluttering Crimson Adventurer Short Cape -->
    <path d="M-8,-78 Q-58,${f(-92 + capeWave)} -102,${f(-72 - capeWave * 0.6)} Q-74,-48 -32,-52 Z"
      fill="#C9332B" stroke="#4D1916" stroke-width="2.8" stroke-linejoin="round"/>
    <path d="M-12,-76 Q-50,${f(-82 + capeWave * 0.6)} -86,${f(-70 - capeWave * 0.4)}" fill="none" stroke="#F4D37C" stroke-width="2.2"/>
    <!-- Crisp Cel-Shaded Pelican -->
    <ellipse cx="-16" cy="-60" rx="34" ry="23" fill="#FFFFFF" stroke="#2B3648" stroke-width="3"/>
    <path d="M-14,-44 L${f(legF.kx)},${f(legF.ky)} L${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#E59536" stroke-width="4" stroke-linecap="round"/>
    <path d="M6,-72 Q16,-98 14,-118" fill="none" stroke="#FFFFFF" stroke-width="15" stroke-linecap="round"/>
    <path d="M0,-74 Q10,-98 8,-118 M13,-68 Q23,-96 20,-118" fill="none" stroke="#2B3648" stroke-width="2.8"/>
    <circle cx="18" cy="-122" r="17" fill="#FFFFFF" stroke="#2B3648" stroke-width="3"/>
    <path d="M30,-128 L82,-119 L30,-115 Z" fill="#F2AA38" stroke="#2B3648" stroke-width="2.6"/>
    <path d="M30,-115 L78,-118 Q62,-92 28,-106 Z" fill="#FFD470" stroke="#2B3648" stroke-width="2.6"/>
    <!-- Bright heroic eye + gold clasp -->
    <circle cx="22" cy="-125" r="3.8" fill="#1C3A5E"/>
    <circle cx="23.2" cy="-126.2" r="1.4" fill="#FFFFFF"/>
    <circle cx="2" cy="-76" r="5" fill="#E5B952" stroke="#5E3A1E" stroke-width="1.8"/>
    <path d="M-4,-62 Q22,-70 46,-54" fill="#F2F7FC" stroke="#2B3648" stroke-width="2.8"/>
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 42,
            y: -74,
            scale: 0.4,
            rot: -14,
            worldNum,
            fill: '#FFF7E0',
            stroke: '#7A5328',
            stampTint: '#C9332B',
          })
        : ''
    }
  </g>`;
}

/**
 * W04: 清爽蓝白校园风 (Bright Campus)
 * Front-3/4 head-on perspective riding TOWARD the camera, clean sky-blue linework,
 * floating pale-blue halo above head!
 */
export function drawW04CampusPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  showLetter = true,
  worldNum = 4,
} = {}) {
  const sway = Math.sin(pedalRad) * 4;
  const pedalL = Math.sin(pedalRad) * 12;
  const pedalR = -pedalL;
  const spokeShift = (wheelRad * 20) % 24;
  return `<g transform="translate(${f(x)},${f(y)}) rotate(${f(sway * 0.4)}) scale(${f(scale)})">
    <!-- Floating Pale-Blue Academy Halo -->
    <g transform="translate(0,${f(-166 + Math.sin(pedalRad * 2) * 3)})">
      <ellipse cx="0" cy="0" rx="34" ry="9" fill="none" stroke="#7AD3FF" stroke-width="4.5" filter="url(#f-glow)"/>
      <ellipse cx="0" cy="0" rx="34" ry="9" fill="none" stroke="#FFFFFF" stroke-width="1.8"/>
      <line x1="-42" y1="0" x2="-34" y2="0" stroke="#2AA8FF" stroke-width="2.5"/>
      <line x1="34" y1="0" x2="42" y2="0" stroke="#2AA8FF" stroke-width="2.5"/>
    </g>
    <!-- Front-view crisp blue-white bicycle -->
    <ellipse cx="0" cy="44" rx="11" ry="44" fill="#FFFFFF" stroke="#1E7AC7" stroke-width="4"/>
    <line x1="0" y1="${f(6 + spokeShift * 0.4)}" x2="0" y2="${f(80 - spokeShift * 0.2)}" stroke="#8FD4FF" stroke-width="2.5" stroke-dasharray="7 7"/>
    <!-- Pedals bobbing vertically in front view -->
    <line x1="-28" y1="${f(26 + pedalL)}" x2="-10" y2="${f(26 + pedalL)}" stroke="#1E7AC7" stroke-width="4" stroke-linecap="round"/>
    <line x1="10" y1="${f(26 + pedalR)}" x2="28" y2="${f(26 + pedalR)}" stroke="#1E7AC7" stroke-width="4" stroke-linecap="round"/>
    <!-- Fork & clean white handlebars -->
    <path d="M-16,12 L0,-24 L16,12" fill="none" stroke="#2AA8FF" stroke-width="4.5" stroke-linejoin="round"/>
    <path d="M-54,-28 Q0,-36 54,-28" fill="none" stroke="#173859" stroke-width="5" stroke-linecap="round"/>
    <!-- Translucent basket with letter -->
    <path d="M-32,-22 L32,-22 L25,14 L-25,14 Z" fill="rgba(255,255,255,0.9)" stroke="#2AA8FF" stroke-width="2.8"/>
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 0,
            y: -26,
            scale: 0.46,
            rot: -5,
            worldNum,
            fill: '#FFFFFF',
            stroke: '#1E7AC7',
            stampTint: '#2AA8FF',
          })
        : ''
    }
    <!-- Pelican body & blue school neckerchief -->
    <ellipse cx="0" cy="-64" rx="36" ry="38" fill="#FFFFFF" stroke="#1E7AC7" stroke-width="3.2"/>
    <polygon points="-16,-92 16,-92 0,-66" fill="#2AA8FF"/>
    <polygon points="-12,-92 12,-92 0,-74" fill="#FFFFFF" opacity="0.4"/>
    <!-- Wings on grips -->
    <path d="M-34,-66 Q-58,-48 -50,-26" fill="none" stroke="#1E7AC7" stroke-width="3.6" stroke-linecap="round"/>
    <path d="M34,-66 Q58,-48 50,-26" fill="none" stroke="#1E7AC7" stroke-width="3.6" stroke-linecap="round"/>
    <!-- Soft anime-clean head & forward beak -->
    <circle cx="0" cy="-116" r="24" fill="#FFFFFF" stroke="#1E7AC7" stroke-width="3.2"/>
    <path d="M-14,-108 Q0,-100 14,-108 L8,-66 Q0,-56 -8,-66 Z" fill="#FFBE5C" stroke="#1E7AC7" stroke-width="2.6"/>
    <path d="M-12,-108 L12,-108 L0,-92 Z" fill="#FFD98E" stroke="#1E7AC7" stroke-width="2"/>
    <!-- Bright expressive campus eyes -->
    <ellipse cx="-10" cy="-120" rx="4.2" ry="5.5" fill="#173859"/>
    <circle cx="-8.5" cy="-122" r="1.8" fill="#FFFFFF"/>
    <ellipse cx="10" cy="-120" rx="4.2" ry="5.5" fill="#173859"/>
    <circle cx="11.5" cy="-122" r="1.8" fill="#FFFFFF"/>
  </g>`;
}

/**
 * W05: Galgame 美术风 (Galgame Art)
 * Half-body anime visual-novel tachie (立绘) with delicate feather sheen & expression switching!
 */
export function drawW05GalgamePelican({
  x = 0,
  y = 0,
  scale = 1,
  bob = 0,
  expression = 'calm', // 'calm' | 'sweat' | 'cool'
  showLetter = true,
  worldNum = 5,
} = {}) {
  return `<g transform="translate(${f(x)},${f(y + bob)}) scale(${f(scale)})">
    <!-- Delicate pastel backlight halo behind tachie -->
    <ellipse cx="0" cy="-110" rx="145" ry="180" fill="#FFFFFF" opacity="0.22" filter="url(#f-bokeh)"/>
    <!-- Half-body noble blazer + bicycle handlebar hint at bottom -->
    <path d="M-112,120 C-108,20 -86,-28 -44,-46 L44,-46 C86,-28 108,20 112,120 Z"
      fill="#384D7A" stroke="#2B2436" stroke-width="3.2"/>
    <!-- Crisp white shirt collar & crimson school tie -->
    <polygon points="-32,-48 32,-48 0,24" fill="#FFFFFF" stroke="#2B2436" stroke-width="2.4"/>
    <polygon points="-8,-30 8,-30 14,32 0,48 -14,32" fill="#E85A7F" stroke="#2B2436" stroke-width="2"/>
    <!-- Layered luminous feather neck & shoulders -->
    <path d="M-36,-44 C-42,-92 -34,-138 -20,-168 C4,-182 32,-176 42,-154 C48,-118 42,-78 36,-44 Z"
      fill="#FFFDF9" stroke="#4D3D4E" stroke-width="3"/>
    <!-- Anime hair-like gleaming feather highlights -->
    <path d="M-24,-166 Q0,-198 28,-168 Q12,-178 4,-164 Q-8,-182 -24,-166 Z" fill="#FFFDF9" stroke="#4D3D4E" stroke-width="2.4"/>
    <path d="M-14,-154 Q8,-162 24,-152" fill="none" stroke="#FFD6E5" stroke-width="5" stroke-linecap="round" opacity="0.8"/>
    <!-- Long graceful anime beak tilted slightly 3/4 right -->
    <path d="M24,-144 L132,-120 Q138,-116 126,-112 L24,-118 Z" fill="#FFB95E" stroke="#4D3D4E" stroke-width="2.8"/>
    <path d="M26,-118 L124,-112 Q94,-72 24,-96 Z" fill="#FFDCA0" stroke="#4D3D4E" stroke-width="2.8"/>
    <path d="M40,-136 L114,-120" stroke="#FFF4D6" stroke-width="3" stroke-linecap="round" opacity="0.85"/>
    <!-- Large sparkling Galgame anime eye -->
    <g transform="translate(8,-144)">
      <ellipse cx="0" cy="0" rx="12" ry="15" fill="#2A3E6B"/>
      <ellipse cx="0" cy="3" rx="9" ry="9" fill="#5DA8E8"/>
      <circle cx="0" cy="0" r="5" fill="#182240"/>
      <circle cx="-4" cy="-5" r="4" fill="#FFFFFF"/>
      <circle cx="4" cy="5" r="2.2" fill="#FFFFFF"/>
      <path d="M-14,-12 Q0,-20 14,-11" fill="none" stroke="#2B2436" stroke-width="3.6" stroke-linecap="round"/>
      ${expression === 'cool' ? `<path d="M-15,-17 L15,-13" stroke="#2B2436" stroke-width="3" stroke-linecap="round"/>` : ''}
    </g>
    ${
      expression === 'sweat'
        ? `<path d="M-28,-162 Q-38,-144 -28,-138 Q-18,-144 -28,-162 Z" fill="#8AD8FF" stroke="#3E82B8" stroke-width="2"/>`
        : ''
    }
    <!-- Blush strokes -->
    <ellipse cx="-8" cy="-124" rx="11" ry="5" fill="#FF9EB8" opacity="0.45"/>
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 82,
            y: 44,
            scale: 0.78,
            rot: -8,
            worldNum,
            fill: '#FFFDF8',
            stroke: '#7A465C',
            stampTint: '#FF85A6',
          })
        : ''
    }
  </g>`;
}

/**
 * W06: 萌系 Q 版 (Chibi)
 * Super-deformed 2-head-tall big-head tiny-bike pelican whose stubby legs can't reach pedals,
 * so it wiggles side-to-side on the saddle!
 */
export function drawW06ChibiPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  sweat = false,
  showLetter = true,
  worldNum = 6,
  hasChibiBite = false,
} = {}) {
  const wiggle = Math.sin(pedalRad * 2) * 13;
  const hop = Math.abs(Math.sin(pedalRad * 2)) * -7;
  return `<g transform="translate(${f(x)},${f(y + hop)}) scale(${f(scale)})">
    <!-- Tiny cute round candy bicycle -->
    <circle cx="-32" cy="14" r="22" fill="#FFFDF4" stroke="#4D3546" stroke-width="4.5"/>
    ${svgSpokes(-32, 14, 18, wheelRad, 6, '#FF9EBB', 2.4, 0.95)}
    <circle cx="32" cy="14" r="22" fill="#FFFDF4" stroke="#4D3546" stroke-width="4.5"/>
    ${svgSpokes(32, 14, 18, wheelRad, 6, '#FF9EBB', 2.4, 0.95)}
    <path d="M-32,14 L0,14 L22,-14 L-12,-14 Z M32,14 L20,-22 L34,-22" fill="none" stroke="#7AD8B2" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>
    <!-- Wiggling 2-head-tall Chibi Pelican -->
    <g transform="translate(0,-16) rotate(${f(wiggle)})">
      <!-- Stubby dangling feet trying to reach pedals -->
      <ellipse cx="-10" cy="14" rx="8" ry="5" fill="#FFAB5E" stroke="#4D3546" stroke-width="3" transform="rotate(${f(wiggle * 1.5)} -10 14)"/>
      <ellipse cx="10" cy="14" rx="8" ry="5" fill="#FFAB5E" stroke="#4D3546" stroke-width="3" transform="rotate(${f(-wiggle * 1.5)} 10 14)"/>
      <!-- Plump marshmallow body -->
      <ellipse cx="-4" cy="-14" rx="28" ry="24" fill="#FFFFFF" stroke="#4D3546" stroke-width="4"/>
      <!-- HUGE Chibi Head! -->
      <circle cx="4" cy="-64" r="44" fill="#FFFFFF" stroke="#4D3546" stroke-width="4.2"/>
      <!-- Little fluffy head tuft -->
      <path d="M-2,-108 Q4,-124 14,-108" fill="#FFFFFF" stroke="#4D3546" stroke-width="3.6"/>
      <!-- Chunky adorable beak -->
      <path d="M36,-70 Q76,-64 74,-52 Q56,-34 32,-48 Z" fill="#FFCA64" stroke="#4D3546" stroke-width="3.8"/>
      <line x1="36" y1="-58" x2="72" y2="-54" stroke="#4D3546" stroke-width="3"/>
      <!-- Sparkling giant round eyes & rosy cheeks -->
      <circle cx="22" cy="-70" r="8.5" fill="#4D3546"/>
      <circle cx="25" cy="-73" r="3.4" fill="#FFFFFF"/>
      <circle cx="19" cy="-67" r="1.8" fill="#FFFFFF"/>
      <ellipse cx="10" cy="-56" rx="9" ry="5.5" fill="#FF9EBB" opacity="0.72"/>
      <!-- Tiny stubby wing -->
      <ellipse cx="16" cy="-16" rx="14" ry="9" fill="#FFF2F6" stroke="#4D3546" stroke-width="3.2" transform="rotate(-16 16 -16)"/>
      ${
        sweat
          ? `<path d="M-26,-92 Q-38,-72 -26,-64 Q-14,-72 -26,-92 Z" fill="#82D8FF" stroke="#4D3546" stroke-width="2.8"/>`
          : ''
      }
    </g>
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 42,
            y: -26,
            scale: 0.42,
            rot: 10,
            worldNum,
            hasChibiBite,
            fill: '#FFF6D8',
            stroke: '#4D3546',
            stampTint: '#FF9EBB',
          })
        : ''
    }
  </g>`;
}

/**
 * W07: 偶像音游风 (Idol Rhythm Game)
 * Stage-costumed idol pelican riding on a perspective rhythm highway, pulsing on every beat!
 */
export function drawW07IdolPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  beatPulse = 0,
  showLetter = true,
  worldNum = 7,
} = {}) {
  const bounce = -beatPulse * 14;
  const tilt = Math.sin(pedalRad) * 5;
  return `<g transform="translate(${f(x)},${f(y + bounce)}) rotate(${f(tilt)}) scale(${f(scale)})">
    <!-- Glowing stage bike silhouette (rear/front depth perspective) -->
    <ellipse cx="0" cy="48" rx="14" ry="44" fill="#1E0C3A" stroke="#00F0FF" stroke-width="4.5" filter="url(#f-glow)"/>
    <line x1="0" y1="8" x2="0" y2="86" stroke="#FF3EB5" stroke-width="3" stroke-dasharray="9 6" stroke-dashoffset="${f(wheelRad * 18)}"/>
    <path d="M-54,-24 Q0,-36 54,-24" fill="none" stroke="#FFE94D" stroke-width="5.5" stroke-linecap="round"/>
    <!-- Stage costume body: sequined magenta/cyan idol vest -->
    <path d="M-36,-22 L-42,-84 L42,-84 L36,-22 Z" fill="#FF3EB5" stroke="#FFFFFF" stroke-width="3"/>
    <polygon points="-24,-84 24,-84 0,-42" fill="#FFFFFF"/>
    <polygon points="0,-78 7,-64 0,-50 -7,-64" fill="#00F0FF"/>
    <polygon points="${starPoints(-24, -46, 9, 4, 5)}" fill="#FFE94D"/>
    <polygon points="${starPoints(24, -46, 9, 4, 5)}" fill="#FFE94D"/>
    <!-- Starry wings waving on beat -->
    <path d="M-38,-72 Q-76,${f(-92 - beatPulse * 18)} -58,-30" fill="#FFFFFF" stroke="#FF3EB5" stroke-width="3.5"/>
    <path d="M38,-72 Q76,${f(-92 - beatPulse * 18)} 58,-30" fill="#FFFFFF" stroke="#00F0FF" stroke-width="3.5"/>
    <!-- Head with star crown & idol headset mic -->
    <circle cx="0" cy="-118" r="28" fill="#FFFFFF" stroke="#2D1252" stroke-width="3.5"/>
    <polygon points="${starPoints(-14, -148, 13, 6, 5)}" fill="#FFE94D" stroke="#FF3EB5" stroke-width="2"/>
    <path d="M-16,-110 Q0,-98 16,-110 L9,-68 Q0,-56 -9,-68 Z" fill="#FFBA49" stroke="#2D1252" stroke-width="2.8"/>
    <circle cx="-11" cy="-122" r="5" fill="#2D1252"/>
    <circle cx="-9.5" cy="-124" r="2" fill="#00F0FF"/>
    <circle cx="11" cy="-122" r="5" fill="#2D1252"/>
    <circle cx="12.5" cy="-124" r="2" fill="#FF3EB5"/>
    <!-- Idol headset mic -->
    <path d="M26,-122 Q34,-104 14,-98" fill="none" stroke="#00F0FF" stroke-width="3"/>
    <circle cx="12" cy="-98" r="4" fill="#FF3EB5"/>
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 0,
            y: -18,
            scale: 0.44,
            rot: 6,
            worldNum,
            fill: '#FFF8FE',
            stroke: '#FF3EB5',
            stampTint: '#FFE94D',
          })
        : ''
    }
  </g>`;
}

/**
 * W08: 1930 年代黑白橡皮管卡通 (Rubber Hose Cartoon)
 * Pure monochrome grayscale, noodle limbs, puffy 3-stripe white gloves, pie-cut eyes,
 * squash-and-stretch body & elastic wheels pulsing strictly to every beat!
 */
export function drawW08RubberHosePelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  beatFrac = 0,
  reachArm = 0,
  showLetter = true,
  worldNum = 8,
} = {}) {
  const bounce = Math.sin(beatFrac * Math.PI * 2);
  const sx = 1 + bounce * 0.08;
  const sy = 1 - bounce * 0.09;
  const legF = pedalLeg(-18, -40, -6, 8, 18, pedalRad, 0);
  const legB = pedalLeg(-24, -40, -6, 8, 18, pedalRad, Math.PI);
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale * sx)},${f(scale * sy)})">
    <!-- Elastic Squashy Wheels -->
    <g transform="translate(-62,6) scale(${f(1 + bounce * 0.06)},${f(1 - bounce * 0.08)})">
      <circle cx="0" cy="0" r="38" fill="#EAE4D7" stroke="#141312" stroke-width="7"/>
      <circle cx="0" cy="0" r="26" fill="none" stroke="#141312" stroke-width="3"/>
      ${svgSpokes(0, 0, 34, wheelRad, 6, '#141312', 3, 1)}
    </g>
    <g transform="translate(62,6) scale(${f(1 - bounce * 0.06)},${f(1 + bounce * 0.08)})">
      <circle cx="0" cy="0" r="38" fill="#EAE4D7" stroke="#141312" stroke-width="7"/>
      <circle cx="0" cy="0" r="26" fill="none" stroke="#141312" stroke-width="3"/>
      ${svgSpokes(0, 0, 34, wheelRad, 6, '#141312', 3, 1)}
    </g>
    <!-- Curved Rubber-Hose Bike Frame -->
    <path d="M-62,6 Q-34,12 -6,8 Q22,-18 42,-42 Q12,-48 -24,-40 Z M62,6 Q48,-28 40,-56 L58,-54"
      fill="none" stroke="#141312" stroke-width="6.5" stroke-linecap="round"/>
    <!-- Jointless Rubber-Hose Noodle Legs + Big Cartoon Shoes -->
    <path d="M-22,-42 Q${f(legB.kx - 8)},${f(legB.ky)} ${f(legB.fx)},${f(legB.fy)}" fill="none" stroke="#141312" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="${f(legB.fx + 6)}" cy="${f(legB.fy + 2)}" rx="14" ry="8" fill="#EAE4D7" stroke="#141312" stroke-width="3.5"/>
    <path d="M-16,-42 Q${f(legF.kx + 8)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#141312" stroke-width="9" stroke-linecap="round"/>
    <ellipse cx="${f(legF.fx + 6)}" cy="${f(legF.fy + 2)}" rx="14" ry="8" fill="#EAE4D7" stroke="#141312" stroke-width="3.5"/>
    <!-- Pear-Shaped Inky Black Body + White Belly -->
    <ellipse cx="-16" cy="-64" rx="34" ry="27" fill="#141312"/>
    <ellipse cx="-6" cy="-60" rx="22" ry="18" fill="#EAE4D7"/>
    <!-- Noodle Neck & Big Cartoon Head -->
    <path d="M6,-76 Q18,-102 12,-124" fill="none" stroke="#141312" stroke-width="17" stroke-linecap="round"/>
    <circle cx="14" cy="-128" r="24" fill="#141312"/>
    <ellipse cx="20" cy="-126" rx="18" ry="18" fill="#EAE4D7"/>
    <!-- Exaggerated Rubber-Hose Beak -->
    <path d="M30,-134 C58,-140 88,-132 94,-120 C76,-94 42,-92 26,-112 Z" fill="#D2CBB9" stroke="#141312" stroke-width="4.2"/>
    <path d="M30,-122 Q64,-120 92,-120" fill="none" stroke="#141312" stroke-width="3.6"/>
    <!-- Iconic 1930s Pie-Cut Eyes! -->
    <g transform="translate(18,-132)">
      <ellipse cx="0" cy="0" rx="7" ry="10.5" fill="#141312"/>
      <polygon points="0,0 10,-6 10,3" fill="#EAE4D7"/>
    </g>
    <!-- Rubber-Hose Arm + Puffy 3-Stripe White Glove -->
    ${
      reachArm > 0.05
        ? `<path d="M-4,-68 Q${f(36 + reachArm * 40)},${f(-90 - reachArm * 65)} ${f(66 + reachArm * 80)},${f(-110 - reachArm * 95)}"
             fill="none" stroke="#141312" stroke-width="8.5" stroke-linecap="round"/>
           <g transform="translate(${f(66 + reachArm * 80)},${f(-110 - reachArm * 95)})">
             <circle cx="0" cy="0" r="14" fill="#FFFFFF" stroke="#141312" stroke-width="3.5"/>
             <line x1="-5" y1="-4" x2="-5" y2="5" stroke="#141312" stroke-width="2"/>
             <line x1="0" y1="-5" x2="0" y2="5" stroke="#141312" stroke-width="2"/>
             <line x1="5" y1="-4" x2="5" y2="5" stroke="#141312" stroke-width="2"/>
           </g>`
        : `<path d="M-4,-68 Q24,-74 48,-54" fill="none" stroke="#141312" stroke-width="8.5" stroke-linecap="round"/>
           <circle cx="48" cy="-54" r="12" fill="#FFFFFF" stroke="#141312" stroke-width="3.5"/>
           <line x1="44" y1="-58" x2="44" y2="-50" stroke="#141312" stroke-width="1.8"/>
           <line x1="48" y1="-59" x2="48" y2="-50" stroke="#141312" stroke-width="1.8"/>
           <line x1="52" y1="-58" x2="52" y2="-50" stroke="#141312" stroke-width="1.8"/>`
    }
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 68,
            y: -44,
            scale: 0.42,
            rot: 10,
            worldNum,
            fill: '#F2ECE0',
            stroke: '#141312',
            stampTint: '#7A756B',
          })
        : ''
    }
  </g>`;
}

/**
 * W09: 现代数码动画 (Modern Digital Anime)
 * Exquisite digital cel-shading with blazing golden-peach backlit rim highlights & leaping pose!
 */
export function drawW09AnimePelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  leap = 0, // 0 = seated on bike, 1 = soaring mid-air catching the letter!
  showLetter = true,
  worldNum = 9,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 16, pedalRad, 0);
  const jumpY = -leap * 165;
  const jumpRot = -leap * 22;
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    <!-- Detailed modern road-bike in deep backlit navy + golden sun rimlight -->
    <circle cx="-66" cy="6" r="39" fill="none" stroke="#1B2B4B" stroke-width="5.5"/>
    <path d="M-104,6 A39,39 0 0,1 -28,6" fill="none" stroke="#FFD68A" stroke-width="2.4" opacity="0.9"/>
    ${svgSpokes(-66, 6, 37, wheelRad, 10, '#82B4E8', 1.3, 0.75)}
    <circle cx="66" cy="6" r="39" fill="none" stroke="#1B2B4B" stroke-width="5.5"/>
    <path d="M28,6 A39,39 0 0,1 104,6" fill="none" stroke="#FFD68A" stroke-width="2.4" opacity="0.9"/>
    ${svgSpokes(66, 6, 37, wheelRad, 10, '#82B4E8', 1.3, 0.75)}
    <path d="M-66,6 L-8,6 L44,-44 L-26,-44 Z M66,6 L42,-58 L62,-56" fill="none" stroke="#263E6B" stroke-width="5" stroke-linejoin="round"/>
    <path d="M-26,-44 L44,-44 M42,-58 L62,-56" fill="none" stroke="#FFE6A8" stroke-width="1.8" opacity="0.9"/>
    <!-- Wire front basket -->
    <path d="M52,-46 L94,-46 L86,-14 L56,-14 Z" fill="rgba(255,230,180,0.16)" stroke="#263E6B" stroke-width="2.5"/>
    ${
      showLetter && leap < 0.05
        ? renderEvolvingLetter({
            x: 74,
            y: -50,
            scale: 0.42,
            rot: 8,
            worldNum,
            fill: '#FFFBF2',
            stroke: '#263E6B',
            stampTint: '#FF8A5B',
          })
        : ''
    }
    <!-- Pelican (leaps dynamically off the saddle during climax!) -->
    <g transform="translate(${f(leap * 26)},${f(jumpY)}) rotate(${f(jumpRot)})">
      ${
        leap < 0.1
          ? `<polyline points="-18,-44 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#C76D32" stroke-width="4" stroke-linecap="round"/>`
          : `<path d="M-24,-34 L-44,6 M-10,-32 L-24,10" stroke="#D97C3A" stroke-width="4" stroke-linecap="round"/>`
      }
      <!-- Cel-shaded deep-blue shadow body + luminous golden sun-rim -->
      <path d="M-64,-56 C-48,-88 -4,-92 14,-74 C22,-98 20,-124 14,-134 C24,-144 38,-138 44,-126 L100,-114 C86,-92 42,-88 26,-104 C22,-76 16,-44 -20,-42 C-44,-40 -60,-46 -64,-56 Z"
        fill="#395A8C" stroke="#18294A" stroke-width="2.6"/>
      <!-- Sunlit upper feather cel band -->
      <path d="M-58,-64 C-42,-84 -4,-88 12,-74 C20,-96 20,-120 16,-132 C24,-140 36,-136 42,-126 L98,-114 L44,-118 C32,-124 26,-116 20,-86 C6,-72 -32,-70 -58,-64 Z"
        fill="#FFF0CC" opacity="0.92"/>
      <!-- Blazing rimlight line along top edge -->
      <path d="M-56,-70 C-36,-88 -2,-90 14,-76 M16,-134 C26,-142 38,-136 44,-126 L98,-115"
        fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" filter="url(#f-glow)"/>
      <!-- Wing: resting on bars OR dramatically spread wide mid-leap! -->
      ${
        leap > 0.1
          ? `<path d="M-22,-70 C-68,-126 -112,-112 -96,-68 C-74,-52 -42,-54 -16,-62 Z" fill="#466DA6" stroke="#FFE6A8" stroke-width="2.6"/>
             <path d="M4,-68 C38,-118 82,-116 86,-82 C62,-68 32,-60 6,-62 Z" fill="#FFF3D6" stroke="#FFFFFF" stroke-width="2.5"/>`
          : `<path d="M-12,-66 Q22,-72 48,-56" fill="none" stroke="#FFE6A8" stroke-width="3.5" stroke-linecap="round"/>`
      }
      <circle cx="25" cy="-126" r="3.4" fill="#101B36"/>
      <circle cx="26.2" cy="-127.2" r="1.3" fill="#FFF8E2"/>
    </g>
  </g>`;
}

/**
 * W10: 复古神秘学印刷风 (Retro Occult Print)
 * Vintage sepia halftone engraving with subtle cyan/burgundy CMYK misregistration!
 */
export function drawW10OccultPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  showLetter = true,
  worldNum = 10,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  const drawBody = (color, opacity = 1, dx = 0, dy = 0) => `<g transform="translate(${dx},${dy})" opacity="${opacity}">
    <circle cx="-62" cy="6" r="37" fill="none" stroke="${color}" stroke-width="4"/>
    ${svgSpokes(-62, 6, 35, wheelRad, 10, color, 1.4, 0.8)}
    <circle cx="62" cy="6" r="37" fill="none" stroke="${color}" stroke-width="4"/>
    ${svgSpokes(62, 6, 35, wheelRad, 10, color, 1.4, 0.8)}
    <path d="M-62,6 L-8,6 L42,-42 L-24,-42 Z M62,6 L40,-56 L58,-54" fill="none" stroke="${color}" stroke-width="3.8"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="${color}" stroke-width="3.4"/>
    <path d="M-60,-58 C-46,-86 -2,-88 12,-74 C20,-98 18,-122 14,-132 C24,-142 36,-136 42,-126 L92,-116 C78,-94 42,-92 26,-106 C24,-78 16,-48 -18,-44 C-44,-42 -58,-48 -60,-58 Z"
      fill="${color}" fill-opacity="0.16" stroke="${color}" stroke-width="2.8"/>
  </g>`;

  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    <!-- CMYK Print Misregistration Plates -->
    ${drawBody('#34595E', 0.42, -3.5, -2)}
    ${drawBody('#8C352C', 0.42, 3.5, 2)}
    <!-- Main Sepia Engraving Plate + Halftone Dot Fill -->
    ${drawBody('#241C17', 1, 0, 0)}
    <ellipse cx="-18" cy="-64" rx="34" ry="20" fill="url(#pat-newsprint)"/>
    <circle cx="24" cy="-126" r="3.5" fill="#241C17"/>
    <!-- Tiny occult crescent collar -->
    <circle cx="8" cy="-78" r="6" fill="none" stroke="#8C352C" stroke-width="2"/>
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 68,
            y: -46,
            scale: 0.42,
            rot: 8,
            worldNum,
            fill: '#EFE4CC',
            stroke: '#241C17',
            stampTint: '#8C352C',
          })
        : ''
    }
  </g>`;
}

/**
 * W11: 工业机能风 (Industrial Tech)
 * Tactical modular utility vest, rugged machine bicycle with UNIT-077 stencils & caution chevrons,
 * plus optional robotic-installed Helmet, Goggles, and Hi-Vis Reflective Strips!
 */
export function drawW11IndustrialPelican({
  x = 0,
  y = 0,
  scale = 1,
  pedalRad = 0,
  wheelRad = 0,
  equipped = 0, // 0 -> 1 after robotic arms snap on helmet, goggles & reflective strips!
  showLetter = true,
  worldNum = 11,
} = {}) {
  const legF = pedalLeg(-18, -42, -8, 6, 15, pedalRad, 0);
  return `<g transform="translate(${f(x)},${f(y)}) scale(${f(scale)})">
    <!-- Heavy Industrial Disc Wheels -->
    <circle cx="-66" cy="6" r="39" fill="#1E2226" stroke="#6E7882" stroke-width="6"/>
    <circle cx="-66" cy="6" r="24" fill="none" stroke="#F5C700" stroke-width="3" stroke-dasharray="12 8" transform="rotate(${f((wheelRad * 180) / Math.PI)} -66 6)"/>
    <circle cx="66" cy="6" r="39" fill="#1E2226" stroke="#6E7882" stroke-width="6"/>
    <circle cx="66" cy="6" r="24" fill="none" stroke="#F5C700" stroke-width="3" stroke-dasharray="12 8" transform="rotate(${f((wheelRad * 180) / Math.PI)} 66 6)"/>
    <!-- Angular Machine Chassis with Stencil Label -->
    <polygon points="-66,6 -8,10 46,-40 42,-54 -30,-48" fill="none" stroke="#9AA4AE" stroke-width="7" stroke-linejoin="miter"/>
    <rect x="-24" y="-44" width="54" height="14" fill="#F5C700"/>
    <text x="3" y="-33" text-anchor="middle" fill="#14171B" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="10">UNIT-077</text>
    <line x1="66" y1="6" x2="40" y2="-62" stroke="#9AA4AE" stroke-width="7"/>
    <polyline points="-18,-42 ${f(legF.kx)},${f(legF.ky)} ${f(legF.fx)},${f(legF.fy)}" fill="none" stroke="#D99B26" stroke-width="5"/>
    <!-- Pelican in Tactical Workwear -->
    <polygon points="-58,-52 -42,-88 12,-84 20,-50 -24,-40" fill="#32383F" stroke="#111316" stroke-width="3"/>
    <!-- Modular chest vest + hazard strip -->
    <rect x="-32" y="-78" width="38" height="28" rx="3" fill="#4B545E" stroke="#F5C700" stroke-width="2"/>
    <rect x="-26" y="-68" width="26" height="6" fill="url(#pat-hazard)"/>
    <!-- Neck, Head & Heavy Mechanical-Trim Beak -->
    <path d="M6,-82 L14,-126" stroke="#DCE2E8" stroke-width="16" stroke-linecap="round"/>
    <circle cx="18" cy="-126" r="19" fill="#DCE2E8" stroke="#181B1F" stroke-width="3"/>
    <polygon points="32,-134 90,-122 86,-114 30,-116" fill="#E69E24" stroke="#181B1F" stroke-width="2.6"/>
    <polygon points="30,-116 84,-114 66,-96 28,-104" fill="#F5C700" stroke="#181B1F" stroke-width="2.6"/>
    <circle cx="24" cy="-128" r="3.4" fill="#181B1F"/>
    <!-- Robotic-installed Safety Helmet, Goggles & Hi-Vis Strips! -->
    ${
      equipped > 0.05
        ? `<g opacity="${f(equipped)}" transform="translate(0,${f((1 - equipped) * -45)})">
             <!-- Safety Yellow Hard Hat -->
             <path d="M-4,-132 C-4,-154 38,-154 40,-132 L46,-128 L-8,-128 Z" fill="#F5C700" stroke="#14171B" stroke-width="3"/>
             <!-- Tactical Cyan Safety Goggles -->
             <rect x="14" y="-134" width="22" height="12" rx="4" fill="#2CE89B" fill-opacity="0.88" stroke="#14171B" stroke-width="2.4"/>
             <line x1="-2" y1="-128" x2="14" y2="-128" stroke="#14171B" stroke-width="3.5"/>
             <!-- Hi-Vis Reflective Strips on Vest & Frame -->
             <rect x="-36" y="-62" width="44" height="5" fill="#2CE89B" filter="url(#f-glow)"/>
             <rect x="-54" y="-44" width="18" height="4" fill="#2CE89B" filter="url(#f-glow)"/>
           </g>`
        : ''
    }
    ${
      showLetter
        ? renderEvolvingLetter({
            x: 68,
            y: -48,
            scale: 0.42,
            rot: 6,
            worldNum,
            fill: '#E8ECF0',
            stroke: '#181B1F',
            stampTint: '#F5C700',
          })
        : ''
    }
  </g>`;
}
