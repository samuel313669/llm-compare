# LidarSLAM Bot — 分阶段实施（由 plan.md 拆解）

- [x] 阶段 1：常量、几何工具、Bresenham Log-Odds 占据栅格
- [x] 阶段 2：360° 射线投射与 3 套户型预设
- [x] 阶段 3：膨胀代价图、A*、前沿聚类
- [x] 阶段 4：单文件 `index.html` 双 Canvas UI、仿真主循环与交互
- [x] 阶段 5：全量单元测试 + HTML 烟雾验收

验证：阶段 1–3 → `npm test`；阶段 4–5 → `npm run build`（如需）+ `npm run test:smoke`。