import { group } from '../core/utils.js';

export function buildInterior(ctx) {
  const g = group(ctx.scene, 'interior');
  ctx.reg('interior', g);
  return g;
}