(function (global) {
  "use strict";

  const SC = (global.SC = global.SC || {});

  SC.SLIDE_W = 1920;
  SC.SLIDE_H = 1080;
  SC.GRID = 8;

  SC.uid = function (prefix) {
    return (prefix || "id") + "-" + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);
  };

  SC.clamp = function (n, a, b) {
    return Math.max(a, Math.min(b, n));
  };

  SC.lerp = function (a, b, t) {
    return a + (b - a) * t;
  };

  SC.easeInOut = function (t) {
    return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
  };

  SC.snap = function (n, grid) {
    const g = grid || SC.GRID;
    return Math.round(n / g) * g;
  };

  SC.deepClone = function (obj) {
    return JSON.parse(JSON.stringify(obj));
  };

  SC.qs = function (sel, root) {
    return (root || document).querySelector(sel);
  };

  SC.qsa = function (sel, root) {
    return Array.from((root || document).querySelectorAll(sel));
  };

  SC.el = function (tag, attrs, children) {
    const node = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        const v = attrs[k];
        if (v == null || v === false) return;
        if (k === "class") node.className = v;
        else if (k === "style" && typeof v === "object") Object.assign(node.style, v);
        else if (k === "dataset") Object.assign(node.dataset, v);
        else if (k.slice(0, 2) === "on" && typeof v === "function") node.addEventListener(k.slice(2).toLowerCase(), v);
        else if (k === "html") node.innerHTML = v;
        else if (k === "text") node.textContent = v;
        else node.setAttribute(k, v === true ? "" : String(v));
      });
    }
    (children || []).forEach(function (c) {
      if (c == null) return;
      node.appendChild(typeof c === "string" ? document.createTextNode(c) : c);
    });
    return node;
  };

  SC.escapeHtml = function (s) {
    return String(s == null ? "" : s)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  };

  SC.parseColor = function (input) {
    if (!input) return { r: 0, g: 0, b: 0, a: 1 };
    const s = String(input).trim();
    if (s[0] === "#") {
      let h = s.slice(1);
      if (h.length === 3) h = h[0] + h[0] + h[1] + h[1] + h[2] + h[2];
      const n = parseInt(h.slice(0, 6), 16);
      return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255, a: 1 };
    }
    const m = s.match(/rgba?\(([^)]+)\)/i);
    if (m) {
      const p = m[1].split(",").map(function (x) { return parseFloat(x); });
      return { r: p[0] || 0, g: p[1] || 0, b: p[2] || 0, a: p[3] == null ? 1 : p[3] };
    }
    return { r: 17, g: 17, b: 17, a: 1 };
  };

  SC.rgba = function (c) {
    return "rgba(" + Math.round(c.r) + "," + Math.round(c.g) + "," + Math.round(c.b) + "," + (c.a == null ? 1 : c.a) + ")";
  };

  SC.lerpColor = function (a, b, t) {
    const A = SC.parseColor(a);
    const B = SC.parseColor(b);
    return SC.rgba({
      r: SC.lerp(A.r, B.r, t),
      g: SC.lerp(A.g, B.g, t),
      b: SC.lerp(A.b, B.b, t),
      a: SC.lerp(A.a, B.a, t),
    });
  };

  SC.download = function (filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 800);
  };

  SC.formatNumber = function (n, decimals) {
    const d = decimals == null ? 0 : decimals;
    const v = Number(n) || 0;
    return v.toLocaleString("zh-CN", { minimumFractionDigits: d, maximumFractionDigits: d });
  };

  SC.rectsOverlap = function (a, b) {
    return !(a.x + a.w < b.x || b.x + b.w < a.x || a.y + a.h < b.y || b.y + b.h < a.y);
  };

  SC.now = function () {
    return typeof performance !== "undefined" ? performance.now() : Date.now();
  };
})(window);
