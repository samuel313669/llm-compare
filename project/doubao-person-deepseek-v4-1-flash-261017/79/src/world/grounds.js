import { PAL, hash01 } from '../core/voxel.js';

export function paveTiles(V, x0, x1, z0, z1, { tile = 1.5, y0 = 0.02, y1 = 0.13, colorFn, mask } = {}) {
  const nx = Math.round((x1 - x0) / tile);
  const nz = Math.round((z1 - z0) / tile);
  for (let ix = 0; ix < nx; ix++) {
    for (let iz = 0; iz < nz; iz++) {
      const xa = x0 + ix * tile;
      const xb = xa + tile;
      const za = z0 + iz * tile;
      const zb = za + tile;
      const cx = (xa + xb) / 2;
      const cz = (za + zb) / 2;
      if (mask && !mask(cx, cz, ix, iz)) continue;
      const col = colorFn(cx, cz, ix, iz);
      if (col === null || col === undefined) continue;
      V.box(xa, y0, za, xb, y1, zb, col, 'matte', { noBottom: true, jitter: 0.035 });
    }
  }
}

export function buildGrounds(V) {
  // subtle checker pattern for general walkways
  const creamChecker = (x, z, ix, iz) => {
    const k = (ix + iz) % 2;
    return k === 0 ? PAL.cream : PAL.paper;
  };
  const skyCreamChecker = (x, z, ix, iz) => {
    const k = (ix + iz) % 2;
    return k === 0 ? PAL.warmWhite : 0xdff6ff;
  };

  // main axis from river bridge into the gate
  paveTiles(V, -7.5, 7.5, 86.5, 114, { tile: 1.5, colorFn: (x, z, ix, iz) => ((ix === 4 || ix === 5) ? (iz % 2 ? PAL.skyPale : PAL.white) : creamChecker(x, z, ix, iz)) });

  // circular fountain plaza with concentric coloured rings
  const pc = [0, 98];
  const R = 24;
  const tile = 1.5;
  for (let ix = -16; ix < 16; ix++) {
    for (let iz = -10; iz < 10; iz++) {
      const xa = ix * tile;
      const xb = xa + tile;
      const za = 98 + iz * tile;
      const zb = za + tile;
      const cx = (xa + xb) / 2;
      const cz = (za + zb) / 2;
      const r = Math.hypot(cx - pc[0], cz - pc[1]);
      if (r > R || cz < 86.5 || cz > 113) continue;
      let col;
      if (r < 5.2) col = PAL.white;
      else if (r < 6.8) col = PAL.skyPale;
      else if (r < 8.4) col = PAL.white;
      else if (r < 9.9) col = PAL.lemon;
      else if (r < 11.5) col = PAL.warmWhite;
      else if (r < 14.0) col = (Math.floor((cx + cz) / 1.5) % 2 === 0) ? PAL.skyMid : PAL.skyPale;
      else if (r < 16.2) col = PAL.white;
      else if (r < 18.6) col = (Math.floor(Math.abs(cx) / 1.5 + Math.abs(cz - 98) / 1.5) % 2 === 0) ? PAL.sakura : PAL.warmWhite;
      else if (r < 21.5) col = PAL.paper;
      else col = PAL.sky;
      V.box(xa, 0.02, za, xb, 0.16, zb, col, 'gloss', { noBottom: true, jitter: 0.03 });
    }
  }

  // side promenades hugging the service buildings
  paveTiles(V, -42, -37.5, 87, 114, { colorFn: skyCreamChecker });
  paveTiles(V, 37.5, 42, 87, 114, { colorFn: skyCreamChecker });
  // paths linking plaza to kids zone and food street
  paveTiles(V, -52, -42, 92.5, 96.5, { colorFn: creamChecker });
  paveTiles(V, -52, -42, 106.5, 110.5, { colorFn: creamChecker });
  paveTiles(V, 42, 48, 96, 104, { colorFn: creamChecker });

  // front promenade outside the river bank, connecting left and right rows
  paveTiles(V, -116, -40.5, 86.5, 91.5, { tile: 1.5, colorFn: (x, z, ix, iz) => (iz === 1 ? PAL.warmWhite : (ix % 5 === 0 ? PAL.skyPale : PAL.cream)) });
  paveTiles(V, 40.5, 118, 86.5, 91.5, { tile: 1.5, colorFn: (x, z, ix, iz) => (iz === 1 ? PAL.warmWhite : (ix % 5 === 0 ? PAL.skyPale : PAL.cream)) });

  // front horizontal path on both flanks
  paveTiles(V, -140, -42, 112.5, 116.5, { colorFn: creamChecker });
  paveTiles(V, 42, 140, 112.5, 116.5, { colorFn: creamChecker });

  // grand avenue outside the gate
  paveTiles(V, -12, 12, 116, 240, {
    tile: 1.5,
    colorFn: (x, z, ix, iz) => {
      if (ix >= 9 || ix <= 6) {
        if (ix === 7 || ix === 8) return (iz % 3 === 0) ? PAL.peach : PAL.sandLight;
        return (iz + ix) % 2 === 0 ? PAL.sandLight : PAL.cream;
      }
      return (ix + iz) % 2 === 0 ? PAL.warmWhite : PAL.cream;
    },
  });
  // avenue edge kerbs
  V.box(-14, 0.02, 116, -12, 0.3, 240, PAL.white, 'matte');
  V.box(12, 0.02, 116, 14, 0.3, 240, PAL.white, 'matte');
  // entrance threshold pad
  V.box(-18, 0.02, 110, 18, 0.2, 116, PAL.warmWhite, 'gloss', { noBottom: true });
  // subtle gold inlay lines on plaza approach
  V.box(-1.3, 0.16, 87, 1.3, 0.19, 112, PAL.lemon, 'gloss', { noBottom: true });
}