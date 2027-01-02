/* ===== Sky & eyepiece renderer (pure Canvas 2D) ===== */
'use strict';

/* ---------- deterministic random helpers ---------- */
function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
function gauss(rng) {
  let u = 0, v = 0;
  while (u === 0) u = rng();
  while (v === 0) v = rng();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(TAU * v);
}
function hash32(...nums) {
  let h = 2166136261 >>> 0;
  for (const n of nums) {
    h ^= (n | 0) + 0x9e3779b9 + (h << 6) + (h >>> 2);
    h = Math.imul(h ^ (h >>> 16), 2246822507);
    h = Math.imul(h ^ (h >>> 13), 3266489909);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

/* ---------- curated notes & aliases ---------- */
const STAR_NOTES = {
  Sirius: '夜空中最明亮的恒星，距离约 8.6 光年，实为双星系统：主星是蓝白色 A 型主序星，伴星是一颗致密白矮星。',
  Canopus: '全天第二亮恒星，位于南天船底座，是一颗明亮的黄白色亮巨星与超巨星，也是航天器常用的导航星。',
  Arcturus: '北天最亮的橙色巨星，距离约 37 光年，以较大的自行著称；沿北斗七星勺柄弧线可找到它。',
  Vega: '夏季大三角顶点之一，曾是公元前 12000 年左右的北极星；天琴座 M57 环状星云就在其东南方。',
  Capella: '御夫座最亮的黄色巨星系统，由两对双星组成；在北纬 40° 以北可终年不落。',
  Rigel: '猎户座右脚的蓝白色超巨星，光度极高，距离约 860 光年；目镜中可见蓝色光晕。',
  Procyon: '小犬座主星，距离约 11.5 光年，与天狼星一样拥有白矮星伴星；冬季大三角的顶点之一。',
  Achernar: '波江座尾端的蓝白色高速自转恒星，因自转极快而明显扁平，是南极星空的重要导航星。',
  Betelgeuse: '猎户座右肩的红色超巨星，半径可达太阳数百倍；亮度有准周期变化，最终将以超新星爆发结束一生。',
  Altair: '天鹰座的白色主序星，距离约 17 光年，自转速度极快；与织女星隔银河相望，是夏季大三角顶点。',
  Aldebaran: '金牛座 V 形牛脸的橙色巨星，距离约 65 光年，位于毕星团前景方向，并非毕星团成员。',
  Spica: '室女座蓝白色密近双星系统，两颗星彼此绕转周期仅约 4 天，是春季大三角的顶点之一。',
  Antares: '天蝎座心脏位置的红色超巨星，直径约为太阳的 700 倍；名称意为“火星的对手”。',
  Pollux: '双子座较亮的橙色巨星，距离约 34 光年，已确认拥有行星；与北河二组成双子头部。',
  Fomalhaut: '南鱼座主星，距离约 25 光年，周围环绕明显的岩屑盘，是秋季南天孤星。',
  Deneb: '天鹅座尾部的蓝白色超巨星，距离遥远、光度极高；天津四、织女星与牛郎星组成夏季大三角。',
  Regulus: '狮子座心脏的蓝白色主序星，自转极快而呈扁球状；几乎位于黄道上，会被月球与行星遮掩。',
  Castor: '双子座北侧的六合星系统，望远镜中可分辨两颗蓝白色主星，是著名的目视双星。',
  Polaris: '当代北极星，是一颗黄色超巨星与造父变星；它的地平高度约等于观测者纬度，在北极点几乎位于天顶。',
  Mizar: '大熊座北斗七星勺柄中段的名双星，与 11.8 角分外的辅（Alcor）组成肉眼可辨的目视双星。',
  Alcor: '大熊座北斗勺柄旁较暗的伴星，与开阳组成著名的目视双星“开阳与辅”。',
  Acrux: '南十字座最南端的蓝白色多星系统，是南半球夜空中最亮的恒星之一。',
  Mimosa: '南十字座东臂的蓝色巨星，距离约 280 光年，是南天深空照片中的常客。',
  Gacrux: '南十字座北端的红色巨星，距离约 89 光年，是距地球最近的红巨星之一。',
  Alpheratz: '仙女座最亮星，也是飞马座大四边形东北角的共同顶点，历史上曾被称为壁宿二。',
  Elnath: '金牛座北侧牛角尖，同时被御夫座五边形借用；是一颗蓝白色巨星。',
  Albireo: '天鹅座头部的著名金蓝目视双星，相距约 35 角秒；60× 以上的目镜中呈金色与蓝色两颗星点。',
  Rasalhague: '蛇夫座主星，位于天赤道附近；从地球看，太阳每年约 11 月底至 12 月中旬经过该方向。',
};
const CON_ZH_BY_ID = {};
const DOUBLE_SPECS = [
  { keys: ['Bet-1', 'Cyg'], name: '辇道增七', sep: 35, pa: 54, dmag: 2.3, bv2: -0.04, note: '金蓝双星' },
  { keys: ['Alp', 'Gem'], name: '北河二', sep: 4.0, pa: 52, dmag: 1.3, bv2: 0.0, note: '目视双星' },
  { keys: ['Gam', 'And'], name: '天大将军一', sep: 9.6, pa: 63, dmag: 2.5, bv2: -0.05, note: '橙蓝双星' },
  { center: [281.19, 39.67], name: '织女二 ε Lyr', sep: 208, pa: 173, dmag: 0.15, bv2: 0.12, magA: 5.0, bvA: 0.12, note: '双双星' },
];

function wpick(list, rng) { return list[Math.min(list.length - 1, Math.floor(rng() * list.length))]; }
function makeGlowSprite(rgb, size = 128, inner = 0.88, mid = 0.34) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const g = x.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, rgbCss(rgb, inner));
  g.addColorStop(0.26, rgbCss(rgb, mid));
  g.addColorStop(0.62, rgbCss(rgb, mid * 0.22));
  g.addColorStop(1, rgbCss(rgb, 0));
  x.fillStyle = g; x.fillRect(0, 0, size, size);
  return c;
}
const AZ_NAMES = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'];
function azName(az) {
  const i = Math.round(norm360(az) / 45) % 8;
  return `${AZ_NAMES[i]}${i % 2 === 0 ? '' : '偏'}${i % 2 === 0 ? '' : ''}`.trim() || AZ_NAMES[i];
}
function compassName(az) {
  const dirs = ['正北', '东北', '正东', '东南', '正南', '西南', '正西', '西北'];
  return dirs[Math.round(norm360(az) / 45) % 8];
}

/* ---------- Milky Way particle cloud ---------- */
function buildMilkyWay() {
  const rng = mulberry32(20261231);
  const clouds = [], dust = [], grains = [];
  const diff = (a, b) => { let d = Math.abs(norm180(a - b)); return d; };
  // Soft luminous star clouds concentrated along the galactic plane, richer toward the centre.
  // Many overlapping small soft puffs are used instead of a few large blobs so the band reads as a continuous river.
  let guard = 0;
  while (clouds.length < 1300 && guard++ < 14000) {
    const l = rng() * 360;
    const w = 0.18 + 0.82 * Math.exp(-Math.pow(diff(l, 0) / 66, 2));
    if (rng() > w) continue;
    const halo = rng() < 0.12;
    let b = gauss(rng) * (halo ? 8.2 : (2.9 + rng() * 2.3));
    b = clamp(b, -30, 30);
    const v = galToEqVec(l, b);
    const coreW = Math.exp(-Math.pow(diff(l, 0) / 52, 2));
    let sp;
    const pick = rng();
    if (coreW > 0.45 && pick < 0.52) sp = 'cream';
    else if (pick < 0.16) sp = 'rose';
    else if (pick < 0.46) sp = 'warm';
    else sp = 'blue';
    clouds.push({
      x: v[0], y: v[1], z: v[2], r: (1.35 + rng() * 3.1) * (halo ? 1.45 : 1),
      a: (halo ? 0.040 : 0.052) + rng() * 0.055 + coreW * 0.026, sp,
    });
  }
  // Dark dust lanes: Great Rift (l ~ 25..95 deg) + narrower patches all around
  for (let i = 0; i < 190; i++) {
    let l, b;
    if (rng() < 0.62) {
      l = 16 + rng() * 86;
      b = -1.2 + gauss(rng) * (1.2 + rng() * 0.9) + 1.3 * Math.sin((l - 20) * 0.075);
    } else {
      l = rng() * 360;
      b = gauss(rng) * (1.1 + rng() * 1.4);
    }
    b = clamp(b, -7, 7);
    const v = galToEqVec(l, b);
    dust.push({ x: v[0], y: v[1], z: v[2], r: 0.9 + rng() * 2.4, a: 0.14 + rng() * 0.26 });
  }
  // Fine star-cloud grains for granular texture
  for (let i = 0; i < 420; i++) {
    const l = rng() * 360;
    const coreW = Math.exp(-Math.pow(diff(l, 0) / 65, 2));
    if (rng() > 0.3 + coreW * 0.7) { i--; continue; }
    const b = gauss(rng) * (1.8 + rng() * 2.7);
    if (Math.abs(b) > 11) { i--; continue; }
    const v = galToEqVec(l, b);
    grains.push({
      x: v[0], y: v[1], z: v[2], r: 0.7 + rng() * 2.2,
      a: 0.12 + rng() * 0.18 + coreW * 0.05, sp: rng() < 0.35 ? 'cream' : 'blue',
    });
  }
  return {
    cloudBlue: clouds.filter(q => q.sp === 'blue'), cloudCream: clouds.filter(q => q.sp === 'cream'),
    cloudWarm: clouds.filter(q => q.sp === 'warm'), cloudRose: clouds.filter(q => q.sp === 'rose'),
    dust,
    grainBlue: grains.filter(q => q.sp === 'blue'), grainCream: grains.filter(q => q.sp === 'cream'),
  };
}

/* =========================================================================
   SkyEngine
   ========================================================================= */
class SkyEngine {
  constructor(canvas, epCanvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d', { alpha: false });
    this.epCanvas = epCanvas;
    this.epCtx = epCanvas ? epCanvas.getContext('2d') : null;
    this.state = null;
    this.dpr = 1; this.w = 1; this.h = 1; this.cx = 0; this.cy = 0; this.R = 1;
    this._p = { x: 0, y: 0, theta: 0, ok: false };
    this.scene = null;
    this.lastT = 0;
    this._lastEphem = null;

    const n = A.stars.length;
    this.sX = new Float32Array(n); this.sY = new Float32Array(n);
    this.sVis = new Uint8Array(n); this.sDraw = new Uint8Array(n);
    this.sAlt = new Float32Array(n); this.sAz = new Float32Array(n);
    this.sEqX = new Float32Array(n); this.sEqY = new Float32Array(n); this.sEqZ = new Float32Array(n);
    this.sProjX = new Float32Array(n); this.sProjY = new Float32Array(n); // temp for pick
    for (let i = 0; i < n; i++) {
      const v = A.stars[i].vec;
      this.sEqX[i] = v[0]; this.sEqY[i] = v[1]; this.sEqZ[i] = v[2];
    }
    this.glow = {};
    for (const name of ['blue', 'white', 'cream', 'warm', 'orange', 'rose', 'dust', 'softwhite']) {
      const rgb = { blue: [136, 172, 255], white: [224, 234, 255], cream: [255, 238, 210], warm: [255, 214, 170], orange: [255, 180, 128], rose: [236, 194, 204], dust: [2, 4, 10], softwhite: [238, 242, 255] }[name];
      this.glow[name] = makeGlowSprite(rgb, 128, name === 'dust' ? 0.75 : 0.82, name === 'dust' ? 0.5 : 0.28);
    }
    // 18 colour buckets for stellar halos
    this.starGlow = [];
    for (let i = 0; i < 18; i++) {
      const bv = -0.35 + i * (2.35 / 17);
      this.starGlow.push(makeGlowSprite(bvToRgb(bv), 96, 0.9, 0.30));
    }
    this.mw = buildMilkyWay();
    // precompute dust/dso particle caches
    this._dsoCache = new Map();
    this._doubleCache = null;
    this._mwTmp = { x: 0, y: 0, ok: false, theta: 0 };
    this.resize();
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const rect = this.canvas.getBoundingClientRect();
    const w = Math.max(320, rect.width || window.innerWidth);
    const h = Math.max(280, rect.height || window.innerHeight);
    this.dpr = dpr; this.w = w; this.h = h;
    this.canvas.width = Math.round(w * dpr);
    this.canvas.height = Math.round(h * dpr);
    this.cx = w * 0.5; this.cy = h * 0.5; this.R = Math.min(w, h) * 0.5;
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  _prepDoubles() {
    if (this._doubleCache) return this._doubleCache;
    const list = [];
    for (const spec of DOUBLE_SPECS) {
      let s = null;
      if (spec.center) {
        const [ra, dec] = spec.center;
        s = { ra, dec, mag: spec.magA, bv: spec.bvA, vec: eqVec(ra, dec), display: spec.name };
      } else {
        const [bayer, con] = spec.keys;
        s = A.stars.find(x => x.con === con && x.bayer === bayer) ||
            A.stars.find(x => x.con === con && splitBayerRoot(x.bayer) === bayer);
      }
      if (!s) continue;
      list.push({ ...spec, star: s, rgb1: bvToRgb(s.bv), rgb2: bvToRgb(spec.bv2) });
    }
    this._doubleCache = list;
    return list;
  }

  /* ----- camera & projection ----- */
  _updateCamera(dt) {
    const st = this.state;
    const k = 1 - Math.exp(-Math.min(dt, 0.08) * 10);
    // shortest azimuth path
    let dAz = norm180(st.targetCam.az - st.cam.az);
    st.cam.az = norm360(st.cam.az + dAz * k);
    st.cam.alt = lerp(st.cam.alt, st.targetCam.alt, k);
    st.targetCam.az = norm360(st.targetCam.az);
    if (Math.abs(norm180(st.targetCam.az - st.cam.az)) < 0.004) st.cam.az = st.targetCam.az;
    if (Math.abs(st.targetCam.alt - st.cam.alt) < 0.004) st.cam.alt = st.targetCam.alt;
    // zoom interpolated in log space
    const lf = lerp(Math.log(st.fov), Math.log(st.targetFov), k);
    st.fov = Math.exp(lf);
    if (Math.abs(st.fov - st.targetFov) / st.targetFov < 0.001) st.fov = st.targetFov;
    st.cam.alt = clamp(st.cam.alt, -14, 88.5);
    st.targetCam.alt = clamp(st.targetCam.alt, -14, 88.5);
    st.fov = clamp(st.fov, 5, 180);
    st.targetFov = clamp(st.targetFov, 5, 180);

    const alt = st.cam.alt * DEG, az = st.cam.az * DEG;
    const ca = Math.cos(alt), sa = Math.sin(alt);
    const f = [ca * Math.sin(az), ca * Math.cos(az), sa];
    const r = [Math.cos(az), -Math.sin(az), 0];
    const u = [
      r[1] * f[2] - r[2] * f[1],
      r[2] * f[0] - r[0] * f[2],
      r[0] * f[1] - r[1] * f[0],
    ];
    const half = st.fov * 0.5 * DEG;
    const mode = st.projection;
    const radial = theta => mode === 'stereo' ? 2 * Math.tan(theta * 0.5) : theta;
    const fHalf = radial(half);
    const scale = this.R / fHalf;
    this.basis = { f, r, u, half, mode, scale, radial, cx: this.cx, cy: this.cy };
    this.limit = Math.min(Math.PI - 0.012, half + 0.075);
  }
  _dfdtheta(theta) {
    return this.basis.mode === 'stereo' ? 1 / Math.pow(Math.cos(theta * 0.5), 2) : 1;
  }
  _pxPerDeg(theta = 0) { return this.basis.scale * this._dfdtheta(theta) * DEG; }
  _project(E, N, U, out = this._p) {
    const b = this.basis;
    const z = E * b.f[0] + N * b.f[1] + U * b.f[2];
    const theta = Math.acos(clamp(z, -1, 1));
    if (theta > this.limit) { out.ok = false; return out; }
    const x = E * b.r[0] + N * b.r[1] + U * b.r[2];
    const y = E * b.u[0] + N * b.u[1] + U * b.u[2];
    const st = Math.sqrt(Math.max(0, 1 - z * z));
    let dx = 0, dy = 0;
    if (st > 1e-7) { dx = x / st; dy = y / st; }
    const rr = b.radial(theta) * b.scale;
    out.x = b.cx + rr * dx; out.y = b.cy - rr * dy; out.theta = theta; out.ok = true;
    return out;
  }
  _unproject(sx, sy) {
    const b = this.basis;
    const dx = (sx - b.cx) / b.scale, dy = -(sy - b.cy) / b.scale;
    const f = Math.hypot(dx, dy);
    const theta = b.mode === 'stereo' ? 2 * Math.atan(f * 0.5) : Math.min(f, Math.PI - 0.02);
    let ux = 0, uy = 0;
    if (f > 1e-9) { ux = dx / f; uy = dy / f; }
    const st = Math.sin(theta), ct = Math.cos(theta);
    const E = st * ux * b.r[0] + st * uy * b.u[0] + ct * b.f[0];
    const N = st * ux * b.r[1] + st * uy * b.u[1] + ct * b.f[1];
    const U = st * ux * b.r[2] + st * uy * b.u[2] + ct * b.f[2];
    return [E, N, U];
  }
  _eqToHoriz(eq, refraction = this.state.refraction) {
    const latR = this.state.site.lat * DEG, lstR = this.scene.lst * DEG;
    let hv = eqToHorizVec(eq[0], eq[1], eq[2], latR, lstR);
    if (refraction) hv = applyRefractionToVec(hv, true);
    return hv;
  }

  /* ----- scene computation ----- */
  _computeScene(nowMs, dt) {
    const st = this.state;
    this._updateCamera(dt);
    const jd = julianDate(st.simTime);
    const lst = lstDeg(jd, st.site.lon);
    const gmst = gmstDeg(jd);
    const lat = st.site.lat, lon = st.site.lon;
    const latR = lat * DEG, lstR = lst * DEG;
    const ephem = solarSystem(jd, lat, lon, st.refraction);
    this._lastEphem = ephem;
    const sunAlt = ephem.sun.alt;
    const twilight = twilightInfo(sunAlt);
    const bortle = BORTLE[st.bortle] || BORTLE[3];
    const nightVis = 1 - smoothstep(-13, -5, sunAlt);
    const milkyVis = (1 - smoothstep(-17, -8, sunAlt)) * bortle.mw * (st.layers.milkyway ? 1 : 0);
    const limit = bortle.limit;
    const palette = this._skyPalette(sunAlt, st.bortle);
    const scene = {
      now: nowMs, jd, lst, gmst, lat, lon, sunAlt, twilight, bortle, limit,
      nightVis, milkyVis, palette, ephem, bodies: [], dsos: [], conLabels: [],
      visibleStars: 0, hoveredConst: -1,
      bodyRefs: [],
    };
    this.scene = scene;

    // hovered constellation resolution
    const hov = st.hovered;
    if (hov) {
      if (hov.type === 'star') {
        const s = A.stars[hov.idx];
        const c = A.constellations.find(c => c.segs.some(seg => seg[0] === s.idx || seg[1] === s.idx) || c.main.idx === s.idx);
        if (c) scene.hoveredConst = c.idx;
      } else if (hov.type === 'constellation') scene.hoveredConst = hov.idx;
      else if (hov.type === 'dso') {
        // no constellation link; leave -1
      }
    }
    if (st.selected && st.selected.type === 'constellation') scene.hoveredConst = scene.hoveredConst;

    // ---- stars transform + projection ----
    const cosL = Math.cos(lstR), sinL = Math.sin(lstR);
    const cl = Math.cos(latR), sl = Math.sin(latR);
    const refr = st.refraction;
    const proj = this._p;
    let visCount = 0;
    for (let i = 0; i < A.stars.length; i++) {
      const x = this.sEqX[i], y = this.sEqY[i], z = this.sEqZ[i];
      const xm = x * cosL + y * sinL;
      const ym = -x * sinL + y * cosL;
      let E = ym, N = z * cl - xm * sl, U = z * sl + xm * cl;
      let alt = Math.asin(clamp(U, -1, 1)) * RAD;
      if (refr && alt < 14 && alt > -1.2) {
        const corr = refractionDeg(alt);
        if (corr > 0) {
          const azR = Math.atan2(E, N);
          const a2 = (alt + corr) * DEG, ca = Math.cos(a2);
          E = ca * Math.sin(azR); N = ca * Math.cos(azR); U = Math.sin(a2);
          alt += corr;
        }
      }
      this.sAlt[i] = alt;
      this.sAz[i] = Math.atan2(E, N) * RAD;
      this.sVis[i] = 0; this.sDraw[i] = 0;
      if (alt > -0.6) {
        const mag = A.stars[i].mag;
        if (alt > 0 && mag <= limit) visCount++;
        if (alt > -0.2 && mag <= limit + 0.35 && nightVis > 0.015) {
          this._project(E, N, U, proj);
          if (proj.ok && proj.x > -40 && proj.x < this.w + 40 && proj.y > -40 && proj.y < this.h + 40) {
            this.sVis[i] = 1; this.sDraw[i] = 1;
            this.sX[i] = proj.x; this.sY[i] = proj.y;
            this.sProjX[i] = proj.x; this.sProjY[i] = proj.y;
          }
        }
      }
      if (alt <= -0.2 || nightVis <= 0.015 || A.stars[i].mag > limit + 0.35) {
        // keep hidden from hot loops; no projection needed
      }
    }
    scene.visibleStars = visCount;

    // ---- bodies ----
    for (const b of ephem.bodies) {
      const hv = b.horiz;
      const p = this._project(hv[0], hv[1], hv[2], { x: 0, y: 0, theta: 0, ok: false });
      const entry = { b, x: p.x, y: p.y, ok: p.ok, alt: b.alt, az: b.az, theta: p.theta || 0, ref: { type: 'planet', id: b.id } };
      if (b.kind !== 'sun' || sunAlt > -3) scene.bodies.push(entry);
      scene.bodyRefs.push(entry);
    }

    // ---- DSOs ----
    for (const d of A.dso) {
      const hv = this._eqToHoriz(d.vec);
      const aa = vecToAltAz(hv);
      const p = this._project(hv[0], hv[1], hv[2], { x: 0, y: 0, theta: 0, ok: false });
      if (p.ok && aa.alt > -1) {
        const entry = { d, x: p.x, y: p.y, alt: aa.alt, az: aa.az, theta: p.theta, ok: true };
        scene.dsos.push(entry);
      }
    }

    // ---- constellation label anchors ----
    for (const c of A.constellations) {
      const hv = this._eqToHoriz(c.vec);
      const aa = vecToAltAz(hv);
      if (aa.alt < -4) continue;
      const p = this._project(hv[0], hv[1], hv[2], { x: 0, y: 0, theta: 0, ok: false });
      if (p.ok && p.x > 30 && p.x < this.w - 30 && p.y > 70 && p.y < this.h - 54) {
        scene.conLabels.push({ c, x: p.x, y: p.y, alt: aa.alt, az: aa.az });
      }
    }
    return scene;
  }

  _nightPalette(level) {
    const stops = [
      [1, [3, 6, 13], [5, 11, 23], [11, 20, 35], [28, 42, 44], 0.08],
      [3, [5, 9, 19], [11, 18, 32], [27, 34, 50], [48, 62, 80], 0.15],
      [5, [11, 15, 27], [29, 32, 48], [66, 61, 67], [132, 106, 84], 0.36],
      [7, [24, 23, 34], [56, 47, 57], [124, 89, 67], [198, 133, 83], 0.55],
      [9, [42, 34, 38], [87, 64, 56], [184, 123, 75], [247, 170, 92], 0.82],
    ];
    for (let i = 0; i < stops.length - 1; i++) {
      if (level >= stops[i][0] && level <= stops[i + 1][0]) {
        const a = stops[i], b = stops[i + 1], t = (level - a[0]) / (b[0] - a[0]);
        return { top: mixRgb(a[1], b[1], t), mid: mixRgb(a[2], b[2], t), low: mixRgb(a[3], b[3], t), haze: mixRgb(a[4], b[4], t), hazeA: lerp(a[5], b[5], t) };
      }
    }
    return { top: [3, 6, 13], mid: [5, 11, 23], low: [11, 20, 35], haze: [28, 42, 44], hazeA: 0.08 };
  }
  _skyPalette(sunAlt, bortleLevel) {
    const n = this._nightPalette(bortleLevel);
    const nodes = [
      [-18, n.top, n.mid, n.low, n.haze],
      [-12, [7, 18, 40], [15, 29, 57], [37, 51, 75], [118, 98, 94]],
      [-6, [10, 25, 53], [28, 45, 79], [112, 69, 78], [226, 131, 92]],
      [-1.5, [18, 39, 80], [67, 63, 101], [205, 114, 88], [255, 169, 113]],
      [3, [23, 57, 108], [80, 116, 161], [229, 159, 121], [255, 198, 138]],
      [12, [22, 64, 120], [86, 137, 191], [174, 207, 235], [222, 234, 245]],
      [90, [14, 58, 114], [70, 136, 198], [178, 216, 243], [226, 240, 251]],
    ];
    const kk = clamp((Math.log(Math.max(0.01, Math.cos((90 - clamp(sunAlt, -90, 90)) * DEG) + 0.02)) + 4.6) / 1.0, 0, 1);
    // piecewise linear in altitude; near zenith we simply cap at the last daylight node
    const a = clamp(sunAlt, -90, 90);
    let i = 0;
    while (i < nodes.length - 2 && a > nodes[i + 1][0]) i++;
    if (a <= nodes[0][0]) {
      return { top: n.top, mid: n.mid, low: n.low, haze: n.haze, hazeA: n.hazeA, day: 0 };
    }
    const A0 = nodes[i], B0 = nodes[i + 1];
    // compress the top of the day range so daylight saturates quickly
    let t = (a - A0[0]) / (B0[0] - A0[0]);
    if (a > 12) t = clamp((a - 12) / 78, 0, 1) * 0.7 + 0.3;
    t = clamp(t, 0, 1);
    const top = mixRgb(A0[1], B0[1], t), mid = mixRgb(A0[2], B0[2], t), low = mixRgb(A0[3], B0[3], t), haze = mixRgb(A0[4], B0[4], t);
    const dayMix = smoothstep(-14, -5, a);
    return { top, mid, low, haze, hazeA: lerp(n.hazeA, 0.16, dayMix), day: smoothstep(-4, 6, a) };
  }

  /* =====================================================================
     MAIN RENDER
     ===================================================================== */
  render(nowMs, dt) {
    if (!this.state) return;
    const st = this.state;
    const ctx = this.ctx;
    const scene = this._computeScene(nowMs, dt);
    ctx.save();
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    ctx.clearRect(0, 0, this.w, this.h);
    this._drawSkyBase(ctx, scene);
    if (scene.milkyVis > 0.01) this._drawMilkyWay(ctx, scene);
    this._drawHorizonGlow(ctx, scene);
    if (scene.nightVis > 0.02) {
      if (st.layers.horizGrid) this._drawHorizGrid(ctx, scene);
      if (st.layers.eqGrid) this._drawEqGrid(ctx, scene);
      if (st.layers.ecliptic) this._drawEcliptic(ctx, scene);
      if (st.layers.lines) this._drawConstellationLines(ctx, scene);
      if (st.layers.dso) this._drawDSOMarkers(ctx, scene);
    }
    this._drawStars(ctx, scene, nowMs);
    this._drawBodies(ctx, scene, nowMs);
    if (scene.nightVis > 0.02) this._drawConstellationLabels(ctx, scene);
    if (st.layers.dso) this._drawDSOLabels(ctx, scene);
    if (st.layers.labels && scene.nightVis > 0.05) this._drawStarLabels(ctx, scene);
    this._drawBodyLabels(ctx, scene);
    this._drawGround(ctx, scene);
    this._drawCardinalMarks(ctx, scene);
    ctx.restore();
    // eyepiece overlay is independent
    if (st.eyepiece.open) this.renderEyepiece(nowMs, dt);
  }

  _horizonYForCenter(scene) {
    if (!this.basis) return this.h * 0.85;
    const v = altAzToVec(0, this.state.cam.az);
    const p = this._project(v[0], v[1], v[2], this._mwTmp);
    if (p.ok && Number.isFinite(p.y)) return clamp(p.y, this.h * 0.36, this.h * 1.16);
    return this.state.cam.alt >= 0 ? this.h * 1.08 : this.h * 0.42;
  }

  _drawSkyBase(ctx, scene) {
    const { w, h } = this;
    const pal = scene.palette;
    const hy = this._horizonYForCenter(scene);
    const grad = ctx.createLinearGradient(0, 0, 0, Math.max(h * 0.6, hy));
    grad.addColorStop(0, rgbCss(pal.top));
    grad.addColorStop(0.5, rgbCss(pal.mid));
    grad.addColorStop(0.84, rgbCss(pal.low));
    grad.addColorStop(1, rgbCss(pal.low));
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    // subtle warm/cool wide glow near horizon
    const g = ctx.createLinearGradient(0, hy - h * 0.30, 0, Math.min(h, hy + 30));
    g.addColorStop(0, rgbCss(pal.haze, 0));
    g.addColorStop(0.72, rgbCss(pal.haze, pal.hazeA * 0.56));
    g.addColorStop(1, rgbCss(pal.haze, Math.min(0.95, pal.hazeA * 1.15)));
    ctx.fillStyle = g;
    ctx.fillRect(0, Math.max(0, hy - h * 0.30), w, Math.min(h, hy + 30) - Math.max(0, hy - h * 0.30));
    // wide radial dome glow anchored to the horizon
    const rg = ctx.createRadialGradient(w * 0.5, hy + h * 0.02, 0, w * 0.5, hy + h * 0.02, Math.max(w, h) * 0.72);
    rg.addColorStop(0, rgbCss(pal.haze, pal.hazeA * 0.62));
    rg.addColorStop(0.42, rgbCss(pal.haze, pal.hazeA * 0.24));
    rg.addColorStop(1, rgbCss(pal.haze, 0));
    ctx.fillStyle = rg;
    ctx.fillRect(0, 0, w, h);
    // city light wash / daylight scatter
    if (scene.bortle.level >= 7 && scene.nightVis > 0.1) {
      ctx.fillStyle = rgbCss(pal.haze, 0.04 + (scene.bortle.level - 7) * 0.035);
      ctx.fillRect(0, 0, w, h);
    }
  }
  _drawHorizonGlow(ctx, scene) {
    // subtle greenish airglow at pristine sites when truly dark
    if (scene.sunAlt > -15 || scene.bortle.level > 3) return;
    const hy = this._horizonYForCenter(scene);
    const g = ctx.createLinearGradient(0, hy - 90, 0, hy + 10);
    const a = (1 - (scene.bortle.level - 1) / 3) * (1 - smoothstep(-17, -12, scene.sunAlt)) * 0.18;
    g.addColorStop(0, `rgba(78,150,130,0)`);
    g.addColorStop(0.8, `rgba(78,150,130,${a})`);
    g.addColorStop(1, `rgba(78,150,130,0)`);
    ctx.fillStyle = g; ctx.fillRect(0, hy - 90, this.w, 100);
  }

  _drawMilkyWay(ctx, scene) {
    const st = this.state, b = this.basis, w = this.w, h = this.h;
    const latR = st.site.lat * DEG, lstR = scene.lst * DEG;
    const cosL = Math.cos(lstR), sinL = Math.sin(lstR), cl = Math.cos(latR), sl = Math.sin(latR);
    const strength = scene.milkyVis * scene.nightVis;
    if (strength <= 0.005) return;
    const p = this._mwTmp;
    const drawSet = (arr, sprite, alphaMul, comp, dustMode = false) => {
      ctx.save();
      ctx.globalCompositeOperation = comp;
      for (const q of arr) {
        const x = q.x, y = q.y, z = q.z;
        const xm = x * cosL + y * sinL, ym = -x * sinL + y * cosL;
        const E = ym, N = z * cl - xm * sl, U = z * sl + xm * cl;
        if (U < -0.08) continue;
        this._project(E, N, U, p);
        if (!p.ok) continue;
        if (p.x < -220 || p.x > w + 220 || p.y < -220 || p.y > h + 220) continue;
        const rpx = clamp(q.r * DEG * b.scale * this._dfdtheta(p.theta) * 1.15, 1.6, this.R * 2.2);
        ctx.globalAlpha = clamp(q.a * strength * alphaMul, 0, 1);
        ctx.drawImage(sprite, p.x - rpx, p.y - rpx, rpx * 2, rpx * 2);
      }
      ctx.restore();
    };
    // broad luminous layers (pre-grouped by colour)
    drawSet(this.mw.cloudBlue, this.glow.blue, 1.0, 'screen');
    drawSet(this.mw.cloudCream, this.glow.cream, 1.05, 'screen');
    drawSet(this.mw.cloudWarm, this.glow.warm, 0.85, 'screen');
    drawSet(this.mw.cloudRose, this.glow.rose, 0.80, 'screen');
    // dark rifts
    drawSet(this.mw.dust, this.glow.dust, 0.98, 'source-over', true);
    // granular star clouds
    drawSet(this.mw.grainBlue, this.glow.blue, 0.80, 'screen');
    drawSet(this.mw.grainCream, this.glow.softwhite, 0.85, 'screen');
  }

  /* ---------- grid helpers ---------- */
  _strokePath(ctx, pts, close = false) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    if (close) ctx.closePath();
    ctx.stroke();
  }
  _projectPolyline(vectors, step = 1) {
    const pts = [];
    for (let i = 0; i < vectors.length; i += step) {
      const v = vectors[i];
      const p = this._project(v[0], v[1], v[2]);
      if (p.ok) pts.push([p.x, p.y]); else pts.push(null);
    }
    return pts;
  }
  _strokeNullSeparated(ctx, pts) {
    let started = false;
    ctx.beginPath();
    for (const q of pts) {
      if (!q) { started = false; continue; }
      if (!started) { ctx.moveTo(q[0], q[1]); started = true; }
      else ctx.lineTo(q[0], q[1]);
    }
    ctx.stroke();
  }
  _drawHorizGrid(ctx, scene) {
    const st = this.state, latR = st.site.lat * DEG, lstR = scene.lst * DEG;
    ctx.save();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(118, 160, 198, 0.20)';
    ctx.setLineDash([2, 4]);
    for (let alt = 0; alt <= 75; alt += 15) {
      const vecs = [];
      for (let az = 0; az <= 360; az += 3) vecs.push(altAzToVec(alt, az));
      this._strokeNullSeparated(ctx, this._projectPolyline(vecs));
    }
    for (let az = 0; az < 360; az += 30) {
      const vecs = [];
      for (let alt = 0; alt <= 88; alt += 3) vecs.push(altAzToVec(alt, az));
      this._strokeNullSeparated(ctx, this._projectPolyline(vecs));
    }
    ctx.setLineDash([]);
    ctx.restore();
  }
  _drawEqGrid(ctx, scene) {
    const st = this.state, latR = st.site.lat * DEG, lstR = scene.lst * DEG;
    ctx.save();
    ctx.lineWidth = 0.7;
    ctx.strokeStyle = 'rgba(126, 166, 224, 0.22)';
    // declination circles
    for (let dec = -60; dec <= 60; dec += 30) {
      if (dec === 0) continue;
      const vecs = [];
      for (let ra = 0; ra <= 360; ra += 4) vecs.push(eqToHorizVec(...eqVec(ra, dec), latR, lstR));
      ctx.setLineDash([4, 4]);
      this._strokeNullSeparated(ctx, this._projectPolyline(vecs));
    }
    // RA meridians every 2h (30 deg)
    for (let ra = 0; ra < 360; ra += 30) {
      const vecs = [];
      for (let dec = -82; dec <= 82; dec += 3) vecs.push(eqToHorizVec(...eqVec(ra, dec), latR, lstR));
      ctx.setLineDash(ra % 90 === 0 ? [5, 4] : [2, 5]);
      this._strokeNullSeparated(ctx, this._projectPolyline(vecs));
    }
    // celestial equator brighter
    const eqVecs = [];
    for (let ra = 0; ra <= 360; ra += 3) eqVecs.push(eqToHorizVec(...eqVec(ra, 0), latR, lstR));
    ctx.strokeStyle = 'rgba(144, 188, 242, 0.40)';
    ctx.lineWidth = 0.9; ctx.setLineDash([7, 4]);
    this._strokeNullSeparated(ctx, this._projectPolyline(eqVecs));
    ctx.setLineDash([]);
    ctx.restore();
  }
  _drawEcliptic(ctx, scene) {
    const st = this.state, latR = st.site.lat * DEG, lstR = scene.lst * DEG;
    const vecs = [];
    for (let lon = 0; lon <= 360; lon += 2) {
      const ev = eclToEqVec(lon, 0);
      vecs.push(eqToHorizVec(ev[0], ev[1], ev[2], latR, lstR));
    }
    const pts = this._projectPolyline(vecs);
    ctx.save();
    ctx.strokeStyle = 'rgba(232, 186, 105, 0.48)';
    ctx.lineWidth = 1.0;
    ctx.setLineDash([8, 5]);
    ctx.shadowColor = 'rgba(232, 186, 105, 0.4)'; ctx.shadowBlur = 5;
    this._strokeNullSeparated(ctx, pts);
    ctx.setLineDash([]);
    // label at a visible point nearest to the left/right-of-centre for balance
    let best = null, bestScore = -1e9;
    for (let i = 0; i < pts.length; i++) {
      const q = pts[i];
      if (!q) continue;
      if (q[0] > 40 && q[0] < this.w - 40 && q[1] > 86 && q[1] < this.h - 70) {
        const score = -Math.abs(q[0] - this.cx) * 0.15 - Math.abs(q[1] - this.cy) * 0.15 + (i % 5 === 0 ? 0 : -5);
        if (score > bestScore) { bestScore = score; best = q; }
      }
    }
    if (best && this.scene.nightVis > 0.08) {
      ctx.shadowBlur = 4; ctx.fillStyle = 'rgba(238, 201, 134, 0.82)';
      ctx.font = '10px "Inter","PingFang SC","Microsoft YaHei",sans-serif';
      ctx.fillText('黄道 Ecliptic', best[0] + 7, best[1] - 7);
    }
    ctx.restore();
  }

  /* ---------- constellations ---------- */
  _drawConstellationLines(ctx, scene) {
    const st = this.state;
    const vis = scene.nightVis * (scene.bortle.level >= 9 ? 0.62 : 1);
    ctx.save();
    ctx.lineCap = 'round';
    for (const c of A.constellations) {
      const hot = c.idx === scene.hoveredConst || (st.hovered && st.hovered.type === 'constellation' && st.hovered.idx === c.idx) ||
        (st.selected && st.selected.type === 'constellation' && st.selected.idx === c.idx);
      const anySeg = c.segs.some(([a, b]) => this.sDraw[a] && this.sDraw[b]);
      if (!anySeg) continue;
      ctx.beginPath();
      let has = false;
      for (const [a, b] of c.segs) {
        if (!this.sDraw[a] || !this.sDraw[b]) continue;
        if (this.sAlt[a] < -0.2 && this.sAlt[b] < -0.2) continue;
        ctx.moveTo(this.sX[a], this.sY[a]);
        ctx.lineTo(this.sX[b], this.sY[b]);
        has = true;
      }
      if (!has) continue;
      if (hot) {
        ctx.strokeStyle = `rgba(242, 190, 112, ${0.86 * Math.max(0.45, vis)})`;
        ctx.lineWidth = c.idx === scene.hoveredConst ? 1.65 : 1.35;
        ctx.shadowColor = 'rgba(240, 180, 92, 0.75)'; ctx.shadowBlur = 9;
      } else {
        ctx.strokeStyle = `rgba(118, 160, 214, ${0.34 * vis})`;
        ctx.lineWidth = 0.92;
        ctx.shadowColor = 'rgba(90, 140, 210, 0.25)'; ctx.shadowBlur = 3;
      }
      ctx.stroke();
    }
    ctx.restore();
  }
  _drawConstellationLabels(ctx, scene) {
    const st = this.state;
    if (!st.layers.names) return;
    if (st.fov < 17) return;
    const vis = Math.max(0.35, scene.nightVis) * (scene.bortle.level >= 8 ? 0.7 : 1);
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const lab of scene.conLabels) {
      const c = lab.c;
      const hot = c.idx === scene.hoveredConst;
      const sel = st.selected && st.selected.type === 'constellation' && st.selected.idx === c.idx;
      const alpha = (hot || sel ? 0.96 : 0.62) * vis * clamp((st.fov - 17) / 12, 0.3, 1);
      ctx.save();
      ctx.shadowColor = 'rgba(2, 5, 12, 0.95)'; ctx.shadowBlur = 8;
      ctx.fillStyle = hot || sel ? `rgba(250, 214, 152, ${alpha})` : `rgba(198, 216, 240, ${alpha})`;
      ctx.font = `${hot || sel ? '600 ' : ''}13px "Palatino Linotype","Noto Serif SC","Songti SC","SimSun",serif`;
      ctx.fillText(c.zh, lab.x, lab.y);
      ctx.fillStyle = hot || sel ? `rgba(236, 190, 120, ${alpha * 0.8})` : `rgba(142, 164, 195, ${alpha * 0.86})`;
      ctx.font = '8.5px "Inter","Segoe UI",sans-serif';
      ctx.fillText(`${c.id} · ${c.en}`, lab.x, lab.y + 14);
      ctx.restore();
    }
    ctx.restore();
  }

  /* ---------- DSO markers ---------- */
  _dsoMinRadius(d, theta) {
    const pxPerDeg = this._pxPerDeg(theta);
    return { rx: d.major / 120 * pxPerDeg, ry: d.minor / 120 * pxPerDeg };
  }
  _drawDSOMarkers(ctx, scene) {
    const st = this.state;
    if (scene.nightVis < 0.05) return;
    const vis = scene.nightVis;
    ctx.save();
    for (const e of scene.dsos) {
      if (e.alt < -0.5) continue;
      if (e.x < -30 || e.x > this.w + 30 || e.y < 30 || e.y > this.h + 30) continue;
      // cull if completely off-screen relative to marker size
      const d = e.d;
      const pxDeg = this._pxPerDeg(e.theta);
      const rx = Math.max(7.5, d.major / 120 * pxDeg);
      const ry = Math.max(5.2, d.minor / 120 * pxDeg);
      e.rx = rx; e.ry = ry;
      if (e.x + rx + 16 < 0 || e.x - rx - 16 > this.w || e.y + rx + 16 < 0 || e.y - rx - 16 > this.h) continue;
      const sel = st.selected && st.selected.type === 'dso' && st.selected.idx === d.idx;
      const hot = (st.hovered && st.hovered.type === 'dso' && st.hovered.idx === d.idx) || sel;
      const isCluster = d.kind === 'open' || d.kind === 'globular';
      const col = d.kind === 'galaxy' ? '132,186,250' : isCluster ? '236,200,127' : '120,206,199';
      const alpha = (hot ? 0.98 : 0.58 + (scene.bortle.level <= 4 ? 0.08 : 0)) * vis;
      // orientation from position angle (east of north) using local screen tangent
      let rot = 0;
      const northVec = eqVec(d.ra, clamp(d.dec + 0.25, -89.9, 89.9));
      const hvN = this._eqToHoriz(northVec, false);
      const pN = this._project(hvN[0], hvN[1], hvN[2], { x: 0, y: 0, theta: 0, ok: false });
      const eastVec = eqVec(d.ra + 0.25 / Math.max(0.15, Math.cos(d.dec * DEG)), d.dec);
      const hvE = this._eqToHoriz(eastVec, false);
      const pE = this._project(hvE[0], hvE[1], hvE[2], { x: 0, y: 0, theta: 0, ok: false });
      if (pN.ok && pE.ok) {
        const nx = pN.x - e.x, ny = pN.y - e.y, ex = pE.x - e.x, ey = pE.y - e.y;
        const pa = d.pa * DEG;
        rot = Math.atan2(Math.cos(pa) * ny + Math.sin(pa) * ey, Math.cos(pa) * nx + Math.sin(pa) * ex);
      }
      ctx.save();
      ctx.translate(e.x, e.y);
      ctx.rotate(rot);
      ctx.strokeStyle = `rgba(${sel ? '252,211,136' : col},${alpha})`;
      ctx.lineWidth = sel ? 1.35 : 1.0;
      ctx.setLineDash(isCluster ? [2.5, 2.6] : [4, 3.5]);
      if (hot) { ctx.shadowColor = `rgba(${col},0.8)`; ctx.shadowBlur = 9; } else { ctx.shadowBlur = 0; }
      ctx.beginPath();
      if (isCluster) {
        // rounded square for star clusters
        const s = rx;
        const r = Math.min(3, s * 0.4);
        ctx.moveTo(-s + r, -s); ctx.lineTo(s - r, -s); ctx.quadraticCurveTo(s, -s, s, -s + r);
        ctx.lineTo(s, s - r); ctx.quadraticCurveTo(s, s, s - r, s);
        ctx.lineTo(-s + r, s); ctx.quadraticCurveTo(-s, s, -s, s - r);
        ctx.lineTo(-s, -s + r); ctx.quadraticCurveTo(-s, -s, -s + r, -s);
        ctx.closePath();
      } else {
        ctx.ellipse(0, 0, Math.max(rx, 3), Math.max(ry, 2), 0, 0, TAU);
      }
      ctx.stroke();
      ctx.setLineDash([]);
      if (sel) {
        ctx.strokeStyle = 'rgba(252,211,136,0.32)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.arc(0, 0, Math.max(rx, ry) + 5, 0, TAU); ctx.stroke();
      }
      ctx.restore();
    }
    ctx.restore();
  }
  _drawDSOLabels(ctx, scene) {
    const st = this.state;
    if (scene.nightVis < 0.08) return;
    ctx.save();
    ctx.textBaseline = 'middle';
    const labelled = [];
    for (const e of scene.dsos) {
      if (e.alt < 0.2 || !e.rx) continue;
      const d = e.d;
      const sel = st.selected && st.selected.type === 'dso' && st.selected.idx === d.idx;
      const hot = (st.hovered && st.hovered.type === 'dso' && st.hovered.idx === d.idx) || sel;
      const show = hot || (scene.bortle.level <= 6 && (d.mag <= 7.2 || st.fov < 42));
      if (!show) continue;
      if (e.x < -30 || e.x > this.w + 30 || e.y < 30 || e.y > this.h) continue;
      const lx = e.x + e.rx + 6, ly = e.y - e.ry - 8;
      let clash = false;
      for (const q of labelled) if (Math.abs(q[0] - lx) < 54 && Math.abs(q[1] - ly) < 14) { clash = true; break; }
      if (clash && !hot) continue;
      labelled.push([lx, ly]);
      ctx.shadowColor = 'rgba(1,4,10,.95)'; ctx.shadowBlur = 6;
      ctx.fillStyle = sel ? 'rgba(255,221,160,.98)' : hot ? 'rgba(246,233,205,.96)' : `rgba(174,210,230,${0.74 * scene.nightVis})`;
      ctx.font = `${hot ? '600 ' : ''}10.5px "Inter","PingFang SC","Microsoft YaHei",sans-serif`;
      ctx.fillText(d.id, lx, ly);
      if (hot || st.fov < 30) {
        ctx.font = `${hot ? '600 ' : ''}9.5px "PingFang SC","Microsoft YaHei",sans-serif`;
        ctx.fillStyle = `rgba(198,208,220,${hot ? 0.92 : 0.64 * scene.nightVis})`;
        ctx.fillText(d.zh.replace(/^M\d+\s*/, ''), lx, ly + 12);
      }
    }
    ctx.restore();
  }

  /* ---------- stars ---------- */
  _drawStars(ctx, scene, nowMs) {
    const st = this.state, limit = scene.limit, nightVis = scene.nightVis;
    if (nightVis < 0.012) return;
    const tsec = nowMs / 1000;
    const sizeFov = clamp(Math.pow(64 / st.fov, 0.26), 0.78, 2.25);
    const hoverStar = st.hovered && st.hovered.type === 'star' ? st.hovered.idx : -1;
    const selStar = st.selected && st.selected.type === 'star' ? st.selected.idx : -1;
    const cullMargin = 12;
    ctx.save();
    // ---- glows first (additive screen glow sprites) ----
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < A.stars.length; i++) {
      if (!this.sDraw[i]) continue;
      const s = A.stars[i];
      if (s.mag > Math.min(4.1, limit + 0.2)) continue;
      const x = this.sX[i], y = this.sY[i];
      if (x < -cullMargin || x > this.w + cullMargin || y < 34 || y > this.h + cullMargin) continue;
      const fade = clamp((limit + 0.35 - s.mag) / 0.7, 0, 1) * nightVis;
      const altF = clamp(Math.sin(this.sAlt[i] * DEG) * 1.6, 0.28, 1);
      const tw = 1 + (0.07 + 0.10 * (1 - altF)) * Math.sin(tsec * (1.2 + (i % 11) * 0.19) + (i * 1.731) % TAU);
      const r = this._starRadius(s.mag, limit, sizeFov);
      const gr = clamp((r * 5.4 + 5.2) * (s.mag < 1.2 ? 1.18 : 0.9), 8, 56);
      const bucket = clamp(Math.floor((s.bv + 0.35) / 2.35 * 18), 0, 17);
      ctx.globalAlpha = clamp((0.30 + 0.16 * Math.exp(-Math.max(0, s.mag) * 0.5) + (s.mag < 1.3 ? 0.10 : 0)) * fade * tw * altF, 0, 1);
      ctx.drawImage(this.starGlow[bucket], x - gr, y - gr, gr * 2, gr * 2);
    }
    // bright-star cross sparkle for the very brightest
    for (let i = 0; i < A.stars.length; i++) {
      if (!this.sDraw[i]) continue;
      const s = A.stars[i];
      if (s.mag > 1.25) continue;
      const x = this.sX[i], y = this.sY[i];
      const r = this._starRadius(s.mag, limit, sizeFov);
      const len = r * (3.6 + Math.max(0, 1.2 - s.mag) * 2.6);
      const g = ctx.createLinearGradient(x - len, y, x + len, y);
      g.addColorStop(0, rgbCss(s.rgb, 0)); g.addColorStop(0.5, rgbCss(s.rgb, 0.34 * nightVis)); g.addColorStop(1, rgbCss(s.rgb, 0));
      ctx.globalAlpha = 1; ctx.strokeStyle = g; ctx.lineWidth = 0.8;
      ctx.beginPath(); ctx.moveTo(x - len, y); ctx.lineTo(x + len, y);
      ctx.moveTo(x, y - len); ctx.lineTo(x, y + len); ctx.stroke();
    }
    ctx.globalCompositeOperation = 'source-over';
    // ---- star cores ----
    for (let i = 0; i < A.stars.length; i++) {
      if (!this.sDraw[i]) continue;
      const s = A.stars[i];
      const x = this.sX[i], y = this.sY[i];
      if (x < -cullMargin || x > this.w + cullMargin || y < 34 || y > this.h + cullMargin) continue;
      const limitFade = clamp((limit + 0.35 - s.mag) / 0.72, 0, 1);
      if (limitFade <= 0) continue;
      const altF = clamp(Math.sin(this.sAlt[i] * DEG) * 1.9 + 0.18, 0.25, 1);
      const tw = 1 + (0.06 + 0.12 * (1 - altF)) * Math.sin(tsec * (1.4 + (i % 13) * 0.21) + (i * 2.17) % TAU);
      const r = this._starRadius(s.mag, limit, sizeFov) * (0.92 + 0.08 * tw);
      ctx.globalAlpha = clamp(nightVis * limitFade * (0.78 + 0.22 * tw) * (0.72 + 0.28 * altF), 0, 1);
      ctx.fillStyle = s.colorCss;
      ctx.beginPath();
      ctx.arc(x, y, Math.max(0.45, r), 0, TAU);
      ctx.fill();
    }
    // ---- highlights: hovered / selected ring ----
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    const ringStar = (idx, accent, strong) => {
      if (idx < 0 || !this.sDraw[idx]) return;
      const x = this.sX[idx], y = this.sY[idx];
      const r = this._starRadius(A.stars[idx].mag, limit, sizeFov) + (strong ? 9 : 6.5);
      ctx.save();
      ctx.strokeStyle = accent; ctx.lineWidth = strong ? 1.25 : 0.95;
      ctx.setLineDash(strong ? [] : [3, 3]);
      ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.stroke();
      if (strong) {
        ctx.setLineDash([]);
        ctx.beginPath();
        const t = 3.2;
        for (let a = 0; a < 4; a++) {
          const ang = a * Math.PI / 2 + Math.PI / 4;
          const c0 = Math.cos(ang), s0 = Math.sin(ang);
          ctx.moveTo(x + c0 * (r + 2.5), y + s0 * (r + 2.5));
          ctx.lineTo(x + c0 * (r + 2.5 + t), y + s0 * (r + 2.5 + t));
        }
        ctx.stroke();
      }
      ctx.restore();
    };
    ringStar(hoverStar, 'rgba(180,215,250,.65)', false);
    ringStar(selStar, 'rgba(250,205,128,.95)', true);
    ctx.restore();
  }
  _starRadius(mag, limit, sizeFov) {
    const base = 0.72 + 3.55 * Math.pow(10, -0.225 * (mag + 1.45));
    const dim = clamp((limit - mag + 0.3) / 1.2, 0.70, 1);
    return clamp(base * sizeFov * dim, 0.5, 7.2);
  }
  _drawStarLabels(ctx, scene) {
    const st = this.state;
    if (st.fov < 8) {
      // still label selected/hovered below
    }
    const maxMag = st.fov < 28 ? 3.4 : st.fov < 62 ? 2.35 : 1.82;
    const selIdx = st.selected && st.selected.type === 'star' ? st.selected.idx : -1;
    const hovIdx = st.hovered && st.hovered.type === 'star' ? st.hovered.idx : -1;
    const placed = [];
    ctx.save();
    ctx.textBaseline = 'middle';
    for (let i = 0; i < A.stars.length; i++) {
      const s = A.stars[i];
      const force = i === selIdx || i === hovIdx;
      if (!force) {
        if (!this.sDraw[i] || s.mag > maxMag) continue;
        if (!(s.zh || s.proper)) continue;
      }
      if (!this.sDraw[i] || this.sAlt[i] < 0.4) continue;
      const x = this.sX[i], y = this.sY[i];
      if (x < 40 || x > this.w - 40 || y < 76 || y > this.h - 50) continue;
      let clash = false;
      for (const q of placed) if (Math.abs(q[0] - x) < 58 && Math.abs(q[1] - y) < 18) { clash = true; break; }
      if (clash && !force) continue;
      placed.push([x, y]);
      const label = s.zh || s.proper;
      ctx.font = `${force ? '600 12px' : '11px'} "PingFang SC","Microsoft YaHei","Inter",sans-serif`;
      ctx.shadowColor = 'rgba(1,4,10,.96)'; ctx.shadowBlur = 6;
      ctx.fillStyle = force ? 'rgba(255,223,166,.98)' : `rgba(207,222,240,${0.80 * scene.nightVis})`;
      ctx.fillText(label, x + 7, y - 8);
      if (force && s.proper && s.zh && s.zh !== s.proper) {
        ctx.font = '9px "Inter","Segoe UI",sans-serif';
        ctx.fillStyle = 'rgba(153,177,207,.86)';
        ctx.fillText(s.proper, x + 7, y + 5);
      }
    }
    ctx.restore();
  }

  /* ---------- solar-system bodies ---------- */
  _bodyScreenRadius(b, theta) {
    const pxDeg = this._pxPerDeg(theta);
    if (b.kind === 'sun') return clamp(b.angularRadiusDeg * pxDeg, 5.5, 130);
    if (b.kind === 'moon') return clamp(b.angularRadiusDeg * pxDeg, 5.0, 150);
    return clamp(b.angularRadiusDeg * pxDeg * 1.65, 2.5, 62);
  }
  _drawBodies(ctx, scene, nowMs) {
    const st = this.state;
    const sunY = scene.ephem.sun.alt;
    for (const e of scene.bodies) {
      const b = e.b;
      if (!e.ok) continue;
      if (b.kind !== 'sun' && e.alt < -0.13) continue;
      if (e.x < -60 || e.x > this.w + 60 || e.y < 30 || e.y > this.h + 60) continue;
      const x = e.x, y = e.y;
      const r = this._bodyScreenRadius(b, e.theta);
      const sel = st.selected && st.selected.type === 'planet' && st.selected.id === b.id;
      const hot = sel || (st.hovered && st.hovered.type === 'planet' && st.hovered.id === b.id);
      const fade = b.kind === 'sun' ? 1 : clamp((sunY + 8) / 9 + 0.15, 0.05, 1);
      ctx.save();
      if (b.kind === 'sun') {
        const glowR = r * (10 + 6 * smoothstep(-3, 8, sunY));
        const g = ctx.createRadialGradient(x, y, r * 0.4, x, y, glowR);
        g.addColorStop(0, 'rgba(255,241,205,1)');
        g.addColorStop(0.08, 'rgba(255,224,154,.95)');
        g.addColorStop(0.24, 'rgba(255,184,96,.36)');
        g.addColorStop(0.58, 'rgba(255,150,72,.10)');
        g.addColorStop(1, 'rgba(255,140,60,0)');
        ctx.globalCompositeOperation = 'screen';
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, glowR, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        const core = ctx.createRadialGradient(x - r * 0.2, y - r * 0.2, r * 0.1, x, y, r);
        core.addColorStop(0, '#fffdf3'); core.addColorStop(0.72, '#ffe8ae'); core.addColorStop(1, '#ffc56c');
        ctx.fillStyle = core; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
      } else if (b.kind === 'moon') {
        // lunar glow
        ctx.globalCompositeOperation = 'screen';
        const ig = ctx.createRadialGradient(x, y, r * 0.6, x, y, r * 4.4);
        const ga = (0.16 + 0.30 * b.phase.illum) * fade * (1 - smoothstep(-3, 6, sunY) * 0.8);
        ig.addColorStop(0, `rgba(202,218,240,${ga})`); ig.addColorStop(0.42, `rgba(158,185,224,${ga * 0.35})`); ig.addColorStop(1, 'rgba(140,170,220,0)');
        ctx.fillStyle = ig; ctx.beginPath(); ctx.arc(x, y, r * 4.4, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        // lit side points toward the Sun on screen
        const sunEntry = scene.bodyRefs.find(q => q.b.kind === 'sun');
        let ang = -Math.PI / 2;
        if (sunEntry && sunEntry.ok) ang = Math.atan2(sunEntry.y - y, sunEntry.x - x);
        const elong = b.phase.elong * DEG;
        const cE = Math.cos(elong);
        ctx.save();
        ctx.translate(x, y); ctx.rotate(ang);
        ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
        ctx.fillStyle = '#0c1320'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
        ctx.fillStyle = '#e7e6df'; ctx.fillRect(0, -r, r, 2 * r);
        ctx.beginPath();
        const rx = r * Math.abs(cE);
        if (cE >= 0) ctx.fillStyle = '#0c1320'; else ctx.fillStyle = '#e7e6df';
        ctx.ellipse(0, 0, Math.max(0.001, rx), r, 0, 0, TAU);
        ctx.fill();
        // maria hints
        if (r > 7) {
          ctx.globalAlpha = 0.14; ctx.fillStyle = '#6d7d96';
          const m = [[-0.28, -0.3, 0.30], [0.12, -0.38, 0.20], [-0.38, 0.12, 0.26], [0.2, 0.24, 0.22], [0.48, -0.08, 0.14]];
          for (const q of m) { if (q[0] > 0 || Math.abs(cE) > 0.5 || cE < 0) { ctx.beginPath(); ctx.ellipse(q[0] * r, q[1] * r, q[2] * r, q[2] * r * 0.8, 0.3, 0, TAU); ctx.fill(); } }
        }
        ctx.restore();
        ctx.strokeStyle = 'rgba(208,216,228,.34)'; ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.arc(x, y, r + 0.4, 0, TAU); ctx.stroke();
      } else {
        // planets: soft chromatic glow + disc
        ctx.globalCompositeOperation = 'screen';
        const ga = (0.34 + clamp(3.6 - b.mag, 0, 4) * 0.09) * fade;
        const gr = r * (4.2 + clamp(2.5 - b.mag, 0, 3) * 0.8);
        const gg = ctx.createRadialGradient(x, y, r * 0.35, x, y, gr);
        gg.addColorStop(0, rgbCss(b.rgb, ga)); gg.addColorStop(0.3, rgbCss(b.rgb, ga * 0.36)); gg.addColorStop(1, rgbCss(b.rgb, 0));
        ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(x, y, gr, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'source-over';
        ctx.globalAlpha = fade;
        if (b.id === 'saturn' && r > 4.2) {
          ctx.save(); ctx.translate(x, y); ctx.rotate(-0.32);
          ctx.strokeStyle = 'rgba(238,216,162,.88)'; ctx.lineWidth = Math.max(1.2, r * 0.24);
          ctx.beginPath(); ctx.ellipse(0, 0, r * 1.95, r * 0.58, 0, 0, TAU); ctx.stroke();
          ctx.restore();
        }
        const pg = ctx.createRadialGradient(x - r * 0.3, y - r * 0.32, r * 0.12, x, y, r * 1.05);
        const hi = mixRgb(b.rgb, [255, 250, 235], 0.55), lo = mixRgb(b.rgb, [30, 26, 28], 0.48);
        pg.addColorStop(0, rgbCss(hi)); pg.addColorStop(0.62, rgbCss(b.rgb)); pg.addColorStop(1, rgbCss(lo));
        ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
        if (b.id === 'jupiter' && r > 6) {
          ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
          ctx.globalAlpha = fade * 0.24; ctx.fillStyle = '#8b5e45';
          for (let k = -1; k <= 1; k++) { ctx.fillRect(x - r, y + k * r * 0.36 - r * 0.09, 2 * r, r * 0.19); }
          ctx.restore();
        }
        if (b.id === 'mars' && r > 5) {
          ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.clip();
          ctx.globalAlpha = fade * 0.36; ctx.fillStyle = '#fff4e5'; ctx.beginPath(); ctx.ellipse(x, y - r * 0.86, r * 0.52, r * 0.18, 0, 0, TAU); ctx.fill();
          ctx.restore();
        }
        ctx.globalAlpha = 1;
      }
      if (hot) {
        ctx.strokeStyle = sel ? 'rgba(250,205,128,.95)' : 'rgba(180,215,250,.7)';
        ctx.lineWidth = sel ? 1.25 : 0.9;
        ctx.setLineDash(sel ? [] : [3, 3]);
        ctx.beginPath(); ctx.arc(x, y, r + 8.5, 0, TAU); ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.restore();
    }
  }
  _drawBodyLabels(ctx, scene) {
    const st = this.state;
    const sunAlt = scene.sunAlt;
    ctx.save();
    ctx.textBaseline = 'middle';
    for (const e of scene.bodies) {
      const b = e.b;
      if (!e.ok || e.alt < 0) continue;
      if (e.x < 20 || e.x > this.w - 20 || e.y < 70 || e.y > this.h - 24) continue;
      if (b.kind !== 'sun' && sunAlt > 2) continue; // planets hidden in daylight
      const r = this._bodyScreenRadius(b, e.theta);
      const sel = st.selected && st.selected.type === 'planet' && st.selected.id === b.id;
      const label = b.zh;
      ctx.font = `${sel ? '600 12px' : '11px'} "PingFang SC","Microsoft YaHei","Inter",sans-serif`;
      ctx.shadowColor = 'rgba(1,4,10,.96)'; ctx.shadowBlur = 6;
      ctx.fillStyle = sel ? 'rgba(255,222,160,.98)' : b.kind === 'sun' ? 'rgba(255,236,196,.92)' : 'rgba(214,224,236,.84)';
      const show = sel || (st.hovered && st.hovered.type === 'planet' && st.hovered.id === b.id) || b.kind !== 'sun' || st.fov < 100;
      if (show) ctx.fillText(label, e.x + Math.max(r + 6, 9), e.y - Math.max(r * 0.3, 2));
      if (sel || (st.hovered && st.hovered.type === 'planet' && st.hovered.id === b.id)) {
        ctx.font = '9px "Inter","Segoe UI",sans-serif';
        ctx.fillStyle = 'rgba(153,177,207,.88)';
        ctx.fillText(b.en, e.x + Math.max(r + 6, 9), e.y + 11 - Math.max(r * 0.3, 2));
      }
    }
    ctx.restore();
  }

  /* ---------- horizon silhouettes ---------- */
  _ridge(azDeg, layer) {
    const a = azDeg * DEG;
    if (layer === 0) {
      return 0.72 + 0.95 * (0.5 + 0.5 * Math.sin(a * 3 + 0.5)) + 0.46 * Math.sin(a * 7 + 1.25)
        + 0.22 * Math.sin(a * 13 + 0.6) + 0.13 * Math.sin(a * 29 + 2.2) + 0.06 * Math.sin(a * 61 + 0.4);
    }
    if (layer === 1) {
      return 0.34 + 0.62 * (0.5 + 0.5 * Math.sin(a * 4 + 2.1)) + 0.32 * Math.sin(a * 9 + 0.2)
        + 0.15 * Math.sin(a * 21 + 1.7) + 0.08 * Math.sin(a * 47 + 0.9);
    }
    return 0.11 + 0.34 * Math.pow(0.5 + 0.5 * Math.sin(a * 6 + 0.8), 1.6) + 0.17 * Math.sin(a * 15 + 2.0) + 0.09 * Math.sin(a * 37 + 0.3);
  }
  _groundColors(scene) {
    const d = smoothstep(-8, 8, scene.sunAlt);
    return {
      base: mixRgb([2, 4, 8], [27, 48, 76], d),
      far: mixRgb([11, 18, 31], [92, 118, 148], d),
      mid: mixRgb([7, 12, 21], [62, 88, 118], d),
      near: mixRgb([3, 6, 11], [36, 58, 86], d),
    };
  }
  _sampleGroundLine(scene, fn, spanDeg, stepDeg) {
    const pts = [];
    const start = Math.ceil(-spanDeg / stepDeg) * stepDeg;
    for (let off = start; off <= spanDeg + 1e-6; off += stepDeg) {
      const az = this.state.cam.az + off;
      const alt = fn(az);
      const v = altAzToVec(alt, az);
      const p = this._project(v[0], v[1], v[2], { x: 0, y: 0, theta: 0, ok: false });
      if (p.ok) pts.push([p.x, p.y]);
    }
    return pts;
  }
  _fillBelow(ctx, pts, color) {
    if (pts.length < 2) return;
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.lineTo(this.w + 160, this.h + 120);
    ctx.lineTo(-160, this.h + 120);
    ctx.closePath();
    ctx.fillStyle = color; ctx.fill();
  }
  _drawGround(ctx, scene) {
    const cols = this._groundColors(scene);
    const st = this.state;
    const wideZenith = st.fov > 136 && st.cam.alt > 40;
    if (wideZenith) {
      // Project the full horizon ring and fill everything outside it (even-odd).
      const pts = [];
      for (let az = 0; az < 360; az += 2) {
        const v = altAzToVec(0, az);
        const p = this._project(v[0], v[1], v[2], { x: 0, y: 0, theta: 0, ok: false });
        if (p.ok) pts.push([p.x, p.y]);
      }
      if (pts.length > 12) {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, this.w, this.h);
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.closePath();
        ctx.fillStyle = rgbCss(cols.near, 1); ctx.fill('evenodd');
        // ridge ring near horizon
        const rpts = [];
        for (let az = 0; az < 360; az += 2) {
          const v = altAzToVec(this._ridge(az, 1), az);
          const p = this._project(v[0], v[1], v[2], { x: 0, y: 0, theta: 0, ok: false });
          if (p.ok) rpts.push([p.x, p.y]);
        }
        if (rpts.length > 12) {
          ctx.beginPath(); ctx.rect(0, 0, this.w, this.h);
          ctx.moveTo(rpts[0][0], rpts[0][1]);
          for (let i = 1; i < rpts.length; i++) ctx.lineTo(rpts[i][0], rpts[i][1]);
          ctx.closePath(); ctx.fillStyle = rgbCss(cols.far, 0.94); ctx.fill('evenodd');
        }
        ctx.restore();
      }
      return;
    }
    const span = clamp(st.fov * 0.5 + 16, 18, 104);
    // base ground beneath true horizon
    const horizonPts = this._sampleGroundLine(scene, az => 0, span, clamp(st.fov / 80, 1.2, 2.2));
    this._fillBelow(ctx, horizonPts, rgbCss(cols.base, 1));
    // soft horizon haze line
    if (horizonPts.length > 2) {
      ctx.save();
      ctx.beginPath(); ctx.moveTo(horizonPts[0][0], horizonPts[0][1]);
      for (let i = 1; i < horizonPts.length; i++) ctx.lineTo(horizonPts[i][0], horizonPts[i][1]);
      ctx.strokeStyle = rgbCss(scene.palette.haze, 0.22 + 0.25 * scene.palette.day); ctx.lineWidth = 1.1; ctx.stroke();
      ctx.restore();
    }
    // layered mountain silhouettes
    const layers = [
      { fn: az => this._ridge(az, 0), col: rgbCss(cols.far, 0.93), step: clamp(st.fov / 65, 1.3, 2.4) },
      { fn: az => this._ridge(az, 1), col: rgbCss(cols.mid, 0.97), step: clamp(st.fov / 75, 1.1, 2.0) },
      { fn: az => this._ridge(az, 2), col: rgbCss(cols.near, 1), step: clamp(st.fov / 85, 0.9, 1.7) },
    ];
    for (const L of layers) {
      const pts = this._sampleGroundLine(scene, L.fn, span, L.step);
      this._fillBelow(ctx, pts, L.col);
      if (pts.length > 2) {
        ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
        ctx.strokeStyle = rgbCss(scene.palette.haze, 0.08 + 0.12 * scene.palette.day); ctx.lineWidth = 0.8; ctx.stroke();
      }
    }
    // thin mist over the valley baseline
    if (horizonPts.length > 2) {
      const hy = clamp(horizonPts[Math.floor(horizonPts.length / 2)][1], 0, this.h);
      const g = ctx.createLinearGradient(0, hy - 26, 0, hy + 18);
      g.addColorStop(0, 'rgba(80,100,130,0)');
      g.addColorStop(0.55, `rgba(80,100,130,${0.07 + 0.05 * scene.palette.day})`);
      g.addColorStop(1, 'rgba(4,7,13,0)');
      ctx.fillStyle = g; ctx.fillRect(0, Math.max(0, hy - 26), this.w, 46);
    }
  }

  /* ---------- horizon azimuth marks + zenith cross ---------- */
  _drawCardinalMarks(ctx, scene) {
    const st = this.state, w = this.w, h = this.h;
    if (st.fov > 178) return;
    const v = [0, 0, 0];
    ctx.save();
    // minor azimuth ticks every 30°, at true geometric horizon
    for (let az = 0; az < 360; az += 30) {
      if (az % 90 === 0) continue;
      const hv = altAzToVec(0, az);
      const p = this._project(hv[0], hv[1], hv[2]);
      if (!p.ok) continue;
      const x = p.x, y = p.y;
      if (x < 8 || x > w - 8 || y < 72 || y > h - 46) continue;
      ctx.strokeStyle = 'rgba(214, 190, 154, 0.34)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x, y - 5); ctx.stroke();
    }
    // cardinal markers
    const card = [[0, '北', 'N'], [90, '东', 'E'], [180, '南', 'S'], [270, '西', 'W']];
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const [az, zh, en] of card) {
      const hv = altAzToVec(0, az);
      const p = this._project(hv[0], hv[1], hv[2]);
      if (!p.ok) continue;
      const x = p.x, y = p.y;
      if (x < -30 || x > w + 30 || y < 76 || y > h - 40) continue;
      const gy = Math.min(y, h - 50);
      // short crisp tick anchored on the horizon
      ctx.strokeStyle = 'rgba(242, 208, 154, 0.78)';
      ctx.lineWidth = 1.3;
      ctx.beginPath(); ctx.moveTo(x, gy); ctx.lineTo(x, gy - 11); ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, gy - 3); ctx.lineTo(x + 2.6, gy - 5.6); ctx.lineTo(x, gy - 8.2); ctx.lineTo(x - 2.6, gy - 5.6); ctx.closePath();
      ctx.fillStyle = 'rgba(248, 220, 170, 0.9)'; ctx.fill();
      // label with soft backing shadow for legibility on bright twilight skies
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'; ctx.shadowBlur = 6;
      ctx.font = '600 15px "Noto Serif SC", "Songti SC", "SimSun", Georgia, serif';
      ctx.fillStyle = 'rgba(250, 228, 188, 0.94)';
      ctx.fillText(zh, x, gy - 27);
      ctx.font = '600 8.5px "Avenir Next", "Segoe UI", sans-serif';
      ctx.fillStyle = 'rgba(222, 197, 160, 0.72)';
      ctx.fillText(en + ' · ' + az + '°', x, gy - 14);
      ctx.shadowBlur = 0;
    }
    // zenith cross
    const zv = altAzToVec(90, 0);
    const zp = this._project(zv[0], zv[1], zv[2]);
    if (zp.ok && zp.x > 26 && zp.x < w - 26 && zp.y > 82 && zp.y < h - 70) {
      const x = zp.x, y = zp.y;
      ctx.strokeStyle = 'rgba(236, 208, 160, 0.62)';
      ctx.fillStyle = 'rgba(236, 208, 160, 0.72)';
      ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, 9.5, 0, TAU); ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 4; i++) {
        const a = i * Math.PI / 2 + Math.PI / 4;
        const ca = Math.cos(a), sa = Math.sin(a);
        ctx.moveTo(x + ca * 5, y + sa * 5); ctx.lineTo(x + ca * 15, y + sa * 15);
        ctx.moveTo(x + ca * 21, y + sa * 21); ctx.lineTo(x + ca * 27, y + sa * 27);
      }
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y - 2.2); ctx.lineTo(x + 2.2, y); ctx.lineTo(x, y + 2.2); ctx.lineTo(x - 2.2, y); ctx.closePath(); ctx.fill();
      ctx.shadowColor = 'rgba(0, 0, 0, 0.85)'; ctx.shadowBlur = 6;
      ctx.font = '600 11px "Noto Serif SC", "Songti SC", "SimSun", serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = 'rgba(248, 226, 188, 0.86)';
      ctx.fillText('天顶 · ZENITH', x, y - 38);
      ctx.shadowBlur = 0;
    }
    ctx.restore();
  }

  /* =====================================================================
     PICKING + INFO
     ===================================================================== */
  pick(sx, sy) {
    const st = this.state, scene = this.scene;
    if (!scene) return null;
    // 1. planets, moon, sun (on screen, above horizon)
    let best = null, bestD = 24;
    for (const e of scene.bodyRefs) {
      if (!e.ok || e.alt < -0.4) continue;
      const d = Math.hypot(sx - e.x, sy - e.y);
      const rr = Math.max(15, this._bodyScreenRadius(e.b, e.theta) + 8);
      if (d < rr && d - rr * 0.25 < bestD) { bestD = d - rr * 0.25; best = { type: 'planet', id: e.b.id }; }
    }
    // 2. DSO markers
    for (const e of scene.dsos) {
      if (e.alt < 0.2) continue;
      const rx = Math.max(14, (e.rx || 7) + 5), ry = Math.max(12, (e.ry || 5) + 5);
      const d = Math.hypot(sx - e.x, sy - e.y);
      if (d < Math.max(rx, ry) && d - 5 < bestD) { bestD = d - 5; best = { type: 'dso', idx: e.d.idx }; }
    }
    if (best && bestD < 10) return best;
    // 3. stars (nearest visible drawn star)
    let sBest = -1, sD = 15;
    if (scene.nightVis > 0.05) {
      for (let i = 0; i < A.stars.length; i++) {
        if (!this.sDraw[i]) continue;
        const dx = sx - this.sX[i], dy = sy - this.sY[i];
        const d2 = dx * dx + dy * dy;
        if (d2 < sD * sD) { sD = Math.sqrt(d2); sBest = i; }
      }
    }
    if (sBest >= 0) return { type: 'star', idx: sBest };
    // 4. constellation labels & lines
    for (const lab of scene.conLabels) {
      if (Math.abs(sx - lab.x) < 46 && sy > lab.y - 13 && sy < lab.y + 21) return { type: 'constellation', idx: lab.c.idx };
    }
    if (st.layers.lines) {
      let cBest = -1, cD = 8;
      for (const c of A.constellations) {
        for (const [a, b] of c.segs) {
          if (!this.sDraw[a] || !this.sDraw[b]) continue;
          if (this.sAlt[a] < 0 && this.sAlt[b] < 0) continue;
          const d = distToSegment(sx, sy, this.sX[a], this.sY[a], this.sX[b], this.sY[b]);
          if (d < cD) { cD = d; cBest = c.idx; }
        }
      }
      if (cBest >= 0) return { type: 'constellation', idx: cBest };
    }
    return null;
  }

  _conOfStar(star) {
    return A.constellations.find(c => c.segs.some(seg => seg[0] === star.idx || seg[1] === star.idx)) ||
      A.constellations.find(c => c.id === star.con) || null;
  }

  infoFor(ref) {
    const st = this.state, scene = this.scene;
    const ephem = scene ? scene.ephem : solarSystem(julianDate(st.simTime), st.site.lat, st.site.lon, st.refraction);
    const lst = scene ? scene.lst : lstDeg(julianDate(st.simTime), st.site.lon);
    const latR = st.site.lat * DEG, lstR = lst * DEG;
    const altAzOf = vec => {
      let hv = eqToHorizVec(vec[0], vec[1], vec[2], latR, lstR);
      if (st.refraction) hv = applyRefractionToVec(hv, true);
      const aa = vecToAltAz(hv);
      return { hv, ...aa };
    };
    if (ref.type === 'star') {
      const s = A.stars[ref.idx];
      const aa = altAzOf(s.vec);
      const c = this._conOfStar(s);
      const tags = [`${s.letter} 型 · ${spectralZh(s.letter)}`];
      if (c) tags.push(`${c.zh} ${c.id}`);
      const dbl = this._prepDoubles().find(d => d.star === s || (d.star && d.star.idx === s.idx));
      const note = STAR_NOTES[s.proper] || (dbl ? `${dbl.name} 是著名的目视双星（${dbl.note}，角距约 ${dbl.sep}″），在 60× 以上目镜中尝试分辨。` :
        `位于${c ? c.zh : s.con + ' 天区'}方向的${spectralZh(s.letter)}，光谱型 ${s.spec || s.letter}，距离约 ${s.distLy < 100 ? s.distLy.toFixed(1) : fmtNumber(s.distLy)} 光年。恒星颜色主要取决于表面温度：蓝白星更热，橙红星更冷。`);
      return {
        ref, eyebrow: 'STELLAR ARCHIVE · 恒星档案', symbol: s.letter, title: s.display,
        subtitle: s.latin + (s.bayerFmt && s.latin !== s.bayerFmt ? ` · ${s.bayerFmt}` : ''),
        tags, note, below: aa.alt < 0, alt: aa.alt, az: aa.az, vec: s.vec,
        fields: [
          ['赤经 J2000', fmtRA(s.ra)], ['赤纬 J2000', fmtDec(s.dec)],
          ['实时高度', fmtDeg(aa.alt)], ['实时方位', `${fmtAz(aa.az)} · ${compassName(aa.az)}`],
          ['视星等', `${fmtMag(s.mag)} 等`], ['光谱型', `${s.letter} 型 · ${spectralZh(s.letter)}`],
          ['表面温度', `约 ${fmtNumber(s.temp)} K`], ['距离', `${s.distLy < 100 ? s.distLy.toFixed(1) : fmtNumber(s.distLy)} 光年`],
        ],
      };
    }
    if (ref.type === 'planet') {
      const b = ephem.bodies.find(x => x.id === ref.id);
      if (!b) return null;
      const tags = [{ sun: 'G2V 主序星', moon: '地球卫星', planet: '太阳系行星' }[b.kind] || '太阳系'];
      if (b.kind === 'planet') tags.push(`${b.phase.toFixed(0)}° 相位角`);
      let fields;
      if (b.kind === 'sun') {
        fields = [['赤经 实时', fmtRA(b.ra)], ['赤纬 实时', fmtDec(b.dec)], ['实时高度', fmtDeg(b.alt)], ['实时方位', `${fmtAz(b.az)} · ${compassName(b.az)}`], ['视星等', '−26.74 等'], ['距离', `${b.distAU.toFixed(3)} AU`], ['视直径', '31.99′'], ['光谱型', 'G2V · 约 5,780 K']];
      } else if (b.kind === 'moon') {
        fields = [['赤经 实时', fmtRA(b.ra)], ['赤纬 实时', fmtDec(b.dec)], ['实时高度', fmtDeg(b.alt)], ['实时方位', `${fmtAz(b.az)} · ${compassName(b.az)}`], ['月相', `${b.phase.name} · ${(b.phase.illum * 100).toFixed(0)}%`], ['视星等', `约 ${fmtMag(b.mag)} 等`], ['地月距离', `${fmtNumber(b.distKm)} km`], ['视直径', `${(b.angDiamArcsec / 60).toFixed(1)}′`]];
      } else {
        const auKm = b.distKm;
        fields = [['赤经 实时', fmtRA(b.ra)], ['赤纬 实时', fmtDec(b.dec)], ['实时高度', fmtDeg(b.alt)], ['实时方位', `${fmtAz(b.az)} · ${compassName(b.az)}`], ['视星等', `约 ${fmtMag(b.mag)} 等`], ['地心距离', `${b.distAU.toFixed(2)} AU`], ['视直径', `${b.angDiamArcsec.toFixed(1)}″`], ['相位角', `${Math.round(b.phase)}°`]];
      }
      return {
        ref, eyebrow: b.kind === 'planet' ? 'SOLAR SYSTEM · 行星档案' : 'SOLAR SYSTEM · 太阳与月球', symbol: b.sym,
        title: b.zh, subtitle: `${b.en} · ${b.kind === 'sun' ? '恒星' : b.kind === 'moon' ? '天然卫星' : '太阳系行星'}`,
        tags, note: b.note, below: b.alt < 0, alt: b.alt, az: b.az, vec: b.vec, fields,
      };
    }
    if (ref.type === 'dso') {
      const d = A.dso[ref.idx];
      const aa = altAzOf(d.vec);
      const tags = [d.typeZh];
      if (d.major >= 60) tags.push('广角目标');
      return {
        ref, eyebrow: 'MESSIER ARCHIVE · 深空档案', symbol: d.id.replace('M', 'M'), title: d.zh,
        subtitle: `${d.id} · ${d.en}`, tags, note: d.note, below: aa.alt < 0, alt: aa.alt, az: aa.az, vec: d.vec,
        fields: [
          ['赤经 J2000', fmtRA(d.ra)], ['赤纬 J2000', fmtDec(d.dec)],
          ['实时高度', fmtDeg(aa.alt)], ['实时方位', `${fmtAz(aa.az)} · ${compassName(aa.az)}`],
          ['视星等', `${fmtMag(d.mag)} 等`], ['视直径', d.minor < d.major ? `${fmtAngularSize(d.major)} × ${fmtAngularSize(d.minor)}` : fmtAngularSize(d.major)],
          ['天体类型', d.typeZh], ['距离', d.distLabel.replace(/^约\s*/, '')],
        ],
      };
    }
    if (ref.type === 'constellation') {
      const c = A.constellations[ref.idx];
      const aa = altAzOf(c.vec);
      const main = c.main;
      const tags = ['星座', `${c.segs.length} 条骨架连线`];
      return {
        ref, eyebrow: 'CONSTELLATION · 星座档案', symbol: '✧', title: c.zh,
        subtitle: `${c.en} · ${c.id}`, tags, note: c.note, below: aa.alt < -2, alt: aa.alt, az: aa.az, vec: c.vec,
        fields: [
          ['中心赤经 J2000', fmtRA(c.ra)], ['中心赤纬 J2000', fmtDec(c.dec)],
          ['实时高度', fmtDeg(aa.alt)], ['实时方位', `${fmtAz(aa.az)} · ${compassName(aa.az)}`],
          ['最亮星', `${main.display}`], ['最亮星等', `${fmtMag(main.mag)} 等`],
          ['IAU 缩写', c.id], ['星座面积序', '经典 88 星座之一'],
        ],
      };
    }
    return null;
  }

  flyToRef(ref, fovOverride) {
    const st = this.state;
    const info = this.infoFor(ref);
    if (!info) return null;
    let fov = fovOverride;
    if (!fov) {
      if (info.ref.type === 'star') fov = 27;
      else if (info.ref.type === 'planet') fov = info.ref.id === 'moon' ? 16 : 21;
      else if (info.ref.type === 'dso') {
        const d = A.dso[info.ref.idx];
        fov = clamp(d.major / 60 * 4.2, 14, 58);
      } else fov = 66;
    }
    st.targetFov = fov;
    if (info.alt < 0.5) {
      st.targetCam.alt = st.cam.alt < 2 ? st.cam.alt : 4.5;
      // shortest az path
      st.targetCam.az = info.az;
    } else {
      st.targetCam.alt = clamp(info.alt, -10, 82);
      st.targetCam.az = info.az;
    }
    return info;
  }

  /* =====================================================================
     EYEPIECE LOUPE — independent high-resolution telescope field
     ===================================================================== */
  _dsoParticles(d) {
    if (this._dsoCache.has(d.id)) return this._dsoCache.get(d.id);
    const rng = mulberry32(hash32(1234, d.id.charCodeAt(0) * 131 + d.id.charCodeAt(d.id.length - 1) * 17 + d.ra * 1000));
    const P = {};
    // globular / open cluster members (radius in unit disk, brightness, size)
    const cCount = d.kind === 'globular' ? (d.major > 25 ? 430 : 360) : (d.major > 60 ? 90 : 62);
    P.cluster = [];
    for (let i = 0; i < cCount; i++) {
      const r = d.kind === 'globular' ? Math.pow(rng(), 1.7) : Math.pow(rng(), 1.18);
      const th = rng() * TAU;
      P.cluster.push({
        x: r * Math.cos(th), y: r * Math.sin(th), r, th,
        b: rng(), s: d.kind === 'globular' ? 0.35 + rng() * 1.0 : 0.55 + rng() * 1.5,
        c: rng(),
      });
    }
    // nebula puffs
    P.puffs = [];
    for (let i = 0; i < 64; i++) {
      const r = Math.pow(rng(), 0.7), th = rng() * TAU;
      P.puffs.push({ x: r * Math.cos(th), y: r * Math.sin(th) * 0.72, r: 0.14 + rng() * 0.26, th, a: 0.08 + rng() * 0.14, k: rng() });
    }
    // galaxy arm points in log spiral (x,y normalised to major radius)
    P.arms = [];
    for (let a = 0; a < 2; a++) {
      const pts = [];
      for (let i = 0; i < 54; i++) {
        const t = i / 53;
        const ang = a * Math.PI + t * 3.6 + (rng() - 0.5) * 0.28;
        const rad = 0.14 + t * 0.78 + (rng() - 0.5) * 0.04;
        pts.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad * 0.86, s: 0.025 + rng() * 0.05, a: 0.15 + rng() * 0.22, k: rng() });
      }
      P.arms.push(pts);
    }
    // spiral dust for face-on galaxies
    P.dustArc = [];
    for (let i = 0; i < 34; i++) {
      const t = i / 33, ang = 0.5 + t * 4.8;
      P.dustArc.push({ x: Math.cos(ang) * (0.3 + t * 0.45), y: Math.sin(ang) * (0.3 + t * 0.45) * 0.58, a: 0.16 + rng() * 0.2, s: 0.025 + rng() * 0.03 });
    }
    // field stars for spiral arms & reflections
    P.sparks = [];
    for (let i = 0; i < 46; i++) {
      const r = Math.pow(rng(), 0.65), th = rng() * TAU;
      P.sparks.push({ x: r * Math.cos(th), y: r * Math.sin(th), r: rng(), th, a: 0.2 + rng() * 0.5 });
    }
    this._dsoCache.set(d.id, P);
    return P;
  }

  _eyepieceTarget() {
    const st = this.state, ep = st.eyepiece;
    let eqv = null, label = '';
    if (ep.locked && st.selected) {
      const info = this.infoFor(st.selected);
      if (info) { const l = Math.hypot(info.vec[0], info.vec[1], info.vec[2]) || 1; eqv = [info.vec[0] / l, info.vec[1] / l, info.vec[2] / l]; label = info.title; }
    }
    if (!eqv) {
      // use screen-space pointer position (CSS px relative to viewport)
      const sx = clamp(ep.x, 0, this.w), sy = clamp(ep.y, 0, this.h);
      const hv = this._unproject(sx, sy);
      eqv = horizVecToEq(hv, st.site.lat * DEG, this.scene.lst * DEG);
      label = '自由巡天';
    }
    const len = Math.hypot(eqv[0], eqv[1], eqv[2]) || 1;
    return { eq: [eqv[0] / len, eqv[1] / len, eqv[2] / len], label };
  }

  renderEyepiece(nowMs, dt) {
    const ctx = this.epCtx, st = this.state, ep = st.eyepiece, scene = this.scene;
    if (!ctx) return;
    const S = 640, C = S / 2, RADIUS = 318;
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, S, S);
    ctx.beginPath(); ctx.arc(C, C, RADIUS + 2, 0, TAU); ctx.clip();
    // backdrop
    const tfovDeg = 68 / ep.mag;
    const tfov = tfovDeg * DEG;
    const epScale = RADIUS / Math.tan(tfov * 0.5);
    const target = this._eyepieceTarget();
    const cen = target.eq;
    const ignoreHorizon = ep.locked && !!st.selected;
    // equatorial tangent basis: north up, east left
    let east = [-cen[1], cen[0], 0];
    let el = Math.hypot(east[0], east[1], east[2]);
    if (el < 1e-6) east = [1, 0, 0]; else east = [east[0] / el, east[1] / el, east[2] / el];
    const north = [
      cen[1] * east[2] - cen[2] * east[1],
      cen[2] * east[0] - cen[0] * east[2],
      cen[0] * east[1] - cen[1] * east[0],
    ];
    const eScale = epScale;
    const projEq = (v) => {
      const z = v[0] * cen[0] + v[1] * cen[1] + v[2] * cen[2];
      if (z <= 0.03) return null;
      const ex = v[0] * east[0] + v[1] * east[1] + v[2] * east[2];
      const ny = v[0] * north[0] + v[1] * north[1] + v[2] * north[2];
      return { x: C - (ex / z) * eScale, y: C - (ny / z) * eScale, z, scale: eScale / z };
    };
    const bak = ctx.createRadialGradient(C, C, 0, C, C, RADIUS);
    bak.addColorStop(0, '#03060d'); bak.addColorStop(0.72, '#020409'); bak.addColorStop(1, '#010205');
    ctx.fillStyle = bak; ctx.fillRect(0, 0, S, S);
    // subtle sky glow / light pollution tint in the eyepiece
    const bort = scene.bortle;
    const galC = eqVecToGal(cen);
    const mwStrength = (1 - smoothstep(-17, -8, scene.sunAlt)) * bort.mw * (st.layers.milkyway ? 1 : 0);
    if (bort.level >= 6) {
      const g = ctx.createRadialGradient(C, C + RADIUS * 0.55, 10, C, C, RADIUS);
      g.addColorStop(0, `rgba(130,94,58,${0.12 + (bort.level - 6) * 0.045})`);
      g.addColorStop(0.7, `rgba(60,48,46,${0.08 + (bort.level - 6) * 0.025})`);
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, S, S);
    }
    // Milky Way clouds seen through the eyepiece at low power
    if (mwStrength > 0.02 && tfovDeg > 1.4) {
      ctx.save(); ctx.globalCompositeOperation = 'screen';
      const mwAll = [this.mw.cloudBlue, this.mw.cloudCream, this.mw.cloudWarm, this.mw.cloudRose];
      for (const grp of mwAll) for (const q of grp) {
        const p = projEq([q.x, q.y, q.z]);
        if (!p) continue;
        if (Math.hypot(p.x - C, p.y - C) > RADIUS * 1.3) continue;
        const gr = clamp(q.r * DEG * eScale * 1.1, 8, 300);
        ctx.globalAlpha = clamp(q.a * mwStrength * 0.95, 0, 1);
        ctx.drawImage(this.glow[q.sp], p.x - gr, p.y - gr, gr * 2, gr * 2);
      }
      ctx.restore();
    }
    // horizon glow if pointing near/below horizon: eyepiece still shows sky objects above horizon only

    // ----- DSOs (background gas / galaxies, with bright cluster stars) -----
    for (const d of A.dso) {
      const p = projEq(d.vec);
      if (!p) continue;
      if (Math.hypot(p.x - C, p.y - C) > RADIUS + 6) continue;
      const horizon = this._eqToHoriz(d.vec);
      if (horizon[2] < -0.01 && !ignoreHorizon) continue;
      this._drawEyepieceDSO(ctx, d, p.x, p.y, eScale, S, C, RADIUS, bort, scene);
    }

    // ----- real stars + synthetic double components -----
    const doubles = this._prepDoubles();
    const lim = Math.min(10.7, bort.limit + 2.9);
    const nightVis = 1 - smoothstep(-13, -5, scene.sunAlt);
    if (nightVis > 0.03) {
      const cosMax = Math.cos(Math.min(Math.PI * 0.49, tfov * 0.62));
      // draw fainter field first
      for (let i = 0; i < A.stars.length; i++) {
        const v = A.stars[i].vec;
        const dot = v[0] * cen[0] + v[1] * cen[1] + v[2] * cen[2];
        if (dot < cosMax) continue;
        const hv = this._eqToHoriz(v);
        if (hv[2] < -0.004 && !ignoreHorizon) continue;
        const p = projEq(v);
        if (!p) continue;
        if (Math.hypot(p.x - C, p.y - C) > RADIUS + 14) continue;
        const s = A.stars[i];
        if (s.mag > lim) continue;
        // skip synthetic-double primary & its real companion (drawn as a clean visual pair below)
        let inDouble = false;
        for (const dd of doubles) {
          if (dd.star.idx === s.idx) { inDouble = true; break; }
          if (dd.sep < 60) {
            const dp = dd.star.vec[0] * v[0] + dd.star.vec[1] * v[1] + dd.star.vec[2] * v[2];
            const angArcsec = Math.acos(clamp(dp, -1, 1)) * 206264.806;
            if (angArcsec > 0.05 && angArcsec < dd.sep * 1.9) { inDouble = true; break; }
          }
        }
        if (inDouble) continue;
        this._drawEyepieceStar(ctx, p.x, p.y, s.mag, s.rgb, nightVis, lim, 1);
      }
      // synthetic doubles
      for (const dd of doubles) {
        const v = dd.star.vec;
        const dot = v[0] * cen[0] + v[1] * cen[1] + v[2] * cen[2];
        if (dot < cosMax) continue;
        const p = projEq(v);
        if (!p) continue;
        this._drawEyepieceDouble(ctx, dd, p, eScale, nightVis, lim, C, RADIUS);
      }
      // faint procedural field stars (anchored on cube-face grid for a stable pattern)
      this._drawEyepieceFaint(ctx, cen, projEq, tfovDeg, eScale, lim, nightVis, bort, C, RADIUS);
      // Moon / planets / Sun inside eyepiece if in field
      for (const b of scene.ephem.bodies) {
        const p = projEq(b.vec);
        if (!p) continue;
        const hv = b.horiz;
        if (hv[2] < -0.005 && !ignoreHorizon) continue;
        if (Math.hypot(p.x - C, p.y - C) > RADIUS + 70) continue;
        const visualBoost = b.kind === 'planet' ? 20 : 1;
        const angR = b.angularRadiusDeg * DEG * eScale * visualBoost;
        if (b.kind === 'sun') {
          if (scene.sunAlt < -2 && !ignoreHorizon) continue;
          const gr = Math.max(40, angR * 8);
          const gg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, gr);
          gg.addColorStop(0, 'rgba(255,250,230,1)'); gg.addColorStop(0.2, 'rgba(255,224,160,.95)'); gg.addColorStop(0.55, 'rgba(255,180,100,.3)'); gg.addColorStop(1, 'rgba(255,160,80,0)');
          ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(p.x, p.y, gr, 0, TAU); ctx.fill();
        } else if (b.kind === 'moon') {
          const r = clamp(angR, 8, 280);
          ctx.save(); ctx.translate(p.x, p.y);
          // lit direction via sun projection
          let ang = -Math.PI / 2;
          const ps = projEq(scene.ephem.sun.vec);
          if (ps) ang = Math.atan2(ps.y - p.y, ps.x - p.x);
          ctx.rotate(ang);
          ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
          ctx.fillStyle = '#0c1320'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
          ctx.fillStyle = '#e9e7df'; ctx.fillRect(0, -r, r, 2 * r);
          const cE = Math.cos(b.phase.elong * DEG);
          ctx.fillStyle = cE >= 0 ? '#0c1320' : '#e9e7df';
          ctx.beginPath(); ctx.ellipse(0, 0, Math.max(0.001, r * Math.abs(cE)), r, 0, 0, TAU); ctx.fill();
          if (r > 24) {
            // simple crater texture
            const rng = mulberry32(4242);
            for (let i = 0; i < 22; i++) {
              const cx = (rng() * 2 - 1) * 0.8 * r, cy = (rng() * 2 - 1) * 0.8 * r, rr = (0.03 + rng() * 0.11) * r;
              ctx.fillStyle = `rgba(110,122,140,${0.10 + rng() * 0.14})`;
              ctx.beginPath(); ctx.ellipse(cx, cy, rr, rr * 0.8, rng() * 3, 0, TAU); ctx.fill();
              ctx.strokeStyle = 'rgba(255,250,236,.16)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(cx - rr * 0.15, cy - rr * 0.15, rr, 0.2, 1.8); ctx.stroke();
            }
          }
          ctx.restore();
          ctx.strokeStyle = 'rgba(215,225,238,.3)'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
        } else {
          // planet disc with atmospheric detail at high power
          const r = clamp(angR, 6, 240);
          const g = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r * 4.6);
          g.addColorStop(0, rgbCss(b.rgb, 0.42)); g.addColorStop(0.28, rgbCss(b.rgb, 0.18)); g.addColorStop(1, rgbCss(b.rgb, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(p.x, p.y, r * 4.6, 0, TAU); ctx.fill();
          if (b.id === 'saturn') {
            // back half of the ring behind the globe
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-0.38);
            ctx.strokeStyle = 'rgba(228, 208, 166, .62)'; ctx.lineWidth = Math.max(1.6, r * 0.34);
            ctx.beginPath(); ctx.ellipse(0, 0, r * 2.25, r * 0.62, 0, Math.PI, TAU); ctx.stroke();
            ctx.restore();
          }
          const pg = ctx.createRadialGradient(p.x - r * 0.3, p.y - r * 0.3, r * 0.08, p.x, p.y, r * 1.05);
          pg.addColorStop(0, rgbCss(mixRgb(b.rgb, [255, 250, 238], 0.5))); pg.addColorStop(0.62, rgbCss(b.rgb)); pg.addColorStop(1, rgbCss(mixRgb(b.rgb, [22, 18, 20], 0.62)));
          ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.fill();
          if (b.id === 'saturn') {
            // equatorial banding on the globe
            if (r > 10) {
              ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.clip();
              ctx.fillStyle = 'rgba(186, 150, 96, .28)';
              ctx.beginPath(); ctx.ellipse(p.x, p.y + r * 0.16, r * 1.1, r * 0.15, -0.38, 0, TAU); ctx.fill();
              ctx.fillStyle = 'rgba(255, 240, 208, .20)';
              ctx.beginPath(); ctx.ellipse(p.x, p.y - r * 0.24, r * 1.1, r * 0.12, -0.38, 0, TAU); ctx.fill();
              ctx.restore();
            }
            // front half of the ring across the globe + faint outer ring + Cassini division hint
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-0.38);
            ctx.strokeStyle = 'rgba(246, 228, 188, .95)'; ctx.lineWidth = Math.max(2, r * 0.34);
            ctx.beginPath(); ctx.ellipse(0, 0, r * 2.25, r * 0.62, 0, 0, Math.PI); ctx.stroke();
            ctx.strokeStyle = 'rgba(126, 104, 78, .75)'; ctx.lineWidth = Math.max(0.8, r * 0.05);
            ctx.beginPath(); ctx.ellipse(0, 0, r * 2.25, r * 0.62, 0, 0.08, Math.PI - 0.08); ctx.stroke();
            ctx.strokeStyle = 'rgba(236, 216, 178, .42)'; ctx.lineWidth = Math.max(1, r * 0.13);
            ctx.beginPath(); ctx.ellipse(0, 0, r * 2.86, r * 0.8, 0, 0.05, Math.PI - 0.05); ctx.stroke();
            ctx.restore();
          }
          if (b.id === 'jupiter') {
            // Galilean moons in a line across the equatorial plane (deterministic, slowly breathing with ephemeris angle)
            const dyn = (nowMs / 1000) * 0.05 + b.phase;
            const f = r * 2.9;
            const moons = [
              [-f * 1.14, 0.07, 1.05, [255, 240, 205], 0.55],
              [-f * 0.82, -0.05, 0.95, [244, 232, 214], 1.40],
              [f * 0.86, 0.03, 1.10, [255, 238, 205], 2.35],
              [f * 1.42, -0.06, 0.86, [224, 219, 208], 3.10],
            ];
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(-0.13);
            for (const [mx, my, ms, mc, ph] of moons) {
              const px = mx + Math.sin(dyn + ph) * r * 0.05, py = my * r + Math.cos(dyn * 0.7 + ph) * r * 0.06;
              const mr = Math.max(5, r * 0.2);
              const g2 = ctx.createRadialGradient(px, py, 0, px, py, mr);
              g2.addColorStop(0, rgbCss(mc, 0.42)); g2.addColorStop(1, rgbCss(mc, 0));
              ctx.fillStyle = g2; ctx.beginPath(); ctx.arc(px, py, mr, 0, TAU); ctx.fill();
              ctx.fillStyle = rgbCss(mc, 0.96); ctx.beginPath(); ctx.arc(px, py, Math.max(1.1, r * 0.068 * ms), 0, TAU); ctx.fill();
            }
            ctx.restore();
            if (r > 13) {
              ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.clip();
              ctx.translate(p.x, p.y); ctx.rotate(0.1);
              ctx.fillStyle = 'rgba(126,82,58,.36)';
              ctx.fillRect(-r, -r * 0.52, 2 * r, r * 0.2);
              ctx.fillRect(-r, -r * 0.14, 2 * r, r * 0.27);
              ctx.fillRect(-r, r * 0.34, 2 * r, r * 0.19);
              ctx.fillStyle = 'rgba(228,112,86,.68)'; ctx.beginPath(); ctx.ellipse(r * 0.32, r * 0.27, r * 0.2, r * 0.1, 0, 0, TAU); ctx.fill();
              ctx.restore();
            }
          }
          if (b.id === 'mars') {
            if (r > 9) {
              ctx.save(); ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.clip();
              ctx.fillStyle = 'rgba(255,244,230,.62)'; ctx.beginPath(); ctx.ellipse(p.x, p.y - r * 0.86, r * 0.5, r * 0.17, 0, 0, TAU); ctx.fill();
              ctx.fillStyle = 'rgba(88,46,32,.3)'; ctx.beginPath(); ctx.ellipse(p.x - r * 0.2, p.y + r * 0.15, r * 0.34, r * 0.18, 0.4, 0, TAU); ctx.fill();
              ctx.fillStyle = 'rgba(66,36,28,.22)'; ctx.beginPath(); ctx.ellipse(p.x + r * 0.34, p.y + r * 0.3, r * 0.22, r * 0.1, -0.3, 0, TAU); ctx.fill();
              ctx.restore();
            }
          }
          if (b.id === 'mercury' || b.id === 'venus') {
            // crescent / gibbous phase for the inner planets
            const cE = -Math.cos(b.phase * DEG);
            ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(0.25);
            ctx.beginPath(); ctx.arc(0, 0, r, 0, TAU); ctx.clip();
            ctx.fillStyle = 'rgba(8, 10, 18, .94)'; ctx.fillRect(-r, -r, 2 * r, 2 * r);
            const lit = rgbCss(mixRgb(b.rgb, [255, 250, 238], 0.25), 0.96);
            ctx.fillStyle = lit; ctx.fillRect(0, -r, r, 2 * r);
            if (cE >= 0) {
              ctx.fillStyle = 'rgba(8, 10, 18, .94)';
              ctx.beginPath(); ctx.ellipse(0, 0, Math.max(0.001, r * cE), r, 0, 0, TAU); ctx.fill();
            } else {
              ctx.fillStyle = lit;
              ctx.beginPath(); ctx.ellipse(0, 0, Math.max(0.001, r * Math.abs(cE)), r, 0, 0, TAU); ctx.fill();
            }
            ctx.restore();
            ctx.strokeStyle = 'rgba(255,248,228,.30)'; ctx.lineWidth = 0.8; ctx.beginPath(); ctx.arc(p.x, p.y, r, 0, TAU); ctx.stroke();
          }
        }
      }
    }
    // optical vignette inside the glass
    const vg = ctx.createRadialGradient(C, C, RADIUS * 0.52, C, C, RADIUS);
    vg.addColorStop(0, 'rgba(0,0,0,0)');
    vg.addColorStop(0.72, 'rgba(0,0,0,.16)');
    vg.addColorStop(1, 'rgba(0,0,0,.78)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, S, S);
    // faint inner blue-green glass tint at rim
    ctx.strokeStyle = 'rgba(100,150,200,.20)'; ctx.lineWidth = 5;
    ctx.beginPath(); ctx.arc(C, C, RADIUS - 2, 0, TAU); ctx.stroke();
    ctx.restore();
    // update tiny DOM labels when values changed
    const epTargetEl = document.getElementById('epTarget');
    if (epTargetEl) {
      const txt = ep.locked && st.selected ? '锁定 · ' + target.label : (st.hovered && st.hovered.type ? '自由巡天 · ' + target.label : '自由巡天');
      if (epTargetEl.textContent !== txt) epTargetEl.textContent = txt;
    }
  }

  _drawEyepieceStar(ctx, x, y, mag, rgb, nightVis, lim, quality = 1) {
    const S = 640, C = 320, RADIUS = 318;
    if (x < -50 || x > S + 50 || y < -50 || y > S + 50) return;
    const rel = lim - mag; // deeper than limit → negative
    const edgeFade = clamp(rel / 0.8 + 0.6, 0, 1);
    const vis = clamp(nightVis * edgeFade, 0, 1);
    if (vis <= 0.01) return;
    const core = clamp(2.8 + 4.4 * Math.pow(10, -0.18 * (mag + 1.2)), 1.7, 12.5);
    const bright = mag < 3.6;
    if (bright) {
      const gr = (core * 5.2 + 7 + clamp(3 - mag, 0, 4) * 7) * quality;
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      const g = ctx.createRadialGradient(x, y, core * 0.2, x, y, gr);
      g.addColorStop(0, rgbCss(rgb, 0.62 * vis)); g.addColorStop(0.12, rgbCss(rgb, 0.34 * vis));
      g.addColorStop(0.4, rgbCss(rgb, 0.10 * vis)); g.addColorStop(1, rgbCss(rgb, 0));
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, gr, 0, TAU); ctx.fill();
      // Airy rings for bright stars
      if (mag < 2.6) {
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = rgbCss(mixRgb(rgb, [255, 255, 255], 0.5), 0.16 * vis); ctx.lineWidth = 0.8;
        ctx.beginPath(); ctx.arc(x, y, core * 3.1, 0, TAU); ctx.stroke();
        ctx.strokeStyle = rgbCss(rgb, 0.08 * vis); ctx.lineWidth = 0.7;
        ctx.beginPath(); ctx.arc(x, y, core * 5.6, 0, TAU); ctx.stroke();
        // diffraction cross & faint diagonal spikes
        const len = core * (7.5 + Math.max(0, 1.8 - mag) * 6.0) * quality;
        ctx.globalCompositeOperation = 'screen';
        for (let k = 0; k < 4; k++) {
          const ang = k * Math.PI / 2;
          const dx = Math.cos(ang), dy = Math.sin(ang);
          const lg = ctx.createLinearGradient(x - dx * len, y - dy * len, x + dx * len, y + dy * len);
          lg.addColorStop(0, rgbCss(rgb, 0)); lg.addColorStop(0.45, rgbCss(rgb, 0.05 * vis)); lg.addColorStop(0.5, rgbCss(rgb, 0.34 * vis)); lg.addColorStop(0.55, rgbCss(rgb, 0.05 * vis)); lg.addColorStop(1, rgbCss(rgb, 0));
          ctx.strokeStyle = lg; ctx.lineWidth = 1.1;
          ctx.beginPath(); ctx.moveTo(x - dx * len, y - dy * len); ctx.lineTo(x + dx * len, y + dy * len); ctx.stroke();
        }
        for (let k = 0; k < 4; k++) {
          const ang = Math.PI / 4 + k * Math.PI / 2;
          const dx = Math.cos(ang), dy = Math.sin(ang), l2 = len * 0.3;
          const lg = ctx.createLinearGradient(x - dx * l2, y - dy * l2, x + dx * l2, y + dy * l2);
          lg.addColorStop(0, rgbCss(rgb, 0)); lg.addColorStop(0.5, rgbCss(rgb, 0.15 * vis)); lg.addColorStop(1, rgbCss(rgb, 0));
          ctx.strokeStyle = lg; ctx.lineWidth = 0.8;
          ctx.beginPath(); ctx.moveTo(x - dx * l2, y - dy * l2); ctx.lineTo(x + dx * l2, y + dy * l2); ctx.stroke();
        }
      }
      ctx.restore();
    }
    ctx.save();
    ctx.globalAlpha = vis;
    // soft outer halo for medium stars
    if (!bright) {
      const hr = core * 2.5;
      const hg = ctx.createRadialGradient(x, y, core * 0.3, x, y, hr);
      hg.addColorStop(0, rgbCss(rgb, 0.55)); hg.addColorStop(0.5, rgbCss(rgb, 0.12)); hg.addColorStop(1, rgbCss(rgb, 0));
      ctx.fillStyle = hg; ctx.beginPath(); ctx.arc(x, y, hr, 0, TAU); ctx.fill();
    }
    const cg = ctx.createRadialGradient(x - core * 0.2, y - core * 0.2, core * 0.1, x, y, core);
    cg.addColorStop(0, 'rgba(255,255,255,1)');
    cg.addColorStop(0.5, rgbCss(mixRgb(rgb, [255, 255, 255], 0.42)));
    cg.addColorStop(1, rgbCss(rgb, 0.80));
    ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(x, y, core, 0, TAU); ctx.fill();
    ctx.restore();
  }

  _drawEyepieceDouble(ctx, dd, p, eScale, nightVis, lim, C, RADIUS) {
    // Position angle measured from north through east; on screen north is up, east is left.
    // The eyepiece is a visual instrument: boost close-pair separation slightly (×2.4) so that
    // 4–35″ doubles resolve cleanly at 60×–120× on compact screens.
    const sepPx = (dd.sep / 206264.806) * eScale * 3.0;
    const pa = dd.pa * DEG;
    // convert from star's tangent plane: small angle approx offset in screen pixels
    const dx = -Math.sin(pa) * sepPx, dy = -Math.cos(pa) * sepPx;
    const frac = 1 / (1 + Math.pow(10, -0.4 * dd.dmag));
    const magA = dd.star.mag, magB = dd.star.mag - 2.5 * Math.log10((1 - frac) / Math.max(0.02, frac));
    // If sep too tiny, draw a slightly elongated blended star
    if (sepPx < 1.2) {
      ctx.save(); ctx.translate(p.x + dx * 0.35, p.y + dy * 0.35); ctx.rotate(Math.atan2(dy, dx));
      ctx.scale(1 + sepPx * 0.22, 1);
      this._drawEyepieceStar(ctx, 0, 0, magA - 0.15, dd.rgb1, nightVis, lim, 1);
      ctx.restore();
      return;
    }
    this._drawEyepieceStar(ctx, p.x, p.y, magA, dd.rgb1, nightVis, lim, 1);
    this._drawEyepieceStar(ctx, p.x + dx, p.y + dy, Math.min(lim + 0.6, magB), dd.rgb2, nightVis, lim, 0.8);
  }

  _drawEyepieceFaint(ctx, cen, projEq, tfovDeg, eScale, lim, nightVis, bort, C, RADIUS) {
    if (lim < 4.5) return;
    // Determine dominant cube face of the target direction.
    const ax = Math.abs(cen[0]), ay = Math.abs(cen[1]), az = Math.abs(cen[2]);
    let face, u0, v0;
    if (ax >= ay && ax >= az) { face = cen[0] > 0 ? 0 : 1; u0 = cen[1] / Math.abs(cen[0]); v0 = cen[2] / Math.abs(cen[0]); }
    else if (ay >= ax && ay >= az) { face = cen[1] > 0 ? 2 : 3; u0 = cen[0] / Math.abs(cen[1]); v0 = cen[2] / Math.abs(cen[1]); }
    else { face = cen[2] > 0 ? 4 : 5; u0 = cen[0] / Math.abs(cen[2]); v0 = cen[1] / Math.abs(cen[2]); }
    const dirFor = (u, v) => {
      switch (face) {
        case 0: return [1, u, v]; case 1: return [-1, u, v];
        case 2: return [u, 1, v]; case 3: return [u, -1, v];
        case 4: return [u, v, 1]; default: return [u, v, -1];
      }
    };
    const norm = v => { const l = Math.hypot(v[0], v[1], v[2]); return [v[0] / l, v[1] / l, v[2] / l]; };
    const tanR = Math.tan(tfovDeg * DEG * 0.5) * 1.28;
    const cell = tanR / 2.45;
    const imin = Math.floor((u0 - tanR) / cell), imax = Math.ceil((u0 + tanR) / cell);
    const jmin = Math.floor((v0 - tanR) / cell), jmax = Math.ceil((v0 + tanR) / cell);
    ctx.save();
    for (let i = imin; i <= imax; i++) {
      for (let j = jmin; j <= jmax; j++) {
        const h = hash32(face * 7919 + 13, i, j, 90210);
        const rng = mulberry32(h);
        // density boost along galactic plane
        const cu = (i + 0.5) * cell, cv = (j + 0.5) * cell;
        const cdir = norm(dirFor(cu, cv));
        const gal = eqVecToGal(cdir);
        const plane = Math.exp(-Math.pow(gal.b / 9, 2));
        const count = 1 + (rng() < 0.34 + plane * 0.42 ? 1 : 0) + (rng() < plane * 0.42 ? 1 : 0);
        for (let k = 0; k < count; k++) {
          const u = (i + rng()) * cell, v = (j + rng()) * cell;
          const dir = norm(dirFor(u, v));
          const hv = this._eqToHoriz(dir);
          if (hv[2] < 0.003) continue;
          const mag = 6.45 + Math.pow(rng(), 0.62) * (lim - 5.9) + plane * (rng() - 0.5) * 0.45;
          if (mag > lim) continue;
          const p = projEq(dir);
          if (!p) continue;
          if (Math.hypot(p.x - C, p.y - C) > RADIUS + 8) continue;
          const bv = clamp(0.55 + gauss(rng) * 0.42, -0.3, 1.9);
          const rgb = bvToRgb(bv);
          this._drawEyepieceStar(ctx, p.x, p.y, mag, rgb, nightVis, lim, 1);
        }
      }
    }
    ctx.restore();
  }

  _drawEyepieceDSO(ctx, d, x, y, eScale, S, C, RADIUS, bort, scene) {
    const P = this._dsoParticles(d);
    const radMajor = (d.major / 120) * eScale * DEG * 60; // major/2 arcmin → px
    const r = Math.max(8, (d.major / 120) * eScale * DEG);
    ctx.save();
    // circular eyepiece clip already active from caller
    const alphaBase = clamp(1.08 - Math.max(0, bort.level - 5) * 0.075, 0.34, 1);
    const look = d.style;
    const kind = d.kind;
    // helper gradients
    const blob = (cx, cy, rx, ry, stops, rot = 0) => {
      ctx.save(); ctx.translate(cx, cy); ctx.rotate(rot); ctx.scale(1, ry / rx);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
      for (const [t, col] of stops) g.addColorStop(t, col);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill();
      ctx.restore();
    };
    const dot = (px, py, rr, col, a = 1) => { ctx.globalAlpha = a; ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px, py, rr, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; };

    if (kind === 'galaxy') {
      let rx = r, ry = r * (d.minor / d.major);
      if (look === 'sombrero') { rx = r * 1.25; ry = r * 0.42; }
      if (look === 'cigar') { rx = r * 1.15; ry = r * 0.34; }
      if (look === 'andromeda') { rx = r * 1.15; ry = r * 0.47; }
      if (look === 'm87') { rx = r; ry = r * 0.8; }
      const pa = d.pa * DEG;
      ctx.save(); ctx.translate(x, y); ctx.rotate(-pa + Math.PI / 2); // major axis roughly oriented
      // outer halo
      ctx.save(); ctx.scale(1, ry / rx);
      const outer = ctx.createRadialGradient(0, 0, rx * 0.05, 0, 0, rx * 1.03);
      if (look === 'cigar') {
        outer.addColorStop(0, `rgba(255,224,190,${0.85 * alphaBase})`); outer.addColorStop(0.28, `rgba(230,176,140,${0.6 * alphaBase})`); outer.addColorStop(0.7, `rgba(172,124,110,${0.24 * alphaBase})`); outer.addColorStop(1, 'rgba(120,90,100,0)');
      } else {
        outer.addColorStop(0, `rgba(255,241,214,${0.96 * alphaBase})`); outer.addColorStop(0.11, `rgba(248,227,193,${0.82 * alphaBase})`); outer.addColorStop(0.34, `rgba(190,200,224,${0.34 * alphaBase})`); outer.addColorStop(0.72, `rgba(110,140,198,${0.12 * alphaBase})`); outer.addColorStop(1, 'rgba(70,100,170,0)');
      }
      ctx.fillStyle = outer; ctx.beginPath(); ctx.arc(0, 0, rx * 1.03, 0, TAU); ctx.fill();
      // spiral arm puffs for face-on systems
      if (['whirlpool', 'triangulum', 'pinwheel', 'bode', 'sunflower', 'm106', 'generic', 'blackeye'].includes(look)) {
        ctx.globalCompositeOperation = 'screen';
        const armAlpha = look === 'triangulum' || look === 'pinwheel' ? 0.55 : 0.85;
        for (let a = 0; a < P.arms.length; a++) {
          for (const q of P.arms[a]) {
            const ax = q.x * rx, ay = q.y * ry;
            const gr = q.s * rx * 2.2;
            const g = ctx.createRadialGradient(ax, ay, 0, ax, ay, gr);
            const col = q.k % 2 ? [172, 196, 244] : [246, 226, 200];
            g.addColorStop(0, rgbCss(col, q.a * armAlpha * alphaBase)); g.addColorStop(0.5, rgbCss(col, q.a * 0.32 * armAlpha * alphaBase)); g.addColorStop(1, rgbCss(col, 0));
            ctx.fillStyle = g; ctx.beginPath(); ctx.arc(ax, ay, gr, 0, TAU); ctx.fill();
            if (q.k > 0.62) { // bright star-forming knots
              ctx.fillStyle = `rgba(255,238,214,${0.6 * alphaBase})`;
              ctx.beginPath(); ctx.arc(ax, ay, Math.max(0.8, gr * 0.13), 0, TAU); ctx.fill();
            }
          }
        }
        // spiral dust lanes
        ctx.globalCompositeOperation = 'source-over';
        for (const q of P.dustArc) {
          const dx = q.x * rx, dy = q.y * ry, gr = q.s * rx * 2;
          const g = ctx.createRadialGradient(dx, dy, 0, dx, dy, gr);
          g.addColorStop(0, `rgba(6,8,14,${q.a * alphaBase})`); g.addColorStop(1, 'rgba(6,8,14,0)');
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(dx, dy, gr, 0, TAU); ctx.fill();
        }
        ctx.globalCompositeOperation = 'source-over';
      }
      if (look === 'whirlpool') {
        // companion NGC 5195
        blob(rx * 0.62, -ry * 0.72, rx * 0.32, rx * 0.25, [[0, `rgba(255,235,203,${0.88 * alphaBase})`], [0.35, `rgba(231,196,164,${0.5 * alphaBase})`], [1, 'rgba(180,140,130,0)']]);
      }
      if (look === 'andromeda') {
        // dark dust ring / lane
        ctx.globalCompositeOperation = 'source-over';
        ctx.strokeStyle = `rgba(5,8,15,${0.6 * alphaBase})`; ctx.lineWidth = Math.max(2, rx * 0.045);
        ctx.beginPath(); ctx.ellipse(rx * 0.18, 0, rx * 0.66, ry * 0.58, 0.25, 0.2, 2.9); ctx.stroke();
        ctx.strokeStyle = `rgba(6,9,16,${0.4 * alphaBase})`; ctx.lineWidth = Math.max(1.5, rx * 0.025);
        ctx.beginPath(); ctx.ellipse(rx * 0.1, 0, rx * 0.38, ry * 0.34, 0.25, 3.3, 5.7); ctx.stroke();
        // M32 and M110 companions
        blob(rx * 0.58, -ry * 0.88, rx * 0.12, rx * 0.1, [[0, `rgba(255,244,220,${0.95 * alphaBase})`], [0.4, `rgba(230,210,186,${0.5 * alphaBase})`], [1, 'rgba(160,150,160,0)']]);
        blob(-rx * 0.48, ry * 0.72, rx * 0.16, rx * 0.075, [[0, `rgba(230,226,220,${0.5 * alphaBase})`], [1, 'rgba(160,160,180,0)']]);
        ctx.globalCompositeOperation = 'screen';
      }
      if (look === 'sombrero') {
        ctx.globalCompositeOperation = 'source-over';
        // bright bulge
        blob(0, 0, rx * 0.42, ry * 0.92, [[0, `rgba(255,246,225,${0.96 * alphaBase})`], [0.45, `rgba(248,224,186,${0.66 * alphaBase})`], [1, 'rgba(210,180,150,0)']]);
        // edge-on disc
        ctx.save(); ctx.scale(1, ry / rx);
        const disc = ctx.createRadialGradient(0, 0, rx * 0.2, 0, 0, rx);
        disc.addColorStop(0, `rgba(255,242,214,${0.5 * alphaBase})`); disc.addColorStop(0.6, `rgba(205,200,196,${0.30 * alphaBase})`); disc.addColorStop(1, 'rgba(100,120,160,0)');
        ctx.fillStyle = disc; ctx.beginPath(); ctx.arc(0, 0, rx, 0, TAU); ctx.fill(); ctx.restore();
        // dust lane
        const lane = ctx.createLinearGradient(-rx, 0, rx, 0);
        lane.addColorStop(0, 'rgba(4,6,11,0)'); lane.addColorStop(0.25, `rgba(4,6,11,${0.78 * alphaBase})`); lane.addColorStop(0.75, `rgba(4,6,11,${0.78 * alphaBase})`); lane.addColorStop(1, 'rgba(4,6,11,0)');
        ctx.strokeStyle = lane; ctx.lineWidth = Math.max(2, ry * 0.18);
        ctx.beginPath(); ctx.moveTo(-rx * 0.94, ry * 0.04); ctx.quadraticCurveTo(0, ry * 0.2, rx * 0.94, ry * 0.04); ctx.stroke();
        ctx.globalCompositeOperation = 'screen';
      }
      if (look === 'cigar') {
        ctx.globalCompositeOperation = 'screen';
        // red starburst knots along disc
        for (const q of P.sparks) {
          const ax = q.x * rx * 1.05, ay = q.y * ry * 0.5;
          blob(ax, ay, rx * 0.14 * (0.4 + q.a), rx * 0.08 * (0.5 + q.a), [[0, `rgba(255,172,132,${0.36 * alphaBase})`], [0.5, `rgba(238,100,74,${0.16 * alphaBase})`], [1, 'rgba(180,60,50,0)']]);
        }
        // polar outflow
        ctx.strokeStyle = `rgba(255,150,108,${0.22 * alphaBase})`; ctx.lineWidth = Math.max(2, rx * 0.04);
        ctx.beginPath(); ctx.moveTo(-rx * 0.25, -ry * 1.2); ctx.lineTo(rx * 0.2, -ry * 2.2); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(rx * 0.25, ry * 1.2); ctx.lineTo(-rx * 0.2, ry * 2.2); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
      if (look === 'blackeye') {
        ctx.globalCompositeOperation = 'source-over';
        ctx.fillStyle = `rgba(4,7,13,${0.76 * alphaBase})`;
        ctx.beginPath(); ctx.ellipse(rx * 0.22, 0, rx * 0.34, ry * 0.72, 0.3, 0, TAU); ctx.fill();
        ctx.globalCompositeOperation = 'screen';
      }
      if (look === 'm87') {
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = `rgba(156,204,255,${0.46 * alphaBase})`; ctx.lineWidth = Math.max(1.3, rx * 0.035);
        ctx.beginPath(); ctx.moveTo(rx * 0.08, 0); ctx.lineTo(rx * 1.45, -ry * 0.38); ctx.stroke();
        ctx.globalCompositeOperation = 'source-over';
      }
      // bright nucleus
      ctx.globalCompositeOperation = 'screen';
      blob(0, 0, rx * (look === 'sombrero' ? 0.34 : 0.23), ry * (look === 'sombrero' ? 0.52 : 0.28), [[0, `rgba(255,252,238,${0.98 * alphaBase})`], [0.25, `rgba(255,234,197,${0.74 * alphaBase})`], [0.65, `rgba(230,198,160,${0.18 * alphaBase})`], [1, 'rgba(200,170,150,0)']]);
      ctx.restore();
    } else if (kind === 'globular') {
      // dense ball of stars + core glow
      ctx.save(); ctx.translate(x, y);
      const rr = Math.max(8, r);
      const gg = ctx.createRadialGradient(0, 0, 0, 0, 0, rr * 1.2);
      gg.addColorStop(0, `rgba(255,240,208,${0.7 * alphaBase})`); gg.addColorStop(0.2, `rgba(250,224,184,${0.36 * alphaBase})`); gg.addColorStop(0.55, `rgba(210,206,198,${0.12 * alphaBase})`); gg.addColorStop(1, 'rgba(170,180,200,0)');
      ctx.fillStyle = gg; ctx.beginPath(); ctx.arc(0, 0, rr * 1.2, 0, TAU); ctx.fill();
      ctx.globalCompositeOperation = 'screen';
      const hiDetail = d.style !== 'globular_loose';
      for (let i = 0; i < P.cluster.length; i++) {
        const q = P.cluster[i];
        const rad = q.r * rr * (d.style === 'globular_core' ? 0.82 : 1.08);
        const px = rad * Math.cos(q.th), py = rad * Math.sin(q.th);
        const sz = q.s * clamp(rr / 40, 0.55, 1.7) * (hiDetail ? 1 : 0.85);
        const col = q.c < 0.16 ? [255, 212, 164] : q.c < 0.5 ? [255, 242, 215] : [220, 232, 255];
        ctx.fillStyle = rgbCss(col, clamp((0.45 + q.b * 0.5) * alphaBase, 0, 1));
        ctx.beginPath(); ctx.arc(px, py, Math.max(0.55, sz), 0, TAU); ctx.fill();
      }
      // extra bright giants
      ctx.globalCompositeOperation = 'source-over';
      for (let i = 0; i < 16; i++) {
        const q = P.cluster[(i * 37 + 5) % P.cluster.length];
        const rad = q.r * rr * 0.82, px = rad * Math.cos(q.th), py = rad * Math.sin(q.th);
        dot(px, py, Math.max(1.2, rr / 32), '#fff7e8', 0.86 * alphaBase);
      }
      ctx.restore();
    } else if (kind === 'open') {
      ctx.save(); ctx.translate(x, y);
      const rr = Math.max(9, r);
      // reflection nebulosity for Pleiades (and faint for others)
      if (look === 'pleiades') {
        blob(0, 0, rr * 1.08, rr * 0.95, [[0, `rgba(86,130,228,${0.32 * alphaBase})`], [0.32, `rgba(92,136,232,${0.22 * alphaBase})`], [0.68, `rgba(98,132,228,${0.085 * alphaBase})`], [1, 'rgba(80,110,200,0)']]);
        blob(-rr * 0.24, rr * 0.08, rr * 0.36, rr * 0.32, [[0, `rgba(126,164,246,${0.34 * alphaBase})`], [1, 'rgba(90,130,230,0)']]);
        blob(rr * 0.25, -rr * 0.14, rr * 0.3, rr * 0.27, [[0, `rgba(136,174,250,${0.28 * alphaBase})`], [1, 'rgba(90,130,230,0)']]);
      }
      ctx.globalCompositeOperation = 'screen';
      const n = P.cluster.length;
      for (let i = 0; i < n; i++) {
        const q = P.cluster[i];
        const rad = q.r * rr * (look === 'pleiades' ? 1.0 : 1.06);
        const px = rad * Math.cos(q.th), py = rad * Math.sin(q.th) * (look === 'butterfly' ? 0.62 : 0.92);
        // butterfly lobes: stretch stars toward two wings
        let x2 = px, y2 = py;
        if (look === 'butterfly') { const s = Math.sign(px || 1); x2 = s * Math.pow(Math.abs(px) / rr, 0.72) * rr * 1.08; y2 = py * (0.6 + 0.3 * Math.abs(px) / rr); }
        if (look === 'wildduck') { y2 = py * 0.7 - Math.abs(x2) * 0.14; }
        const bright = look === 'pleiades' ? (q.b > 0.52) : (q.b > 0.74);
        const sz = (bright ? 1.9 + q.b * 1.6 : 1.0 + q.b * 1.1) * clamp(rr / 46, 0.6, 1.55);
        const col = look === 'pleiades' ? (q.c < 0.25 ? [255, 240, 220] : [178, 206, 255]) : (q.c < 0.24 ? [255, 220, 177] : q.c < 0.78 ? [220, 232, 255] : [255, 246, 232]);
        if (bright) {
          const g = ctx.createRadialGradient(x2, y2, 0, x2, y2, sz * 4.5);
          g.addColorStop(0, rgbCss(col, 0.62 * alphaBase)); g.addColorStop(0.35, rgbCss(col, 0.16 * alphaBase)); g.addColorStop(1, rgbCss(col, 0));
          ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x2, y2, sz * 4.5, 0, TAU); ctx.fill();
        }
        ctx.fillStyle = rgbCss(col, 0.92 * alphaBase);
        ctx.beginPath(); ctx.arc(x2, y2, sz, 0, TAU); ctx.fill();
      }
      // bright embedded stars for specific clusters
      if (['pleiades', 'beehive', 'butterfly', 'ptolemy', 'wildduck', 'm35', 'm36', 'm37', 'm38'].includes(look)) {
        const extra = look === 'pleiades' ? 9 : 6;
        const rng = mulberry32(hash32(777, d.id.charCodeAt(1) || 3));
        for (let i = 0; i < extra; i++) {
          const ang = rng() * TAU, rad = (0.22 + rng() * 0.66) * rr;
          const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad * 0.74;
          const mags = 4.3 + rng() * 2.8;
          this._drawEyepieceStar(ctx, x + px, y + py, mags, look === 'pleiades' ? [174, 204, 255] : [226, 235, 255], 1, 10.2, 1);
        }
      }
      ctx.restore();
    } else if (kind === 'planetary') {
      ctx.save(); ctx.translate(x, y);
      const rr = Math.max(10, r);
      if (look === 'ring') {
        // outer reddish rim, teal ring, dark centre with white dwarf
        blob(0, 0, rr * 1.15, rr * 1.1, [[0, `rgba(28,96,116,${0.95 * alphaBase})`], [0.42, `rgba(92,190,196,${0.82 * alphaBase})`], [0.72, `rgba(44,148,158,${0.6 * alphaBase})`], [0.86, `rgba(226,120,102,${0.24 * alphaBase})`], [1, 'rgba(180,90,90,0)']]);
        ctx.globalCompositeOperation = 'source-over';
        blob(0, 0, rr * 0.52, rr * 0.5, [[0, 'rgba(3,6,12,.95)'], [0.62, 'rgba(4,8,15,.86)'], [1, 'rgba(4,10,18,0)']]);
        ctx.globalCompositeOperation = 'screen';
        ctx.strokeStyle = `rgba(156,236,230,${0.4 * alphaBase})`; ctx.lineWidth = Math.max(1, rr * 0.06);
        ctx.beginPath(); ctx.ellipse(0, 0, rr * 0.88, rr * 0.84, 0, 0, TAU); ctx.stroke();
        dot(0, 0, Math.max(1.3, rr * 0.075), '#e9f7ff', 0.95);
      } else if (look === 'dumbbell') {
        blob(-rr * 0.36, 0, rr * 0.72, rr * 0.64, [[0, `rgba(224,110,112,${0.78 * alphaBase})`], [0.4, `rgba(136,200,190,${0.62 * alphaBase})`], [0.8, `rgba(80,140,146,${0.26 * alphaBase})`], [1, 'rgba(40,80,100,0)']]);
        blob(rr * 0.36, 0, rr * 0.72, rr * 0.64, [[0, `rgba(232,124,116,${0.78 * alphaBase})`], [0.4, `rgba(130,202,192,${0.60 * alphaBase})`], [0.8, `rgba(80,140,146,${0.25 * alphaBase})`], [1, 'rgba(40,80,100,0)']]);
        ctx.globalCompositeOperation = 'screen';
        blob(0, 0, rr * 0.2, rr * 0.38, [[0, `rgba(196,236,224,${0.68 * alphaBase})`], [1, 'rgba(80,140,146,0)']]);
        dot(0, 0, Math.max(1.2, rr * 0.06), '#e8f4ff', 0.9);
      } else {
        // owl: teal disc with two darker eye hollows
        blob(0, 0, rr * 1.08, rr * 1.02, [[0, `rgba(108,180,188,${0.68 * alphaBase})`], [0.55, `rgba(70,150,160,${0.62 * alphaBase})`], [0.85, `rgba(50,118,128,${0.28 * alphaBase})`], [1, 'rgba(30,80,100,0)']]);
        ctx.globalCompositeOperation = 'source-over';
        blob(-rr * 0.34, -rr * 0.05, rr * 0.34, rr * 0.42, [[0, 'rgba(2,5,10,.95)'], [0.7, 'rgba(2,5,10,.8)'], [1, 'rgba(2,5,10,0)']]);
        blob(rr * 0.34, -rr * 0.05, rr * 0.34, rr * 0.42, [[0, 'rgba(2,5,10,.95)'], [0.7, 'rgba(2,5,10,.8)'], [1, 'rgba(2,5,10,0)']]);
        ctx.globalCompositeOperation = 'screen';
        dot(0, 0, Math.max(1.2, rr * 0.06), '#e9f4ff', 0.85);
      }
      ctx.restore();
    } else if (kind === 'globular') {
      // handled above
    } else {
      // emission / SNR / reflection nebulae
      ctx.save(); ctx.translate(x, y);
      const rr = Math.max(10, r);
      const pa = d.pa * DEG;
      let stretchX = 1, stretchY = 1;
      if (look === 'orion') { stretchX = 1.22; stretchY = 0.86; }
      if (look === 'lagoon') { stretchX = 1.15; stretchY = 0.82; }
      if (look === 'omega') { stretchX = 1.2; stretchY = 0.8; }
      ctx.rotate(pa * 0.5);
      ctx.scale(stretchX, stretchY);
      const coreCol = {
        orion: [[210, 148, 190], [236, 134, 152], [102, 192, 190]], lagoon: [[230, 130, 184], [176, 142, 214], [82, 188, 190]],
        trifid: [[224, 128, 172], [120, 160, 236], [194, 120, 196]], omega: [[234, 162, 112], [144, 206, 150], [242, 204, 130]],
        eagle: [[234, 164, 112], [152, 200, 140], [116, 168, 200]], crab: [[242, 164, 102], [220, 108, 86], [120, 172, 206]],
        m78: [[100, 148, 238], [142, 180, 252], [86, 122, 214]], default: [[224, 128, 164], [124, 180, 214], [230, 176, 128]],
      }[look] || [[224, 128, 164], [124, 180, 214], [230, 176, 128]];
      // broad base glow
      blob(0, 0, rr * 1.1, rr * 0.9, [[0, rgbCss(coreCol[1], 0.5 * alphaBase)], [0.4, rgbCss(coreCol[0], 0.30 * alphaBase)], [0.75, rgbCss(coreCol[2], 0.10 * alphaBase)], [1, 'rgba(60,80,150,0)']]);
      ctx.globalCompositeOperation = 'screen';
      for (const q of P.puffs) {
        const cx = q.x * rr * 0.82, cy = q.y * rr * 0.72;
        const pr = q.r * rr * 1.2;
        const col = coreCol[(q.k * 3) | 0];
        const g = ctx.createRadialGradient(cx, cy, 0, cx, cy, pr);
        g.addColorStop(0, rgbCss(col, q.a * 1.25 * alphaBase)); g.addColorStop(0.45, rgbCss(col, q.a * 0.5 * alphaBase)); g.addColorStop(1, rgbCss(col, 0));
        ctx.fillStyle = g; ctx.beginPath(); ctx.arc(cx, cy, pr, 0, TAU); ctx.fill();
      }
      ctx.globalCompositeOperation = 'source-over';
      // object-specific structure
      if (look === 'orion') {
        // bright trapezium core + dark bay "fish mouth"
        blob(-rr * 0.06, rr * 0.02, rr * 0.48, rr * 0.34, [[0, `rgba(255,224,226,${0.64 * alphaBase})`], [0.4, `rgba(224,160,206,${0.36 * alphaBase})`], [1, 'rgba(130,120,200,0)']]);
        // dark bay
        ctx.globalCompositeOperation = 'source-over';
        blob(rr * 0.1, -rr * 0.04, rr * 0.22, rr * 0.68, [[0, `rgba(5,8,16,${0.6 * alphaBase})`], [0.6, `rgba(5,8,16,${0.3 * alphaBase})`], [1, 'rgba(5,8,16,0)']], 0.5);
        // wings
        ctx.globalCompositeOperation = 'screen';
        blob(-rr * 0.52, -rr * 0.08, rr * 0.48, rr * 0.34, [[0, `rgba(230,152,206,${0.38 * alphaBase})`], [1, 'rgba(120,160,230,0)']], -0.35);
        blob(rr * 0.55, rr * 0.18, rr * 0.42, rr * 0.32, [[0, `rgba(92,190,204,${0.36 * alphaBase})`], [1, 'rgba(80,140,230,0)']], 0.2);
        // trapezium stars
        const trap = [[0.02, -0.02], [-0.12, 0.03], [0.06, 0.11], [-0.07, -0.15]];
        for (const [tx, ty] of trap) this._drawEyepieceStar(ctx, x + tx * rr, y + ty * rr, 5.1, [186, 208, 255], 1, 10.2, 1);
      } else if (look === 'lagoon') {
        blob(0, 0, rr * 0.44, rr * 0.24, [[0, `rgba(255,220,242,${0.58 * alphaBase})`], [0.6, `rgba(235,142,206,${0.26 * alphaBase})`], [1, 'rgba(160,130,220,0)']]);
        // lagoon dark lane
        ctx.globalCompositeOperation = 'source-over';
        blob(-rr * 0.18, rr * 0.06, rr * 0.14, rr * 0.62, [[0, `rgba(4,7,15,${0.72 * alphaBase})`], [1, 'rgba(4,7,15,0)']], 0.22);
        blob(rr * 0.72, -rr * 0.26, rr * 0.24, rr * 0.2, [[0, `rgba(96,170,236,${0.26 * alphaBase})`], [1, 'rgba(80,120,220,0)']]);
        ctx.globalCompositeOperation = 'screen';
        const cl = [[-0.12, 0.16, 6.2], [0.04, -0.12, 6.6], [0.2, 0.1, 6.9], [-0.26, -0.1, 7.2]];
        for (const [tx, ty, mm] of cl) this._drawEyepieceStar(ctx, x + tx * rr, y + ty * rr, mm, [196, 214, 255], 1, 10.2, 1);
      } else if (look === 'omega') {
        // swooping bar / checkmark
        ctx.globalCompositeOperation = 'screen';
        ctx.save(); ctx.strokeStyle = `rgba(255,226,178,${0.5 * alphaBase})`; ctx.lineWidth = Math.max(2.5, rr * 0.18); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(-rr * 0.72, rr * 0.22); ctx.quadraticCurveTo(-rr * 0.05, -rr * 0.18, rr * 0.58, -rr * 0.42); ctx.stroke();
        ctx.strokeStyle = `rgba(188,226,178,${0.34 * alphaBase})`; ctx.lineWidth = Math.max(1.5, rr * 0.08);
        ctx.beginPath(); ctx.moveTo(-rr * 0.55, -rr * 0.42); ctx.quadraticCurveTo(-rr * 0.34, 0.1 * rr, -rr * 0.5, rr * 0.56); ctx.stroke();
        ctx.restore();
        this._drawEyepieceStar(ctx, x - rr * 0.3, y + rr * 0.02, 6.4, [198, 216, 255], 1, 10.2, 1);
      } else if (look === 'trifid') {
        ctx.globalCompositeOperation = 'source-over';
        // three dark lanes
        for (const ang of [0.2, 1.25, 2.35]) {
          ctx.save(); ctx.rotate(ang);
          const g = ctx.createLinearGradient(-rr * 0.8, 0, rr * 0.8, 0);
          g.addColorStop(0, 'rgba(4,7,14,0)'); g.addColorStop(0.45, `rgba(4,7,14,${0.58 * alphaBase})`); g.addColorStop(0.55, `rgba(4,7,14,${0.58 * alphaBase})`); g.addColorStop(1, 'rgba(4,7,14,0)');
          ctx.strokeStyle = g; ctx.lineWidth = Math.max(2, rr * 0.1);
          ctx.beginPath(); ctx.moveTo(-rr * 0.76, 0); ctx.lineTo(rr * 0.76, 0); ctx.stroke(); ctx.restore();
        }
        ctx.globalCompositeOperation = 'screen';
        this._drawEyepieceStar(ctx, x + rr * 0.8, y - rr * 0.25, 7.0, [190, 212, 255], 0.8, 10.2, 0.8);
      } else if (look === 'eagle') {
        // pillar silhouettes inside luminous cavity
        ctx.globalCompositeOperation = 'source-over';
        for (const [px, ph, pw] of [[-0.18, 0.7, 0.12], [0.08, 0.52, 0.09], [0.28, 0.36, 0.075]]) {
          blob(px * rr, rr * 0.12, rr * pw, rr * ph * 0.62, [[0, `rgba(7,9,15,${0.78 * alphaBase})`], [0.55, `rgba(9,11,18,${0.6 * alphaBase})`], [1, 'rgba(9,11,18,0)']]);
        }
        ctx.globalCompositeOperation = 'screen';
        for (const [px, py, mm] of [[-0.3, -0.22, 6.8], [0.02, -0.32, 6.4], [0.26, -0.12, 7.2], [0.48, 0.16, 7.6]]) this._drawEyepieceStar(ctx, x + px * rr, y + py * rr, mm, [196, 216, 255], 1, 10.2, 1);
      } else if (look === 'crab') {
        // tangled filaments
        ctx.globalCompositeOperation = 'screen';
        const rng = mulberry32(8881);
        for (let i = 0; i < 16; i++) {
          const a0 = rng() * TAU, rad = rr * (0.25 + rng() * 0.62);
          ctx.save(); ctx.rotate(a0);
          ctx.strokeStyle = `rgba(246,172,108,${(0.25 + rng() * 0.28) * alphaBase})`; ctx.lineWidth = Math.max(0.8, rr * (0.025 + rng() * 0.04));
          ctx.beginPath(); ctx.ellipse(0, 0, rad, rad * (0.5 + rng() * 0.4), rng() * 0.8, 0, 0.6 + rng() * 2.4); ctx.stroke();
          ctx.restore();
        }
        ctx.globalCompositeOperation = 'source-over';
        blob(0, 0, rr * 0.3, rr * 0.24, [[0, `rgba(255,228,186,${0.55 * alphaBase})`], [1, 'rgba(240,160,100,0)']]);
        ctx.globalCompositeOperation = 'screen';
        dot(0, 0, Math.max(1.3, rr * 0.055), '#eaf2ff', 0.95);
      } else if (look === 'm78') {
        // two blue reflection lobes
        blob(-rr * 0.36, 0, rr * 0.52, rr * 0.48, [[0, `rgba(164,200,255,${0.55 * alphaBase})`], [0.5, `rgba(100,148,240,${0.3 * alphaBase})`], [1, 'rgba(70,110,210,0)']]);
        blob(rr * 0.36, -rr * 0.1, rr * 0.5, rr * 0.45, [[0, `rgba(154,192,255,${0.52 * alphaBase})`], [0.5, `rgba(94,142,238,${0.28 * alphaBase})`], [1, 'rgba(70,110,210,0)']]);
        ctx.globalCompositeOperation = 'source-over';
        blob(0, -rr * 0.02, rr * 0.12, rr * 0.5, [[0, `rgba(5,7,13,${0.52 * alphaBase})`], [1, 'rgba(5,7,13,0)']]);
        ctx.globalCompositeOperation = 'screen';
        for (const [px, py, mm] of [[-0.38, 0.02, 7.1], [0.36, -0.12, 7.2], [0.12, 0.26, 7.8]]) this._drawEyepieceStar(ctx, x + px * rr, y + py * rr, mm, [196, 216, 255], 1, 10.2, 1);
      }
      ctx.restore();
    }
    ctx.restore();
  }
}

function distToSegment(px, py, x1, y1, x2, y2) {
  const dx = x2 - x1, dy = y2 - y1;
  const l2 = dx * dx + dy * dy;
  if (l2 < 1e-9) return Math.hypot(px - x1, py - y1);
  let t = ((px - x1) * dx + (py - y1) * dy) / l2;
  t = clamp(t, 0, 1);
  return Math.hypot(px - (x1 + t * dx), py - (y1 + t * dy));
}
