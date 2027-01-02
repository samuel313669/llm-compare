/**
 * Schroeder energy decay curve (integrated squared IR, backwards).
 * @param {Float32Array} ir
 */
export function schroederEDC(ir) {
  const n = ir.length;
  const edc = new Float32Array(n);
  let sum = 0;
  for (let i = n - 1; i >= 0; i--) {
    sum += ir[i] * ir[i];
    edc[i] = sum;
  }
  const peak = edc[0] || 1;
  for (let i = 0; i < n; i++) edc[i] /= peak;
  return edc;
}

/**
 * RT60 from EDC: time from peak to -60 dB.
 * @param {Float32Array} edc normalized 0..1
 * @param {number} sampleRate
 */
function timeAtDecayDb(edc, sampleRate, db) {
  const target = Math.pow(10, db / 10);
  for (let i = 0; i < edc.length; i++) {
    if (edc[i] <= target) return i / sampleRate;
  }
  return edc.length / sampleRate;
}

export function rt60FromEDC(edc, sampleRate) {
  const t5 = timeAtDecayDb(edc, sampleRate, -5);
  const t25 = timeAtDecayDb(edc, sampleRate, -25);
  if (t25 > t5 + 1e-4) return ((t25 - t5) / 20) * 60;
  const t60 = timeAtDecayDb(edc, sampleRate, -60);
  return Math.min(12, Math.max(0.05, t60));
}

/**
 * Clarity C80 in dB: energy 0-80ms vs after 80ms.
 * @param {Float32Array} ir
 * @param {number} sampleRate
 */
export function clarityC80(ir, sampleRate) {
  const split = Math.min(ir.length - 1, Math.round(0.08 * sampleRate));
  let eEarly = 0;
  let eLate = 0;
  for (let i = 0; i < ir.length; i++) {
    const e = ir[i] * ir[i];
    if (i <= split) eEarly += e;
    else eLate += e;
  }
  if (eLate < 1e-12) return 30;
  return 10 * Math.log10((eEarly + 1e-12) / eLate);
}

/**
 * @param {Float32Array} ir
 * @param {number} sampleRate
 * @param {number} [sabineRT60]
 */
export function analyzeImpulseResponse(ir, sampleRate, sabineRT60) {
  const edc = schroederEDC(ir);
  const rt60 = rt60FromEDC(edc, sampleRate);
  const c80 = clarityC80(ir, sampleRate);
  return {
    edc,
    rt60Measured: rt60,
    rt60Sabine: sabineRT60 ?? null,
    c80,
  };
}

/**
 * Downsample IR for drawing.
 * @param {Float32Array} ir
 * @param {number} targetPoints
 */
export function downsampleIR(ir, targetPoints) {
  const out = new Float32Array(targetPoints);
  const block = ir.length / targetPoints;
  for (let i = 0; i < targetPoints; i++) {
    const start = Math.floor(i * block);
    const end = Math.min(ir.length, Math.floor((i + 1) * block));
    let peak = 0;
    for (let j = start; j < end; j++) peak = Math.max(peak, Math.abs(ir[j]));
    out[i] = peak;
  }
  return out;
}