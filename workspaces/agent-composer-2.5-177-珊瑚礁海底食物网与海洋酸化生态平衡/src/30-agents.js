(() => {
  'use strict';
  const RI = window.ReefEcoInternal;

  RI.AgentPool = class AgentPool {
    constructor(seed) {
      this.rng = RI.makeRng(seed);
      this.agents = [];
      this.coralColonies = [];
      this.snow = [];
      this._spawnAll();
    }

    _spawnAll() {
      const rng = this.rng;
      this.coralColonies = [];
      for (let i = 0; i < 42; i++) {
        this.coralColonies.push({
          x: 120 + rng() * (RI.WORLD_W - 240),
          y: 280 + rng() * 200,
          r: 14 + rng() * 22,
          hue: 330 + rng() * 40,
          phase: rng() * Math.PI * 2,
          health: 0.85 + rng() * 0.15,
          type: rng() < 0.55 ? 'branch' : 'brain'
        });
      }
      const counts = { parrot: 38, shark: 5, urchin: 22, decomp: 16, plankton: 55 };
      const add = (type, n, zoneY) => {
        for (let i = 0; i < n; i++) {
          this.agents.push({
            type,
            x: 80 + rng() * (RI.WORLD_W - 160),
            y: zoneY[0] + rng() * (zoneY[1] - zoneY[0]),
            vx: (rng() - 0.5) * (type === 'shark' ? 1.2 : 2.5),
            vy: (rng() - 0.5) * 1.2,
            energy: 0.5 + rng() * 0.5,
            age: rng() * 200,
            hue: type === 'parrot' ? 175 + rng() * 35 : 0,
            id: `${type}_${i}`
          });
        }
      };
      add('parrot', counts.parrot, [200, 420]);
      add('shark', counts.shark, [180, 380]);
      add('urchin', counts.urchin, [440, RI.WORLD_H - 40]);
      add('decomp', counts.decomp, [460, RI.WORLD_H - 30]);
      add('plankton', counts.plankton, [60, 220]);
      this.snow = [];
      for (let i = 0; i < 120; i++) {
        this.snow.push({
          x: rng() * RI.WORLD_W,
          y: rng() * RI.WORLD_H,
          s: 0.4 + rng() * 1.4,
          vy: 0.15 + rng() * 0.45
        });
      }
    }

    syncTargets(biomass, cover) {
      const scale = {
        parrot: 18 + biomass[RI.F] * 28,
        shark: 3 + biomass[RI.S] * 12,
        urchin: 10 + biomass[RI.U] * 20,
        decomp: 8 + biomass[RI.D] * 14,
        plankton: 30 + biomass[RI.P] * 35
      };
      const byType = {};
      for (const a of this.agents) {
        (byType[a.type] = byType[a.type] || []).push(a);
      }
      for (const type of Object.keys(scale)) {
        const list = byType[type] || [];
        const target = Math.round(scale[type]);
        while (list.length < target) {
          const a = {
            type,
            x: this.rng() * RI.WORLD_W,
            y: type === 'urchin' || type === 'decomp' ? 480 + this.rng() * 100 : 150 + this.rng() * 250,
            vx: (this.rng() - 0.5) * 2,
            vy: (this.rng() - 0.5) * 1,
            energy: 0.6,
            age: 0,
            hue: type === 'parrot' ? 180 : 0,
            id: `${type}_${Date.now()}_${list.length}`
          };
          this.agents.push(a);
          list.push(a);
        }
        while (list.length > target) {
          const rem = list.pop();
          const idx = this.agents.indexOf(rem);
          if (idx >= 0) this.agents.splice(idx, 1);
        }
      }
      const bleach = cover.bleach || 0;
      for (const col of this.coralColonies) {
        col.health = RI.clamp(cover.coral * (1 - bleach * 0.9) + 0.1, 0, 1);
      }
    }

    step(dt, env, biomass) {
      const W = RI.WORLD_W;
      const H = RI.WORLD_H;
      let grazeHits = 0;
      let predHits = 0;
      const parrots = this.agents.filter((a) => a.type === 'parrot');
      const sharks = this.agents.filter((a) => a.type === 'shark');
      const algaeStress = biomass[RI.A];

      for (const a of this.agents) {
        a.age += dt;
        if (a.type === 'plankton') {
          a.x += a.vx * dt * 12 + Math.sin(a.age * 0.05) * 0.3;
          a.y += a.vy * dt * 8 + 0.2;
          if (a.y < 40) a.y = 40;
        } else if (a.type === 'parrot') {
          this._boids(a, parrots, dt, 48, 90);
          if (algaeStress > 0.2 && this.rng() < 0.015 * algaeStress * dt) grazeHits++;
          a.vx += (this.rng() - 0.5) * 0.08;
        } else if (a.type === 'shark') {
          const prey = this._nearest(a, parrots, 200);
          if (prey) {
            const dx = prey.x - a.x;
            const dy = prey.y - a.y;
            const d = Math.hypot(dx, dy) || 1;
            a.vx += (dx / d) * 0.35 * dt * 60;
            a.vy += (dy / d) * 0.22 * dt * 60;
            if (d < 18 && this.rng() < 0.04 * dt * 60) predHits++;
          } else {
            a.vx += (this.rng() - 0.5) * 0.06;
            this._wander(a, dt);
          }
        } else if (a.type === 'urchin') {
          a.x += a.vx * dt * 18;
          a.y += a.vy * dt * 6;
          if (a.y < 400) a.vy += 0.02;
          if (this.rng() < 0.01 * dt * 60) {
            const col = this.coralColonies[Math.floor(this.rng() * this.coralColonies.length)];
            if (col && col.health > 0.15 && sharks.length < 2) grazeHits += 0.3;
          }
        } else {
          a.x += a.vx * dt * 10;
          a.y += Math.sin(a.age * 0.08) * 0.15;
        }
        const sp = Math.hypot(a.vx, a.vy);
        const maxSp = a.type === 'shark' ? 2.8 : a.type === 'urchin' ? 1.2 : 3.2;
        if (sp > maxSp) {
          a.vx = (a.vx / sp) * maxSp;
          a.vy = (a.vy / sp) * maxSp;
        }
        if (a.x < 20) { a.x = 20; a.vx *= -0.5; }
        if (a.x > W - 20) { a.x = W - 20; a.vx *= -0.5; }
        if (a.y < 50) { a.y = 50; a.vy *= -0.3; }
        if (a.y > H - 15) { a.y = H - 15; a.vy *= -0.5; }
      }

      for (const s of this.snow) {
        s.y += s.vy * dt * 22;
        s.x += Math.sin(s.y * 0.02) * 0.15;
        if (s.y > H) {
          s.y = 0;
          s.x = this.rng() * W;
        }
      }
      return {
        graze: 1 + grazeHits * 0.02 * RI.clamp(biomass[RI.F], 0.2, 2),
        pred: 1 + predHits * 0.03 * RI.clamp(biomass[RI.S], 0.05, 1.5)
      };
    }

    _nearest(self, list, maxD) {
      let best = null;
      let bd = maxD;
      for (const o of list) {
        const d = Math.hypot(o.x - self.x, o.y - self.y);
        if (d < bd) { bd = d; best = o; }
      }
      return best;
    }

    _boids(b, flock, dt, sepR, cohR) {
      let ax = 0; let ay = 0;
      let cx = 0; let cy = 0; let n = 0;
      for (const o of flock) {
        if (o === b) continue;
        const dx = o.x - b.x;
        const dy = o.y - b.y;
        const d = Math.hypot(dx, dy);
        if (d < sepR && d > 0.1) {
          ax -= dx / d * 0.8;
          ay -= dy / d * 0.8;
        }
        if (d < cohR) { cx += o.x; cy += o.y; n++; }
      }
      if (n > 0) {
        cx = cx / n - b.x;
        cy = cy / n - b.y;
        ax += cx * 0.02;
        ay += cy * 0.02;
      }
      b.vx += ax * dt * 40;
      b.vy += ay * dt * 40;
      b.vx += (this.rng() - 0.5) * 0.04;
    }

    _wander(a, dt) {
      a.vx += Math.sin(a.age * 0.07) * 0.05 * dt * 60;
      a.vy += Math.cos(a.age * 0.05) * 0.03 * dt * 60;
    }

    pick(x, y) {
      for (const col of this.coralColonies) {
        if (Math.hypot(col.x - x, col.y - y) < col.r + 8) {
          return { kind: 'coral', ref: col };
        }
      }
      let best = null;
      let bd = 22;
      for (const a of this.agents) {
        const d = Math.hypot(a.x - x, a.y - y);
        if (d < bd) { bd = d; best = a; }
      }
      if (best) return { kind: 'agent', ref: best };
      return null;
    }
  };
})();