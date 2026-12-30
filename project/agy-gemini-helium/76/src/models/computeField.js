// Deep-scale compute core array (2,048 instanced 3D compute pillars + descending task monolith + ballistic shards).

import { MeshBuilder, attachInstanceBuffer } from '../gl/core.js';
import { mulberry32 } from '../math.js';

export function buildComputeField(gl) {
  const rng = mulberry32(204876);

  // Base silicon pillar geometry (instanced 2,048× across GPC street districts!)
  const pillarB = new MeshBuilder();
  pillarB.addChamferBox(0, 0.08, 0, 0.145, 0.16, 0.145, 0.018, [8, 1.0, 0, 0], [5, 0.4, 0, 0], [0, 0, 0, 0]);
  const mesh = pillarB.build(gl);

  // 64 × 32 grid grouped with visible architectural GPC avenues (echoing die atlas!)
  const cols = 64;
  const rows = 32;
  const count = cols * rows;
  const posScale = new Float32Array(count * 4);
  const meta = new Float32Array(count * 4);

  let k = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      // Group gaps create city-like GPC neighborhoods & central twin-die canyon!
      const gx = Math.floor(c / 8);
      const gz = Math.floor(r / 8);
      const seamGap = c >= 32 ? 0.55 : -0.55;
      const x = (c - cols * 0.5 + 0.5) * 0.195 + (gx - 3.5) * 0.22 + seamGap * 0.6;
      const z = (r - rows * 0.5 + 0.5) * 0.195 + (gz - 1.5) * 0.28;
      const baseH = 0.65 + rng() * 0.9;
      posScale[k * 4 + 0] = x;
      posScale[k * 4 + 1] = 0.0;
      posScale[k * 4 + 2] = z;
      posScale[k * 4 + 3] = baseH;

      meta[k * 4 + 0] = rng();
      meta[k * 4 + 1] = 0.35 + rng() * 0.65;
      meta[k * 4 + 2] = c / cols;
      meta[k * 4 + 3] = 0; // use shader mode 1
      k++;
    }
  }
  attachInstanceBuffer(gl, mesh, 4, posScale, 4, 1);
  attachInstanceBuffer(gl, mesh, 5, meta, 4, 1);

  // Descending Task Monolith Slab (shatters into distributed shards over the compute grid)
  const slabB = new MeshBuilder();
  slabB.addChamferBox(0, 0, 0, 1.55, 0.24, 1.55, 0.16, [8, 1.3, 0, 0], [3, 0.8, 0, 0], [8, 1.0, 0, 0]);
  slabB.addFrame(0, 0.02, 0, 1.72, 0.12, 1.72, 0.08, [3, 0.9, 0, 0]);
  const slabMesh = slabB.build(gl);

  // Architectural baseplate plinth mirroring the B200 die beneath the compute city
  const plateB = new MeshBuilder();
  plateB.addBox(-3.9, -0.06, 0, 6.8, 0.08, 7.6, [4, 0.75, 0, 0], [3, 0.4, 0, 0]);
  plateB.addBox(3.9, -0.06, 0, 6.8, 0.08, 7.6, [4, 0.75, 0, 0], [3, 0.4, 0, 0]);
  plateB.addBox(0, -0.04, 0, 0.56, 0.10, 7.4, [10, 1.3, 0, 0], [10, 1.1, 0, 0]);
  const plateMesh = plateB.build(gl);

  // Street avenue light streams threading between GPC districts (HBM → cache → core)
  const flowB = new MeshBuilder();
  for (let i = -3; i <= 3; i++) {
    const z = i * 1.15;
    flowB.addRibbon(
      [[-7.6, 0.06, z], [-3.8, 0.07, z], [0, 0.10, z], [3.8, 0.07, z], [7.6, 0.06, z]],
      0.045,
      [0, 1, 0],
      [i % 2 === 0 ? 0 : 2, 0.55 + Math.abs(i) * 0.06, (i + 3) * 0.17, 1]
    );
  }
  for (const sx of [-5.8, -2.1, 2.1, 5.8]) {
    flowB.addRibbon(
      [[sx, 0.08, -4.0], [sx, 0.08, 0], [sx, 0.08, 4.0]],
      0.04,
      [0, 1, 0],
      [1, 0.72, Math.abs(sx) * 0.13, 1]
    );
  }
  const flowMesh = flowB.build(gl);

  // Ballistic task-shattering GPU shard particles (520 shards!)
  const pCount = 520;
  const seeds = new Float32Array(pCount * 3);
  const params = new Float32Array(pCount * 4);
  for (let i = 0; i < pCount; i++) {
    seeds[i * 3 + 0] = rng();
    seeds[i * 3 + 1] = rng();
    seeds[i * 3 + 2] = rng();
    params[i * 4 + 0] = 6.0 + rng() * 11.0; // size
    params[i * 4 + 1] = 0.8 + rng() * 1.4;  // speed
    params[i * 4 + 2] = rng();              // phase
    params[i * 4 + 3] = 1.0;                // kind: shard
  }
  const shardVao = gl.createVertexArray();
  gl.bindVertexArray(shardVao);
  const sb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sb);
  gl.bufferData(gl.ARRAY_BUFFER, seeds, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const pb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pb);
  gl.bufferData(gl.ARRAY_BUFFER, params, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  return {
    pillars: { mesh, count },
    slab: slabMesh,
    plate: plateMesh,
    flow: flowMesh,
    shards: { vao: shardVao, count: pCount },
  };
}
