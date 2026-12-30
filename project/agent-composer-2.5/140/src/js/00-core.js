(function (global) {
  "use strict";

  const BV = global.BV || (global.BV = {});

  BV.clamp = function (n, a, b) {
    n = Number(n);
    if (!isFinite(n)) n = a;
    return Math.max(a, Math.min(b, n));
  };

  BV.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  BV.midiHz = function (m) {
    return 440 * Math.pow(2, (m - 69) / 12);
  };

  BV.fmtTime = function (sec) {
    sec = Math.max(0, Number(sec) || 0);
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return String(m).padStart(2, "0") + ":" + String(s).padStart(2, "0");
  };

  BV.hashNoise = function (i) {
    let x = Math.imul((i | 0) ^ 0x9e3779b9, 0x85ebca6b);
    x ^= x >>> 13;
    x = Math.imul(x, 0xc2b2ae35);
    x ^= x >>> 16;
    return ((x >>> 0) / 4294967296) * 2 - 1;
  };

  BV.THEMES = {
    cyber: {
      id: "cyber",
      name: "赛博洋红青",
      bg0: "#07060d",
      bg1: "#1a0830",
      accent: "#ff3cac",
      accent2: "#2de2e6",
      accent3: "#7b5cff",
      text: "#f7f1ff",
      glow: "rgba(255,60,172,0.55)"
    },
    sunset: {
      id: "sunset",
      name: "日落金橙",
      bg0: "#140806",
      bg1: "#3a1408",
      accent: "#ff9a3c",
      accent2: "#ffd166",
      accent3: "#ff4d6d",
      text: "#fff4e6",
      glow: "rgba(255,154,60,0.55)"
    },
    aurora: {
      id: "aurora",
      name: "翡翠极光",
      bg0: "#041210",
      bg1: "#06241c",
      accent: "#3dffb0",
      accent2: "#7af0ff",
      accent3: "#b8ff6a",
      text: "#e9fff6",
      glow: "rgba(61,255,176,0.5)"
    },
    mono: {
      id: "mono",
      name: "极简纯白",
      bg0: "#0b0b0d",
      bg1: "#1a1a1e",
      accent: "#f4f4f4",
      accent2: "#c8c8d0",
      accent3: "#8e8e98",
      text: "#ffffff",
      glow: "rgba(255,255,255,0.35)"
    }
  };

  BV.TRACKS = {
    synthwave: {
      id: "synthwave",
      name: "Synthwave",
      title: "Neon Highway",
      artist: "BeatViz Ensemble",
      bpm: 118,
      bars: 16,
      lyrics: [
        { t: 0.0, text: "夜色铺开一条霓虹公路" },
        { t: 4.1, text: "引擎低鸣切开薄雾" },
        { t: 8.2, text: "合成器在天际线燃烧" },
        { t: 12.3, text: "我们把心跳调成一百一八" },
        { t: 16.4, text: "路灯拉成金色的弦" },
        { t: 20.5, text: "贝斯在胸腔里回响" },
        { t: 24.6, text: "别回头 城市正在发光" },
        { t: 28.7, text: "这一圈循环没有终点" }
      ]
    },
    futurebass: {
      id: "futurebass",
      name: "Future Bass",
      title: "Glass Hearts",
      artist: "Pulse District",
      bpm: 140,
      bars: 16,
      lyrics: [
        { t: 0.0, text: "玻璃心脏折射整座城" },
        { t: 3.4, text: "七和弦把夜空切开" },
        { t: 6.8, text: "拍手落在每一次呼吸" },
        { t: 10.2, text: "琶音向上跳进云层" },
        { t: 13.6, text: "我们把副歌开到最大" },
        { t: 17.0, text: "光斑在瞳孔里爆炸" },
        { t: 20.4, text: "别停 再亮一点" },
        { t: 23.8, text: "未来就在这一拍" }
      ]
    },
    lofi: {
      id: "lofi",
      name: "Lo-Fi Chill",
      title: "Rain on Tape",
      artist: "Midnight Room",
      bpm: 85,
      bars: 16,
      lyrics: [
        { t: 0.0, text: "磁带轻轻转过雨夜" },
        { t: 5.6, text: "电钢琴落在窗台" },
        { t: 11.2, text: "黑胶噪点像细小星尘" },
        { t: 16.8, text: "鼓点懒懒地晃了一拍" },
        { t: 22.4, text: "低通把世界调暖" },
        { t: 28.0, text: "你把灯留到很晚" },
        { t: 33.6, text: "这一段循环刚好够想念" },
        { t: 39.2, text: "雨停之前先别说话" }
      ]
    }
  };

  BV.TEMPLATES = [
    { id: "disc", name: "圆形霓虹频谱" },
    { id: "mountains", name: "3D 透视音频山脉" },
    { id: "ocean", name: "粒子波浪海洋" },
    { id: "bars", name: "双侧镜像能量柱" },
    { id: "mandala", name: "音频万花筒曼陀罗" },
    { id: "poster", name: "极简动态歌词海报" }
  ];

  BV.ASPECTS = {
    "16:9": { w: 1280, h: 720 },
    "9:16": { w: 720, h: 1280 },
    "1:1": { w: 1080, h: 1080 }
  };

  BV.state = {
    playing: false,
    muted: false,
    awakened: false,
    trackId: "synthwave",
    localMode: false,
    bpmOffset: 0,
    template: "disc",
    theme: "cyber",
    aspect: "16:9",
    particles: 1,
    smoothness: 0.72,
    glow: 1,
    punch: 1,
    title: "Neon Highway",
    artist: "BeatViz Ensemble",
    lyrics: BV.TRACKS.synthwave.lyrics.slice(),
    currentTime: 0,
    duration: 0,
    beatFlash: 0,
    recording: false,
    recSeconds: 0,
    pure: false
  };

  BV.coverCanvas = document.createElement("canvas");
  BV.coverCanvas.width = 512;
  BV.coverCanvas.height = 512;
  BV.coverImage = null;
  BV.bgImage = null;

  BV.theme = function () {
    return BV.THEMES[BV.state.theme] || BV.THEMES.cyber;
  };

  BV.track = function () {
    return BV.TRACKS[BV.state.trackId] || BV.TRACKS.synthwave;
  };

  BV.currentBpm = function () {
    if (BV.state.localMode) return BV.track().bpm + BV.state.bpmOffset;
    return BV.track().bpm + BV.state.bpmOffset;
  };

  BV.loopDuration = function () {
    const bpm = Math.max(40, BV.currentBpm());
    return BV.track().bars * 4 * 60 / bpm;
  };

  BV.parseLyrics = function (text) {
    const lines = String(text || "").split(/\r?\n/);
    const out = [];
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;
      const m = line.match(/^\[(\d{1,2}):(\d{2})(?:\.(\d{1,3}))?\]\s*(.+)$/);
      if (m) {
        const ms = m[3] ? Number(("0." + m[3])) : 0;
        out.push({ t: Number(m[1]) * 60 + Number(m[2]) + ms, text: m[4] });
      } else {
        out.push({ t: out.length * 4, text: line });
      }
    }
    out.sort(function (a, b) { return a.t - b.t; });
    return out;
  };

  BV.formatLyrics = function (cues) {
    return (cues || []).map(function (c) {
      const m = Math.floor(c.t / 60);
      const s = c.t - m * 60;
      const whole = Math.floor(s);
      const frac = Math.round((s - whole) * 100);
      return "[" + String(m).padStart(2, "0") + ":" + String(whole).padStart(2, "0") + "." + String(frac).padStart(2, "0") + "] " + c.text;
    }).join("\n");
  };

  BV.lyricAt = function (time) {
    const cues = BV.state.lyrics || [];
    if (!cues.length) return { index: -1, current: null, prev: null, next: null, progress: 0 };
    let idx = 0;
    for (let i = 0; i < cues.length; i++) {
      if (time >= cues[i].t) idx = i;
    }
    const current = cues[idx];
    const next = cues[idx + 1] || null;
    const prev = idx > 0 ? cues[idx - 1] : null;
    const end = next ? next.t : current.t + 4;
    const progress = BV.clamp((time - current.t) / Math.max(0.2, end - current.t), 0, 1);
    return { index: idx, current: current, prev: prev, next: next, progress: progress };
  };

  BV.drawCoverArt = function (kind) {
    const c = BV.coverCanvas;
    const g = c.getContext("2d");
    const th = BV.theme();
    const w = c.width;
    const h = c.height;
    g.clearRect(0, 0, w, h);
    const grd = g.createRadialGradient(w * 0.5, h * 0.42, 20, w * 0.5, h * 0.5, w * 0.62);
    grd.addColorStop(0, th.accent);
    grd.addColorStop(0.45, th.bg1);
    grd.addColorStop(1, th.bg0);
    g.fillStyle = grd;
    g.fillRect(0, 0, w, h);

    g.save();
    g.translate(w / 2, h / 2);
    for (let i = 0; i < 18; i++) {
      g.rotate(Math.PI / 9);
      g.strokeStyle = i % 2 ? th.accent2 : th.accent;
      g.globalAlpha = 0.18 + (i % 5) * 0.05;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(40, 0);
      g.lineTo(230, 0);
      g.stroke();
    }
    g.restore();

    g.globalAlpha = 1;
    g.strokeStyle = th.accent2;
    g.lineWidth = 10;
    g.beginPath();
    g.arc(w / 2, h / 2, 168, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = "#09070f";
    g.beginPath();
    g.arc(w / 2, h / 2, 46, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = th.accent;
    g.beginPath();
    g.arc(w / 2, h / 2, 16, 0, Math.PI * 2);
    g.fill();

    g.fillStyle = th.text;
    g.font = "700 36px Segoe UI, sans-serif";
    g.textAlign = "center";
    const label = kind === "futurebass" ? "FUTURE" : kind === "lofi" ? "LO-FI" : "SYNTH";
    g.fillText(label, w / 2, h - 54);
    BV.coverImage = null;
  };

  BV.applyThemeCss = function () {
    const th = BV.theme();
    const r = document.documentElement;
    r.style.setProperty("--accent", th.accent);
    r.style.setProperty("--accent-2", th.accent2);
    r.style.setProperty("--accent-3", th.accent3);
    r.style.setProperty("--text", th.text);
    r.style.setProperty("--bg", th.bg0);
  };
})(window);
