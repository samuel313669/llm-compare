// Hero Models #2 & #3: HGX/DGX B200 8-GPU Courtyard + GB200 Superchip Sled (Grace CPU + 2× Blackwell B200).

import { MeshBuilder } from '../gl/core.js';

function stampMiniB200(b, cx, cy, cz, scale = 1.0) {
  const s = scale;
  // Substrate
  b.addChamferBox(cx, cy, cz, 2.2 * s, 0.12 * s, 1.8 * s, 0.12 * s, [0, 0.2, 0, 0], [3, 0.2, 0, 0]);
  // Interposer
  b.addBox(cx, cy + 0.09 * s, cz, 1.92 * s, 0.06 * s, 1.48 * s, [4, 0.85, 0, 0], [3, 0.3, 0, 0]);
  // Twin Blackwell dies
  b.addChamferBox(cx - 0.38 * s, cy + 0.16 * s, cz, 0.68 * s, 0.08 * s, 1.15 * s, 0.03 * s, [1, 1.0, 0, 0], [3, 0.3, 0, 0]);
  b.addChamferBox(cx + 0.38 * s, cy + 0.16 * s, cz, 0.68 * s, 0.08 * s, 1.15 * s, 0.03 * s, [1, 1.0, 0, 0], [3, 0.3, 0, 0]);
  // NV-HBI seam
  b.addBox(cx, cy + 0.17 * s, cz, 0.07 * s, 0.08 * s, 1.12 * s, [10, 1.25, 0, 0]);
  // 8 HBM3e towers (4 left, 4 right)
  for (const sx of [-1, 1]) {
    for (const zi of [-0.42, -0.14, 0.14, 0.42]) {
      b.addBox(cx + sx * 0.86 * s, cy + 0.19 * s, cz + zi * s, 0.18 * s, 0.14 * s, 0.22 * s, [2, 1.0, 0, 0], [2, 1.0, 0, 0]);
    }
  }
  // Copper bezel frame
  b.addFrame(cx, cy + 0.18 * s, cz, 2.12 * s, 0.05 * s, 1.72 * s, 0.08 * s, [3, 0.45, 0, 0]);
}

export function buildPlatforms(gl) {
  // ---- Model #2: HGX / DGX B200 8-GPU Courtyard ----
  const hgxB = new MeshBuilder();
  // Dark beveled baseboard
  hgxB.addChamferBox(0, -0.16, 0, 11.4, 0.32, 7.6, 0.32, [0, 0.28, 0, 0], [5, 0.28, 0, 0]);
  hgxB.addFrame(0, 0.02, 0, 11.1, 0.06, 7.3, 0.18, [3, 0.48, 0, 0]);

  const gpuCoords = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col < 4; col++) {
      const gx = -3.75 + col * 2.50;
      const gz = row === 0 ? -2.02 : 2.02;
      stampMiniB200(hgxB, gx, 0.08, gz, 0.96);
      gpuCoords.push([gx, gz]);
    }
  }

  // Central spine of 4 NVSwitch ASICs linking all 8 GPUs all-to-all!
  for (let col = 0; col < 4; col++) {
    const sx = -3.0 + col * 2.0;
    hgxB.addChamferBox(sx, 0.10, 0, 1.15, 0.16, 1.12, 0.08, [3, 0.65, 0, 0], [3, 0.45, 0, 0]);
    hgxB.addBox(sx, 0.19, 0, 0.72, 0.03, 0.72, [9, 0.45, 0, 0]);
  }

  // Diagonal brass NVLink PCB bridge bars uniting front/back ranks through the switch corridor
  const hgxFlowB = new MeshBuilder();
  for (let g = 0; g < gpuCoords.length; g++) {
    const [gx, gz] = gpuCoords[g];
    for (let s = 0; s < 4; s++) {
      const sx = -3.0 + s * 2.0;
      const pts = [
        [gx, 0.26, gz * 0.62],
        [(gx + sx) * 0.5, 0.34 + (s % 2) * 0.05, gz * 0.30],
        [sx, 0.26, 0],
      ];
      hgxFlowB.addRibbon(pts, 0.025, [0, 1, 0], [s % 2 === 0 ? 2 : 1, 0.68, (g * 0.13 + s * 0.21) % 1, 1]);
    }
  }
  // Gold outer halo gather bus across the 4 NVSwitches
  hgxFlowB.addRibbon([[-4.2, 0.34, 0], [-1.4, 0.36, 0], [1.4, 0.36, 0], [4.2, 0.34, 0]], 0.055, [0, 1, 0], [2, 0.85, 0, 1]);

  // ---- Model #3: GB200 Superchip Sled (Grace CPU + 2× B200 GPUs + NVLink-C2C + Liquid Cold-Plates) ----
  const gbB = new MeshBuilder();
  // Heavy brushed graphite chassis sled
  gbB.addChamferBox(0, -0.14, 0, 8.8, 0.26, 4.6, 0.24, [5, 0.25, 0, 0], [3, 0.35, 0, 0]);
  gbB.addFrame(0, 0.02, 0, 8.5, 0.08, 4.3, 0.14, [3, 0.45, 0, 0]);

  // Left & Right Blackwell B200 packages
  stampMiniB200(gbB, -2.55, 0.08, 0, 1.12);
  stampMiniB200(gbB, 2.55, 0.08, 0, 1.12);

  // Center brushed silver-anodized Grace CPU monolith!
  gbB.addChamferBox(0, 0.18, 0, 1.95, 0.32, 2.38, 0.12, [9, 0.55, 0, 0], [5, 0.4, 0, 0]);
  gbB.addFrame(0, 0.35, 0, 1.72, 0.04, 2.12, 0.08, [3, 0.55, 0, 0]);
  // Subtle micro-fin vents on Grace cap
  for (let z = -0.82; z <= 0.82; z += 0.20) {
    gbB.addBox(0, 0.37, z, 1.38, 0.03, 0.06, [5, 0.35, 0, 0]);
  }

  // Wide NVLink-C2C coherent metallic bus bridges linking Grace <-> both B200s
  for (const sx of [-1, 1]) {
    for (const z of [-0.62, -0.20, 0.20, 0.62]) {
      gbB.addBox(sx * 1.18, 0.22, z, 0.62, 0.06, 0.16, [3, 0.72, 0, 0], [10, 0.8, 0, 0]);
    }
  }

  // Curving Cryo-Cerulean Supply (front) & Warm Copper-Amber Return (back) cooling pipes
  const supplyPts = [
    [-4.08, 0.28, -1.58],
    [-2.55, 0.36, -1.46],
    [0.0, 0.42, -1.54],
    [2.55, 0.36, -1.46],
    [4.08, 0.28, -1.58],
  ];
  const returnPts = [
    [-4.08, 0.28, 1.58],
    [-2.55, 0.36, 1.46],
    [0.0, 0.42, 1.54],
    [2.55, 0.36, 1.46],
    [4.08, 0.28, 1.58],
  ];
  gbB.addTube(supplyPts, 0.088, 10, [6, 0.8, 0, 0]);
  gbB.addTube(returnPts, 0.088, 10, [7, 0.8, 0, 0]);

  const gbFlowB = new MeshBuilder();
  for (const z of [-0.62, -0.20, 0.20, 0.62]) {
    gbFlowB.addRibbon([[-2.55, 0.31, z], [-1.18, 0.31, z], [0, 0.39, z], [1.18, 0.31, z], [2.55, 0.31, z]], 0.024, [0, 1, 0], [1, 0.72, Math.abs(z) * 0.5, 1]);
  }
  gbFlowB.addTube(supplyPts.map(([x, y, z]) => [x, y + 0.105, z]), 0.022, 6, [0, 0.9, 0.1, 1]);
  gbFlowB.addTube(returnPts.map(([x, y, z]) => [x, y + 0.105, z]), 0.022, 6, [3, 0.82, 0.4, 1]);

  return {
    hgx: { mesh: hgxB.build(gl), flow: hgxFlowB.build(gl) },
    gb200: { mesh: gbB.build(gl), flow: gbFlowB.build(gl) },
  };
}
