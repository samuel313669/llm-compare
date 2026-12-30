export function aabbOverlap(a, b) {
  return (
    a.minX < b.maxX &&
    a.maxX > b.minX &&
    a.minZ < b.maxZ &&
    a.maxZ > b.minZ
  );
}

/** 将点从 AABB 内推出，返回修正后的 x,z 与是否碰撞 */
export function resolveCircleAABB(x, z, radius, box) {
  const cx = Math.max(box.minX, Math.min(x, box.maxX));
  const cz = Math.max(box.minZ, Math.min(z, box.maxZ));
  const dx = x - cx;
  const dz = z - cz;
  const d2 = dx * dx + dz * dz;
  if (d2 >= radius * radius || d2 === 0) {
    const inside =
      x > box.minX && x < box.maxX && z > box.minZ && z < box.maxZ;
    if (!inside) return { x, z, hit: false, nx: 0, nz: 0 };
    const toLeft = x - box.minX;
    const toRight = box.maxX - x;
    const toTop = z - box.minZ;
    const toBottom = box.maxZ - z;
    const m = Math.min(toLeft, toRight, toTop, toBottom);
    let nx = 0;
    let nz = 0;
    let nx_ = x;
    let nz_ = z;
    if (m === toLeft) {
      nx_ = box.minX - radius;
      nx = -1;
    } else if (m === toRight) {
      nx_ = box.maxX + radius;
      nx = 1;
    } else if (m === toTop) {
      nz_ = box.minZ - radius;
      nz = -1;
    } else {
      nz_ = box.maxZ + radius;
      nz = 1;
    }
    return { x: nx_, z: nz_, hit: true, nx, nz };
  }
  const d = Math.sqrt(d2);
  const push = radius - d;
  const nx = dx / d;
  const nz = dz / d;
  return {
    x: x + nx * push,
    z: z + nz * push,
    hit: true,
    nx,
    nz,
  };
}

export function vehicleAABB(x, z, yaw, halfW = 1.1, halfL = 2.2) {
  const cos = Math.cos(yaw);
  const sin = Math.sin(yaw);
  const corners = [
    [halfL, halfW],
    [halfL, -halfW],
    [-halfL, halfW],
    [-halfL, -halfW],
  ].map(([lx, lz]) => ({
    x: x + lx * cos - lz * sin,
    z: z + lx * sin + lz * cos,
  }));
  let minX = Infinity;
  let maxX = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;
  for (const c of corners) {
    minX = Math.min(minX, c.x);
    maxX = Math.max(maxX, c.x);
    minZ = Math.min(minZ, c.z);
    maxZ = Math.max(maxZ, c.z);
  }
  return { minX, maxX, minZ, maxZ, cx: x, cz: z };
}