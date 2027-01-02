/* ===== Astro engine: time, coordinates, ephemerides, catalog helpers ===== */
'use strict';

const DEG = Math.PI / 180;
const RAD = 180 / Math.PI;
const TAU = Math.PI * 2;
const AU_KM = 149597870.7;
const OBLIQUITY = 23.4392911 * DEG;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
const norm360 = d => ((d % 360) + 360) % 360;
const norm180 = d => { d = norm360(d); return d > 180 ? d - 360 : d; };
const mod = (n, m) => ((n % m) + m) % m;

function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}
function rgbCss(c, a = 1) {
  return `rgba(${Math.round(clamp(c[0], 0, 255))},${Math.round(clamp(c[1], 0, 255))},${Math.round(clamp(c[2], 0, 255))},${a})`;
}
function pad2(n) { return String(n).padStart(2, '0'); }

/* ---------- observatory presets ---------- */
const SITE_PRESETS = {
  shanghai: {
    id: 'shanghai', name: '上海 · 长江口夜空', short: '上海', lat: 31.2304, lon: 121.4737,
    tz: 'Asia/Shanghai', desc: '北纬 31° · 东亚季风夜空，冬季猎户座高悬东南。',
  },
  beijing: {
    id: 'beijing', name: '北京 · 燕山南麓', short: '北京', lat: 39.9042, lon: 116.4074,
    tz: 'Asia/Shanghai', desc: '北纬 40° · 燕山脚下的北方星空，北极星高度约 40°。',
  },
  tibet: {
    id: 'tibet', name: '西藏阿里 · 暗夜星空保护区', short: '阿里暗夜区', lat: 32.326, lon: 80.105,
    tz: 'Asia/Shanghai', desc: '海拔约 4,500 米的高原暗夜，银河与黄道光极为通透。',
  },
  greenwich: {
    id: 'greenwich', name: '格林威治 · 本初子午线', short: '格林威治', lat: 51.4779, lon: 0.0,
    tz: 'Europe/London', desc: '本初子午线所在地，北极星高度约 51.5°。',
  },
  sydney: {
    id: 'sydney', name: '悉尼 · 南半球星空', short: '悉尼', lat: -33.8688, lon: 151.2093,
    tz: 'Australia/Sydney', desc: '南纬 34° · 南十字座、半人马座与银河中心在夜空中升起。',
  },
  northpole: {
    id: 'northpole', name: '北极点 · 极夜观测站', short: '北极点', lat: 89.9, lon: 0.0,
    tz: 'UTC', desc: '极点冬季极夜：太阳长期位于地平线下，北极星几乎正当头顶。',
  },
};
const SITE_ORDER = ['shanghai', 'beijing', 'tibet', 'greenwich', 'sydney', 'northpole'];

const BORTLE = [
  null,
  { level: 1, name: '原始暗夜', limit: 7.0, mw: 1.00, desc: '无人工光污染，银河投下淡淡光影，黄道光与气辉可辨。' },
  { level: 2, name: '典型暗夜', limit: 6.7, mw: 0.92, desc: '接近自然暗夜，银河结构清晰，地平仅有微弱光晕。' },
  { level: 3, name: '乡村夜空', limit: 6.4, mw: 0.78, desc: '乡村边缘的澄澈夜空，银河尘埃带依然醒目。' },
  { level: 4, name: '乡村过渡带', limit: 6.0, mw: 0.60, desc: '远处城镇光晕可见，银河仍可辨认，但对比度下降。' },
  { level: 5, name: '郊区夜空', limit: 5.5, mw: 0.38, desc: '郊区薄雾与灯光叠加，银河仅剩淡淡云带。' },
  { level: 6, name: '亮郊夜空', limit: 5.0, mw: 0.20, desc: '天空泛灰橙，银河几乎隐没，暗星明显减少。' },
  { level: 7, name: '郊城过渡带', limit: 4.6, mw: 0.09, desc: '城市边缘的橙黄色天光，仅亮星与主要星座可辨。' },
  { level: 8, name: '城市夜空', limit: 4.1, mw: 0.03, desc: '强烈人工天光，星点稀疏，银河不可见。' },
  { level: 9, name: '市中心', limit: 3.5, mw: 0.00, desc: '繁华市中心：地平橙黄光害强烈，只余最明亮的恒星与行星。' },
];

/* ---------- timezone helpers (works offline with Intl) ---------- */
const _dtfCache = new Map();
function _dtf(tz) {
  if (!_dtfCache.has(tz)) {
    _dtfCache.set(tz, new Intl.DateTimeFormat('en-GB', {
      timeZone: tz, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
    }));
  }
  return _dtfCache.get(tz);
}
function zonedParts(ms, tz) {
  const parts = _dtf(tz).formatToParts(new Date(ms));
  const o = {};
  for (const p of parts) if (p.type !== 'literal') o[p.type] = +p.value;
  return { y: o.year, mo: o.month, d: o.day, h: o.hour, mi: o.minute, s: o.second };
}
function zoneOffsetMin(ms, tz) {
  const p = zonedParts(ms, tz);
  const asUtc = Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s);
  return Math.round((asUtc - Math.floor(ms / 1000) * 1000) / 60000);
}
function zoneOffsetLabel(ms, tz) {
  const off = zoneOffsetMin(ms, tz);
  const sign = off >= 0 ? '+' : '−';
  const a = Math.abs(off);
  const h = Math.floor(a / 60), m = a % 60;
  return `UTC${sign}${h}${m ? ':' + pad2(m) : ''}`;
}
function wallTimeToUtc(y, mo, d, h, mi, tz) {
  const target = Date.UTC(y, mo - 1, d, h, mi, 0);
  let guess = target;
  for (let i = 0; i < 3; i++) {
    guess = target - zoneOffsetMin(guess, tz) * 60000;
  }
  return guess;
}
function timeParts(ms, utc) {
  if (utc) {
    const dt = new Date(ms);
    return { y: dt.getUTCFullYear(), mo: dt.getUTCMonth() + 1, d: dt.getUTCDate(), h: dt.getUTCHours(), mi: dt.getUTCMinutes(), s: dt.getUTCSeconds() };
  }
  return null;
}
function dateInputValue(ms, tz, utc) {
  const p = utc ? timeParts(ms, true) : zonedParts(ms, tz);
  return `${p.y}-${pad2(p.mo)}-${pad2(p.d)}`;
}
function timeInputValue(ms, tz, utc) {
  const p = utc ? timeParts(ms, true) : zonedParts(ms, tz);
  return `${pad2(p.h)}:${pad2(p.mi)}`;
}
function hmFromMs(ms, tz, utc) {
  const p = utc ? timeParts(ms, true) : zonedParts(ms, tz);
  return `${pad2(p.h)}:${pad2(p.mi)}`;
}
function inputToUtc(dateStr, timeStr, tz, utc) {
  const [y, mo, d] = (dateStr || '').split('-').map(Number);
  const [h, mi] = (timeStr || '00:00').split(':').map(Number);
  if (!y || !mo || !d || Number.isNaN(h)) return null;
  if (utc) return Date.UTC(y, mo - 1, d, h, mi || 0, 0);
  return wallTimeToUtc(y, mo, d, h, mi || 0, tz);
}

/* ---------- angles & coordinates ---------- */
function julianDate(ms) { return ms / 86400000 + 2440587.5; }
function gmstDeg(jd) {
  const d = jd - 2451545.0;
  const T = d / 36525;
  return norm360(280.46061837 + 360.98564736629 * d + 0.000387933 * T * T - T * T * T / 38710000);
}
function lstDeg(jd, lonDeg) { return norm360(gmstDeg(jd) + lonDeg); }

function altAzToVec(altDeg, azDeg) {
  const a = altDeg * DEG, z = azDeg * DEG, ca = Math.cos(a);
  return [ca * Math.sin(z), ca * Math.cos(z), Math.sin(a)];
}
function vecToAltAz(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  const U = clamp(v[2] / len, -1, 1);
  return { alt: Math.asin(U) * RAD, az: norm360(Math.atan2(v[0], v[1]) * RAD) };
}
function eqVec(raDeg, decDeg) {
  const r = raDeg * DEG, d = decDeg * DEG, cd = Math.cos(d);
  return [cd * Math.cos(r), cd * Math.sin(r), Math.sin(d)];
}
function vecEqToRaDec(v) {
  const len = Math.hypot(v[0], v[1], v[2]) || 1;
  return { ra: norm360(Math.atan2(v[1], v[0]) * RAD), dec: Math.asin(clamp(v[2] / len, -1, 1)) * RAD };
}
function eqToHorizVec(x, y, z, latRad, lstRad) {
  const cl = Math.cos(latRad), sl = Math.sin(latRad);
  const cL = Math.cos(lstRad), sL = Math.sin(lstRad);
  const xm = x * cL + y * sL;        // toward meridian (south)
  const ym = -x * sL + y * cL;       // east component (cos(dec) sin H)
  return [ym, z * cl - xm * sl, z * sl + xm * cl];
}
function horizVecToEq(v, latRad, lstRad) {
  const cl = Math.cos(latRad), sl = Math.sin(latRad);
  const xm = -v[1] * sl + v[2] * cl;
  const ym = v[0];
  const z = v[1] * cl + v[2] * sl;
  const cL = Math.cos(lstRad), sL = Math.sin(lstRad);
  return [xm * cL - ym * sL, xm * sL + ym * cL, z];
}
function raDecToHoriz(raDeg, decDeg, latDeg, lstDegVal) {
  const v = eqToHorizVec(...eqVec(raDeg, decDeg), latDeg * DEG, lstDegVal * DEG);
  return vecToAltAz(v);
}
/* Bennett low-altitude refraction approximation (apparent = true + R) */
function refractionDeg(trueAlt) {
  if (trueAlt < -1.2 || trueAlt > 90) return 0;
  const a = Math.max(-1.0, trueAlt);
  const r = 1.02 / Math.tan((a + 10.3 / (a + 5.11)) * DEG);
  return clamp(r / 60, 0, 1.0);
}
function applyRefractionToVec(v, enabled) {
  if (!enabled) return v;
  const a = vecToAltAz(v);
  const corr = refractionDeg(a.alt);
  if (corr <= 0) return v;
  return altAzToVec(a.alt + corr, a.az);
}

/* galactic <-> equatorial J2000 (standard rotation matrix) */
const GAL_MATRIX = [
  [-0.0548755604, -0.8734370902, -0.4838350155],
  [0.4941094279, -0.4448296300, 0.7469822445],
  [-0.8676661490, -0.1980763734, 0.4559837762],
];
function galToEqVec(lDeg, bDeg) {
  const l = lDeg * DEG, b = bDeg * DEG, cb = Math.cos(b);
  const x = cb * Math.cos(l), y = cb * Math.sin(l), z = Math.sin(b);
  const M = GAL_MATRIX;
  // GAL_MATRIX transforms J2000 equatorial -> galactic, so galactic -> equatorial uses its transpose.
  return [
    M[0][0] * x + M[1][0] * y + M[2][0] * z,
    M[0][1] * x + M[1][1] * y + M[2][1] * z,
    M[0][2] * x + M[1][2] * y + M[2][2] * z,
  ];
}
function eqVecToGal(v) {
  const M = GAL_MATRIX;
  const x = M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2];
  const y = M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2];
  const z = M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2];
  return { l: norm360(Math.atan2(y, x) * RAD), b: Math.asin(clamp(z, -1, 1)) * RAD };
}
function eclToEqVec(lonDeg, latDeg, eps = OBLIQUITY) {
  const l = lonDeg * DEG, b = latDeg * DEG, cb = Math.cos(b);
  const x = cb * Math.cos(l), y = cb * Math.sin(l), z = Math.sin(b);
  const ce = Math.cos(eps), se = Math.sin(eps);
  return [x, y * ce - z * se, y * se + z * ce];
}

/* ---------- star colours / spectra ---------- */
const BV_STOPS = [
  [-0.40, [140, 168, 255]], [-0.18, [168, 188, 255]], [0.00, [198, 214, 255]],
  [0.30, [240, 242, 255]], [0.58, [255, 246, 235]], [0.82, [255, 224, 184]],
  [1.20, [255, 195, 142]], [1.65, [255, 163, 112]], [2.10, [255, 134, 96]],
];
function bvToRgb(bv) {
  bv = clamp(Number.isFinite(bv) ? bv : 0.65, -0.4, 2.1);
  for (let i = 0; i < BV_STOPS.length - 1; i++) {
    const a = BV_STOPS[i], b = BV_STOPS[i + 1];
    if (bv >= a[0] && bv <= b[0]) return mixRgb(a[1], b[1], (bv - a[0]) / (b[0] - a[0]));
  }
  return [255, 240, 225];
}
function bvToTemp(bv) {
  bv = clamp(Number.isFinite(bv) ? bv : 0.65, -0.4, 2.1);
  const t = 4600 * (1 / (0.92 * bv + 1.70) + 1 / (0.92 * bv + 0.62));
  return Math.round(clamp(t, 2400, 42000) / 50) * 50;
}
function spectralLetter(spec, bv) {
  const m = /^\s*([OBAFGKM])/i.exec(spec || '');
  if (m) return m[1].toUpperCase();
  if (bv < -0.30) return 'O';
  if (bv < -0.02) return 'B';
  if (bv < 0.30) return 'A';
  if (bv < 0.58) return 'F';
  if (bv < 0.80) return 'G';
  if (bv < 1.40) return 'K';
  return 'M';
}
function spectralZh(letter) {
  return ({ O: '蓝巨星', B: '蓝白星', A: '白星', F: '黄白星', G: '黄矮星', K: '橙矮星', M: '红矮星/红巨星' })[letter] || '恒星';
}

/* ---------- display formatting ---------- */
const GREEK = {
  Alp: 'α', Bet: 'β', Gam: 'γ', Del: 'δ', Eps: 'ε', Zet: 'ζ', Eta: 'η', The: 'θ',
  Iot: 'ι', Kap: 'κ', Lam: 'λ', Mu: 'μ', Nu: 'ν', Xi: 'ξ', Omi: 'ο', Pi: 'π',
  Rho: 'ρ', Sig: 'σ', Tau: 'τ', Ups: 'υ', Phi: 'φ', Chi: 'χ', Psi: 'ψ', Ome: 'ω',
};
const SUP = { 1: '¹', 2: '²', 3: '³', 4: '⁴', 5: '⁵', 6: '⁶' };
function bayerLabel(bayer, con) {
  if (!bayer) return '';
  const m = /^([A-Z][a-z]{2})(?:-(\d+))?$/.exec(bayer);
  if (!m) return `${bayer} ${con || ''}`.trim();
  const g = GREEK[m[1]] || m[1];
  return `${g}${m[2] ? (SUP[m[2]] || m[2]) : ''} ${con || ''}`.trim();
}
function splitBayerRoot(bayer) {
  return (bayer || '').split('-')[0];
}
function fmtRA(deg, short = false) {
  deg = norm360(deg);
  let totalSec = Math.round(norm360(deg) / 15 * 3600);
  let h = Math.floor(totalSec / 3600) % 24;
  const m = Math.floor((totalSec % 3600) / 60), s = totalSec % 60;
  if (short) return `${pad2(h)}h ${pad2(m)}m`;
  return `${pad2(h)}h ${pad2(m)}m ${pad2(s)}s`;
}
function fmtDec(deg, short = false) {
  const sign = deg < 0 ? '−' : '+';
  let totalSec = Math.round(Math.abs(deg) * 3600);
  const d = Math.floor(totalSec / 3600), m = Math.floor((totalSec % 3600) / 60), s = totalSec % 60;
  if (short) return `${sign}${pad2(d)}° ${pad2(m)}′`;
  return `${sign}${pad2(d)}° ${pad2(m)}′ ${pad2(s)}″`;
}
function fmtDeg(v, digits = 1) { return `${v >= 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}°`; }
function fmtAz(v) { return `${norm360(v).toFixed(1)}°`; }
function fmtMag(v) { return (v >= 0 ? '+' : '−') + Math.abs(v).toFixed(2); }
function fmtNumber(v) { return Math.round(v).toLocaleString('en-US'); }
function fmtLatLon(lat, lon) {
  const ns = lat >= 0 ? 'N' : 'S', ew = lon >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(2)}°${ns} · ${Math.abs(lon).toFixed(2)}°${ew}`;
}
function fmtAngularSize(arcmin) {
  if (arcmin >= 60) return `${(arcmin / 60).toFixed(2)}°`;
  return `${arcmin < 10 ? arcmin.toFixed(1) : Math.round(arcmin)}′`;
}

/* ---------- Keplerian solar-system ephemeris ---------- */
function solveKepler(Mdeg, e) {
  const Mr = norm360(Mdeg) * DEG;
  let E = Mr + e * Math.sin(Mr);
  for (let i = 0; i < 10; i++) {
    const dE = (E - e * Math.sin(E) - Mr) / (1 - e * Math.cos(E));
    E -= dE;
    if (Math.abs(dE) < 1e-10) break;
  }
  return E;
}
const PLANET_DEFS = [
  {
    id: 'mercury', zh: '水星', en: 'Mercury', sym: '☿', rgb: [192, 184, 170], color: '#c0b8aa',
    N: [48.3313, 3.24587e-5], i: [7.0047, 5.00e-8], w: [29.1241, 1.01444e-5],
    a: 0.387098, e: [0.205635, 5.59e-10], M: [168.6562, 4.0923344368], radiusKm: 2439.7,
    note: '最靠近太阳的行星，公转周期约 88 天；总在晨光或暮光的地平线附近出现，难以在深夜观测。',
  },
  {
    id: 'venus', zh: '金星', en: 'Venus', sym: '♀', rgb: [255, 228, 170], color: '#ffe4aa',
    N: [76.6799, 2.46590e-5], i: [3.3946, 2.75e-8], w: [54.8910, 1.38374e-5],
    a: 0.723330, e: [0.006773, -1.302e-9], M: [48.0052, 1.6021302244], radiusKm: 6051.8,
    note: '被浓密二氧化碳云层包裹，反照率极高，是夜空中仅次于日月的明亮行星；凌晨称启明星，黄昏称长庚星。',
  },
  {
    id: 'mars', zh: '火星', en: 'Mars', sym: '♂', rgb: [235, 132, 96], color: '#eb8460',
    N: [49.5574, 2.11081e-5], i: [1.8497, -1.78e-8], w: [286.5016, 2.92961e-5],
    a: 1.523688, e: [0.093405, 2.516e-9], M: [18.6021, 0.5240207766], radiusKm: 3389.5,
    note: '表面遍布氧化铁尘埃而呈锈红色；轨道偏心率较大，冲日前后亮度与视直径变化显著。',
  },
  {
    id: 'jupiter', zh: '木星', en: 'Jupiter', sym: '♃', rgb: [235, 201, 156], color: '#ebc99c',
    N: [100.4542, 2.76854e-5], i: [1.3030, -1.557e-7], w: [273.8777, 1.64505e-5],
    a: 5.20256, e: [0.048498, 4.469e-9], M: [19.8950, 0.0830853001], radiusKm: 69911,
    note: '太阳系最大的行星，质量超过其他行星总和；双筒望远镜即可看到伽利略四大卫星，高倍下可见云带。',
  },
  {
    id: 'saturn', zh: '土星', en: 'Saturn', sym: '♄', rgb: [235, 216, 164], color: '#ebd8a4',
    N: [113.6634, 2.38980e-5], i: [2.4886, -1.081e-7], w: [339.3939, 2.97661e-5],
    a: 9.55475, e: [0.055546, -9.499e-9], M: [316.9670, 0.0334442282], radiusKm: 58232,
    note: '以壮丽光环闻名的气态巨行星；约 30× 以上目镜即可把光环与本体分开，是目镜观测的经典目标。',
  },
];
function sunElements(d) {
  const w = 282.9404 + 4.70935e-5 * d;
  const e = 0.016709 - 1.151e-9 * d;
  const M = 356.0470 + 0.9856002585 * d;
  return { w, e, M };
}
function sunGeocentric(d) {
  const { w, e, M } = sunElements(d);
  const E = solveKepler(M, e);
  const xv = Math.cos(E) - e, yv = Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv);
  const r = Math.hypot(xv, yv);
  const lon = norm360(v * RAD + w);
  return { lon, lat: 0, r, xs: r * Math.cos(lon * DEG), ys: r * Math.sin(lon * DEG) };
}
function planetState(def, d, sun) {
  const N = (def.N[0] + def.N[1] * d) * DEG;
  const inc = (def.i[0] + def.i[1] * d) * DEG;
  const w = (def.w[0] + def.w[1] * d) * DEG;
  const a = def.a;
  const e = def.e[0] + def.e[1] * d;
  const M = def.M[0] + def.M[1] * d;
  const E = solveKepler(M, e);
  const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv), r = Math.hypot(xv, yv);
  const vw = v + w;
  const cosN = Math.cos(N), sinN = Math.sin(N), cosI = Math.cos(inc), sinI = Math.sin(inc);
  const xh = r * (cosN * Math.cos(vw) - sinN * Math.sin(vw) * cosI);
  const yh = r * (sinN * Math.cos(vw) + cosN * Math.sin(vw) * cosI);
  const zh = r * Math.sin(vw) * sinI;
  const xg = xh + sun.xs, yg = yh + sun.ys, zg = zh;
  const delta = Math.hypot(xg, yg, zg);
  const lon = norm360(Math.atan2(yg, xg) * RAD);
  const lat = Math.atan2(zg, Math.hypot(xg, yg)) * RAD;
  const vec = eclToEqVec(lon, lat);
  const { ra, dec } = vecEqToRaDec(vec);
  const phase = Math.acos(clamp((r * r + delta * delta - 1) / (2 * r * delta), -1, 1)) * RAD;
  let mag;
  switch (def.id) {
    case 'mercury': mag = -0.42 + 5 * Math.log10(r * delta) + 0.0380 * phase - 0.000273 * phase * phase + 0.000002 * phase ** 3; break;
    case 'venus': mag = -4.40 + 5 * Math.log10(r * delta) + 0.0009 * phase + 0.000239 * phase * phase - 0.00000065 * phase ** 3; break;
    case 'mars': mag = -1.52 + 5 * Math.log10(r * delta) + 0.016 * phase; break;
    case 'jupiter': mag = -9.40 + 5 * Math.log10(r * delta) + 0.005 * phase; break;
    default: mag = -8.88 + 5 * Math.log10(r * delta) + 0.044 * phase;
  }
  const angDiam = 2 * Math.atan(def.radiusKm / (delta * AU_KM)) * 206264.806;
  return {
    id: def.id, kind: 'planet', zh: def.zh, en: def.en, sym: def.sym, rgb: def.rgb, color: def.color,
    ra, dec, vec, mag, phase, distAU: delta, distKm: delta * AU_KM, rHelio: r,
    angDiamArcsec: angDiam, angularRadiusDeg: angDiam / 7200, note: def.note,
  };
}
function moonState(d, sun) {
  const N = (125.1228 - 0.0529538083 * d) * DEG;
  const inc = 5.1454 * DEG;
  const w = (318.0634 + 0.1643573223 * d) * DEG;
  const a = 60.2666;
  const e = 0.054900;
  const M = norm360(115.3654 + 13.0649929509 * d);
  const E = solveKepler(M, e);
  const xv = a * (Math.cos(E) - e), yv = a * Math.sqrt(1 - e * e) * Math.sin(E);
  const v = Math.atan2(yv, xv), r0 = Math.hypot(xv, yv);
  const vw = v + w;
  const xh = r0 * (Math.cos(N) * Math.cos(vw) - Math.sin(N) * Math.sin(vw) * Math.cos(inc));
  const yh = r0 * (Math.sin(N) * Math.cos(vw) + Math.cos(N) * Math.sin(vw) * Math.cos(inc));
  const zh = r0 * Math.sin(vw) * Math.sin(inc);
  let lon = norm360(Math.atan2(yh, xh) * RAD);
  let lat = Math.atan2(zh, Math.hypot(xh, yh)) * RAD;
  let r = r0;
  // principal lunar perturbations (Schlyter)
  const Ms = norm360(356.0470 + 0.9856002585 * d);
  const ws = 282.9404 + 4.70935e-5 * d;
  const Ls = norm360(Ms + ws);
  const Lm = norm360(M + w * RAD + N * RAD);
  const D = norm360(Lm - Ls);
  const F = norm360(Lm - N * RAD);
  const rad = Math.PI / 180;
  lon += -1.274 * Math.sin((M - 2 * D) * rad) + 0.658 * Math.sin(2 * D * rad)
    - 0.186 * Math.sin(Ms * rad) - 0.059 * Math.sin((2 * M - 2 * D) * rad)
    - 0.057 * Math.sin((M - 2 * D + Ms) * rad) + 0.053 * Math.sin((M + 2 * D) * rad)
    + 0.046 * Math.sin((2 * D - Ms) * rad) + 0.041 * Math.sin((M - Ms) * rad)
    - 0.035 * Math.sin(D * rad) - 0.031 * Math.sin((M + Ms) * rad)
    - 0.015 * Math.sin((2 * F - 2 * D) * rad) + 0.011 * Math.sin((M - 4 * D) * rad);
  lat += -0.173 * Math.sin((F - 2 * D) * rad) - 0.055 * Math.sin((M - F - 2 * D) * rad)
    - 0.046 * Math.sin((M + F - 2 * D) * rad) + 0.033 * Math.sin((F + 2 * D) * rad)
    + 0.017 * Math.sin((2 * M + F) * rad);
  r += -0.58 * Math.cos((M - 2 * D) * rad) - 0.46 * Math.cos(2 * D * rad);
  lon = norm360(lon);
  const vec = eclToEqVec(lon, lat);
  const { ra, dec } = vecEqToRaDec(vec);
  const elong = Math.acos(clamp(vec[0] * eqVec(sun.ra, sun.dec)[0] + vec[1] * eqVec(sun.ra, sun.dec)[1] + vec[2] * eqVec(sun.ra, sun.dec)[2], -1, 1)) * RAD;
  const dLon = norm180(lon - sun.lon);
  const waxing = dLon >= 0;
  const illum = (1 - Math.cos(elong * DEG)) / 2;
  const k = elong / 360; // 0 new, .5 full
  let phaseName;
  if (elong < 12) phaseName = '新月';
  else if (elong < 82) phaseName = '蛾眉月';
  else if (elong < 98) phaseName = '上弦月';
  else if (elong < 168) phaseName = '盈凸月';
  else if (elong <= 192) phaseName = '满月';
  else if (elong <= 262) phaseName = '亏凸月';
  else if (elong <= 278) phaseName = '下弦月';
  else if (elong <= 348) phaseName = '残月';
  else phaseName = '新月';
  const phaseAngle = 180 - elong;
  const mag = -12.74 + 0.026 * phaseAngle + 4e-9 * phaseAngle ** 4;
  const distKm = r * 6378.14;
  const radiusKm = 1737.4;
  const angDiam = 2 * Math.atan(radiusKm / distKm) * 206264.806;
  return {
    id: 'moon', kind: 'moon', zh: '月球', en: 'Moon', sym: '☾', rgb: [225, 228, 232], color: '#e1e4e8',
    ra, dec, vec, mag, distKm, rEarth: r, angularRadiusDeg: angDiam / 7200, angDiamArcsec: angDiam,
    phase: { elong, illum, k, waxing, name: phaseName, phaseAngle }, note: '地球唯一的天然卫星，平均距离约 38.4 万千米；月相由日月黄经差决定，约 29.53 天循环一轮。',
  };
}
function solarSystem(jd, latDeg = 31.23, lonDeg = 121.47, refraction = true) {
  const d = jd - 2451543.5;
  const sg = sunGeocentric(d);
  const sunVecEq = eclToEqVec(sg.lon, 0);
  const sunRD = vecEqToRaDec(sunVecEq);
  const sun = {
    id: 'sun', kind: 'sun', zh: '太阳', en: 'Sun', sym: '☉', rgb: [255, 226, 168], color: '#ffe2a8',
    ra: sunRD.ra, dec: sunRD.dec, vec: sunVecEq, mag: -26.74, distAU: sg.r, distKm: sg.r * AU_KM,
    lon: sg.lon, angularRadiusDeg: 0.2666, angDiamArcsec: 1919, note: '太阳是太阳系的引力与能量中心。它的地平高度决定昼夜、晨昏蒙影与天空底色。',
  };
  const moon = moonState(d, { ...sun, ...sg });
  const planets = PLANET_DEFS.map(def => planetState(def, d, sg));
  const lst = lstDeg(jd, lonDeg);
  const latRad = latDeg * DEG, lstRad = lst * DEG;
  const bodies = [sun, moon, ...planets];
  for (const b of bodies) {
    let hv = eqToHorizVec(b.vec[0], b.vec[1], b.vec[2], latRad, lstRad);
    hv = applyRefractionToVec(hv, refraction);
    const aa = vecToAltAz(hv);
    b.horiz = hv; b.alt = aa.alt; b.az = aa.az;
  }
  return { jd, lst, gmst: gmstDeg(jd), sun, moon, planets, bodies, refraction };
}
function twilightInfo(sunAlt) {
  if (sunAlt > -0.833) return { key: 'day', label: '白昼 · 天空明亮', short: '白昼' };
  if (sunAlt > -6) return { key: 'civil', label: '民用晨昏蒙影', short: '民用晨昏' };
  if (sunAlt > -12) return { key: 'nautical', label: '航海晨昏蒙影', short: '航海晨昏' };
  if (sunAlt > -18) return { key: 'astronomical', label: '天文晨昏蒙影', short: '天文昏影' };
  return { key: 'night', label: '深夜 · 天文暗夜', short: '天文暗夜' };
}
function moonPhaseGlyph(k, waxing) {
  // Unicode moon phase glyphs are easy to render in the compact UI.
  const idx = Math.round(norm360(k * 360) / 45) % 8;
  const wax = ['🌑', '🌒', '🌓', '🌔', '🌕', '🌖', '🌗', '🌘'];
  return wax[idx] || '🌙';
}

/* ---------- global catalog model (built after catalog.js loads) ---------- */
const A = {
  stars: [], constellations: [], dso: [],
  starByProper: new Map(), starByBayerCon: new Map(),
};
function buildCatalogModel() {
  A.stars = STAR_ROWS.map((r, i) => {
    const [ra, dec, mag, bv, distLy, bayer, con, proper, zh, spec, label] = r;
    const rgb = bvToRgb(bv);
    const letter = spectralLetter(spec, bv);
    const temp = bvToTemp(bv);
    const bayerFmt = bayerLabel(bayer, con);
    const display = zh || proper || bayerFmt || label || `星 #${i + 1}`;
    const latin = proper || bayerFmt || label || `Star ${i + 1}`;
    const vec = eqVec(ra, dec);
    const colorCss = rgbCss(rgb, 1);
    return {
      idx: i, ra, dec, mag, bv, distLy, bayer, con, proper, zh, spec, label,
      rgb, colorCss, letter, temp, bayerFmt, display, latin, vec,
      searchText: `${zh} ${proper || ''} ${bayerFmt} ${label} ${con}`.toLowerCase(),
    };
  });
  for (const s of A.stars) {
    if (s.proper) A.starByProper.set(s.proper.toLowerCase(), s);
    if (s.bayer && s.con) {
      const key = `${s.con}:${splitBayerRoot(s.bayer)}`;
      if (!A.starByBayerCon.has(key)) A.starByBayerCon.set(key, s);
    }
  }
  A.constellations = CONSTELLATIONS.map((c, i) => {
    const segs = c.lines.map(([a, b]) => [a, b]);
    // label anchor: mean equatorial unit vector of all stars on the figure
    let sx = 0, sy = 0, sz = 0, count = 0;
    const seen = new Set();
    for (const [a, b] of segs) {
      for (const idx of [a, b]) {
        if (seen.has(idx)) continue;
        seen.add(idx);
        const v = A.stars[idx].vec;
        sx += v[0]; sy += v[1]; sz += v[2]; count++;
      }
    }
    const len = Math.hypot(sx, sy, sz) || 1;
    const vec = [sx / len, sy / len, sz / len];
    const { ra, dec } = vecEqToRaDec(vec);
    const main = A.stars[c.main] || A.stars[segs[0][0]];
    return {
      idx: i, id: c.id, zh: c.zh, en: c.en, note: c.note, segs, vec, ra, dec, main,
      searchText: `${c.zh} ${c.en} ${c.id} constellation 星座`.toLowerCase(),
    };
  });
  A.dso = DSO_LIST.map((d, i) => {
    const vec = eqVec(d.ra, d.dec);
    const gal = eqVecToGal(vec);
    return {
      ...d, idx: i, vec, gal, colorKind: d.kind === 'galaxy' ? 'galaxy' : (d.kind === 'open' || d.kind === 'globular') ? 'cluster' : 'nebula',
      searchText: `${d.id} ${d.zh} ${d.en} ${d.typeZh} messier 梅西耶`.toLowerCase(),
    };
  });
}
