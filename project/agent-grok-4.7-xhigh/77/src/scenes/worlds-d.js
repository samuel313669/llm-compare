import { bikeSide, letterShape, pelicanSilhouette } from "../cast.js";
import { el, titleCard } from "../util.js";

export function createWorld19() {
  let layer, bike, pel, letter, enemy, hud, title, brick;
  return {
    id: "w19",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#5c94fc" }));
      layer.appendChild(el("rect", { x: 0, y: 860, width: 1920, height: 220, fill: "#c84c0c" }));
      for (let i = 0; i < 16; i += 1) layer.appendChild(el("rect", { x: i * 120, y: 860, width: 120, height: 40, fill: "#e09050", stroke: "#000" }));
      brick = el("rect", { x: 980, y: 560, width: 64, height: 64, fill: "#c84c0c", stroke: "#000", "stroke-width": 4 });
      layer.appendChild(brick);
      layer.appendChild(el("rect", { x: 700, y: 860, width: 140, height: 220, fill: "#5c94fc" }));
      enemy = el("g");
      enemy.appendChild(el("rect", { x: -24, y: -24, width: 48, height: 48, fill: "#8b4513" }));
      enemy.appendChild(el("rect", { x: -12, y: -12, width: 8, height: 8, fill: "#fff" }));
      enemy.appendChild(el("rect", { x: 6, y: -12, width: 8, height: 8, fill: "#fff" }));
      bike = el("g");
      bike.appendChild(el("rect", { x: -20, y: -20, width: 40, height: 40, fill: "#000" }));
      bike.appendChild(el("rect", { x: 50, y: -20, width: 40, height: 40, fill: "#000" }));
      bike.appendChild(el("rect", { x: 10, y: -50, width: 50, height: 12, fill: "#000" }));
      pel = el("g");
      pel.appendChild(el("rect", { x: 0, y: -90, width: 48, height: 36, fill: "#fff" }));
      pel.appendChild(el("rect", { x: 40, y: -100, width: 36, height: 16, fill: "#f0c36a" }));
      pel.appendChild(el("rect", { x: 8, y: -80, width: 8, height: 8, fill: "#000" }));
      letter = el("rect", { x: -12, y: -10, width: 24, height: 18, fill: "#fff", stroke: "#000" });
      hud = el("text", { x: 40, y: 60, fill: "#fff", "font-size": 32, "font-family": "Consolas", text: "SCORE 000000   LIVES x3" });
      title = titleCard("像素艺术", "Pixel Art", { zhFill: "#fff", enFill: "#ffe66d", panelFill: "rgba(0,0,0,0.35)", zhFont: "Consolas, Microsoft YaHei" });
      layer.appendChild(enemy);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(hud);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const frame = Math.floor(t * 8);
      const x = 200 + t * 180;
      const jump = t > 2.2 && t < 3.0 ? -80 : t > 3.4 && t < 4.1 ? -120 : 0;
      bike.setAttribute("transform", `translate(${x} ${820 + jump}) scale(1.8)`);
      pel.setAttribute("transform", `translate(${x} ${820 + jump}) scale(1.8)`);
      enemy.setAttribute("transform", `translate(${t < 3.2 ? 900 - t * 40 : 900} ${t > 3.2 ? 900 : 820})`);
      letter.setAttribute("transform", t < 2.4 ? `translate(${860} 800)` : t < 3.8 ? `translate(${980} ${500 - Math.abs(Math.sin(t * 8)) * 40})` : `translate(${x + 40} ${740 + jump})`);
      hud.textContent = t > 4.2 ? "SCORE 002200   LIVES x4   1UP" : `SCORE ${String(Math.floor(t * 300)).padStart(6, "0")}   LIVES x3`;
      brick.setAttribute("y", t > 3.5 && t < 3.8 ? 540 : 560);
      void frame;
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld20() {
  let layer, bike, pel, letter, drone, holo, title, rain, status;
  return {
    id: "w20",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#070714" }));
      for (let i = 0; i < 10; i += 1) layer.appendChild(el("rect", { x: 40 + i * 190, y: 80 + (i % 3) * 40, width: 140, height: 520, fill: "#12122a", stroke: i % 2 ? "#ff2bd6" : "#2de2ff" }));
      layer.appendChild(el("rect", { x: 0, y: 700, width: 1920, height: 380, fill: "#0b1020" }));
      layer.appendChild(el("rect", { x: 0, y: 700, width: 1920, height: 380, fill: "url(#neon)", opacity: 0.12 }));
      rain = el("g");
      for (let i = 0; i < 40; i += 1) rain.appendChild(el("line", { x1: i * 50, y1: 0, x2: i * 50 - 10, y2: 40, stroke: "rgba(180,220,255,0.35)", "stroke-width": 2 }));
      layer.appendChild(rain);
      drone = el("g");
      drone.appendChild(el("rect", { x: -40, y: -16, width: 80, height: 32, rx: 8, fill: "#222", stroke: "#2de2ff" }));
      drone.appendChild(el("circle", { r: 6, fill: "#ff2bd6" }));
      holo = el("g");
      holo.appendChild(el("rect", { x: 1180, y: 160, width: 520, height: 280, fill: "rgba(45,226,255,0.12)", stroke: "#2de2ff" }));
      holo.appendChild(el("text", { x: 1440, y: 310, "text-anchor": "middle", fill: "#2de2ff", "font-size": 36, "font-family": "Microsoft YaHei", text: "PELICAN LIVE" }));
      status = el("text", { x: 80, y: 140, fill: "#ff2bd6", "font-size": 28, "font-family": "Consolas", text: "地址不存在" });
      bike = bikeSide({ stroke: "#2de2ff", sw: 4 });
      pel = el("g", { filter: "url(#glow)" });
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#12122a", stroke: "#ff2bd6", "stroke-width": 3 }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 13, fill: "#12122a", stroke: "#2de2ff", "stroke-width": 3 }));
      pel.appendChild(el("rect", { x: 104, y: -110, width: 28, height: 10, fill: "#2de2ff" }));
      pel.appendChild(el("path", { d: "M128 -100 L170 -90 L130 -86Z", fill: "#ff2bd6" }));
      letter = letterShape({ fill: "#12122a", stroke: "#2de2ff", stampFill: "#ff2bd6" });
      title = titleCard("赛博朋克", "Cyberpunk", { zhFill: "#2de2ff", enFill: "#ff2bd6", panelFill: "rgba(0,0,0,0.45)" });
      layer.appendChild(drone);
      layer.appendChild(holo);
      layer.appendChild(status);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const dive = Math.min(1, t / 1.4);
      layer.setAttribute("transform", `translate(0 ${ (1 - dive) * -80})`);
      const x = 360 + t * 150;
      bike.setAttribute("transform", `translate(${x} 840) scale(1.5)`);
      pel.setAttribute("transform", `translate(${x} 840) scale(1.5)`);
      bike.update(t, t > 2 && t < 3.2 ? 0 : 1);
      drone.setAttribute("transform", `translate(${x + 220} ${t > 2 && t < 3.4 ? 640 : 400}) scale(1.3)`);
      letter.setAttribute("transform", `translate(${x + 190} 700) scale(1.3)`);
      holo.setAttribute("opacity", t > 3.2 ? "1" : "0.15");
      status.textContent = t > 4.0 ? "已授权" : "地址不存在";
      status.setAttribute("fill", t > 4.0 ? "#39ff14" : "#ff2bd6");
      rain.setAttribute("transform", `translate(0 ${(t * 400) % 80})`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld21() {
  let layer, bike, pel, letter, win, trash, bust, title, dialog, cursor;
  return {
    id: "w21",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "url(#vapor-sky)" }));
      for (let i = 0; i < 16; i += 1) {
        const y = 620 + i * 28;
        layer.appendChild(el("line", { x1: 0, y1: y, x2: 1920, y2: y, stroke: "rgba(255,255,255,0.35)" }));
      }
      for (let i = -10; i <= 10; i += 1) layer.appendChild(el("line", { x1: 960, y1: 620, x2: 960 + i * 180, y2: 1080, stroke: "rgba(255,255,255,0.35)" }));
      bust = el("g");
      bust.appendChild(el("ellipse", { cx: 280, cy: 520, rx: 70, ry: 90, fill: "#f4efe4" }));
      bust.appendChild(el("rect", { x: 230, y: 600, width: 100, height: 80, fill: "#efe6d6" }));
      layer.appendChild(bust);
      win = el("g");
      win.appendChild(el("rect", { x: 520, y: 180, width: 880, height: 620, fill: "#c0c0c0", stroke: "#000" }));
      win.appendChild(el("rect", { x: 520, y: 180, width: 880, height: 36, fill: "#000080" }));
      win.appendChild(el("text", { x: 540, y: 206, fill: "#fff", "font-size": 20, "font-family": "Tahoma, sans-serif", text: "PELICAN.EXE" }));
      win.appendChild(el("rect", { x: 540, y: 230, width: 840, height: 550, fill: "#87ceeb" }));
      trash = el("g");
      trash.appendChild(el("rect", { x: 1600, y: 820, width: 80, height: 90, fill: "#d0d0d0", stroke: "#333" }));
      trash.appendChild(el("text", { x: 1640, y: 940, "text-anchor": "middle", fill: "#fff", "font-size": 16, "font-family": "Tahoma", text: "回收站" }));
      dialog = el("g");
      dialog.appendChild(el("rect", { x: 760, y: 420, width: 400, height: 160, fill: "#c0c0c0", stroke: "#000" }));
      dialog.appendChild(el("text", { x: 960, y: 500, "text-anchor": "middle", fill: "#000", "font-size": 24, "font-family": "Microsoft YaHei", text: "邮件已发送" }));
      cursor = el("polygon", { points: "0,0 0,24 8,18 14,30 18,28 12,16 22,16", fill: "#fff", stroke: "#000" });
      bike = bikeSide({ stroke: "#f4efe4", sw: 3 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#f4efe4", stroke: "#c9b48a", "stroke-width": 2 }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 13, fill: "#efe6d6", stroke: "#c9b48a" }));
      pel.appendChild(el("path", { d: "M128 -100 L168 -90 L130 -86Z", fill: "#e8d7b0" }));
      letter = letterShape({ fill: "#fff", stroke: "#000" });
      title = titleCard("蒸汽波", "Vaporwave", { zhFill: "#fff", enFill: "#ffe66d", panelFill: "rgba(80,20,80,0.35)" });
      layer.appendChild(win);
      layer.appendChild(trash);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(cursor);
      layer.appendChild(dialog);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const skip = t > 3.1 && t < 4.2 ? Math.floor(t * 8) % 2 : 0;
      const tt = t - skip * 0.12;
      const x = 700 + tt * 70;
      const y = 620 - tt * 20;
      bike.setAttribute("transform", `translate(${x} ${y}) scale(${1.35 - tt * 0.06})`);
      pel.setAttribute("transform", `translate(${x} ${y}) scale(${1.35 - tt * 0.06})`);
      bike.update(tt, 1);
      letter.setAttribute("transform", t > 2.0 && t < 3.4 ? "translate(1640 860) scale(1.3)" : `translate(${x + 150} ${y - 110}) scale(1.3)`);
      cursor.setAttribute("transform", `translate(${t < 2 ? 900 + t * 80 : 1500} ${t < 2 ? 500 : 700})`);
      dialog.setAttribute("opacity", t > 4.4 ? "1" : "0");
      bust.setAttribute("transform", `rotate(${skip ? 8 : 0} 280 560)`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld22() {
  let layer, bike, pel, letter, err, title, slices, addr;
  return {
    id: "w22",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#050505" }));
      layer.appendChild(el("rect", { x: 80, y: 60, width: 1760, height: 960, fill: "#111", stroke: "#333" }));
      layer.appendChild(el("text", { x: 110, y: 100, fill: "#7dffe0", "font-size": 20, "font-family": "Consolas", text: "PLAYBACK ERROR  /  FRAME DROP" }));
      slices = el("g");
      for (let i = 0; i < 12; i += 1) slices.appendChild(el("rect", { x: 80, y: 140 + i * 70, width: 1760, height: 50, fill: i % 2 ? "#1a1a1a" : "#222" }));
      layer.appendChild(slices);
      bike = bikeSide({ stroke: "#7dffe0", sw: 4 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#ff2bd6", opacity: 0.7 }));
      pel.appendChild(el("ellipse", { cx: 64, cy: -78, rx: 34, ry: 22, fill: "#2de2ff", opacity: 0.7 }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 13, fill: "#fff" }));
      pel.appendChild(el("path", { d: "M128 -100 L170 -90 L130 -86Z", fill: "#ffe66d" }));
      letter = letterShape({ fill: "#222", stroke: "#7dffe0" });
      addr = el("text", { x: 0, y: 0, fill: "#7dffe0", "font-size": 14, "font-family": "Consolas", text: "ADDR" });
      err = el("g");
      err.appendChild(el("rect", { x: 660, y: 400, width: 600, height: 220, fill: "#c0c0c0", stroke: "#000" }));
      err.appendChild(el("rect", { x: 660, y: 400, width: 600, height: 32, fill: "#000080" }));
      err.appendChild(el("text", { x: 960, y: 520, "text-anchor": "middle", fill: "#000", "font-size": 28, "font-family": "Microsoft YaHei", text: "信件无法投递" }));
      title = titleCard("故障艺术", "Glitch Art", { zhFill: "#7dffe0", enFill: "#ff2bd6", panelFill: "rgba(0,0,0,0.5)" });
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(addr);
      layer.appendChild(err);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const drop = Math.floor(t * 10) % 5 === 0 ? 0 : 1;
      const x = 300 + t * 180 + (drop ? 0 : 40);
      const y = 760 + ((Math.floor(t * 12) % 3) - 1) * 8;
      bike.setAttribute("transform", `translate(${x} ${y}) scale(1.5)`);
      pel.setAttribute("transform", `translate(${x + (drop ? 8 : -8)} ${y}) scale(1.5)`);
      bike.update(t, drop);
      letter.setAttribute("transform", `translate(${x + 190} ${y - 140}) scale(1.3)`);
      addr.setAttribute("transform", `translate(${x + 100} ${y - 100})`);
      addr.textContent = t < 2.2 ? "▓░▒█▓░" : t < 3.6 ? "收件人：？？" : "收件人：你";
      err.setAttribute("opacity", t > 2.0 && t < 3.5 ? "1" : "0");
      slices.setAttribute("transform", `translate(${Math.sin(t * 40) * 12} 0)`);
    },
    unmount() { layer?.remove(); },
  };
}
