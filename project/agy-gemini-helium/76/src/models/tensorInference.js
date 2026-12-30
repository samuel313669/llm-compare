// Chapter 05: Tensor Core Jacquard Loom + One AI Inference forward-pass sculpture.

import { MeshBuilder } from '../gl/core.js';
import { mulberry32 } from '../math.js';

export function buildTensorInference(gl) {
  const rng = mulberry32(505076);

  // Outer brass loom frame emerging directly from the microscale silicon cell grid
  const loomFrameB = new MeshBuilder();
  loomFrameB.addFrame(0, -0.02, 0, 6.2, 0.14, 4.4, 0.16, [3, 0.65, 0, 0]);
  loomFrameB.addBox(-3.1, 0.12, 0, 0.16, 0.18, 4.56, [5, 0.35, 0, 0], [3, 0.7, 0, 0]);
  loomFrameB.addBox(3.1, 0.12, 0, 0.16, 0.18, 4.56, [5, 0.35, 0, 0], [3, 0.7, 0, 0]);
  loomFrameB.addBox(0, 0.12, -2.2, 6.36, 0.18, 0.16, [5, 0.35, 0, 0], [3, 0.7, 0, 0]);
  loomFrameB.addBox(0, 0.12, 2.2, 6.36, 0.18, 0.16, [5, 0.35, 0, 0], [3, 0.7, 0, 0]);
  // Twin central seam loom heddle bar echoing B200 NV-HBI axis (slender so threads stay unobstructed!)
  loomFrameB.addBox(0, 0.56, 0, 0.036, 0.04, 4.24, [10, 1.35, 0, 0], [10, 1.15, 0, 0]);
  loomFrameB.addBox(0, 0.06, 0, 0.045, 0.06, 4.24, [3, 0.65, 0, 0]);
  for (let z = -1.9; z <= 1.91; z += 0.38) {
    loomFrameB.addBox(0, 0.31, z, 0.022, 0.50, 0.022, [3, 0.72, 0, 0]);
  }
  const loomFrame = loomFrameB.build(gl);

  // Warp (cerulean inputs) & Weft (burnished copper weights) woven in 3D sinusoidal relief
  const loomThreadsB = new MeshBuilder();
  const nWarp = 18;
  const nWeft = 14;
  for (let i = 0; i < nWarp; i++) {
    const z = -1.9 + (i / (nWarp - 1)) * 3.8;
    const pts = [];
    for (let s = 0; s <= 24; s++) {
      const u = s / 24;
      const x = -2.95 + u * 5.9;
      const weave = Math.sin(u * Math.PI * 10 + i * Math.PI) * 0.14;
      pts.push([x, 0.28 + weave, z]);
    }
    loomThreadsB.addRibbon(pts, 0.026, [0, 1, 0], [0, 0.65 + (i % 4) * 0.12, (i * 0.13) % 1, 1]);
  }
  for (let j = 0; j < nWeft; j++) {
    const x = -2.65 + (j / (nWeft - 1)) * 5.3;
    const pts = [];
    for (let s = 0; s <= 20; s++) {
      const u = s / 20;
      const z = -2.05 + u * 4.1;
      const weave = -Math.sin(u * Math.PI * 8 + j * Math.PI) * 0.16;
      pts.push([x, 0.30 + weave, z]);
    }
    loomThreadsB.addRibbon(pts, 0.026, [0, 1, 0], [2, 0.58 + (j % 3) * 0.14, (j * 0.17 + 0.3) % 1, 1]);
  }
  const loomThreads = loomThreadsB.build(gl);

  // Intersection dot-product spark nodes hovering right where warp meets weft
  const sparkCount = nWarp * nWeft;
  const sSeeds = new Float32Array(sparkCount * 3);
  const sParams = new Float32Array(sparkCount * 4);
  let k = 0;
  for (let i = 0; i < nWarp; i++) {
    for (let j = 0; j < nWeft; j++) {
      const x = -2.65 + (j / (nWeft - 1)) * 5.3;
      const z = -1.9 + (i / (nWarp - 1)) * 3.8;
      // Encode directly relative to origin = (0,0,0), spread = (1,1,1) -> use seed normalized
      sSeeds[k * 3 + 0] = x / 6.0 + 0.5;
      sSeeds[k * 3 + 1] = 0.5 + ((i + j) % 2 === 0 ? 0.18 : -0.18);
      sSeeds[k * 3 + 2] = z / 4.4 + 0.5;
      sParams[k * 4 + 0] = 10.0 + rng() * 6.0;
      sParams[k * 4 + 1] = 0.65 + rng() * 0.85;
      sParams[k * 4 + 2] = (i * 0.09 + j * 0.11) % 1;
      sParams[k * 4 + 3] = 2.0; // spark kind
      k++;
    }
  }
  const sparkVao = gl.createVertexArray();
  gl.bindVertexArray(sparkVao);
  const sb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, sb);
  gl.bufferData(gl.ARRAY_BUFFER, sSeeds, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
  const pb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, pb);
  gl.bufferData(gl.ARRAY_BUFFER, sParams, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // One AI Inference forward-pass sculpture:
  // Input token strip (z = -3.8) -> 4 translucent etched computation planes -> crystallized twin-die glyph output (z = +3.8)
  const infPlanesB = new MeshBuilder();
  const planeZs = [-1.8, -0.6, 0.6, 1.8];
  for (let p = 0; p < planeZs.length; p++) {
    const pz = planeZs[p];
    // Thin hollow brass-rimmed glass layer frame
    infPlanesB.addBox(0, 1.35, pz, 4.4, 0.04, 0.05, [3, 0.6, 0, 0]);
    infPlanesB.addBox(0, -0.35, pz, 4.4, 0.04, 0.05, [3, 0.6, 0, 0]);
    infPlanesB.addBox(-2.2, 0.5, pz, 0.04, 1.74, 0.05, [3, 0.6, 0, 0]);
    infPlanesB.addBox(2.2, 0.5, pz, 0.04, 1.74, 0.05, [3, 0.6, 0, 0]);
    // Internal translucent etched architectural wafer sheet
    infPlanesB.addBox(0, 0.5, pz, 4.3, 1.62, 0.015, p % 2 === 0 ? [4, 0.65, 0, 0] : [1, 0.55, 0, 0]);
  }
  // Input 8×2 luminous token tiles (left/back side z = -3.1)
  for (let tx = 0; tx < 8; tx++) {
    for (let ty = 0; ty < 2; ty++) {
      const x = -1.75 + tx * 0.50;
      const y = 0.25 + ty * 0.52;
      infPlanesB.addChamferBox(x, y, -3.05, 0.36, 0.36, 0.12, 0.04, [9, 0.55, 0, 0], [3, 0.6, 0, 0]);
    }
  }
  // Crystallized output sculptural twin-die glyph emblem (front side z = +3.05)
  infPlanesB.addChamferBox(-0.48, 0.52, 3.05, 0.82, 1.24, 0.16, 0.08, [8, 1.35, 0, 0], [3, 0.85, 0, 0]);
  infPlanesB.addChamferBox(0.48, 0.52, 3.05, 0.82, 1.24, 0.16, 0.08, [8, 1.35, 0, 0], [3, 0.85, 0, 0]);
  infPlanesB.addBox(0, 0.52, 3.05, 0.12, 1.18, 0.20, [10, 1.4, 0, 0]);
  const infPlanes = infPlanesB.build(gl);

  // Braided diagonal attention arcs connecting tokens across the 4 computation planes!
  const infFlowB = new MeshBuilder();
  const nArc = 14;
  for (let a = 0; a < nArc; a++) {
    const x0 = -1.8 + (a / (nArc - 1)) * 3.6;
    const y0 = 0.25 + (a % 2) * 0.52;
    const x1 = -1.7 + rng() * 3.4;
    const y1 = 0.15 + rng() * 0.85;
    const x2 = -1.5 + rng() * 3.0;
    const y2 = 0.18 + rng() * 0.78;
    const x3 = (a % 2 === 0 ? -0.45 : 0.45) + (rng() - 0.5) * 0.4;
    const y3 = 0.52 + (rng() - 0.5) * 0.65;
    const pts = [
      [x0, y0, -3.0],
      [x0 * 0.85 + x1 * 0.15, y0 * 0.6 + y1 * 0.4 + 0.12, -1.8],
      [x1, y1, -0.6],
      [x2, y2, 0.6],
      [x2 * 0.35 + x3 * 0.65, y2 * 0.4 + y3 * 0.6 + 0.08, 1.8],
      [x3, y3, 3.0],
    ];
    const colorKind = a % 3 === 0 ? 0 : a % 3 === 1 ? 2 : 1;
    infFlowB.addRibbon(pts, 0.028, [0, 1, 0], [colorKind, 0.62 + rng() * 0.25, rng(), 1]);
  }
  const infFlow = infFlowB.build(gl);

  return {
    loomFrame,
    loomThreads,
    sparks: { vao: sparkVao, count: sparkCount },
    infPlanes,
    infFlow,
  };
}
