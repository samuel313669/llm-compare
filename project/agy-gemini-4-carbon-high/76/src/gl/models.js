/**
 * Five Nested Multi-Scale Procedural 3D Architectural Hardware Sculptures:
 * 1. B200 CoWoS-L Package (BGA, Substrate+MLCCs, Interposer, Twin Dies+NV-HBI, 8x 12-Hi HBM3e, Stiffener Lid)
 * 2. 4,096 Hardware-Instanced Compute Unit Micro-Cathedrals + Polyhedral Task Crystal
 * 3. Tensor Core Optical Jacquard Loom & 6-Stratum AI Inference Lattice (crystallizing '光')
 * 4. GB200 Grace Blackwell Superchip & 8-GPU HGX Compute Tray
 * 5. GB200 NVL72 Full Liquid-Cooled Rack (18 Compute + 9 Switch Trays, Copper Spine, Busbar, Manifolds) & Datacenter Hall
 */

import { MeshBuilder, FilamentBuilder } from './geometry.js';
import { mulberry32, lerp } from '../core/math.js';

// Material Tags matching SOLID_FS
const MAT_SUBSTRATE = 0;
const MAT_INTERPOSER = 1;
const MAT_SILICON_DIE = 2;
const MAT_HBM_STACK = 3;
const MAT_COPPER_GOLD = 4;
const MAT_NICKEL_FRAME = 5;
const MAT_COOLANT_PIPE = 6;

const COL_SUBSTRATE = [0.06, 0.10, 0.085];
const COL_INTERPOSER = [0.09, 0.105, 0.12];
const COL_SILICON = [0.08, 0.09, 0.105];
const COL_HBM = [0.09, 0.105, 0.12];
const COL_GOLD = [0.88, 0.68, 0.34];
const COL_COPPER = [0.80, 0.47, 0.24];
const COL_NICKEL = [0.24, 0.26, 0.28];
const COL_DARK_STEEL = [0.11, 0.125, 0.14];
const COL_COOL_CYAN = [0.24, 0.72, 0.66];
const COL_WARM_RETURN = [0.86, 0.44, 0.20];

// HBM3e 8-stack canonical positions around the Twin Blackwell Dies
export const HBM_POSITIONS = [
  [-1.58, -0.84], [-1.58, -0.28], [-1.58, 0.28], [-1.58, 0.84],
  [ 1.58, -0.84], [ 1.58, -0.28], [ 1.58, 0.28], [ 1.58, 0.84]
];

/**
 * Generates points along the strokes of the calligraphic glyph '光' (Light) in [-1,1]^2
 * for the Chapter VI AI Inference crystallization output constellation.
 */
function sampleGlyphGuangPoints(count, rand) {
  // 6 strokes of 光 in normalized plane (x right, z down)
  const strokes = [
    [[0.00, -0.82], [0.00, -0.24]],                 // Central vertical top pillar
    [[-0.52, -0.66], [-0.26, -0.40]],               // Left radiant dot
    [[0.54, -0.68], [0.25, -0.40]],                 // Right radiant slash
    [[-0.78, -0.22], [0.78, -0.22]],                // Horizon beam
    [[-0.18, -0.20], [-0.36, 0.36], [-0.74, 0.78]], // Left sweeping leg
    [[0.16, -0.20], [0.18, 0.62], [0.46, 0.74], [0.76, 0.72], [0.76, 0.46]] // Right hooked leg
  ];

  const pts = [];
  for (let i = 0; i < count; i++) {
    const s = strokes[i % strokes.length];
    const segCount = s.length - 1;
    const rawT = rand();
    const segF = rawT * segCount;
    const segIdx = Math.min(segCount - 1, Math.floor(segF));
    const localT = segF - segIdx;
    const p0 = s[segIdx];
    const p1 = s[segIdx + 1];
    const jitterX = (rand() - 0.5) * 0.055;
    const jitterZ = (rand() - 0.5) * 0.055;
    pts.push([
      lerp(p0[0], p1[0], localT) + jitterX,
      lerp(p0[1], p1[1], localT) + jitterZ
    ]);
  }
  return pts;
}

export function buildAllSceneModels(gl) {
  const rand = mulberry32(20076);

  // =========================================================================
  // 1. B200 CoWoS-L PACKAGE (6 Animatable Structural Layers)
  // =========================================================================

  // 1A. Underside BGA Solder Ball Matrix
  const bgaMb = new MeshBuilder();
  for (let ix = -6; ix <= 6; ix++) {
    for (let iz = -5; iz <= 5; iz++) {
      // Leave central die-backside capacitor pocket just like real datacenter BGA packages
      if (Math.abs(ix) <= 1 && Math.abs(iz) <= 1) continue;
      bgaMb.addSolderSphere(ix * 0.30, -0.21, iz * 0.28, 0.055, COL_GOLD, MAT_COPPER_GOLD);
    }
  }
  const bgaMesh = bgaMb.upload(gl);

  // 1B. Organic Package Substrate + 52 Perimeter MLCC Decoupling Capacitors
  const subMb = new MeshBuilder();
  subMb.addChamferBox(0, -0.11, 0, 4.36, 0.13, 3.48, 0.03, COL_SUBSTRATE, MAT_SUBSTRATE);
  // Corner gold fiducial triangles / pads
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      subMb.addBox(sx * 1.98, -0.04, sz * 1.54, 0.16, 0.015, 0.16, COL_GOLD, MAT_COPPER_GOLD);
    }
  }
  // Perimeter MLCC decoupling capacitors
  for (let i = -7; i <= 7; i++) {
    const x = i * 0.24;
    for (const sz of [-1.48, 1.48]) {
      subMb.addBox(x, -0.02, sz, 0.11, 0.05, 0.06, COL_NICKEL, MAT_NICKEL_FRAME);
      subMb.addBox(x - 0.045, -0.02, sz, 0.025, 0.052, 0.064, COL_GOLD, MAT_COPPER_GOLD);
      subMb.addBox(x + 0.045, -0.02, sz, 0.025, 0.052, 0.064, COL_GOLD, MAT_COPPER_GOLD);
    }
  }
  for (let i = -5; i <= 5; i++) {
    const z = i * 0.24;
    for (const sx of [-1.96, 1.96]) {
      subMb.addBox(sx, -0.02, z, 0.06, 0.05, 0.11, COL_NICKEL, MAT_NICKEL_FRAME);
      subMb.addBox(sx, -0.02, z - 0.045, 0.064, 0.052, 0.025, COL_GOLD, MAT_COPPER_GOLD);
      subMb.addBox(sx, -0.02, z + 0.045, 0.064, 0.052, 0.025, COL_GOLD, MAT_COPPER_GOLD);
    }
  }
  const substrateMesh = subMb.upload(gl);

  // 1C. CoWoS-L Interposer + Embedded LSI Silicon Bridges (NV-HBI & HBM Bridges)
  const intMb = new MeshBuilder();
  intMb.addChamferBox(0, -0.015, 0, 3.68, 0.06, 2.76, 0.02, COL_INTERPOSER, MAT_INTERPOSER);
  // Central NV-HBI Embedded Local Silicon Interconnect bridge bar spanning the seam
  intMb.addBox(0, 0.018, 0, 0.18, 0.018, 2.16, COL_GOLD, MAT_COPPER_GOLD);
  // 8 HBM-to-Die LSI bridges
  for (const [hx, hz] of HBM_POSITIONS) {
    const bridgeX = hx > 0 ? 1.35 : -1.35;
    intMb.addBox(bridgeX, 0.018, hz, 0.18, 0.015, 0.36, COL_COPPER, MAT_COPPER_GOLD);
  }
  const interposerMesh = intMb.upload(gl);

  // 1D. Twin Reticle-Limit Blackwell Compute Dies (Die West & Die East)
  const dieMb = new MeshBuilder();
  dieMb.addChamferBox(-0.68, 0.075, 0, 1.27, 0.115, 2.22, 0.018, COL_SILICON, MAT_SILICON_DIE);
  dieMb.addChamferBox( 0.68, 0.075, 0, 1.27, 0.115, 2.22, 0.018, COL_SILICON, MAT_SILICON_DIE);
  // Fine gold NV-HBI micro-bump seam teeth along facing inner edges (x = ±0.042)
  for (let i = -18; i <= 18; i++) {
    const z = i * 0.056;
    dieMb.addBox(0, 0.045, z, 0.088, 0.026, 0.026, COL_GOLD, MAT_COPPER_GOLD);
  }
  const diesMesh = dieMb.upload(gl);

  // 1E. 8 Stacks of 12-Hi HBM3e Memory
  const hbmMb = new MeshBuilder();
  for (const [hx, hz] of HBM_POSITIONS) {
    // Base buffer logic die
    hbmMb.addBox(hx, 0.028, hz, 0.36, 0.024, 0.46, COL_GOLD, MAT_COPPER_GOLD);
    // 12-Hi DRAM silicon cube
    hbmMb.addChamferBox(hx, 0.105, hz, 0.34, 0.135, 0.44, 0.015, COL_HBM, MAT_HBM_STACK);
  }
  const hbmMesh = hbmMb.upload(gl);

  // 1F. Precision Machined Nickel-Plated Copper Stiffener Frame / Lid
  const lidMb = new MeshBuilder();
  lidMb.addHollowFrame(0, 0.08, 0, 4.24, 3.36, 0.30, 0.28, 0.20, COL_NICKEL, MAT_NICKEL_FRAME);
  // Protective upper thermal window frame crossbars
  lidMb.addHollowFrame(0, 0.19, 0, 3.84, 2.94, 0.14, 0.14, 0.04, COL_NICKEL, MAT_NICKEL_FRAME);
  const lidMesh = lidMb.upload(gl);

  // 1G. Package Structural Data Rivers & NV-HBI Seam Filaments
  const pkgFil = new FilamentBuilder();
  // Category 0: 28 Bidirectional NV-HBI Cross-Die Seam Filaments
  for (let i = 0; i < 28; i++) {
    const z = lerp(-1.02, 1.02, i / 27);
    const y = 0.138;
    pkgFil.addQuadraticRibbon(
      [-0.42, y, z],
      [0.0, y + 0.025, z],
      [0.42, y, z],
      8,
      0.014,
      [0, 1, 0],
      (i * 0.137) % 1,
      0
    );
  }
  // Category 1 & 2: HBM3e -> Interposer -> L2 Cache Boulevard -> Compute Districts -> Return!
  HBM_POSITIONS.forEach(([hx, hz], stackIdx) => {
    const side = Math.sign(hx);
    for (let lane = 0; lane < 5; lane++) {
      const zOff = (lane - 2) * 0.075;
      const startPt = [hx, 0.12, hz + zOff];
      const interposerPt = [side * 1.36, 0.035, hz + zOff];
      const mcEntryPt = [side * 1.18, 0.138, hz + zOff];
      const l2SpinePt = [side * (0.42 + lane * 0.14), 0.142, zOff * 0.4];
      const corePt = [side * (0.30 + ((stackIdx + lane) % 4) * 0.24), 0.140, hz * 0.85 + zOff * 0.5];

      const seed = ((stackIdx * 5 + lane) * 0.083) % 1;
      // Inflow stream (Category 1)
      pkgFil.addRibbon([startPt, interposerPt, mcEntryPt, l2SpinePt, corePt], 0.013, [0, 1, 0], seed, 1);
      // Writeback return stream slightly offset in Y/Z (Category 2)
      pkgFil.addRibbon(
        [
          [corePt[0], 0.145, corePt[2] + 0.03],
          [mcEntryPt[0], 0.142, mcEntryPt[2] + 0.03],
          [hx, 0.16, hz + zOff + 0.03]
        ],
        0.010,
        [0, 1, 0],
        (seed + 0.47) % 1,
        2
      );
    }
  });
  const packageFilaments = pkgFil.upload(gl);

  // =========================================================================
  // 2. 4,096 HARDWARE-INSTANCED COMPUTE UNIT MICRO-CATHEDRALS + TASK CRYSTAL
  // =========================================================================
  // Base unit pillar mesh (y in [0, 1])
  const unitMb = new MeshBuilder();
  unitMb.addChamferBox(0, 0.5, 0, 0.78, 1.0, 0.78, 0.08, COL_SILICON, MAT_SILICON_DIE);
  const unitGeo = unitMb.upload(gl);

  const coreInstancesPosScale = [];
  const coreInstancesMeta = [];
  const coreLocations = [];

  // Populate 64 x 64 = 4,096 compute units across both dies (32 cols per die x 64 rows)
  for (let dieIdx = 0; dieIdx < 2; dieIdx++) {
    const dieCenterX = dieIdx === 0 ? -0.68 : 0.68;
    for (let ix = 0; ix < 32; ix++) {
      // Group into 4 GPC columns with subtle street gaps
      const gpcCol = Math.floor(ix / 8);
      const localCol = ix % 8;
      const x = dieCenterX - 0.56 + gpcCol * 0.295 + localCol * 0.031;

      for (let iz = 0; iz < 64; iz++) {
        // Leave central L2 cache boulevard gap around z = 0
        const halfZ = iz < 32 ? -1 : 1;
        const rowInHalf = iz < 32 ? (31 - iz) : (iz - 32);
        const gpcRow = Math.floor(rowInHalf / 16);
        const localRow = rowInHalf % 16;
        const z = halfZ * (0.11 + gpcRow * 0.48 + localRow * 0.027);

        const baseH = 0.06 + rand() * 0.14;
        const phase = rand();
        coreInstancesPosScale.push(x, 0.132, z, 0.022);
        coreInstancesMeta.push(baseH, phase, MAT_SILICON_DIE, 0); // mode 0 = compute core
        coreLocations.push([x, 0.15, z]);
      }
    }
  }

  const coreInstancedVao = createInstancedVao(
    gl,
    unitMb,
    new Float32Array(coreInstancesPosScale),
    new Float32Array(coreInstancesMeta)
  );

  // Polyhedral Task Crystal hovering above GPC canyon during Ch III
  const crysMb = new MeshBuilder();
  crysMb.addChamferBox(0, 0, 0, 0.22, 0.22, 0.22, 0.07, COL_GOLD, MAT_COPPER_GOLD);
  crysMb.addHollowFrame(0, 0, 0, 0.36, 0.36, 0.025, 0.025, 0.025, COL_GOLD, MAT_COPPER_GOLD);
  const taskCrystalMesh = crysMb.upload(gl);

  // =========================================================================
  // 3. CHAPTER VI: TENSOR CORE OPTICAL JACQUARD LOOM & 6-STRATUM INFERENCE
  // =========================================================================
  const loomMb = new MeshBuilder();
  const loomFil = new FilamentBuilder();
  const strataCount = 6;
  const strataYs = [];
  for (let s = 0; s < strataCount; s++) {
    const sy = 0.35 + s * 0.35;
    strataYs.push(sy);
    const span = lerp(1.85, 1.45, s / (strataCount - 1));
    loomMb.addHollowFrame(0, sy, 0, span, span, 0.022, 0.022, 0.016, COL_GOLD, MAT_COPPER_GOLD);

    // Multiply-Accumulate intersection jewel nodes on primary loom layers
    if (s % 2 === 1) {
      for (let gx = -3; gx <= 3; gx++) {
        for (let gz = -3; gz <= 3; gz++) {
          const nx = (gx / 3.5) * (span * 0.45);
          const nz = (gz / 3.5) * (span * 0.45);
          loomMb.addBox(nx, sy, nz, 0.032, 0.032, 0.032, COL_GOLD, MAT_COPPER_GOLD);
        }
      }
    }

    // Orthogonal Warp (X) and Weft (Z) optical beams (Category 3)
    const linesPerAxis = 9;
    for (let li = 0; li < linesPerAxis; li++) {
      const coord = lerp(-span * 0.46, span * 0.46, li / (linesPerAxis - 1));
      // Warp beam (seed > 0.5 -> gold)
      loomFil.addRibbon(
        [[-span * 0.48, sy, coord], [0, sy, coord], [span * 0.48, sy, coord]],
        0.009,
        [0, 1, 0],
        0.55 + (li * 0.047) % 0.44,
        3
      );
      // Weft beam (seed <= 0.5 -> jade-ivory)
      loomFil.addRibbon(
        [[coord, sy, -span * 0.48], [coord, sy, 0], [coord, sy, span * 0.48]],
        0.009,
        [0, 1, 0],
        (li * 0.051) % 0.48,
        3
      );
    }
  }

  // Self-Attention curved filaments connecting tokens across the 6 strata (Category 4)
  for (let a = 0; a < 42; a++) {
    const s0 = Math.floor(rand() * (strataCount - 1));
    const y0 = strataYs[s0];
    const y1 = strataYs[s0 + 1];
    const x0 = (rand() - 0.5) * 1.4;
    const z0 = (rand() - 0.5) * 1.4;
    const x1 = (rand() - 0.5) * 1.15;
    const z1 = (rand() - 0.5) * 1.15;
    loomFil.addQuadraticRibbon(
      [x0, y0, z0],
      [(x0 + x1) * 0.5 + (rand() - 0.5) * 0.35, (y0 + y1) * 0.5, (z0 + z1) * 0.5 + (rand() - 0.5) * 0.35],
      [x1, y1, z1],
      10,
      0.011,
      [1, 0, 0],
      rand(),
      4
    );
  }
  const loomMesh = loomMb.upload(gl);
  const loomFilaments = loomFil.upload(gl);

  // =========================================================================
  // 4. CHAPTER VII: GB200 SUPERCHIP / 8-GPU HGX B200 COMPUTE TRAY
  //    Nested physically around our hero B200 package at [0, 0, 0]!
  // =========================================================================
  const trayMb = new MeshBuilder();
  const trayFil = new FilamentBuilder();

  // Compute blade main multi-layer PCB & brushed sheet-metal tray carrier (y = -0.34)
  trayMb.addChamferBox(-0.6, -0.34, -0.9, 13.6, 0.14, 9.8, 0.04, COL_SUBSTRATE, MAT_SUBSTRATE);
  trayMb.addHollowFrame(-0.6, -0.26, -0.9, 13.8, 10.0, 0.22, 0.22, 0.26, COL_NICKEL, MAT_NICKEL_FRAME);

  // Sibling B200 GPUs on the tray (Hero B200 is already at [0, 0, 0]!)
  const siblingGpus = [
    [ 0.0, -3.9], // Paired B200 in Superchip A
    [ 5.0,  0.0], // Superchip B GPU 1
    [ 5.0, -3.9], // Superchip B GPU 2
    [-5.0,  0.0], // HGX expansion GPU 3
    [-5.0, -3.9]  // HGX expansion GPU 4
  ];

  for (const [gx, gz] of siblingGpus) {
    // Package substrate + twin dies + HBM silhouette + copper cold-plate bridge
    trayMb.addChamferBox(gx, -0.18, gz, 4.1, 0.14, 3.2, 0.03, COL_SUBSTRATE, MAT_SUBSTRATE);
    trayMb.addChamferBox(gx - 0.65, -0.06, gz, 1.2, 0.11, 2.1, 0.02, COL_SILICON, MAT_SILICON_DIE);
    trayMb.addChamferBox(gx + 0.65, -0.06, gz, 1.2, 0.11, 2.1, 0.02, COL_SILICON, MAT_SILICON_DIE);
    trayMb.addHollowFrame(gx, -0.06, gz, 4.0, 3.1, 0.24, 0.24, 0.16, COL_NICKEL, MAT_NICKEL_FRAME);
    // Copper liquid cold plate block bar
    trayMb.addChamferBox(gx, 0.06, gz - 1.25, 3.2, 0.10, 0.42, 0.02, COL_COPPER, MAT_COPPER_GOLD);
  }

  // Two Grace CPUs + LPDDR5X banks between the GPU pairs (GB200 architecture!)
  for (const cx of [-2.55, 2.55]) {
    trayMb.addChamferBox(cx, -0.14, -1.95, 1.55, 0.16, 1.85, 0.03, COL_NICKEL, MAT_NICKEL_FRAME);
    trayMb.addChamferBox(cx, -0.04, -1.95, 0.95, 0.08, 1.15, 0.02, COL_GOLD, MAT_COPPER_GOLD);
  }

  // Liquid cooling cold inflow & warm return tubes across the compute tray
  trayMb.addTube([-6.8, 0.08, 1.75], [5.8, 0.08, 1.75], 0.09, 10, COL_COOL_CYAN, MAT_COOLANT_PIPE);
  trayMb.addTube([-6.8, 0.08, -5.25], [5.8, 0.08, -5.25], 0.09, 10, COL_WARM_RETURN, MAT_COOLANT_PIPE);

  // Front OSFP optical transceiver cages (z = +3.85)
  for (let i = -5; i <= 4; i++) {
    trayMb.addChamferBox(i * 1.15, -0.14, 3.85, 0.72, 0.22, 0.48, 0.02, COL_NICKEL, MAT_NICKEL_FRAME);
  }

  // High-speed Golden NVLink Mesh Ribbons linking Hero B200 [0,0,0] with all sibling GPUs & rear spine (Category 5)
  const allTrayGpus = [[0, 0], ...siblingGpus];
  for (let i = 0; i < allTrayGpus.length; i++) {
    const [x0, z0] = allTrayGpus[i];
    // Connect straight back to the NVLink blind-mate rear spine connector at z = -5.6
    for (let lane = -2; lane <= 2; lane++) {
      const lx = x0 + lane * 0.34;
      trayFil.addRibbon(
        [[lx, -0.06, z0], [lx, -0.08, -2.5], [lx * 0.75, -0.08, -5.65]],
        0.045,
        [0, 1, 0],
        ((i * 5 + lane + 3) * 0.13) % 1,
        5
      );
    }
    // Lateral NVLink peer links
    if (i + 1 < allTrayGpus.length) {
      const [x1, z1] = allTrayGpus[i + 1];
      trayFil.addQuadraticRibbon(
        [x0, -0.04, z0],
        [(x0 + x1) * 0.5, 0.12, (z0 + z1) * 0.5],
        [x1, -0.04, z1],
        10,
        0.055,
        [0, 1, 0],
        (i * 0.23) % 1,
        5
      );
    }
  }
  const trayMesh = trayMb.upload(gl);
  const trayFilaments = trayFil.upload(gl);

  // =========================================================================
  // 5. CHAPTER VII: GB200 NVL72 FULL LIQUID-COOLED RACK MONOLITH & DATACENTER
  // =========================================================================
  const rackMb = new MeshBuilder();
  const rackFil = new FilamentBuilder();

  const rackX = -0.6;
  const rackZ = -0.9;
  const rackW = 14.8;
  const rackD = 11.4;
  const rackH = 34.0; // y from -17 to +17

  // 4 Monolithic Brushed Gunmetal Structural Corner Columns + Top & Bottom Plinths
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      rackMb.addChamferBox(
        rackX + sx * (rackW * 0.5 - 0.35),
        0,
        rackZ + sz * (rackD * 0.5 - 0.35),
        0.65,
        rackH,
        0.65,
        0.06,
        COL_DARK_STEEL,
        MAT_NICKEL_FRAME
      );
    }
  }
  // Top Power Shelf Crown & Base Plinth
  rackMb.addChamferBox(rackX,  16.6, rackZ, rackW, 1.1, rackD, 0.08, COL_DARK_STEEL, MAT_NICKEL_FRAME);
  rackMb.addChamferBox(rackX, -16.6, rackZ, rackW, 1.1, rackD, 0.08, COL_DARK_STEEL, MAT_NICKEL_FRAME);

  // 18 Compute Trays (9 upper + 9 lower; slot y=0 is our Hero Compute Tray!) + 9 Central NVLink Switch Trays
  const traySlotsY = [];
  // Upper 9 compute trays: y = +4.6 to +14.2
  for (let i = 0; i < 9; i++) {
    traySlotsY.push({ y: 4.6 + i * 1.15, type: 'compute' });
  }
  // Middle 5 switch clusters (representing 9 NVLink Switch trays): y = +1.1 to +3.7 and -3.7 to -1.1
  for (const sy of [-3.4, -2.5, -1.6, 1.6, 2.5, 3.4]) {
    traySlotsY.push({ y: sy, type: 'switch' });
  }
  // Lower 8 compute trays below hero tray (hero tray is at y = 0!): y = -4.6 to -13.8
  for (let i = 0; i < 8; i++) {
    traySlotsY.push({ y: -4.6 - i * 1.15, type: 'compute' });
  }

  for (const slot of traySlotsY) {
    const isSwitch = slot.type === 'switch';
    const bladeH = isSwitch ? 0.58 : 0.76;
    const col = isSwitch ? COL_GOLD : COL_NICKEL;
    const mat = isSwitch ? MAT_COPPER_GOLD : MAT_NICKEL_FRAME;
    rackMb.addChamferBox(rackX, slot.y, rackZ + 0.25, rackW - 1.6, bladeH, rackD - 2.2, 0.04, col, mat);
    // Front precision faceplate bar
    rackMb.addBox(rackX, slot.y, rackZ + rackD * 0.5 - 0.55, rackW - 1.8, bladeH * 0.45, 0.14, COL_GOLD, MAT_COPPER_GOLD);
  }

  // Rear 5,000-Cable Sculptural Copper NVLink Spine Cartridge (z = rackZ - rackD*0.5 + 0.55 = -6.05)
  const spineZ = rackZ - rackD * 0.5 + 0.45;
  rackMb.addHollowFrame(rackX, 0, spineZ, 10.6, 1.1, 0.35, 0.25, 30.5, COL_DARK_STEEL, MAT_NICKEL_FRAME);
  for (let c = -9; c <= 9; c++) {
    const cx = rackX + c * 0.48;
    const archZ = spineZ - 0.55 - (1 - Math.abs(c) / 10) * 0.65;
    // Physical brushed copper cable bundle column
    rackMb.addTube([cx, -14.2, spineZ + 0.2], [cx, 0, archZ], 0.085, 6, COL_COPPER, MAT_COPPER_GOLD);
    rackMb.addTube([cx, 0, archZ], [cx, 14.2, spineZ + 0.2], 0.085, 6, COL_COPPER, MAT_COPPER_GOLD);

    // Luminous NVLink spine signal ribbon arching between top/bottom compute blades & central switch waist!
    rackFil.addQuadraticRibbon(
      [cx, -14.0, spineZ + 0.25],
      [cx, 0.0, archZ - 0.18],
      [cx, 14.0, spineZ + 0.25],
      16,
      0.11,
      [1, 0, 0],
      ((c + 10) * 0.097) % 1,
      5
    );
  }

  // Vertical 48V High-Current Power Busbar Column (Right rear, x = rackX + 6.2)
  const busX = rackX + 6.15;
  rackMb.addChamferBox(busX, 0, spineZ + 1.2, 0.46, 31.5, 0.46, 0.04, COL_GOLD, MAT_COPPER_GOLD);
  rackFil.addRibbon(
    [[busX, 16.0, spineZ + 1.5], [busX, 0, spineZ + 1.5], [busX, -16.0, spineZ + 1.5]],
    0.18,
    [0, 0, 1],
    0.78, // > 0.5 -> amber power delivery pulse!
    6
  );

  // Dual Vertical Liquid-Cooling Manifolds (Left rear: Cold Cyan-Jade Supply & Warm Copper Thermal Return)
  const coldX = rackX - 6.25;
  const hotX = rackX - 5.35;
  rackMb.addTube([coldX, -16.2, spineZ + 1.4], [coldX, 16.2, spineZ + 1.4], 0.24, 10, COL_COOL_CYAN, MAT_COOLANT_PIPE);
  rackMb.addTube([hotX, -16.2, spineZ + 1.4], [hotX, 16.2, spineZ + 1.4], 0.24, 10, COL_WARM_RETURN, MAT_COOLANT_PIPE);
  // Luminous coolant pulses (Category 6)
  rackFil.addRibbon(
    [[coldX, -16.0, spineZ + 1.75], [coldX, 0, spineZ + 1.75], [coldX, 16.0, spineZ + 1.75]],
    0.16,
    [0, 0, 1],
    0.22, // <= 0.5 -> cryogenic cyan inflow
    6
  );
  rackFil.addRibbon(
    [[hotX, -16.0, spineZ + 1.75], [hotX, 0, spineZ + 1.75], [hotX, 16.0, spineZ + 1.75]],
    0.16,
    [0, 0, 1],
    0.88, // > 0.5 -> warm thermal outflow
    6
  );

  const rackMesh = rackMb.upload(gl);
  const rackFilaments = rackFil.upload(gl);

  // 5B. Datacenter Hall Colonnade (36 Instanced Monolithic NVL72 Racks + Overhead Optical Fabric)
  const rackUnitMb = new MeshBuilder();
  // Detailed monolithic rack proxy (y in [0, 1]) with recessed golden switch waist & copper spine accent
  rackUnitMb.addChamferBox(0, 0.5, 0, 0.92, 1.0, 0.76, 0.03, COL_DARK_STEEL, MAT_NICKEL_FRAME);
  rackUnitMb.addBox(0, 0.5, 0.39, 0.78, 0.16, 0.04, COL_GOLD, MAT_COPPER_GOLD);
  rackUnitMb.addBox(0, 0.5, -0.39, 0.62, 0.86, 0.06, COL_COPPER, MAT_COPPER_GOLD);

  const dcPosScale = [];
  const dcMeta = [];
  const dcRackCenters = [];
  const rowXs = [-66, -30, 0, 30, 66];
  const colZs = [-115, -82, -50, -24, 24, 52];

  for (const rx of rowXs) {
    for (const rz of colZs) {
      // Skip [0, 0] area where our full-detail Hero NVL72 Monolith stands!
      if (Math.abs(rx) < 8 && Math.abs(rz) < 28) continue;
      dcPosScale.push(rx, -17.0, rz, 15.0);
      dcMeta.push(34.0, rand(), MAT_NICKEL_FRAME, 1); // mode 1 = datacenter rack
      dcRackCenters.push([rx, 2.0, rz]);
    }
  }
  const datacenterInstancedVao = createInstancedVao(
    gl,
    rackUnitMb,
    new Float32Array(dcPosScale),
    new Float32Array(dcMeta)
  );

  // Datacenter floor architectural reflection plinth & overhead NVLink optical spine conduits
  const dcFil = new FilamentBuilder();
  for (const [rx, ry, rz] of dcRackCenters) {
    dcFil.addQuadraticRibbon(
      [0, 15.5, 0],
      [rx * 0.5, 21.5, rz * 0.5],
      [rx, 16.5, rz],
      10,
      0.32,
      [0, 1, 0],
      rand(),
      5
    );
  }
  const datacenterFilaments = dcFil.upload(gl);

  // =========================================================================
  // 6. UNIFIED GPU PARTICLE QUANTA (2,400 Instanced Optical Diamonds)
  // =========================================================================
  const particleVao = buildParticleSystem(gl, rand, coreLocations, dcRackCenters);

  return {
    bgaMesh,
    substrateMesh,
    interposerMesh,
    diesMesh,
    hbmMesh,
    lidMesh,
    packageFilaments,
    coreInstanced: {
      vao: coreInstancedVao,
      indexCount: unitGeo.indexCount,
      instanceCount: coreLocations.length
    },
    taskCrystalMesh,
    loomMesh,
    loomFilaments,
    trayMesh,
    trayFilaments,
    rackMesh,
    rackFilaments,
    datacenterInstanced: {
      vao: datacenterInstancedVao,
      indexCount: rackUnitMb.indices.length,
      instanceCount: dcRackCenters.length
    },
    datacenterFilaments,
    particles: particleVao
  };
}

function createInstancedVao(gl, meshBuilder, posScaleArray, metaArray) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const vbo = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, vbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(meshBuilder.verts), gl.STATIC_DRAW);

  const stride = 12 * 4;
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, stride, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, stride, 3 * 4);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 6 * 4);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 2, gl.FLOAT, false, stride, 10 * 4);

  const ibo = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ibo);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(meshBuilder.indices), gl.STATIC_DRAW);

  // loc 4: a_instPosScale
  const instBufA = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instBufA);
  gl.bufferData(gl.ARRAY_BUFFER, posScaleArray, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(4, 1);

  // loc 5: a_instMeta
  const instBufB = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instBufB);
  gl.bufferData(gl.ARRAY_BUFFER, metaArray, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(5, 1);

  gl.bindVertexArray(null);
  return vao;
}

function buildParticleSystem(gl, rand, coreLocations, dcRackCenters) {
  const seedA = [];
  const seedB = [];

  // 1. 900 Swarm Task Shards (mode 0) -> each mapped to one of the 4,096 compute units
  for (let i = 0; i < 900; i++) {
    const target = coreLocations[Math.floor(rand() * coreLocations.length)];
    seedA.push(target[0], target[1] + 0.04, target[2], rand());
    // Crystal origin local offset inside [-1, 1]^3
    seedB.push((rand() - 0.5) * 2, (rand() - 0.5) * 2, (rand() - 0.5) * 2, 0);
  }

  // 2. 750 HBM3e -> Interposer -> L2 -> Core -> HBM Data Quanta (mode 1)
  for (let i = 0; i < 750; i++) {
    const hbm = HBM_POSITIONS[i % HBM_POSITIONS.length];
    const side = Math.sign(hbm[0]);
    // Pick a compute unit on the same twin die
    const dieOffset = side < 0 ? 0 : 2048;
    const target = coreLocations[dieOffset + Math.floor(rand() * 2048)];
    seedA.push(target[0], 0.16, target[2], rand());
    seedB.push(hbm[0], 0.16, hbm[1] + (rand() - 0.5) * 0.28, 1);
  }

  // 3. 450 AI Inference Tokens Crystallizing into Calligraphic '光' / Star / Wing (mode 2)
  const guangPts = sampleGlyphGuangPoints(450, rand);
  for (let i = 0; i < 450; i++) {
    const [gx, gz] = guangPts[i];
    seedA.push(gx, 2.08, gz, i / 450);
    seedB.push((rand() - 0.5) * 1.6, 0.32, (rand() - 0.5) * 1.6, 2);
  }

  // 4. 300 Datacenter Distributed Scatter & All-Reduce Convergence Pulses (mode 3)
  for (let i = 0; i < 300; i++) {
    const rack = dcRackCenters[i % dcRackCenters.length];
    seedA.push(
      rack[0] + (rand() - 0.5) * 4.0,
      (rand() - 0.5) * 24.0,
      rack[2] + (rand() - 0.5) * 4.0,
      rand()
    );
    seedB.push(0, 0, 0, 3);
  }

  const totalInstances = seedA.length / 4;

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  // Unit billboard quad
  const quadVerts = new Float32Array([
    -1, -1,
     1, -1,
     1,  1,
    -1, -1,
     1,  1,
    -1,  1
  ]);
  const qBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, qBuf);
  gl.bufferData(gl.ARRAY_BUFFER, quadVerts, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0);

  const bufA = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bufA);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seedA), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(1, 1);

  const bufB = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, bufB);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(seedB), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, 16, 0);
  gl.vertexAttribDivisor(2, 1);

  gl.bindVertexArray(null);
  return {
    vao,
    instanceCount: totalInstances
  };
}
