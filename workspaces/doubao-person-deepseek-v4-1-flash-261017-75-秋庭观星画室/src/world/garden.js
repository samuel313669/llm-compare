import { group } from '../core/utils.js';

export function buildGarden(ctx) {
  const g = group(ctx.scene, 'garden');
  ctx.reg('garden', g);
  return g;
}