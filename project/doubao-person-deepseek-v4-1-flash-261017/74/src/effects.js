// 特效渲染：推进尾焰、光束、光条弹道、发光粒子、护盾、体素碎片
// 所有特效在每帧由场景调用 beginFrame -> add* -> flush*，绘制顺序由 flush 控制
import { createProgram, createSimpleMesh, createVoxelMesh } from './gl.js';
import {
  PLUME_VS, PLUME_FS, BEAM_VS, BEAM_FS, STREAK_VS, STREAK_FS,
  SPRITE_VS, SPRITE_FS, SHIELD_VS, SHIELD_FS, DEBRIS_VS, DEBRIS_FS,
} from './shaders.js';

function makeConeMesh(gl) {
  const ts = [0.0, 0.16, 0.52, 1.0];
  const rs = [0.42, 1.0, 0.72, 0.03];
  const seg = 10;
  const pos = [], idx = [];
  for (let i = 0; i < ts.length; i++) {
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pos.push(ts[i], Math.cos(a) * rs[i], Math.sin(a) * rs[i]);
    }
  }
  for (let i = 0; i < ts.length - 1; i++) {
    for (let s = 0; s < seg; s++) {
      const a = i * seg + s, b = i * seg + ((s + 1) % seg);
      const c = (i + 1) * seg + s, d = (i + 1) * seg + ((s + 1) % seg);
      idx.push(a, c, b, b, c, d);
    }
  }
  return createSimpleMesh(gl, { pos, indices: idx, attrs: ['pos'] });
}
function makeCylinderMesh(gl) {
  const seg = 12, rings = 2;
  const pos = [], idx = [];
  // x∈[0,1] 圆柱：用 3 个 x 截面让顶点在中段？不需要，2 截面即可
  for (let r = 0; r < rings; r++) {
    const x = r === 0 ? 0 : 1;
    for (let s = 0; s < seg; s++) {
      const a = (s / seg) * Math.PI * 2;
      pos.push(x, Math.cos(a), Math.sin(a));
    }
  }
  for (let s = 0; s < seg; s++) {
    const a = s, b = (s + 1) % seg, c = seg + s, d = seg + ((s + 1) % seg);
    idx.push(a, c, b, b, c, d);
  }
  return createSimpleMesh(gl, { pos, indices: idx, attrs: ['pos'] });
}
function makeSphereMesh(gl, lat = 16, lon = 24) {
  const pos = [], idx = [];
  for (let i = 0; i <= lat; i++) {
    const th = (i / lat) * Math.PI;
    const y = Math.cos(th), r = Math.sin(th);
    for (let j = 0; j <= lon; j++) {
      const ph = (j / lon) * Math.PI * 2;
      pos.push(r * Math.cos(ph), y, r * Math.sin(ph));
    }
  }
  for (let i = 0; i < lat; i++) {
    for (let j = 0; j < lon; j++) {
      const a = i * (lon + 1) + j, b = a + lon + 1, c = a + 1, d = b + 1;
      idx.push(a, b, c, c, b, d);
    }
  }
  return createSimpleMesh(gl, { pos, indices: idx, attrs: ['pos'] });
}
function makeCubeMesh(gl) {
  // 每个面独立法线
  const faces = [
    [[1, 0, 0], [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5]]],
    [[-1, 0, 0], [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5]]],
    [[0, 1, 0], [[-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5]]],
    [[0, -1, 0], [[-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5]]],
    [[0, 0, 1], [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]]],
    [[0, 0, -1], [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]]],
  ];
  const pos = [], idx = [];
  let n = 0;
  for (const [nrm, vs] of faces) {
    for (const v of vs) { pos.push(v[0], v[1], v[2], nrm[0], nrm[1], nrm[2]); }
    idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
    n += 4;
  }
  return createSimpleMesh(gl, { pos, indices: idx, attrs: ['pos', 'nor'] });
}

// 带实例属性 VAO 的构建
function makeInstanced(gl, basePos, baseIdx, baseSpec, instLayout, maxCount) {
  // baseSpec: [{loc,size}], instLayout: [{loc,size,offsetFloats}], strideFloats
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(basePos), gl.STATIC_DRAW);
  const baseStride = baseSpec.reduce((s, a) => s + a.size, 0);
  for (const a of baseSpec) {
    gl.enableVertexAttribArray(a.loc);
    gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, baseStride * 4, a.offsetFloats * 4);
  }
  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(baseIdx), gl.STATIC_DRAW);
  const instVbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
  gl.bufferData(gl.ARRAY_BUFFER, maxCount * instLayout.strideFloats * 4, gl.DYNAMIC_DRAW);
  for (const a of instLayout.attrs) {
    gl.enableVertexAttribArray(a.loc);
    gl.vertexAttribPointer(a.loc, a.size, gl.FLOAT, false, instLayout.strideFloats * 4, a.offsetFloats * 4);
    gl.vertexAttribDivisor(a.loc, 1);
  }
  gl.bindVertexArray(null);
  return { vao, ibo, instVbo, baseCount: baseIdx.length, maxCount, strideFloats: instLayout.strideFloats };
}

function quadBase(gl, cornerMode = 'unit') {
  const pos = cornerMode === 'streak'
    ? [0, -1, 1, -1, 1, 1, 0, 1]
    : [-1, -1, 1, -1, 1, 1, -1, 1];
  const idx = [0, 1, 2, 0, 2, 3];
  return makeInstanced(gl, pos, idx, [{ loc: 0, size: 2, offsetFloats: 0 }], {
    strideFloats: 16,
    attrs: [
      { loc: 1, size: 3, offsetFloats: 0 },
      { loc: 2, size: 3, offsetFloats: 3 },
      { loc: 3, size: 3, offsetFloats: 6 },
      { loc: 4, size: 4, offsetFloats: 9 },
    ],
  }, cornerMode === 'streak' ? 2048 : 2048);
}

export class EffectsRenderer {
  constructor(gl) {
    this.gl = gl;
    this.progPlume = createProgram(gl, PLUME_VS, PLUME_FS, 'plume');
    this.progBeam = createProgram(gl, BEAM_VS, BEAM_FS, 'beam');
    this.progStreak = createProgram(gl, STREAK_VS, STREAK_FS, 'streak');
    this.progSprite = createProgram(gl, SPRITE_VS, SPRITE_FS, 'sprite');
    this.progShield = createProgram(gl, SHIELD_VS, SHIELD_FS, 'shield');
    this.progDebris = createProgram(gl, DEBRIS_VS, DEBRIS_FS, 'debris');

    // ---- Plumes ---
    const conePos = [];
    const coneIdx = [];
    {
      const ts = [0.0, 0.16, 0.52, 1.0], rs = [0.42, 1.0, 0.72, 0.03], seg = 10;
      for (let i = 0; i < ts.length; i++) for (let s = 0; s < seg; s++) {
        const a = (s / seg) * Math.PI * 2;
        conePos.push(ts[i], Math.cos(a) * rs[i], Math.sin(a) * rs[i]);
      }
      for (let i = 0; i < ts.length - 1; i++) for (let s = 0; s < seg; s++) {
        const a = i * seg + s, b = i * seg + ((s + 1) % seg), c = (i + 1) * seg + s, d = (i + 1) * seg + ((s + 1) % seg);
        coneIdx.push(a, c, b, b, c, d);
      }
    }
    this.plumeInst = makeInstanced(gl, conePos, coneIdx, [{ loc: 0, size: 3, offsetFloats: 0 }], {
      strideFloats: 16,
      attrs: [
        { loc: 1, size: 3, offsetFloats: 0 }, // origin
        { loc: 2, size: 3, offsetFloats: 3 }, // dir
        { loc: 3, size: 3, offsetFloats: 6 }, // color
        { loc: 4, size: 4, offsetFloats: 9 }, // radius,length,intensity,seed
      ],
    }, 1024);
    this.instData = new Float32Array(2048 * 16);
    this.instData2 = new Float32Array(2048 * 16);

    // ---- Beams ---
    const cylPos = [], cylIdx = [];
    {
      const seg = 12;
      for (let r = 0; r < 2; r++) {
        const x = r;
        for (let s = 0; s < seg; s++) {
          const a = (s / seg) * Math.PI * 2;
          cylPos.push(x, Math.cos(a), Math.sin(a));
        }
      }
      for (let s = 0; s < seg; s++) {
        const a = s, b = (s + 1) % seg, c = seg + s, d = seg + ((s + 1) % seg);
        cylIdx.push(a, c, b, b, c, d);
      }
    }
    this.cylMesh = createSimpleMesh(gl, { pos: cylPos, indices: cylIdx, attrs: ['pos'] });

    // ---- Streaks ---
    {
      const pos = [0, -1, 1, -1, 1, 1, 0, 1];
      const idx = [0, 1, 2, 0, 2, 3];
      this.streakInst = makeInstanced(gl, pos, idx, [{ loc: 0, size: 2, offsetFloats: 0 }], {
        strideFloats: 16,
        attrs: [
          { loc: 1, size: 3, offsetFloats: 0 }, // start
          { loc: 2, size: 3, offsetFloats: 3 }, // end
          { loc: 3, size: 3, offsetFloats: 6 }, // color
          { loc: 4, size: 4, offsetFloats: 9 }, // width,intensity,mode,seed
        ],
      }, 2048);
    }
    // ---- Sprites ----
    {
      const pos = [-1, -1, 1, -1, 1, 1, -1, 1];
      const idx = [0, 1, 2, 0, 2, 3];
      this.spriteInst = makeInstanced(gl, pos, idx, [{ loc: 0, size: 2, offsetFloats: 0 }], {
        strideFloats: 12,
        attrs: [
          { loc: 1, size: 3, offsetFloats: 0 }, // pos
          { loc: 2, size: 3, offsetFloats: 3 }, // color
          { loc: 3, size: 4, offsetFloats: 6 }, // size,intensity,shape,seed
        ],
      }, 2048);
    }
    // ---- Debris ---
    {
      const faces = [
        [[1, 0, 0], [[0.5, -0.5, -0.5], [0.5, 0.5, -0.5], [0.5, 0.5, 0.5], [0.5, -0.5, 0.5]]],
        [[-1, 0, 0], [[-0.5, -0.5, 0.5], [-0.5, 0.5, 0.5], [-0.5, 0.5, -0.5], [-0.5, -0.5, -0.5]]],
        [[0, 1, 0], [[-0.5, 0.5, -0.5], [-0.5, 0.5, 0.5], [0.5, 0.5, 0.5], [0.5, 0.5, -0.5]]],
        [[0, -1, 0], [[-0.5, -0.5, 0.5], [-0.5, -0.5, -0.5], [0.5, -0.5, -0.5], [0.5, -0.5, 0.5]]],
        [[0, 0, 1], [[-0.5, -0.5, 0.5], [0.5, -0.5, 0.5], [0.5, 0.5, 0.5], [-0.5, 0.5, 0.5]]],
        [[0, 0, -1], [[0.5, -0.5, -0.5], [-0.5, -0.5, -0.5], [-0.5, 0.5, -0.5], [0.5, 0.5, -0.5]]],
      ];
      const pos = [], idx = [];
      let n = 0;
      for (const [nrm, vs] of faces) {
        for (const v of vs) pos.push(v[0], v[1], v[2], nrm[0], nrm[1], nrm[2]);
        idx.push(n, n + 1, n + 2, n, n + 2, n + 3); n += 4;
      }
      this.debrisInst = makeInstanced(gl, pos, idx, [
        { loc: 0, size: 3, offsetFloats: 0 },
        { loc: 1, size: 3, offsetFloats: 3 },
      ], {
        strideFloats: 16,
        attrs: [
          { loc: 2, size: 3, offsetFloats: 0 }, // pos
          { loc: 3, size: 3, offsetFloats: 3 }, // size
          { loc: 4, size: 3, offsetFloats: 6 }, // axis
          { loc: 5, size: 4, offsetFloats: 9 }, // angle,glow,seed,pad
          { loc: 6, size: 3, offsetFloats: 13 }, // color
        ],
      }, 2048);
    }
    // ---- Shield sphere ---
    {
      const lat = 16, lon = 24, pos = [], idx = [];
      for (let i = 0; i <= lat; i++) {
        const th = (i / lat) * Math.PI, y = Math.cos(th), r = Math.sin(th);
        for (let j = 0; j <= lon; j++) {
          const ph = (j / lon) * Math.PI * 2;
          pos.push(r * Math.cos(ph), y, r * Math.sin(ph));
        }
      }
      for (let i = 0; i < lat; i++) for (let j = 0; j < lon; j++) {
        const a = i * (lon + 1) + j, b = a + lon + 1, c = a + 1, d = b + 1;
        idx.push(a, b, c, c, b, d);
      }
      this.sphereMesh = createSimpleMesh(gl, { pos, indices: idx, attrs: ['pos'] });
    }
    this.beginFrame(0);
  }

  beginFrame(time) {
    this.time = time;
    this.plumes = [];
    this.beams = [];
    this.streaks = [];
    this.sprites = [];
    this.shields = [];
    this.debris = [];
  }

  addPlume(origin, dir, color, radius, length, intensity, seed) {
    this.plumes.push(origin[0], origin[1], origin[2], dir[0], dir[1], dir[2], color[0], color[1], color[2], radius, length, intensity, seed, 0, 0, 0);
  }
  addBeam(start, end, radius, intensity, color, colorHot, pulse = 0) {
    this.beams.push({ start, end, radius, intensity, color, colorHot, pulse });
  }
  addStreak(start, end, color, width, intensity, mode = 0, seed = 0) {
    this.streaks.push(start[0], start[1], start[2], end[0], end[1], end[2], color[0], color[1], color[2], width, intensity, mode, seed, 0, 0, 0);
  }
  addSprite(pos, color, size, intensity, shape = 0, seed = 0) {
    this.sprites.push(pos[0], pos[1], pos[2], color[0], color[1], color[2], size, intensity, shape, seed, 0, 0);
  }
  addDebris(pos, size, axis, angle, color, glow = 0, seed = 0) {
    this.debris.push(pos[0], pos[1], pos[2], size[0], size[1], size[2], axis[0], axis[1], axis[2], angle, glow, seed, 0, color[0], color[1], color[2]);
  }
  addShield(entry) {
    this.shields.push(entry);
  }

  uploadInst(vbo, data, count, strideFloats) {
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
    const n = Math.min(count, Math.floor(data.length / strideFloats));
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, data.subarray(0, n * strideFloats));
  }
  fillInst(dst, src, count, stride) {
    const n = Math.min(count * stride, src.length);
    dst.set(src.length === n ? src : src.slice(0, n));
  }

  flushDebris(cam, env) {
    const gl = this.gl;
    const count = Math.min(2048, Math.floor(this.debris.length / 16));
    if (count <= 0) return;
    const data = this.instData;
    this.fillInst(data, this.debris, count, 16);
    this.uploadInst(this.debrisInst.instVbo, data, count, 16);
    const p = this.progDebris.use();
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.CULL_FACE);
    gl.uniformMatrix4fv(p.loc('uViewProj'), false, cam.viewProj);
    gl.uniform3fv(p.loc('uCamPos'), cam.pos);
    gl.uniform3fv(p.loc('uSunDir'), env.sunDir);
    gl.uniform3fv(p.loc('uSunColor'), env.sunColor || [1, 0.85, 0.68]);
    gl.uniform3fv(p.loc('uSkyColor'), env.skyColor || [0.12, 0.18, 0.28]);
    gl.uniform3fv(p.loc('uGroundColor'), env.groundColor || [0.04, 0.05, 0.08]);
    gl.bindVertexArray(this.debrisInst.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, this.debrisInst.baseCount, gl.UNSIGNED_INT, 0, count);
    gl.bindVertexArray(null);
  }

  flushAdditive(cam, opts = {}) {
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    const time = this.time;

    // 1) 护盾（先画，让后面的尾焰/爆炸叠加其上）
    if (this.shields.length > 0) {
      const p = this.progShield.use();
      gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
      gl.uniformMatrix4fv(p.loc('uViewProj'), false, cam.viewProj);
      gl.uniform3fv(p.loc('uCamPos'), cam.pos);
      gl.uniform1f(p.loc('uTime'), time);
      gl.bindVertexArray(this.sphereMesh.vao);
      for (const s of this.shields) {
        gl.uniformMatrix4fv(p.loc('uModel'), false, s.matrix);
        gl.uniform3fv(p.loc('uRadii'), s.radii);
        gl.uniform1f(p.loc('uOpacity'), s.opacity);
        gl.uniform1f(p.loc('uActivate'), s.activate);
        gl.uniform1f(p.loc('uPhase'), s.phase || 0);
        gl.uniform1f(p.loc('uWave'), s.wave ?? 1);
        gl.uniform3fv(p.loc('uColorA'), s.colorA || [0.16, 0.62, 1.0]);
        gl.uniform3fv(p.loc('uColorB'), s.colorB || [0.72, 0.96, 1.0]);
        gl.drawElements(gl.TRIANGLES, this.sphereMesh.count, gl.UNSIGNED_INT, 0);
      }
      gl.bindVertexArray(null);
      gl.disable(gl.CULL_FACE);
    }

    // 2) 推进尾焰
    const pCount = Math.min(1024, Math.floor(this.plumes.length / 16));
    if (pCount > 0) {
      const data = this.instData2;
      this.fillInst(data, this.plumes, pCount, 16);
      this.uploadInst(this.plumeInst.instVbo, data, pCount, 16);
      const p = this.progPlume.use();
      gl.uniformMatrix4fv(p.loc('uViewProj'), false, cam.viewProj);
      gl.uniform1f(p.loc('uTime'), time);
      gl.uniform1f(p.loc('uLayer'), opts.plumeLayer ?? 0);
      gl.bindVertexArray(this.plumeInst.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.plumeInst.baseCount, gl.UNSIGNED_INT, 0, pCount);
      gl.bindVertexArray(null);
    }

    // 3) 光束
    if (this.beams.length > 0) {
      const p = this.progBeam.use();
      gl.uniformMatrix4fv(p.loc('uViewProj'), false, cam.viewProj);
      gl.uniform1f(p.loc('uTime'), time);
      gl.bindVertexArray(this.cylMesh.vao);
      for (const b of this.beams) {
        gl.uniform3fv(p.loc('uStart'), b.start);
        gl.uniform3fv(p.loc('uEnd'), b.end);
        // 外层辉光、中层、亮核
        const layers = [
          { r: b.radius * 3.4, i: b.intensity * 0.36, c: b.color, hot: b.color, pulse: b.pulse },
          { r: b.radius * 1.65, i: b.intensity * 0.95, c: b.color, hot: b.color, pulse: b.pulse * 0.8 },
          { r: b.radius * 0.62, i: b.intensity * 1.65, c: b.colorHot, hot: [1, 0.97, 0.88], pulse: 1.0 },
        ];
        for (const L of layers) {
          gl.uniform1f(p.loc('uRadius'), L.r);
          gl.uniform3fv(p.loc('uColor'), L.c);
          gl.uniform3fv(p.loc('uColorHot'), L.hot);
          gl.uniform1f(p.loc('uIntensity'), L.i);
          gl.uniform1f(p.loc('uPulse'), L.pulse);
          gl.drawElements(gl.TRIANGLES, this.cylMesh.count, gl.UNSIGNED_INT, 0);
        }
      }
      gl.bindVertexArray(null);
    }

    // 4) 光条 / 弹道 / 全息线
    const sCount = Math.min(2048, Math.floor(this.streaks.length / 16));
    if (sCount > 0) {
      const data = this.instData;
      this.fillInst(data, this.streaks, sCount, 16);
      this.uploadInst(this.streakInst.instVbo, data, sCount, 16);
      const p = this.progStreak.use();
      gl.uniformMatrix4fv(p.loc('uView'), false, cam.view);
      gl.uniformMatrix4fv(p.loc('uProj'), false, cam.proj);
      gl.uniform1f(p.loc('uTime'), time);
      gl.bindVertexArray(this.streakInst.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.streakInst.baseCount, gl.UNSIGNED_INT, 0, sCount);
      gl.bindVertexArray(null);
    }

    // 5) 发光粒子 / 耀斑
    const spCount = Math.min(2048, Math.floor(this.sprites.length / 12));
    if (spCount > 0) {
      const data = this.instData;
      this.fillInst(data, this.sprites, spCount, 12);
      this.uploadInst(this.spriteInst.instVbo, data, spCount, 12);
      const p = this.progSprite.use();
      gl.uniformMatrix4fv(p.loc('uView'), false, cam.view);
      gl.uniformMatrix4fv(p.loc('uProj'), false, cam.proj);
      gl.uniform1f(p.loc('uTime'), time);
      gl.bindVertexArray(this.spriteInst.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, this.spriteInst.baseCount, gl.UNSIGNED_INT, 0, spCount);
      gl.bindVertexArray(null);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}