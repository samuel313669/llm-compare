# 分阶段实施记录

依据 `plan.md` 拆解为 6 个阶段；每阶段配套 `tests/phaseN-*.test.mjs`，全部通过后再进入下一阶段。

| 阶段 | 内容 | 验证 |
|------|------|------|
| 1 | 单文件 HTML 骨架、深色观测台 CSS、布局区域 ID | `phase1-scaffold` ✅ |
| 2 | 中英文概率引擎与多场景预设、上下文步进 | `phase2-presets` ✅ |
| 3 | 温度 / Top-K / Top-P / 重复惩罚 / 熵与 PPL 数学管线 | `phase3-decode-math` ✅ |
| 4 | 五级流水线 Canvas 绘制与参数联动 | `phase4-pipeline-viz` ✅ |
| 5 | 四策略并行对照、轮盘采样状态机 | `phase5-strategies` ✅ |
| 6 | 束搜索树 SVG、打包内联、`npm test` 全量验收 | `phase6-beam-e2e` ✅ |

## 使用

- **打开实验室**：浏览器打开 `index.html`（零外部依赖）。
- **修改逻辑**：编辑 `src/*.mjs` 后执行 `npm run build` 重新内联到 `index.html`。
- **跑测试**：`npm test` 或 `npm run test:phase-N`