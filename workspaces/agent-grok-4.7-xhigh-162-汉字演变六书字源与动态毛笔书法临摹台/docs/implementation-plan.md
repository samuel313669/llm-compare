# HanziOrigin Studio 分阶段实施计划

依据 `docs/plan.md` 拆分为 4 个阶段。每阶段完成后执行对应测试，日志与截图写入 `artifacts/`，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零外部依赖 / CDN / 外链纹理）
- 开发拆分：`src/shell.html`、`src/app.css`、`src/core.js`、`src/app.js`，由 `scripts/build.mjs` 内联生成
- 测试：`tests/phase1_morph.test.mjs`、`tests/phase2_museum.py`、`tests/phase3_studio.py`、`tests/phase4_export.py`
- 探测句柄：`window.HanziStudio`

## Phase 1 — 五体矢量字库与重采样 morph 内核

- [x] 24 经典汉字 × 甲骨文 / 金文 / 小篆 / 隶书 / 楷书结构化笔画
- [x] 弧长重采样、时代插值、可变宽 SVG 轮廓
- [x] 验收：`node tests/phase1_morph.test.mjs`（8/8 通过）

## Phase 2 — 字源博物馆展陈 UI

- [x] 双模式页签、六书 / 难度筛选、时间轴与自动演进、五体对照条、字源解说卡、「载入临摹台」
- [x] 验收：`node scripts/build.mjs` + `python -B tests/phase2_museum.py`（全部通过）

## Phase 3 — 宣纸纹理与毛笔物理临摹台

- [x] 程序化宣纸、狼 / 羊 / 兼毫、墨浓度与砚台墨量、米 / 九宫 / 回宫格、范字描红、撤销重做、Web Audio
- [x] 验收：`python -B tests/phase3_studio.py`（全部通过）

## Phase 4 — 篆刻印章、落款题跋与 2× PNG 导出

- [x] 朱白文闲章、多印叠盖、纸色主题、笔顺动效、高清导出
- [x] 验收：`python -B tests/phase4_export.py`（全部通过）

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node tests/phase1_morph.test.mjs` | 通过（8/8） |
| Phase 2 | `node scripts/build.mjs` + `python -B tests/phase2_museum.py` | 通过 |
| Phase 3 | `python -B tests/phase3_studio.py` | 通过 |
| Phase 4 | `python -B tests/phase4_export.py` | 通过 |
