(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  function wrapX(x) {
    const w = RI.WORLD_W;
    if (x < 8) return x + w - 16;
    if (x > w - 8) return x - w + 16;
    return x;
  }

  RI.AgentPool = class AgentPool {
    constructor(seed) {
      this.seed = seed;
      this.rng = RI.makeRng(seed);
      this.agents = [];
      this.coralColonies = [];
      this.algaePatches = [];
      this.snow = [];
      this.detritus = [];
      this.sandPuffs = [];
      this.grazeEvents = 0;
      this.predEvents = 0;
      this.recycleEvents = 0;
      this._spawnAll();
    }

    reset(seed) {
      this.seed = seed == null ? this.seed : seed;
      this.rng = RI.makeRng(this.seed);
      this.agents = [];
      this.coralColonies = [];
      this.algaePatches = [];
      this.snow = [];
      this.detritus = [];
      this.sandPuffs = [];
      this.grazeEvents = 0;
      this.predEvents = 0;
      this.recycleEvents = 0;
      this._spawnAll();
    }

    _spawnAll() {
      const rng = this.rng;
      const W = RI.WORLD_W;
      const H = RI.WORLD_H;
      for (let i = 0; i < 28; i++) {
        const kind = rng() < 0.42 ? 'staghorn' : rng() < 0.7 ? 'brain' : 'table';
        this.coralColonies.push({
          id: 'coral_' + i,
          kind,
          x: 70 + rng() * (W - 140),
          y: H * 0.30 + rng() * (H * 0.28),
          scale: 0.72 + rng() * 0.7,
          hue: kind === 'brain' ? 18 + rng() * 22 : 338 + rng() * 36,
          phase: rng() * Math.PI * 2,
          health: 0.82 + rng() * 0.16,
          branches: 4 + Math.floor(rng() * 4)
        });
      }
      for (let i = 0; i < 18; i++) {
        this.algaePatches.push({
          x: 50 + rng() * (W - 100),
          y: H * 0.42 + rng() * (H * 0.42),
          r: 10 + rng() * 18,
          phase: rng() * 6.28,
          vigor: 0.3 + rng() * 0.4
        });
      }
      const add = (type, n, y0, y1, spd) => {
        for (let i = 0; i < n; i++) {
          this.agents.push({
            id: type + '_' + i,
            type,
            x: 40 + rng() * (W - 80),
            y: y0 + rng() * (y1 - y0),
            vx: (rng() - 0.5) * spd,
            vy: (rng() - 0.5) * spd * 0.45,
            energy: 0.45 + rng() * 0.5,
            age: rng() * 80,
            size: type === 'shark' ? 1.15 + rng() * 0.25 : type === 'parrot' ? 0.85 + rng() * 0.3 : 0.7 + rng() * 0.4,
            hue: type === 'parrot' ? 168 + rng() * 40 : type === 'plankton' ? 150 + rng() * 40 : 0,
            heading: rng() * Math.PI * 2,
            bite: 0,
            target: null
          });
        }
      };
      add('plankton', 52, H * 0.06, H * 0.28, 0.6);
      add('parrot', 38, H * 0.26, H * 0.62, 2.4);
      add('shark', 5, H * 0.22, H * 0.55, 1.5);
      add('urchin', 22, H * 0.62, H * 0.92, 0.45);
      add('decomp', 16, H * 0.74, H * 0.95, 0.4);
      for (let i = 0; i < 140; i++) {
        this.snow.push({
          x: rng() * W,
          y: rng() * H,
          s: 0.4 + rng() * 1.6,
          vy: 0.12 + rng() * 0.5,
          drift: rng() * 6.28
        });
      }
    }

    count(type) {
      let n = 0;
      for (const a of this.agents) if (a.type === type) n++;
      return n;
    }

    syncTargets(biomass) {
      const want = {
        plankton: Math.round(RI.clamp(28 + biomass[RI.P] * 22, 18, 70)),
        parrot: Math.round(RI.clamp(10 + biomass[RI.F] * 36, 4, 56)),
        shark: Math.round(RI.clamp(1 + biomass[RI.S] * 18, 1, 8)),
        urchin: Math.round(RI.clamp(6 + biomass[RI.U] * 28, 4, 36)),
        decomp: Math.round(RI.clamp(6 + biomass[RI.D] * 22, 4, 30))
      };
      const rng = this.rng;
      const H = RI.WORLD_H;
      const zones = {
        plankton: [H * 0.06, H * 0.28],
        parrot: [H * 0.26, H * 0.62],
        shark: [H * 0.22, H * 0.55],
        urchin: [H * 0.62, H * 0.92],
        decomp: [H * 0.74, H * 0.95]
      };
      for (const type of Object.keys(want)) {
        let have = this.count(type);
        while (have < want[type]) {
          const z = zones[type];
          this.agents.push({
            id: type + '_n' + have + '_' + Math.floor(rng() * 9999),
            type,
            x: 40 + rng() * (RI.WORLD_W - 80),
            y: z[0] + rng() * (z[1] - z[0]),
            vx: (rng() - 0.5) * 1.4,
            vy: (rng() - 0.5) * 0.6,
            energy: 0.55,
            age: 0,
            size: 0.9,
            hue: 180,
            heading: rng() * 6.28,
            bite: 0,
            target: null
          });
          have++;
        }
        if (have > want[type] + 1) {
          for (let i = this.agents.length - 1; i >= 0 && have > want[type]; i--) {
            if (this.agents[i].type === type && this.agents[i].energy < 0.35) {
              this.detritus.push({
                x: this.agents[i].x,
                y: Math.min(RI.WORLD_H - 18, this.agents[i].y + 12),
                life: 1,
                mass: 0.4
              });
              this.agents.splice(i, 1);
              have--;
            }
          }
          for (let i = this.agents.length - 1; i >= 0 && have > want[type]; i--) {
            if (this.agents[i].type === type) {
              this.agents.splice(i, 1);
              have--;
            }
          }
        }
      }
      const coralWant = Math.round(RI.clamp(10 + biomass[RI.C] * 16, 8, 32));
      while (this.coralColonies.length < coralWant) {
        const i = this.coralColonies.length;
        this.coralColonies.push({
          id: 'coral_n' + i,
          kind: rng() < 0.5 ? 'staghorn' : 'brain',
          x: 70 + rng() * (RI.WORLD_W - 140),
          y: RI.WORLD_H * 0.30 + rng() * (RI.WORLD_H * 0.28),
          scale: 0.6 + rng() * 0.5,
          hue: 340,
          phase: rng() * 6.28,
          health: 0.6,
          branches: 5
        });
      }
      while (this.coralColonies.length > coralWant) this.coralColonies.pop();
    }

    _nearest(list, x, y, pred) {
      let best = null;
      let bd = 1e9;
      for (const it of list) {
        if (pred && !pred(it)) continue;
        const dx = it.x - x;
        const dy = it.y - y;
        const d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = it; }
      }
      return best;
    }

    step(dt, env, biomass, cover) {
      const H = RI.WORLD_H;
      const W = RI.WORLD_W;
      const bleach = env.bleachFrac || 0;
      this.grazeEvents *= 0.92;
      this.predEvents *= 0.92;
      this.recycleEvents *= 0.92;

      for (const col of this.coralColonies) {
        col.health = RI.clamp(col.health + (cover.coral - 0.45) * 0.01 - bleach * 0.012, 0.08, 1);
        col.phase += dt * 1.4;
      }
      for (const al of this.algaePatches) {
        al.vigor = RI.clamp(0.15 + cover.algae * 1.1, 0.08, 1.2);
        al.phase += dt * 1.1;
      }

      const parrots = [];
      const sharks = [];
      for (const a of this.agents) {
        if (a.type === 'parrot') parrots.push(a);
        if (a.type === 'shark') sharks.push(a);
      }

      for (const a of this.agents) {
        a.age += dt * 8;
        a.bite = Math.max(0, a.bite - dt * 2.2);
        if (a.type === 'plankton') {
          a.vx += Math.sin(a.age * 0.7 + a.x * 0.01) * 0.08;
          a.vy += Math.cos(a.age * 0.5) * 0.04 - 0.01;
          a.vx *= 0.96; a.vy *= 0.96;
          a.x = wrapX(a.x + a.vx);
          a.y = RI.clamp(a.y + a.vy, H * 0.05, H * 0.30);
          a.energy = RI.clamp(a.energy + 0.01 * (1.1 - (env.sst - 27) * 0.08), 0.2, 1);
        } else if (a.type === 'parrot') {
          let ax = 0, ay = 0, cx = 0, cy = 0, sx = 0, sy = 0, n = 0;
          for (const b of parrots) {
            if (b === a) continue;
            const dx = b.x - a.x, dy = b.y - a.y;
            const d2 = dx * dx + dy * dy;
            if (d2 < 1600) {
              n++;
              cx += b.x; cy += b.y;
              ax += b.vx; ay += b.vy;
              if (d2 < 280) { sx -= dx / (d2 + 8); sy -= dy / (d2 + 8); }
            }
          }
          if (n) {
            ax = ax / n - a.vx; ay = ay / n - a.vy;
            cx = cx / n - a.x; cy = cy / n - a.y;
          }
          const algae = this._nearest(this.algaePatches, a.x, a.y);
          let fx = 0, fy = 0;
          if (algae) {
            fx = (algae.x - a.x) * 0.012;
            fy = (algae.y - a.y) * 0.012;
            const dist = Math.hypot(algae.x - a.x, algae.y - a.y);
            if (dist < 22) {
              a.bite = 1;
              a.energy = RI.clamp(a.energy + 0.04, 0, 1);
              algae.vigor *= 0.985;
              this.grazeEvents += 1;
              if (this.rng() < 0.08) {
                this.sandPuffs.push({ x: a.x, y: a.y + 8, life: 1 });
              }
            }
          }
          for (const sh of sharks) {
            const dx = a.x - sh.x, dy = a.y - sh.y;
            const d = Math.hypot(dx, dy);
            if (d < 90) {
              fx += (dx / (d + 1)) * 1.8;
              fy += (dy / (d + 1)) * 1.4;
            }
          }
          const coral = this._nearest(this.coralColonies, a.x, a.y);
          if (coral && bleach > 0.45) {
            fx += (a.x - coral.x) * 0.002;
          }
          a.vx += (ax * 0.08 + cx * 0.01 + sx * 0.35 + fx) * dt * 18;
          a.vy += (ay * 0.08 + cy * 0.01 + sy * 0.35 + fy) * dt * 18;
          a.vx *= 0.94; a.vy *= 0.94;
          const spd = Math.hypot(a.vx, a.vy);
          if (spd > 3.4) { a.vx *= 3.4 / spd; a.vy *= 3.4 / spd; }
          a.x = wrapX(a.x + a.vx);
          a.y = RI.clamp(a.y + a.vy, H * 0.24, H * 0.66);
          a.heading = Math.atan2(a.vy, a.vx);
          a.energy = RI.clamp(a.energy - 0.004, 0.12, 1);
        } else if (a.type === 'shark') {
          const prey = this._nearest(parrots, a.x, a.y);
          let tx = a.x + Math.cos(a.age * 0.15) * 40;
          let ty = H * 0.38 + Math.sin(a.age * 0.11) * 50;
          if (prey) { tx = prey.x; ty = prey.y; }
          a.vx += (tx - a.x) * 0.012;
          a.vy += (ty - a.y) * 0.012;
          a.vx *= 0.95; a.vy *= 0.95;
          const spd = Math.hypot(a.vx, a.vy);
          if (spd > 2.6) { a.vx *= 2.6 / spd; a.vy *= 2.6 / spd; }
          a.x = wrapX(a.x + a.vx);
          a.y = RI.clamp(a.y + a.vy, H * 0.18, H * 0.60);
          a.heading = Math.atan2(a.vy, a.vx);
          if (prey && Math.hypot(prey.x - a.x, prey.y - a.y) < 16) {
            prey.energy -= 0.25;
            a.energy = RI.clamp(a.energy + 0.12, 0, 1);
            a.bite = 1;
            this.predEvents += 1;
            this.detritus.push({ x: prey.x, y: prey.y, life: 1, mass: 0.5 });
          }
        } else if (a.type === 'urchin') {
          const algae = this._nearest(this.algaePatches, a.x, a.y);
          if (algae) {
            a.vx += Math.sign(algae.x - a.x) * 0.04;
            a.vy += Math.sign(algae.y - a.y) * 0.02;
            if (Math.hypot(algae.x - a.x, algae.y - a.y) < 16) {
              algae.vigor *= 0.99;
              a.bite = 1;
              this.grazeEvents += 0.6;
              a.energy = RI.clamp(a.energy + 0.02, 0, 1);
            }
          }
          if (cover.algae < 0.12 && biomass[RI.F] < 0.35) {
            const coral = this._nearest(this.coralColonies, a.x, a.y);
            if (coral) {
              a.vx += Math.sign(coral.x - a.x) * 0.03;
              if (Math.hypot(coral.x - a.x, coral.y - a.y) < 18) {
                coral.health = Math.max(0.08, coral.health - 0.01);
                this.grazeEvents += 0.3;
              }
            }
          }
          a.vx *= 0.9; a.vy *= 0.9;
          a.x = wrapX(a.x + a.vx);
          a.y = RI.clamp(a.y + a.vy, H * 0.60, H * 0.94);
        } else if (a.type === 'decomp') {
          const food = this._nearest(this.detritus, a.x, a.y);
          if (food) {
            a.vx += Math.sign(food.x - a.x) * 0.05;
            a.vy += Math.sign(food.y - a.y) * 0.03;
            if (Math.hypot(food.x - a.x, food.y - a.y) < 14) {
              food.life -= 0.08;
              a.energy = RI.clamp(a.energy + 0.05, 0, 1);
              this.recycleEvents += 1;
            }
          } else {
            a.vx += (this.rng() - 0.5) * 0.08;
          }
          a.vx *= 0.9; a.vy *= 0.9;
          a.x = wrapX(a.x + a.vx);
          a.y = RI.clamp(a.y + a.vy, H * 0.72, H * 0.96);
        }
      }

      for (const p of this.snow) {
        p.y += p.vy * dt * 28;
        p.x += Math.sin(p.drift + p.y * 0.01) * 0.25;
        if (p.y > H) { p.y = -4; p.x = this.rng() * W; }
        p.x = wrapX(p.x);
      }
      for (let i = this.detritus.length - 1; i >= 0; i--) {
        this.detritus[i].y = Math.min(H - 12, this.detritus[i].y + 0.35);
        this.detritus[i].life -= dt * 0.15;
        if (this.detritus[i].life <= 0) this.detritus.splice(i, 1);
      }
      for (let i = this.sandPuffs.length - 1; i >= 0; i--) {
        this.sandPuffs[i].life -= dt * 1.4;
        this.sandPuffs[i].y += 0.2;
        if (this.sandPuffs[i].life <= 0) this.sandPuffs.splice(i, 1);
      }

      const graze = RI.clamp(0.94 + this.grazeEvents / 180, 0.90, 1.08);
      const pred = RI.clamp(0.94 + this.predEvents / 30, 0.90, 1.10);
      const recycle = RI.clamp(0.84 + this.recycleEvents / 50, 0.76, 1.2);
      const photo = RI.clamp(0.82 + this.count('plankton') / 90, 0.75, 1.15);
      return { graze, pred, recycle, photo };
    }

    pick(x, y) {
      let best = null;
      let bd = 28;
      for (const a of this.agents) {
        const d = Math.hypot(a.x - x, a.y - y) / (a.size || 1);
        if (d < bd) { bd = d; best = { kind: 'agent', ref: a }; }
      }
      for (const c of this.coralColonies) {
        const d = Math.hypot(c.x - x, c.y - y) / c.scale;
        if (d < bd + 8) { bd = d; best = { kind: 'coral', ref: c }; }
      }
      if (!best) {
        let nearest = this.coralColonies[0];
        let nd = 1e9;
        for (const c of this.coralColonies) {
          const d = Math.hypot(c.x - x, c.y - y);
          if (d < nd) { nd = d; nearest = c; }
        }
        if (nearest) best = { kind: 'coral', ref: nearest };
      }
      return best;
    }
  };
})();
