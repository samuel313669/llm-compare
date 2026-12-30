// 相机：由位置/注视点/视场角生成视图与投影矩阵
import { m4LookAt, m4Perspective, v3, clamp, DEG } from './math.js';

export function makeCamera(state, aspect, near = 2, far = 14000) {
  const pos = state.p;
  const target = state.l;
  const fovDeg = state.fov;
  const fovRad = fovDeg * DEG;
  // 基础基向量
  let fwd = v3.norm(v3.sub(target, pos));
  let right = v3.norm(v3.cross(fwd, [0, 1, 0]));
  if (!isFinite(right[0]) || v3.len(right) < 1e-4) right = [0, 0, 1];
  let up = v3.cross(right, fwd);
  const roll = state.roll || 0;
  if (roll !== 0) {
    const c = Math.cos(roll), s = Math.sin(roll);
    const r2 = [right[0] * c + up[0] * s, right[1] * c + up[1] * s, right[2] * c + up[2] * s];
    const u2 = [up[0] * c - right[0] * s, up[1] * c - right[1] * s, up[2] * c - right[2] * s];
    right = r2; up = u2;
  }
  const view = m4LookAt(pos, target, up);
  const proj = m4Perspective(fovRad, aspect, near, far);
  const viewProj = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      viewProj[c * 4 + r] =
        proj[r] * view[c * 4] + proj[4 + r] * view[c * 4 + 1] + proj[8 + r] * view[c * 4 + 2] + proj[12 + r] * view[c * 4 + 3];
    }
  }
  return {
    pos, target, fov: fovRad, fovDeg, aspect, near, far,
    fwd, right, up, view, proj, viewProj,
    tanHalfFov: Math.tan(fovRad / 2),
  };
}