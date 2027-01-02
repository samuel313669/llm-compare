import { ScorePlayer, renderScoreWav } from "./audio.js";
import { buildDefs } from "./defs.js";
import { createScenes } from "./scenes/index.js";
import { DURATION, sceneAt } from "./timeline.js";
import { clamp, el, fmtTime } from "./util.js";

const svg = document.getElementById("stage");
const btnPlay = document.getElementById("btn-play");
const seek = document.getElementById("seek");
const timeLabel = document.getElementById("time-label");
const sceneLabel = document.getElementById("scene-label");
const audioHint = document.getElementById("audio-hint");

const scenes = createScenes();
const score = new ScorePlayer();

svg.appendChild(buildDefs());
const root = el("g", { id: "film-root" });
svg.appendChild(root);
const overlay = el("g", { id: "transition" });
const wipe = el("path", {
  d: "M0 1080 L0 1080 L0 1080 Z",
  fill: "#1a3d4f",
  opacity: 0,
});
overlay.appendChild(wipe);
svg.appendChild(overlay);
const feather = el("path", {
  d: "M0 0 C8 -12 10 -22 2 -32 C12 -20 10 -8 0 0Z",
  fill: "#fff",
  stroke: "#ddd",
  "stroke-width": 1.2,
});
svg.appendChild(feather);

let current = -1;
let filmTime = 0;
let playing = true;
let exportMode = false;
let lastWall = performance.now();
let hideTimer = 0;
let seeking = false;

function sceneIndex(info) {
  if (info.kind === "opening") return 0;
  if (info.kind === "ending") return 23;
  return 1 + info.index;
}

function mountScene(idx) {
  if (current === idx) return;
  if (current >= 0) scenes[current].unmount();
  while (root.firstChild) root.removeChild(root.firstChild);
  scenes[idx].mount(root);
  current = idx;
}

function transitionAmount(t) {
  const cuts = [];
  for (let c = 5; c <= 137; c += 6) cuts.push(c);
  let best = 0;
  for (const cut of cuts) {
    const d = Math.abs(t - cut);
    if (d < 0.28) best = Math.max(best, 1 - d / 0.28);
  }
  return best;
}

function render(t) {
  const time = clamp(t, 0, DURATION);
  const info = sceneAt(time);
  mountScene(sceneIndex(info));
  scenes[current].update(info.local, time);
  const wipeAmt = transitionAmount(time);
  const x = -120 + wipeAmt * 2280;
  wipe.setAttribute(
    "d",
    `M${x} 1080 L${x + 420} 1080 L${x - 180} 0 L${x - 600} 0 Z`
  );
  wipe.setAttribute("opacity", String(wipeAmt * 0.88));
  const fx = 1180 + Math.sin(time * 1.7) * 40;
  const fy = 240 + Math.cos(time * 1.3) * 20;
  feather.setAttribute("transform", `translate(${fx} ${fy}) rotate(${time * 20})`);
  feather.setAttribute("opacity", info.kind === "opening" && time < 2.15 ? "0" : "0.9");
  if (!seeking) seek.value = String(time);
  timeLabel.textContent = `${fmtTime(time)} / ${fmtTime(DURATION)}`;
  sceneLabel.textContent = info.name;
}

function setPlaying(next) {
  playing = next;
  btnPlay.textContent = playing ? "暂停" : "播放";
  if (playing) {
    lastWall = performance.now();
    score.play(filmTime).then((ok) => {
      audioHint.classList.toggle("hidden", ok);
    });
  } else {
    score.pause();
  }
}

function seekTo(t, resume = playing) {
  filmTime = clamp(t, 0, DURATION);
  score.stopAll();
  render(filmTime);
  if (resume && !exportMode) score.play(filmTime);
}

function tick(now) {
  if (!exportMode) {
    if (playing) {
      if (score.playing && score.ctx && score.ctx.state === "running") {
        filmTime = score.filmNow();
        score.pump();
      } else {
        filmTime += (now - lastWall) / 1000;
      }
      if (filmTime >= DURATION) {
        filmTime = DURATION;
        setPlaying(false);
      }
    }
    lastWall = now;
    render(filmTime);
  }
  requestAnimationFrame(tick);
}

btnPlay.addEventListener("click", () => setPlaying(!playing));
seek.addEventListener("pointerdown", () => {
  seeking = true;
});
seek.addEventListener("input", () => {
  filmTime = Number(seek.value);
  render(filmTime);
});
seek.addEventListener("change", () => {
  seeking = false;
  seekTo(Number(seek.value), playing);
});

window.addEventListener("keydown", (e) => {
  if (e.code === "Space") {
    e.preventDefault();
    setPlaying(!playing);
  }
  if (e.code === "ArrowRight") seekTo(filmTime + 2);
  if (e.code === "ArrowLeft") seekTo(filmTime - 2);
});

function bumpUi() {
  document.body.classList.remove("hide-ui");
  clearTimeout(hideTimer);
  hideTimer = setTimeout(() => {
    if (!exportMode) document.body.classList.add("hide-ui");
  }, 2200);
}
window.addEventListener("mousemove", bumpUi);
window.addEventListener("mouseleave", () => document.body.classList.add("hide-ui"));
document.getElementById("stage-wrap").addEventListener("click", async () => {
  const ok = await score.ensure();
  audioHint.classList.toggle("hidden", ok);
  if (playing) score.play(filmTime);
});

function waitFrame() {
  return new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
}

window.videoExport = {
  runs: ["film"],
  async begin(name, { fps }) {
    if (name !== "film") throw new Error("unknown run");
    exportMode = true;
    document.body.classList.add("exporting");
    playing = false;
    score.pause();
    filmTime = 0;
    render(0);
    await waitFrame();
    return { frames: Math.round(DURATION * fps) };
  },
  async frame(i) {
    const t = i / (window.videoExport._fps || 60);
    filmTime = t;
    render(t);
    await waitFrame();
  },
  async audio() {
    return renderScoreWav();
  },
  end() {
    exportMode = false;
    document.body.classList.remove("exporting");
    filmTime = 0;
    render(0);
    setPlaying(true);
  },
};

const _begin = window.videoExport.begin;
window.videoExport.begin = async (name, opts) => {
  window.videoExport._fps = opts.fps;
  return _begin(name, opts);
};

render(0);
bumpUi();
setPlaying(true);
requestAnimationFrame(tick);
