/** Map phase ∈ [-π, π] onto the HSL hue wheel (0–360). Phase 0 → cyan-ish 180°. */
export function wrapPhase(phase) {
  return Math.atan2(Math.sin(phase), Math.cos(phase));
}

export function phaseToHue(phase) {
  const p = wrapPhase(phase);
  return ((p + Math.PI) / (2 * Math.PI)) * 360;
}

export function phaseToColor(phase, alpha = 1, lightness = 56, sat = 88) {
  const h = phaseToHue(phase);
  return `hsla(${h.toFixed(2)}, ${sat}%, ${lightness}%, ${alpha})`;
}

export function phaseToRgb(phase, lightness = 56, sat = 88) {
  const h = phaseToHue(phase) / 360;
  const s = sat / 100;
  const l = lightness / 100;
  const a = s * Math.min(l, 1 - l);
  const f = (n) => {
    const k = (n + h * 12) % 12;
    return l - a * Math.max(Math.min(k - 3, 9 - k, 1), -1);
  };
  return {
    r: Math.round(f(0) * 255),
    g: Math.round(f(8) * 255),
    b: Math.round(f(4) * 255),
  };
}

export function probToLightness(prob, minL = 38, maxL = 64) {
  const p = Math.max(0, Math.min(1, prob));
  return minL + p * (maxL - minL);
}

export function phaseWheelGradient() {
  return `conic-gradient(from 180deg,
    hsl(0,88%,55%) 0deg,
    hsl(60,88%,55%) 60deg,
    hsl(120,88%,55%) 120deg,
    hsl(180,88%,55%) 180deg,
    hsl(240,88%,55%) 240deg,
    hsl(300,88%,55%) 300deg,
    hsl(360,88%,55%) 360deg)`;
}
