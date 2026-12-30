/* Trade-route mission presets */
(function (AOS) {
  const PRESETS = {
    free: {
      id: "free",
      name: "自由巡航",
      hideTruth: false,
      windSpd: 12,
      windDir: 50,
      currentScale: 1,
      gust: 0.25,
      wave: 0.35,
      start: null,
      destId: null,
      brief: "微风群岛自由操帆，观察视风、洋流与极坐标。",
    },
    tea: {
      id: "tea",
      name: "逆风抢风运茶",
      hideTruth: false,
      windSpd: 14,
      windDir: 20,
      currentScale: 0.55,
      gust: 0.3,
      wave: 0.4,
      destId: "trade",
      brief: "目的港在上风方向。以之字抢风换舷推进，保持 VMG。",
    },
    current: {
      id: "current",
      name: "跨洋流寻岛",
      hideTruth: false,
      windSpd: 11,
      windDir: 95,
      currentScale: 1.45,
      gust: 0.2,
      wave: 0.45,
      destId: "mist",
      brief: "强西向暖流横压航迹。用 COG 与 STW 修正偏流，驶向雾岛。",
    },
    storm: {
      id: "storm",
      name: "风暴后六分仪重定位返航",
      hideTruth: true,
      windSpd: 16,
      windDir: 310,
      currentScale: 1.2,
      gust: 0.55,
      wave: 0.7,
      destId: "tea",
      brief: "真实经纬已屏蔽。完成正午太阳六分仪定位并标绘后，返航茶岛。",
    },
  };

  AOS.Scenarios = {
    currentId: "free",
    presets: PRESETS,
    mission: {
      id: "free",
      name: "自由巡航",
      miles: 0,
      vmgAvg: 0,
      windEff: 0,
      eta: 0,
      grade: "—",
      destId: null,
      arrived: false,
    },
    _vmgAcc: 0,
    _vmgN: 0,
    _lastX: 0,
    _lastY: 0,

    apply(id, env) {
      const p = PRESETS[id] || PRESETS.free;
      this.currentId = p.id;
      if (env) {
        env.trueWindSpd = p.windSpd;
        env.trueWindDir = p.windDir;
        env.currentScale = p.currentScale;
        env.gust = p.gust;
        env.wave = p.wave;
        env.hideTruth = p.hideTruth;
      }
      if (AOS.World) {
        AOS.World.state.hideTruth = !!p.hideTruth;
        AOS.World.resetTracks();
        const start = AOS.World.startPose ? AOS.World.startPose() : { x: AOS.World.state.x, y: AOS.World.state.y };
        if (p.id === "tea" && AOS.World.islandById) {
          const tea = AOS.World.islandById("tea");
          if (tea) {
            AOS.World.state.x = tea.x + tea.r + 1.6;
            AOS.World.state.y = tea.y - tea.r - 1.2;
          }
        } else if (p.id === "current") {
          AOS.World.state.x = start.x - 2;
          AOS.World.state.y = start.y + 1;
        } else if (p.id === "storm") {
          AOS.World.state.x = start.x + 4.5;
          AOS.World.state.y = start.y + 3.2;
        } else {
          AOS.World.state.x = start.x;
          AOS.World.state.y = start.y;
        }
        AOS.World.state.aground = AOS.World.checkAground(AOS.World.state.x, AOS.World.state.y);
        AOS.World.state.anchored = false;
        AOS.World.state.damage = 0;
      }
      if (AOS.Nav) AOS.Nav.hideTruth = !!p.hideTruth;
      if (AOS.Chart) {
        AOS.Chart.userFix = null;
        AOS.Chart.revealed = false;
        AOS.Chart.lastError = null;
        AOS.Chart.lastRating = null;
      }
      this.mission = {
        id: p.id,
        name: p.name,
        miles: 0,
        vmgAvg: 0,
        windEff: 0,
        eta: 0,
        grade: "—",
        destId: p.destId,
        arrived: false,
        brief: p.brief,
        hideTruth: p.hideTruth,
      };
      this._vmgAcc = 0;
      this._vmgN = 0;
      this._lastX = AOS.World ? AOS.World.state.x : 0;
      this._lastY = AOS.World ? AOS.World.state.y : 0;
      return { id: p.id, name: p.name, hideTruth: p.hideTruth };
    },

    destIsland() {
      if (!this.mission.destId || !AOS.World || !AOS.World.islandById) return null;
      return AOS.World.islandById(this.mission.destId);
    },

    step(phys, dt) {
      if (!AOS.World) return;
      const w = AOS.World.state;
      const dx = w.x - this._lastX;
      const dy = w.y - this._lastY;
      const stepNm = Math.hypot(dx, dy);
      this.mission.miles += stepNm;
      this._lastX = w.x;
      this._lastY = w.y;

      const dest = this.destIsland();
      let vmg = 0;
      if (dest) {
        const bx = dest.x - w.x;
        const by = dest.y - w.y;
        const dist = Math.hypot(bx, by) || 1;
        const sog = w.sog || 0;
        const cog = w.cog || phys.hdg;
        const cv = AOS.velFromHdg(cog, sog);
        vmg = (cv.x * bx + cv.y * by) / dist;
        this._vmgAcc += vmg;
        this._vmgN += 1;
        this.mission.vmgAvg = this._vmgN ? this._vmgAcc / this._vmgN : 0;
        const polar = AOS.Physics.polarSpeed(
          Math.abs(AOS.degDiff(AOS.Scenarios._windDir || 50, phys.hdg)),
          AOS.Scenarios._windSpd || 12,
          1
        );
        this.mission.windEff = polar > 0.2 ? AOS.clamp((phys.stw / polar) * 100, 0, 140) : 0;
        const remain = Math.max(0, dist - dest.r - 0.4);
        this.mission.eta = this.mission.vmgAvg > 0.3 ? remain / this.mission.vmgAvg : 99;
        if (remain < 0.55 && !w.aground) {
          this.mission.arrived = true;
          const err = AOS.Chart && AOS.Chart.lastError != null ? AOS.Chart.lastError : 0;
          const score = this.mission.windEff * 0.4 + AOS.clamp(this.mission.vmgAvg * 8, 0, 40) - err * 1.5 - w.damage * 10;
          this.mission.grade = score > 70 ? "优" : score > 50 ? "良" : score > 30 ? "中" : "及格";
        }
      } else {
        const twd = AOS.Scenarios._windDir || 0;
        const vmgWind = phys.stw * Math.cos(AOS.degToRad(AOS.degDiff(twd, phys.hdg)));
        this.mission.vmgAvg = vmgWind;
        this.mission.windEff = 100;
      }
    },

    rememberWind(spd, dir) {
      this._windSpd = spd;
      this._windDir = dir;
    },
  };
})(window.AOS);
