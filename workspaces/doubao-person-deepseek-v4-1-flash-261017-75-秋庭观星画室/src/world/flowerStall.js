import { group } from '../core/utils.js';

export function buildFlowerStall(ctx) {
  const g = group(ctx.scene, 'flowerStall');
  ctx.reg('flowerStall', g);
  return g;
}