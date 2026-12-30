/**
 * All 22 Bespoke SVG Postmark Stamps
 *
 * Every world has a unique, style-authentic SVG stamp drawn cleanly inside a
 * centered local coordinate space roughly [-46..46, -46..46] so it can be:
 * 1) Stamped live onto the letter inside each world's Bar 2/3,
 * 2) Assembled into the 22-stamp glowing constellation map in the Outro,
 * 3) Inspected up-close in the player's interactive Stamp Collection Drawer!
 */

import { starPoints } from './math.js';

export function renderStamp(worldNum, { x = 0, y = 0, scale = 1, rot = 0, opacity = 1, glow = false } = {}) {
  const inner = getStampArtwork(worldNum);
  const filterAttr = glow ? ' filter="url(#f-glow)"' : '';
  return `<g transform="translate(${x},${y}) rotate(${rot}) scale(${scale})" opacity="${opacity}"${filterAttr}>${inner}</g>`;
}

export function getStampArtwork(num) {
  switch (num) {
    case 1: // 红黑拼贴风：边缘锯齿的红黑方章「急件」
      return `
        <polygon points="-42,-36 -30,-42 -18,-36 -6,-42 6,-36 18,-42 30,-36 42,-42 40,-24 44,-10 39,4 44,18 40,36 28,42 16,36 4,42 -8,36 -20,42 -32,36 -42,40 -39,20 -44,6 -39,-8 -44,-22"
          fill="#D91E2A" stroke="#0D0D0F" stroke-width="3.5"/>
        <rect x="-32" y="-26" width="64" height="52" fill="#0D0D0F" transform="rotate(-3)"/>
        <text x="0" y="10" text-anchor="middle" fill="#F5F2EB" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="27" letter-spacing="2" transform="rotate(-3)">急件</text>
        <polygon points="${starPoints(28, -24, 9, 4, 5)}" fill="#F5F2EB"/>
      `;

    case 2: // 星际列车风：检票钳打出的星形孔
      return `
        <circle cx="0" cy="0" r="38" fill="none" stroke="#F4C96B" stroke-width="2" stroke-dasharray="4 4"/>
        <circle cx="0" cy="0" r="30" fill="none" stroke="#F4C96B" stroke-width="1.2"/>
        <polygon points="${starPoints(0, 0, 22, 9, 5)}" fill="#0A1026" stroke="#F4C96B" stroke-width="2.6"/>
        <text x="0" y="-22" text-anchor="middle" fill="#F4C96B" font-family="'DejaVu Sans Mono',monospace" font-size="7.5" letter-spacing="1.5">STAR RAIL</text>
        <text x="0" y="30" text-anchor="middle" fill="#F4C96B" font-family="'DejaVu Sans Mono',monospace" font-size="7.5">NO.02</text>
      `;

    case 3: // 奇幻冒险金饰风：金色纹章的火漆印
      return `
        <path d="M0,-40 C16,-42 32,-34 38,-18 C44,-4 40,14 32,26 C22,38 4,43 -12,39 C-28,35 -41,22 -41,5 C-42,-12 -33,-28 -20,-36 C-12,-41 -6,-39 0,-40 Z"
          fill="#B92727" stroke="#7A1313" stroke-width="2.5"/>
        <circle cx="0" cy="0" r="29" fill="url(#g-gold)" stroke="#8F5E10" stroke-width="2"/>
        <circle cx="0" cy="0" r="23" fill="#B92727" stroke="#F9DF8B" stroke-width="1.5"/>
        <path d="M0,-16 L12,-8 L10,9 L0,17 L-10,9 L-12,-8 Z" fill="url(#g-gold)"/>
        <path d="M-5,-2 L0,-9 L5,-2 L0,8 Z" fill="#B92727"/>
      `;

    case 4: // 清爽蓝白校园风：圆角的淡蓝色访客章
      return `
        <rect x="-42" y="-28" width="84" height="56" rx="14" fill="#E8F6FF" stroke="#2AA8FF" stroke-width="3.5"/>
        <rect x="-35" y="-21" width="70" height="42" rx="9" fill="none" stroke="#2AA8FF" stroke-width="1.4" stroke-dasharray="4 3"/>
        <circle cx="-21" cy="0" r="7" fill="none" stroke="#2AA8FF" stroke-width="2"/>
        <text x="9" y="-2" text-anchor="middle" fill="#1887DC" font-family="'Noto Sans CJK SC',sans-serif" font-weight="800" font-size="17">访客</text>
        <text x="9" y="14" text-anchor="middle" fill="#2AA8FF" font-family="'DejaVu Sans',sans-serif" font-weight="700" font-size="9" letter-spacing="1.2">VISITOR</text>
      `;

    case 5: // Galgame 美术风：一枚心形的樱花贴纸封口
      return `
        <path d="M0,32 C-28,14 -42,-4 -36,-22 C-31,-36 -12,-38 0,-22 C12,-38 31,-36 36,-22 C42,-4 28,14 0,32 Z"
          fill="#FF9EB8" stroke="#FFFFFF" stroke-width="3"/>
        <g transform="translate(0,-3)">
          <path d="M0,-15 C6,-13 8,-5 0,0 C-8,-5 -6,-13 0,-15 Z" fill="#FFF2F6" transform="rotate(0)"/>
          <path d="M0,-15 C6,-13 8,-5 0,0 C-8,-5 -6,-13 0,-15 Z" fill="#FFF2F6" transform="rotate(72)"/>
          <path d="M0,-15 C6,-13 8,-5 0,0 C-8,-5 -6,-13 0,-15 Z" fill="#FFF2F6" transform="rotate(144)"/>
          <path d="M0,-15 C6,-13 8,-5 0,0 C-8,-5 -6,-13 0,-15 Z" fill="#FFF2F6" transform="rotate(216)"/>
          <path d="M0,-15 C6,-13 8,-5 0,0 C-8,-5 -6,-13 0,-15 Z" fill="#FFF2F6" transform="rotate(288)"/>
          <circle cx="0" cy="0" r="4" fill="#FFD166"/>
        </g>
      `;

    case 6: // 萌系 Q 版：一张糖果形状的贴纸
      return `
        <polygon points="-44,-14 -24,0 -44,14 -38,0" fill="#A8EED0" stroke="#4D3546" stroke-width="2.5" stroke-linejoin="round"/>
        <polygon points="44,-14 24,0 44,14 38,0" fill="#A8EED0" stroke="#4D3546" stroke-width="2.5" stroke-linejoin="round"/>
        <ellipse cx="0" cy="0" rx="26" ry="22" fill="#FF9EBB" stroke="#4D3546" stroke-width="2.8"/>
        <path d="M-14,-16 Q0,0 -12,18 M2,-20 Q14,0 2,20" stroke="#FFF6DC" stroke-width="5" fill="none" stroke-linecap="round"/>
        <circle cx="-8" cy="-8" r="4" fill="#FFFFFF" opacity="0.8"/>
      `;

    case 7: // 偶像音游风：一枚星形的「PERFECT」评级章
      return `
        <polygon points="${starPoints(0, 0, 42, 24, 5)}" fill="#FF3EB5" stroke="#FFE94D" stroke-width="3.5"/>
        <polygon points="${starPoints(0, 0, 32, 19, 5)}" fill="#2B0E4E"/>
        <text x="0" y="3.5" text-anchor="middle" fill="#FFE94D" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="9.2" letter-spacing="0.3">PERFECT</text>
      `;

    case 8: // 1930 年代黑白橡皮管卡通：默片字幕卡式的花边框印章
      return `
        <rect x="-42" y="-30" width="84" height="60" rx="3" fill="#181715" stroke="#EAE4D7" stroke-width="3"/>
        <rect x="-35" y="-23" width="70" height="46" fill="none" stroke="#EAE4D7" stroke-width="1.5"/>
        <circle cx="-35" cy="-23" r="5" fill="#EAE4D7"/>
        <circle cx="35" cy="-23" r="5" fill="#EAE4D7"/>
        <circle cx="-35" cy="23" r="5" fill="#EAE4D7"/>
        <circle cx="35" cy="23" r="5" fill="#EAE4D7"/>
        <text x="0" y="7" text-anchor="middle" fill="#EAE4D7" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="16">好家伙!</text>
      `;

    case 9: // 现代数码动画：车站的纪念印章，印着站名和日期
      return `
        <circle cx="0" cy="0" r="39" fill="#FFFDF8" fill-opacity="0.9" stroke="#C83E37" stroke-width="3.2"/>
        <circle cx="0" cy="0" r="32" fill="none" stroke="#C83E37" stroke-width="1.4"/>
        <line x1="-30" y1="-9" x2="30" y2="-9" stroke="#C83E37" stroke-width="1.5"/>
        <line x1="-30" y1="11" x2="30" y2="11" stroke="#C83E37" stroke-width="1.5"/>
        <text x="0" y="-14" text-anchor="middle" fill="#C83E37" font-family="'Noto Sans CJK SC',sans-serif" font-weight="700" font-size="11">画风道口</text>
        <text x="0" y="6" text-anchor="middle" fill="#C83E37" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="11">07.22</text>
        <text x="0" y="24" text-anchor="middle" fill="#C83E37" font-family="'Noto Sans CJK SC',sans-serif" font-size="9">纪念章</text>
      `;

    case 10: // 复古神秘学印刷风：星盘图案的圆章
      return `
        <circle cx="0" cy="0" r="39" fill="#EFE4CC" fill-opacity="0.88" stroke="#6E2620" stroke-width="2.8"/>
        <circle cx="0" cy="0" r="28" fill="none" stroke="#6E2620" stroke-width="1.4"/>
        <circle cx="0" cy="0" r="14" fill="none" stroke="#6E2620" stroke-width="1.2"/>
        <line x1="-38" y1="0" x2="38" y2="0" stroke="#6E2620" stroke-width="1.2"/>
        <line x1="0" y1="-38" x2="0" y2="38" stroke="#6E2620" stroke-width="1.2"/>
        <polygon points="${starPoints(0, 0, 26, 8, 8, 0)}" fill="none" stroke="#6E2620" stroke-width="1.2"/>
        <circle cx="0" cy="0" r="4" fill="#6E2620"/>
        <circle cx="19" cy="-19" r="3.5" fill="#6E2620"/>
      `;

    case 11: // 工业机能风：一张贴在信封上的条码标签「已检」
      return `
        <polygon points="-44,-26 34,-26 44,-16 44,26 -44,26" fill="#F5C700" stroke="#141618" stroke-width="2.5"/>
        <rect x="-36" y="-19" width="38" height="24" fill="#141618"/>
        <text x="-17" y="-1" text-anchor="middle" fill="#F5C700" font-family="'Noto Sans CJK SC',sans-serif" font-weight="900" font-size="15">已检</text>
        <g fill="#141618">
          <rect x="8" y="-18" width="3" height="34"/>
          <rect x="13" y="-18" width="1.5" height="34"/>
          <rect x="17" y="-18" width="4" height="34"/>
          <rect x="23" y="-18" width="2" height="34"/>
          <rect x="27" y="-18" width="3.5" height="34"/>
          <rect x="33" y="-18" width="2" height="34"/>
        </g>
        <text x="-17" y="18" text-anchor="middle" fill="#141618" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="8.5">CHK-077</text>
      `;

    case 12: // 蓝图工程绘图：标题栏里的审核签章
      return `
        <rect x="-42" y="-28" width="84" height="56" fill="#0D3B7A" stroke="#FFFFFF" stroke-width="2.4"/>
        <line x1="-42" y1="-6" x2="42" y2="-6" stroke="#FFFFFF" stroke-width="1.2"/>
        <line x1="8" y1="-6" x2="8" y2="28" stroke="#FFFFFF" stroke-width="1.2"/>
        <text x="0" y="-12" text-anchor="middle" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="700" font-size="10">APPROVED</text>
        <text x="-17" y="16" text-anchor="middle" fill="#8CD4FF" font-family="'Noto Sans CJK SC',sans-serif" font-weight="700" font-size="14">审核</text>
        <text x="25" y="15" text-anchor="middle" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-size="12">OK</text>
      `;

    case 13: // 水墨国风：一方朱文印章
      return `
        <rect x="-32" y="-32" width="64" height="64" rx="4" fill="#F6EFE0" fill-opacity="0.82" stroke="#B82A24" stroke-width="4.5"/>
        <rect x="-25" y="-25" width="50" height="50" fill="none" stroke="#B82A24" stroke-width="1.4"/>
        <text x="11" y="-4" text-anchor="middle" fill="#B82A24" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="20">墨</text>
        <text x="11" y="20" text-anchor="middle" fill="#B82A24" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="20">驿</text>
        <text x="-12" y="-4" text-anchor="middle" fill="#B82A24" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="20">鹈</text>
        <text x="-12" y="20" text-anchor="middle" fill="#B82A24" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="20">印</text>
      `;

    case 14: // 浮世绘：驿站的题签印
      return `
        <rect x="-22" y="-42" width="44" height="84" fill="#EFE4CA" stroke="#C84630" stroke-width="3.2"/>
        <rect x="-17" y="-37" width="34" height="74" fill="none" stroke="#1B4571" stroke-width="1.4"/>
        <rect x="-14" y="-34" width="28" height="18" fill="#C84630"/>
        <text x="0" y="-21" text-anchor="middle" fill="#EFE4CA" font-family="'Noto Serif CJK SC',serif" font-weight="700" font-size="11">驿</text>
        <text x="0" y="3" text-anchor="middle" fill="#1B4571" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="15">富</text>
        <text x="0" y="25" text-anchor="middle" fill="#1B4571" font-family="'Noto Serif CJK SC',serif" font-weight="900" font-size="15">士</text>
      `;

    case 15: // 剪纸艺术：剪纸窗花形的镂空印
      return `
        <g>
          <polygon points="${starPoints(0, 0, 40, 26, 8)}" fill="#D94336" stroke="#FFF4E6" stroke-width="2"/>
          <circle cx="0" cy="0" r="19" fill="#FFF4E6"/>
          <polygon points="${starPoints(0, 0, 17, 6, 8)}" fill="#D94336"/>
          <circle cx="0" cy="0" r="5" fill="#FFF4E6"/>
        </g>
      `;

    case 16: // 印象派：一笔油彩写成的画家签名
      return `
        <ellipse cx="0" cy="0" rx="42" ry="24" fill="#F6DF78" fill-opacity="0.32"/>
        <ellipse cx="10" cy="6" rx="28" ry="14" fill="#69A3D6" fill-opacity="0.32"/>
        <path d="M-34,12 C-24,-18 -14,-16 -10,6 C-6,-14 6,-18 10,8 C16,-10 26,-12 30,4 C33,10 38,6 40,-2"
          fill="none" stroke="#2A4D7A" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round"/>
        <path d="M-28,18 Q4,12 36,16" fill="none" stroke="#C85D3B" stroke-width="3" stroke-linecap="round"/>
      `;

    case 17: // 波普艺术：网点印成的「POW!」字样
      return `
        <polygon points="${starPoints(0, 0, 44, 24, 10)}" fill="#FFE100" stroke="#0D0D0F" stroke-width="3.2"/>
        <polygon points="${starPoints(0, 0, 36, 19, 10)}" fill="url(#pat-benday-red)"/>
        <text x="0" y="9" text-anchor="middle" fill="#F22929" stroke="#0D0D0F" stroke-width="2" paint-order="stroke"
          font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="21" transform="rotate(-8)">POW!</text>
      `;

    case 18: // 街头涂鸦：一个喷漆模板印
      return `
        <rect x="-40" y="-28" width="80" height="56" rx="4" fill="#1A1A1E" stroke="#A6FF00" stroke-width="2.5" stroke-dasharray="10 4"/>
        <text x="0" y="6" text-anchor="middle" fill="#A6FF00" font-family="'DejaVu Sans',sans-serif" font-weight="900" font-size="19" letter-spacing="2" transform="rotate(-6)">TAG!</text>
        <path d="M-24,14 L-24,24 M12,12 L12,26 M28,10 L28,19" stroke="#FF2A85" stroke-width="3.2" stroke-linecap="round"/>
        <circle cx="-30" cy="-16" r="2.2" fill="#00F0FF"/>
        <circle cx="32" cy="-14" r="2.5" fill="#FF2A85"/>
      `;

    case 19: // 像素艺术：像素字「STAGE CLEAR」
      return `
        <g shape-rendering="crispEdges">
          <rect x="-44" y="-24" width="88" height="48" fill="#1B2236"/>
          <rect x="-40" y="-20" width="80" height="40" fill="#2A4698"/>
          <rect x="-40" y="-20" width="80" height="4" fill="#F8D830"/>
          <rect x="-40" y="16" width="80" height="4" fill="#F8D830"/>
          <text x="0" y="-3" text-anchor="middle" fill="#F8D830" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="11.5">STAGE</text>
          <text x="0" y="12" text-anchor="middle" fill="#FFFFFF" font-family="'DejaVu Sans Mono',monospace" font-weight="900" font-size="11.5">CLEAR</text>
        </g>
      `;

    case 20: // 赛博朋克：一枚发光的二维码印
      return `
        <rect x="-34" y="-34" width="68" height="68" fill="#070B1C" stroke="#00F5FF" stroke-width="2.8"/>
        <g fill="#00F5FF">
          <rect x="-26" y="-26" width="16" height="16"/>
          <rect x="-22" y="-22" width="8" height="8" fill="#070B1C"/>
          <rect x="-20" y="-20" width="4" height="4"/>
          <rect x="10" y="-26" width="16" height="16"/>
          <rect x="14" y="-22" width="8" height="8" fill="#070B1C"/>
          <rect x="16" y="-20" width="4" height="4"/>
          <rect x="-26" y="10" width="16" height="16"/>
          <rect x="-22" y="14" width="8" height="8" fill="#070B1C"/>
          <rect x="-20" y="16" width="4" height="4"/>
          <rect x="-4" y="-24" width="6" height="6" fill="#FF1E8E"/>
          <rect x="-4" y="-12" width="6" height="12"/>
          <rect x="6" y="-4" width="10" height="6" fill="#FF1E8E"/>
          <rect x="-14" y="-2" width="6" height="6"/>
          <rect x="10" y="10" width="6" height="14"/>
          <rect x="20" y="12" width="6" height="12" fill="#FF1E8E"/>
          <rect x="-4" y="14" width="10" height="6"/>
        </g>
      `;

    case 21: // 蒸汽波：一个复古对话框「邮件已发送」
      return `
        <rect x="-45" y="-28" width="90" height="56" fill="#C0C0C0" stroke="#FFFFFF" stroke-width="2"/>
        <polyline points="-45,28 45,28 45,-28" fill="none" stroke="#404040" stroke-width="2.5"/>
        <rect x="-41" y="-24" width="82" height="14" fill="#000080"/>
        <text x="-37" y="-14" fill="#FFFFFF" font-family="'DejaVu Sans',sans-serif" font-size="8.5" font-weight="700">MAIL.EXE</text>
        <text x="0" y="4" text-anchor="middle" fill="#111111" font-family="'Noto Sans CJK SC',sans-serif" font-weight="700" font-size="11.5">邮件已发送</text>
        <rect x="-16" y="11" width="32" height="12" fill="#D8D8D8" stroke="#404040" stroke-width="1.2"/>
        <text x="0" y="20" text-anchor="middle" fill="#111" font-family="'DejaVu Sans',sans-serif" font-size="8.5" font-weight="700">OK</text>
      `;

    case 22: // 故障艺术：错位分色的报错图标
    default:
      return `
        <g transform="translate(-4,-2)" opacity="0.82">
          <polygon points="0,-36 38,30 -38,30" fill="none" stroke="#FF0055" stroke-width="4.5"/>
          <rect x="-4" y="-14" width="8" height="22" fill="#FF0055"/>
          <rect x="-4" y="14" width="8" height="8" fill="#FF0055"/>
        </g>
        <g transform="translate(4,2)" opacity="0.82">
          <polygon points="0,-36 38,30 -38,30" fill="none" stroke="#00FFFF" stroke-width="4.5"/>
          <rect x="-4" y="-14" width="8" height="22" fill="#00FFFF"/>
          <rect x="-4" y="14" width="8" height="8" fill="#00FFFF"/>
        </g>
        <polygon points="0,-36 38,30 -38,30" fill="#0B0C10" fill-opacity="0.72" stroke="#FFFFFF" stroke-width="3"/>
        <rect x="-3.5" y="-14" width="7" height="22" fill="#FFFFFF"/>
        <rect x="-3.5" y="14" width="7" height="8" fill="#FFFFFF"/>
      `;
  }
}
