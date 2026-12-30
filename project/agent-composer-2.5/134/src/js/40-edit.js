const SlideEdit = (() => {
  const { snap, clamp, genId, deepClone } = SlideUtil;

  function findElement(deck, slideIndex, elId) {
    const slide = deck.slides[slideIndex];
    return slide && slide.elements.find((e) => e.id === elId);
  }

  function alignGuides(elements, moving, threshold) {
    const th = threshold || 6;
    const lines = { v: [], h: [] };
    const mx = moving.x + moving.w / 2;
    const my = moving.y + moving.h / 2;
    const edges = {
      left: moving.x,
      right: moving.x + moving.w,
      top: moving.y,
      bottom: moving.y + moving.h,
      cx: mx,
      cy: my,
    };
    let snapX = null;
    let snapY = null;
    elements.forEach((el) => {
      if (el.id === moving.id) return;
      const refs = [
        el.x,
        el.x + el.w / 2,
        el.x + el.w,
        el.y,
        el.y + el.h / 2,
        el.y + el.h,
      ];
      const tests = [
        [edges.left, refs[0], "left"],
        [edges.cx, refs[1], "cx"],
        [edges.right, refs[2], "right"],
        [edges.top, refs[3], "top"],
        [edges.cy, refs[4], "cy"],
        [edges.bottom, refs[5], "bottom"],
      ];
      tests.forEach(([val, ref, kind], idx) => {
        if (Math.abs(val - ref) <= th) {
          if (idx < 3) {
            snapX = ref - (kind === "left" ? 0 : kind === "cx" ? moving.w / 2 : moving.w);
            lines.v.push(ref);
          } else {
            snapY = ref - (kind === "top" ? 0 : kind === "cy" ? moving.h / 2 : moving.h);
            lines.h.push(ref);
          }
        }
      });
    });
    return { lines, snapX, snapY };
  }

  function showGuides(container, lines, scale) {
    container.innerHTML = "";
    const s = scale || 1;
    lines.v.forEach((x) => {
      const d = document.createElement("div");
      d.className = "guide-line v";
      d.style.left = `${x * s}px`;
      container.appendChild(d);
    });
    lines.h.forEach((y) => {
      const d = document.createElement("div");
      d.className = "guide-line h";
      d.style.top = `${y * s}px`;
      container.appendChild(d);
    });
  }

  function buildInspector(el, slide, onChange) {
    if (!el) {
      return `<p class="inspector-hint">选中画布上的元素以编辑属性</p>
        <h3>幻灯片</h3>
        <label>转场<select id="inspTransition">
          <option value="fade" ${slide.transition === "fade" ? "selected" : ""}>淡入淡出</option>
          <option value="push" ${slide.transition === "push" ? "selected" : ""}>推进</option>
          <option value="zoom" ${slide.transition === "zoom" ? "selected" : ""}>缩放</option>
          <option value="magic" ${slide.transition === "magic" ? "selected" : ""}>Magic Move</option>
        </select></label>
        <label>演讲者备注<textarea id="inspNotes" rows="4">${slide.notes || ""}</textarea></label>`;
    }
    let html = `<h3>${el.type}</h3>
      <div class="row-2">
        <label>X<input type="number" id="inspX" value="${el.x}"></label>
        <label>Y<input type="number" id="inspY" value="${el.y}"></label>
      </div>
      <div class="row-2">
        <label>宽<input type="number" id="inspW" value="${el.w}"></label>
        <label>高<input type="number" id="inspH" value="${el.h}"></label>
      </div>
      <label>层级 Z<input type="number" id="inspZ" value="${el.z || 1}"></label>
      <label>Magic ID<input type="text" id="inspMagic" value="${el.magicId || ""}"></label>`;
    if (el.type === "text") {
      html += `<label>字号<input type="number" id="inspFontSize" value="${el.fontSize}"></label>
        <label>字重<input type="number" id="inspFontWeight" value="${el.fontWeight || 400}"></label>
        <label>颜色<input type="text" id="inspColor" value="${el.color || ""}"></label>
        <label>内容<textarea id="inspContent" rows="3">${el.content || ""}</textarea></label>`;
    }
    if (el.type === "kpi") {
      html += `<label>数值<input type="number" id="inspValue" step="0.1" value="${el.value}"></label>
        <label>后缀<input type="text" id="inspSuffix" value="${el.suffix || ""}"></label>
        <label>标签<input type="text" id="inspLabel" value="${el.label || ""}"></label>`;
    }
    if (el.type === "chart") {
      html += `<label>图表类型<select id="inspChartType">
        <option value="bar" ${el.chartType === "bar" ? "selected" : ""}>柱状</option>
        <option value="line" ${el.chartType === "line" ? "selected" : ""}>折线</option>
        <option value="donut" ${el.chartType === "donut" ? "selected" : ""}>环形</option>
        <option value="combo" ${el.chartType === "combo" ? "selected" : ""}>柱+折线</option>
      </select></label>
        <h3>数据</h3><table class="chart-table" id="inspChartTable"><thead><tr><th>标签</th><th>值</th><th>折线</th></tr></thead><tbody>`;
      el.rows.forEach((r, i) => {
        html += `<tr data-i="${i}"><td><input class="ct-label" value="${r.label}"></td>
          <td><input class="ct-value" type="number" value="${r.value}"></td>
          <td><input class="ct-line" type="number" value="${r.line ?? ""}"></td></tr>`;
      });
      html += `</tbody></table><button type="button" id="inspChartAddRow">+ 行</button>`;
    }
    if (el.type === "code") {
      html += `<label>语言<select id="inspLang">
        <option value="javascript" ${el.lang === "javascript" ? "selected" : ""}>JavaScript</option>
        <option value="text">Plain</option>
      </select></label>
        <label>代码<textarea id="inspCode" rows="8">${el.code || ""}</textarea></label>`;
    }
    html += `<button type="button" id="inspBringFront">置顶</button>
      <button type="button" id="inspSendBack">置底</button>
      <button type="button" id="inspDelete" style="margin-top:0.5rem;color:var(--accent)">删除元素</button>`;
    return html;
  }

  function wireInspector(root, el, slide, handlers) {
    const bind = (id, fn) => {
      const node = root.querySelector(id);
      if (node) node.addEventListener("input", fn);
      if (node && node.tagName === "SELECT") node.addEventListener("change", fn);
    };
    if (!el) {
      bind("#inspTransition", () => handlers.onSlideField("transition", root.querySelector("#inspTransition").value));
      bind("#inspNotes", () => handlers.onSlideField("notes", root.querySelector("#inspNotes").value));
      return;
    }
    bind("#inspX", () => handlers.onPatch({ x: +root.querySelector("#inspX").value }));
    bind("#inspY", () => handlers.onPatch({ y: +root.querySelector("#inspY").value }));
    bind("#inspW", () => handlers.onPatch({ w: Math.max(20, +root.querySelector("#inspW").value) }));
    bind("#inspH", () => handlers.onPatch({ h: Math.max(20, +root.querySelector("#inspH").value) }));
    bind("#inspZ", () => handlers.onPatch({ z: +root.querySelector("#inspZ").value }));
    bind("#inspMagic", () => handlers.onPatch({ magicId: root.querySelector("#inspMagic").value || undefined }));
    if (el.type === "text") {
      bind("#inspFontSize", () => handlers.onPatch({ fontSize: +root.querySelector("#inspFontSize").value }));
      bind("#inspFontWeight", () => handlers.onPatch({ fontWeight: +root.querySelector("#inspFontWeight").value }));
      bind("#inspColor", () => handlers.onPatch({ color: root.querySelector("#inspColor").value }));
      bind("#inspContent", () => handlers.onPatch({ content: root.querySelector("#inspContent").value }));
    }
    if (el.type === "kpi") {
      bind("#inspValue", () => handlers.onPatch({ value: +root.querySelector("#inspValue").value }));
      bind("#inspSuffix", () => handlers.onPatch({ suffix: root.querySelector("#inspSuffix").value }));
      bind("#inspLabel", () => handlers.onPatch({ label: root.querySelector("#inspLabel").value }));
    }
    if (el.type === "chart") {
      const refreshRows = () => {
        const rows = [];
        root.querySelectorAll("#inspChartTable tbody tr").forEach((tr) => {
          rows.push({
            label: tr.querySelector(".ct-label").value,
            value: +tr.querySelector(".ct-value").value,
            line: tr.querySelector(".ct-line").value === "" ? undefined : +tr.querySelector(".ct-line").value,
          });
        });
        handlers.onPatch({ rows });
      };
      root.querySelectorAll("#inspChartTable input").forEach((inp) => inp.addEventListener("input", refreshRows));
      const addBtn = root.querySelector("#inspChartAddRow");
      if (addBtn) {
        addBtn.addEventListener("click", () => {
          handlers.onPatch({ rows: [...el.rows, { label: "新项", value: 10 }] });
        });
      }
      const ct = root.querySelector("#inspChartType");
      if (ct) ct.addEventListener("change", () => handlers.onPatch({ chartType: ct.value }));
    }
    if (el.type === "code") {
      bind("#inspLang", () => handlers.onPatch({ lang: root.querySelector("#inspLang").value }));
      bind("#inspCode", () => handlers.onPatch({ code: root.querySelector("#inspCode").value }));
    }
    const bf = root.querySelector("#inspBringFront");
    if (bf) bf.addEventListener("click", () => handlers.onZ("front"));
    const sb = root.querySelector("#inspSendBack");
    if (sb) sb.addEventListener("click", () => handlers.onZ("back"));
    const del = root.querySelector("#inspDelete");
    if (del) del.addEventListener("click", () => handlers.onDelete());
  }

  function insertElement(type, slide) {
    const base = { x: 200, y: 200, w: 400, h: 200, z: 10 };
    if (type === "text") {
      return { ...base, id: genId("text"), type: "text", content: "双击编辑文本", fontSize: 36, fontWeight: 600 };
    }
    if (type === "kpi") {
      return { ...base, id: genId("kpi"), type: "kpi", w: 320, h: 180, value: 100, suffix: "%", label: "新指标", fontSize: 48 };
    }
    if (type === "chart") {
      return {
        ...base,
        id: genId("chart"),
        type: "chart",
        w: 560,
        h: 360,
        chartType: "bar",
        rows: [
          { label: "A", value: 40 },
          { label: "B", value: 65 },
          { label: "C", value: 52 },
        ],
      };
    }
    if (type === "code") {
      return { ...base, id: genId("code"), type: "code", w: 600, h: 320, lang: "javascript", code: "// hello" };
    }
    if (type === "shape") {
      return { ...base, id: genId("shape"), type: "shape", w: 200, h: 120, shape: "rect", fill: "var(--accent-soft)" };
    }
    return null;
  }

  return {
    findElement,
    alignGuides,
    showGuides,
    buildInspector,
    wireInspector,
    insertElement,
    snap,
    clamp,
  };
})();