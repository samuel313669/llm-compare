# OSKernel Lab 分阶段实施计划

依据 `docs/plan.md` 拆分为 3 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 引擎单测）、`tests/phase2_browser.py` / `tests/phase3_browser.py`（Playwright E2E）

## Phase 1 — 调度五算法、银行家、分页置换与 TLB 步进引擎

- `ScheduleEngine`：FCFS / SJF / SRTF / RR(q) / MLFQ(三级反馈)
- 指标：平均周转/等待/带权周转、CPU 利用率、上下文切换
- `BankerEngine`：安全序列检测、资源请求试算
- `PagingEngine`：FIFO / LRU / OPT 逐步仿真、EMAT、TLB/页表步进
- 验收：`node tests/phase1_engine.test.mjs`

## Phase 2 — 实验室一 UI（进程表、甘特图、算法对比、银行家）

- 顶部标签、可编辑进程表、甘特动画/瞬算、全算法柱状对比、银行家矩阵交互
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`

## Phase 3 — 实验室二 UI 与全量 E2E

- 引用串、Belady 高亮、三算法矩阵、地址转换动画、帧数/TLB 调节
- 验收：`python -B tests/phase3_browser.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（12/12） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |