/* ==========================================================================
 * Template 02 · Gapminder Bubble Evolution（演进气泡电影）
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
    setFont,
    ellipsisText,
    catmullRomPath,
    textOn,
  } = DM.u;

  const YEARS = [1960, 1970, 1980, 1990, 2000, 2010, 2018, 2025];

  // [income per capita, life expectancy, population (millions)]
  const RAW = [
    { name: '中国', region: '亚洲', income: [250, 310, 460, 780, 1500, 4550, 9500, 13800], life: [43.7, 47.6, 52.2, 56.9, 62.4, 67.3, 72.3, 79.0], pop: [667, 818, 987, 1135, 1263, 1338, 1393, 1410] },
    { name: '印度', region: '亚洲', income: [220, 270, 330, 500, 800, 2050, 3900, 7500], life: [41.5, 45.2, 50.1, 55.4, 60.8, 65.5, 69.2, 71.8], pop: [445, 555, 697, 870, 1057, 1235, 1354, 1440] },
    { name: '日本', region: '亚洲', income: [5500, 9800, 14800, 23500, 26500, 29000, 30200, 31000], life: [67.7, 72.0, 76.1, 78.9, 81.2, 82.9, 84.2, 84.5], pop: [93, 104, 117, 123, 126, 128, 126, 122] },
    { name: '韩国', region: '亚洲', income: [1200, 2100, 3200, 7200, 13500, 23500, 30500, 33500], life: [55.9, 62.1, 66.0, 71.3, 76.0, 80.2, 82.7, 83.6], pop: [25, 32, 38, 43, 47, 49, 51, 51] },
    { name: '美国', region: '北美', income: [14500, 17800, 21400, 28500, 33000, 34500, 36800, 38500], life: [69.8, 70.8, 73.7, 75.3, 76.6, 78.5, 78.9, 79.5], pop: [181, 205, 227, 250, 282, 310, 327, 342] },
    { name: '德国', region: '欧洲', income: [9000, 12800, 16200, 20500, 24800, 31200, 35800, 38500], life: [69.3, 70.9, 72.7, 75.3, 77.9, 80.0, 81.1, 81.2], pop: [73, 78, 78, 79, 82, 81, 83, 84] },
    { name: '法国', region: '欧洲', income: [8000, 11200, 14500, 19000, 23500, 27800, 31000, 33500], life: [70.4, 72.1, 74.1, 77.0, 79.2, 81.7, 82.7, 83.2], pop: [46, 51, 54, 57, 59, 63, 65, 68] },
    { name: '英国', region: '欧洲', income: [9500, 12200, 14500, 19000, 24000, 28500, 32200, 34000], life: [71.0, 72.0, 73.8, 76.0, 77.9, 80.6, 81.3, 81.8], pop: [52, 56, 56, 57, 59, 63, 66, 69] },
    { name: '巴西', region: '拉美', income: [1400, 2300, 3600, 4500, 5700, 7800, 8800, 9800], life: [54.8, 59.5, 62.6, 66.3, 70.0, 73.4, 75.5, 76.0], pop: [72, 95, 121, 149, 175, 196, 210, 216] },
    { name: '墨西哥', region: '拉美', income: [2300, 3500, 5200, 6400, 7800, 9200, 10500, 12000], life: [57.6, 61.5, 66.2, 70.9, 74.2, 75.2, 75.1, 75.5], pop: [38, 51, 68, 84, 98, 114, 126, 131] },
    { name: '尼日利亚', region: '非洲', income: [900, 1100, 1400, 1300, 1500, 2700, 4000, 5200], life: [38.2, 41.0, 44.9, 47.0, 51.1, 54.0, 55.9, 55.4], pop: [45, 56, 73, 95, 122, 158, 196, 230] },
    { name: '肯尼亚', region: '非洲', income: [500, 650, 800, 900, 1000, 1600, 2300, 2800], life: [43.0, 48.3, 53.9, 56.9, 53.9, 62.7, 66.2, 67.5], pop: [8, 11, 16, 23, 31, 42, 51, 58] },
  ];

  const SAMPLE = [];
  YEARS.forEach((year, i) => {
    RAW.forEach((c) => {
      SAMPLE.push({
        年份: year,
        国家: c.name,
        人均GDP: c.income[i],
        预期寿命: c.life[i],
        人口: c.pop[i],
        大洲: c.region,
      });
    });
  });

  const REGION_ORDER = ['亚洲', '欧洲', '北美', '拉美', '非洲', '大洋洲'];

  function getLayout(W, H, vertical) {
    if (vertical) {
      return {
        marginX: 46,
        kickerY: 52,
        titleY: 86,
        yearBaseline: 188,
        yearSize: 88,
        legendY: 224,
        legendX: 52,
        legendCols: 3,
        legendRowH: 24,
        plot: { x: 66, y: 300, w: W - 66 - 44, h: 796 },
        xLabelY: 1124,
        axisTitleY: 1150,
        yTitleY: 272,
        bubbleScale: 1.0,
        radiusMax: 46,
        camCx: W * 0.5,
        camCy: H * 0.48,
        gridFont: 13,
        xTickFont: 12.5,
        axisTitleFont: 12.5,
        labelFont: 14,
      };
    }
    return {
      marginX: 64,
      kickerY: 42,
      titleY: 73,
      yearBaseline: 162,
      yearSize: 80,
      legendY: 58,
      legendX: W - 64,
      legendCols: 5,
      legendRowH: 24,
      plot: { x: 88, y: 206, w: W - 88 - 86, h: 388 },
      xLabelY: 620,
      axisTitleY: 644,
      yTitleY: 190,
      bubbleScale: 1.08,
      radiusMax: 54,
      camCx: W * 0.5,
      camCy: H * 0.47,
      gridFont: 13,
      xTickFont: 13,
      axisTitleFont: 13,
      labelFont: 14.5,
    };
  }

  function niceLogTicks(min, max) {
    const ticks = [];
    const p0 = Math.floor(Math.log10(min));
    const p1 = Math.ceil(Math.log10(max));
    const bases = [1, 2, 5];
    for (let p = p0; p <= p1; p++) {
      for (const b of bases) {
        const v = b * Math.pow(10, p);
        if (v >= min * 0.999 && v <= max * 1.001) ticks.push(v);
      }
    }
    if (ticks.length > 9) {
      return ticks.filter((v, i) => {
        const lg = Math.log10(v);
        return Math.abs(lg - Math.round(lg)) < 1e-6 || i === 0 || i === ticks.length - 1;
      });
    }
    return ticks;
  }

  function niceLinearTicks(min, max, count) {
    const span = max - min || 1;
    const rawStep = span / (count || 5);
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    const step = (norm >= 5 ? 10 : norm >= 2.5 ? 5 : norm >= 2 ? 2.5 : norm >= 1.2 ? 2 : 1) * mag;
    const start = Math.ceil(min / step) * step;
    const ticks = [];
    for (let v = start; v <= max + step * 0.001; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    return ticks;
  }

  DM.registerTemplate({
    id: 'bubble',
    name: 'Gapminder 演进气泡',
    short: '气泡演进',
    en: 'BUBBLE MOVIE',
    order: 2,
    accent: '#ffd166',
    description: '四维气泡群随时间漂移膨胀，追踪焦点国家的跃迁尾迹',
    dataSpec: {
      kind: 'long',
      unit: '美元 · 岁 · 百万人',
      hint: '列：年份, 国家, 人均GDP, 预期寿命, 人口, 大洲；每个国家在每个年份各一行。',
      sample: SAMPLE,
      columns: ['年份', '国家', '人均GDP', '预期寿命', '人口', '大洲'],
    },
    sampleData: SAMPLE,
    defaultStory: {
      badge: 'GAPMINDER · 4D STORY',
      title: '人类发展四十年',
      subtitle: '收入与寿命的跃迁 · 1960–2025',
      outroTitle: '每个气泡，都是一个国家的命运',
      outroSubtitle: '横轴：人均 GDP · 纵轴：预期寿命 · 面积：人口 · 颜色：大洲',
      watermark: '@DataMotion Studio',
    },
    defaultFocusTarget: '中国',
    defaultMilestones(duration) {
      return [
        {
          start: duration * 0.27,
          duration: 2.0,
          title: '1980 · 改革开放启程',
          desc: '中国人均 GDP 约 460 美元，预期寿命 52 岁；工业化和城镇化开始加速。',
          target: '中国',
        },
        {
          start: duration * 0.57,
          duration: 2.0,
          title: '2001 · 融入全球产业链',
          desc: '加入 WTO 后出口与制造业集群崛起，中国经济进入十年高速增长期。',
          target: '中国',
        },
        {
          start: duration * 0.80,
          duration: 2.0,
          title: '2015 · 新兴市场崛起',
          desc: '印度与非洲人口持续膨胀，全球增长重心加速南移，人均寿命继续抬升。',
          target: '印度',
        },
      ];
    },
    focusTargets(model) {
      return model && model.countries ? model.countries.map((c) => c.name) : ['中国'];
    },
    normalize(rows) {
      if (!Array.isArray(rows) || rows.length < 2) throw new Error('气泡演进至少需要 2 行数据');
      const req = ['年份', '国家', '人均GDP', '预期寿命', '人口', '大洲'];
      const firstKeys = Object.keys(rows[0]);
      const missing = req.filter((k) => !firstKeys.includes(k));
      if (missing.length) throw new Error('气泡演进缺少列：' + missing.join('、'));
      const yearSet = new Set();
      const countryOrder = [];
      const regionOrder = [];
      const map = new Map();
      rows.forEach((r, i) => {
        const year = Number(r['年份']);
        const country = String(r['国家'] || '').trim();
        const region = String(r['大洲'] || '').trim() || '其他';
        const income = Number(r['人均GDP']);
        const life = Number(r['预期寿命']);
        const pop = Number(r['人口']);
        if (!isFinite(year)) throw new Error(`第 ${i + 1} 行「年份」不是有效数字`);
        if (!country) throw new Error(`第 ${i + 1} 行「国家」不能为空`);
        if (!isFinite(income) || income <= 0) throw new Error(`第 ${i + 1} 行「人均GDP」必须为正数`);
        if (!isFinite(life) || life <= 0 || life > 120) throw new Error(`第 ${i + 1} 行「预期寿命」应在 0–120 之间`);
        if (!isFinite(pop) || pop <= 0) throw new Error(`第 ${i + 1} 行「人口」必须为正数`);
        yearSet.add(year);
        if (!map.has(country)) {
          map.set(country, { name: country, region, data: new Map() });
          countryOrder.push(country);
        }
        if (!regionOrder.includes(region)) regionOrder.push(region);
        const entry = map.get(country);
        if (entry.data.has(year)) throw new Error(`「${country}」在 ${year} 年存在重复数据`);
        entry.data.set(year, { income, life, pop });
      });
      const years = Array.from(yearSet).sort((a, b) => a - b);
      if (years.length < 2) throw new Error('气泡演进至少需要 2 个不同年份');
      const countries = countryOrder.map((name) => {
        const entry = map.get(name);
        const income = [];
        const life = [];
        const pop = [];
        years.forEach((y) => {
          if (!entry.data.has(y)) throw new Error(`「${name}」缺少 ${y} 年数据`);
          const v = entry.data.get(y);
          income.push(v.income);
          life.push(v.life);
          pop.push(v.pop);
        });
        return { name, region: entry.region, income, life, pop };
      });
      const sortedRegions = regionOrder.slice().sort((a, b) => {
        const ia = REGION_ORDER.indexOf(a);
        const ib = REGION_ORDER.indexOf(b);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib);
      });
      return { years, countries, regions: sortedRegions };
    },
    render(ctx, env) {
      const { W, H, vertical, pal, data, t, dataProgress, beat, theme, story, options } = env;
      if (!data || !data.countries || !data.years || data.years.length < 2) return {};
      const L = getLayout(W, H, vertical);
      const scaleMode = options && options.bubbleScale === 'linear' ? 'linear' : 'log';
      const nT = data.years.length;
      const p = clamp(dataProgress, 0, 1);
      const u = p * (nT - 1);
      const i0 = Math.min(nT - 2, Math.floor(u));
      const frac = clamp(u - i0, 0, 1);
      const yearNow = lerp(data.years[i0], data.years[i0 + 1], frac);

      // Domains across all data (stable, prevents jitter)
      let minIncome = Infinity;
      let maxIncome = -Infinity;
      let minLife = Infinity;
      let maxLife = -Infinity;
      data.countries.forEach((c) => {
        c.income.forEach((v) => {
          minIncome = Math.min(minIncome, v);
          maxIncome = Math.max(maxIncome, v);
        });
        c.life.forEach((v) => {
          minLife = Math.min(minLife, v);
          maxLife = Math.max(maxLife, v);
        });
      });
      const xMin = scaleMode === 'log' ? Math.max(1, minIncome / 1.32) : 0;
      const xMax = scaleMode === 'log' ? maxIncome * 1.22 : maxIncome * 1.08;
      const yMin = Math.max(0, Math.floor((minLife - 5) / 5) * 5);
      const yMax = Math.ceil((maxLife + 4) / 5) * 5;
      const logx = (v) => Math.log10(Math.max(v, 0.0001));
      const xOf = (v) => {
        if (scaleMode === 'log') {
          return L.plot.x + ((logx(v) - logx(xMin)) / (logx(xMax) - logx(xMin))) * L.plot.w;
        }
        return L.plot.x + ((v - xMin) / (xMax - xMin || 1)) * L.plot.w;
      };
      const yOf = (v) => L.plot.y + L.plot.h - ((v - yMin) / (yMax - yMin || 1)) * L.plot.h;

      const sampleCountry = (c, uu) => {
        const i = Math.min(nT - 2, Math.floor(uu));
        const f = clamp(uu - i, 0, 1);
        return {
          income: lerp(c.income[i], c.income[i + 1], f),
          life: lerp(c.life[i], c.life[i + 1], f),
          pop: lerp(c.pop[i], c.pop[i + 1], f),
        };
      };
      const radiusOf = (pop) => clamp(Math.sqrt(Math.max(0, pop)) * L.bubbleScale, 7, L.radiusMax);

      const focusCountry =
        (options && options.bubbleFocus && data.countries.find((c) => c.name === options.bubbleFocus)) ||
        data.countries.find((c) => c.name === '中国') ||
        data.countries[0];
      const trailOn = !options || options.bubbleTrail !== false;

      const states = data.countries.map((c, idx) => {
        const v = sampleCountry(c, u);
        const color = (pal.regions && pal.regions[c.region]) || pal.series[idx % pal.series.length];
        return {
          c,
          idx,
          income: v.income,
          life: v.life,
          pop: v.pop,
          x: xOf(v.income),
          y: yOf(v.life),
          r: radiusOf(v.pop),
          color,
          isTrail: trailOn && focusCountry && c.name === focusCountry.name,
        };
      });

      // Focus camera
      const fwRaw = clamp(env.focusWeight || 0, 0, 1.25);
      const fw = clamp(fwRaw, 0, 1);
      let focusState = null;
      if (fw > 0.002 && env.focusTarget) {
        focusState = states.find((s) => s.c.name === env.focusTarget) || null;
      }
      if (fw > 0.002 && !focusState) focusState = states.find((s) => s.isTrail) || states[0];
      const strength = env.focusStrength || 1;
      const hasCam = !!focusState && fw > 0.002;
      const camScale = hasCam ? 1 + 0.26 * fw * strength : 1;
      let camTx = 0;
      let camTy = 0;
      if (hasCam) {
        const plotCx = L.plot.x + L.plot.w / 2;
        const plotCy = L.plot.y + L.plot.h / 2;
        const blend = 0.38 * clamp(fw * strength, 0, 1.2);
        const fx = lerp(plotCx, focusState.x, blend);
        const fy = lerp(plotCy, focusState.y, blend);
        camTx = L.camCx - fx * camScale;
        camTy = L.camCy - fy * camScale;
      }
      const applyCam = (x, y) => ({ x: x * camScale + camTx, y: y * camScale + camTy });

      ctx.save();
      ctx.textBaseline = 'middle';

      // ---------------- Grid & bubbles (camera transformed) -------------------
      ctx.save();
      ctx.beginPath();
      if (fw > 0.01) ctx.rect(14, 16, W - 28, H - 120);
      else ctx.rect(L.plot.x - 20, L.plot.y - 26, L.plot.w + 40, L.plot.h + 54);
      ctx.clip();
      ctx.translate(camTx, camTy);
      ctx.scale(camScale, camScale);

      // Grid vertical + horizontal
      const xTicks =
        scaleMode === 'log'
          ? niceLogTicks(xMin, xMax)
          : niceLinearTicks(xMin, xMax, 5);
      const yTickStep = yMax - yMin > 35 ? 10 : 5;
      const yTicks = [];
      for (let v = Math.ceil(yMin / yTickStep) * yTickStep; v <= yMax; v += yTickStep) yTicks.push(v);

      ctx.save();
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 7]);
      xTicks.forEach((v) => {
        const gx = xOf(v);
        if (gx < L.plot.x - 2 || gx > L.plot.x + L.plot.w + 2) return;
        ctx.beginPath();
        ctx.moveTo(gx, L.plot.y);
        ctx.lineTo(gx, L.plot.y + L.plot.h);
        ctx.stroke();
      });
      ctx.setLineDash([]);
      ctx.strokeStyle = pal.axis;
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.moveTo(L.plot.x, L.plot.y + L.plot.h);
      ctx.lineTo(L.plot.x + L.plot.w, L.plot.y + L.plot.h);
      ctx.moveTo(L.plot.x, L.plot.y);
      ctx.lineTo(L.plot.x, L.plot.y + L.plot.h);
      ctx.stroke();
      ctx.setLineDash([4, 7]);
      ctx.strokeStyle = pal.grid;
      ctx.lineWidth = 1;
      yTicks.forEach((v) => {
        const gy = yOf(v);
        ctx.beginPath();
        ctx.moveTo(L.plot.x, gy);
        ctx.lineTo(L.plot.x + L.plot.w, gy);
        ctx.stroke();
      });
      ctx.restore();

      // Focus country trail
      if (trailOn && focusCountry) {
        const trailColor =
          (states.find((s) => s.isTrail) || {}).color ||
          (focusState && focusState.color) ||
          pal.accent3;
        const trailLen = 1.45;
        const startU = Math.max(0, u - trailLen);
        const steps = 30;
        const pts = [];
        for (let k = 0; k <= steps; k++) {
          const uu = lerp(startU, u, k / steps);
          const v = sampleCountry(focusCountry, uu);
          pts.push({ x: xOf(v.income), y: yOf(v.life), q: k / steps });
        }
        if (pts.length > 2) {
          ctx.save();
          for (let k = 1; k < pts.length; k++) {
            const a = pts[k - 1];
            const b = pts[k];
            const q = b.q;
            ctx.strokeStyle = withAlpha(trailColor, 0.06 + 0.72 * Math.pow(q, 1.4));
            ctx.lineWidth = 1.2 + 2.4 * q;
            ctx.lineCap = 'round';
            if (pal.glow > 0) {
              ctx.shadowColor = trailColor;
              ctx.shadowBlur = 8 * pal.glow * q;
            }
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }
          ctx.shadowBlur = 0;
          ctx.shadowColor = 'transparent';
          // hollow rings at past year positions along trail
          for (let k = 0; k < nT; k++) {
            if (k > u || u - k > trailLen + 0.2) continue;
            const v = {
              income: focusCountry.income[k],
              life: focusCountry.life[k],
            };
            const tx = xOf(v.income);
            const ty = yOf(v.life);
            ctx.strokeStyle = withAlpha(trailColor, 0.42);
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(tx, ty, 3.4, 0, TAU);
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // Bubbles draw order: larger first, focus last
      const order = states.slice().sort((a, b) => {
        if (hasCam) {
          if (a === focusState) return 1;
          if (b === focusState) return -1;
        }
        if (a.isTrail !== b.isTrail) return a.isTrail ? -1 : 1;
        return b.pop - a.pop;
      });

      order.forEach((s) => {
        const isFocus = hasCam && s === focusState;
        const alpha = isFocus ? 1 : 1 - 0.62 * fw;
        const r = s.r * (isFocus ? 1 + 0.045 * beat.pulse : 1);
        ctx.save();
        ctx.globalAlpha = alpha;

        // glow halo
        if (pal.glow > 0) {
          const hg = ctx.createRadialGradient(s.x, s.y, r * 0.4, s.x, s.y, r * 1.8 + 6 * beat.pulse);
          hg.addColorStop(0, withAlpha(s.color, isFocus ? 0.38 : 0.24));
          hg.addColorStop(0.6, withAlpha(s.color, 0.08));
          hg.addColorStop(1, withAlpha(s.color, 0));
          ctx.fillStyle = hg;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r * 1.9 + 6, 0, TAU);
          ctx.fill();
        }

        if (pal.flat) {
          ctx.fillStyle = withAlpha(s.color, 0.86);
          ctx.beginPath();
          ctx.arc(s.x, s.y, r, 0, TAU);
          ctx.fill();
          ctx.strokeStyle = pal.paper ? '#fbf6ec' : '#ffffff';
          ctx.lineWidth = 1.5;
          ctx.stroke();
          if (r > 20) {
            ctx.strokeStyle = withAlpha('#ffffff', 0.35);
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(s.x - r * 0.16, s.y - r * 0.16, r * 0.72, Math.PI * 1.05, Math.PI * 1.85);
            ctx.stroke();
          }
        } else {
          const bg = ctx.createRadialGradient(s.x - r * 0.35, s.y - r * 0.4, r * 0.08, s.x, s.y, r * 1.06);
          bg.addColorStop(0, shadeHex(s.color, 0.42));
          bg.addColorStop(0.45, s.color);
          bg.addColorStop(1, shadeHex(s.color, -0.32));
          ctx.fillStyle = bg;
          if (pal.glow > 0) {
            ctx.shadowColor = withAlpha(s.color, 0.55);
            ctx.shadowBlur = (isFocus ? 28 : 14) * pal.glow;
          }
          ctx.beginPath();
          ctx.arc(s.x, s.y, r, 0, TAU);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.shadowColor = 'transparent';
          ctx.strokeStyle = withAlpha(shadeHex(s.color, 0.55), 0.55);
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(s.x, s.y, r - 0.7, 0, TAU);
          ctx.stroke();
          // inner highlight
          ctx.strokeStyle = withAlpha('#ffffff', 0.22);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(s.x - r * 0.08, s.y - r * 0.1, r * 0.72, Math.PI * 1.08, Math.PI * 1.72);
          ctx.stroke();
        }

        // focus / trail rings
        if (isFocus || s.isTrail) {
          ctx.strokeStyle = withAlpha(s.color, isFocus ? 0.85 : 0.5);
          ctx.lineWidth = isFocus ? 2 : 1.5;
          ctx.setLineDash(isFocus ? [] : [4, 5]);
          ctx.beginPath();
          ctx.arc(s.x, s.y, r + (isFocus ? 8 + 4 * beat.pulse : 5), 0, TAU);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Country label
        const labelColor = textOn(s.color);
        const name = s.c.name;
        if (r >= 22) {
          ctx.font = `800 ${clamp(r * 0.42, 11.5, L.labelFont + 3)}px ${pal.fonts.heading}`;
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillStyle = pal.flat ? '#ffffff' : labelColor;
          if (!pal.paper) {
            ctx.shadowColor = 'rgba(0,0,0,0.45)';
            ctx.shadowBlur = 4;
          }
          ctx.fillText(name, s.x, s.y + (r >= 30 ? -2 : 0));
          if (r >= 30) {
            ctx.font = `700 ${clamp(r * 0.24, 9.5, 11.5)}px ${pal.fonts.body}`;
            ctx.fillStyle = withAlpha(pal.flat ? '#ffffff' : labelColor, 0.78);
            ctx.fillText(fmtNum(s.income, 0) + ' 美元', s.x, s.y + r * 0.42);
          }
          ctx.shadowBlur = 0;
          ctx.shadowColor = 'transparent';
        } else if (r >= 12.5 || isFocus || s.isTrail) {
          setFont(ctx, isFocus ? L.labelFont + 1.5 : L.labelFont - 0.5, 750, 'body', pal);
          ctx.fillStyle = pal.ink;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(name, s.x + r + 6, s.y - (r >= 15 ? 0 : 0.5));
        }

        ctx.restore();
      });
      ctx.restore(); // end camera clip

      // ---------------- Axes labels -------------------------------------------
      const axesAlpha = 1 - clamp(fw * 1.25, 0, 1);
      if (axesAlpha > 0.03) {
        ctx.save();
        ctx.globalAlpha = axesAlpha;
        // Y ticks
        setFont(ctx, L.gridFont, 600, 'body', pal);
        ctx.fillStyle = pal.inkFaint;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'middle';
        yTicks.forEach((v) => {
          const p2 = applyCam(L.plot.x, yOf(v));
          ctx.fillText(String(v), L.plot.x - 12, clamp(p2.y, L.plot.y - 4, L.plot.y + L.plot.h + 4));
        });
        // X ticks
        ctx.textAlign = 'center';
        setFont(ctx, L.xTickFont, 600, 'body', pal);
        xTicks.forEach((v) => {
          const rawX = xOf(v);
          if (rawX < L.plot.x - 2 || rawX > L.plot.x + L.plot.w + 2) return;
          const p2 = applyCam(rawX, L.plot.y + L.plot.h);
          const lx = clamp(p2.x, L.plot.x + 10, L.plot.x + L.plot.w - 10);
          const txt = v >= 1000 ? (v / 1000).toFixed(v % 1000 === 0 ? 0 : 1) + 'k' : String(Math.round(v));
          ctx.fillText('$' + txt, lx, L.xLabelY);
        });
        // Axis titles
        setFont(ctx, L.axisTitleFont, 700, 'body', pal);
        ctx.fillStyle = pal.inkSoft;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('人均 GDP（美元' + (scaleMode === 'log' ? ' · 对数轴' : ' · 线性轴') + '）', L.plot.x, L.axisTitleY);
        ctx.fillStyle = pal.inkFaint;
        ctx.fillText('预期寿命（岁）', L.plot.x, L.yTitleY);
        ctx.restore();
      }

      // ---------------- Header ------------------------------------------------
      ctx.save();
      ctx.fillStyle = pal.accent;
      ctx.fillRect(L.marginX, L.kickerY - 2, 18, 3);
      setFont(ctx, vertical ? 12 : 12.5, 800, 'body', pal);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '2.2px';
      ctx.fillStyle = pal.accent;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText('BUBBLE EVOLUTION  ·  气泡演进', L.marginX + 26, L.kickerY);
      if ('letterSpacing' in ctx) ctx.letterSpacing = '0px';

      setFont(ctx, vertical ? 21 : 22, 700, 'heading', pal);
      ctx.fillStyle = pal.inkSoft;
      ctx.textAlign = 'left';
      ctx.fillText(ellipsisText(ctx, story.title || '', W - L.marginX * 2 - 20), L.marginX, L.titleY);

      const yearNum = Math.round(yearNow);
      setFont(ctx, L.yearSize, 900, 'heading', pal);
      const yg = ctx.createLinearGradient(L.marginX, L.yearBaseline - L.yearSize * 0.8, L.marginX + L.yearSize * 2.4, L.yearBaseline);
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
        ctx.shadowColor = withAlpha(pal.accent, 0.28);
        ctx.shadowBlur = 22;
      }
      ctx.fillText(String(yearNum), L.marginX, L.yearBaseline);
      ctx.shadowBlur = 0;
      ctx.shadowColor = 'transparent';
      fillRoundRect(ctx, L.marginX + 3, L.yearBaseline + (vertical ? 15 : 13), vertical ? 68 : 58, 4, 2, pal.accent);
      ctx.restore();

      // ---------------- Region legend -----------------------------------------
      ctx.save();
      const legendAlpha = (1 - 0.45 * fw) * (1 - 0.9 * clamp(env.titleCover || 0, 0, 1));
      ctx.globalAlpha = legendAlpha;
      setFont(ctx, vertical ? 13 : 12.5, 600, 'body', pal);
      const regions = data.regions || [];
      if (vertical) {
        regions.forEach((rg, i) => {
          const col = i % L.legendCols;
          const row = Math.floor(i / L.legendCols);
          const x = L.legendX + col * 148;
          const y = L.legendY + row * L.legendRowH;
          const color = (pal.regions && pal.regions[rg]) || pal.series[i % pal.series.length];
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, TAU);
          ctx.fill();
          ctx.fillStyle = pal.inkSoft;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(rg, x + 11, y + 0.5);
        });
      } else {
        const totalW = regions.length * 74;
        let x = L.legendX - totalW;
        const y = L.legendY;
        regions.forEach((rg, i) => {
          const color = (pal.regions && pal.regions[rg]) || pal.series[i % pal.series.length];
          ctx.fillStyle = color;
          ctx.beginPath();
          ctx.arc(x + 5, y, 4.5, 0, TAU);
          ctx.fill();
          ctx.fillStyle = pal.inkSoft;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(rg, x + 15, y + 0.5);
          x += 74;
        });
      }
      ctx.restore();

      // ---------------- Trail country info card --------------------------------
      if (!hasCam && focusCountry && fw < 0.4 && (env.titleCover || 0) < 0.35) {
        const s = states.find((x) => x.c.name === focusCountry.name);
        if (s) {
          const cardW = vertical ? 214 : 218;
          const cardH = vertical ? 84 : 80;
          let cx = s.x + s.r + 16;
          let cy = s.y - cardH - 12;
          if (cx + cardW > L.plot.x + L.plot.w + 16) cx = s.x - s.r - 16 - cardW;
          cx = clamp(cx, L.plot.x + 4, L.plot.x + L.plot.w - cardW + 10);
          cy = clamp(cy, L.plot.y + 4, L.plot.y + L.plot.h - cardH - 4);
          ctx.save();
          ctx.globalAlpha = clamp((t - 0.3) / 0.5, 0, 1);
          ctx.strokeStyle = withAlpha(s.color, 0.7);
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          const ax = cx > s.x ? cx : cx + cardW;
          const ay = cy + cardH - 22;
          ctx.moveTo(s.x, s.y);
          ctx.bezierCurveTo(s.x + (ax - s.x) * 0.5, s.y, ax - (ax - s.x) * 0.3, ay, ax, ay);
          ctx.stroke();
          ctx.fillStyle = pal.panelStrong;
          fillRoundRect(ctx, cx, cy, cardW, cardH, 14, pal.panelStrong);
          strokeRoundRect(ctx, cx, cy, cardW, cardH, 14, withAlpha(s.color, 0.48), 1.2);
          ctx.fillStyle = s.color;
          ctx.beginPath();
          ctx.arc(cx + 16, cy + 20, 4.5, 0, TAU);
          ctx.fill();
          setFont(ctx, vertical ? 15 : 15, 800, 'heading', pal);
          ctx.fillStyle = pal.ink;
          ctx.textAlign = 'left';
          ctx.textBaseline = 'middle';
          ctx.fillText(s.c.name + ' · ' + s.c.region, cx + 27, cy + 20.5);
          setFont(ctx, vertical ? 12.5 : 12, 600, 'body', pal);
          ctx.fillStyle = pal.inkSoft;
          ctx.fillText('人均 GDP', cx + 14, cy + 45);
          ctx.fillText('预期寿命', cx + 14, cy + 64);
          setFont(ctx, vertical ? 13 : 12.5, 750, 'mono', pal);
          ctx.textAlign = 'right';
          ctx.fillStyle = pal.ink;
          ctx.fillText('$' + fmtNum(s.income, 0), cx + cardW - 12, cy + 45);
          ctx.fillStyle = s.color;
          ctx.fillText(fmtNum(s.life, 1) + ' 岁', cx + cardW - 12, cy + 64);
          ctx.restore();
        }
      }

      // ---------------- Camera focus HUD --------------------------------------
      if (hasCam && focusState) {
        ctx.save();
        ctx.globalAlpha = clamp(fw, 0, 1);
        const sp = applyCam(focusState.x, focusState.y);
        // point tag
        const tag = `${focusState.c.name} · ${fmtNum(focusState.life, 1)} 岁 · $${fmtNum(focusState.income, 0)}`;
        setFont(ctx, vertical ? 14 : 14.5, 750, 'body', pal);
        const tw = ctx.measureText(tag).width + 34;
        let tx = sp.x + focusState.r * camScale + 18;
        let ty = sp.y - 36;
        if (tx + tw > W - 26) tx = Math.max(26, sp.x - focusState.r * camScale - 18 - tw);
        if (ty < 110) ty = sp.y + 30;
        fillRoundRect(ctx, tx, ty, tw, 34, 17, pal.panelStrong);
        strokeRoundRect(ctx, tx, ty, tw, 34, 17, withAlpha(pal.accent, 0.7), 1.3);
        ctx.fillStyle = focusState.color;
        ctx.beginPath();
        ctx.arc(tx + 15, ty + 17, 4 + 1.2 * beat.pulse, 0, TAU);
        ctx.fill();
        ctx.fillStyle = pal.ink;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText(tag, tx + 26, ty + 17.5);

        // top-right HUD
        const cardW = vertical ? 238 : 254;
        const cardH = vertical ? 86 : 88;
        const cardX = W - L.marginX - cardW;
        const cardY = vertical ? 102 : 50;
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
        ctx.fillText(focusState.c.name, cardX + 16, cardY + 48);
        setFont(ctx, vertical ? 13 : 13.5, 650, 'body', pal);
        ctx.fillStyle = pal.inkSoft;
        ctx.fillText('预期寿命 ' + fmtNum(focusState.life, 1) + ' 岁', cardX + 16, cardY + 70);
        setFont(ctx, vertical ? 15 : 15.5, 750, 'mono', pal);
        ctx.fillStyle = focusState.color;
        ctx.textAlign = 'right';
        ctx.fillText('$' + fmtNum(focusState.income, 0), cardX + cardW - 16, cardY + 58);
        ctx.restore();
      }

      ctx.restore();

      // Anchors
      const anchors = {};
      states.forEach((s) => {
        anchors[s.c.name] = applyCam(s.x, s.y);
      });
      const lead = focusState && fw > 0.25 ? focusState : states.find((s) => s.isTrail) || states[0];
      if (lead) anchors.leader = applyCam(lead.x, lead.y);
      anchors.center = { x: L.plot.x + L.plot.w / 2, y: L.plot.y + L.plot.h / 2 };
      return anchors;
    },
  });
})();