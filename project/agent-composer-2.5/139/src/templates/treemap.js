/* ==========================================================================
 * Template 04 · Zoomable Treemap（缩放矩形树图）
 * ========================================================================== */

(function () {
  const {
    TAU,
    clamp,
    lerp,
    withAlpha,
    mixHex,
    shadeHex,
    fmtNum,
    fillRoundRect,
    strokeRoundRect,
    roundRectPath,
    setFont,
    ellipsisText,
    textOn,
  } = DM.u;

  const YEARS = [2020, 2021, 2022, 2023, 2024, 2025];
  const COMPANIES = [
    { name: '英伟达', sector: '半导体', values: [0.32, 0.73, 0.36, 1.0, 3.3, 4.4] },
    { name: '台积电', sector: '半导体', values: [0.56, 0.62, 0.45, 0.5, 0.9, 1.2] },
    { name: '博通', sector: '半导体', values: [0.35, 0.42, 0.24, 0.35, 0.75, 1.05] },
    { name: '微软', sector: '软件云', values: [1.6, 2.5, 1.8, 2.8, 3.1, 3.7] },
    { name: '亚马逊', sector: '软件云', values: [1.6, 1.7, 0.85, 1.55, 2.3, 2.4] },
    { name: '谷歌', sector: '软件云', values: [1.2, 1.9, 1.15, 1.75, 2.3, 2.4] },
    { name: 'Meta', sector: '互联网', values: [0.78, 0.92, 0.32, 0.78, 1.5, 1.65] },
    { name: '腾讯控股', sector: '互联网', values: [0.72, 0.62, 0.45, 0.42, 0.5, 0.6] },
    { name: '阿里巴巴', sector: '互联网', values: [0.65, 0.4, 0.24, 0.25, 0.24, 0.28] },
    { name: '苹果', sector: '消费科技', values: [2.0, 2.9, 2.1, 3.0, 3.9, 3.6] },
    { name: '特斯拉', sector: '消费科技', values: [0.66, 1.06, 0.39, 0.79, 1.3, 1.1] },
    { name: '三星电子', sector: '消费科技', values: [0.5, 0.5, 0.35, 0.37, 0.38, 0.4] },
  ];

  const SAMPLE = [];
  YEARS.forEach((year, yi) => {
    COMPANIES.forEach((c) => {
      SAMPLE.push({ 年份: year, 公司: c.name, 市值: c.values[yi], 板块: c.sector });
    });
  });

  function getLayout(W, H, vertical) {
    if (vertical) {
      return {
        kickerY: 50,
        titleY: 82,
        yearBaseline: 176,
        yearSize: 80,
        kpi: { x: 44, y: 204, w: W - 88, h: 94 },
        plot: { x: 44, y: 324, w: W - 88, h: H - 324 - 174 },
        headerH: 28,
        groupGap: 10,
        cellGap: 3,
        noteY: H - 154,
        camCx: W * 0.5,
        camCy: 324 + (H - 324 - 174) * 0.5,
      };
    }
    return {
      kickerY: 38,
      titleY: 66,
      yearBaseline: 148,
      yearSize: 62,
      kpi: { x: W - 64 - 316, y: 28, w: 316, h: 112 },
      plot: { x: 64, y: 176, w: W - 128, h: 452 },
      headerH: 24,
      groupGap: 9,
      cellGap: 3,
      noteY: H - 60,
      camCx: W * 0.5,
      camCy: 176 + 452 * 0.5,
    };
  }

  function buildSplitTree(items, depth) {
    if (items.length === 1) return { leaf: true, name: items[0], leaves: items };
    const k = Math.max(1, Math.floor(items.length / 2));
    const leftItems = items.slice(0, k);
    const rightItems = items.slice(k);
    return {
      leaf: false,
      dir: depth % 2 === 0 ? 'v' : 'h',
      left: buildSplitTree(leftItems, depth + 1),
      right: buildSplitTree(rightItems, depth + 1),
      leaves: items,
    };
  }

  // Fixed-topology binary partition: every leaf keeps its relative position
  // across years and only resizes smoothly (never flashes or crosses over).
  function placeTree(node, rect, sumOf, out) {
    if (rect.w <= 0.01 || rect.h <= 0.01) return;
    if (node.leaf) {
      out[node.name] = rect;
      return;
    }
    let sL = 0;
    let sR = 0;
    node.left.leaves.forEach((k) => (sL += sumOf(k)));
    node.right.leaves.forEach((k) => (sR += sumOf(k)));
    const sAll = sL + sR;
    if (sAll <= 0) return;
    if (node.dir === 'v') {
      const wL = (rect.w * sL) / sAll;
      placeTree(node.left, { x: rect.x, y: rect.y, w: wL, h: rect.h }, sumOf, out);
      placeTree(node.right, { x: rect.x + wL, y: rect.y, w: rect.w - wL, h: rect.h }, sumOf, out);
    } else {
      const hL = (rect.h * sL) / sAll;
      placeTree(node.left, { x: rect.x, y: rect.y, w: rect.w, h: hL }, sumOf, out);
      placeTree(node.right, { x: rect.x, y: rect.y + hL, w: rect.w, h: rect.h - hL }, sumOf, out);
    }
  }

  function ensureSectorTree(model) {
    if (model._sectorTree) return;
    const aggSector = {};
    const aggCompany = {};
    model.sectors.forEach((s) => (aggSector[s] = 0));
    model.companies.forEach((c) => (aggCompany[c.name] = 0));
    model.years.forEach((y) => {
      const vals = model.valuesByYear[y] || {};
      model.companies.forEach((c) => {
        const v = vals[c.name] || 0;
        aggCompany[c.name] += v;
        if (aggSector[c.sector] != null) aggSector[c.sector] += v;
      });
    });
    const sectorOrder = model.sectors
      .slice()
      .sort((a, b) => aggSector[b] - aggSector[a] || model.sectors.indexOf(a) - model.sectors.indexOf(b));
    model._sectorOrder = sectorOrder;
    model._sectorTree = buildSplitTree(sectorOrder, 0);
    model._companyTree = {};
    model._companyKeys = {};
    model.sectors.forEach((sec) => {
      const names = model.companies.filter((c) => c.sector === sec).map((c) => c.name);
      const ordered = names
        .slice()
        .sort((a, b) => aggCompany[b] - aggCompany[a] || names.indexOf(a) - names.indexOf(b));
      model._companyKeys[sec] = ordered;
      model._companyTree[sec] = buildSplitTree(ordered, 0);
    });
  }

  function buildYearLayout(model, year, L) {
    ensureSectorTree(model);
    const vals = model.valuesByYear[year] || {};
    const total = model.totals[year] || 0;
    if (total <= 0) return { groups: {}, cells: {}, total: 0 };

    const sectorSum = {};
    model.sectors.forEach((sec) => {
      let sum = 0;
      model.companies.forEach((c) => {
        if (c.sector === sec) sum += vals[c.name] || 0;
      });
      sectorSum[sec] = sum;
    });
    const rawRects = {};
    placeTree(model._sectorTree, L.plot, (sec) => sectorSum[sec] || 0, rawRects);

    const groups = {};
    const cells = {};
    const gap = L.groupGap;
    model._sectorOrder.forEach((sec) => {
      const raw = rawRects[sec];
      if (!raw) return;
      const rect = {
        x: raw.x + gap / 2,
        y: raw.y + gap / 2,
        w: Math.max(0, raw.w - gap),
        h: Math.max(0, raw.h - gap),
      };
      groups[sec] = { x: rect.x, y: rect.y, w: rect.w, h: rect.h, value: sectorSum[sec] || 0 };
      const inner = {
        x: rect.x + 5,
        y: rect.y + L.headerH,
        w: Math.max(0, rect.w - 10),
        h: Math.max(0, rect.h - L.headerH - 5),
      };
      const compRects = {};
      placeTree(model._companyTree[sec], inner, (name) => vals[name] || 0, compRects);
      model._companyKeys[sec].forEach((name) => {
        const r = compRects[name];
        if (!r) return;
        cells[name] = { x: r.x, y: r.y, w: r.w, h: r.h, value: vals[name] || 0 };
      });
    });
    return { groups, cells, total };
  }

  function fmtCap(v) {
    return '$' + fmtNum(v, v >= 1 ? 1 : 2) + 'T';
  }

  DM.registerTemplate({
    id: 'treemap',
    name: '缩放矩形树图',
    short: '版图树图',
    en: 'ZOOM TREEMAP',
    order: 4,
    accent: '#5ff0c0',
    description: '市值版图随年份面积重组、排名换位，支持双击聚焦放大',
    dataSpec: {
      kind: 'long',
      unit: '万亿美元',
      hint: '列：年份, 公司, 市值, 板块；每家公司每个年份各一行，市值须大于 0。',
      sample: SAMPLE,
      columns: ['年份', '公司', '市值', '板块'],
    },
    sampleData: SAMPLE,
    defaultStory: {
      badge: 'TREEMAP · 版图重构',
      title: '全球科技股市值版图',
      subtitle: '2020–2025 · 面积代表市值 · 单位：万亿美元',
      outroTitle: '算力时代，王座已经易主',
      outroSubtitle: '2025 年英伟达市值 4.4 万亿美元登顶，五年增长 13 倍，半导体成为新一轮科技周期的核心。',
      watermark: '@DataMotion Studio',
    },
    defaultFocusTarget: '英伟达',
    defaultMilestones(duration) {
      return [
        {
          start: duration * 0.27,
          duration: 2.0,
          title: '2021 · 科技五巨头高歌猛进',
          desc: '苹果、微软市值双双突破 2.5 万亿美元，流动性牛市推高软件与消费电子板块。',
          target: '苹果',
        },
        {
          start: duration * 0.57,
          duration: 2.0,
          title: '2023 · AI 算力点燃英伟达',
          desc: '生成式 AI 军备竞赛全面爆发，英伟达市值突破 1 万亿美元，跻身万亿俱乐部。',
          target: '英伟达',
        },
        {
          start: duration * 0.80,
          duration: 2.0,
          title: '2024 · 英伟达市值狂飙',
          desc: '英伟达一年暴涨超 3 倍至 3.3 万亿美元，与苹果、微软同处第一梯队，半导体占比突破 24%。',
          target: '英伟达',
        },
      ];
    },
    focusTargets(model) {
      if (!model) return ['英伟达'];
      return model.companies.map((c) => c.name).concat(model.sectors);
    },
    normalize(rows) {
      if (!Array.isArray(rows) || rows.length < 3) throw new Error('矩形树图至少需要 3 行数据');
      const req = ['年份', '公司', '市值', '板块'];
      const firstKeys = Object.keys(rows[0]);
      const missing = req.filter((k) => !firstKeys.includes(k));
      if (missing.length) throw new Error('矩形树图缺少列：' + missing.join('、'));
      const yearSet = new Set();
      const companyOrder = [];
      const sectorOrder = [];
      const companySector = {};
      const byYear = new Map();
      rows.forEach((r, i) => {
        const year = Number(r['年份']);
        const name = String(r['公司'] || '').trim();
        const sector = String(r['板块'] || '').trim() || '其他';
        const val = Number(r['市值']);
        if (!isFinite(year)) throw new Error(`第 ${i + 1} 行「年份」不是有效数字`);
        if (!name) throw new Error(`第 ${i + 1} 行「公司」不能为空`);
        if (!isFinite(val) || val <= 0) throw new Error(`第 ${i + 1} 行「市值」必须为正数`);
        if (!companySector[name]) {
          companySector[name] = sector;
          companyOrder.push(name);
        } else if (companySector[name] !== sector) {
          throw new Error(`公司「${name}」在不同年份被分到了不同板块（${companySector[name]} / ${sector}）`);
        }
        if (!sectorOrder.includes(sector)) sectorOrder.push(sector);
        yearSet.add(year);
        if (!byYear.has(year)) byYear.set(year, new Map());
        const ym = byYear.get(year);
        if (ym.has(name)) throw new Error(`「${name}」在 ${year} 年存在重复市值`);
        ym.set(name, val);
      });
      const years = Array.from(yearSet).sort((a, b) => a - b);
      if (years.length < 2) throw new Error('矩形树图至少需要 2 个不同年份');
      if (companyOrder.length < 3) throw new Error('矩形树图至少需要 3 家公司');
      const valuesByYear = {};
      const totals = {};
      years.forEach((y) => {
        const ym = byYear.get(y);
        valuesByYear[y] = {};
        let total = 0;
        companyOrder.forEach((name) => {
          if (!ym.has(name)) throw new Error(`「${name}」缺少 ${y} 年市值`);
          const val = ym.get(name);
          valuesByYear[y][name] = val;
          total += val;
        });
        totals[y] = total;
      });
      const companies = companyOrder.map((name) => ({ name, sector: companySector[name] }));
      const sectors = sectorOrder.slice();
      return { years, companies, sectors, valuesByYear, totals };
    },
    hitTest(env, x, y) {
      const model = env && env.data;
      const hit = model && model._tmLastHit;
      if (!hit) return null;
      if (hit.zoomName) return { zoomed: hit.zoomName };
      const inRect = (r) => r && x >= r.x && x <= r.x + r.w && y >= r.y && y <= r.y + r.h;
      const cs = hit.cells.slice().sort((a, b) => a.w * a.h - b.w * b.h);
      for (const c of cs) {
        if (inRect(c)) return { type: 'company', name: c.name };
      }
      for (const g of hit.groups) {
        if (inRect(g)) return { type: 'sector', name: g.name };
      }
      return null;
    },
    render(ctx, env) {
      const { W, H, vertical, pal, data, t, dataProgress, beat, story, options } = env;
      if (!data || !data.years || data.years.length < 2) return {};
      const L = getLayout(W, H, vertical);
      const nY = data.years.length;
      const p = clamp(dataProgress, 0, 1);
      const u = p * (nY - 1);
      const i0 = Math.min(nY - 2, Math.floor(u));
      const frac = clamp(u - i0, 0, 1);
      const yearNow = lerp(data.years[i0], data.years[i0 + 1], frac);

      // Cache treemap layouts per data/aspect
      const cacheKey = `${W}x${H}:${L.plot.x},${L.plot.y},${L.plot.w},${L.plot.h}:${L.headerH}`;
      if (!data._tmCache || data._tmCache.key !== cacheKey) {
        const layouts = data.years.map((y) => buildYearLayout(data, y, L));
        data._tmCache = { key: cacheKey, layouts };
      }
      const lA = data._tmCache.layouts[i0];
      const lB = data._tmCache.layouts[i0 + 1];
      const totalNow = lerp(lA.total, lB.total, frac);

      // Interpolated sector groups
      const groups = {};
      data.sectors.forEach((sec, idx) => {
        const a = lA.groups[sec];
        const b = lB.groups[sec];
        if (!a && !b) return;
        const ra = a || { x: (b.x + b.w / 2), y: (b.y + b.h / 2), w: 0.01, h: 0.01, value: 0 };
        const rb = b || { x: (a.x + a.w / 2), y: (a.y + a.h / 2), w: 0.01, h: 0.01, value: 0 };
        groups[sec] = {
          name: sec,
          idx,
          x: lerp(ra.x, rb.x, frac),
          y: lerp(ra.y, rb.y, frac),
          w: lerp(ra.w, rb.w, frac),
          h: lerp(ra.h, rb.h, frac),
          value: lerp(a ? a.value : 0, b ? b.value : 0, frac),
        };
      });

      // Interpolated company cells
      const rawCells = data.companies.map((c, idx) => {
        const a = lA.cells[c.name];
        const b = lB.cells[c.name];
        if (!a && !b) return null;
        const ga = groups[c.sector] || { x: L.plot.x, y: L.plot.y, w: 10, h: 10 };
        const ra = a || { x: ga.x + ga.w / 2, y: ga.y + ga.h / 2, w: 0.01, h: 0.01, value: 0 };
        const rb = b || { x: ra.x, y: ra.y, w: 0.01, h: 0.01, value: 0 };
        const secIdx = data.sectors.indexOf(c.sector);
        const baseColor = (pal.sectors && pal.sectors[secIdx % pal.sectors.length]) || pal.series[secIdx % pal.series.length];
        const tone = [0, 0.13, -0.12, 0.22, -0.2, 0.06][idx % 6];
        return {
          name: c.name,
          sector: c.sector,
          secIdx,
          baseColor,
          fill: shadeHex(baseColor, tone),
          x: lerp(ra.x, rb.x, frac),
          y: lerp(ra.y, rb.y, frac),
          w: Math.max(0, lerp(ra.w, rb.w, frac)),
          h: Math.max(0, lerp(ra.h, rb.h, frac)),
          value: lerp(a ? a.value : 0, b ? b.value : 0, frac),
        };
      });
      const cells = rawCells.filter(Boolean);
      const sortedByValue = cells.slice().sort((a, b) => b.value - a.value);
      sortedByValue.forEach((c, i) => (c.rank = i + 1));
      const leader = sortedByValue[0] || null;

      // Zoom target: keyframe focus has priority, then interactive zoom
      const fw = clamp(env.focusWeight || 0, 0, 1);
      let zoomName = null;
      let zoomW = 0;
      let zoomStrength = 1;
      const hasTarget = (name) => !!name && (groups[name] || cells.some((c) => c.name === name));
      if (fw > 0.002 && hasTarget(env.focusTarget)) {
        zoomName = env.focusTarget;
        zoomW = fw;
        zoomStrength = env.focusStrength || 1;
      } else if (options && options.treemapZoom && hasTarget(options.treemapZoom)) {
        zoomName = options.treemapZoom;
        zoomW = 1;
      }
      let zoomCell = null;
      let zoomGroup = null;
      let zoomRect = null;
      if (zoomName) {
        zoomCell = cells.find((c) => c.name === zoomName) || null;
        zoomGroup = groups[zoomName] || null;
        zoomRect = zoomCell || zoomGroup;
      }
      let camScale = 1;
      let camTx = 0;
      let camTy = 0;
      if (zoomRect && zoomW > 0.002) {
        const isCellZoom = !!zoomCell;
        const fit = clamp(
          Math.min(
            (W * (isCellZoom ? 0.4 : 0.52)) / Math.max(zoomRect.w, 40),
            (H * (isCellZoom ? 0.34 : 0.46)) / Math.max(zoomRect.h, 30)
          ),
          1.04,
          isCellZoom ? 1.72 : 1.45
        );
        camScale = 1 + (fit - 1) * zoomW * zoomStrength;
        const plotCx = L.plot.x + L.plot.w / 2;
        const plotCy = L.plot.y + L.plot.h / 2;
        const zcx = zoomRect.x + zoomRect.w / 2;
        const zcy = zoomRect.y + zoomRect.h / 2;
        const blend = (isCellZoom ? 0.42 : 0.32) * clamp(zoomW * zoomStrength, 0, 1.2);
        const fx = lerp(plotCx, zcx, blend);
        const fy = lerp(plotCy, zcy, blend);
        camTx = L.camCx - fx * camScale;
        camTy = L.camCy - fy * camScale;
      }
      const applyCam = (x, y) => ({ x: x * camScale + camTx, y: y * camScale + camTy });
      const screenRect = (r) => ({
        x: r.x * camScale + camTx,
        y: r.y * camScale + camTy,
        w: r.w * camScale,
        h: r.h * camScale,
      });
      const contentAlpha = 1 - 0.92 * clamp(env.titleCover || 0, 0, 1);
      const zoomDim = 1 - 0.62 * zoomW;

      // ---------------- Plot (camera transformed + clipped) ---------------------
      ctx.save();
      roundRectPath(ctx, L.plot.x - 6, L.plot.y - 6, L.plot.w + 12, L.plot.h + 12, 14);
      ctx.clip();
      ctx.save();
      ctx.translate(camTx, camTy);
      ctx.scale(camScale, camScale);

      // Sector panels
      Object.values(groups)
        .sort((a, b) => b.w * b.h - a.w * a.h)
        .forEach((g) => {
          if (g.w < 1 || g.h < 1) return;
          const color = (pal.sectors && pal.sectors[g.idx % pal.sectors.length]) || pal.series[g.idx % pal.series.length];
          const inZoomGroup = zoomName && (zoomGroup === g || (zoomCell && zoomCell.sector === g.name));
          let alpha = contentAlpha * (zoomName ? (inZoomGroup ? 1 : 0.42) : 1);
          if (zoomCell && inZoomGroup) alpha = contentAlpha * (1 - 0.45 * zoomW);
          ctx.save();
          ctx.globalAlpha = alpha;
          fillRoundRect(ctx, g.x, g.y, g.w, g.h, 9, pal.paper ? withAlpha(color, 0.09) : withAlpha(color, 0.1));
          strokeRoundRect(ctx, g.x, g.y, g.w, g.h, 9, withAlpha(color, 0.34), 1.1);
          // header
          if (g.w > 86 && g.h > L.headerH + 22) {
            ctx.save();
            roundRectPath(ctx, g.x, g.y, g.w, L.headerH + 4, 8);
            ctx.clip();
            ctx.fillStyle = withAlpha(color, pal.paper ? 0.14 : 0.16);
            ctx.fillRect(g.x, g.y, g.w, L.headerH);
            ctx.restore();
            const hf = vertical ? 14 : 13.5;
            setFont(ctx, hf, 800, 'heading', pal);
            ctx.fillStyle = pal.paper ? shadeHex(color, -0.18) : shadeHex(color, 0.18);
            ctx.textAlign = 'left';
            ctx.textBaseline = 'middle';
            ctx.fillText(ellipsisText(ctx, g.name, Math.max(20, g.w - 116)), g.x + 10, g.y + L.headerH / 2 + 0.5);
            setFont(ctx, vertical ? 12.5 : 12, 700, 'mono', pal);
            ctx.fillStyle = pal.inkSoft;
            ctx.textAlign = 'right';
            ctx.fillText(fmtCap(g.value), g.x + g.w - 9, g.y + L.headerH / 2 + 0.5);
          }
          ctx.restore();
        });

      // Cells: draw large first, focused last
      const drawOrder = cells.slice().sort((a, b) => {
        const az = zoomCell ? (a === zoomCell ? 1 : 0) : 0;
        const bz = zoomCell ? (b === zoomCell ? 1 : 0) : 0;
        if (az !== bz) return az - bz;
        return b.w * b.h - a.w * a.h;
      });
      drawOrder.forEach((c) => {
        const gap = L.cellGap / 2;
        const x = c.x + gap;
        const y = c.y + gap;
        const w = Math.max(0, c.w - L.cellGap);
        const h = Math.max(0, c.h - L.cellGap);
        if (w < 1.2 || h < 1.2) return;
        const isZoomedCell = zoomCell && c === zoomCell;
        const inZoomGroup = zoomName && (isZoomedCell || (zoomGroup && c.sector === zoomName));
        let alpha = contentAlpha * (zoomName ? (inZoomGroup ? 1 : Math.max(0.34, zoomDim * 0.92)) : 1);
        const r = clamp(Math.min(w, h) * 0.14, 2.5, 8);
        ctx.save();
        ctx.globalAlpha = alpha;

        const grad = ctx.createLinearGradient(x, y, x + w, y + h);
        grad.addColorStop(0, shadeHex(c.fill, 0.12));
        grad.addColorStop(1, shadeHex(c.fill, -0.14));
        ctx.fillStyle = grad;
        if (pal.glow > 0 && (c.rank <= 3 || isZoomedCell)) {
          ctx.shadowColor = withAlpha(c.baseColor, 0.45);
          ctx.shadowBlur = (isZoomedCell ? 26 : 12) * pal.glow;
        }
        fillRoundRect(ctx, x, y, w, h, r, grad);
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        strokeRoundRect(ctx, x + 0.5, y + 0.5, w - 1, h - 1, r, withAlpha('#ffffff', pal.paper ? 0.22 : 0.18), 1);

        // top glossy highlight
        if (h > 26 && !pal.flat) {
          ctx.save();
          roundRectPath(ctx, x, y, w, h, r);
          ctx.clip();
          const hg = ctx.createLinearGradient(0, y, 0, y + Math.min(26, h * 0.45));
          hg.addColorStop(0, withAlpha('#ffffff', 0.16));
          hg.addColorStop(1, withAlpha('#ffffff', 0));
          ctx.fillStyle = hg;
          ctx.fillRect(x, y, w, Math.min(28, h * 0.5));
          ctx.restore();
        }

        // Cell content (clipped to cell)
        if (w >= 40 && h >= 30) {
          ctx.save();
          roundRectPath(ctx, x + 1, y + 1, Math.max(1, w - 2), Math.max(1, h - 2), Math.max(1, r - 1));
          ctx.clip();
          const dark = pal.paper ? textOn(c.fill) === '#ffffff' : hexIsDarkLabel(c.baseColor);
          const fg = dark ? '#ffffff' : '#0a0e18';
          const pad = clamp(Math.min(w, h) * 0.1, 5, 13);

          // rank pill
          if (w >= 66 && h >= 70) {
            const rankTxt = '#' + c.rank;
            setFont(ctx, clamp(Math.min(w, h) * 0.11, 9.5, 12), 800, 'mono', pal);
            const rw = ctx.measureText(rankTxt).width + 12;
            fillRoundRect(ctx, x + pad, y + pad, rw, 17, 8.5, withAlpha(fg, dark ? 0.22 : 0.14));
            ctx.fillStyle = fg;
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(rankTxt, x + pad + rw / 2, y + pad + 9);
          }

          // Name + value
          const big = w >= 118 && h >= 78;
          const nameSize = clamp(Math.min(w * 0.16, h * 0.3), 11, big ? 27 : 19);
          setFont(ctx, nameSize, 800, 'heading', pal);
          ctx.fillStyle = fg;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'alphabetic';
          const nameY = y + h - (h >= 48 ? (big ? 34 : 23) : 9);
          const nameMaxW = w - pad * 2;
          if (nameY - nameSize > y + nameSize * 0.2) {
            ctx.fillText(ellipsisText(ctx, c.name, nameMaxW), x + pad, nameY);
          }
          if (h >= 46 && w >= 60) {
            const vSize = clamp(nameSize * 0.56, 10, 15.5);
            setFont(ctx, vSize, 750, 'mono', pal);
            ctx.fillStyle = withAlpha(fg, 0.94);
            ctx.fillText(fmtCap(c.value), x + pad, y + h - pad * (big ? 1.1 : 0.8));
          }
          if (big && h >= 104 && w >= 150) {
            const share = totalNow > 0 ? (c.value / totalNow) * 100 : 0;
            setFont(ctx, 11.5, 700, 'mono', pal);
            ctx.fillStyle = withAlpha(fg, 0.76);
            ctx.textAlign = 'right';
            const shareTxt = fmtNum(share, 1) + '% 份额';
            ctx.fillText(shareTxt, x + w - pad, y + h - pad * 1.15);
          }
          ctx.restore();
        }

        // Focus ring
        if (isZoomedCell && zoomW > 0.02) {
          ctx.globalAlpha = clamp(zoomW, 0, 1);
          strokeRoundRect(ctx, x - 1, y - 1, w + 2, h + 2, r + 1, withAlpha(pal.accent, 0.9), 2.2 + 1 * beat.pulse);
        }
        ctx.restore();
      });

      ctx.restore(); // camera transform
      ctx.restore(); // plot clip

      // Focus ring & pointer tag in screen space
      if (zoomRect && zoomW > 0.05) {
        const sr = screenRect(zoomRect);
        ctx.save();
        ctx.globalAlpha = clamp(zoomW, 0, 1);
        const rr = clamp(Math.min(sr.w, sr.h) * 0.1, 4, 14);
        if (pal.glow > 0) {
          ctx.shadowColor = withAlpha(pal.accent, 0.75);
          ctx.shadowBlur = 24 * pal.glow;
        }
        strokeRoundRect(ctx, sr.x - 2, sr.y - 2, sr.w + 4, sr.h + 4, rr + 2, withAlpha(pal.accent, 0.92), 2.4);
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        ctx.restore();
      }

      // ---------------- Record hit rects (for double-click zoom) -----------------
      const hitCells = cells.map((c) => {
        const sr = screenRect(c);
        return { name: c.name, x: sr.x, y: sr.y, w: sr.w, h: sr.h };
      });
      const hitGroups = Object.values(groups).map((g) => {
        const sr = screenRect(g);
        return { name: g.name, x: sr.x, y: sr.y, w: sr.w, h: sr.h };
      });
      data._tmLastHit = { zoomName, cells: hitCells, groups: hitGroups };

      // ---------------- KPI card / zoom HUD ---------------------------------------
      const kx = L.kpi.x;
      const ky = L.kpi.y;
      const kw = L.kpi.w;
      const kh = L.kpi.h;
      ctx.save();
      ctx.globalAlpha = clamp((t - 0.15) / 0.5, 0, 1) * clamp(1 - 0.9 * zoomW, 0, 1);
      if (pal.glow > 0) {
        ctx.shadowColor = withAlpha(pal.accent, 0.22);
        ctx.shadowBlur = 24;
      }
      fillRoundRect(ctx, kx, ky, kw, kh, vertical ? 16 : 18, pal.panelStrong);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      strokeRoundRect(ctx, kx, ky, kw, kh, vertical ? 16 : 18, withAlpha(pal.accent, 0.36), 1.2);

      setFont(ctx, 10.5, 800, 'body', pal);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '1.8px';
      ctx.fillStyle = pal.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('TOTAL MARKET CAP · 总市值', kx + 20, ky + 24);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

      setFont(ctx, vertical ? 36 : 42, 900, 'heading', pal);
      ctx.fillStyle = pal.ink;
      ctx.textBaseline = 'alphabetic';
      ctx.fillText(fmtCap(totalNow), kx + 20, ky + (vertical ? 70 : 76));

      if (leader) {
        const lColor = leader.baseColor;
        setFont(ctx, vertical ? 12 : 12, 650, 'body', pal);
        ctx.fillStyle = pal.inkFaint;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('市值之王', kx + kw - 18, ky + (vertical ? 35 : 36));
        setFont(ctx, vertical ? 15 : 16, 800, 'heading', pal);
        ctx.fillStyle = lColor;
        ctx.fillText('#' + leader.rank + ' ' + leader.name, kx + kw - 18, ky + (vertical ? 56 : 58));
        const top3 = sortedByValue.slice(0, 3).reduce((a, b) => a + b.value, 0);
        const top3Share = totalNow > 0 ? top3 / totalNow : 0;
        setFont(ctx, 11, 650, 'mono', pal);
        ctx.fillStyle = pal.inkSoft;
        ctx.fillText('TOP3 集中度 ' + fmtNum(top3Share * 100, 1) + '%', kx + kw - 18, ky + (vertical ? 76 : 80));
        // concentration bar
        const barX = kx + 20;
        const barY = ky + kh - 15;
        const barW = kw - 40;
        fillRoundRect(ctx, barX, barY, barW, 5, 2.5, withAlpha(pal.ink, 0.1));
        const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        grad.addColorStop(0, withAlpha(lColor, 0.65));
        grad.addColorStop(1, lColor);
        fillRoundRect(ctx, barX, barY, Math.max(4, barW * clamp(top3Share, 0, 1)), 5, 2.5, grad);
      }
      ctx.restore();

      // Zoom HUD
      if (zoomName && zoomRect) {
        ctx.save();
        ctx.globalAlpha = clamp(zoomW, 0, 1);
        const zCell = zoomCell;
        const zColor = zCell
          ? zCell.baseColor
          : (pal.sectors && pal.sectors[zoomGroup.idx % pal.sectors.length]) || pal.accent;
        if (pal.glow > 0) {
          ctx.shadowColor = withAlpha(zColor, 0.42);
          ctx.shadowBlur = 24;
        }
        fillRoundRect(ctx, kx, ky, kw, kh, vertical ? 16 : 18, pal.panelStrong);
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        strokeRoundRect(ctx, kx, ky, kw, kh, vertical ? 16 : 18, withAlpha(zColor, 0.58), 1.3);
        setFont(ctx, 10.5, 800, 'body', pal);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '1.8px';
        ctx.fillStyle = zColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('ZOOM FOCUS · 聚焦放大', kx + 20, ky + 24);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        setFont(ctx, vertical ? 28 : 32, 850, 'heading', pal);
        ctx.fillStyle = pal.ink;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(zoomName, kx + 20, ky + (vertical ? 62 : 66));
        setFont(ctx, vertical ? 12.5 : 13, 650, 'body', pal);
        ctx.fillStyle = pal.inkSoft;
        ctx.textBaseline = 'middle';
        const zVal = zCell ? zCell.value : zoomGroup.value;
        const zShare = totalNow > 0 ? (zVal / totalNow) * 100 : 0;
        const zSub = zCell
          ? `${zCell.sector} · 排名 #${zCell.rank} · ${fmtCap(zVal)}`
          : `板块 · 占比 ${fmtNum(zShare, 1)}%`;
        ctx.fillText(zSub, kx + 20, ky + kh - 24);
        setFont(ctx, 22, 850, 'mono', pal);
        ctx.fillStyle = zColor;
        ctx.textAlign = 'right';
        ctx.fillText(fmtNum(zShare, 1) + '%', kx + kw - 18, ky + (vertical ? 58 : 60));
        ctx.restore();
      }

      // ---------------- Header -----------------------------------------------------
      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(64, L.kickerY - 2, 18, 3);
      setFont(ctx, vertical ? 12 : 12.5, 800, 'body', pal);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2.2px';
      ctx.fillStyle = pal.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('TREEMAP  ·  版图树图', 90, L.kickerY);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

      setFont(ctx, vertical ? 21 : 22, 700, 'heading', pal);
      ctx.fillStyle = pal.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText(ellipsisText(ctx, story.title || '', vertical ? W - 128 : 660), 64, L.titleY);

      setFont(ctx, L.yearSize, 900, 'heading', pal);
      const yg = ctx.createLinearGradient(64, L.yearBaseline - L.yearSize, 64 + L.yearSize * 2.7, L.yearBaseline);
      if (pal.paper) {
        yg.addColorStop(0, pal.ink);
        yg.addColorStop(1, pal.ink);
      } else {
        yg.addColorStop(0, pal.ink);
        yg.addColorStop(0.55, pal.ink);
        yg.addColorStop(1, pal.accent);
      }
      ctx.fillStyle = yg;
      ctx.textBaseline = 'alphabetic';
      if (pal.glow > 0) {
        ctx.shadowColor = withAlpha(pal.accent, 0.26);
        ctx.shadowBlur = 20;
      }
      ctx.fillText(String(Math.round(yearNow)), 64, L.yearBaseline);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      fillRoundRect(ctx, 67, L.yearBaseline + (vertical ? 15 : 13), 58, 4, 2, pal.accent);

      setFont(ctx, 12, 600, 'body', pal);
      ctx.fillStyle = pal.inkFaint;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('单位：万亿美元 · 双击色块聚焦 / 再次双击返回全景', 64, L.noteY);
      ctx.restore();

      // Anchors
      const anchors = {};
      cells.forEach((c) => {
        anchors[c.name] = applyCam(c.x + c.w / 2, c.y + c.h / 2);
      });
      Object.values(groups).forEach((g) => {
        anchors[g.name] = applyCam(g.x + g.w / 2, g.y + g.h / 2);
      });
      const leadCell = zoomCell || leader;
      anchors.leader = leadCell ? applyCam(leadCell.x + leadCell.w / 2, leadCell.y + leadCell.h / 2) : { x: L.camCx, y: L.camCy };
      anchors.center = { x: L.camCx, y: L.camCy };
      return anchors;
    },
  });

  function hexIsDarkLabel(hex) {
    // Use textOn for consistency with luminance; ensures readable labels on bright sector colors.
    return textOn(hex) === '#ffffff';
  }
})();