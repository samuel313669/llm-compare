/* Breadboard MCU lab runtime. Depends on circuit/interpreter/presets globals after bundle. */
(function () {
  "use strict";

  const PITCH = 16;
  const MCU_PINS = ["5V", "GND", "D2", "D3", "D4", "D5", "D6", "D7", "D8", "D9", "D10", "D11", "D12", "D13", "A0", "A1", "A2", "A3"];
  const PWM_PINS = ["D3", "D5", "D6", "D9", "D10", "D11"];
  const LIB = [
    { type: "led", name: "红色 LED", props: { color: "red" } },
    { type: "led", name: "黄色 LED", props: { color: "yellow" } },
    { type: "led", name: "绿色 LED", props: { color: "green" } },
    { type: "led", name: "蓝色 LED", props: { color: "blue" } },
    { type: "resistor", name: "220Ω", props: { ohms: 220 } },
    { type: "resistor", name: "330Ω", props: { ohms: 330 } },
    { type: "resistor", name: "1kΩ", props: { ohms: 1000 } },
    { type: "resistor", name: "10kΩ", props: { ohms: 10000 } },
    { type: "button", name: "按键", props: { debounce: true } },
    { type: "pot", name: "电位器", props: { wiper: 0.5 } },
    { type: "sevenseg", name: "七段数码管", props: {} },
    { type: "buzzer", name: "蜂鸣器", props: {} },
    { type: "servo", name: "180° 舵机", props: { angle: 90 } },
    { type: "temp", name: "温度传感器", props: { temperatureC: 25 } },
    { type: "ultrasonic", name: "超声波", props: { distanceCm: 40 } },
    { type: "fan", name: "直流风扇", props: {} }
  ];
  const PIN_OFF = {
    led: { A: [0, 0], C: [1, 0] },
    resistor: { 1: [0, 0], 2: [4, 0] },
    button: { "1A": [0, 0], "1B": [1, 0], "2A": [0, 2], "2B": [1, 2] },
    pot: { GND: [0, 0], WIPER: [1, 0], VCC: [2, 0] },
    sevenseg: { A: [0, 0], B: [1, 0], C: [2, 0], D: [3, 0], COM: [0, 5], E: [1, 5], F: [2, 5], G: [3, 5], DP: [4, 5] },
    buzzer: { 1: [0, 0], 2: [2, 0] },
    servo: { GND: [0, 0], VCC: [1, 0], SIG: [2, 0] },
    temp: { GND: [0, 0], VCC: [1, 0], OUT: [2, 0] },
    ultrasonic: { VCC: [0, 0], TRIG: [1, 0], ECHO: [2, 0], GND: [3, 0] },
    fan: { GND: [0, 0], VCC: [1, 0], PWM: [2, 0] }
  };
  const geom = { mcu: { x: 16, y: 28, w: 176, h: 412 }, bb: { x: 214, y: 22, w: 572, h: 424 } };

  const S = {
    powerOn: true, mcuTripped: false, preset: "traffic", wireColor: "#ef4444",
    wires: [], components: [], undo: [], hover: null, pending: null, mouse: null,
    faults: [], lastSolve: null, serialLines: [], serialRaw: "", rx: [],
    plot: {}, plotOrder: [], radar: [], running: false, paused: false,
    simMillis: 0, error: null, nextId: 1, extras: { temperatureC: 25, baffleCm: 40, potWiper: {}, toneHz: 0, servoAngle: {} },
    mcu: defaultMcu(), smoke: [], blowAt: {}, audio: null, osc: null, gain: null,
    drag: null, txFlash: 0, rxFlash: 0, lOn: false, fanAngle: 0, code: ""
  };

  function defaultMcu() {
    const pins = { "5V": { mode: "POWER", v: 5 }, GND: { mode: "GND", v: 0 } };
    MCU_PINS.forEach((p) => {
      if (p === "5V" || p === "GND") return;
      pins[p] = { mode: "INPUT", value: 0, pwm: 0, analog: 0 };
    });
    return { pins };
  }
  function pinName(n) {
    n = n | 0;
    if (n >= 14 && n <= 17) return "A" + (n - 14);
    if (n >= 2 && n <= 13) return "D" + n;
    return "D" + n;
  }
  function holePos(c, r) {
    const x0 = geom.bb.x + 38;
    const yA = geom.bb.y + 82;
    const ri = ROWS.indexOf(r);
    return { x: x0 + (c - 1) * PITCH, y: yA + ri * PITCH + (ri >= 5 ? 20 : 0) };
  }
  function railPos(side, pol, c) {
    const x0 = geom.bb.x + 38;
    const y = side === "top" ? (pol === "+" ? geom.bb.y + 24 : geom.bb.y + 42) : (pol === "+" ? geom.bb.y + geom.bb.h - 42 : geom.bb.y + geom.bb.h - 24);
    return { x: x0 + (c - 1) * PITCH, y };
  }
  function mcuPinPos(pin) {
    return { x: geom.mcu.x + geom.mcu.w - 12, y: geom.mcu.y + 92 + MCU_PINS.indexOf(pin) * 16.6 };
  }
  function nodePos(id) {
    if (!id) return { x: 0, y: 0 };
    if (id.startsWith("bb:")) { const p = id.split(":"); return holePos(+p[1], p[2]); }
    if (id.startsWith("rail:")) { const p = id.split(":"); return railPos(p[1], p[2], +p[3]); }
    if (id.startsWith("mcu:")) return mcuPinPos(id.slice(4));
    if (id.startsWith("comp:")) {
      const [, cid, pin] = id.split(":");
      const c = S.components.find((x) => x.id === cid);
      if (!c) return { x: 0, y: 0 };
      const snap = (c.pins && c.pins[pin]) || (c.snap && c.snap[pin]);
      return snap ? nodePos(snap) : { x: c.x, y: c.y };
    }
    return { x: 0, y: 0 };
  }
  function snapshot() {
    S.undo.push(JSON.stringify({ wires: S.wires, components: S.components, extras: S.extras }));
    if (S.undo.length > 80) S.undo.shift();
  }
  function circuitState() {
    const pressed = {};
    S.components.forEach((c) => { if (c.type === "button" && c.pressed) pressed[c.id] = true; });
    return {
      powerOn: S.powerOn, mcuTripped: S.mcuTripped, wires: S.wires,
      components: S.components.map((c) => ({ ...c, pins: c.pins || c.snap || {}, snap: c.snap || c.pins || {} })),
      mcu: S.mcu, buttonsPressed: pressed, extras: S.extras
    };
  }
  function solveNow() {
    const result = solveCircuit(createCircuit(circuitState()), S.simMillis);
    S.lastSolve = result;
    S.faults = result.faults || [];
    if (result.mcuTripped && S.powerOn) S.mcuTripped = true;
    applyFaultLifecycle();
    updateStatus();
    return result;
  }
  function applyFaultLifecycle() {
    const now = performance.now();
    S.components.forEach((c) => {
      if (c.type !== "led") return;
      const info = S.lastSolve && S.lastSolve.components[c.id];
      if (info && info.brightness != null) c.brightness = info.brightness;
      const oc = S.faults.some((f) => f.type === "overcurrent" && f.componentId === c.id);
      if (c.props.blown) {
        spawnSmoke(c);
      } else if (oc) {
        if (!S.blowAt[c.id]) S.blowAt[c.id] = now;
        if (now - S.blowAt[c.id] > 380) {
          c.props.blown = true;
          c.brightness = 0;
        }
        spawnSmoke(c);
      } else delete S.blowAt[c.id];
    });
  }
  function spawnSmoke(c) {
    const p = nodePos((c.pins && c.pins.A) || (c.snap && c.snap.A));
    for (let i = 0; i < 2; i++) {
      S.smoke.push({ x: p.x + (Math.random() - 0.5) * 8, y: p.y - 10, r: 3 + Math.random() * 4, life: 1, vy: -0.4 - Math.random() * 0.5 });
    }
    if (S.smoke.length > 80) S.smoke.splice(0, S.smoke.length - 80);
  }

  const svg = document.getElementById("scene");
  const probeEl = document.getElementById("probe");
  const statusText = document.getElementById("statusText");
  const pwrDot = document.getElementById("pwrDot");
  const codeEl = document.getElementById("code");
  const serialOut = document.getElementById("serialOut");

  function el(name, attrs, parent) {
    const n = document.createElementNS("http://www.w3.org/2000/svg", name);
    if (attrs) for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
    if (parent) parent.appendChild(n);
    return n;
  }
  function currentUF() {
    return (S.lastSolve && S.lastSolve.uf) || buildNetlist(circuitState());
  }
  function groupOf(id) {
    return equipotentialNodes(currentUF(), id);
  }

  function render() {
    const bench = document.getElementById("bench");
    svg.setAttribute("viewBox", "0 0 1100 " + Math.max(470, bench.clientHeight));
    svg.innerHTML = "";
    const uf = currentUF();
    const hi = S.hover ? new Set(groupOf(S.hover)) : new Set();
    const defs = el("defs", null, svg);
    const g = el("linearGradient", { id: "pcb", x1: "0", y1: "0", x2: "0", y2: "1" }, defs);
    el("stop", { offset: "0", "stop-color": "#14805c" }, g);
    el("stop", { offset: "1", "stop-color": "#0b4d38" }, g);
    drawMcu(hi);
    drawBreadboard(hi);
    drawWires();
    S.components.forEach(drawComp);
    drawSmoke();
    if (S.preset === "radar" || S.components.some((c) => c.type === "ultrasonic")) drawBaffle();
    drawPlot();
    drawRadar();
  }

  function drawMcu(hi) {
    const m = geom.mcu;
    el("rect", { x: m.x, y: m.y, width: m.w, height: m.h, rx: 10, fill: "url(#pcb)", stroke: "#0a3b2c", "stroke-width": 2 }, svg);
    el("rect", { x: m.x + 16, y: m.y + 10, width: 48, height: 16, rx: 2, fill: "#c0c7d1" }, svg);
    el("text", { x: m.x + 22, y: m.y + 22, fill: "#1f2937", "font-size": "9" }, svg).textContent = "USB";
    el("rect", { x: m.x + 78, y: m.y + 36, width: 54, height: 40, rx: 4, fill: "#1f2937" }, svg);
    el("text", { x: m.x + 88, y: m.y + 60, fill: "#9ca3af", "font-size": "10" }, svg).textContent = "MCU";
    el("text", { x: m.x + 16, y: m.y + m.h - 12, fill: "#d1fae5", "font-size": "11" }, svg).textContent = "MINI DEV";
    const lamps = [
      { n: "PWR", x: m.x + 20, on: S.powerOn && !S.mcuTripped, c: "#22c55e" },
      { n: "TX", x: m.x + 52, on: S.txFlash > 0, c: "#f59e0b" },
      { n: "RX", x: m.x + 84, on: S.rxFlash > 0, c: "#38bdf8" },
      { n: "L", x: m.x + 116, on: S.lOn, c: "#f97316" }
    ];
    lamps.forEach((L) => {
      el("circle", { cx: L.x, cy: m.y + 36, r: 5, fill: L.on ? L.c : "#12382c", stroke: "#052e22" }, svg);
      el("text", { x: L.x - 8, y: m.y + 52, fill: "#bbf7d0", "font-size": "8" }, svg).textContent = L.n;
    });
    MCU_PINS.forEach((pin) => {
      const p = mcuPinPos(pin);
      const id = "mcu:" + pin;
      const hot = hi.has(id);
      el("rect", { x: p.x - 7, y: p.y - 6, width: 14, height: 12, rx: 2, fill: hot ? "#fde68a" : "#d6b25e", stroke: hot ? "#fff" : "#8a6a2f" }, svg);
      el("text", { x: p.x - 12, y: p.y + 3.5, fill: "#ecfdf5", "font-size": "9", "text-anchor": "end" }, svg).textContent = (PWM_PINS.includes(pin) ? "~" : "") + pin;
    });
  }

  function drawBreadboard(hi) {
    const b = geom.bb;
    el("rect", { x: b.x, y: b.y, width: b.w, height: b.h, rx: 12, fill: "#e7dcc3", stroke: "#b9a888", "stroke-width": 2 }, svg);
    el("rect", { x: b.x + 10, y: b.y + 12, width: b.w - 20, height: 42, rx: 4, fill: "#efe6d2" }, svg);
    el("rect", { x: b.x + 10, y: b.y + b.h - 54, width: b.w - 20, height: 42, rx: 4, fill: "#efe6d2" }, svg);
    el("line", { x1: b.x + 18, y1: b.y + 24, x2: b.x + b.w - 18, y2: b.y + 24, stroke: "#dc2626", "stroke-width": 2 }, svg);
    el("line", { x1: b.x + 18, y1: b.y + 42, x2: b.x + b.w - 18, y2: b.y + 42, stroke: "#2563eb", "stroke-width": 2 }, svg);
    el("line", { x1: b.x + 18, y1: b.y + b.h - 42, x2: b.x + b.w - 18, y2: b.y + b.h - 42, stroke: "#dc2626", "stroke-width": 2 }, svg);
    el("line", { x1: b.x + 18, y1: b.y + b.h - 24, x2: b.x + b.w - 18, y2: b.y + b.h - 24, stroke: "#2563eb", "stroke-width": 2 }, svg);
    el("text", { x: b.x + 16, y: b.y + 28, fill: "#dc2626", "font-size": "10" }, svg).textContent = "+";
    el("text", { x: b.x + 16, y: b.y + 46, fill: "#2563eb", "font-size": "10" }, svg).textContent = "−";
    el("text", { x: b.x + b.w - 52, y: b.y + 18, fill: "#7c6a4d", "font-size": "10" }, svg).textContent = "±5V 轨";
    el("rect", { x: b.x + 28, y: b.y + 196, width: b.w - 56, height: 12, fill: "#d3c4a6" }, svg);
    for (let c = 1; c <= COLS; c++) {
      const hp = holePos(c, "A");
      if (c === 1 || c % 5 === 0) el("text", { x: hp.x, y: b.y + 70, fill: "#7c6a4d", "font-size": "9", "text-anchor": "middle" }, svg).textContent = String(c);
      [["top", "+"], ["top", "-"], ["bot", "+"], ["bot", "-"]].forEach(([side, pol]) => {
        const p = railPos(side, pol, c);
        const id = railId(side, pol, c);
        el("rect", { x: p.x - 4, y: p.y - 4, width: 8, height: 8, rx: 1, fill: hi.has(id) ? "#f59e0b" : "#3a3328" }, svg);
      });
      ROWS.forEach((r) => {
        const p = holePos(c, r);
        const id = holeId(c, r);
        el("rect", { x: p.x - 4.2, y: p.y - 4.2, width: 8.4, height: 8.4, rx: 1.2, fill: hi.has(id) ? "#f59e0b" : "#2f2a22" }, svg);
      });
    }
    ROWS.forEach((r) => {
      const p = holePos(1, r);
      el("text", { x: b.x + 18, y: p.y + 3, fill: "#7c6a4d", "font-size": "9" }, svg).textContent = r;
      el("text", { x: b.x + b.w - 22, y: p.y + 3, fill: "#7c6a4d", "font-size": "9" }, svg).textContent = r;
    });
  }

  function bezier(a, b) {
    const dx = Math.max(36, Math.abs(b.x - a.x) * 0.45);
    return "M" + a.x + " " + a.y + " C " + (a.x + dx) + " " + a.y + ", " + (b.x - dx) + " " + b.y + ", " + b.x + " " + b.y;
  }
  function drawWires() {
    S.wires.forEach((w) => {
      const path = el("path", { d: bezier(nodePos(w.a), nodePos(w.b)), fill: "none", stroke: w.color, "stroke-width": 3.1, "stroke-linecap": "round" }, svg);
      path.setAttribute("data-wire", w.id);
      path.style.cursor = "pointer";
    });
    if (S.pending && S.mouse) el("path", { d: bezier(nodePos(S.pending), S.mouse), fill: "none", stroke: S.wireColor, "stroke-width": 2.3, "stroke-dasharray": "6 4" }, svg);
  }

  function ledFill(color) {
    return { red: "#ef4444", yellow: "#eab308", green: "#22c55e", blue: "#3b82f6" }[color] || "#ef4444";
  }
  function bands(ohms) {
    return ({ 220: ["#ef4444", "#ef4444", "#92400e", "#eab308"], 330: ["#f97316", "#f97316", "#92400e", "#eab308"], 1000: ["#92400e", "#111827", "#ef4444", "#eab308"], 10000: ["#92400e", "#111827", "#f97316", "#eab308"] })[ohms] || ["#ef4444", "#ef4444", "#92400e", "#eab308"];
  }
  function compAnchor(c) {
    const pins = c.pins || c.snap || {};
    const first = Object.values(pins)[0];
    return first ? nodePos(first) : { x: c.x || 400, y: c.y || 200 };
  }

  function drawComp(c) {
    const g = el("g", { "data-comp": c.id }, svg);
    const info = (S.lastSolve && S.lastSolve.components[c.id]) || {};
    const a = compAnchor(c);
    if (c.type === "led") {
      const pA = nodePos((c.pins || c.snap).A), pC = nodePos((c.pins || c.snap).C);
      const blown = c.props.blown;
      const col = ledFill(c.props.color);
      el("line", { x1: pA.x, y1: pA.y, x2: pA.x, y2: pA.y - 22, stroke: "#e5e7eb", "stroke-width": 2.2 }, g);
      el("line", { x1: pC.x, y1: pC.y, x2: pC.x, y2: pC.y - 14, stroke: "#94a3b8", "stroke-width": 2.2 }, g);
      const cx = (pA.x + pC.x) / 2, cy = pA.y - 34;
      if (!blown && (c.brightness || 0) > 0.05) {
        el("circle", { cx, cy, r: 22, fill: col, opacity: 0.28 * c.brightness }, g);
        el("circle", { cx, cy, r: 16, fill: col, opacity: 0.18 * c.brightness }, g);
      }
      el("ellipse", { cx, cy: cy + 8, rx: 12, ry: 5, fill: blown ? "#1f2937" : "#0f172a", opacity: 0.55 }, g);
      el("path", { d: "M " + (cx - 12) + " " + (cy + 8) + " Q " + cx + " " + (cy - 16) + " " + (cx + 12) + " " + (cy + 8) + " Z", fill: blown ? "#111827" : col, opacity: blown ? 1 : 0.5 + 0.5 * (c.brightness || 0), stroke: "#0f172a" }, g);
      el("circle", { cx: cx - 3, cy: cy - 2, r: 3, fill: "#fff", opacity: blown ? 0 : 0.25 + 0.4 * (c.brightness || 0) }, g);
      el("text", { x: pA.x - 5, y: pA.y - 24, fill: "#fecaca", "font-size": "8" }, g).textContent = "+";
      el("text", { x: pC.x - 3, y: pC.y - 16, fill: "#94a3b8", "font-size": "8" }, g).textContent = "−";
      if (blown) {
        el("text", { x: cx + 12, y: cy - 8, fill: "#fbbf24", "font-size": "12" }, g).textContent = "⚠";
      }
      const rev = S.faults.find((f) => f.type === "reverse" && f.componentId === c.id);
      if (rev) {
        el("rect", { x: cx - 28, y: cy - 36, width: 56, height: 14, rx: 4, fill: "#7f1d1d" }, g);
        el("text", { x: cx, y: cy - 26, fill: "#fecaca", "font-size": "9", "text-anchor": "middle" }, g).textContent = "极性反接";
      }
    } else if (c.type === "resistor") {
      const p1 = nodePos((c.pins || c.snap)[1]), p2 = nodePos((c.pins || c.snap)[2]);
      el("line", { x1: p1.x, y1: p1.y, x2: p2.x, y2: p2.y, stroke: "#cbd5e1", "stroke-width": 2.2 }, g);
      const mx = (p1.x + p2.x) / 2, my = (p1.y + p2.y) / 2 - 12;
      el("rect", { x: mx - 20, y: my - 8, width: 40, height: 16, rx: 3, fill: "#e7d3a1", stroke: "#a16207" }, g);
      bands(c.props.ohms).forEach((col, i) => el("rect", { x: mx - 14 + i * 7, y: my - 8, width: 4, height: 16, fill: col }, g));
      el("text", { x: mx, y: my - 11, fill: "#fde68a", "font-size": "9", "text-anchor": "middle" }, g).textContent = (c.props.ohms >= 1000 ? c.props.ohms / 1000 + "k" : c.props.ohms) + "Ω";
    } else if (c.type === "button") {
      const p = nodePos((c.pins || c.snap)["1A"]);
      el("rect", { x: p.x - 8, y: p.y - 38, width: 36, height: 28, rx: 5, fill: c.pressed ? "#f59e0b" : "#334155", stroke: "#94a3b8" }, g);
      el("circle", { cx: p.x + 10, cy: p.y - 24, r: 8, fill: c.pressed ? "#fef3c7" : "#64748b" }, g);
      el("text", { x: p.x + 10, y: p.y - 42, fill: "#e2e8f0", "font-size": "9", "text-anchor": "middle" }, g).textContent = "PED";
    } else if (c.type === "pot") {
      const p = nodePos((c.pins || c.snap).WIPER);
      const w = (S.extras.potWiper && S.extras.potWiper[c.id] != null) ? S.extras.potWiper[c.id] : (c.props.wiper || 0.5);
      el("circle", { cx: p.x, cy: p.y - 26, r: 16, fill: "#1e293b", stroke: "#94a3b8" }, g);
      const ang = -140 + w * 280;
      const rad = ang * Math.PI / 180;
      el("line", { x1: p.x, y1: p.y - 26, x2: p.x + Math.cos(rad) * 12, y2: p.y - 26 + Math.sin(rad) * 12, stroke: "#f8fafc", "stroke-width": 2 }, g);
      el("text", { x: p.x, y: p.y - 46, fill: "#cbd5e1", "font-size": "8", "text-anchor": "middle" }, g).textContent = "POT";
    } else if (c.type === "sevenseg") {
      const p = nodePos((c.pins || c.snap).A);
      const segs = info.segments || {};
      el("rect", { x: p.x - 10, y: p.y - 92, width: 74, height: 84, rx: 5, fill: "#111827", stroke: "#475569" }, g);
      const on = "#ef4444", off = "#3f1d1d";
      const X = p.x + 12, Y = p.y - 84;
      const bar = (x, y, w, h, k) => el("rect", { x, y, width: w, height: h, rx: 1, fill: segs[k] ? on : off }, g);
      bar(X + 8, Y, 28, 5, "A"); bar(X + 36, Y + 5, 5, 24, "B"); bar(X + 36, Y + 34, 5, 24, "C");
      bar(X + 8, Y + 58, 28, 5, "D"); bar(X + 3, Y + 34, 5, 24, "E"); bar(X + 3, Y + 5, 5, 24, "F");
      bar(X + 8, Y + 29, 28, 5, "G");
      el("circle", { cx: X + 46, cy: Y + 60, r: 2.6, fill: segs.DP ? on : off }, g);
    } else if (c.type === "buzzer") {
      const p = nodePos((c.pins || c.snap)[1]);
      el("circle", { cx: p.x + 16, cy: p.y - 22, r: 14, fill: info.on ? "#fbbf24" : "#334155", stroke: "#94a3b8" }, g);
      el("circle", { cx: p.x + 16, cy: p.y - 22, r: 5, fill: "#0f172a" }, g);
    } else if (c.type === "servo") {
      const p = nodePos((c.pins || c.snap).VCC);
      const ang = ((info.angle != null ? info.angle : c.props.angle) || 90) - 90;
      el("rect", { x: p.x - 12, y: p.y - 40, width: 42, height: 26, rx: 3, fill: "#1d4ed8", stroke: "#93c5fd" }, g);
      const horn = el("g", { transform: "rotate(" + ang + " " + (p.x + 9) + " " + (p.y - 27) + ")" }, g);
      el("rect", { x: p.x + 7, y: p.y - 54, width: 5, height: 28, rx: 1, fill: "#e2e8f0" }, horn);
      el("circle", { cx: p.x + 9, cy: p.y - 27, r: 4, fill: "#f8fafc" }, g);
    } else if (c.type === "temp") {
      const p = nodePos((c.pins || c.snap).VCC);
      el("rect", { x: p.x - 8, y: p.y - 40, width: 28, height: 28, rx: 4, fill: "#0f766e", stroke: "#5eead4" }, g);
      el("text", { x: p.x + 6, y: p.y - 22, fill: "#ecfdf5", "font-size": "8", "text-anchor": "middle" }, g).textContent = Math.round(S.extras.temperatureC) + "°";
    } else if (c.type === "ultrasonic") {
      const p = nodePos((c.pins || c.snap).TRIG);
      el("rect", { x: p.x - 8, y: p.y - 42, width: 52, height: 28, rx: 4, fill: "#1e3a8a", stroke: "#93c5fd" }, g);
      el("circle", { cx: p.x + 8, cy: p.y - 28, r: 8, fill: "#0f172a", stroke: "#cbd5e1" }, g);
      el("circle", { cx: p.x + 28, cy: p.y - 28, r: 8, fill: "#0f172a", stroke: "#cbd5e1" }, g);
    } else if (c.type === "fan") {
      const p = nodePos((c.pins || c.snap).VCC);
      const rpm = info.rpm || 0;
      el("circle", { cx: p.x + 8, cy: p.y - 28, r: 18, fill: "#0f172a", stroke: "#67e8f9" }, g);
      for (let i = 0; i < 3; i++) {
        const ang = (S.fanAngle + i * 120) * Math.PI / 180;
        el("ellipse", { cx: p.x + 8 + Math.cos(ang) * 8, cy: p.y - 28 + Math.sin(ang) * 8, rx: 8, ry: 3, fill: rpm > 40 ? "#67e8f9" : "#334155", transform: "rotate(" + (S.fanAngle + i * 120) + " " + (p.x + 8) + " " + (p.y - 28) + ")" }, g);
      }
    }
    void a;
  }

  function drawSmoke() {
    S.smoke.forEach((p) => {
      el("circle", { cx: p.x, cy: p.y, r: p.r, fill: "#9ca3af", opacity: Math.max(0, p.life * 0.45) }, svg);
    });
  }
  function drawBaffle() {
    const x = 860 + (1 - Math.min(1, S.extras.baffleCm / 80)) * 0;
    const bx = 820 + (S.extras.baffleCm / 80) * 160;
    el("rect", { x: bx, y: 70, width: 14, height: 90, rx: 3, fill: "#f59e0b", stroke: "#fde68a", "data-baffle": "1" }, svg);
    el("text", { x: bx - 8, y: 62, fill: "#fde68a", "font-size": "10" }, svg).textContent = Math.round(S.extras.baffleCm) + " cm";
    void x;
  }

  function svgPoint(evt) {
    const pt = svg.createSVGPoint();
    pt.x = evt.clientX; pt.y = evt.clientY;
    const ctm = svg.getScreenCTM();
    if (!ctm) return { x: 0, y: 0 };
    return pt.matrixTransform(ctm.inverse());
  }
  function hitNode(p) {
    let best = null, bd = 11;
    const consider = (id, pos) => { const d = Math.hypot(p.x - pos.x, p.y - pos.y); if (d < bd) { bd = d; best = id; } };
    for (let c = 1; c <= COLS; c++) {
      ROWS.forEach((r) => consider(holeId(c, r), holePos(c, r)));
      ["top", "bot"].forEach((side) => ["+", "-"].forEach((pol) => consider(railId(side, pol, c), railPos(side, pol, c))));
    }
    MCU_PINS.forEach((pin) => consider("mcu:" + pin, mcuPinPos(pin)));
    S.components.forEach((c) => {
      const pins = c.pins || c.snap || {};
      Object.keys(pins).forEach((k) => consider(pins[k], nodePos(pins[k])));
    });
    return best;
  }
  function hitComp(p) {
    for (let i = S.components.length - 1; i >= 0; i--) {
      const c = S.components[i];
      const a = compAnchor(c);
      if (Math.hypot(p.x - a.x, p.y - (a.y - 20)) < 28) return c;
    }
    return null;
  }

  function updateProbe(evt, node) {
    if (!node) { probeEl.style.display = "none"; return; }
    const group = groupOf(node);
    const v = S.lastSolve && S.lastSolve.nodeVoltage ? S.lastSolve.nodeVoltage[node] : null;
    const i = S.lastSolve && S.lastSolve.nodeCurrent ? S.lastSolve.nodeCurrent[node] : 0;
    const pwm = S.lastSolve && S.lastSolve.nodePwm ? S.lastSolve.nodePwm[node] : 0;
    probeEl.style.display = "block";
    const rect = document.getElementById("bench").getBoundingClientRect();
    probeEl.style.left = (evt.clientX - rect.left + 14) + "px";
    probeEl.style.top = (evt.clientY - rect.top + 14) + "px";
    const vs = v == null ? "浮空" : (Number(v).toFixed(2) + " V");
    const pwmEq = pwm ? (pwm * 5).toFixed(2) + " V / " + Math.round(pwm * 255) : "—";
    probeEl.innerHTML = "<b>" + node + "</b><br>等电位 " + group.length + " 点<br>V: " + vs + "<br>I: " + ((i || 0) * 1000).toFixed(1) + " mA<br>PWM: " + pwmEq;
  }

  svg.addEventListener("mousemove", (evt) => {
    const p = svgPoint(evt);
    S.mouse = p;
    if (S.drag && S.drag.kind === "baffle") {
      S.extras.baffleCm = Math.max(4, Math.min(80, ((p.x - 820) / 160) * 80));
      solveNow(); render(); return;
    }
    if (S.drag && S.drag.kind === "pot") {
      const c = S.components.find((x) => x.id === S.drag.id);
      if (c) {
        const w = Math.max(0, Math.min(1, (p.x - compAnchor(c).x + 20) / 40));
        c.props.wiper = w; S.extras.potWiper[c.id] = w; solveNow();
      }
      render(); return;
    }
    if (S.drag && S.drag.kind === "temp") {
      S.extras.temperatureC = Math.max(15, Math.min(65, 15 + (1 - (p.y - 40) / 180) * 50));
      solveNow(); render(); return;
    }
    const node = hitNode(p);
    S.hover = node;
    render();
    updateProbe(evt, node);
  });
  svg.addEventListener("mouseleave", () => { S.hover = null; probeEl.style.display = "none"; render(); });
  svg.addEventListener("mousedown", (evt) => {
    const p = svgPoint(evt);
    if (p.x > 800 && p.x < 1000 && p.y > 60 && p.y < 170 && S.components.some((c) => c.type === "ultrasonic")) {
      S.drag = { kind: "baffle" }; return;
    }
    const c = hitComp(p);
    if (c && c.type === "button") { c.pressed = true; solveNow(); render(); return; }
    if (c && c.type === "pot") { S.drag = { kind: "pot", id: c.id }; return; }
    if (c && c.type === "temp") { S.drag = { kind: "temp", id: c.id }; return; }
  });
  window.addEventListener("mouseup", () => {
    let changed = false;
    S.components.forEach((c) => { if (c.pressed) { c.pressed = false; changed = true; } });
    S.drag = null;
    if (changed) { solveNow(); render(); }
  });
  svg.addEventListener("click", (evt) => {
    if (S.drag) return;
    const node = hitNode(svgPoint(evt));
    if (!node) { S.pending = null; render(); return; }
    if (!S.pending) S.pending = node;
    else if (S.pending !== node) {
      snapshot();
      S.wires.push({ id: "w" + S.nextId++, a: S.pending, b: node, color: S.wireColor });
      S.pending = null;
      solveNow();
    }
    render();
  });
  svg.addEventListener("dblclick", (evt) => {
    const t = evt.target;
    const wid = t && t.getAttribute && t.getAttribute("data-wire");
    if (wid) { snapshot(); S.wires = S.wires.filter((w) => w.id !== wid); solveNow(); render(); }
  });

  function ensureAudio() {
    if (S.audio) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    S.audio = new Ctx();
    S.gain = S.audio.createGain();
    S.gain.gain.value = 0;
    S.osc = S.audio.createOscillator();
    S.osc.type = "square";
    S.osc.frequency.value = 880;
    S.osc.connect(S.gain); S.gain.connect(S.audio.destination);
    S.osc.start();
  }
  function updateAudio() {
    const bz = S.components.find((c) => c.type === "buzzer");
    const info = bz && S.lastSolve && S.lastSolve.components[bz.id];
    const on = !!(info && info.on && S.powerOn && !S.mcuTripped);
    if (on) ensureAudio();
    if (S.gain) S.gain.gain.value = on ? 0.04 : 0;
    if (S.osc && info && info.toneHz) S.osc.frequency.value = info.toneHz;
    else if (S.osc && S.extras.toneHz) S.osc.frequency.value = S.extras.toneHz;
  }

  let vm = null;
  function host() {
    return {
      pinMode(pin, mode) {
        const name = pinName(pin);
        const st = S.mcu.pins[name];
        if (!st) return;
        st.mode = mode === 1 || mode === "OUTPUT" ? "OUTPUT" : mode === 2 || mode === "INPUT_PULLUP" ? "INPUT_PULLUP" : "INPUT";
      },
      digitalWrite(pin, val) {
        const name = pinName(pin);
        const st = S.mcu.pins[name];
        if (!st) return;
        st.mode = "OUTPUT"; st.value = val ? 1 : 0; st.pwm = val ? 255 : 0;
        if (name === "D13") S.lOn = !!val;
      },
      digitalRead(pin) {
        const name = pinName(pin);
        solveNow();
        return readDigital(S.lastSolve, name);
      },
      analogWrite(pin, val) {
        const name = pinName(pin);
        const st = S.mcu.pins[name];
        if (!st) return;
        st.mode = "PWM"; st.pwm = Math.max(0, Math.min(255, val | 0)); st.value = st.pwm > 127 ? 1 : 0;
      },
      analogRead(pin) {
        let name = pinName(pin);
        if ((pin | 0) >= 0 && (pin | 0) <= 3) name = "A" + (pin | 0);
        solveNow();
        return readAnalog(S.lastSolve, name);
      },
      tone(pin, freq) { S.extras.toneHz = freq || 880; const bz = S.components.find((c) => c.type === "buzzer"); if (bz) bz.props.toneHz = S.extras.toneHz; },
      noTone() { S.extras.toneHz = 0; const bz = S.components.find((c) => c.type === "buzzer"); if (bz) bz.props.toneHz = 0; },
      pulseIn(pin) {
        const us = S.components.find((c) => c.type === "ultrasonic");
        if (!us) return 0;
        solveNow();
        const info = S.lastSolve.components[us.id];
        if (!info || !info.powered) return 0;
        return Math.round((info.distanceCm || S.extras.baffleCm) * 58);
      },
      serialBegin() {},
      serialWrite(text) {
        S.txFlash = 6;
        S.serialRaw += text;
        const parts = S.serialRaw.split("\n");
        S.serialRaw = parts.pop();
        parts.forEach((line) => {
          const ts = new Date().toISOString().slice(11, 23);
          S.serialLines.push("[" + ts + "] " + line);
          ingestPlot(line);
        });
        if (S.serialLines.length > 400) S.serialLines.splice(0, S.serialLines.length - 400);
        serialOut.textContent = S.serialLines.join("\n");
        if (document.getElementById("autoScroll").checked) serialOut.scrollTop = serialOut.scrollHeight;
      },
      serialAvailable() { return S.rx.length; },
      serialReadByte() { S.rxFlash = 6; return S.rx.length ? S.rx.shift() : -1; },
      onServoAttach() {},
      onServoWrite(name, angle) {
        const sv = S.components.find((c) => c.type === "servo");
        if (sv) { sv.props.angle = angle; S.extras.servoAngle[sv.id] = angle; }
      },
      onError(err) {
        S.error = err;
        highlightError(err.line);
        statusText.textContent = "脚本错误 L" + err.line + "：" + err.message;
        statusText.className = "fault";
      }
    };
  }

  function ingestPlot(line) {
    const kv = [...line.matchAll(/([A-Za-z_][\w]*):(-?\d+(?:\.\d+)?)/g)];
    const add = (k, v) => {
      if (!S.plot[k]) { S.plot[k] = []; S.plotOrder.push(k); }
      S.plot[k].push(v);
      if (S.plot[k].length > 180) S.plot[k].shift();
    };
    if (kv.length) kv.forEach((m) => add(m[1], parseFloat(m[2])));
    else {
      const nums = line.split(/[, \t]+/).map(Number).filter((n) => Number.isFinite(n));
      nums.forEach((n, i) => add("ch" + i, n));
    }
    const ang = line.match(/angle:(-?\d+(?:\.\d+)?)/);
    const dist = line.match(/dist_cm:(-?\d+(?:\.\d+)?)/);
    if (ang && dist) {
      S.radar.push({ a: parseFloat(ang[1]), d: parseFloat(dist[1]) });
      if (S.radar.length > 80) S.radar.shift();
    }
  }

  function drawPlot() {
    const cv = document.getElementById("plotCanvas");
    const ctx = cv.getContext("2d");
    const w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight);
    if (cv.width !== w) cv.width = w;
    if (cv.height !== h) cv.height = h;
    ctx.fillStyle = "#0a1016"; ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = "#1f2a38"; ctx.beginPath();
    for (let i = 0; i < 4; i++) { const y = (h / 4) * i; ctx.moveTo(0, y); ctx.lineTo(w, y); }
    ctx.stroke();
    const colors = ["#38bdf8", "#34d399", "#fbbf24", "#f87171", "#a78bfa", "#fb7185"];
    S.plotOrder.forEach((k, idx) => {
      const arr = S.plot[k];
      let ymin = Infinity, ymax = -Infinity;
      arr.forEach((v) => { ymin = Math.min(ymin, v); ymax = Math.max(ymax, v); });
      if (!Number.isFinite(ymin)) { ymin = 0; ymax = 1; }
      if (ymax - ymin < 1e-6) { ymax = ymin + 1; }
      ctx.strokeStyle = colors[idx % colors.length];
      ctx.beginPath();
      arr.forEach((v, i) => {
        const x = (i / Math.max(1, arr.length - 1)) * (w - 8) + 4;
        const y = h - 6 - ((v - ymin) / (ymax - ymin)) * (h - 12);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      });
      ctx.stroke();
    });
    document.getElementById("plotLegend").textContent = S.plotOrder.join(" · ");
  }
  function drawRadar() {
    const cv = document.getElementById("radarCanvas");
    const ctx = cv.getContext("2d");
    const w = Math.max(1, cv.clientWidth), h = Math.max(1, cv.clientHeight);
    if (cv.width !== w) cv.width = w;
    if (cv.height !== h) cv.height = h;
    ctx.fillStyle = "#071016"; ctx.fillRect(0, 0, w, h);
    const cx = w / 2, cy = h - 10, R = Math.max(24, Math.min(w * 0.46, h - 22));
    ctx.strokeStyle = "#164e63";
    for (let i = 1; i <= 3; i++) { ctx.beginPath(); ctx.arc(cx, cy, R * i / 3, Math.PI, 0); ctx.stroke(); }
    ctx.strokeStyle = "#22d3ee";
    S.radar.forEach((p) => {
      const rad = (180 - p.a) * Math.PI / 180;
      const rr = Math.min(R, (p.d / 80) * R);
      ctx.fillStyle = p.d < 22 ? "#f87171" : "#22d3ee";
      ctx.beginPath(); ctx.arc(cx + Math.cos(rad) * rr, cy - Math.sin(rad) * rr, 2.4, 0, Math.PI * 2); ctx.fill();
    });
  }

  function highlightError(line) {
    fillGutter(line);
  }
  function fillGutter(errLine) {
    const lines = codeEl.value.split("\n").length;
    let html = "";
    for (let i = 1; i <= lines; i++) html += "<div class='" + (i === errLine ? "err" : "") + "'>" + i + "</div>";
    document.getElementById("gutter").innerHTML = html;
  }
  function setCode(src) { codeEl.value = src; S.code = src; fillGutter(); }
  function compileOnly() { return compileArduino(codeEl.value); }
  function flashAndRun() {
    const compiled = compileArduino(codeEl.value);
    if (!compiled.ok) {
      S.error = compiled.errors[0];
      highlightError(S.error.line);
      statusText.textContent = "编译失败 L" + S.error.line + "：" + S.error.message;
      statusText.className = "fault";
      S.running = false;
      return compiled;
    }
    S.mcu = defaultMcu();
    S.error = null;
    vm = new ArduinoVM(compiled, host());
    vm.setSpeed(+document.getElementById("speed").value);
    vm.start();
    S.simMillis = 0;
    S.running = true; S.paused = false;
    statusText.className = "";
    statusText.textContent = "已烧录并运行 · " + (PRESETS[S.preset] ? PRESETS[S.preset].name : "");
    return compiled;
  }

  function loadPreset(id) {
    const p = materializePreset(id);
    S.preset = p.id;
    S.components = p.components;
    S.wires = p.wires;
    S.extras = Object.assign({ temperatureC: 25, baffleCm: 40, potWiper: {}, toneHz: 0, servoAngle: {} }, p.extras);
    S.powerOn = true; S.mcuTripped = false; S.smoke = []; S.blowAt = {};
    S.serialLines = []; S.serialRaw = ""; S.rx = []; S.plot = {}; S.plotOrder = []; S.radar = [];
    serialOut.textContent = "";
    setCode(p.code);
    document.getElementById("presetSel").value = p.id;
    document.getElementById("btnPower").textContent = "电源：开";
    solveNow();
    flashAndRun();
    render();
  }

  function loadFaultDemo(kind) {
    if (vm) { vm.pause(); S.paused = true; S.running = false; }
    S.preset = "fault";
    S.components = []; S.wires = []; S.mcu = defaultMcu(); S.mcuTripped = false; S.powerOn = true;
    S.smoke = []; S.blowAt = {};
    if (kind === "overcurrent") {
      S.mcu.pins.D13 = { mode: "OUTPUT", value: 1, pwm: 255 };
      S.components = [{ id: "badLed", type: "led", pins: { A: "bb:6:C", C: "bb:8:C" }, snap: { A: "bb:6:C", C: "bb:8:C" }, props: { color: "red", blown: false }, brightness: 0 }];
      S.wires = [
        { id: "f1", a: "mcu:D13", b: "bb:6:A", color: "#ef4444" },
        { id: "f2", a: "bb:8:A", b: "mcu:GND", color: "#111827" }
      ];
    } else if (kind === "reverse") {
      S.mcu.pins.D13 = { mode: "OUTPUT", value: 1, pwm: 255 };
      S.components = [
        { id: "r1", type: "resistor", pins: { 1: "bb:8:C", 2: "bb:6:C" }, snap: { 1: "bb:8:C", 2: "bb:6:C" }, props: { ohms: 220 } },
        { id: "revLed", type: "led", pins: { A: "bb:4:C", C: "bb:6:C" }, snap: { A: "bb:4:C", C: "bb:6:C" }, props: { color: "red", blown: false } }
      ];
      S.wires = [
        { id: "f1", a: "mcu:D13", b: "bb:8:A", color: "#ef4444" },
        { id: "f2", a: "bb:4:A", b: "mcu:GND", color: "#111827" }
      ];
    } else if (kind === "short") {
      S.wires = [
        { id: "sh1", a: "mcu:5V", b: "rail:top:+:3", color: "#ef4444" },
        { id: "sh2", a: "mcu:GND", b: "rail:top:+:8", color: "#111827" }
      ];
    }
    S.serialLines = []; S.serialRaw = ""; S.rx = []; S.plot = {}; S.plotOrder = []; S.radar = [];
    serialOut.textContent = "";
    document.getElementById("presetSel").selectedIndex = -1;
    solveNow(); render();
  }

  function netsShorted() {
    return buildNetlist(circuitState()).connected("mcu:5V", "mcu:GND");
  }
  function removeShortingWires() {
    let guard = 0;
    while (netsShorted() && guard++ < 48) {
      let cut = false;
      for (let i = S.wires.length - 1; i >= 0; i--) {
        const saved = S.wires;
        S.wires = saved.filter((_, idx) => idx !== i);
        if (!netsShorted()) { cut = true; break; }
        S.wires = saved;
      }
      if (!cut) break;
    }
  }

  function updateStatus() {
    pwrDot.className = "pwr-dot" + (S.mcuTripped ? " trip" : S.powerOn ? " on" : "");
    const oc = S.faults.find((f) => f.type === "overcurrent");
    const sh = S.faults.find((f) => f.type === "short");
    const rv = S.faults.find((f) => f.type === "reverse");
    if (oc) { statusText.textContent = oc.message; statusText.className = "fault"; }
    else if (sh) { statusText.textContent = sh.message; statusText.className = "fault"; }
    else if (rv) { statusText.textContent = "极性反接：请核对 LED 长短脚与电源方向"; statusText.className = "fault"; }
    else if (!S.error) { statusText.className = ""; }
    document.getElementById("simClock").textContent = "t=" + Math.round(S.simMillis) + " ms";
  }

  function placeAt(type, props, col, row) {
    const off = PIN_OFF[type];
    const pins = {};
    Object.keys(off).forEach((k) => {
      const [dx, dy] = off[k];
      const rr = ROWS[Math.min(ROWS.length - 1, ROWS.indexOf(row) + dy)];
      pins[k] = holeId(Math.min(COLS, col + dx), rr);
    });
    const c = { id: "c" + S.nextId++, type, pins, snap: pins, props: Object.assign({ blown: false }, props || {}), brightness: 0, pressed: false };
    S.components.push(c);
    return c.id;
  }

  // UI bindings
  const lib = document.getElementById("lib");
  LIB.forEach((item) => {
    const d = document.createElement("div");
    d.className = "lib-item"; d.draggable = true;
    d.innerHTML = "<div class='nm'>" + item.name + "</div>";
    d.addEventListener("dragstart", (e) => e.dataTransfer.setData("text/plain", JSON.stringify(item)));
    lib.appendChild(d);
  });
  document.getElementById("bench").addEventListener("dragover", (e) => e.preventDefault());
  document.getElementById("bench").addEventListener("drop", (e) => {
    e.preventDefault();
    const item = JSON.parse(e.dataTransfer.getData("text/plain") || "null");
    if (!item) return;
    const p = svgPoint(e);
    let best = { col: 8, row: "C", d: 1e9 };
    for (let c = 1; c <= COLS; c++) ROWS.forEach((r) => {
      const hp = holePos(c, r); const d = Math.hypot(hp.x - p.x, hp.y - p.y);
      if (d < best.d) best = { col: c, row: r, d };
    });
    snapshot();
    placeAt(item.type, item.props, best.col, best.row);
    solveNow(); render();
  });
  document.querySelectorAll(".wire-swatch").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".wire-swatch").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      S.wireColor = btn.getAttribute("data-color");
    });
  });
  document.getElementById("btnPower").addEventListener("click", () => {
    S.powerOn = !S.powerOn;
    if (S.powerOn) S.mcuTripped = false;
    document.getElementById("btnPower").textContent = S.powerOn ? "电源：开" : "电源：关";
    solveNow(); render();
  });
  document.getElementById("btnUndo").addEventListener("click", () => {
    const prev = S.undo.pop(); if (!prev) return;
    const o = JSON.parse(prev); S.wires = o.wires; S.components = o.components; S.extras = o.extras || S.extras;
    solveNow(); render();
  });
  document.getElementById("btnResetWires").addEventListener("click", () => { snapshot(); S.wires = []; solveNow(); render(); });
  document.getElementById("btnRepair").addEventListener("click", () => {
    S.components.forEach((c) => { if (c.props) c.props.blown = false; c.brightness = 0; });
    S.mcuTripped = false; S.smoke = []; S.blowAt = {}; S.faults = [];
    removeShortingWires();
    solveNow(); render();
    if (S.faults.length) statusText.textContent = S.faults[0].message;
    else statusText.textContent = "故障已修复，器件已更换";
  });
  document.getElementById("presetSel").addEventListener("change", (e) => loadPreset(e.target.value));
  document.getElementById("btnRun").addEventListener("click", () => { if (!vm) flashAndRun(); else { vm.resume(); S.paused = false; S.running = true; } });
  document.getElementById("btnPause").addEventListener("click", () => { if (vm) { vm.pause(); S.paused = true; } });
  document.getElementById("btnStep").addEventListener("click", () => { if (!vm) flashAndRun(); if (vm) { vm.step(); S.simMillis = vm.getState().simMillis; solveNow(); render(); } });
  document.getElementById("btnFlash").addEventListener("click", () => flashAndRun());
  document.getElementById("speed").addEventListener("input", (e) => {
    document.getElementById("speedLbl").textContent = Number(e.target.value).toFixed(2) + "x";
    if (vm) vm.setSpeed(+e.target.value);
  });
  document.getElementById("btnClearSerial").addEventListener("click", () => { S.serialLines = []; serialOut.textContent = ""; });
  function sendSerial() {
    const t = document.getElementById("serialCmd").value;
    if (!t) return;
    for (let i = 0; i < t.length; i++) S.rx.push(t.charCodeAt(i));
    S.rx.push(10);
    S.rxFlash = 6;
    document.getElementById("serialCmd").value = "";
  }
  document.getElementById("btnSerialSend").addEventListener("click", sendSerial);
  document.getElementById("serialCmd").addEventListener("keydown", (e) => { if (e.key === "Enter") sendSerial(); });
  codeEl.addEventListener("input", () => fillGutter());
  codeEl.addEventListener("scroll", () => { document.getElementById("gutter").scrollTop = codeEl.scrollTop; });

  let last = performance.now();
  function loop(now) {
    const dt = Math.min(50, now - last); last = now;
    if (vm && S.running && !S.paused && S.powerOn && !S.mcuTripped) {
      vm.tick(dt);
      const st = vm.getState();
      S.simMillis = st.simMillis; S.running = st.running; S.paused = st.paused;
      if (st.error) S.error = st.error;
    }
    S.smoke.forEach((p) => { p.y += p.vy; p.life -= 0.02; p.r += 0.04; });
    S.smoke = S.smoke.filter((p) => p.life > 0);
    const fan = S.lastSolve && Object.values(S.lastSolve.components).find((c) => c.type === "fan");
    if (fan) S.fanAngle = (S.fanAngle + (fan.rpm || 0) * dt / 1000 * 0.6) % 360;
    if (S.txFlash > 0) S.txFlash--;
    if (S.rxFlash > 0) S.rxFlash--;
    solveNow();
    updateAudio();
    render();
    requestAnimationFrame(loop);
  }

  function getPublicState() {
    const leds = {};
    let seven = " ";
    let fanRpm = 0, servoAngle = 90, distanceCm = S.extras.baffleCm;
    S.components.forEach((c) => {
      const info = S.lastSolve && S.lastSolve.components[c.id];
      if (c.type === "led") leds[c.id] = !!(info && info.on);
      if (c.type === "sevenseg" && info && info.segments) seven = decodeDigit(info.segments);
      if (c.type === "fan" && info) fanRpm = info.rpm || 0;
      if (c.type === "servo" && info) servoAngle = info.angle;
      if (c.type === "ultrasonic" && info) distanceCm = info.distanceCm;
    });
    return {
      preset: S.preset, powerOn: S.powerOn, running: S.running, paused: S.paused,
      simMillis: S.simMillis, faults: S.faults, leds, sevenSeg: seven,
      shortCircuit: !!(S.lastSolve && S.lastSolve.shortCircuit), mcuTripped: S.mcuTripped,
      error: S.error, fanRpm, servoAngle, distanceCm, temperatureC: S.extras.temperatureC
    };
  }
  function decodeDigit(segs) {
    const bits = ["A", "B", "C", "D", "E", "F", "G"].map((k) => segs[k] ? "1" : "0").join("");
    return ({ "1111110": "0", "0110000": "1", "1101101": "2", "1111001": "3", "0110011": "4", "1011011": "5", "1011111": "6", "1110000": "7", "1111111": "8", "1111011": "9" })[bits] || (bits.includes("1") ? "*" : " ");
  }

  window.__BBMCU__ = {
    ready: true,
    holeCount: COLS * ROWS.length + COLS * 4,
    mcuPins: MCU_PINS.slice(),
    pwmPins: PWM_PINS.slice(),
    hoverHole(col, row) { const id = holeId(col, row); S.hover = id; render(); return { id, nodes: groupOf(id) }; },
    connected(a, b) { return currentUF().connected(a, b); },
    addWire(a, b, color) { snapshot(); S.wires.push({ id: "w" + S.nextId++, a, b, color: color || S.wireColor }); solveNow(); render(); },
    resetLab() { S.wires = []; S.components = []; S.pending = null; solveNow(); render(); },
    placeComponent(type, opt) { opt = opt || {}; snapshot(); const id = placeAt(type, opt, opt.col || 8, opt.row || "C"); solveNow(); render(); return id; },
    componentPins(id) { const c = S.components.find((x) => x.id === id); return c ? (c.pins || c.snap) : {}; },
    undo() { document.getElementById("btnUndo").click(); },
    getState: getPublicState,
    loadPreset, loadFaultDemo, setPower(on) { S.powerOn = !!on; if (on) S.mcuTripped = false; solveNow(); render(); },
    solve: solveNow,
    repairFaults() { document.getElementById("btnRepair").click(); },
    setCode, compileOnly, flashAndRun,
    pause() { document.getElementById("btnPause").click(); },
    serialText() { return S.serialLines.join("\n"); },
    plotChannels() { return S.plot; },
    serialSend(text) { document.getElementById("serialCmd").value = text; sendSerial(); },
    waitSim(ms) { return new Promise((res) => { const t0 = S.simMillis; const iv = setInterval(() => { if (S.simMillis - t0 >= ms || S.error) { clearInterval(iv); res(getPublicState()); } }, 30); setTimeout(() => { clearInterval(iv); res(getPublicState()); }, ms * 4 + 800); }); },
    waitReal(ms) { return new Promise((res) => setTimeout(res, ms)); }
  };
  Object.defineProperty(window.__BBMCU__, "componentCount", { get() { return S.components.length; } });

  fillGutter();
  loadPreset("traffic");
  requestAnimationFrame(loop);
})();
