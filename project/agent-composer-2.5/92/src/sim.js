import { SUBSTEPS_PER_FRAME, FIXED_SUB_DT } from './config.js';

export function stepSimulationFrame(world) {
  for (let i = 0; i < SUBSTEPS_PER_FRAME; i++) {
    world.stepSubstep(FIXED_SUB_DT);
  }
  world.stepVisualEffects(1 / 60);
}

export function settleFrames(world, frames) {
  for (let f = 0; f < frames; f++) stepSimulationFrame(world);
}