import { bikeSide, letterShape, pelicanSilhouette } from "../cast.js";
import { el, titleCard, wheel } from "../util.js";

export function createWorld7() {
  let layer, bike, pel, letter, notes, combo, judge, title, idol, miss;
  return {
    id: "w7",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#1a0830" }));
      layer.appendChild(el("polygon", { points: "760,180 1160,180 1500,860 420,860", fill: "#3a1460" }));
      layer.appendChild(el("ellipse", { cx: 960, cy: 860, rx: 620, ry: 40, fill: "#ff4d8d" }));
      for (let i = 0; i < 24; i += 1) layer.appendChild(el("rect", { x: 80 + i * 76, y: 900, width: 18, height: 80, fill: i % 2 ? "#39ff14" : "#ff4d8d" }));
      notes = el("g");
      for (let i = 0; i < 10; i += 1) notes.appendChild(el("circle", { cx: 960, cy: 220 + i * 60, r: 16, fill: i % 2 ? "#ffe66d" : "#7afcff" }));
      layer.appendChild(notes);
      layer.appendChild(el("rect", { x: 700, y: 820, width: 520, height: 16, fill: "#fff" }));
      bike = bikeSide({ stroke: "#ffe66d", sw: 4 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#ff4d8d", stroke: "#fff", "stroke-width": 3 }));
      pel.appendChild(el("circle", { cx: 114, cy: -100, r: 14, fill: "#ffe66d" }));
      pel.appendChild(el("path", { d: "M126 -100 L168 -90 L128 -88Z", fill: "#fff" }));
      letter = letterShape({ fill: "#fff", stroke: "#ff4d8d" });
      combo = el("text", { x: 80, y: 120, fill: "#fff", "font-size": 42, "font-family": "Impact", text: "COMBO 0" });
      judge = el("text", { x: 960, y: 300, "text-anchor": "middle", fill: "#ffe66d", "font-size": 64, "font-family": "Impact", text: "" });
      miss = el("text", { x: 960, y: 300, "text-anchor": "middle", fill: "#ff4d8d", "font-size": 64, "font-family": "Impact", text: "MISS" });
      idol = el("g");
      idol.appendChild(el("circle", { cx: 960, cy: 300, r: 36, fill: "#ffe66d" }));
      idol.appendChild(el("rect", { x: 930, y: 336, width: 60, height: 90, fill: "#ff4d8d" }));
      title = titleCard("偶像音游风", "Idol Rhythm Game", { zhFill: "#fff", enFill: "#7afcff", panelFill: "rgba(0,0,0,0.4)" });
      layer.appendChild(idol);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(combo);
      layer.appendChild(judge);
      layer.appendChild(miss);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const y = 240 + t * 90;
      bike.setAttribute("transform", `translate(860 ${y}) scale(1.45)`);
      pel.setAttribute("transform", `translate(860 ${y}) scale(1.45)`);
      bike.update(t, 1);
      letter.setAttribute("transform", `translate(${t > 3 ? 980 : 1040} ${t > 3 ? 360 : y - 120}) scale(1.4)`);
      notes.setAttribute("transform", `translate(0 ${((t * 180) % 60)})`);
      combo.textContent = `COMBO ${Math.min(99, Math.floor(t * 16))}`;
      judge.textContent = t > 2 && t < 4.4 ? "PERFECT" : "";
      miss.setAttribute("opacity", t > 4.6 ? "1" : "0");
      judge.setAttribute("opacity", t > 4.6 ? "0" : "1");
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld8() {
  let layer, bike, pel, letter, cat, card, title, mask;
  return {
    id: "w8",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#111" }));
      const film = el("g");
      film.appendChild(el("rect", { x: 240, y: 0, width: 1440, height: 1080, fill: "#e8e8e8" }));
      film.appendChild(el("rect", { x: 240, y: 760, width: 1440, height: 320, fill: "#bbb" }));
      for (let i = 0; i < 8; i += 1) film.appendChild(el("rect", { x: 280 + i * 170, y: 520, width: 90, height: 240, fill: "#888" }));
      bike = bikeSide({ stroke: "#111", sw: 6, spokes: 4 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 40, ry: 24, fill: "#111" }));
      pel.appendChild(el("circle", { cx: 116, cy: -104, r: 16, fill: "#111" }));
      pel.appendChild(el("circle", { cx: 122, cy: -108, r: 7, fill: "#fff" }));
      pel.appendChild(el("path", { d: "M130 -104 L176 -96 L132 -90Z", fill: "#111" }));
      pel.appendChild(el("ellipse", { cx: 48, cy: -20, rx: 12, ry: 8, fill: "#fff", stroke: "#111" }));
      pel.appendChild(el("ellipse", { cx: 78, cy: -8, rx: 12, ry: 8, fill: "#fff", stroke: "#111" }));
      cat = el("g");
      cat.appendChild(el("ellipse", { cx: 0, cy: 0, rx: 40, ry: 24, fill: "#111" }));
      cat.appendChild(el("circle", { cx: 36, cy: -18, r: 16, fill: "#111" }));
      cat.appendChild(el("rect", { x: -20, y: -40, width: 36, height: 24, fill: "#444" }));
      letter = letterShape({ fill: "#fff", stroke: "#111", stampFill: "#111" });
      card = el("g");
      card.appendChild(el("rect", { x: 700, y: 420, width: 520, height: 180, fill: "#111" }));
      card.appendChild(el("text", { x: 960, y: 530, "text-anchor": "middle", fill: "#fff", "font-size": 64, "font-family": "serif", text: "好家伙！" }));
      title = titleCard("1930 年代黑白橡皮管卡通", "Rubber Hose Cartoon", { x: 280, zhFill: "#111", enFill: "#333", panelFill: "rgba(255,255,255,0.7)" });
      mask = el("circle", { cx: 960, cy: 540, r: 900, fill: "#111" });
      film.appendChild(bike);
      film.appendChild(pel);
      film.appendChild(cat);
      film.appendChild(letter);
      film.appendChild(card);
      film.appendChild(title);
      layer.appendChild(film);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "url(#scan)", opacity: 0.35 }));
      layer.appendChild(mask);
      layer.film = film;
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const bounce = Math.abs(Math.sin(t * Math.PI * 2)) * 18;
      const x = 420 + t * 140;
      bike.setAttribute("transform", `translate(${x} ${780 - bounce}) scale(1.45 ${1.45 + Math.sin(t * 8) * 0.08})`);
      pel.setAttribute("transform", `translate(${x} ${780 - bounce}) scale(1.45)`);
      bike.update(t, 1);
      cat.setAttribute("transform", `translate(${x + 280} ${760 - bounce}) scale(1.4)`);
      letter.setAttribute("transform", `translate(${x + 190} ${640 - bounce}) scale(1.4)`);
      card.setAttribute("opacity", t > 3.2 && t < 4.2 ? "1" : "0");
      const iris = t < 0.4 ? t / 0.4 : t > 5.6 ? (6 - t) / 0.4 : 1;
      mask.setAttribute("opacity", String(1 - iris));
      layer.film.setAttribute("transform", `translate(${Math.sin(t * 30) * 2} ${Math.cos(t * 27) * 2})`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld9() {
  let layer, bike, pel, letter, train, title, barrier;
  return {
    id: "w9",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#7ec8ff" }));
      layer.appendChild(el("ellipse", { cx: 1400, cy: 220, rx: 220, ry: 80, fill: "#fff" }));
      layer.appendChild(el("ellipse", { cx: 400, cy: 180, rx: 180, ry: 70, fill: "#f4fbff" }));
      layer.appendChild(el("rect", { x: 0, y: 760, width: 1920, height: 320, fill: "#6b7c59" }));
      layer.appendChild(el("rect", { x: 0, y: 800, width: 1920, height: 18, fill: "#444" }));
      layer.appendChild(el("circle", { cx: 1500, cy: 180, r: 90, fill: "url(#sunspot)" }));
      barrier = el("rect", { x: 700, y: 620, width: 520, height: 16, fill: "#c1121f" });
      train = el("g");
      train.appendChild(el("rect", { x: 0, y: 640, width: 700, height: 140, fill: "#dfe7ee", stroke: "#334", "stroke-width": 4 }));
      for (let i = 0; i < 5; i += 1) train.appendChild(el("rect", { x: 30 + i * 130, y: 670, width: 90, height: 60, fill: "#8ec8e8" }));
      bike = bikeSide({ stroke: "#243044", sw: 4 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 36, ry: 22, fill: "#f4f7fb", stroke: "#243044", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M30 -70 Q10 -40 40 -50", fill: "#d9e4ef" }));
      pel.appendChild(el("circle", { cx: 116, cy: -102, r: 14, fill: "#fff", stroke: "#243044", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M128 -102 L176 -90 L130 -88Z", fill: "#f0c36a" }));
      pel.appendChild(el("path", { d: "M90 -110 Q120 -140 150 -108", fill: "none", stroke: "#fff", "stroke-width": 4, opacity: 0.8 }));
      letter = letterShape({ fill: "#fffdf6", stroke: "#243044" });
      title = titleCard("现代数码动画", "Modern Digital Anime", { zhFill: "#fff", enFill: "#eaf6ff", panelFill: "rgba(20,40,70,0.35)" });
      layer.appendChild(el("rect", { width: 1920, height: 90, fill: "#000" }));
      layer.appendChild(el("rect", { y: 990, width: 1920, height: 90, fill: "#000" }));
      layer.appendChild(barrier);
      layer.appendChild(train);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const wait = t > 1.6 && t < 3.6;
      const x = wait ? 620 : 300 + t * 140;
      bike.setAttribute("transform", `translate(${x} 860) scale(1.55)`);
      pel.setAttribute("transform", `translate(${x} 860) scale(1.55)`);
      bike.update(t, wait ? 0 : 1);
      barrier.setAttribute("transform", `translate(0 ${t > 1.6 && t < 3.5 ? 0 : -80})`);
      train.setAttribute("transform", `translate(${-700 + Math.max(0, t - 1.8) * 900} 0)`);
      const fly = t > 2.4 && t < 3.8;
      letter.setAttribute("transform", fly ? `translate(${x + 80} ${620 - Math.sin((t - 2.4) * 4) * 80}) rotate(${(t - 2.4) * 80}) scale(1.5)` : `translate(${x + 190} 730) scale(1.4)`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld10() {
  let layer, bike, pel, letter, title, headline, astro;
  return {
    id: "w10",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#e6d3a8", filter: "url(#paper)" }));
      layer.appendChild(el("rect", { x: 60, y: 50, width: 1800, height: 980, fill: "none", stroke: "#3b2a1a", "stroke-width": 4 }));
      layer.appendChild(el("text", { x: 100, y: 120, fill: "#3b2a1a", "font-size": 28, "font-family": "serif", text: "THE OCCULT DAILY  ·  1927" }));
      headline = el("text", { x: 100, y: 200, fill: "#3b2a1a", "font-size": 56, "font-family": "SimSun, serif", "font-weight": "700", text: "" });
      layer.appendChild(headline);
      for (let c = 0; c < 3; c += 1) {
        layer.appendChild(el("rect", { x: 100 + c * 600, y: 240, width: 560, height: 740, fill: "none", stroke: "#3b2a1a" }));
        for (let r = 0; r < 12; r += 1) layer.appendChild(el("rect", { x: 120 + c * 600, y: 270 + r * 50, width: 500, height: 8, fill: "#b89a6a" }));
      }
      layer.appendChild(el("circle", { cx: 1500, cy: 700, r: 120, fill: "none", stroke: "#3b2a1a", "stroke-width": 3 }));
      astro = el("g");
      astro.appendChild(el("circle", { cx: 1500, cy: 700, r: 28, fill: "#3b2a1a" }));
      layer.appendChild(astro);
      bike = bikeSide({ stroke: "#3b2a1a", sw: 3, spokes: 6 });
      pel = pelicanSilhouette("#3b2a1a", "#8a5a2b");
      letter = letterShape({ fill: "#f3e6c4", stroke: "#3b2a1a", stampFill: "#8a5a2b" });
      title = titleCard("复古神秘学印刷风", "Retro Occult Print", { zhFill: "#3b2a1a", enFill: "#6a4a2a", panelFill: "rgba(230,211,168,0.8)", zhFont: "SimSun, serif" });
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      headline.textContent = t > 1.6 ? "神秘信使穿越画风" : "神秘信使穿越".slice(0, Math.floor(t * 6));
      const col = Math.min(2, Math.floor(t / 2));
      const x = 180 + col * 560 + (t % 2) * 180;
      const y = 860;
      bike.setAttribute("transform", `translate(${x} ${y}) scale(1.25)`);
      pel.setAttribute("transform", `translate(${x} ${y}) scale(1.25)`);
      bike.update(t, 1);
      letter.setAttribute("transform", `translate(${x + 160} ${y - 120}) scale(1.3)`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld11() {
  let layer, bike, pel, letter, arm, title, lamp, scan;
  return {
    id: "w11",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#2b2f33" }));
      layer.appendChild(el("rect", { x: 0, y: 700, width: 1920, height: 380, fill: "#3a3f44" }));
      for (let i = 0; i < 8; i += 1) layer.appendChild(el("rect", { x: 80 + i * 230, y: 280, width: 160, height: 420, fill: i % 2 ? "#4a4038" : "#5a6168" }));
      layer.appendChild(el("rect", { x: 40, y: 40, width: 1840, height: 1000, fill: "none", stroke: "#f0c000", "stroke-width": 6 }));
      layer.appendChild(el("text", { x: 70, y: 90, fill: "#f0c000", "font-size": 22, "font-family": "Consolas", text: "CAM-07  /  SECTOR B  /  00:22:11" }));
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "url(#scan)", opacity: 0.4 }));
      lamp = el("circle", { cx: 960, cy: 180, r: 28, fill: "#c1121f" });
      arm = el("g");
      arm.appendChild(el("rect", { x: 1180, y: 200, width: 24, height: 280, fill: "#9aa3ab" }));
      arm.appendChild(el("rect", { x: 1100, y: 470, width: 180, height: 24, fill: "#9aa3ab" }));
      scan = el("g");
      scan.appendChild(el("rect", { x: 1040, y: 520, width: 280, height: 180, fill: "#111", stroke: "#f0c000" }));
      scan.appendChild(el("ellipse", { cx: 1180, cy: 610, rx: 50, ry: 28, fill: "none", stroke: "#7dffe0", "stroke-width": 2 }));
      bike = bikeSide({ stroke: "#f0c000", sw: 4 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#6b7280", stroke: "#f0c000", "stroke-width": 3 }));
      pel.appendChild(el("rect", { x: 30, y: -100, width: 50, height: 20, fill: "#f0c000" }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 13, fill: "#9aa3ab", stroke: "#f0c000" }));
      pel.appendChild(el("path", { d: "M128 -100 L170 -90 L130 -86Z", fill: "#d0d5da" }));
      letter = letterShape({ fill: "#d9dde1", stroke: "#111" });
      title = titleCard("工业机能风", "Industrial Tech", { zhFill: "#f0c000", enFill: "#d9dde1", panelFill: "rgba(0,0,0,0.45)", zhFont: "Consolas, Microsoft YaHei" });
      layer.appendChild(lamp);
      layer.appendChild(arm);
      layer.appendChild(scan);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const hold = t > 1.8 && t < 3.6;
      const x = hold ? 700 : 240 + t * 160;
      bike.setAttribute("transform", `translate(${x} 840) scale(1.5)`);
      pel.setAttribute("transform", `translate(${x} 840) scale(1.5)`);
      bike.update(t, hold ? 0 : 1);
      lamp.setAttribute("fill", t > 3.6 ? "#39ff14" : "#c1121f");
      scan.setAttribute("opacity", t > 2.2 && t < 3.6 ? "1" : "0");
      letter.setAttribute("transform", t > 2.2 && t < 3.5 ? "translate(1180 610) scale(1.4)" : `translate(${x + 190} 700) scale(1.3)`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld12() {
  let layer, views, bike, pel, letter, title, bom;
  return {
    id: "w12",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#0b3a6e" }));
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "url(#grid-blue)" }));
      layer.appendChild(el("rect", { x: 40, y: 40, width: 1840, height: 1000, fill: "none", stroke: "#d6ecff", "stroke-width": 3 }));
      layer.appendChild(el("rect", { x: 1380, y: 860, width: 500, height: 180, fill: "none", stroke: "#d6ecff" }));
      layer.appendChild(el("text", { x: 1400, y: 900, fill: "#d6ecff", "font-size": 20, "font-family": "Consolas", text: "DWG-PELICAN-22" }));
      views = el("g");
      views.appendChild(el("text", { x: 160, y: 180, fill: "#d6ecff", "font-size": 22, "font-family": "Consolas", text: "FRONT" }));
      views.appendChild(el("text", { x: 560, y: 180, fill: "#d6ecff", "font-size": 22, "font-family": "Consolas", text: "SIDE" }));
      views.appendChild(el("text", { x: 960, y: 180, fill: "#d6ecff", "font-size": 22, "font-family": "Consolas", text: "TOP" }));
      views.appendChild(el("rect", { x: 140, y: 220, width: 220, height: 160, fill: "none", stroke: "#d6ecff" }));
      views.appendChild(el("circle", { cx: 200, cy: 340, r: 30, fill: "none", stroke: "#d6ecff" }));
      views.appendChild(el("circle", { cx: 300, cy: 340, r: 30, fill: "none", stroke: "#d6ecff" }));
      views.appendChild(el("ellipse", { cx: 620, cy: 280, rx: 70, ry: 40, fill: "none", stroke: "#d6ecff" }));
      views.appendChild(el("rect", { x: 980, y: 240, width: 180, height: 80, fill: "none", stroke: "#d6ecff" }));
      bike = bikeSide({ stroke: "#d6ecff", sw: 2, spokes: 12 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "none", stroke: "#d6ecff", "stroke-width": 2 }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 12, fill: "none", stroke: "#d6ecff", "stroke-width": 2 }));
      pel.appendChild(el("path", { d: "M128 -100 L168 -92 L130 -88", fill: "none", stroke: "#d6ecff", "stroke-width": 2 }));
      letter = letterShape({ fill: "none", stroke: "#d6ecff" });
      bom = el("text", { x: 1400, y: 980, fill: "#d6ecff", "font-size": 18, "font-family": "Microsoft YaHei", text: "" });
      title = titleCard("蓝图工程绘图", "Blueprint", { zhFill: "#d6ecff", enFill: "#9fd0ff", panelFill: "transparent" });
      layer.appendChild(views);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(bom);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      views.setAttribute("opacity", t < 2 ? "1" : "0.2");
      const x = 200 + Math.max(0, t - 1.6) * 220;
      bike.setAttribute("transform", `translate(${x} 720) scale(1.45)`);
      pel.setAttribute("transform", `translate(${x} 720) scale(1.45)`);
      bike.update(t, t < 1.6 ? 0 : 1);
      letter.setAttribute("transform", `translate(${x + 180} 590) scale(1.3)`);
      bom.textContent = t > 3.2 ? "鹈鹕，数量 1，材料：不详 ？" : t > 2.4 ? "车架 / 链条 / 车铃 / 信" : "";
    },
    unmount() { layer?.remove(); },
  };
}
