import { group } from '../core/utils.js';

export function buildPond(ctx) {
  const g = group(ctx.scene, 'pond');
  ctx.reg('pond', g);
  return g;
}