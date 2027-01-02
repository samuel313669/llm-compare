# DeckPulse DJ · 分阶段实施计划

依据 `docs/plan.md` 拆解。交付物为项目根目录完全自包含的单文件 `index.html`（零 CDN、零外链、零远程字体图片）。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

| 阶段 | 对应 plan | 内容 | 验收 |
| --- | --- | --- | --- |
| 1 | 壳 + 总线 | 暗黑铝镁 CDJ 布局、霓虹青/洋红双盘、`window.DeckPulse`、主混音 Analyser、一键解锁 AudioContext | `tests/phase1.spec.js` |
| 2 | 一（内置曲） | OfflineAudioContext 合成 House/Techno/DnB/Hip-Hop 四首循环、波形峰值、节拍网格、默认 A=House / B=Techno | `tests/phase2.spec.js` |
| 3 | 二 | AudioWorklet 双向重采样回放、转盘搓碟、边环 Pitch Bend、唱针臂与时间读数 | `tests/phase3.spec.js` |
| 4 | 三 | 宽幅变速推子、Master、SYNC 速度+相位对齐、三频段彩绘滚动波形与总览跳转 | `tests/phase4.spec.js` |
| 5 | 四（混音） | 通道推子、Gain、三段 EQ + Kill、双极滤镜、VU、Crossfader 柔和/锐利曲线 | `tests/phase5.spec.js` |
| 6 | 一+四（Cue） | 四键 Hot Cue、量化/清除、2/4/8/16 拍循环、本地 MP3/WAV/OGG 导入与 BPM 估计 | `tests/phase6.spec.js` |
| 7 | 全量 | 8 个真实 FX 垫、总输出录音下载/预览、耳机预听指示、快捷键、E2E | `tests/phase7.spec.js` |

批次间串行：上一阶段 `npm run test:phaseN` 通过后再进入下一阶段。独立模块（音轨合成、波形分析、UI 壳）可并行开发后汇入单文件。

公共 API：`window.DeckPulse` — `getAudioState`、`isReady`、`tracksReady`、`listBuiltins`、`getDeck`、`syncDeck`、`meterDeckRms`、`state` 等。

## 阶段勾选

- [x] 阶段 1 — `npm run test:phase1`
- [x] 阶段 2 — `npm run test:phase2`
- [x] 阶段 3 — `npm run test:phase3`
- [x] 阶段 4 — `npm run test:phase4`
- [x] 阶段 5 — `npm run test:phase5`
- [x] 阶段 6 — `npm run test:phase6`
- [x] 阶段 7 — `npm run test:phase7`
