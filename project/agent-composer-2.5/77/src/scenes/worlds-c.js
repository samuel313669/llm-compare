import { bikeSide, letterShape, pelicanSilhouette } from "../cast.js";
import { el, titleCard } from "../util.js";

export function createWorld13() {
  let layer, scroll, bike, pel, letter, scholar, title;
  return {
    id: "w13",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#2a241c" }));
      scroll = el("g");
      scroll.appendChild(el("rect", { x: 660, y: -400, width: 600, height: 2200, fill: "#f3ead7", filter: "url(#paper)" }));
      scroll.appendChild(el("path", { d: "M700 200 C820 80 980 160 1180 90 L1180 420 C980 360 820 460 700 380Z", fill: "#cfc3ae" }));
      scroll.appendChild(el("path", { d: "M720 520 C860 400 1040 500 1200 430 L1200 760 C1000 700 860 800 720 720Z", fill: "#8d8476" }));
      scroll.appendChild(el("path", { d: "M760 900 C900 820 1040 900 1180 840", fill: "none", stroke: "#5c564c", "stroke-width": 8 }));
      scholar = el("g");
      scholar.appendChild(el("rect", { x: 980, y: 980, width: 80, height: 50, fill: "#5c564c" }));
      scholar.appendChild(el("circle", { cx: 1020, cy: 960, r: 16, fill: "#2a241c" }));
      scroll.appendChild(scholar);
      bike = bikeSide({ stroke: "#2a241c", sw: 2.4, spokes: 1, spoke: "#2a241c" });
      pel = el("g");
      pel.appendChild(el("path", { d: "M20 -70 Q60 -100 100 -70 Q70 -50 20 -70", fill: "none", stroke: "#2a241c", "stroke-width": 3 }));
      pel.appendChild(el("path", { d: "M90 -80 Q120 -110 130 -80 Q160 -78 150 -70", fill: "none", stroke: "#2a241c", "stroke-width": 3 }));
      letter = letterShape({ fill: "#f7f1e4", stroke: "#2a241c", stampFill: "#c1121f" });
      title = titleCard("水墨国风", "Chinese Ink Painting", { x: 700, zhFill: "#2a241c", enFill: "#5c564c", panelFill: "transparent", zhFont: "KaiTi, serif" });
      scroll.appendChild(bike);
      scroll.appendChild(pel);
      scroll.appendChild(letter);
      scroll.appendChild(title);
      layer.appendChild(scroll);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      scroll.setAttribute("transform", `translate(0 ${200 - t * 90})`);
      const x = 860 + Math.sin(t) * 20;
      const y = 860;
      bike.setAttribute("transform", `translate(${x} ${y}) scale(0.95)`);
      pel.setAttribute("transform", `translate(${x} ${y}) scale(0.95)`);
      bike.update(t, t > 2.2 && t < 3.6 ? 0 : 0.7);
      letter.setAttribute("transform", `translate(${x + 120} ${y - 80}) scale(1.2)`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld14() {
  let layer, bike, pel, letter, runner, wave, title;
  return {
    id: "w14",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#e8d7b0", filter: "url(#paper)" }));
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "url(#wood)", opacity: 0.35 }));
      layer.appendChild(el("polygon", { points: "1280,520 1420,220 1560,520", fill: "#d9c39a", stroke: "#1d4e89", "stroke-width": 3 }));
      layer.appendChild(el("rect", { x: 0, y: 700, width: 1920, height: 380, fill: "#c9b48a" }));
      wave = el("path", { d: "M0 820 C200 620 360 900 560 700 C760 500 900 860 1200 680 C1500 500 1700 820 1920 640 L1920 1080 L0 1080Z", fill: "#1d4e89" });
      layer.appendChild(wave);
      layer.appendChild(el("rect", { x: 1680, y: 80, width: 70, height: 220, fill: "#f3ead7", stroke: "#1d4e89" }));
      layer.appendChild(el("text", { x: 1715, y: 140, fill: "#1d4e89", "font-size": 22, "font-family": "KaiTi, serif", text: "鹈", transform: "rotate(0)" }));
      runner = el("g");
      runner.appendChild(el("circle", { cx: 0, cy: -50, r: 14, fill: "#1d4e89" }));
      runner.appendChild(el("rect", { x: -10, y: -36, width: 20, height: 40, fill: "#c1121f" }));
      runner.appendChild(el("rect", { x: 12, y: -30, width: 28, height: 18, fill: "#8a5a2b" }));
      bike = bikeSide({ stroke: "#1d4e89", sw: 4, spokes: 6 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#4f86c6", stroke: "#1d4e89", "stroke-width": 3 }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 13, fill: "#d6e6f5", stroke: "#1d4e89" }));
      pel.appendChild(el("path", { d: "M128 -100 L170 -90 L130 -86Z", fill: "#f0c36a", stroke: "#1d4e89" }));
      letter = letterShape({ fill: "#f3ead7", stroke: "#1d4e89" });
      title = titleCard("浮世绘", "Ukiyo-e", { zhFill: "#1d4e89", enFill: "#8a5a2b", panelFill: "rgba(243,234,215,0.75)", zhFont: "KaiTi, serif" });
      layer.appendChild(runner);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const x = 1600 - t * 180;
      bike.setAttribute("transform", `translate(${x} 780) scale(-1.5 1.5)`);
      pel.setAttribute("transform", `translate(${x} 780) scale(-1.5 1.5)`);
      bike.update(t, 1);
      runner.setAttribute("transform", `translate(${x + 200} 780) scale(1.5)`);
      letter.setAttribute("transform", `translate(${x - 190} 640) scale(1.4)`);
      const rise = t > 2.4 && t < 3.8 ? 80 : 0;
      wave.setAttribute("transform", `translate(0 ${-rise})`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld15() {
  let layer, bike, pel, letter, fox, title, moon;
  return {
    id: "w15",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#1b2430" }));
      const layers = [
        ["#f4efe4", 0],
        ["#e7d7c1", 40],
        ["#d7c2a4", 80],
        ["#c4aa86", 120],
      ];
      layers.forEach(([c, o], i) => {
        const g = el("g", { class: `pl${i}` });
        g.appendChild(el("rect", { x: 80 + o, y: 80 + o / 2, width: 1760 - o * 2, height: 920 - o, fill: c }));
        g.appendChild(el("circle", { cx: 300 + i * 200, cy: 700, r: 80, fill: i % 2 ? "#c45c26" : "#6a8f3a" }));
        layer.appendChild(g);
      });
      moon = el("circle", { cx: 1500, cy: 220, r: 70, fill: "#f4efe4" });
      layer.appendChild(moon);
      fox = el("g");
      fox.appendChild(el("polygon", { points: "0,0 40,-20 30,20", fill: "#c45c26" }));
      fox.appendChild(el("circle", { cx: 8, cy: -8, r: 12, fill: "#c45c26" }));
      bike = bikeSide({ stroke: "#5a4632", sw: 3, fill: "#f4efe4" });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#fff", stroke: "#5a4632", "stroke-width": 2 }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 12, fill: "#fff", stroke: "#5a4632" }));
      pel.appendChild(el("path", { d: "M128 -100 L168 -90 L130 -86Z", fill: "#f4efe4", stroke: "#5a4632" }));
      letter = letterShape({ fill: "#fff", stroke: "#5a4632" });
      title = titleCard("剪纸艺术", "Paper Cut", { zhFill: "#5a4632", enFill: "#c45c26", panelFill: "rgba(244,239,228,0.8)" });
      layer.appendChild(fox);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      [...layer.querySelectorAll("[class^=pl]")].forEach((g, i) => g.setAttribute("transform", `translate(${-t * (10 + i * 12)} 0)`));
      const x = 500 + t * 120;
      const flip = t > 3.0 && t < 3.5 ? -1 : 1;
      bike.setAttribute("transform", `translate(${x} 780) scale(${flip * 1.5} 1.5)`);
      pel.setAttribute("transform", `translate(${x} 780) scale(${flip * 1.5} 1.5)`);
      bike.update(t, 1);
      fox.setAttribute("transform", `translate(${t < 2.2 ? 980 : 980 + (t - 2.2) * 80} ${t < 2.2 ? 700 : 640})`);
      letter.setAttribute("transform", t > 2.2 && t < 3.8 ? `translate(${1100} 640) scale(1.4)` : `translate(${x + 190} 640) scale(1.4)`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld16() {
  let layer, bike, pel, letter, painter, title, easel, reflect;
  return {
    id: "w16",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#3b2f24" }));
      easel = el("g");
      easel.appendChild(el("rect", { x: 260, y: 80, width: 1400, height: 860, fill: "#d9c7a0", stroke: "#6b4a2b", "stroke-width": 28 }));
      easel.appendChild(el("rect", { x: 300, y: 120, width: 1320, height: 780, fill: "#8fb7c9" }));
      for (let i = 0; i < 120; i += 1) {
        easel.appendChild(el("ellipse", { cx: 340 + (i * 47) % 1240, cy: 160 + (i * 29) % 700, rx: 18, ry: 8, fill: ["#6a8f3a", "#d9c36a", "#7aa0c4", "#c47a6a", "#e8d7a0"][i % 5], opacity: 0.7, transform: `rotate(${(i * 17) % 50} ${340 + (i * 47) % 1240} ${160 + (i * 29) % 700})` }));
      }
      easel.appendChild(el("path", { d: "M420 700 Q700 640 980 700 T1500 690", fill: "none", stroke: "#6a8f3a", "stroke-width": 18 }));
      easel.appendChild(el("path", { d: "M1100 520 Q1200 420 1320 520", fill: "none", stroke: "#8a6a4a", "stroke-width": 16 }));
      layer.appendChild(easel);
      painter = el("g");
      painter.appendChild(el("circle", { cx: 420, cy: 760, r: 16, fill: "#5a3b20" }));
      painter.appendChild(el("rect", { x: 404, y: 776, width: 32, height: 50, fill: "#c47a6a" }));
      bike = bikeSide({ stroke: "#5a4632", sw: 3 });
      pel = el("g");
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#d9c36a", opacity: 0.85 }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 13, fill: "#e8d7a0" }));
      pel.appendChild(el("path", { d: "M128 -100 L168 -90 L130 -86Z", fill: "#c47a6a" }));
      reflect = el("g", { opacity: 0.35 });
      letter = letterShape({ fill: "#f4efe4", stroke: "#5a4632" });
      title = titleCard("印象派", "Impressionism", { zhFill: "#3b2f24", enFill: "#6b4a2b", panelFill: "rgba(232,215,176,0.75)" });
      layer.appendChild(painter);
      layer.appendChild(reflect);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      const zoom = 1 + Math.min(t, 1.2) * 0.08;
      easel.setAttribute("transform", `translate(${960 - 960 * zoom} ${540 - 540 * zoom}) scale(${zoom})`);
      const x = 520 + t * 140;
      const y = 760 - t * 20;
      bike.setAttribute("transform", `translate(${x} ${y}) scale(1.4)`);
      pel.setAttribute("transform", `translate(${x} ${y}) scale(1.4)`);
      bike.update(t, t > 2.4 && t < 3.4 ? 0 : 1);
      letter.setAttribute("transform", `translate(${x + 180} ${y - 130}) scale(1.3)`);
      reflect.setAttribute("transform", `translate(${x - 40} ${y + 80}) scale(1 -0.4)`);
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld17() {
  let layer, panels, bike, pel, letter, title, pow;
  return {
    id: "w17",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#111" }));
      panels = el("g");
      const boxes = [
        [40, 40, 600, 480],
        [660, 40, 600, 480],
        [1280, 40, 600, 480],
        [40, 540, 900, 500],
        [960, 540, 920, 500],
      ];
      boxes.forEach((b, i) => {
        panels.appendChild(el("rect", { x: b[0], y: b[1], width: b[2], height: b[3], fill: ["#ffe66d", "#fff", "#7afcff", "#ff4d4d", "#fff"][i], stroke: "#111", "stroke-width": 10 }));
      });
      panels.appendChild(el("rect", { x: 80, y: 80, width: 520, height: 400, fill: "url(#halftone)", opacity: 0.25 }));
      layer.appendChild(panels);
      bike = bikeSide({ stroke: "#111", sw: 6 });
      pel = pelicanSilhouette("#111", "#ffe66d");
      letter = letterShape({ fill: "#fff", stroke: "#111", stampFill: "#ff4d4d" });
      pow = el("text", { x: 960, y: 300, "text-anchor": "middle", fill: "#ff4d4d", "font-size": 120, "font-family": "Impact", text: "叮！" });
      title = titleCard("波普艺术", "Pop Art", { zhFill: "#111", enFill: "#ff4d4d", panelFill: "#ffe66d" });
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(pow);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.1 ? "1" : "0");
      const x = 180 + t * 220;
      const y = t < 2 ? 420 : t < 4 ? 860 : 420;
      bike.setAttribute("transform", `translate(${x % 1500} ${y}) scale(1.35)`);
      pel.setAttribute("transform", `translate(${x % 1500} ${y}) scale(1.35)`);
      bike.update(t, 1);
      letter.setAttribute("transform", `translate(${(x % 1500) + 170} ${y - 130}) scale(1.3)`);
      pow.setAttribute("opacity", t > 2.4 && t < 3.3 ? "1" : "0");
      if (t > 3.4) panels.setAttribute("opacity", "0.95");
    },
    unmount() { layer?.remove(); },
  };
}

export function createWorld18() {
  let layer, wall, bike, pel, letter, sprayer, title, tag;
  return {
    id: "w18",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      wall = el("g");
      wall.appendChild(el("rect", { width: 3840, height: 1080, fill: "url(#brick)" }));
      wall.appendChild(el("text", { x: 200, y: 300, fill: "#39ff14", "font-size": 120, "font-family": "Impact", text: "WILD" }));
      wall.appendChild(el("text", { x: 900, y: 500, fill: "#ff4d8d", "font-size": 140, "font-family": "Impact", text: "STYLE" }));
      wall.appendChild(el("text", { x: 1800, y: 360, fill: "#7afcff", "font-size": 110, "font-family": "Impact", text: "MAIL" }));
      wall.appendChild(el("rect", { x: 2400, y: 400, width: 280, height: 420, fill: "#444" }));
      layer.appendChild(wall);
      sprayer = el("g");
      sprayer.appendChild(el("circle", { cx: 0, cy: -40, r: 18, fill: "#111" }));
      sprayer.appendChild(el("rect", { x: -14, y: -22, width: 28, height: 50, fill: "#39ff14" }));
      sprayer.appendChild(el("rect", { x: 16, y: -10, width: 24, height: 10, fill: "#ccc" }));
      bike = bikeSide({ stroke: "#39ff14", sw: 5 });
      pel = el("g", { filter: "url(#spray)" });
      pel.appendChild(el("ellipse", { cx: 58, cy: -78, rx: 34, ry: 22, fill: "#111", stroke: "#39ff14", "stroke-width": 4 }));
      pel.appendChild(el("circle", { cx: 116, cy: -100, r: 13, fill: "#111", stroke: "#39ff14", "stroke-width": 4 }));
      pel.appendChild(el("path", { d: "M128 -100 L170 -90 L130 -86Z", fill: "#ffe66d" }));
      letter = letterShape({ fill: "#f4efe4", stroke: "#111" });
      tag = el("text", { x: 0, y: 0, fill: "#ffe66d", "font-size": 48, "font-family": "Impact", text: "PELICAN" });
      title = titleCard("街头涂鸦", "Graffiti", { zhFill: "#fff", enFill: "#39ff14", panelFill: "rgba(0,0,0,0.45)" });
      layer.appendChild(sprayer);
      layer.appendChild(bike);
      layer.appendChild(pel);
      layer.appendChild(letter);
      layer.appendChild(tag);
      layer.appendChild(title);
    },
    update(t) {
      title.setAttribute("opacity", t < 1.8 ? "1" : "0");
      wall.setAttribute("transform", `translate(${-t * 280} 0)`);
      const x = 520;
      bike.setAttribute("transform", `translate(${x} 820) scale(1.5)`);
      pel.setAttribute("transform", `translate(${x} 820) scale(1.5)`);
      bike.update(t, 1);
      sprayer.setAttribute("transform", `translate(${x + 260 - Math.min(t, 3) * 20} 820) scale(1.4)`);
      letter.setAttribute("transform", `translate(${x + 190} 690) scale(1.3)`);
      tag.setAttribute("transform", `translate(${700 - t * 40} 620)`);
      tag.setAttribute("opacity", t > 3.2 ? "1" : "0");
    },
    unmount() { layer?.remove(); },
  };
}
