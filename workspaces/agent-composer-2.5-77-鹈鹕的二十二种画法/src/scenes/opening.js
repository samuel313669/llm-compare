import { bikeSide, featherMark, letterShape, pelicanSketch } from "../cast.js";
import { clamp, el, pulse, smooth, typeSlice } from "../util.js";

export function createOpening() {
  let layer, line1, line2, pelican, bike, letter, feather, cursor;
  return {
    id: "opening",
    mount(root) {
      layer = el("g");
      root.appendChild(layer);
      layer.appendChild(el("rect", { width: 1920, height: 1080, fill: "#f7f3ea" }));
      layer.appendChild(el("rect", { x: 80, y: 70, width: 1760, height: 940, fill: "none", stroke: "#d9d0c1", "stroke-width": 2 }));
      line1 = el("text", { x: 160, y: 180, fill: "#222", "font-size": 42, "font-family": "Consolas, Microsoft YaHei, monospace" });
      cursor = el("rect", { x: 160, y: 148, width: 16, height: 40, fill: "#222" });
      line2 = el("text", { x: 160, y: 250, fill: "#222", "font-size": 42, "font-family": "Microsoft YaHei, sans-serif", "font-weight": "700" });
      layer.appendChild(line1);
      layer.appendChild(cursor);
      layer.appendChild(line2);
      bike = bikeSide({ stroke: "#222", sw: 3.4, spokes: 8 });
      bike.setAttribute("transform", "translate(820 780) scale(1.7)");
      pelican = pelicanSketch({ sw: 3.2 });
      pelican.setAttribute("transform", "translate(820 780) scale(1.7)");
      letter = letterShape();
      feather = featherMark({ fill: "#fff", stroke: "#bbb" });
      layer.appendChild(bike);
      layer.appendChild(pelican);
      layer.appendChild(letter);
      layer.appendChild(feather);
    },
    update(t) {
      const text = "画一只骑自行车的鹈鹕。";
      line1.textContent = typeSlice(text, t, 0.05, 12);
      const shown = line1.textContent.length;
      cursor.setAttribute("x", 160 + shown * 42);
      cursor.setAttribute("opacity", t < 1.2 && Math.floor(t * 4) % 2 === 0 ? "1" : "0");
      const draw = pulse(t, 1.0, 1.1);
      bike.setAttribute("opacity", String(draw));
      pelican.setAttribute("opacity", String(draw));
      const fall = smooth(clamp((t - 2.05) / 0.7));
      letter.setAttribute("transform", `translate(${980} ${180 + fall * 560}) rotate(${(1 - fall) * 18})`);
      letter.setAttribute("opacity", t > 2.0 ? "1" : "0");
      const fFall = smooth(clamp((t - 2.2) / 0.8));
      feather.setAttribute("transform", `translate(${1000} ${140 + fFall * 590}) rotate(${fFall * 40})`);
      feather.setAttribute("opacity", t > 2.15 ? "1" : "0");
      line2.textContent = t >= 3 ? "把这封信送到画风的尽头。" : "";
      const rideT = Math.max(0, t - 3);
      const speed = t >= 3 ? 1 : 0;
      const k = bike.update(rideT, speed);
      pelican.updateLegs(k.pedal);
      const x = 820 + (t >= 3 ? rideT * 90 : 0);
      bike.setAttribute("transform", `translate(${x} ${780 + k.bob}) scale(1.7)`);
      pelican.setAttribute("transform", `translate(${x} ${780 + k.bob}) scale(1.7)`);
      if (t >= 2.75) {
        letter.setAttribute("transform", `translate(${x + 210} ${620 + k.bob}) scale(1.5)`);
        feather.setAttribute("transform", `translate(${x + 228} ${600 + k.bob}) rotate(20) scale(1.4)`);
      }
    },
    unmount() {
      layer?.remove();
    },
  };
}
