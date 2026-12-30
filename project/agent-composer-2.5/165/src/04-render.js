(function () {
  "use strict";
  const { vSub, vLen, clamp, fmtN } = window.BM;
  const { px } = window.BMAnthro;

  function muscleColor(pct) {
    const t = clamp(pct / 100, 0, 1);
    if (t < 0.35) return `rgb(58,143,183,${0.35 + t})`;
    if (t < 0.65) return `rgb(${lerpRgb(58, 143, 183, 232, 197, 71, (t - 0.35) / 0.3)})`;
    if (t < 0.85) return `rgb(${lerpRgb(232, 197, 71, 240, 112, 48, (t - 0.65) / 0.2)})`;
    return `rgb(255,48,64,${0.75 + t * 0.25})`;
  }

  function lerpRgb(r1, g1, b1, r2, g2, b2, t) {
    t = clamp(t, 0, 1);
    return [
      Math.round(r1 + (r2 - r1) * t),
      Math.round(g1 + (g2 - g1) * t),
      Math.round(b1 + (b2 - b1) * t),
    ].join(",");
  }

  function drawGround(ctx, w, h, exercise, scroll) {
    const gy = h * 0.88;
    ctx.strokeStyle = "#3a4a5c";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, gy);
    ctx.lineTo(w, gy);
    ctx.stroke();
    ctx.fillStyle = "rgba(46,58,72,0.35)";
    ctx.fillRect(0, gy, w, h - gy);

    if (exercise === "run") {
      ctx.strokeStyle = "rgba(90,110,130,0.5)";
      for (let i = -2; i < 20; i++) {
        const x = ((i * 80 - (scroll % 80)) % (w + 80)) - 40;
        ctx.beginPath();
        ctx.moveTo(x, gy + 4);
        ctx.lineTo(x + 30, gy + 4);
        ctx.stroke();
      }
    }
    return gy;
  }

  function drawBone(ctx, a, b, w) {
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = (-dy / len) * w;
    const ny = (dx / len) * w;
    ctx.beginPath();
    ctx.moveTo(a.x + nx, a.y + ny);
    ctx.lineTo(b.x + nx, b.y + ny);
    ctx.lineTo(b.x - nx, b.y - ny);
    ctx.lineTo(a.x - nx, a.y - ny);
    ctx.closePath();
    ctx.fill();
  }

  function drawSkeleton(ctx, pose, layers, dyn, offset) {
    const j = pose.joints;
    const ox = offset.x;
    const oy = offset.y;
    const map = (p) => ({ x: p.x + ox, y: oy - p.y });

    const J = {};
    for (const k of Object.keys(j)) J[k] = map(j[k]);
    const bar = map(pose.bar);

    ctx.fillStyle = "rgba(200,215,230,0.12)";
    drawBone(ctx, J.ankle, J.knee, 7);
    drawBone(ctx, J.knee, J.hip, 9);
    drawBone(ctx, J.hip, J.l5, 11);
    drawBone(ctx, J.l5, J.shoulder, 13);
    drawBone(ctx, J.shoulder, J.elbow, 6);
    drawBone(ctx, J.elbow, J.wrist, 5);

    if (layers.muscle && dyn) {
      const m = dyn.muscles;
      ctx.globalAlpha = 0.55;
      ctx.fillStyle = muscleColor(m.quad);
      drawBone(ctx, J.hip, J.knee, 12);
      ctx.fillStyle = muscleColor(m.ham);
      drawBone(ctx, J.hip, J.knee, 8);
      ctx.fillStyle = muscleColor(m.glute);
      drawBone(ctx, J.knee, J.hip, 10);
      ctx.fillStyle = muscleColor(m.erector);
      drawBone(ctx, J.hip, J.l5, 9);
      ctx.fillStyle = muscleColor(m.pec);
      drawBone(ctx, J.shoulder, J.elbow, 8);
      ctx.fillStyle = muscleColor(m.calf);
      drawBone(ctx, J.ankle, J.knee, 7);
      ctx.globalAlpha = 1;
    }

    ctx.strokeStyle = "#c5d4e3";
    ctx.lineWidth = 2.5;
    ctx.lineCap = "round";
    const chain = ["heel", "ankle", "knee", "hip", "l5", "shoulder", "elbow", "wrist"];
    ctx.beginPath();
    ctx.moveTo(J.heel.x, J.heel.y);
    for (let i = 1; i < chain.length; i++) {
      const p = J[chain[i]];
      if (p) ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(J.shoulder.x, J.shoulder.y);
    ctx.lineTo(J.neck.x, J.neck.y);
    ctx.lineTo(J.head.x, J.head.y);
    ctx.stroke();

    ctx.fillStyle = "#e8f0f8";
    ctx.beginPath();
    ctx.arc(J.head.x, J.head.y, 11, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#ef4444";
    if (pose.bar.vertical) {
      ctx.fillRect(bar.x - px(0.55), bar.y - 4, px(1.1), 8);
    } else {
      ctx.fillRect(bar.x - px(0.55), bar.y - 4, px(1.1), 8);
    }
    ctx.fillStyle = "#94a3b8";
    ctx.fillRect(bar.x - px(0.58), bar.y - 3, 6, 6);
    ctx.fillRect(bar.x + px(0.52), bar.y - 3, 6, 6);

    if (pose.bench) {
      const b = pose.bench;
      const B = { x: b.x + ox, y: oy - b.y, w: b.w, h: b.h };
      ctx.fillStyle = "#2e3a48";
      ctx.fillRect(B.x, B.y - B.h, B.w, B.h);
      ctx.strokeStyle = "#5a6b7d";
      ctx.strokeRect(B.x, B.y - B.h, B.w, B.h);
    }

    ctx.fillStyle = "#f97316";
    ctx.beginPath();
    ctx.arc(J.l5.x, J.l5.y, 5, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = "#fdba74";
    ctx.stroke();

    const joints = ["ankle", "knee", "hip", "shoulder", "elbow"];
    ctx.fillStyle = "#38bdf8";
    for (const k of joints) {
      const p = J[k];
      ctx.beginPath();
      ctx.arc(p.x, p.y, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    return { J, bar, map };
  }

  function drawArrow(ctx, x, y, vx, vy, color, label) {
    const len = Math.hypot(vx, vy) || 1;
    const scale = clamp(90 / len, 0.12, 2.8);
    const dx = vx * scale;
    const dy = -vy * scale;
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + dx, y + dy);
    ctx.stroke();
    const ang = Math.atan2(dy, dx);
    ctx.beginPath();
    ctx.moveTo(x + dx, y + dy);
    ctx.lineTo(x + dx - 10 * Math.cos(ang - 0.4), y + dy - 10 * Math.sin(ang - 0.4));
    ctx.lineTo(x + dx - 10 * Math.cos(ang + 0.4), y + dy - 10 * Math.sin(ang + 0.4));
    ctx.closePath();
    ctx.fill();
    if (label) {
      ctx.font = "11px ui-monospace, monospace";
      ctx.fillText(label, x + dx + 6, y + dy - 4);
    }
  }

  function drawMomentArc(ctx, joint, r, torque, label) {
    if (r < 2) return;
    const sign = torque >= 0 ? 1 : -1;
    const start = sign > 0 ? Math.PI : 0;
    const end = sign > 0 ? 0 : Math.PI;
    ctx.strokeStyle = "rgba(244,169,52,0.9)";
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 3]);
    ctx.beginPath();
    ctx.arc(joint.x, joint.y, clamp(r * 0.35, 18, 55), start, end, sign < 0);
    ctx.stroke();
    ctx.setLineDash([]);
    if (label) {
      ctx.fillStyle = "#f4a934";
      ctx.font = "10px ui-monospace, monospace";
      ctx.fillText(label, joint.x + 8, joint.y - 12);
    }
  }

  function drawOverlays(ctx, mapped, dyn, layers, pose) {
    if (!dyn) return;
    const { J, map } = mapped;
    const com = map(dyn.com);
    const cop = map(dyn.cop);

    if (layers.com) {
      ctx.setLineDash([5, 4]);
      ctx.strokeStyle = "rgba(93,211,158,0.7)";
      ctx.beginPath();
      ctx.moveTo(com.x, com.y);
      ctx.lineTo(cop.x, J.ankle.y - 2);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#5dd39e";
      ctx.beginPath();
      ctx.arc(com.x, com.y, 5, 0, Math.PI * 2);
      ctx.fill();
      const half = px(0.42 * (pose.stance || 1));
      ctx.strokeStyle = "rgba(93,211,158,0.45)";
      ctx.strokeRect(cop.x - half, J.ankle.y - 2, half * 2, 3);
    }

    if (layers.moment) {
      const ma = dyn.momentArms;
      ctx.setLineDash([3, 4]);
      ctx.strokeStyle = "rgba(148,163,184,0.8)";
      ctx.beginPath();
      ctx.moveTo(J.hip.x, J.hip.y);
      ctx.lineTo(J.hip.x + ma.hip * 0.0012 * 80, J.hip.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(J.knee.x, J.knee.y);
      ctx.lineTo(J.knee.x + ma.knee * 0.0012 * 80, J.knee.y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    drawArrow(
      ctx,
      cop.x,
      cop.y,
      dyn.grf.x,
      dyn.grf.y,
      "#3dd6c6",
      `${fmtN(dyn.grf.y, 0)} N · ${fmtN(dyn.grf.bw, 2)}×BW`
    );

    if (layers.torque) {
      const t = dyn.torques;
      drawMomentArc(ctx, J.hip, dyn.momentArms.hip, t.hip, `${fmtN(t.hip, 1)} N·m`);
      drawMomentArc(ctx, J.knee, dyn.momentArms.knee, t.knee, `${fmtN(t.knee, 1)} N·m`);
      if (pose.exercise === "bench") {
        drawMomentArc(ctx, J.shoulder, dyn.momentArms.hip, t.shoulder, `${fmtN(t.shoulder, 1)} N·m`);
      }
    }
  }

  function renderFrame(ctx, w, h, pose, dyn, layers, scroll) {
    ctx.clearRect(0, 0, w, h);
    const gy = drawGround(ctx, w, h, pose.exercise, scroll);
    const offset = { x: w * 0.38, y: gy };
    const mapped = drawSkeleton(ctx, pose, layers, dyn, offset);
    drawOverlays(ctx, mapped, dyn, layers, pose);
    return mapped;
  }

  window.BMRender = { renderFrame, muscleColor, drawGround };
})();