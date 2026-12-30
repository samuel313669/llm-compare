// 片头：一封信 (0–5 s)
// A blank sheet, a typed instruction, a plain line-drawn pelican, a falling letter,
// and the second line landing exactly on the downbeat at 4.0 s.
import {
  clamp, norm, easeOutCubic, easeInQuad, easeOutBack, lerp, pulseWindow,
} from '../lib/anim.js';
import { boatEgg, sparkle } from '../lib/svg.js';
import {
  naivePelicanMarkup, naiveBasketBack, naiveBasketFront,
} from './naive-pelican.js';

const LINE1 = '画一只骑自行车的鹈鹕。';
const LINE2 = '把这封信送到画风的尽头。';
const CHAR_W = 56;

function crumbsMarkup() {
  const seeds = [
    [560, 620, -18, 46, '#e7b7a2'], [650, 730, 12, 58, '#d9c7a4'], [760, 640, -8, 38, '#e7b7a2'],
    [830, 700, 24, 66, '#d9c7a4'], [1010, 610, -26, 42, '#e7b7a2'], [1120, 690, 15, 52, '#d9c7a4'],
    [590, 820, -12, 30, '#e7b7a2'], [930, 560, 9, 44, '#d9c7a4'], [1190, 590, 22, 40, '#e7b7a2'],
  ];
  return seeds.map(([x, y, rot, drop, color], i) => `
    <rect class="crumb" data-crumb="${i}" x="-7" y="-3.5" width="14" height="7" rx="3"
          fill="${color}" stroke="#be9e7d" stroke-width="1.4"
          data-base="${x},${y},${rot},${drop}"/>`).join('');
}

export const introScene = {
  build(root) {
    root.innerHTML = `
      <defs>
        <filter id="in-paper" x="0" y="0" width="100%" height="100%">
          <feTurbulence type="fractalNoise" baseFrequency="0.72" numOctaves="3" seed="11" stitchTiles="stitch" result="n"/>
          <feColorMatrix in="n" type="saturate" values="0" result="g"/>
          <feComponentTransfer in="g">
            <feFuncR type="linear" slope="0.42" intercept="0.45"/>
            <feFuncG type="linear" slope="0.38" intercept="0.42"/>
            <feFuncB type="linear" slope="0.30" intercept="0.36"/>
            <feFuncA type="linear" slope="0.11"/>
          </feComponentTransfer>
        </filter>
        <radialGradient id="in-vignette" cx="50%" cy="46%" r="72%">
          <stop offset="0.55" stop-color="#b5a583" stop-opacity="0"/>
          <stop offset="1" stop-color="#9b8865" stop-opacity="0.34"/>
        </radialGradient>
        <pattern id="in-grid" width="48" height="48" patternUnits="userSpaceOnUse">
          <path d="M48 0 H0 V48" fill="none" stroke="#c9bda6" stroke-width="1" opacity="0.32"/>
          <circle cx="0" cy="0" r="1.7" fill="#b7a98f" opacity="0.55"/>
        </pattern>
        <clipPath id="in-basket-clip">
          <rect x="1074" y="626" width="128" height="82" rx="6"/>
        </clipPath>
      </defs>

      <rect width="1920" height="1080" fill="#f5eedc"/>
      <rect width="1920" height="1080" fill="url(#in-grid)"/>
      <rect width="1920" height="1080" fill="url(#in-vignette)"/>
      <rect width="1920" height="1080" filter="url(#in-paper)" opacity="0.55"/>

      <!-- canvas registration marks -->
      <g stroke="#a39378" stroke-width="1.6" fill="none" opacity="0.65">
        <path d="M54 88 V54 H88 M1832 54 H1866 V88 M54 992 V1026 H88 M1832 1026 H1866 V992"/>
        <path d="M960 52 V68 M952 60 H968 M960 1012 V1028 M952 1020 H968"/>
      </g>
      <text x="94" y="82" font-family="Consolas, monospace" font-size="15" fill="#998b73" letter-spacing="3">SKETCHBOOK · 00 · 1920×1080</text>
      <text x="1826" y="88" text-anchor="end" font-family="Georgia, 'Times New Roman', serif" font-style="italic"
            font-size="20" fill="#8d7e65" letter-spacing="2">Prologue · A Letter</text>

      <!-- pencil guide line + scrolling ground marks -->
      <line x1="286" y1="896" x2="1326" y2="896" stroke="#c6b79d" stroke-width="2" stroke-dasharray="3 9"/>
      <g id="in-ground-marks" opacity="0">
        ${Array.from({ length: 16 }, (_, i) => {
          const x = 120 + i * 118;
          const y = 906 + (i % 3) * 8;
          const w = 24 + (i % 4) * 11;
          return `<line data-ground="${i}" data-gx="${x}" data-gy="${y}" x1="0" y1="0" x2="${w}" y2="0" stroke="#b9a88c" stroke-width="3" stroke-linecap="round"/>`;
        }).join('')}
      </g>

      <!-- instruction line 1 -->
      <text x="164" y="192" font-family="Consolas, monospace" font-size="36" fill="#b53728" font-weight="700">&gt;</text>
      <text x="170" y="242" font-family="Consolas, monospace" font-size="17" fill="#a39378" letter-spacing="2">01 / 指令</text>
      <text id="in-line1" data-role="intro-line1" x="208" y="192"
            font-family="'Noto Serif SC', 'SimSun', serif" font-size="56" font-weight="600" fill="#27231d"
            xml:space="preserve"></text>
      <line id="in-caret" x1="214" y1="146" x2="214" y2="206" stroke="#b53728" stroke-width="4"/>
      <line id="in-rule1" x1="168" y1="216" x2="880" y2="216" stroke="#cbbda3" stroke-width="2.5"/>

      <!-- instruction line 2 (lands on the downbeat at 4.0s) -->
      <g id="in-line2-group" opacity="0">
        <text x="164" y="286" font-family="Consolas, monospace" font-size="36" fill="#b53728" font-weight="700">&gt;</text>
        <text x="170" y="330" font-family="Consolas, monospace" font-size="17" fill="#a39378" letter-spacing="2">02 / 目的地</text>
        <text id="in-line2" data-role="intro-line2" x="208" y="286"
              font-family="'Noto Serif SC', 'SimSun', serif" font-size="56" font-weight="700" fill="#a62a20">${LINE2}</text>
        <path id="in-rule2" d="M170 316 H990" stroke="#b53728" stroke-width="5" stroke-linecap="round" pathLength="1" stroke-dasharray="1" stroke-dashoffset="1"/>
      </g>

      <!-- pencil construction guides -->
      <g id="in-guides" fill="none" stroke="#7e97b5" stroke-width="2" stroke-dasharray="8 9" opacity="0">
        <line x1="736" y1="690" x2="736" y2="920"/>
        <line x1="1074" y1="690" x2="1074" y2="920"/>
        <line x1="660" y1="808" x2="1170" y2="808"/>
        <rect x="738" y="440" width="274" height="224" rx="8"/>
        <path d="M876 428 L1022 428 M1012 404 L1012 468"/>
      </g>

      <!-- the naive pelican + bicycle, sliding out from the left at 4.0 -->
      <g id="in-bike-world">
        <ellipse id="in-shadow" cx="906" cy="904" rx="248" ry="18" fill="#8a7a62" opacity="0.24"/>
        <g id="in-bike">
          <g id="in-speed-lines" opacity="0">
            <path d="M652 690 H746 M624 740 H720 M648 792 H760" stroke="#8f8068" stroke-width="6" stroke-linecap="round"/>
          </g>
          ${naiveBasketBack()}
          <g id="in-letter" data-role="letter">
            <g transform="rotate(-6)">
              <rect x="-61" y="-42" width="122" height="84" rx="3" fill="#fffdf4" stroke="#28251f" stroke-width="5"/>
              <path d="M-59 -39 L0 6 L59 -39" fill="none" stroke="#28251f" stroke-width="3.5" stroke-linejoin="round"/>
              <!-- jagged-edged stamp -->
              <g transform="translate(-52 -36)">
                <rect width="32" height="38" fill="#c33a2c"/>
                <rect x="4" y="4" width="24" height="30" fill="none" stroke="#f8e9d5" stroke-width="1.8" stroke-dasharray="3 2"/>
                <circle cx="16" cy="19" r="6.5" fill="none" stroke="#f8e9d5" stroke-width="1.8"/>
              </g>
              <!-- recipient lines partly concealed by a folded corner -->
              <path d="M-34 2 H14 M-34 15 H10 M-34 28 H2" stroke="#8f836e" stroke-width="3" stroke-linecap="round"/>
              <path d="M5 37 L57 -11 L42 42 Z" fill="#efe3cc" stroke="#28251f" stroke-width="4" stroke-linejoin="round"/>
              <path d="M5 37 L42 42 L57 -11" fill="none" stroke="#28251f" stroke-width="2.2" opacity="0.55"/>
              <text x="27" y="34" font-family="'KaiTi', serif" font-size="13" fill="#8c7d65" transform="rotate(-12 27 34)">收件人…</text>
            </g>
          </g>
          ${naivePelicanMarkup()}
          ${naiveBasketFront()}
          <!-- "ding" sparkle as the letter lands -->
          <g id="in-ding" opacity="0">
            <g transform="translate(1226 574)">
              <text x="0" y="0" text-anchor="middle" font-family="'KaiTi', 'STKaiti', serif" font-size="38"
                    font-weight="700" fill="#b53728" transform="rotate(8)">叮</text>
              <path d="M-28 -28 Q-42 -44 -60 -48 M24 -34 Q36 -52 54 -60 M-36 -10 Q-58 -14 -70 -4"
                    fill="none" stroke="#b53728" stroke-width="4" stroke-linecap="round"/>
            </g>
          </g>
        </g>
      </g>

      <!-- eraser crumbs (proactive little extra while drafting) -->
      <g id="in-crumbs">${crumbsMarkup()}</g>
      <g id="in-shine">${sparkle(1460, 560, 18)}${sparkle(1520, 434, 11)}${sparkle(1378, 438, 9)}</g>

      <!-- recurring hidden paper-boat easter egg -->
      ${boatEgg(1748, 934, 0.6, -7, '#f9f3e2', '#9a8a6e')}
      <text x="1748" y="990" text-anchor="middle" font-family="Consolas, monospace" font-size="11" fill="#ab9d84" letter-spacing="2">EGG · 00/22</text>
    `;

    const q = (sel) => root.querySelector(sel);
    const line1 = q('#in-line1');
    const caret = q('#in-caret');
    const rule1 = q('#in-rule1');
    const line2Group = q('#in-line2-group');
    const rule2 = q('#in-rule2');
    const guides = q('#in-guides');
    const bikeWorld = q('#in-bike-world');
    const bike = q('#in-bike');
    const letter = q('#in-letter');
    const wheelRear = q('[data-part="wheel-rear"]');
    const wheelFront = q('[data-part="wheel-front"]');
    const crank = q('[data-part="crank"]');
    const leg = q('[data-part="leg"]');
    const shadow = q('#in-shadow');
    const speedLines = q('#in-speed-lines');
    const ding = q('#in-ding');
    const groundMarks = [...root.querySelectorAll('[data-ground]')];
    const groundGroup = q('#in-ground-marks');
    const drawEls = [...root.querySelectorAll('[data-draw]')].map((el) => {
      const [a, b] = el.getAttribute('data-draw').split(',').map(Number);
      el.setAttribute('pathLength', '1');
      el.setAttribute('stroke-dasharray', '1');
      return { el, a, b };
    });
    const fillEls = [...root.querySelectorAll('[data-fill]')].map((el) => {
      const [a, b] = el.getAttribute('data-fill').split(',').map(Number);
      el.style.fillOpacity = '0';
      return { el, a, b };
    });
    const crumbs = [...root.querySelectorAll('[data-crumb]')].map((el) => {
      const [x, y, rot, drop] = el.getAttribute('data-base').split(',').map(Number);
      return { el, x, y, rot, drop, i: Number(el.getAttribute('data-crumb')) };
    });
    const shine = q('#in-shine');
    const egg = q('.easter-boat');
    const chars1 = Array.from(LINE1);

    // 4.0s → 5.0s: exactly one pedal revolution = 2 beats; one wheel revolution = 2πr travel.
    const START_X = -340;
    const WHEEL_R = 86;
    const TRAVEL_PER_SEC = 2 * Math.PI * WHEEL_R; // 540.35 px/s

    return (t) => {
      // ---- Line 1: typewriter ----
      const n = clamp(Math.floor((t - 0.22) / 0.155), 0, chars1.length);
      line1.textContent = chars1.slice(0, n).join('');
      caret.setAttribute('x1', 214 + n * CHAR_W);
      caret.setAttribute('x2', 214 + n * CHAR_W);
      const finished = n >= chars1.length;
      const blink = finished && t > 2.05 ? (Math.floor(t * 2.4) % 2 === 0 ? 1 : 0.15) : 1;
      caret.setAttribute('opacity', String(blink));
      rule1.setAttribute('x2', 168 + 712 * (n / chars1.length));
      rule1.setAttribute('opacity', n > 0 ? '0.85' : '0.25');

      // ---- Line 2: lands whole on the strong beat at 4.0 ----
      const p2 = norm(t, 4.0, 4.22);
      line2Group.setAttribute('opacity', t >= 4.0 ? '1' : '0');
      const pop = t >= 4.0 ? 1 + 0.085 * (1 - easeOutCubic(p2)) : 1;
      line2Group.setAttribute('transform', `translate(208 286) scale(${pop.toFixed(3)}) translate(-208 -286)`);
      rule2.setAttribute('stroke-dashoffset', String(1 - easeOutCubic(norm(t, 4.04, 4.36))));

      // ---- construction guides / crumbs ----
      guides.setAttribute('opacity', (pulseWindow(t, 1.94, 2.16, 3.08, 3.5) * 0.62).toFixed(3));
      crumbs.forEach((c) => {
        const start = 2.12 + c.i * 0.035;
        const p = norm(t, start, start + 0.75);
        const vis = t > start && t < start + 1.16;
        const fall = easeInQuad(p);
        const x = c.x + Math.sin(c.i * 2.3) * 34 * p;
        const y = c.y + c.drop * fall;
        const rot = c.rot + p * 160 * (c.i % 2 ? 1 : -1);
        c.el.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${rot.toFixed(1)})`);
        c.el.setAttribute('opacity', vis ? String(Math.sin(Math.PI * clamp(p * 1.1)) * 0.85) : '0');
      });

      // ---- drawing the pelican (2.0–3.25) ----
      drawEls.forEach(({ el, a, b }) => {
        const p = norm(t, a, b);
        el.setAttribute('stroke-dashoffset', String(1 - easeOutCubic(p)));
        el.style.visibility = p <= 0 ? 'hidden' : '';
      });
      fillEls.forEach(({ el, a, b }) => {
        el.style.fillOpacity = String(easeOutCubic(norm(t, a, b)));
      });

      // ---- letter falling into basket (3.05–3.62, settle 3.62–3.85) ----
      let ly = 0;
      let lrot = -6;
      if (t < 3.62) {
        const p = easeInQuad(norm(t, 3.04, 3.62));
        ly = lerp(-820, 0, p);
        lrot = lerp(28, -6, easeOutCubic(p)) + Math.sin(p * 9) * 8 * (1 - p);
      } else {
        const bp = norm(t, 3.62, 3.86);
        ly = -18 * Math.sin(Math.PI * bp) * (1 - bp * 0.3);
        lrot = -6 + Math.sin(bp * Math.PI * 2) * 2 * (1 - bp);
      }
      const letterVisible = t >= 3.04;
      letter.setAttribute('opacity', letterVisible ? '1' : '0');
      letter.setAttribute('transform', `translate(1136 ${(602 + ly).toFixed(2)}) rotate(${lrot.toFixed(2)})`);

      // ---- bell ding when letter lands ----
      const dp = norm(t, 3.58, 3.78);
      const dOut = norm(t, 3.92, 4.18);
      ding.setAttribute('opacity', String(t >= 3.58 && t < 4.18 ? Math.sin(Math.PI * clamp(dp * 0.5 + 0.5)) * (1 - dOut) : 0));
      const ds = 0.7 + 0.45 * easeOutBack(clamp(dp));
      ding.setAttribute('transform', `translate(1226 574) scale(${ds.toFixed(3)}) translate(-1226 -574)`);

      // ---- 4.0–5.0 departure: one pedal turn = one wheel turn = 540.35px travel ----
      const dtRide = clamp(t - 4.0, 0, 1.15);
      const travel = TRAVEL_PER_SEC * dtRide;
      const rad = travel / WHEEL_R; // rolling without slipping
      const deg = (rad * 180) / Math.PI;
      const x = START_X + travel;
      const bob = Math.sin(rad * 2) * 2.2;
      bikeWorld.setAttribute('transform', `translate(${x.toFixed(2)} 0)`);
      bike.setAttribute('transform', `translate(0 ${bob.toFixed(2)})`);
      wheelRear.setAttribute('transform', `rotate(${deg.toFixed(2)} 736 808)`);
      wheelFront.setAttribute('transform', `rotate(${deg.toFixed(2)} 1074 808)`);

      // pedal follows the same crank angle (gear ratio 1:1)
      const px = 902 + 36 * Math.sin(rad);
      const py = 808 - 36 * Math.cos(rad);
      crank.setAttribute('x2', px.toFixed(2));
      crank.setAttribute('y2', py.toFixed(2));
      leg.setAttribute('x2', px.toFixed(2));
      leg.setAttribute('y2', py.toFixed(2));
      shadow.setAttribute('cx', (906).toFixed(1));
      shadow.setAttribute('opacity', String(0.24 - 0.045 * Math.abs(Math.sin(rad))));

      const riding = t > 4.0 ? 1 : 0;
      groundGroup.setAttribute('opacity', String(riding * 0.9));
      groundMarks.forEach((el) => {
        const gx = Number(el.dataset.gx);
        const gy = Number(el.dataset.gy);
        const wrapX = ((gx - travel) % 1900 + 1900) % 1900 - 20;
        el.setAttribute('transform', `translate(${wrapX.toFixed(1)} ${gy})`);
      });
      const sp = norm(t, 4.0, 4.2);
      speedLines.setAttribute('opacity', String(t > 4.0 && t < 5.1 ? 0.75 * sp : 0));
      speedLines.setAttribute('transform', `translate(${(-16 * Math.sin(t * 18)).toFixed(1)} 0)`);
      shine.setAttribute('opacity', (pulseWindow(t, 3.58, 3.7, 3.85, 4.08) * 0.85).toFixed(3));
      shine.setAttribute('fill', '#d6a53e');

      // tiny boat easter egg gently rocks
      if (egg) egg.setAttribute('transform', `translate(1748 934) rotate(${(-7 + Math.sin(t * 1.4) * 2.5).toFixed(2)}) scale(0.6)`);
    };
  },
};