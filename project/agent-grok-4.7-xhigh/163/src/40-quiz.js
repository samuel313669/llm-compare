"use strict";

const MedScanQuiz = (() => {
  function matchMarks(lesions, marks, spacing, tolVox) {
    const used = new Set();
    const hits = [];
    const fps = [];
    for (let mi = 0; mi < marks.length; mi++) {
      const m = marks[mi];
      let best = -1;
      let bestD = Infinity;
      for (let li = 0; li < lesions.length; li++) {
        if (used.has(li)) continue;
        const L = lesions[li];
        const dx = (m.x - L.x) * spacing[0];
        const dy = (m.y - L.y) * spacing[1];
        const dz = (m.z - L.z) * spacing[2];
        const dmm = Math.sqrt(dx * dx + dy * dy + dz * dz);
        const tol = Math.max(L.r * spacing[0] + 4.5, tolVox * spacing[0]);
        if (dmm < bestD) {
          bestD = dmm;
          best = li;
        }
        if (dmm <= tol && dmm < bestD + 1e-6) {
          best = li;
          bestD = dmm;
        }
      }
      const L = best >= 0 ? lesions[best] : null;
      const tol = L ? Math.max(L.r * spacing[0] + 4.5, tolVox * spacing[0]) : 0;
      if (L && bestD <= tol) {
        used.add(best);
        hits.push({ mark: m, lesion: L, distMm: bestD, index: best });
      } else {
        fps.push({ mark: m, distMm: bestD });
      }
    }
    const misses = [];
    for (let li = 0; li < lesions.length; li++) {
      if (!used.has(li)) misses.push({ lesion: lesions[li], index: li });
    }
    const tp = hits.length;
    const fn = misses.length;
    const fp = fps.length;
    const sensitivity = lesions.length ? tp / lesions.length : 0;
    const precision = tp + fp ? tp / (tp + fp) : 0;
    const hitRate = lesions.length ? tp / lesions.length : 0;
    return { hits, misses, fps, tp, fn, fp, sensitivity, precision, hitRate };
  }

  function renderReport(result, lesions) {
    const score = document.getElementById("quizScore");
    const list = document.getElementById("quizList");
    score.textContent =
      `命中 ${result.tp}/${lesions.length}  ·  命中率 ${(result.hitRate * 100).toFixed(0)}%  ·  ` +
      `敏感度 ${(result.sensitivity * 100).toFixed(0)}%  ·  漏诊 ${result.fn}  ·  误报 ${result.fp}`;
    list.innerHTML = "";
    result.hits.forEach((h) => {
      const li = document.createElement("li");
      li.className = "hit";
      li.dataset.x = h.lesion.x;
      li.dataset.y = h.lesion.y;
      li.dataset.z = h.lesion.z;
      li.innerHTML = `命中 · ${h.lesion.label}<br>直径 ${h.lesion.diameterMm.toFixed(1)} mm · HU ${h.lesion.hu.toFixed(0)} · 偏差 ${h.distMm.toFixed(1)} mm`;
      list.appendChild(li);
    });
    result.misses.forEach((m) => {
      const li = document.createElement("li");
      li.className = "miss";
      li.dataset.x = m.lesion.x;
      li.dataset.y = m.lesion.y;
      li.dataset.z = m.lesion.z;
      li.innerHTML = `漏诊 · ${m.lesion.label}<br>真实直径 ${m.lesion.diameterMm.toFixed(1)} mm · HU ${m.lesion.hu.toFixed(0)}`;
      list.appendChild(li);
    });
    result.fps.forEach((f, i) => {
      const li = document.createElement("li");
      li.className = "fp";
      li.dataset.x = f.mark.x;
      li.dataset.y = f.mark.y;
      li.dataset.z = f.mark.z;
      li.innerHTML = `误报 #${i + 1}<br>标记坐标 X${f.mark.x.toFixed(1)} Y${f.mark.y.toFixed(1)} Z${f.mark.z.toFixed(1)}`;
      list.appendChild(li);
    });
  }

  return { matchMarks, renderReport };
})();
