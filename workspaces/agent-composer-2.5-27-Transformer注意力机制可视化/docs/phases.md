# 分阶段实施记录

依据 `plan.md` 拆解为 6 个阶段；每阶段配套 `tests/phaseN-*.test.mjs`，全部通过后再进入下一阶段。

| 阶段 | 内容 | 验证 |
|------|------|------|
| 1 | 单文件 HTML 骨架、主题 CSS、布局区域 ID | `phase1-scaffold` |
| 2 | 分词、3 组预设例句、指代 logits | `phase2-tokenization` |
| 3 | Softmax、温度、因果掩码、多头合并 | `phase3-attention-math` |
| 4 | SVG 贝塞尔弧线、热力色、百分比 | `phase4-viz` |
| 5 | `src/` 逻辑打包进 `index.html`、流程图交互 | `phase5-e2e` + `npm run build` |
| 6 | 验收（1A/1B 指代切换、矩阵联动） | `phase6-smoke` + 浏览器抽检 |

## 使用

- **打开实验室**：双击或用浏览器打开 `index.html`（零依赖）。
- **修改逻辑**：编辑 `src/*.mjs` 后执行 `npm run build` 重新内联到 `index.html`。
- **跑测试**：`npm test`