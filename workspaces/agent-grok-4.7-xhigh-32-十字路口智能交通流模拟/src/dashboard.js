import { drawQueueChart } from "./renderer.js";

function $(id) {
  return document.getElementById(id);
}

export function bindDashboard(simApi) {
  const els = {
    throughput: $("metricThroughput"),
    queue: $("metricQueue"),
    wait: $("metricWait"),
    clock: $("metricClock"),
    phase: $("metricPhase"),
    modeFixed: $("modeFixed"),
    modeAdaptive: $("modeAdaptive"),
    flowEW: $("flowEW"),
    flowNS: $("flowNS"),
    flowEWVal: $("flowEWVal"),
    flowNSVal: $("flowNSVal"),
    pause: $("btnPause"),
    chart: $("queueChart"),
    speedButtons: [...document.querySelectorAll("[data-speed]")],
    lightButtons: [...document.querySelectorAll("[data-approach]")],
  };

  els.modeFixed.addEventListener("click", () => simApi.setMode("fixed"));
  els.modeAdaptive.addEventListener("click", () => simApi.setMode("adaptive"));
  els.pause.addEventListener("click", () => simApi.togglePause());
  els.flowEW.addEventListener("input", () => simApi.setFlow("EW", Number(els.flowEW.value)));
  els.flowNS.addEventListener("input", () => simApi.setFlow("NS", Number(els.flowNS.value)));
  for (const btn of els.speedButtons) {
    btn.addEventListener("click", () => simApi.setSpeed(Number(btn.dataset.speed)));
  }
  for (const btn of els.lightButtons) {
    btn.addEventListener("click", () => simApi.clickApproach(btn.dataset.approach));
  }

  window.addEventListener("keydown", (event) => {
    if (event.code === "Space") {
      event.preventDefault();
      simApi.togglePause();
    }
    if (event.key === "1") simApi.setSpeed(1);
    if (event.key === "2") simApi.setSpeed(2);
    if (event.key === "4") simApi.setSpeed(4);
  });

  return {
    render(snap) {
      els.throughput.textContent = String(snap.metrics.throughput);
      els.queue.textContent = String(snap.metrics.queue);
      els.wait.textContent = snap.metrics.avgWait.toFixed(1);
      els.clock.textContent = `${snap.time.toFixed(1)}s`;
      els.phase.textContent = `${snap.phase} / ${snap.stage}`;
      els.flowEWVal.textContent = `${snap.flow.EW.toFixed(2)}×`;
      els.flowNSVal.textContent = `${snap.flow.NS.toFixed(2)}×`;
      els.modeFixed.classList.toggle("active", snap.mode === "fixed");
      els.modeAdaptive.classList.toggle("active", snap.mode === "adaptive");
      els.pause.textContent = snap.paused ? "继续" : "暂停";
      for (const btn of els.speedButtons) {
        btn.classList.toggle("active", Number(btn.dataset.speed) === snap.speed);
      }
      drawQueueChart(els.chart, snap.metrics.history);
    },
  };
}
