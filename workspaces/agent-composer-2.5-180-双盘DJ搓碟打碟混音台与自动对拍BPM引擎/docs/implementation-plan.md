# DeckPulse DJ · 分阶段实施计划

依据 `docs/plan.md` 拆解。交付物为项目根目录完全自包含的单文件 `index.html`（零 CDN、零外链资源）。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

| 阶段 | 对应 plan | 内容 | 验收 |
| --- | --- | --- | --- |
| 1 | 壳 + 总线 | 暗黑 CDJ 布局、`window.DeckPulse`、主混音 Analyser | `tests/phase1.spec.js` |
| 2 | 一（内置曲） | 四风格 Offline 循环、波形峰值、默认 A/B 曲目 | `tests/phase2.spec.js` |
| 3 | 二 | Worklet 回放、搓碟、Pitch 边环、转盘 UI | `tests/phase3.spec.js` |
| 4 | 三 | 变速推子、SYNC、彩绘滚动波形 | `tests/phase4.spec.js` |
| 5 | 四（混音） | EQ/Kill、滤波、Crossfader、VU | `tests/phase5.spec.js` |
| 6 | 一+四（Cue） | Hot Cue、循环、本地文件导入 | `tests/phase6.spec.js` |
| 7 | 全量 | 8 FX、录音、耳机 cue、E2E | `tests/phase7.spec.js` |

批次间串行：上一阶段 `npm run test:phaseN` 通过后再进入下一阶段。

公共 API：`window.DeckPulse` — `getAudioState`、`isReady`、`decks`、`syncDeck`、`state` 等。

## 阶段勾选

- [x] 阶段 1 — `npm run test:phase1`
- [x] 阶段 2 — `npm run test:phase2`
- [x] 阶段 3 — `npm run test:phase3`
- [x] 阶段 4 — `npm run test:phase4`
- [x] 阶段 5 — `npm run test:phase5`
- [x] 阶段 6 — `npm run test:phase6`
- [x] 阶段 7 — `npm run test:phase7`