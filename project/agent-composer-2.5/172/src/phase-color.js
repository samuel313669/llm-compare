/** Map phase ∈ [-π, π] to HSL hue 0–360 (quantum phase color wheel) */
export function phaseToHue(phase) {
  const p = Math.atan2(Math.sin(phase), Math.cos(phase));
  return ((p + Math.PI) / (2 * Math.PI)) * 360;
}

export function phaseToColor(phase, alpha = 1, lightness = 55) {
  const h = phaseToHue(phase);
  return `hsla(${h.toFixed(1)}, 88%, ${lightness}%, ${alpha})`;
}

export function probToLightness(prob, minL = 42, maxL = 62) {
  return minL + prob * (maxL - minL);
}

export function phaseWheelCss() {
  return `conic-gradient(from 180deg,
    hsl(0,88%,55%) 0deg,
    hsl(60,88%,55%) 60deg,
    hsl(120,88%,55%) 120deg,
    hsl(180,88%,55%) 180deg,
    hsl(240,88%,55%) 240deg,
    hsl(300,88%,55%) 300deg,
    hsl(360,88%,55%) 360deg)`;
}