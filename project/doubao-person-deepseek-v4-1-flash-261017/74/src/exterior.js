// 舰外场景：宇宙背景、舰队、小艇、环境漂浮物、推进与护盾；后续接入陨石与武器
import { makeCamera } from './camera.js';
import { BackgroundRenderer, SUN_DIR, PLANET_DIR } from './background.js';
import { exteriorCameraAt, sceneAt, accelLevel } from './timeline.js';
import { computeFleet, FleetRenderer } from './fleet.js';
import { makeProfile } from './ships.js';
import {
  v3, m4Ship, m4XformPoint, m4XformDir, clamp, lerp, hash1, rand01, TAU, smoothstep, DEG,
} from './math.js';
import { P } from './palette.js';

// 小艇围绕旗舰的椭圆巡航轨道（周期与 78s 整轮对齐，保证循环连续）
const CRAFT_PATHS = [
  { phase: 0.18, dir: 1, yOff: 62, yAmp: 34, rx: 770, rz: 470, xc: -20, speedShift: 0 },
  { phase: -0.62, dir: 1, yOff: 105, yAmp: 26, rx: 720, rz: 430, xc: 10, speedShift: 0.4 },
  { phase: 0.86, dir: -1, yOff: 40, yAmp: 30, rx: 800, rz: 500, xc: -30, speedShift: 1.1 },
  { phase: 2.35, dir: 1, yOff: 128, yAmp: 22, rx: 690, rz: 420, xc: 20, speedShift: 0.7 },
  { phase: 3.9, dir: -1, yOff: 85, yAmp: 38, rx: 760, rz: 470, xc: -10, speedShift: 0.2 },
];
const CRAFT_PERIOD = 78.0;

export function craftState(path, t) {
  const w = TAU / CRAFT_PERIOD;
  const a = path.dir * w * t + path.phase;
  const x = path.xc + path.rx * Math.cos(a);
  const z = path.rz * Math.sin(a);
  const y = path.yOff + path.yAmp * Math.sin(2 * a + path.phase * 1.3);
  const dx = -path.dir * Math.sin(a) * w; // 对 a 求导后的符号简化
  const dz = path.dir * Math.cos(a) * w;
  const dy = path.yAmp * Math.cos(2 * a + path.phase * 1.3) * 2 * w;
  const yaw = Math.atan2(-dz, dx);
  const pitch = Math.atan2(dy, Math.hypot(dx, dz));
  const roll = path.dir * -0.42 + 0.12 * Math.sin(3 * a + path.phase);
  return { pos: [x, y, z], yaw, pitch, roll };
}

export class ExteriorScene {
  constructor(gl, app) {
    this.gl = gl;
    this.app = app; // {models, voxel, effects, bg, fleetRenderer, asteroids?}
  }

  buildEnv(t, cam, fleet, opts = {}) {
    const accel = fleet.accel;
    const env = {
      time: t,
      sunDir: v3.norm(SUN_DIR),
      sunColor: opts.windowView ? [1.05, 0.88, 0.70] : [1.12, 0.9, 0.70],
      skyColor: [0.075, 0.12, 0.2],
      groundColor: [0.022, 0.032, 0.058],
      fogColor: [0.010, 0.019, 0.040],
      fogDensity: 0.000055,
      emitScale: 1.0,
      emissivePulse: 0.65,
      lights: [],
    };
    // 旗舰推进器照亮舰尾与附近漂浮物
    const th = 0.62 + 1.04 * accel;
    env.lights.push({ pos: [-640, 0, 0], color: [1.0, 0.5, 0.22], intensity: 1.1 + 1.4 * accel, radius: 650 });
    env.lights.push({ pos: [-500, 20, 150], color: [1.0, 0.55, 0.25], intensity: 0.35 + 0.5 * accel, radius: 500 });
    // 护盾开启冷光补光
    const shFlagship = fleet.ships[0].shield.opacity;
    if (shFlagship > 0.01) {
      env.lights.push({ pos: [0, 150, 260], color: [0.35, 0.75, 1.0], intensity: 0.55 * shFlagship, radius: 900 });
    }
    // 事件光由武器/陨石模块追加
    if (this.app.asteroids) this.app.asteroids.appendLights(env, t);
    if (this.app.weapons) this.app.weapons.appendLights(env, t, fleet);
    return env;
  }

  draw(t, w, h, override = null) {
    const gl = this.gl;
    const app = this.app;
    const windowView = !!(override && override.windowView);
    const camState = override?.camera || exteriorCameraAt(t);
    const cam = makeCamera(camState, w / h, windowView ? 1.5 : 2.0, 16000);
    const fleet = computeFleet(t);
    const env = this.buildEnv(t, cam, fleet, { windowView });

    // 1) 背景
    app.bg.draw(cam, t, {
      bgGain: windowView ? 0.8 : 0.92,
      nebulaGain: windowView ? 0.7 : 0.78,
      sunDir: SUN_DIR,
      planetDir: PLANET_DIR,
      sunColor: [1.12, 0.9, 0.7],
    });

    // 2) 体素不透明物体
    app.voxel.begin(cam, env);
    app.fleetRenderer.drawOpaque(fleet, cam, env, t);
    if (app.asteroids) app.asteroids.drawOpaque(t, cam, env, fleet);

    // 3) 小艇（体素 + 引擎）
    app.effects.beginFrame(t);
    if (!windowView) {
      this.drawCrafts(t, fleet, cam, env);
    }
    this.dust(t, cam, fleet, env, windowView);
    app.fleetRenderer.collectEffects(fleet, app.effects, t);
    if (app.asteroids) app.asteroids.collectEffects(t, app.effects, env, fleet);
    if (app.weapons) app.weapons.collectEffects(t, app.effects, env, fleet);

    // 4) 体素碎片（不透明、受光）
    app.effects.flushDebris(cam, env);
    // 5) 叠加发光特效
    app.effects.flushAdditive(cam);
  }

  drawCrafts(t, fleet, cam, env) {
    const { voxel, effects, models } = this.app;
    const craftModel = models.craft;
    this.craftStates = [];
    for (let i = 0; i < CRAFT_PATHS.length; i++) {
      const st = craftState(CRAFT_PATHS[i], t);
      const mat = m4Ship(st.pos, st.yaw, st.pitch, st.roll, 1);
      voxel.draw(craftModel.mesh.opaque, mat, { heat: 1, shieldWrap: 0, emitScale: 1.0, rimColorMix: 0.3 });
      if (craftModel.mesh.glass) voxel.drawGlass(craftModel.mesh.glass, mat, { alpha: 0.4 });
      // 引擎
      const spec = craftModel.spec;
      const th = 0.95 + fleet.accel * 0.55;
      for (let k = 0; k < spec.nozzles.length; k++) {
        const nz = spec.nozzles[k];
        const origin = m4XformPoint(mat, nz.pos);
        const dir = v3.norm(m4XformDir(mat, [-1, 0, 0]));
        const seed = 0.3 + i * 2.7 + k;
        effects.addPlume(origin, dir, [1.0, 0.58, 0.22], nz.radius * 0.75, nz.length * (0.8 + 0.5 * th), 1.0 * th, seed);
        effects.addPlume(origin, dir, [1.0, 0.35, 0.12], nz.radius * 1.8, nz.length * (0.95 + 0.6 * th), 0.45 * th, seed + 0.2);
        effects.addSprite(origin, [1.0, 0.65, 0.3], nz.radius * 4.2, 0.7 * th, 0, seed);
      }
      this.craftStates.push({ ...st, matrix: mat });
    }
  }

  // 环境漂浮微尘与速度流线：随航行/加速向后掠过，提供视差与速度参照
  dust(t, cam, fleet, env, windowView) {
    const effects = this.app.effects;
    const speed = fleet.speed;
    const N = windowView ? 0 : 170;
    const centerX = cam.pos[0] * 0.35;
    for (let i = 0; i < N; i++) {
      const r1 = rand01(i * 3.17 + 1.3), r2 = rand01(i * 7.31 + 4.2), r3 = rand01(i * 11.7 + 8.9);
      const spanX = 2000;
      let x = ((r1 * spanX - t * 42 * speed + i * 13.7) % spanX + spanX) % spanX - spanX * 0.5 + 150;
      const y = (r2 - 0.5) * 520;
      const z = (r3 - 0.5) * 900 + 80;
      if (Math.abs(z) < 150 && Math.abs(y) < 110 && x > -560 && x < 620) continue; // 不放在舰体内部
      const col = r1 > 0.6 ? [0.55, 0.75, 1.0] : [1.0, 0.78, 0.55];
      const inten = (0.22 + 0.55 * r2) * (0.75 + 0.45 * fleet.accel);
      const sz = 0.8 + 1.5 * r3;
      if (fleet.accel > 0.15 && i % 3 === 0) {
        // 加速时拉成细长流线
        const len = 18 + 70 * fleet.accel * (0.5 + r3);
        effects.addStreak([x, y, z], [x - len, y, z], col, 0.7 + r3, inten * 0.7, 0, i * 0.13);
      } else {
        effects.addSprite([x, y, z], col, sz, inten, 0, i * 0.13);
      }
    }
    // 镜头附近的高速尘埃（近景视差）
    if (fleet.accel > 0.05 && !windowView) {
      const nearN = 46;
      const fx = v3.norm(v3.sub(cam.target, cam.pos));
      for (let i = 0; i < nearN; i++) {
        const r1 = rand01(i * 5.17 + 2.3), r2 = rand01(i * 9.31 + 6.2), r3 = rand01(i * 13.7 + 1.9);
        const span = 340;
        const sx = ((r1 * span + t * 150 * speed + i * 17.1) % span) - span * 0.5;
        const sy = (r2 - 0.5) * 190;
        const sz = (r3 - 0.5) * 190;
        // 在相机右/上平面内分布
        const p = [
          cam.pos[0] + cam.right[0] * sx + cam.up[0] * sy + fx[0] * (48 - r3 * 28),
          cam.pos[1] + cam.right[1] * sx + cam.up[1] * sy + fx[1] * (48 - r3 * 28),
          cam.pos[2] + cam.right[2] * sx + cam.up[2] * sy + fx[2] * (48 - r3 * 28),
        ].map((v, k) => v);
        const len = (10 + 55 * fleet.accel) * (0.6 + r2);
        effects.addStreak(p, [p[0] - len, p[1], p[2]], [0.65, 0.8, 1.0], 0.55 + r3 * 0.6, 0.35 + 0.45 * fleet.accel, 0, i * 0.31);
      }
    }
  }
}