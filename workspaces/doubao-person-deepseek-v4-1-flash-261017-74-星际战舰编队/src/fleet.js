// 舰队编成、航行运动、护盾展开与绘制
import {
  v3, m4Mul, m4Ship, m4Translate, m4Scale, m4RotY, m4RotZ, m4XformPoint, m4XformDir,
  m4Identity, m4AxisAngle, clamp, smoothstep, sat, lerp, hash1, DEG,
} from './math.js';
import { accelLevel, spreadLevel, AIM_TARGETS } from './timeline.js';
import { C } from './palette.js';

// 编队：旗舰居中，近卫环绕两翼/后方，前卫在前方与外层，远景舰列延续到背景
// base 为 [x,y,z]（+X 为航向），yaw 为小幅航向偏角
const RAW_FORMATION = [
  { type: 'flagship', base: [0, 0, 0], yaw: 0 },
  // 近卫（右舷 +Z）
  { type: 'escort', base: [690, 30, 400], yaw: 0.05 },
  { type: 'escort', base: [370, -35, 410], yaw: -0.04 },
  { type: 'escort', base: [-90, 55, 360], yaw: 0.02 },
  { type: 'escort', base: [-120, -25, 300], yaw: -0.03 },
  { type: 'escort', base: [-330, 35, 295], yaw: 0.04 },
  { type: 'escort', base: [-480, -45, 230], yaw: -0.03 },
  // 近卫（左舷 -Z）
  { type: 'escort', base: [650, 30, -290], yaw: -0.04 },
  { type: 'escort', base: [380, -40, -310], yaw: 0.03 },
  { type: 'escort', base: [150, 30, -315], yaw: -0.02 },
  { type: 'escort', base: [-80, -25, -310], yaw: 0.04 },
  { type: 'escort', base: [-300, 35, -295], yaw: -0.03 },
  { type: 'escort', base: [-480, -20, -215], yaw: 0.02 },
  // 后方近卫
  { type: 'escort', base: [-630, 30, 95], yaw: 0.05 },
  { type: 'escort', base: [-612, -40, -112], yaw: -0.05 },
  // 前卫（前方与外层，高低错层）
  { type: 'vanguard', base: [790, 70, 200], yaw: 0.02 },
  { type: 'vanguard', base: [900, 135, 100], yaw: -0.03 },
  { type: 'vanguard', base: [1020, 85, 380], yaw: 0.04 },
  { type: 'vanguard', base: [760, -45, 350], yaw: 0.03 },
  { type: 'vanguard', base: [630, 150, 570], yaw: -0.04 },
  { type: 'vanguard', base: [880, 95, 540], yaw: 0.05 },
  { type: 'vanguard', base: [1090, 55, 490], yaw: 0.02 },
  { type: 'vanguard', base: [900, 25, -310], yaw: -0.03 },
  { type: 'vanguard', base: [760, 80, -390], yaw: 0.04 },
  { type: 'vanguard', base: [820, -70, -450], yaw: -0.05 },
  { type: 'vanguard', base: [1030, -35, -410], yaw: 0.02 },
  { type: 'vanguard', base: [1120, 95, -360], yaw: -0.02 },
  { type: 'vanguard', base: [860, -105, -120], yaw: 0.03 },
  { type: 'vanguard', base: [580, -55, -380], yaw: -0.02 },
  { type: 'vanguard', base: [430, 165, 560], yaw: 0.05 },
  { type: 'vanguard', base: [1130, -85, 300], yaw: -0.04 },
  // 远景/后层舰列
  { type: 'escort', base: [-760, 80, 380], yaw: 0.04 },
  { type: 'vanguard', base: [-840, -60, 310], yaw: -0.03 },
  { type: 'escort', base: [-820, -90, -340], yaw: -0.04 },
  { type: 'vanguard', base: [-900, 70, -430], yaw: 0.05 },
  { type: 'escort', base: [-700, 125, -190], yaw: 0.02 },
  { type: 'vanguard', base: [520, 155, 660], yaw: -0.04 },
  { type: 'escort', base: [140, -110, 565], yaw: 0.03 },
  { type: 'vanguard', base: [-260, 140, -610], yaw: -0.02 },
];

export const FORMATION = RAW_FORMATION.map((f, i) => ({ ...f, index: i }));
// 护盾展开顺序：旗舰之外，由前向后、由内向外接续亮起
{
  const others = FORMATION.filter((f) => f.type !== 'flagship');
  others.sort((a, b) => (b.base[0] - Math.abs(b.base[2]) * 0.35) - (a.base[0] - Math.abs(a.base[2]) * 0.35));
  others.forEach((f, i) => { f.shieldOrder = i; });
}

const SHIELD_FLAG = 62.6;
function shieldStateFor(t, f) {
  if (t < 38) {
    const fade = 1 - smoothstep(0.35, 4.6, t);
    return { opacity: fade * 0.5, activate: 1.15, wave: 0, waveBoost: 0, start: SHIELD_FLAG };
  }
  const start = f.type === 'flagship' ? SHIELD_FLAG : 63.15 + (f.shieldOrder || 0) * 0.138;
  const op = smoothstep(start, start + 1.05, t);
  const act = clamp((t - start) / 1.4, 0, 1.15);
  const waveBoost = Math.exp(-Math.pow((act - 0.5) / 0.32, 2)) * (act > 0 && act < 1.1 ? 1 : 0);
  return { opacity: op, activate: act, wave: 1, start, waveBoost };
}

// 目标分配：旗舰炮塔组、近卫 CIWS、前卫导弹
export function computeFleet(t, targets = AIM_TARGETS) {
  const spread = spreadLevel(t);
  const accel = accelLevel(t);
  const ships = [];
  for (const f of FORMATION) {
    const ph = f.index * 1.713 + 0.37;
    let pos = [f.base[0], f.base[1], f.base[2]];
    const isFlagship = f.type === 'flagship';
    if (!isFlagship) {
      pos[1] *= 1 + 0.09 * spread;
      pos[2] *= 1 + 0.15 * spread;
      if (f.type === 'vanguard') pos[0] += 24 * spread;
    }
    const wobAmp = isFlagship ? 0.45 : 1.0;
    pos[0] += Math.sin(t * 0.31 + ph) * 4.0 * wobAmp;
    pos[1] += Math.sin(t * 0.43 + ph * 1.7) * 3.2 * wobAmp;
    pos[2] += Math.cos(t * 0.27 + ph * 2.3) * 4.0 * wobAmp;
    // 加速时机体轻微前倾/震动
    const shake = accel * 0.0035;
    let yaw = f.yaw + Math.sin(t * 0.5 + ph) * 0.012 * wobAmp;
    let pitch = Math.sin(t * 0.37 + ph * 1.3) * 0.008 * wobAmp - 0.012 * accel;
    let roll = Math.sin(t * 0.29 + ph * 0.8) * 0.012 * wobAmp
      + Math.sin(t * 2.1 + ph) * shake + Math.sin(t * 0.71 + ph * 2.0) * 0.02 * spread;
    if (isFlagship) {
      // 开火时轻微后坐
      const recoil = smoothstep(41.9, 42.3, t) * (1 - smoothstep(46.3, 47.1, t));
      pos[0] -= recoil * 3.5;
    }
    const matrix = m4Ship(pos, yaw, pitch, roll, 1);
    const sh = shieldStateFor(t, f);
    const throttle = 0.62 + 1.04 * accel + 0.035 * Math.sin(t * 3.1 + ph) + (isFlagship ? 0.05 : 0);
    const shieldWrap = sh.opacity * (0.42 + 1.0 * (sh.waveBoost || 0)) + Math.max(0, sh.activate) * 0;
    ships.push({
      ...f, pos, yaw, pitch, roll, matrix,
      throttle, accel, spread, speed: 1 + accel * 1.35,
      shield: sh, shieldWrap,
      phase: ph,
    });
  }
  return { ships, spread, accel, speed: 1 + accel * 1.35, time: t, targets };
}

// 炮塔瞄准：返回局部矩阵与世界炮口
function aimHead(t, ship, posLocal, scale, idlePhase, aimWorld, active) {
  let yaw, pitch;
  if (active && aimWorld) {
    const d = v3.sub(aimWorld, m4XformPoint(ship.matrix, posLocal));
    // 近似在舰体坐标系内求方向
    const invScale = 1;
    const dx = d[0] * Math.cos(-ship.yaw) - d[2] * Math.sin(-ship.yaw);
    const dz = d[0] * Math.sin(-ship.yaw) + d[2] * Math.cos(-ship.yaw);
    const dy = d[1] + Math.sin(-ship.pitch) * Math.hypot(dx, dz) * 0.2; // 近似修正俯仰
    yaw = Math.atan2(-dz, dx);
    pitch = Math.atan2(dy, Math.hypot(dx, dz));
    // 限制仰角
    pitch = clamp(pitch, -0.6, 0.75);
  } else {
    yaw = Math.sin(t * 0.35 + idlePhase) * 0.55;
    pitch = 0.10 + Math.sin(t * 0.27 + idlePhase * 1.3) * 0.07;
  }
  const local = m4Mul(m4Translate(posLocal[0], posLocal[1], posLocal[2]),
    m4Mul(m4RotY(yaw), m4Mul(m4RotZ(pitch), m4Scale(scale, scale, scale))));
  const world = m4Mul(ship.matrix, local);
  return { local, world, yaw, pitch };
}

export function computeTurrets(fleet, spec, t) {
  const flagship = fleet.ships[0];
  const out = [];
  const firing = t > 39.4 && t < 54.8;
  const groupTarget = { A: 'C', B: 'B', C: 'C', D: 'D', E: 'E', F: 'F' };
  for (const tr of spec.turrets) {
    const targetId = groupTarget[tr.group] || 'C';
    const tw = AIM_TARGETS[targetId];
    // 给每座炮塔一点错开的瞄准偏移，让射击散开
    const off = [(tr.index % 3 - 1) * 22, Math.sin(tr.index * 2.1) * 14, (tr.index % 2 ? 1 : -1) * 16];
    const aim = [tw[0] + off[0], tw[1] + off[1], tw[2] + off[2]];
    const st = aimHead(t, flagship, tr.pos, tr.scale, tr.index * 1.9, aim, firing);
    const muzzle = m4XformPoint(st.local, [35.5, 2.5, 0]);
    out.push({ ...tr, ...st, muzzleLocal: muzzle, muzzleWorld: m4XformPoint(flagship.matrix, muzzle) });
  }
  return out;
}

export function computeCiws(fleet, spec, t) {
  const out = [];
  for (let si = 0; si < fleet.ships.length; si++) {
    const ship = fleet.ships[si];
    if (ship.type !== 'escort') continue;
    const firing = (t > 46.4 && t < 56.0) && (si % 2 === 1 || si === 2 || si === 3 || si === 4 || si === 7 || si === 8);
    const list = [];
    for (let k = 0; k < spec.ciws.length; k++) {
      const cw = spec.ciws[k];
      // 近卫瞄准小陨石/碎块
      const targets = [[1050, 22, 55], [1140, 35, 80], [990, 10, 20], [1180, -10, 120], [1230, 50, -40], [1090, 0, -90]];
      const tid = targets[(si * 3 + k) % targets.length];
      const st = aimHead(t, ship, cw.pos, cw.scale, si * 1.3 + k * 2.1, tid, firing);
      const muzzle = m4XformPoint(st.local, [25, 1, 0]);
      list.push({ ...cw, ...st, muzzleLocal: muzzle, muzzleWorld: m4XformPoint(ship.matrix, muzzle), firing });
    }
    out.push({ ship, list });
  }
  return out;
}

// ---------------- 舰队绘制 ----------------
export class FleetRenderer {
  constructor(gl, voxel, effects, models) {
    this.gl = gl;
    this.voxel = voxel;
    this.effects = effects;
    this.models = models; // { flagship:{mesh,spec}, escort, vanguard, craft, turretHead, ciwsHead }
  }

  drawOpaque(fleet, cam, env, t, opts = {}) {
    const { voxel, models, gl } = this;
    const turrets = computeTurrets(fleet, models.flagship.spec, t);
    const ciwsAll = computeCiws(fleet, models.escort.spec, t);
    fleet.turrets = turrets;
    fleet.ciws = ciwsAll;

    for (const ship of fleet.ships) {
      if (opts.only && opts.only !== ship.type) continue;
      const m = models[ship.type];
      if (!m) continue;
      const wrap = ship.shieldWrap || 0;
      voxel.draw(m.mesh.opaque, ship.matrix, { heat: 1, shieldWrap: wrap, rimColorMix: 0.85, emitScale: 1.0 });
      if (m.mesh.glass) voxel.drawGlass(m.mesh.glass, ship.matrix, { alpha: 0.44 });
    }
    // 旗舰脉冲炮塔头
    if (!opts.only || opts.only === 'flagship') {
      const tm = models.turretHead.mesh.opaque;
      for (const tr of turrets) {
        voxel.draw(tm, tr.world, { heat: 1, shieldWrap: fleet.ships[0].shieldWrap * 0.8, rimColorMix: 0.8 });
      }
    }
    // 近卫 CIWS 炮头
    if (!opts.only || opts.only === 'escort') {
      const cm = models.ciwsHead.mesh.opaque;
      for (const cwShip of ciwsAll) {
        for (const c of cwShip.list) {
          voxel.draw(cm, c.world, { heat: 1, shieldWrap: cwShip.ship.shieldWrap * 0.8, rimColorMix: 0.8 });
        }
      }
    }
  }

  // 收集推进尾焰、喷口光晕、护盾
  collectEffects(fleet, effects, t, opts = {}) {
    const models = this.models;
    for (const ship of fleet.ships) {
      const spec = models[ship.type].spec;
      const th = ship.throttle;
      // 尾焰
      for (let i = 0; i < spec.nozzles.length; i++) {
        const nz = spec.nozzles[i];
        const origin = m4XformPoint(ship.matrix, nz.pos);
        const dir = v3.norm(m4XformDir(ship.matrix, [-1, 0, 0]));
        const seed = hash1(ship.index * 17.3 + i * 5.1 + 1.7);
        const flick = 0.92 + 0.08 * Math.sin(t * 37 + seed * 30);
        const len = nz.length * (0.55 + 0.88 * th) * flick;
        const rad = nz.radius * (0.92 + 0.14 * th);
        // 内核与外包辉光
        effects.addPlume(origin, dir, [1.0, 0.60, 0.24], rad * 0.7, len * 0.9, 1.15 * th * (nz.main ? 1.0 : 0.85), seed);
        effects.addPlume(origin, dir, [1.0, 0.34, 0.10], rad * 2.05, len * 1.14, 0.42 * th, seed + 0.37);
        // 喷口光晕
        effects.addSprite(origin, [1.0, 0.64, 0.3], rad * 4.4, 0.65 * th * (nz.main ? 1 : 0.75), 0, seed);
      }
      // 护盾
      const sh = ship.shield;
      if (spec.shield && sh && sh.opacity > 0.004) {
        const p = sh.activate;
        let scale = 1.0;
        if (t >= 38) {
          const k = clamp(p / 1.0, 0, 1);
          // 从贴近舰体弹开
          scale = 0.78 + 0.22 * (1 - Math.pow(1 - k, 3)) + 0.018 * Math.sin(clamp(k, 0, 1) * Math.PI);
        }
        const r = spec.shield.radii;
        const center = m4XformPoint(ship.matrix, spec.shield.center);
        const rot = m4Identity();
        for (let c = 0; c < 3; c++) for (let rr = 0; rr < 3; rr++) rot[c * 4 + rr] = ship.matrix[c * 4 + rr];
        const mat = m4Mul(m4Translate(center[0], center[1], center[2]), m4Mul(rot, m4Scale(r[0] * scale, r[1] * scale, r[2] * scale)));
        const flagshipBoost = ship.type === 'flagship' ? 1.25 : 1.0;
        effects.addShield({
          matrix: mat,
          radii: [r[0], r[1], r[2]],
          opacity: sh.opacity * 0.95 * flagshipBoost,
          activate: p,
          phase: ship.index * 0.9,
          wave: t < 38 ? 0.0 : 1.0,
          colorA: ship.type === 'flagship' ? [0.16, 0.68, 1.0] : [0.14, 0.58, 0.95],
          colorB: [0.74, 0.97, 1.0],
        });
      }
    }
  }
}