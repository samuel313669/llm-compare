const JACK_DEFS = [
  { id: "vco.voct", mod: "vco", dir: "in", type: "pitch", label: "V/OCT", desc: "1V/Oct 音高控制电压" },
  { id: "vco.fm", mod: "vco", dir: "in", type: "mod", label: "FM", desc: "线性/指数调频 CV" },
  { id: "vco.pwm", mod: "vco", dir: "in", type: "mod", label: "PWM", desc: "脉宽调制 CV" },
  { id: "vco.osc1", mod: "vco", dir: "out", type: "audio", label: "OSC1", desc: "主振荡器音频输出" },
  { id: "vco.osc2", mod: "vco", dir: "out", type: "audio", label: "OSC2", desc: "副振荡器音频输出" },
  { id: "vco.mix", mod: "vco", dir: "out", type: "audio", label: "MIX", desc: "双振荡混合输出" },

  { id: "lfo.clk", mod: "lfo", dir: "in", type: "gate", label: "CLK", desc: "LFO 同步复位触发" },
  { id: "lfo.bi", mod: "lfo", dir: "out", type: "mod", label: "BI ±", desc: "双极调制信号 (-1..+1)" },
  { id: "lfo.uni", mod: "lfo", dir: "out", type: "mod", label: "UNI +", desc: "单极调制信号 (0..+1)" },

  { id: "noise.trig", mod: "noise", dir: "in", type: "gate", label: "TRIG", desc: "外部采样时钟触发" },
  { id: "noise.in", mod: "noise", dir: "in", type: "mod", label: "S/IN", desc: "采样信号源(默认白噪)" },
  { id: "noise.white", mod: "noise", dir: "out", type: "audio", label: "WHT", desc: "白噪声输出" },
  { id: "noise.pink", mod: "noise", dir: "out", type: "audio", label: "PNK", desc: "粉红噪声输出" },
  { id: "noise.sh", mod: "noise", dir: "out", type: "pitch", label: "S/H", desc: "阶梯随机保持 CV" },

  { id: "vcf.in", mod: "vcf", dir: "in", type: "audio", label: "IN", desc: "滤波器音频输入" },
  { id: "vcf.cut", mod: "vcf", dir: "in", type: "mod", label: "CUT", desc: "截止频率 CV 调制" },
  { id: "vcf.env", mod: "vcf", dir: "in", type: "mod", label: "ENV", desc: "包络/重音扫频 CV" },
  { id: "vcf.res", mod: "vcf", dir: "in", type: "mod", label: "RES", desc: "共振峰动态 CV" },
  { id: "vcf.out", mod: "vcf", dir: "out", type: "audio", label: "OUT", desc: "24dB 滤波输出" },

  { id: "env.gate", mod: "env", dir: "in", type: "gate", label: "GATE", desc: "门控触发输入" },
  { id: "env.out", mod: "env", dir: "out", type: "mod", label: "ENV", desc: "正向包络 CV" },
  { id: "env.inv", mod: "env", dir: "out", type: "mod", label: "INV", desc: "反相包络 CV" },

  { id: "vca.in1", mod: "vca", dir: "in", type: "audio", label: "IN1", desc: "主通道 1 输入" },
  { id: "vca.in2", mod: "vca", dir: "in", type: "audio", label: "IN2", desc: "副通道 2 输入" },
  { id: "vca.cv", mod: "vca", dir: "in", type: "mod", label: "CV", desc: "VCA 振幅控制 CV" },
  { id: "vca.fxRet", mod: "vca", dir: "in", type: "audio", label: "RET", desc: "效果器返回输入" },
  { id: "vca.toFx", mod: "vca", dir: "out", type: "audio", label: "SEND", desc: "效果器发送输出" },
  { id: "vca.main", mod: "vca", dir: "out", type: "audio", label: "MAIN", desc: "主总线监听输出" },

  { id: "seq.clkIn", mod: "seq", dir: "in", type: "gate", label: "CLK IN", desc: "外部时钟输入" },
  { id: "seq.clk", mod: "seq", dir: "out", type: "gate", label: "CLK", desc: "内部时钟脉冲" },
  { id: "seq.pitch", mod: "seq", dir: "out", type: "pitch", label: "PITCH", desc: "量化音高 1V/Oct" },
  { id: "seq.gate", mod: "seq", dir: "out", type: "gate", label: "GATE", desc: "步进门控脉冲" },
  { id: "seq.accent", mod: "seq", dir: "out", type: "mod", label: "ACCENT", desc: "酸性重音调制 CV" },

  { id: "fx.in", mod: "fx", dir: "in", type: "audio", label: "IN", desc: "效果器音频输入" },
  { id: "fx.timeCv", mod: "fx", dir: "in", type: "mod", label: "T/CV", desc: "延迟时间 CV" },
  { id: "fx.mixCv", mod: "fx", dir: "in", type: "mod", label: "M/CV", desc: "干湿比调制 CV" },
  { id: "fx.outL", mod: "fx", dir: "out", type: "audio", label: "OUT L", desc: "左声道立体声输出" },
  { id: "fx.outR", mod: "fx", dir: "out", type: "audio", label: "OUT R", desc: "右声道立体声输出" },

  { id: "scope.chA", mod: "scope", dir: "in", type: "audio", label: "CH A", desc: "示波器主通道 A" },
  { id: "scope.chB", mod: "scope", dir: "in", type: "audio", label: "CH B", desc: "示波器副通道 B (XY)" },
  { id: "scope.trig", mod: "scope", dir: "in", type: "gate", label: "TRIG", desc: "外部同步触发输入" },
];

const JACK_MAP = Object.fromEntries(JACK_DEFS.map((j) => [j.id, j]));

const TYPE_COLOR = {
  audio: "#f5a623",
  pitch: "#22d3ee",
  gate: "#f43f8e",
  mod: "#34d399",
};

const KNOB_SPECS = {
  osc1Coarse: { container: "knobs-vco1", label: "COARSE", min: -12, max: 24, def: 0, step: 1, color: "#f5a623", fmt: (v) => `${v >= 0 ? "+" : ""}${Math.round(v)}st` },
  osc1Fine: { container: "knobs-vco1", label: "FINE", min: -100, max: 100, def: 0, step: 1, color: "#f5a623", fmt: (v) => `${v >= 0 ? "+" : ""}${Math.round(v)}¢` },
  osc1Pwm: { container: "knobs-vco1", label: "PWM", min: 0.1, max: 0.9, def: 0.5, step: 0.01, color: "#34d399", fmt: (v) => `${Math.round(v * 100)}%` },
  osc1Lvl: { container: "knobs-vco1", label: "LEVEL", min: 0, max: 1, def: 0.9, step: 0.01, color: "#f5a623", fmt: (v) => `${Math.round(v * 100)}%` },

  osc2Coarse: { container: "knobs-vco2", label: "COARSE", min: -12, max: 36, def: 0, step: 1, color: "#f5a623", fmt: (v) => `${v >= 0 ? "+" : ""}${Math.round(v)}st` },
  osc2Detune: { container: "knobs-vco2", label: "DETUNE", min: -50, max: 50, def: 7, step: 1, color: "#22d3ee", fmt: (v) => `${v >= 0 ? "+" : ""}${Math.round(v)}¢` },
  fmAmt: { container: "knobs-vco2", label: "FM AMT", min: 0, max: 1, def: 0.12, step: 0.01, color: "#34d399", fmt: (v) => `${Math.round(v * 100)}%` },
  osc2Lvl: { container: "knobs-vco2", label: "LEVEL", min: 0, max: 1, def: 0.35, step: 0.01, color: "#f5a623", fmt: (v) => `${Math.round(v * 100)}%` },

  lfoRate: { container: "knobs-lfo", label: "RATE", min: 0.05, max: 20, def: 1.6, step: 0.05, exp: true, color: "#34d399", fmt: (v) => (v < 10 ? `${v.toFixed(2)}Hz` : `${v.toFixed(1)}Hz`) },
  lfoDepth: { container: "knobs-lfo", label: "DEPTH", min: 0, max: 1, def: 0.65, step: 0.01, color: "#34d399", fmt: (v) => `${Math.round(v * 100)}%` },
  lfoBias: { container: "knobs-lfo", label: "OFFSET", min: -1, max: 1, def: 0, step: 0.01, color: "#34d399", fmt: (v) => `${v >= 0 ? "+" : ""}${v.toFixed(2)}` },
  lfoShape: { container: "knobs-lfo", label: "SLEW", min: 0, max: 1, def: 0.1, step: 0.01, color: "#34d399", fmt: (v) => `${Math.round(v * 100)}%` },

  shRate: { container: "knobs-noise", label: "RATE", min: 0.2, max: 16, def: 2.5, step: 0.1, exp: true, color: "#22d3ee", fmt: (v) => `${v.toFixed(1)}Hz` },
  shSlew: { container: "knobs-noise", label: "SLEW", min: 0, max: 1, def: 0.15, step: 0.01, color: "#22d3ee", fmt: (v) => `${Math.round(v * 100)}%` },
  noiseLvl: { container: "knobs-noise", label: "NOISE", min: 0, max: 1, def: 0.55, step: 0.01, color: "#f5a623", fmt: (v) => `${Math.round(v * 100)}%` },
  shAmt: { container: "knobs-noise", label: "S/H AMT", min: 0, max: 1, def: 0.65, step: 0.01, color: "#22d3ee", fmt: (v) => `${Math.round(v * 100)}%` },

  vcfCutoff: { container: "knobs-vcf-top", size: "lg", label: "CUTOFF", min: 60, max: 12000, def: 460, step: 1, exp: true, color: "#f5a623", fmt: (v) => (v >= 1000 ? `${(v / 1000).toFixed(2)}k` : `${Math.round(v)}Hz`) },
  vcfReso: { container: "knobs-vcf-top", size: "lg", label: "RESO", min: 0, max: 0.96, def: 0.78, step: 0.01, color: "#ef4444", fmt: (v) => `${Math.round(v * 100)}%` },
  vcfDrive: { container: "knobs-vcf-bot", size: "sm", label: "DRIVE", min: 0, max: 1, def: 0.45, step: 0.01, color: "#f97316", fmt: (v) => `${Math.round(v * 100)}%` },
  vcfEnvAmt: { container: "knobs-vcf-bot", size: "sm", label: "ENV AMT", min: -1, max: 1, def: 0.72, step: 0.01, color: "#f43f8e", fmt: (v) => `${v >= 0 ? "+" : ""}${Math.round(v * 100)}%` },
  vcfCvAmt: { container: "knobs-vcf-bot", size: "sm", label: "CV AMT", min: 0, max: 1, def: 0.5, step: 0.01, color: "#34d399", fmt: (v) => `${Math.round(v * 100)}%` },

  envA: { container: "knobs-env", label: "ATK", min: 0.002, max: 2.5, def: 0.005, step: 0.002, exp: true, color: "#f43f8e", fmt: (v) => (v < 1 ? `${Math.round(v * 1000)}ms` : `${v.toFixed(2)}s`) },
  envD: { container: "knobs-env", label: "DEC", min: 0.02, max: 3.0, def: 0.24, step: 0.01, exp: true, color: "#f43f8e", fmt: (v) => (v < 1 ? `${Math.round(v * 1000)}ms` : `${v.toFixed(2)}s`) },
  envS: { container: "knobs-env", label: "SUS", min: 0, max: 1, def: 0.14, step: 0.01, color: "#f43f8e", fmt: (v) => `${Math.round(v * 100)}%` },
  envR: { container: "knobs-env", label: "REL", min: 0.02, max: 4.0, def: 0.18, step: 0.01, exp: true, color: "#f43f8e", fmt: (v) => (v < 1 ? `${Math.round(v * 1000)}ms` : `${v.toFixed(2)}s`) },

  vcaIn1: { container: "knobs-vca", label: "CH 1", min: 0, max: 1, def: 0.88, step: 0.01, color: "#f5a623", fmt: (v) => `${Math.round(v * 100)}%` },
  vcaIn2: { container: "knobs-vca", label: "CH 2", min: 0, max: 1, def: 0.3, step: 0.01, color: "#f5a623", fmt: (v) => `${Math.round(v * 100)}%` },
  vcaCv: { container: "knobs-vca", label: "CV AMT", min: 0, max: 1, def: 0.85, step: 0.01, color: "#34d399", fmt: (v) => `${Math.round(v * 100)}%` },
  vcaBias: { container: "knobs-vca", label: "DRONE", min: 0, max: 1, def: 0.08, step: 0.01, color: "#f5a623", fmt: (v) => `${Math.round(v * 100)}%` },

  bpm: { container: "knobs-seq", size: "sm", label: "BPM", min: 40, max: 200, def: 126, step: 1, color: "#f5a623", fmt: (v) => `${Math.round(v)}` },
  swing: { container: "knobs-seq", size: "sm", label: "SWING", min: 0, max: 0.6, def: 0.18, step: 0.01, color: "#22d3ee", fmt: (v) => `${Math.round(v * 100)}%` },
  gateLen: { container: "knobs-seq", size: "sm", label: "GATE", min: 0.15, max: 0.95, def: 0.52, step: 0.01, color: "#f43f8e", fmt: (v) => `${Math.round(v * 100)}%` },

  dlyTime: { container: "knobs-dly", label: "TIME", min: 0.04, max: 0.9, def: 0.24, step: 0.01, color: "#34d399", fmt: (v) => `${Math.round(v * 1000)}ms` },
  dlyFdbk: { container: "knobs-dly", label: "FDBK", min: 0, max: 0.88, def: 0.42, step: 0.01, color: "#34d399", fmt: (v) => `${Math.round(v * 100)}%` },
  dlyDamp: { container: "knobs-dly", label: "DAMP", min: 400, max: 10000, def: 3200, step: 50, exp: true, color: "#34d399", fmt: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`) },
  dlyMix: { container: "knobs-dly", label: "MIX", min: 0, max: 1, def: 0.28, step: 0.01, color: "#f5a623", fmt: (v) => `${Math.round(v * 100)}%` },

  revSize: { container: "knobs-rev", label: "SIZE", min: 0.1, max: 1, def: 0.42, step: 0.01, color: "#22d3ee", fmt: (v) => `${Math.round(v * 100)}%` },
  revDecay: { container: "knobs-rev", label: "DECAY", min: 0.1, max: 1, def: 0.36, step: 0.01, color: "#22d3ee", fmt: (v) => `${Math.round(v * 100)}%` },
  revTone: { container: "knobs-rev", label: "TONE", min: 500, max: 12000, def: 4800, step: 50, exp: true, color: "#22d3ee", fmt: (v) => (v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`) },
  revMix: { container: "knobs-rev", label: "MIX", min: 0, max: 1, def: 0.22, step: 0.01, color: "#f5a623", fmt: (v) => `${Math.round(v * 100)}%` },

  scopeTime: { container: "knobs-scope", label: "TIME", min: 0.25, max: 4, def: 1.2, step: 0.05, exp: true, color: "#34d399", fmt: (v) => `${v.toFixed(2)}x` },
  scopeGain: { container: "knobs-scope", label: "GAIN", min: 0.4, max: 3.0, def: 1.15, step: 0.05, color: "#34d399", fmt: (v) => `${v.toFixed(2)}x` },
  scopePersist: { container: "knobs-scope", label: "GLOW", min: 0, max: 0.9, def: 0.35, step: 0.05, color: "#22d3ee", fmt: (v) => `${Math.round(v * 100)}%` },
};

const SCALES = {
  acid: [0, 3, 5, 7, 10, 12, 15, 19],
  minor: [0, 2, 3, 5, 7, 8, 10, 12],
  penta: [0, 3, 5, 7, 10, 12, 15, 17],
  chrom: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
};

const KEY_TO_SEMI = {
  a: 0, w: 1, s: 2, e: 3, d: 4, f: 5, t: 6, g: 7, y: 8, h: 9, u: 10, j: 11, k: 12, o: 13, l: 14,
};

function clone(v) {
  return JSON.parse(JSON.stringify(v));
}

function defaultSteps(seed) {
  return seed.map((s) => ({ p: s.p, g: s.g, s: s.s, a: s.a }));
}

const PRESETS = {
  acid: {
    badge: "BERLIN ACID",
    name: "柏林酸线",
    desc: "锯齿波主振荡 → 高共振24dB梯形低通，包络扫频结合16步重音滑音音序与短延迟，呈现经典303酸性咆哮。",
    switches: {
      osc1Wave: "sawtooth", osc2Wave: "square", osc1Oct: -1, osc2Oct: 0,
      lfoWave: "sine", lfoSync: false, lfoDiv: "2",
      vcfMode: "lowpass", seqRunning: true, seqLen: 16, seqScale: "acid",
      dlySync: true, revType: "hall", scopeMode: "wave", trigLock: true,
    },
    knobs: {
      osc1Coarse: 0, osc1Fine: 0, osc1Pwm: 0.48, osc1Lvl: 0.92,
      osc2Coarse: 0, osc2Detune: 6, fmAmt: 0.08, osc2Lvl: 0.28,
      lfoRate: 0.85, lfoDepth: 0.55, lfoBias: 0, lfoShape: 0.1,
      shRate: 3.0, shSlew: 0.05, noiseLvl: 0.25, shAmt: 0.4,
      vcfCutoff: 380, vcfReso: 0.82, vcfDrive: 0.52, vcfEnvAmt: 0.84, vcfCvAmt: 0.45,
      envA: 0.004, envD: 0.22, envS: 0.10, envR: 0.16,
      vcaIn1: 0.9, vcaIn2: 0.2, vcaCv: 0.9, vcaBias: 0.06,
      bpm: 128, swing: 0.22, gateLen: 0.54,
      dlyTime: 0.23, dlyFdbk: 0.44, dlyDamp: 3000, dlyMix: 0.30,
      revSize: 0.36, revDecay: 0.30, revTone: 4200, revMix: 0.16,
      scopeTime: 1.25, scopeGain: 1.15, scopePersist: 0.35,
    },
    steps: defaultSteps([
      { p: 0, g: 1, s: 0, a: 1 }, { p: 0, g: 1, s: 0, a: 0 }, { p: 5, g: 1, s: 1, a: 0 }, { p: 7, g: 1, s: 0, a: 1 },
      { p: 0, g: 1, s: 0, a: 0 }, { p: 3, g: 0, s: 0, a: 0 }, { p: 5, g: 1, s: 0, a: 1 }, { p: 0, g: 1, s: 1, a: 0 },
      { p: 7, g: 1, s: 0, a: 1 }, { p: 5, g: 1, s: 0, a: 0 }, { p: 3, g: 1, s: 1, a: 0 }, { p: 0, g: 1, s: 0, a: 0 },
      { p: 6, g: 1, s: 0, a: 1 }, { p: 7, g: 1, s: 1, a: 0 }, { p: 4, g: 1, s: 0, a: 0 }, { p: 1, g: 1, s: 0, a: 1 },
    ]),
    cables: [
      ["vco.mix", "vcf.in"], ["vcf.out", "vca.in1"], ["vca.toFx", "fx.in"],
      ["fx.outL", "vca.fxRet"], ["vca.main", "scope.chA"], ["fx.outR", "scope.chB"],
      ["seq.pitch", "vco.voct"], ["seq.gate", "env.gate"], ["seq.accent", "vcf.env"],
      ["env.out", "vcf.cut"], ["env.out", "vca.cv"], ["lfo.uni", "vco.pwm"],
    ],
  },
  pad: {
    badge: "SCI-FI PAD",
    name: "科幻铺底",
    desc: "双锯齿/三角波失谐叠置，慢速双极LFO驱动滤波扫频，叠加大厅卷积混响与宽广空间尾部，营造星际氛围铺底。",
    switches: {
      osc1Wave: "sawtooth", osc2Wave: "triangle", osc1Oct: 0, osc2Oct: 0,
      lfoWave: "sine", lfoSync: false, lfoDiv: "1",
      vcfMode: "lowpass", seqRunning: false, seqLen: 8, seqScale: "penta",
      dlySync: false, revType: "hall", scopeMode: "xy", trigLock: true,
    },
    knobs: {
      osc1Coarse: 0, osc1Fine: -10, osc1Pwm: 0.5, osc1Lvl: 0.85,
      osc2Coarse: 7, osc2Detune: 18, fmAmt: 0.14, osc2Lvl: 0.78,
      lfoRate: 0.22, lfoDepth: 0.82, lfoBias: 0.05, lfoShape: 0.4,
      shRate: 0.6, shSlew: 0.8, noiseLvl: 0.22, shAmt: 0.35,
      vcfCutoff: 960, vcfReso: 0.34, vcfDrive: 0.18, vcfEnvAmt: 0.22, vcfCvAmt: 0.76,
      envA: 0.75, envD: 0.9, envS: 0.78, envR: 1.85,
      vcaIn1: 0.82, vcaIn2: 0.2, vcaCv: 0.55, vcaBias: 0.70,
      bpm: 86, swing: 0.0, gateLen: 0.82,
      dlyTime: 0.56, dlyFdbk: 0.58, dlyDamp: 2400, dlyMix: 0.44,
      revSize: 0.92, revDecay: 0.86, revTone: 3600, revMix: 0.64,
      scopeTime: 1.6, scopeGain: 1.25, scopePersist: 0.65,
    },
    steps: defaultSteps([
      { p: 0, g: 1, s: 1, a: 0 }, { p: 0, g: 0, s: 0, a: 0 }, { p: 3, g: 1, s: 1, a: 0 }, { p: 3, g: 0, s: 0, a: 0 },
      { p: 5, g: 1, s: 1, a: 0 }, { p: 5, g: 0, s: 0, a: 0 }, { p: 7, g: 1, s: 1, a: 0 }, { p: 4, g: 0, s: 0, a: 0 },
      { p: 0, g: 1, s: 0, a: 0 }, { p: 0, g: 0, s: 0, a: 0 }, { p: 2, g: 1, s: 0, a: 0 }, { p: 2, g: 0, s: 0, a: 0 },
      { p: 5, g: 1, s: 0, a: 0 }, { p: 5, g: 0, s: 0, a: 0 }, { p: 6, g: 1, s: 0, a: 0 }, { p: 3, g: 0, s: 0, a: 0 },
    ]),
    cables: [
      ["vco.mix", "vcf.in"], ["vcf.out", "vca.in1"], ["vca.toFx", "fx.in"],
      ["fx.outL", "vca.fxRet"], ["vca.main", "scope.chA"], ["fx.outR", "scope.chB"],
      ["lfo.bi", "vcf.cut"], ["lfo.uni", "vco.pwm"], ["noise.sh", "vco.fm"],
      ["env.out", "vca.cv"],
    ],
  },
  techno: {
    badge: "TECHNO PULSE",
    name: "工业脉冲",
    desc: "八度低音方波与白噪瞬态混合，过载滤波配合132BPM同步时钟与采样保持动态共振，输出暗黑工业律动。",
    switches: {
      osc1Wave: "square", osc2Wave: "sawtooth", osc1Oct: -1, osc2Oct: -1,
      lfoWave: "square", lfoSync: true, lfoDiv: "8",
      vcfMode: "bandpass", seqRunning: true, seqLen: 16, seqScale: "minor",
      dlySync: true, revType: "plate", scopeMode: "fft", trigLock: true,
    },
    knobs: {
      osc1Coarse: 0, osc1Fine: 0, osc1Pwm: 0.28, osc1Lvl: 0.95,
      osc2Coarse: -12, osc2Detune: -4, fmAmt: 0.28, osc2Lvl: 0.65,
      lfoRate: 4.4, lfoDepth: 0.72, lfoBias: 0, lfoShape: 0.0,
      shRate: 8.8, shSlew: 0.02, noiseLvl: 0.76, shAmt: 0.85,
      vcfCutoff: 640, vcfReso: 0.72, vcfDrive: 0.82, vcfEnvAmt: 0.76, vcfCvAmt: 0.65,
      envA: 0.002, envD: 0.14, envS: 0.04, envR: 0.09,
      vcaIn1: 0.92, vcaIn2: 0.56, vcaCv: 0.95, vcaBias: 0.04,
      bpm: 132, swing: 0.12, gateLen: 0.42,
      dlyTime: 0.34, dlyFdbk: 0.56, dlyDamp: 2000, dlyMix: 0.42,
      revSize: 0.48, revDecay: 0.42, revTone: 2600, revMix: 0.28,
      scopeTime: 1.0, scopeGain: 1.35, scopePersist: 0.25,
    },
    steps: defaultSteps([
      { p: 0, g: 1, s: 0, a: 1 }, { p: 0, g: 0, s: 0, a: 0 }, { p: 0, g: 1, s: 0, a: 0 }, { p: 2, g: 1, s: 0, a: 1 },
      { p: 0, g: 1, s: 0, a: 1 }, { p: 0, g: 0, s: 0, a: 0 }, { p: 4, g: 1, s: 0, a: 0 }, { p: 0, g: 1, s: 0, a: 1 },
      { p: 0, g: 1, s: 0, a: 1 }, { p: 3, g: 1, s: 0, a: 0 }, { p: 0, g: 1, s: 0, a: 0 }, { p: 5, g: 1, s: 1, a: 1 },
      { p: 0, g: 1, s: 0, a: 1 }, { p: 0, g: 0, s: 0, a: 0 }, { p: 7, g: 1, s: 0, a: 0 }, { p: 1, g: 1, s: 0, a: 1 },
    ]),
    cables: [
      ["vco.osc1", "vcf.in"], ["noise.white", "vca.in2"], ["vcf.out", "vca.in1"],
      ["vca.toFx", "fx.in"], ["fx.outL", "vca.fxRet"], ["vca.main", "scope.chA"],
      ["vco.osc2", "scope.chB"], ["seq.pitch", "vco.voct"], ["seq.gate", "env.gate"],
      ["seq.clk", "noise.trig"], ["noise.sh", "vcf.res"], ["env.out", "vcf.cut"],
      ["env.out", "vca.cv"],
    ],
  },
  bell: {
    badge: "FM BELL",
    name: "调频钟声",
    desc: "高频正弦调制载波构成非谐波FM边带，配合零延音指数衰减包络与板式混响，敲出清脆金属钟声。",
    switches: {
      osc1Wave: "sine", osc2Wave: "sine", osc1Oct: 1, osc2Oct: 1,
      lfoWave: "triangle", lfoSync: false, lfoDiv: "4",
      vcfMode: "highpass", seqRunning: true, seqLen: 8, seqScale: "penta",
      dlySync: false, revType: "plate", scopeMode: "wave", trigLock: true,
    },
    knobs: {
      osc1Coarse: 0, osc1Fine: 0, osc1Pwm: 0.5, osc1Lvl: 0.92,
      osc2Coarse: 19, osc2Detune: 22, fmAmt: 0.78, osc2Lvl: 0.15,
      lfoRate: 1.1, lfoDepth: 0.25, lfoBias: 0, lfoShape: 0.0,
      shRate: 1.5, shSlew: 0.1, noiseLvl: 0.12, shAmt: 0.2,
      vcfCutoff: 240, vcfReso: 0.18, vcfDrive: 0.08, vcfEnvAmt: -0.35, vcfCvAmt: 0.25,
      envA: 0.002, envD: 1.05, envS: 0.16, envR: 1.35,
      vcaIn1: 0.9, vcaIn2: 0.1, vcaCv: 0.96, vcaBias: 0.05,
      bpm: 96, swing: 0.08, gateLen: 0.35,
      dlyTime: 0.38, dlyFdbk: 0.48, dlyDamp: 6800, dlyMix: 0.36,
      revSize: 0.72, revDecay: 0.68, revTone: 8600, revMix: 0.52,
      scopeTime: 0.75, scopeGain: 1.25, scopePersist: 0.4,
    },
    steps: defaultSteps([
      { p: 0, g: 1, s: 0, a: 1 }, { p: 4, g: 1, s: 0, a: 0 }, { p: 2, g: 1, s: 0, a: 0 }, { p: 7, g: 1, s: 0, a: 1 },
      { p: 5, g: 1, s: 0, a: 0 }, { p: 3, g: 0, s: 0, a: 0 }, { p: 4, g: 1, s: 0, a: 0 }, { p: 1, g: 1, s: 0, a: 0 },
      { p: 0, g: 1, s: 0, a: 0 }, { p: 2, g: 1, s: 0, a: 0 }, { p: 5, g: 0, s: 0, a: 0 }, { p: 7, g: 1, s: 0, a: 0 },
      { p: 3, g: 1, s: 0, a: 0 }, { p: 1, g: 1, s: 0, a: 0 }, { p: 4, g: 1, s: 0, a: 0 }, { p: 0, g: 0, s: 0, a: 0 },
    ]),
    cables: [
      ["vco.osc1", "vcf.in"], ["vcf.out", "vca.in1"], ["vca.toFx", "fx.in"],
      ["fx.outL", "vca.fxRet"], ["vca.main", "scope.chA"], ["vco.osc2", "scope.chB"],
      ["vco.osc2", "vco.fm"], ["seq.pitch", "vco.voct"], ["seq.gate", "env.gate"],
      ["env.out", "vca.cv"], ["env.inv", "vcf.cut"],
    ],
  },
  drone: {
    badge: "AMBIENT DRONE",
    name: "深空嗡鸣",
    desc: "脱离音序器自演化：采样保持与平滑滑音缓慢漂移音高，粉红噪声与缓变LFO调制空间混响，形成无尽深空嗡鸣。",
    switches: {
      osc1Wave: "triangle", osc2Wave: "sawtooth", osc1Oct: -2, osc2Oct: -1,
      lfoWave: "sine", lfoSync: false, lfoDiv: "1",
      vcfMode: "lowpass", seqRunning: false, seqLen: 16, seqScale: "acid",
      dlySync: false, revType: "hall", scopeMode: "wave", trigLock: false,
    },
    knobs: {
      osc1Coarse: 0, osc1Fine: -14, osc1Pwm: 0.5, osc1Lvl: 0.85,
      osc2Coarse: 7, osc2Detune: 24, fmAmt: 0.22, osc2Lvl: 0.62,
      lfoRate: 0.14, lfoDepth: 0.88, lfoBias: 0.12, lfoShape: 0.5,
      shRate: 0.35, shSlew: 0.88, noiseLvl: 0.54, shAmt: 0.45,
      vcfCutoff: 520, vcfReso: 0.62, vcfDrive: 0.26, vcfEnvAmt: 0.18, vcfCvAmt: 0.88,
      envA: 1.4, envD: 1.6, envS: 0.88, envR: 2.8,
      vcaIn1: 0.82, vcaIn2: 0.48, vcaCv: 0.25, vcaBias: 0.85,
      bpm: 64, swing: 0.0, gateLen: 0.9,
      dlyTime: 0.74, dlyFdbk: 0.72, dlyDamp: 1600, dlyMix: 0.58,
      revSize: 0.96, revDecay: 0.94, revTone: 2900, revMix: 0.74,
      scopeTime: 2.4, scopeGain: 1.3, scopePersist: 0.7,
    },
    steps: defaultSteps(Array.from({ length: 16 }, () => ({ p: 0, g: 0, s: 0, a: 0 }))),
    cables: [
      ["vco.mix", "vcf.in"], ["noise.pink", "vca.in2"], ["vcf.out", "vca.in1"],
      ["vca.toFx", "fx.in"], ["fx.outL", "vca.fxRet"], ["vca.main", "scope.chA"],
      ["fx.outR", "scope.chB"], ["noise.sh", "vco.voct"], ["lfo.uni", "vcf.cut"],
      ["lfo.bi", "vco.pwm"], ["lfo.bi", "fx.mixCv"],
    ],
  },
};

const state = {
  presetId: "acid",
  switches: clone(PRESETS.acid.switches),
  knobs: clone(PRESETS.acid.knobs),
  steps: clone(PRESETS.acid.steps),
  cables: [],
  undoStack: [],
  masterVol: 0.78,
  muted: false,
  cableOpacity: 0.8,
  kbdOctave: 3,
  kbdHeld: new Set(),
  kbdPitch: null,
  manualGate: false,
  currentStep: 0,
  simTime: 0,
  lastFrameMs: performance.now(),
  stepAccum: 0,
  envValue: 0,
  envStage: "idle",
  envGate: false,
  shValue: 0,
  shTarget: 0,
  lfoPhase: 0,
  seqPitch: 0,
  seqGate: 0,
  seqAccent: 0,
  lastTrig: 0,
  hoverJack: null,
  drag: null,
  toastTimer: 0,
};
