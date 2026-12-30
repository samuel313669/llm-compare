// Hero Model #1: NVIDIA B200 SXM Package with explode layers, NV-HBI twin-die seam, 8 HBM3e towers, and data ribbons.

import { MeshBuilder } from '../gl/core.js';

export function buildB200Package(gl) {
  // Layer 1: Dark organic substrate + corner gold fiducials + perimeter SMD capacitors
  const subB = new MeshBuilder();
  subB.addChamferBox(0, 0, 0, 5.6, 0.24, 4.6, 0.34, [0, 0.2, 0, 0], [3, 0.15, 0, 0], [0, 0, 0, 0]);
  // Inner recessed dark copper contact skirt
  subB.addFrame(0, 0.13, 0, 5.36, 0.04, 4.36, 0.11, [3, 0.28, 0, 0]);
  // Corner gold mounting fiducial collars (4)
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      subB.addCylinder(sx * 2.42, 0.145, sz * 1.92, 0.16, 0.05, 16, [3, 0.4, 0, 0]);
      subB.addCylinder(sx * 2.42, 0.155, sz * 1.92, 0.08, 0.06, 12, [0, 0, 0, 0]);
    }
  }
  // Micro SMD capacitor banks ringing the interposer
  for (let x = -1.9; x <= 1.9; x += 0.24) {
    subB.addBox(x, 0.155, -2.02, 0.12, 0.07, 0.19, [3, 0.2, 0, 0], [5, 0.1, 0, 0]);
    subB.addBox(x, 0.155, 2.02, 0.12, 0.07, 0.19, [3, 0.2, 0, 0], [5, 0.1, 0, 0]);
  }
  for (let z = -1.48; z <= 1.48; z += 0.24) {
    subB.addBox(-2.56, 0.155, z, 0.19, 0.07, 0.12, [3, 0.2, 0, 0], [5, 0.1, 0, 0]);
    subB.addBox(2.56, 0.155, z, 0.19, 0.07, 0.12, [3, 0.2, 0, 0], [5, 0.1, 0, 0]);
  }
  // Array of gold micro-bump pillars underneath the interposer (revealed cleanly when exploded!)
  const pillarB = new MeshBuilder();
  for (let x = -2.1; x <= 2.1; x += 0.35) {
    for (let z = -1.5; z <= 1.5; z += 0.375) {
      pillarB.addCylinder(x, 0.20, z, 0.042, 0.22, 8, [3, 0.45, 0, 0]);
    }
  }

  // Layer 2: CoWoS-L Silicon Interposer
  const intB = new MeshBuilder();
  intB.addChamferBox(0, 0.28, 0, 4.92, 0.13, 3.68, 0.18, [4, 0.92, 0, 0], [3, 0.35, 0, 0], [4, 0.25, 0, 0]);
  // Central LSI silicon stitch ridge directly under the twin-die seam
  intB.addBox(0, 0.35, 0, 0.26, 0.04, 3.0, [10, 1.0, 0, 0], [3, 0.6, 0, 0]);

  // Layer 3: Twin Blackwell Compute Dies + NV-HBI seam bridge + 8 HBM3e towers
  const dieB = new MeshBuilder();
  // Die A (left) — UV maps normally so high-density NV-HBI strip meets center seam x=0
  dieB.addChamferBox(-0.96, 0.44, 0, 1.76, 0.18, 2.94, 0.08, [1, 1.0, 0, 0], [3, 0.3, 0, 0], [1, 0.2, 0, 0]);
  // Die B (right) — build manually inverted X UV so seam edges kiss symmetrically!
  const bStart = dieB.uv.length;
  dieB.addChamferBox(0.96, 0.44, 0, 1.76, 0.18, 2.94, 0.08, [1, 1.0, 0, 0], [3, 0.3, 0, 0], [1, 0.2, 0, 0]);
  for (let i = bStart; i < dieB.uv.length; i += 2) {
    dieB.uv[i] = 1.0 - dieB.uv[i];
  }
  // Subtle micro-stepped architectural crown pads over GPC zones (catches oblique light!)
  for (const dx of [-0.96, 0.96]) {
    for (const row of [-1.02, -0.34, 0.34, 1.02]) {
      for (const col of [-0.52, 0, 0.52]) {
        dieB.addBox(dx + col * 0.88, 0.535, row, 0.34, 0.022, 0.48, [1, 1.15, 0, 0], [3, 0.3, 0, 0]);
      }
    }
  }

  // NV-HBI stitch bridge spanning the exact central seam x = 0
  const seamB = new MeshBuilder();
  seamB.addBox(0, 0.455, 0, 0.16, 0.14, 2.86, [10, 1.35, 0, 0], [10, 1.25, 0, 0]);
  for (let z = -1.32; z <= 1.32; z += 0.18) {
    seamB.addBox(0, 0.532, z, 0.28, 0.018, 0.06, [3, 0.72, 0, 0], [3, 0.5, 0, 0]);
  }

  // 8 HBM3e Memory Stacks (4 left + 4 right, stratified mirror towers)
  const hbmB = new MeshBuilder();
  const hbmZ = [-1.14, -0.38, 0.38, 1.14];
  for (const sx of [-1, 1]) {
    for (let i = 0; i < hbmZ.length; i++) {
      const x = sx * 2.18;
      const z = hbmZ[i];
      // Base copper collar
      hbmB.addBox(x, 0.37, z, 0.50, 0.04, 0.62, [3, 0.55, 0, 0], [3, 0.4, 0, 0]);
      // Stratified HBM silicon tower (tall crisp silhouette)
      hbmB.addChamferBox(x, 0.54, z, 0.44, 0.32, 0.56, 0.04, [2, 1.0, 0, 0], [2, 1.1, 0, 0], [2, 0.4, 0, 0]);
      // Brushed metallic top cap accent
      hbmB.addBox(x, 0.708, z, 0.36, 0.016, 0.48, [9, 0.35, 0, 0], [3, 0.3, 0, 0]);
    }
  }

  // Layer 4: Architectural Perimeter Shroud Frame (seated flush when assembled, glides open when exploded!)
  const lidB = new MeshBuilder();
  lidB.addFrame(0, 0.38, 0, 5.42, 0.50, 4.38, 0.24, [5, 0.22, 0, 0]);
  // Crisp thin burnished bronze upper bevel lip catching gallery rim light
  lidB.addFrame(0, 0.64, 0, 5.36, 0.045, 4.32, 0.14, [3, 0.42, 0, 0]);
  // Outer recessed chamfer skirt
  lidB.addFrame(0, 0.20, 0, 5.50, 0.14, 4.46, 0.12, [5, 0.15, 0, 0]);
  // Twin slim bronze side retention ears echoing industrial SXM hold-down
  for (const sx of [-1, 1]) {
    lidB.addBox(sx * 2.58, 0.36, 0, 0.14, 0.36, 1.38, [3, 0.45, 0, 0], [3, 0.38, 0, 0]);
  }

  // Luminous Data Flow Ribbons: HBM -> interposer -> twin dies -> NV-HBI seam -> return
  const flowB = new MeshBuilder();
  for (const sx of [-1, 1]) {
    for (let i = 0; i < hbmZ.length; i++) {
      const z = hbmZ[i];
      // Inbound HBM -> die (cryo cerulean)
      const ptsIn = [
        [sx * 2.15, 0.52, z - 0.08],
        [sx * 1.85, 0.42, z - 0.08],
        [sx * 1.52, 0.58, z * 0.85],
        [sx * 0.92, 0.58, z * 0.62],
        [sx * 0.14, 0.57, z * 0.42],
      ];
      flowB.addRibbon(ptsIn, 0.032, [0, 1, 0], [0, 0.62, (i * 0.23 + (sx > 0 ? 0.5 : 0)) % 1, 1]);

      // Compute return die -> HBM (burnished gold/amber)
      const ptsOut = [
        [sx * 0.16, 0.56, z * 0.42 + 0.12],
        [sx * 0.96, 0.59, z * 0.72 + 0.12],
        [sx * 1.62, 0.43, z + 0.12],
        [sx * 2.15, 0.50, z + 0.10],
      ];
      flowB.addRibbon(ptsOut, 0.026, [0, 1, 0], [2, 0.48, (i * 0.31 + 0.15) % 1, 1]);
    }

    // Inter-die NV-HBI crossing ribbons (emerald-lime flashing right over x = 0 seam)
    for (let k = -4; k <= 4; k++) {
      const z = k * 0.28;
      const ptsSeam = [
        [-sx * 0.88, 0.565, z],
        [-sx * 0.22, 0.62, z],
        [0, 0.645, z],
        [sx * 0.22, 0.62, z],
        [sx * 0.88, 0.565, z],
      ];
      flowB.addRibbon(ptsSeam, 0.022, [0, 1, 0], [1, 0.85, Math.abs(k) * 0.11 + (sx > 0 ? 0.33 : 0), 1]);
    }
  }

  // Deep interposer side channel glow ribbons (visible on oblique elevation)
  for (let i = -3; i <= 3; i++) {
    const z = i * 0.42;
    const ptsBus = [
      [-2.35, 0.36, z],
      [-1.0, 0.38, z],
      [0, 0.40, z],
      [1.0, 0.38, z],
      [2.35, 0.36, z],
    ];
    flowB.addRibbon(ptsBus, 0.018, [0, 1, 0], [0, 0.55, (i + 3) * 0.14, 1]);
  }

  return {
    layers: [
      { mesh: subB.build(gl), explodeY: -0.95, role: 'substrate' },
      { mesh: pillarB.build(gl), explodeY: -0.35, role: 'pillars' },
      { mesh: intB.build(gl), explodeY: 0.02, role: 'interposer' },
      { mesh: dieB.build(gl), explodeY: 0.42, role: 'dies' },
      { mesh: seamB.build(gl), explodeY: 0.52, role: 'seam' },
      { mesh: hbmB.build(gl), explodeY: 0.72, role: 'hbm' },
      { mesh: lidB.build(gl), explodeY: 1.52, role: 'lid' },
    ],
    flow: flowB.build(gl),
  };
}
