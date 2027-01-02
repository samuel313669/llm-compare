# LidarSLAM Bot · 激光雷达 SLAM 建图与扫地机器人避障仿真

自包含单文件 `index.html`：双 Canvas（真实户型 + Log-Odds 占据栅格）、360° 射线投射、前沿/弓字清扫、动态 A* 重规划与低电回充。

## 运行

用浏览器直接打开 [index.html](./index.html)。

## 开发与验收

```bash
npm test
npm run build
```

分阶段说明见 [docs/plan-phases.md](./docs/plan-phases.md)。
