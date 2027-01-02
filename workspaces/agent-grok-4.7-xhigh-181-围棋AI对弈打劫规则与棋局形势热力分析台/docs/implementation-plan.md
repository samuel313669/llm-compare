# ZenGo AI · 分阶段实施计划

依据 `docs/plan.md` 拆解。交付物为项目根目录完全自包含的单文件 `index.html`（零 CDN、零外链、零远程字体图片）。同步提供同内容 `zengo.html` 便于本地打开。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

| 阶段 | 对应 plan | 内容 | 验收 |
| --- | --- | --- | --- |
| 1 | 一（规则内核） | 棋块泛洪、气点集合、提子、禁自杀、劫/全局同形禁着（Zobrist）、虚着、中国规则数子与死活标记、9/13/19 路 | `tests/test_phase1_rules.py` |
| 2 | 二（AI） | 局部启发式（提子/叫吃/连接/断打/避填眼/避愚形）、UCT/MCTS、时间片异步搜索、三档棋力、胜率与 top-3 候选 | `tests/test_phase2_mcts.py` |
| 3 | 一（棋盘）+ 二（模式） | 程序化榧木棋盘、云子高光、坐标星位、上一手标记、落子音、人机/机机/双人、默认中盘残局 | `tests/test_phase3_ui.py` |
| 4 | 三 | 多尺度指数衰减影响力 + 连通松弛热力图、等高线与领地归属、叫吃警示环与「！」徽章、悬停气点透视、形势条与胜率/目差折线 | `tests/test_phase4_heatmap.py` |
| 5 | 四 | 三套示范棋谱、SGF 解析导入/导出/粘贴复制、分支变化树、前进后退、试下生长子节点、劫争/提子事件标签 | `tests/test_phase5_sgf.py` |
| 6 | 全量 | 打开即用、无 TODO/空壳按钮、index.html 交付、桌面与窄屏截图、全阶段回归 | `tests/test_phase6_delivery.py` |

批次间串行：上一阶段测试通过后再进入下一阶段。独立模块（规则内核、AI、热力、SGF）可并行开发后汇入单文件。

公共 API：`window.ZenGo` — `GoEngine`、`GoAI`、`SGFCodec`、`getSnapshot`、`playCoord`、`setPreset`、`setMode`、`exportSgf`、`runMctsSync` 等。

## 阶段勾选

- [x] 阶段 1 — `python -B tests/test_phase1_rules.py`
- [x] 阶段 2 — `python -B tests/test_phase2_mcts.py`
- [x] 阶段 3 — `python -B tests/test_phase3_ui.py`
- [x] 阶段 4 — `python -B tests/test_phase4_heatmap.py`
- [x] 阶段 5 — `python -B tests/test_phase5_sgf.py`
- [x] 阶段 6 — `python -B tests/test_phase6_delivery.py`
