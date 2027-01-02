import { bindDashboard } from "./dashboard.js";
import { createRenderer } from "./renderer.js";
import {
  clickApproach,
  createSimulation,
  setFlow,
  setMode,
  setPaused,
  setSpeed,
  snapshot,
  stepSimulation,
} from "./simulation.js";

function boot() {
  const canvas = document.getElementById("scene");
  const sim = createSimulation({ mode: "adaptive", seed: 32 });
  const renderer = createRenderer(canvas);
  let last = performance.now();

  const api = {
    setMode(mode) {
      setMode(sim, mode);
    },
    setFlow(axis, value) {
      setFlow(sim, axis, value);
    },
    setSpeed(speed) {
      setSpeed(sim, speed);
    },
    togglePause() {
      setPaused(sim, !sim.paused);
    },
    clickApproach(approach) {
      clickApproach(sim, approach);
    },
  };

  const dash = bindDashboard(api);

  canvas.addEventListener("click", (event) => {
    const approach = renderer.hitTest(event.clientX, event.clientY);
    if (approach) clickApproach(sim, approach);
  });

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    stepSimulation(sim, dt);
    const snap = snapshot(sim);
    renderer.draw(snap);
    dash.render(snap);
    requestAnimationFrame(frame);
  }

  const snap = snapshot(sim);
  renderer.draw(snap);
  dash.render(snap);
  requestAnimationFrame(frame);
}

if (typeof document !== "undefined") {
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", boot);
  else boot();
}
