# EpiSim SEIR 分阶段实施计划

依据 `docs/plan.md` 拆分为 5 个可独立验证阶段。每阶段完成后必须构建 `index.html` 并跑对应测试，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零 CDN / 零外链）
- 开发拆分：`src/` 源码，由 `python -B tools/build.py` 内联生成
- 测试：`tests/test_phaseN.py`，日志与截图写入 `artifacts/`
- 探测句柄：`window.EpiSim` / `window.EpiSimAPI`
- 临时产物仅写入本项目 `.tmp/` 与 `artifacts/`

## 阶段 1 — 二维城市 ABM 沙盘与医院床位

对应 plan.md 第一节。

- [x] 指挥大屏壳层：顶栏、KPI 条、城市画布、图例
- [x] 多场所城市拓扑：居民社区、中央枢纽/商圈、校园、医院与 ICU
- [x] ≥600 名市民：家庭归属、通勤目标、差异化活动节律
- [x] 健康状态机 S/E/I/H/R/D 与视觉编码；悬停/点击查看个体
- [x] 接触传染闪光连线、感染者传播半径波纹、重症转运位移
- [x] 病床占用槽位矩阵；溢出等候与过载红色脉冲
- [x] 打开即以默认中等传播场景自动推演

验证：`python -B tools/build.py` 后 `python -B tests/test_phase1.py`

## 阶段 2 — RK4 理论 ODE 与监测仪表盘

对应 plan.md 第二节。

- [x] 内置 RK4 四阶求解器积分 SEIR（含 H/D）
- [x] 空间仿真实线 vs ODE 虚线双轨对照
- [x] S/E/I/R/D 堆叠面积图
- [x] 现存感染与 ICU 需求曲线 + 医疗承载上限虚线
- [x] 实时 Rt 数值与趋势折线，标注 Rt=1.0 临界红线
- [x] KPI：天数、累计感染率、活跃病例、床位占用、病亡、经济活力

验证：`python -B tools/build.py` 后 `python -B tests/test_phase2.py`

## 阶段 3 — 五大防疫政策杠杆

对应 plan.md 第三节。每项必须真实作用于个体行为与接触传播。

- [x] 全民口罩令：降低近距离传播概率，轻微经济成本
- [x] 枢纽限流与停学：削减跨区通勤与超级传播，折损经济
- [x] 流调追踪与居家隔离：检出后隔离密接潜伏者与传染者
- [x] 分阶段疫苗接种：按日接种率转化免疫，区分防感染/防重症
- [x] 应急扩容床位：抬高 ICU 挤兑阈值

验证：`python -B tools/build.py` 后 `python -B tests/test_phase3.py`

## 阶段 4 — 情景预设与压平曲线对比

对应 plan.md 第四节。

- [x] 四套预设：无干预 / 温和阶梯 / 精准流调+疫苗 / 严格封控
- [x] 暂停/继续、1×/2×/4× 倍速、一键重置
- [x] 锁定当前结果作为幽灵基准曲线
- [x] 双栏雷达/对比卡：公卫收益 vs 社会经济成本

验证：`python -B tools/build.py` 后 `python -B tests/test_phase4.py`

## 阶段 5 — 全屏自适应与交付打磨

对应 plan.md 界面规范。

- [x] 1280 / 1600 / 1920 无横向溢出、主布局铺满
- [x] 零外部依赖、零 TODO / 空壳按钮
- [x] 单文件 `index.html` 全量回归

验证：`python -B tools/build.py` 后 `python -B tests/test_phase5.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `python -B tools/build.py` + `python -B tests/test_phase1.py` | 通过（21/21） |
| Phase 2 | `python -B tests/test_phase2.py` | 通过（11/11） |
| Phase 3 | `python -B tests/test_phase3.py` | 通过（7/7） |
| Phase 4 | `python -B tests/test_phase4.py` | 通过（12/12） |
| Phase 5 | `python -B tests/test_phase5.py` | 通过（14/14） |
