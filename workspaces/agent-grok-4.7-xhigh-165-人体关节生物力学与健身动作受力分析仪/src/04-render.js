(function () {
  "use strict";
  const { clamp, lerp, vSub, vLen, vNorm, vPerp, fmtN } = window.BM;

  function muscleColor(pct, alpha) {
    const t = clamp(pct / 100, 0, 1);
    let r, g, b;
    if (t < 0.35) {
      const u = t / 0.35;
      r = lerp(46, 232, u); g = lerp(150, 197, u); b = lerp(186, 71, u);
    } else if (t < 0.65) {
      const u = (t - 0.35) / 0.30;
      r = lerp(232, 240, u); g = lerp(197, 140, u); b = lerp(71, 48, u);
    } else if (t < 0.85) {
      const u = (t - 0.65) / 0.20;
      r = lerp(240, 255, u); g = lerp(140, 72, u); b = lerp(48, 48, u);
    } else {
      r = 255; g = 48; b = 64;
    }
    const a = alpha == null ? 0.55 + t * 0.4 : alpha;
    return "rgba(" + (r | 0) + "," + (g | 0) + "," + (b | 0) + "," + a + ")";
  }

  function collectPoints(pose, dyn) {
    const pts = [];
    const j = pose.joints;
    Object.keys(j).forEach(function (k) { pts.push(j[k]); });
    if (pose.far) {
      pts.push(pose.far.heel, pose.far.toe, pose.far.ankle, pose.far.knee);
    }
    if (pose.bar && !pose.bar.hidden) {
      pts.push({ x: pose.bar.x - 0.28, y: pose.bar.y });
      pts.push({ x: pose.bar.x + 0.28, y: pose.bar.y });
      pts.push({ x: pose.bar.x, y: pose.bar.y + 0.22 });
    }
    if (pose.bench) {
      pts.push({ x: pose.bench.x, y: pose.bench.y });
      pts.push({ x: pose.bench.x + pose.bench.w, y: 0 });
    }
    pts.push({ x: j.ankle.x - 0.35, y: 0 });
    pts.push({ x: j.toe.x + 0.45, y: 0 });
    if (dyn && dyn.com) pts.push(dyn.com);
    return pts;
  }

  function makeCamera(pose, dyn, w, h) {
    const pts = collectPoints(pose, dyn);
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    pts.forEach(function (p) {
      if (!p) return;
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x);
      minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y);
    });
    minY = Math.min(minY, 0);
    maxY += 0.18;
    minX -= 0.22;
    maxX += 0.28;
    const bw = Math.max(0.8, maxX - minX);
    const bh = Math.max(1.1, maxY - minY);
    const padX = 36;
    const padTop = 42;
    const padBot = 54;
    const sx = (w - padX * 2) / bw;
    const sy = (h - padTop - padBot) / bh;
    const scale = Math.min(sx, sy);
    const cx = (minX + maxX) / 2;
    const groundY = h - padBot;
    return {
      scale: scale,
      originX: w * 0.50 - cx * scale,
      groundY: groundY,
      minY: minY,
      to: function (p) {
        return {
          x: this.originX + p.x * this.scale,
          y: this.groundY - p.y * this.scale,
        };
      },
    };
  }

  function mapJoints(pose, cam) {
    const J = {};
    Object.keys(pose.joints).forEach(function (k) {
      J[k] = cam.to(pose.joints[k]);
    });
    return J;
  }

  function drawBackground(ctx, w, h) {
    const g = ctx.createLinearGradient(0, 0, 0, h);
    g.addColorStop(0, "#10161e");
    g.addColorStop(1, "#0b1016");
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "rgba(70, 92, 112, 0.16)";
    ctx.lineWidth = 1;
    const step = 36;
    for (let x = 0; x < w; x += step) {
      ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, h); ctx.stroke();
    }
    for (let y = 0; y < h; y += step) {
      ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(w, y); ctx.stroke();
    }
  }

  function drawGround(ctx, w, h, cam, exercise, scroll) {
    const gy = cam.groundY;
    ctx.fillStyle = "rgba(28, 38, 48, 0.92)";
    ctx.fillRect(0, gy, w, h - gy);
    ctx.strokeStyle = "#5d7388";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
    ctx.strokeStyle = "rgba(90, 120, 140, 0.35)";
    ctx.lineWidth = 1;
    const gap = exercise === "run" ? 46 : 64;
    const off = exercise === "run" ? (scroll % gap) : 0;
    for (let x = -gap; x < w + gap; x += gap) {
      ctx.beginPath();
      ctx.moveTo(x - off, gy + 8);
      ctx.lineTo(x - off + 22, gy + 8);
      ctx.stroke();
    }
  }

  function capsule(ctx, a, b, r0, r1) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    ctx.beginPath();
    ctx.moveTo(a.x + nx * r0, a.y + ny * r0);
    ctx.lineTo(b.x + nx * r1, b.y + ny * r1);
    ctx.arc(b.x, b.y, r1, Math.atan2(ny, nx), Math.atan2(-ny, -nx), false);
    ctx.lineTo(a.x - nx * r0, a.y - ny * r0);
    ctx.arc(a.x, a.y, r0, Math.atan2(-ny, -nx), Math.atan2(ny, nx), false);
    ctx.closePath();
  }

  function drawSilhouette(ctx, J, cam) {
    const s = cam.scale;
    ctx.fillStyle = "rgba(176, 198, 214, 0.13)";
    ctx.strokeStyle = "rgba(198, 216, 230, 0.28)";
    ctx.lineWidth = 1.2;
    capsule(ctx, J.ankle, J.knee, 0.055 * s, 0.048 * s); ctx.fill(); ctx.stroke();
    capsule(ctx, J.knee, J.hip, 0.078 * s, 0.070 * s); ctx.fill(); ctx.stroke();
    capsule(ctx, J.hip, J.l5, 0.090 * s, 0.086 * s); ctx.fill(); ctx.stroke();
    capsule(ctx, J.l5, J.shoulder, 0.100 * s, 0.092 * s); ctx.fill(); ctx.stroke();
    capsule(ctx, J.shoulder, J.elbow, 0.048 * s, 0.040 * s); ctx.fill(); ctx.stroke();
    capsule(ctx, J.elbow, J.wrist, 0.038 * s, 0.030 * s); ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.ellipse(J.head.x, J.head.y, 0.078 * s, 0.092 * s, 0, 0, Math.PI * 2);
    ctx.fill(); ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(J.heel.x, J.heel.y);
    ctx.lineTo(J.toe.x, J.toe.y);
    ctx.lineTo(J.toe.x, J.toe.y - 0.028 * s);
    ctx.lineTo(J.ankle.x, J.ankle.y - 0.02 * s);
    ctx.lineTo(J.heel.x, J.heel.y - 0.03 * s);
    ctx.closePath();
    ctx.fill(); ctx.stroke();
  }

  function drawMuscles(ctx, J, cam, dyn, tNow) {
    if (!dyn) return;
    const s = cam.scale;
    const pulse = 0.5 + 0.5 * Math.sin(tNow / 180);
    const m = dyn.muscles;
    function blob(a, b, rad, pct, ox, oy) {
      const mx = (a.x + b.x) / 2 + ox * s;
      const my = (a.y + b.y) / 2 + oy * s;
      const glow = pct > 70 ? 10 + pulse * 10 : 0;
      ctx.save();
      if (glow) {
        ctx.shadowColor = muscleColor(pct, 0.9);
        ctx.shadowBlur = glow;
      }
      ctx.fillStyle = muscleColor(pct, 0.42 + pct / 280);
      ctx.beginPath();
      ctx.ellipse(mx, my, rad * s * 1.15, rad * s * 0.72, Math.atan2(b.y - a.y, b.x - a.x), 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
    blob(J.hip, J.knee, 0.055, m.quad, 0.03, 0.00);
    blob(J.hip, J.knee, 0.048, m.ham, -0.035, 0.00);
    blob(J.hip, J.l5, 0.060, m.glute, -0.05, 0.01);
    blob(J.l5, J.shoulder, 0.050, m.erector, -0.04, 0.00);
    blob(J.shoulder, J.elbow, 0.040, m.delt, 0.00, 0.00);
    blob(J.shoulder, J.t12, 0.055, m.pec, 0.04, 0.01);
    blob(J.knee, J.ankle, 0.040, m.calf, -0.02, 0.00);
  }

  function drawBones(ctx, J, cam) {
    const s = cam.scale;
    ctx.strokeStyle = "rgba(226, 236, 244, 0.88)";
    ctx.fillStyle = "rgba(226, 236, 244, 0.88)";
    ctx.lineWidth = Math.max(2.2, 0.018 * s);
    ctx.lineCap = "round";
    function bone(a, b) {
      ctx.beginPath();
      ctx.moveTo(a.x, a.y);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    bone(J.heel, J.toe);
    bone(J.ankle, J.knee);
    bone(J.knee, J.hip);
    bone(J.hip, J.l5);
    bone(J.l5, J.t12);
    bone(J.t12, J.shoulder);
    bone(J.shoulder, J.neck);
    bone(J.neck, J.head);
    bone(J.shoulder, J.elbow);
    bone(J.elbow, J.wrist);
    const joints = ["ankle", "knee", "hip", "t12", "shoulder", "elbow", "wrist", "neck"];
    joints.forEach(function (k) {
      ctx.beginPath();
      ctx.fillStyle = "#d7e4ee";
      ctx.arc(J[k].x, J[k].y, Math.max(3.2, 0.016 * s), 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.beginPath();
    ctx.fillStyle = "#ff6b6b";
    ctx.strokeStyle = "#ffd0d0";
    ctx.lineWidth = 2;
    ctx.arc(J.l5.x, J.l5.y, Math.max(5.5, 0.024 * s), 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = "#ffd0d0";
    ctx.font = "600 11px Segoe UI, sans-serif";
    ctx.fillText("L5/S1", J.l5.x + 10, J.l5.y - 8);
  }

  function drawFarLeg(ctx, pose, cam) {
    if (!pose.far) return;
    const F = {
      heel: cam.to(pose.far.heel),
      toe: cam.to(pose.far.toe),
      ankle: cam.to(pose.far.ankle),
      knee: cam.to(pose.far.knee),
      hip: cam.to(pose.far.hip),
    };
    ctx.strokeStyle = "rgba(150, 176, 196, 0.55)";
    ctx.fillStyle = "rgba(150, 176, 196, 0.16)";
    ctx.lineWidth = 7;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(F.hip.x, F.hip.y);
    ctx.lineTo(F.knee.x, F.knee.y);
    ctx.lineTo(F.ankle.x, F.ankle.y);
    ctx.lineTo(F.toe.x, F.toe.y);
    ctx.stroke();
    ctx.lineWidth = 2.4;
    ctx.strokeStyle = "rgba(198, 216, 230, 0.55)";
    ctx.beginPath();
    ctx.moveTo(F.heel.x, F.heel.y);
    ctx.lineTo(F.toe.x, F.toe.y);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(F.knee.x, F.knee.y, 3.4, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawBench(ctx, pose, cam) {
    if (!pose.bench) return;
    const a = cam.to({ x: pose.bench.x, y: pose.bench.y });
    const b = cam.to({ x: pose.bench.x + pose.bench.w, y: pose.bench.y - pose.bench.h });
    ctx.fillStyle = "#3a4654";
    ctx.fillRect(a.x, a.y, b.x - a.x, Math.max(10, b.y - a.y));
    ctx.fillStyle = "#2a333e";
    const leg1 = cam.to({ x: pose.bench.x + 0.12, y: 0 });
    const leg2 = cam.to({ x: pose.bench.x + pose.bench.w - 0.16, y: 0 });
    ctx.fillRect(leg1.x, a.y, 10, cam.groundY - a.y);
    ctx.fillRect(leg2.x, a.y, 10, cam.groundY - a.y);
  }

  function drawBar(ctx, pose, cam) {
    if (!pose.bar || pose.bar.hidden) return;
    const p = cam.to(pose.bar);
    const s = cam.scale;
    if (pose.bar.vertical) {
      ctx.strokeStyle = "rgba(61, 214, 198, 0.35)";
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.moveTo(p.x, cam.to({ x: pose.bar.x, y: pose.bar.y + 0.42 }).y);
      ctx.lineTo(p.x, cam.to({ x: pose.bar.x, y: pose.bar.y - 0.08 }).y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    ctx.strokeStyle = "#c5d0da";
    ctx.lineWidth = Math.max(4, 0.028 * s);
    ctx.beginPath();
    ctx.moveTo(p.x - 0.34 * s, p.y);
    ctx.lineTo(p.x + 0.34 * s, p.y);
    ctx.stroke();
    const plates = Math.max(1, Math.round((pose.bar.loadKg || 0) / 40));
    for (let i = 0; i < plates; i++) {
      const dx = (0.22 + i * 0.035) * s;
      const ph = (0.16 + Math.min(pose.bar.loadKg, 220) / 220 * 0.10) * s;
      ctx.fillStyle = i % 2 ? "#3d8bfd" : "#ef5f5f";
      ctx.fillRect(p.x - dx - 0.018 * s, p.y - ph / 2, 0.028 * s, ph);
      ctx.fillRect(p.x + dx - 0.010 * s, p.y - ph / 2, 0.028 * s, ph);
    }
    ctx.fillStyle = "#dce6ee";
    ctx.font = "600 11px ui-monospace, Consolas, monospace";
    ctx.fillText((pose.bar.loadKg || 0).toFixed(0) + " kg", p.x + 0.38 * s, p.y - 8);
  }

  function arrow(ctx, x0, y0, x1, y1, color, width) {
    const ang = Math.atan2(y1 - y0, x1 - x0);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width || 2.4;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1, y1);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - 10 * Math.cos(ang - 0.4), y1 - 10 * Math.sin(ang - 0.4));
    ctx.lineTo(x1 - 10 * Math.cos(ang + 0.4), y1 - 10 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
  }

  function drawForces(ctx, pose, dyn, cam, layers) {
    if (!dyn) return;
    const J = mapJoints(pose, cam);
    const cop = cam.to(dyn.cop);
    const com = cam.to(dyn.com);

    if (layers.com) {
      ctx.strokeStyle = "rgba(61, 214, 198, 0.7)";
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(com.x, com.y);
      ctx.lineTo(com.x, cam.groundY);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#3dd6c6";
      ctx.beginPath();
      ctx.arc(com.x, com.y, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.font = "11px Segoe UI, sans-serif";
      ctx.fillText("COM", com.x + 8, com.y - 6);
      const heel = cam.to(pose.joints.heel);
      const toe = cam.to(pose.joints.toe);
      ctx.fillStyle = "rgba(61, 214, 198, 0.18)";
      ctx.fillRect(Math.min(heel.x, toe.x), cam.groundY - 6, Math.abs(toe.x - heel.x), 8);
    }

    if (!dyn.flight && dyn.grf.y > 1) {
      const mag = clamp(dyn.grf.y / 18, 36, 150);
      const dirx = dyn.grf.x * 0.04;
      arrow(ctx, cop.x, cop.y, cop.x + dirx, cop.y - mag, "#3dd6c6", 3);
      ctx.fillStyle = "#9ff3ea";
      ctx.font = "600 12px ui-monospace, Consolas, monospace";
      ctx.fillText("GRF " + fmtN(dyn.grf.y, 0) + " N  " + fmtN(dyn.grf.bw, 2) + "×BW", cop.x + 10, cop.y - mag - 6);
      ctx.fillStyle = "#3dd6c6";
      ctx.beginPath();
      ctx.arc(cop.x, cop.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    if (layers.moment) {
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(244, 169, 52, 0.85)";
      ctx.lineWidth = 1.4;
      const joints = [
        { p: J.hip, name: "髋", r: dyn.momentArms.hip },
        { p: J.knee, name: "膝", r: dyn.momentArms.knee },
        { p: J.l5, name: "L5", r: dyn.momentArms.l5 },
      ];
      const lineX = cam.to({ x: dyn.cop.x, y: 0 }).x;
      joints.forEach(function (it) {
        ctx.beginPath();
        ctx.moveTo(it.p.x, it.p.y);
        ctx.lineTo(lineX, it.p.y);
        ctx.stroke();
        ctx.fillStyle = "#f4a934";
        ctx.font = "11px ui-monospace, Consolas, monospace";
        ctx.fillText(it.name + " r=" + fmtN(it.r * 100, 1) + "cm", (it.p.x + lineX) / 2 - 18, it.p.y - 6);
      });
      ctx.setLineDash([]);
    }

    if (layers.torque) {
      function arc(joint, tau, color) {
        const rad = 18 + clamp(Math.abs(tau) / 8, 0, 22);
        ctx.strokeStyle = color;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(joint.x, joint.y, rad, -0.2, 1.4);
        ctx.stroke();
        const a = 1.4;
        const x1 = joint.x + rad * Math.cos(a);
        const y1 = joint.y + rad * Math.sin(a);
        arrow(ctx, x1 - 6, y1 - 4, x1, y1, color, 2);
        ctx.fillStyle = color;
        ctx.font = "11px ui-monospace, Consolas, monospace";
        ctx.fillText(fmtN(tau, 0) + " N·m", joint.x + rad + 4, joint.y + 4);
      }
      arc(J.hip, dyn.torques.hip, "#f4a934");
      arc(J.knee, dyn.torques.knee, "#7aa2ff");
      if (pose.exercise === "bench") {
        arc(J.shoulder, dyn.torques.shoulder, "#ef5f5f");
        arc(J.elbow, dyn.torques.elbow, "#c084fc");
      } else {
        arc(J.ankle, dyn.torques.ankle, "#5dd39e");
      }
    }
  }

  function renderFrame(ctx, w, h, pose, dyn, layers, scroll, tNow) {
    drawBackground(ctx, w, h);
    const cam = makeCamera(pose, dyn, w, h);
    drawGround(ctx, w, h, cam, pose.exercise, scroll || 0);
    drawBench(ctx, pose, cam);
    const J = mapJoints(pose, cam);
    drawFarLeg(ctx, pose, cam);
    drawSilhouette(ctx, J, cam);
    if (layers.muscle) drawMuscles(ctx, J, cam, dyn, tNow || 0);
    drawBones(ctx, J, cam);
    drawBar(ctx, pose, cam);
    drawForces(ctx, pose, dyn, cam, layers);
    return cam;
  }

  window.BMRender = {
    renderFrame: renderFrame,
    muscleColor: muscleColor,
    makeCamera: makeCamera,
  };
})();
