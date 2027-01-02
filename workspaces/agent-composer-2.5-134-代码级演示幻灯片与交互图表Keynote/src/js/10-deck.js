const SlideDeckFactory = (() => {
  function textEl(id, x, y, w, h, content, style) {
    return {
      id,
      type: "text",
      x,
      y,
      w,
      h,
      z: 1,
      content,
      fontSize: (style && style.fontSize) || 32,
      fontWeight: (style && style.fontWeight) || 400,
      color: (style && style.color) || "",
      align: (style && style.align) || "left",
      magicId: style && style.magicId,
      step: style && style.step,
    };
  }

  function kpiEl(id, x, y, w, h, value, label, opts) {
    return {
      id,
      type: "kpi",
      x,
      y,
      w,
      h,
      z: 2,
      value,
      suffix: (opts && opts.suffix) || "",
      label,
      fontSize: (opts && opts.fontSize) || 56,
      color: (opts && opts.color) || "",
      magicId: opts && opts.magicId,
      step: opts && opts.step,
    };
  }

  function chartEl(id, x, y, w, h, chartType, rows, opts) {
    return {
      id,
      type: "chart",
      x,
      y,
      w,
      h,
      z: 2,
      chartType,
      rows: rows.map((r) => ({ ...r })),
      colors: (opts && opts.colors) || ["#3d8bfd", "#e63946", "#2a9d8f", "#f4a261"],
      magicId: opts && opts.magicId,
      step: opts && opts.step,
    };
  }

  function codeEl(id, x, y, w, h, lang, code) {
    return {
      id,
      type: "code",
      x,
      y,
      w,
      h,
      z: 2,
      lang,
      code,
      fontSize: 22,
      step: 0,
    };
  }

  function shapeEl(id, x, y, w, h, shape, fill, opts) {
    return {
      id,
      type: "shape",
      x,
      y,
      w,
      h,
      z: 1,
      shape: shape || "rect",
      fill: fill || "var(--accent-soft)",
      stroke: (opts && opts.stroke) || "var(--accent)",
      strokeWidth: (opts && opts.strokeWidth) || 2,
      label: (opts && opts.label) || "",
      magicId: opts && opts.magicId,
      step: opts && opts.step,
    };
  }

  function arrowEl(id, x1, y1, x2, y2) {
    const x = Math.min(x1, x2);
    const y = Math.min(y1, y2);
    const w = Math.abs(x2 - x1) || 40;
    const h = Math.abs(y2 - y1) || 40;
    return {
      id,
      type: "arrow",
      x,
      y,
      w,
      h,
      z: 1,
      x1: x1 - x,
      y1: y1 - y,
      x2: x2 - x,
      y2: y2 - y,
      stroke: "var(--accent)",
      strokeWidth: 3,
    };
  }

  function createPresetDeck() {
    return {
      title: "2026 全球 AI 算力与能源趋势",
      theme: "swiss",
      slides: [
        {
          id: "s1",
          name: "封面",
          transition: "zoom",
          notes: "开场：点出算力与能源已成 AI 产业的双螺旋约束。",
          background: "",
          elements: [
            shapeEl("s1_bg", 1200, 120, 620, 620, "round", "var(--accent-soft)", { stroke: "transparent" }),
            textEl("s1_t1", 120, 200, 900, 120, "2026", { fontSize: 28, fontWeight: 600, color: "var(--accent)" }),
            textEl("s1_t2", 120, 300, 1000, 200, "全球 AI 算力\n与能源趋势", {
              fontSize: 88,
              fontWeight: 800,
              magicId: "hero-title",
            }),
            textEl("s1_t3", 120, 520, 720, 80, "从兆瓦级训练集群到碳中和推理——数据驱动的产业图谱", {
              fontSize: 28,
              fontWeight: 400,
              color: "var(--fg-muted)",
            }),
            textEl("s1_t4", 120, 900, 400, 40, "SlideCraft Studio · 战略研究部", { fontSize: 20, color: "var(--fg-muted)" }),
          ],
        },
        {
          id: "s2",
          name: "KPI 突破",
          transition: "push",
          notes: "三项 KPI 强调算力、能效与绿电占比的同比跃迁。",
          elements: [
            textEl("s2_h", 120, 80, 1200, 80, "关键指标 · 2026 Q1 突破", { fontSize: 44, fontWeight: 700 }),
            kpiEl("s2_k1", 120, 240, 520, 260, 4.2, "全球训练算力 (ZFLOPS 同比)", {
              suffix: "×",
              fontSize: 72,
              magicId: "kpi-flops",
            }),
            kpiEl("s2_k2", 700, 240, 520, 260, 38, "推理能效提升", { suffix: "%", fontSize: 72, magicId: "kpi-eff" }),
            kpiEl("s2_k3", 1280, 240, 520, 260, 67, "数据中心绿电占比", {
              suffix: "%",
              fontSize: 72,
              magicId: "kpi-green",
            }),
            textEl("s2_f", 120, 560, 1680, 120, "训练侧仍吃电最凶，但推理占总用电量首次超过 52%——布局边缘绿电成为新护城河。", {
              fontSize: 24,
              color: "var(--fg-muted)",
            }),
          ],
        },
        {
          id: "s3",
          name: "算力对比",
          transition: "magic",
          notes: "Magic Move：绿电 KPI 卡飞入左侧，右侧展开柱状+折线双图。",
          elements: [
            kpiEl("s3_kpi", 80, 360, 380, 200, 67, "绿电占比 %", {
              fontSize: 48,
              magicId: "kpi-green",
              step: 1,
            }),
            chartEl(
              "s3_chart",
              480,
              120,
              1320,
              720,
              "combo",
              [
                { label: "2022", value: 42, line: 12 },
                { label: "2023", value: 51, line: 18 },
                { label: "2024", value: 58, line: 26 },
                { label: "2025", value: 63, line: 34 },
                { label: "2026E", value: 67, line: 41 },
              ],
              { magicId: "main-chart", step: 2 }
            ),
            textEl("s3_t", 480, 60, 900, 50, "算力部署与绿电渗透率", { fontSize: 36, fontWeight: 700 }),
          ],
        },
        {
          id: "s4",
          name: "架构示意",
          transition: "fade",
          notes: "讲解从能源→机房→芯片→模型→应用的链路。",
          elements: [
            textEl("s4_h", 120, 60, 800, 60, "算力-能源一体化架构", { fontSize: 40, fontWeight: 700 }),
            shapeEl("s4_n1", 120, 280, 280, 140, "rect", "var(--accent-soft)", { label: "风光储能", stroke: "var(--accent)" }),
            shapeEl("s4_n2", 480, 280, 280, 140, "rect", "var(--accent-soft)", { label: "液冷机房" }),
            shapeEl("s4_n3", 840, 280, 280, 140, "rect", "var(--accent-soft)", { label: "GPU 集群" }),
            shapeEl("s4_n4", 1200, 280, 280, 140, "rect", "var(--accent-soft)", { label: "基础模型" }),
            shapeEl("s4_n5", 1560, 280, 240, 140, "rect", "var(--accent-soft)", { label: "行业应用" }),
            arrowEl("s4_a1", 400, 350, 480, 350),
            arrowEl("s4_a2", 760, 350, 840, 350),
            arrowEl("s4_a3", 1120, 350, 1200, 350),
            arrowEl("s4_a4", 1480, 350, 1560, 350),
            chartEl(
              "s4_donut",
              120,
              520,
              480,
              420,
              "donut",
              [
                { label: "训练", value: 38 },
                { label: "推理", value: 52 },
                { label: "其他", value: 10 },
              ],
              { magicId: "main-chart", step: 1 }
            ),
            textEl("s4_c", 640, 560, 1100, 200, "推理用电首次过半，调度策略从「追峰值」转向「追碳因子最低时段」。", {
              fontSize: 26,
              color: "var(--fg-muted)",
            }),
          ],
        },
        {
          id: "s5",
          name: "代码与性能",
          transition: "push",
          notes: "展示推理内核优化与实测吞吐对比。",
          elements: [
            textEl("s5_h", 120, 60, 700, 56, "推理内核 · 能效优化片段", { fontSize: 36, fontWeight: 700 }),
            codeEl(
              "s5_code",
              120,
              150,
              900,
              720,
              "javascript",
              `// batch-aware power cap scheduler\nasync function scheduleInference(jobs, carbonIntensity) {\n  const sorted = jobs.sort((a,b) =>\n    a.sla - b.sla || carbonIntensity[a.region] - carbonIntensity[b.region]);\n  const batch = [];\n  for (const job of sorted) {\n    if (batchTokens(batch) < POWER_CAP) batch.push(job);\n    else await flush(batch);\n  }\n  return flush(batch);\n}`
            ),
            chartEl(
              "s5_bars",
              1060,
              150,
              740,
              720,
              "bar",
              [
                { label: "基线", value: 100 },
                { label: "算子融合", value: 138 },
                { label: "量化 INT8", value: 172 },
                { label: "绿电调度", value: 196 },
              ],
              { step: 1 }
            ),
            textEl("s5_cap", 1060, 100, 500, 40, "相对吞吐 (归一化)", { fontSize: 22, fontWeight: 600 }),
          ],
        },
        {
          id: "s6",
          name: "战略展望",
          transition: "zoom",
          notes: "收尾三条战略：液冷标配、边缘绿电合约、碳感知调度 API。",
          elements: [
            shapeEl("s6_ring", 1360, 200, 420, 420, "round", "transparent", {
              stroke: "var(--accent)",
              strokeWidth: 6,
              magicId: "hero-ring",
            }),
            textEl("s6_h", 120, 180, 1000, 120, "战略展望\n2026—2028", {
              fontSize: 72,
              fontWeight: 800,
              magicId: "hero-title",
            }),
            textEl("s6_b1", 120, 420, 1100, 60, "① 液冷成为万卡集群标配，PUE 逼近 1.12", { fontSize: 28 }),
            textEl("s6_b2", 120, 500, 1100, 60, "② 边缘站点签订 10 年绿电 PPAs，锁定推理成本曲线", { fontSize: 28 }),
            textEl("s6_b3", 120, 580, 1100, 60, "③ 开放碳感知调度 API，把排放因子写进 SLA", { fontSize: 28 }),
            textEl("s6_thx", 120, 880, 600, 40, "谢谢 · Q&A", { fontSize: 32, fontWeight: 600, color: "var(--accent)" }),
          ],
        },
      ],
    };
  }

  return { createPresetDeck, textEl, kpiEl, chartEl, codeEl, shapeEl, arrowEl };
})();