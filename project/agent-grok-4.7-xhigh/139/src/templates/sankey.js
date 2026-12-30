/* Animated Sankey flow */
(function () {
  const DM = window.DM;

  const YEARS = [2000, 2005, 2010, 2015, 2020, 2025];
  const DEFAULT = {
    title: "全球电力结构洗牌",
    unit: "百万吨油当量",
    years: YEARS.slice(),
    nodes: [
      { id: "coal", name: "煤炭", side: "left", color: "#8b9bb4" },
      { id: "oil", name: "石油", side: "left", color: "#6ea8ff" },
      { id: "gas", name: "天然气", side: "left", color: "#5cf0ff" },
      { id: "nuclear", name: "核能", side: "left", color: "#d27bff" },
      { id: "hydro", name: "水电", side: "left", color: "#3ee0c5" },
      { id: "renew", name: "风光", side: "left", color: "#9be564" },
      { id: "industry", name: "工业", side: "right", color: "#ff7a59" },
      { id: "building", name: "建筑", side: "right", color: "#f0c36a" },
      { id: "transport", name: "交通", side: "right", color: "#ff5d8f" },
      { id: "digital", name: "数字负荷", side: "right", color: "#7d8cff" },
    ],
    links: [
      { source: "coal", target: "industry", values: [42, 48, 55, 50, 41, 32] },
      { source: "coal", target: "building", values: [18, 17, 16, 14, 11, 8] },
      { source: "coal", target: "digital", values: [4, 6, 9, 12, 14, 13] },
      { source: "oil", target: "transport", values: [36, 40, 44, 46, 43, 38] },
      { source: "oil", target: "industry", values: [14, 15, 16, 15, 13, 11] },
      { source: "gas", target: "building", values: [16, 19, 23, 26, 28, 27] },
      { source: "gas", target: "industry", values: [12, 14, 17, 19, 20, 18] },
      { source: "gas", target: "digital", values: [2, 3, 5, 8, 12, 16] },
      { source: "nuclear", target: "industry", values: [8, 9, 10, 10, 10, 11] },
      { source: "nuclear", target: "digital", values: [2, 3, 4, 5, 6, 8] },
      { source: "hydro", target: "industry", values: [9, 10, 12, 13, 14, 14] },
      { source: "hydro", target: "building", values: [5, 6, 7, 7, 8, 8] },
      { source: "renew", target: "industry", values: [1, 2, 5, 10, 18, 28] },
      { source: "renew", target: "building", values: [0.4, 1, 3, 7, 12, 18] },
      { source: "renew", target: "digital", values: [0.2, 0.6, 2, 5, 11, 20] },
      { source: "renew", target: "transport", values: [0.1, 0.3, 1, 3, 7, 14] },
    ],
  };

  function clone(data) { return JSON.parse(JSON.stringify(data)); }

  function validate(data) {
    if (!data || !Array.isArray(data.years) || data.years.length < 2) throw new Error("桑基图需要至少 2 个年份");
    if (!Array.isArray(data.nodes) || data.nodes.length < 2) throw new Error("桑基图需要节点");
    if (!Array.isArray(data.links) || !data.links.length) throw new Error("桑基图需要连线");
    data.years = data.years.map(Number);
    const ids = new Set(data.nodes.map((n) => n.id));
    data.links.forEach((lk) => {
      if (!ids.has(lk.source) || !ids.has(lk.target)) throw new Error("连线引用了未知节点");
      if (!Array.isArray(lk.values) || lk.values.length !== data.years.length) {
        throw new Error(`连线 ${lk.source}→${lk.target} 数值数量必须与年份一致`);
      }
      lk.values = lk.values.map(Number);
    });
    return data;
  }

  function toCSV(data) {
    const lines = ["year,source,target,value"];
    data.links.forEach((lk) => {
      data.years.forEach((y, i) => {
        lines.push([y, lk.source, lk.target, lk.values[i]].map(DM.csvEscape).join(","));
      });
    });
    return lines.join("\n");
  }

  function fromCSV(text) {
    const rows = DM.parseCSV(text);
    if (rows.length < 2) throw new Error("CSV 内容不足");
    const header = rows[0].map((h) => h.toLowerCase());
    const iy = header.indexOf("year"), is = header.indexOf("source"), it = header.indexOf("target"), iv = header.indexOf("value");
    if ([iy, is, it, iv].some((i) => i < 0)) throw new Error("CSV 需要 year,source,target,value 列");
    const years = [];
    const nodeIds = [];
    const linkMap = new Map();
    for (let r = 1; r < rows.length; r++) {
      const year = Number(rows[r][iy]);
      const source = rows[r][is];
      const target = rows[r][it];
      const value = Number(rows[r][iv]);
      if (!years.includes(year)) years.push(year);
      if (!nodeIds.includes(source)) nodeIds.push(source);
      if (!nodeIds.includes(target)) nodeIds.push(target);
      const key = source + "→" + target;
      if (!linkMap.has(key)) linkMap.set(key, { source, target, bag: {} });
      linkMap.get(key).bag[year] = value;
    }
    years.sort((a, b) => a - b);
    const leftGuess = new Set([...linkMap.values()].map((l) => l.source));
    const nodes = nodeIds.map((id, i) => ({
      id,
      name: id,
      side: leftGuess.has(id) && ![...linkMap.values()].some((l) => l.target === id) ? "left" : ([...linkMap.values()].some((l) => l.source === id) ? "left" : "right"),
      color: DM.SERIES_COLORS[i % DM.SERIES_COLORS.length],
    }));
    const links = [...linkMap.values()].map((l) => ({
      source: l.source,
      target: l.target,
      values: years.map((y) => l.bag[y] || 0),
    }));
    return validate({ title: DEFAULT.title, unit: DEFAULT.unit, years, nodes, links });
  }

  function fromJSON(text) {
    return validate(clone(typeof text === "string" ? JSON.parse(text) : text));
  }

  function linkValue(lk, yearInfo, easing) {
    return DM.interpolateSeries(lk.values, null, yearInfo, easing);
  }

  function bezier(p0, p1, p2, p3, t) {
    const u = 1 - t;
    return {
      x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
      y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
    };
  }

  function render(ctx, env) {
    const data = env.data;
    const L = DM.layoutMetrics(env);
    const yearInfo = DM.yearAt(env.progress, data.years);
    const left = data.nodes.filter((n) => n.side !== "right");
    const right = data.nodes.filter((n) => n.side === "right");
    const values = data.links.map((lk) => Math.max(0, DM.interpolateSeries(lk.values, data.years, yearInfo, env.easing)));

    const nodeVal = {};
    data.nodes.forEach((n) => { nodeVal[n.id] = 0; });
    data.links.forEach((lk, i) => {
      nodeVal[lk.source] += values[i];
      nodeVal[lk.target] += values[i];
    });

    const top = L.padT + 10;
    const height = env.height - L.padT - L.padB - 10;
    const gap = 14;
    function stack(nodes, x) {
      const total = nodes.reduce((s, n) => s + nodeVal[n.id], 0) || 1;
      const usable = height - gap * (nodes.length - 1);
      let y = top;
      const pos = {};
      nodes.forEach((n) => {
        const h = Math.max(10, (nodeVal[n.id] / total) * usable);
        pos[n.id] = { x, y, h, w: env.portrait ? 22 : 26, node: n, cursor: 0 };
        y += h + gap;
      });
      return pos;
    }

    const xL = env.portrait ? 150 : 210;
    const xR = env.width - (env.portrait ? 172 : 236);
    const leftPos = stack(left, xL);
    const rightPos = stack(right, xR);

    if (!env.chartOnly) {
    ctx.fillStyle = env.theme.ink;
    ctx.font = `800 ${env.portrait ? 34 : 30}px ${env.font}`;
    ctx.textAlign = "left";
    ctx.fillText(data.title || "动态桑基流向", L.padL, env.portrait ? 108 : 78);
    ctx.fillStyle = env.theme.muted;
    ctx.font = `500 ${L.labelSize}px ${env.font}`;
    ctx.fillText((data.unit || "") + "  ·  带宽随流量呼吸", L.padL, env.portrait ? 136 : 104);
    ctx.fillStyle = DM.withAlpha(env.theme.ink, 0.1);
    ctx.font = `800 ${L.yearSize}px ${env.font}`;
    ctx.textAlign = "right";
    ctx.fillText(String(Math.round(yearInfo.year)), env.width - 48, env.portrait ? 150 : 118);
    }
    if (env.hudOnly) return {};

    const anchors = {};
    data.links.forEach((lk, i) => {
      const v = values[i];
      if (v <= 0.001) return;
      const s = leftPos[lk.source] || rightPos[lk.source];
      const t = rightPos[lk.target] || leftPos[lk.target];
      if (!s || !t) return;
      const totalS = nodeVal[lk.source] || 1;
      const totalT = nodeVal[lk.target] || 1;
      const hS = (v / totalS) * s.h;
      const hT = (v / totalT) * t.h;
      const yS = s.y + s.cursor;
      const yT = t.y + t.cursor;
      s.cursor += hS;
      t.cursor += hT;
      const x0 = s.x + s.w;
      const x1 = t.x;
      const p0 = { x: x0, y: yS };
      const p1 = { x: x0 + (x1 - x0) * 0.45, y: yS };
      const p2 = { x: x0 + (x1 - x0) * 0.55, y: yT };
      const p3 = { x: x1, y: yT };
      const p0b = { x: x0, y: yS + hS };
      const p1b = { x: p1.x, y: yS + hS };
      const p2b = { x: p2.x, y: yT + hT };
      const p3b = { x: x1, y: yT + hT };

      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.bezierCurveTo(p1.x, p1.y, p2.x, p2.y, p3.x, p3.y);
      ctx.lineTo(p3b.x, p3b.y);
      ctx.bezierCurveTo(p2b.x, p2b.y, p1b.x, p1b.y, p0b.x, p0b.y);
      ctx.closePath();
      const grad = ctx.createLinearGradient(x0, 0, x1, 0);
      grad.addColorStop(0, DM.withAlpha(s.node.color, 0.55));
      grad.addColorStop(1, DM.withAlpha(t.node.color, 0.5));
      ctx.fillStyle = grad;
      ctx.fill();

      const particles = Math.max(3, Math.round(v / 4));
      for (let k = 0; k < particles; k++) {
        const phase = DM.fract(env.t * (0.18 + (k % 5) * 0.03) + k / particles + DM.hashStr(lk.source + lk.target) % 97 / 97);
        const midT = phase;
        const a = bezier(p0, p1, p2, p3, midT);
        const b = bezier(p0b, p1b, p2b, p3b, midT);
        const yy = DM.lerp(a.y, b.y, 0.5);
        const xx = DM.lerp(a.x, b.x, 0.5);
        ctx.fillStyle = DM.withAlpha("#ffffff", 0.75);
        ctx.beginPath();
        ctx.arc(xx, yy, env.portrait ? 3.2 : 2.6, 0, DM.TAU);
        ctx.fill();
      }

      const mid = bezier(
        { x: x0, y: yS + hS / 2 },
        { x: p1.x, y: yS + hS / 2 },
        { x: p2.x, y: yT + hT / 2 },
        { x: x1, y: yT + hT / 2 },
        0.5
      );
      anchors[lk.source + "-" + lk.target] = { x: mid.x, y: mid.y, label: s.node.name + "→" + t.node.name, value: v };
    });

    function drawNodes(pos) {
      Object.values(pos).forEach((p) => {
        ctx.fillStyle = p.node.color;
        DM.roundRect(ctx, p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.fillStyle = env.theme.ink;
        ctx.font = `700 ${env.portrait ? 16 : 15}px ${env.font}`;
        ctx.textAlign = p.node.side === "right" ? "left" : "right";
        const tx = p.node.side === "right" ? p.x + p.w + 10 : p.x - 10;
        ctx.fillText(p.node.name, tx, p.y + p.h / 2 + 5);
        ctx.fillStyle = env.theme.muted;
        ctx.font = `500 12px ${env.font}`;
        ctx.fillText(DM.formatNumber(nodeVal[p.node.id], 1), tx, p.y + p.h / 2 + 22);
        anchors[p.node.id] = { x: p.x + p.w / 2, y: p.y + p.h / 2, label: p.node.name, value: nodeVal[p.node.id], color: p.node.color };
      });
    }
    drawNodes(leftPos);
    drawNodes(rightPos);

    const lead = left.slice().sort((a, b) => nodeVal[b.id] - nodeVal[a.id])[0];
    if (lead && anchors[lead.id]) anchors.leader = { ...anchors[lead.id], id: lead.id };
    if (anchors.renew) anchors.leader = { ...anchors.renew, id: "renew" };
    return anchors;
  }

  DM.templates.sankey = {
    id: "sankey",
    name: "能量桑基流向",
    caption: "动态能量桑基 · 结构洗牌",
    defaultData: DEFAULT,
    clone, validate, toCSV, fromCSV, fromJSON,
    toJSON(data) { return JSON.stringify(data, null, 2); },
    render,
    titles: { heading: "全球电力结构洗牌", sub: "煤炭退潮，风光与数字负荷抬头" },
  };
  const marks = DM.defaultMarkers(18);
  marks.titles[0].heading = "全球电力结构洗牌";
  marks.titles[0].sub = "煤炭退潮，风光与数字负荷抬头";
  marks.focus[0].target = "renew";
  marks.milestones[0].title = "风光反超预期";
  marks.milestones[0].body = "可再生带宽迅速变宽，粒子流从化石能源改道。";
  marks.milestones[0].target = "renew";
  DM.templates.sankey.markers = marks;
})();
