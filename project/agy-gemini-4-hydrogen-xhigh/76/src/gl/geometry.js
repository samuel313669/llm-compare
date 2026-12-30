/**
 * Procedural 3D mesh builders for NVIDIA B200 multi-scale architecture:
 * 1. B200 SXM Package (5 separable tiers: substrate, interposer, dual dies + seam, 8 HBM3e 6-tier stacks, stiffener shroud)
 * 2. 8-GPU HGX Baseboard + 4 NVSwitches
 * 3. GB200 Grace Blackwell Superchip 1U Compute Tray (2 Grace CPUs + 4 Blackwell GPUs + cold plates)
 * 4. GB200 NVL72 Rack (frame, 18 compute trays, 9 NVLink switch trays, power shelves, liquid manifolds, rear curved NVLink spine)
 * 5. Chamfered unit box for GPU instancing (city clusters, task shards, data pulses, tensor loom, datacenter hall)
 */

class MeshBuilder {
  constructor() {
    this.pos = [];
    this.norm = [];
    this.uv = [];
    this.mat = [];
    this.idx = [];
  }

  addQuad(p0, p1, p2, p3, n, u0 = 0, v0 = 0, u1 = 1, v1 = 1, matId = 0) {
    const base = this.pos.length / 3;
    const pts = [p0, p1, p2, p3];
    const uvs = [
      [u0, v0],
      [u1, v0],
      [u1, v1],
      [u0, v1],
    ];
    for (let i = 0; i < 4; i++) {
      this.pos.push(pts[i][0], pts[i][1], pts[i][2]);
      this.norm.push(n[0], n[1], n[2]);
      this.uv.push(uvs[i][0], uvs[i][1]);
      this.mat.push(matId);
    }
    this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  addBox(cx, cy, cz, sx, sy, sz, matId = 0, uvScale = [1, 1]) {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const x0 = cx - hx, x1 = cx + hx;
    const y0 = cy - hy, y1 = cy + hy;
    const z0 = cz - hz, z1 = cz + hz;
    const [us, vs] = uvScale;

    // Top (+Y)
    this.addQuad([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], [0, 1, 0], 0, 0, us, vs, matId);
    // Bottom (-Y)
    this.addQuad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0], 0, 0, us, vs, matId);
    // Front (+Z)
    this.addQuad([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], [0, 0, 1], 0, 0, us, vs, matId);
    // Back (-Z)
    this.addQuad([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], [0, 0, -1], 0, 0, us, vs, matId);
    // Right (+X)
    this.addQuad([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], [1, 0, 0], 0, 0, us, vs, matId);
    // Left (-X)
    this.addQuad([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], [-1, 0, 0], 0, 0, us, vs, matId);
  }

  /**
   * Chamfered top-bevel architectural slab for crisp specular edge catches.
   */
  addBevelBox(cx, cy, cz, sx, sy, sz, bevel, matId = 0, uvScale = [1, 1]) {
    const b = Math.min(bevel, sx * 0.2, sy * 0.4, sz * 0.2);
    // Lower body
    this.addBox(cx, cy - b * 0.5, cz, sx, sy - b, sz, matId, uvScale);
    // Upper chamfered cap
    const hx0 = sx * 0.5, hx1 = sx * 0.5 - b;
    const hz0 = sz * 0.5, hz1 = sz * 0.5 - b;
    const y0 = cy + sy * 0.5 - b;
    const y1 = cy + sy * 0.5;
    const [us, vs] = uvScale;

    // Top flat
    this.addQuad(
      [cx - hx1, y1, cz + hz1], [cx + hx1, y1, cz + hz1],
      [cx + hx1, y1, cz - hz1], [cx - hx1, y1, cz - hz1],
      [0, 1, 0], 0, 0, us, vs, matId
    );

    // 4 bevel slopes
    const nSlope = 1 / Math.SQRT2;
    this.addQuad(
      [cx - hx0, y0, cz + hz0], [cx + hx0, y0, cz + hz0],
      [cx + hx1, y1, cz + hz1], [cx - hx1, y1, cz + hz1],
      [0, nSlope, nSlope], 0, 0, us, 0.2, matId
    );
    this.addQuad(
      [cx + hx0, y0, cz - hz0], [cx - hx0, y0, cz - hz0],
      [cx - hx1, y1, cz - hz1], [cx + hx1, y1, cz - hz1],
      [0, nSlope, -nSlope], 0, 0, us, 0.2, matId
    );
    this.addQuad(
      [cx + hx0, y0, cz + hz0], [cx + hx0, y0, cz - hz0],
      [cx + hx1, y1, cz - hz1], [cx + hx1, y1, cz + hz1],
      [nSlope, nSlope, 0], 0, 0, vs, 0.2, matId
    );
    this.addQuad(
      [cx - hx0, y0, cz - hz0], [cx - hx0, y0, cz + hz0],
      [cx - hx1, y1, cz + hz1], [cx - hx1, y1, cz - hz1],
      [-nSlope, nSlope, 0], 0, 0, vs, 0.2, matId
    );
  }

  /**
   * Sweep a rectangular cross-section cable/tube along a 3D point spine.
   */
  addTubePath(points, radius, matId = 5) {
    const sides = 4;
    const rings = [];
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const pPrev = points[Math.max(0, i - 1)];
      const pNext = points[Math.min(points.length - 1, i + 1)];
      let tx = pNext[0] - pPrev[0];
      let ty = pNext[1] - pPrev[1];
      let tz = pNext[2] - pPrev[2];
      const tl = Math.hypot(tx, ty, tz) || 1;
      tx /= tl; ty /= tl; tz /= tl;

      // Orthogonal basis
      const up = Math.abs(ty) < 0.9 ? [0, 1, 0] : [1, 0, 0];
      let bx = ty * up[2] - tz * up[1];
      let by = tz * up[0] - tx * up[2];
      let bz = tx * up[1] - ty * up[0];
      const bl = Math.hypot(bx, by, bz) || 1;
      bx /= bl; by /= bl; bz /= bl;

      const nx = by * tz - bz * ty;
      const ny = bz * tx - bx * tz;
      const nz = bx * ty - by * tx;

      const ring = [];
      for (let s = 0; s < sides; s++) {
        const ang = (s / sides) * Math.PI * 2 + Math.PI * 0.25;
        const ca = Math.cos(ang) * radius;
        const sa = Math.sin(ang) * radius;
        ring.push({
          pos: [p[0] + bx * ca + nx * sa, p[1] + by * ca + ny * sa, p[2] + bz * ca + nz * sa],
          norm: [bx * Math.cos(ang) + nx * Math.sin(ang), by * Math.cos(ang) + ny * Math.sin(ang), bz * Math.cos(ang) + nz * Math.sin(ang)],
          u: i / Math.max(1, points.length - 1),
          v: s / sides,
        });
      }
      rings.push(ring);
    }

    for (let i = 0; i < rings.length - 1; i++) {
      const r0 = rings[i];
      const r1 = rings[i + 1];
      for (let s = 0; s < sides; s++) {
        const sn = (s + 1) % sides;
        const a = r0[s], b = r0[sn], c = r1[sn], d = r1[s];
        const base = this.pos.length / 3;
        for (const vtx of [a, b, c, d]) {
          this.pos.push(vtx.pos[0], vtx.pos[1], vtx.pos[2]);
          this.norm.push(vtx.norm[0], vtx.norm[1], vtx.norm[2]);
          this.uv.push(vtx.u, vtx.v);
          this.mat.push(matId);
        }
        this.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
      }
    }
  }

  upload(gl) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);

    const posBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.pos), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

    const normBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.norm), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

    const uvBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.uv), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

    const matBuf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, matBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.mat), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(3);
    gl.vertexAttribPointer(3, 1, gl.FLOAT, false, 0, 0);

    const idxBuf = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(this.idx), gl.STATIC_DRAW);

    gl.bindVertexArray(null);
    return { vao, count: this.idx.length };
  }
}

/**
 * Model 1: NVIDIA B200 SXM Package (5 separable vertical tiers)
 */
export function createB200PackageMeshes(gl) {
  // Tier 0: Organic Substrate + edge SMD capacitors + bottom copper pad pillars
  const sub = new MeshBuilder();
  sub.addBevelBox(0, -0.14, 0, 3.45, 0.14, 2.65, 0.025, 0, [1, 1]);
  // Perimeter edge capacitors (metallic gold/copper caps)
  for (let i = -5; i <= 5; i++) {
    sub.addBox(i * 0.27, -0.05, 1.18, 0.12, 0.05, 0.07, 5);
    sub.addBox(i * 0.27, -0.05, -1.18, 0.12, 0.05, 0.07, 5);
  }
  for (let j = -3; j <= 3; j++) {
    sub.addBox(1.56, -0.05, j * 0.28, 0.07, 0.05, 0.12, 5);
    sub.addBox(-1.56, -0.05, j * 0.28, 0.07, 0.05, 0.12, 5);
  }
  // Underside SXM gold pin grid pedestals
  for (let ix = -6; ix <= 6; ix += 2) {
    for (let iz = -4; iz <= 4; iz += 2) {
      sub.addBox(ix * 0.22, -0.23, iz * 0.22, 0.08, 0.04, 0.08, 5);
    }
  }

  // Tier 1: CoWoS-L Silicon Interposer + embedded LSI bridge bars
  const interposer = new MeshBuilder();
  interposer.addBevelBox(0, -0.03, 0, 2.74, 0.08, 2.04, 0.015, 1, [1.5, 1.5]);
  // Central LSI silicon bridge ribbons crossing X = 0 underneath the seam
  for (let z = -0.52; z <= 0.54; z += 0.13) {
    interposer.addBox(0, 0.018, z, 0.24, 0.016, 0.055, 8);
  }

  // Tier 2: Dual Reticle-Limited Blackwell Compute Dies + NV-HBI seam waveguides
  const dies = new MeshBuilder();
  dies.addBevelBox(-0.44, 0.068, 0, 0.81, 0.105, 1.38, 0.014, 2, [1, 1.4]);
  dies.addBevelBox(0.44, 0.068, 0, 0.81, 0.105, 1.38, 0.014, 2, [1, 1.4]);
  // Subtle raised GPC terrace reliefs on each die
  for (const side of [-1, 1]) {
    for (let r = -1; r <= 1; r++) {
      dies.addBevelBox(side * 0.44, 0.125, r * 0.42, 0.68, 0.014, 0.34, 0.004, 2, [1, 0.5]);
    }
  }
  // Physical NV-HBI seam couplers bridging the 0.07 gap at X = 0
  for (let k = -5; k <= 5; k++) {
    dies.addBox(0, 0.09, k * 0.115, 0.11, 0.022, 0.045, 8);
  }

  // Tier 3: 8 HBM3e 6-tier Memory Stacks (4 left flank, 4 right flank)
  const hbm = new MeshBuilder();
  const zOffsets = [-0.54, -0.18, 0.18, 0.54];
  for (const side of [-1, 1]) {
    const hx = side * 1.11;
    for (const hz of zOffsets) {
      // Base logic buffer die
      hbm.addBevelBox(hx, 0.032, hz, 0.35, 0.035, 0.27, 0.006, 1);
      // 6 DRAM stacked slices
      for (let tier = 0; tier < 6; tier++) {
        const ty = 0.056 + tier * 0.019;
        hbm.addBox(hx, ty, hz, 0.32 - tier * 0.004, 0.015, 0.24 - tier * 0.004, 3);
      }
      // Interposer-to-HBM copper trace rail
      hbm.addBox(side * 0.89, 0.02, hz, 0.14, 0.012, 0.12, 5);
    }
  }

  // Tier 4: Open-window Anodized Titanium Stiffener Shroud Collar
  const shroud = new MeshBuilder();
  const shY = 0.08;
  // 4 perimeter bars forming open window framing the dual dies & HBM
  shroud.addBevelBox(0, shY, 1.07, 3.05, 0.16, 0.18, 0.02, 4);
  shroud.addBevelBox(0, shY, -1.07, 3.05, 0.16, 0.18, 0.02, 4);
  shroud.addBevelBox(-1.43, shY, 0, 0.19, 0.16, 1.96, 0.02, 4);
  shroud.addBevelBox(1.43, shY, 0, 0.19, 0.16, 1.96, 0.02, 4);
  // Corner alignment chamfer tabs
  for (const sx of [-1.42, 1.42]) {
    for (const sz of [-1.06, 1.06]) {
      shroud.addBox(sx, shY + 0.09, sz, 0.16, 0.03, 0.16, 5);
    }
  }

  return {
    substrate: sub.upload(gl),
    interposer: interposer.upload(gl),
    dies: dies.upload(gl),
    hbm: hbm.upload(gl),
    shroud: shroud.upload(gl),
  };
}

/**
 * Model 2A: 8-GPU HGX B200 Baseboard + 4 NVSwitches
 */
export function createHGXBaseboardMesh(gl) {
  const b = new MeshBuilder();
  // Base PCB plate
  b.addBevelBox(0, -0.24, 0, 9.2, 0.16, 5.6, 0.04, 0, [3, 2]);
  // Perimeter power/IO connectors
  for (let i = -3; i <= 3; i++) {
    b.addBox(i * 1.15, -0.10, 2.62, 0.68, 0.12, 0.24, 4);
    b.addBox(i * 1.15, -0.10, -2.62, 0.68, 0.12, 0.24, 4);
  }
  // 4 NVSwitch chips along center spine (with emerald-copper trace buses)
  for (let i = 0; i < 4; i++) {
    const sx = -2.7 + i * 1.8;
    b.addBevelBox(sx, -0.10, 0, 0.85, 0.12, 0.85, 0.02, 4);
    b.addBox(sx, -0.02, 0, 0.45, 0.04, 0.45, 1);
  }
  // 7 sister B200 sockets (slot [-1.5, -1.6] left clear for hero B200 continuity!)
  // Wait: let's populate all 8 socket pedestals, and place 7 full B200 sister silhouettes
  // while slot (col=1, row=0) sits at origin or smoothly transforms!
  const cols = [-3.15, -1.05, 1.05, 3.15];
  const rows = [-1.55, 1.55];
  for (let r = 0; r < 2; r++) {
    for (let c = 0; c < 4; c++) {
      const gx = cols[c];
      const gz = rows[r];
      // Copper NVLink routing rails linking each GPU to central NVSwitch spine
      b.addBox(gx, -0.15, gz * 0.52, 0.34, 0.025, Math.abs(gz) * 0.72, 5);
      // Skip placing static sister at hero slot (c === 1 && r === 0) so our live hero B200 seats into it seamlessly!
      if (c === 1 && r === 0) continue;
      // Sister B200 GPU module
      b.addBevelBox(gx, -0.08, gz, 1.58, 0.10, 1.24, 0.02, 0);
      b.addBevelBox(gx - 0.22, 0.02, gz, 0.36, 0.08, 0.68, 0.01, 2);
      b.addBevelBox(gx + 0.22, 0.02, gz, 0.36, 0.08, 0.68, 0.01, 2);
      for (const s of [-1, 1]) {
        for (const zoff of [-0.24, 0, 0.24]) {
          b.addBox(gx + s * 0.55, 0.01, gz + zoff, 0.16, 0.09, 0.14, 3);
        }
      }
    }
  }
  return b.upload(gl);
}

/**
 * Model 2B: GB200 Grace Blackwell Superchip 1U Compute Tray (2 Superchips: 2 Grace CPUs + 4 Blackwell GPUs + Liquid Cold Plates)
 */
export function createGB200TrayMesh(gl) {
  const b = new MeshBuilder();
  // Sleek 1U tray chassis frame
  b.addBevelBox(0, -0.16, 0, 6.2, 0.18, 4.1, 0.03, 4);
  b.addBox(0, -0.04, 1.98, 6.1, 0.26, 0.14, 4);
  b.addBox(0, -0.04, -1.98, 6.1, 0.26, 0.14, 5); // Rear NVLink blind-mate connector edge

  // Two GB200 Superchips side by side (left x=-1.48, right x=+1.48)
  for (const scX of [-1.48, 1.48]) {
    // Superchip unified carrier board
    b.addBevelBox(scX, -0.04, 0, 2.65, 0.08, 3.35, 0.02, 0);
    // Central Grace CPU (distinct satin silver heatspreader)
    b.addBevelBox(scX, 0.07, -0.95, 1.15, 0.14, 0.95, 0.02, 7);
    // Two flanking Blackwell GPUs (dual-die modules) linked via NVLink-C2C traces
    for (const gOff of [-0.62, 0.62]) {
      // NVLink-C2C copper waveguide bridge
      b.addBox(scX + gOff * 0.72, 0.02, -0.15, 0.34, 0.02, 0.75, 8);
      // Blackwell GPU
      b.addBevelBox(scX + gOff, 0.06, 0.68, 1.08, 0.12, 1.18, 0.015, 2);
    }
    // Direct-to-chip liquid cooling loop curving over Grace CPU and both GPUs
    b.addTubePath(
      [
        [scX - 0.75, 0.20, 1.65],
        [scX - 0.62, 0.22, 0.68],
        [scX - 0.38, 0.24, -0.95],
        [scX + 0.38, 0.24, -0.95],
        [scX + 0.62, 0.22, 0.68],
        [scX + 0.75, 0.20, 1.65],
      ],
      0.055,
      6
    );
  }
  return b.upload(gl);
}

/**
 * Model 3: GB200 NVL72 Full Liquid-Cooled Rack
 * (18 compute trays, 9 NVLink switch trays, power shelves, manifolds, 72 rear curved NVLink spine cables)
 */
export function createNVL72RackMesh(gl) {
  const b = new MeshBuilder();
  const rackW = 2.8;
  const rackH = 6.4;
  const rackD = 2.6;

  // Vertical corner posts & top/base plinth
  for (const px of [-rackW * 0.5 + 0.12, rackW * 0.5 - 0.12]) {
    for (const pz of [-rackD * 0.5 + 0.12, rackD * 0.5 - 0.12]) {
      b.addBox(px, rackH * 0.5, pz, 0.18, rackH, 0.18, 4);
    }
  }
  b.addBevelBox(0, 0.14, 0, rackW, 0.28, rackD, 0.04, 4);
  b.addBevelBox(0, rackH - 0.12, 0, rackW, 0.24, rackD, 0.04, 4);

  // Power Shelves (4 heavy copper busbar power shelves at bottom & mid-upper)
  for (const py of [0.52, 0.80, 5.45, 5.73]) {
    b.addBevelBox(0, py, 0, rackW - 0.34, 0.22, rackD - 0.36, 0.02, 5);
  }
  // Vertical Copper Busbar Spine
  b.addBox(-0.35, rackH * 0.5, -rackD * 0.36, 0.14, rackH - 0.6, 0.08, 5);
  b.addBox(0.35, rackH * 0.5, -rackD * 0.36, 0.14, rackH - 0.6, 0.08, 5);

  // 9 Central NVLink Switch Trays (clustered at rack center y = 2.6 .. 3.85)
  const switchYs = [];
  for (let s = 0; s < 9; s++) {
    const sy = 2.62 + s * 0.155;
    switchYs.push(sy);
    b.addBevelBox(0, sy, 0.05, rackW - 0.42, 0.11, rackD - 0.46, 0.015, 4);
    // Glowing emerald NVLink front switch indicator strip
    b.addBox(0, sy, rackD * 0.5 - 0.21, rackW - 0.72, 0.035, 0.04, 8);
  }

  // 18 Compute Trays (9 below switch cluster, 9 above switch cluster)
  const computeYs = [];
  for (let i = 0; i < 9; i++) {
    computeYs.push(1.12 + i * 0.155);
  }
  for (let i = 0; i < 9; i++) {
    computeYs.push(4.06 + i * 0.155);
  }
  for (const cy of computeYs) {
    b.addBevelBox(0, cy, 0.06, rackW - 0.42, 0.115, rackD - 0.48, 0.015, 4);
    // Dual Blackwell front cold-plate accents
    b.addBox(-0.58, cy, rackD * 0.5 - 0.20, 0.65, 0.04, 0.05, 2);
    b.addBox(0.58, cy, rackD * 0.5 - 0.20, 0.65, 0.04, 0.05, 2);
  }

  // Vertical Supply (Cold Cyan) and Return (Warm Coral) Liquid Cooling Manifolds
  b.addTubePath(
    [[-rackW * 0.43, 0.35, 0.75], [-rackW * 0.43, rackH - 0.3, 0.75]],
    0.075,
    6
  );
  b.addTubePath(
    [[rackW * 0.43, 0.35, 0.75], [rackW * 0.43, rackH - 0.3, 0.75]],
    0.075,
    6
  );
  // Horizontal tray manifold feed branches
  for (let idx = 0; idx < computeYs.length; idx += 2) {
    const cy = computeYs[idx];
    b.addTubePath(
      [
        [-rackW * 0.42, cy, 0.72],
        [0, cy, 0.72],
        [rackW * 0.42, cy, 0.72],
      ],
      0.025,
      6
    );
  }

  // Rear NVLink Copper Backplane Spine Cables (curved bundles arching from compute trays into switch trays!)
  const rearZ = -rackD * 0.5 + 0.12;
  for (let i = 0; i < computeYs.length; i++) {
    const cy = computeYs[i];
    const sy = switchYs[i % switchYs.length];
    for (const laneX of [-0.72, -0.24, 0.24, 0.72]) {
      const archDepth = 0.28 + Math.abs(cy - sy) * 0.18;
      b.addTubePath(
        [
          [laneX, cy, rearZ + 0.08],
          [laneX, cy * 0.75 + sy * 0.25, rearZ - archDepth * 0.85],
          [laneX, (cy + sy) * 0.5, rearZ - archDepth],
          [laneX, cy * 0.25 + sy * 0.75, rearZ - archDepth * 0.85],
          [laneX, sy, rearZ + 0.08],
        ],
        0.022,
        5
      );
    }
  }

  return b.upload(gl);
}

/**
 * Chamfered unit box (1x1x1 centered at origin) + instanced dynamic attribute buffers
 */
export function createInstancedBoxVAO(gl, maxInstances = 4096) {
  const b = new MeshBuilder();
  b.addBevelBox(0, 0, 0, 1, 1, 1, 0.08, 0, [1, 1]);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);

  const posBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.pos), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

  const normBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.norm), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

  const uvBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.uv), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

  const idxBuf = gl.createBuffer();
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint32Array(b.idx), gl.STATIC_DRAW);

  // Interleaved per-instance buffer: posYaw(4) + scale(3) + colorGlow(4) + matId(1) = 12 floats = 48 bytes
  const floatsPerInst = 12;
  const instBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
  gl.bufferData(gl.ARRAY_BUFFER, maxInstances * floatsPerInst * 4, gl.DYNAMIC_DRAW);

  const stride = floatsPerInst * 4;
  // loc 3: posYaw (vec4)
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 0);
  gl.vertexAttribDivisor(3, 1);
  // loc 4: scale (vec3)
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 3, gl.FLOAT, false, stride, 16);
  gl.vertexAttribDivisor(4, 1);
  // loc 5: colorGlow (vec4)
  gl.enableVertexAttribArray(5);
  gl.vertexAttribPointer(5, 4, gl.FLOAT, false, stride, 28);
  gl.vertexAttribDivisor(5, 1);
  // loc 6: matId (float)
  gl.enableVertexAttribArray(6);
  gl.vertexAttribPointer(6, 1, gl.FLOAT, false, stride, 44);
  gl.vertexAttribDivisor(6, 1);

  gl.bindVertexArray(null);
  return {
    vao,
    indexCount: b.idx.length,
    instBuf,
    maxInstances,
    floatsPerInst,
    data: new Float32Array(maxInstances * floatsPerInst),
  };
}
