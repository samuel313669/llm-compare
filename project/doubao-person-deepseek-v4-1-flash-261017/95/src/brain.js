// ───────────────────────── 可遗传基因 + 纯手写前馈神经网络（MLP） ─────────────────────────
// 输入：n 条视野探测射线（食草 5 条 / 食肉 7 条），每条射线 4 个通道：
//   0 食物(植物)距离感知  1 食草生物  2 食肉生物  3 障碍(水/岩石)
// 外加第 4n+1 个输入：自身能量比例。
// 隐藏层：2n+1 个 tanh 神经元（前 n 个 = 各射线主吸引检测 A_r，中间 n 个 = 各射线排斥/警觉检测 B_r，最后 1 个 = 能量状态 E）。
// 输出层：2 个神经元 —— 转向角速度（tanh → [-1,1]）与推进油门（sigmoid → [0,1]）。

function normAngle(a) {
  while (a > Math.PI) a -= TAU;
  while (a < -Math.PI) a += TAU;
  return a;
}

function brainDims(sp) {
  const n = sp.rays;
  return { nRays: n, nInputs: 4 * n + 1, nHidden: 2 * n + 1, nOutputs: 2 };
}

function hueWrap(sp, hue) {
  const width = sp.hueMax - sp.hueMin;
  let rel = ((hue - sp.hueMin) % 360 + 360) % 360;
  if (rel > width) rel = rel - width < width - rel ? width : 0;
  return { rel: clamp(rel, 0, width), width, abs: ((sp.hueMin + clamp(rel, 0, width)) % 360 + 360) % 360 };
}

function createGenes(sp, rng) {
  const R = CFG.GENE_RANGES;
  const draw = (range) => clamp((range[0] + range[1]) / 2 + gauss(rng) * range[2], range[0], range[1]);
  return {
    size: draw(R.size),
    speed: draw(R.speed),
    sense: draw(R.sense),
    turn: draw(R.turn),
    repro: draw(R.repro),
    hue: ((sp.hueMin + rng() * (sp.hueMax - sp.hueMin)) % 360 + 360) % 360
  };
}

function mutateGenes(parent, sp, mutRate, rng) {
  const R = CFG.GENE_RANGES;
  const g = {};
  for (const k of ['size', 'speed', 'sense', 'turn', 'repro']) {
    let v = parent[k] + gauss(rng) * 0.085 * mutRate;
    if (rng() < 0.025) v += gauss(rng) * 0.22 * mutRate;
    g[k] = clamp(v, R[k][0], R[k][1]);
  }
  const hw = hueWrap(sp, parent.hue);
  let rel = clamp(hw.rel + gauss(rng) * 6.5 * mutRate, 0, hw.width);
  g.hue = ((sp.hueMin + rel) % 360 + 360) % 360;
  return g;
}

function createBrain(sp, rng, template) {
  const { nRays: n, nInputs, nHidden } = brainDims(sp);
  const w1 = new Float32Array(nHidden * nInputs);
  const b1 = new Float32Array(nHidden);
  const w2 = new Float32Array(2 * nHidden);
  const b2 = new Float32Array(2);
  const isCarn = sp.key === 'carn';
  const eIdx = 4 * n;

  if (template) {
    // 克隆（用于无突变测试或基线）——真正繁殖走 mutateBrain
    w1.set(template.w1); b1.set(template.b1); w2.set(template.w2); b2.set(template.b2);
  } else {
    for (let r = 0; r < n; r++) {
      const side = n > 1 ? (r / (n - 1)) * 2 - 1 : 0;
      const a = r, b = n + r;
      // A_r：主吸引通道（食草者 → 植物；食肉者 → 食草者），障碍在同行削弱
      if (isCarn) {
        w1[a * nInputs + 4 * r + 1] = 2.7;
        w1[a * nInputs + 4 * r + 0] = 0.22;
        w1[a * nInputs + 4 * r + 3] = -1.5;
      } else {
        w1[a * nInputs + 4 * r + 0] = 2.45;
        w1[a * nInputs + 4 * r + 1] = 0.18;
        w1[a * nInputs + 4 * r + 2] = -0.08;
        w1[a * nInputs + 4 * r + 3] = -1.55;
      }
      b1[a] = -0.22 + gauss(rng) * 0.08;
      // B_r：威胁/障碍排斥通道
      if (isCarn) {
        w1[b * nInputs + 4 * r + 2] = 1.45;
      } else {
        w1[b * nInputs + 4 * r + 2] = 2.5;
      }
      w1[b * nInputs + 4 * r + 3] = 1.75;
      b1[b] = -0.25 + gauss(rng) * 0.08;
      // 输出层：转向
      w2[0 * nHidden + a] = side * 2.55;
      w2[0 * nHidden + b] = -side * 2.15;
      // 输出层：油门
      w2[1 * nHidden + a] = 2.0 / n;
      w2[1 * nHidden + b] = 0.55 / n;
    }
    // 能量状态神经元
    const e = 2 * n;
    w1[e * nInputs + eIdx] = 1.7;
    b1[e] = -0.18;
    w2[0 * nHidden + e] = 0.12;
    w2[1 * nHidden + e] = -0.82;
    b2[0] = 0.05;
    b2[1] = 0.95;
    // 初始化随机扰动：让每个初代个体拥有独特的神经回路
    for (let i = 0; i < w1.length; i++) w1[i] += gauss(rng) * 0.105;
    for (let i = 0; i < b1.length; i++) b1[i] += gauss(rng) * 0.06;
    for (let i = 0; i < w2.length; i++) w2[i] += gauss(rng) * 0.09;
    b2[0] += gauss(rng) * 0.05; b2[1] += gauss(rng) * 0.06;
  }

  const dims = brainDims(sp);
  return {
    ...dims,
    w1, b1, w2, b2,
    input: new Float32Array(dims.nInputs),
    hidden: new Float32Array(dims.nHidden),
    output: new Float32Array(dims.nOutputs),
    weightCount: w1.length + b1.length + w2.length + b2.length,
    genMutation: 0
  };
}

function mutateBrain(parent, sp, mutRate, rng) {
  const { nRays: n, nInputs, nHidden } = brainDims(sp);
  const w1 = new Float32Array(parent.w1);
  const b1 = new Float32Array(parent.b1);
  const w2 = new Float32Array(parent.w2);
  const b2 = new Float32Array(parent.b2);
  const sigma = 0.165 * mutRate;
  const mutateArr = (arr, prob, sig) => {
    for (let i = 0; i < arr.length; i++) {
      if (rng() < prob) {
        let d = gauss(rng) * sig;
        if (rng() < 0.028) d += gauss(rng) * sig * 3.2; // 少量大幅突变，帮助跳出局部最优
        arr[i] = clamp(arr[i] + d, -6, 6);
      }
    }
  };
  mutateArr(w1, 0.72, sigma);
  mutateArr(b1, 0.62, sigma * 0.8);
  mutateArr(w2, 0.72, sigma * 0.85);
  mutateArr(b2, 0.55, sigma * 0.7);
  return {
    ...parent, w1, b1, w2, b2,
    input: new Float32Array(4 * n + 1),
    hidden: new Float32Array(nHidden),
    output: new Float32Array(2),
    genMutation: (parent.genMutation || 0) + 1
  };
}

function forwardBrain(brain) {
  const inp = brain.input, hid = brain.hidden, out = brain.output;
  const nH = brain.nHidden, nI = brain.nInputs;
  const w1 = brain.w1, b1 = brain.b1, w2 = brain.w2;
  for (let h = 0; h < nH; h++) {
    let s = b1[h];
    const base = h * nI;
    for (let i = 0; i < nI; i++) s += w1[base + i] * inp[i];
    hid[h] = Math.tanh(s);
  }
  let z0 = brain.b2[0], z1 = brain.b2[1];
  for (let h = 0; h < nH; h++) {
    const hv = hid[h];
    z0 += w2[h] * hv;
    z1 += w2[nH + h] * hv;
  }
  out[0] = Math.tanh(z0);
  out[1] = 1 / (1 + Math.exp(-z1));
}

// ───────── 感知：5–7 条视野射线 + 空间网格邻域查询 ─────────
function buildGrids() {
  const cellSize = 96;
  const cols = Math.ceil(S.W / cellSize), rows = Math.ceil(S.H / cellSize);
  const plantCells = new Array(cols * rows);
  const creatureCells = new Array(cols * rows);
  for (let i = 0; i < cols * rows; i++) { plantCells[i] = []; creatureCells[i] = []; }
  for (let i = 0; i < S.plants.length; i++) {
    const p = S.plants[i];
    if (!p.alive) continue;
    const cx = clamp((p.x / cellSize) | 0, 0, cols - 1), cy = clamp((p.y / cellSize) | 0, 0, rows - 1);
    plantCells[cy * cols + cx].push(p);
  }
  for (let i = 0; i < S.creatures.length; i++) {
    const c = S.creatures[i];
    if (!c.alive) continue;
    const cx = clamp((c.x / cellSize) | 0, 0, cols - 1), cy = clamp((c.y / cellSize) | 0, 0, rows - 1);
    creatureCells[cy * cols + cx].push(c);
  }
  return { cellSize, cols, rows, plantCells, creatureCells };
}

function senseAndThink(c, grids) {
  const sp = c.species;
  const n = sp.rays, fan = sp.fanHalf, R = c.senseRange;
  const inp = c.brain.input;
  inp.fill(0);
  const rays = c.rays;
  const det = c.senseDet;
  for (let i = 0; i < det.length; i++) det[i] = null;
  c.senseTarget = null;
  c.senseThreat = null;
  c.senseThreatProx = 0;

  // 1) 每条射线：朝向扇区 + 障碍距离
  for (let r = 0; r < n; r++) {
    const off = n > 1 ? (-fan + (2 * fan) * (r / (n - 1))) : 0;
    const ang = c.angle + off;
    const dx = Math.cos(ang), dy = Math.sin(ang);
    const hit = raycastObstacle(c.x, c.y, dx, dy, R);
    const ray = rays[r];
    ray.off = off; ray.ang = ang; ray.dx = dx; ray.dy = dy; ray.dist = hit.dist; ray.hitType = hit.type;
    let obsProx = 1 - hit.dist / R;
    if (hit.dist <= 0.01) obsProx = 1;
    inp[4 * r + 3] = clamp01(obsProx * 1.12);
  }

  const sectorHalf = (n > 1 ? (2 * fan) / (n - 1) : fan) * 0.62;
  const maxAng = fan + sectorHalf;
  const R2 = R * R;
  const rayOf = (rel) => clamp(Math.round(((rel + fan) / (2 * fan)) * (n - 1)), 0, n - 1);
  const tryChannel = (xc, yc, channel, kind, id, isPrimaryChannel, isDangerChannel) => {
    const dx = xc - c.x, dy = yc - c.y;
    const d2 = dx * dx + dy * dy;
    if (d2 > R2 || d2 < 1e-4) return;
    const rel = normAngle(Math.atan2(dy, dx) - c.angle);
    if (rel < -maxAng || rel > maxAng) return;
    const rIdx = rayOf(rel);
    const d = Math.sqrt(d2);
    if (d > rays[rIdx].dist + 8) return; // 被障碍遮挡
    const prox = clamp01(1 - d / R);
    const idx = rIdx * 4 + channel;
    const prev = inp[idx];
    if (prox > prev) {
      inp[idx] = prox;
      det[idx] = { prox, x: xc, y: yc, kind, id, dist: d };
    }
    if (isPrimaryChannel && (!c.senseTarget || prox > c.senseTarget.prox)) {
      c.senseTarget = { kind, x: xc, y: yc, id, dist: d, prox, ray: rIdx };
    }
    if (isDangerChannel && prox > c.senseThreatProx) {
      c.senseThreatProx = prox;
      c.senseThreat = { kind, x: xc, y: yc, id, dist: d, prox, ray: rIdx };
    }
  };

  const isCarn = sp.key === 'carn';
  // 2) 附近植物
  const cs = grids.cellSize, cols = grids.cols, rows = grids.rows;
  const c0x = clamp(((c.x - R) / cs) | 0, 0, cols - 1), c1x = clamp(((c.x + R) / cs) | 0, 0, cols - 1);
  const c0y = clamp(((c.y - R) / cs) | 0, 0, rows - 1), c1y = clamp(((c.y + R) / cs) | 0, 0, rows - 1);
  for (let gy = c0y; gy <= c1y; gy++) {
    for (let gx = c0x; gx <= c1x; gx++) {
      const arr = grids.plantCells[gy * cols + gx];
      for (let i = 0; i < arr.length; i++) {
        const p = arr[i];
        if (!p.alive) continue;
        tryChannel(p.x, p.y, 0, 'plant', p.id, !isCarn, false);
      }
    }
  }
  // 3) 附近生物
  for (let gy = c0y; gy <= c1y; gy++) {
    for (let gx = c0x; gx <= c1x; gx++) {
      const arr = grids.creatureCells[gy * cols + gx];
      for (let i = 0; i < arr.length; i++) {
        const o = arr[i];
        if (!o.alive || o === c) continue;
        if (o.species.key === 'herb') {
          tryChannel(o.x, o.y, 1, 'herb', o.id, isCarn, false);
        } else {
          tryChannel(o.x, o.y, 2, 'carn', o.id, false, !isCarn);
        }
      }
    }
  }
  // 4) 自身能量比例
  inp[4 * n] = clamp01(c.energy / c.capacity);
  // 5) 前馈计算
  forwardBrain(c.brain);
  c.steer = c.brain.output[0];
  c.throttle = c.brain.output[1];
}