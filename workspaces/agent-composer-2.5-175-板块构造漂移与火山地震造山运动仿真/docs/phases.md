# TectonicSim Earth 分阶段实施

| 阶段 | 范围 | 验证 |
|------|------|------|
| 1 | UI 壳层、地质时间轴、双画布、默认白垩纪演化 | `npm run test:phase1` |
| 2 | 大陆漂移插值、地图叠加、点击联动剖面 | `npm run test:phase2` |
| 3 | 地幔对流剖面、粒子流线、图层 | `npm run test:phase3` |
| 4 | 汇聚俯冲 / 陆陆造山 | `npm run test:phase4` |
| 5 | 洋中脊扩张与地磁条带 | `npm run test:phase5` |
| 6 | 转换断层、P/S 波、三通道地震仪 | `npm run test:phase6` |
| 7 | 五套预设、调控、KPI、音效 | `npm run test:phase7` |
| 8 | `npm run build` → 单文件 `index.html` | `npm run test:phase8` |

全量：`npm run test`（17 项 Playwright）。