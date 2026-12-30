import { resizeHiDPICanvas } from "./render-micro.js";
import { flowMagnitudes } from "./macro.js";
import { clamp } from "./utils.js";

const NODES = [
  { id: "hh", label: "居民家庭", short: "家庭", color: "#1d4ed8" },
  { id: "firm", label: "企业部门", short: "企业", color: "#b91c1c" },
  { id: "bank", label: "商业银行", short: "银行", color: "#0f766e" },
  { id: "cb", label: "中央银行", short: "央行", color: "#4338ca" },
  { id: "gov", label: "政府部门", short: "政府", color: "#b45309" },
];

const EDGES = [
  { from: "hh", to: "firm", key: "cons", label: "消费" },
  { from: "firm", to: "hh", key: "wage", label: "工资" },
  { from: "hh", to: "bank", key: "deposit", label: "存款" },
  { from: "bank", to: "firm", key: "credit", label: "信贷" },
  { from: "bank", to: "firm", key: "invest", label: "投资" },
  { from: "hh", to: "gov", key: "tax", label: "税收" },
  { from: "gov", to: "firm", key: "gov", label: "支出" },
  { from: "cb", to: "bank", key: "reserve", label: "准备金" },
  { from: "cb", to: "bank", key: "ratePulse", label: "利率" },
];

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

function nodeLayout(w, h) {
  const cx = w / 2;
  const cy = h / 2 + 4;
  const rx = Math.min(w * 0.34, 118);
  const ry = Math.min(h * 0.32, 62);
  const pos = {};
  NODES.forEach((n, i) => {
    const ang = -Math.PI / 2 + (i * 2 * Math.PI) / NODES.length;
    pos[n.id] = { x: cx + rx * Math.cos(ang), y: cy + ry * Math.sin(ang) };
  });
  return pos;
}

function edgePoint(a, b, t, bend) {
  const mx = (a.x + b.x) / 2 + bend.x;
  const my = (a.y + b.y) / 2 + bend.y;
  const u = 1 - t;
  return {
    x: u * u * a.x + 2 * u * t * mx + t * t * b.x,
    y: u * u * a.y + 2 * u * t * my + t * t * b.y,
  };
}

export function createFlowParticles() {
  return EDGES.map((e, i) => ({
    edge: i,
    t: (i * 0.17) % 1,
    speed: 0.18 + (i % 3) * 0.04,
  }));
}

export function renderFlowDiagram(canvas, macro, particles, dt) {
  const sized = resizeHiDPICanvas(canvas);
  if (!sized) return;
  const { ctx, w, h } = sized;
  ctx.clearRect(0, 0, w, h);
  ctx.fillStyle = "#fffdf8";
  ctx.fillRect(0, 0, w, h);

  const pos = nodeLayout(w, h);
  const mag = flowMagnitudes(macro);
  const pulse = macro.lastPulse && macro.lastPulse.ttl > 0;

  EDGES.forEach((e, idx) => {
    const a = pos[e.from];
    const b = pos[e.to];
    const bend = {
      x: ((idx % 2) * 2 - 1) * 10,
      y: ((idx % 3) - 1) * 8,
    };
    const width = clamp(1.1 + mag[e.key] / 9, 1.2, 5.2);
    ctx.save();
    ctx.strokeStyle = pulse ? "rgba(185, 28, 28, 0.45)" : "rgba(71, 85, 105, 0.38)";
    ctx.lineWidth = width;
    ctx.beginPath();
    const p0 = edgePoint(a, b, 0.12, bend);
    ctx.moveTo(p0.x, p0.y);
    for (let t = 0.14; t <= 0.88; t += 0.04) {
      const p = edgePoint(a, b, t, bend);
      ctx.lineTo(p.x, p.y);
    }
    ctx.stroke();
    ctx.restore();
  });

  particles.forEach((pt) => {
    const e = EDGES[pt.edge];
    const a = pos[e.from];
    const b = pos[e.to];
    const bend = {
      x: ((pt.edge % 2) * 2 - 1) * 10,
      y: ((pt.edge % 3) - 1) * 8,
    };
    const flow = mag[e.key];
    pt.t = (pt.t + dt * pt.speed * (0.55 + flow / 22)) % 1;
    const p = edgePoint(a, b, 0.12 + pt.t * 0.76, bend);
    ctx.beginPath();
    ctx.fillStyle = pulse ? "#b91c1c" : "#1e3a8a";
    ctx.arc(p.x, p.y, clamp(1.6 + flow / 18, 1.7, 3.4), 0, Math.PI * 2);
    ctx.fill();
  });

  NODES.forEach((n) => {
    const p = pos[n.id];
    const nw = w < 260 ? 52 : 62;
    const nh = 26;
    roundRectPath(ctx, p.x - nw / 2, p.y - nh / 2, nw, nh, 6);
    ctx.fillStyle = "#ffffff";
    ctx.fill();
    ctx.lineWidth = pulse ? 2 : 1.4;
    ctx.strokeStyle = n.color;
    ctx.stroke();
    ctx.fillStyle = n.color;
    ctx.font = "700 10px ui-sans-serif, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(w < 260 ? n.short : n.label, p.x, p.y + 0.5);
  });
}
