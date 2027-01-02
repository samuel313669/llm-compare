(function (global) {
  "use strict";

  const SC = global.SC;

  function theme() {
    return SC.themeOf(SC.state.deck);
  }

  function currentSlide() {
    return SC.state.deck.slides[SC.state.slideIndex];
  }

  SC.renderThumbs = function () {
    const list = SC.qs("#thumb-list");
    if (!list) return;
    list.innerHTML = "";
    SC.state.deck.slides.forEach(function (slide, i) {
      const card = document.createElement("div");
      card.className = "thumb-card" + (i === SC.state.slideIndex ? " is-active" : "");
      card.draggable = true;
      card.dataset.index = String(i);
      const frame = document.createElement("div");
      frame.className = "thumb-frame";
      const root = document.createElement("div");
      SC.renderSlide(slide, theme(), root, {});
      frame.appendChild(root);
      const meta = document.createElement("div");
      meta.className = "thumb-meta";
      meta.innerHTML = "<span>" + (i + 1) + "</span><span>" + SC.escapeHtml(slide.name || "页面") + "</span>";
      card.appendChild(frame);
      card.appendChild(meta);
      card.addEventListener("click", function () { SC.setSlide(i); });
      card.addEventListener("dragstart", function (evt) {
        card.classList.add("is-drag");
        evt.dataTransfer.setData("text/plain", String(i));
        evt.dataTransfer.effectAllowed = "move";
      });
      card.addEventListener("dragend", function () { card.classList.remove("is-drag"); });
      card.addEventListener("dragover", function (evt) { evt.preventDefault(); });
      card.addEventListener("drop", function (evt) {
        evt.preventDefault();
        const from = Number(evt.dataTransfer.getData("text/plain"));
        const to = i;
        if (!isNaN(from) && from !== to) SC.reorderSlide(from, to);
      });
      list.appendChild(card);
      const fitThumb = function () {
        const w = frame.clientWidth || 1;
        root.style.transformOrigin = "top left";
        root.style.transform = "scale(" + w / SC.SLIDE_W + ")";
      };
      fitThumb();
      requestAnimationFrame(fitThumb);
    });
  };

  function field(label, input) {
    const row = document.createElement("div");
    row.className = "insp-row";
    const lab = document.createElement("label");
    lab.textContent = label;
    row.appendChild(lab);
    row.appendChild(input);
    return row;
  }

  function input(type, value, onChange) {
    const n = document.createElement("input");
    n.type = type;
    if (type === "checkbox") n.checked = !!value;
    else n.value = value == null ? "" : value;
    n.addEventListener("change", function () {
      onChange(type === "checkbox" ? n.checked : type === "number" ? Number(n.value) : n.value);
    });
    return n;
  }

  function select(options, value, onChange) {
    const n = document.createElement("select");
    options.forEach(function (op) {
      const o = document.createElement("option");
      o.value = op.value;
      o.textContent = op.label;
      if (op.value === value) o.selected = true;
      n.appendChild(o);
    });
    n.addEventListener("change", function () { onChange(n.value); });
    return n;
  }

  function section(title, children) {
    const s = document.createElement("div");
    s.className = "insp-section";
    const h = document.createElement("h3");
    h.textContent = title;
    s.appendChild(h);
    children.forEach(function (c) { s.appendChild(c); });
    return s;
  }

  SC.renderInspector = function () {
    const body = SC.qs("#inspector-body");
    if (!body) return;
    body.innerHTML = "";
    const slide = currentSlide();
    const selected = SC.getSelected();

    const pageKids = [
      field("名称", input("text", slide.name, function (v) {
        SC.pushHistory();
        slide.name = v;
        SC.commitChange();
        SC.renderThumbs();
      })),
      field("转场", select(
        [
          { value: "magic", label: "Magic Move" },
          { value: "fade", label: "淡入淡出" },
          { value: "push", label: "推进滑动" },
          { value: "zoom", label: "缩放显现" },
        ],
        slide.transition || "fade",
        function (v) {
          SC.pushHistory();
          slide.transition = v;
          SC.commitChange();
        }
      )),
    ];
    const notes = document.createElement("textarea");
    notes.value = slide.notes || "";
    notes.addEventListener("change", function () {
      SC.pushHistory();
      slide.notes = notes.value;
      SC.commitChange();
    });
    pageKids.push(field("备注", notes));
    body.appendChild(section("页面", pageKids));

    if (!selected.length) {
      const empty = document.createElement("p");
      empty.className = "empty-insp";
      empty.textContent = "点击画布元素以编辑字体、图表数据、动画标识与层级。Shift 可多选。";
      body.appendChild(empty);
      return;
    }

    const el = selected[0];
    const geom = [
      field("X", input("number", Math.round(el.x), function (v) { SC.updateElement(el.id, { x: v }); })),
      field("Y", input("number", Math.round(el.y), function (v) { SC.updateElement(el.id, { y: v }); })),
      field("宽", input("number", Math.round(el.w), function (v) { SC.updateElement(el.id, { w: v }); })),
      field("高", input("number", Math.round(el.h), function (v) { SC.updateElement(el.id, { h: v }); })),
      field("透明", input("number", el.opacity, function (v) { SC.updateElement(el.id, { opacity: v }); })),
      field("Magic", input("text", el.magicId || "", function (v) { SC.updateElement(el.id, { magicId: v }); })),
      field("分步", input("number", el.step || 0, function (v) { SC.updateElement(el.id, { step: v }); })),
    ];
    body.appendChild(section("元素", geom));

    if (el.type === "text") {
      body.appendChild(section("文本", [
        field("内容", (function () {
          const t = document.createElement("textarea");
          t.value = el.text || "";
          t.addEventListener("change", function () { SC.updateElement(el.id, { text: t.value }); });
          return t;
        })()),
        field("字号", input("number", el.fontSize, function (v) { SC.updateElement(el.id, { fontSize: v }); })),
        field("字重", input("number", el.fontWeight, function (v) { SC.updateElement(el.id, { fontWeight: v }); })),
        field("颜色", input("color", toColor(el.color, theme().ink), function (v) { SC.updateElement(el.id, { color: v }); })),
        field("对齐", select(
          [{ value: "left", label: "左" }, { value: "center", label: "中" }, { value: "right", label: "右" }],
          el.align || "left",
          function (v) { SC.updateElement(el.id, { align: v }); }
        )),
        field("圆角", input("number", el.radius || 0, function (v) { SC.updateElement(el.id, { radius: v }); })),
        field("阴影", input("checkbox", el.shadow, function (v) { SC.updateElement(el.id, { shadow: v }); })),
      ]));
    }

    if (el.type === "kpi") {
      body.appendChild(section("KPI", [
        field("数值", input("number", el.value, function (v) { SC.updateElement(el.id, { value: v }); })),
        field("前缀", input("text", el.prefix || "", function (v) { SC.updateElement(el.id, { prefix: v }); })),
        field("后缀", input("text", el.suffix || "", function (v) { SC.updateElement(el.id, { suffix: v }); })),
        field("小数", input("number", el.decimals || 0, function (v) { SC.updateElement(el.id, { decimals: v }); })),
        field("标签", input("text", el.label || "", function (v) { SC.updateElement(el.id, { label: v }); })),
        field("说明", input("text", el.caption || "", function (v) { SC.updateElement(el.id, { caption: v }); })),
        field("颜色", input("color", toColor(el.color, theme().accent), function (v) { SC.updateElement(el.id, { color: v }); })),
        field("计数", input("checkbox", el.countUp !== false, function (v) { SC.updateElement(el.id, { countUp: v }); })),
      ]));
    }

    if (el.type === "chart") {
      const wrap = document.createElement("div");
      wrap.appendChild(field("类型", select(
        [{ value: "bar", label: "柱状图" }, { value: "line", label: "折线图" }, { value: "donut", label: "环形图" }],
        el.chartType,
        function (v) { SC.updateChartData(el.id, { chartType: v }); }
      )));
      wrap.appendChild(field("标题", input("text", el.title || "", function (v) { SC.updateChartData(el.id, { title: v }); })));
      wrap.appendChild(chartTable(el));
      body.appendChild(section("图表数据", [wrap]));
    }

    if (el.type === "code") {
      body.appendChild(section("代码", [
        field("语言", select(
          [{ value: "javascript", label: "JavaScript" }, { value: "python", label: "Python" }, { value: "json", label: "JSON" }],
          el.language || "javascript",
          function (v) { SC.updateElement(el.id, { language: v }); }
        )),
        field("源码", (function () {
          const t = document.createElement("textarea");
          t.value = el.code || "";
          t.style.minHeight = "180px";
          t.addEventListener("change", function () { SC.updateElement(el.id, { code: t.value }); });
          return t;
        })()),
      ]));
    }

    if (el.type === "shape") {
      body.appendChild(section("形状", [
        field("种类", select(
          [
            { value: "rect", label: "矩形" },
            { value: "roundrect", label: "圆角矩形" },
            { value: "ellipse", label: "椭圆" },
            { value: "arrow", label: "箭头" },
            { value: "triangle", label: "三角" },
            { value: "line", label: "直线" },
          ],
          el.shape,
          function (v) { SC.updateElement(el.id, { shape: v }); }
        )),
        field("填充", input("color", toColor(el.fill, theme().accent), function (v) { SC.updateElement(el.id, { fill: v }); })),
        field("描边", input("color", toColor(el.stroke, theme().line), function (v) { SC.updateElement(el.id, { stroke: v }); })),
        field("线宽", input("number", el.strokeWidth || 0, function (v) { SC.updateElement(el.id, { strokeWidth: v }); })),
        field("圆角", input("number", el.radius || 0, function (v) { SC.updateElement(el.id, { radius: v }); })),
      ]));
    }
  };

  function toColor(value, fallback) {
    const v = SC.resolvePaint(value, theme()) || fallback || "#141414";
    if (v[0] === "#" && (v.length === 7 || v.length === 4)) return v.length === 4 ? "#" + v[1] + v[1] + v[2] + v[2] + v[3] + v[3] : v;
    const c = SC.parseColor(v);
    const h = function (n) { return ("0" + Math.round(n).toString(16)).slice(-2); };
    return "#" + h(c.r) + h(c.g) + h(c.b);
  }

  function chartTable(el) {
    const table = document.createElement("table");
    table.className = "chart-table";
    const series = el.series || [];
    const labels = el.labels || [];
    const thead = document.createElement("thead");
    const hr = document.createElement("tr");
    hr.appendChild(document.createElement("th")).textContent = "标签";
    series.forEach(function (s, si) {
      const th = document.createElement("th");
      const inp = document.createElement("input");
      inp.value = s.name || "系列";
      inp.addEventListener("change", function () {
        const next = SC.deepClone(el.series);
        next[si].name = inp.value;
        SC.updateChartData(el.id, { series: next });
      });
      th.appendChild(inp);
      hr.appendChild(th);
    });
    thead.appendChild(hr);
    table.appendChild(thead);
    const tb = document.createElement("tbody");
    labels.forEach(function (lb, ri) {
      const tr = document.createElement("tr");
      const td0 = document.createElement("td");
      const li = document.createElement("input");
      li.value = lb;
      li.addEventListener("change", function () {
        const next = labels.slice();
        next[ri] = li.value;
        SC.updateChartData(el.id, { labels: next });
      });
      td0.appendChild(li);
      tr.appendChild(td0);
      series.forEach(function (s, si) {
        const td = document.createElement("td");
        const inp = document.createElement("input");
        inp.type = "number";
        inp.value = (s.values || [])[ri];
        inp.addEventListener("change", function () {
          const next = SC.deepClone(el.series);
          next[si].values[ri] = Number(inp.value);
          SC.updateChartData(el.id, { series: next });
        });
        td.appendChild(inp);
        tr.appendChild(td);
      });
      tb.appendChild(tr);
    });
    table.appendChild(tb);
    const add = document.createElement("button");
    add.type = "button";
    add.textContent = "添加一行";
    add.addEventListener("click", function () {
      const nextLabels = labels.concat(["新项"]);
      const nextSeries = SC.deepClone(series).map(function (s) {
        s.values = (s.values || []).concat([0]);
        return s;
      });
      SC.updateChartData(el.id, { labels: nextLabels, series: nextSeries });
    });
    const box = document.createElement("div");
    box.appendChild(table);
    box.appendChild(add);
    return box;
  }

  SC.setSlide = function (index) {
    const n = SC.state.deck.slides.length;
    SC.state.slideIndex = SC.clamp(index, 0, n - 1);
    SC.state.selectedIds = [];
    SC.renderAll();
  };

  SC.addSlide = function (kind) {
    SC.pushHistory();
    const slide = SC.createSlide(kind === "template" ? "kpi" : kind || "blank");
    SC.state.deck.slides.splice(SC.state.slideIndex + 1, 0, slide);
    SC.state.slideIndex += 1;
    SC.commitChange();
    SC.renderAll();
  };

  SC.duplicateSlide = function (index) {
    const i = index == null ? SC.state.slideIndex : index;
    SC.pushHistory();
    const copy = SC.deepClone(SC.state.deck.slides[i]);
    copy.id = SC.uid("slide");
    copy.name = (copy.name || "页面") + " 副本";
    copy.elements.forEach(function (e) { e.id = SC.uid("el"); });
    SC.state.deck.slides.splice(i + 1, 0, copy);
    SC.state.slideIndex = i + 1;
    SC.commitChange();
    SC.renderAll();
  };

  SC.deleteSlide = function (index) {
    if (SC.state.deck.slides.length <= 1) return;
    const i = index == null ? SC.state.slideIndex : index;
    SC.pushHistory();
    SC.state.deck.slides.splice(i, 1);
    SC.state.slideIndex = SC.clamp(SC.state.slideIndex, 0, SC.state.deck.slides.length - 1);
    SC.commitChange();
    SC.renderAll();
  };

  SC.reorderSlide = function (from, to) {
    if (from === to) return;
    SC.pushHistory();
    const slides = SC.state.deck.slides;
    const item = slides.splice(from, 1)[0];
    slides.splice(to, 0, item);
    SC.state.slideIndex = to;
    SC.commitChange();
    SC.renderAll();
  };

  SC.bindStudio = function () {
    SC.qs("#btn-add-blank").addEventListener("click", function () { SC.addSlide("blank"); });
    SC.qs("#btn-add-template").addEventListener("click", function () { SC.addSlide("template"); });
    SC.qs("#btn-dup-slide").addEventListener("click", function () { SC.duplicateSlide(); });
    SC.qs("#btn-del-slide").addEventListener("click", function () { SC.deleteSlide(); });
    SC.qs("#btn-front").addEventListener("click", function () { SC.bringToFront(); });
    SC.qs("#btn-back").addEventListener("click", function () { SC.sendToBack(); });
    SC.qsa("[data-align]").forEach(function (btn) {
      btn.addEventListener("click", function () { SC.alignSelected(btn.dataset.align); });
    });
    SC.qsa("[data-insert]").forEach(function (btn) {
      btn.addEventListener("click", function () {
        const k = btn.dataset.insert;
        if (k === "text") SC.addElement("text", { text: "新文本", fontSize: 36, w: 480, h: 80 });
        else if (k === "kpi") SC.addElement("kpi");
        else if (k.indexOf("chart-") === 0) SC.addElement("chart", { chartType: k.slice(6) });
        else if (k === "code") SC.addElement("code");
        else if (k === "shape-rect") SC.addElement("shape", { shape: "rect", fill: "accent" });
        else if (k === "shape-ellipse") SC.addElement("shape", { shape: "ellipse", fill: "accent" });
        else if (k === "shape-arrow") SC.addElement("shape", { shape: "arrow", fill: "accent" });
      });
    });
    SC.qs("#deck-title").addEventListener("change", function () {
      SC.pushHistory();
      SC.state.deck.title = SC.qs("#deck-title").value;
      SC.commitChange();
    });
  };
})(window);
