// Hero Models #4 & #5: GB200 NVL72 Rack + Instanced Data Center Colonnade + Overhead Power & Cooling Architecture.

import { MeshBuilder, attachInstanceBuffer } from '../gl/core.js';
import { mulberry32 } from '../math.js';

function buildRackGeometry(detailed = true) {
  const b = new MeshBuilder();
  // Base plinth & leveling feet
  b.addChamferBox(0, 0.12, 0, 2.38, 0.24, 2.68, 0.12, [5, 0.15, 0, 0], [5, 0.1, 0, 0]);
  // Top power & liquid manifold header crown
  b.addChamferBox(0, 6.26, 0, 2.38, 0.28, 2.68, 0.12, [5, 0.2, 0, 0], [3, 0.55, 0, 0]);

  // 4 Vertical chamfered anodized steel corner pillars
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      b.addBox(sx * 1.12, 3.19, sz * 1.24, 0.14, 5.92, 0.18, [5, 0.25, 0, 0], [5, 0.2, 0, 0]);
    }
  }
  // Copper side accent rails running vertically (visual signature matching B200 trim)
  for (const sx of [-1, 1]) {
    b.addBox(sx * 1.16, 3.19, 1.18, 0.06, 5.88, 0.06, [3, 0.72, 0, 0]);
  }

  // Exact GB200 NVL72 tray silhouette:
  // Bottom power shelf + 8 lower compute sleds + 9 central NVLink switch trays + 10 upper compute sleds!
  const drawTray = (y, h, isSwitch, idx) => {
    const bodyTag = isSwitch ? [3, 0.62, 0, 0] : [5, 0.85, 0, 0];
    const faceTag = isSwitch ? [3, 0.78, 0, 0] : [5, 0.92, 0, 0];
    b.addBox(0, y, 0.02, 2.08, h, 2.34, [5, 0.2, 0, 0], bodyTag);
    // Recessed crisp faceplate at +Z front
    b.addBox(0, y, 1.21, 1.98, h * 0.86, 0.05, [5, 0.25, 0, 0], faceTag, [5, 0.2, 0, 0]);
    // Tiny emerald phosphor activity slit or copper switch notch
    if (detailed) {
      if (isSwitch) {
        b.addBox(0, y, 1.24, 1.56, h * 0.22, 0.02, [10, 1.1, 0, 0]);
      } else if (idx % 2 === 0 || h > 0.18) {
        b.addBox(0.76, y, 1.24, 0.22, 0.03, 0.02, [8, 1.1, 0, 0]);
        b.addBox(-0.76, y, 1.24, 0.22, 0.03, 0.02, [3, 0.7, 0, 0]);
      }
    }
  };

  // Bottom power shelf
  b.addBox(0, 0.44, 0.02, 2.08, 0.34, 2.34, [3, 0.45, 0, 0], [3, 0.52, 0, 0]);

  let curY = 0.72;
  // 8 lower compute sleds
  for (let i = 0; i < 8; i++) {
    drawTray(curY, 0.17, false, i);
    curY += 0.215;
  }
  curY += 0.06;
  // 9 centered NVLink switch trays (glowing burnished copper-gold belt!)
  for (let i = 0; i < 9; i++) {
    drawTray(curY, 0.115, true, i);
    curY += 0.145;
  }
  curY += 0.06;
  // 10 upper compute sleds
  for (let i = 0; i < 10; i++) {
    drawTray(curY, 0.17, false, i + 8);
    curY += 0.215;
  }

  // Iconic rear braided copper-gold NVLink cable cartridge spine (-Z back wall!)
  const nSpines = detailed ? 10 : 4;
  for (let i = 0; i < nSpines; i++) {
    const x = -0.82 + (i / (nSpines - 1)) * 1.64;
    const arch = 0.14 + Math.sin((i / (nSpines - 1)) * Math.PI) * 0.16;
    const pts = [
      [x, 0.68, -1.24],
      [x, 2.0, -1.24 - arch],
      [x, 3.25, -1.28 - arch * 1.15],
      [x, 4.5, -1.24 - arch],
      [x, 5.95, -1.24],
    ];
    b.addTube(pts, detailed ? 0.036 : 0.055, detailed ? 6 : 4, [3, 0.85, 0, 0]);
  }
  // Horizontal copper bridge headers at top/mid/bottom of rear spine
  b.addBox(0, 3.15, -1.34, 1.98, 0.12, 0.18, [3, 0.72, 0, 0]);

  // Dual Vertical Liquid Cooling Manifolds along rear outer edges!
  // Left = Cryo-Cerulean Supply, Right = Warm Amber-Crimson Return
  b.addTube([[-0.98, 0.18, -1.44], [-0.98, 3.2, -1.44], [-0.98, 6.28, -1.44]], 0.088, detailed ? 8 : 5, [6, 0.95, 0, 0]);
  b.addTube([[0.98, 0.18, -1.44], [0.98, 3.2, -1.44], [0.98, 6.28, -1.44]], 0.088, detailed ? 8 : 5, [7, 0.95, 0, 0]);

  return b;
}

export function buildRackAndHall(gl) {
  // Single Hero NVL72 Rack (detailed for close-up in Ch. 06)
  const heroRackMesh = buildRackGeometry(true).build(gl);

  // Flowing energy & liquid ribbon loops hugging the hero NVL72 rack
  const rackFlowB = new MeshBuilder();
  // Cryo-cerulean supply climbing upward
  rackFlowB.addRibbon([[-0.98, 0.18, -1.56], [-0.98, 3.2, -1.56], [-0.98, 6.32, -1.56]], 0.055, [0, 0, 1], [0, 0.85, 0.0, 1]);
  // Amber-crimson thermal return sweeping upward and away
  rackFlowB.addRibbon([[0.98, 0.18, -1.56], [0.98, 3.2, -1.56], [0.98, 6.32, -1.56]], 0.055, [0, 0, 1], [3, 0.72, 0.5, 1]);
  // Copper power drop from ceiling bus down front side
  rackFlowB.addRibbon([[1.22, 6.6, 0.0], [1.22, 3.4, 0.0], [1.22, 0.44, 0.0]], 0.04, [0, 0, 1], [2, 0.62, 0.25, 1]);
  // Rear NVLink collective pulses flashing between switch belt and top/bottom trays
  for (let i = -3; i <= 3; i++) {
    const x = i * 0.24;
    rackFlowB.addRibbon([[x, 0.75, -1.46], [x, 3.15, -1.58], [x, 5.88, -1.46]], 0.028, [0, 0, 1], [1, 0.92, Math.abs(i) * 0.14, 1]);
  }
  const heroRackFlow = rackFlowB.build(gl);

  // Instanced Data Center Colonnade (28 NVL72 towers facing across a cathedral cold-aisle!)
  const rng = mulberry32(727276);
  const hallRackMesh = buildRackGeometry(false).build(gl);
  const rowsPerSide = 14;
  const rackCount = rowsPerSide * 2;
  const posScale = new Float32Array(rackCount * 4);
  const meta = new Float32Array(rackCount * 4);
  let k = 0;
  for (let r = 0; r < rowsPerSide; r++) {
    const z = 4.0 - r * 3.1;
    // Left wall facing aisle (+X) -> offset outward so rear spine points behind
    posScale[k * 4 + 0] = -4.2;
    posScale[k * 4 + 1] = 0;
    posScale[k * 4 + 2] = z;
    posScale[k * 4 + 3] = 1;
    meta[k * 4 + 0] = r / rowsPerSide;
    meta[k * 4 + 1] = 0.8 + rng() * 0.2;
    meta[k * 4 + 2] = 0;
    meta[k * 4 + 3] = 0;
    k++;

    // Right wall facing aisle (-X)
    posScale[k * 4 + 0] = 4.2;
    posScale[k * 4 + 1] = 0;
    posScale[k * 4 + 2] = z;
    posScale[k * 4 + 3] = 1;
    meta[k * 4 + 0] = (r + 0.5) / rowsPerSide;
    meta[k * 4 + 1] = 0.8 + rng() * 0.2;
    meta[k * 4 + 2] = 1;
    meta[k * 4 + 3] = 0;
    k++;
  }
  attachInstanceBuffer(gl, hallRackMesh, 4, posScale, 4, 1);
  attachInstanceBuffer(gl, hallRackMesh, 5, meta, 4, 1);

  // Overhead cathedral infrastructure: Copper power busways + Thermal return headers + Cold-aisle arches
  const infraB = new MeshBuilder();
  // Overhead power busways spanning full hall length
  for (const sx of [-4.2, 4.2]) {
    infraB.addBox(sx, 7.15, -16.5, 0.36, 0.28, 44.0, [3, 0.82, 0, 0], [3, 0.72, 0, 0]);
    infraB.addTube([[sx * 0.84, 7.65, 5.5], [sx * 0.84, 7.65, -38.0]], 0.14, 6, [7, 0.9, 0, 0]);
    infraB.addTube([[sx * 0.62, 0.16, 5.5], [sx * 0.62, 0.16, -38.0]], 0.11, 6, [6, 0.95, 0, 0]);
  }
  // Sweeping structural steel arches uniting twin rack walls like a cathedral nave
  for (let r = 0; r < 10; r++) {
    const z = 4.0 - r * 4.4;
    const archPts = [];
    for (let s = 0; s <= 12; s++) {
      const a = (s / 12) * Math.PI;
      archPts.push([Math.cos(a) * 4.5, 6.2 + Math.sin(a) * 2.2, z]);
    }
    infraB.addTube(archPts, 0.08, 6, [5, 0.35, 0, 0]);
  }
  const hallInfra = infraB.build(gl);

  // Flowing aisle power, cold-loop & heat-return light ribbons running the whole hall length
  const hallFlowB = new MeshBuilder();
  for (const sx of [-4.2, 4.2]) {
    // Overhead power feeding amber-gold forward
    hallFlowB.addRibbon([[sx, 6.96, 5.0], [sx, 6.96, -16.0], [sx, 6.96, -37.0]], 0.12, [0, 1, 0], [2, 0.55, sx < 0 ? 0.0 : 0.4, 1]);
    // Floor cold supply ribbon cerulean
    hallFlowB.addRibbon([[sx * 0.62, 0.28, 5.0], [sx * 0.62, 0.28, -16.0], [sx * 0.62, 0.28, -37.0]], 0.12, [0, 1, 0], [0, 0.72, sx < 0 ? 0.1 : 0.6, 1]);
    // Ceiling thermal return ribbon warm crimson-amber
    hallFlowB.addRibbon([[sx * 0.84, 7.82, -37.0], [sx * 0.84, 7.82, -16.0], [sx * 0.84, 7.82, 5.0]], 0.16, [0, 1, 0], [3, 0.48, sx < 0 ? 0.2 : 0.7, 1]);
  }
  // Central emerald collective compute wave streaming down the corridor axis
  hallFlowB.addRibbon([[0, 0.08, 5.0], [0, 0.08, -16.0], [0, 0.08, -37.0]], 0.18, [0, 1, 0], [1, 0.85, 0.0, 1]);
  const hallFlow = hallFlowB.build(gl);

  // Obsidian reflective hall floor quad
  const floorB = new MeshBuilder();
  floorB.addQuad([-38, 0, 26], [38, 0, 26], [38, 0, -56], [-38, 0, -56], [0, 1, 0], [0, 0], [1, 0], [1, 1], [0, 1], [0, 0, 0, 0]);
  const floorMesh = floorB.build(gl);

  return {
    heroRack: { mesh: heroRackMesh, flow: heroRackFlow },
    hall: { mesh: hallRackMesh, count: rackCount, infra: hallInfra, flow: hallFlow, floor: floorMesh },
  };
}
