# LLM Decode Lab · 分阶段实施

对照 `docs/plan.md`。交付物为完全自包含单文件 `index.html`（零 CDN、零外部字体/图片/接口）。

开发形态：`src/` 模块 + `scripts/inline-app.mjs` 内联生成。测试截图与报告写入 `artifacts/`，临时文件写入 `.tmp/`。

| 阶段 | 范围 | 验证 |
|------|------|------|
| 1 | 单文件 HTML 骨架、深色观测台 CSS、全部交互区域与控件 ID | `npm run test:phase-1` |
| 2 | 中英文上下文概率引擎、六套语体预设、历史回环偏置 | `npm run test:phase-2` |
| 3 | 温度 / Softmax / Top-K / Top-P / 重复惩罚 / 熵与困惑度数学管线 | `npm run test:phase-3` |
| 4 | 五级流水线 Canvas 绘制、累计概率阶梯、参数即时联动 | `npm run test:phase-4` |
| 5 | 轮盘赌采样动画、四策略并行对照、单步/回退/重抽 | `npm run test:phase-5` |
| 6 | 束搜索树 SVG、长度惩罚、打包内联、全量验收 | `npm run test:phase-6`、`npm test` |

## 解码管线顺序（与 plan.md 五级舞台一致）

1. Raw Logits
2. Temperature 缩放 + Softmax（同步给出香农熵 H 与困惑度 PPL）
3. Top-K 截断后再做 Top-P 核采样，保留池重新归一化
4. 对历史词元施加重复惩罚，再次 Softmax 归一化
5. 按最终概率做轮盘赌采样

## 公共调试 API（`window.LLMDecodeLab`）

- `ready`：启动完成
- `getState()`：当前预设、已生成词元、管线参数与束搜索状态
- `setPreset(id)` / `reset()` / `step()` / `undo()` / `resample()`
- `forceToken(token)`：点击候选强制选定
- `setParams({ temperature, topK, topP, repetitionPenalty })`
- `inspectPipeline()`：当前步完整数学中间量
- `inspectStrategies()` / `inspectBeam()`
- `expandBeam()` / `rerankBeam()`

## 使用

- 打开实验室：浏览器直接打开项目根目录 `index.html`
- 修改逻辑：编辑 `src/*.mjs` 后执行 `npm run build`
- 跑测试：`npm test` 或 `npm run test:phase-N`

## 验收记录（2026-12-28）

| 阶段 | 命令 | 结果 |
|------|------|------|
| 1 | `npm run test:phase-1` | 6 项通过 |
| 2 | `npm run test:phase-2` | 7 项通过 |
| 3 | `npm run test:phase-3` | 10 项通过 |
| 4 | `npm run test:phase-4` | 5 项通过 |
| 5 | `npm run test:phase-5` | 5 项通过 |
| 6 | `npm run test:phase-6` | 5 项通过 |
| 全量 | `npm test` | 38 项通过 |

浏览器验收：默认中文科幻提示词、五级管线、四策略对照与束搜索树均在打开后处于可交互状态；温度滑块会即时改变熵与困惑度；单步解码、强制选定、撤销、中英文切换与束节点检视均已走通。截图见 `artifacts/`。
