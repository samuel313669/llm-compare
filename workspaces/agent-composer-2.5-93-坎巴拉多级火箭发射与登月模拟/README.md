# MiniKSP · 坎巴拉多级火箭发射与登月模拟

自包含单页 [`MiniKSP.html`](./MiniKSP.html)：VAB 拼装、2D 地月轨道物理、开普勒星图与登月任务。

需求说明见 [`docs/plan.md`](./docs/plan.md)，分阶段验收见 [`docs/stages.md`](./docs/stages.md)。

```text
python -B tests/test_phase1_vab.py
python -B tests/test_phase2_flight.py
python -B tests/test_phase3_map.py
python -B tests/test_phase4_mission.py
```