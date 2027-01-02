# HanziOrigin Studio 分阶段实施计划

依据 `docs/plan.md` 拆分为 4 个阶段；每阶段完成后执行对应测试并留存 `artifacts/logs`，再进入下一阶段。

## 交付形态

- 最终：`index.html`（单文件自包含，无外部库/CDN/外链纹理）
- 开发：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，`scripts/build.mjs` 内联生成
- 测试：`tests/phase1_morph.test.mjs`（字形插值引擎）、`tests/phase2_museum.py`（博物馆 UI）、`tests/phase3_studio.py`（临摹台笔墨）、`tests/phase4_export.py`（印章/导出 E2E）
- 探测句柄：`window.HanziStudio`（只读状态供 Playwright）

## Phase 1 — 五体矢量字库与重采样 morph 内核

- 24+ 经典汉字 × 甲骨文/金文/小篆/隶书/楷书结构化笔画点列
- 弧长重采样、时代插值、`buildRibbonPath` 可变宽 SVG 轮廓
- 验收：`node tests/phase1_morph.test.mjs`

## Phase 2 — 字源博物馆展陈 UI

- 双模式页签、六书/难度筛选、时间轴滑块与自动演进、五体对照条、字源解说卡、「载入临摹台」
- 验收：`node scripts/build.mjs` + `python -B tests/phase2_museum.py`

## Phase 3 — 宣纸纹理与毛笔物理临摹台

- 程序化宣纸、狼/羊/兼毫、墨浓度与砚台墨量、米/九宫/回宫格、范字描红、撤销重做、Web Audio
- 验收：`python -B tests/phase3_studio.py`

## Phase 4 — 篆刻印章、落款题跋与 2× PNG 导出

- 朱白文闲章、多印叠盖、纸色主题、笔顺动效、高清导出
- 验收：`python -B tests/phase4_export.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_morph.test.mjs` | 通过（7/7） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_museum.py` | 通过 |
| Phase 3 | `python -B tests/phase3_studio.py` | 通过 |
| Phase 4 | `python -B tests/phase4_export.py` | 通过 |