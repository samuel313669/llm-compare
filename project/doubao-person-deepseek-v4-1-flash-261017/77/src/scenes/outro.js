// 片尾：送达 (137–149 s, local 0–12 s)
// Back on the blank sketchbook sheet. The plain line-drawn pelican returns, the envelope
// opens like a journey map of 22 postmarks, the recipient unfolds as “你”, the letter
// unfolds with one line, and all 22 pelicans ride in from the four sides for a group photo.
import {
  clamp, norm, lerp, easeOutCubic, easeInOutCubic, easeOutBack, smoothstep, pulseWindow, key,
} from '../lib/anim.js';
import { polar, boatEgg, sparkle, starPts } from '../lib/svg.js';
import { WORLD_META } from '../worlds/meta.js';
import { stampMarkup } from './stamps.js';
import { miniPelicanMarkup, MINI_COUNT } from './pelican-minis.js';
import {
  naivePelicanMarkup, naiveBasketBack, naiveBasketFront,
} from './naive-pelican.js';

const OUTRO_DURATION = 12;
const BELL_T = 11.0;
const FREEZE_T = 11.25;

// Fixed group-photo positions. Left side = worlds 01–11, right side = 12–22 (two rows each).
const LEFT_TOP_X = [82, 172, 262, 352, 442, 532];
const LEFT_BOT_X = [118, 218, 318, 418, 518];
const RIGHT_TOP_X = [1388, 1478, 1568, 1658, 1748, 1838];
const RIGHT_BOT_X = [1402, 1502, 1602, 1702, 1802];

function targetFor(index) {
  if (index < 11) {
    return index < 6
      ? { x: LEFT_TOP_X[index], y: 486, row: 0, side: -1 }
      : { x: LEFT_BOT_X[index - 6], y: 746, row: 1, side: -1 };
  }
  const j = index - 11;
  return j < 6
    ? { x: RIGHT_TOP_X[j], y: 486, row: 0, side: 1 }
    : { x: RIGHT_BOT_X[j - 6], y: 746, row: 1, side: 1 };
}

// Arrival order interleaves left/right so both wings fill together.
function arrivalOrderIndex(index) {
  return index % 2 === 0 ? index / 2 : 11 + (index - 1) / 2;
}

function arcPath(cx, cy, r, a0, a1) {
  const p0 = polar(cx, cy, r, a0);
  const p1 = polar(cx, cy, r, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M${p0.x} ${p0.y} A${r} ${r} 0 ${large} 1 ${p1.x} ${p1.y}`;
}

// --- Map of the 22 postmarks on the big envelope (local envelope coordinates) ---
function buildStampLayout() {
  const layout = new Array(22);
  let idx = 0;
  for (let r = 0; r < 4; r++) {
    const cols = r % 2 === 0 ? 6 : 5;
    const cy = -195 + r * 104;
    for (let c = 0; c < cols; c++) {
      const cc = r % 2 === 0 ? c : cols - 1 - c; // serpentine fill
      const cx = -430 + cc * 106 + (cols === 5 ? 53 : 0);
      layout[idx] = { cx, cy };
      idx++;
    }
  }
  return layout;
}
const STAMP_LAYOUT = buildStampLayout();
const ROUTE_D = STAMP_LAYOUT.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.cx} ${p.cy}`).join(' ');

// --- Held-envelope 22-stamp miniature border ---
function heldStampsMarkup() {
  const cells = [];
  for (let i = 0; i < 22; i++) {
    const col = i % 11;
    const row = Math.floor(i / 11);
    const x = -289 + col * 26.3;
    const y = row === 0 ? -102 : -64;
    cells.push(`<g transform="translate(${x} ${y}) scale(0.235)">${stampMarkup(i)}</g>`);
  }
  return cells.join('');
}

function foldTagMarkup() {
  return STAMP_LAYOUT.map((p, i) => {
    const boat = WORLD_META[i].boat;
    return `<g class="outro-coord" data-coord="${i}" transform="translate(${p.cx - 25} ${p.cy + 49})" opacity="0">
      <path d="M0 2 L18 2 L14 8 L4 8 Z M0 2 L9 -7 L18 2" fill="none" stroke="#9a7a3e" stroke-width="1.2" stroke-linejoin="round"/>
      <text x="22" y="7" font-family="Consolas, monospace" font-size="10.5" fill="#7e6a45">${boat.x},${boat.y}</text>
    </g>`;
  }).join('');
}

export const outroScene = {
  build(root) {
    const stampZoomMarkup = STAMP_LAYOUT.map((p, i) => `
      <g class="outro-stamp" data-stamp="${i}" transform="translate(${p.cx} ${p.cy}) scale(0.86)">
        <rect x="-48" y="-48" width="96" height="96" rx="8" fill="none" stroke="#e2b14a" stroke-width="5" class="stamp-glow" opacity="0"/>
        <rect x="-48" y="-48" width="96" height="96" rx="8" fill="#fffaf0" opacity="0" class="stamp-paper"/>
        <g class="stamp-art">${stampMarkup(i)}</g>
      </g>`).join('');

    const minisMarkup = Array.from({ length: 22 }, (_, i) => {
      const tgt = targetFor(i);
      return `
        <g class="mini-slot" data-mini="${i}" data-side="${tgt.side}" opacity="0">
          <ellipse class="mini-shadow" cx="0" cy="4" rx="46" ry="7" fill="#8e7d63" opacity="0.22"/>
          <g class="mini-speed" opacity="0" stroke="#9a8768" stroke-width="4.5" stroke-linecap="round">
            <path d="M-118 -104 H-82 M-126 -82 H-84 M-116 -60 H-86"/>
          </g>
          <g transform="scale(0.82)">${miniPelicanMarkup(i)}</g>
        </g>`;
    }).join('');

    const badgesMarkup = Array.from({ length: 22 }, (_, i) => {
      const tgt = targetFor(i);
      const meta = WORLD_META[i];
      return `<g class="mini-badge" data-badge="${i}" transform="translate(${tgt.x} ${tgt.y + 22})" opacity="0">
        <circle r="13" fill="#faf3e3" stroke="${meta.uiColor}" stroke-width="5"/>
        <text y="3.5" text-anchor="middle" font-family="Consolas, monospace" font-size="9.5" font-weight="700" fill="#2b251d">${String(i + 1).padStart(2, '0')}</text>
      </g>`;
    }).join('');

    const ringMarkup = Array.from({ length: 22 }, (_, i) => {
      const span = 360 / 22;
      const a0 = -90 + i * span + 1.25;
      const a1 = a0 + span - 2.5;
      return `<path class="ring-seg" data-ring="${i}" d="${arcPath(960, 128, 94, a0, a1)}"
        fill="none" stroke="${WORLD_META[i].uiColor}" stroke-width="15" opacity="0"/>`;
    }).join('');

    const rippleMarkup = Array.from({ length: 22 }, (_, i) => {
      const tgt = targetFor(i);
      return `<circle class="bell-ripple" data-ripple="${i}" cx="${tgt.x}" cy="${tgt.y - 72}" r="20"
        fill="none" stroke="#c99a3f" stroke-width="4" opacity="0"/>`;
    }).join('');

    const miniStampsForRide = Array.from({ length: 22 }, (_, i) =>
      `<circle cx="${-49 + (i % 11) * 9.8}" cy="${i < 11 ? -8 : 8}" r="3.2" fill="${WORLD_META[i].uiColor}" stroke="#7b6a4f" stroke-width="0.8"/>`
    ).join('');

    const groundMarksMarkup = Array.from({ length: 18 }, (_, i) => {
      const x = 90 + i * 104;
      const y = 944 + (i % 3) * 9;
      const w = 22 + (i % 4) * 10;
      return `<line data-oground="${i}" data-gx="${x}" data-gy="${y}" x1="0" y1="0" x2="${w}" y2="0" stroke="#b9a88c" stroke-width="3.2" stroke-linecap="round"/>`;
    }).join('');

    const ringDefs = '';

    root.innerHTML = `
      <defs>
        <filter id="out-paper-tex" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" seed="19" stitchTiles="stitch" result="n"/>
          <feColorMatrix in="n" type="saturate" values="0" result="g"/>
          <feComponentTransfer in="g">
            <feFuncR type="linear" slope="0.42" intercept="0.45"/>
            <feFuncG type="linear" slope="0.38" intercept="0.42"/>
            <feFuncB type="linear" slope="0.30" intercept="0.36"/>
            <feFuncA type="linear" slope="0.10"/>
          </feComponentTransfer>
        </filter>
        <radialGradient id="out-vignette" cx="50%" cy="46%" r="72%">
          <stop offset="0.55" stop-color="#b5a583" stop-opacity="0"/>
          <stop offset="1" stop-color="#9b8865" stop-opacity="0.34"/>
        </radialGradient>
        <pattern id="out-grid" width="48" height="48" patternUnits="userSpaceOnUse">
          <path d="M48 0 H0 V48" fill="none" stroke="#c9bda6" stroke-width="1" opacity="0.32"/>
          <circle cx="0" cy="0" r="1.7" fill="#b7a98f" opacity="0.55"/>
        </pattern>
        <filter id="out-glow" x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="4" result="b"/>
          <feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge>
        </filter>
      </defs>

      <!-- same blank sketchbook sheet as the opening -->
      <rect width="1920" height="1080" fill="#f5eedc"/>
      <rect width="1920" height="1080" fill="url(#out-grid)"/>
      <rect width="1920" height="1080" fill="url(#out-vignette)"/>
      <rect width="1920" height="1080" filter="url(#out-paper-tex)" opacity="0.55"/>
      ${ringDefs}

      <g stroke="#a39378" stroke-width="1.6" fill="none" opacity="0.65">
        <path d="M54 88 V54 H88 M1832 54 H1866 V88 M54 992 V1026 H88 M1832 1026 H1866 V992"/>
        <path d="M960 52 V68 M952 60 H968 M960 1012 V1028 M952 1020 H968"/>
      </g>
      <text x="94" y="82" font-family="Consolas, monospace" font-size="15" fill="#998b73" letter-spacing="3">SKETCHBOOK · 06 / 06 · 合影</text>
      <text x="1826" y="88" text-anchor="end" font-family="Georgia, 'Times New Roman', serif" font-style="italic"
            font-size="20" fill="#8d7e65" letter-spacing="2">Epilogue · Delivered</text>

      <!-- ground line and marks for the return ride -->
      <line x1="120" y1="930" x2="1800" y2="930" stroke="#c6b79d" stroke-width="2.4" stroke-dasharray="3 9"/>
      <g id="out-ground-marks" opacity="0">${groundMarksMarkup}</g>

      <!-- 0–2s: the plain pelican rides back in on its bicycle -->
      <g id="out-ride-world" transform="translate(-858.7 197) scale(0.82)">
        <ellipse cx="906" cy="904" rx="248" ry="18" fill="#8a7a62" opacity="0.24"/>
        <g id="out-ride-bike">
          ${naiveBasketBack()}
          <g id="out-ride-letter" transform="translate(1136 602) rotate(-6)">
            <rect x="-61" y="-42" width="122" height="84" rx="3" fill="#fffdf4" stroke="#28251f" stroke-width="5"/>
            <path d="M-59 -39 L0 6 L59 -39" fill="none" stroke="#28251f" stroke-width="3.5"/>
            ${miniStampsForRide}
            <rect x="-50" y="-35" width="28" height="28" fill="#c33a2c"/>
            <circle cx="-36" cy="-21" r="6.5" fill="none" stroke="#f8e9d5" stroke-width="2"/>
            <path d="M6 37 L58 -9 L42 42 Z" fill="#efe3cc" stroke="#28251f" stroke-width="4"/>
          </g>
          ${naivePelicanMarkup()}
          ${naiveBasketFront()}
        </g>
      </g>

      <!-- 1.82–4.26s: push in on the envelope; 22 postmarks light up like a route map -->
      <g id="out-hero-envelope" opacity="0">
        <rect x="-490" y="-296" width="1020" height="630" rx="8" fill="#6f6047" opacity="0.22" transform="translate(16 22)"/>
        <rect x="-510" y="-315" width="1020" height="630" rx="8" fill="#fbf5e6" stroke="#28251f" stroke-width="6"/>
        <rect x="-497" y="-302" width="994" height="604" rx="4" fill="none" stroke="#d7c8a7" stroke-width="2"/>
        <path d="M-510 -315 L0 38 L510 -315" fill="none" stroke="#d7c5a1" stroke-width="4" stroke-linejoin="round"/>
        <path d="M-510 315 L-210 72 M510 315 L210 72" fill="none" stroke="#e3d6b9" stroke-width="2.5"/>
        <text x="-482" y="-274" font-family="'Noto Serif SC', serif" font-weight="700" font-size="22" fill="#2b261f" letter-spacing="3">鹈鹕邮政 · 二十二枚邮戳航图</text>
        <text x="148" y="-274" text-anchor="end" font-family="Consolas, monospace" font-size="13" fill="#978768" letter-spacing="2">ROUTE 22 / EXPRESS</text>
        <line x1="-482" y1="-258" x2="148" y2="-258" stroke="#cbbd9e" stroke-width="2" stroke-dasharray="6 6"/>

        <!-- dotted route + drawn progress -->
        <path d="${ROUTE_D}" fill="none" stroke="#d4bd90" stroke-width="3" stroke-dasharray="2 10" stroke-linecap="round" opacity="0.85"/>
        <path id="out-route-progress" d="${ROUTE_D}" fill="none" stroke="#c38f2f" stroke-width="4.5" stroke-linecap="round" stroke-linejoin="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>

        ${stampZoomMarkup}
        ${foldTagMarkup()}

        <!-- folded recipient corner on the map envelope -->
        <line x1="160" y1="-248" x2="160" y2="295" stroke="#cbbd9e" stroke-width="2" stroke-dasharray="5 7"/>
        <text x="186" y="-198" font-family="Consolas, monospace" font-size="12" fill="#978768" letter-spacing="2">TO / 收件人</text>
        <path d="M188 -172 H430 M188 -146 H390" stroke="#b9a98a" stroke-width="3" stroke-linecap="round"/>
        <text x="300" y="-52" text-anchor="middle" font-family="'Noto Serif SC', serif" font-size="86" fill="none" stroke="#c8b797" stroke-width="2.5">？</text>
        <path d="M186 250 L510 -58 L510 250 Z" fill="#efe3cc" stroke="#28251f" stroke-width="4.5" stroke-linejoin="round"/>
        <path d="M186 250 L510 250 M510 -58 L474 22" fill="none" stroke="#28251f" stroke-width="2.5" opacity="0.55"/>
        <text x="342" y="150" text-anchor="middle" font-family="'KaiTi', 'STKaiti', serif" font-size="22" fill="#7d6b50" transform="rotate(-41 342 150)">收件人一栏 · 折角</text>
        <text x="-482" y="286" font-family="'KaiTi', 'STKaiti', serif" font-size="20" fill="#88775b">从 01「急件」到 22「错位错误图标」——每一枚都盖着一种画法。</text>
        <text x="500" y="286" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="#978768">NO. 0001</text>
      </g>

      <!-- 22 pelicans from every world -->
      <g id="out-minis">${minisMarkup}</g>
      <g id="out-badges">${badgesMarkup}</g>

      <!-- 4.06s → : front-facing plain pelican offering the envelope, then the letter -->
      <g id="out-front" opacity="0" transform="translate(960 0) scale(0.94) translate(-960 0)">
        <ellipse cx="960" cy="958" rx="370" ry="20" fill="#8a7a62" opacity="0.22"/>
        <!-- body + head behind the paper -->
        <ellipse cx="960" cy="560" rx="178" ry="188" fill="#fbf6ea" stroke="#28251f" stroke-width="8"/>
        <path d="M938 478 Q960 456 982 478" fill="none" stroke="#28251f" stroke-width="4" opacity="0.55"/>
        <path d="M954 252 L944 226 M960 244 L961 216 M966 252 L980 226" stroke="#28251f" stroke-width="6" stroke-linecap="round" fill="none"/>
        <circle cx="960" cy="302" r="64" fill="#fbf6ea" stroke="#28251f" stroke-width="8"/>
        <circle cx="936" cy="288" r="6.5" fill="#28251f"/>
        <circle cx="986" cy="288" r="6.5" fill="#28251f"/>
        <path d="M922 272 Q934 264 948 270 M974 270 Q988 264 1000 272" fill="none" stroke="#28251f" stroke-width="4" stroke-linecap="round"/>
        <!-- slightly crooked front beak -->
        <path d="M912 310 L1048 298 L984 356 Z" fill="#e7b94d" stroke="#28251f" stroke-width="7" stroke-linejoin="round"/>
        <path d="M984 356 L1048 298 Q1030 392 958 394 Q976 376 984 356 Z" fill="#f7d77c" stroke="#28251f" stroke-width="6.5" stroke-linejoin="round"/>

        <!-- the offered envelope -->
        <g id="out-held-envelope" transform="translate(960 790) rotate(-1.5)">
          <rect x="-314" y="-149" width="640" height="310" rx="6" fill="#6f6047" opacity="0.18" transform="translate(10 14)"/>
          <rect x="-320" y="-155" width="640" height="310" rx="6" fill="#fffdf4" stroke="#28251f" stroke-width="6"/>
          <path d="M-320 -155 L0 24 L320 -155" fill="none" stroke="#d9c8a5" stroke-width="3.5"/>
          <!-- all 22 stamps, tiny, along the left half -->
          <g id="out-held-stamps">${heldStampsMarkup()}</g>
          <text x="-162" y="58" text-anchor="middle" font-family="'KaiTi','STKaiti', serif" font-size="17" fill="#7d6b50">二十二枚邮戳，一枚不少。</text>
          <path d="M-286 74 H-42" stroke="#c9b996" stroke-width="2" stroke-dasharray="4 5"/>
          <g transform="translate(-246 102)" opacity="0.7">
            <circle cx="0" cy="0" r="28" fill="none" stroke="#b28f5c" stroke-width="2" stroke-dasharray="3 4"/>
            <text x="0" y="4" text-anchor="middle" font-family="'KaiTi', serif" font-size="16" fill="#9b7a48" transform="rotate(-10)">已送达</text>
          </g>

          <!-- recipient block (under the folded flap) -->
          <g id="out-recipient-block" opacity="0">
            <line x1="0" y1="-125" x2="0" y2="135" stroke="#d7c8a7" stroke-width="2" stroke-dasharray="4 6"/>
            <text x="26" y="-78" font-family="'Noto Serif SC', serif" font-weight="600" font-size="22" fill="#6b5a43" letter-spacing="4">收件人</text>
            <text x="26" y="-54" font-family="Georgia, serif" font-style="italic" font-size="13" fill="#988767">TO / YOU</text>
            <line x1="26" y1="-36" x2="292" y2="-36" stroke="#b9a98a" stroke-width="2.5"/>
            <text id="out-recipient" data-role="outro-recipient" x="156" y="102" text-anchor="middle"
                  font-family="'KaiTi', 'STKaiti', 'Noto Serif SC', serif" font-weight="900" font-size="108" fill="#a62a20">你</text>
            <path d="M74 116 Q156 138 242 112" fill="none" stroke="#a62a20" stroke-width="4.5" stroke-linecap="round" opacity="0.7"/>
          </g>
          <!-- folded flap covering the recipient -->
          <g id="out-fold">
            <path d="M2 -138 L304 -138 L304 140 L-4 140 Z" fill="#eee1c8" stroke="#28251f" stroke-width="5" stroke-linejoin="round"/>
            <path d="M8 -132 L296 -132 L296 132 L2 132 Z" fill="none" stroke="#c9b995" stroke-width="2" stroke-dasharray="6 6"/>
            <path d="M10 126 L292 -126" stroke="#bca985" stroke-width="2.5" opacity="0.6"/>
            <text x="152" y="8" text-anchor="middle" font-family="'KaiTi','STKaiti', serif" font-size="25" fill="#77664d" transform="rotate(-4 152 8)">收件人 · 折角</text>
            <path d="M270 -132 L296 -132 L296 -106" fill="none" stroke="#77664d" stroke-width="3"/>
          </g>
        </g>

        <!-- wings behind the sheet; small tips wrap in front after the paper -->
        <g fill="#fbf6ea" stroke="#28251f" stroke-width="8" stroke-linejoin="round" stroke-linecap="round">
          <path d="M824 472 C716 500 624 584 560 672 C540 700 552 730 588 734 C650 742 714 694 764 642 C800 606 830 558 848 510 Z"/>
          <path d="M1096 472 C1204 500 1296 584 1360 672 C1380 700 1368 730 1332 734 C1270 742 1206 694 1156 642 C1120 606 1090 558 1072 510 Z"/>
          <path d="M616 688 Q662 666 704 632 M642 712 Q690 688 728 652 M1304 688 Q1258 666 1216 632 M1278 712 Q1230 688 1192 652" fill="none" stroke-width="4.5" opacity="0.7"/>
        </g>

        <!-- the unfolded letter with its single line -->
        <g id="out-paper" opacity="0">
          <rect x="-446" y="-112" width="892" height="224" rx="3" fill="#6f6047" opacity="0.2" transform="translate(12 16)"/>
          <rect x="-440" y="-109" width="880" height="218" rx="3" fill="#fffdf5" stroke="#28251f" stroke-width="5"/>
          <rect x="-426" y="-97" width="852" height="194" fill="none" stroke="#d9ccb2" stroke-width="1.8"/>
          <path d="M-440 0 H440" stroke="#e2d8c2" stroke-width="1.6"/>
          <path d="M-440 -109 L-414 -97 M440 -109 L414 -97 M-440 109 L-414 97 M440 109 L414 97" fill="none" stroke="#d3c5a8" stroke-width="1.6"/>
          <text x="-414" y="-76" font-family="Consolas, monospace" font-size="12" fill="#9d8d6f" letter-spacing="3">POSTE · 22</text>
          <text x="414" y="-76" text-anchor="end" font-family="Consolas, monospace" font-size="12" fill="#9d8d6f" letter-spacing="2">ONE PELICAN / 22 WAYS</text>
          <text id="out-letter-line" data-role="outro-letter-line" x="0" y="19" text-anchor="middle"
                font-family="'Noto Serif SC', 'SimSun', serif" font-weight="700" font-size="50" fill="#260f0b" letter-spacing="2">一只鹈鹕，二十二种画法。</text>
          ${sparkle(-398, 81, 9)}${sparkle(398, 81, 9)}
        </g>

        <!-- wing tips in front of the paper corners, holding it toward the camera -->
        <g fill="#fbf6ea" stroke="#28251f" stroke-width="7" stroke-linejoin="round">
          <path d="M522 606 C552 594 594 602 616 626 C592 646 548 650 524 636 Z"/>
          <path d="M1398 606 C1368 594 1326 602 1304 626 C1328 646 1372 650 1396 636 Z"/>
          <path d="M544 620 Q574 616 600 628 M1376 620 Q1346 616 1320 628" fill="none" stroke-width="3.4" opacity="0.65"/>
        </g>
      </g>

      <!-- 22-colour ring above the group photo (proactive extra) -->
      <g id="out-ring-group">
        <circle cx="960" cy="128" r="112" fill="#f5eedc" opacity="0.88"/>
        <g id="out-ring-rotor">${ringMarkup}</g>
        <circle cx="960" cy="128" r="61" fill="#f7f0e0" stroke="#c9b996" stroke-width="2.5"/>
        <text x="960" y="124" text-anchor="middle" font-family="Georgia, serif" font-weight="700" font-size="25" fill="#2b251d">22→1</text>
        <text x="960" y="143" text-anchor="middle" font-family="'Noto Serif SC', serif" font-size="10.5" fill="#8b7858" letter-spacing="2">画风色环</text>
      </g>

      <!-- bells & ripples at the final beat -->
      <g id="out-bells">${rippleMarkup}</g>
      <g id="out-bell-text" opacity="0">
        <g transform="translate(322 318) rotate(-7)">
          <text x="0" y="0" text-anchor="middle" font-family="'KaiTi','STKaiti',serif" font-weight="900" font-size="78" fill="#a62a20">叮铃——</text>
          <path d="M-138 -44 Q-160 -62 -180 -64 M122 -46 Q148 -66 172 -70 M-170 -8 Q-196 -8 -216 4"
                fill="none" stroke="#a62a20" stroke-width="6" stroke-linecap="round"/>
          <text x="2" y="34" text-anchor="middle" font-family="Consolas, monospace" font-size="13" fill="#8d7e65" letter-spacing="3">ALL 22 BELLS · 最后一拍</text>
        </g>
      </g>

      <!-- hidden boat egg 22/22 -->
      ${boatEgg(172, 926, 0.56, 6, '#f9f3e2', '#9a8a6e')}
      <text x="172" y="982" text-anchor="middle" font-family="Consolas, monospace" font-size="10.5" fill="#ab9d84" letter-spacing="2">EGG · 22/22</text>
    `;

    const q = (sel) => root.querySelector(sel);
    const qa = (sel) => [...root.querySelectorAll(sel)];

    // ride elements
    const rideWorld = q('#out-ride-world');
    const rideBike = q('#out-ride-bike');
    const rideWheelR = q('#out-ride-bike [data-part="wheel-rear"]');
    const rideWheelF = q('#out-ride-bike [data-part="wheel-front"]');
    const rideCrank = q('#out-ride-bike [data-part="crank"]');
    const rideLeg = q('#out-ride-bike [data-part="leg"]');
    const groundG = q('#out-ground-marks');
    const groundMarks = qa('[data-oground]').map((el) => ({ el, gx: +el.dataset.gx, gy: +el.dataset.gy }));

    // hero envelope elements
    const heroEnv = q('#out-hero-envelope');
    const routeProgress = q('#out-route-progress');
    const stampEls = qa('.outro-stamp').map((el, i) => ({
      el, i,
      glow: el.querySelector('.stamp-glow'),
      paper: el.querySelector('.stamp-paper'),
      art: el.querySelector('.stamp-art'),
    }));
    const coordEls = qa('.outro-coord').map((el) => ({ el, i: +el.dataset.coord }));

    // front elements
    const front = q('#out-front');
    const heldEnv = q('#out-held-envelope');
    const fold = q('#out-fold');
    const recipient = q('#out-recipient-block');
    const recipientText = q('#out-recipient');
    const paper = q('#out-paper');
    const paperLine = q('#out-letter-line');

    // minis
    const miniEls = qa('.mini-slot').map((el) => {
      const i = +el.dataset.mini;
      const tgt = targetFor(i);
      const order = arrivalOrderIndex(i);
      return {
        el, i, tgt, order,
        shadow: el.querySelector('.mini-shadow'),
        speed: el.querySelector('.mini-speed'),
        start: 5.72 + order * 0.115,
        dur: 0.62,
        pattern: i % 4,
      };
    }).sort((a, b) => a.order - b.order).map((m, n) => ({ ...m, order: n }));

    const badgeEls = qa('.mini-badge').map((el) => ({ el, i: +el.dataset.badge }));
    const ringEls = qa('.ring-seg').map((el) => ({ el, i: +el.dataset.ring }));
    const ringRotor = q('#out-ring-rotor');
    const ringGroup = q('#out-ring-group');
    const rippleEls = qa('.bell-ripple').map((el) => ({ el, i: +el.dataset.ripple }));
    const bellText = q('#out-bell-text');
    const egg = q('.easter-boat');

    const WHEEL_R = 86;
    const RIDE_SCALE = 0.82;
    const LOCAL_TRAVEL = 2 * 2 * Math.PI * WHEEL_R; // 2 pedal turns over 2 s = 2 wheel turns
    const RIDE_STOP = 1.95;
    const END_X = 222;
    const GROUND_Y = 197;

    return (tRaw) => {
      // From the final freeze onwards, every frame is identical.
      const t = Math.min(tRaw, FREEZE_T);
      const frozen = tRaw >= FREEZE_T;

      /* ---------- 0–2s return ride (rolling without slipping) ---------- */
      const rp = norm(t, 0, RIDE_STOP);
      const travelLocal = LOCAL_TRAVEL * rp;
      const tx = END_X - LOCAL_TRAVEL + travelLocal;
      const rad = travelLocal / WHEEL_R;
      const deg = (rad * 180) / Math.PI;
      const rideFade = 1 - easeInOutCubic(norm(t, 1.84, 2.12));
      rideWorld.setAttribute('opacity', String(clamp(rideFade)));
      rideWorld.setAttribute('transform', `translate(${tx.toFixed(2)} ${GROUND_Y}) scale(${RIDE_SCALE})`);
      rideWheelR.setAttribute('transform', `rotate(${deg.toFixed(2)} 736 808)`);
      rideWheelF.setAttribute('transform', `rotate(${deg.toFixed(2)} 1074 808)`);
      const px = 902 + 36 * Math.sin(rad);
      const py = 808 - 36 * Math.cos(rad);
      rideCrank.setAttribute('x2', px.toFixed(2));
      rideCrank.setAttribute('y2', py.toFixed(2));
      rideLeg.setAttribute('x2', px.toFixed(2));
      rideLeg.setAttribute('y2', py.toFixed(2));
      rideBike.setAttribute('transform', `translate(0 ${(Math.sin(rad * 2) * 2.2).toFixed(2)})`);
      const screenTravel = travelLocal * RIDE_SCALE;
      groundG.setAttribute('opacity', String(0.9 * (1 - norm(t, 1.8, 2.02))));
      groundMarks.forEach(({ el, gx, gy }) => {
        const wx = (((gx - screenTravel) % 1900) + 1900) % 1900 - 20;
        el.setAttribute('transform', `translate(${wx.toFixed(1)} ${gy})`);
      });

      /* ---------- 1.82–4.26s: envelope push-in + 22 stamps lighting up ---------- */
      const zoomIn = easeInOutCubic(norm(t, 1.82, 2.28));
      const exitP = easeInOutCubic(norm(t, 3.99, 4.27));
      const envVisible = t >= 1.8 && t < 4.3;
      heroEnv.setAttribute('opacity', envVisible ? String(Math.min(easeOutCubic(norm(t, 1.82, 1.98)), 1 - easeInOutCubic(norm(t, 4.0, 4.2)))) : '0');
      if (envVisible) {
        const startCx = 1153, startCy = 691;
        const liveCx = lerp(startCx, 960, zoomIn);
        const liveCy = lerp(startCy, 540, zoomIn);
        const liveS = lerp(0.12, 1, zoomIn) * (1 + 0.022 * easeInOutCubic(norm(t, 2.28, 3.99)));
        const outCx = 960, outCy = lerp(540, 790, exitP);
        const outS = liveS * lerp(1, 0.34, exitP);
        heroEnv.setAttribute('transform', `translate(${lerp(liveCx, outCx, exitP).toFixed(2)} ${lerp(liveCy, outCy, exitP).toFixed(2)}) scale(${outS.toFixed(4)}) rotate(${lerp(-6, 0, zoomIn).toFixed(2)})`);
      }

      const litPhase = clamp((t - 2.42) / 0.062, 0, 21);
      routeProgress.setAttribute('stroke-dashoffset', String(1 - litPhase / 21));
      stampEls.forEach(({ el, i, glow, paper: sp, art }) => {
        const start = 2.42 + i * 0.062;
        const p = norm(t, start, start + 0.2);
        const lit = easeOutCubic(p);
        const pop = Math.sin(Math.PI * clamp(p));
        const s = 0.86 + 0.055 * pop + (i === 21 && t > 3.74 ? 0.02 * Math.exp(-(t - 3.74) * 4) : 0);
        el.setAttribute('transform', `translate(${STAMP_LAYOUT[i].cx} ${STAMP_LAYOUT[i].cy}) scale(${s.toFixed(3)})`);
        art.setAttribute('opacity', String(0.66 + 0.34 * lit));
        sp.setAttribute('opacity', String(0.5 * lit));
        const glowPulse = lit * (0.35 + 0.65 * Math.exp(-Math.max(0, t - start) * 5));
        glow.setAttribute('opacity', String(clamp(glowPulse) * 0.95));
        glow.setAttribute('filter', t < 4.0 ? 'url(#out-glow)' : '');
      });
      coordEls.forEach(({ el, i }) => {
        const start = 2.42 + i * 0.062;
        const p = easeOutCubic(norm(t, start + 0.03, start + 0.24));
        el.setAttribute('opacity', String(p * 0.96));
      });

      /* ---------- 4.06s → front-facing pelican offers the letter ---------- */
      const frontIn = easeOutCubic(norm(t, 4.06, 4.28));
      front.setAttribute('opacity', String(frontIn));
      const frontPop = 0.94 + 0.06 * easeOutBack(norm(t, 4.06, 4.36));
      const bob = Math.sin(t * 2.0) * 2.2;
      const bellHopP = norm(t, BELL_T, BELL_T + 0.2);
      const bellHop = -10 * Math.sin(Math.PI * bellHopP);
      front.setAttribute('transform', `translate(960 ${(bob + bellHop).toFixed(2)}) scale(${frontPop.toFixed(4)}) translate(-960 0)`);
      heldEnv.setAttribute('transform', `translate(960 790) rotate(${(-1.5 + Math.sin(t * 1.3) * 0.35).toFixed(2)})`);

      // folded recipient corner opens 4.62–5.02
      const foldP = easeInOutCubic(norm(t, 4.62, 5.02));
      const foldScale = Math.max(0.001, 1 - foldP);
      fold.setAttribute('transform', `translate(0 -138) scale(1 ${foldScale.toFixed(4)}) translate(0 138)`);
      fold.setAttribute('opacity', foldScale < 0.02 ? '0' : '1');
      const recP = smoothstep(4.7, 5.02, t);
      recipient.setAttribute('opacity', String(recP));
      const youScale = 1.0 + 0.18 * (1 - easeOutCubic(recP));
      recipientText.setAttribute('transform', `translate(156 102) scale(${youScale.toFixed(3)}) translate(-156 -102)`);

      // letter unfolds 5.04–5.48, line appears 5.3–5.64
      const paperP = norm(t, 5.04, 5.46);
      paper.setAttribute('opacity', t >= 5.02 ? '1' : '0');
      const foldY = 0.025 + 0.975 * easeOutCubic(paperP);
      const foldX = 0.86 + 0.14 * easeOutCubic(paperP);
      paper.setAttribute('transform', `translate(960 545) rotate(-1.2) scale(${foldX.toFixed(3)} ${foldY.toFixed(4)})`);
      const lineP = easeOutCubic(norm(t, 5.3, 5.66));
      paperLine.setAttribute('opacity', String(lineP));
      paperLine.setAttribute('transform', `translate(0 ${(12 * (1 - lineP)).toFixed(2)})`);

      /* ---------- 5.72–8.7s: 22 pelicans ride in from all four sides ---------- */
      miniEls.forEach((m) => {
        const { el, i, tgt, start, dur, pattern, shadow, speed } = m;
        const side = tgt.side;
        const p = norm(t, start, start + dur);
        if (p <= 0) {
          el.setAttribute('opacity', '0');
          return;
        }
        const e = easeOutCubic(p);
        let dx, dy, hop;
        if (pattern === 0) { dx = side * 120; dy = -640; hop = 54; }
        else if (pattern === 1) { dx = side * 840; dy = -30; hop = 34; }
        else if (pattern === 2) { dx = side * 140; dy = 480; hop = 52; }
        else { dx = side * 780; dy = -130; hop = 40; }
        const sx = tgt.x + dx;
        const sy = tgt.y + dy;
        const x = lerp(sx, tgt.x, e);
        const y = lerp(sy, tgt.y, e) - hop * Math.sin(Math.PI * e);
        // little arrival bounce + idle sway, then a collective hop on the final bell beat
        const arrEnd = start + dur;
        let extraY = 0;
        if (t > arrEnd) {
          const sp = norm(t, arrEnd, arrEnd + 0.24);
          extraY += -7 * Math.sin(Math.PI * sp) * (1 - sp * 0.4);
          if (t < BELL_T) extraY += Math.sin(t * 2.2 + i * 1.7) * 1.8;
        }
        const hopBell = -16 * Math.sin(Math.PI * norm(t, BELL_T, BELL_T + 0.2));
        const rot = side * 8 * Math.sin(Math.PI * e) * (1 - 0.35 * e) + Math.sin(t * 1.5 + i) * 0.8;
        const sc = 0.82 * (0.9 + 0.1 * easeOutCubic(clamp(p * 1.4)));
        el.setAttribute('opacity', '1');
        el.setAttribute('transform', `translate(${x.toFixed(2)} ${(y + extraY + hopBell).toFixed(2)}) rotate(${rot.toFixed(2)}) scale(${sc.toFixed(3)})`);
        shadow.setAttribute('opacity', String(0.22 * e));
        speed.setAttribute('opacity', String(p > 0.02 && p < 0.9 ? 0.75 * (1 - p) : 0));
      });

      /* ---------- number badges + 22-colour ring follow arrival order ---------- */
      badgeEls.forEach(({ el, i }) => {
        const m = miniEls.find((x) => x.i === i);
        const appear = norm(t, m.start + m.dur - 0.18, m.start + m.dur + 0.06);
        const bp = easeOutBack(clamp(appear));
        el.setAttribute('opacity', String(clamp(appear)));
        el.setAttribute('transform', `translate(${m.tgt.x} ${m.tgt.y + 23}) scale(${(0.55 + 0.45 * bp).toFixed(3)})`);
      });
      ringEls.forEach(({ el, i }) => {
        const m = miniEls.find((x) => x.i === i);
        const appear = easeOutCubic(norm(t, m.start + m.dur - 0.16, m.start + m.dur + 0.08));
        const flash = Math.exp(-Math.max(0, t - (m.start + m.dur)) * 7);
        el.setAttribute('opacity', String(appear));
        el.setAttribute('stroke-width', (15 + 5 * flash).toFixed(2));
      });
      const ringSway = Math.sin(Math.max(0, t - 8.4) * 1.4) * 2.8;
      ringRotor.setAttribute('transform', `rotate(${ringSway.toFixed(2)} 960 128)`);
      ringGroup.setAttribute('opacity', String(smoothstep(5.2, 5.72, t)));

      /* ---------- 11.0s: every bell rings; 11.25s: frozen group photo ---------- */
      const bellP = norm(t, BELL_T, BELL_T + 0.72);
      rippleEls.forEach(({ el, i }) => {
        const target = targetFor(i);
        el.setAttribute('opacity', String(t >= BELL_T ? (1 - bellP) * 0.6 : 0));
        el.setAttribute('r', (16 + 74 * easeOutCubic(bellP)).toFixed(2));
        el.setAttribute('cy', String(target.y - 72));
      });
      const btIn = easeOutBack(norm(t, BELL_T, BELL_T + 0.1));
      bellText.setAttribute('opacity', String(clamp(norm(t, BELL_T, BELL_T + 0.1)) * 0.94));
      bellText.setAttribute('transform', `translate(322 318) scale(${(0.72 + 0.3 * btIn).toFixed(3)}) translate(-322 -318)`);

      if (egg && !frozen) {
        egg.setAttribute('transform', `translate(172 926) rotate(${(6 + Math.sin(t * 1.6) * 2.4).toFixed(2)}) scale(0.56)`);
      }
    };
  },
};