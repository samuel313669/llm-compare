/* Archipelago, currents, collision */
(function () {
  const NM_SCALE = 0.018; // world units per nm for chart

  const ISLANDS = [
    { id: 'harbor', name: '清泉港', x: 0, y: 0, r: 2.8, shallow: 1.6 },
    { id: 'tea', name: '翠羽礁', x: -18, y: 14, r: 3.2, shallow: 2 },
    { id: 'isle', name: '罗盘屿', x: 22, y: -11, r: 4.1, shallow: 2.4 },
    { id: 'reef', name: '暗礁群', x: 8, y: 20, r: 2.2, shallow: 1.3 },
  ];

  const LIGHTS = [
    { x: 0.6, y: -1.2, name: '清泉灯塔' },
    { x: 22.5, y: -12, name: '罗盘屿灯' },
  ];

  AOS.World = {
    nmScale: NM_SCALE,
    islands: ISLANDS,
    lights: LIGHTS,

    init() {
      this.state = {
        x: -4,
        y: -6,
        anchored: false,
        aground: false,
        hullDamage: 0,
        wavePhase: 0,
      };
    },

    sampleCurrent(x, y, strength = 1) {
      const eq = { x: 0.35 * strength, y: 0.02 * strength * Math.sin(x * 0.08) };
      const eddy = {
        x: -0.18 * strength * Math.sin((x - 22) * 0.12 + y * 0.08),
        y: 0.22 * strength * Math.cos((y + 11) * 0.1 - x * 0.06),
      };
      const harbor = {
        x: -0.05 * strength * (x + 4),
        y: -0.05 * strength * (y + 6),
      };
      return {
        x: eq.x + eddy.x + harbor.x,
        y: eq.y + eddy.y + harbor.y,
      };
    },

    depthAt(x, y) {
      let d = 42 + 8 * Math.sin(x * 0.11) * Math.cos(y * 0.09);
      for (const isl of ISLANDS) {
        const dist = Math.hypot(x - isl.x, y - isl.y);
        if (dist < isl.r) return AOS.lerp(0.4, 2.5, dist / isl.r);
        if (dist < isl.r + isl.shallow) {
          const t = (dist - isl.r) / isl.shallow;
          d = Math.min(d, AOS.lerp(1.8, 8, t));
        }
      }
      return d;
    },

    checkAground(x, y) {
      return AOS.World.depthAt(x, y) < 1.1;
    },

    integrateMotion(boat, dt, env) {
      const w = AOS.World.state;
      if (w.anchored || w.aground) {
        return { cog: boat.hdg, sog: w.anchored ? 0 : boat.stw * 0.12, dx: 0, dy: 0 };
      }
      const cur = AOS.World.sampleCurrent(w.x, w.y, env.currentStrength);
      const stwVec = AOS.velFromHdg(boat.hdg, boat.stw);
      const lee = AOS.velFromHdg(boat.leewayHdg || boat.hdg, boat.leewaySpd || 0);
      const through = { x: stwVec.x + lee.x, y: stwVec.y + lee.y };
      const sogVec = { x: through.x + cur.x, y: through.y + cur.y };
      const sog = AOS.vecLen(sogVec);
      const cog = sog > 0.02 ? AOS.vecAngleDeg(sogVec) : boat.hdg;
      const dx = sogVec.x * dt * NM_SCALE * 6;
      const dy = sogVec.y * dt * NM_SCALE * 6;
      w.x += dx;
      w.y += dy;
      if (AOS.World.checkAground(w.x, w.y)) {
        w.aground = true;
        w.hullDamage = Math.min(100, w.hullDamage + 12);
      }
      return { cog, sog, dx, dy, cur };
    },

    castAnchor(on) {
      const w = AOS.World.state;
      w.anchored = on;
      if (on) w.aground = false;
    },

    kedging() {
      const w = AOS.World.state;
      if (!w.aground) return false;
      w.aground = false;
      w.x += 0.35 * (Math.random() - 0.5);
      w.y += 0.35 * (Math.random() - 0.5);
      w.hullDamage = Math.min(100, w.hullDamage + 3);
      return true;
    },
  };

  AOS.World.init();
})();