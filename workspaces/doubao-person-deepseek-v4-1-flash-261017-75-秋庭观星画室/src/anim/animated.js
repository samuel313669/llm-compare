import { group } from '../core/utils.js';

export function buildAnimated(ctx) {
  const g = group(ctx.scene, 'animated');
  ctx.reg('animated', g);
  return g;
}