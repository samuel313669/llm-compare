(() => {
  "use strict";

  // Offline snapshot matching results/cursorbench.json so direct file:// opening works too
  const FALLBACK_DATA = {
    meta: {
      benchmark: "CursorBench 4.1",
      sourceUrl: "https://cursor.com/cn/evals",
      chunkUrl: "https://cursor.com/marketing-static/_next/static/immutable/chunks/1dl946n539n26.js",
      latestUpdate: "Nov 18, 2026",
      effortOrder: ["max", "xhigh", "high", "medium", "low", "minimal", "none"],
      effortLabels: { max: "Max", xhigh: "Extra High", high: "High", medium: "Medium", low: "Low", minimal: "Minimal", none: "None" }
    },
    families: [
      { key: "fable", name: "Fable" },
      { key: "opus", name: "Opus" },
      { key: "grok", name: "Grok" },
      { key: "gpt", name: "GPT" },
      { key: "sonnet", name: "Sonnet" },
      { key: "haiku", name: "Haiku" },
      { key: "gemini", name: "Gemini" },
      { key: "muse", name: "Muse" },
      { key: "ergo", name: "Amazon Ergo" }
    ],
    models: [
      { key: "fable52", familyKey: "fable", familyName: "Fable", version: "5.2", label: "Fable 5.2", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "fable", colorRgb: null },
      { key: "opus56", familyKey: "opus", familyName: "Opus", version: "5.6", label: "Opus 5.6", role: "primary", tag: "Latest", defaultVisible: true, colorFamily: "opus", colorRgb: [14, 165, 233] },
      { key: "opus55", familyKey: "opus", familyName: "Opus", version: "5.5", label: "Opus 5.5", role: "secondary", tag: null, defaultVisible: true, colorFamily: "opus", colorRgb: [125, 211, 252] },
      { key: "grok47", familyKey: "grok", familyName: "Grok", version: "4.7", label: "Grok 4.7", role: "primary", tag: "Latest", defaultVisible: true, colorFamily: "grok", colorRgb: null },
      { key: "grok", familyKey: "grok", familyName: "Grok", version: "4.6", label: "Grok 4.6", role: "secondary", tag: null, defaultVisible: true, colorFamily: "grok", colorRgb: [128, 128, 128] },
      { key: "gpt-6.3-astra", familyKey: "gpt", familyName: "GPT", version: "6.3 Astra", label: "GPT-6.3 Astra", role: "primary", tag: "Latest", defaultVisible: true, colorFamily: "astra", colorRgb: [234, 88, 12] },
      { key: "gpt-6.2-astra", familyKey: "gpt", familyName: "GPT", version: "6.2 Astra", label: "GPT-6.2 Astra", role: "secondary", tag: null, defaultVisible: false, colorFamily: "astra", colorRgb: [251, 146, 60] },
      { key: "gpt-6.2-sol", familyKey: "gpt", familyName: "GPT", version: "6.2 Sol", label: "GPT-6.2 Sol", role: "primary", tag: "Latest", defaultVisible: true, colorFamily: "gpt", colorRgb: null },
      { key: "gpt-6.1-sol", familyKey: "gpt", familyName: "GPT", version: "6.1 Sol", label: "GPT-6.1 Sol", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "sol-6-1", colorRgb: [225, 29, 72] },
      { key: "gpt-6.1-terra", familyKey: "gpt", familyName: "GPT", version: "6.1 Terra", label: "GPT-6.1 Terra", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "terra", colorRgb: null },
      { key: "gpt-6-luna", familyKey: "gpt", familyName: "GPT", version: "6 Luna", label: "GPT-6 Luna", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "luna", colorRgb: [100, 116, 139] },
      { key: "sol", familyKey: "gpt", familyName: "GPT", version: "5.6 Sol", label: "GPT-5.6 Sol", role: "secondary", tag: null, defaultVisible: true, colorFamily: "gpt", colorRgb: [248, 113, 113] },
      { key: "sonnet56", familyKey: "sonnet", familyName: "Sonnet", version: "5.6", label: "Sonnet 5.6", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "sonnet", colorRgb: null },
      { key: "sonnet55", familyKey: "sonnet", familyName: "Sonnet", version: "5.5", label: "Sonnet 5.5", role: "secondary", tag: null, defaultVisible: true, colorFamily: "sonnet", colorRgb: [134, 239, 172] },
      { key: "haiku55", familyKey: "haiku", familyName: "Haiku", version: "5.5", label: "Haiku 5.5", role: "primary", tag: "Latest", defaultVisible: true, colorFamily: "haiku", colorRgb: [236, 72, 153] },
      { key: "gemini-helium", familyKey: "gemini", familyName: "Gemini", version: "Helium", label: "Gemini Helium", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "gemini-helium", colorRgb: [5, 150, 105] },
      { key: "gemini-4-neon", familyKey: "gemini", familyName: "Gemini", version: "Neon", label: "Gemini Neon", role: "primary", tag: "Latest", defaultVisible: true, colorFamily: "gemini-neon", colorRgb: [139, 92, 246] },
      { key: "gemini-4-hydrogen", familyKey: "gemini", familyName: "Gemini", version: "Hydrogen", label: "Gemini Hydrogen", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "gemini-hydrogen", colorRgb: [132, 204, 22] },
      { key: "gemini-4-carbon", familyKey: "gemini", familyName: "Gemini", version: "Carbon", label: "Gemini Carbon", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "gemini-carbon", colorRgb: [13, 148, 136] },
      { key: "gemini-4-argon", familyKey: "gemini", familyName: "Gemini", version: "Argon", label: "Gemini Argon", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "gemini", colorRgb: null },
      { key: "muse-ember", familyKey: "muse", familyName: "Muse", version: "Ember 1.1", label: "Muse Ember 1.1", role: "primary", tag: "Latest", defaultVisible: true, colorFamily: "muse-ember", colorRgb: [8, 145, 178] },
      { key: "muse-spark", familyKey: "muse", familyName: "Muse", version: "Spark 1.3", label: "Muse Spark 1.3", role: "primary", tag: "Latest", defaultVisible: true, colorFamily: "muse", colorRgb: null },
      { key: "amazon-ergo", familyKey: "ergo", familyName: "Amazon Ergo", version: "1.0", label: "Amazon Ergo", role: "primary", tag: "Latest", defaultVisible: false, colorFamily: "ergo", colorRgb: [217, 119, 6] }
    ],
    runs: [
      { id: "gpt-6.3-astra-max", model: "gpt-6.3-astra", label: "GPT-6.3 Astra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 67.7, avgCost: 11.36, outputTokens: 57249, avgSteps: 85.7 },
      { id: "gemini-4-neon-xhigh", model: "gemini-4-neon", label: "Gemini Neon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 65.4, avgCost: 10.67, outputTokens: 136273, avgSteps: 72.5 },
      { id: "gpt-6.2-astra-max", model: "gpt-6.2-astra", label: "GPT-6.2 Astra", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: false, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 65.2, avgCost: 8.12, outputTokens: 44536, avgSteps: 79.9 },
      { id: "gpt-6.3-astra-xhigh", model: "gpt-6.3-astra", label: "GPT-6.3 Astra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 64.4, avgCost: 6.49, outputTokens: 22159, avgSteps: 59.5 },
      { id: "opus56-max", model: "opus56", label: "Opus 5.6", familyKey: "opus", familyName: "Opus", role: "primary", tag: "Latest", defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 63.9, avgCost: 15.62, outputTokens: 281635, avgSteps: 110.6 },
      { id: "gemini-4-neon-high", model: "gemini-4-neon", label: "Gemini Neon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 63.7, avgCost: 6.54, outputTokens: 88596, avgSteps: 55.9 },
      { id: "gpt-6.2-astra-xhigh", model: "gpt-6.2-astra", label: "GPT-6.2 Astra", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: false, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 63.1, avgCost: 6.44, outputTokens: 30190, avgSteps: 65.8 },
      { id: "gpt-6.2-astra-high", model: "gpt-6.2-astra", label: "GPT-6.2 Astra", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 62.8, avgCost: 5.36, outputTokens: 23886, avgSteps: 60.6 },
      { id: "gpt-6.3-astra-high", model: "gpt-6.3-astra", label: "GPT-6.3 Astra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 62.1, avgCost: 4.27, outputTokens: 15757, avgSteps: 49.7 },
      { id: "gemini-4-carbon-high", model: "gemini-4-carbon", label: "Gemini Carbon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 61.5, avgCost: 8.52, outputTokens: 114518, avgSteps: 96.7 },
      { id: "gemini-4-hydrogen-xhigh", model: "gemini-4-hydrogen", label: "Gemini Hydrogen", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 61.4, avgCost: 8.09, outputTokens: 205981, avgSteps: 112.5 },
      { id: "fable52-max", model: "fable52", label: "Fable 5.2", familyKey: "fable", familyName: "Fable", role: "primary", tag: "Latest", defaultVisible: false, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 61.3, avgCost: 48.11, outputTokens: 541003, avgSteps: 295.3 },
      { id: "opus56-high", model: "opus56", label: "Opus 5.6", familyKey: "opus", familyName: "Opus", role: "primary", tag: "Latest", defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 61, avgCost: 3.25, outputTokens: 45108, avgSteps: 24.2 },
      { id: "opus56-xhigh", model: "opus56", label: "Opus 5.6", familyKey: "opus", familyName: "Opus", role: "primary", tag: "Latest", defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 60.9, avgCost: 4.62, outputTokens: 69463, avgSteps: 35.5 },
      { id: "gemini-4-carbon-medium", model: "gemini-4-carbon", label: "Gemini Carbon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 60.4, avgCost: 7.22, outputTokens: 103189, avgSteps: 83.3 },
      { id: "opus56-low", model: "opus56", label: "Opus 5.6", familyKey: "opus", familyName: "Opus", role: "primary", tag: "Latest", defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 58.9, avgCost: 2.27, outputTokens: 29529, avgSteps: 16.9 },
      { id: "sonnet56-max", model: "sonnet56", label: "Sonnet 5.6", familyKey: "sonnet", familyName: "Sonnet", role: "primary", tag: "Latest", defaultVisible: false, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 58.9, avgCost: 6.24, outputTokens: 206904, avgSteps: 147.7 },
      { id: "gpt-6.2-astra-medium", model: "gpt-6.2-astra", label: "GPT-6.2 Astra", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 58.8, avgCost: 3.17, outputTokens: 13362, avgSteps: 46.7 },
      { id: "fable52-xhigh", model: "fable52", label: "Fable 5.2", familyKey: "fable", familyName: "Fable", role: "primary", tag: "Latest", defaultVisible: false, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 58.8, avgCost: 17.84, outputTokens: 194918, avgSteps: 121.9 },
      { id: "opus56-medium", model: "opus56", label: "Opus 5.6", familyKey: "opus", familyName: "Opus", role: "primary", tag: "Latest", defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 58.6, avgCost: 2.56, outputTokens: 33599, avgSteps: 18.9 },
      { id: "opus55-max", model: "opus55", label: "Opus 5.5", familyKey: "opus", familyName: "Opus", role: "secondary", tag: null, defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 58.1, avgCost: 11.88, outputTokens: 213070, avgSteps: 144.1 },
      { id: "gemini-4-neon-medium", model: "gemini-4-neon", label: "Gemini Neon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 57.7, avgCost: 3.07, outputTokens: 47059, avgSteps: 40.6 },
      { id: "gemini-helium-xhigh", model: "gemini-helium", label: "Gemini Helium", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 57.4, avgCost: 2.01, outputTokens: 78188, avgSteps: 46.2 },
      { id: "gpt-6.2-sol-max", model: "gpt-6.2-sol", label: "GPT-6.2 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 57.3, avgCost: 1.67, outputTokens: 37923, avgSteps: 78.2 },
      { id: "gemini-4-hydrogen-high", model: "gemini-4-hydrogen", label: "Gemini Hydrogen", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 57.3, avgCost: 4.57, outputTokens: 113807, avgSteps: 76.7 },
      { id: "sonnet56-xhigh", model: "sonnet56", label: "Sonnet 5.6", familyKey: "sonnet", familyName: "Sonnet", role: "primary", tag: "Latest", defaultVisible: false, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 57, avgCost: 2.57, outputTokens: 81730, avgSteps: 58.5 },
      { id: "opus55-xhigh", model: "opus55", label: "Opus 5.5", familyKey: "opus", familyName: "Opus", role: "secondary", tag: null, defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 56.7, avgCost: 6.54, outputTokens: 104901, avgSteps: 95 },
      { id: "gpt-6.3-astra-medium", model: "gpt-6.3-astra", label: "GPT-6.3 Astra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 56.5, avgCost: 1.86, outputTokens: 7355, avgSteps: 37.2 },
      { id: "gemini-4-argon-high", model: "gemini-4-argon", label: "Gemini Argon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 56.5, avgCost: 9.14, outputTokens: 135038, avgSteps: 117.7 },
      { id: "fable52-high", model: "fable52", label: "Fable 5.2", familyKey: "fable", familyName: "Fable", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 56.5, avgCost: 10.51, outputTokens: 108213, avgSteps: 76.8 },
      { id: "gemini-4-argon-medium", model: "gemini-4-argon", label: "Gemini Argon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 55.8, avgCost: 7.64, outputTokens: 128231, avgSteps: 100.7 },
      { id: "gemini-4-carbon-low", model: "gemini-4-carbon", label: "Gemini Carbon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 55, avgCost: 8.64, outputTokens: 48526, avgSteps: 127.4 },
      { id: "gemini-helium-high", model: "gemini-helium", label: "Gemini Helium", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 54.7, avgCost: 2.04, outputTokens: 56819, avgSteps: 46.1 },
      { id: "gpt-6.1-terra-max", model: "gpt-6.1-terra", label: "GPT-6.1 Terra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 54.6, avgCost: 1.56, outputTokens: 61488, avgSteps: 163.1 },
      { id: "opus55-high", model: "opus55", label: "Opus 5.5", familyKey: "opus", familyName: "Opus", role: "secondary", tag: null, defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 54.5, avgCost: 3.87, outputTokens: 56162, avgSteps: 64.2 },
      { id: "sonnet55-max", model: "sonnet55", label: "Sonnet 5.5", familyKey: "sonnet", familyName: "Sonnet", role: "secondary", tag: null, defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 54.4, avgCost: 8.63, outputTokens: 342273, avgSteps: 198.6 },
      { id: "fable52-medium", model: "fable52", label: "Fable 5.2", familyKey: "fable", familyName: "Fable", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 54.2, avgCost: 5.01, outputTokens: 47678, avgSteps: 39.6 },
      { id: "gpt-6.2-sol-xhigh", model: "gpt-6.2-sol", label: "GPT-6.2 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 53.8, avgCost: 1.23, outputTokens: 24471, avgSteps: 54 },
      { id: "sonnet56-high", model: "sonnet56", label: "Sonnet 5.6", familyKey: "sonnet", familyName: "Sonnet", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 53.7, avgCost: 1.57, outputTokens: 46013, avgSteps: 35.7 },
      { id: "fable52-low", model: "fable52", label: "Fable 5.2", familyKey: "fable", familyName: "Fable", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 53.4, avgCost: 4.26, outputTokens: 40384, avgSteps: 34.1 },
      { id: "gpt-6.2-sol-high", model: "gpt-6.2-sol", label: "GPT-6.2 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 53, avgCost: 1.06, outputTokens: 20196, avgSteps: 52.4 },
      { id: "sonnet56-medium", model: "sonnet56", label: "Sonnet 5.6", familyKey: "sonnet", familyName: "Sonnet", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 51.1, avgCost: 0.92, outputTokens: 25252, avgSteps: 21.1 },
      { id: "gpt-6.2-sol-medium", model: "gpt-6.2-sol", label: "GPT-6.2 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 50.5, avgCost: 0.79, outputTokens: 14394, avgSteps: 46.3 },
      { id: "opus55-medium", model: "opus55", label: "Opus 5.5", familyKey: "opus", familyName: "Opus", role: "secondary", tag: null, defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 50, avgCost: 2.85, outputTokens: 39736, avgSteps: 51.7 },
      { id: "sonnet55-xhigh", model: "sonnet55", label: "Sonnet 5.5", familyKey: "sonnet", familyName: "Sonnet", role: "secondary", tag: null, defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 49.9, avgCost: 3.13, outputTokens: 112299, avgSteps: 86.7 },
      { id: "gpt-6.1-terra-xhigh", model: "gpt-6.1-terra", label: "GPT-6.1 Terra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 49.4, avgCost: 0.78, outputTokens: 25362, avgSteps: 68.2 },
      { id: "grok47-xhigh", model: "grok47", label: "Grok 4.7", familyKey: "grok", familyName: "Grok", role: "primary", tag: "Latest", defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 48.6, avgCost: 10.19, outputTokens: 90268, avgSteps: 110.1 },
      { id: "sonnet56-low", model: "sonnet56", label: "Sonnet 5.6", familyKey: "sonnet", familyName: "Sonnet", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 48.5, avgCost: 0.72, outputTokens: 19403, avgSteps: 17.7 },
      { id: "haiku55-max", model: "haiku55", label: "Haiku 5.5", familyKey: "haiku", familyName: "Haiku", role: "primary", tag: "Latest", defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 48.4, avgCost: 1.14, outputTokens: 344890, avgSteps: 166.4 },
      { id: "gemini-4-argon-low", model: "gemini-4-argon", label: "Gemini Argon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 47.9, avgCost: 7.96, outputTokens: 40541, avgSteps: 121.1 },
      { id: "muse-ember-max", model: "muse-ember", label: "Muse Ember 1.1", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: true, score: 47.1, avgCost: 0.06, outputTokens: 54930, avgSteps: 112.1 },
      { id: "gpt-6.1-terra-high", model: "gpt-6.1-terra", label: "GPT-6.1 Terra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 46.7, avgCost: 0.55, outputTokens: 16969, avgSteps: 52.2 },
      { id: "amazon-ergo", model: "amazon-ergo", label: "Amazon Ergo", familyKey: "ergo", familyName: "Amazon Ergo", role: "primary", tag: "Latest", defaultVisible: false, effort: null, effortLabel: "Standard", isDefaultEffort: false, score: 46.6, avgCost: 1.57, outputTokens: 102180, avgSteps: 187.9 },
      { id: "gemini-4-hydrogen-medium", model: "gemini-4-hydrogen", label: "Gemini Hydrogen", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 46.4, avgCost: 1.28, outputTokens: 43606, avgSteps: 44.6 },
      { id: "muse-ember-xhigh", model: "muse-ember", label: "Muse Ember 1.1", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 46.2, avgCost: 0.05, outputTokens: 45276, avgSteps: 97.8 },
      { id: "grok47-high", model: "grok47", label: "Grok 4.7", familyKey: "grok", familyName: "Grok", role: "primary", tag: "Latest", defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 46, avgCost: 6.88, outputTokens: 65850, avgSteps: 84.1 },
      { id: "muse-ember-high", model: "muse-ember", label: "Muse Ember 1.1", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 45.8, avgCost: 0.04, outputTokens: 36704, avgSteps: 86.6 },
      { id: "gpt-6.2-astra-low", model: "gpt-6.2-astra", label: "GPT-6.2 Astra", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 45.7, avgCost: 1.57, outputTokens: 5407, avgSteps: 42.6 },
      { id: "gemini-4-neon-low", model: "gemini-4-neon", label: "Gemini Neon", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 45.5, avgCost: 1.26, outputTokens: 19580, avgSteps: 25.9 },
      { id: "gemini-helium-medium", model: "gemini-helium", label: "Gemini Helium", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 45.3, avgCost: 0.78, outputTokens: 24094, avgSteps: 29 },
      { id: "haiku55-xhigh", model: "haiku55", label: "Haiku 5.5", familyKey: "haiku", familyName: "Haiku", role: "primary", tag: "Latest", defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 45.2, avgCost: 0.56, outputTokens: 149314, avgSteps: 94.3 },
      { id: "gpt-6.1-sol-max", model: "gpt-6.1-sol", label: "GPT-6.1 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 45.2, avgCost: 1.13, outputTokens: 26786, avgSteps: 37.9 },
      { id: "gpt-6.3-astra-low", model: "gpt-6.3-astra", label: "GPT-6.3 Astra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 44.5, avgCost: 0.71, outputTokens: 2948, avgSteps: 33 },
      { id: "grok-xhigh", model: "grok", label: "Grok 4.6", familyKey: "grok", familyName: "Grok", role: "secondary", tag: null, defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 44.3, avgCost: 5.26, outputTokens: 58554, avgSteps: 62.2 },
      { id: "sonnet55-high", model: "sonnet55", label: "Sonnet 5.5", familyKey: "sonnet", familyName: "Sonnet", role: "secondary", tag: null, defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 43.8, avgCost: 1.41, outputTokens: 43088, avgSteps: 48.2 },
      { id: "gpt-6.1-terra-medium", model: "gpt-6.1-terra", label: "GPT-6.1 Terra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 43.6, avgCost: 0.37, outputTokens: 11023, avgSteps: 38.9 },
      { id: "opus55-low", model: "opus55", label: "Opus 5.5", familyKey: "opus", familyName: "Opus", role: "secondary", tag: null, defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 42.7, avgCost: 1.43, outputTokens: 19497, avgSteps: 31.5 },
      { id: "muse-ember-medium", model: "muse-ember", label: "Muse Ember 1.1", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 42.5, avgCost: 0.03, outputTokens: 28416, avgSteps: 72 },
      { id: "grok47-medium", model: "grok47", label: "Grok 4.7", familyKey: "grok", familyName: "Grok", role: "primary", tag: "Latest", defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 42.5, avgCost: 5.52, outputTokens: 41173, avgSteps: 69.9 },
      { id: "gpt-6.1-sol-xhigh", model: "gpt-6.1-sol", label: "GPT-6.1 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 42.1, avgCost: 0.86, outputTokens: 16963, avgSteps: 35.7 },
      { id: "muse-spark-max", model: "muse-spark", label: "Muse Spark 1.3", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 41.9, avgCost: 2.89, outputTokens: 56572, avgSteps: 112.8 },
      { id: "gpt-6.1-sol-high", model: "gpt-6.1-sol", label: "GPT-6.1 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 41.6, avgCost: 0.82, outputTokens: 15429, avgSteps: 35.4 },
      { id: "gpt-6.1-sol-medium", model: "gpt-6.1-sol", label: "GPT-6.1 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 41.4, avgCost: 0.69, outputTokens: 11878, avgSteps: 37.9 },
      { id: "grok-high", model: "grok", label: "Grok 4.6", familyKey: "grok", familyName: "Grok", role: "secondary", tag: null, defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 41.3, avgCost: 4.28, outputTokens: 46330, avgSteps: 52 },
      { id: "sol-max", model: "sol", label: "GPT-5.6 Sol", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: true, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 40.9, avgCost: 7.6, outputTokens: 40466, avgSteps: 100.2 },
      { id: "grok-medium", model: "grok", label: "Grok 4.6", familyKey: "grok", familyName: "Grok", role: "secondary", tag: null, defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 38.9, avgCost: 2.59, outputTokens: 26374, avgSteps: 39.8 },
      { id: "muse-ember-low", model: "muse-ember", label: "Muse Ember 1.1", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 38.6, avgCost: 0.02, outputTokens: 20240, avgSteps: 57.1 },
      { id: "gpt-6.2-sol-low", model: "gpt-6.2-sol", label: "GPT-6.2 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 38.4, avgCost: 0.36, outputTokens: 5498, avgSteps: 43.5 },
      { id: "haiku55-high", model: "haiku55", label: "Haiku 5.5", familyKey: "haiku", familyName: "Haiku", role: "primary", tag: "Latest", defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 37.5, avgCost: 0.31, outputTokens: 77196, avgSteps: 60.8 },
      { id: "sol-xhigh", model: "sol", label: "GPT-5.6 Sol", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 37.4, avgCost: 4.32, outputTokens: 23921, avgSteps: 57.6 },
      { id: "gpt-6.1-sol-low", model: "gpt-6.1-sol", label: "GPT-6.1 Sol", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 36.7, avgCost: 0.43, outputTokens: 6377, avgSteps: 34.2 },
      { id: "gpt-6.1-terra-low", model: "gpt-6.1-terra", label: "GPT-6.1 Terra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 34.9, avgCost: 0.17, outputTokens: 4826, avgSteps: 22.8 },
      { id: "muse-spark-xhigh", model: "muse-spark", label: "Muse Spark 1.3", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 34.6, avgCost: 2.33, outputTokens: 47142, avgSteps: 95.6 },
      { id: "sonnet55-medium", model: "sonnet55", label: "Sonnet 5.5", familyKey: "sonnet", familyName: "Sonnet", role: "secondary", tag: null, defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 34.3, avgCost: 0.63, outputTokens: 19144, avgSteps: 26.3 },
      { id: "haiku55-medium", model: "haiku55", label: "Haiku 5.5", familyKey: "haiku", familyName: "Haiku", role: "primary", tag: "Latest", defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 34.2, avgCost: 0.17, outputTokens: 43441, avgSteps: 41 },
      { id: "sol-high", model: "sol", label: "GPT-5.6 Sol", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 33.2, avgCost: 3, outputTokens: 16319, avgSteps: 44.1 },
      { id: "grok-low", model: "grok", label: "Grok 4.6", familyKey: "grok", familyName: "Grok", role: "secondary", tag: null, defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 33.1, avgCost: 1.76, outputTokens: 16863, avgSteps: 33.1 },
      { id: "gpt-6-luna-max", model: "gpt-6-luna", label: "GPT-6 Luna", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "max", effortLabel: "Max", isDefaultEffort: false, score: 32.8, avgCost: 0.15, outputTokens: 71153, avgSteps: 74.8 },
      { id: "gpt-6.1-terra-none", model: "gpt-6.1-terra", label: "GPT-6.1 Terra", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "none", effortLabel: "None", isDefaultEffort: false, score: 32.5, avgCost: 0.39, outputTokens: 7070, avgSteps: 54.4 },
      { id: "muse-spark-high", model: "muse-spark", label: "Muse Spark 1.3", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "high", effortLabel: "High", isDefaultEffort: true, score: 32.1, avgCost: 1.97, outputTokens: 36562, avgSteps: 84.6 },
      { id: "sonnet55-low", model: "sonnet55", label: "Sonnet 5.5", familyKey: "sonnet", familyName: "Sonnet", role: "secondary", tag: null, defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 31.8, avgCost: 0.44, outputTokens: 13798, avgSteps: 20.8 },
      { id: "grok47-low", model: "grok47", label: "Grok 4.7", familyKey: "grok", familyName: "Grok", role: "primary", tag: "Latest", defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 31.5, avgCost: 2.73, outputTokens: 14493, avgSteps: 42.1 },
      { id: "muse-spark-medium", model: "muse-spark", label: "Muse Spark 1.3", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: false, score: 31.3, avgCost: 1.75, outputTokens: 32034, avgSteps: 77.2 },
      { id: "gpt-6-luna-xhigh", model: "gpt-6-luna", label: "GPT-6 Luna", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "xhigh", effortLabel: "Extra High", isDefaultEffort: false, score: 31, avgCost: 0.11, outputTokens: 40859, avgSteps: 61.9 },
      { id: "gemini-helium-low", model: "gemini-helium", label: "Gemini Helium", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 29, avgCost: 0.21, outputTokens: 7941, avgSteps: 15.2 },
      { id: "gpt-6-luna-high", model: "gpt-6-luna", label: "GPT-6 Luna", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "high", effortLabel: "High", isDefaultEffort: false, score: 28.9, avgCost: 0.1, outputTokens: 33026, avgSteps: 55.6 },
      { id: "sol-medium", model: "sol", label: "GPT-5.6 Sol", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: true, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 28.7, avgCost: 1.97, outputTokens: 10554, avgSteps: 34.1 },
      { id: "haiku55-low", model: "haiku55", label: "Haiku 5.5", familyKey: "haiku", familyName: "Haiku", role: "primary", tag: "Latest", defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 27.8, avgCost: 0.08, outputTokens: 23673, avgSteps: 26.9 },
      { id: "muse-spark-low", model: "muse-spark", label: "Muse Spark 1.3", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 27.5, avgCost: 1.13, outputTokens: 20673, avgSteps: 57.8 },
      { id: "gpt-6-luna-medium", model: "gpt-6-luna", label: "GPT-6 Luna", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "medium", effortLabel: "Medium", isDefaultEffort: true, score: 25.5, avgCost: 0.07, outputTokens: 20108, avgSteps: 45.6 },
      { id: "gemini-helium-minimal", model: "gemini-helium", label: "Gemini Helium", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "minimal", effortLabel: "Minimal", isDefaultEffort: false, score: 25.4, avgCost: 0.17, outputTokens: 6210, avgSteps: 12.7 },
      { id: "gemini-4-hydrogen-low", model: "gemini-4-hydrogen", label: "Gemini Hydrogen", familyKey: "gemini", familyName: "Gemini", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 23.9, avgCost: 0.28, outputTokens: 10497, avgSteps: 21.5 },
      { id: "sol-low", model: "sol", label: "GPT-5.6 Sol", familyKey: "gpt", familyName: "GPT", role: "secondary", tag: null, defaultVisible: true, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 23, avgCost: 0.98, outputTokens: 5206, avgSteps: 22.1 },
      { id: "muse-spark-minimal", model: "muse-spark", label: "Muse Spark 1.3", familyKey: "muse", familyName: "Muse", role: "primary", tag: "Latest", defaultVisible: true, effort: "minimal", effortLabel: "Minimal", isDefaultEffort: false, score: 21.3, avgCost: 0.69, outputTokens: 12789, avgSteps: 41.9 },
      { id: "gpt-6-luna-low", model: "gpt-6-luna", label: "GPT-6 Luna", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "low", effortLabel: "Low", isDefaultEffort: false, score: 15.6, avgCost: 0.02, outputTokens: 4638, avgSteps: 21.7 },
      { id: "gpt-6-luna-none", model: "gpt-6-luna", label: "GPT-6 Luna", familyKey: "gpt", familyName: "GPT", role: "primary", tag: "Latest", defaultVisible: false, effort: "none", effortLabel: "None", isDefaultEffort: false, score: 12.1, avgCost: 0.1, outputTokens: 8001, avgSteps: 96 }
    ],
    changelog: [
      { date: "2026-11-18", displayDate: "Nov 18, 2026", category: "Tasks", title: "CursorBench 4.1", items: ["Modified instruction following problems.", "Increased agent time limit."] },
      { date: "2026-10-07", displayDate: "Oct 7, 2026", category: "Reporting", title: null, items: ["Updated Sonnet 5.5 results to account for adjusted pricing."] },
      { date: "2026-09-10", displayDate: "Sep 10, 2026", category: "Tasks", title: "CursorBench 4.0", items: ["Introduced new long-horizon problems focused on edit, refactor, investigation, intent understanding, managing jobs, and design adherence."] },
      { date: "2026-08-11", displayDate: "Aug 11, 2026", category: "Reporting", title: null, items: ["Updated Sonnet 5 results to account for adjusted pricing."] },
      { date: "2026-07-30", displayDate: "Jul 30, 2026", category: "Reporting", title: null, items: ["Updated GPT-5.6 Terra and Luna results to account for adjusted pricing."] },
      { date: "2026-07-09", displayDate: "Jul 9, 2026", category: "Reporting", title: null, items: ["Updated GPT-5.6 Sol, Terra, and Luna results to account for cache write costs."] },
      { date: "2026-07-08", displayDate: "Jul 8, 2026", category: "Tasks", title: "CursorBench 3.2", items: ["Introduced instruction following and advanced tool use problems."] },
      { date: "2026-05-19", displayDate: "May 19, 2026", category: "Tasks", title: "CursorBench 3.1", items: ["Introduced problems focused on codebase understanding, bugfinding, planning, and code review.", "Improved grading criteria for some edit tasks."] },
      { date: "2026-03-11", displayDate: "Mar 11, 2026", category: "Tasks", title: "CursorBench 3.0", items: ["Initial set of tasks focused on edit, refactor, and bugfix problems."] }
    ]
  };

  const EFFORT_ASC = ["none", "minimal", "low", "medium", "high", "xhigh", "max"];
  const SERIES_TOKENS = ["--chart-1", "--chart-2", "--chart-3", "--chart-4"];
  const MODEL_COLOR_FALLBACK = {
    fable52: [217, 119, 6],
    grok47: [100, 116, 139],
    "gpt-6.2-sol": [239, 68, 68],
    "gpt-6.1-terra": [245, 158, 11],
    sonnet56: [16, 185, 129],
    "gemini-4-argon": [99, 102, 241],
    "muse-spark": [59, 130, 246]
  };
  const FAMILY_COLORS = {
    fable: "rgb(217, 119, 6)",
    opus: "rgb(14, 165, 233)",
    grok: "rgb(100, 116, 139)",
    gpt: "rgb(234, 88, 12)",
    sonnet: "rgb(16, 185, 129)",
    haiku: "rgb(236, 72, 153)",
    gemini: "rgb(139, 92, 246)",
    muse: "rgb(8, 145, 178)",
    ergo: "rgb(180, 83, 9)"
  };

  const COMPARE_PRESETS = {
    flagship: ["gpt-6.3-astra-max", "gemini-4-neon-xhigh", "opus56-max", "fable52-max"],
    sweetspot: ["gpt-6.3-astra-high", "opus56-high", "gemini-helium-xhigh", "gpt-6.2-sol-max"],
    budget: ["muse-ember-max", "haiku55-max", "gpt-6.1-terra-max", "gpt-6-luna-max"],
    pareto: ["muse-ember-max", "gpt-6.2-sol-max", "opus56-high", "gpt-6.3-astra-max"]
  };

  let DATA = FALLBACK_DATA;
  let MODEL_BY_KEY = {};
  let RUN_BY_ID = {};
  let BEST_RUN_BY_MODEL = {};
  let MODEL_STATS = [];
  let PARETO = { avgCost: new Set(), outputTokens: new Set(), avgSteps: new Set() };

  const state = {
    activeTab: "panel-frontier",
    xMetric: "avgCost",
    scale: "log",
    scope: "all",
    showPareto: true,
    showCurves: true,
    showLabels: true,
    hideOutlier: false,
    enabledFamilies: new Set(),
    hiddenModels: new Set(),
    hoveredRunId: null,
    hoveredModelKey: null,
    budgetMax: Infinity,
    hmMetric: "score",
    hmSort: "peak",
    pinnedIds: ["gpt-6.3-astra-max", "gemini-4-neon-xhigh", "opus56-high", "gpt-6.2-sol-max"],
    tableFilters: { pareto: false, def: false, best: false }
  };

  const fmtCost = v => `$${Number(v).toFixed(2)}`;
  const fmtTok = v => v >= 1000 ? `${(v / 1000).toFixed(1)}k` : `${Math.round(v)}`;
  const fmtTokFull = v => Number(v).toLocaleString("en-US");
  const fmtSteps = v => Number(v).toFixed(1);
  const fmtValue = v => v >= 100 ? v.toFixed(0) : v.toFixed(1);
  const fmtMetric = (key, v) => {
    if (key === "score") return `${Number(v).toFixed(1)}%`;
    if (key === "avgCost") return fmtCost(v);
    if (key === "outputTokens") return fmtTok(v);
    if (key === "avgSteps") return fmtSteps(v);
    if (key === "value") return fmtValue(v);
    return String(v);
  };

  function getModelColor(modelKey, alpha = 1) {
    const m = MODEL_BY_KEY[modelKey];
    const rgb = (m && m.colorRgb) || MODEL_COLOR_FALLBACK[modelKey] || [14, 165, 233];
    return alpha === 1 ? `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})` : `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha})`;
  }

  function computeParetoIds(runs, metricKey) {
    const sorted = [...runs].sort((a, b) => a[metricKey] - b[metricKey] || b.score - a.score);
    let maxScore = -Infinity;
    const out = [];
    for (const r of sorted) {
      if (r.score > maxScore) {
        out.push(r.id);
        maxScore = r.score;
      }
    }
    return out;
  }

  function ingestData(raw, resetFamilies = false) {
    DATA = raw;
    MODEL_BY_KEY = Object.fromEntries(DATA.models.map(m => [m.key, m]));
    BEST_RUN_BY_MODEL = {};
    DATA.runs.sort((a, b) => b.score - a.score || a.avgCost - b.avgCost);
    DATA.runs.forEach((r, idx) => {
      r.rank = idx + 1;
      r.value = r.avgCost > 0 ? r.score / r.avgCost : 0;
      r.displayName = r.effort ? `${r.label} ${r.effortLabel}` : r.label;
      if (!BEST_RUN_BY_MODEL[r.model] || r.score > BEST_RUN_BY_MODEL[r.model].score) {
        BEST_RUN_BY_MODEL[r.model] = r;
      }
    });
    RUN_BY_ID = Object.fromEntries(DATA.runs.map(r => [r.id, r]));
    PARETO = {
      avgCost: new Set(computeParetoIds(DATA.runs, "avgCost")),
      outputTokens: new Set(computeParetoIds(DATA.runs, "outputTokens")),
      avgSteps: new Set(computeParetoIds(DATA.runs, "avgSteps"))
    };
    MODEL_STATS = DATA.models.map(m => {
      const mRuns = DATA.runs.filter(r => r.model === m.key);
      const byEffort = Object.fromEntries(mRuns.map(r => [r.effort || "standard", r]));
      const rankedEfforts = mRuns.filter(r => r.effort && r.effort !== "none").sort((a, b) => EFFORT_ASC.indexOf(a.effort) - EFFORT_ASC.indexOf(b.effort));
      const lowRun = rankedEfforts[0] || mRuns[0];
      const highRun = rankedEfforts[rankedEfforts.length - 1] || mRuns[0];
      const defaultRun = mRuns.find(r => r.isDefaultEffort) || mRuns[0];
      const peakScore = Math.max(...mRuns.map(r => r.score));
      const gain = mRuns.length > 1 ? +(highRun.score - lowRun.score).toFixed(1) : null;
      const costMult = mRuns.length > 1 && lowRun.avgCost > 0 ? highRun.avgCost / lowRun.avgCost : null;
      const costDiff = mRuns.length > 1 ? highRun.avgCost - lowRun.avgCost : null;
      const gainPerDollar = gain !== null && costDiff !== null && costDiff > 0 ? gain / costDiff : null;
      return { model: m, mRuns, byEffort, lowRun, highRun, defaultRun, peakScore, gain, costMult, costDiff, gainPerDollar };
    });

    if (resetFamilies || state.enabledFamilies.size === 0) {
      state.enabledFamilies = new Set(DATA.families.map(f => f.key));
    } else {
      const valid = new Set(DATA.families.map(f => f.key));
      state.enabledFamilies = new Set([...state.enabledFamilies].filter(k => valid.has(k)));
      if (state.enabledFamilies.size === 0) state.enabledFamilies = valid;
    }

    state.pinnedIds = state.pinnedIds.filter(id => Boolean(RUN_BY_ID[id]));
    if (state.pinnedIds.length < 2) {
      state.pinnedIds = DATA.runs.slice(0, 4).map(r => r.id);
    }
  }

  // Toast
  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById("toastBanner");
    el.textContent = msg;
    el.classList.add("show");
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.remove("show"), 2200);
  }

  // Theme switcher synced to arena_color_scheme
  function applyTheme(mode) {
    const meta = document.querySelector('meta[name="color-scheme"]');
    if (meta) meta.content = mode === "light" || mode === "dark" ? mode : "light dark";
    try {
      if (mode === "system") localStorage.removeItem("arena_color_scheme");
      else localStorage.setItem("arena_color_scheme", mode);
    } catch (_) {}
    document.querySelectorAll(".theme-btn").forEach(btn => {
      btn.setAttribute("aria-pressed", btn.dataset.theme === mode ? "true" : "false");
    });
    requestAnimationFrame(drawFrontierChart);
  }

  function initTheme() {
    let saved = "system";
    try {
      const v = localStorage.getItem("arena_color_scheme");
      if (v === "light" || v === "dark") saved = v;
    } catch (_) {}
    document.querySelectorAll(".theme-btn").forEach(btn => {
      btn.setAttribute("aria-pressed", btn.dataset.theme === saved ? "true" : "false");
      btn.addEventListener("click", () => applyTheme(btn.dataset.theme));
    });
    if (window.matchMedia) {
      window.matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
        requestAnimationFrame(drawFrontierChart);
      });
    }
  }

  function updatePinnedBadge() {
    document.getElementById("pinnedCountBadge").textContent = String(state.pinnedIds.length);
  }

  function togglePinRun(id) {
    const run = RUN_BY_ID[id];
    if (!run) return;
    const idx = state.pinnedIds.indexOf(id);
    if (idx !== -1) {
      if (state.pinnedIds.length <= 2) {
        showToast("对比栏至少保留 2 组配置");
        return;
      }
      state.pinnedIds.splice(idx, 1);
      showToast(`已从对比移除: ${run.displayName}`);
    } else {
      if (state.pinnedIds.length >= 4) {
        const removed = RUN_BY_ID[state.pinnedIds.shift()];
        showToast(`已替换 ${removed ? removed.displayName : ""} → ${run.displayName}`);
      } else {
        showToast(`已加入对比: ${run.displayName}`);
      }
      state.pinnedIds.push(id);
    }
    updatePinnedBadge();
    renderCompareTab();
    syncTablePinButtons();
    renderBudgetAdvisor();
    drawFrontierChart();
  }

  // Export
  function triggerDownload(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function exportCsv(rows, filename) {
    const header = ["Rank", "Model", "Family", "Effort", "Default", "Latest", "ParetoCost", "ScorePct", "AvgCostUSD", "OutputTokens", "AvgSteps", "ScorePerUSD"];
    const lines = [header.join(",")];
    for (const r of rows) {
      lines.push([
        r.rank, `"${r.label}"`, `"${r.familyName}"`, `"${r.effortLabel}"`,
        r.isDefaultEffort ? "true" : "false", r.tag === "Latest" ? "true" : "false",
        PARETO.avgCost.has(r.id) ? "true" : "false", r.score, r.avgCost, r.outputTokens, r.avgSteps, r.value.toFixed(2)
      ].join(","));
    }
    triggerDownload(filename, "\uFEFF" + lines.join("\n"), "text/csv;charset=utf-8");
    showToast(`已导出 ${rows.length} 条记录至 ${filename}`);
  }

  // Dynamic KPIs & Header Meta
  function renderHeaderAndKpis() {
    const bench = DATA.meta.benchmark || "CursorBench";
    document.getElementById("metaBenchmark").textContent = bench;
    document.title = `${bench} 评测数据深度看板`;
    const titleEl = document.querySelector(".page-title");
    if (titleEl) titleEl.textContent = `${bench} 评测数据深度看板`;
    document.getElementById("metaSourceLine").textContent =
      `来源: cursor.com/cn/evals · 更新: ${DATA.meta.latestUpdate || "未知"}`;

    const top1 = DATA.runs[0];
    const top2 = DATA.runs[1];
    const costs = DATA.runs.map(r => r.avgCost);
    const minCost = Math.min(...costs);
    const maxCost = Math.max(...costs);
    const ratio = minCost > 0 ? Math.round(maxCost / minCost) : 0;
    const ultraLow = [...DATA.runs].filter(r => r.avgCost <= 0.1).sort((a, b) => b.score - a.score)[0] || top1;
    const under2 = [...DATA.runs].filter(r => r.avgCost <= 2.0).sort((a, b) => b.score - a.score)[0] || top1;
    const sweetspot = RUN_BY_ID["opus56-high"] || [...DATA.runs].filter(r => PARETO.avgCost.has(r.id) && r.avgCost >= 2 && r.avgCost <= 5).sort((a, b) => b.score - a.score)[0] || top1;

    document.getElementById("kpiGrid").innerHTML = `
      <div class="kpi-card">
        <div class="kpi-label">综合冠军（最高得分）</div>
        <div class="kpi-main">
          <span class="kpi-val">${top1.score.toFixed(1)}%</span>
          <span class="kpi-side">${fmtCost(top1.avgCost)}</span>
        </div>
        <div class="kpi-title">${top1.displayName}</div>
        <div class="kpi-sub">${top2 ? `领先第 2 名 +${(top1.score - top2.score).toFixed(1)} pt · ` : ""}${fmtTok(top1.outputTokens)} tok</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">成本帕累托前沿</div>
        <div class="kpi-main">
          <span class="kpi-val">${PARETO.avgCost.size}</span>
          <span class="kpi-side kpi-side-muted">个非支配配置</span>
        </div>
        <div class="kpi-title">甜点: ${sweetspot.displayName} (${sweetspot.score.toFixed(1)}%)</div>
        <div class="kpi-sub">仅 ${fmtCost(sweetspot.avgCost)} · ${sweetspot.avgSteps.toFixed(1)} 步</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">超低价与中档甜点</div>
        <div class="kpi-main">
          <span class="kpi-val">${ultraLow.score.toFixed(1)}%</span>
          <span class="kpi-side">${fmtCost(ultraLow.avgCost)}</span>
        </div>
        <div class="kpi-title">${ultraLow.displayName}</div>
        <div class="kpi-sub">$2 内最强: ${under2.displayName} ${under2.score.toFixed(1)}%</div>
      </div>
      <div class="kpi-card">
        <div class="kpi-label">数据覆盖规模</div>
        <div class="kpi-main">
          <span class="kpi-val">${DATA.runs.length}</span>
          <span class="kpi-side kpi-side-muted">组推理档位</span>
        </div>
        <div class="kpi-title">${DATA.models.length} 个模型 · ${DATA.families.length} 大模型家族</div>
        <div class="kpi-sub">成本跨度 ${fmtCost(minCost)} – ${fmtCost(maxCost)} (${ratio.toLocaleString("en-US")}×)</div>
      </div>
    `;
  }

  // Accessible Tabs
  const tabs = [...document.querySelectorAll('#mainTablist [role="tab"]')];
  const panels = [...document.querySelectorAll('[role="tabpanel"]')];

  function activateTab(tab, focusTab = false) {
    const targetPanelId = tab.dataset.panel;
    state.activeTab = targetPanelId;
    for (const t of tabs) {
      const selected = t === tab;
      t.setAttribute("aria-selected", selected ? "true" : "false");
      t.tabIndex = selected ? 0 : -1;
    }
    for (const p of panels) {
      if (p.id === targetPanelId) {
        p.hidden = false;
        p.tabIndex = 0;
      } else {
        p.hidden = "until-found";
        p.removeAttribute("tabindex");
      }
    }
    tab.scrollIntoView({ block: "nearest", inline: "nearest" });
    if (focusTab) tab.focus();
    if (targetPanelId === "panel-frontier") requestAnimationFrame(drawFrontierChart);
  }

  for (const tab of tabs) {
    tab.addEventListener("click", () => activateTab(tab, false));
    tab.addEventListener("keydown", e => {
      const idx = tabs.indexOf(tab);
      let next = null;
      if (e.key === "ArrowRight") next = tabs[(idx + 1) % tabs.length];
      else if (e.key === "ArrowLeft") next = tabs[(idx - 1 + tabs.length) % tabs.length];
      else if (e.key === "Home") next = tabs[0];
      else if (e.key === "End") next = tabs[tabs.length - 1];
      if (next) {
        e.preventDefault();
        activateTab(next, true);
      }
    });
  }
  for (const p of panels) {
    p.addEventListener("beforematch", () => {
      const matchingTab = tabs.find(t => t.dataset.panel === p.id);
      if (matchingTab) activateTab(matchingTab, false);
    });
  }

  // Family Filter Pills
  function buildFamilyFilters() {
    const bar = document.getElementById("familyFilterBar");
    bar.innerHTML = `<span class="meta-note" style="margin-right:2px;">家族:</span>`;
    for (const fam of DATA.families) {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "chip-toggle fam-chip";
      btn.dataset.family = fam.key;
      btn.setAttribute("aria-pressed", state.enabledFamilies.has(fam.key) ? "true" : "false");
      btn.innerHTML = `<span class="dot" style="background:${FAMILY_COLORS[fam.key] || "var(--primary)"}" aria-hidden="true"></span><span>${fam.name}</span>`;
      btn.addEventListener("click", () => {
        if (state.enabledFamilies.has(fam.key)) {
          if (state.enabledFamilies.size === 1) state.enabledFamilies = new Set(DATA.families.map(f => f.key));
          else state.enabledFamilies.delete(fam.key);
        } else {
          state.enabledFamilies.add(fam.key);
        }
        syncFamilyButtons();
        drawFrontierChart();
        renderLegend();
      });
      bar.appendChild(btn);
    }
    const btnAll = document.createElement("button");
    btnAll.type = "button";
    btnAll.className = "seg-btn";
    btnAll.style.color = "var(--primary)";
    btnAll.textContent = "全选";
    btnAll.addEventListener("click", () => {
      state.enabledFamilies = new Set(DATA.families.map(f => f.key));
      state.hiddenModels.clear();
      syncFamilyButtons();
      drawFrontierChart();
      renderLegend();
    });
    bar.appendChild(btnAll);
  }

  function syncFamilyButtons() {
    document.querySelectorAll(".fam-chip").forEach(btn => {
      btn.setAttribute("aria-pressed", state.enabledFamilies.has(btn.dataset.family) ? "true" : "false");
    });
  }

  function getFilteredRunsForChart() {
    const paretoSet = PARETO[state.xMetric];
    return DATA.runs.filter(r => {
      if (!state.enabledFamilies.has(r.familyKey)) return false;
      if (state.hiddenModels.has(r.model)) return false;
      if (state.scope === "latest" && r.tag !== "Latest") return false;
      if (state.scope === "pareto" && !paretoSet.has(r.id)) return false;
      if (state.hideOutlier && state.xMetric === "avgCost" && r.avgCost > 20) return false;
      return true;
    });
  }

  // Budget Advisor
  const budgetSlider = document.getElementById("budgetSlider");
  const budgetReadout = document.getElementById("budgetReadout");

  function sliderToBudget(val) {
    const n = Number(val);
    if (n >= 100) return Infinity;
    const minLog = Math.log10(0.05);
    const maxLog = Math.log10(50);
    const raw = Math.pow(10, minLog + (n / 99) * (maxLog - minLog));
    if (raw < 0.2) return Math.round(raw * 100) / 100;
    if (raw < 2) return Math.round(raw * 20) / 20;
    if (raw < 10) return Math.round(raw * 10) / 10;
    return Math.round(raw);
  }

  function budgetToSlider(b) {
    if (!Number.isFinite(b)) return 100;
    const clamped = Math.max(0.05, Math.min(50, b));
    return Math.round(((Math.log10(clamped) - Math.log10(0.05)) / (Math.log10(50) - Math.log10(0.05))) * 99);
  }

  function formatBudgetLabel(b) {
    if (!Number.isFinite(b)) return "不限";
    return `$${b < 1 ? b.toFixed(2) : b < 10 ? b.toFixed(b % 1 === 0 ? 0 : 1) : Math.round(b)}`;
  }

  function setBudget(b) {
    state.budgetMax = b;
    budgetSlider.value = String(budgetToSlider(b));
    budgetReadout.textContent = formatBudgetLabel(b);
    document.querySelectorAll(".budget-preset").forEach(btn => {
      const pv = btn.dataset.budget === "inf" ? Infinity : Number(btn.dataset.budget);
      btn.setAttribute("aria-pressed", pv === b ? "true" : "false");
    });
    renderBudgetAdvisor();
    drawFrontierChart();
  }

  function renderBudgetAdvisor() {
    const grid = document.getElementById("budgetTopGrid");
    const title = document.getElementById("budgetAdvisorTitle");
    const sub = document.getElementById("budgetAdvisorSub");
    const b = state.budgetMax;
    const eligible = state.xMetric === "avgCost" && Number.isFinite(b) ? DATA.runs.filter(r => r.avgCost <= b) : DATA.runs;
    const top3 = [...eligible].sort((a, b) => b.score - a.score || a.avgCost - b.avgCost).slice(0, 3);

    if (state.xMetric === "avgCost" && Number.isFinite(b)) {
      title.textContent = `单任务预算 ≤ ${budgetReadout.textContent} 内最佳 Top 3`;
      sub.textContent = `符合条件: ${eligible.length} / ${DATA.runs.length} 组配置`;
    } else {
      title.textContent = "全场最高得分 Top 3（点击可加入对比）";
      sub.textContent = "拖动上方预算滑块可筛选指定成本上限内的最优模型";
    }

    if (top3.length === 0) {
      grid.innerHTML = `<div class="card meta-note" style="grid-column:1/-1;">该预算内暂无评测配置。</div>`;
      return;
    }

    grid.innerHTML = top3.map((r, i) => {
      const pinned = state.pinnedIds.includes(r.id);
      const isPareto = PARETO.avgCost.has(r.id);
      return `
        <button type="button" data-pin="${r.id}" class="advisor-card ${pinned ? "is-pinned" : ""}">
          <div class="row-between" style="gap:6px;">
            <div class="row-wrap" style="gap:6px; min-width:0; flex-wrap:nowrap;">
              <span class="rank-pill">#${i + 1}</span>
              <span class="dot" style="background:${getModelColor(r.model)}"></span>
              <span class="fw-600 truncate" style="font-size:12px;">${r.displayName}</span>
            </div>
            <span class="${pinned ? "text-primary fw-600" : "text-muted"}" style="font-size:12px; white-space:nowrap;">${pinned ? "✓ 对比中" : "+ 对比"}</span>
          </div>
          <div class="row-between mono tabular">
            <span style="font-size:19px; font-weight:700;">${r.score.toFixed(1)}%</span>
            <span class="text-emerald fw-600" style="font-size:12px;">${fmtCost(r.avgCost)} / 任务</span>
          </div>
          <div class="row-between text-muted tabular" style="font-size:12px;">
            <span>${fmtTok(r.outputTokens)} tok · ${r.avgSteps.toFixed(1)} 步</span>
            <span>${isPareto ? '<span class="text-primary fw-600">◆ 帕累托</span>' : `${fmtValue(r.value)} 分/$`}</span>
          </div>
        </button>
      `;
    }).join("");

    grid.querySelectorAll("[data-pin]").forEach(btn => {
      btn.addEventListener("click", () => togglePinRun(btn.dataset.pin));
    });
  }

  // Canvas Chart
  const canvas = document.getElementById("frontierCanvas");
  const chartContainer = document.getElementById("chartContainer");
  const tooltipEl = document.getElementById("chartTooltip");
  let plottedPoints = [];

  function readThemeColors() {
    const cs = getComputedStyle(document.documentElement);
    const get = (v, fb) => (cs.getPropertyValue(v) || "").trim() || fb;
    return {
      fg: get("--text", "#0f172a"),
      muted: get("--muted", "#475569"),
      border: get("--border", "rgba(148,163,184,0.28)"),
      panel: get("--panel", "#ffffff"),
      primary: get("--primary", "#2d4ce6"),
      emerald: get("--emerald", "#047857")
    };
  }

  function computeTicksLog(minVal, maxVal, isCost) {
    if (isCost) {
      return [0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 20, 50].filter(v => v >= minVal * 0.9 && v <= maxVal * 1.1);
    }
    const out = [];
    for (const exp of [1, 2, 3, 4, 5, 6]) {
      for (const mult of [1, 2, 5]) {
        const v = mult * Math.pow(10, exp);
        if (v >= minVal * 0.9 && v <= maxVal * 1.1) out.push(v);
      }
    }
    return out;
  }

  function computeTicksLinear(minVal, maxVal, count = 6) {
    const span = maxVal - minVal || 1;
    const rawStep = span / count;
    const mag = Math.pow(10, Math.floor(Math.log10(rawStep)));
    const norm = rawStep / mag;
    let step = mag;
    if (norm > 5) step = 10 * mag;
    else if (norm > 2) step = 5 * mag;
    else if (norm > 1) step = 2 * mag;
    const ticks = [];
    const start = Math.ceil(minVal / step) * step;
    for (let v = start; v <= maxVal + step * 0.001; v += step) {
      ticks.push(Math.round(v * 1000) / 1000);
    }
    return ticks;
  }

  function drawFrontierChart() {
    const rect = chartContainer.getBoundingClientRect();
    if (rect.width < 10 || rect.height < 10) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(rect.width * dpr);
    canvas.height = Math.round(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const W = rect.width;
    const H = rect.height;
    const colors = readThemeColors();
    ctx.clearRect(0, 0, W, H);

    const isCompact = W < 520;
    const pad = { top: 20, right: isCompact ? 18 : 28, bottom: 46, left: isCompact ? 46 : 54 };
    const plotW = W - pad.left - pad.right;
    const plotH = H - pad.top - pad.bottom;

    const runs = getFilteredRunsForChart();
    const xKey = state.xMetric;
    const isLog = state.scale === "log";
    const paretoSet = PARETO[xKey];

    if (runs.length === 0) {
      ctx.fillStyle = colors.muted;
      ctx.font = "13px system-ui, -apple-system, sans-serif";
      ctx.textAlign = "center";
      ctx.fillText("当前筛选条件下无匹配数据，请重置筛选。", W / 2, H / 2);
      plottedPoints = [];
      return;
    }

    const xs = runs.map(r => r[xKey]);
    const ys = runs.map(r => r.score);
    let xMin = Math.min(...xs);
    let xMax = Math.max(...xs);
    if (isLog) {
      xMin = Math.max(0.01, xMin * 0.8);
      xMax = xMax * 1.18;
    } else {
      xMin = Math.min(0, xMin);
      xMax = xMax * 1.07;
    }
    const yMin = Math.max(0, Math.floor((Math.min(...ys) - 3) / 5) * 5);
    const yMax = Math.min(75, Math.ceil((Math.max(...ys) + 2) / 5) * 5);

    const mapX = val => isLog
      ? pad.left + ((Math.log10(val) - Math.log10(xMin)) / (Math.log10(xMax) - Math.log10(xMin))) * plotW
      : pad.left + ((val - xMin) / (xMax - xMin || 1)) * plotW;
    const mapY = val => pad.top + ((yMax - val) / (yMax - yMin || 1)) * plotH;

    // Grid
    ctx.save();
    ctx.strokeStyle = colors.border;
    ctx.lineWidth = 1;
    ctx.font = "12px ui-monospace, SFMono-Regular, Menlo, monospace";

    ctx.textAlign = "right";
    ctx.textBaseline = "middle";
    for (const yt of computeTicksLinear(yMin, yMax, 6)) {
      const y = mapY(yt);
      ctx.beginPath();
      ctx.globalAlpha = 0.6;
      ctx.moveTo(pad.left, y);
      ctx.lineTo(W - pad.right, y);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.muted;
      ctx.fillText(`${yt}%`, pad.left - 8, y);
    }

    const xTicks = isLog ? computeTicksLog(xMin, xMax, xKey === "avgCost") : computeTicksLinear(xMin, xMax, isCompact ? 4 : 6);
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    let lastTickX = -Infinity;
    for (const xt of xTicks) {
      const x = mapX(xt);
      if (x < pad.left - 2 || x > W - pad.right + 2 || x - lastTickX < 44) continue;
      lastTickX = x;
      ctx.beginPath();
      ctx.globalAlpha = 0.55;
      ctx.moveTo(x, pad.top);
      ctx.lineTo(x, H - pad.bottom);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = colors.muted;
      ctx.fillText(xKey === "avgCost" ? `$${xt}` : xKey === "outputTokens" ? fmtTok(xt) : `${xt}`, x, H - pad.bottom + 8);
    }
    ctx.restore();

    // Axis Title
    ctx.save();
    ctx.fillStyle = colors.muted;
    ctx.font = "12px system-ui, -apple-system, sans-serif";
    ctx.textAlign = "center";
    const xTitle = xKey === "avgCost"
      ? `平均单任务成本 (${isLog ? "对数刻度 Log" : "线性刻度 Linear"}, USD — 越左越便宜)`
      : xKey === "outputTokens"
        ? `平均输出 Tokens (${isLog ? "对数刻度 Log" : "线性刻度 Linear"} — 越左越精简)`
        : `平均交互步数 Steps (${isLog ? "对数刻度 Log" : "线性刻度 Linear"} — 越左越高效)`;
    ctx.fillText(xTitle, pad.left + plotW / 2, H - 14);
    ctx.restore();

    // Budget shade
    if (xKey === "avgCost" && Number.isFinite(state.budgetMax)) {
      const bx = Math.max(pad.left, Math.min(W - pad.right, mapX(state.budgetMax)));
      ctx.save();
      ctx.fillStyle = colors.emerald;
      ctx.globalAlpha = 0.08;
      ctx.fillRect(pad.left, pad.top, bx - pad.left, plotH);
      ctx.globalAlpha = 0.9;
      ctx.strokeStyle = colors.emerald;
      ctx.lineWidth = 1.5;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.moveTo(bx, pad.top);
      ctx.lineTo(bx, H - pad.bottom);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = colors.emerald;
      ctx.font = "600 12px ui-monospace, SFMono-Regular, monospace";
      ctx.textAlign = bx > W - pad.right - 90 ? "right" : "left";
      ctx.textBaseline = "top";
      ctx.fillText(`预算 ${budgetReadout.textContent}`, bx > W - pad.right - 90 ? bx - 6 : bx + 6, pad.top + 4);
      ctx.restore();
    }

    const activeHoverModel = state.hoveredModelKey || (state.hoveredRunId && RUN_BY_ID[state.hoveredRunId]?.model) || null;

    // Effort curves
    if (state.showCurves) {
      const byModel = new Map();
      for (const r of runs) {
        if (!byModel.has(r.model)) byModel.set(r.model, []);
        byModel.get(r.model).push(r);
      }
      for (const [mKey, list] of byModel.entries()) {
        if (list.length < 2) continue;
        list.sort((a, b) => EFFORT_ASC.indexOf(a.effort) - EFFORT_ASC.indexOf(b.effort));
        const isHl = !activeHoverModel || activeHoverModel === mKey;
        ctx.save();
        ctx.strokeStyle = getModelColor(mKey, isHl ? 0.85 : 0.14);
        ctx.lineWidth = activeHoverModel === mKey ? 2.6 : 1.5;
        ctx.beginPath();
        list.forEach((r, i) => {
          const x = mapX(r[xKey]);
          const y = mapY(r.score);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    // Pareto line
    if (state.showPareto) {
      const pRuns = runs.filter(r => paretoSet.has(r.id)).sort((a, b) => a[xKey] - b[xKey]);
      if (pRuns.length >= 2) {
        ctx.save();
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = 2;
        ctx.globalAlpha = activeHoverModel ? 0.35 : 0.82;
        ctx.setLineDash([6, 4]);
        ctx.beginPath();
        pRuns.forEach((r, i) => {
          const x = mapX(r[xKey]);
          const y = mapY(r.score);
          if (i === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
        ctx.restore();
      }
    }

    // Hover crosshair
    if (state.hoveredRunId) {
      const hr = runs.find(r => r.id === state.hoveredRunId);
      if (hr) {
        const hx = mapX(hr[xKey]);
        const hy = mapY(hr.score);
        ctx.save();
        ctx.strokeStyle = colors.muted;
        ctx.lineWidth = 1;
        ctx.setLineDash([3, 3]);
        ctx.globalAlpha = 0.7;
        ctx.beginPath();
        ctx.moveTo(pad.left, hy);
        ctx.lineTo(hx, hy);
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx, H - pad.bottom);
        ctx.stroke();
        ctx.restore();
      }
    }

    // Points
    plottedPoints = [];
    for (const r of runs) {
      const x = mapX(r[xKey]);
      const y = mapY(r.score);
      const isPareto = paretoSet.has(r.id);
      const isPinned = state.pinnedIds.includes(r.id);
      const isHovered = state.hoveredRunId === r.id;
      const isHl = !activeHoverModel || activeHoverModel === r.model || isHovered;
      plottedPoints.push({ run: r, x, y });

      ctx.save();
      if (isPinned) {
        ctx.beginPath();
        ctx.arc(x, y, 10, 0, Math.PI * 2);
        ctx.strokeStyle = colors.primary;
        ctx.lineWidth = 1.8;
        ctx.globalAlpha = isHl ? 0.9 : 0.35;
        ctx.stroke();
      }
      ctx.fillStyle = getModelColor(r.model, isHl ? 1 : 0.16);
      ctx.strokeStyle = isHovered ? colors.fg : colors.panel;
      ctx.lineWidth = isHovered ? 2.2 : r.isDefaultEffort ? 2 : 1.2;

      if (isPareto) {
        const sz = isHovered ? 7.5 : 5.8;
        ctx.beginPath();
        ctx.moveTo(x, y - sz);
        ctx.lineTo(x + sz, y);
        ctx.lineTo(x, y + sz);
        ctx.lineTo(x - sz, y);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        const rad = isHovered ? 7 : r.isDefaultEffort ? 5.6 : 4.2;
        ctx.beginPath();
        ctx.arc(x, y, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (r.isDefaultEffort && isHl) {
          ctx.beginPath();
          ctx.arc(x, y, rad + 2.2, 0, Math.PI * 2);
          ctx.strokeStyle = colors.fg;
          ctx.lineWidth = 1;
          ctx.globalAlpha = 0.65;
          ctx.stroke();
        }
      }
      ctx.restore();
    }

    // Smart Labels
    if (state.showLabels) {
      const priorityIds = new Set([
        "gpt-6.3-astra-max", "gemini-4-neon-xhigh", "opus56-max", "opus56-high",
        "gpt-6.2-sol-max", "muse-ember-max", "sonnet56-max", "fable52-max",
        "grok47-xhigh", "haiku55-max", "gpt-6.3-astra-low", "gemini-helium-xhigh"
      ]);
      const candidates = [];
      for (const pt of plottedPoints) {
        const r = pt.run;
        const isH = activeHoverModel === r.model;
        const isP = state.pinnedIds.includes(r.id);
        if (activeHoverModel && !isH && !isP) continue;
        if (isH || isP || priorityIds.has(r.id)) {
          candidates.push({
            pt,
            text: isH ? r.effortLabel : (r.effort ? `${r.label} ${r.effortLabel === "Extra High" ? "xH" : r.effortLabel}` : r.label),
            priority: state.hoveredRunId === r.id ? 100 : isH ? 80 : isP ? 60 : r.rank === 1 ? 50 : 20
          });
        }
      }
      candidates.sort((a, b) => b.priority - a.priority);
      const placed = [];
      ctx.save();
      ctx.font = "600 12px system-ui, -apple-system, sans-serif";
      ctx.textBaseline = "middle";
      for (const item of candidates) {
        const { pt, text } = item;
        const tw = ctx.measureText(text).width + 6;
        const th = 16;
        const offsets = [
          { dx: 10, dy: -10, align: "left" },
          { dx: -10, dy: -10, align: "right" },
          { dx: 10, dy: 12, align: "left" },
          { dx: -10, dy: 12, align: "right" },
          { dx: 0, dy: -16, align: "center" }
        ];
        for (const off of offsets) {
          const lx = pt.x + off.dx;
          const ly = pt.y + off.dy;
          const left = off.align === "right" ? lx - tw : off.align === "center" ? lx - tw / 2 : lx;
          const right = left + tw;
          const top = ly - th / 2;
          const bottom = ly + th / 2;
          if (left < pad.left || right > W - pad.right || top < pad.top || bottom > H - pad.bottom) continue;
          if (placed.some(b => !(right < b.left - 2 || left > b.right + 2 || bottom < b.top - 2 || top > b.bottom + 2))) continue;
          placed.push({ left, right, top, bottom });
          ctx.textAlign = off.align;
          ctx.lineWidth = 3.5;
          ctx.strokeStyle = colors.panel;
          ctx.strokeText(text, lx, ly);
          ctx.fillStyle = colors.fg;
          ctx.fillText(text, lx, ly);
          break;
        }
      }
      ctx.restore();
    }
  }

  function updateTooltip(pt, mx, my) {
    if (!pt) {
      tooltipEl.classList.add("hidden");
      return;
    }
    const r = pt.run;
    const pinned = state.pinnedIds.includes(r.id);
    const badges = [];
    if (PARETO.avgCost.has(r.id)) badges.push(`<span class="tag tag-pareto">成本帕累托</span>`);
    if (PARETO.outputTokens.has(r.id)) badges.push(`<span class="tag">Token 帕累托</span>`);
    if (PARETO.avgSteps.has(r.id)) badges.push(`<span class="tag">步数帕累托</span>`);
    if (r.isDefaultEffort) badges.push(`<span class="tag tag-default">★ Default</span>`);

    tooltipEl.innerHTML = `
      <div class="row-between" style="flex-wrap:nowrap;">
        <div class="row-wrap" style="gap:6px; min-width:0; flex-wrap:nowrap;">
          <span class="dot" style="background:${getModelColor(r.model)}"></span>
          <span class="fw-600 truncate">${r.displayName}</span>
        </div>
        <span class="mono text-muted">#${r.rank}</span>
      </div>
      ${badges.length ? `<div class="row-wrap" style="gap:4px;">${badges.join("")}</div>` : ""}
      <div class="tt-grid">
        <span>得分</span><span class="fw-700">${r.score.toFixed(1)}%</span>
        <span>平均成本</span><span class="text-emerald">${fmtCost(r.avgCost)}</span>
        <span>输出 Tokens</span><span>${fmtTokFull(r.outputTokens)}</span>
        <span>平均步数</span><span>${r.avgSteps.toFixed(1)}</span>
        <span>性价比</span><span>${fmtValue(r.value)} 分/$</span>
      </div>
      <div class="text-muted" style="padding-top:4px; border-top:1px solid var(--border);">${pinned ? "点击从对比栏移出" : "点击加入对比栏"}</div>
    `;
    tooltipEl.classList.remove("hidden");

    const cw = chartContainer.clientWidth;
    const ch = chartContainer.clientHeight;
    const tw = 260;
    const th = tooltipEl.offsetHeight || 175;
    let left = mx + 16;
    if (left + tw > cw - 8) left = Math.max(8, mx - tw - 16);
    const top = Math.max(8, Math.min(ch - th - 8, my - th / 2));
    tooltipEl.style.left = `${left}px`;
    tooltipEl.style.top = `${top}px`;
  }

  function findClosestPoint(mx, my) {
    let best = null;
    let bestDist = 20;
    for (const pt of plottedPoints) {
      const d = Math.hypot(pt.x - mx, pt.y - my);
      if (d < bestDist) {
        bestDist = d;
        best = pt;
      }
    }
    return best;
  }

  function renderLegend() {
    const legend = document.getElementById("chartLegend");
    const visibleModels = DATA.models.filter(m => {
      if (!state.enabledFamilies.has(m.familyKey)) return false;
      if (state.scope === "latest" && m.tag !== "Latest") return false;
      return true;
    });
    legend.innerHTML = visibleModels.map(m => {
      const hidden = state.hiddenModels.has(m.key);
      return `<button type="button" data-model="${m.key}" aria-pressed="${!hidden}" class="legend-chip ${hidden ? "is-hidden" : ""}"><span class="dot" style="background:${getModelColor(m.key)}"></span><span>${m.label}</span></button>`;
    }).join("");

    legend.querySelectorAll("[data-model]").forEach(btn => {
      const key = btn.dataset.model;
      btn.addEventListener("click", () => {
        if (state.hiddenModels.has(key)) state.hiddenModels.delete(key);
        else state.hiddenModels.add(key);
        renderLegend();
        drawFrontierChart();
      });
      btn.addEventListener("pointerenter", () => {
        state.hoveredModelKey = key;
        drawFrontierChart();
      });
      btn.addEventListener("pointerleave", () => {
        state.hoveredModelKey = null;
        drawFrontierChart();
      });
    });
  }

  // Heatmap Matrix
  function renderHeatmap() {
    const metric = state.hmMetric;
    const sortKey = state.hmSort;
    const tbody = document.getElementById("hmBody");
    const allVals = DATA.runs.map(r => r[metric]).filter(v => Number.isFinite(v) && v > 0);
    const isLogMetric = metric === "avgCost" || metric === "outputTokens";
    const minVal = isLogMetric ? Math.log10(Math.min(...allVals)) : Math.min(...allVals);
    const maxVal = isLogMetric ? Math.log10(Math.max(...allVals)) : Math.max(...allVals);
    const norm = v => Math.max(0.06, Math.min(1, ((isLogMetric ? Math.log10(v) : v) - minVal) / (maxVal - minVal || 1)));
    const tintVar = metric === "score" || metric === "value" ? "--primary" : "--amber";

    const rows = [...MODEL_STATS].sort((a, b) => {
      if (sortKey === "gain") return (b.gain ?? -999) - (a.gain ?? -999);
      if (sortKey === "defaultScore") return b.defaultRun.score - a.defaultRun.score;
      if (sortKey === "costMult") return (b.costMult ?? -1) - (a.costMult ?? -1);
      return b.peakScore - a.peakScore;
    });

    tbody.innerHTML = rows.map(st => {
      const cells = EFFORT_ASC.map(ef => {
        const r = st.byEffort[ef] || (ef === "medium" && st.byEffort.standard ? st.byEffort.standard : null);
        if (!r) return `<td class="text-muted" style="opacity:0.35;">—</td>`;
        const pct = Math.round(norm(Math.max(0.001, r[metric])) * 30 + 6);
        const pinned = state.pinnedIds.includes(r.id);
        const isPareto = PARETO.avgCost.has(r.id);
        const subText = metric === "score" ? fmtCost(r.avgCost) : `${r.score.toFixed(1)}%`;
        return `
          <td>
            <button type="button" data-pin="${r.id}" title="${r.displayName}: ${r.score.toFixed(1)}% | ${fmtCost(r.avgCost)} | ${fmtTokFull(r.outputTokens)} tok | ${r.avgSteps.toFixed(1)} steps" class="hm-cell-btn ${pinned ? "is-pinned" : ""}" style="background:color-mix(in srgb, var(${tintVar}) ${pct}%, transparent);">
              <span class="mono fw-600" style="white-space:nowrap;">${fmtMetric(metric, r[metric])}${r.isDefaultEffort ? ' <span title="Default">★</span>' : ""}${isPareto ? ' <span class="text-primary" title="成本帕累托">◆</span>' : ""}</span>
              <span class="mono text-muted" style="white-space:nowrap;">${subText}</span>
            </button>
          </td>
        `;
      }).join("");
      return `
        <tr>
          <th>
            <div class="row-wrap" style="gap:7px; flex-wrap:nowrap;">
              <span class="dot" style="background:${getModelColor(st.model.key)}"></span>
              <span class="fw-600">${st.model.label}</span>
              ${st.model.tag === "Latest" ? '<span class="tag">L</span>' : ""}
            </div>
          </th>
          ${cells}
          <td class="mono fw-600 ${st.gain !== null && st.gain >= 20 ? "text-emerald" : ""}">${st.gain !== null ? `+${st.gain.toFixed(1)} pt` : "—"}</td>
          <td class="mono text-muted">${st.costMult !== null ? `${st.costMult.toFixed(1)}×` : "—"}</td>
        </tr>
      `;
    }).join("");

    tbody.querySelectorAll("[data-pin]").forEach(btn => {
      btn.addEventListener("click", () => {
        togglePinRun(btn.dataset.pin);
        renderHeatmap();
      });
    });

    const topGain = [...MODEL_STATS].filter(s => s.gain !== null).sort((a, b) => b.gain - a.gain).slice(0, 3);
    document.getElementById("insightTopGain").innerHTML = topGain.map(s => `
      <div class="insight-row">
        <div style="min-width:0;">
          <div class="fw-600 truncate">${s.model.label}</div>
          <div class="text-muted mono">${s.lowRun.effortLabel} ${s.lowRun.score}% → ${s.highRun.effortLabel} ${s.highRun.score}%</div>
        </div>
        <span class="mono fw-700 text-emerald">+${s.gain.toFixed(1)} pt</span>
      </div>
    `).join("");

    const topMarginal = [...MODEL_STATS].filter(s => s.gainPerDollar !== null).sort((a, b) => b.gainPerDollar - a.gainPerDollar).slice(0, 3);
    document.getElementById("insightMarginalValue").innerHTML = topMarginal.map(s => `
      <div class="insight-row">
        <div style="min-width:0;">
          <div class="fw-600 truncate">${s.model.label}</div>
          <div class="text-muted mono">+${s.gain.toFixed(1)} pt / +${fmtCost(s.costDiff)}</div>
        </div>
        <span class="mono fw-700 text-primary">${s.gainPerDollar.toFixed(1)} pt/$</span>
      </div>
    `).join("");
  }

  // Comparator & Generation Evolution
  function renderCompareTab() {
    const selWrap = document.getElementById("compareSelectors");
    const optionsHtml = DATA.runs.map(r => `<option value="${r.id}">#${r.rank} ${r.displayName} (${r.score}% · ${fmtCost(r.avgCost)})</option>`).join("");
    selWrap.innerHTML = [0, 1, 2, 3].map(i => `
      <label class="stack-sm" style="gap:4px; min-width:0;">
        <span class="row-wrap text-muted" style="gap:6px; font-size:12px;">
          <span class="dot" style="background:var(${SERIES_TOKENS[i]})"></span>槽位 ${i + 1}
        </span>
        <select data-slot="${i}" class="select" style="width:100%;">
          <option value="">（留空）</option>
          ${optionsHtml}
        </select>
      </label>
    `).join("");

    selWrap.querySelectorAll("select").forEach(sel => {
      const slot = Number(sel.dataset.slot);
      sel.value = state.pinnedIds[slot] || "";
      sel.addEventListener("change", () => {
        const next = [];
        selWrap.querySelectorAll("select").forEach(s => {
          if (s.value && !next.includes(s.value)) next.push(s.value);
        });
        if (next.length < 2) {
          showToast("请至少保留 2 组对比配置");
          sel.value = state.pinnedIds[slot] || "";
          return;
        }
        state.pinnedIds = next;
        updatePinnedBadge();
        renderCompareTab();
        syncTablePinButtons();
        drawFrontierChart();
        renderBudgetAdvisor();
      });
    });

    const selected = state.pinnedIds.map(id => RUN_BY_ID[id]).filter(Boolean);
    renderRadar(selected);
    renderCompareBars(selected);
    renderCompareTable(selected);
  }

  function renderRadar(selected) {
    const maxScore = Math.max(...DATA.runs.map(r => r.score));
    const minScore = Math.min(...DATA.runs.map(r => r.score));
    const maxLogCost = Math.log10(Math.max(...DATA.runs.map(r => r.avgCost)));
    const minLogCost = Math.log10(Math.min(...DATA.runs.map(r => r.avgCost)));
    const maxLogTok = Math.log10(Math.max(...DATA.runs.map(r => r.outputTokens)));
    const minLogTok = Math.log10(Math.min(...DATA.runs.map(r => r.outputTokens)));
    const maxStep = Math.max(...DATA.runs.map(r => r.avgSteps));
    const minStep = Math.min(...DATA.runs.map(r => r.avgSteps));
    const maxLogVal = Math.log10(Math.max(...DATA.runs.map(r => r.value)));
    const minLogVal = Math.log10(Math.min(...DATA.runs.map(r => r.value)));

    const axes = [
      { label: "得分", fn: r => (r.score - minScore) / (maxScore - minScore || 1) },
      { label: "成本效率", fn: r => 1 - (Math.log10(r.avgCost) - minLogCost) / (maxLogCost - minLogCost || 1) },
      { label: "Token 效率", fn: r => 1 - (Math.log10(r.outputTokens) - minLogTok) / (maxLogTok - minLogTok || 1) },
      { label: "步数效率", fn: r => 1 - (r.avgSteps - minStep) / (maxStep - minStep || 1) },
      { label: "性价比", fn: r => (Math.log10(r.value) - minLogVal) / (maxLogVal - minLogVal || 1) }
    ];

    const size = 300;
    const cx = size / 2;
    const cy = size / 2 + 4;
    const rad = 96;
    const angle = i => -Math.PI / 2 + (i * Math.PI * 2) / axes.length;

    let rings = "";
    for (const lvl of [0.25, 0.5, 0.75, 1]) {
      const pts = axes.map((_, i) => `${(cx + Math.cos(angle(i)) * rad * lvl).toFixed(1)},${(cy + Math.sin(angle(i)) * rad * lvl).toFixed(1)}`).join(" ");
      rings += `<polygon points="${pts}" fill="none" stroke="var(--border-strong)" stroke-width="1" />`;
    }
    let spokes = "";
    let labels = "";
    axes.forEach((ax, i) => {
      const a = angle(i);
      spokes += `<line x1="${cx}" y1="${cy}" x2="${(cx + Math.cos(a) * rad).toFixed(1)}" y2="${(cy + Math.sin(a) * rad).toFixed(1)}" stroke="var(--border-strong)" stroke-width="1" />`;
      const lx = cx + Math.cos(a) * (rad + 22);
      const ly = cy + Math.sin(a) * (rad + 20);
      const anchor = Math.cos(a) > 0.25 ? "start" : Math.cos(a) < -0.25 ? "end" : "middle";
      labels += `<text x="${lx.toFixed(1)}" y="${ly.toFixed(1)}" text-anchor="${anchor}" dominant-baseline="middle" fill="var(--muted)">${ax.label}</text>`;
    });

    const polys = selected.map((r, sIdx) => {
      const tok = SERIES_TOKENS[sIdx];
      const pts = axes.map((ax, i) => {
        const val = Math.max(0.08, Math.min(1, ax.fn(r)));
        return `${(cx + Math.cos(angle(i)) * rad * val).toFixed(1)},${(cy + Math.sin(angle(i)) * rad * val).toFixed(1)}`;
      }).join(" ");
      const dots = axes.map((ax, i) => {
        const val = Math.max(0.08, Math.min(1, ax.fn(r)));
        return `<circle cx="${(cx + Math.cos(angle(i)) * rad * val).toFixed(1)}" cy="${(cy + Math.sin(angle(i)) * rad * val).toFixed(1)}" r="3.5" fill="var(${tok})" stroke="var(--panel)" stroke-width="1.2" />`;
      }).join("");
      return `<polygon points="${pts}" fill="var(${tok})" fill-opacity="0.16" stroke="var(${tok})" stroke-width="2.2" />${dots}`;
    }).join("");

    document.getElementById("radarContainer").innerHTML = `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="五维综合效率雷达图">${rings}${spokes}${polys}${labels}</svg>`;
    document.getElementById("radarLegend").innerHTML = selected.map((r, i) => `
      <span class="row-wrap" style="gap:6px; flex-wrap:nowrap;">
        <span class="dot" style="background:var(${SERIES_TOKENS[i]})"></span><span>${r.displayName}</span>
      </span>
    `).join("");
  }

  function renderCompareBars(selected) {
    const metrics = [
      { key: "score", label: "综合得分", fmt: v => `${v.toFixed(1)}%`, max: Math.max(...selected.map(r => r.score)) },
      { key: "avgCost", label: "平均成本（越低越省）", fmt: fmtCost, max: Math.max(...selected.map(r => r.avgCost)) },
      { key: "outputTokens", label: "输出 Tokens（越少越精简）", fmt: fmtTokFull, max: Math.max(...selected.map(r => r.outputTokens)) },
      { key: "avgSteps", label: "平均步数（越少越快）", fmt: v => `${v.toFixed(1)} 步`, max: Math.max(...selected.map(r => r.avgSteps)) }
    ];
    document.getElementById("compareMetricBars").innerHTML = metrics.map(m => `
      <div class="stack-sm" style="gap:6px;">
        <div class="text-muted" style="font-size:12px; font-weight:500;">${m.label}</div>
        ${selected.map((r, i) => {
          const pct = Math.max(4, (r[m.key] / (m.max || 1)) * 100);
          return `
            <div class="bar-row">
              <span class="truncate">${r.displayName}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${pct.toFixed(1)}%; background:var(${SERIES_TOKENS[i]})"></div></div>
              <span class="mono" style="text-align:right;">${m.fmt(r[m.key])}</span>
            </div>
          `;
        }).join("")}
      </div>
    `).join("");
  }

  function renderCompareTable(selected) {
    const bestScore = Math.max(...selected.map(r => r.score));
    const bestCost = Math.min(...selected.map(r => r.avgCost));
    const bestTok = Math.min(...selected.map(r => r.outputTokens));
    const bestStep = Math.min(...selected.map(r => r.avgSteps));
    const bestVal = Math.max(...selected.map(r => r.value));
    document.getElementById("compareTableBody").innerHTML = selected.map((r, i) => `
      <tr>
        <td class="fw-600"><span class="dot" style="background:var(${SERIES_TOKENS[i]}); margin-right:6px;"></span>${r.displayName}</td>
        <td class="text-muted">#${r.rank}</td>
        <td class="${r.score === bestScore ? "text-emerald fw-700" : ""}">${r.score.toFixed(1)}%</td>
        <td class="${r.avgCost === bestCost ? "text-emerald fw-700" : ""}">${fmtCost(r.avgCost)}</td>
        <td class="${r.outputTokens === bestTok ? "text-emerald fw-700" : ""}">${fmtTok(r.outputTokens)}</td>
        <td class="${r.avgSteps === bestStep ? "text-emerald fw-700" : ""}">${r.avgSteps.toFixed(1)}</td>
        <td class="${r.value === bestVal ? "text-emerald fw-700" : ""}">${fmtValue(r.value)}</td>
      </tr>
    `).join("");
  }

  function renderGenerationEvolution() {
    const pairs = [
      { title: "GPT-6.2 Astra → GPT-6.3 Astra", prev: "gpt-6.2-astra", next: "gpt-6.3-astra", matchEffort: "xhigh" },
      { title: "GPT-5.6 Sol → GPT-6.2 Sol", prev: "sol", next: "gpt-6.2-sol", matchEffort: "max" },
      { title: "GPT-6.1 Sol → GPT-6.2 Sol", prev: "gpt-6.1-sol", next: "gpt-6.2-sol", matchEffort: "max" },
      { title: "Opus 5.5 → Opus 5.6", prev: "opus55", next: "opus56", matchEffort: "high" },
      { title: "Sonnet 5.5 → Sonnet 5.6", prev: "sonnet55", next: "sonnet56", matchEffort: "max" },
      { title: "Grok 4.6 → Grok 4.7", prev: "grok", next: "grok47", matchEffort: "xhigh" }
    ];
    const cards = pairs.map(p => {
      const prevRuns = DATA.runs.filter(r => r.model === p.prev);
      const nextRuns = DATA.runs.filter(r => r.model === p.next);
      if (!prevRuns.length || !nextRuns.length) return "";
      const prevPeak = prevRuns[0];
      const nextPeak = nextRuns[0];
      const prevMatch = prevRuns.find(r => r.effort === p.matchEffort) || prevPeak;
      const nextMatch = nextRuns.find(r => r.effort === p.matchEffort) || nextPeak;
      const peakDelta = nextPeak.score - prevPeak.score;
      const matchDelta = nextMatch.score - prevMatch.score;
      const costDeltaPct = ((nextMatch.avgCost - prevMatch.avgCost) / prevMatch.avgCost) * 100;
      const maxBar = Math.max(70, nextPeak.score + 2);
      return `
        <article class="card stack-sm" style="gap:10px;">
          <div class="row-between" style="flex-wrap:nowrap;">
            <h3 style="margin:0; font-size:12px; font-weight:600;">${p.title}</h3>
            <span class="rank-pill text-emerald">${peakDelta >= 0 ? "+" : ""}${peakDelta.toFixed(1)} pt</span>
          </div>
          <div class="stack-sm" style="gap:6px;">
            <div class="evo-bar-row">
              <span class="text-muted truncate" style="width:92px;">${prevPeak.label}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${((prevPeak.score / maxBar) * 100).toFixed(1)}%; background:${getModelColor(p.prev, 0.55)};"></div></div>
              <span class="mono" style="width:44px; text-align:right;">${prevPeak.score.toFixed(1)}%</span>
            </div>
            <div class="evo-bar-row">
              <span class="fw-600 truncate" style="width:92px;">${nextPeak.label}</span>
              <div class="bar-track"><div class="bar-fill" style="width:${((nextPeak.score / maxBar) * 100).toFixed(1)}%; background:${getModelColor(p.next, 1)};"></div></div>
              <span class="mono fw-600" style="width:44px; text-align:right;">${nextPeak.score.toFixed(1)}%</span>
            </div>
          </div>
          <div class="row-between" style="padding-top:8px; border-top:1px solid var(--border); font-size:12px;">
            <div>
              <div class="text-muted">同档 (${prevMatch.effortLabel}) 提分</div>
              <div class="mono fw-600 text-emerald">${matchDelta >= 0 ? "+" : ""}${matchDelta.toFixed(1)} pt</div>
            </div>
            <div style="text-align:right;">
              <div class="text-muted">同档成本变化</div>
              <div class="mono fw-600 ${costDeltaPct <= 0 ? "text-emerald" : "text-amber"}">${costDeltaPct > 0 ? "+" : ""}${costDeltaPct.toFixed(0)}% (${fmtCost(prevMatch.avgCost)}→${fmtCost(nextMatch.avgCost)})</div>
            </div>
          </div>
        </article>
      `;
    }).filter(Boolean).join("");
    document.getElementById("evolutionGrid").innerHTML = cards;
  }

  // Sortable & Responsive Table
  const tbSearch = document.getElementById("tbSearch");
  const tbFamilyFilter = document.getElementById("tbFamilyFilter");
  const tbEffortFilter = document.getElementById("tbEffortFilter");
  const tbOnlyPareto = document.getElementById("tbOnlyPareto");
  const tbOnlyDefault = document.getElementById("tbOnlyDefault");
  const tbOnlyBest = document.getElementById("tbOnlyBest");
  const tbResultCount = document.getElementById("tbResultCount");
  const table = document.getElementById("leaderboard-table");
  const tbody = document.getElementById("leaderboardBody");
  const sortStatus = document.getElementById("sortStatus");
  const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

  function renderTableAndFilters() {
    const prevFam = tbFamilyFilter.value || "all";
    tbFamilyFilter.innerHTML = `<option value="all">全部家族</option>` +
      DATA.families.map(f => `<option value="${f.key}">${f.name}</option>`).join("");
    tbFamilyFilter.value = DATA.families.some(f => f.key === prevFam) ? prevFam : "all";

    const prevEf = tbEffortFilter.value || "all";
    const effortChoices = [["max", "Max"], ["xhigh", "Extra High"], ["high", "High"], ["medium", "Medium"], ["low", "Low"], ["minimal", "Minimal"], ["none", "None"], ["standard", "Standard"]];
    tbEffortFilter.innerHTML = `<option value="all">全部档位</option>` +
      effortChoices.map(([v, l]) => `<option value="${v}">${l}</option>`).join("");
    tbEffortFilter.value = prevEf;

    tbody.innerHTML = "";
    const maxScore = Math.max(70, ...DATA.runs.map(r => r.score));
    const frag = document.createDocumentFragment();
    for (const r of DATA.runs) {
      const tr = document.createElement("tr");
      tr.dataset.id = r.id;
      tr.dataset.family = r.familyKey;
      tr.dataset.effort = r.effort || "standard";
      tr.dataset.search = `${r.label} ${r.familyName} ${r.effortLabel}`.toLowerCase();
      tr.dataset.pareto = PARETO.avgCost.has(r.id) ? "1" : "0";
      tr.dataset.default = r.isDefaultEffort ? "1" : "0";
      tr.dataset.best = BEST_RUN_BY_MODEL[r.model].id === r.id ? "1" : "0";

      const badges = [];
      if (r.tag === "Latest") badges.push(`<span class="tag">Latest</span>`);
      if (r.isDefaultEffort) badges.push(`<span class="tag tag-default">★</span>`);
      if (PARETO.avgCost.has(r.id)) badges.push(`<span class="tag tag-pareto">帕累托</span>`);
      const pinned = state.pinnedIds.includes(r.id);

      tr.innerHTML = `
        <td data-value="${r.rank}" class="mono text-muted" style="text-align:right;">#${r.rank}</td>
        <th scope="row" class="sticky-col" data-value="${r.displayName}">
          <div class="row-wrap" style="gap:6px; min-width:210px;">
            <span class="dot" style="background:${getModelColor(r.model)}"></span>
            <span class="fw-600">${r.label}</span>
            <span class="text-muted">${r.effortLabel}</span>
            ${badges.join("")}
          </div>
        </th>
        <td data-value="${r.familyName}" class="text-muted" style="white-space:nowrap;">${r.familyName}</td>
        <td data-value="${r.score}" class="mono" style="text-align:right;">
          <div class="row-wrap" style="justify-content:flex-end; gap:8px; flex-wrap:nowrap;">
            <div class="bar-track" style="width:56px;" aria-hidden="true">
              <div class="bar-fill" style="width:${((r.score / maxScore) * 100).toFixed(1)}%; background:${getModelColor(r.model)};"></div>
            </div>
            <span class="fw-600" style="min-width:44px;">${r.score.toFixed(1)}%</span>
          </div>
        </td>
        <td data-value="${r.avgCost}" class="mono ${r.avgCost < 0.2 ? "text-emerald fw-600" : ""}" style="text-align:right;">${fmtCost(r.avgCost)}</td>
        <td data-value="${r.outputTokens}" class="mono text-muted" style="text-align:right;">${fmtTokFull(r.outputTokens)}</td>
        <td data-value="${r.avgSteps}" class="mono text-muted" style="text-align:right;">${r.avgSteps.toFixed(1)}</td>
        <td data-value="${r.value.toFixed(4)}" class="mono" style="text-align:right;">${fmtValue(r.value)}</td>
        <td style="text-align:center;">
          <button type="button" data-table-pin="${r.id}" aria-pressed="${pinned}" class="chip-toggle" style="padding:2px 8px;">${pinned ? "已选" : "+对比"}</button>
        </td>
      `;
      frag.appendChild(tr);
    }
    tbody.appendChild(frag);
    tbody.querySelectorAll("[data-table-pin]").forEach(btn => {
      btn.addEventListener("click", () => togglePinRun(btn.dataset.tablePin));
    });

    // Reset sort indicator to Rank ascending
    for (const header of table.tHead.rows[0].cells) header.removeAttribute("aria-sort");
    table.tHead.rows[0].cells[0].setAttribute("aria-sort", "ascending");
    applyTableFilters();
  }

  function syncTablePinButtons() {
    tbody.querySelectorAll("[data-table-pin]").forEach(btn => {
      const pinned = state.pinnedIds.includes(btn.dataset.tablePin);
      btn.setAttribute("aria-pressed", pinned ? "true" : "false");
      btn.textContent = pinned ? "已选" : "+对比";
    });
  }

  function applyTableFilters() {
    const q = tbSearch.value.trim().toLowerCase();
    const fam = tbFamilyFilter.value;
    const ef = tbEffortFilter.value;
    const out = [];
    for (const tr of tbody.rows) {
      const match =
        (!q || tr.dataset.search.includes(q)) &&
        (fam === "all" || tr.dataset.family === fam) &&
        (ef === "all" || tr.dataset.effort === ef) &&
        (!state.tableFilters.pareto || tr.dataset.pareto === "1") &&
        (!state.tableFilters.def || tr.dataset.default === "1") &&
        (!state.tableFilters.best || tr.dataset.best === "1");
      tr.hidden = !match;
      if (match) out.push(RUN_BY_ID[tr.dataset.id]);
    }
    tbResultCount.textContent = `显示 ${out.length} / ${DATA.runs.length} 条`;
    return out;
  }

  function sortBy(button) {
    const th = button.closest("th");
    const direction = th.getAttribute("aria-sort") === "ascending" ? "descending" : "ascending";
    for (const header of table.tHead.rows[0].cells) header.removeAttribute("aria-sort");
    th.setAttribute("aria-sort", direction);

    const index = th.cellIndex;
    const type = th.dataset.type;
    const factor = direction === "ascending" ? 1 : -1;
    const keyed = [...tbody.rows].map(row => ({
      row,
      val: row.cells[index].dataset.value ?? row.cells[index].textContent.trim()
    }));
    keyed.sort((a, b) => factor * (type === "number" ? Number(a.val) - Number(b.val) : collator.compare(a.val, b.val)));
    for (const { row } of keyed) {
      if (typeof tbody.moveBefore === "function") tbody.moveBefore(row, null);
      else tbody.appendChild(row);
    }
    sortStatus.textContent = `已按 ${button.textContent.trim()} ${direction === "ascending" ? "升序" : "降序"}排列，共 ${keyed.length} 行`;
  }

  function renderChangelog() {
    const list = document.getElementById("changelogList");
    const span = document.getElementById("changelogSpan");
    if (DATA.changelog.length > 0) {
      span.textContent = `${DATA.changelog[DATA.changelog.length - 1].date} → ${DATA.changelog[0].date}`;
    } else {
      span.textContent = "";
    }
    list.innerHTML = DATA.changelog.map(entry => {
      const isTask = entry.category === "Tasks";
      return `
        <li class="changelog-item">
          <span class="changelog-dot ${isTask ? "is-task" : ""}" aria-hidden="true"></span>
          <div class="row-wrap" style="gap:8px;">
            <time datetime="${entry.date}" class="mono fw-600" style="font-size:12px;">${entry.displayDate}</time>
            <span class="tag ${isTask ? "tag-primary" : ""}">${isTask ? "题集任务" : "计价口径"}</span>
            ${entry.title ? `<span class="fw-600" style="font-size:12px;">${entry.title}</span>` : ""}
          </div>
          <ul class="changelog-sublist">
            ${(entry.items || []).map(it => `<li>${it}</li>`).join("")}
          </ul>
        </li>
      `;
    }).join("");
  }

  function renderAll(resetFamilies = false) {
    renderHeaderAndKpis();
    if (resetFamilies) buildFamilyFilters();
    renderLegend();
    renderBudgetAdvisor();
    renderHeatmap();
    renderCompareTab();
    renderGenerationEvolution();
    renderTableAndFilters();
    renderChangelog();
    updatePinnedBadge();
    requestAnimationFrame(drawFrontierChart);
  }

  // Wire static controls
  document.getElementById("btnJumpCompare").addEventListener("click", () => activateTab(document.getElementById("tab-compare"), true));
  document.getElementById("btnExportCsv").addEventListener("click", () => exportCsv(DATA.runs, "cursorbench-4.1-all.csv"));
  document.getElementById("btnExportJson").addEventListener("click", () => {
    const payload = { ...DATA, pareto: { avgCost: [...PARETO.avgCost], outputTokens: [...PARETO.outputTokens], avgSteps: [...PARETO.avgSteps] } };
    triggerDownload("cursorbench-4.1.json", JSON.stringify(payload, null, 2), "application/json");
    showToast("已导出完整 CursorBench JSON");
  });

  const btnToggleFilters = document.getElementById("btnToggleFilters");
  const secondaryControls = document.getElementById("frontierSecondaryControls");
  btnToggleFilters.addEventListener("click", () => {
    const expanded = btnToggleFilters.getAttribute("aria-expanded") === "true";
    btnToggleFilters.setAttribute("aria-expanded", expanded ? "false" : "true");
    secondaryControls.classList.toggle("collapsed-mobile", expanded);
  });

  document.querySelectorAll("[data-xmetric]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.xMetric = btn.dataset.xmetric;
      document.querySelectorAll("[data-xmetric]").forEach(b => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      document.getElementById("budgetStrip").style.display = state.xMetric === "avgCost" ? "" : "none";
      document.getElementById("toggleHideOutlier").style.display = state.xMetric === "avgCost" ? "" : "none";
      drawFrontierChart();
      renderBudgetAdvisor();
    });
  });

  document.querySelectorAll("[data-scale]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.scale = btn.dataset.scale;
      document.querySelectorAll("[data-scale]").forEach(b => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      drawFrontierChart();
    });
  });

  document.querySelectorAll("[data-scope]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.scope = btn.dataset.scope;
      document.querySelectorAll("[data-scope]").forEach(b => b.setAttribute("aria-pressed", b.dataset.scope === state.scope ? "true" : "false"));
      drawFrontierChart();
      renderLegend();
    });
  });

  for (const [id, key] of [["togglePareto", "showPareto"], ["toggleCurves", "showCurves"], ["toggleLabels", "showLabels"], ["toggleHideOutlier", "hideOutlier"]]) {
    const btn = document.getElementById(id);
    btn.addEventListener("click", () => {
      state[key] = !state[key];
      btn.setAttribute("aria-pressed", String(state[key]));
      drawFrontierChart();
    });
  }

  budgetSlider.addEventListener("input", () => {
    const b = sliderToBudget(budgetSlider.value);
    state.budgetMax = b;
    budgetReadout.textContent = formatBudgetLabel(b);
    document.querySelectorAll(".budget-preset").forEach(btn => btn.setAttribute("aria-pressed", "false"));
    renderBudgetAdvisor();
    drawFrontierChart();
  });
  document.querySelectorAll(".budget-preset").forEach(btn => {
    btn.addEventListener("click", () => setBudget(btn.dataset.budget === "inf" ? Infinity : Number(btn.dataset.budget)));
  });

  canvas.addEventListener("pointermove", e => {
    const rect = canvas.getBoundingClientRect();
    const mx = e.clientX - rect.left;
    const my = e.clientY - rect.top;
    const pt = findClosestPoint(mx, my);
    const nextId = pt ? pt.run.id : null;
    if (nextId !== state.hoveredRunId) {
      state.hoveredRunId = nextId;
      drawFrontierChart();
    }
    canvas.style.cursor = pt ? "pointer" : "crosshair";
    updateTooltip(pt, mx, my);
  });
  canvas.addEventListener("pointerleave", () => {
    state.hoveredRunId = null;
    updateTooltip(null, 0, 0);
    drawFrontierChart();
  });
  canvas.addEventListener("click", e => {
    const rect = canvas.getBoundingClientRect();
    const pt = findClosestPoint(e.clientX - rect.left, e.clientY - rect.top);
    if (pt) togglePinRun(pt.run.id);
  });

  document.querySelectorAll("[data-hmmetric]").forEach(btn => {
    btn.addEventListener("click", () => {
      state.hmMetric = btn.dataset.hmmetric;
      document.querySelectorAll("[data-hmmetric]").forEach(b => b.setAttribute("aria-pressed", b === btn ? "true" : "false"));
      renderHeatmap();
    });
  });
  document.getElementById("hmSortSelect").addEventListener("change", e => {
    state.hmSort = e.target.value;
    renderHeatmap();
  });

  document.querySelectorAll(".cmp-preset").forEach(btn => {
    btn.addEventListener("click", () => {
      const list = (COMPARE_PRESETS[btn.dataset.preset] || []).filter(id => Boolean(RUN_BY_ID[id]));
      if (list.length < 2) return;
      state.pinnedIds = [...list];
      updatePinnedBadge();
      renderCompareTab();
      syncTablePinButtons();
      drawFrontierChart();
      renderBudgetAdvisor();
      showToast(`已切换预设: ${btn.textContent}`);
    });
  });

  tbSearch.addEventListener("input", applyTableFilters);
  tbFamilyFilter.addEventListener("change", applyTableFilters);
  tbEffortFilter.addEventListener("change", applyTableFilters);
  tbOnlyPareto.addEventListener("click", () => {
    state.tableFilters.pareto = !state.tableFilters.pareto;
    tbOnlyPareto.setAttribute("aria-pressed", String(state.tableFilters.pareto));
    applyTableFilters();
  });
  tbOnlyDefault.addEventListener("click", () => {
    state.tableFilters.def = !state.tableFilters.def;
    tbOnlyDefault.setAttribute("aria-pressed", String(state.tableFilters.def));
    applyTableFilters();
  });
  tbOnlyBest.addEventListener("click", () => {
    state.tableFilters.best = !state.tableFilters.best;
    tbOnlyBest.setAttribute("aria-pressed", String(state.tableFilters.best));
    applyTableFilters();
  });
  document.getElementById("tbExportFiltered").addEventListener("click", () => exportCsv(applyTableFilters(), "cursorbench-4.1-filtered.csv"));

  table.addEventListener("command", event => {
    if (event.command === "--sort") sortBy(event.source);
  });
  if (!("commandForElement" in HTMLButtonElement.prototype)) {
    for (const button of table.tHead.querySelectorAll('button[command="--sort"]')) {
      button.addEventListener("click", () => sortBy(button));
    }
  }

  // Live refresh button -> POST /api/cursorbench/refresh
  const btnRefresh = document.getElementById("btnRefreshLive");
  btnRefresh.addEventListener("click", async () => {
    if (location.protocol === "file:") {
      showToast("请通过 python src/server.py 启动展示台后使用实时同步");
      return;
    }
    const labelSpan = btnRefresh.querySelector("span");
    const prevText = labelSpan.textContent;
    btnRefresh.disabled = true;
    labelSpan.textContent = "同步中...";
    try {
      const res = await fetch("/api/cursorbench/refresh", { method: "POST" });
      const payload = await res.json();
      if (!res.ok || !payload.ok || !payload.data) {
        throw new Error(payload.error || `HTTP ${res.status}`);
      }
      ingestData(payload.data, true);
      renderAll(true);
      showToast(`已同步最新 ${payload.data.meta.benchmark}（${payload.data.runs.length} 组配置）`);
    } catch (err) {
      showToast(`同步失败: ${err.message}`);
    } finally {
      btnRefresh.disabled = false;
      labelSpan.textContent = prevText;
    }
  });

  // Boot: render fallback snapshot immediately, then hydrate from /api/cursorbench when served over HTTP
  initTheme();
  ingestData(FALLBACK_DATA, true);
  renderAll(true);

  if (location.protocol !== "file:") {
    fetch("/api/cursorbench")
      .then(res => (res.ok ? res : fetch("./data/cursorbench.json")))
      .then(res => (res.ok ? res.json() : null))
      .then(remote => {
        if (remote && Array.isArray(remote.models) && Array.isArray(remote.runs) && remote.runs.length > 0) {
          if (remote.static_mode && btnRefresh) btnRefresh.hidden = true;
          ingestData(remote, true);
          renderAll(true);
        }
      })
      .catch(() => {});
  }

  const ro = new ResizeObserver(() => {
    if (state.activeTab === "panel-frontier") drawFrontierChart();
  });
  ro.observe(chartContainer);
})();
