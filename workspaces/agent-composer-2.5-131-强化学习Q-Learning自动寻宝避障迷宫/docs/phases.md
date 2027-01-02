# 分阶段实施计划（对照 docs/plan.md）

## 阶段 1 — 网格世界与表格型 TD 引擎
- 四套预设地图、`GridWorld` 物理（墙/悬崖/冰面/金币/守卫）
- `TabularAgent` Q-Learning / SARSA 更新、`Brain` 训练循环
- **验收**：`node tests/phase1-engine.mjs`

## 阶段 2 — Canvas 可视化与训练主循环
- 四向 Q 三角热力、策略箭头、双脑对照画布
- 回合奖励/步数曲线、HUD、工具栏与超参数
- **验收**：`node tests/phase2-browser.mjs`