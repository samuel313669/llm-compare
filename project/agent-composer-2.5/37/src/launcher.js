import { LAUNCHER, TABLE_W } from './table.js';

export function createLauncherState() {
  return {
    charging: false,
    compression: 0,
    springY: LAUNCHER.maxY,
    gateOpen: true,
  };
}

export function updateLauncher(state, dt, balls) {
  const main = balls.find((b) => b.active && !b.isMultiball);
  if (!main) return;

  const inLane = main.x > TABLE_W - 75;
  if (inLane && state.gateOpen) state.gateOpen = true;
  if (!inLane && main.x < TABLE_W - 90) state.gateOpen = false;

  if (state.charging && inLane) {
    state.compression = Math.min(1, state.compression + dt * 1.8);
    state.springY = LAUNCHER.minY + (LAUNCHER.maxY - LAUNCHER.minY) * state.compression;
    main.y = state.springY;
    main.x = TABLE_W - 32;
    main.vx = 0;
    main.vy = 0;
  }
}

export function releaseLaunch(state, ball) {
  if (!state.charging) return 0;
  state.charging = false;
  const power = LAUNCHER.maxPower * (0.35 + state.compression * 0.65);
  ball.vy = -power;
  ball.vx = -180 - state.compression * 120;
  state.compression = 0;
  state.springY = LAUNCHER.maxY;
  return power;
}

export function startCharge(state) {
  state.charging = true;
}