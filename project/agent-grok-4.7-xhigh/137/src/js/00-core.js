(function (global) {
  "use strict";

  const CF = global.CF || {};
  global.CF = CF;

  CF.clamp = function (n, a, b) {
    return Math.max(a, Math.min(b, n));
  };

  CF.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  CF.uid = function () {
    CF._uid = (CF._uid || 1) + 1;
    return "c" + CF._uid.toString(36) + Math.random().toString(36).slice(2, 6);
  };

  CF.roundMs = function (t) {
    return Math.round(t * 1000) / 1000;
  };

  CF.formatClock = function (t) {
    t = Math.max(0, t || 0);
    const m = Math.floor(t / 60);
    const s = t - m * 60;
    return String(m).padStart(2, "0") + ":" + s.toFixed(2).padStart(5, "0");
  };

  CF.downloadBlob = function (blob, filename) {
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () {
      URL.revokeObjectURL(a.href);
      a.remove();
    }, 800);
  };

  CF.downloadText = function (text, filename, mime) {
    CF.downloadBlob(new Blob([text], { type: mime || "text/plain;charset=utf-8" }), filename);
  };

  function W(text, start, end, highlight) {
    return { text: text, start: start, end: end, highlight: !!highlight, lang: "zh" };
  }

  function cue(id, start, end, zh, en, words) {
    return { id: id, start: start, end: end, zh: zh, en: en, words: words };
  }

  CF.DEMO_CUES = [
    cue("d1", 0.00, 2.40, "欢迎来到未来实验室", "Welcome to the Future Lab", [
      W("欢迎", 0.00, 0.52, false), W("来到", 0.52, 1.05, false),
      W("未来", 1.05, 1.70, true), W("实验室", 1.70, 2.40, true)
    ]),
    cue("d2", 2.50, 5.05, "今天我们聊一个正在改写世界的技术", "Today we talk about a tech rewriting the world", [
      W("今天", 2.50, 2.82, false), W("我们", 2.82, 3.12, false), W("聊", 3.12, 3.32, false),
      W("一个", 3.32, 3.58, false), W("正在", 3.58, 3.88, false), W("改写", 3.88, 4.28, true),
      W("世界", 4.28, 4.62, false), W("的", 4.62, 4.78, false), W("技术", 4.78, 5.05, true)
    ]),
    cue("d3", 5.15, 7.40, "人工智能不再只是科幻", "Artificial intelligence is no longer sci-fi", [
      W("人工", 5.15, 5.55, false), W("智能", 5.55, 6.05, true), W("不再", 6.05, 6.42, false),
      W("只是", 6.42, 6.82, false), W("科幻", 6.82, 7.40, false)
    ]),
    cue("d4", 7.50, 9.80, "它已经走进每一块屏幕", "It has already entered every screen", [
      W("它", 7.50, 7.78, false), W("已经", 7.78, 8.18, false), W("走进", 8.18, 8.58, false),
      W("每一块", 8.58, 9.18, false), W("屏幕", 9.18, 9.80, true)
    ]),
    cue("d5", 9.90, 12.20, "从语音助手到自动驾驶", "From voice assistants to autonomous driving", [
      W("从", 9.90, 10.12, false), W("语音", 10.12, 10.52, false), W("助手", 10.52, 10.92, false),
      W("到", 10.92, 11.12, false), W("自动", 11.12, 11.62, true), W("驾驶", 11.62, 12.20, true)
    ]),
    cue("d6", 12.30, 14.60, "机器开始理解我们的语言", "Machines are starting to understand our language", [
      W("机器", 12.30, 12.72, false), W("开始", 12.72, 13.10, false), W("理解", 13.10, 13.58, true),
      W("我们", 13.58, 13.92, false), W("的", 13.92, 14.10, false), W("语言", 14.10, 14.60, false)
    ]),
    cue("d7", 14.70, 17.05, "但真正的突破才刚刚开始", "But the real breakthrough is just beginning", [
      W("但", 14.70, 14.92, false), W("真正", 14.92, 15.32, false), W("的", 15.32, 15.48, false),
      W("突破", 15.48, 16.05, true), W("才", 16.05, 16.28, false), W("刚刚", 16.28, 16.62, false),
      W("开始", 16.62, 17.05, false)
    ]),
    cue("d8", 17.15, 19.55, "多模态模型正在学会看与听", "Multimodal models are learning to see and hear", [
      W("多模态", 17.15, 17.75, true), W("模型", 17.75, 18.15, false), W("正在", 18.15, 18.50, false),
      W("学会", 18.50, 18.88, false), W("看", 18.88, 19.12, false), W("与", 19.12, 19.28, false),
      W("听", 19.28, 19.55, false)
    ]),
    cue("d9", 19.65, 22.05, "创作者获得了前所未有的超能力", "Creators gained unprecedented superpowers", [
      W("创作者", 19.65, 20.20, true), W("获得", 20.20, 20.52, false), W("了", 20.52, 20.68, false),
      W("前所未有", 20.68, 21.28, false), W("的", 21.28, 21.44, false), W("超能力", 21.44, 22.05, true)
    ]),
    cue("d10", 22.15, 24.55, "一条字幕就能点燃整段视频", "One caption can ignite the whole video", [
      W("一条", 22.15, 22.48, false), W("字幕", 22.48, 22.95, true), W("就能", 22.95, 23.28, false),
      W("点燃", 23.28, 23.72, true), W("整段", 23.72, 24.10, false), W("视频", 24.10, 24.55, false)
    ]),
    cue("d11", 24.65, 27.25, "节奏、情绪、高光，全部卡在每一个字上", "Rhythm, emotion, highlights, locked to every word", [
      W("节奏", 24.65, 25.10, true), W("情绪", 25.15, 25.58, true), W("高光", 25.63, 26.08, true),
      W("全部", 26.12, 26.42, false), W("卡在", 26.42, 26.72, false), W("每一个", 26.72, 27.02, false),
      W("字上", 27.02, 27.25, false)
    ]),
    cue("d12", 27.35, 29.85, "现在，轮到你来导演这场视觉盛宴", "Now it is your turn to direct this visual feast", [
      W("现在", 27.35, 27.72, false), W("轮到", 27.78, 28.10, false), W("你", 28.10, 28.32, true),
      W("来", 28.32, 28.48, false), W("导演", 28.48, 28.88, true), W("这场", 28.88, 29.18, false),
      W("视觉", 29.18, 29.50, false), W("盛宴", 29.50, 29.85, true)
    ])
  ];

  CF.state = {
    duration: 30,
    currentTime: 0,
    playing: false,
    aspect: "9:16",
    template: "mrbeast",
    safeZone: true,
    zoom: 1,
    scroll: 0,
    selectedId: "d1",
    volume: 0.9,
    style: {
      fontSize: 58,
      posY: 0.62,
      primary: "#ffffff",
      highlight: "#ffe14a",
      stroke: 8,
      shadow: 14,
      capsule: true
    },
    media: { kind: "demo", name: "CaptionFlow Demo", videoEl: null, image: null },
    cues: []
  };

  CF.cloneCues = function (cues) {
    return JSON.parse(JSON.stringify(cues || []));
  };

  CF.getCues = function () {
    return CF.state.cues;
  };

  CF.setCues = function (cues) {
    CF.state.cues = cues || [];
    if (CF.state.cues.length && !CF.state.cues.some(function (c) { return c.id === CF.state.selectedId; })) {
      CF.state.selectedId = CF.state.cues[0].id;
    }
    if (typeof CF.renderCueList === "function") CF.renderCueList();
    if (typeof CF.drawTimeline === "function") CF.drawTimeline();
    if (typeof CF.renderFrame === "function") CF.renderFrame(CF.state.currentTime);
  };

  CF.findCue = function (id) {
    return CF.state.cues.find(function (c) { return c.id === id; }) || null;
  };

  CF.selectedCue = function () {
    return CF.findCue(CF.state.selectedId) || CF.state.cues[0] || null;
  };

  CF.loadDemoData = function () {
    CF.state.duration = 30;
    CF.state.currentTime = 0;
    CF.state.playing = false;
    CF.state.media = { kind: "demo", name: "CaptionFlow Demo", videoEl: null, image: null };
    CF.state.cues = CF.cloneCues(CF.DEMO_CUES);
    CF.state.selectedId = CF.state.cues[0].id;
  };

  CF.loadDemoData();
})(window);
