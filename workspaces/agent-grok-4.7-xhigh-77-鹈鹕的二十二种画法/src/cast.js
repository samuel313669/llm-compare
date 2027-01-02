import { TAU, el, rideKinematics, wheel } from "./util.js";

export function bikeSide(style = {}) {
  const g = el("g", { class: "bike" });
  const r = style.r ?? 52;
  const stroke = style.stroke ?? "#222";
  const sw = style.sw ?? 5;
  const rear = wheel(0, 0, r, {
    stroke,
    fill: style.wheelFill ?? "none",
    sw,
    spokes: style.spokes ?? 10,
    spoke: style.spoke ?? stroke,
    hub: style.hub ?? stroke,
    spokeW: style.spokeW ?? 2,
  });
  const front = wheel(132, 0, r, {
    stroke,
    fill: style.wheelFill ?? "none",
    sw,
    spokes: style.spokes ?? 10,
    spoke: style.spoke ?? stroke,
    hub: style.hub ?? stroke,
    spokeW: style.spokeW ?? 2,
  });
  g.appendChild(rear);
  g.appendChild(front);
  g.appendChild(
    el("path", {
      d: "M0 0 L54 -70 L132 0 L78 -10 L54 -70 L88 -80 L132 0",
      fill: "none",
      stroke,
      "stroke-width": sw,
      "stroke-linejoin": "round",
      "stroke-linecap": "round",
    })
  );
  g.appendChild(el("path", { d: "M88 -80 L104 -104 L128 -98", fill: "none", stroke, "stroke-width": sw, "stroke-linecap": "round" }));
  g.appendChild(el("rect", { x: 40, y: -84, width: 32, height: 9, rx: 3, fill: style.seat ?? stroke }));
  const crank = el("circle", { cx: 58, cy: -10, r: 12, fill: "none", stroke, "stroke-width": 3 });
  const pedalArm = el("line", { x1: 58, y1: -10, x2: 58, y2: 18, stroke, "stroke-width": 4, "stroke-linecap": "round" });
  g.appendChild(crank);
  g.appendChild(pedalArm);
  g.appendChild(el("path", { d: "M108 -88 h40 v26 h-40 z", fill: style.basket ?? "none", stroke, "stroke-width": 3 }));
  g.rear = rear;
  g.front = front;
  g.r = r;
  g.update = (t, speed = 1) => {
    const k = rideKinematics(t, speed, r, style.gear ?? 2.35);
    rear.spin(k.wheel);
    front.spin(k.wheel);
    pedalArm.setAttribute("x2", 58 + Math.cos(k.pedal) * 20);
    pedalArm.setAttribute("y2", -10 + Math.sin(k.pedal) * 20);
    return k;
  };
  return g;
}

export function letterShape(style = {}) {
  const g = el("g", { class: "letter" });
  const w = style.w ?? 46;
  const h = style.h ?? 32;
  g.appendChild(el("rect", { x: -w / 2, y: -h / 2, width: w, height: h, rx: style.rx ?? 2, fill: style.fill ?? "#f4efe2", stroke: style.stroke ?? "#333", "stroke-width": style.sw ?? 1.8 }));
  g.appendChild(el("path", { d: `M${-w / 2} ${-h / 2} L0 3 L${w / 2} ${-h / 2}`, fill: "none", stroke: style.stroke ?? "#333", "stroke-width": 1.4 }));
  if (style.stamp !== false) {
    g.appendChild(el("rect", { x: w / 2 - 13, y: -h / 2 + 4, width: 9, height: 11, fill: style.stampFill ?? "#c1121f" }));
  }
  return g;
}

export function featherMark(style = {}) {
  return el("path", {
    d: "M0 0 C8 -12 10 -22 3 -32 C13 -20 10 -8 0 0 Z",
    fill: style.fill ?? "#fff",
    stroke: style.stroke ?? "#ddd",
    "stroke-width": 1,
    opacity: style.opacity ?? 0.95,
  });
}

export function pelicanSketch(opts = {}) {
  const g = el("g");
  const stroke = opts.stroke ?? "#222";
  const fill = opts.fill ?? "#fffdf8";
  const sw = opts.sw ?? 3.2;
  g.appendChild(el("ellipse", { cx: 62, cy: -92, rx: 46, ry: 28, fill, stroke, "stroke-width": sw }));
  g.appendChild(el("path", { d: "M28 -92 Q8 -78 24 -62 Q40 -74 36 -90", fill, stroke, "stroke-width": sw }));
  g.appendChild(el("path", { d: "M86 -108 C104 -148 132 -142 136 -112", fill: "none", stroke, "stroke-width": sw, "stroke-linecap": "round" }));
  g.appendChild(el("circle", { cx: 140, cy: -118, r: 16, fill, stroke, "stroke-width": sw }));
  g.appendChild(el("path", { d: "M154 -120 L214 -108 L156 -104 Z", fill: opts.beak ?? "#f0c36a", stroke, "stroke-width": 2 }));
  g.appendChild(el("path", { d: "M156 -104 Q186 -86 154 -98", fill: opts.pouch ?? "#f6ddb0", stroke, "stroke-width": 1.6 }));
  g.appendChild(el("circle", { cx: 144, cy: -122, r: 2.6, fill: stroke }));
  g.appendChild(el("path", { d: "M78 -100 Q96 -118 118 -104", fill: "none", stroke, "stroke-width": 2.4 }));
  const legL = el("path", { d: "M52 -66 L46 -18", fill: "none", stroke, "stroke-width": 3.4, "stroke-linecap": "round" });
  const legR = el("path", { d: "M74 -66 L80 -8", fill: "none", stroke, "stroke-width": 3.4, "stroke-linecap": "round" });
  g.appendChild(legL);
  g.appendChild(legR);
  g.updateLegs = (pedal) => {
    const y1 = -16 + Math.sin(pedal) * 12;
    const y2 = -16 + Math.sin(pedal + Math.PI) * 12;
    legL.setAttribute("d", `M52 -66 L${46 + Math.cos(pedal) * 10} ${y1}`);
    legR.setAttribute("d", `M74 -66 L${70 + Math.cos(pedal + Math.PI) * 10} ${y2}`);
  };
  return g;
}

export function pelicanSilhouette(color = "#111", accent = "#c1121f") {
  const g = el("g");
  g.appendChild(el("ellipse", { cx: 62, cy: -92, rx: 48, ry: 28, fill: color }));
  g.appendChild(el("path", { d: "M24 -90 L4 -70 L30 -74 Z", fill: color }));
  g.appendChild(el("path", { d: "M88 -110 C108 -154 140 -146 142 -114 L214 -104 L146 -100 C132 -86 108 -90 88 -110Z", fill: color }));
  g.appendChild(el("path", { d: "M150 -104 Q184 -86 148 -96", fill: accent }));
  g.appendChild(el("path", { d: "M50 -66 L42 -8", stroke: color, "stroke-width": 7, "stroke-linecap": "round" }));
  g.appendChild(el("path", { d: "M76 -66 L84 10", stroke: color, "stroke-width": 7, "stroke-linecap": "round" }));
  g.appendChild(el("circle", { cx: 146, cy: -120, r: 3, fill: accent }));
  return g;
}

export function personBlob(x, y, color, scale = 1) {
  const g = el("g", { transform: `translate(${x} ${y}) scale(${scale})` });
  g.appendChild(el("circle", { cx: 0, cy: -28, r: 10, fill: color }));
  g.appendChild(el("rect", { x: -8, y: -18, width: 16, height: 24, rx: 6, fill: color }));
  g.appendChild(el("rect", { x: -16, y: -46, width: 32, height: 18, fill: "#fff", stroke: color }));
  return g;
}

export function star(cx, cy, r, fill) {
  const pts = [];
  for (let i = 0; i < 10; i += 1) {
    const a = -Math.PI / 2 + (i * Math.PI) / 5;
    const rr = i % 2 === 0 ? r : r * 0.42;
    pts.push(`${cx + Math.cos(a) * rr},${cy + Math.sin(a) * rr}`);
  }
  return el("polygon", { points: pts.join(" "), fill });
}

export function wrapScene(root) {
  const layer = el("g", { class: "scene" });
  root.appendChild(layer);
  return layer;
}

export { TAU };
