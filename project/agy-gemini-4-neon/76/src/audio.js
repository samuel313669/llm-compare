/**
 * 程序化 Web Audio API 硅声共鸣声场（默认静音，观众可一键开启）
 * 根据当前物理尺度（微米核心 -> 芯片封装 -> NVL72 数据中心圣殿）实时调制低频谐振与高频晶体泛音
 */
import { clamp, lerp } from './config.js';

export function createSoundscape() {
  let ctx = null;
  let masterGain = null;
  let oscLow = null;
  let oscHarmonic = null;
  let filter = null;
  let enabled = false;

  function ensureContext() {
    if (ctx) return true;
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    ctx = new AudioCtx();

    masterGain = ctx.createGain();
    masterGain.gain.value = 0.0;
    masterGain.connect(ctx.destination);

    filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    filter.Q.value = 2.4;
    filter.connect(masterGain);

    // 深沉黑曜石基底低音
    oscLow = ctx.createOscillator();
    oscLow.type = 'sine';
    oscLow.frequency.value = 65.41; // C2
    const lowGain = ctx.createGain();
    lowGain.gain.value = 0.42;
    oscLow.connect(lowGain);
    lowGain.connect(filter);
    oscLow.start();

    // 晶体光刻高频泛音
    oscHarmonic = ctx.createOscillator();
    oscHarmonic.type = 'triangle';
    oscHarmonic.frequency.value = 196.0; // G3
    const harmGain = ctx.createGain();
    harmGain.gain.value = 0.14;
    oscHarmonic.connect(harmGain);
    harmGain.connect(filter);
    oscHarmonic.start();

    return true;
  }

  function setEnabled(next) {
    enabled = Boolean(next);
    if (enabled) {
      if (!ensureContext()) {
        enabled = false;
        return false;
      }
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      masterGain.gain.setTargetAtTime(0.085, ctx.currentTime, 0.35);
      triggerPulse(392.0, 0.18);
    } else if (ctx && masterGain) {
      masterGain.gain.setTargetAtTime(0.0, ctx.currentTime, 0.2);
    }
    return enabled;
  }

  function toggle() {
    return setEnabled(!enabled);
  }

  function triggerPulse(freq = 523.25, duration = 0.22) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 1.006, ctx.currentTime + duration);
    g.gain.setValueAtTime(0.0001, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.045, ctx.currentTime + 0.025);
    g.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + duration);
    osc.connect(g);
    g.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + duration + 0.04);
  }

  function update({ scaleLevel = 0.3, saturation = 0.85, quantAmount = 0 }) {
    if (!enabled || !ctx || ctx.state !== 'running') return;
    const now = ctx.currentTime;
    const s = clamp(scaleLevel, 0, 1);
    // 微米核心时高频空灵清亮；宏大机房圣殿时低频庄严浑厚
    const baseFreq = lerp(98.0, 55.0, s);
    const harmFreq = lerp(587.33, 164.81, s);
    const cutoff = lerp(1200, 260, s) * (0.55 + 0.45 * saturation) * (1.0 - quantAmount * 0.35);

    oscLow.frequency.setTargetAtTime(baseFreq, now, 0.18);
    oscHarmonic.frequency.setTargetAtTime(harmFreq, now, 0.18);
    filter.frequency.setTargetAtTime(clamp(cutoff, 140, 2200), now, 0.18);
  }

  return {
    toggle,
    setEnabled,
    triggerPulse,
    update,
    isEnabled: () => enabled,
  };
}
