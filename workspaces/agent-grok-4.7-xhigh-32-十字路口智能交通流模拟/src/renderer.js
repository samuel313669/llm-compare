import { WORLD } from "./constants.js";
import { CENTER, inboundLanePoint, intersectionBounds, lightAnchor } from "./geometry.js";
import { centerPose } from "./paths.js";

function roundRect(ctx, x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function drawBackground(ctx) {
  const g = ctx.createLinearGradient(0, 0, WORLD.size, WORLD.size);
  g.addColorStop(0, "#1c3a2c");
  g.addColorStop(1, "#163226");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, WORLD.size, WORLD.size);

  const blocks = [
    [18, 18, CENTER - WORLD.roadHalf - 36, CENTER - WORLD.roadHalf - 36],
    [CENTER + WORLD.roadHalf + 18, 18, CENTER - WORLD.roadHalf - 36, CENTER - WORLD.roadHalf - 36],
    [18, CENTER + WORLD.roadHalf + 18, CENTER - WORLD.roadHalf - 36, CENTER - WORLD.roadHalf - 36],
    [CENTER + WORLD.roadHalf + 18, CENTER + WORLD.roadHalf + 18, CENTER - WORLD.roadHalf - 36, CENTER - WORLD.roadHalf - 36],
  ];
  for (const [x, y, w, h] of blocks) {
    ctx.fillStyle = "#2f6a45";
    roundRect(ctx, x, y, w, h, 18);
    ctx.fill();
    ctx.fillStyle = "rgba(255,255,255,0.05)";
    for (let i = 0; i < 7; i += 1) {
      ctx.beginPath();
      ctx.arc(x + 28 + (i * 47) % Math.max(40, w - 40), y + 30 + ((i * 61) % Math.max(40, h - 40)), 11, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = "#245338";
    for (let i = 0; i < 5; i += 1) {
      const tx = x + 36 + (i % 3) * 70;
      const ty = y + 48 + Math.floor(i / 3) * 78;
      ctx.beginPath();
      ctx.arc(tx, ty, 16, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#1b3f2b";
      ctx.beginPath();
      ctx.arc(tx + 3, ty + 3, 10, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#245338";
    }
  }
}

function drawSidewalks(ctx) {
  const curb = 16;
  ctx.fillStyle = "#c8c0b0";
  ctx.fillRect(0, CENTER - WORLD.roadHalf - curb, WORLD.size, curb);
  ctx.fillRect(0, CENTER + WORLD.roadHalf, WORLD.size, curb);
  ctx.fillRect(CENTER - WORLD.roadHalf - curb, 0, curb, WORLD.size);
  ctx.fillRect(CENTER + WORLD.roadHalf, 0, curb, WORLD.size);

  ctx.fillStyle = "#d9d1c2";
  const walk = 28;
  ctx.fillRect(0, CENTER - WORLD.roadHalf - curb - walk, CENTER - WORLD.roadHalf - curb, walk);
  ctx.fillRect(CENTER + WORLD.roadHalf + curb, CENTER - WORLD.roadHalf - curb - walk, CENTER - WORLD.roadHalf - curb, walk);
  ctx.fillRect(0, CENTER + WORLD.roadHalf + curb, CENTER - WORLD.roadHalf - curb, walk);
  ctx.fillRect(CENTER + WORLD.roadHalf + curb, CENTER + WORLD.roadHalf + curb, CENTER - WORLD.roadHalf - curb, walk);
}

function drawRoads(ctx) {
  ctx.fillStyle = "#3a3f46";
  ctx.fillRect(CENTER - WORLD.roadHalf, 0, WORLD.roadHalf * 2, WORLD.size);
  ctx.fillRect(0, CENTER - WORLD.roadHalf, WORLD.size, WORLD.roadHalf * 2);

  ctx.fillStyle = "rgba(255,255,255,0.035)";
  for (let i = 0; i < 80; i += 1) {
    const x = (i * 97) % WORLD.size;
    const y = (i * 53) % WORLD.size;
    ctx.fillRect(x, y, 2, 2);
  }

  ctx.strokeStyle = "#d9b441";
  ctx.lineWidth = 2.2;
  ctx.beginPath();
  ctx.moveTo(CENTER, 0);
  ctx.lineTo(CENTER, CENTER - WORLD.roadHalf);
  ctx.moveTo(CENTER, CENTER + WORLD.roadHalf);
  ctx.lineTo(CENTER, WORLD.size);
  ctx.moveTo(0, CENTER);
  ctx.lineTo(CENTER - WORLD.roadHalf, CENTER);
  ctx.moveTo(CENTER + WORLD.roadHalf, CENTER);
  ctx.lineTo(WORLD.size, CENTER);
  ctx.stroke();

  ctx.setLineDash([16, 14]);
  ctx.strokeStyle = "rgba(236,236,230,0.78)";
  ctx.lineWidth = 2;
  const dashes = [WORLD.laneWidth, -WORLD.laneWidth];
  for (const offset of dashes) {
    ctx.beginPath();
    ctx.moveTo(CENTER + offset, 0);
    ctx.lineTo(CENTER + offset, CENTER - WORLD.roadHalf);
    ctx.moveTo(CENTER + offset, CENTER + WORLD.roadHalf);
    ctx.lineTo(CENTER + offset, WORLD.size);
    ctx.moveTo(0, CENTER + offset);
    ctx.lineTo(CENTER - WORLD.roadHalf, CENTER + offset);
    ctx.moveTo(CENTER + WORLD.roadHalf, CENTER + offset);
    ctx.lineTo(WORLD.size, CENTER + offset);
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

function drawCrosswalk(ctx, x, y, w, h, vertical) {
  ctx.fillStyle = "rgba(245,245,240,0.92)";
  const stripe = 7;
  const gap = 6;
  if (vertical) {
    for (let yy = y; yy < y + h; yy += stripe + gap) ctx.fillRect(x, yy, w, stripe);
  } else {
    for (let xx = x; xx < x + w; xx += stripe + gap) ctx.fillRect(xx, y, stripe, h);
  }
}

function drawArrow(ctx, x, y, heading, kind) {
  ctx.save();
  ctx.translate(x, y);
  ctx.rotate(heading);
  ctx.fillStyle = "rgba(245,245,240,0.88)";
  ctx.beginPath();
  ctx.moveTo(12, 0);
  ctx.lineTo(-4, 6);
  ctx.lineTo(-4, 2.2);
  ctx.lineTo(-14, 2.2);
  ctx.lineTo(-14, -2.2);
  ctx.lineTo(-4, -2.2);
  ctx.lineTo(-4, -6);
  ctx.closePath();
  ctx.fill();
  if (kind === "left" || kind === "right") {
    ctx.beginPath();
    const dir = kind === "left" ? -1 : 1;
    ctx.moveTo(-2, 0);
    ctx.quadraticCurveTo(4, dir * 8, 10, dir * 10);
    ctx.lineTo(7, dir * 13);
    ctx.lineTo(13, dir * 8);
    ctx.lineTo(8, dir * 6);
    ctx.quadraticCurveTo(3, dir * 5, -2, 3);
    ctx.fill();
  }
  ctx.restore();
}

function drawMarkings(ctx) {
  const b = intersectionBounds();
  drawCrosswalk(ctx, b.minX, b.minY - 22, WORLD.roadHalf * 2, 16, false);
  drawCrosswalk(ctx, b.minX, b.maxY + 6, WORLD.roadHalf * 2, 16, false);
  drawCrosswalk(ctx, b.minX - 22, b.minY, 16, WORLD.roadHalf * 2, true);
  drawCrosswalk(ctx, b.maxX + 6, b.minY, 16, WORLD.roadHalf * 2, true);

  ctx.strokeStyle = "#f4f1e8";
  ctx.lineWidth = 4;
  ctx.beginPath();
  ctx.moveTo(b.minX, b.minY - 4);
  ctx.lineTo(CENTER, b.minY - 4);
  ctx.moveTo(b.maxX, b.maxY + 4);
  ctx.lineTo(CENTER, b.maxY + 4);
  ctx.moveTo(b.maxX + 4, b.minY);
  ctx.lineTo(b.maxX + 4, CENTER);
  ctx.moveTo(b.minX - 4, b.maxY);
  ctx.lineTo(b.minX - 4, CENTER);
  ctx.stroke();

  const nThrough = inboundLanePoint("N", 0);
  const nLeft = inboundLanePoint("N", 1);
  const sThrough = inboundLanePoint("S", 0);
  const sLeft = inboundLanePoint("S", 1);
  const eThrough = inboundLanePoint("E", 0);
  const eLeft = inboundLanePoint("E", 1);
  const wThrough = inboundLanePoint("W", 0);
  const wLeft = inboundLanePoint("W", 1);
  drawArrow(ctx, nThrough.x, b.minY - 48, Math.PI / 2, "through");
  drawArrow(ctx, nLeft.x, b.minY - 48, Math.PI / 2, "left");
  drawArrow(ctx, sThrough.x, b.maxY + 48, -Math.PI / 2, "through");
  drawArrow(ctx, sLeft.x, b.maxY + 48, -Math.PI / 2, "left");
  drawArrow(ctx, b.maxX + 48, eThrough.y, Math.PI, "through");
  drawArrow(ctx, b.maxX + 48, eLeft.y, Math.PI, "left");
  drawArrow(ctx, b.minX - 48, wThrough.y, 0, "through");
  drawArrow(ctx, b.minX - 48, wLeft.y, 0, "left");

  ctx.fillStyle = "rgba(255,255,255,0.18)";
  ctx.font = "11px sans-serif";
  ctx.fillText("待转", nLeft.x - 12, b.minY - 68);
}

function lampColor(active, name) {
  if (!active) return "#2a2e33";
  if (name === "red") return "#ff3b3b";
  if (name === "yellow") return "#ffd24a";
  return "#3dff8a";
}

function drawSignalHead(ctx, approach, light, time) {
  const anchor = lightAnchor(approach);
  ctx.save();
  ctx.translate(anchor.x, anchor.y);
  ctx.fillStyle = "#1a1d22";
  roundRect(ctx, -11, -28, 22, 56, 6);
  ctx.fill();
  ctx.strokeStyle = "#4b5563";
  ctx.lineWidth = 1.4;
  ctx.stroke();
  const colors = ["red", "yellow", "green"];
  colors.forEach((name, i) => {
    const on = light.color === name;
    ctx.beginPath();
    ctx.fillStyle = lampColor(on, name);
    ctx.arc(0, -16 + i * 16, 6.2, 0, Math.PI * 2);
    ctx.fill();
    if (on) {
      ctx.fillStyle = name === "green" ? "rgba(61,255,138,0.22)" : name === "yellow" ? "rgba(255,210,74,0.22)" : "rgba(255,59,59,0.22)";
      ctx.beginPath();
      ctx.arc(0, -16 + i * 16, 11 + Math.sin(time * 4) * 0.6, 0, Math.PI * 2);
      ctx.fill();
    }
  });
  ctx.fillStyle = "#f8fafc";
  ctx.font = "bold 11px sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(Math.ceil(light.remain)), 0, 40);
  ctx.restore();
}

function drawVehicle(ctx, vehicle, time) {
  const pose = centerPose(vehicle);
  ctx.save();
  ctx.translate(pose.x, pose.y);
  ctx.rotate(pose.heading);
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  roundRect(ctx, -vehicle.length / 2 + 2, -vehicle.width / 2 + 3, vehicle.length, vehicle.width, 4);
  ctx.fill();

  ctx.fillStyle = vehicle.color;
  roundRect(ctx, -vehicle.length / 2, -vehicle.width / 2, vehicle.length, vehicle.width, 4.5);
  ctx.fill();

  if (vehicle.type === "ambulance") {
    ctx.fillStyle = "#e11d48";
    ctx.fillRect(-4, -vehicle.width / 2, 8, vehicle.width);
    ctx.fillRect(-vehicle.length / 2 + 10, -3, 12, 6);
    const flash = Math.sin(time * 14 + vehicle.blink) > 0;
    ctx.fillStyle = flash ? "#ff3355" : "#3b82f6";
    ctx.fillRect(-3, -vehicle.width / 2 - 2, 6, 3);
  } else if (vehicle.type === "bus") {
    ctx.fillStyle = "rgba(180,220,255,0.7)";
    for (let i = 0; i < 4; i += 1) ctx.fillRect(-vehicle.length / 2 + 8 + i * 11, -vehicle.width / 2 + 3, 8, 4);
  } else {
    ctx.fillStyle = "rgba(20,28,38,0.72)";
    roundRect(ctx, -vehicle.length * 0.12, -vehicle.width / 2 + 3, vehicle.length * 0.34, vehicle.width - 6, 2);
    ctx.fill();
  }

  ctx.fillStyle = "#fff4c2";
  ctx.fillRect(vehicle.length / 2 - 3.2, -vehicle.width / 2 + 2.4, 2.6, 3.4);
  ctx.fillRect(vehicle.length / 2 - 3.2, vehicle.width / 2 - 5.8, 2.6, 3.4);

  ctx.fillStyle = vehicle.braking ? "#ff2a2a" : "#7a1d1d";
  ctx.fillRect(-vehicle.length / 2 + 0.6, -vehicle.width / 2 + 2.4, 2.4, 3.4);
  ctx.fillRect(-vehicle.length / 2 + 0.6, vehicle.width / 2 - 5.8, 2.4, 3.4);

  if (vehicle.movement !== "through") {
    const on = Math.sin(vehicle.blink) > 0;
    if (on) {
      ctx.fillStyle = "#ffbf1a";
      const side = vehicle.movement === "left" ? -vehicle.width / 2 - 1 : vehicle.width / 2 - 2;
      ctx.fillRect(vehicle.length / 2 - 8, side, 5, 3);
      ctx.fillRect(-vehicle.length / 2 + 3, side, 5, 3);
    }
  }
  ctx.restore();
}

export function createRenderer(canvas) {
  const ctx = canvas.getContext("2d");
  canvas.width = WORLD.size;
  canvas.height = WORLD.size;

  return {
    draw(snap) {
      drawBackground(ctx);
      drawSidewalks(ctx);
      drawRoads(ctx);
      drawMarkings(ctx);
      const vehicles = [...snap.vehicles].sort((a, b) => centerPose(a).y - centerPose(b).y);
      for (const vehicle of vehicles) drawVehicle(ctx, vehicle, snap.time);
      for (const approach of ["N", "E", "S", "W"]) drawSignalHead(ctx, approach, snap.lights[approach], snap.time);

      ctx.fillStyle = "rgba(8,14,20,0.55)";
      roundRect(ctx, 16, 16, 228, 54, 10);
      ctx.fill();
      ctx.fillStyle = "#e8eef5";
      ctx.font = "bold 14px sans-serif";
      ctx.textAlign = "left";
      ctx.fillText("十字路口智能交通实验室", 28, 38);
      ctx.font = "12px sans-serif";
      ctx.fillStyle = "#b7c4d4";
      ctx.fillText(`${snap.mode === "adaptive" ? "智能感应" : "固定配时"}  ·  ${snap.phase}`, 28, 56);
    },
    hitTest(clientX, clientY) {
      const rect = canvas.getBoundingClientRect();
      const x = ((clientX - rect.left) / rect.width) * WORLD.size;
      const y = ((clientY - rect.top) / rect.height) * WORLD.size;
      for (const approach of ["N", "E", "S", "W"]) {
        const a = lightAnchor(approach);
        if (Math.hypot(x - a.x, y - a.y) < 26) return approach;
      }
      return null;
    },
  };
}

export function drawQueueChart(canvas, history) {
  const ctx = canvas.getContext("2d");
  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#0f1722";
  ctx.fillRect(0, 0, w, h);
  ctx.strokeStyle = "rgba(148,163,184,0.18)";
  ctx.beginPath();
  ctx.moveTo(0, h - 1);
  ctx.lineTo(w, h - 1);
  ctx.stroke();
  if (!history.length) return;
  const max = Math.max(6, ...history);
  ctx.beginPath();
  history.forEach((value, i) => {
    const x = (i / Math.max(1, history.length - 1)) * (w - 8) + 4;
    const y = h - 6 - (value / max) * (h - 14);
    if (i === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  });
  ctx.strokeStyle = "#38bdf8";
  ctx.lineWidth = 2;
  ctx.stroke();
  ctx.lineTo(w - 4, h - 4);
  ctx.lineTo(4, h - 4);
  ctx.closePath();
  ctx.fillStyle = "rgba(56,189,248,0.16)";
  ctx.fill();
}
