# WaveTank Lab

自包含单文件 **水波干涉 / 双缝衍射 / 多普勒** 实验台（`wave-tank-lab.html`）。

## 使用

- 浏览器直接打开 `wave-tank-lab.html`（无需服务器、零外部 CDN）。
- 默认即为 **双缝干涉 + 右侧强度探测屏**。

## 开发

```bash
npm test          # 求解器 + 渲染单元测试
npm run build     # 从 src/ 生成 wave-tank-lab.html
npm run test:e2e  # Playwright 冒烟测试
```

源码模块：`src/wave-engine.js`、`src/wave-renderer.js`、`src/presets.js`、`src/wave-app.js`。