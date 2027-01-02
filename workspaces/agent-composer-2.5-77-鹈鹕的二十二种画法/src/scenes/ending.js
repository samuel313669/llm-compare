import { bikeSide, featherMark, letterShape, pelicanSketch, pelicanSilhouette } from "../cast.js";
import { WORLDS } from "../timeline.js";
import { clamp, el, smooth, titleCard } from "../util.js";

const COLORS = ["#c1121f", "#d4af37", "#3a7d44", "#4aa3df", "#f2a0c0", "#ff8fab", "#ff4d8d", "#888", "#3d7ea6", "#8a5a2b", "#f0c000", "#7ec8ff", "#222", "#1d4e89", "#c45c26", "#6a8f3a", "#e23b3b", "#39ff14", "#5b8c3e", "#ff2bd6", "#c9a0ff", "#7dffe0"];

export function createEnding() {
  let layer, bike, pelican, letter, stamps, stampPath, recipient, paper, crowd, postcard, feather, bells;
  return {
    id: "ending",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#f7f3ea" }));
      layer.appendChild(titleCard("片尾 · 送达", "The Letter Arrives", { zhFill: "#222", enFill: "#666", panelFill: "transparent" }));
      bike = bikeSide({ stroke: "#222", sw: 3 });
      pelican = pelicanSketch({ sw: 3 });
      letter = letterShape({ w: 220, h: 150 });
      stamps = el("g");
      stampPath = el("path", { fill: "none", stroke: "#e8c36a", "stroke-width": 3, opacity: 0 });
      letter.appendChild(stampPath);
      WORLDS.forEach((_, i) => {
        const col = i % 6;
        const row = Math.floor(i / 6);
        const s = el("g", { transform: `translate(${-70 + col * 28} ${-40 + row * 28})` });
        s.appendChild(el("circle", { r: 11, fill: "none", stroke: COLORS[i], "stroke-width": 3 }));
        s.appendChild(el("text", { x: 0, y: 4, "text-anchor": "middle", "font-size": 9, fill: COLORS[i], text: String(i + 1) }));
        stamps.appendChild(s);
      });
      recipient = el("text", { x: 0, y: 58, "text-anchor": "middle", fill: "#222", "font-size": 28, "font-family": "Microsoft YaHei", "font-weight": "700", text: "收件人：你" });
      paper = el("g");
      paper.appendChild(el("rect", { x: -180, y: -70, width: 360, height: 160, fill: "#fffdf8", stroke: "#222" }));
      paper.appendChild(el("text", { x: 0, y: 10, "text-anchor": "middle", fill: "#222", "font-size": 28, "font-family": "Microsoft YaHei", text: "一只鹈鹕，二十二种画法。" }));
      crowd = el("g");
      for (let i = 0; i < 22; i += 1) {
        const ang = (i / 22) * Math.PI * 2;
        const x = 960 + Math.cos(ang) * 620;
        const y = 620 + Math.sin(ang) * 260;
        const mini = el("g", { transform: `translate(${x} ${y}) scale(0.42)` });
        mini.appendChild(bikeSide({ stroke: COLORS[i], sw: 4, r: 36 }));
        mini.appendChild(pelicanSilhouette(COLORS[i], "#fff"));
        crowd.appendChild(mini);
      }
      postcard = el("g");
      postcard.appendChild(el("rect", { x: 1480, y: 80, width: 340, height: 210, fill: "#fff", stroke: "#222" }));
      postcard.appendChild(el("text", { x: 1500, y: 118, fill: "#222", "font-size": 20, "font-family": "Microsoft YaHei", text: "回信明信片" }));
      WORLDS.forEach((_, i) => {
        postcard.appendChild(el("rect", { x: 1500 + (i % 11) * 28, y: 140 + Math.floor(i / 11) * 36, width: 22, height: 22, fill: COLORS[i] }));
      });
      feather = featherMark({ fill: "#fff", stroke: "#bbb" });
      bells = el("text", { x: 960, y: 1000, "text-anchor": "middle", fill: "#222", "font-size": 28, "font-family": "Microsoft YaHei", text: "" });
      layer.appendChild(crowd);
      layer.appendChild(bike);
      layer.appendChild(pelican);
      layer.appendChild(letter);
      letter.appendChild(stamps);
      letter.appendChild(recipient);
      layer.appendChild(paper);
      layer.appendChild(postcard);
      layer.appendChild(feather);
      layer.appendChild(bells);
    },
    update(t) {
      const ride = Math.min(t, 3);
      const k = bike.update(ride, t < 3 ? 1 : 0);
      const x = 420 + ride * 160;
      bike.setAttribute("transform", `translate(${x} 780) scale(1.55)`);
      pelican.setAttribute("transform", `translate(${x} 780) scale(1.55)`);
      pelican.updateLegs(k.pedal);
      const zoom = smooth(clamp((t - 2.2) / 1.6));
      letter.setAttribute("transform", `translate(${960} ${500}) scale(${0.55 + zoom * 1.35})`);
      letter.setAttribute("opacity", t > 2 ? "1" : "0");
      const pts = [];
      [...stamps.children].forEach((s, i) => {
        const on = t > 3.2 + i * 0.12;
        s.setAttribute("opacity", on ? "1" : "0.15");
        if (on) {
          const col = i % 6;
          const row = Math.floor(i / 6);
          pts.push(`${-70 + col * 28},${-40 + row * 28}`);
        }
      });
      stampPath.setAttribute("opacity", pts.length > 1 ? String(smooth(clamp((t - 3.6) / 2))) : "0");
      stampPath.setAttribute("d", pts.length > 1 ? `M${pts.join(" L")}` : "");
      stampPath.setAttribute("stroke-dasharray", "8 6");
      stampPath.setAttribute("stroke-dashoffset", String(Math.max(0, 220 - t * 26)));
      recipient.setAttribute("opacity", t > 6.2 ? "1" : "0");
      paper.setAttribute("transform", `translate(960 ${t > 7.2 ? 820 : 980})`);
      paper.setAttribute("opacity", t > 7.2 ? "1" : "0");
      const gather = smooth(clamp((t - 8.2) / 1.6));
      crowd.setAttribute("opacity", String(gather));
      [...crowd.children].forEach((mini, i) => {
        const ang = (i / 22) * Math.PI * 2;
        const x2 = 960 + Math.cos(ang) * (620 - gather * 180);
        const y2 = 640 + Math.sin(ang) * (260 - gather * 40);
        mini.setAttribute("transform", `translate(${x2} ${y2}) scale(0.42)`);
      });
      postcard.setAttribute("opacity", t > 9.2 ? "1" : "0");
      feather.setAttribute("transform", `translate(${x + 70} ${680 - gather * 40})`);
      bells.textContent = t > 11.4 ? "叮铃铃铃——" : "";
      bike.setAttribute("opacity", t > 8.5 ? "0.25" : "1");
      pelican.setAttribute("opacity", t > 8.5 ? "0.25" : "1");
    },
    unmount() {
      layer?.remove();
    },
  };
}
