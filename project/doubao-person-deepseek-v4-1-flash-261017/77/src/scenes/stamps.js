// Twenty-two miniature postmarks, each drawn in the visual language of its own world.
// All icons are authored in a local -46..46 box so they can be placed at any size.
import { starPts, burstPts, polyPts, gearPts } from '../lib/svg.js';

function wrap(inner, bg = '') {
  return `<g class="stamp-icon">${bg ? `<rect x="-46" y="-46" width="92" height="92" rx="6" fill="${bg}"/>` : ''}${inner}</g>`;
}

const STAMPS = [
  // 00 Red-Black Collage — serrated red/black 急件 square
  () => `<g>
    <polygon points="${burstPts(0, 0, 50, 42, 14, 4)}" fill="#161414"/>
    <polygon points="${burstPts(0, 0, 44, 38, 14, 11)}" fill="#d51f26"/>
    <rect x="-30" y="-30" width="60" height="60" fill="#f7f0de" transform="rotate(-4)"/>
    <text x="0" y="-2" text-anchor="middle" font-family="'Noto Serif SC','SimSun',serif" font-weight="900" font-size="25" fill="#141212">急件</text>
    <text x="0" y="17" text-anchor="middle" font-family="Impact,Arial Black,sans-serif" font-size="10" letter-spacing="1.5" fill="#c31d24">EXPRESS</text>
    <path d="M-38 -38 L-28 -28 M38 -38 L28 -28 M-38 38 L-28 28 M38 38 L28 28" stroke="#f7f0de" stroke-width="3"/>
  </g>`,

  // 01 Interstellar Railway — punched star hole ticket
  () => `<g>
    <rect x="-46" y="-34" width="92" height="68" rx="5" fill="#12224d" stroke="#f0c45b" stroke-width="2.6"/>
    <path d="M-34 -30 V30 M34 -30 V30" stroke="#f0c45b" stroke-width="1.2" stroke-dasharray="3 3" opacity=".7"/>
    <polygon points="${starPts(0, -4, 24, 10, 5)}" fill="#f7f0dc"/>
    <polygon points="${starPts(0, -4, 16, 7, 5)}" fill="#0a1533"/>
    <circle cx="-25" cy="-20" r="1.8" fill="#f0c45b"/><circle cx="26" cy="14" r="1.4" fill="#f0c45b"/>
    <circle cx="20" cy="-22" r="1.1" fill="#f0c45b"/><circle cx="-18" cy="20" r="1.2" fill="#f0c45b"/>
    <text x="0" y="29" text-anchor="middle" font-family="'Noto Serif SC',serif" font-size="9" fill="#f0c45b" letter-spacing="2">星 图 车 票</text>
  </g>`,

  // 02 Fantasy Adventure — golden wax seal with crest
  () => `<g>
    <path d="M-16 26 L-28 48 L-6 40 M16 26 L28 48 L6 40" fill="#b23a2a" stroke="#7e2116" stroke-width="2"/>
    <polygon points="${burstPts(0, -4, 46, 39, 16, 0)}" fill="#8f5b18"/>
    <circle cx="0" cy="-4" r="36" fill="#d9a63a" stroke="#f6df9a" stroke-width="2.5"/>
    <circle cx="0" cy="-4" r="27" fill="none" stroke="#8f5b18" stroke-width="1.8" stroke-dasharray="2.5 3"/>
    <path d="M0 -23 L6 -10 L20 -8 L10 2 L12 16 L0 10 L-12 16 L-10 2 L-20 -8 L-6 -10 Z" fill="#8f5b18"/>
    <circle cx="0" cy="-2" r="4" fill="#f8e3a3"/>
  </g>`,

  // 03 Bright Campus — rounded pale-blue visitor stamp
  () => `<g>
    <rect x="-44" y="-40" width="88" height="80" rx="20" fill="#e4f3ff" stroke="#70b6f5" stroke-width="4"/>
    <rect x="-35" y="-31" width="70" height="62" rx="13" fill="none" stroke="#a8d7ff" stroke-width="2" stroke-dasharray="4 4"/>
    <text x="0" y="3" text-anchor="middle" font-family="'Noto Sans SC','Microsoft YaHei',sans-serif" font-weight="700" font-size="25" fill="#3e88cf">访客</text>
    <text x="0" y="20" text-anchor="middle" font-family="Arial,sans-serif" font-weight="700" font-size="9.5" letter-spacing="2.2" fill="#6faee6">VISITOR · OK</text>
    <circle cx="-25" cy="-20" r="3" fill="#8dcbff"/><circle cx="26" cy="20" r="3" fill="#8dcbff"/>
  </g>`,

  // 04 Galgame Art — heart-shaped sakura sticker
  () => `<g>
    <path d="M0 34 C-34 12 -46 -12 -30 -30 C-18 -44 0 -34 0 -16 C0 -34 18 -44 30 -30 C46 -12 34 12 0 34 Z"
          fill="#f8c6d5" stroke="#fff8f4" stroke-width="5"/>
    <path d="M0 26 C-27 9 -37 -10 -25 -24 C-15 -35 0 -27 0 -12 C0 -27 15 -35 25 -24 C37 -10 27 9 0 26 Z"
          fill="#ec7f9f"/>
    <g transform="translate(0 -3)" fill="#fff2f5">
      <ellipse cx="0" cy="-10" rx="4.2" ry="7"/>
      <ellipse cx="0" cy="-10" rx="4.2" ry="7" transform="rotate(72)"/>
      <ellipse cx="0" cy="-10" rx="4.2" ry="7" transform="rotate(144)"/>
      <ellipse cx="0" cy="-10" rx="4.2" ry="7" transform="rotate(216)"/>
      <ellipse cx="0" cy="-10" rx="4.2" ry="7" transform="rotate(288)"/>
      <circle r="2.8" fill="#ffd36b"/>
    </g>
    <text x="0" y="42" text-anchor="middle" font-family="Georgia,serif" font-style="italic" font-size="9" fill="#c96886">for you ♥</text>
  </g>`,

  // 05 Chibi — candy-shaped sticker
  () => `<g>
    <path d="M-48 -12 L-33 -24 L-33 22 L-48 14 Z M48 -12 L33 -24 L33 22 L48 14 Z" fill="#ffb3c8" stroke="#ff7fa5" stroke-width="3" stroke-linejoin="round"/>
    <rect x="-35" y="-24" width="70" height="46" rx="20" fill="#fff2f6" stroke="#ff7fa5" stroke-width="4"/>
    <path d="M-20 -20 L-6 20 M0 -20 L14 20 M20 -20 L28 10" stroke="#ff9dbb" stroke-width="7" opacity=".6"/>
    <circle cx="-12" cy="-4" r="3.4" fill="#5b3b45"/><circle cx="12" cy="-4" r="3.4" fill="#5b3b45"/>
    <path d="M-5 8 Q0 13 5 8" fill="none" stroke="#5b3b45" stroke-width="2.6" stroke-linecap="round"/>
    <circle cx="-20" cy="5" r="4" fill="#ffc3d0"/><circle cx="20" cy="5" r="4" fill="#ffc3d0"/>
  </g>`,

  // 06 Idol Rhythm Game — neon star PERFECT badge
  () => `<g>
    <circle cx="0" cy="0" r="44" fill="#23123f" stroke="#ff55aa" stroke-width="4"/>
    <circle cx="0" cy="0" r="35" fill="none" stroke="#43e8ff" stroke-width="2" stroke-dasharray="5 4"/>
    <polygon points="${starPts(0, -8, 30, 13, 5)}" fill="#ffe45c" stroke="#ff4fa3" stroke-width="3"/>
    <polygon points="${starPts(0, -8, 16, 7, 5)}" fill="#fff8dc"/>
    <text x="0" y="37" text-anchor="middle" font-family="Impact,Arial Black,sans-serif" font-style="italic" font-size="15" fill="#43e8ff">PERFECT</text>
    <path d="M-28 -30 l3 8 l8 3 l-8 3 l-3 8 l-3 -8 l-8 -3 l8 -3 z" fill="#fff"/>
  </g>`,

  // 07 Rubber Hose Cartoon — silent-film ornate-frame stamp
  () => `<g>
    <rect x="-44" y="-44" width="88" height="88" rx="12" fill="#f2eedf" stroke="#181614" stroke-width="4"/>
    <rect x="-35" y="-35" width="70" height="70" rx="5" fill="none" stroke="#181614" stroke-width="2.5"/>
    <path d="M-35 -26 Q-35 -35 -26 -35 M35 -26 Q35 -35 26 -35 M-35 26 Q-35 35 -26 35 M35 26 Q35 35 26 35"
          fill="none" stroke="#181614" stroke-width="5"/>
    <path d="M-25 -18 H25 M-25 18 H25" stroke="#181614" stroke-width="1.5"/>
    <text x="0" y="5" text-anchor="middle" font-family="'Noto Serif SC','SimSun',serif" font-weight="900" font-size="22" fill="#171513">好家伙</text>
    <circle cx="-24" cy="0" r="3" fill="#171513"/><circle cx="24" cy="0" r="3" fill="#171513"/>
    <path d="M-15 24 l5 -4 l5 4 l5 -4 l5 4 l5 -4 l5 4" fill="none" stroke="#171513" stroke-width="2"/>
    <path d="M-40 -40 l8 0 M-40 -40 l0 8 M40 40 l-8 0 M40 40 l0 -8" stroke="#171513" stroke-width="3"/>
  </g>`,

  // 08 Modern Digital Anime — station commemorative round stamp
  () => `<g>
    <circle cx="0" cy="0" r="45" fill="#f6f9fc" stroke="#2e6fa8" stroke-width="3"/>
    <circle cx="0" cy="0" r="38" fill="none" stroke="#7fb5df" stroke-width="1.3" stroke-dasharray="3 2.5"/>
    <circle cx="0" cy="0" r="30" fill="#d9ecfb"/>
    <path d="M-22 10 H22 M-18 10 V-4 Q-18 -16 0 -20 Q18 -16 18 -4 V10" fill="none" stroke="#2c6b9f" stroke-width="3"/>
    <rect x="-12" y="-8" width="24" height="10" rx="2" fill="#7fbde8"/>
    <circle cx="-11" cy="12" r="4" fill="#2c6b9f"/><circle cx="11" cy="12" r="4" fill="#2c6b9f"/>
    <text x="0" y="-27" text-anchor="middle" font-family="'Noto Serif SC',serif" font-weight="700" font-size="11" fill="#2c6b9f" letter-spacing="2">青空站</text>
    <text x="0" y="34" text-anchor="middle" font-family="Consolas,monospace" font-size="9.5" font-weight="700" fill="#2c6b9f" letter-spacing="1">12.21 · 纪念</text>
  </g>`,

  // 09 Retro Occult Print — astrolabe round stamp
  () => `<g>
    <circle cx="0" cy="0" r="45" fill="#d8c29a" stroke="#3d2f1f" stroke-width="2.6"/>
    <circle cx="0" cy="0" r="39" fill="none" stroke="#3d2f1f" stroke-width="1.2"/>
    <circle cx="0" cy="0" r="29" fill="none" stroke="#3d2f1f" stroke-width="1.4" stroke-dasharray="2 3"/>
    ${Array.from({ length: 12 }, (_, k) => {
      const a = (k * 30 * Math.PI) / 180;
      return `<line x1="${(Math.cos(a) * 30).toFixed(1)}" y1="${(Math.sin(a) * 30).toFixed(1)}" x2="${(Math.cos(a) * 39).toFixed(1)}" y2="${(Math.sin(a) * 39).toFixed(1)}" stroke="#3d2f1f" stroke-width="1.5"/>`;
    }).join('')}
    <polygon points="${starPts(0, 0, 27, 11, 7)}" fill="none" stroke="#3d2f1f" stroke-width="1.7"/>
    <circle cx="0" cy="0" r="15" fill="none" stroke="#3d2f1f" stroke-width="1.8"/>
    <circle cx="7" cy="-8" r="3" fill="#a53626"/><circle cx="-12" cy="6" r="2.3" fill="#3d2f1f"/>
    <path d="M0 -15 L0 15 M-15 0 H15" stroke="#3d2f1f" stroke-width="1.1"/>
    <text x="0" y="41" text-anchor="middle" font-family="Georgia,serif" font-size="7.5" letter-spacing="1.6" fill="#3d2f1f">ASTROLABE</text>
  </g>`,

  // 10 Industrial Tech — barcode 已检 label
  () => `<g>
    <path d="M-45 -42 H32 L45 -29 V42 H-45 Z" fill="#ffd400" stroke="#1d1f21" stroke-width="3.5"/>
    <rect x="-37" y="-34" width="62" height="33" fill="#f6f2e7" stroke="#1d1f21" stroke-width="2"/>
    <g fill="#1d1f21">
      ${[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13].map((k) => `<rect x="${-33 + k * 4.1}" y="-29" width="${k % 3 === 0 ? 2.6 : k % 2 ? 1.4 : 2}" height="22"/>`).join('')}
    </g>
    <path d="M34 -42 L45 -29 H36 Z" fill="#1d1f21"/>
    <text x="-8" y="21" text-anchor="middle" font-family="'Noto Sans SC','SimHei',sans-serif" font-weight="900" font-size="24" fill="#1d1f21">已检</text>
    <text x="26" y="16" font-family="Consolas,monospace" font-weight="700" font-size="9" fill="#1d1f21">A-22</text>
    <path d="M-45 29 H45" stroke="#1d1f21" stroke-width="2"/>
    <text x="0" y="39" text-anchor="middle" font-family="Consolas,monospace" font-size="7.5" letter-spacing="1.2" fill="#1d1f21">INSPECTED</text>
  </g>`,

  // 11 Blueprint — title-block approval stamp
  () => `<g>
    <rect x="-45" y="-38" width="90" height="76" fill="#174c92" stroke="#eaf4ff" stroke-width="2.5"/>
    <rect x="-39" y="-32" width="78" height="64" fill="none" stroke="#eaf4ff" stroke-width="1"/>
    <path d="M0 -32 V32 M-39 2 H39" stroke="#eaf4ff" stroke-width="1.2"/>
    <text x="-19" y="-9" text-anchor="middle" font-family="Consolas,monospace" font-size="9" fill="#eaf4ff">审核</text>
    <path d="M8 -4 l8 9 l15 -19" fill="none" stroke="#eaf4ff" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="0" y="-16" text-anchor="middle" font-family="'Noto Serif SC',serif" font-weight="700" font-size="15" fill="#eaf4ff" letter-spacing="3">批准</text>
    <text x="0" y="18" text-anchor="middle" font-family="Consolas,monospace" font-size="8" fill="#eaf4ff" letter-spacing="1">NO. 22 · DWG</text>
    <path d="M-45 -38 h10 M-45 -38 v10 M45 38 h-10 M45 38 v-10" stroke="#eaf4ff" stroke-width="2.5"/>
  </g>`,

  // 12 Chinese Ink Painting — vermilion seal 鹈鹕
  () => `<g>
    <rect x="-38" y="-38" width="76" height="76" rx="6" fill="#b43628"/>
    <rect x="-31" y="-31" width="62" height="62" rx="3" fill="none" stroke="#f6e5d2" stroke-width="2.6"/>
    <text x="0" y="-3" text-anchor="middle" font-family="'KaiTi','STKaiti',serif" font-weight="900" font-size="30" fill="#f6e5d2">鹈</text>
    <text x="0" y="26" text-anchor="middle" font-family="'KaiTi','STKaiti',serif" font-weight="900" font-size="30" fill="#f6e5d2">鹕</text>
    <path d="M-26 -24 l4 3 M26 24 l-4 -3 M-25 27 l5 -3 M26 -26 l-5 4" stroke="#8e2218" stroke-width="2"/>
  </g>`,

  // 13 Ukiyo-e — station cartouche seal
  () => `<g>
    <rect x="-27" y="-45" width="54" height="90" fill="#f3e8c9" stroke="#1f4e8c" stroke-width="4"/>
    <rect x="-21" y="-39" width="42" height="78" fill="none" stroke="#c84832" stroke-width="1.6"/>
    <path d="M-17 21 Q-6 10 0 21 T17 21 L17 33 Q6 23 0 33 T-17 33 Z" fill="#2b5d9c"/>
    <path d="M-16 28 Q-8 20 -2 28 M2 28 Q8 21 16 28" fill="none" stroke="#f3e8c9" stroke-width="1.5"/>
    <text x="0" y="-4" text-anchor="middle" font-family="'KaiTi','STKaiti',serif" font-weight="900" font-size="29" fill="#1b3558">驿</text>
    <rect x="9" y="-34" width="9" height="9" fill="#c84832"/>
  </g>`,

  // 14 Paper Cut — window-flower hollow stamp
  () => `<g>
    <circle cx="0" cy="0" r="45" fill="#d9483f"/>
    <circle cx="0" cy="0" r="39" fill="none" stroke="#f7e7d6" stroke-width="1.5" opacity=".7"/>
    ${Array.from({ length: 8 }, (_, k) => {
      const a = k * 45;
      return `<g transform="rotate(${a})">
        <path d="M0 -12 C-8 -20 -7 -34 0 -39 C7 -34 8 -20 0 -12 Z" fill="#faefdf"/>
        <circle cx="0" cy="-27" r="3.2" fill="#d9483f"/>
        <path d="M0 -12 C-4 -8 -5 -4 0 0" fill="none" stroke="#faefdf" stroke-width="2.2"/>
      </g>`;
    }).join('')}
    <circle cx="0" cy="0" r="11" fill="#faefdf"/>
    <circle cx="0" cy="0" r="5" fill="#d9483f"/>
    <path d="M-8 0 H8 M0 -8 V8" stroke="#faefdf" stroke-width="1.8"/>
  </g>`,

  // 15 Impressionism — painter's oil signature & dabs
  () => `<g>
    <rect x="-45" y="-42" width="90" height="84" rx="4" fill="#f4ead8" stroke="#c9b99d" stroke-width="1.6"/>
    <g stroke-linecap="round" fill="none">
      <path d="M-34 22 Q-8 10 10 25 T38 18" stroke="#6fa7d8" stroke-width="6" opacity=".85"/>
      <path d="M-35 10 Q-14 0 2 12 T34 6" stroke="#f3a35c" stroke-width="5" opacity=".9"/>
      <path d="M-30 -8 Q-5 -20 18 -8 T38 -10" stroke="#e8798f" stroke-width="4.5" opacity=".8"/>
      <path d="M-25 -24 Q0 -32 22 -24" stroke="#8ab86b" stroke-width="4" opacity=".85"/>
      <path d="M-28 30 q8 5 18 1 M4 32 q10 4 20 0" stroke="#7c6ca8" stroke-width="3.2" opacity=".7"/>
      <path d="M-28 -8 Q-10 -20 8 -6 T30 -4 M-22 7 Q-2 0 15 8" stroke="#3b3328" stroke-width="3.6" opacity=".78"/>
    </g>
    ${[[-38, 14], [36, -20], [20, 30], [-18, 32], [8, -28], [-32, -28]].map(([x, y], k) => `<ellipse cx="${x}" cy="${y}" rx="4.2" ry="2.4" transform="rotate(${k * 31} ${x} ${y})" fill="${['#f1b24b', '#73a9dc', '#e2687e', '#8fb76b'][k % 4]}"/>`).join('')}
    <text x="34" y="34" text-anchor="end" font-family="Georgia,serif" font-style="italic" font-size="10" fill="#4f4132">C. Monet</text>
  </g>`,

  // 16 Pop Art — halftone POW!
  () => `<g>
    <rect x="-46" y="-40" width="92" height="80" fill="#ffe600"/>
    <g fill="#ff2d55" opacity=".55">
      ${Array.from({ length: 6 }, (_, r) => Array.from({ length: 7 }, (_, c) => `<circle cx="${-38 + c * 12 + (r % 2) * 6}" cy="${-32 + r * 12}" r="${2.4 - r * 0.22}"/>`).join('')).join('')}
    </g>
    <polygon points="${burstPts(0, 0, 47, 27, 12, 8, 0.22)}" fill="#fffdf4" stroke="#141414" stroke-width="4"/>
    <polygon points="${burstPts(0, 0, 39, 23, 10, 14, 0.2)}" fill="#ff2d55" stroke="#141414" stroke-width="2.5"/>
    <text x="2" y="11" text-anchor="middle" font-family="Impact,Arial Black,sans-serif" font-style="italic" font-weight="900" font-size="31" fill="#141414">POW!</text>
    <text x="0" y="8" text-anchor="middle" font-family="Impact,Arial Black,sans-serif" font-style="italic" font-weight="900" font-size="31" fill="#ffe600">POW!</text>
  </g>`,

  // 17 Graffiti — stencil spray with drips
  () => `<g>
    <polygon points="${burstPts(0, -4, 44, 31, 11, 13, 0.3)}" fill="#ff5d8f" stroke="#141414" stroke-width="4"/>
    <path d="M-20 26 v20 a4 4 0 0 0 8 0 V30 M8 28 v26 a5 5 0 0 0 10 0 V26 M30 16 v16 a4 4 0 0 0 8 0 V10" fill="#ff5d8f" stroke="#141414" stroke-width="3" stroke-linejoin="round"/>
    <path d="M-27 -18 Q-10 -34 14 -26 Q32 -18 23 0 Q12 14 -14 10 Q-34 4 -27 -18 Z" fill="#2de2e6" opacity=".85"/>
    <text x="0" y="7" text-anchor="middle" font-family="'Noto Serif SC','SimHei',sans-serif" font-weight="900" font-style="italic" font-size="28" fill="#141414">鹈</text>
    <path d="M-38 -30 l4 4 M36 28 l5 3 M-32 32 l3 3 M39 -32 l-4 5" stroke="#141414" stroke-width="2.4" stroke-linecap="round"/>
  </g>`,

  // 18 Pixel Art — 16-bit STAGE CLEAR badge
  () => `<g shape-rendering="crispEdges">
    <rect x="-46" y="-34" width="92" height="68" fill="#17223b"/>
    <rect x="-46" y="-34" width="92" height="68" fill="none" stroke="#facc15" stroke-width="4"/>
    <rect x="-40" y="-28" width="80" height="10" fill="#2d3e68"/>
    <rect x="-30" y="-24" width="22" height="2" fill="#7de3ff"/>
    <polygon points="${starPts(0, -4, 17, 8, 5)}" fill="#facc15"/>
    <rect x="-14" y="15" width="28" height="6" fill="#4ade80"/>
    <rect x="16" y="15" width="8" height="6" fill="#4ade80"/>
    <rect x="-30" y="15" width="10" height="6" fill="#4ade80"/>
    <text x="0" y="15" text-anchor="middle" font-family="Consolas,monospace" font-weight="900" font-size="12" fill="#eaf7ff" letter-spacing="1">CLEAR</text>
    <rect x="-34" y="25" width="68" height="4" fill="#facc15"/>
    <rect x="24" y="-29" width="6" height="6" fill="#ff6b6b"/>
  </g>`,

  // 19 Cyberpunk — glowing QR stamp
  () => `<g>
    <rect x="-43" y="-43" width="86" height="86" rx="7" fill="#120b24" stroke="#22f5ff" stroke-width="3"/>
    <g fill="#ff2bd6">
      <rect x="-33" y="-33" width="20" height="20"/><rect x="13" y="-33" width="20" height="20"/><rect x="-33" y="13" width="20" height="20"/>
    </g>
    <g fill="#120b24">
      <rect x="-29" y="-29" width="12" height="12"/><rect x="17" y="-29" width="12" height="12"/><rect x="-29" y="17" width="12" height="12"/>
    </g>
    <g fill="#22f5ff">
      <rect x="-25" y="-25" width="4" height="4"/><rect x="21" y="-25" width="4" height="4"/><rect x="-25" y="21" width="4" height="4"/>
      <rect x="-5" y="-31" width="7" height="7"/><rect x="4" y="-20" width="7" height="7"/><rect x="-10" y="-12" width="7" height="7"/>
      <rect x="2" y="-2" width="7" height="7"/><rect x="-8" y="8" width="7" height="7"/><rect x="5" y="12" width="7" height="7"/>
      <rect x="-4" y="22" width="7" height="7"/><rect x="17" y="2" width="7" height="7"/><rect x="25" y="13" width="7" height="7"/>
      <rect x="17" y="22" width="7" height="7"/><rect x="-36" y="-4" width="6" height="8"/><rect x="30" y="-12" width="7" height="6"/>
    </g>
    <rect x="-43" y="-43" width="86" height="86" rx="7" fill="none" stroke="#ff2bd6" stroke-width="1.4" transform="translate(3 3)" opacity=".55"/>
    <text x="0" y="-26" text-anchor="middle" font-family="Consolas,monospace" font-weight="700" font-size="7.5" fill="#22f5ff" letter-spacing="2">AUTH</text>
  </g>`,

  // 20 Vaporwave — retro dialog 邮件已发送
  () => `<g>
    <rect x="-44" y="-34" width="88" height="68" rx="2" fill="#c9d6e3" stroke="#fff" stroke-width="2.4"/>
    <rect x="-44" y="-34" width="88" height="16" fill="#2f6b9e"/>
    <text x="-38" y="-22.5" font-family="Consolas,monospace" font-size="8.5" font-weight="700" fill="#fff">MAIL.EXE</text>
    <rect x="28" y="-30" width="9" height="8" fill="#c9d6e3"/>
    <rect x="-36" y="-10" width="18" height="18" fill="#ff71ce" stroke="#7a3b6b" stroke-width="1.5"/>
    <path d="M-33 -8 L-27 0 L-18 -9" fill="none" stroke="#fff" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>
    <text x="8" y="-2" text-anchor="middle" font-family="'Noto Sans SC','SimSun',sans-serif" font-size="12" font-weight="700" fill="#1c2b4a">邮件已发送</text>
    <text x="8" y="12" text-anchor="middle" font-family="Consolas,monospace" font-size="7.5" fill="#2f6b9e">MESSAGE SENT</text>
    <rect x="-31" y="20" width="62" height="13" fill="#01cdfe" stroke="#1d5577" stroke-width="1"/>
    <text x="0" y="29.5" text-anchor="middle" font-family="Consolas,monospace" font-size="7" fill="#102440">[ OK ]</text>
    <rect x="-44" y="-34" width="88" height="68" fill="none" stroke="#ff71ce" stroke-width="2" transform="translate(3 2)" opacity=".55"/>
  </g>`,

  // 21 Glitch Art — RGB-split error icon
  () => `<g>
    <rect x="-44" y="-42" width="88" height="84" fill="#0e0d12" stroke="#ff2e63" stroke-width="2.5"/>
    <g transform="translate(-6 0)" fill="#00f0ff" opacity=".85"><polygon points="0,-29 29,22 -29,22"/></g>
    <g transform="translate(6 0)" fill="#ff2e63" opacity=".85"><polygon points="0,-29 29,22 -29,22"/></g>
    <polygon points="0,-29 29,22 -29,22" fill="none" stroke="#f6f2e7" stroke-width="3"/>
    <rect x="-4" y="-13" width="8" height="20" fill="#f6f2e7"/>
    <rect x="-4" y="12" width="8" height="6" fill="#f6f2e7"/>
    <rect x="-42" y="-18" width="22" height="4" fill="#0e0d12" opacity=".8"/>
    <rect x="18" y="6" width="26" height="5" fill="#0e0d12" opacity=".8"/>
    <rect x="-38" y="32" width="26" height="3" fill="#00f0ff"/>
    <rect x="14" y="-36" width="24" height="3" fill="#ff2e63"/>
    <text x="0" y="38" text-anchor="middle" font-family="Consolas,monospace" font-size="7.5" font-weight="700" fill="#f6f2e7" letter-spacing="1.5">ERROR 22</text>
  </g>`,
];

export function stampMarkup(index) {
  const fn = STAMPS[index] || STAMPS[0];
  return wrap(fn());
}