/**
 * Dynamic volumetric FX geometry builder (zero GC thrash, reusable Float32Arrays).
 * Builds camera-aligned billboard ribbons (beams, thruster plumes, pulse bolts,
 * CIWS tracers, curved missile exhaust trails), additive flare sprites,
 * expanding shockwave rings, space dust velocity streaks, and bridge holo graphics!
 */

import { v3Sub, v3Cross, v3Norm, v3Len, mulberry32 } from './math.js';

export class FxStream {
  constructor(maxQuads = 8192) {
    this.maxQuads = maxQuads;
    // Per vertex: pos(3) + uv(2) + color(4) = 9 floats; 4 verts per quad
    this.verts = new Float32Array(maxQuads * 4 * 9);
    this.indices = new Uint32Array(maxQuads * 6);
    for (let i = 0; i < maxQuads; i++) {
      const b = i * 4;
      const j = i * 6;
      this.indices[j] = b;
      this.indices[j + 1] = b + 1;
      this.indices[j + 2] = b + 2;
      this.indices[j + 3] = b;
      this.indices[j + 4] = b + 2;
      this.indices[j + 5] = b + 3;
    }
    this.quadCount = 0;
  }

  reset() {
    this.quadCount = 0;
  }

  _pushVert(off, x, y, z, u, v, r, g, b, a) {
    const arr = this.verts;
    arr[off] = x; arr[off + 1] = y; arr[off + 2] = z;
    arr[off + 3] = u; arr[off + 4] = v;
    arr[off + 5] = r; arr[off + 6] = g; arr[off + 7] = b; arr[off + 8] = a;
  }

  addQuad(p0, p1, p2, p3, u0, v0, u1, v1, r, g, b, a) {
    if (this.quadCount >= this.maxQuads) return;
    const base = this.quadCount * 36;
    this._pushVert(base,      p0[0], p0[1], p0[2], u0, v0, r, g, b, a);
    this._pushVert(base + 9,  p1[0], p1[1], p1[2], u1, v0, r, g, b, a);
    this._pushVert(base + 18, p2[0], p2[1], p2[2], u1, v1, r, g, b, a);
    this._pushVert(base + 27, p3[0], p3[1], p3[2], u0, v1, r, g, b, a);
    this.quadCount++;
  }

  /**
   * Camera-aligned soft glow billboard sprite.
   */
  addSprite(center, camRight, camUp, size, r, g, b, a) {
    if (this.quadCount >= this.maxQuads || a <= 0.002) return;
    const rx = camRight[0] * size, ry = camRight[1] * size, rz = camRight[2] * size;
    const ux = camUp[0] * size, uy = camUp[1] * size, uz = camUp[2] * size;
    const cx = center[0], cy = center[1], cz = center[2];
    const base = this.quadCount * 36;
    this._pushVert(base,      cx - rx - ux, cy - ry - uy, cz - rz - uz, 0, 0, r, g, b, a);
    this._pushVert(base + 9,  cx + rx - ux, cy + ry - uy, cz + rz - uz, 1, 0, r, g, b, a);
    this._pushVert(base + 18, cx + rx + ux, cy + ry + uy, cz + rz + uz, 1, 1, r, g, b, a);
    this._pushVert(base + 27, cx - rx + ux, cy - ry + uy, cz - rz + uz, 0, 1, r, g, b, a);
    this.quadCount++;
  }

  /**
   * Camera-facing volumetric beam / plume / tracer segment between p0 and p1.
   * UV: u = along length (u0..u1), v = across width (0..1).
   */
  addSegment(p0, p1, w0, w1, camPos, r, g, b, a, u0 = 0, u1 = 1) {
    if (this.quadCount >= this.maxQuads || a <= 0.002) return;
    const dir = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    const len = v3Len(dir);
    if (len < 1e-4) return;
    const inv = 1 / len;
    const dx = dir[0] * inv, dy = dir[1] * inv, dz = dir[2] * inv;
    const mx = (p0[0] + p1[0]) * 0.5 - camPos[0];
    const my = (p0[1] + p1[1]) * 0.5 - camPos[1];
    const mz = (p0[2] + p1[2]) * 0.5 - camPos[2];
    let sx = dy * mz - dz * my;
    let sy = dz * mx - dx * mz;
    let sz = dx * my - dy * mx;
    const sl = Math.hypot(sx, sy, sz);
    if (sl < 1e-4) {
      sx = 1; sy = 0; sz = 0;
    } else {
      sx /= sl; sy /= sl; sz /= sl;
    }
    const base = this.quadCount * 36;
    this._pushVert(base,      p0[0] - sx * w0, p0[1] - sy * w0, p0[2] - sz * w0, u0, 0, r, g, b, a);
    this._pushVert(base + 9,  p1[0] - sx * w1, p1[1] - sy * w1, p1[2] - sz * w1, u1, 0, r, g, b, a);
    this._pushVert(base + 18, p1[0] + sx * w1, p1[1] + sy * w1, p1[2] + sz * w1, u1, 1, r, g, b, a);
    this._pushVert(base + 27, p0[0] + sx * w0, p0[1] + sy * w0, p0[2] + sz * w0, u0, 1, r, g, b, a);
    this.quadCount++;
  }

  /**
   * Multi-segment shockwave ring lying in plane perpendicular to axis (or horizontal).
   */
  addRing(center, axis, radius, thickness, segs, r, g, b, a) {
    if (a <= 0.002 || radius <= 0.05) return;
    const n = v3Norm(axis, [0, 1, 0]);
    const ref = Math.abs(n[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = v3Norm(v3Cross(ref, n));
    const v = v3Cross(n, u);
    const rIn = Math.max(0.01, radius - thickness);
    const rOut = radius + thickness;

    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * Math.PI * 2;
      const a1 = ((i + 1) / segs) * Math.PI * 2;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const dx0 = u[0] * c0 + v[0] * s0, dy0 = u[1] * c0 + v[1] * s0, dz0 = u[2] * c0 + v[2] * s0;
      const dx1 = u[0] * c1 + v[0] * s1, dy1 = u[1] * c1 + v[1] * s1, dz1 = u[2] * c1 + v[2] * s1;
      const p0 = [center[0] + dx0 * rIn,  center[1] + dy0 * rIn,  center[2] + dz0 * rIn];
      const p1 = [center[0] + dx1 * rIn,  center[1] + dy1 * rIn,  center[2] + dz1 * rIn];
      const p2 = [center[0] + dx1 * rOut, center[1] + dy1 * rOut, center[2] + dz1 * rOut];
      const p3 = [center[0] + dx0 * rOut, center[1] + dy0 * rOut, center[2] + dz0 * rOut];
      this.addQuad(p0, p1, p2, p3, 0.5, 0.0, 0.5, 1.0, r, g, b, a);
    }
  }
}

/**
 * Deterministic ambient parallax space dust field (streams smoothly past fleet & stretches during warp/accel!).
 */
export function createSpaceDustData(count = 720) {
  const rng = mulberry32(994422);
  const pts = [];
  for (let i = 0; i < count; i++) {
    pts.push({
      x: (rng() - 0.5) * 2400,
      y: (rng() - 0.5) * 1100,
      z: (rng() - 0.5) * 3200,
      speed: 0.65 + rng() * 0.9,
      size: 0.8 + rng() * 2.2,
      warm: rng() > 0.72,
    });
  }
  return pts;
}

/**
 * Fill dust velocity streaks into an FxStream (wraps seamlessly around fleet Z).
 */
export function emitSpaceDust(stream, dustPts, travelZ, accelFactor, camPos, activeLights) {
  const streakLen = 6 + accelFactor * 52;
  const spanZ = 3200;
  for (let i = 0; i < dustPts.length; i++) {
    const p = dustPts[i];
    let z = (p.z - travelZ * p.speed) % spanZ;
    if (z < -spanZ * 0.5) z += spanZ;
    if (z > spanZ * 0.5) z -= spanZ;

    // Slight attenuation far away
    const dist = Math.hypot(p.x - camPos[0], p.y - camPos[1], z - camPos[2]);
    if (dist > 1950 || dist < 12) continue;
    const fade = Math.max(0, 1 - dist / 1950);
    let r = p.warm ? 0.92 : 0.62;
    let g = p.warm ? 0.76 : 0.84;
    let b = p.warm ? 0.58 : 1.00;
    let alpha = fade * (0.28 + accelFactor * 0.36);

    // Let dust motes catch nearby weapon/thruster flashes!
    for (let li = 0; li < activeLights.length; li++) {
      const L = activeLights[li];
      const ld = Math.hypot(p.x - L.pos[0], p.y - L.pos[1], z - L.pos[2]);
      if (ld < L.range) {
        const boost = (1 - ld / L.range) * L.intensity * 0.25;
        r += L.col[0] * boost;
        g += L.col[1] * boost;
        b += L.col[2] * boost;
        alpha = Math.min(1.0, alpha + boost * 0.5);
      }
    }
    const w = p.size * (0.85 + accelFactor * 0.35);
    stream.addSegment([p.x, p.y, z], [p.x, p.y, z - streakLen * p.speed], w, w * 0.35, camPos, r, g, b, alpha, 0.2, 0.95);
  }
}

/**
 * Emit volumetric thruster plume behind a ship engine bell in world coordinates.
 */
export function emitThrusterPlume(beamStream, spriteStream, nozzleWorld, backDir, radius, boost, t, camPos, camRight, camUp) {
  const flicker = 0.9 + 0.1 * Math.sin(t * 17.0 + nozzleWorld[0] * 0.31 + nozzleWorld[1] * 0.19);
  const length = radius * (3.8 + boost * 5.8) * flicker;
  const p0 = [nozzleWorld[0], nozzleWorld[1], nozzleWorld[2]];
  const p1 = [
    nozzleWorld[0] + backDir[0] * length,
    nozzleWorld[1] + backDir[1] * length,
    nozzleWorld[2] + backDir[2] * length,
  ];
  const pMid = [
    nozzleWorld[0] + backDir[0] * length * 0.42,
    nozzleWorld[1] + backDir[1] * length * 0.42,
    nozzleWorld[2] + backDir[2] * length * 0.42,
  ];

  // Outer cerulean translucent plume tail
  beamStream.addSegment(p0, p1, radius * 1.15, radius * 0.25, camPos, 0.16, 0.68, 1.0, (0.55 + boost * 0.45), 0.08, 1.0);
  // Hot bright inner core cone
  beamStream.addSegment(p0, pMid, radius * 0.72, radius * 0.12, camPos, 0.72, 0.96, 1.0, (0.85 + boost * 0.65), 0.06, 0.98);
  // Concentrating throat flare sprite
  spriteStream.addSprite(p0, camRight, camUp, radius * (1.7 + boost * 1.1), 0.45, 0.90, 1.0, 0.65 + boost * 0.35);
}

/**
 * Emit Bridge Hologram 3D miniature fleet formation & tactical rings over dais!
 */
export function emitBridgeHologram(beamStream, spriteStream, origin, t, camPos, camRight, camUp) {
  const ox = origin[0], oy = origin[1], oz = origin[2];
  // Rotating concentric holographic tactical rings
  beamStream.addRing([ox, oy + 7, oz], [0, 1, 0], 19, 0.32, 24, 0.18, 0.85, 1.0, 0.48);
  beamStream.addRing([ox, oy + 11, oz], [0.1, 1, 0.06], 13, 0.22, 20, 1.0, 0.68, 0.24, 0.42);
  beamStream.addRing([ox, oy + 4, oz], [0, 1, 0], 24, 0.18, 28, 0.22, 0.78, 1.0, 0.28);

  // Miniature flagship marker in glowing cyan center
  const flagZ = oz + Math.sin(t * 0.6) * 0.8;
  beamStream.addSegment([ox, oy + 10, flagZ - 6], [ox, oy + 10, flagZ + 6], 1.5, 0.8, camPos, 0.55, 0.95, 1.0, 0.95, 0.1, 0.9);
  spriteStream.addSprite([ox, oy + 10, flagZ], camRight, camUp, 3.2, 0.35, 0.92, 1.0, 0.55);

  // Orbiting mini escort fleet blips + light trajectory arcs
  const count = 16;
  for (let i = 0; i < count; i++) {
    const side = i % 2 === 0 ? 1 : -1;
    const rank = Math.floor(i / 2);
    const zOff = (rank - 3.5) * 4.2 + ((t * 1.6 + rank * 0.7) % 3.0 - 1.5) * 0.6;
    const xOff = side * (6 + (rank % 3) * 4.5);
    const yOff = 10 + Math.sin(rank * 1.7 + t * 0.8) * 3.5;
    const isVan = rank > 4;
    const colR = isVan ? 1.0 : 0.32;
    const colG = isVan ? 0.72 : 0.88;
    const colB = isVan ? 0.28 : 1.0;
    const px = ox + xOff, py = oy + yOff, pz = oz + zOff;
    beamStream.addSegment([px, py, pz - 2.2], [px, py, pz + 2.0], 0.55, 0.25, camPos, colR, colG, colB, 0.75, 0.1, 0.9);
    // Faint vertical tether line linking floating blip down to dais plane
    beamStream.addSegment([px, oy + 6.5, pz], [px, py, pz], 0.12, 0.12, camPos, colR, colG, colB, 0.20, 0.05, 0.95);
  }
  // Tactical forward firing vector cones
  beamStream.addSegment([ox, oy + 10, oz + 5], [ox + 2.2, oy + 10.5, oz + 24], 0.3, 0.8, camPos, 0.35, 0.92, 1.0, 0.38, 0.05, 0.95);
  beamStream.addSegment([ox, oy + 10, oz + 5], [ox - 2.2, oy + 10.5, oz + 24], 0.3, 0.8, camPos, 0.35, 0.92, 1.0, 0.38, 0.05, 0.95);
}

/**
 * Helper: emit a multi-layer curved missile smoke/flame trail into beamStream.
 */
export function emitCurvedTrail(beamStream, points, baseWidth, r, g, b, alpha, camPos) {
  const n = points.length;
  for (let i = 0; i < n - 1; i++) {
    const u0 = i / (n - 1);
    const u1 = (i + 1) / (n - 1);
    const w0 = baseWidth * (0.28 + 0.72 * u0);
    const w1 = baseWidth * (0.28 + 0.72 * u1);
    const segAlpha = alpha * (0.12 + 0.88 * u1);
    beamStream.addSegment(points[i], points[i + 1], w0, w1, camPos, r, g, b, segAlpha, u0, u1);
  }
}
