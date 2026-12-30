const SlideUtil = (() => {
  const SLIDE_W = 1920;
  const SLIDE_H = 1080;
  const GRID = 8;

  let uid = 1;
  function genId(prefix) {
    return `${prefix || "el"}_${Date.now().toString(36)}_${uid++}`;
  }

  function clamp(n, min, max) {
    return Math.min(max, Math.max(min, n));
  }

  function snap(n, grid) {
    const g = grid || GRID;
    return Math.round(n / g) * g;
  }

  function hexToRgb(hex) {
    const h = hex.replace("#", "");
    const n = parseInt(h.length === 3 ? h.replace(/./g, (c) => c + c) : h, 16);
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function lerpColor(c1, c2, t) {
    const a = hexToRgb(c1);
    const b = hexToRgb(c2);
    const r = Math.round(lerp(a.r, b.r, t));
    const g = Math.round(lerp(a.g, b.g, t));
    const bl = Math.round(lerp(a.b, b.b, t));
    return `rgb(${r},${g},${bl})`;
  }

  function downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }

  function downloadText(filename, text, mime) {
    downloadBlob(filename, new Blob([text], { type: mime || "application/json" }));
  }

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  return {
    SLIDE_W,
    SLIDE_H,
    GRID,
    genId,
    clamp,
    snap,
    lerp,
    lerpColor,
    downloadBlob,
    downloadText,
    deepClone,
  };
})();