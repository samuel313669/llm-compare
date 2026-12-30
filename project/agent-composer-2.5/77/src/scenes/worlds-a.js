import { bikeSide, featherMark, letterShape, pelicanSilhouette, personBlob, star } from "../cast.js";
import { clamp, el, pulse, rideKinematics, smooth, titleCard, wheel } from "../util.js";

function sceneShell() {
  const layer = el("g");
  return layer;
}

export function createWorld1() {
  let layer, bike, pel, letter, stamp, crowd, title, words;
  return {
    id: "w1",
    mount(root) {
      layer = sceneShell();
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#f4f0e6" }));
      layer.appendChild(el("polygon", { points: "0,1080 0,420 1920,80 1920,1080", fill: "#111" }));
      layer.appendChild(el("polygon", { points: "0,0 820,0 420,1080 0,1080", fill: "#c1121f" }));
      for (let i = 0; i < 18; i += 1) {
        layer.appendChild(el("polygon", { points: `${200 + i * 90},180 ${230 + i * 90},80 ${260 + i * 90},180`, fill: i % 2 ? "#111" : "#c1121f" }));
      }
      layer.appendChild(star(1500, 220, 70, "#c1121f"));
      layer.appendChild(el("g", { filter: "url(#paper)" }, [el("rect", { width: 1920, height: 1080, fill: "rgba(255,255,255,0.04)" })]));
      crowd = el("g");
      for (let i = 0; i < 9; i += 1) {
        const p = personBlob(280 + i * 70, 860 - i * 28, i % 2 ? "#c1121f" : "#111", 1.3);
        crowd.appendChild(p);
        crowd.appendChild(el("rect", { x: 300 + i * 70, y: 760 - i * 28, width: 54, height: 28, fill: "#fff", stroke: "#111" }));
      }
      layer.appendChild(crowd);
      bike = bikeSide({ stroke: "#111", fill: "#111", sw: 6, spokes: 6, wheelFill: "#111" });
      pel = pelicanSilhouette("#111", "#c1121f");
      letter = letterShape({ fill: "#fff", stroke: "#111", stampFill: "#c1121f" });
      stamp = el("g");
      stamp.appendChild(el("rect", { x: -70, y: -70, width: 140, height: 140, fill: "none", stroke: "#c1121f", "stroke-width": 10, "stroke-dasharray": "10 6" }));
      stamp.appendChild(el("text", { x: 0, y: 12, "text-anchor": "middle", fill: "#c1121f", "font-size": 42, "font-family": "Microsoft YaHei", "font-weight": "800", text: "急件" }));
      words = el("text", { x: 960, y: 200, "text-anchor": "middle", fill: "#111", "font-size": 72, "font-family": "Impact, Microsoft YaHei", text: "" });
      title = titleCard("红黑拼贴风", "Red-Black Collage", { zhFill: "#fff", enFill: "#111", panelFill: "#c1121f", zhFont: "Impact, Microsoft YaHei" });
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(stamp);
      layer.appendChild(words);
      layer.appendChild(title);
      layer.setAttribute("transform", "rotate(-8 960 540)");
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const pose = Math.floor(t * 6) % 4;
      const x = 260 + t * 180;
      const y = 860 - t * 70;
      bike.setAttribute("transform", `translate(${x} ${y}) rotate(${-18 + pose}) scale(1.7)`);
      pel.setAttribute("transform", `translate(${x} ${y}) scale(1.7)`);
      bike.update(t, t > 4.6 ? 0.4 : 1);
      letter.setAttribute("transform", `translate(${x + 200} ${y - 150}) rotate(-12) scale(1.6)`);
      const fly = pulse(t, 2.0, 1.2);
      words.textContent = fly > 0.2 ? "急件·鹈鹕" : "";
      words.setAttribute("opacity", String(fly));
      const slam = pulse(t, 3.2, 0.35);
      stamp.setAttribute("transform", `translate(${x + 120} ${y - 90 - (1 - slam) * 400}) scale(${1.4 - slam * 0.4})`);
      stamp.setAttribute("opacity", t > 3.15 ? "1" : "0");
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld2() {
  let layer, bike, pel, letter, train, ticket, title, stars;
  return {
    id: "w2",
    mount(root) {
      layer = sceneShell();
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#050814" }));
      stars = el("g");
      for (let i = 0; i < 80; i += 1) {
        stars.appendChild(el("circle", { cx: (i * 97) % 1920, cy: (i * 53) % 1080, r: 1 + (i % 3), fill: "#f6e7b2" }));
      }
      layer.appendChild(stars);
      layer.appendChild(el("path", { d: "M0 640 C400 600 800 700 1920 560", fill: "none", stroke: "#d4af37", "stroke-width": 3, filter: "url(#glow)" }));
      layer.appendChild(el("circle", { cx: 1560, cy: 220, r: 70, fill: "#1b2a4a", stroke: "#d4af37" }));
      train = el("g");
      train.appendChild(el("rect", { x: 0, y: 430, width: 760, height: 150, rx: 20, fill: "#12182b", stroke: "#d4af37", "stroke-width": 3 }));
      for (let i = 0; i < 6; i += 1) {
        train.appendChild(el("rect", { x: 40 + i * 120, y: 460, width: 80, height: 70, fill: "#f0c36a" }));
        train.appendChild(el("circle", { cx: 80 + i * 120, cy: 500, r: 16, fill: "#3a2a18" }));
      }
      layer.appendChild(train);
      bike = bikeSide({ stroke: "#d4af37", sw: 3, spokes: 10, spoke: "#d4af37" });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 62, cy: -92, rx: 48, ry: 28, fill: "#0b1020", stroke: "#d4af37", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M88 -110 C108 -154 140 -146 142 -114 L214 -104 L146 -100 C132 -86 108 -90 88 -110Z", fill: "#0b1020", stroke: "#d4af37", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M50 -66 L42 -8", stroke: "#d4af37", "stroke-width": 4 }));
      pel.appendChild(el("path", { d: "M76 -66 L84 10", stroke: "#d4af37", "stroke-width": 4 }));
      pel.appendChild(el("circle", { cx: 146, cy: -120, r: 3, fill: "#f6e7b2" }));
      letter = letterShape({ fill: "#1a1408", stroke: "#d4af37", stampFill: "#d4af37" });
      ticket = el("g");
      ticket.appendChild(el("rect", { x: -70, y: -28, width: 140, height: 56, fill: "#f6e7b2", stroke: "#d4af37" }));
      ticket.appendChild(el("text", { x: 0, y: 6, "text-anchor": "middle", fill: "#1a1408", "font-size": 14, "font-family": "Microsoft YaHei", text: "终点站：下一种画法" }));
      title = titleCard("星际列车风", "Interstellar Railway", { zhFill: "#f6e7b2", enFill: "#d4af37", panelFill: "rgba(5,8,20,0.55)", panelStroke: "#d4af37", panelSw: 1 });
      layer.appendChild(el("text", { x: 80, y: 80, fill: "#d4af37", "font-size": 22, "font-family": "Georgia", text: "STAR ROUTE 22" }));
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(ticket);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      stars.setAttribute("transform", `translate(${-t * 30} 0)`);
      train.setAttribute("transform", `translate(${200 + t * 40} 0)`);
      const x = 360 + t * 150;
      bike.setAttribute("transform", `translate(${x} 780) scale(1.55)`);
      pel.setAttribute("transform", `translate(${x} 780) scale(1.55)`);
      bike.update(t, 1);
      letter.setAttribute("transform", `translate(${x + 190} 640) scale(1.4)`);
      ticket.setAttribute("transform", `translate(${x + 40} ${t > 3.2 ? 700 : 500})`);
      ticket.setAttribute("opacity", t > 2.8 ? "1" : "0");
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld3() {
  let layer, bike, pel, letter, knight, birds, title, frame;
  return {
    id: "w3",
    mount(root) {
      layer = sceneShell();
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "url(#sky-fantasy)" }));
      layer.appendChild(el("ellipse", { cx: 960, cy: 980, rx: 1200, ry: 280, fill: "#7dbe5a" }));
      layer.appendChild(el("ellipse", { cx: 1280, cy: 820, rx: 280, ry: 70, fill: "#4aa3df" }));
      layer.appendChild(el("polygon", { points: "1500,620 1580,420 1660,620", fill: "#d9c39a" }));
      layer.appendChild(el("rect", { x: 1540, y: 500, width: 80, height: 120, fill: "#c9b48a" }));
      frame = el("rect", { x: 36, y: 36, width: 1848, height: 1008, fill: "none", stroke: "#d4af37", "stroke-width": 28 });
      layer.appendChild(frame);
      knight = el("g");
      knight.appendChild(el("rect", { x: 1180, y: 620, width: 40, height: 90, fill: "#c0c7d1" }));
      knight.appendChild(el("circle", { cx: 1200, cy: 600, r: 18, fill: "#e8eef5" }));
      knight.appendChild(el("line", { x1: 1220, y1: 640, x2: 1320, y2: 560, stroke: "#d4af37", "stroke-width": 6 }));
      layer.appendChild(knight);
      birds = el("g");
      for (let i = 0; i < 7; i += 1) birds.appendChild(el("path", { d: `M${900 + i * 40} ${400 + (i % 3) * 16} q12 -10 24 0`, fill: "none", stroke: "#345", "stroke-width": 3 }));
      layer.appendChild(birds);
      bike = bikeSide({ stroke: "#2b4c7e", sw: 4, seat: "#c1121f" });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#f4f7fb", stroke: "#2b4c7e", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M40 -70 L20 -40 L70 -58Z", fill: "#c1121f" }));
      pel.appendChild(el("circle", { cx: 112, cy: -100, r: 13, fill: "#fff", stroke: "#2b4c7e", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M124 -100 L170 -90 L126 -88Z", fill: "#f0c36a", stroke: "#2b4c7e" }));
      letter = letterShape({ fill: "#fff8e8", stroke: "#8a6a20" });
      title = titleCard("奇幻冒险金饰风", "Fantasy Adventure", { zhFill: "#5a3b00", enFill: "#8a6a20", panelFill: "rgba(255,248,220,0.8)", panelStroke: "#d4af37", panelSw: 2 });
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const glide = t > 3.3;
      const x = glide ? 700 + (t - 3.3) * 180 : 280 + t * 160;
      const y = glide ? 520 - Math.sin((t - 3.3) * 2) * 30 : 820 - t * 20;
      const scale = t < 1.5 ? 0.45 : glide ? 1 : 0.8;
      const s = scale * 1.45;
      bike.setAttribute("transform", `translate(${x} ${y}) scale(${s})`);
      pel.setAttribute("transform", `translate(${x} ${y}) scale(${s})`);
      bike.update(t, glide ? 0 : 1);
      letter.setAttribute("transform", `translate(${x + 170 * s} ${y - 140 * s}) scale(${s})`);
      knight.setAttribute("opacity", t > 3.1 ? "0.35" : "1");
      birds.setAttribute("opacity", glide ? "1" : "0");
      birds.setAttribute("transform", `translate(${(t - 3.3) * 80} 0)`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld4() {
  let layer, bike, pel, letter, students, toast, title;
  return {
    id: "w4",
    mount(root) {
      layer = sceneShell();
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "url(#sky-campus)" }));
      layer.appendChild(el("rect", { x: 0, y: 760, width: 1920, height: 320, fill: "#dfeaf3" }));
      layer.appendChild(el("rect", { x: 620, y: 280, width: 680, height: 420, rx: 12, fill: "#fff", stroke: "#9ec9ea", "stroke-width": 6 }));
      layer.appendChild(el("rect", { x: 860, y: 500, width: 200, height: 200, fill: "#d7ecfb" }));
      layer.appendChild(el("rect", { x: 80, y: 80, width: 420, height: 90, rx: 24, fill: "rgba(255,255,255,0.7)" }));
      students = el("g");
      students.appendChild(personBlob(820, 760, "#4aa3df", 1.4));
      students.appendChild(personBlob(1100, 760, "#4aa3df", 1.4));
      layer.appendChild(students);
      bike = bikeSide({ stroke: "#3b6f99", sw: 4 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 0, cy: -40, rx: 50, ry: 28, fill: "#f7fbff", stroke: "#3b6f99", "stroke-width": 3 }));
      pel.appendChild(el("circle", { cx: 0, cy: -86, r: 22, fill: "#fff", stroke: "#3b6f99", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M18 -86 L78 -74 L20 -70Z", fill: "#f0c36a" }));
      pel.appendChild(el("ellipse", { cx: 0, cy: -118, rx: 28, ry: 8, fill: "none", stroke: "#8fd3ff", "stroke-width": 4 }));
      letter = letterShape({ fill: "#fff", stroke: "#3b6f99", stampFill: "#8fd3ff" });
      toast = el("g");
      toast.appendChild(el("rect", { x: 1420, y: 860, width: 420, height: 80, rx: 18, fill: "rgba(255,255,255,0.86)" }));
      toast.appendChild(el("text", { x: 1450, y: 910, fill: "#245", "font-size": 26, "font-family": "Microsoft YaHei", text: "鹈鹕骑车来送信了" }));
      title = titleCard("清爽蓝白校园风", "Bright Campus", { zhFill: "#245", enFill: "#4aa3df", panelFill: "rgba(255,255,255,0.75)", rx: 18 });
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(toast);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const z = 1.05 + t * 0.18;
      const y = 540 + t * 42;
      bike.setAttribute("transform", `translate(860 ${y}) scale(${z})`);
      pel.setAttribute("transform", `translate(930 ${y - 20}) scale(${z * 1.15})`);
      bike.update(t, t > 2 && t < 3.2 ? 0 : 1);
      letter.setAttribute("transform", `translate(${980} ${y - 50}) scale(${z})`);
      toast.setAttribute("opacity", t > 3.4 ? "1" : "0");
      students.setAttribute("transform", `translate(0 ${t > 3.2 ? 0 : 40})`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld5() {
  let layer, pel, letter, heroine, box, name, choice, title, bg;
  return {
    id: "w5",
    mount(root) {
      layer = sceneShell();
      root.appendChild(layer);
      bg = el("g");
      bg.appendChild(el("rect", { width: 2400, height: 1080, fill: "#f7d7e4" }));
      bg.appendChild(el("rect", { x: 0, y: 700, width: 2400, height: 380, fill: "#e7b7c8" }));
      for (let i = 0; i < 20; i += 1) bg.appendChild(el("circle", { cx: 80 + i * 110, cy: 180 + (i % 5) * 30, r: 10, fill: "#ffb7d0" }));
      bg.appendChild(el("rect", { x: 980, y: 360, width: 280, height: 340, fill: "#fff6fa", stroke: "#d48aa4", "stroke-width": 6 }));
      layer.appendChild(bg);
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 0, cy: 40, rx: 120, ry: 160, fill: "#fff", stroke: "#c97b96", "stroke-width": 4 }));
      pel.appendChild(el("circle", { cx: 10, cy: -150, r: 70, fill: "#fffafc", stroke: "#c97b96", "stroke-width": 4 }));
      pel.appendChild(el("path", { d: "M70 -150 L210 -120 L80 -110Z", fill: "#f0c36a", stroke: "#c97b96" }));
      pel.appendChild(el("circle", { cx: 28, cy: -160, r: 8, fill: "#5a3040" }));
      pel.appendChild(el("ellipse", { cx: 40, cy: -130, rx: 16, ry: 8, fill: "#f2a0c0", opacity: 0.7 }));
      heroine = el("g");
      heroine.appendChild(el("ellipse", { cx: 0, cy: 50, rx: 110, ry: 170, fill: "#ffe9f1", stroke: "#c97b96", "stroke-width": 4 }));
      heroine.appendChild(el("circle", { cx: 0, cy: -150, r: 68, fill: "#fff", stroke: "#c97b96", "stroke-width": 4 }));
      heroine.appendChild(el("path", { d: "M-50 -170 Q0 -230 50 -170", fill: "#6b3a4a" }));
      heroine.appendChild(el("circle", { cx: -18, cy: -155, r: 7, fill: "#5a3040" }));
      heroine.appendChild(el("circle", { cx: 18, cy: -155, r: 7, fill: "#5a3040" }));
      box = el("g");
      box.appendChild(el("rect", { x: 160, y: 760, width: 1600, height: 250, rx: 18, fill: "rgba(40,20,30,0.72)" }));
      name = el("text", { x: 200, y: 810, fill: "#ffd0e0", "font-size": 28, "font-family": "Microsoft YaHei", text: "女主角" });
      const line = el("text", { x: 200, y: 870, fill: "#fff", "font-size": 32, "font-family": "Microsoft YaHei", text: "" });
      box.appendChild(name);
      box.appendChild(line);
      box.line = line;
      choice = el("g");
      choice.appendChild(el("rect", { x: 1280, y: 620, width: 280, height: 56, rx: 10, fill: "#fff" }));
      choice.appendChild(el("text", { x: 1320, y: 658, fill: "#5a3040", "font-size": 26, "font-family": "Microsoft YaHei", text: "是的" }));
      choice.appendChild(el("rect", { x: 1280, y: 690, width: 280, height: 56, rx: 10, fill: "#ffd0e0" }));
      choice.appendChild(el("text", { x: 1320, y: 728, fill: "#5a3040", "font-size": 26, "font-family": "Microsoft YaHei", text: "不是，借过" }));
      letter = letterShape({ w: 70, h: 48, fill: "#fff", stroke: "#c97b96", stampFill: "#f2a0c0" });
      title = titleCard("Galgame 美术风", "Galgame Art", { zhFill: "#5a3040", enFill: "#c97b96", panelFill: "rgba(255,255,255,0.7)", rx: 12 });
      layer.appendChild(pel);
      layer.appendChild(heroine);
      layer.appendChild(letter);
      layer.appendChild(box);
      layer.appendChild(choice);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      bg.setAttribute("transform", `translate(${-t * 40} 0)`);
      const bob = Math.sin(t * Math.PI * 2) * 8;
      pel.setAttribute("transform", `translate(520 ${620 + bob})`);
      heroine.setAttribute("transform", `translate(1320 640)`);
      heroine.setAttribute("opacity", t > 1.6 ? "1" : "0");
      const line = "……那个，这封信是给我的吗？";
      box.line.textContent = t > 2 ? line.slice(0, Math.floor((t - 2) * 10)) : "";
      choice.setAttribute("opacity", t > 3.3 ? "1" : "0");
      letter.setAttribute("transform", `translate(700 ${700 + bob})`);
      if (t > 4.2) {
        heroine.setAttribute("transform", "translate(1320 640) scale(1.04)");
      }
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld6() {
  let layer, bike, pel, letter, bun, title, sweat;
  return {
    id: "w6",
    mount(root) {
      layer = sceneShell();
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#ffe9f2" }));
      layer.appendChild(el("path", { d: "M200 800 C400 500 700 860 980 620 C1200 430 1500 700 1760 540", fill: "none", stroke: "#f7c6d8", "stroke-width": 70, "stroke-linecap": "round" }));
      for (let i = 0; i < 8; i += 1) {
        layer.appendChild(el("ellipse", { cx: 240 + i * 200, cy: 280 + (i % 2) * 80, rx: 70, ry: 50, fill: i % 2 ? "#ffd1e3" : "#fff3b0" }));
        layer.appendChild(el("rect", { x: 210 + i * 200, y: 300 + (i % 2) * 80, width: 80, height: 70, rx: 20, fill: "#ffb3c9" }));
      }
      bun = el("g");
      bun.appendChild(el("circle", { r: 36, fill: "#fff6d8", stroke: "#e0b56a", "stroke-width": 3 }));
      bun.appendChild(el("circle", { cx: -10, cy: -6, r: 4, fill: "#5a3b20" }));
      bun.appendChild(el("circle", { cx: 10, cy: -6, r: 4, fill: "#5a3b20" }));
      layer.appendChild(bun);
      bike = el("g");
      bike.appendChild(wheel(0, 0, 22, { stroke: "#ff8fab", sw: 4, spokes: 5 }));
      bike.appendChild(wheel(54, 0, 22, { stroke: "#ff8fab", sw: 4, spokes: 5 }));
      bike.appendChild(el("path", { d: "M0 0 L24 -28 L54 0", fill: "none", stroke: "#ff8fab", "stroke-width": 4 }));
      pel = el("g");
      pel.appendChild(el("circle", { cx: 24, cy: -70, r: 40, fill: "#fff", stroke: "#ff8fab", "stroke-width": 3 }));
      pel.appendChild(el("ellipse", { cx: 24, cy: -28, rx: 26, ry: 18, fill: "#fff", stroke: "#ff8fab", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M58 -70 L108 -60 L60 -52Z", fill: "#f0c36a" }));
      pel.appendChild(el("circle", { cx: 36, cy: -78, r: 5, fill: "#333" }));
      letter = letterShape({ w: 28, h: 20, fill: "#fff7ea", stroke: "#e0b56a" });
      sweat = el("ellipse", { cx: 0, cy: 0, rx: 6, ry: 10, fill: "#8fd3ff" });
      title = titleCard("萌系 Q 版", "Chibi", { zhFill: "#c45c7a", enFill: "#ff8fab", panelFill: "rgba(255,255,255,0.75)", rx: 20 });
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(sweat);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const path = t * 180;
      const x = 280 + path;
      const y = 700 - Math.sin(t * 1.4) * 80;
      const wobble = Math.sin(t * Math.PI * 2) * 10;
      bike.setAttribute("transform", `translate(${x} ${y}) scale(1.7)`);
      pel.setAttribute("transform", `translate(${x} ${y}) rotate(${wobble}) scale(1.7)`);
      letter.setAttribute("transform", `translate(${t > 2.2 && t < 3.6 ? x + 200 : x + 80} ${y - 70}) scale(1.4)`);
      bun.setAttribute("transform", `translate(${t < 2.2 ? 900 : 900 + Math.sin(t * 6) * 80} ${t < 2.2 ? 640 : 600})`);
      sweat.setAttribute("transform", `translate(${x + 50} ${y - 120})`);
      sweat.setAttribute("opacity", t > 2.3 && t < 3.8 ? "1" : "0");
    },
    unmount() { layer?.remove(); },
  };
}
