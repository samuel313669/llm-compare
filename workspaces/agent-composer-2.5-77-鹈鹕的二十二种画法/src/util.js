export const NS = "http://www.w3.org/2000/svg";
export const W = 1920;
export const H = 1080;
export const TAU = Math.PI * 2;

export function el(name, attrs = {}, children = []) {
  const node = document.createElementNS(NS, name);
  for (const [key, value] of Object.entries(attrs)) {
    if (value == null || value === false) continue;
    if (key === "text") node.textContent = String(value);
    else if (key === "html") node.innerHTML = String(value);
    else node.setAttribute(key, String(value));
  }
  for (const child of children) {
    if (child) node.appendChild(child);
  }
  return node;
}

export function clear(node) {
  while (node.firstChild) node.removeChild(node.firstChild);
}

export function clamp(v, a = 0, b = 1) {
  return Math.max(a, Math.min(b, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  return (v - a) / (b - a || 1);
}

export function smooth(t) {
  const x = clamp(t);
  return x * x * (3 - 2 * x);
}

export function smoother(t) {
  const x = clamp(t);
  return x * x * x * (x * (x * 6 - 15) + 10);
}

export function easeOut(t) {
  const x = clamp(t);
  return 1 - (1 - x) * (1 - x);
}

export function easeIn(t) {
  const x = clamp(t);
  return x * x;
}

export function pulse(t, start, dur) {
  return smooth(invLerp(start, start + dur, t));
}

export function windowPulse(t, a, b, fade = 0.15) {
  if (t < a || t > b) return 0;
  if (t < a + fade) return smooth((t - a) / fade);
  if (t > b - fade) return smooth((b - t) / fade);
  return 1;
}

export function hash(n) {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

export function mix(a, b, t) {
  return lerp(a, b, t);
}

export function polar(cx, cy, r, a) {
  return [cx + Math.cos(a) * r, cy + Math.sin(a) * r];
}

export function fmtTime(t) {
  const s = Math.max(0, t);
  const m = Math.floor(s / 60);
  const r = Math.floor(s % 60);
  return `${m}:${String(r).padStart(2, "0")}`;
}

export function setText(node, text) {
  if (node && node.textContent !== text) node.textContent = text;
}

export function attr(node, attrs) {
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, String(v));
}

export function show(node, on) {
  node.setAttribute("opacity", on ? "1" : "0");
}

export function rideKinematics(t, speed = 1, radius = 46, gear = 2.35) {
  const pedalHz = 1 * speed;
  const pedal = t * pedalHz * TAU;
  const wheel = pedal * gear;
  const dist = wheel * radius;
  return {
    pedal,
    wheel,
    dist,
    bob: Math.sin(pedal * 2) * 3 * speed,
    lean: Math.sin(pedal) * 1.4 * speed,
  };
}

export function wheel(cx, cy, r, style = {}) {
  const g = el("g", { class: "wheel" });
  g.appendChild(
    el("circle", {
      cx,
      cy,
      r,
      fill: style.fill ?? "none",
      stroke: style.stroke ?? "#222",
      "stroke-width": style.sw ?? 5,
    })
  );
  const spokes = el("g");
  const n = style.spokes ?? 8;
  for (let i = 0; i < n; i += 1) {
    const a = (i / n) * TAU;
    spokes.appendChild(
      el("line", {
        x1: cx,
        y1: cy,
        x2: cx + Math.cos(a) * r * 0.9,
        y2: cy + Math.sin(a) * r * 0.9,
        stroke: style.spoke ?? style.stroke ?? "#222",
        "stroke-width": style.spokeW ?? 2,
      })
    );
  }
  g.appendChild(spokes);
  g.appendChild(el("circle", { cx, cy, r: Math.max(3, r * 0.12), fill: style.hub ?? style.stroke ?? "#222" }));
  g.spin = (angle) => {
    spokes.setAttribute("transform", `rotate(${(angle * 180) / Math.PI} ${cx} ${cy})`);
  };
  return g;
}

export function stampBadge(text, style = {}) {
  const g = el("g");
  const w = style.w ?? 86;
  const h = style.h ?? 86;
  g.appendChild(
    el("rect", {
      x: -w / 2,
      y: -h / 2,
      width: w,
      height: h,
      rx: style.rx ?? 8,
      fill: style.fill ?? "none",
      stroke: style.stroke ?? "#c1121f",
      "stroke-width": style.sw ?? 4,
      transform: style.rot ? `rotate(${style.rot})` : null,
    })
  );
  g.appendChild(
    el("text", {
      x: 0,
      y: 6,
      "text-anchor": "middle",
      fill: style.color ?? style.stroke ?? "#c1121f",
      "font-size": style.size ?? 22,
      "font-family": style.font ?? "Microsoft YaHei, sans-serif",
      "font-weight": "700",
      text,
    })
  );
  return g;
}

export function titleCard(zh, en, style = {}) {
  const g = el("g", { class: "title-card" });
  const x = style.x ?? 96;
  const y = style.y ?? 92;
  if (style.panel !== false) {
    g.appendChild(
      el("rect", {
        x: x - 18,
        y: y - 48,
        width: style.pw ?? 520,
        height: style.ph ?? 108,
        rx: style.rx ?? 0,
        fill: style.panelFill ?? "rgba(0,0,0,0.35)",
        stroke: style.panelStroke ?? "none",
        "stroke-width": style.panelSw ?? 0,
      })
    );
  }
  g.appendChild(
    el("text", {
      x,
      y,
      fill: style.zhFill ?? "#fff",
      "font-size": style.zhSize ?? 48,
      "font-family": style.zhFont ?? "Microsoft YaHei, sans-serif",
      "font-weight": style.zhWeight ?? "800",
      "letter-spacing": style.tracking ?? "2",
      text: zh,
    })
  );
  g.appendChild(
    el("text", {
      x,
      y: y + 38,
      fill: style.enFill ?? "#f0e6c8",
      "font-size": style.enSize ?? 22,
      "font-family": style.enFont ?? "Georgia, serif",
      "letter-spacing": "1.5",
      text: en,
    })
  );
  return g;
}

export function typeSlice(text, t, start, cps = 14) {
  const n = Math.max(0, Math.floor((t - start) * cps));
  return text.slice(0, Math.min(text.length, n));
}
