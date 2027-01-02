# 分阶段实施摘要

与 `docs/phase-plan.md` 一致：三阶段门禁，每阶段通过 `node tests/phaseN.mjs` 后再进入下一阶段。

| 阶段 | 测试命令 | 本工作区结果 |
| --- | --- | --- |
| 1 · 2D CAD + 预设 + 家具 | `node tests/phase1.mjs` | ✅ 通过（12 张 `artifacts/phase1-*.png`） |
| 2 · Three.js 实时精装 | `node tests/phase2.mjs` | ✅ 通过（9 张 `artifacts/phase2-*.png`） |
| 3 · 漫游 / 昼夜 / 视图 | `node tests/phase3.mjs` | ✅ 通过（13 张 `artifacts/phase3-*.png`） |

构建：`node tools/build.mjs` → 根目录 `floorplan-3d-studio.html`（约 200 KB 单文件，仅 importmap 引入 Three.js 0.160 CDN）。