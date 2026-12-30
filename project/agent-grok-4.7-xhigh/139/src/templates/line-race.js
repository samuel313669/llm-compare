/* Line Chart Race template */
(function () {
  const DM = window.DM;

  const DEFAULT = {
    title: "全球算力权力转移",
    unit: "十亿美元",
    years: [2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023, 2024, 2025, 2026],
    series: [
      { id: "nvda", name: "NVIDIA", color: "#3ee0c5", values: [6.9, 9.7, 11.7, 10.9, 16.7, 26.9, 27.0, 47.5, 96.3, 130.5, 168.0] },
      { id: "amd", name: "AMD", color: "#ff7a59", values: [4.3, 5.3, 6.5, 6.7, 9.8, 16.4, 23.6, 22.7, 25.8, 32.4, 41.2] },
      { id: "intc", name: "Intel", color: "#6ea8ff", values: [59.4, 62.8, 70.8, 72.0, 77.9, 79.0, 63.1, 54.2, 53.1, 52.8, 54.0] },
      { id: "avgo", name: "Broadcom", color: "#f0c36a", values: [13.2, 17.6, 20.8, 22.6, 23.9, 27.5, 33.2, 35.8, 51.6, 63.9, 74.5] },
      { id: "qcom", name: "Qualcomm", color: "#d27bff", values: [23.6, 22.3, 22.7, 24.3, 23.5, 33.6, 44.2, 35.8, 39.0, 44.1, 47.8] },
      { id: "tsmc", name: "TSMC", color: "#5cf0ff", values: [29.4, 32.2, 34.2, 34.6, 45.5, 56.8, 75.9, 69.3, 90.1, 112.4, 136.0] },
      { id: "samsung", name: "Samsung", color: "#ff5d8f", values: [17.2, 19.4, 21.8, 18.6, 21.1, 26.4, 28.1, 19.3, 24.8, 29.6, 33.5] },
      { id: "asml", name: "ASML", color: "#9be564", values: [7.3, 9.7, 11.8, 12.9, 15.4, 22.0, 22.3, 29.8, 30.6, 35.2, 41.8] },
    ],
  };

  function clone(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function validate(data) {
    if (!data || !Array.isArray(data.years) || data.years.length < 2) throw new Error("折线竞速需要至少 2 个年份");
    if (!Array.isArray(data.series) || !data.series.length) throw new Error("折线竞速需要至少 1 条系列");
    data.years = data.years.map(Number);
    data.series.forEach((s, i) => {
      if (!s.id) s.id = "s" + i;
      if (!s.name) s.name = s.id;
      if (!s.color) s.color = DM.SERIES_COLORS[i % DM.SERIES_COLORS.length];
      if (!Array.isArray(s.values) || s.values.length !== data.years.length) {
        throw new Error(`系列 ${s.name} 的数值数量必须与年份一致`);
      }
      s.values = s.values.map(Number);
      if (s.values.some((v) => !Number.isFinite(v))) throw new Error(`系列 ${s.name} 含有非法数值`);
    });
    return data;
  }

  function toCSV(data) {
    const header = ["year", ...data.series.map((s) => s.name)];
    const lines = [header.map(DM.csvEscape).join(",")];
    data.years.forEach((y, i) => {
      lines.push([y, ...data.series.map((s) => s.values[i])].map(DM.csvEscape).join(","));
    });
    return lines.join("\n");
  }

  function fromCSV(text) {
    const rows = DM.parseCSV(text);
    if (rows.length < 3) throw new Error("CSV 至少需要表头与两行数据");
    const header = rows[0];
    if (header[0].toLowerCase() !== "year") throw new Error("CSV 第一列必须是 year");
    const names = header.slice(1);
    const years = [];
    const cols = names.map(() => []);
    for (let r = 1; r < rows.length; r++) {
      years.push(Number(rows[r][0]));
      names.forEach((_, i) => cols[i].push(Number(rows[r][i + 1])));
    }
    return validate({
      title: DEFAULT.title,
      unit: DEFAULT.unit,
      years,
      series: names.map((name, i) => ({
        id: name.toLowerCase().replace(/\s+/g, "-"),
        name,
        color: DM.SERIES_COLORS[i % DM.SERIES_COLORS.length],
        values: cols[i],
      })),
    });
  }

  function fromJSON(text) {
    const data = typeof text === "string" ? JSON.parse(text) : text;
    return validate(clone(data));
  }

  function currentValues(data, yearInfo, easing) {
    return data.series.map((s) => ({
      ...s,
      value: DM.interpolateSeries(s.values, data.years, yearInfo, easing),
    }));
  }

  function maxValueAt(data, yearInfo, easing) {
    let m = 0;
    for (const s of data.series) m = Math.max(m, DM.interpolateSeries(s.values, data.years, yearInfo, easing));
    const head = 1.12;
    return Math.max(1, m * head);
  }

  function render(ctx, env) {
    const data = env.data;
    const L = DM.layoutMetrics(env);
    const plot = {
      x: L.padL,
      y: L.padT,
      w: env.width - L.padL - L.padR,
      h: env.height - L.padT - L.padB,
    };
    const yearInfo = DM.yearAt(env.progress, data.years);
    const easeU = DM.Easing.inOut(env.easing, yearInfo.u);
    const yi = { ...yearInfo, u: easeU };
    const items = currentValues(data, yearInfo, env.easing).sort((a, b) => b.value - a.value);
    const yMax = maxValueAt(data, yearInfo, env.easing);
    const xOf = (year) => plot.x + DM.invLerp(data.years[0], data.years[data.years.length - 1], year) * plot.w;
    const yOf = (v) => plot.y + plot.h - (v / yMax) * plot.h;

    ctx.save();
    if (!env.chartOnly) {
      ctx.fillStyle = env.theme.ink;
      ctx.font = `800 ${env.portrait ? 34 : 30}px ${env.font}`;
      ctx.textAlign = "left";
      ctx.fillText(data.title || "动态折线竞速", L.padL, env.portrait ? 108 : 78);
      ctx.fillStyle = env.theme.muted;
      ctx.font = `500 ${L.labelSize}px ${env.font}`;
      ctx.fillText((data.unit || "") + "  ·  自适应量程", L.padL, env.portrait ? 136 : 104);

      ctx.fillStyle = DM.withAlpha(env.theme.ink, env.theme.paper ? 0.08 : 0.1);
      ctx.font = `800 ${L.yearSize}px ${env.font}`;
      ctx.textAlign = "right";
      ctx.fillText(yearInfo.year.toFixed(1), env.width - (env.portrait ? 40 : 48), env.portrait ? 150 : 118);
    }
    const anchors = {};
    if (!env.hudOnly) {
    ctx.strokeStyle = env.theme.grid;
    ctx.lineWidth = 1;
    ctx.fillStyle = env.theme.muted;
    ctx.font = `500 14px ${env.font}`;
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const v = (yMax * i) / 4;
      const y = yOf(v);
      ctx.beginPath();
      ctx.moveTo(plot.x, y);
      ctx.lineTo(plot.x + plot.w, y);
      ctx.stroke();
      ctx.fillText(DM.formatNumber(v, 0), plot.x - 10, y + 4);
    }
    ctx.textAlign = "center";
    data.years.forEach((y) => {
      if (env.portrait && data.years.length > 8 && y % 2 === 1) return;
      ctx.fillText(String(y), xOf(y), plot.y + plot.h + 24);
    });

    const drawn = data.series.slice().sort((a, b) => {
      const av = DM.interpolateSeries(a.values, data.years, yearInfo, env.easing);
      const bv = DM.interpolateSeries(b.values, data.years, yearInfo, env.easing);
      return av - bv;
    });

    drawn.forEach((s) => {
      const pts = [];
      const lastIndex = yearInfo.index + yearInfo.u;
      for (let i = 0; i < data.years.length; i++) {
        if (i > lastIndex + 0.001) break;
        pts.push({ x: xOf(data.years[i]), y: yOf(s.values[i]), v: s.values[i] });
      }
      const curV = DM.interpolateSeries(s.values, data.years, yearInfo, env.easing);
      const cur = { x: xOf(yearInfo.year), y: yOf(curV), v: curV };
      if (!pts.length || pts[pts.length - 1].x < cur.x - 0.5) pts.push(cur);
      if (pts.length < 2) return;

      ctx.beginPath();
      ctx.moveTo(pts[0].x, plot.y + plot.h);
      pts.forEach((p) => ctx.lineTo(p.x, p.y));
      ctx.lineTo(pts[pts.length - 1].x, plot.y + plot.h);
      ctx.closePath();
      const fill = ctx.createLinearGradient(0, plot.y, 0, plot.y + plot.h);
      fill.addColorStop(0, DM.withAlpha(s.color, env.theme.paper ? 0.18 : 0.28));
      fill.addColorStop(1, DM.withAlpha(s.color, 0));
      ctx.fillStyle = fill;
      ctx.fill();

      ctx.save();
      ctx.shadowColor = s.color;
      ctx.shadowBlur = env.theme.paper ? 0 : 16;
      ctx.strokeStyle = s.color;
      ctx.lineWidth = env.portrait ? 4.5 : 3.6;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      ctx.beginPath();
      pts.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.stroke();
      ctx.restore();

      ctx.fillStyle = s.color;
      ctx.beginPath();
      ctx.arc(cur.x, cur.y, env.portrait ? 7 : 6, 0, DM.TAU);
      ctx.fill();
      ctx.strokeStyle = env.theme.bg0;
      ctx.lineWidth = 2;
      ctx.stroke();

      anchors[s.id] = { x: cur.x, y: cur.y, label: s.name, value: curV, color: s.color };

      ctx.font = `700 ${env.portrait ? 16 : 14}px ${env.font}`;
      ctx.textAlign = "left";
      ctx.fillStyle = s.color;
      const tag = `${s.name}  ${DM.formatNumber(curV, 1)}`;
      if (!env.portrait) ctx.fillText(tag, Math.min(cur.x + 10, plot.x + plot.w - 4), cur.y - 8);
      else ctx.fillText(tag, Math.min(cur.x + 10, env.width - 160), cur.y - 8);
    });

    const leader = items[0];
    if (leader && anchors[leader.id]) anchors.leader = { ...anchors[leader.id], id: leader.id };
    }

    if (env.chartOnly) {
      ctx.restore();
      return anchors;
    }

    const rankX = env.portrait ? plot.x : plot.x + plot.w + 22;
    const rankY0 = env.portrait ? plot.y + plot.h + 48 : plot.y + 46;
    items.slice(0, env.portrait ? 5 : 8).forEach((s, i) => {
      const y = rankY0 + i * (env.portrait ? 28 : 26);
      ctx.fillStyle = s.color;
      ctx.fillRect(rankX, y - 10, 8, 16);
      ctx.fillStyle = env.theme.ink;
      ctx.font = `700 ${env.portrait ? 16 : 14}px ${env.font}`;
      ctx.textAlign = "left";
      ctx.fillText(`${i + 1}  ${s.name}`, rankX + 14, y + 3);
      ctx.fillStyle = env.theme.muted;
      ctx.textAlign = "right";
      ctx.fillText(DM.formatNumber(s.value, 1), env.portrait ? env.width - 48 : env.width - 56, y + 3);
    });

    ctx.restore();
    return anchors;
  }

  DM.templates["line-race"] = {
    id: "line-race",
    name: "动态折线竞速",
    caption: "动态折线竞速 · 多年份收入赛跑",
    defaultData: DEFAULT,
    clone,
    validate,
    toCSV,
    fromCSV,
    fromJSON,
    toJSON(data) {
      return JSON.stringify(data, null, 2);
    },
    render,
    markers: DM.defaultMarkers(18),
    titles: {
      heading: "全球算力权力转移",
      sub: "2016 — 2026 芯片收入竞速",
    },
  };
})();
