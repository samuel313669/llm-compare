var TrafficLab = globalThis.TrafficLab;

TrafficLab.draw = {
  worldToScreen(ctx, w, h, p) {
    const scale = Math.min((w - 40) / (2 * (TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF + 60)), (h - 40) / (2 * (TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF + 60)));
    return {
      x: w / 2 + p.x * scale,
      y: h / 2 + p.y * scale,
      scale,
    };
  },
  drawScene(ctx, w, h, signals, now) {
    ctx.save();
    ctx.fillStyle = '#3d5c3a';
    ctx.fillRect(0, 0, w, h);
    const paths = TrafficLab.geom.allPaths();
    const sc = TrafficLab.draw.worldToScreen(ctx, w, h, { x: 0, y: 0 }).scale;
    ctx.translate(w / 2, h / 2);
    ctx.scale(sc, sc);

    const asphalt = (x0, y0, x1, y1) => {
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, '#3a3f46');
      g.addColorStop(0.5, '#4a515a');
      g.addColorStop(1, '#353a40');
      return g;
    };

    const armW = 3 * TrafficLab.CONST.LANE_W + 18;
    ctx.fillStyle = asphalt(0, -TrafficLab.CONST.ROAD_LEN, 0, TrafficLab.CONST.ROAD_LEN);
    ctx.fillRect(-armW / 2, -TrafficLab.CONST.ROAD_LEN - TrafficLab.CONST.IX_HALF, armW, 2 * (TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF));
    ctx.fillRect(-TrafficLab.CONST.ROAD_LEN - TrafficLab.CONST.IX_HALF, -armW / 2, 2 * (TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF), armW);

    ctx.fillStyle = '#2e343b';
    ctx.fillRect(-TrafficLab.CONST.IX_HALF - 4, -TrafficLab.CONST.IX_HALF - 4, 2 * TrafficLab.CONST.IX_HALF + 8, 2 * TrafficLab.CONST.IX_HALF + 8);

    for (let i = -1; i <= 1; i++) {
      const off = i * TrafficLab.CONST.LANE_W;
      ctx.strokeStyle = 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.2;
      ctx.setLineDash([10, 14]);
      ctx.beginPath();
      ctx.moveTo(off, -TrafficLab.CONST.ROAD_LEN - TrafficLab.CONST.IX_HALF);
      ctx.lineTo(off, TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-TrafficLab.CONST.ROAD_LEN - TrafficLab.CONST.IX_HALF, off);
      ctx.lineTo(TrafficLab.CONST.ROAD_LEN + TrafficLab.CONST.IX_HALF, off);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#f0f2f5';
    ctx.strokeRect(-TrafficLab.CONST.IX_HALF - armW / 2, -TrafficLab.CONST.IX_HALF - armW / 2, armW, armW);
    ctx.strokeRect(TrafficLab.CONST.IX_HALF - armW / 2, -TrafficLab.CONST.IX_HALF - armW / 2, armW, armW);
    ctx.strokeRect(-TrafficLab.CONST.IX_HALF - armW / 2, TrafficLab.CONST.IX_HALF - armW / 2, armW, armW);
    ctx.strokeRect(TrafficLab.CONST.IX_HALF - armW / 2, TrafficLab.CONST.IX_HALF - armW / 2, armW, armW);

    const drawCrosswalk = (cx, cy, horiz) => {
      ctx.fillStyle = '#eceff3';
      for (let i = -5; i <= 5; i++) {
        if (horiz) ctx.fillRect(cx - 70, cy + i * 8 - 3, 140, 5);
        else ctx.fillRect(cx + i * 8 - 3, cy - 70, 5, 140);
      }
    };
    drawCrosswalk(0, TrafficLab.CONST.IX_HALF + 24, true);
    drawCrosswalk(0, -TrafficLab.CONST.IX_HALF - 24, true);
    drawCrosswalk(TrafficLab.CONST.IX_HALF + 24, 0, false);
    drawCrosswalk(-TrafficLab.CONST.IX_HALF - 24, 0, false);

    const stopOff = TrafficLab.geom.stopLineS();
    ctx.lineWidth = 3;
    ctx.strokeStyle = '#ffffff';
    for (const d of ['N', 'S', 'E', 'W']) {
      const lane0 = TrafficLab.geom.approachOffset(d, 0);
      const lane2 = TrafficLab.geom.approachOffset(d, 2);
      const h = TrafficLab.geom.laneHeading(d);
      const nx = -Math.sin(h);
      const ny = Math.cos(h);
      const mid = {
        x: (lane0.x + lane2.x) / 2 + Math.cos(h) * stopOff,
        y: (lane0.y + lane2.y) / 2 + Math.sin(h) * stopOff,
      };
      ctx.beginPath();
      ctx.moveTo(mid.x - nx * armW / 2, mid.y - ny * armW / 2);
      ctx.lineTo(mid.x + nx * armW / 2, mid.y + ny * armW / 2);
      ctx.stroke();
    }

    TrafficLab.draw.drawArrows(ctx);
    TrafficLab.draw.drawGreenery(ctx);
    TrafficLab.draw.drawSignalHeads(ctx, signals, now);

    ctx.restore();
  },
  drawArrows(ctx) {
    const drawOne = (approach, movement) => {
      const idx = TrafficLab.geom.laneIndex(movement);
      const p = TrafficLab.geom.approachOffset(approach, idx);
      const h = TrafficLab.geom.laneHeading(approach);
      const back = 55;
      const x = p.x - Math.cos(h) * back;
      const y = p.y - Math.sin(h) * back;
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(h);
      ctx.fillStyle = 'rgba(255,255,255,0.82)';
      ctx.beginPath();
      if (movement === 'straight') {
        ctx.moveTo(0, -8);
        ctx.lineTo(6, 0);
        ctx.lineTo(2, 0);
        ctx.lineTo(2, 10);
        ctx.lineTo(-2, 10);
        ctx.lineTo(-2, 0);
        ctx.lineTo(-6, 0);
      } else if (movement === 'left') {
        ctx.moveTo(-8, 4);
        ctx.lineTo(-2, 4);
        ctx.lineTo(-2, 10);
        ctx.lineTo(2, 10);
        ctx.lineTo(2, -2);
        ctx.lineTo(8, -2);
        ctx.lineTo(0, -12);
      } else {
        ctx.moveTo(8, 4);
        ctx.lineTo(2, 4);
        ctx.lineTo(2, 10);
        ctx.lineTo(-2, 10);
        ctx.lineTo(-2, -2);
        ctx.lineTo(-8, -2);
        ctx.lineTo(0, -12);
      }
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    };
    for (const d of TrafficLab.geom.dirs) {
      drawOne(d, 'right');
      drawOne(d, 'straight');
      drawOne(d, 'left');
    }
  },
  drawGreenery(ctx) {
    const corners = [
      { x: TrafficLab.CONST.IX_HALF + 48, y: TrafficLab.CONST.IX_HALF + 48 },
      { x: -TrafficLab.CONST.IX_HALF - 48, y: TrafficLab.CONST.IX_HALF + 48 },
      { x: -TrafficLab.CONST.IX_HALF - 48, y: -TrafficLab.CONST.IX_HALF - 48 },
      { x: TrafficLab.CONST.IX_HALF + 48, y: -TrafficLab.CONST.IX_HALF - 48 },
    ];
    for (const c of corners) {
      ctx.fillStyle = '#c9a66b';
      ctx.fillRect(c.x - 22, c.y - 14, 44, 28);
      ctx.fillStyle = '#2d6a3e';
      ctx.beginPath();
      ctx.ellipse(c.x, c.y - 6, 26, 18, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#3d8b4f';
      ctx.beginPath();
      ctx.arc(c.x - 10, c.y - 10, 8, 0, Math.PI * 2);
      ctx.arc(c.x + 12, c.y - 8, 7, 0, Math.PI * 2);
      ctx.fill();
    }
  },
  drawSignalHeads(ctx, signals, now) {
    const corners = TrafficLab.geom.signalCornerPositions();
    for (const [dir, pos] of Object.entries(corners)) {
      const state = signals.displayForDir(dir, now);
      ctx.fillStyle = '#1c2229';
      ctx.fillRect(pos.x - 10, pos.y - 28, 20, 56);
      const colors = [
        { key: 'red', y: pos.y - 18 },
        { key: 'yellow', y: pos.y },
        { key: 'green', y: pos.y + 18 },
      ];
      for (const lamp of colors) {
        const on = state.color === lamp.key;
        ctx.beginPath();
        ctx.arc(pos.x, lamp.y, 7, 0, Math.PI * 2);
        ctx.fillStyle = on
          ? lamp.key === 'red'
            ? '#ff3b3b'
            : lamp.key === 'yellow'
              ? '#ffd93b'
              : '#2ecc71'
          : '#2a3038';
        ctx.fill();
        if (on) {
          ctx.shadowColor = ctx.fillStyle;
          ctx.shadowBlur = 12;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
      ctx.fillStyle = '#eef3fa';
      ctx.font = '11px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(Math.ceil(state.countdown)), pos.x, pos.y + 42);
    }
  },
};