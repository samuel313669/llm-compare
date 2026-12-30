/* Three trade route presets */
(function () {
  const PRESETS = {
    tea: {
      id: 'tea',
      title: '逆风抢风运茶',
      desc: '翠羽礁 → 清泉港，演示抢风换舷与 VMG',
      start: { x: -16, y: 12, hdg: 110 },
      goal: { x: 0, y: -1, r: 3 },
      wind: { dir: 45, spd: 14 },
      hideTruth: false,
    },
    current: {
      id: 'current',
      title: '跨洋流寻岛',
      desc: '修正偏流抵达罗盘屿',
      start: { x: -6, y: -8, hdg: 80 },
      goal: { x: 21, y: -10, r: 4 },
      wind: { dir: 110, spd: 10 },
      current: 1.35,
      hideTruth: false,
    },
    storm: {
      id: 'storm',
      title: '风暴后六分仪重定位返航',
      desc: '遮蔽真位，仅靠六分仪推算返港',
      start: { x: 14, y: 16, hdg: 200 },
      goal: { x: 0, y: 0, r: 3.5 },
      wind: { dir: 255, spd: 18 },
      hideTruth: true,
    },
  };

  AOS.Scenarios = {
    presets: PRESETS,

    activate(sim, id) {
      const p = PRESETS[id] || PRESETS.tea;
      sim.mission = {
        id: p.id,
        title: p.title,
        miles: 0,
        vmgSum: 0,
        vmgN: 0,
        startT: performance.now(),
        goal: p.goal,
      };
      sim.boat.hdg = p.start.hdg;
      sim.boat.stw = 2.5;
      AOS.World.state.x = p.start.x;
      AOS.World.state.y = p.start.y;
      AOS.World.state.aground = false;
      AOS.World.state.anchored = false;
      sim.env.trueWindDir = p.wind.dir;
      sim.env.trueWindSpd = p.wind.spd;
      sim.env.currentStrength = p.current ?? 1;
      AOS.Nav.hideTruth = !!p.hideTruth;
      AOS.Chart.resetDR(p.start.x, p.start.y);
      sim.trackLog = [];
      return p;
    },

    tickMission(sim, dt) {
      const m = sim.mission;
      if (!m) return;
      const w = AOS.World.state;
      const d = Math.hypot(w.x - (sim._lastX ?? w.x), w.y - (sim._lastY ?? w.y));
      m.miles += d / AOS.World.nmScale;
      sim._lastX = w.x;
      sim._lastY = w.y;
      const twa = Math.abs(AOS.degDiff(sim.env.trueWindDir, sim.boat.hdg));
      const vmg = sim.boat.stw * Math.cos(AOS.degToRad(Math.min(twa, 90)));
      m.vmgSum += vmg * dt;
      m.vmgN += dt;
      const distGoal = Math.hypot(w.x - m.goal.x, w.y - m.goal.y);
      m.distGoal = distGoal;
      if (distGoal < m.goal.r) {
        m.arrived = true;
        m.grade = m.vmgN > 0 ? m.vmgSum / m.vmgN : 0;
      }
    },
  };
})();