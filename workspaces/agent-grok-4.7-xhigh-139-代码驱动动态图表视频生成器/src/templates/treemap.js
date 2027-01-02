/* Zoomable animated treemap */
(function () {
  const DM = window.DM;

  const YEARS = [2012, 2014, 2016, 2018, 2020, 2022, 2024, 2026];
  const DEFAULT = {
    title: "全球市值版图重组",
    unit: "十亿美元",
    years: YEARS.slice(),
    items: [
      { id: "aapl", name: "Apple", group: "科技", color: "#6ea8ff", values: [500, 650, 610, 750, 1280, 2260, 2900, 3400] },
      { id: "msft", name: "Microsoft", group: "科技", color: "#3ee0c5", values: [250, 380, 450, 780, 1600, 1900, 3100, 3600] },
      { id: "nvda", name: "NVIDIA", group: "科技", color: "#9be564", values: [8, 11, 32, 90, 320, 360, 2300, 3400] },
      { id: "amzn", name: "Amazon", group: "消费", color: "#f0c36a", values: [110, 150, 360, 730, 1600, 860, 1900, 2300] },
      { id: "googl", name: "Alphabet", group: "科技", color: "#5cf0ff", values: [230, 360, 540, 730, 1180, 1150, 2000, 2400] },
      { id: "meta", name: "Meta", group: "科技", color: "#7d8cff", values: [60, 200, 330, 380, 780, 320, 1300, 1600] },
      { id: "tsm", name: "TSMC", group: "制造", color: "#d27bff", values: [80, 110, 140, 180, 420, 380, 800, 1100] },
      { id: "brk", name: "Berkshire", group: "金融", color: "#ff7a59", values: [220, 300, 360, 500, 540, 680, 900, 1050] },
      { id: "jpm", name: "JPMorgan", group: "金融", color: "#ff9f43", values: [170, 220, 300, 340, 380, 390, 580, 720] },
      { id: "xom", name: "Exxon", group: "能源", color: "#8b9bb4", values: [400, 420, 370, 290, 180, 450, 480, 510] },
      { id: "tsla", name: "Tesla", group: "消费", color: "#ff5d8f", values: [4, 28, 34, 54, 670, 390, 790, 980] },
      { id: "2222", name: "Aramco", group: "能源", color: "#34d399", values: [0, 0, 0, 0, 1900, 2100, 1800, 1700] },
    ],
  };

  function clone(data) { return JSON.parse(JSON.stringify(data)); }

  function validate(data) {
    if (!data || !Array.isArray(data.years) || data.years.length < 2) throw new Error("树图需要至少 2 个年份");
    if (!Array.isArray(data.items) || !data.items.length) throw new Error("树图需要至少一个项目");
    data.years = data.years.map(Number);
    data.items.forEach((it, i) => {
      if (!it.id) it.id = "i" + i;
      if (!it.name) it.name = it.id;
      if (!it.color) it.color = DM.SERIES_COLORS[i % DM.SERIES_COLORS.length];
      if (!Array.isArray(it.values) || it.values.length !== data.years.length) {
        throw new Error(`项目 ${it.name} 的数值数量必须与年份一致`);
      }
      it.values = it.values.map(Number);
    });
    return data;
  }

  function toCSV(data) {
    const lines = ["year,id,name,group,value"];
    data.items.forEach((it) => {
      data.years.forEach((y, i) => {
        lines.push([y, it.id, it.name, it.group || "", it.values[i]].map(DM.csvEscape).join(","));
      });
    });
    return lines.join("\n");
  }

  function fromCSV(text) {
    const rows = DM.parseCSV(text);
    if (rows.length < 2) throw new Error("CSV 内容不足");
    const header = rows[0].map((h) => h.toLowerCase());
    const iy = header.indexOf("year"), ii = header.indexOf("id"), iv = header.indexOf("value");
    if ([iy, ii, iv].some((x) => x < 0)) throw new Error("CSV 需要 year,id,value 列");
    const years = [];
    const map = new Map();
    for (let r = 1; r < rows.length; r++) {
      const year = Number(rows[r][iy]);
      const id = rows[r][ii];
      if (!years.includes(year)) years.push(year);
      if (!map.has(id)) {
        map.set(id, {
          id,
          name: header.indexOf("name") >= 0 ? rows[r][header.indexOf("name")] : id,
          group: header.indexOf("group") >= 0 ? rows[r][header.indexOf("group")] : "",
          color: DM.SERIES_COLORS[map.size % DM.SERIES_COLORS.length],
          bag: {},
        });
      }
      map.get(id).bag[year] = Number(rows[r][iv]);
    }
    years.sort((a, b) => a - b);
    const items = [...map.values()].map((it) => ({
      id: it.id, name: it.name, group: it.group, color: it.color,
      values: years.map((y) => it.bag[y] || 0),
    }));
    return validate({ title: DEFAULT.title, unit: DEFAULT.unit, years, items });
  }

  function fromJSON(text) {
    return validate(clone(typeof text === "string" ? JSON.parse(text) : text));
  }

  function worst(row, w) {
    const s = row.reduce((a, b) => a + b.area, 0);
    const max = Math.max(...row.map((r) => r.area));
    const min = Math.min(...row.map((r) => r.area));
    return Math.max((w * w * max) / (s * s), (s * s) / (w * w * min));
  }

  function layoutRow(row, x, y, w, h, vertical, out) {
    const s = row.reduce((a, b) => a + b.area, 0) || 1;
    if (vertical) {
      const rw = s / h;
      let yy = y;
      row.forEach((r) => {
        const rh = r.area / rw;
        out[r.id] = { x, y: yy, w: rw, h: rh, item: r.item, value: r.value };
        yy += rh;
      });
      return { x: x + rw, y, w: w - rw, h };
    }
    const rh = s / w;
    let xx = x;
    row.forEach((r) => {
      const rw = r.area / rh;
      out[r.id] = { x: xx, y, w: rw, h: rh, item: r.item, value: r.value };
      xx += rw;
    });
    return { x, y: y + rh, w, h: h - rh };
  }

  function squarify(nodes, x, y, w, h) {
    const out = {};
    const items = nodes.filter((n) => n.area > 0).sort((a, b) => b.area - a.area || String(a.id).localeCompare(b.id));
    let box = { x, y, w, h };
    let row = [];
    items.forEach((n) => {
      const vertical = box.w >= box.h;
      const side = vertical ? box.h : box.w;
      const next = row.concat(n);
      if (!row.length || worst(next, side) <= worst(row, side)) row = next;
      else {
        box = layoutRow(row, box.x, box.y, box.w, box.h, vertical, out);
        row = [n];
      }
    });
    if (row.length) layoutRow(row, box.x, box.y, box.w, box.h, box.w >= box.h, out);
    return out;
  }

  function valuesAtIndex(data, index) {
    return data.items.map((it) => ({ item: it, id: it.id, value: Math.max(0, it.values[index]), area: Math.max(0, it.values[index]) }));
  }

  function layoutAtYear(data, index, plot) {
    const nodes = valuesAtIndex(data, index);
    const total = nodes.reduce((s, n) => s + n.area, 0) || 1;
    nodes.forEach((n) => { n.area = (n.area / total) * plot.w * plot.h; });
    return squarify(nodes, plot.x, plot.y, plot.w, plot.h);
  }

  function render(ctx, env) {
    const data = env.data;
    const L = DM.layoutMetrics(env);
    const plot = {
      x: L.padL - 20,
      y: L.padT,
      w: env.width - (L.padL - 20) * 2,
      h: env.height - L.padT - L.padB,
    };
    const yearInfo = DM.yearAt(env.progress, data.years);
    const u = DM.Easing.inOut(env.easing, yearInfo.u);
    const A = layoutAtYear(data, yearInfo.index, plot);
    const B = layoutAtYear(data, Math.min(data.years.length - 1, yearInfo.index + 1), plot);

    if (!env.chartOnly) {
    ctx.fillStyle = env.theme.ink;
    ctx.font = `800 ${env.portrait ? 34 : 30}px ${env.font}`;
    ctx.textAlign = "left";
    ctx.fillText(data.title || "缩放矩形树图", L.padL, env.portrait ? 108 : 78);
    ctx.fillStyle = env.theme.muted;
    ctx.font = `500 ${L.labelSize}px ${env.font}`;
    ctx.fillText((data.unit || "") + "  ·  面积随时间平滑重组", L.padL, env.portrait ? 136 : 104);
    ctx.fillStyle = DM.withAlpha(env.theme.ink, 0.1);
    ctx.font = `800 ${L.yearSize}px ${env.font}`;
    ctx.textAlign = "right";
    ctx.fillText(yearInfo.year.toFixed(1), env.width - 48, env.portrait ? 150 : 118);
    }
    if (env.hudOnly) return {};

    const anchors = {};
    let leader = null;
    data.items.forEach((it) => {
      const a = A[it.id];
      const b = B[it.id] || a;
      if (!a && !b) return;
      const ra = a || { x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0, value: 0 };
      const rb = b || ra;
      const rect = {
        x: DM.lerp(ra.x, rb.x, u),
        y: DM.lerp(ra.y, rb.y, u),
        w: DM.lerp(ra.w, rb.w, u),
        h: DM.lerp(ra.h, rb.h, u),
      };
      const value = DM.interpolateSeries(it.values, data.years, yearInfo, env.easing);
      if (rect.w < 1 || rect.h < 1) return;
      ctx.fillStyle = DM.mixHex(it.color, env.theme.bg1, env.theme.paper ? 0.15 : 0.25);
      DM.roundRect(ctx, rect.x + 3, rect.y + 3, Math.max(0, rect.w - 6), Math.max(0, rect.h - 6), 10);
      ctx.fill();
      ctx.strokeStyle = DM.withAlpha("#ffffff", env.theme.paper ? 0.25 : 0.18);
      ctx.stroke();
      if (rect.w > 70 && rect.h > 42) {
        ctx.fillStyle = env.theme.paper ? "#1c1915" : "#f7fbff";
        ctx.font = `800 ${Math.min(22, rect.w / 6)}px ${env.font}`;
        ctx.textAlign = "left";
        ctx.fillText(it.name, rect.x + 12, rect.y + 26);
        ctx.font = `600 14px ${env.font}`;
        ctx.fillText(DM.formatNumber(value, 0), rect.x + 12, rect.y + 46);
        ctx.fillStyle = DM.withAlpha(env.theme.ink, 0.7);
        ctx.font = `500 12px ${env.font}`;
        ctx.fillText(it.group || "", rect.x + 12, rect.y + 64);
      }
      const cx = rect.x + rect.w / 2;
      const cy = rect.y + rect.h / 2;
      anchors[it.id] = { x: cx, y: cy, label: it.name, value, color: it.color, rect };
      if (!leader || value > leader.value) leader = { id: it.id, value, ...anchors[it.id] };
    });
    if (leader) anchors.leader = leader;
    return anchors;
  }

  DM.templates.treemap = {
    id: "treemap",
    name: "缩放矩形树图",
    caption: "缩放矩形树图 · 市值版图重组",
    defaultData: DEFAULT,
    clone, validate, toCSV, fromCSV, fromJSON,
    toJSON(data) { return JSON.stringify(data, null, 2); },
    render,
    titles: { heading: "全球市值版图重组", sub: "面积即权力，排名在时间里换位" },
  };
  const marks = DM.defaultMarkers(18);
  marks.titles[0].heading = "全球市值版图重组";
  marks.titles[0].sub = "面积即权力，排名在时间里换位";
  marks.focus[0].target = "nvda";
  marks.milestones[0].title = "NVIDIA 面积跃迁";
  marks.milestones[0].body = "算力龙头的矩形迅速膨胀，版图中心发生位移。";
  marks.milestones[0].target = "nvda";
  DM.templates.treemap.markers = marks;
})();
