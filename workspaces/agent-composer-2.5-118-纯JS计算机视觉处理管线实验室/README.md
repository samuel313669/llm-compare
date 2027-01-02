# PixelCV Lab — 纯 JS 计算机视觉处理管线实验室

单文件自包含应用 [`index.html`](./index.html)：HTML5 Canvas + 原生 JavaScript，手写 `ImageData` 实现 7 大 CV 算法，无 OpenCV.js / 无 CDN。

## 能力概览

- 3 张内置程序化测试图 + 本地 `.png` / `.jpg` 上传（自动缩放）
- 高斯模糊、Sobel、四步 Canny、霍夫直线、K-Means 量化、Floyd-Steinberg 抖动、3×3 卷积沙盒
- Before/After 对比卷帘、单算法 / 链式管线、RGB+亮度直方图、PNG 导出

分阶段说明见 [`docs/plan-phases.md`](./docs/plan-phases.md)。

## 本地验证

```bash
npm install
npx playwright install chromium
npm run test:stage1   # … stage4
npm test              # 全阶段
```

日志与截图：`artifacts/logs/`、`artifacts/screenshots/`。