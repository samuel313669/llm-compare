// 体素网格绘制：统一光照、动态点光源、发光、雾与环境反射
import { createProgram, createVoxelMesh } from './gl.js';
import { VOXEL_VS, VOXEL_FS } from './shaders.js';
import { meshVoxelData } from './voxel.js';

export function buildVoxelMesh(gl, grid) {
  const raw = meshVoxelData(grid);
  return {
    opaque: createVoxelMesh(gl, raw.opaque),
    glass: createVoxelMesh(gl, raw.glass),
  };
}

export class VoxelRenderer {
  constructor(gl) {
    this.gl = gl;
    this.prog = createProgram(gl, VOXEL_VS, VOXEL_FS, 'voxel');
    this.lightPos = new Float32Array(16 * 4);
    this.lightCol = new Float32Array(16 * 4);
  }

  begin(cam, env) {
    const gl = this.gl;
    const p = this.prog.use();
    this.cam = cam;
    this.env = env;
    gl.uniformMatrix4fv(p.loc('uViewProj'), false, cam.viewProj);
    gl.uniform3fv(p.loc('uCamPos'), cam.pos);
    const sd = env.sunDir;
    gl.uniform3f(p.loc('uSunDir'), sd[0], sd[1], sd[2]);
    const sunC = env.sunColor || [1.0, 0.84, 0.66];
    gl.uniform3fv(p.loc('uSunColor'), sunC);
    const skyC = env.skyColor || [0.10, 0.16, 0.26];
    gl.uniform3fv(p.loc('uSkyColor'), skyC);
    const gndC = env.groundColor || [0.03, 0.045, 0.075];
    gl.uniform3fv(p.loc('uGroundColor'), gndC);
    const fogC = env.fogColor || [0.012, 0.022, 0.045];
    gl.uniform3fv(p.loc('uFogColor'), fogC);
    gl.uniform1f(p.loc('uFogDensity'), env.fogDensity ?? 0.00005);
    gl.uniform1f(p.loc('uTime'), env.time ?? 0);
    gl.uniform1f(p.loc('uEmitScale'), env.emitScale ?? 1.0);
    gl.uniform1f(p.loc('uEmissivePulse'), env.emissivePulse ?? 0.0);
    // 点光源
    const lights = env.lights || [];
    const n = Math.min(16, lights.length);
    for (let i = 0; i < n; i++) {
      const L = lights[i];
      this.lightPos[i * 4] = L.pos[0]; this.lightPos[i * 4 + 1] = L.pos[1]; this.lightPos[i * 4 + 2] = L.pos[2]; this.lightPos[i * 4 + 3] = L.radius || 300;
      this.lightCol[i * 4] = L.color[0]; this.lightCol[i * 4 + 1] = L.color[1]; this.lightCol[i * 4 + 2] = L.color[2]; this.lightCol[i * 4 + 3] = L.intensity ?? 1;
    }
    gl.uniform4fv(p.loc('uLightPos[0]'), this.lightPos);
    gl.uniform4fv(p.loc('uLightColor[0]'), this.lightCol);
    gl.uniform1i(p.loc('uNumLights'), n);
    this.p = p;
    // 默认状态
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
  }

  draw(mesh, model, o = {}) {
    if (!mesh) return;
    const gl = this.gl;
    const p = this.p;
    gl.uniformMatrix4fv(p.loc('uModel'), false, model);
    gl.uniform1f(p.loc('uHeat'), o.heat ?? 1.0);
    gl.uniform1f(p.loc('uShieldWrap'), o.shieldWrap ?? 0.0);
    gl.uniform1f(p.loc('uAlpha'), o.alpha ?? 1.0);
    gl.uniform1f(p.loc('uRimColorMix'), o.rimColorMix ?? 0.0);
    if (o.emitScale !== undefined) gl.uniform1f(p.loc('uEmitScale'), o.emitScale);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, gl.UNSIGNED_INT, 0);
    gl.bindVertexArray(null);
    if (o.emitScale !== undefined) gl.uniform1f(p.loc('uEmitScale'), this.env.emitScale ?? 1.0);
  }

  drawGlass(mesh, model, o = {}) {
    if (!mesh) return;
    const gl = this.gl;
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    this.draw(mesh, model, { alpha: o.alpha ?? 0.42, ...o });
    gl.depthMask(true);
    gl.disable(gl.BLEND);
  }
}