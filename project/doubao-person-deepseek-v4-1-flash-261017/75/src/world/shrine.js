import { group } from '../core/utils.js';

export function buildShrine(ctx) {
  const g = group(ctx.scene, 'shrine');
  ctx.reg('shrine', g);
  return g;
}