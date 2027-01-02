// 程序化宇宙背景：星野、星云、主光天体、行星弧面
import { createProgram, createFullscreenVAO } from './gl.js';
import { BG_VS, BG_FS } from './shaders.js';

export const SUN_DIR = [0.36, 0.44, 0.82];
export const PLANET_DIR = [0.28, -0.3, -0.9];

export class BackgroundRenderer {
  constructor(gl) {
    this.gl = gl;
    this.prog = createProgram(gl, BG_VS, BG_FS, 'background');
    this.fsVAO = createFullscreenVAO(gl);
  }
  draw(cam, time, opts = {}) {
    const gl = this.gl;
    const p = this.prog.use();
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.uniform3fv(p.loc('uCamFwd'), cam.fwd);
    gl.uniform3fv(p.loc('uCamRight'), cam.right);
    gl.uniform3fv(p.loc('uCamUp'), cam.up);
    gl.uniform1f(p.loc('uTanHalfFov'), cam.tanHalfFov);
    gl.uniform1f(p.loc('uAspect'), cam.aspect);
    gl.uniform1f(p.loc('uTime'), time);
    const sunDir = opts.sunDir || SUN_DIR;
    const sl = Math.hypot(sunDir[0], sunDir[1], sunDir[2]);
    gl.uniform3f(p.loc('uSunDir'), sunDir[0] / sl, sunDir[1] / sl, sunDir[2] / sl);
    const sc = opts.sunColor || [1.0, 0.86, 0.68];
    gl.uniform3fv(p.loc('uSunColor'), sc);
    const planetDir = opts.planetDir || PLANET_DIR;
    gl.uniform3fv(p.loc('uPlanetDir'), planetDir);
    gl.uniform1f(p.loc('uBgGain'), opts.bgGain ?? 1.0);
    gl.uniform1f(p.loc('uNebulaGain'), opts.nebulaGain ?? 1.0);
    gl.bindVertexArray(this.fsVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
    gl.depthMask(true);
    gl.enable(gl.DEPTH_TEST);
  }
}