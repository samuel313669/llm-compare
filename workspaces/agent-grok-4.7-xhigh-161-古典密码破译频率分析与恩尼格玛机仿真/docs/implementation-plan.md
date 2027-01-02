# CipherLab Enigma 分阶段实施计划

依据 `docs/plan.md` 拆分为 3 个阶段。每阶段完成后执行对应测试，日志与截图写入 `artifacts/`，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零外部依赖）
- 开发拆分：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，由 `scripts/build.mjs` 内联生成
- 测试：`tests/phase1_engine.test.mjs`（Node 引擎单测）、`tests/phase2_browser.py` / `tests/phase3_browser.py`（Playwright）

## Phase 1 — 恩尼格玛 M3 引擎与古典统计内核

- [x] 史实转子 I–V 接线与缺口 `Q/E/V/J/Z`，反射器 UKW-B / UKW-C
- [x] 环设定、窗位、接线板双向互换
- [x] 中间转子双步进：I-II-III 自 `A-D-V` 连续敲击 → `A-E-W` → `B-F-X`
- [x] 已知向量：`AAAAA` → `BDZGO`，`HELLOWORLD` → `ILBDAAMTAZ`
- [x] 加解密对称、反射器禁止自加密、电流路径逐步追踪
- [x] IC、卡西斯基、维吉尼亚周期 IC（1–12）、凯撒卡方试算
- [x] 验收：`node tests/phase1_engine.test.mjs`（15/15 通过）

## Phase 2 — 模式一 UI（恩尼格玛机仿真）

- [x] 双页签骨架；默认加载就绪态 Enigma M3
- [x] 转子型号 / 环设定 / 窗位 / 反射器配置
- [x] 交互接线板（最多 13 对）、预设与清空
- [x] QWERTY 键盘、钨丝灯泡板、Web Audio 机械咔哒声
- [x] SVG 电流路径逐段追踪并标注映射字母；高亮「不可自加密」
- [x] 明文/密文纸带、归位回译、批量加密抽屉、内置截获演练题
- [x] 暴露 `window.__CIPHERLAB__` 供自动化探测
- [x] 验收：`node scripts/build.mjs` + `python -B tests/phase2_browser.py`（25/25 通过）

## Phase 3 — 模式二频率分析台与全量 E2E

- [x] 4 道分级悬案密文（凯撒 / 维吉尼亚 / 单表置换 / Enigma 截获）
- [x] IC 仪表对照 `0.0667` 与 `0.0385`
- [x] 维吉尼亚 1–12 平均 IC 柱状排行与分栏频次切片、卡西斯基
- [x] 双柱频率图、凯撒滑块、26 字母置换表、实时染色译文
- [x] 撤销、重置、自动移位试算、频率一键建议、提示与答案校验弹窗
- [x] 导出 / 复制按钮真实生效
- [x] 验收：`python -B tests/phase3_browser.py`（全部通过）

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_engine.test.mjs` | 通过（15/15） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_browser.py` | 通过（25/25） |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |
