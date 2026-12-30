// ───────────────────────── 双物种生物：基因表达、代谢、进食、扑杀、繁殖与谱系 ─────────────────────────
function deriveTraits(sp, g) {
  const size = g.size;
  const cap = (sp.capBase || 110) * Math.pow(size, 1.02);
  return {
    r: sp.baseR * size,
    maxSpeed: sp.baseSpeed * g.speed * (0.94 + 0.06 * size),
    turnRate: sp.baseTurn * g.turn / (0.68 + 0.36 * size),
    senseRange: sp.senseBase * g.sense,
    capacity: cap,
    reproThreshold: Math.min(cap * 0.94, sp.reproBase * Math.pow(size, 0.9) * g.repro),
    maxHp: sp.baseHp + sp.hpPerSize * Math.pow(size, 1.35),
    dmg: sp.dmg * Math.pow(size, 1.25),
    basal: sp.baseBasal * Math.pow(size, 1.35),
    moveCoef: sp.baseMove * Math.pow(g.speed, sp.speedCostExp != null ? sp.speedCostExp : 1.55),
    lifespan: 118 + 44 * size
  };
}

function createCreature(opts) {
  const sp = opts.species;
  const genes = opts.genes || createGenes(sp, S.simRng);
  const brain = opts.brain || createBrain(sp, S.simRng);
  const tr = deriveTraits(sp, genes);
  const uid = S.lineage.nextUid++;
  const id = `${sp.prefix}-${String(++S.lineage.counters[sp.key]).padStart(3, '0')}`;
  const familyId = `F-${String(S.lineage.nextFam++).padStart(3, '0')}`;
  const nRays = sp.rays;
  const rays = [];
  for (let r = 0; r < nRays; r++) rays.push({ off: 0, ang: 0, dx: 1, dy: 0, dist: tr.senseRange, hitType: null });
  const c = {
    uid, id, species: sp, genes, brain, gen: opts.gen || 0, familyId,
    parentId: opts.parentId != null ? opts.parentId : null,
    x: opts.x, y: opts.y, angle: opts.angle != null ? opts.angle : S.simRng() * TAU,
    speed: 0, energy: opts.energy != null ? opts.energy : tr.capacity * 0.55,
    capacity: tr.capacity, threshold: tr.reproThreshold, r: tr.r, maxHp: tr.maxHp, hp: tr.maxHp,
    dmg: tr.dmg, maxSpeed: tr.maxSpeed, turnRate: tr.turnRate, senseRange: tr.senseRange,
    basal: tr.basal, moveCoef: tr.moveCoef, lifespan: tr.lifespan,
    age: opts.age || 0, offspring: 0, kills: 0, meals: 0,
    reproCd: opts.reproCd != null ? opts.reproCd : (5 + S.simRng() * 6),
    atkCd: 0, alive: true, deathCause: null, deathT: null, killedBy: null,
    steer: 0, throttle: 0.5, rays,
    senseDet: new Array(4 * nRays).fill(null), senseTarget: null, senseThreat: null, senseThreatProx: 0,
    flash: 0, eatFlash: 0, hitFlash: 0, birthFlash: opts.birthFlash != null ? opts.birthFlash : 0.6,
    wobble: S.simRng() * TAU, swimPhase: S.simRng() * TAU, energyRate: 0, state: '巡游中',
    patternSeed: Math.floor(S.simRng() * 1000), lineageNode: null
  };
  // 祖先父节点链条
  const node = {
    uid, id, parentId: c.parentId, species: sp.key, familyId, gen: c.gen, hue: c.genes.hue,
    birthT: S.simTime, deathT: null, alive: true, cause: null, name: id
  };
  c.lineageNode = node;
  S.lineage.nodes.push(node);
  S.lineage.byId.set(id, node);
  S.creatures.push(c);
  return c;
}

function spawnFounder(speciesKey, x, y, opts = {}) {
  const sp = speciesKey === 'carn' ? CFG.CARN : CFG.HERB;
  const rng = S.simRng;
  const genes = opts.genes || createGenes(sp, rng);
  const brain = opts.brain || createBrain(sp, rng);
  const tr = deriveTraits(sp, genes);
  const energy = opts.energy != null ? opts.energy : tr.capacity * (0.5 + rng() * 0.12);
  return createCreature({
    species: sp, genes, brain, gen: 0, parentId: null, x, y, angle: rng() * TAU,
    energy, age: 3 + rng() * 18, reproCd: 6 + rng() * 7, birthFlash: 0
  });
}

function spawnOffspring(parent) {
  if (S.creatures.length >= CFG.MAX_CREATURES) return null;
  const sp = parent.species;
  const rng = S.simRng;
  const mut = S.params.mutation;
  const genes = mutateGenes(parent.genes, sp, mut, rng);
  const brain = mutateBrain(parent.brain, sp, mut, rng);
  const tr = deriveTraits(sp, genes);
  const E = parent.energy;
  const carn = parent.species.key === 'carn';
  const childEnergy = Math.max(10, E * (carn ? 0.36 : 0.40));
  parent.energy = Math.max(8, E * (carn ? 0.38 : 0.38));
  const perp = parent.angle + Math.PI / 2;
  const off = parent.r * 1.25 + 3;
  let cx = parent.x + Math.cos(perp) * off, cy = parent.y + Math.sin(perp) * off;
  if (isWater(cx, cy)) { cx = parent.x - Math.cos(perp) * off; cy = parent.y - Math.sin(perp) * off; }
  if (isWater(cx, cy) || cx < 16 || cy < 16 || cx > S.W - 16 || cy > S.H - 16) { cx = parent.x; cy = parent.y; }
  const child = createCreature({
    species: sp, genes, brain, gen: parent.gen + 1, parentId: parent.id,
    x: cx, y: cy, angle: parent.angle + (rng() - 0.5) * 1.1,
    energy: Math.min(childEnergy, tr.capacity), age: 0, reproCd: 4 + rng() * 2, birthFlash: 1
  });
  S.stats.births++;
  ringFx(cx, cy, parent.r * 3.2, sp.key === 'carn' ? 'rgba(251,160,120,0.75)' : 'rgba(140,240,200,0.75)', 1.8, 0.55);
  sparkBurst(cx, cy, 5, sp.key === 'carn' ? 'rgba(253,186,116,0.8)' : 'rgba(153,246,228,0.8)', 38, 1.8);
  return child;
}

const DEATH_LABEL = { starvation: '饥饿', predation: '被捕食', oldAge: '寿终', cold: '寒潮冻毙' };

function die(c, cause, killer) {
  if (!c.alive) return;
  c.alive = false;
  c.deathCause = cause;
  c.deathT = S.simTime;
  c.killedBy = killer ? killer.id : null;
  if (cause === 'starvation') S.stats.deathsStarve++;
  else if (cause === 'predation') S.stats.deathsPredation++;
  else if (cause === 'oldAge') S.stats.deathsAge++;
  else if (cause === 'cold') S.stats.deathsCold++;
  if (c.lineageNode) { c.lineageNode.alive = false; c.lineageNode.deathT = S.simTime; c.lineageNode.cause = cause; }
  if (UI.selectedId === c.id) S.selectedDeath = { id: c.id, cause };

  // 腐殖养分：尸体化作沃土，催生周边植物
  const cx = clamp(c.x, 30, S.W - 30), cy = clamp(c.y, 30, S.H - 30);
  const hue = c.genes.hue;
  S.blooms.push({ x: cx, y: cy, r: 58 + c.r * 3.6, t: 0, dur: 5.5, hue: c.species.key === 'carn' ? 34 : 120 });
  const w = S.world;
  const nSp = 4 + Math.floor(S.simRng() * 3);
  let spawned = 0;
  for (let i = 0; i < nSp; i++) {
    const a = S.simRng() * TAU, d = 12 + S.simRng() * (38 + c.r * 3.2);
    const px = cx + Math.cos(a) * d, py = cy + Math.sin(a) * d;
    const p = spawnPlant(px, py, { mature: false, big: i === 0 });
    if (p) spawned++;
  }
  // 提升周边细胞承载力（短期沃土）
  const ci0x = clamp(Math.floor((cx - 96) / w.cell), 0, w.cols - 1), ci1x = clamp(Math.floor((cx + 96) / w.cell), 0, w.cols - 1);
  const ci0y = clamp(Math.floor((cy - 96) / w.cell), 0, w.rows - 1), ci1y = clamp(Math.floor((cy + 96) / w.cell), 0, w.rows - 1);
  for (let gy = ci0y; gy <= ci1y; gy++) for (let gx = ci0x; gx <= ci1x; gx++) {
    const dx = (gx + 0.5) * w.cell - cx, dy = (gy + 0.5) * w.cell - cy;
    if (dx * dx + dy * dy < 96 * 96) w.boost[gy * w.cols + gx] = Math.min(3.2, w.boost[gy * w.cols + gx] + 0.85);
  }
  ringFx(cx, cy, 42 + c.r * 4, cause === 'predation' ? 'rgba(251,113,133,0.7)' : `hsla(${hue},60%,65%,0.65)`, 2, 0.75);
  sparkBurst(cx, cy, 10, cause === 'predation' ? 'rgba(251,140,130,0.85)' : `hsla(${hue},70%,68%,0.8)`, 55, 2.2);
  sparkBurst(cx, cy, spawned, 'rgba(190,245,140,0.85)', 30, 1.7);
}

function countSpecies() {
  let herb = 0, carn = 0;
  for (let i = 0; i < S.creatures.length; i++) {
    if (!S.creatures[i].alive) continue;
    if (S.creatures[i].species.key === 'herb') herb++; else carn++;
  }
  return { herb, carn, plants: S.plants.length, total: herb + carn };
}

function sampleSeries(force) {
  const cs = countSpecies();
  const sr = S.series;
  sr.t.push(S.simTime); sr.plant.push(cs.plants); sr.herb.push(cs.herb); sr.carn.push(cs.carn);
  if (sr.t.length > CFG.MAX_SERIES) {
    const cut = sr.t.length - CFG.MAX_SERIES;
    sr.t.splice(0, cut); sr.plant.splice(0, cut); sr.herb.splice(0, cut); sr.carn.splice(0, cut);
  }
}

// ───────── 初始种群与重置 ─────────
function initPopulation() {
  const rng = S.simRng;
  // 初始植物：按肥力加权散布
  let tries = 0;
  while (S.plants.length < CFG.INIT_PLANTS && tries++ < CFG.INIT_PLANTS * 6) {
    naturalSpawnPlant(true);
  }
  // 食草者：4 个草甸聚落
  const herbCenters = [];
  for (let i = 0; i < 4; i++) herbCenters.push(randomLandPoint(rng, 0.42, 200));
  const nH = CFG.INIT_HERB;
  for (let i = 0; i < nH; i++) {
    const ctr = herbCenters[i % herbCenters.length];
    let x = ctr.x + gauss(rng) * 130, y = ctr.y + gauss(rng) * 95;
    if (x < 50 || y < 50 || x > S.W - 50 || y > S.H - 50 || isWater(x, y)) {
      const p = randomLandPoint(rng, 0.3); x = p.x; y = p.y;
    }
    spawnFounder('herb', x, y);
  }
  // 食肉者：3 个猎群
  const carnCenters = [];
  for (let i = 0; i < 3; i++) carnCenters.push(randomLandPoint(rng, 0.28, 200));
  const nC = CFG.INIT_CARN;
  for (let i = 0; i < nC; i++) {
    const ctr = carnCenters[i % carnCenters.length];
    let x = ctr.x + gauss(rng) * 115, y = ctr.y + gauss(rng) * 85;
    if (x < 50 || y < 50 || x > S.W - 50 || y > S.H - 50 || isWater(x, y)) {
      const p = randomLandPoint(rng, 0.22); x = p.x; y = p.y;
    }
    spawnFounder('carn', x, y);
  }
}

function resetSimulation(seedStr) {
  S.seed = String(seedStr || 'evo-2026').trim() || 'evo-2026';
  S.seedNum = hashStr(S.seed);
  S.W = CFG.WORLD_W;
  S.H = computeWorldHeight(window.innerWidth || 1600, window.innerHeight || 900);
  S.simRng = mulberry32(S.seedNum ^ 0x85ebca6b);
  S.world = buildWorld(S.seed, S.W, S.H);
  S.plants = []; S.rocks = []; S.creatures = []; S.particles = []; S.floaters = [];
  S.coldZones = []; S.blooms = [];
  S.events = { foodRain: { t: 0, dur: 0 }, iceAge: { t: 0, dur: 0 } };
  S.iceStrength = 0; S.simTime = 0; S.sampleAcc = 0; S.growthDebt = 0; S.rainDebt = 0; S.witherDebt = 0;
  S.rockSeq = 1; S.selectedDeath = null;
  S.lineage = { nodes: [], byId: new Map(), nextUid: 1, nextFam: 1, nextPlantId: 1, counters: { herb: 0, carn: 0 } };
  S.series = { t: [], plant: [], herb: [], carn: [] };
  S.stats = { births: 0, deathsStarve: 0, deathsPredation: 0, deathsAge: 0, deathsCold: 0, killsTotal: 0 };
  initPopulation();
  sampleSeries(true);
}

// ───────── 物种补投（防止彻底灭绝） ─────────
function addSupplement(speciesKey, count) {
  const sp = speciesKey === 'carn' ? CFG.CARN : CFG.HERB;
  const rng = S.simRng;
  const living = S.creatures.filter((c) => c.alive && c.species.key === sp.key);
  let added = 0;
  for (let i = 0; i < count; i++) {
    if (S.creatures.length >= CFG.MAX_CREATURES + 12) break;
    let x, y, genes = null, brain = null, gen = 0, parentId = null, donor = null;
    if (living.length) {
      donor = living[Math.floor(rng() * living.length)];
      genes = mutateGenes(donor.genes, sp, 0.55 + 0.35 * S.params.mutation, rng);
      brain = mutateBrain(donor.brain, sp, 0.55 + 0.35 * S.params.mutation, rng);
      gen = donor.gen + 1; parentId = donor.id;
      let ok = false;
      for (let t = 0; t < 12 && !ok; t++) {
        const a = rng() * TAU, d = 34 + rng() * 95;
        x = donor.x + Math.cos(a) * d; y = donor.y + Math.sin(a) * d;
        ok = x > 40 && y > 40 && x < S.W - 40 && y < S.H - 40 && !isWater(x, y);
      }
      if (!ok) { const p = randomLandPoint(rng, 0.2); x = p.x; y = p.y; }
    } else {
      // 该物种已彻底灭绝：以全新始祖（随机基因 + 全新大脑，Gen 0）重建种群
      genes = createGenes(sp, rng);
      brain = createBrain(sp, rng);
      gen = 0; parentId = null;
      const p = randomLandPoint(rng, 0.3);
      x = p.x; y = p.y;
    }
    const tr = deriveTraits(sp, genes);
    const c = createCreature({
      species: sp, genes, brain, gen, parentId, x, y, angle: rng() * TAU,
      energy: tr.capacity * (0.62 + rng() * 0.12), age: 4 + rng() * 5, reproCd: 4 + rng() * 3, birthFlash: 1
    });
    ringFx(x, y, 34, sp.key === 'carn' ? 'rgba(251,160,110,0.85)' : 'rgba(110,240,200,0.85)', 2, 0.7);
    sparkBurst(x, y, 8, sp.key === 'carn' ? 'rgba(253,186,116,0.85)' : 'rgba(153,246,228,0.85)', 55, 2);
    added++;
  }
  if (added > 0) {
    notify(`物种补投：${added} 只${sp.label}${living.length ? '（继承现存基因库并突变）' : '（新始祖，Gen 0）'}`, sp.key === 'carn' ? 'warn' : undefined);
  } else {
    notify('生态已达个体上限，无法继续补投', 'warn');
  }
  return added;
}

// ───────── 每步模拟：感知 → 决策 → 运动 → 代谢 → 进食/扑杀 → 繁殖 ─────────
function updateCreatures(dt, si) {
  const grids = buildGrids();
  const cs = grids.cellSize, cols = grids.cols, rows = grids.rows;
  const arr = S.creatures;
  const ice = S.iceStrength;
  const baseCold = clamp01((0.36 - si.tempBase) / 0.24);
  // 捕食者相互干扰（领地/争抢）：密度越高，单只捕食者的扑杀效率越低，避免“过度捕猎 → 双双崩盘”
  let nCarn = 0;
  for (let i = 0; i < arr.length; i++) if (arr[i].alive && arr[i].species.key === 'carn') nCarn++;
  const carnInterf = 1 / (1 + Math.max(0, nCarn - 16) / 12);

  for (let i = 0; i < arr.length; i++) {
    const c = arr[i];
    if (!c.alive) continue;
    const sp = c.species, isCarn = sp.key === 'carn';
    c.age += dt;
    if (c.age >= c.lifespan) { die(c, 'oldAge'); continue; }
    if (c.reproCd > 0) c.reproCd -= dt;
    if (c.atkCd > 0) c.atkCd -= dt;
    if (c.flash > 0) c.flash = Math.max(0, c.flash - dt * 3.2);
    if (c.eatFlash > 0) c.eatFlash = Math.max(0, c.eatFlash - dt * 4.5);
    if (c.hitFlash > 0) c.hitFlash = Math.max(0, c.hitFlash - dt * 4.0);
    if (c.birthFlash > 0) c.birthFlash = Math.max(0, c.birthFlash - dt * 2.4);
    c.wobble += dt;

    // 感知 + 神经网络前向
    senseAndThink(c, grids);

    // 寒潮影响
    const zoneChill = coldZoneFactor(c.x, c.y);
    const chill = clamp01(Math.max(ice, zoneChill));
    const coldStress = clamp01(baseCold + 0.95 * ice + 0.85 * zoneChill);

    // 转向与推进
    c.angle += c.steer * c.turnRate * (1 - 0.28 * chill) * dt;
    if (c.angle > Math.PI) c.angle -= TAU; else if (c.angle < -Math.PI) c.angle += TAU;
    const desired = c.throttle * c.maxSpeed * (1 - 0.46 * chill);
    if (c.speed < desired) c.speed = Math.min(desired, c.speed + c.maxSpeed * 4.6 * dt);
    else c.speed = Math.max(desired, c.speed - c.maxSpeed * 2.6 * dt);

    const pad = c.r * 0.5 + 3;
    let nx = c.x + Math.cos(c.angle) * c.speed * dt;
    let ny = c.y + Math.sin(c.angle) * c.speed * dt;
    let bounced = false;
    if (nx < pad) { nx = pad; c.angle = Math.PI - c.angle; bounced = true; }
    else if (nx > S.W - pad) { nx = S.W - pad; c.angle = Math.PI - c.angle; bounced = true; }
    if (ny < pad) { ny = pad; c.angle = -c.angle; bounced = true; }
    else if (ny > S.H - pad) { ny = S.H - pad; c.angle = -c.angle; bounced = true; }
    if (bounced) c.speed *= 0.55;
    // 水体屏障：不可穿越，只可沿岸滑行
    if (isWater(nx, ny)) {
      if (!isWater(nx, c.y)) { ny = c.y; c.speed *= 0.86; }
      else if (!isWater(c.x, ny)) { nx = c.x; c.speed *= 0.86; }
      else { nx = c.x; ny = c.y; c.speed *= 0.7; }
      c.wallCd = (c.wallCd || 0) + dt;
      if (c.wallCd > 0.35) { c.wallCd = 0.2; c.angle += (c.steer >= 0 ? 1 : -1) * 0.5; }
    } else if (c.wallCd) c.wallCd = Math.max(0, c.wallCd - dt);
    // 岩石阻挡
    const rocks = S.rocks;
    if (rocks.length) {
      for (let k = 0; k < rocks.length; k++) {
        const rk = rocks[k];
        const dx = nx - rk.x, dy = ny - rk.y;
        const minD = rk.r * 0.9 + c.r * 0.55;
        const d2 = dx * dx + dy * dy;
        if (d2 < minD * minD && d2 > 1e-4) {
          const d = Math.sqrt(d2);
          nx = rk.x + (dx / d) * minD; ny = rk.y + (dy / d) * minD;
          c.speed *= 0.82;
        }
      }
    }
    c.x = clamp(nx, pad, S.W - pad); c.y = clamp(ny, pad, S.H - pad);

    // 代谢：基础代谢（体型↑ 成本↑）+ 运动耗能（速度基因↑ 成本↑）+ 寒冷产热（小型个体更吃亏）
    const thermo = 1 + coldStress * (0.03 + 0.07 / c.genes.size);
    const basalCost = c.basal * thermo;
    const moveCost = c.moveCoef * (c.speed / c.maxSpeed) * thermo;
    const coldDrain = (1.1 * ice + 1.4 * zoneChill);
    const drain = (basalCost + moveCost + coldDrain) * S.params.metabolism * dt;
    c.energy -= drain;
    c.energyRate = -drain / dt;

    // 进食
    if (!isCarn) {
      // 食草者：啃食植物能量球
      if (c.age > 0.4) {
        const reach = c.r + 9;
        const c0x = clamp(((c.x - reach) / cs) | 0, 0, cols - 1), c1x = clamp(((c.x + reach) / cs) | 0, 0, cols - 1);
        const c0y = clamp(((c.y - reach) / cs) | 0, 0, rows - 1), c1y = clamp(((c.y + reach) / cs) | 0, 0, rows - 1);
        let best = null, bestD = 1e9;
        for (let gy = c0y; gy <= c1y; gy++) for (let gx = c0x; gx <= c1x; gx++) {
          const pa = grids.plantCells[gy * cols + gx];
          for (let j = 0; j < pa.length; j++) {
            const p = pa[j];
            if (!p.alive) continue;
            const dx = p.x - c.x, dy = p.y - c.y;
            const d2 = dx * dx + dy * dy;
            const lim = c.r * 0.8 + p.r + 3.2;
            if (d2 < lim * lim && d2 < bestD) { bestD = d2; best = p; }
          }
        }
        if (best) {
          const gain = best.energy * (0.84 + 0.16 * best.grow);
          c.energy = Math.min(c.capacity, c.energy + gain);
          c.meals++;
          c.eatFlash = 1;
          removePlant(best);
          ringFx(best.x, best.y, 13, 'rgba(190,245,130,0.75)', 1.5, 0.35);
          sparkBurst(best.x, best.y, 3, 'rgba(190,245,130,0.9)', 34, 1.6);
          if (S.floaters.length < 14 && S.simRng() < 0.4) addFloater(best.x, best.y - 6, '+' + Math.round(gain), '#bef264');
        }
      }
    } else {
      // 食肉者：撕咬附近食草者
      if (c.atkCd <= 0 && c.age > 0.6) {
        const reach = c.r + 24;
        const c0x = clamp(((c.x - reach) / cs) | 0, 0, cols - 1), c1x = clamp(((c.x + reach) / cs) | 0, 0, cols - 1);
        const c0y = clamp(((c.y - reach) / cs) | 0, 0, rows - 1), c1y = clamp(((c.y + reach) / cs) | 0, 0, rows - 1);
        let best = null, bestD = 1e9;
        for (let gy = c0y; gy <= c1y; gy++) for (let gx = c0x; gx <= c1x; gx++) {
          const ca = grids.creatureCells[gy * cols + gx];
          for (let j = 0; j < ca.length; j++) {
            const o = ca[j];
            if (!o.alive || o === c || o.species.key !== 'herb') continue;
            const dx = o.x - c.x, dy = o.y - c.y;
            const d2 = dx * dx + dy * dy;
            const lim = c.r + o.r + 4.6;
            if (d2 < lim * lim && d2 < bestD) { bestD = d2; best = o; }
          }
        }
        // 饱食即止：能量接近上限的捕食者不再撕咬猎物（避免“盈余杀戮”把猎物赶尽杀绝）
        if (best && c.energy < c.capacity * 0.92) {
          const dmg = c.dmg * (0.72 + 0.44 * c.throttle) * (1 + 0.18 * coldStress) * carnInterf;
          best.hp -= dmg;
          best.hitFlash = 1;
          c.eatFlash = 0.8;
          c.atkCd = 0.50;
          const mx = (c.x + best.x) / 2, my = (c.y + best.y) / 2;
          sparkBurst(mx, my, 5, 'rgba(255,140,120,0.9)', 52, 2);
          ringFx(mx, my, 12 + c.r, 'rgba(255,150,120,0.6)', 1.6, 0.3);
          if (best.hp <= 0) {
            const preyE = Math.max(0, best.energy);
            const gain = 22 + 9 * best.genes.size + 0.32 * preyE;
            die(best, 'predation', c);
            c.kills++; c.meals++;
            S.stats.killsTotal++;
            c.energy = Math.min(c.capacity, c.energy + gain);
            ringFx(mx, my, 30 + best.r * 2.5, 'rgba(255,170,110,0.85)', 2.2, 0.5);
            addFloater(mx, my - 4, '+' + Math.round(gain), '#fdba74');
          }
        }
      }
    }

    // 饥饿死亡
    if (c.energy <= 0) { c.energy = 0; die(c, 'starvation'); continue; }

    // 无性分裂繁殖
    if (c.energy >= c.threshold && c.age >= sp.matureAge && c.reproCd <= 0 && S.creatures.length < CFG.MAX_CREATURES) {
      if (spawnOffspring(c)) c.offspring++;
      c.reproCd = sp.reproCdBase + S.simRng() * sp.reproCdVar;
    }

    // 行为状态标签
    if (isCarn) {
      if (c.senseTarget) c.state = '追猎中';
      else if (c.energy < c.capacity * 0.35) c.state = '饥饿搜寻';
      else c.state = '巡游伏击';
    } else {
      if (c.senseThreatProx > 0.18) c.state = '警觉逃逸';
      else if (c.senseTarget) c.state = '觅食中';
      else if (c.energy < c.capacity * 0.3) c.state = '饥饿觅食';
      else c.state = '悠闲巡游';
    }
  }

  // 清理死亡个体
  let removed = false;
  for (let i = S.creatures.length - 1; i >= 0; i--) {
    if (!S.creatures[i].alive) { removed = true; break; }
  }
  if (removed) S.creatures = S.creatures.filter((c) => c.alive);

  // 观测个体死亡提示
  if (S.selectedDeath) {
    const d = S.selectedDeath; S.selectedDeath = null;
    if (UI.selectedId === d.id) {
      notify(`观测对象 ${d.id} 已死亡（${DEATH_LABEL[d.cause] || '未知原因'}）`, 'warn');
      clearSelection(true);
    }
  }
}

function stepSimulation(dt) {
  S.simTime += dt;
  updateEnvironment(dt);
  updateEvents(dt);
  const si = seasonInfo(S.simTime, S.iceStrength);
  updateCreatures(dt, si);
  S.sampleAcc += dt;
  const sd = CFG.SAMPLE_DT;
  if (S.sampleAcc >= sd) {
    while (S.sampleAcc >= sd) S.sampleAcc -= sd;
    sampleSeries(false);
  }
}

// 同步快进（用于测试与种子可复现实验）
function advanceSimulation(seconds) {
  const dt = CFG.STEP_DT;
  let n = Math.round(seconds / dt);
  if (n > 8000) n = 8000;
  for (let i = 0; i < n; i++) stepSimulation(dt);
  return S.simTime;
}