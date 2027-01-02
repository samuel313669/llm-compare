# CyberPinball 分阶段实施与验收计划

依据 `docs/plan.md`，按“先物理内核 → 再球台机关与规则 → 再音频 → 再视觉与 HUD → 全链路验收”的顺序推进。每个阶段必须先跑通对应测试脚本并留存日志/截图，再进入下一阶段。

| 阶段 | 内容 | 主要产物 | 验收测试 |
| --- | --- | --- | --- |
| Phase 0 | 工程脚手架、单文件构建脚本、Playwright 测试底座 | `src/index.template.html`、`src/style.css`、`src/main.js`、`tools/build.py`、`tests/harness.py` | `tests/test_phase0_boot.py`：单文件构建、无外部请求、无控制台报错、画布可渲染 |
| Phase 1 | 手写 2D 刚体物理引擎：8 子步长、位置投影、速度上限、旋转挡板 ω×r、Trapping | `src/physics.js` | `tests/test_phase1_physics.js`（Node 单测/压力）+ `tests/test_phase1_browser.py` |
| Phase 2 | 完整球台几何与机关、游戏状态机：发射道/弹簧/单向门、蘑菇、弹力壁、翻滚通道、靶牌、Multiball、3 命、最高分、轻摇 | `src/table.js`、`src/game.js` | `tests/test_phase2_game.py` |
| Phase 3 | Web Audio 纯代码合成音效与氛围脉冲 | `src/audio.js` | `tests/test_phase3_audio.py`（OfflineAudioContext 波形校验 + 实时解锁） |
| Phase 4 | 赛博霓虹 Canvas 渲染、HUD、粒子/拖尾/震屏/漂浮分数、触屏与键鼠交互、响应式 | `src/render.js`、`src/effects.js`、`src/main.js` | `tests/test_phase4_visual.py` + 桌面/移动端截图人工复核 |
| Phase 5 | 全链路 E2E、极限压力、性能、持久化、移动端触控与最终截图 | `tests/test_phase5_e2e.py`、`artifacts/` | 全量通过 |
| Phase 6 | 交付：发布单文件页面（或本地交付）、README、最终验收汇总 | `index.html`、`README.md` | `tests/test_phase6_delivery.py` |

## 硬性约束

- 所有生成物（源码、测试、截图、日志、临时浏览器 Profile）均写入当前项目目录内；临时文件放 `.tmp/`，截图与日志放 `artifacts/`。
- `index.html` 必须完全自包含：纯 HTML5 Canvas + 原生 JavaScript + Web Audio API，无外部库、无外部字体、无外部请求。
- 物理底线：每帧 8 次子步长；位置投影 + 速度上限；任何极限速度/挡板猛击下球不得穿透挡板、导轨，不得卡边角。