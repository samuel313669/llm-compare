(function (global) {
  "use strict";

  const SC = global.SC;

  SC.THEMES = {
    swiss: {
      id: "swiss",
      name: "极简浅色瑞士风",
      bg: "#f4f1ea",
      ink: "#141414",
      muted: "#5e5a54",
      faint: "#8a847a",
      accent: "#e10600",
      accent2: "#1a1a1a",
      card: "#ffffff",
      line: "#d8d2c6",
      codeBg: "#1b1b1b",
      codeInk: "#f3f0e8",
      chart: ["#e10600", "#141414", "#8a847a", "#c4a574", "#3d5a4c"],
      font: '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif',
      display: '"Segoe UI", "Helvetica Neue", Helvetica, Arial, sans-serif',
      radius: 0,
    },
    deep: {
      id: "deep",
      name: "深空科技暗黑风",
      bg: "#070b16",
      ink: "#e8eefc",
      muted: "#93a0bd",
      faint: "#667394",
      accent: "#5eead4",
      accent2: "#818cf8",
      card: "#10182a",
      line: "#243049",
      codeBg: "#050814",
      codeInk: "#d7e3ff",
      chart: ["#5eead4", "#818cf8", "#f472b6", "#fbbf24", "#38bdf8"],
      font: '"Segoe UI", system-ui, sans-serif',
      display: '"Segoe UI", system-ui, sans-serif',
      radius: 16,
    },
    sand: {
      id: "sand",
      name: "暖砂编辑杂志风",
      bg: "#efe4d0",
      ink: "#2a2118",
      muted: "#7a6854",
      faint: "#9a8670",
      accent: "#b5441a",
      accent2: "#3f5c4a",
      card: "#f7efe2",
      line: "#d7c4a8",
      codeBg: "#2a2118",
      codeInk: "#f3e6d0",
      chart: ["#b5441a", "#3f5c4a", "#c4a574", "#2a2118", "#8c4a32"],
      font: '"Segoe UI", "PingFang SC", sans-serif',
      display: 'Georgia, "Times New Roman", "Songti SC", serif',
      radius: 4,
    },
  };

  function el(partial) {
    return Object.assign(
      {
        id: SC.uid("el"),
        type: "text",
        x: 80,
        y: 80,
        w: 400,
        h: 80,
        z: 1,
        opacity: 1,
        rotate: 0,
        magicId: "",
        animId: "",
        step: 0,
        locked: false,
      },
      partial
    );
  }

  SC.createElement = function (type, extra) {
    extra = extra || {};
    if (type === "text") {
      return el(
        Object.assign(
          {
            type: "text",
            text: "双击编辑文本",
            fontSize: 32,
            fontWeight: 600,
            fontFamily: "",
            color: "",
            align: "left",
            lineHeight: 1.25,
            fill: "transparent",
            radius: 0,
            shadow: false,
            letterSpacing: 0,
          },
          extra
        )
      );
    }
    if (type === "kpi") {
      return el(
        Object.assign(
          {
            type: "kpi",
            w: 420,
            h: 280,
            value: 1280,
            prefix: "",
            suffix: "",
            decimals: 0,
            label: "关键指标",
            caption: "同比 +12%",
            color: "",
            fill: "",
            radius: 0,
            shadow: true,
            countUp: true,
          },
          extra
        )
      );
    }
    if (type === "chart") {
      return el(
        Object.assign(
          {
            type: "chart",
            w: 720,
            h: 460,
            chartType: extra.chartType || "bar",
            title: "数据对比",
            labels: ["Q1", "Q2", "Q3", "Q4"],
            series: [{ name: "系列 A", values: [32, 48, 41, 60], color: "" }],
            fill: "",
            radius: 0,
            shadow: true,
          },
          extra
        )
      );
    }
    if (type === "code") {
      return el(
        Object.assign(
          {
            type: "code",
            w: 760,
            h: 420,
            language: "javascript",
            code: "function energyPerToken(flops, watts) {\n  return watts / Math.max(flops, 1);\n}",
            fill: "",
            radius: 8,
          },
          extra
        )
      );
    }
    const shape = extra.shape || "rect";
    return el(
      Object.assign(
        {
          type: "shape",
          shape: shape,
          w: shape === "arrow" ? 220 : 180,
          h: shape === "arrow" ? 28 : 180,
          fill: "",
          stroke: "",
          strokeWidth: 0,
          radius: shape === "roundrect" ? 16 : 0,
        },
        extra
      )
    );
  };

  SC.createSlide = function (kind) {
    const id = SC.uid("slide");
    if (kind === "blank") {
      return {
        id: id,
        name: "空白页",
        background: "",
        transition: "fade",
        notes: "",
        elements: [
          SC.createElement("text", {
            x: 120,
            y: 460,
            w: 1680,
            h: 120,
            text: "新的一页",
            fontSize: 64,
            fontWeight: 700,
            align: "center",
          }),
        ],
      };
    }
    if (kind === "kpi") {
      return {
        id: id,
        name: "KPI 页",
        background: "",
        transition: "magic",
        notes: "强调三项核心指标。",
        elements: [
          SC.createElement("text", { x: 96, y: 72, w: 800, h: 40, text: "KEY RESULTS", fontSize: 18, fontWeight: 700, letterSpacing: 3 }),
          SC.createElement("text", { x: 96, y: 120, w: 1200, h: 80, text: "三项突破", fontSize: 56, fontWeight: 700 }),
          SC.createElement("kpi", { x: 96, y: 280, w: 540, h: 520, value: 86, suffix: "%", label: "达成率", caption: "目标 80%" }),
          SC.createElement("kpi", { x: 690, y: 280, w: 540, h: 520, value: 3.2, decimals: 1, suffix: "x", label: "效率倍数", caption: "对比基线" }),
          SC.createElement("kpi", { x: 1284, y: 280, w: 540, h: 520, value: 14, suffix: " ms", label: "尾延迟", caption: "P99" }),
        ],
      };
    }
    if (kind === "chart") {
      return {
        id: id,
        name: "数据页",
        background: "",
        transition: "push",
        notes: "对照趋势与结构。",
        elements: [
          SC.createElement("text", { x: 96, y: 64, w: 1200, h: 72, text: "趋势与结构", fontSize: 48, fontWeight: 700 }),
          SC.createElement("chart", {
            x: 80,
            y: 180,
            w: 860,
            h: 780,
            chartType: "line",
            title: "增长曲线",
            labels: ["2022", "2023", "2024", "2025", "2026"],
            series: [{ name: "指数", values: [18, 27, 41, 63, 92] }],
          }),
          SC.createElement("chart", {
            x: 980,
            y: 180,
            w: 860,
            h: 780,
            chartType: "bar",
            title: "结构对比",
            labels: ["训练", "推理", "存储", "网络"],
            series: [{ name: "占比", values: [46, 28, 16, 10] }],
          }),
        ],
      };
    }
    return SC.createSlide("blank");
  };

  SC.createDemoDeck = function () {
    const t = function (p) { return SC.createElement("text", p); };
    const k = function (p) { return SC.createElement("kpi", p); };
    const c = function (p) { return SC.createElement("chart", p); };
    const code = function (p) { return SC.createElement("code", p); };
    const s = function (p) { return SC.createElement("shape", p); };

    const slides = [];

    slides.push({
      id: "slide-cover",
      name: "封面",
      background: "",
      transition: "fade",
      notes: "开场：点明 2026 年算力扩张已经从芯片问题变成能源问题。停顿两秒再翻页。",
      elements: [
        s({ id: "cv-bar", x: 0, y: 0, w: 18, h: 1080, shape: "rect", fill: "accent", z: 1 }),
        t({ id: "cv-eye", x: 96, y: 78, w: 900, h: 36, text: "SLIDECRAFT BRIEFING   ·   Q1 2026", fontSize: 18, fontWeight: 700, letterSpacing: 3.2, color: "accent", z: 2 }),
        t({ id: "cv-year", x: 1180, y: 40, w: 700, h: 260, text: "2026", fontSize: 220, fontWeight: 800, color: "faint", opacity: 0.16, align: "right", z: 1 }),
        t({ id: "cv-title", x: 96, y: 230, w: 1280, h: 280, text: "全球 AI 算力\n与能源趋势", fontSize: 96, fontWeight: 760, lineHeight: 1.05, z: 3, magicId: "deck-title" }),
        t({ id: "cv-sub", x: 96, y: 540, w: 980, h: 100, text: "训练集群的下一道瓶颈，已经从晶体管转向电网、冷却与电价。", fontSize: 28, fontWeight: 450, color: "muted", lineHeight: 1.45, z: 3 }),
        s({ id: "cv-rule", x: 96, y: 680, w: 220, h: 6, shape: "rect", fill: "accent", z: 3 }),
        t({ id: "cv-meta", x: 96, y: 720, w: 900, h: 40, text: "算力供给    ·    电力约束    ·    碳排路径", fontSize: 20, fontWeight: 600, letterSpacing: 1.4, z: 3 }),
        t({ id: "cv-foot", x: 96, y: 980, w: 800, h: 36, text: "内部战略汇报    /    决策层闭门会", fontSize: 16, color: "muted", z: 3 }),
        s({ id: "cv-orb", x: 1480, y: 620, w: 280, h: 280, shape: "ellipse", fill: "accent", opacity: 0.12, z: 2, magicId: "hero-orb" }),
        k({
          id: "cv-kpi",
          x: 1380,
          y: 690,
          w: 460,
          h: 250,
          value: 4.8,
          decimals: 1,
          suffix: " ZFLOPS",
          label: "训练算力峰值",
          caption: "同比 +71%",
          magicId: "compute-core",
          z: 4,
          shadow: true,
        }),
      ],
    });

    slides.push({
      id: "slide-kpi",
      name: "三项突破",
      background: "",
      transition: "magic",
      notes: "三张 KPI 同时出现。强调 4.8 并非峰值终点，而是电网开始排队的起点。下一页用 Magic Move 把核心 KPI 飞入图表。",
      elements: [
        t({ id: "kp-eye", x: 96, y: 64, w: 700, h: 32, text: "BREAKTHROUGH", fontSize: 16, fontWeight: 700, letterSpacing: 3.4, color: "accent" }),
        t({ id: "kp-title", x: 96, y: 108, w: 1400, h: 80, text: "三项必须正视的跃迁", fontSize: 56, fontWeight: 720, magicId: "deck-title" }),
        k({
          id: "kp-1",
          x: 80,
          y: 250,
          w: 560,
          h: 500,
          value: 4.8,
          decimals: 1,
          suffix: " ZFLOPS",
          label: "全球训练算力",
          caption: "较 2024 年扩大 2.9 倍",
          magicId: "compute-core",
          step: 1,
          shadow: true,
        }),
        k({
          id: "kp-2",
          x: 680,
          y: 250,
          w: 560,
          h: 500,
          value: 1240,
          suffix: " TWh",
          label: "数据中心用电",
          caption: "约占全球电力 4.1%",
          step: 2,
          shadow: true,
        }),
        k({
          id: "kp-3",
          x: 1280,
          y: 250,
          w: 560,
          h: 500,
          value: 1.12,
          decimals: 2,
          label: "旗舰园区 PUE",
          caption: "液冷集群中位值",
          step: 3,
          shadow: true,
        }),
        t({ id: "kp-note", x: 96, y: 800, w: 1600, h: 40, text: "数字会说话，电网合同才会签字。下一页把算力拆成能源结构。", fontSize: 20, color: "muted" }),
      ],
    });

    slides.push({
      id: "slide-data",
      name: "数据对照",
      background: "",
      transition: "magic",
      notes: "左侧圆环由上一页 KPI 飞入并展开。右侧折线讲六年曲线，底部柱状对比北美 / 东亚 / 欧洲。",
      elements: [
        t({ id: "dt-eye", x: 96, y: 48, w: 600, h: 28, text: "DATA  ·  2020—2026", fontSize: 15, fontWeight: 700, letterSpacing: 2.8, color: "accent" }),
        t({ id: "dt-title", x: 96, y: 84, w: 1200, h: 64, text: "算力扩张遇上电力结构", fontSize: 44, fontWeight: 720 }),
        c({
          id: "dt-donut",
          x: 64,
          y: 180,
          w: 700,
          h: 820,
          chartType: "donut",
          title: "训练用电结构",
          labels: ["可再生", "核电", "天然气", "其他"],
          series: [{ name: "占比", values: [38, 22, 27, 13] }],
          magicId: "compute-core",
          shadow: true,
        }),
        c({
          id: "dt-line",
          x: 800,
          y: 180,
          w: 1040,
          h: 430,
          chartType: "line",
          title: "训练算力指数（2020 = 10）",
          labels: ["2020", "2021", "2022", "2023", "2024", "2025", "2026"],
          series: [
            { name: "训练", values: [10, 16, 24, 39, 61, 88, 124] },
            { name: "推理", values: [6, 9, 14, 22, 37, 58, 91] },
          ],
          shadow: true,
        }),
        c({
          id: "dt-bar",
          x: 800,
          y: 640,
          w: 1040,
          h: 360,
          chartType: "bar",
          title: "区域数据中心用电（TWh）",
          labels: ["北美", "东亚", "欧洲", "其他"],
          series: [
            { name: "2024", values: [310, 268, 142, 96] },
            { name: "2026E", values: [468, 402, 198, 172] },
          ],
          shadow: true,
        }),
      ],
    });

    slides.push({
      id: "slide-arch",
      name: "能量链路",
      background: "",
      transition: "push",
      notes: "从左到右讲完六段链路。指出真正的瓶颈在液冷园区并网，而不是 GPU 采购周期。",
      elements: [
        t({ id: "ar-eye", x: 96, y: 56, w: 700, h: 28, text: "ARCHITECTURE", fontSize: 15, fontWeight: 700, letterSpacing: 2.8, color: "accent" }),
        t({ id: "ar-title", x: 96, y: 96, w: 1500, h: 70, text: "从电子到 token 的能量链路", fontSize: 46, fontWeight: 720 }),
        t({ id: "ar-sub", x: 96, y: 172, w: 1400, h: 40, text: "每一跳都在消耗功率预算。调度算法救不了尚未并网的园区。", fontSize: 22, color: "muted" }),
      ].concat(
        (function () {
          const nodes = [
            { t: "能源基地", d: "风光水核" },
            { t: "特高压", d: "跨区输送" },
            { t: "液冷园区", d: "PUE 1.12" },
            { t: "GPU 集群", d: "NVL 域" },
            { t: "训练作业", d: "兆瓦级" },
            { t: "推理服务", d: "边缘分流" },
          ];
          const out = [];
          nodes.forEach(function (n, i) {
            const x = 72 + i * 308;
            out.push(
              s({
                id: "ar-n" + i,
                x: x,
                y: 340,
                w: 250,
                h: 250,
                shape: "roundrect",
                radius: 20,
                fill: "card",
                stroke: "line",
                strokeWidth: 2,
                magicId: i === 2 ? "hero-orb" : "",
                step: i + 1,
                shadow: true,
              })
            );
            out.push(
              t({
                id: "ar-nt" + i,
                x: x + 16,
                y: 400,
                w: 218,
                h: 50,
                text: n.t,
                fontSize: 26,
                fontWeight: 700,
                align: "center",
                step: i + 1,
              })
            );
            out.push(
              t({
                id: "ar-nd" + i,
                x: x + 16,
                y: 460,
                w: 218,
                h: 40,
                text: n.d,
                fontSize: 18,
                color: "muted",
                align: "center",
                step: i + 1,
              })
            );
            if (i < nodes.length - 1) {
              out.push(
                s({
                  id: "ar-a" + i,
                  x: x + 252,
                  y: 448,
                  w: 54,
                  h: 24,
                  shape: "arrow",
                  fill: "accent",
                  step: i + 1,
                })
              );
            }
          });
          out.push(
            t({
              id: "ar-foot",
              x: 96,
              y: 700,
              w: 1720,
              h: 220,
              text: "决策含义\n把并网许可、冷却水源与长协电价写进算力规划的第一页，而不是附录。GPU 可以加急，变电站不行。",
              fontSize: 26,
              lineHeight: 1.5,
              color: "muted",
            })
          );
          return out;
        })()
      ),
    });

    slides.push({
      id: "slide-code",
      name: "内核效率",
      background: "",
      transition: "zoom",
      notes: "左边代码是能耗模型的最小内核。右边柱状图说明 FP8 把每 token 能耗再压一档。",
      elements: [
        t({ id: "cd-eye", x: 96, y: 52, w: 600, h: 28, text: "PERFORMANCE", fontSize: 15, fontWeight: 700, letterSpacing: 2.8, color: "accent" }),
        t({ id: "cd-title", x: 96, y: 90, w: 1400, h: 64, text: "内核效率决定电费", fontSize: 46, fontWeight: 720 }),
        code({
          id: "cd-block",
          x: 80,
          y: 190,
          w: 900,
          h: 760,
          language: "javascript",
          code:
            "// energy model for a training step\n" +
            "function joulesPerToken(cfg) {\n" +
            "  const flops = cfg.tokens * cfg.params * 6;\n" +
            "  const watts = cfg.tflops * 1000 / cfg.efficiency;\n" +
            "  const seconds = flops / (cfg.tflops * 1e12);\n" +
            "  const pue = cfg.pue || 1.12;\n" +
            "  return (watts * seconds * pue) / cfg.tokens;\n" +
            "}\n\n" +
            "const fp8 = joulesPerToken({\n" +
            "  tokens: 8192, params: 70e9,\n" +
            "  tflops: 1979, efficiency: 0.46, pue: 1.12\n" +
            "});\n" +
            "console.log(fp8.toFixed(3), 'J/token');",
        }),
        c({
          id: "cd-bar",
          x: 1020,
          y: 190,
          w: 820,
          h: 520,
          chartType: "bar",
          title: "相对吞吐（FP32 = 1.0）",
          labels: ["FP32", "FP16", "BF16", "FP8"],
          series: [{ name: "吞吐", values: [1.0, 1.9, 2.1, 3.4] }],
          shadow: true,
        }),
        t({
          id: "cd-note",
          x: 1020,
          y: 740,
          w: 820,
          h: 200,
          text: "同一园区、同一电价下，精度策略比采购折扣更能改写年度电费。把 FP8 当成能源项目，而不是模型技巧。",
          fontSize: 24,
          lineHeight: 1.45,
          color: "muted",
        }),
      ],
    });

    slides.push({
      id: "slide-close",
      name: "战略展望",
      background: "",
      transition: "fade",
      notes: "收束三条判断。最后一句留给提问：我们的下一座园区，电从哪里来？",
      elements: [
        t({ id: "cl-eye", x: 96, y: 64, w: 700, h: 28, text: "OUTLOOK", fontSize: 15, fontWeight: 700, letterSpacing: 2.8, color: "accent" }),
        t({ id: "cl-title", x: 96, y: 108, w: 1600, h: 80, text: "三条战略判断", fontSize: 56, fontWeight: 720 }),
        s({ id: "cl-c1", x: 80, y: 240, w: 560, h: 520, shape: "roundrect", radius: 8, fill: "card", stroke: "line", strokeWidth: 1, shadow: true }),
        s({ id: "cl-c2", x: 680, y: 240, w: 560, h: 520, shape: "roundrect", radius: 8, fill: "card", stroke: "line", strokeWidth: 1, shadow: true }),
        s({ id: "cl-c3", x: 1280, y: 240, w: 560, h: 520, shape: "roundrect", radius: 8, fill: "card", stroke: "line", strokeWidth: 1, shadow: true }),
        t({ id: "cl-n1", x: 112, y: 272, w: 200, h: 48, text: "01", fontSize: 28, fontWeight: 800, color: "accent" }),
        t({ id: "cl-n2", x: 712, y: 272, w: 200, h: 48, text: "02", fontSize: 28, fontWeight: 800, color: "accent" }),
        t({ id: "cl-n3", x: 1312, y: 272, w: 200, h: 48, text: "03", fontSize: 28, fontWeight: 800, color: "accent" }),
        t({ id: "cl-h1", x: 112, y: 340, w: 496, h: 90, text: "电力成为\n一等公民", fontSize: 36, fontWeight: 720, lineHeight: 1.2 }),
        t({ id: "cl-h2", x: 712, y: 340, w: 496, h: 90, text: "液冷与选址\n重于峰值 FLOPS", fontSize: 36, fontWeight: 720, lineHeight: 1.2 }),
        t({ id: "cl-h3", x: 1312, y: 340, w: 496, h: 90, text: "推理分流\n改写负荷曲线", fontSize: 36, fontWeight: 720, lineHeight: 1.2 }),
        t({ id: "cl-b1", x: 112, y: 460, w: 496, h: 240, text: "没有长协电价与并网时刻表的算力路线图，只是愿望清单。", fontSize: 22, color: "muted", lineHeight: 1.5 }),
        t({ id: "cl-b2", x: 712, y: 460, w: 496, h: 240, text: "PUE 从 1.3 降到 1.12，等于凭空多出一座中型集群。", fontSize: 22, color: "muted", lineHeight: 1.5 }),
        t({ id: "cl-b3", x: 1312, y: 460, w: 496, h: 240, text: "把可延迟推理放到电价谷段，比再买一万张卡更便宜。", fontSize: 22, color: "muted", lineHeight: 1.5 }),
        t({ id: "cl-end", x: 96, y: 820, w: 1720, h: 80, text: "下一座园区，电从哪里来？", fontSize: 40, fontWeight: 700, magicId: "deck-title" }),
        t({ id: "cl-foot", x: 96, y: 980, w: 1200, h: 32, text: "SlideCraft Studio   ·   2026 全球 AI 算力与能源趋势", fontSize: 16, color: "faint" }),
      ],
    });

    return {
      version: 1,
      title: "2026 全球 AI 算力与能源趋势",
      theme: "swiss",
      slides: slides,
    };
  };

  SC.findSlide = function (deck, id) {
    return deck.slides.find(function (s) { return s.id === id; });
  };

  SC.findElement = function (slide, id) {
    return (slide.elements || []).find(function (e) { return e.id === id; });
  };

  SC.themeOf = function (deck) {
    return SC.THEMES[deck.theme] || SC.THEMES.swiss;
  };

  SC.resolvePaint = function (value, theme) {
    if (!value) return "";
    if (theme[value]) return theme[value];
    return value;
  };
})(window);
