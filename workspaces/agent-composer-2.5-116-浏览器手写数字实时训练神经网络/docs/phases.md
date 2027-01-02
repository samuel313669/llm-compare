# 分阶段实施记录

依据 `plan.md` 拆解为 6 个阶段；每阶段配套 `tests/phaseN-*.test.mjs`，全部通过后再进入下一阶段。

| 阶段 | 内容 | 验证 |
|------|------|------|
| 1 | 单文件 HTML 骨架、主题 CSS、布局区域 ID | `phase1-scaffold` |
| 2 | MLP、Softmax、交叉熵、SGD+Momentum 反向传播 | `phase2-nn-core` |
| 3 | MNIST 式预处理（bbox、质心居中）、样本增强合成逻辑 | `phase3-preprocess-data` |
| 4 | 训练调度、混淆矩阵评估、自定义四类增广 | `phase4-train-utils` |
| 5 | `src/` 打包进 `index.html`、画板与可视化 UI | `phase5-bundle` + `npm run build` |
| 6 | 数字集训练收敛验收（验证准确率代理指标） | `phase6-train-smoke` + 浏览器抽检 |

## 验收记录

- `npm test`：6 个阶段共 16 项自动化测试全部通过。
- Playwright 打开 `index.html` 开屏自动训练：验证准确率 **92.5%**（>88% 门槛），截图见 `artifacts/boot-trained.png`。

## 使用

- **打开实验室**：浏览器打开 `index.html`（零 CDN 依赖）。
- **修改逻辑**：编辑 `src/*.mjs` 后执行 `npm run build` 重新内联到 `index.html`。
- **跑测试**：`npm test`