// 音色合成：内置音色（垫音 / 钟磬 / 锻锤 / 火星 / 上升 / 低音 / 拨弦），WebAudio 实时配乐与音效

import { makeProp } from './property.js';
import { clamp, makeRng } from './util.js';

export const TONE_PRESETS = {
  pad: {
    label: '暖垫和声', desc: '多振荡器缓慢起落的铺底和声',
    params: [
      { key: 'freq', label: '基频(Hz)', def: 110, min: 20, max: 1200 },
      { key: 'brightness', label: '明亮度(Hz)', def: 780, min: 100, max: 6000 },
      { key: 'attack', label: '起音(秒)', def: 1.6, min: 0, max: 10 },
      { key: 'detune', label: '失谐(音分)', def: 8, min: 0, max: 40 }
    ]
  },
  bell: {
    label: '钟磬回响', desc: '非谐分音的金属钟声，长衰减',
    params: [
      { key: 'freq', label: '基频(Hz)', def: 440, min: 40, max: 4000 },
      { key: 'decay', label: '衰减(秒)', def: 2.8, min: 0.2, max: 10 },
      { key: 'brightness', label: '泛音亮度', def: 0.55, min: 0.05, max: 1 }
    ]
  },
  hammer: {
    label: '锻锤撞击', desc: '低频冲击 + 非谐金属泛音 + 瞬态噪声',
    params: [
      { key: 'freq', label: '金属基频(Hz)', def: 150, min: 40, max: 1200 },
      { key: 'decay', label: '衰减(秒)', def: 0.9, min: 0.1, max: 4 },
      { key: 'brightness', label: '泛音亮度', def: 0.7, min: 0.05, max: 1 }
    ]
  },
  spark: {
    label: '火星噼啪', desc: '高频噪声颗粒爆裂',
    params: [
      { key: 'decay', label: '衰减(秒)', def: 0.45, min: 0.05, max: 3 },
      { key: 'brightness', label: '高频截止(Hz)', def: 5200, min: 800, max: 12000 },
      { key: 'density', label: '颗粒密度', def: 0.6, min: 0.1, max: 1 }
    ]
  },
  riser: {
    label: '蓄势上升', desc: '噪声与锯齿波扫频渐强',
    params: [
      { key: 'freq', label: '起始频率(Hz)', def: 110, min: 30, max: 800 },
      { key: 'brightness', label: '扫频终点(Hz)', def: 3200, min: 300, max: 9000 }
    ]
  },
  bass: {
    label: '低音脉冲', desc: '厚实短促的低频脉冲',
    params: [
      { key: 'freq', label: '基频(Hz)', def: 55, min: 25, max: 300 },
      { key: 'decay', label: '衰减(秒)', def: 0.5, min: 0.1, max: 3 }
    ]
  },
  pluck: {
    label: '拨弦古琴', desc: 'FM 拨弦，清亮起音与木质衰减',
    params: [
      { key: 'freq', label: '基频(Hz)', def: 330, min: 40, max: 2000 },
      { key: 'decay', label: '衰减(秒)', def: 1.4, min: 0.1, max: 5 },
      { key: 'brightness', label: '亮度', def: 0.6, min: 0.05, max: 1 }
    ]
  }
};

export function createToneParams(project, preset) {
  const def = TONE_PRESETS[preset] || TONE_PRESETS.pad;
  const params = {};
  for (const p of def.params) params[p.key] = makeProp('number', p.def, { key: 'tone_' + p.key, label: p.label, min: p.min, max: p.max });
  return params;
}

let noiseCache = null;
function getNoiseBuffer(ctx) {
  if (noiseCache && noiseCache.ctx === ctx) return noiseCache.buf;
  const len = Math.floor(ctx.sampleRate * 2);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  const rng = makeRng(1337);
  for (let i = 0; i < len; i++) d[i] = rng() * 2 - 1;
  noiseCache = { ctx, buf };
  return buf;
}

function noiseSource(ctx, when, dur) {
  const src = ctx.createBufferSource();
  src.buffer = getNoiseBuffer(ctx);
  src.loop = true;
  src.start(when, Math.random() * 1.5);
  src.stop(when + dur + 0.05);
  return src;
}

function envGain(ctx, when, peak, attack, decay, sustainLevel = 0, release = 0.05) {
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, when);
  g.gain.linearRampToValueAtTime(Math.max(0.0001, peak), when + Math.max(0.002, attack));
  if (decay > 0) g.gain.exponentialRampToValueAtTime(Math.max(0.0001, peak * (sustainLevel || 0.0001)), when + attack + decay);
  if (release > 0) g.gain.exponentialRampToValueAtTime(0.0001, when + attack + decay + release);
  return g;
}

function makeOsc(ctx, type, freq, when, dur, detune = 0) {
  const o = ctx.createOscillator();
  o.type = type; o.frequency.setValueAtTime(freq, when);
  if (detune) o.detune.setValueAtTime(detune, when);
  o.start(when); o.stop(when + dur + 0.1);
  return o;
}

// 创建单个音色事件的声音节点，返回需要停止的源节点列表
export function buildVoice(ctx, preset, params, when, dur, vel, destination) {
  const sources = [];
  const p = (k, d) => (params && params[k] != null ? Number(params[k]) : d);
  const out = ctx.createGain();
  out.gain.value = 1;
  out.connect(destination);
  const add = (node, gain) => { node.connect(gain || out); return node; };

  if (preset === 'hammer') {
    const freq = p('freq', 150), decay = p('decay', 0.9), bright = clamp(p('brightness', 0.7), 0, 1);
    // 低频冲击
    const thump = makeOsc(ctx, 'sine', freq * 0.72, when, decay * 0.7);
    thump.frequency.exponentialRampToValueAtTime(Math.max(30, freq * 0.28), when + 0.16);
    const tg = envGain(ctx, when, 0.95 * vel, 0.004, decay * 0.55, 0.0001, 0.02);
    add(thump, tg); sources.push(thump);
    // 非谐金属泛音
    const ratios = [1, 2.0, 2.76, 3.51, 5.4, 8.93];
    const amps = [0.5, 0.32, 0.26, 0.18, 0.14, 0.08];
    ratios.forEach((r, i) => {
      const o = makeOsc(ctx, i % 2 === 0 ? 'triangle' : 'sine', freq * r * 1.01, when, decay * 1.2);
      const g = envGain(ctx, when, amps[i] * vel * (0.4 + bright * 0.8), 0.003, decay * (1 - i * 0.11), 0.0001, 0.03);
      add(o, g); sources.push(o);
    });
    // 瞬态噪声敲击
    const n = noiseSource(ctx, when, 0.14);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1800 + bright * 2600; bp.Q.value = 1.1;
    const ng = envGain(ctx, when, 0.7 * vel, 0.002, 0.09, 0.0001, 0.02);
    n.connect(bp); bp.connect(ng); ng.connect(out); sources.push(n);
  } else if (preset === 'spark') {
    const decay = p('decay', 0.45), bright = p('brightness', 5200), density = p('density', 0.6);
    const rng = makeRng(Math.floor(when * 1000) + 17);
    const grains = Math.max(2, Math.round(2 + density * 6));
    for (let i = 0; i < grains; i++) {
      const t0 = when + rng() * decay * 0.55;
      const gdur = 0.02 + rng() * 0.08;
      const n = noiseSource(ctx, t0, gdur + 0.03);
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = bright * (0.7 + rng() * 0.6);
      const g = envGain(ctx, t0, (0.18 + rng() * 0.22) * vel, 0.002, gdur, 0.0001, 0.015);
      n.connect(hp); hp.connect(g); g.connect(out); sources.push(n);
    }
    const n0 = noiseSource(ctx, when, decay);
    const hp0 = ctx.createBiquadFilter(); hp0.type = 'highpass'; hp0.frequency.value = bright * 0.55;
    const g0 = envGain(ctx, when, 0.22 * vel, 0.004, decay * 0.8, 0.0001, 0.05);
    n0.connect(hp0); hp0.connect(g0); g0.connect(out); sources.push(n0);
  } else if (preset === 'bell') {
    const freq = p('freq', 440), decay = p('decay', 2.8), bright = p('brightness', 0.55);
    const ratios = [0.5, 1, 2.0, 2.4, 3.76, 4.07, 5.43];
    const amps = [0.28, 0.5, 0.3, 0.24, 0.16, 0.12, 0.08];
    ratios.forEach((r, i) => {
      if (i > 2 && i % 2 === 1 && bright < 0.35) return;
      const o = makeOsc(ctx, 'sine', freq * r, when, decay * 1.05);
      const a = amps[i] * vel * (i > 2 ? bright * 1.5 : 1);
      const g = envGain(ctx, when, a, 0.006, decay * (1 - i * 0.09), 0.0001, 0.05);
      add(o, g); sources.push(o);
    });
  } else if (preset === 'pad') {
    const freq = p('freq', 110), bright = p('brightness', 780), attack = p('attack', 1.6), detune = p('detune', 8);
    const total = Math.max(dur, attack + 0.8);
    const release = Math.max(0.6, total * 0.25);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.linearRampToValueAtTime(0.5 * vel, when + Math.min(attack, total * 0.8));
    g.gain.setValueAtTime(0.5 * vel, when + Math.max(attack, total - release));
    g.gain.exponentialRampToValueAtTime(0.0001, when + total);
    g.connect(out);
    const filt = ctx.createBiquadFilter(); filt.type = 'lowpass'; filt.frequency.setValueAtTime(bright * 0.6, when);
    filt.frequency.linearRampToValueAtTime(bright, when + Math.min(attack, total * 0.7));
    filt.Q.value = 0.8; filt.connect(g);
    const lfo = makeOsc(ctx, 'sine', 0.18, when, total); const lg = ctx.createGain(); lg.gain.value = bright * 0.18; lfo.connect(lg); lg.connect(filt.frequency); sources.push(lfo);
    const layers = [[1, 'sawtooth', 0.5], [1.5, 'triangle', 0.42], [2, 'sine', 0.35], [0.5, 'sawtooth', 0.3]];
    layers.forEach(([ratio, type, amp], i) => {
      for (const side of [-1, 1]) {
        const o = makeOsc(ctx, type, freq * ratio, when, total, side * detune * (1 + i * 0.2));
        const og = ctx.createGain(); og.gain.value = amp * 0.32;
        o.connect(og); og.connect(filt); sources.push(o);
      }
    });
  } else if (preset === 'riser') {
    const f0 = p('freq', 110), f1 = p('brightness', 3200), total = Math.max(0.4, dur);
    const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(0.55 * vel, when + total * 0.96);
    g.gain.exponentialRampToValueAtTime(0.0001, when + total + 0.12);
    g.connect(out);
    const saw = makeOsc(ctx, 'sawtooth', f0, when, total + 0.15);
    saw.frequency.exponentialRampToValueAtTime(f0 * 5, when + total);
    const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.setValueAtTime(f0 * 4, when); lp.frequency.exponentialRampToValueAtTime(f1, when + total);
    saw.connect(lp); lp.connect(g); sources.push(saw);
    const n = noiseSource(ctx, when, total + 0.15);
    const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 1.6; bp.frequency.setValueAtTime(f0 * 5, when); bp.frequency.exponentialRampToValueAtTime(f1, when + total);
    const ng = ctx.createGain(); ng.gain.value = 0.35; n.connect(bp); bp.connect(ng); ng.connect(g); sources.push(n);
  } else if (preset === 'bass') {
    const freq = p('freq', 55), decay = p('decay', 0.5);
    const o1 = makeOsc(ctx, 'sine', freq, when, decay + 0.1);
    const g1 = envGain(ctx, when, 0.85 * vel, 0.008, decay, 0.0001, 0.04); add(o1, g1); sources.push(o1);
    const o2 = makeOsc(ctx, 'triangle', freq * 2, when, decay * 0.7);
    const g2 = envGain(ctx, when, 0.25 * vel, 0.006, decay * 0.6, 0.0001, 0.03); add(o2, g2); sources.push(o2);
  } else {
    // pluck
    const freq = p('freq', 330), decay = p('decay', 1.4), bright = clamp(p('brightness', 0.6), 0.05, 1);
    const carrier = makeOsc(ctx, 'sine', freq, when, decay + 0.1);
    const mod = makeOsc(ctx, 'sine', freq * 2.01, when, decay + 0.1);
    const modGain = ctx.createGain();
    modGain.gain.setValueAtTime(freq * 2.4 * bright, when);
    modGain.gain.exponentialRampToValueAtTime(freq * 0.03, when + Math.min(0.5, decay * 0.6));
    mod.connect(modGain); modGain.connect(carrier.frequency);
    const g = envGain(ctx, when, 0.55 * vel, 0.003, decay, 0.0001, 0.06);
    carrier.connect(g); g.connect(out);
    sources.push(carrier, mod);
  }
  return { sources, out };
}

export class AudioEngine {
  constructor() {
    this.ctx = null; this.master = null; this.nodes = []; this.playing = false;
  }
  ensure() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0.85;
      const comp = this.ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.knee.value = 18; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.2;
      this.master.connect(comp); comp.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
    return this.ctx;
  }
  stop() {
    for (const n of this.nodes) { try { n.stop(); } catch (e) { /* 已停止 */ } }
    for (const n of this.nodesOut || []) { try { n.disconnect(); } catch (e) { /* */ } }
    this.nodes = []; this.nodesOut = []; this.playing = false;
  }
  // 为合成生成所有音色事件（返回 [{compTime, layer, event, params, volume, pan, dur}]），供播放与时间轴绘制
  collectEvents(comp, evalProp) {
    const list = [];
    for (const layer of comp.layers) {
      if (layer.type !== 'tone' || layer.visible === false || layer.tone?.muted) continue;
      const tone = layer.tone;
      const localOut = layer.outPoint - (layer.startTime || 0);
      const localIn = layer.inPoint - (layer.startTime || 0);
      let events = tone.events || [];
      if (!events.length) events = [{ t: Math.max(0, localIn), freq: undefined, dur: localOut - Math.max(0, localIn), vel: 1 }];
      for (const ev of events) {
        const t = ev.t ?? 0;
        if (t < localIn - 1e-6 || t > localOut + 1e-6) continue;
        const localTime = t;
        const params = {};
        for (const [k, prop] of Object.entries(tone.params || {})) params[k] = evalProp(prop, layer, localTime);
        if (ev.freq !== undefined) params.freq = ev.freq;
        list.push({
          compTime: (layer.startTime || 0) + t, layer, event: ev,
          preset: tone.preset, params,
          dur: ev.dur ?? Math.max(0.2, localOut - t),
          vel: ev.vel ?? 1,
          volume: evalProp(tone.volume, layer, localTime) / 100,
          pan: evalProp(tone.pan, layer, localTime) / 100
        });
      }
    }
    list.sort((a, b) => a.compTime - b.compTime);
    return list;
  }
  // 从 fromTime（合成时间）开始播放整个合成的声音
  playComp(comp, fromTime, evalProp) {
    const ctx = this.ensure();
    if (!ctx) return;
    this.stop();
    const events = this.collectEvents(comp, evalProp);
    const base = ctx.currentTime + 0.08;
    for (const ev of events) {
      if (ev.compTime < fromTime - 0.03) continue;
      // 持续型音色从当前位置截断起播（垫音/上升音）
      let dur = ev.dur;
      let startComp = ev.compTime;
      if (ev.compTime < fromTime && (ev.preset === 'pad' || ev.preset === 'riser')) {
        startComp = fromTime; dur = ev.dur - (fromTime - ev.compTime);
      }
      if (dur <= 0.03) continue;
      const when = base + Math.max(0, startComp - fromTime);
      const g = ctx.createGain();
      g.gain.value = clamp(ev.volume, 0, 1) * 0.9;
      let dest = g;
      if (ctx.createStereoPanner) {
        const pan = ctx.createStereoPanner(); pan.pan.value = clamp(ev.pan, -1, 1);
        g.connect(pan); pan.connect(this.master);
      } else { g.connect(this.master); }
      const voice = buildVoice(ctx, ev.preset, ev.params, when, dur, ev.vel, dest);
      this.nodes.push(...voice.sources);
      (this.nodesOut || (this.nodesOut = [])).push(g);
    }
    this.playing = true;
  }
  preview(preset, params = {}, volume = 0.7) {
    const ctx = this.ensure();
    if (!ctx) return;
    const g = ctx.createGain(); g.gain.value = volume; g.connect(this.master);
    const v = buildVoice(ctx, preset, params, ctx.currentTime + 0.02, 1.5, 1, g);
    return v;
  }
}

export const audioEngine = new AudioEngine();

// 预设默认参数（用于新建音色图层）
export function defaultToneParams(preset) {
  const def = TONE_PRESETS[preset] || TONE_PRESETS.pad;
  const o = {};
  for (const p of def.params) o[p.key] = p.def;
  return o;
}

export function updateToneParams(project, layer, preset) {
  const def = TONE_PRESETS[preset] || TONE_PRESETS.pad;
  const params = {};
  for (const p of def.params) params[p.key] = makeProp('number', p.def, { key: 'tone_' + p.key, label: p.label, min: p.min, max: p.max });
  layer.tone.preset = preset;
  layer.tone.params = params;
}