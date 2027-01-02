# PixelCV Lab — 分阶段实施（对应 docs/plan.md）

交付物：项目根目录 `index.html`（纯 HTML + CSS + Canvas + 原生 JavaScript，零外部依赖）。测试截图与日志写入 `artifacts/`，临时文件写入 `.tmp/`。

| 阶段 | 范围 | 验证 |
| --- | --- | --- |
| Stage 1 | 应用外壳、3 张内置程序化测试图、本地上传（点击/拖拽/缩放）、Before/After 卷帘、响应式烟测 | `node tests/stage1.cjs` |
| Stage 2 | 高斯模糊、Sobel、四步 Canny（含中间阶段标签）、3×3 卷积沙盒、参数面板、RGB/亮度直方图与耗时 | `node tests/stage2.cjs` |
| Stage 3 | 霍夫直线（叠加红线 + ρθ 热力图）、单算法/链式流水线模式 | `node tests/stage3.cjs` |
| Stage 4 | K-Means 主色板、Floyd-Steinberg 抖动、PNG 导出、端到端响应式终验 | `node tests/stage4.cjs` |