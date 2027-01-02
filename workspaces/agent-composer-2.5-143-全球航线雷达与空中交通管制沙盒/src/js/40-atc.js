(function (global) {
  "use strict";

  const SR = global.SkyRadarCore;

  function assignedRunway(f) {
    const rec = SR.activeRunways();
    if (f.runway === rec.left || f.runway === rec.right) return f.runway;
    f.runway = rec.left;
    return f.runway;
  }

  function gsAltitude(distNm) {
    return distNm * Math.tan(SR.GS_DEG * SR.DEG) * 6076.115;
  }

  SR.issueCommand = function (cmd) {
    const f = SR.getFlight(cmd && (cmd.id || cmd.flightId || SR.state.selectedId));
    if (!f) {
      SR.logAtc("指令失败：未找到航班", "ta");
      return { ok: false, reason: "no-flight" };
    }
    SR.state.unableMsg = "";
    const type = cmd.type;
    if (type === "HDG") {
      f.targetHdg = SR.norm360(Number(cmd.heading));
      f.nav = "HDG";
      f.clearedILS = false;
      f.ilsState = "NONE";
      f.hold = null;
      SR.logAtc(f.callsign + " 航向 " + SR.fmtHdg(f.targetHdg) + "，机组复诵航向 " + SR.fmtHdg(f.targetHdg));
    } else if (type === "ALT") {
      f.targetAlt = SR.clamp(Number(cmd.alt), 0, 43000);
      SR.logAtc(f.callsign + " 高度 " + SR.fmtAlt(f.targetAlt) + "，复诵高度 " + SR.fmtAlt(f.targetAlt));
    } else if (type === "SPD") {
      f.targetSpd = SR.clamp(Number(cmd.spd), 120, 340);
      SR.logAtc(f.callsign + " 速度 " + Math.round(f.targetSpd) + " 节，复诵速度");
    } else if (type === "DCT") {
      const wp = SR.wpById(cmd.fix);
      if (!wp) return { ok: false, reason: "bad-fix" };
      f.dctFix = wp.id;
      f.nav = "DCT";
      f.clearedILS = false;
      f.hold = null;
      f.targetHdg = SR.bearing(f.x, f.y, wp.x, wp.y);
      SR.logAtc(f.callsign + " 直飞 " + wp.id + "，复诵直飞 " + wp.id);
    } else if (type === "HOLD") {
      const wp = SR.wpById(cmd.fix) || { id: "PRESENT", x: f.x, y: f.y };
      f.hold = { fix: wp.id, x: wp.x, y: wp.y, t: 0 };
      f.nav = "HOLD";
      f.clearedILS = false;
      f.phase = "等待";
      SR.logAtc(f.callsign + " 在 " + wp.id + " 等待，复诵加入等待");
    } else if (type === "APPR") {
      const rwyId = assignedRunway(f);
      const ils = SR.ilsGeometry(rwyId);
      const ct = SR.crossTrack(f.x, f.y, ils.runway);
      const distNm = Math.max(0, -ct.along);
      const intercept = Math.abs(SR.angDiff(f.heading, ils.inbound));
      const expect = gsAltitude(Math.max(distNm, 0.4));
      const tooHigh = f.alt > expect + 1800 && f.alt > 2200;
      const tooFar = distNm > 18 || distNm < 0.15;
      const badAngle = intercept > SR.ILS_CAPTURE_DEG;
      f.clearedILS = true;
      f.runway = rwyId;
      if (tooFar || badAngle || tooHigh) {
        f.ilsState = "ARMED";
        f.phase = "进近";
        SR.state.unableMsg = f.callsign + " 无法截获 ILS：切入角 " + intercept.toFixed(0) + "° / 高度 " + Math.round(f.alt) + "ft，保持当前引导";
        SR.logAtc(SR.state.unableMsg, "ta");
        return { ok: false, reason: "unable-capture", intercept: intercept, alt: f.alt, dist: distNm };
      }
      f.ilsState = "LOC";
      f.nav = "ILS";
      f.phase = "进近";
      SR.logAtc(f.callsign + " 许可 ILS 跑道 " + rwyId + "，复诵截获航向道", "info");
    } else {
      return { ok: false, reason: "unknown" };
    }
    SR.state.stats.commands += 1;
    return { ok: true, flight: SR.publicFlight(f) };
  };

  SR.tickILS = function (f, dt) {
    if (!f.clearedILS) return;
    const ils = SR.ilsGeometry(f.runway);
    const rwy = ils.runway;
    const ct = SR.crossTrack(f.x, f.y, rwy);
    const distNm = -ct.along;
    const intercept = Math.abs(SR.angDiff(f.heading, ils.inbound));
    const expect = gsAltitude(Math.max(distNm, 0.3));

    if (f.ilsState === "ARMED") {
      if (distNm > 0.4 && distNm < 18 && intercept <= SR.ILS_CAPTURE_DEG && f.alt <= expect + 1800) {
        f.ilsState = "LOC";
        f.nav = "ILS";
        SR.logAtc(f.callsign + " 截获航向道 " + rwy.id);
      }
      return;
    }

    if (f.ilsState === "LOC" || f.ilsState === "GS") {
      const corr = SR.clamp(ct.xtk * 14, -22, 22);
      f.targetHdg = SR.norm360(ils.inbound - corr);
      f.nav = "ILS";
      f.phase = "进近";
      if (f.ilsState === "LOC" && Math.abs(f.alt - expect) < 700 && distNm < 12) {
        f.ilsState = "GS";
        SR.logAtc(f.callsign + " 截获下滑道，沿 3° 下降");
      }
      if (f.ilsState === "GS") {
        f.targetAlt = SR.clamp(expect, 20, 4000);
        f.targetSpd = Math.max((SR.TYPES[f.type] || SR.TYPES.A320).vref, 210 - distNm * 8);
      } else {
        f.targetAlt = Math.min(f.targetAlt, Math.max(1800, expect + 200));
        f.targetSpd = Math.min(f.targetSpd, 180);
      }
      if (distNm <= 0.32 && f.alt <= 140) {
        f.ilsState = "ROLLOUT";
        f.phase = "着陆";
        f.alt = 0;
        f.vs = 0;
        f.targetSpd = 40;
        f.ias = Math.min(f.ias, 80);
        f.roll = 0;
        SR.logAtc(f.callsign + " 跑道 " + rwy.id + " 接地");
      }
    }
    void dt;
  };

  SR.tickAtc = function (dt) {
    if (SR.state.wind.gustKt > 0) {
      SR.state.wind.gustKt = Math.max(0, SR.state.wind.gustKt - dt * 1.6);
    }
    const rec = SR.activeRunways();
    SR.flights.forEach(function (f) {
      if ((f.role === "ARR" || f.clearedILS) && f.runway !== rec.left && f.runway !== rec.right) {
        f.runway = rec.left;
      }
    });
  };

  SR.dragHeading = function (id, heading) {
    return SR.issueCommand({ type: "HDG", id: id, heading: heading });
  };
})(window);
