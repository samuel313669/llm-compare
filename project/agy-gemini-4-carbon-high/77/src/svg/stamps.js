// 22 Bespoke World Postmarks, 22 Transforming World Letters, and Cumulative Living Envelope
import { f1 } from '../data/timeline.js';

/**
 * Renders the unique postmark (1..22) centered at (0,0) with nominal radius ~28px.
 */
export function renderPostmark(worldIdx, scale = 1, highlight = 0) {
  const glowAttr = highlight > 0.05 ? ` filter="url(#flt-glow)"` : '';
  const ring =
    highlight > 0.05
      ? `<circle cx="0" cy="0" r="34" fill="none" stroke="#ffd86b" stroke-width="${f1(2.5 * highlight)}" opacity="${f1(highlight)}" />`
      : '';

  let body = '';
  switch (worldIdx) {
    case 1: // 锯齿红黑方章「急件」
      body = `
        <polygon points="-26,-24 -18,-27 -10,-23 -2,-27 6,-23 14,-27 24,-24 27,-14 23,-6 27,4 23,13 26,24 15,27 6,23 -3,27 -12,23 -24,26 -27,15 -23,5 -27,-5 -23,-14"
                 fill="#e6192e" stroke="#0d0d0d" stroke-width="2.5" />
        <rect x="-19" y="-16" width="38" height="32" fill="none" stroke="#f7f5f0" stroke-width="1.8" />
        <text x="0" y="7" text-anchor="middle" font-size="19" font-weight="900" fill="#f7f5f0" font-family="sans-serif">急件</text>`;
      break;
    case 2: // 检票钳打出的星形孔
      body = `
        <circle cx="0" cy="0" r="24" fill="#0d1736" stroke="#ffd479" stroke-width="1.8" stroke-dasharray="4 3" />
        <polygon points="0,-18 5,-6 18,-6 8,2 12,15 0,7 -12,15 -8,2 -18,-6 -5,-6"
                 fill="#050816" stroke="#ffd479" stroke-width="2.2" />
        <circle cx="0" cy="0" r="3" fill="#ffd479" />`;
      break;
    case 3: // 金色纹章的火漆印
      body = `
        <path d="M0,-26 C15,-27 27,-15 26,0 C28,14 15,27 0,26 C-16,28 -27,14 -26,0 C-25,-16 -14,-25 0,-26 Z"
              fill="#a81c24" stroke="#f5c95d" stroke-width="2.6" />
        <circle cx="0" cy="0" r="18" fill="#8e151c" stroke="#f5c95d" stroke-width="1.5" />
        <path d="M0,-12 L4,-3 L13,-3 L6,3 L8,12 L0,7 L-8,12 L-6,3 L-13,-3 L-4,-3 Z" fill="#ffd978" />`;
      break;
    case 4: // 圆角的淡蓝色访客章
      body = `
        <rect x="-26" y="-18" width="52" height="36" rx="10" fill="#e6f5ff" stroke="#2aa8ff" stroke-width="2.4" />
        <rect x="-21" y="-13" width="42" height="26" rx="7" fill="none" stroke="#6ec6ff" stroke-width="1.2" />
        <text x="0" y="-1" text-anchor="middle" font-size="9" font-weight="700" fill="#1b88e5" font-family="sans-serif">VISITOR</text>
        <text x="0" y="10" text-anchor="middle" font-size="11" font-weight="800" fill="#1b88e5" font-family="sans-serif">访客通行</text>`;
      break;
    case 5: // 心形的樱花贴纸封口
      body = `
        <path d="M0,22 C-24,6 -27,-12 -14,-20 C-6,-25 0,-17 0,-12 C0,-17 6,-25 14,-20 C27,-12 24,6 0,22 Z"
              fill="#ff8fb1" stroke="#fff5f8" stroke-width="2.5" />
        <path d="M0,-9 L2,-3 L8,-3 L3,1 L5,7 L0,3 L-5,7 L-3,1 L-8,-3 L-2,-3 Z" fill="#ffe6ef" />`;
      break;
    case 6: // 糖果形状的贴纸
      body = `
        <polygon points="-28,-12 -15,0 -28,12 -24,0" fill="#ff7eb6" stroke="#ffffff" stroke-width="2" />
        <polygon points="28,-12 15,0 28,12 24,0" fill="#ff7eb6" stroke="#ffffff" stroke-width="2" />
        <ellipse cx="0" cy="0" rx="17" ry="14" fill="#ffb347" stroke="#ffffff" stroke-width="2.4" />
        <path d="M-8,-12 Q0,0 -8,12 M0,-14 Q8,0 0,14 M8,-12 Q14,0 8,12" stroke="#fff3d6" stroke-width="2.2" fill="none" />`;
      break;
    case 7: // 星形的「PERFECT」评级章
      body = `
        <polygon points="0,-27 7,-9 26,-9 11,3 17,22 0,11 -17,22 -11,3 -26,-9 -7,-9"
                 fill="#ff3ec9" stroke="#fff176" stroke-width="2.4" />
        <text x="0" y="4" text-anchor="middle" font-size="9.5" font-weight="900" fill="#ffffff" font-family="sans-serif">PERFECT</text>`;
      break;
    case 8: // 默片字幕卡式的花边框印章
      body = `
        <rect x="-26" y="-20" width="52" height="40" rx="3" fill="#171717" stroke="#f0ede4" stroke-width="2.2" />
        <rect x="-21" y="-15" width="42" height="30" fill="none" stroke="#f0ede4" stroke-width="1" stroke-dasharray="3 2" />
        <circle cx="-21" cy="-15" r="2.5" fill="#f0ede4" /><circle cx="21" cy="-15" r="2.5" fill="#f0ede4" />
        <circle cx="-21" cy="15" r="2.5" fill="#f0ede4" /><circle cx="21" cy="15" r="2.5" fill="#f0ede4" />
        <text x="0" y="5" text-anchor="middle" font-size="11" font-weight="700" fill="#f0ede4" font-family="serif">1930·邮</text>`;
      break;
    case 9: // 车站的纪念印章（站名和日期）
      body = `
        <circle cx="0" cy="0" r="24" fill="rgba(255,255,255,0.88)" stroke="#c93b3b" stroke-width="2.4" />
        <circle cx="0" cy="0" r="20" fill="none" stroke="#c93b3b" stroke-width="1" />
        <path d="M-16,-2 H16 M-14,9 H14" stroke="#c93b3b" stroke-width="1" />
        <text x="0" y="-7" text-anchor="middle" font-size="9.5" font-weight="800" fill="#c93b3b" font-family="sans-serif">画境踏切站</text>
        <text x="0" y="6" text-anchor="middle" font-size="7.5" font-weight="700" fill="#c93b3b" font-family="monospace">2026.12.25</text>
        <text x="0" y="16" text-anchor="middle" font-size="7" fill="#c93b3b">纪念章</text>`;
      break;
    case 10: // 星盘图案的圆章
      body = `
        <circle cx="0" cy="0" r="24" fill="none" stroke="#5b3218" stroke-width="2.2" />
        <circle cx="0" cy="0" r="18" fill="none" stroke="#5b3218" stroke-width="1.1" />
        <polygon points="0,-17 15,9 -15,9" fill="none" stroke="#5b3218" stroke-width="1.3" />
        <polygon points="0,17 15,-9 -15,-9" fill="none" stroke="#5b3218" stroke-width="1.3" />
        <circle cx="0" cy="0" r="4" fill="#5b3218" />`;
      break;
    case 11: // 贴在信封上的条码标签「已检」
      body = `
        <rect x="-27" y="-18" width="54" height="36" fill="#f5b800" stroke="#181a1d" stroke-width="2.2" />
        <path d="M-21,-12 V3 M-17,-12 V3 M-12,-12 V3 M-9,-12 V3 M-4,-12 V3 M1,-12 V3 M5,-12 V3 M10,-12 V3 M15,-12 V3 M20,-12 V3"
              stroke="#181a1d" stroke-width="2" />
        <text x="0" y="14" text-anchor="middle" font-size="10.5" font-weight="900" fill="#181a1d" font-family="monospace">已检·OK</text>`;
      break;
    case 12: // 标题栏里的审核签章
      body = `
        <rect x="-27" y="-18" width="54" height="36" fill="#0b3b73" stroke="#ffffff" stroke-width="2" />
        <path d="M-27,-4 H27 M0,-4 V18" stroke="#ffffff" stroke-width="1.2" />
        <text x="0" y="-8" text-anchor="middle" font-size="8" fill="#8fd0ff" font-family="monospace">APPROVED</text>
        <text x="-13" y="11" text-anchor="middle" font-size="10" font-weight="700" fill="#ffffff">审核</text>
        <text x="13" y="11" text-anchor="middle" font-size="11" font-weight="700" fill="#7dffb3">✓</text>`;
      break;
    case 13: // 一方朱文印章
      body = `
        <rect x="-21" y="-21" width="42" height="42" rx="2" fill="#c42b1c" stroke="#8f1b10" stroke-width="1.5" />
        <rect x="-17" y="-17" width="34" height="34" fill="none" stroke="#f6efe2" stroke-width="1.4" />
        <text x="-8" y="-3" text-anchor="middle" font-size="12" font-weight="700" fill="#f6efe2" font-family="serif">山水</text>
        <text x="8" y="13" text-anchor="middle" font-size="12" font-weight="700" fill="#f6efe2" font-family="serif">清邮</text>`;
      break;
    case 14: // 驿站的题签印
      body = `
        <rect x="-14" y="-26" width="28" height="52" rx="2" fill="#d94e34" stroke="#1f2d40" stroke-width="2" />
        <rect x="-10" y="-22" width="20" height="44" fill="#f4e6c8" />
        <text x="0" y="-8" text-anchor="middle" font-size="11" font-weight="800" fill="#1f2d40" font-family="serif">东海</text>
        <text x="0" y="6" text-anchor="middle" font-size="11" font-weight="800" fill="#c23622" font-family="serif">驿印</text>
        <circle cx="0" cy="16" r="3" fill="#c23622" />`;
      break;
    case 15: // 剪纸窗花形的镂空印
      body = `
        <circle cx="0" cy="0" r="23" fill="#e63946" />
        <path d="M0,-20 L5,-7 L20,0 L5,7 L0,20 L-5,7 L-20,0 L-5,-7 Z" fill="#fff8f0" />
        <circle cx="0" cy="0" r="6" fill="#e63946" />
        <circle cx="-10" cy="-10" r="3" fill="#fff8f0" /><circle cx="10" cy="-10" r="3" fill="#fff8f0" />
        <circle cx="-10" cy="10" r="3" fill="#fff8f0" /><circle cx="10" cy="10" r="3" fill="#fff8f0" />`;
      break;
    case 16: // 一笔油彩写成的画家签名
      body = `
        <ellipse cx="0" cy="0" rx="26" ry="15" fill="#fef9ef" stroke="#5da9e9" stroke-width="2.5" stroke-dasharray="7 3" />
        <path d="M-19,5 C-12,-10 -4,11 3,-6 C8,7 14,-3 20,4" fill="none" stroke="#d95d39" stroke-width="3.2" stroke-linecap="round" />
        <circle cx="21" cy="5" r="2.6" fill="#f0b429" />`;
      break;
    case 17: // 网点印成的「POW!」字样
      body = `
        <polygon points="0,-27 8,-13 24,-18 15,-4 28,6 12,11 16,26 2,16 -11,26 -10,11 -27,9 -15,-3 -24,-17 -8,-13"
                 fill="#ffe100" stroke="#111111" stroke-width="2.6" />
        <text x="0" y="5" text-anchor="middle" font-size="13" font-weight="900" fill="#e6192e" stroke="#111" stroke-width="0.6" font-family="Impact, sans-serif">POW!</text>`;
      break;
    case 18: // 喷漆模板印
      body = `
        <rect x="-24" y="-20" width="48" height="40" rx="4" fill="#181818" opacity="0.9" />
        <path d="M-16,8 L-12,-8 L-4,2 L0,-11 L4,2 L12,-8 L16,8 Z" fill="#39ff88" />
        <circle cx="-18" cy="14" r="2" fill="#39ff88" /><circle cx="15" cy="15" r="2.5" fill="#ff2e93" />
        <path d="M12,8 V18" stroke="#39ff88" stroke-width="2.4" stroke-linecap="round" />`;
      break;
    case 19: // 像素字「STAGE CLEAR」
      body = `
        <g shape-rendering="crispEdges">
          <rect x="-28" y="-16" width="56" height="32" fill="#181425" stroke="#5cff5c" stroke-width="3" />
          <rect x="-24" y="-12" width="48" height="4" fill="#ffde00" />
          <text x="0" y="2" text-anchor="middle" font-size="8.5" font-weight="900" fill="#5cff5c" font-family="monospace">STAGE</text>
          <text x="0" y="12" text-anchor="middle" font-size="8.5" font-weight="900" fill="#ffffff" font-family="monospace">CLEAR</text>
        </g>`;
      break;
    case 20: // 发光的二维码印
      body = `
        <rect x="-22" y="-22" width="44" height="44" rx="3" fill="#06121e" stroke="#00f0ff" stroke-width="2.2" />
        <rect x="-17" y="-17" width="11" height="11" fill="none" stroke="#00f0ff" stroke-width="2.2" />
        <rect x="6" y="-17" width="11" height="11" fill="none" stroke="#ff2a85" stroke-width="2.2" />
        <rect x="-17" y="6" width="11" height="11" fill="none" stroke="#00f0ff" stroke-width="2.2" />
        <rect x="-2" y="-2" width="7" height="7" fill="#00f0ff" />
        <rect x="8" y="8" width="8" height="8" fill="#00f0ff" />
        <rect x="-2" y="10" width="6" height="6" fill="#ff2a85" />`;
      break;
    case 21: // 复古对话框「邮件已发送」
      body = `
        <rect x="-28" y="-19" width="56" height="38" fill="#c0c0c0" stroke="#ffffff" stroke-width="2" />
        <rect x="-26" y="-17" width="52" height="9" fill="#000080" />
        <text x="0" y="-10" text-anchor="middle" font-size="6.5" fill="#ffffff" font-family="monospace">MAIL.EXE</text>
        <text x="0" y="3" text-anchor="middle" font-size="8.5" font-weight="700" fill="#000000" font-family="sans-serif">邮件已发送</text>
        <rect x="-10" y="7" width="20" height="8" fill="#dfdfdf" stroke="#404040" stroke-width="1" />
        <text x="0" y="13.5" text-anchor="middle" font-size="6.5" fill="#000">OK</text>`;
      break;
    case 22: // 错位分色的报错图标
    default:
      body = `
        <g opacity="0.85" transform="translate(-3,-2)">
          <polygon points="0,-22 22,18 -22,18" fill="none" stroke="#ff0044" stroke-width="3" />
        </g>
        <g opacity="0.85" transform="translate(3,2)">
          <polygon points="0,-22 22,18 -22,18" fill="none" stroke="#00f0ff" stroke-width="3" />
        </g>
        <polygon points="0,-22 22,18 -22,18" fill="#140c1c" stroke="#00ff88" stroke-width="2.2" />
        <text x="0" y="12" text-anchor="middle" font-size="19" font-weight="900" fill="#ffffff" font-family="monospace">!</text>`;
      break;
  }

  return `<g transform="scale(${f1(scale)})"${glowAttr}>${ring}${body}</g>`;
}

/**
 * Renders the 23rd Hidden Director's Curtain-Call Seal (Proactive Expansion #3)
 */
export function renderDirectorSeal(scale = 1) {
  return `
    <g transform="scale(${f1(scale)})">
      <rect x="-34" y="-34" width="68" height="68" rx="5" fill="#b8291e" stroke="#7c160e" stroke-width="2" />
      <rect x="-28" y="-28" width="56" height="56" fill="none" stroke="#fbf5e8" stroke-width="2" />
      <text x="-13" y="-6" text-anchor="middle" font-size="15" font-weight="800" fill="#fbf5e8" font-family="serif">廿二</text>
      <text x="13" y="-6" text-anchor="middle" font-size="15" font-weight="800" fill="#fbf5e8" font-family="serif">画境</text>
      <text x="-13" y="18" text-anchor="middle" font-size="15" font-weight="800" fill="#fbf5e8" font-family="serif">使命</text>
      <text x="13" y="18" text-anchor="middle" font-size="15" font-weight="800" fill="#fbf5e8" font-family="serif">必达</text>
    </g>`;
}

/**
 * Renders the letter transformed into the medium of `worldIdx`,
 * preserving cumulative physical journey marks (Proactive Expansion #2):
 * - worldIdx >= 2 (after punch): star ticket perforation on corner
 * - worldIdx >= 6 (after cookie chomp): semicircular tooth-bite notch on right edge
 * - worldIdx >= 15 (after paper fox): tiny cutout paw-print on bottom-left
 */
export function renderWorldLetter(worldIdx, opts = {}) {
  const {
    stamped = false,
    scale = 1,
    hasStarHole = worldIdx > 2,
    hasBite = worldIdx > 6,
    hasPaw = worldIdx > 15,
    garbled = false,
  } = opts;

  // Medium-specific base styling
  let bg = '#fffaf0';
  let border = '#2c2623';
  let flap = '#efe3cc';
  let detail = '';

  if (worldIdx === 1) {
    bg = '#f7f5f0';
    border = '#0d0d0d';
    flap = '#e6192e';
    detail = `<rect x="-32" y="-8" width="42" height="10" fill="#0d0d0d" /><text x="-11" y="0" text-anchor="middle" font-size="8" fill="#fff" font-weight="900">URGENT</text>`;
  } else if (worldIdx === 2) {
    bg = '#13204a';
    border = '#ffd479';
    flap = '#1f326e';
    detail = `<path d="M-30,6 H24" stroke="#ffd479" stroke-width="1.2" stroke-dasharray="3 2" />`;
  } else if (worldIdx === 3) {
    bg = '#fdf1d2';
    border = '#b6842d';
    flap = '#f5dc9c';
  } else if (worldIdx === 4) {
    bg = '#ffffff';
    border = '#2aa8ff';
    flap = '#d7efff';
  } else if (worldIdx === 5) {
    bg = '#fff0f5';
    border = '#e87ea1';
    flap = '#ffd6e5';
  } else if (worldIdx === 6) {
    bg = '#ffd89b';
    border = '#c97a32';
    flap = '#ffe7be';
  } else if (worldIdx === 7) {
    bg = '#2c1054';
    border = '#ff4fd8';
    flap = '#5d1ca6';
  } else if (worldIdx === 8) {
    bg = '#f4f2ec';
    border = '#111111';
    flap = '#d9d6ce';
  } else if (worldIdx === 10) {
    bg = '#e5d1af';
    border = '#4b3621';
    flap = '#d0b890';
  } else if (worldIdx === 11) {
    bg = '#d9dde2';
    border = '#1a1d20';
    flap = '#f5b800';
  } else if (worldIdx === 12) {
    bg = '#0d4787';
    border = '#ffffff';
    flap = '#175ca6';
  } else if (worldIdx === 13) {
    bg = '#f5eedc';
    border = '#2a2622';
    flap = '#d44638';
    detail = `<rect x="-6" y="-22" width="12" height="44" fill="#c83c2c" opacity="0.85" />`;
  } else if (worldIdx === 14) {
    bg = '#eddab8';
    border = '#1c324f';
    flap = '#3b668c';
  } else if (worldIdx === 15) {
    bg = '#ffffff';
    border = '#d8cfc4';
    flap = '#f4ece1';
  } else if (worldIdx === 17) {
    bg = '#fff200';
    border = '#111111';
    flap = '#ff2a55';
  } else if (worldIdx === 18) {
    bg = '#f2f2f2';
    border = '#111111';
    flap = '#39ff88';
  } else if (worldIdx === 19) {
    // 16-bit pixel item icon!
    return `
      <g transform="scale(${f1(scale)})" shape-rendering="crispEdges">
        <rect x="-36" y="-24" width="72" height="48" fill="#fff8d6" stroke="#181425" stroke-width="4" />
        <rect x="-32" y="-20" width="64" height="8" fill="#ffbe0b" />
        <rect x="-24" y="-12" width="48" height="6" fill="#fb5607" />
        <rect x="-8" y="-4" width="16" height="12" fill="#ff006e" />
        ${stamped ? `<g transform="translate(18,10) scale(0.42)">${renderPostmark(19)}</g>` : ''}
      </g>`;
  } else if (worldIdx === 20) {
    bg = '#091829';
    border = '#00f0ff';
    flap = '#ff2a85';
  } else if (worldIdx === 21) {
    // Desktop file icon!
    return `
      <g transform="scale(${f1(scale)})">
        <polygon points="-24,-30 10,-30 24,-16 24,30 -24,30" fill="#ffffff" stroke="#000080" stroke-width="2.4" />
        <polygon points="10,-30 10,-16 24,-16" fill="#c0c0c0" stroke="#000080" stroke-width="2" />
        <rect x="-16" y="-8" width="32" height="20" fill="#ff71ce" stroke="#000" stroke-width="1.4" />
        <path d="M-16,-8 L0,4 L16,-8" fill="none" stroke="#000" stroke-width="1.4" />
        <text x="0" y="25" text-anchor="middle" font-size="8" font-family="monospace" fill="#000080" font-weight="700">LETTER.MSG</text>
        ${stamped ? `<g transform="translate(16,6) scale(0.44)">${renderPostmark(21)}</g>` : ''}
      </g>`;
  } else if (worldIdx === 22) {
    bg = '#160f24';
    border = '#00ff88';
    flap = '#ff0044';
  }

  const starHoleSvg = hasStarHole
    ? `<polygon points="-28,-14 -26,-10 -22,-10 -25,-7 -24,-3 -28,-5 -32,-3 -31,-7 -34,-10 -30,-10" fill="#182238" stroke="${border}" stroke-width="1" />`
    : '';
  const biteSvg = hasBite
    ? `<circle cx="38" cy="-4" r="9" fill="#2b2028" opacity="0.22" /><path d="M38,-13 A9,9 0 0,0 38,5" fill="none" stroke="${border}" stroke-width="2" />`
    : '';
  const pawSvg = hasPaw
    ? `<g transform="translate(-25, 13)" fill="#e63946"><circle cx="0" cy="2" r="3"/><circle cx="-4" cy="-3" r="1.6"/><circle cx="0" cy="-4.5" r="1.6"/><circle cx="4" cy="-3" r="1.6"/></g>`
    : '';

  const addrText = garbled
    ? `<text x="-10" y="12" font-size="10" font-family="monospace" fill="#ff0055" font-weight="700">#%?!▓▒░</text>`
    : `<path d="M-18,9 H14 M-18,15 H6" stroke="${border}" stroke-width="1.8" opacity="0.7" />
       <polygon points="10,4 26,4 22,16 6,16" fill="${flap}" stroke="${border}" stroke-width="1.1" />`;

  return `
    <g transform="scale(${f1(scale)})">
      <rect x="-38" y="-24" width="76" height="48" rx="4" fill="${bg}" stroke="${border}" stroke-width="2.4" />
      <polygon points="-38,-24 0,3 38,-24" fill="${flap}" stroke="${border}" stroke-width="2" />
      <rect x="20" y="-19" width="11" height="13" fill="#e05a47" stroke="${border}" stroke-width="1.2" />
      ${detail}
      ${addrText}
      ${starHoleSvg}
      ${biteSvg}
      ${pawSvg}
      ${stamped ? `<g transform="translate(16, 6) scale(0.52) rotate(-10)">${renderPostmark(worldIdx)}</g>` : ''}
    </g>`;
}
