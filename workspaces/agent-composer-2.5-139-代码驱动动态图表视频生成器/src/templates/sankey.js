/* ==========================================================================
 * Template 03 · Sankey Energy Flow（桑基能流图）
 * ========================================================================== */

(function () {
  const {
    TAU,
    clamp,
    lerp,
    fract,
    withAlpha,
    mixHex,
    shadeHex,
    fmtNum,
    hashStr,
    fillRoundRect,
    strokeRoundRect,
    setFont,
    ellipsisText,
    cubicPoint,
  } = DM.u;

  const YEARS = [2015, 2020, 2025, 2030];
  const SOURCES = ['煤炭', '石油', '天然气', '水电核电', '风能', '光伏'];
  const TARGETS = ['电力', '工业', '交通', '建筑'];
  // values in 亿吨标准煤, order = TARGETS
  const FLOWS = {
    2015: {
      煤炭: [14.8, 8.2, 0.2, 2.0],
      石油: [0.4, 1.2, 3.8, 0.4],
      天然气: [0.6, 0.9, 0.5, 0.4],
      水电核电: [3.6, 1.0, 0.2, 0.4],
      风能: [2.2, 0.1, 0.05, 0.05],
      光伏: [0.85, 0.1, 0.02, 0.03],
    },
    2020: {
      煤炭: [15.2, 9.0, 0.3, 2.5],
      石油: [0.3, 1.4, 4.4, 0.5],
      天然气: [1.1, 1.5, 0.8, 0.8],
      水电核电: [4.6, 1.3, 0.3, 0.4],
      风能: [3.1, 0.2, 0.05, 0.05],
      光伏: [1.55, 0.15, 0.04, 0.06],
    },
    2025: {
      煤炭: [13.5, 9.4, 0.6, 4.0],
      石油: [0.3, 1.3, 5.1, 0.5],
      天然气: [1.3, 1.6, 1.1, 1.2],
      水电核电: [5.2, 1.4, 0.4, 0.4],
      风能: [4.7, 0.3, 0.1, 0.1],
      光伏: [3.05, 0.25, 0.08, 0.12],
    },
    2030: {
      煤炭: [11.0, 9.4, 0.8, 4.8],
      石油: [0.2, 1.0, 5.3, 0.5],
      天然气: [1.2, 1.5, 1.4, 1.5],
      水电核电: [5.6, 1.5, 0.6, 0.5],
      风能: [7.2, 0.5, 0.15, 0.15],
      光伏: [6.3, 0.5, 0.2, 0.2],
    },
  };

  const SAMPLE = [];
  YEARS.forEach((year) => {
    SOURCES.forEach((src) => {
      TARGETS.forEach((dst, i) => {
        SAMPLE.push({ 年份: year, 来源: src, 去向: dst, 数值: FLOWS[year][src][i] });
      });
    });
  });

  function matchesClean(name) {
    return /(水|核|风|光|清洁|可再生|新能源|solar|wind|hydro|nuclear|clean|renew|geo|biomass)/i.test(String(name));
  }

  function getLayout(W, H, vertical) {
    if (vertical) {
      return {
        kickerY: 50,
        titleY: 82,
        yearBaseline: 174,
        yearSize: 78,
        kpi: { x: 44, y: 204, w: W - 88, h: 92 },
        plot: { x: 0, y: 326, w: W, h: H - 326 - 198 },
        sourceX: 128,
        targetX: 556,
        nodeW: 12,
        gapS: 18,
        gapT: 26,
        sourceLabelX: 114,
        targetLabelX: 582,
        labelFont: 13.5,
        subFont: 11.5,
        topFade: 200,
        bottomFade: 120,
        camCx: W * 0.5,
        camCy: 326 + (H - 326 - 198) * 0.5,
        noteY: H - 168,
      };
    }
    return {
      kickerY: 38,
      titleY: 66,
      yearBaseline: 148,
      yearSize: 62,
      kpi: { x: W - 64 - 316, y: 28, w: 316, h: 112 },
      plot: { x: 0, y: 180, w: W, h: 444 },
      sourceX: 300,
      targetX: 976,
      nodeW: 14,
      gapS: 15,
      gapT: 25,
      sourceLabelX: 284,
      targetLabelX: 1004,
      labelFont: 14.5,
      subFont: 11.5,
      topFade: 160,
      bottomFade: 92,
      camCx: W * 0.5,
      camCy: 180 + 444 * 0.52,
      noteY: H - 56,
    };
  }

  function buildYearLayout(model, year, L) {
    const flowMap = model.flowsByYear[year] || {};
    const total = model.totals[year] || 0;
    const outSum = {};
    const inSum = {};
    model.sources.forEach((s) => {
      outSum[s] = 0;
      model.targets.forEach((d) => {
        outSum[s] += (flowMap[s] && flowMap[s][d]) || 0;
      });
    });
    model.targets.forEach((d) => {
      inSum[d] = 0;
      model.sources.forEach((s) => {
        inSum[d] += (flowMap[s] && flowMap[s][d]) || 0;
      });
    });
    const srcOrder = model.sources.slice().sort((a, b) => outSum[b] - outSum[a]);
    const dstOrder = model.targets.slice().sort((a, b) => inSum[b] - inSum[a]);
    const flowH = total > 0 ? (L.plot.h - L.gapS * (srcOrder.length - 1)) / total : 0;

    const nodesS = {};
    let y = L.plot.y;
    srcOrder.forEach((s) => {
      const h = outSum[s] * flowH;
      nodesS[s] = { top: y, h, cy: y + h / 2, colorIdx: model.sources.indexOf(s) };
      y += h + L.gapS;
    });

    const dstStackH = total * flowH + L.gapT * (dstOrder.length - 1);
    const dstStart = L.plot.y + (L.plot.h - dstStackH) / 2;
    const nodesT = {};
    let ty = dstStart;
    dstOrder.forEach((d) => {
      const h = inSum[d] * flowH;
      nodesT[d] = { top: ty, h, cy: ty + h / 2, colorIdx: model.targets.indexOf(d) };
      ty += h + L.gapT;
    });

    const flowGeom = {};
    const cursorIn = {};
    model.targets.forEach((d) => {
      cursorIn[d] = nodesT[d].top;
    });
    const srcSorted = srcOrder.slice().sort((a, b) => model.sources.indexOf(a) - model.sources.indexOf(b));
    srcSorted.forEach((s) => {
      let sy = nodesS[s].top;
      model.targets.forEach((d) => {
        const v = (flowMap[s] && flowMap[s][d]) || 0;
        const fh = v * flowH;
        flowGeom[s + '\u0001' + d] = {
          sy0: sy,
          sy1: sy + fh,
          ty0: cursorIn[d],
          ty1: cursorIn[d] + fh,
          v,
        };
        sy += fh;
        cursorIn[d] += fh;
      });
    });

    return { total, flowH, nodesS, nodesT, flowGeom, outSum, inSum, srcOrder, dstOrder };
  }

  DM.registerTemplate({
    id: 'sankey',
    name: '桑基能流图',
    short: '桑基能流',
    en: 'ENERGY SANKEY',
    order: 3,
    accent: '#ffb454',
    description: '能源从来源流向部门，可视化结构切换与清洁能源占比',
    dataSpec: {
      kind: 'long',
      unit: '亿吨标准煤',
      hint: '列：年份, 来源, 去向, 数值；同一来源→去向可只写有流量的组合。',
      sample: SAMPLE,
      columns: ['年份', '来源', '去向', '数值'],
    },
    sampleData: SAMPLE,
    defaultStory: {
      badge: 'ENERGY FLOW · 桑基流向',
      title: '中国能源结构转型',
      subtitle: '2015–2030 · 一次能源流向与结构演进',
      outroTitle: '从煤炭时代，走向多能互补',
      outroSubtitle: '风光装机狂飙，电力部门成为清洁转型的主战场。',
      watermark: '@DataMotion Studio',
    },
    defaultFocusTarget: '光伏',
    defaultMilestones(duration) {
      return [
        {
          start: duration * 0.26,
          duration: 2.0,
          title: '2015 → 2020 · 煤炭仍占主导',
          desc: '煤炭消费占比从 60% 降至 54%，风电与光伏开始规模化起步。',
          target: '煤炭',
        },
        {
          start: duration * 0.57,
          duration: 2.0,
          title: '2025 · 风光装机跃升',
          desc: '风电与光伏合计占比突破 15%，新增装机连续多年位居全球第一。',
          target: '光伏',
        },
        {
          start: duration * 0.80,
          duration: 2.0,
          title: '2030 · 非化石能源成增量主体',
          desc: '光伏与风电合计占比接近四分之一，清洁能源占比升至 37.7%。',
          target: '光伏',
        },
      ];
    },
    focusTargets(model) {
      if (!model) return ['光伏'];
      return model.sources.concat(model.targets);
    },
    normalize(rows) {
      if (!Array.isArray(rows) || rows.length < 2) throw new Error('桑基图至少需要 2 行数据');
      const req = ['年份', '来源', '去向', '数值'];
      const firstKeys = Object.keys(rows[0]);
      const missing = req.filter((k) => !firstKeys.includes(k));
      if (missing.length) throw new Error('桑基图缺少列：' + missing.join('、'));
      const yearSet = new Set();
      const sourceOrder = [];
      const targetOrder = [];
      const byYear = new Map();
      rows.forEach((r, i) => {
        const year = Number(r['年份']);
        const src = String(r['来源'] || '').trim();
        const dst = String(r['去向'] || '').trim();
        const val = Number(r['数值']);
        if (!isFinite(year)) throw new Error(`第 ${i + 1} 行「年份」不是有效数字`);
        if (!src) throw new Error(`第 ${i + 1} 行「来源」不能为空`);
        if (!dst) throw new Error(`第 ${i + 1} 行「去向」不能为空`);
        if (!isFinite(val) || val < 0) throw new Error(`第 ${i + 1} 行「数值」必须是非负数字`);
        if (src === dst) throw new Error(`第 ${i + 1} 行来源与去向不能同名（${src}）`);
        if (!sourceOrder.includes(src)) sourceOrder.push(src);
        if (!targetOrder.includes(dst)) targetOrder.push(dst);
        yearSet.add(year);
        if (!byYear.has(year)) byYear.set(year, new Map());
        const ym = byYear.get(year);
        const key = src + '\u0001' + dst;
        if (ym.has(key)) throw new Error(`${year} 年「${src} → ${dst}」存在重复数值`);
        ym.set(key, { src, dst, val });
      });
      const years = Array.from(yearSet).sort((a, b) => a - b);
      if (years.length < 2) throw new Error('桑基图至少需要 2 个不同年份');
      const allMap = {};
      const totals = {};
      const srcSum = {};
      const dstSum = {};
      sourceOrder.forEach((s) => (srcSum[s] = 0));
      targetOrder.forEach((d) => (dstSum[d] = 0));
      years.forEach((y) => {
        const ym = byYear.get(y);
        const flows = {};
        sourceOrder.forEach((s) => (flows[s] = {}));
        let total = 0;
        ym.forEach(({ src, dst, val }) => {
          flows[src][dst] = val;
          total += val;
          srcSum[src] += val;
          dstSum[dst] += val;
        });
        if (total <= 0) throw new Error(`${y} 年的总流量必须大于 0`);
        allMap[y] = flows;
        totals[y] = total;
      });
      const sources = sourceOrder.filter((s) => srcSum[s] > 0);
      const targets = targetOrder.filter((d) => dstSum[d] > 0);
      if (sources.length < 2) throw new Error('桑基图至少需要 2 个有流量的来源');
      if (targets.length < 2) throw new Error('桑基图至少需要 2 个有流量的去向');
      const flowsByYear = {};
      years.forEach((y) => {
        flowsByYear[y] = {};
        sources.forEach((s) => {
          flowsByYear[y][s] = {};
          targets.forEach((d) => {
            flowsByYear[y][s][d] = (allMap[y][s] && allMap[y][s][d]) || 0;
          });
        });
      });
      return { years, sources, targets, flowsByYear, totals };
    },
    render(ctx, env) {
      const { W, H, vertical, pal, data, t, dataProgress, beat, story } = env;
      if (!data || !data.years || data.years.length < 2) return {};
      const L = getLayout(W, H, vertical);
      const nY = data.years.length;
      const p = clamp(dataProgress, 0, 1);
      const u = p * (nY - 1);
      const i0 = Math.min(nY - 2, Math.floor(u));
      const frac = clamp(u - i0, 0, 1);
      const yA = data.years[i0];
      const yB = data.years[i0 + 1];
      const yearNow = lerp(yA, yB, frac);
      const layoutA = buildYearLayout(data, yA, L);
      const layoutB = buildYearLayout(data, yB, L);
      const flowHNow = lerp(layoutA.flowH, layoutB.flowH, frac);
      const totalNow = lerp(layoutA.total, layoutB.total, frac);

      // Interpolated nodes & flows
      const nodesS = {};
      data.sources.forEach((s) => {
        const a = layoutA.nodesS[s];
        const b = layoutB.nodesS[s];
        const top = lerp(a.top, b.top, frac);
        const h = lerp(a.h, b.h, frac);
        nodesS[s] = { top, h, cy: top + h / 2 };
      });
      const nodesT = {};
      data.targets.forEach((d) => {
        const a = layoutA.nodesT[d];
        const b = layoutB.nodesT[d];
        const top = lerp(a.top, b.top, frac);
        const h = lerp(a.h, b.h, frac);
        nodesT[d] = { top, h, cy: top + h / 2 };
      });

      const flowList = [];
      const flowV = {};
      data.sources.forEach((s) => {
        data.targets.forEach((d) => {
          const key = s + '\u0001' + d;
          const ga = layoutA.flowGeom[key];
          const gb = layoutB.flowGeom[key];
          const vNow = lerp(ga.v, gb.v, frac);
          flowV[key] = vNow;
          const th = vNow * flowHNow;
          let sy0;
          let ty0;
          if (ga.v > 1e-9 && gb.v > 1e-9) {
            sy0 = lerp(ga.sy0, gb.sy0, frac);
            ty0 = lerp(ga.ty0, gb.ty0, frac);
          } else if (ga.v > 1e-9) {
            sy0 = lerp(ga.sy0, nodesS[s].cy - th / 2, frac);
            ty0 = lerp(ga.ty0, nodesT[d].cy - th / 2, frac);
          } else {
            sy0 = lerp(nodesS[s].cy - th / 2, gb.sy0, frac);
            ty0 = lerp(nodesT[d].cy - th / 2, gb.ty0, frac);
          }
          flowList.push({ s, d, v: vNow, sy0, sy1: sy0 + th, ty0, ty1: ty0 + th, th });
        });
      });
      flowList.sort((a, b) => b.th - a.th);

      // Clean energy / leader KPI
      const cleanSources = data.sources.filter(matchesClean);
      const kpiMode = cleanSources.length > 0 ? 'clean' : 'leader';
      const kpiSources =
        kpiMode === 'clean' ? cleanSources : [data.sources.slice().sort((a, b) => layoutB.outSum[b] - layoutB.outSum[a])[0]];
      const shareAt = (layout) => {
        let sum = 0;
        kpiSources.forEach((s) => (sum += layout.outSum[s] || 0));
        return layout.total > 0 ? sum / layout.total : 0;
      };
      const shareA = shareAt(layoutA);
      const shareB = shareAt(layoutB);
      const shareNow = lerp(shareA, shareB, frac);
      const firstLayout = buildYearLayout(data, data.years[0], L);
      const share0 = shareAt(firstLayout);
      const shareDelta = (shareNow - share0) * 100;

      // Focus camera
      const fw = clamp(env.focusWeight || 0, 0, 1);
      const focusName = fw > 0.002 ? env.focusTarget : null;
      const isSrcFocus = focusName && data.sources.includes(focusName);
      const isDstFocus = focusName && data.targets.includes(focusName);
      const strength = env.focusStrength || 1;
      const hasCam = (isSrcFocus || isDstFocus) && fw > 0.002;
      let camScale = 1;
      let camTx = 0;
      let camTy = 0;
      let focusNode = null;
      let focusColor = pal.accent;
      if (hasCam) {
        camScale = 1 + 0.12 * fw * strength;
        const node = isSrcFocus ? nodesS[focusName] : nodesT[focusName];
        const nx = isSrcFocus ? L.sourceX + L.nodeW / 2 : L.targetX + L.nodeW / 2;
        const plotCx = (L.sourceX + L.nodeW + L.targetX) / 2;
        const plotCy = L.plot.y + L.plot.h / 2;
        const blend = 0.18 * clamp(fw * strength, 0, 1.2);
        const fx = lerp(plotCx, nx, blend);
        const fy = lerp(plotCy, node.cy, blend);
        camTx = L.camCx - fx * camScale;
        camTy = L.camCy - fy * camScale;
        focusNode = { x: nx, cy: node.cy, h: node.h, isSrc: isSrcFocus, name: focusName };
        const idx = isSrcFocus ? data.sources.indexOf(focusName) : data.targets.indexOf(focusName);
        focusColor = isSrcFocus
          ? (pal.sources && pal.sources[idx % pal.sources.length]) || pal.series[idx % pal.series.length]
          : (pal.targets && pal.targets[idx % pal.targets.length]) || pal.series[idx % pal.series.length];
      }
      const applyCam = (x, y) => ({ x: x * camScale + camTx, y: y * camScale + camTy });
      const titleDim = 1 - 0.92 * clamp(env.titleCover || 0, 0, 1);
      const focusDim = 1 - 0.55 * fw;

      // ---------------- KPI card -------------------------------------------------
      const kx = L.kpi.x;
      const ky = L.kpi.y;
      const kw = L.kpi.w;
      const kh = L.kpi.h;
      ctx.save();
      ctx.globalAlpha = clamp(1 - 0.88 * fw, 0, 1) * clamp((t - 0.2) / 0.5, 0, 1);
      if (pal.glow > 0) {
        ctx.shadowColor = withAlpha(pal.accent, 0.22);
        ctx.shadowBlur = 24;
      }
      fillRoundRect(ctx, kx, ky, kw, kh, vertical ? 16 : 18, pal.panelStrong);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      strokeRoundRect(ctx, kx, ky, kw, kh, vertical ? 16 : 18, withAlpha(pal.accent, 0.38), 1.2);

      const kColor = kpiMode === 'clean' ? (pal.accent3 || pal.accent) : pal.accent;
      const kLabel =
        kpiMode === 'clean' ? 'CLEAN SHARE · 清洁能源占比' : 'TOP SOURCE · 第一来源占比';
      const barX = kx + 18;
      const barW = kw - 36;
      const barY = ky + kh - (vertical ? 12 : 14);
      const pctTxt = fmtNum(shareNow * 100, 1) + '%';

      if (vertical) {
        setFont(ctx, 10.5, 800, 'body', pal);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '1.2px';
        ctx.fillStyle = kColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(kLabel, kx + 20, ky + 22);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

        setFont(ctx, 40, 900, 'heading', pal);
        ctx.fillStyle = pal.ink;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        ctx.fillText(pctTxt, kx + 20, ky + 70);
        const pctW = ctx.measureText(pctTxt).width;

        // delta pill next to the big number
        const sign = shareDelta >= 0 ? '+' : '−';
        const deltaTxt = sign + fmtNum(Math.abs(shareDelta), 1) + ' pp';
        setFont(ctx, 12, 750, 'mono', pal);
        const pillW = ctx.measureText(deltaTxt).width + 24;
        const pillX = kx + 20 + pctW + 12;
        const pillY = ky + 43;
        fillRoundRect(ctx, pillX, pillY, pillW, 24, 12, withAlpha(kColor, 0.16));
        ctx.fillStyle = kColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(deltaTxt, pillX + 12, pillY + 12.5);

        const totalX = kx + kw - 20;
        setFont(ctx, 11.5, 600, 'body', pal);
        ctx.fillStyle = pal.inkFaint;
        ctx.textAlign = 'right';
        ctx.fillText('能源消费总量', totalX, ky + 26);
        setFont(ctx, 21, 800, 'mono', pal);
        ctx.fillStyle = pal.ink;
        ctx.fillText(fmtNum(totalNow, 1), totalX, ky + 52);
        setFont(ctx, 10.5, 600, 'body', pal);
        ctx.fillStyle = pal.inkSoft;
        ctx.fillText('亿吨标准煤', totalX, ky + 70);
      } else {
        setFont(ctx, 9.5, 800, 'body', pal);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0.9px';
        ctx.fillStyle = kColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(kLabel, kx + 16, ky + 20);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

        setFont(ctx, 36, 900, 'heading', pal);
        ctx.fillStyle = pal.ink;
        ctx.textBaseline = 'alphabetic';
        ctx.textAlign = 'left';
        ctx.fillText(pctTxt, kx + 16, ky + 78);
        const pctW = Math.min(ctx.measureText(pctTxt).width, 132);

        // delta pill next to the big number
        const sign = shareDelta >= 0 ? '+' : '−';
        const deltaTxt = sign + fmtNum(Math.abs(shareDelta), 1) + ' pp';
        setFont(ctx, 11.5, 750, 'mono', pal);
        const pillW = ctx.measureText(deltaTxt).width + 22;
        const pillX = kx + 16 + pctW + 9;
        const pillY = ky + 46;
        fillRoundRect(ctx, pillX, pillY, pillW, 23, 11.5, withAlpha(kColor, 0.16));
        ctx.fillStyle = kColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(deltaTxt, pillX + 11, pillY + 12);

        const totalX = kx + kw - 16;
        setFont(ctx, 10.5, 650, 'body', pal);
        ctx.fillStyle = pal.inkFaint;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        ctx.fillText('总量 · TOTAL', totalX, ky + 21);
        setFont(ctx, 21, 800, 'mono', pal);
        ctx.fillStyle = pal.ink;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(fmtNum(totalNow, 1), totalX, ky + 50);
        setFont(ctx, 9.5, 600, 'body', pal);
        ctx.fillStyle = pal.inkSoft;
        ctx.textBaseline = 'middle';
        ctx.fillText('亿吨标准煤', totalX, ky + 68);
      }

      // progress bar
      fillRoundRect(ctx, barX, barY, barW, 5, 2.5, withAlpha(pal.ink, 0.1));
      const shareClamped = clamp(shareNow, 0, 1);
      if (shareClamped > 0.004) {
        const grad = ctx.createLinearGradient(barX, 0, barX + barW, 0);
        grad.addColorStop(0, withAlpha(kColor, 0.65));
        grad.addColorStop(1, kColor);
        fillRoundRect(ctx, barX, barY, Math.max(4, barW * shareClamped), 5, 2.5, grad);
      }
      ctx.restore();

      // ---------------- Sankey (camera transformed + clipped) ---------------------
      ctx.save();
      ctx.beginPath();
      const clipTop = hasCam ? Math.max(12, L.plot.y - 58) : 14;
      ctx.rect(10, clipTop, W - 20, H - clipTop - 72);
      ctx.clip();
      ctx.translate(camTx, camTy);
      ctx.scale(camScale, camScale);

      const sx0 = L.sourceX + L.nodeW;
      const tx1 = L.targetX;
      const bend = (tx1 - sx0) * 0.46;
      const hs = (s) => hashStr('sk-' + s);
      const contentAlpha = titleDim;

      // Ribbons
      ctx.save();
      flowList.forEach((f) => {
        if (f.th <= 0.02) return;
        const isFocusBand = hasCam && (f.s === focusName || f.d === focusName);
        const alpha = (pal.flat ? 0.46 : 0.54) * contentAlpha * (hasCam ? (isFocusBand ? 1 : focusDim * 0.78) : 1);
        if (alpha <= 0.01) return;
        const sIdx = data.sources.indexOf(f.s);
        const dIdx = data.targets.indexOf(f.d);
        const c1 = (pal.sources && pal.sources[sIdx % pal.sources.length]) || pal.series[sIdx % pal.series.length];
        const c2 = (pal.targets && pal.targets[dIdx % pal.targets.length]) || pal.series[dIdx % pal.series.length];
        const grad = ctx.createLinearGradient(sx0, 0, tx1, 0);
        grad.addColorStop(0, withAlpha(c1, alpha));
        grad.addColorStop(1, withAlpha(c2, alpha));
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(sx0, f.sy0);
        ctx.bezierCurveTo(sx0 + bend, f.sy0, tx1 - bend, f.ty0, tx1, f.ty0);
        ctx.lineTo(tx1, f.ty1);
        ctx.bezierCurveTo(tx1 - bend, f.ty1, sx0 + bend, f.sy1, sx0, f.sy1);
        ctx.closePath();
        ctx.fill();
        // faint upper edge highlight
        if (pal.glow > 0 && f.th > 4) {
          ctx.strokeStyle = withAlpha(mixHex(c1, c2, 0.5), alpha * 0.55);
          ctx.lineWidth = 0.9;
          ctx.beginPath();
          ctx.moveTo(sx0, f.sy0);
          ctx.bezierCurveTo(sx0 + bend, f.sy0, tx1 - bend, f.ty0, tx1, f.ty0);
          ctx.stroke();
        }
      });
      ctx.restore();

      // Flow particles
      ctx.save();
      flowList.forEach((f) => {
        if (f.th < 4.5 || titleDim < 0.3) return;
        const isFocusBand = hasCam && (f.s === focusName || f.d === focusName);
        const aBase = hasCam ? (isFocusBand ? 1 : focusDim * 0.55) : 1;
        if (aBase <= 0.04) return;
        const sIdx = data.sources.indexOf(f.s);
        const dIdx = data.targets.indexOf(f.d);
        const c1 = (pal.sources && pal.sources[sIdx % pal.sources.length]) || pal.series[sIdx % pal.series.length];
        const c2 = (pal.targets && pal.targets[dIdx % pal.targets.length]) || pal.series[dIdx % pal.series.length];
        const pColor = mixHex(c1, '#ffffff', 0.45);
        const seed = hs(f.s + '>' + f.d) % 1;
        const count = f.th > 12 ? 3 : 2;
        for (let k = 0; k < count; k++) {
          const q = fract(t * 0.23 + seed + k / count);
          const qy = clamp(q, 0.02, 0.98);
          const yTop = lerp(f.sy0, f.ty0, qy);
          const yBot = lerp(f.sy1, f.ty1, qy);
          const midY = (yTop + yBot) / 2;
          const pt = cubicPoint(
            { x: sx0, y: midY },
            { x: sx0 + bend, y: midY },
            { x: tx1 - bend, y: midY },
            { x: tx1, y: midY },
            qy
          );
          const fade = Math.sin(Math.PI * clamp(q, 0.001, 0.999));
          const r = clamp(f.th * 0.16, 1.6, 3.4);
          ctx.save();
          ctx.globalAlpha = clamp(aBase * contentAlpha * Math.pow(fade, 0.55), 0, 1);
          if (pal.glow > 0) {
            ctx.shadowColor = pColor;
            ctx.shadowBlur = 10;
          }
          ctx.fillStyle = pColor;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y, r, 0, TAU);
          ctx.fill();
          ctx.restore();
        }
      });
      ctx.restore();

      // Nodes + labels
      data.sources.forEach((s, idx) => {
        const n = nodesS[s];
        if (n.h <= 0.1) return;
        const color = (pal.sources && pal.sources[idx % pal.sources.length]) || pal.series[idx % pal.series.length];
        const isFocus = hasCam && s === focusName;
        const alpha = contentAlpha * (hasCam ? (isFocus || s === focusName ? 1 : focusDim) : 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (pal.glow > 0) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 14 * pal.glow + (isFocus ? 12 * beat.pulse : 0);
        }
        fillRoundRect(ctx, L.sourceX, n.top, L.nodeW, n.h, Math.min(5, n.h / 2), color);
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        fillRoundRect(ctx, L.sourceX + 2, n.top + 1, 2.5, Math.max(0, n.h - 2), 1.2, withAlpha('#ffffff', 0.35));
        if (isFocus) {
          strokeRoundRect(ctx, L.sourceX - 4, n.top - 4, L.nodeW + 8, n.h + 8, 7, withAlpha(pal.accent, 0.85), 1.6);
        }

        // Labels: right aligned to the left of node
        const labelA = contentAlpha * (hasCam ? (isFocus || s === focusName ? 1 : 0.74) : 1);
        ctx.globalAlpha = labelA;
        if (n.h >= 34) {
          setFont(ctx, L.labelFont, 800, 'heading', pal);
          ctx.fillStyle = pal.ink;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(s, L.sourceLabelX, n.cy - 9);
          setFont(ctx, L.subFont, 650, 'mono', pal);
          ctx.fillStyle = pal.inkSoft;
          ctx.fillText(fmtNum(n.h / flowHNow, 1) + ' 亿tce', L.sourceLabelX, n.cy + 10);
        } else {
          setFont(ctx, vertical ? 12.5 : 13, 750, 'body', pal);
          ctx.fillStyle = pal.ink;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'middle';
          ctx.fillText(s + ' ' + fmtNum(n.h / flowHNow, 1), L.sourceLabelX, n.cy + 0.5);
        }
        ctx.restore();
      });

      data.targets.forEach((d, idx) => {
        const n = nodesT[d];
        if (n.h <= 0.1) return;
        const color = (pal.targets && pal.targets[idx % pal.targets.length]) || pal.series[idx % pal.series.length];
        const isFocus = hasCam && d === focusName;
        const alpha = contentAlpha * (hasCam ? (isFocus || d === focusName ? 1 : focusDim) : 1);
        ctx.save();
        ctx.globalAlpha = alpha;
        if (pal.glow > 0) {
          ctx.shadowColor = color;
          ctx.shadowBlur = 14 * pal.glow + (isFocus ? 12 * beat.pulse : 0);
        }
        fillRoundRect(ctx, L.targetX, n.top, L.nodeW, n.h, Math.min(5, n.h / 2), color);
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        fillRoundRect(ctx, L.targetX + 2, n.top + 1, 2.5, Math.max(0, n.h - 2), 1.2, withAlpha('#ffffff', 0.3));
        if (isFocus) {
          strokeRoundRect(ctx, L.targetX - 4, n.top - 4, L.nodeW + 8, n.h + 8, 7, withAlpha(pal.accent, 0.85), 1.6);
        }

        ctx.globalAlpha = contentAlpha * (hasCam ? (isFocus || d === focusName ? 1 : 0.74) : 1);
        if (n.h >= (vertical ? 34 : 30)) {
          setFont(ctx, L.labelFont, 800, 'heading', pal);
          ctx.fillStyle = pal.ink;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(d, L.targetLabelX, n.cy - 9);
          const share = totalNow > 0 ? (n.h / flowHNow / totalNow) * 100 : 0;
          setFont(ctx, L.subFont, 650, 'mono', pal);
          ctx.fillStyle = pal.inkSoft;
          ctx.fillText(fmtNum(share, 1) + '% · ' + fmtNum(n.h / flowHNow, 1), L.targetLabelX, n.cy + 10);
        } else {
          setFont(ctx, vertical ? 12.5 : 13, 750, 'body', pal);
          ctx.fillStyle = pal.ink;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(d, L.targetLabelX, n.cy + 0.5);
        }
        ctx.restore();
      });

      ctx.restore(); // camera clip end

      // ---------------- Header --------------------------------------------------
      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(64, L.kickerY - 2, 18, 3);
      setFont(ctx, vertical ? 12 : 12.5, 800, 'body', pal);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2.2px';
      ctx.fillStyle = pal.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('ENERGY FLOW  ·  桑基能流', 90, L.kickerY);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

      setFont(ctx, vertical ? 21 : 22, 700, 'heading', pal);
      ctx.fillStyle = pal.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText(ellipsisText(ctx, story.title || '', vertical ? W - 128 : 720), 64, L.titleY);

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
      fillRoundRect(ctx, 67, L.yearBaseline + (vertical ? 15 : 13), 56, 4, 2, pal.accent);

      // footer note
      setFont(ctx, 12, 600, 'body', pal);
      ctx.fillStyle = pal.inkFaint;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('单位：亿吨标准煤 · 能源流向示意数据', 64, L.noteY);
      ctx.restore();

      // ---------------- Camera focus HUD ------------------------------------------
      if (hasCam && focusNode) {
        ctx.save();
        ctx.globalAlpha = clamp(fw, 0, 1);
        const kx2 = L.kpi.x;
        const ky2 = L.kpi.y;
        const kw2 = L.kpi.w;
        const kh2 = L.kpi.h;
        if (pal.glow > 0) {
          ctx.shadowColor = withAlpha(focusColor, 0.4);
          ctx.shadowBlur = 24;
        }
        fillRoundRect(ctx, kx2, ky2, kw2, kh2, vertical ? 16 : 18, pal.panelStrong);
        ctx.shadowBlur = 0;
        ctx.shadowColor = 'transparent';
        strokeRoundRect(ctx, kx2, ky2, kw2, kh2, vertical ? 16 : 18, withAlpha(focusColor, 0.55), 1.3);
        setFont(ctx, 10.5, 800, 'body', pal);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '1.8px';
        ctx.fillStyle = focusColor;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('CAMERA FOCUS · 智能聚焦', kx2 + 20, ky2 + 24);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        setFont(ctx, vertical ? 30 : 34, 850, 'heading', pal);
        ctx.fillStyle = pal.ink;
        ctx.textBaseline = 'alphabetic';
        ctx.fillText(focusNode.name, kx2 + 20, ky2 + (vertical ? 66 : 70));
        setFont(ctx, vertical ? 12.5 : 13, 650, 'body', pal);
        ctx.fillStyle = pal.inkSoft;
        ctx.textBaseline = 'middle';
        const val = focusNode.h / flowHNow;
        const shareVal = totalNow > 0 ? (val / totalNow) * 100 : 0;
        ctx.fillText(
          (focusNode.isSrc ? '能源来源' : '消费部门') + ' · 流量 ' + fmtNum(val, 1) + ' 亿tce',
          kx2 + 20,
          ky2 + kh2 - 24
        );
        setFont(ctx, 22, 850, 'mono', pal);
        ctx.fillStyle = focusColor;
        ctx.textAlign = 'right';
        ctx.fillText(fmtNum(shareVal, 1) + '%', kx2 + kw2 - 18, ky2 + (vertical ? 58 : 62));
        ctx.restore();

        // node pointer tag
        const sp = applyCam(focusNode.x, focusNode.cy);
        const tagTxt = focusNode.name + ' · ' + fmtNum(shareVal, 1) + '%';
        setFont(ctx, 13.5, 750, 'body', pal);
        const tw = ctx.measureText(tagTxt).width + 28;
        let tx = focusNode.isSrc ? sp.x + 26 : sp.x - 26 - tw;
        if (tx < 20) tx = sp.x + 26;
        let ty = sp.y - focusNode.h * camScale * 0.5 - 46;
        ty = clamp(ty, 150, H - 140);
        ctx.save();
        ctx.globalAlpha = clamp(fw, 0, 1);
        fillRoundRect(ctx, tx, ty, tw, 30, 15, pal.panelStrong);
        strokeRoundRect(ctx, tx, ty, tw, 30, 15, withAlpha(focusColor, 0.7), 1.2);
        ctx.fillStyle = focusColor;
        ctx.beginPath();
        ctx.arc(tx + 13, ty + 15, 4, 0, TAU);
        ctx.fill();
        setFont(ctx, 13, 700, 'body', pal);
        ctx.fillStyle = pal.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tagTxt, tx + 22, ty + 15.5);
        ctx.restore();
      }

      // Anchors
      const anchors = {};
      data.sources.forEach((s) => {
        anchors[s] = applyCam(L.sourceX + L.nodeW, nodesS[s].cy);
      });
      data.targets.forEach((d) => {
        anchors[d] = applyCam(L.targetX, nodesT[d].cy);
      });
      let leadName = focusName && (isSrcFocus || isDstFocus) && fw > 0.2 ? focusName : '煤炭';
      if (!data.sources.includes(leadName) && !data.targets.includes(leadName)) leadName = data.sources[0];
      if (data.sources.includes(leadName)) {
        anchors.leader = applyCam(L.sourceX, nodesS[leadName].cy);
      } else {
        anchors.leader = applyCam(L.targetX, nodesT[leadName].cy);
      }
      anchors.center = { x: W * 0.5, y: hasCam ? L.camCy : L.plot.y + L.plot.h * 0.5 };
      return anchors;
    },
  });
})();