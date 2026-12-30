// 23 Structurally Distinct Pelican + Bicycle + Origami-Fish-Pennant SVG Builders
// Style 0: Naive Intro/Outro line-art pelican
// Styles 1..22: Completely distinct anatomy, perspective, bike architecture, line/color system, and frame rate!

import { f1, hash01 } from '../data/timeline.js';
import { renderWorldLetter } from './stamps.js';

// Helper: computes pedal & foot position from crankRad
function pedalXY(cx, cy, r, rad, side = 0) {
  const a = rad + (side ? Math.PI : 0);
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
}

// Helper: spoked wheel at (wx, wy)
function spokedWheel(wx, wy, r, wheelDeg, stroke = '#222', tireW = 3.2, spokes = 6, fill = 'none') {
  let sp = '';
  for (let i = 0; i < spokes; i++) {
    const a = ((wheelDeg + (i * 180) / spokes) * Math.PI) / 180;
    const dx = Math.cos(a) * (r - 2);
    const dy = Math.sin(a) * (r - 2);
    sp += `<line x1="${f1(wx - dx)}" y1="${f1(wy - dy)}" x2="${f1(wx + dx)}" y2="${f1(wy + dy)}" stroke="${stroke}" stroke-width="1.3" opacity="0.78" />`;
  }
  return `
    <circle cx="${wx}" cy="${wy}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${tireW}" />
    ${sp}
    <circle cx="${wx}" cy="${wy}" r="3.5" fill="${stroke}" />`;
}

// Proactive Expansion #1: Origami Fish Pennant on Handlebar (re-drawn in every style!)
function origamiFish(x, y, speed = 1, u = 0, style = 'line', colorA = '#e05a47', colorB = '#2b2b2b') {
  const flutter = Math.sin(u * 9 + speed * 3) * (4 + speed * 5);
  if (style === 'pixel') {
    return `<g transform="translate(${f1(x)},${f1(y)})" shape-rendering="crispEdges">
      <rect x="0" y="-18" width="3" height="18" fill="#fff"/>
      <rect x="-14" y="-22" width="12" height="8" fill="#ffde00"/>
      <rect x="-18" y="-20" width="4" height="4" fill="#ff5500"/>
    </g>`;
  }
  if (style === 'ink') {
    return `<g transform="translate(${f1(x)},${f1(y)}) rotate(${f1(flutter * 0.6)})">
      <path d="M0,0 V-20 M0,-18 C-9,-23 -16,-15 -22,-19 C-16,-12 -9,-13 0,-18" fill="none" stroke="#1f1c18" stroke-width="2" stroke-linecap="round"/>
    </g>`;
  }
  return `
    <g transform="translate(${f1(x)},${f1(y)})">
      <line x1="0" y1="0" x2="0" y2="-20" stroke="${colorB}" stroke-width="1.6" />
      <g transform="translate(0,-20) rotate(${f1(flutter)})">
        <polygon points="0,0 -15,-6 -12,0 -15,6" fill="${colorA}" stroke="${colorB}" stroke-width="1.2" />
        <polygon points="-13,0 -21,-5 -21,5" fill="${colorB}" opacity="0.85" />
      </g>
    </g>`;
}

/**
 * Master dispatcher for all 23 Pelican+Bike drawings.
 * Centered with rear/front tires resting near y = 0 (ground plane at y = 0!).
 */
export function renderStyledPelican(styleIdx, kin, opts = {}) {
  const {
    u = 0,
    hasLetter = true,
    stamped = false,
    scale = 1,
  } = opts;

  const wDeg = kin?.wheelDeg ?? 0;
  const cRad = kin?.crankRad ?? 0;
  const spd = kin?.speed ?? 1;
  const bob = Math.sin(cRad * 2) * 3.5 * Math.min(1.2, spd + 0.15);

  let inner = '';

  switch (styleIdx) {
    // =========================================================================
    // 0: NAIVE LINE-ART PELICAN (Intro & Outro) - 两个圆是车轮，几条直线是车架，椭圆是身子，喙画得有点歪
    // =========================================================================
    case 0: {
      const [px1, py1] = pedalXY(-4, -36, 15, cRad, 0);
      const [px2, py2] = pedalXY(-4, -36, 15, cRad, 1);
      const strokeProg = opts.drawProgress ?? 1;
      const dash = strokeProg < 0.999 ? ` stroke-dasharray="${f1(strokeProg * 900)} 1000"` : '';
      inner = `
        <g stroke="#23201d" stroke-linecap="round" stroke-linejoin="round" fill="none"${dash}>
          ${spokedWheel(-58, -36, 36, wDeg, '#23201d', 3, 6)}
          ${spokedWheel(58, -36, 36, wDeg, '#23201d', 3, 6)}
          <!-- Simple straight-line frame -->
          <path d="M-58,-36 L-4,-36 L38,-78 L-30,-78 Z M-4,-36 L-34,-86 M38,-78 L58,-36 M38,-78 L33,-98 L21,-98" stroke-width="3" />
          <line x1="-43" y1="-87" x2="-24" y2="-87" stroke-width="4" />
          <!-- Wire basket + Letter -->
          <rect x="40" y="-92" width="30" height="22" rx="2" fill="#fbf8f1" stroke="#23201d" stroke-width="2.3" />
          ${hasLetter ? `<g transform="translate(55,-96) scale(0.36) rotate(8)">${renderWorldLetter(0, { stamped })}</g>` : ''}
          ${opts.showPennant !== false ? origamiFish(34, -98, spd, u, 'line', '#e05a47', '#23201d') : ''}
          <!-- Crank & Stick Legs -->
          <line x1="${f1(px2)}" y1="${f1(py2)}" x2="-24" y2="${f1(-98 + bob)}" stroke-width="2.6" />
          <line x1="-4" y1="-36" x2="${f1(px1)}" y2="${f1(py1)}" stroke-width="2.5" />
          <!-- Oval body + charming slightly crooked beak -->
          <g transform="translate(0,${f1(bob)})">
            <ellipse cx="-24" cy="-115" rx="33" ry="23" fill="#fbf8f1" stroke="#23201d" stroke-width="3" transform="rotate(-10 -24 -115)" />
            <path d="M-38,-116 Q-18,-102 -6,-116" stroke-width="2.4" />
            <path d="M-6,-130 C-1,-148 3,-160 11,-164" stroke-width="3" />
            <circle cx="13" cy="-167" r="13" fill="#fbf8f1" stroke-width="3" />
            <circle cx="16" cy="-170" r="2.3" fill="#23201d" />
            <!-- Slightly crooked, endearing pelican pouch & beak! -->
            <path d="M25,-171 L71,-165 L68,-160 L25,-163" fill="#fbf8f1" stroke-width="2.8" />
            <path d="M25,-163 C38,-144 59,-147 68,-160" fill="#fbf8f1" stroke-width="2.6" />
            <!-- Wing reaching to handlebar -->
            <path d="M-15,-120 Q8,-110 23,-98" stroke-width="2.8" />
          </g>
          <line x1="-22" y1="${f1(-96 + bob)}" x2="${f1(px1)}" y2="${f1(py1)}" stroke-width="2.8" />
        </g>`;
      break;
    }

    // =========================================================================
    // 1: RED-BLACK COLLAGE - 黑色剪影配红色高光，轮廓锋利，剪纸撕边，定格姿态切换
    // =========================================================================
    case 1: {
      const stepPose = Math.floor(u * 6) % 3;
      const wingLift = stepPose === 0 ? -14 : stepPose === 1 ? 2 : -6;
      const [px1, py1] = pedalXY(-2, -40, 16, Math.floor(cRad * 3) / 3, 0);
      inner = `
        <g>
          <!-- White torn-paper cutout aura -->
          <polygon points="-106,-4 -98,-82 -60,-156 12,-204 92,-182 106,-142 96,-64 108,-4"
                   fill="#f7f5f0" opacity="0.92" />
          <!-- Razor-sharp geometric wheels -->
          <g transform="translate(-58,-40) rotate(${f1(Math.floor(wDeg / 30) * 30)})">
            <polygon points="0,-40 28,-28 40,0 28,28 0,40 -28,28 -40,0 -28,-28" fill="#0d0d0d" />
            <polygon points="0,-27 19,-19 27,0 19,19 0,27 -19,19 -27,0 -19,-19" fill="#f7f5f0" />
            <polygon points="-4,-28 4,-28 4,28 -4,28" fill="#e6192e" />
            <polygon points="-28,-4 28,-4 28,4 -28,4" fill="#0d0d0d" />
          </g>
          <g transform="translate(60,-40) rotate(${f1(Math.floor(wDeg / 30) * 30)})">
            <polygon points="0,-40 28,-28 40,0 28,28 0,40 -28,28 -40,0 -28,-28" fill="#0d0d0d" />
            <polygon points="0,-27 19,-19 27,0 19,19 0,27 -19,19 -27,0 -19,-19" fill="#f7f5f0" />
            <polygon points="-4,-28 4,-28 4,28 -4,28" fill="#e6192e" />
          </g>
          <!-- Angular Red-Black Frame -->
          <polygon points="-60,-38 -2,-36 44,-86 -28,-86" fill="none" stroke="#0d0d0d" stroke-width="6" />
          <line x1="44" y1="-86" x2="60" y2="-40" stroke="#e6192e" stroke-width="6" />
          <!-- Cutout Basket & Letter -->
          <polygon points="44,-102 80,-106 76,-78 42,-78" fill="#0d0d0d" stroke="#e6192e" stroke-width="2.5" />
          ${hasLetter ? `<g transform="translate(64,-108) scale(0.45) rotate(-8)">${renderWorldLetter(1, { stamped })}</g>` : ''}
          ${origamiFish(42, -104, spd, u, 'line', '#e6192e', '#0d0d0d')}
          <!-- Sharp Cutout Pelican Silhouette + Crimson Rim Highlights -->
          <polygon points="-66,-116 -24,-144 10,-130 -6,-96 -46,-98" fill="#0d0d0d" />
          <polygon points="-66,-116 -24,-144 -16,-136 -54,-112" fill="#e6192e" />
          <!-- Jagged Wing -->
          <polygon points="-32,-128 ${12},${-144 + wingLift} -4,${-108 + wingLift} -48,${-116 + wingLift}" fill="#e6192e" stroke="#0d0d0d" stroke-width="2.5" />
          <!-- Sharp Neck, Head & Dagger Beak -->
          <polygon points="-4,-126 10,-184 30,-178 12,-120" fill="#0d0d0d" />
          <polygon points="8,-184 34,-192 96,-174 84,-150 26,-162" fill="#0d0d0d" />
          <polygon points="32,-182 90,-171 78,-154 30,-164" fill="#e6192e" />
          <polygon points="18,-182 28,-185 25,-176" fill="#f7f5f0" />
          <!-- Angular leg -->
          <polyline points="-16,-102 -6,-70 ${f1(px1)},${f1(py1)}" fill="none" stroke="#0d0d0d" stroke-width="6" />
        </g>`;
      break;
    }

    // =========================================================================
    // 2: INTERSTELLAR RAILWAY - 深色剪影加金色细线描边，车轮划过拖出星屑
    // =========================================================================
    case 2: {
      const [px1, py1] = pedalXY(0, -38, 15, cRad, 0);
      let dust = '';
      for (let i = 0; i < 9; i++) {
        const dx = -68 - i * 16 - ((u * 90 + i * 19) % 24);
        const dy = -12 - Math.sin(u * 6 + i * 1.7) * 14 - i * 2;
        const r = Math.max(0.8, 3.4 - i * 0.3);
        dust += `<circle cx="${f1(dx)}" cy="${f1(dy)}" r="${f1(r)}" fill="#ffd479" opacity="${f1(0.85 - i * 0.08)}" />`;
      }
      inner = `
        <g filter="url(#flt-glow)">
          ${dust}
          ${spokedWheel(-58, -38, 38, wDeg, '#ffd479', 2.2, 8, 'rgba(9,15,42,0.72)')}
          ${spokedWheel(58, -38, 38, wDeg, '#ffd479', 2.2, 8, 'rgba(9,15,42,0.72)')}
          <circle cx="-58" cy="-38" r="28" fill="none" stroke="#6ee7ff" stroke-width="1" stroke-dasharray="4 4" />
          <circle cx="58" cy="-38" r="28" fill="none" stroke="#6ee7ff" stroke-width="1" stroke-dasharray="4 4" />
          <!-- Gold filigree frame -->
          <path d="M-58,-38 L0,-38 L40,-82 L-26,-82 Z M0,-38 L-30,-92 M40,-82 L58,-38 M40,-82 L34,-102 L20,-102"
                fill="none" stroke="#ffd479" stroke-width="2.2" />
          <!-- Basket & Astral Letter -->
          <rect x="42" y="-98" width="30" height="20" rx="3" fill="#0b1330" stroke="#ffd479" stroke-width="1.6" />
          ${hasLetter ? `<g transform="translate(57,-103) scale(0.42)">${renderWorldLetter(2, { stamped })}</g>` : ''}
          ${origamiFish(35, -102, spd, u, 'line', '#6ee7ff', '#ffd479')}
          <!-- Midnight Astral Pelican with Gold Filigree Contour -->
          <g transform="translate(0,${f1(bob)})">
            <path d="M-58,-112 C-46,-142 -6,-144 8,-122 C16,-106 -14,-92 -48,-98 Z"
                  fill="#080e26" stroke="#ffd479" stroke-width="2.2" />
            <!-- Constellation dots on wing -->
            <polyline points="-42,-116 -24,-125 -8,-118" fill="none" stroke="#6ee7ff" stroke-width="1.2" />
            <circle cx="-42" cy="-116" r="2.2" fill="#ffd479" /><circle cx="-24" cy="-125" r="2.2" fill="#ffd479" /><circle cx="-8" cy="-118" r="2.2" fill="#ffd479" />
            <path d="M0,-124 C6,-146 10,-162 18,-170 C25,-176 35,-173 36,-164 C56,-163 78,-160 84,-156 C74,-141 48,-140 31,-152 L14,-116"
                  fill="#080e26" stroke="#ffd479" stroke-width="2.2" />
            <circle cx="25" cy="-167" r="2.3" fill="#6ee7ff" />
          </g>
          <line x1="-16" y1="${f1(-98 + bob)}" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#ffd479" stroke-width="2.2" />
        </g>`;
      break;
    }

    // =========================================================================
    // 3: FANTASY ADVENTURE - 干净描边明亮平涂，冒险者短斗篷，车把挂小灯，可展开滑翔翼
    // =========================================================================
    case 3: {
      const [px1, py1] = pedalXY(-2, -38, 15, cRad, 0);
      const gliding = Boolean(opts.gliding);
      const lanternSwing = Math.sin(u * 6) * 14;
      inner = `
        <g>
          ${
            gliding
              ? `<!-- Golden Glider Wings Deployed! -->
                 <path d="M-14,-124 L-135,-178 L-96,-116 L-18,-108 Z" fill="#f7e3a1" stroke="#b37d1e" stroke-width="3" />
                 <path d="M4,-124 L118,-184 L86,-118 L6,-108 Z" fill="#fff1c2" stroke="#b37d1e" stroke-width="3" />`
              : ''
          }
          ${spokedWheel(-56, -38, 36, wDeg, '#4a3520', 3.5, 8, 'rgba(255,255,255,0.18)')}
          ${spokedWheel(56, -38, 36, wDeg, '#4a3520', 3.5, 8, 'rgba(255,255,255,0.18)')}
          <path d="M-56,-38 L-2,-38 L38,-80 L-28,-80 Z M-2,-38 L-32,-88 M38,-80 L56,-38 M38,-80 L34,-102 L22,-102"
                fill="none" stroke="#8c5a2b" stroke-width="4" stroke-linecap="round" />
          <!-- Swinging Handlebar Lantern -->
          <g transform="translate(48,-96) rotate(${f1(lanternSwing)})">
            <line x1="0" y1="0" x2="0" y2="12" stroke="#4a3520" stroke-width="2" />
            <rect x="-7" y="12" width="14" height="18" rx="4" fill="#ffe066" stroke="#8c5a2b" stroke-width="2" />
            <circle cx="0" cy="21" r="12" fill="#ffe875" opacity="0.35" />
          </g>
          ${hasLetter ? `<g transform="translate(52,-108) scale(0.42) rotate(5)">${renderWorldLetter(3, { stamped })}</g>` : ''}
          ${origamiFish(34, -102, spd, u, 'line', '#2eb872', '#4a3520')}
          <g transform="translate(0,${f1(bob)})">
            <!--Pelican body-->
            <ellipse cx="-20" cy="-114" rx="32" ry="22" fill="#ffffff" stroke="#36281e" stroke-width="2.8" />
            <path d="M-6,-126 C2,-148 8,-162 18,-169" fill="none" stroke="#ffffff" stroke-width="16" stroke-linecap="round" />
            <path d="M-6,-126 C2,-148 8,-162 18,-169" fill="none" stroke="#36281e" stroke-width="2.8" stroke-linecap="round" />
            <!-- Emerald Adventurer Short Cloak -->
            <path d="M6,-146 C-26,-152 -58,-138 -74,-116 C-50,-112 -26,-116 4,-130 Z"
                  fill="#239b56" stroke="#184d2e" stroke-width="2.6" />
            <circle cx="6" cy="-141" r="4.5" fill="#f4c542" stroke="#5c3d14" stroke-width="1.5" />
            <!-- Head & Golden Beak -->
            <circle cx="20" cy="-170" r="13.5" fill="#ffffff" stroke="#36281e" stroke-width="2.8" />
            <path d="M31,-173 L76,-166 C71,-147 47,-145 30,-159 Z" fill="#ffb636" stroke="#36281e" stroke-width="2.6" />
            <circle cx="23" cy="-173" r="2.6" fill="#2c221a" />
            <!-- Wing on Handlebar -->
            <path d="M-12,-118 Q6,-106 23,-100" fill="none" stroke="#36281e" stroke-width="3" />
          </g>
          <line x1="-18" y1="${f1(-95 + bob)}" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#ff9f1c" stroke-width="3.5" stroke-linecap="round" />
        </g>`;
      break;
    }

    // =========================================================================
    // 4: BRIGHT CAMPUS - 正面略俯视朝镜头骑来 (FRONT FORESHORTENED VIEW!) + 头顶淡蓝光环
    // =========================================================================
    case 4: {
      const pedalUp = Math.sin(cRad) * 14;
      const wheelSquash = 1 + Math.sin(wDeg * 0.08) * 0.03;
      inner = `
        <g transform="translate(0,${f1(bob * 0.8)})">
          <!-- Ground shadow -->
          <ellipse cx="0" cy="-4" rx="44" ry="11" fill="#89b9dc" opacity="0.38" />
          <!-- Foreshortened Front-Facing Bicycle -->
          <ellipse cx="0" cy="-38" rx="9" ry="${f1(36 * wheelSquash)}" fill="#32465a" stroke="#1e2d3d" stroke-width="2.5" />
          <ellipse cx="0" cy="-38" rx="3.5" ry="26" fill="#a9d9ff" />
          <!-- Front Fork & Handlebars facing viewer -->
          <path d="M-11,-38 L-13,-88 L13,-88 L11,-38" fill="none" stroke="#53a8ff" stroke-width="4" stroke-linejoin="round" />
          <path d="M-42,-104 L-24,-96 L24,-96 L42,-104" fill="none" stroke="#2c3e50" stroke-width="4.5" stroke-linecap="round" />
          <!-- Front Basket Facing Camera -->
          <rect x="-24" y="-92" width="48" height="28" rx="6" fill="rgba(255,255,255,0.88)" stroke="#4ea8ff" stroke-width="2.4" />
          ${hasLetter ? `<g transform="translate(0,-84) scale(0.45)">${renderWorldLetter(4, { stamped })}</g>` : ''}
          ${origamiFish(-28, -98, spd, u, 'line', '#2aa8ff', '#1c3b57')}
          <!-- Left & Right Pedals pumping vertically -->
          <line x1="-22" y1="${f1(-50 + pedalUp)}" x2="-12" y2="-82" stroke="#ffb347" stroke-width="4.5" stroke-linecap="round" />
          <line x1="22" y1="${f1(-50 - pedalUp)}" x2="12" y2="-82" stroke="#ffb347" stroke-width="4.5" stroke-linecap="round" />
          <!-- Plump Front-Facing Pelican -->
          <ellipse cx="0" cy="-120" rx="34" ry="36" fill="#ffffff" stroke="#3c5a78" stroke-width="2.6" />
          <!-- Academy Sailor Ribbon Collar -->
          <path d="M-20,-142 L0,-124 L20,-142" fill="none" stroke="#2aa8ff" stroke-width="5" />
          <polygon points="0,-126 -8,-112 0,-116 8,-112" fill="#ff6b8b" />
          <!-- Wings holding left & right grips -->
          <path d="M-31,-125 Q-48,-114 -40,-103" fill="#ffffff" stroke="#3c5a78" stroke-width="2.6" />
          <path d="M31,-125 Q48,-114 40,-103" fill="#ffffff" stroke="#3c5a78" stroke-width="2.6" />
          <!-- Head & Front-Foreshortened Pouch Beak -->
          <circle cx="0" cy="-164" r="21" fill="#ffffff" stroke="#3c5a78" stroke-width="2.6" />
          <circle cx="-9" cy="-168" r="2.8" fill="#1e354d" />
          <circle cx="9" cy="-168" r="2.8" fill="#1e354d" />
          <ellipse cx="-13" cy="-162" rx="4" ry="2.2" fill="#ffa8c2" opacity="0.7" />
          <ellipse cx="13" cy="-162" rx="4" ry="2.2" fill="#ffa8c2" opacity="0.7" />
          <path d="M-12,-160 Q0,-152 12,-160 Q15,-138 0,-136 Q-15,-138 -12,-160 Z" fill="#ffc247" stroke="#3c5a78" stroke-width="2.4" />
          <!-- Floating Pale-Blue Academy Halo! -->
          <g transform="translate(0,${f1(-198 + Math.sin(u * 4) * 3)})">
            <ellipse cx="0" cy="0" rx="24" ry="6.5" fill="none" stroke="#5cc8ff" stroke-width="3.2" />
            <ellipse cx="0" cy="0" rx="16" ry="3.5" fill="none" stroke="#b8ecff" stroke-width="1.5" />
          </g>
        </g>`;
      break;
    }

    // =========================================================================
    // 5: GALGAME ART - 半身立绘取景！羽毛精致高光，轻微起伏和表情切换
    // =========================================================================
    case 5: {
      const gentleBob = Math.sin(u * 4 * Math.PI) * 7;
      const blink = Math.sin(u * 3.7) > 0.94;
      inner = `
        <g transform="translate(0,${f1(gentleBob)})">
          <!-- Half-Body Visual Novel Tachi-e Bust (from handlebars up) -->
          <!-- Soft Hair/Feather Back Glow -->
          <ellipse cx="0" cy="-180" rx="95" ry="135" fill="#fff5f8" opacity="0.32" />
          <!-- Messenger Coat & Feathered Torso -->
          <path d="M-74,0 L-58,-135 C-40,-158 40,-158 58,-135 L74,0 Z" fill="#fff9fb" stroke="#6b4453" stroke-width="3" />
          <path d="M-32,-146 L0,-92 L32,-146" fill="#ffd9e6" stroke="#6b4453" stroke-width="2.4" />
          <!-- Ribbon Tie & Sakura Brooch -->
          <polygon points="0,-116 -22,-98 -14,-86 0,-102 14,-86 22,-98" fill="#ff6f9c" stroke="#6b4453" stroke-width="1.8" />
          <circle cx="0" cy="-114" r="6" fill="#ffe66d" stroke="#6b4453" stroke-width="1.6" />
          <!-- Messenger Satchel Strap + Letter tucked at chest -->
          <path d="M-52,-140 L46,-10" stroke="#8c586a" stroke-width="10" />
          ${hasLetter ? `<g transform="translate(34,-54) scale(0.75) rotate(12)">${renderWorldLetter(5, { stamped })}</g>` : ''}
          <!-- Graceful Neck & Detailed Anime-Shaded Pelican Head -->
          <path d="M-20,-142 L-14,-204 L22,-204 L26,-142 Z" fill="#ffffff" stroke="#6b4453" stroke-width="2.8" />
          <ellipse cx="4" cy="-228" rx="42" ry="38" fill="#ffffff" stroke="#6b4453" stroke-width="3" />
          <!-- Galgame Feather Specular Highlights -->
          <path d="M-24,-244 Q-6,-254 16,-246" fill="none" stroke="#ffd1e3" stroke-width="5" stroke-linecap="round" />
          <path d="M-18,-250 Q0,-257 12,-251" fill="none" stroke="#ffffff" stroke-width="2.4" stroke-linecap="round" />
          <!-- Courier Cap -->
          <path d="M-36,-248 C-20,-280 34,-280 44,-248 Z" fill="#4a5899" stroke="#31263e" stroke-width="2.8" />
          <path d="M-40,-248 Q6,-238 56,-246" fill="none" stroke="#2c3566" stroke-width="6" stroke-linecap="round" />
          <!-- Sparkling Visual-Novel Eyes + Blush -->
          ${
            blink
              ? `<path d="M-22,-228 Q-12,-221 -2,-228" fill="none" stroke="#4a2c3a" stroke-width="3" stroke-linecap="round" />`
              : `<ellipse cx="-12" cy="-229" rx="7.5" ry="9.5" fill="#4a2c3a" />
                 <circle cx="-14" cy="-233" r="3.2" fill="#ffffff" />
                 <circle cx="-9" cy="-225" r="1.8" fill="#ff9ec4" />`
          }
          <ellipse cx="-24" cy="-215" rx="8" ry="4" fill="#ff8fb1" opacity="0.6" />
          <!-- Elegant Beak facing left toward heroine -->
          <path d="M-34,-226 L-112,-216 C-102,-190 -64,-186 -32,-206 Z" fill="#ffc95c" stroke="#6b4453" stroke-width="2.8" />
          <path d="M-104,-214 L-35,-215" stroke="#8a5a36" stroke-width="2" />
          <!-- Top of Chrome Handlebar & Origami Sakura Fish -->
          <path d="M-64,-14 Q0,-30 64,-14" fill="none" stroke="#8e9aaf" stroke-width="7" stroke-linecap="round" />
          ${origamiFish(-54, -18, spd, u, 'line', '#ff8fb1', '#6b4453')}
        </g>`;
      break;
    }

    // =========================================================================
    // 6: CHIBI (萌系 Q 版) - 二头身，大头小车，腿太短够不着踏板，左右扭着骑！
    // =========================================================================
    case 6: {
      const wiggle = Math.sin(u * 10) * 11;
      const legKick = Math.sin(u * 12) * 14;
      inner = `
        <g>
          <!-- Tiny Candy Pocket-Bike -->
          ${spokedWheel(-28, -18, 18, wDeg, '#7c4d3a', 3.5, 5, '#fff5e4')}
          ${spokedWheel(28, -18, 18, wDeg, '#7c4d3a', 3.5, 5, '#fff5e4')}
          <path d="M-28,-18 L0,-18 L20,-42 L-14,-42 Z M20,-42 L28,-18 M20,-42 L18,-58"
                fill="none" stroke="#ff7eb6" stroke-width="4.5" stroke-linecap="round" />
          ${hasLetter ? `<g transform="translate(32,-56) scale(0.36)">${renderWorldLetter(6, { stamped, hasBite: opts.hasBite })}</g>` : ''}
          ${origamiFish(18, -58, spd, u, 'line', '#ffb347', '#7c4d3a')}
          <!-- 2-Head-Tall Wiggling Chibi Pelican -->
          <g transform="translate(-4,-46) rotate(${f1(wiggle)})">
            <!-- Round Dumpling Body -->
            <ellipse cx="0" cy="-22" rx="28" ry="24" fill="#ffffff" stroke="#6d4330" stroke-width="3.2" />
            <!-- Stubby tiny legs way too short to reach pedals! -->
            <ellipse cx="-8" cy="2" rx="6" ry="9" transform="rotate(${f1(25 + legKick)} -8 2)" fill="#ffa93a" stroke="#6d4330" stroke-width="2.5" />
            <ellipse cx="10" cy="1" rx="6" ry="9" transform="rotate(${f1(-20 - legKick)} 10 1)" fill="#ffa93a" stroke="#6d4330" stroke-width="2.5" />
            <!-- Giant Round Chibi Head (2-head proportion!) -->
            <circle cx="4" cy="-72" r="42" fill="#ffffff" stroke="#6d4330" stroke-width="3.4" />
            <!-- Cute Button Eyes & Rosy Cheeks -->
            <circle cx="-10" cy="-74" r="5.5" fill="#42261b" />
            <circle cx="-12" cy="-76" r="2" fill="#ffffff" />
            <circle cx="20" cy="-74" r="5.5" fill="#42261b" />
            <circle cx="18" cy="-76" r="2" fill="#ffffff" />
            <ellipse cx="-22" cy="-65" rx="7" ry="4" fill="#ff9ebb" opacity="0.75" />
            <ellipse cx="28" cy="-65" rx="7" ry="4" fill="#ff9ebb" opacity="0.75" />
            <!-- Plump Tiny Pouched Beak -->
            <path d="M12,-68 Q48,-66 50,-56 Q46,-40 12,-50 Z" fill="#ffc44d" stroke="#6d4330" stroke-width="3" />
            <!-- Tiny Flap Wings -->
            <ellipse cx="-24" cy="-24" rx="12" ry="7" transform="rotate(-25 -24 -24)" fill="#ffffff" stroke="#6d4330" stroke-width="2.8" />
            ${
              opts.sweat
                ? `<path d="M-26,-102 C-32,-90 -20,-90 -26,-102 Z" transform="scale(1.5) translate(8,30)" fill="#6ecbff" stroke="#2c7bb6" stroke-width="1.5" />
                   <ellipse cx="-28" cy="-94" rx="5" ry="8" fill="#7be0ff" stroke="#3185fc" stroke-width="1.8" />`
                : ''
            }
          </g>
        </g>`;
      break;
    }

    // =========================================================================
    // 7: IDOL RHYTHM GAME - 舞台服游戏角色比例，朝前景判定线骑行 (3/4 FRONT PERSPECTIVE)
    // =========================================================================
    case 7: {
      const beatPulse = Math.abs(Math.sin(u * Math.PI * 2));
      const [px1, py1] = pedalXY(0, -38, 13, cRad, 0);
      inner = `
        <g transform="translate(0,${f1(-beatPulse * 6)})">
          <ellipse cx="0" cy="-2" rx="48" ry="12" fill="#ff4fd8" opacity="0.35" />
          <!-- Neon Stage Bike in 3/4 front view -->
          <ellipse cx="-18" cy="-38" rx="16" ry="34" fill="rgba(25,8,54,0.8)" stroke="#00f5d4" stroke-width="3" />
          <ellipse cx="14" cy="-34" rx="18" ry="38" fill="rgba(25,8,54,0.85)" stroke="#ff4fd8" stroke-width="3.5" />
          <path d="M-18,-38 L0,-40 L12,-84 L-12,-82 Z M12,-84 L14,-34" fill="none" stroke="#ffe66d" stroke-width="3.5" />
          <path d="M-24,-98 L28,-96" stroke="#ffffff" stroke-width="4.5" stroke-linecap="round" />
          ${hasLetter ? `<g transform="translate(18,-98) scale(0.42)">${renderWorldLetter(7, { stamped })}</g>` : ''}
          ${origamiFish(-24, -100, spd, u, 'line', '#ff4fd8', '#ffe66d')}
          <!-- Idol Stage Costume Pelican -->
          <path d="M-26,-92 L-18,-144 L22,-144 L28,-92 Z" fill="#ff4fd8" stroke="#ffffff" stroke-width="2.5" />
          <polygon points="0,-142 -12,-106 12,-106" fill="#ffffff" />
          <!-- Gold Epaulets & Star Badge -->
          <ellipse cx="-22" cy="-142" rx="9" ry="5" fill="#ffe66d" />
          <ellipse cx="24" cy="-142" rx="9" ry="5" fill="#ffe66d" />
          <circle cx="3" cy="-170" r="19" fill="#ffffff" stroke="#30104a" stroke-width="2.5" />
          <!-- Tilted Star Beret & Headset Mic -->
          <ellipse cx="-2" cy="-187" rx="20" ry="8" transform="rotate(-14 -2 -187)" fill="#7b2cbf" stroke="#ffe66d" stroke-width="2" />
          <path d="M18,-168 Q28,-160 18,-155" fill="none" stroke="#00f5d4" stroke-width="2" />
          <circle cx="-3" cy="-172" r="2.8" fill="#240046" />
          <circle cx="12" cy="-172" r="2.8" fill="#240046" />
          <path d="M0,-166 L32,-158 C26,-144 8,-144 -2,-155 Z" fill="#ffbe0b" stroke="#30104a" stroke-width="2.2" />
          <line x1="6" y1="-92" x2="${f1(px1 + 10)}" y2="${f1(py1)}" stroke="#ffffff" stroke-width="3.5" />
        </g>`;
      break;
    }

    // =========================================================================
    // 8: 1930s RUBBER HOSE CARTOON - 软管四肢、白手套、馅饼眼，压扁拉长与车轮变形！
    // =========================================================================
    case 8: {
      const beatBounce = Math.sin(u * Math.PI * 4);
      const sx = 1 + beatBounce * 0.09;
      const sy = 1 - beatBounce * 0.09;
      const [px1, py1] = pedalXY(-2, -38, 15, cRad, 0);
      inner = `
        <g transform="scale(${f1(sx)},${f1(sy)})">
          <!-- Bouncy Ink Wheels -->
          ${spokedWheel(-56, -38, 36, wDeg, '#111111', 4.2, 6, '#f2efe9')}
          ${spokedWheel(56, -38, 36, wDeg, '#111111', 4.2, 6, '#f2efe9')}
          <!-- Rubbery Curved Frame! -->
          <path d="M-56,-38 Q-28,-46 -2,-38 Q18,-62 36,-82 Q4,-88 -26,-82 Z M36,-82 Q48,-62 56,-38 M36,-82 Q34,-104 20,-104"
                fill="none" stroke="#111111" stroke-width="4.2" stroke-linecap="round" />
          ${hasLetter ? `<g transform="translate(54,-102) scale(0.42)">${renderWorldLetter(8, { stamped })}</g>` : ''}
          ${origamiFish(34, -104, spd, u, 'line', '#f2efe9', '#111111')}
          <!-- Jointless Rubber-Hose Noodle Legs -->
          <path d="M-18,-102 C-38,-78 16,-66 ${f1(px1)},${f1(py1)}" fill="none" stroke="#111111" stroke-width="6.5" stroke-linecap="round" />
          <ellipse cx="${f1(px1 + 4)}" cy="${f1(py1)}" rx="9" ry="5.5" fill="#111111" />
          <!-- Ink-Blot Black Body with White Belly -->
          <ellipse cx="-20" cy="-118" rx="28" ry="22" fill="#111111" />
          <ellipse cx="-14" cy="-115" rx="16" ry="13" fill="#f2efe9" />
          <!-- Rubbery Curved Neck & Head -->
          <path d="M-4,-134 C-12,-154 18,-160 14,-174" fill="none" stroke="#111111" stroke-width="11" stroke-linecap="round" />
          <circle cx="16" cy="-178" r="17" fill="#111111" />
          <ellipse cx="21" cy="-178" rx="11" ry="12" fill="#f2efe9" />
          <!-- Authentic 1930s Pie-Cut Eye! -->
          <path d="M23,-180 L28,-184 A5.5,5.5 0 1,0 28,-176 Z" fill="#111111" />
          <!-- Smiling Cartoon Pouch Beak -->
          <path d="M30,-181 C52,-184 74,-178 76,-170 C72,-150 44,-150 28,-166 Z" fill="#f2efe9" stroke="#111111" stroke-width="3.2" />
          <!-- Rubber-Hose Noodle Arm + Puffy 4-Finger White Glove! -->
          <path d="M-8,-122 C4,-104 12,-112 20,-104" fill="none" stroke="#111111" stroke-width="6" stroke-linecap="round" />
          <circle cx="22" cy="-104" r="9.5" fill="#f2efe9" stroke="#111111" stroke-width="2.6" />
          <line x1="19" y1="-108" x2="25" y2="-106" stroke="#111" stroke-width="1.5" />
          <line x1="19" y1="-104" x2="25" y2="-102" stroke="#111" stroke-width="1.5" />
        </g>`;
      break;
    }

    // =========================================================================
    // 9: MODERN DIGITAL ANIME - 精致数码上色，逆光下的轮廓高光，羽毛车架细腻反光
    // =========================================================================
    case 9: {
      const [px1, py1] = pedalXY(0, -38, 15, cRad, 0);
      const leapY = opts.leapOffset ?? 0;
      inner = `
        <g>
          ${spokedWheel(-58, -38, 38, wDeg, '#1e2f4d', 3.2, 10)}
          ${spokedWheel(58, -38, 38, wDeg, '#1e2f4d', 3.2, 10)}
          <!-- Road bike metallic frame + bright rim highlight -->
          <path d="M-58,-38 L0,-38 L42,-84 L-26,-84 Z M0,-38 L-30,-92 M42,-84 L58,-38 M42,-84 L37,-103 L24,-103"
                fill="none" stroke="#2c4975" stroke-width="3.6" />
          <path d="M-26,-85 L42,-85 M41,-84 L57,-38" fill="none" stroke="#fff7d6" stroke-width="1.4" />
          <rect x="44" y="-98" width="28" height="20" rx="2" fill="rgba(255,255,255,0.35)" stroke="#fff3c4" stroke-width="1.8" />
          ${hasLetter ? `<g transform="translate(58,-104) scale(0.42)">${renderWorldLetter(9, { stamped })}</g>` : ''}
          ${origamiFish(38, -104, spd, u, 'line', '#fff2b2', '#2c4975')}
          <!-- Pelican (supports heroic mid-air leap!) -->
          <g transform="translate(0,${f1(bob + leapY)})">
            <path d="M-56,-114 C-42,-142 -4,-142 10,-122 C16,-106 -16,-94 -48,-98 Z" fill="#6f8ab8" stroke="#1b2a47" stroke-width="2" />
            <!-- Warm Golden-White Backlit Rim Highlight -->
            <path d="M-54,-117 C-40,-141 -4,-141 9,-122" fill="none" stroke="#fff8d6" stroke-width="3.6" stroke-linecap="round" />
            <path d="M2,-124 C8,-148 12,-164 20,-172 C28,-179 38,-175 38,-164 C58,-163 82,-160 88,-156 C76,-140 50,-140 33,-152 L14,-116"
                  fill="#7b96c4" stroke="#1b2a47" stroke-width="2" />
            <path d="M18,-173 C28,-180 38,-176 40,-165 L87,-157" fill="none" stroke="#fffbe6" stroke-width="3.2" stroke-linecap="round" />
            <circle cx="27" cy="-168" r="2.4" fill="#101b30" />
            <circle cx="28" cy="-169" r="0.9" fill="#ffffff" />
            ${
              leapY < -15
                ? `<!-- Outstretched Heroic Wings in Backlight! -->
                   <path d="M-18,-128 C-56,-184 -102,-196 -124,-176 C-92,-144 -54,-124 -16,-116 Z" fill="#8ca8d6" stroke="#fffbe6" stroke-width="3" />`
                : `<path d="M-14,-120 Q6,-108 24,-102" fill="none" stroke="#fff8d6" stroke-width="3" />`
            }
          </g>
          ${leapY > -15 ? `<line x1="-16" y1="${f1(-98 + bob)}" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#e09f3e" stroke-width="3.2" />` : ''}
        </g>`;
      break;
    }

    // =========================================================================
    // 10: RETRO OCCULT PRINT - 老照片单色加网点与错版套印 (CMY Misregistration!)
    // =========================================================================
    case 10: {
      const [px1, py1] = pedalXY(0, -36, 14, cRad, 0);
      const shape = `
        ${spokedWheel(-54, -36, 35, wDeg, '#2c1e12', 2.8, 8)}
        ${spokedWheel(54, -36, 35, wDeg, '#2c1e12', 2.8, 8)}
        <path d="M-54,-36 L0,-36 L36,-78 L-26,-78 Z M36,-78 L54,-36 M36,-88 L22,-88" fill="none" stroke="#2c1e12" stroke-width="2.8" />
        <ellipse cx="-18" cy="-110" rx="30" ry="20" fill="url(#pat-halftone-sepia)" stroke="#2c1e12" stroke-width="2.4" />
        <path d="M0,-120 L14,-164 C22,-172 34,-168 34,-158 L78,-152 C68,-138 46,-138 30,-148 L10,-112"
              fill="#dfd0b8" stroke="#2c1e12" stroke-width="2.4" />
        <line x1="-14" y1="-92" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#2c1e12" stroke-width="2.6" />`;
      inner = `
        <g>
          <!-- Misregistered Cyan & Crimson Print Plates -->
          <g transform="translate(-3.5, 2)" opacity="0.35" stroke="#1d6f8a">${shape}</g>
          <g transform="translate(3.5, -2)" opacity="0.35" stroke="#a62c2b">${shape}</g>
          ${shape}
          ${hasLetter ? `<g transform="translate(52,-96) scale(0.42)">${renderWorldLetter(10, { stamped })}</g>` : ''}
          ${origamiFish(34, -90, spd, u, 'line', '#a62c2b', '#2c1e12')}
        </g>`;
      break;
    }

    // =========================================================================
    // 11: INDUSTRIAL TECH - 模块化工装护具，自行车当设备贴编号与警示标，可装备头盔护目镜
    // =========================================================================
    case 11: {
      const [px1, py1] = pedalXY(0, -38, 15, cRad, 0);
      const armored = Boolean(opts.armored);
      inner = `
        <g>
          <!-- Heavy Modular Cargo Utility Rig Wheels -->
          ${spokedWheel(-60, -38, 38, wDeg, '#1a1d20', 6, 4, 'rgba(40,45,50,0.25)')}
          ${spokedWheel(60, -38, 38, wDeg, '#1a1d20', 6, 4, 'rgba(40,45,50,0.25)')}
          <circle cx="-60" cy="-38" r="14" fill="none" stroke="#f5b800" stroke-width="2.5" />
          <circle cx="60" cy="-38" r="14" fill="none" stroke="#f5b800" stroke-width="2.5" />
          <!-- Angular Truss Equipment Frame + Serial Code -->
          <polygon points="-60,-38 2,-38 44,-84 -24,-84" fill="rgba(245,184,0,0.15)" stroke="#22262a" stroke-width="5" />
          <rect x="-18" y="-88" width="46" height="11" fill="#f5b800" stroke="#181a1d" stroke-width="1.5" />
          <text x="5" y="-80" text-anchor="middle" font-size="8" font-family="monospace" font-weight="900" fill="#111">UNIT-77</text>
          <line x1="44" y1="-84" x2="60" y2="-38" stroke="#22262a" stroke-width="5" />
          <rect x="44" y="-102" width="32" height="22" fill="#2c3138" stroke="#f5b800" stroke-width="2" />
          ${hasLetter ? `<g transform="translate(60,-106) scale(0.42)">${renderWorldLetter(11, { stamped })}</g>` : ''}
          ${origamiFish(40, -104, spd, u, 'line', '#f5b800', '#181a1d')}
          <!-- Pelican in Modular Techwear Vest -->
          <g transform="translate(0,${f1(bob)})">
            <polygon points="-54,-114 -32,-138 6,-134 14,-112 -14,-96 -48,-98" fill="#e4e7eb" stroke="#1a1d20" stroke-width="2.5" />
            <!-- Modular Tactical Vest -->
            <polygon points="-32,-136 4,-133 8,-102 -26,-102" fill="#2b3036" stroke="#f5b800" stroke-width="2" />
            ${armored ? `<line x1="-26" y1="-118" x2="6" y2="-118" stroke="#39ff88" stroke-width="3.5" />` : ''}
            <path d="M4,-126 L16,-168 L34,-168 L82,-158 L74,-144 L30,-150 L14,-116 Z" fill="#e4e7eb" stroke="#1a1d20" stroke-width="2.5" />
            ${
              armored
                ? `<!-- Equipped Helmet + Tactical Goggles! -->
                   <path d="M10,-172 L38,-172 L34,-186 L14,-184 Z" fill="#f5b800" stroke="#111" stroke-width="2" />
                   <rect x="20" y="-171" width="17" height="7" rx="2" fill="#00f0ff" stroke="#111" stroke-width="1.5" />`
                : `<circle cx="25" cy="-164" r="2.5" fill="#111" />`
            }
          </g>
          <line x1="-12" y1="${f1(-98 + bob)}" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#f5b800" stroke-width="4" />
        </g>`;
      break;
    }

    // =========================================================================
    // 12: BLUEPRINT - 蓝底白线三视图/爆炸编号与随骑行伸缩的尺寸线
    // =========================================================================
    case 12: {
      const [px1, py1] = pedalXY(0, -38, 15, cRad, 0);
      const explode = opts.explode ?? 0;
      inner = `
        <g stroke="#ffffff" fill="none">
          <!-- Centerline crosshairs -->
          <line x1="-110" y1="-38" x2="110" y2="-38" stroke="#6ec1ff" stroke-width="1" stroke-dasharray="10 4 2 4" />
          <g transform="translate(${f1(-explode * 18)},0)">
            ${spokedWheel(-58, -38, 38, wDeg, '#ffffff', 2, 8)}
          </g>
          <g transform="translate(${f1(explode * 18)},0)">
            ${spokedWheel(58, -38, 38, wDeg, '#ffffff', 2, 8)}
          </g>
          <path d="M-58,-38 L0,-38 L40,-82 L-28,-82 Z M40,-82 L58,-38 M40,-82 L34,-102 L22,-102" stroke-width="2" />
          ${hasLetter ? `<g transform="translate(56,-102) scale(0.42)">${renderWorldLetter(12, { stamped })}</g>` : ''}
          ${origamiFish(34, -102, spd, u, 'line', '#6ec1ff', '#ffffff')}
          <!-- Orthographic Technical Pelican Wireframe -->
          <g transform="translate(0,${f1(bob - explode * 22)})">
            <ellipse cx="-20" cy="-115" rx="31" ry="21" stroke-width="2" />
            <line x1="-55" y1="-115" x2="15" y2="-115" stroke="#6ec1ff" stroke-width="0.9" stroke-dasharray="4 3" />
            <path d="M2,-124 L16,-168 C24,-176 36,-172 36,-162 L84,-156 L76,-144 L32,-150 L12,-114" stroke-width="2" />
            <circle cx="24" cy="-164" r="3" />
            <!-- Part Callout Leader Bubbles -->
            <line x1="62" y1="-156" x2="86" y2="-184" stroke="#8fd0ff" stroke-width="1.2" />
            <circle cx="93" cy="-190" r="9" stroke="#8fd0ff" stroke-width="1.2" />
            <text x="93" y="-187" text-anchor="middle" font-size="9" fill="#ffffff" stroke="none" font-family="monospace">05</text>
          </g>
          <line x1="-16" y1="-95" x2="${f1(px1)}" y2="${f1(py1)}" stroke-width="1.8" />
          <!-- Dynamic Wheelbase Dimension Line -->
          <line x1="-58" y1="16" x2="58" y2="16" stroke="#8fd0ff" stroke-width="1.2" />
          <line x1="-58" y1="-2" x2="-58" y2="22" stroke="#8fd0ff" stroke-width="1" />
          <line x1="58" y1="-2" x2="58" y2="22" stroke="#8fd0ff" stroke-width="1" />
          <text x="0" y="12" text-anchor="middle" font-size="10" fill="#ffffff" stroke="none" font-family="monospace">1160±2</text>
        </g>`;
      break;
    }

    // =========================================================================
    // 13: CHINESE INK PAINTING - 几笔浓淡墨线，翅尖带飞白，车轮是一笔画成的圆
    // =========================================================================
    case 13: {
      const [px1, py1] = pedalXY(0, -34, 13, cRad, 0);
      inner = `
        <g filter="url(#flt-ink-wash)">
          <!-- Enso One-Stroke Brush Wheels -->
          <g transform="translate(-52,-34) rotate(${f1(wDeg)})">
            <path d="M0,-33 A33,33 0 1,1 -12,-31" fill="none" stroke="#1b1917" stroke-width="4.2" stroke-linecap="round" />
          </g>
          <g transform="translate(52,-34) rotate(${f1(wDeg)})">
            <path d="M0,-33 A33,33 0 1,1 -10,-31" fill="none" stroke="#1b1917" stroke-width="4.2" stroke-linecap="round" />
          </g>
          <!-- Minimalist Bamboo-Brush Frame -->
          <path d="M-52,-34 Q-20,-40 0,-34 L34,-76 L-24,-74 M34,-76 L52,-34" fill="none" stroke="#3c3832" stroke-width="3.2" stroke-linecap="round" />
          ${hasLetter ? `<g transform="translate(48,-90) scale(0.4)">${renderWorldLetter(13, { stamped })}</g>` : ''}
          ${origamiFish(32, -82, spd, u, 'ink')}
          <!-- Boneless Ink-Wash Body + Dry-Brush Feibai Wingtips -->
          <g transform="translate(0,${f1(bob)})">
            <path d="M-56,-106 C-38,-132 -2,-130 8,-112 C4,-94 -32,-92 -56,-106 Z" fill="rgba(28,26,23,0.42)" />
            <!-- Dry-brush flying white streaks -->
            <path d="M-20,-118 C-44,-122 -66,-116 -84,-108 M-24,-112 C-48,-114 -68,-106 -80,-100"
                  fill="none" stroke="#161412" stroke-width="2.4" stroke-dasharray="18 3 9 2" stroke-linecap="round" />
            <path d="M2,-115 C8,-140 12,-156 22,-162 C38,-160 66,-156 74,-152 C60,-140 38,-142 26,-150"
                  fill="none" stroke="#181614" stroke-width="3.8" stroke-linecap="round" />
            <circle cx="24" cy="-158" r="2.4" fill="#111" />
          </g>
          <line x1="-12" y1="-92" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#2c2823" stroke-width="2.8" stroke-linecap="round" />
        </g>`;
      break;
    }

    // =========================================================================
    // 14: UKIYO-E (浮世绘) - 木版画线条平涂套色，以蓝色为主，戴斗笠
    // =========================================================================
    case 14: {
      const [px1, py1] = pedalXY(0, -36, 14, cRad, 0);
      inner = `
        <g>
          ${spokedWheel(-54, -36, 35, wDeg, '#172a45', 3.4, 8, 'rgba(237,218,184,0.28)')}
          ${spokedWheel(54, -36, 35, wDeg, '#172a45', 3.4, 8, 'rgba(237,218,184,0.28)')}
          <path d="M-54,-36 L0,-36 L36,-78 L-26,-78 Z M36,-78 L54,-36 M36,-78 L32,-96 L20,-96"
                fill="none" stroke="#172a45" stroke-width="3.5" />
          ${hasLetter ? `<g transform="translate(52,-98) scale(0.42)">${renderWorldLetter(14, { stamped })}</g>` : ''}
          ${origamiFish(32, -96, spd, u, 'line', '#2b5b84', '#172a45')}
          <g transform="translate(0,${f1(bob)})">
            <!-- Prussian Blue Courier Haori & Woodblock Registration Offset -->
            <path d="M-52,-112 C-38,-138 -2,-138 10,-118 L-6,-94 L-44,-96 Z" fill="#264e78" stroke="#132033" stroke-width="2.8" />
            <path d="M-40,-122 L-10,-122 L-16,-102 L-44,-104 Z" fill="#4f7ea8" />
            <path d="M4,-120 L16,-162 C24,-168 34,-166 36,-156 L78,-150 C68,-136 44,-138 30,-148 L12,-112 Z"
                  fill="#f3ead8" stroke="#132033" stroke-width="2.6" />
            <!-- Edo Woven Straw Hat (Sandogasa) -->
            <polygon points="-4,-166 24,-184 52,-166" fill="#d9b26f" stroke="#132033" stroke-width="2.6" />
            <line x1="10" y1="-175" x2="38" y2="-175" stroke="#8c6239" stroke-width="1.6" />
          </g>
          <line x1="-14" y1="-94" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#c84b31" stroke-width="3.2" />
        </g>`;
      break;
    }

    // =========================================================================
    // 15: PAPER CUT - 白纸剪成，边缘剪刀切口，翻面时背面空白！
    // =========================================================================
    case 15: {
      const flipCos = opts.flipCos ?? 1; // when < 0, flipped showing blank unprinted reverse!
      const isBack = flipCos < 0;
      const sx = Math.abs(flipCos) < 0.08 ? (flipCos < 0 ? -0.08 : 0.08) : flipCos;
      const [px1, py1] = pedalXY(0, -36, 14, cRad, 0);
      inner = `
        <g transform="scale(${f1(sx)}, 1)" filter="url(#flt-papercut-shadow)">
          <!-- Angular Scissor-Snip White Paper Wheels -->
          <polygon points="-54,-72 -29,-61 -18,-36 -29,-11 -54,0 -79,-11 -90,-36 -79,-61" fill="#ffffff" stroke="#e6dfd5" stroke-width="1.5" />
          <polygon points="-54,-56 -40,-50 -34,-36 -40,-22 -54,-16 -68,-22 -74,-36 -68,-50" fill="${isBack ? '#ffffff' : '#f2e9dc'}" />
          <polygon points="54,-72 79,-61 90,-36 79,-11 54,0 29,-11 18,-36 29,-61" fill="#ffffff" stroke="#e6dfd5" stroke-width="1.5" />
          <polygon points="54,-56 68,-50 74,-36 68,-22 54,-16 40,-22 34,-36 40,-50" fill="${isBack ? '#ffffff' : '#f2e9dc'}" />
          <!-- Paper Strip Frame -->
          <path d="M-54,-36 L0,-36 L38,-80 L-26,-80 Z M38,-80 L54,-36" fill="none" stroke="#ffffff" stroke-width="6" />
          ${hasLetter && !isBack ? `<g transform="translate(54,-98) scale(0.42)">${renderWorldLetter(15, { stamped, hasPaw: opts.hasPaw })}</g>` : ''}
          <!-- Scissor-Cut Faceted White Paper Pelican -->
          <polygon points="-62,-112 -36,-138 4,-134 16,-168 36,-172 84,-158 72,-142 32,-148 14,-110 -16,-94 -50,-96"
                   fill="${isBack ? '#f8f5f0' : '#ffffff'}" stroke="#ddd4c8" stroke-width="1.6" />
          ${
            isBack
              ? `<!-- Completely Blank Paper Backside (only subtle paper fold crease!) -->
                 <line x1="-22" y1="-132" x2="12" y2="-106" stroke="#e5ddd2" stroke-width="1.4" stroke-dasharray="5 3" />`
              : `<!-- Cut-paper decorative wing notches & eye hole -->
                 <polygon points="-38,-120 -18,-128 -6,-116 -24,-108" fill="#f7efe6" />
                 <circle cx="26" cy="-163" r="3" fill="#3a2e39" />
                 ${origamiFish(36, -86, spd, u, 'line', '#ffffff', '#d8cfc4')}`
          }
          <line x1="-14" y1="-94" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#ffffff" stroke-width="4.5" />
        </g>`;
      break;
    }

    // =========================================================================
    // 16: IMPRESSIONISM - 短笔触堆出的轮廓，在光斑里忽明忽暗
    // =========================================================================
    case 16: {
      const shimmer = 0.85 + 0.15 * Math.sin(u * 8);
      inner = `
        <g opacity="${f1(shimmer)}">
          <!-- Oil Brushstroke Dab Wheels -->
          <circle cx="-54" cy="-36" r="34" fill="none" stroke="#5c7a99" stroke-width="5" stroke-dasharray="11 6" />
          <circle cx="54" cy="-36" r="34" fill="none" stroke="#6f8f72" stroke-width="5" stroke-dasharray="10 7" />
          <path d="M-54,-36 L0,-36 L38,-78 L-24,-78 Z M38,-78 L54,-36" fill="none" stroke="#d4a373" stroke-width="4.5" stroke-dasharray="12 4" />
          ${hasLetter ? `<g transform="translate(52,-96) scale(0.42)">${renderWorldLetter(16, { stamped })}</g>` : ''}
          <!-- Clustered Oil-Paint Dab Pelican -->
          <g transform="translate(0,${f1(bob)})">
            <ellipse cx="-26" cy="-114" rx="18" ry="9" transform="rotate(-14 -26 -114)" fill="#fefae0" />
            <ellipse cx="-10" cy="-120" rx="17" ry="8" transform="rotate(-8 -10 -120)" fill="#e9edc9" />
            <ellipse cx="-22" cy="-104" rx="19" ry="8" fill="#ccd5ae" />
            <ellipse cx="-34" cy="-122" rx="14" ry="7" fill="#fff3b0" />
            <ellipse cx="10" cy="-142" rx="8" ry="18" transform="rotate(14 10 -142)" fill="#fefae0" />
            <ellipse cx="22" cy="-166" rx="15" ry="12" fill="#fffdf0" />
            <ellipse cx="52" cy="-157" rx="24" ry="8" transform="rotate(6 52 -157)" fill="#f4a261" />
            <ellipse cx="48" cy="-150" rx="18" ry="6" fill="#e9c46a" />
            <circle cx="25" cy="-168" r="2.8" fill="#3d405b" />
          </g>
        </g>`;
      break;
    }

    // =========================================================================
    // 17: POP ART - 粗黑轮廓，高饱和红黄蓝与网点阴影 (supports Warhol 4-color palettes!)
    // =========================================================================
    case 17: {
      const pal = opts.popPalette || { body: '#ffffff', beak: '#ffe100', bike: '#ff1e56', dot: 'url(#pat-halftone-cyan)' };
      const [px1, py1] = pedalXY(0, -38, 15, cRad, 0);
      inner = `
        <g>
          ${spokedWheel(-56, -38, 36, wDeg, '#111111', 5, 6, pal.dot)}
          ${spokedWheel(56, -38, 36, wDeg, '#111111', 5, 6, pal.dot)}
          <path d="M-56,-38 L0,-38 L40,-82 L-26,-82 Z M40,-82 L56,-38 M40,-82 L34,-102 L22,-102"
                fill="none" stroke="${pal.bike}" stroke-width="6.5" stroke-linecap="round" />
          <path d="M-56,-38 L0,-38 L40,-82 L-26,-82 Z M40,-82 L56,-38"
                fill="none" stroke="#111111" stroke-width="2.4" />
          ${hasLetter ? `<g transform="translate(56,-102) scale(0.45)">${renderWorldLetter(17, { stamped })}</g>` : ''}
          ${origamiFish(34, -104, spd, u, 'line', pal.beak, '#111111')}
          <g transform="translate(0,${f1(bob)})">
            <ellipse cx="-20" cy="-116" rx="33" ry="23" fill="${pal.body}" stroke="#111111" stroke-width="4.5" />
            <ellipse cx="-20" cy="-112" rx="28" ry="16" fill="url(#pat-halftone-red)" />
            <path d="M2,-124 L16,-168 C24,-178 38,-174 38,-162 L86,-155 C74,-136 46,-138 32,-150 L12,-114 Z"
                  fill="${pal.body}" stroke="#111111" stroke-width="4.5" stroke-linejoin="round" />
            <path d="M36,-163 L86,-155 C74,-136 46,-138 32,-150 Z" fill="${pal.beak}" stroke="#111111" stroke-width="4" />
            <circle cx="25" cy="-166" r="3.6" fill="#111111" />
          </g>
          <line x1="-14" y1="-95" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#111111" stroke-width="5" />
        </g>`;
      break;
    }

    // =========================================================================
    // 18: GRAFFITI - 喷漆描边、高光、轮廓喷溅与油漆滴落
    // =========================================================================
    case 18: {
      const [px1, py1] = pedalXY(0, -38, 15, cRad, 0);
      inner = `
        <g>
          <!-- Neon Overspray Aura & Splatter Dots -->
          <circle cx="-22" cy="-124" r="46" fill="#ff2e93" opacity="0.24" />
          <circle cx="48" cy="-154" r="24" fill="#39ff88" opacity="0.24" />
          <circle cx="-68" cy="-136" r="4" fill="#39ff88" /><circle cx="88" cy="-170" r="3.5" fill="#ffde00" />
          <circle cx="-48" cy="-84" r="3" fill="#ff2e93" /><circle cx="72" cy="-126" r="4.5" fill="#00e5ff" />
          ${spokedWheel(-58, -38, 37, wDeg, '#39ff88', 5, 5)}
          ${spokedWheel(58, -38, 37, wDeg, '#ff2e93', 5, 5)}
          <path d="M-58,-38 L0,-38 L40,-84 L-26,-84 Z M40,-84 L58,-38" fill="none" stroke="#ffde00" stroke-width="5.5" filter="url(#flt-spray)" />
          ${hasLetter ? `<g transform="translate(56,-102) scale(0.44)">${renderWorldLetter(18, { stamped })}</g>` : ''}
          ${origamiFish(38, -98, spd, u, 'line', '#39ff88', '#111111')}
          <g transform="translate(0,${f1(bob)})">
            <path d="M-56,-116 C-42,-144 -2,-144 10,-122 L20,-170 C28,-178 40,-174 40,-162 L88,-154 C76,-136 48,-138 32,-150 L12,-112 L-48,-98 Z"
                  fill="#00e5ff" stroke="#111111" stroke-width="5" filter="url(#flt-spray)" />
            <!-- Dripping Paint Streaks -->
            <path d="M-36,-100 V-82 M-18,-98 V-76 M54,-142 V-124" stroke="#00e5ff" stroke-width="3.5" stroke-linecap="round" />
            <!-- Fat-Cap White Gloss Highlight -->
            <path d="M-42,-130 Q-18,-138 0,-126 M44,-160 L76,-155" fill="none" stroke="#ffffff" stroke-width="3" stroke-linecap="round" />
            <text x="24" y="-162" font-size="11" font-weight="900" fill="#111">✖</text>
          </g>
          <line x1="-14" y1="-96" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#ff2e93" stroke-width="5" />
        </g>`;
      break;
    }

    // =========================================================================
    // 19: PIXEL ART - 16-bit 像素小人，只有 4 帧一顿一顿的动画！
    // =========================================================================
    case 19: {
      const pFrame = Math.floor(u * 6) % 4;
      const pyOff = pFrame % 2 === 0 ? 0 : -6;
      const legShift = (pFrame - 1) * 6;
      inner = `
        <g shape-rendering="crispEdges" transform="translate(0,${pyOff})">
          <!-- Pixel Wheels (6x6 grid blocks!) -->
          <rect x="-72" y="-54" width="36" height="36" fill="none" stroke="#181425" stroke-width="6" />
          <rect x="-66" y="-48" width="24" height="24" fill="none" stroke="#8b9bb4" stroke-width="6" />
          <rect x="36" y="-54" width="36" height="36" fill="none" stroke="#181425" stroke-width="6" />
          <rect x="42" y="-48" width="24" height="24" fill="none" stroke="#8b9bb4" stroke-width="6" />
          <!-- Pixel Bike Frame -->
          <rect x="-54" y="-42" width="54" height="6" fill="#e43b44" />
          <rect x="-30" y="-78" width="60" height="6" fill="#e43b44" />
          <rect x="30" y="-96" width="6" height="48" fill="#e43b44" />
          ${hasLetter ? `<g transform="translate(52,-96) scale(0.45)">${renderWorldLetter(19, { stamped })}</g>` : ''}
          ${origamiFish(30, -96, spd, u, 'pixel')}
          <!-- Pixel Pelican Sprite -->
          <rect x="-42" y="-120" width="48" height="30" fill="#ffffff" stroke="#181425" stroke-width="4" />
          <rect x="0" y="-162" width="24" height="48" fill="#ffffff" stroke="#181425" stroke-width="4" />
          <rect x="12" y="-168" width="18" height="18" fill="#ffffff" stroke="#181425" stroke-width="4" />
          <rect x="20" y="-164" width="6" height="6" fill="#181425" />
          <rect x="30" y="-162" width="42" height="18" fill="#feae34" stroke="#181425" stroke-width="4" />
          <!-- Quantized Pixel Pedal Leg -->
          <rect x="${-12 + legShift}" y="-90" width="10" height="36" fill="#feae34" />
        </g>`;
      break;
    }

    // =========================================================================
    // 20: CYBERPUNK - 霓虹描边，发光护目镜，无轮毂发光轮圈
    // =========================================================================
    case 20: {
      const [px1, py1] = pedalXY(0, -38, 15, cRad, 0);
      const lookUp = opts.lookUp ? -24 : 0;
      inner = `
        <g filter="url(#flt-glow)">
          <!-- Hubless Tron Neon Rims -->
          <circle cx="-60" cy="-38" r="37" fill="none" stroke="#00f0ff" stroke-width="5" />
          <circle cx="-60" cy="-38" r="28" fill="none" stroke="#ff2a85" stroke-width="2" stroke-dasharray="18 8" transform="rotate(${f1(wDeg)} -60 -38)" />
          <circle cx="60" cy="-38" r="37" fill="none" stroke="#00f0ff" stroke-width="5" />
          <circle cx="60" cy="-38" r="28" fill="none" stroke="#ff2a85" stroke-width="2" stroke-dasharray="18 8" transform="rotate(${f1(wDeg)} 60 -38)" />
          <!-- Cyber Chassis -->
          <polygon points="-60,-38 4,-38 46,-84 -24,-84" fill="#0b0f1c" stroke="#00f0ff" stroke-width="3" />
          <line x1="46" y1="-84" x2="60" y2="-38" stroke="#ff2a85" stroke-width="3.5" />
          ${hasLetter ? `<g transform="translate(58,-102) scale(0.42)">${renderWorldLetter(20, { stamped })}</g>` : ''}
          ${origamiFish(40, -96, spd, u, 'line', '#00f0ff', '#ff2a85')}
          <g transform="translate(0,${f1(bob)})">
            <path d="M-54,-114 C-40,-140 -2,-140 10,-120 L-10,-96 L-48,-98 Z" fill="#101528" stroke="#00f0ff" stroke-width="2.6" />
            <g transform="translate(10,-124) rotate(${lookUp})">
              <path d="M-4,0 L8,-44 C16,-52 28,-48 28,-38 L74,-32 L66,-18 L22,-24 L4,10 Z" fill="#101528" stroke="#ff2a85" stroke-width="2.6" />
              <!-- Glowing Cyber Visor Goggles -->
              <rect x="12" y="-45" width="18" height="7" rx="2" fill="#00f0ff" />
            </g>
          </g>
          <line x1="-12" y1="-96" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#00f0ff" stroke-width="3" />
        </g>`;
      break;
    }

    // =========================================================================
    // 21: VAPORWAVE - 大理石雕塑质感 + 青紫线框网格
    // =========================================================================
    case 21: {
      const [px1, py1] = pedalXY(0, -38, 15, cRad, 0);
      inner = `
        <g>
          ${spokedWheel(-56, -38, 36, wDeg, '#01cdfe', 2.4, 8)}
          ${spokedWheel(56, -38, 36, wDeg, '#ff71ce', 2.4, 8)}
          <path d="M-56,-38 L0,-38 L38,-82 L-26,-82 Z M38,-82 L56,-38" fill="none" stroke="#01cdfe" stroke-width="2.4" />
          ${hasLetter ? `<g transform="translate(54,-102) scale(0.42)">${renderWorldLetter(21, { stamped })}</g>` : ''}
          ${origamiFish(36, -92, spd, u, 'line', '#ff71ce', '#01cdfe')}
          <!-- Faceted Carrara Marble + Cyan Wireframe Mesh Pelican -->
          <g transform="translate(0,${f1(bob)})">
            <polygon points="-56,-112 -32,-138 6,-132 18,-170 36,-172 84,-158 70,-142 30,-148 12,-110 -18,-96"
                     fill="#ece8ef" stroke="#01cdfe" stroke-width="1.8" />
            <!-- Low-poly marble triangulation lines -->
            <path d="M-56,-112 L-18,-96 M-32,-138 L-18,-96 M-32,-138 L12,-110 M6,-132 L12,-110 M18,-170 L30,-148 M36,-172 L30,-148 M36,-172 L70,-142"
                  fill="none" stroke="#b967ff" stroke-width="1.2" opacity="0.8" />
          </g>
          <line x1="-14" y1="-96" x2="${f1(px1)}" y2="${f1(py1)}" stroke="#ff71ce" stroke-width="2.5" />
        </g>`;
      break;
    }

    // =========================================================================
    // 22: GLITCH ART - 像素块与错位 RGB 通道组成，时不时掉帧！
    // =========================================================================
    case 22:
    default: {
      const qU = Math.floor(u * 7) / 7;
      const gShift = (hash01(Math.floor(u * 14)) - 0.5) * 22;
      const blockPelican = (col) => `
        <rect x="-72" y="-58" width="36" height="36" fill="none" stroke="${col}" stroke-width="4" />
        <rect x="36" y="-58" width="36" height="36" fill="none" stroke="${col}" stroke-width="4" />
        <line x1="-54" y1="-40" x2="42" y2="-82" stroke="${col}" stroke-width="4" />
        <rect x="-46" y="-128" width="54" height="26" fill="${col}" opacity="0.72" />
        <rect x="4" y="-172" width="24" height="52" fill="${col}" opacity="0.72" />
        <rect x="28" y="-166" width="52" height="16" fill="${col}" opacity="0.78" />`;
      inner = `
        <g>
          <g transform="translate(${f1(-7 + gShift * 0.5)}, -3)">${blockPelican('#ff0044')}</g>
          <g transform="translate(${f1(7 - gShift * 0.5)}, 3)">${blockPelican('#0066ff')}</g>
          <g transform="translate(${f1(gShift * 0.2)}, 0)">${blockPelican('#00ff88')}</g>
          ${hasLetter ? `<g transform="translate(56,-102) scale(0.45)">${renderWorldLetter(22, { stamped, garbled: opts.garbled })}</g>` : ''}
          ${origamiFish(36, -96, spd, qU, 'pixel')}
        </g>`;
      break;
    }
  }

  return `<g transform="scale(${f1(scale)})">${inner}</g>`;
}
