# CipherLab Enigma 分阶段实施计划

依据 `docs/plan.md` 拆分为 3 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 引擎单测）、`tests/phase2_browser.py` / `tests/phase3_browser.py`（Playwright E2E）

## Phase 1 — 恩尼格玛 M3 引擎与古典统计内核

- 史实转子 I–V、UKW-B/C、接线板、双步进（A-D-V → A-E-W → B-F-X）
- 加解密对称性、反射器禁止自加密
- IC、卡西斯基、维吉尼亚周期 IC、凯撒卡方试算
- 验收：`node tests/phase1_engine.test.mjs`

## Phase 2 — 模式一 UI（恩尼格玛机仿真）

- 双页签骨架、转子/环/窗位、接线板、键盘灯泡、电流路径 SVG、纸带与回译
- 暴露 `window.__CIPHERLAB__` 供自动化探测
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`

## Phase 3 — 模式二频率分析台与全量 E2E

- 四道悬案、IC 仪表、维吉尼亚 1–12 柱、频率图与置换表、校验弹窗
- 验收：`python -B tests/phase3_browser.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（7/7） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |