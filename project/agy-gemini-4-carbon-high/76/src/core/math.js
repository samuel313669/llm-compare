/**
 * Core mathematical utilities: deterministic PRNG, easing, spring physics,
 * 3D vectors, 4x4 matrices, dolly-zoom perspective/orthographic camera,
 * and world-to-screen projection for 3D-to-2D lithographic registration.
 */

export const TAU = Math.PI * 2;
export const DEG2RAD = Math.PI / 180;

export function clamp(x, min, max) {
  return x < min ? min : x > max ? max : x;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  if (Math.abs(b - a) < 1e-9) return 0;
  return clamp((v - a) / (b - a), 0, 1);
}

export function smoothstep(e0, e1, x) {
  const t = invLerp(e0, e1, x);
  return t * t * (3 - 2 * t);
}

export function smootherstep(e0, e1, x) {
  const t = invLerp(e0, e1, x);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function bellCurve(x, start, peakStart, peakEnd, end) {
  if (x <= start || x >= end) return 0;
  if (x < peakStart) return smootherstep(start, peakStart, x);
  if (x > peakEnd) return 1 - smootherstep(peakEnd, end, x);
  return 1;
}

export function mulberry32(seed) {
  let a = seed >>> 0;
  return function nextRand() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Second-order critically/under-damped spring that allows seamless mid-flight
 * interruption and velocity preservation across chapter changes.
 */
export class SpringValue {
  constructor(initial = 0, stiffness = 150, damping = 22) {
    this.value = initial;
    this.target = initial;
    this.velocity = 0;
    this.stiffness = stiffness;
    this.damping = damping;
  }

  setTarget(target) {
    this.target = target;
  }

  impulse(dv) {
    this.velocity += dv;
  }

  snap(val) {
    this.value = val;
    this.target = val;
    this.velocity = 0;
  }

  step(dt) {
    const safeDt = Math.min(dt, 0.05);
    const subSteps = safeDt > 0.02 ? 2 : 1;
    const h = safeDt / subSteps;
    for (let i = 0; i < subSteps; i++) {
      const force = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
      this.velocity += force * h;
      this.value += this.velocity * h;
    }
    if (Math.abs(this.value - this.target) < 1e-5 && Math.abs(this.velocity) < 1e-5) {
      this.value = this.target;
      this.velocity = 0;
    }
    return this.value;
  }
}

export const Vec3 = {
  create(x = 0, y = 0, z = 0) {
    return new Float32Array([x, y, z]);
  },
  set(out, x, y, z) {
    out[0] = x;
    out[1] = y;
    out[2] = z;
    return out;
  },
  add(out, a, b) {
    out[0] = a[0] + b[0];
    out[1] = a[1] + b[1];
    out[2] = a[2] + b[2];
    return out;
  },
  sub(out, a, b) {
    out[0] = a[0] - b[0];
    out[1] = a[1] - b[1];
    out[2] = a[2] - b[2];
    return out;
  },
  scale(out, a, s) {
    out[0] = a[0] * s;
    out[1] = a[1] * s;
    out[2] = a[2] * s;
    return out;
  },
  lerp(out, a, b, t) {
    out[0] = a[0] + (b[0] - a[0]) * t;
    out[1] = a[1] + (b[1] - a[1]) * t;
    out[2] = a[2] + (b[2] - a[2]) * t;
    return out;
  },
  dot(a, b) {
    return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  },
  cross(out, a, b) {
    const ax = a[0], ay = a[1], az = a[2];
    const bx = b[0], by = b[1], bz = b[2];
    out[0] = ay * bz - az * by;
    out[1] = az * bx - ax * bz;
    out[2] = ax * by - ay * bx;
    return out;
  },
  normalize(out, a) {
    const len = Math.hypot(a[0], a[1], a[2]);
    if (len > 1e-8) {
      out[0] = a[0] / len;
      out[1] = a[1] / len;
      out[2] = a[2] / len;
    } else {
      out[0] = 0;
      out[1] = 1;
      out[2] = 0;
    }
    return out;
  }
};

export const Mat4 = {
  create() {
    const m = new Float32Array(16);
    m[0] = 1;
    m[5] = 1;
    m[10] = 1;
    m[15] = 1;
    return m;
  },
  identity(out) {
    out.fill(0);
    out[0] = 1;
    out[5] = 1;
    out[10] = 1;
    out[15] = 1;
    return out;
  },
  copy(out, a) {
    out.set(a);
    return out;
  },
  multiply(out, a, b) {
    const a00 = a[0], a01 = a[1], a02 = a[2], a03 = a[3];
    const a10 = a[4], a11 = a[5], a12 = a[6], a13 = a[7];
    const a20 = a[8], a21 = a[9], a22 = a[10], a23 = a[11];
    const a30 = a[12], a31 = a[13], a32 = a[14], a33 = a[15];

    let b0 = b[0], b1 = b[1], b2 = b[2], b3 = b[3];
    out[0] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[1] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[2] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[3] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[4]; b1 = b[5]; b2 = b[6]; b3 = b[7];
    out[4] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[5] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[6] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[7] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[8]; b1 = b[9]; b2 = b[10]; b3 = b[11];
    out[8] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[9] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[10] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[11] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;

    b0 = b[12]; b1 = b[13]; b2 = b[14]; b3 = b[15];
    out[12] = b0 * a00 + b1 * a10 + b2 * a20 + b3 * a30;
    out[13] = b0 * a01 + b1 * a11 + b2 * a21 + b3 * a31;
    out[14] = b0 * a02 + b1 * a12 + b2 * a22 + b3 * a32;
    out[15] = b0 * a03 + b1 * a13 + b2 * a23 + b3 * a33;
    return out;
  },
  perspective(out, fovyRad, aspect, near, far) {
    const f = 1.0 / Math.tan(fovyRad * 0.5);
    out.fill(0);
    out[0] = f / aspect;
    out[5] = f;
    out[11] = -1;
    const nf = 1 / (near - far);
    out[10] = (far + near) * nf;
    out[14] = 2 * far * near * nf;
    return out;
  },
  lookAt(out, eye, center, up) {
    let zx = eye[0] - center[0];
    let zy = eye[1] - center[1];
    let zz = eye[2] - center[2];
    let len = Math.hypot(zx, zy, zz);
    if (len < 1e-8) {
      zz = 1;
    } else {
      zx /= len;
      zy /= len;
      zz /= len;
    }

    let xx = up[1] * zz - up[2] * zy;
    let xy = up[2] * zx - up[0] * zz;
    let xz = up[0] * zy - up[1] * zx;
    len = Math.hypot(xx, xy, xz);
    if (len < 1e-6) {
      // Fallback up vector when looking nearly straight down/up
      const altUpX = 0, altUpY = 0, altUpZ = -1;
      xx = altUpY * zz - altUpZ * zy;
      xy = altUpZ * zx - altUpX * zz;
      xz = altUpX * zy - altUpY * zx;
      len = Math.hypot(xx, xy, xz) || 1;
    }
    xx /= len;
    xy /= len;
    xz /= len;

    const yx = zy * xz - zz * xy;
    const yy = zz * xx - zx * xz;
    const yz = zx * xy - zy * xx;

    out[0] = xx; out[1] = yx; out[2] = zx; out[3] = 0;
    out[4] = xy; out[5] = yy; out[6] = zy; out[7] = 0;
    out[8] = xz; out[9] = yz; out[10] = zz; out[11] = 0;
    out[12] = -(xx * eye[0] + xy * eye[1] + xz * eye[2]);
    out[13] = -(yx * eye[0] + yy * eye[1] + yz * eye[2]);
    out[14] = -(zx * eye[0] + zy * eye[1] + zz * eye[2]);
    out[15] = 1;
    return out;
  },
  fromTranslationRotationScale(out, tx, ty, tz, rx, ry, rz, sx, sy, sz) {
    const cx = Math.cos(rx), srx = Math.sin(rx);
    const cy = Math.cos(ry), sry = Math.sin(ry);
    const cz = Math.cos(rz), srz = Math.sin(rz);

    // R = Ry * Rx * Rz
    const r00 = cy * cz + sry * srx * srz;
    const r01 = cx * srz;
    const r02 = -sry * cz + cy * srx * srz;

    const r10 = -cy * srz + sry * srx * cz;
    const r11 = cx * cz;
    const r12 = sry * srz + cy * srx * cz;

    const r20 = sry * cx;
    const r21 = -srx;
    const r22 = cy * cx;

    out[0] = r00 * sx;
    out[1] = r01 * sx;
    out[2] = r02 * sx;
    out[3] = 0;

    out[4] = r10 * sy;
    out[5] = r11 * sy;
    out[6] = r12 * sy;
    out[7] = 0;

    out[8] = r20 * sz;
    out[9] = r21 * sz;
    out[10] = r22 * sz;
    out[11] = 0;

    out[12] = tx;
    out[13] = ty;
    out[14] = tz;
    out[15] = 1;
    return out;
  }
};

/**
 * Computes dolly-zoom compensated camera matrices so FOV can narrow smoothly
 * from macro perspective (38 deg) to near-orthographic blueprint/isometric (3 deg)
 * while maintaining exact framing size and depth-buffer accuracy.
 */
export function buildDollyCamera(viewOut, projOut, vpOut, eyeOut, params, aspect) {
  const fovRad = clamp(params.fovDeg, 2.6, 65) * DEG2RAD;
  const halfSpan = Math.max(0.08, params.orthoSpan);
  const dist = halfSpan / Math.tan(fovRad * 0.5);

  const pitch = clamp(params.pitch, -1.555, 1.555);
  const yaw = params.yaw;
  const cosP = Math.cos(pitch);

  const dirX = Math.sin(yaw) * cosP;
  const dirY = Math.sin(pitch);
  const dirZ = Math.cos(yaw) * cosP;

  eyeOut[0] = params.targetX + dirX * dist;
  eyeOut[1] = params.targetY + dirY * dist;
  eyeOut[2] = params.targetZ + dirZ * dist;

  // Blend up vector smoothly as pitch approaches zenith (+90 deg) so top-down blueprint stays aligned horizontally
  const zenithBlend = smoothstep(1.15, 1.53, Math.abs(pitch));
  const upX = lerp(0, -Math.sin(yaw), zenithBlend);
  const upY = lerp(1, 0, zenithBlend);
  const upZ = lerp(0, -Math.cos(yaw), zenithBlend);
  const upLen = Math.hypot(upX, upY, upZ) || 1;
  const up = [upX / upLen, upY / upLen, upZ / upLen];

  const center = [params.targetX, params.targetY, params.targetZ];
  Mat4.lookAt(viewOut, eyeOut, center, up);

  const sceneSpan = Math.max(halfSpan * 4.5, params.depthSpan || 30);
  const near = Math.max(0.05, dist - sceneSpan);
  const far = dist + sceneSpan * 1.6;
  Mat4.perspective(projOut, fovRad, aspect, near, far);
  Mat4.multiply(vpOut, projOut, viewOut);
  return dist;
}

/**
 * Projects a 3D world point [x, y, z] through viewProj into 2D CSS viewport pixel coordinates.
 */
export function projectWorldToScreen(worldPt, vpMat, viewportWidth, viewportHeight) {
  const x = worldPt[0], y = worldPt[1], z = worldPt[2];
  const cx = vpMat[0] * x + vpMat[4] * y + vpMat[8] * z + vpMat[12];
  const cy = vpMat[1] * x + vpMat[5] * y + vpMat[9] * z + vpMat[13];
  const cz = vpMat[2] * x + vpMat[6] * y + vpMat[10] * z + vpMat[14];
  const cw = vpMat[3] * x + vpMat[7] * y + vpMat[11] * z + vpMat[15];
  if (cw <= 1e-5) {
    return { x: -9999, y: -9999, ndcZ: 2, visible: false };
  }
  const invW = 1 / cw;
  const ndcX = cx * invW;
  const ndcY = cy * invW;
  const ndcZ = cz * invW;
  return {
    x: (ndcX * 0.5 + 0.5) * viewportWidth,
    y: (0.5 - ndcY * 0.5) * viewportHeight,
    ndcZ,
    visible: ndcZ >= -1.05 && ndcZ <= 1.05
  };
}
