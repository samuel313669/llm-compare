/* Gapminder-style bubble evolution */
(function () {
  const DM = window.DM;

  const YEARS = [1990, 1995, 2000, 2005, 2010, 2015, 2020, 2024];
  const RAW = [
    ["chn", "中国", "亚洲", "#ff7a59",
      [980, 69.3, 1140], [1860, 70.4, 1210], [2900, 72.1, 1263], [4900, 73.5, 1304],
      [9300, 75.0, 1338], [12500, 76.4, 1371], [17300, 77.1, 1411], [22100, 78.0, 1410]],
    ["ind", "印度", "亚洲", "#f0c36a",
      [870, 58.0, 873], [1100, 60.4, 964], [1500, 62.6, 1057], [2100, 64.5, 1148],
      [3400, 66.7, 1234], [5400, 68.6, 1310], [6500, 70.2, 1380], [8200, 72.0, 1428]],
    ["usa", "美国", "美洲", "#6ea8ff",
      [23900, 75.2, 250], [28700, 75.6, 266], [36400, 76.6, 282], [44100, 77.3, 296],
      [48400, 78.5, 309], [56800, 78.7, 321], [63500, 77.0, 331], [76300, 77.4, 335]],
    ["jpn", "日本", "亚洲", "#d27bff",
      [19600, 78.8, 124], [22600, 79.5, 125], [26400, 81.1, 127], [31000, 82.0, 128],
      [34800, 82.9, 128], [40100, 83.8, 127], [41600, 84.6, 126], [45200, 84.8, 124]],
    ["deu", "德国", "欧洲", "#3ee0c5",
      [18800, 75.4, 79], [22600, 76.6, 82], [25900, 77.9, 82], [31800, 79.0, 82],
      [38900, 80.0, 82], [46800, 80.7, 82], [53600, 81.0, 83], [59200, 81.4, 84]],
    ["bra", "巴西", "美洲", "#9be564",
      [5100, 66.3, 149], [6200, 68.5, 162], [7100, 70.1, 175], [8600, 71.8, 186],
      [11200, 73.3, 195], [15000, 75.0, 204], [14800, 74.0, 213], [17600, 75.8, 216]],
    ["nga", "尼日利亚", "非洲", "#ff5d8f",
      [1400, 46.0, 95], [1500, 46.2, 108], [1700, 46.6, 122], [2000, 48.2, 139],
      [2700, 50.9, 159], [5400, 52.8, 181], [4900, 53.4, 206], [5600, 54.6, 224]],
    ["idn", "印尼", "亚洲", "#5cf0ff",
      [2100, 63.3, 181], [2800, 65.1, 197], [2900, 66.3, 214], [3600, 67.8, 227],
      [4700, 69.1, 242], [10600, 70.8, 258], [11800, 69.4, 272], [14100, 71.1, 277]],
    ["gbr", "英国", "欧洲", "#7d8cff",
      [17600, 75.7, 57], [21400, 76.8, 58], [26400, 77.7, 59], [33200, 79.0, 60],
      [36500, 80.4, 63], [42500, 81.0, 65], [45500, 80.4, 67], [51200, 81.3, 68]],
    ["kor", "韩国", "亚洲", "#ff9f43",
      [8200, 71.3, 43], [12300, 73.4, 45], [18100, 75.9, 47], [24000, 78.4, 48],
      [30500, 80.1, 49], [37200, 81.9, 51], [44100, 83.2, 51], [50200, 83.7, 52]],
    ["zaf", "南非", "非洲", "#c084fc",
      [5400, 62.1, 37], [5600, 60.4, 42], [6100, 56.0, 46], [7800, 52.1, 49],
      [10200, 54.8, 51], [12400, 60.5, 55], [12600, 62.3, 59], [13900, 65.3, 60]],
    ["mex", "墨西哥", "美洲", "#34d399",
      [6800, 70.8, 84], [7600, 72.6, 92], [9800, 74.2, 99], [12400, 75.1, 106],
      [15000, 76.1, 114], [17600, 76.7, 121], [18500, 70.1, 126], [21400, 75.0, 128]],
  ];

  function packDefault() {
    return {
      title: "财富与寿命的四十年迁徙",
      xLabel: "人均收入（美元）",
      yLabel: "预期寿命（岁）",
      sizeLabel: "人口（百万）",
      scale: "log",
      years: YEARS.slice(),
      entities: RAW.map((row) => ({
        id: row[0],
        name: row[1],
        region: row[2],
        color: row[3],
        frames: YEARS.map((year, i) => ({
          year,
          x: row[4 + i][0],
          y: row[4 + i][1],
          size: row[4 + i][2],
        })),
      })),
    };
  }

  const DEFAULT = packDefault();

  function clone(data) {
    return JSON.parse(JSON.stringify(data));
  }

  function validate(data) {
    if (!data || !Array.isArray(data.years) || data.years.length < 2) throw new Error("气泡图需要至少 2 个年份");
    if (!Array.isArray(data.entities) || !data.entities.length) throw new Error("气泡图需要至少 1 个实体");
    data.years = data.years.map(Number);
    data.scale = data.scale === "linear" ? "linear" : "log";
    data.entities.forEach((e, i) => {
      if (!e.id) e.id = "e" + i;
      if (!e.name) e.name = e.id;
      if (!e.color) e.color = DM.SERIES_COLORS[i % DM.SERIES_COLORS.length];
      if (!Array.isArray(e.frames) || e.frames.length !== data.years.length) {
        throw new Error(`实体 ${e.name} 的帧数必须与年份一致`);
      }
      e.frames.forEach((f, k) => {
        f.year = data.years[k];
        f.x = Number(f.x); f.y = Number(f.y); f.size = Number(f.size);
        if (![f.x, f.y, f.size].every(Number.isFinite)) throw new Error(`实体 ${e.name} 含有非法数值`);
      });
    });
    return data;
  }

  function toCSV(data) {
    const lines = ["year,id,name,region,x,y,size"];
    data.entities.forEach((e) => {
      e.frames.forEach((f) => {
        lines.push([f.year, e.id, e.name, e.region || "", f.x, f.y, f.size].map(DM.csvEscape).join(","));
      });
    });
    return lines.join("\n");
  }

  function fromCSV(text) {
    const rows = DM.parseCSV(text);
    if (rows.length < 2) throw new Error("CSV 内容不足");
    const header = rows[0].map((h) => h.toLowerCase());
    const idx = (name) => header.indexOf(name);
    ["year", "id", "x", "y", "size"].forEach((k) => {
      if (idx(k) < 0) throw new Error("CSV 缺少列 " + k);
    });
    const years = [];
    const map = new Map();
    for (let r = 1; r < rows.length; r++) {
      const row = rows[r];
      const year = Number(row[idx("year")]);
      if (!years.includes(year)) years.push(year);
      const id = row[idx("id")];
      if (!map.has(id)) {
        map.set(id, {
          id,
          name: idx("name") >= 0 ? row[idx("name")] : id,
          region: idx("region") >= 0 ? row[idx("region")] : "",
          color: DM.SERIES_COLORS[map.size % DM.SERIES_COLORS.length],
          frames: [],
        });
      }
      map.get(id).frames.push({
        year,
        x: Number(row[idx("x")]),
        y: Number(row[idx("y")]),
        size: Number(row[idx("size")]),
      });
    }
    years.sort((a, b) => a - b);
    const entities = [...map.values()].map((e) => {
      e.frames.sort((a, b) => a.year - b.year);
      return e;
    });
    return validate({ ...clone(DEFAULT), years, entities, scale: DEFAULT.scale });
  }

  function fromJSON(text) {
    return validate(clone(typeof text === "string" ? JSON.parse(text) : text));
  }

  function extent(data) {
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity, maxS = 0;
    data.entities.forEach((e) => e.frames.forEach((f) => {
      minX = Math.min(minX, f.x); maxX = Math.max(maxX, f.x);
      minY = Math.min(minY, f.y); maxY = Math.max(maxY, f.y);
      maxS = Math.max(maxS, f.size);
    }));
    return { minX, maxX, minY: minY - 2, maxY: maxY + 2, maxS };
  }

  function interpEntity(e, yearInfo, easing) {
    const a = e.frames[yearInfo.index];
    const b = e.frames[Math.min(e.frames.length - 1, yearInfo.index + 1)];
    const u = DM.Easing.inOut(easing, yearInfo.u);
    return {
      x: DM.lerp(a.x, b.x, u),
      y: DM.lerp(a.y, b.y, u),
      size: DM.lerp(a.size, b.size, u),
    };
  }

  function project(v, min, max, log) {
    if (log) {
      const a = Math.log10(Math.max(min, 1e-6));
      const b = Math.log10(Math.max(max, min * 1.01));
      return (Math.log10(Math.max(v, 1e-6)) - a) / Math.max(1e-6, b - a);
    }
    return DM.invLerp(min, max, v);
  }

  function render(ctx, env) {
    const data = env.data;
    const L = DM.layoutMetrics(env);
    const plot = {
      x: L.padL,
      y: L.padT,
      w: env.width - L.padL - (env.portrait ? 70 : 88),
      h: env.height - L.padT - L.padB,
    };
    const yearInfo = DM.yearAt(env.progress, data.years);
    const ext = extent(data);
    const log = data.scale !== "linear";
    const xOf = (v) => plot.x + project(v, ext.minX, ext.maxX, log) * plot.w;
    const yOf = (v) => plot.y + plot.h - project(v, ext.minY, ext.maxY, false) * plot.h;
    const rOf = (s) => (env.portrait ? 18 : 14) + Math.sqrt(Math.max(0, s) / ext.maxS) * (env.portrait ? 78 : 70);

    if (!env.chartOnly) {
    ctx.fillStyle = env.theme.ink;
    ctx.font = `800 ${env.portrait ? 34 : 30}px ${env.font}`;
    ctx.textAlign = "left";
    ctx.fillText(data.title || "气泡演进", L.padL, env.portrait ? 108 : 78);
    ctx.fillStyle = env.theme.muted;
    ctx.font = `500 ${L.labelSize}px ${env.font}`;
    ctx.fillText(`${data.xLabel}  ×  ${data.yLabel}  ·  ${log ? "双对数/半对数" : "线性坐标"}`, L.padL, env.portrait ? 136 : 104);

    ctx.fillStyle = DM.withAlpha(env.theme.ink, 0.1);
    ctx.font = `800 ${L.yearSize}px ${env.font}`;
    ctx.textAlign = "right";
    ctx.fillText(String(Math.round(yearInfo.year)), env.width - 48, env.portrait ? 150 : 118);
    }
    if (env.hudOnly) {
      const regions = [...new Set(data.entities.map((e) => e.region).filter(Boolean))];
      regions.forEach((rg, i) => {
        const sample = data.entities.find((e) => e.region === rg);
        const x = plot.x + i * 92;
        const y = env.height - (env.portrait ? 78 : 58);
        ctx.fillStyle = sample.color;
        ctx.beginPath(); ctx.arc(x, y, 6, 0, DM.TAU); ctx.fill();
        ctx.fillStyle = env.theme.muted;
        ctx.font = `600 13px ${env.font}`;
        ctx.textAlign = "left";
        ctx.fillText(rg, x + 12, y + 4);
      });
      return {};
    }

    ctx.strokeStyle = env.theme.grid;
    ctx.fillStyle = env.theme.muted;
    ctx.font = `500 13px ${env.font}`;
    ctx.lineWidth = 1;
    const xTicks = log ? [1000, 3000, 10000, 30000, 80000] : [0, 20000, 40000, 60000, 80000];
    ctx.textAlign = "center";
    xTicks.forEach((v) => {
      if (v < ext.minX || v > ext.maxX) return;
      const x = xOf(v);
      ctx.beginPath(); ctx.moveTo(x, plot.y); ctx.lineTo(x, plot.y + plot.h); ctx.stroke();
      ctx.fillText(DM.formatNumber(v, 0), x, plot.y + plot.h + 22);
    });
    ctx.textAlign = "right";
    for (let i = 0; i <= 4; i++) {
      const v = DM.lerp(ext.minY, ext.maxY, i / 4);
      const y = yOf(v);
      ctx.beginPath(); ctx.moveTo(plot.x, y); ctx.lineTo(plot.x + plot.w, y); ctx.stroke();
      ctx.fillText(v.toFixed(0), plot.x - 8, y + 4);
    }
    ctx.fillStyle = env.theme.muted;
    ctx.textAlign = "center";
    ctx.fillText(data.xLabel || "X", plot.x + plot.w / 2, plot.y + plot.h + 46);

    const trailId = env.trailId || "chn";
    const trail = data.entities.find((e) => e.id === trailId) || data.entities[0];
    if (trail) {
      ctx.beginPath();
      const steps = 48;
      for (let i = 0; i <= steps; i++) {
        const p = (i / steps) * env.progress;
        const yi = DM.yearAt(p, data.years);
        const cur = interpEntity(trail, yi, env.easing);
        const x = xOf(cur.x), y = yOf(cur.y);
        if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = DM.withAlpha(trail.color, 0.7);
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    const anchors = {};
    const drawn = data.entities.map((e) => ({ e, cur: interpEntity(e, yearInfo, env.easing) }))
      .sort((a, b) => b.cur.size - a.cur.size);

    drawn.forEach(({ e, cur }) => {
      const x = xOf(cur.x), y = yOf(cur.y), r = rOf(cur.size);
      const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
      g.addColorStop(0, DM.withAlpha("#ffffff", 0.55));
      g.addColorStop(0.25, DM.withAlpha(e.color, 0.95));
      g.addColorStop(1, DM.withAlpha(e.color, 0.55));
      ctx.beginPath();
      ctx.fillStyle = g;
      ctx.arc(x, y, r, 0, DM.TAU);
      ctx.fill();
      ctx.strokeStyle = DM.withAlpha("#ffffff", env.theme.paper ? 0.35 : 0.5);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      if (r > 22) {
        ctx.fillStyle = env.theme.paper ? "#1c1915" : "#081018";
        ctx.font = `700 ${Math.max(12, Math.min(18, r * 0.38))}px ${env.font}`;
        ctx.textAlign = "center";
        ctx.fillText(e.name, x, y + 4);
      }
      anchors[e.id] = { x, y, r, label: e.name, value: cur.size, color: e.color };
    });

    const focus = drawn.slice().sort((a, b) => b.cur.x - a.cur.x)[0];
    if (anchors[trailId]) anchors.leader = { ...anchors[trailId], id: trailId };
    else if (focus) anchors.leader = { ...anchors[focus.e.id], id: focus.e.id };

    if (!env.chartOnly) {
      const regions = [...new Set(data.entities.map((e) => e.region).filter(Boolean))];
      regions.forEach((rg, i) => {
        const sample = data.entities.find((e) => e.region === rg);
        const x = plot.x + i * 92;
        const y = env.height - (env.portrait ? 78 : 58);
        ctx.fillStyle = sample.color;
        ctx.beginPath(); ctx.arc(x, y, 6, 0, DM.TAU); ctx.fill();
        ctx.fillStyle = env.theme.muted;
        ctx.font = `600 13px ${env.font}`;
        ctx.textAlign = "left";
        ctx.fillText(rg, x + 12, y + 4);
      });
    }

    return anchors;
  }

  DM.templates.bubble = {
    id: "bubble",
    name: "气泡演进电影",
    caption: "Gapminder 演进气泡 · 四维漂移",
    defaultData: DEFAULT,
    clone, validate, toCSV, fromCSV, fromJSON,
    toJSON(data) { return JSON.stringify(data, null, 2); },
    render,
    markers: Object.assign(DM.defaultMarkers(18), {}),
    titles: { heading: "财富与寿命的四十年迁徙", sub: "收入 × 寿命 × 人口 × 时间" },
  };
  const m = DM.templates.bubble.markers;
  m.titles[0].heading = "财富与寿命的四十年迁徙";
  m.titles[0].sub = "收入 × 寿命 × 人口 × 时间";
  m.focus[0].target = "chn";
  m.milestones[0].title = "中国跨越中等收入";
  m.milestones[0].body = "收入与寿命同步抬升，气泡沿经典路径向右上漂移。";
  m.milestones[0].target = "chn";
})();
