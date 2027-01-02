/* ==========================================================================
 * Template 01 · Line Chart Race（动态折线竞速赛跑）
 * ========================================================================== */

(function () {
  const {
    clamp,
    lerp,
    withAlpha,
    mixHex,
    fmtNum,
    roundRectPath,
    fillRoundRect,
    strokeRoundRect,
    fontStr,
    setFont,
    ellipsisText,
    catmullRomPath,
    textOn,
  } = DM.u;

  const SAMPLE = [
    { 年份: 2018, 比亚迪: 24, 特斯拉: 21, 大众集团: 10, 吉利汽车: 8, 宝马集团: 6, 蔚来汽车: 1.1 },
    { 年份: 2019, 比亚迪: 23, 特斯拉: 36.8, 大众集团: 14, 吉利汽车: 11, 宝马集团: 8, 蔚来汽车: 2.1 },
    { 年份: 2020, 比亚迪: 18.9, 特斯拉: 49.9, 大众集团: 23, 吉利汽车: 15, 宝马集团: 12, 蔚来汽车: 4.4 },
    { 年份: 2021, 比亚迪: 59.4, 特斯拉: 93.6, 大众集团: 45, 吉利汽车: 27, 宝马集团: 19, 蔚来汽车: 9.1 },
    { 年份: 2022, 比亚迪: 186, 特斯拉: 131, 大众集团: 57, 吉利汽车: 42, 宝马集团: 30, 蔚来汽车: 12.2 },
    { 年份: 2023, 比亚迪: 302, 特斯拉: 181, 大众集团: 77, 吉利汽车: 82, 宝马集团: 44, 蔚来汽车: 16 },
    { 年份: 2024, 比亚迪: 426, 特斯拉: 179, 大众集团: 88, 吉利汽车: 108, 宝马集团: 55, 蔚来汽车: 22.2 },
    { 年份: 2025, 比亚迪: 460, 特斯拉: 195, 大众集团: 96, 吉利汽车: 132, 宝马集团: 72, 蔚来汽车: 34 },
  ];

  function getLayout(W, H, vertical) {
    if (vertical) {
      return {
        marginX: 46,
        kickerY: 54,
        titleY: 88,
        yearBaseline: 198,
        yearSize: 96,
        plot: { x: 52, y: 268, w: 468, h: 824 },
        xLabelY: 1130,
        labelBox: { x: W - 22 - 164, w: 164, h: 34, gap: 38 },
        labelGap: 38,
        labelFont: 13.5,
        labelValueFont: 13,
        labelPad: 9,
        rankR: 10,
        lineWidth: 3.8,
        gridFont: 12.5,
        xTickFont: 12,
        camCx: 52 + 468 * 0.5,
        camCy: H * 0.49,
      };
    }
    return {
      marginX: 64,
      kickerY: 42,
      titleY: 73,
      yearBaseline: 161,
      yearSize: 86,
      plot: { x: 72, y: 200, w: 962, h: 414 },
      xLabelY: 642,
      labelBox: { x: W - 26 - 208, w: 208, h: 35, gap: 41 },
      labelGap: 41,
      labelFont: 16,
      labelValueFont: 15.5,
      labelPad: 10,
      rankR: 11,
      lineWidth: 3.4,
      gridFont: 13,
      xTickFont: 13,
      camCx: 72 + 962 * 0.53,
      camCy: H * 0.480,
    };
  }

  DM.registerTemplate({
    id: 'line-race',
    name: '动态折线竞速',
    short: '折线竞速',
    en: 'LINE RACE',
    order: 1,
    accent: '#3ff2ff',
    description: '多条发光主线随时间竞速，Y 轴自适应量程与实时排名标签',
    dataSpec: {
      kind: 'wide',
      timeKey: '年份',
      unit: '万辆',
      hint: '第一列为时间/年份，其余每列为一个竞速主体（数值 ≥ 0），至少 2 行 × 3 列。',
      sample: SAMPLE,
      columns: ['年份', '比亚迪', '特斯拉', '大众集团', '吉利汽车', '宝马集团', '蔚来汽车'],
    },
    sampleData: SAMPLE,
    defaultStory: {
      badge: 'DATA STORY · 2026',
      title: '全球新能源车交付量竞速',
      subtitle: '2018–2025 · 谁在冲向百万辆俱乐部？',
      outroTitle: '赛道仍在加速',
      outroSubtitle: '从政策驱动到产品定义，新能源车竞速进入下半场。',
      watermark: '@DataMotion Studio',
    },
    defaultFocusTarget: '比亚迪',
    defaultMilestones(duration) {
      return [
        {
          start: duration * 0.255,
          duration: 2.0,
          title: '2020 · 特斯拉逆势登顶',
          desc: '上海超级工厂产能释放，Model 3 规模交付，特斯拉在行业低谷中完成反超。',
          target: '特斯拉',
        },
        {
          start: duration * 0.59,
          duration: 2.0,
          title: '2022 · 比亚迪绝地反超',
          desc: '全面停售燃油车，DM-i 与纯电双线爆发，年交付量一举突破 186 万辆。',
          target: '比亚迪',
        },
        {
          start: duration * 0.77,
          duration: 2.0,
          title: '2023 · 吉利超越大众',
          desc: '银河与极氪矩阵上量，中国品牌首次在年度榜单上正面击败合资巨头。',
          target: '吉利汽车',
        },
      ];
    },
    focusTargets(model) {
      return (model && model.series ? model.series.map((s) => s.name) : ['比亚迪']);
    },
    normalize(rows) {
      if (!Array.isArray(rows) || rows.length < 2) {
        throw new Error('折线竞速至少需要 2 行时间数据');
      }
      const keys = Object.keys(rows[0]);
      if (keys.length < 3) {
        throw new Error('折线竞速至少需要「时间 + 2 条系列」共 3 列');
      }
      const timeKey = keys[0];
      const ordered = rows.map((r, i) => {
        const tv = Number(r[timeKey]);
        if (!isFinite(tv)) {
          throw new Error(`第 ${i + 1} 行「${timeKey}」的值「${r[timeKey]}」不是有效数字`);
        }
        return { r, tv, i };
      });
      ordered.sort((a, b) => a.tv - b.tv);
      for (let i = 1; i < ordered.length; i++) {
        if (ordered[i].tv === ordered[i - 1].tv) {
          throw new Error(`「${timeKey}」列存在重复时间：${ordered[i].tv}`);
        }
      }
      const names = keys.slice(1);
      const series = names.map((name) => ({ name, values: [] }));
      ordered.forEach(({ r, i }) => {
        series.forEach((s) => {
          const raw = r[s.name];
          const v = Number(raw);
          if (!isFinite(v)) {
            throw new Error(`第 ${i + 1} 行「${s.name}」列「${raw}」不是有效数字`);
          }
          if (v < 0) {
            throw new Error(`第 ${i + 1} 行「${s.name}」不能为负数`);
          }
          s.values.push(v);
        });
      });
      return {
        timeKey,
        times: ordered.map((o) => o.tv),
        series,
        unit: '万辆',
      };
    },
    render(ctx, env) {
      const { W, H, vertical, pal, data, t, dataProgress, beat, theme, story } = env;
      if (!data || !data.series || !data.times || data.times.length < 2) return {};
      const L = getLayout(W, H, vertical);
      const n = data.times.length;
      const p = clamp(dataProgress, 0, 1);
      const u = p * (n - 1);
      const i0 = Math.min(n - 2, Math.floor(u));
      const frac = clamp(u - i0, 0, 1);
      const tNow = lerp(data.times[i0], data.times[i0 + 1], frac);
      const tMin = data.times[0];
      const tMax = data.times[n - 1];
      const xOf = (tv) => L.plot.x + ((tv - tMin) / (tMax - tMin || 1)) * L.plot.w;

      const states = data.series.map((s, si) => {
        const cur = lerp(s.values[i0], s.values[i0 + 1], frac);
        const rawPts = [];
        for (let k = 0; k < i0; k++) {
          rawPts.push({ x: xOf(data.times[k]), v: s.values[k] });
        }
        rawPts.push({ x: xOf(tNow), v: cur });
        return {
          si,
          name: s.name,
          color: pal.series[si % pal.series.length],
          cur,
          rawPts,
          rank: 0,
        };
      });

      const maxVal = Math.max(1e-6, ...states.map((s) => s.cur));
      const yMax = Math.max(10, maxVal * 1.16);
      const yOf = (v) => L.plot.y + L.plot.h - (v / yMax) * L.plot.h;
      states.forEach((s) => {
        s.pts = s.rawPts.map((pt) => ({ x: pt.x, y: yOf(pt.v) }));
      });

      const ranked = states.slice().sort((a, b) => b.cur - a.cur);
      ranked.forEach((s, idx) => {
        s.rank = idx + 1;
      });

      const fwRaw = clamp(env.focusWeight || 0, 0, 1.25);
      const fw = clamp(fwRaw, 0, 1);
      let focusSeries = null;
      if (fw > 0.002 && env.focusTarget) {
        focusSeries = states.find((s) => s.name === env.focusTarget) || null;
      }
      if (fw > 0.002 && !focusSeries) focusSeries = ranked[0];
      const strength = env.focusStrength || 1;
      const hasCam = !!focusSeries && fw > 0.002;
      const camScale = hasCam ? 1 + 0.42 * fw * strength : 1;
      let camFx = 0;
      let camFy = 0;
      let camTx = 0;
      let camTy = 0;
      if (hasCam) {
        const tail = focusSeries.pts[focusSeries.pts.length - 1];
        camFx = tail.x;
        camFy = tail.y;
        camTx = L.camCx - camFx * camScale;
        camTy = L.camCy - camFy * camScale;
      }
      const applyCam = (x, y) => ({ x: x * camScale + camTx, y: y * camScale + camTy });

      ctx.save();
      ctx.textBaseline = 'middle';

      // ---------------- Clipped, camera-transformed chart area ----------------
      ctx.save();
      ctx.beginPath();
      if (fw > 0.01) {
        ctx.rect(14, 18, W - 28, H - 128);
      } else {
        ctx.rect(L.plot.x - 16, L.plot.y - 18, L.plot.w + 34, L.plot.h + 34);
      }
      ctx.clip();
      ctx.translate(camTx, camTy);
      ctx.scale(camScale, camScale);

      // Horizontal grid + baseline
      for (let k = 0; k <= 4; k++) {
        const gy = yOf((yMax * k) / 4);
        ctx.save();
        ctx.strokeStyle = k === 0 ? pal.axis : pal.grid;
        ctx.lineWidth = k === 0 ? 1.3 : 1;
        ctx.setLineDash(k === 0 ? [] : [4, 7]);
        ctx.beginPath();
        ctx.moveTo(L.plot.x, gy);
        ctx.lineTo(L.plot.x + L.plot.w, gy);
        ctx.stroke();
        ctx.restore();
      }
      // Vertical time grid
      ctx.save();
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.setLineDash([3, 8]);
      for (let k = 0; k < n; k++) {
        const gx = xOf(data.times[k]);
        ctx.beginPath();
        ctx.moveTo(gx, L.plot.y);
        ctx.lineTo(gx, L.plot.y + L.plot.h);
        ctx.stroke();
      }
      ctx.restore();

      // Series (draw lower ranked first so leaders sit on top; focus always last)
      const drawOrder = states.slice().sort((a, b) => {
        if (focusSeries) {
          if (a === focusSeries) return 1;
          if (b === focusSeries) return -1;
        }
        return a.cur - b.cur;
      });

      drawOrder.forEach((s) => {
        const isFocus = focusSeries === s && fw > 0.05;
        const alpha = isFocus ? 1 : 1 - 0.8 * fw;
        const pts = s.pts;
        if (!pts.length) return;
        const lw = L.lineWidth * (isFocus ? 1.2 : 1) * (1 - 0.28 * (isFocus ? 0 : fw));

        ctx.save();
        ctx.globalAlpha = alpha;

        if (pts.length >= 2) {
          // Trail gradient fill
          const fillGrad = ctx.createLinearGradient(0, L.plot.y, 0, L.plot.y + L.plot.h);
          const topAlpha = (pal.paper ? 0.16 : 0.23) * (isFocus ? 1.25 : 1);
          fillGrad.addColorStop(0, withAlpha(s.color, topAlpha));
          fillGrad.addColorStop(0.55, withAlpha(s.color, topAlpha * 0.42));
          fillGrad.addColorStop(1, withAlpha(s.color, 0));
          ctx.beginPath();
          catmullRomPath(ctx, pts, 0.5, true);
          ctx.lineTo(pts[pts.length - 1].x, L.plot.y + L.plot.h);
          ctx.lineTo(pts[0].x, L.plot.y + L.plot.h);
          ctx.closePath();
          ctx.fillStyle = fillGrad;
          ctx.fill();
        }

        // Main smooth stroke with glow
        if (pts.length >= 2) {
          ctx.beginPath();
          catmullRomPath(ctx, pts, 0.5, true);
          ctx.lineJoin = 'round';
          ctx.lineCap = 'round';
          if (pal.glow > 0) {
            ctx.save();
            ctx.strokeStyle = withAlpha(s.color, 0.28 * pal.glow);
            ctx.lineWidth = lw * 2.6;
            ctx.shadowColor = s.color;
            ctx.shadowBlur = (isFocus ? 26 : 17) * pal.glow + 2.5 * beat.pulse;
            ctx.stroke();
            ctx.restore();
          }
          ctx.strokeStyle = s.color;
          ctx.lineWidth = lw;
          if (pal.glow > 0) {
            ctx.shadowColor = s.color;
            ctx.shadowBlur = (isFocus ? 15 : 9) * pal.glow;
          }
          ctx.stroke();
          ctx.shadowBlur = 0;
          ctx.shadowColor = 'transparent';
        }

        // Editorial data point markers on past vertices
        if (pal.paper && pts.length >= 2) {
          for (let k = 0; k < pts.length - 1; k++) {
            ctx.fillStyle = s.color;
            ctx.beginPath();
            ctx.arc(pts[k].x, pts[k].y, 2.4, 0, DM.u.TAU);
            ctx.fill();
          }
        }

        // Tail glow / current point
        const tail = pts[pts.length - 1];
        const pulse = beat.pulse;
        if (pal.glow > 0) {
          const halo = ctx.createRadialGradient(tail.x, tail.y, 0, tail.x, tail.y, (isFocus ? 36 : 26) + 8 * pulse);
          halo.addColorStop(0, withAlpha(s.color, 0.5));
          halo.addColorStop(0.45, withAlpha(s.color, 0.16));
          halo.addColorStop(1, withAlpha(s.color, 0));
          ctx.fillStyle = halo;
          ctx.beginPath();
          ctx.arc(tail.x, tail.y, 38 + 8 * pulse, 0, DM.u.TAU);
          ctx.fill();
        }
        ctx.strokeStyle = withAlpha(s.color, 0.55);
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(tail.x, tail.y, 8.5 + 4.5 * pulse + (isFocus ? 4 : 0), 0, DM.u.TAU);
        ctx.stroke();
        ctx.fillStyle = pal.paper ? '#fbf6ec' : mixHex(pal.bg0, s.color, 0.15);
        ctx.beginPath();
        ctx.arc(tail.x, tail.y, 6.2, 0, DM.u.TAU);
        ctx.fill();
        ctx.strokeStyle = s.color;
        ctx.lineWidth = 2.2;
        ctx.stroke();
        ctx.fillStyle = s.color;
        ctx.beginPath();
        ctx.arc(tail.x, tail.y, 3.1, 0, DM.u.TAU);
        ctx.fill();

        ctx.restore();
      });
      ctx.restore(); // end camera & clip

      // ---------------- Y axis labels (screen space, fade during focus) --------
      const yAlpha = 1 - clamp(fw * 1.9, 0, 1);
      if (yAlpha > 0.03) {
        ctx.save();
        ctx.globalAlpha = yAlpha;
        setFont(ctx, L.gridFont, 600, 'body', pal);
        ctx.fillStyle = pal.inkFaint;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        for (let k = 0; k <= 4; k++) {
          const val = (yMax * k) / 4;
          const rawY = yOf(val);
          const p2 = applyCam(L.plot.x, rawY);
          const ly = clamp(p2.y, L.plot.y - 8, L.plot.y + L.plot.h + 8);
          const txt = val === 0 ? '0' : val >= 10 ? String(Math.round(val)) : val.toFixed(1);
          ctx.fillText(txt, L.plot.x - 14, ly);
        }
        ctx.restore();
      }

      // ---------------- X axis year ticks --------------------------------------
      const nearestIdx = Math.round(u);
      const xAlpha = 1 - clamp(fw * 1.6, 0, 1);
      if (xAlpha > 0.03) {
        ctx.save();
        ctx.globalAlpha = xAlpha;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let k = 0; k < n; k++) {
          const rawX = xOf(data.times[k]);
          const p2 = applyCam(rawX, L.plot.y + L.plot.h);
          const lx = clamp(p2.x, L.plot.x, L.plot.x + L.plot.w);
          const active = k === nearestIdx;
          setFont(ctx, L.xTickFont, active ? 800 : 600, 'body', pal);
          ctx.fillStyle = active ? pal.accent : pal.inkFaint;
          const yearLabel = Math.abs(data.times[k] - Math.round(data.times[k])) < 1e-6
            ? String(Math.round(data.times[k]))
            : String(data.times[k]);
          ctx.fillText(yearLabel, lx, L.xLabelY);
          if (active) {
            ctx.fillStyle = pal.accent;
            ctx.beginPath();
            ctx.arc(lx, L.xLabelY - 17, 2.8 + 0.6 * beat.pulse, 0, DM.u.TAU);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // ---------------- Header: kicker, story title, big year ------------------
      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(L.marginX, L.kickerY - 2, 18, 3);
      setFont(ctx, vertical ? 12 : 12.5, 800, 'body', pal);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2.2px';
      ctx.fillStyle = pal.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('LINE RACE  ·  折线竞速', L.marginX + 26, L.kickerY);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

      setFont(ctx, vertical ? 21 : 22, 700, 'heading', pal);
      ctx.fillStyle = pal.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText(
        ellipsisText(ctx, story.title || '', W - L.marginX * 2 - 20),
        L.marginX,
        L.titleY
      );

      const yearNum = Math.round(tNow);
      setFont(ctx, L.yearSize, 900, 'heading', pal);
      const yg = ctx.createLinearGradient(
        L.marginX,
        L.yearBaseline - L.yearSize * 0.8,
        L.marginX + L.yearSize * 2.5,
        L.yearBaseline
      );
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
        ctx.shadowColor = withAlpha(pal.accent, 0.3);
        ctx.shadowBlur = 24;
      }
      ctx.fillText(String(yearNum), L.marginX, L.yearBaseline);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      fillRoundRect(
        ctx,
        L.marginX + 3,
        L.yearBaseline + (vertical ? 16 : 14),
        vertical ? 76 : 62,
        4,
        2,
        pal.accent
      );

      // plot caption / unit
      setFont(ctx, vertical ? 12 : 13, 600, 'body', pal);
      ctx.fillStyle = pal.inkFaint;
      ctx.textAlign = 'right';
      ctx.textBaseline = 'middle';
      ctx.fillText(
        `单位：${data.unit} · ${data.series.length} 条主线`,
        L.plot.x + L.plot.w,
        L.plot.y - 22
      );
      ctx.restore();

      // ---------------- Tail rank labels ---------------------------------------
      const labelsAlpha =
        clamp((t - 0.15) / 0.55, 0, 1) *
        (1 - clamp(fw / 0.5, 0, 1)) *
        (1 - 0.94 * clamp(env.titleCover || 0, 0, 1));
      if (labelsAlpha > 0.02 && fw < 0.52) {
        const maxTop = L.plot.y + 18;
        const maxBottom = L.plot.y + L.plot.h - 18;
        const items = states.map((s) => {
          const tailRaw = s.pts[s.pts.length - 1];
          const tail = applyCam(tailRaw.x, tailRaw.y);
          const desired = clamp(tail.y, maxTop, maxBottom);
          return { s, tail, y: desired };
        });
        items.sort((a, b) => a.y - b.y);
        for (let i = 0; i < items.length; i++) {
          const minY = i === 0 ? maxTop : items[i - 1].y + L.labelGap;
          if (items[i].y < minY) items[i].y = minY;
        }
        for (let i = items.length - 1; i >= 0; i--) {
          const maxY = i === items.length - 1 ? maxBottom : items[i + 1].y - L.labelGap;
          if (items[i].y > maxY) items[i].y = maxY;
        }
        for (let i = 0; i < items.length; i++) {
          const minY = i === 0 ? maxTop : items[i - 1].y + L.labelGap;
          if (items[i].y < minY) items[i].y = minY;
        }

        ctx.save();
        ctx.globalAlpha = labelsAlpha;
        const boxX = L.labelBox.x;
        const boxW = L.labelBox.w;
        const boxH = L.labelBox.h;

        items.forEach(({ s, tail, y }) => {
          const cy = y;
          // connector
          ctx.save();
          ctx.strokeStyle = withAlpha(s.color, 0.55);
          ctx.lineWidth = 1.35;
          ctx.beginPath();
          ctx.moveTo(tail.x, tail.y);
          const midX = tail.x + (boxX - tail.x) * 0.48;
          ctx.bezierCurveTo(midX, tail.y, midX, cy, boxX, cy);
          ctx.stroke();
          ctx.restore();

          // box shadow / glow
          ctx.save();
          if (pal.glow > 0 && s.rank === 1) {
            ctx.shadowColor = withAlpha(s.color, 0.45);
            ctx.shadowBlur = 18;
          }
          fillRoundRect(
            ctx,
            boxX,
            cy - boxH / 2,
            boxW,
            boxH,
            boxH / 2,
            pal.paper ? withAlpha('#fbf6ec', 0.96) : withAlpha(mixHex(pal.bg0, s.color, 0.08), 0.86)
          );
          ctx.restore();
          strokeRoundRect(
            ctx,
            boxX,
            cy - boxH / 2,
            boxW,
            boxH,
            boxH / 2,
            withAlpha(s.color, s.rank === 1 ? 0.72 : 0.34),
            s.rank === 1 ? 1.4 : 1
          );

          // rank badge
          const bx = boxX + L.labelPad + L.rankR;
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(bx, cy, L.rankR, 0, DM.u.TAU);
          ctx.fill();
          setFont(ctx, L.rankR * 1.05, 800, 'mono', pal);
          ctx.fillStyle = textOn(s.color);
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText(String(s.rank), bx, cy + 0.6);

          // name
          const nameX = bx + L.rankR + (vertical ? 6 : 8);
          setFont(ctx, L.labelFont, 700, 'body', pal);
          ctx.fillStyle = pal.ink;
          ctx.textAlign = 'left';
          const valueText = fmtNum(s.cur, 1);
          setFont(ctx, L.labelValueFont, 750, 'mono', pal);
          const valW = ctx.measureText(valueText).width;
          const maxNameW = boxX + boxW - L.labelPad - valW - 8 - nameX;
          setFont(ctx, L.labelFont, 700, 'body', pal);
          ctx.fillText(ellipsisText(ctx, s.name, Math.max(20, maxNameW)), nameX, cy + 0.5);

          // value
          setFont(ctx, L.labelValueFont, 750, 'mono', pal);
          ctx.fillStyle = s.rank === 1 ? s.color : mixHex(pal.ink, s.color, 0.25);
          ctx.textAlign = 'right';
          ctx.fillText(valueText, boxX + boxW - L.labelPad, cy + 0.5);
        });
        ctx.restore();
      }

      // ---------------- Focus camera HUD ---------------------------------------
      if (fw > 0.02 && focusSeries) {
        const a = clamp(fw, 0, 1);
        ctx.save();
        ctx.globalAlpha = a;
        const tailRaw = focusSeries.pts[focusSeries.pts.length - 1];
        const sp = applyCam(tailRaw.x, tailRaw.y);

        // Highlight tag near focused head
        const valText = `${focusSeries.name}  ${fmtNum(focusSeries.cur, 1)} ${data.unit}`;
        setFont(ctx, vertical ? 15 : 15.5, 750, 'body', pal);
        const tw = ctx.measureText(valText).width + 34;
        let tx = sp.x + 22;
        let ty = sp.y - 34;
        if (tx + tw > W - 28) tx = Math.max(28, sp.x - 22 - tw);
        if (ty < 118) ty = sp.y + 34;
        const prevA = ctx.globalAlpha;
        fillRoundRect(ctx, tx, ty, tw, 34, 17, pal.panelStrong);
        strokeRoundRect(ctx, tx, ty, tw, 34, 17, withAlpha(pal.accent, 0.7), 1.3);
        ctx.fillStyle = pal.accent;
        ctx.beginPath();
        ctx.arc(tx + 15, ty + 17, 4 + 1.2 * beat.pulse, 0, DM.u.TAU);
        ctx.fill();
        ctx.fillStyle = pal.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(valText, tx + 26, ty + 17.5);
        ctx.globalAlpha = prevA;

        // Top-right camera focus card
        const cardW = vertical ? 216 : 238;
        const cardH = vertical ? 78 : 82;
        const cardX = W - L.marginX - cardW;
        const cardY = vertical ? 102 : 52;
        ctx.save();
        if (pal.glow > 0) {
          ctx.shadowColor = withAlpha(pal.accent, 0.35);
          ctx.shadowBlur = 22;
        }
        fillRoundRect(ctx, cardX, cardY, cardW, cardH, 15, pal.panelStrong);
        ctx.restore();
        strokeRoundRect(ctx, cardX, cardY, cardW, cardH, 15, withAlpha(pal.accent, 0.48), 1.2);
        setFont(ctx, 10.5, 800, 'body', pal);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '1.8px';
        ctx.fillStyle = pal.accent;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('CAMERA FOCUS · 智能聚焦', cardX + 16, cardY + 20);
        if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';
        setFont(ctx, vertical ? 24 : 26, 800, 'heading', pal);
        ctx.fillStyle = pal.ink;
        ctx.fillText(focusSeries.name, cardX + 16, cardY + 48);
        setFont(ctx, vertical ? 16 : 17, 750, 'mono', pal);
        ctx.fillStyle = focusSeries.color;
        ctx.textAlign = 'right';
        ctx.fillText(fmtNum(focusSeries.cur, 1), cardX + cardW - 16, cardY + 49);
        ctx.restore();
      }

      ctx.restore();

      // ---------------- Anchors for milestone callout --------------------------
      const anchors = {};
      states.forEach((s) => {
        const tailRaw = s.pts[s.pts.length - 1];
        anchors[s.name] = applyCam(tailRaw.x, tailRaw.y);
      });
      const leaderState = focusSeries && fw > 0.3 ? focusSeries : ranked[0];
      if (leaderState) {
        const tailRaw = leaderState.pts[leaderState.pts.length - 1];
        anchors.leader = applyCam(tailRaw.x, tailRaw.y);
      }
      anchors.center = { x: L.plot.x + L.plot.w / 2, y: L.plot.y + L.plot.h / 2 };
      return anchors;
    },
  });
})();