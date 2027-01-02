# ML Playground — 分阶段实施（对应 docs/plan.md）

交付物：项目根目录 `ml-playground.html`（纯 HTML + CSS + Canvas + 原生 JavaScript，零外部依赖）。

| 阶段 | 范围 | 验证 |
| --- | --- | --- |
| Phase 1 | 页面骨架、方形画布、5 套数据集、噪声/样本数、4 类画笔与橡皮擦、80/20 划分、清空/随机重置 | `python -B tests/test_phase1.py` |
| Phase 2 | 置信度等高线场、KNN、K-Means（Step/自动收敛、SSE）、监控卡片 | `python -B tests/test_phase2.py` |
| Phase 3 | CART（Gini/Entropy、树拓扑 SVG）、逻辑回归 + 特征映射 | `python -B tests/test_phase3.py` |
| Phase 4 | MLP（Adam、训练动画、暂停/重置） | `python -B tests/test_phase4.py` |
| Phase 5 | 5×5 端到端矩阵、响应式、静态合规 | `python -B tests/test_phase5.py` |

测试截图与日志写入 `artifacts/`，临时文件写入 `.tmp/`。