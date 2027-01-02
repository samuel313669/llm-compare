# MedScan MPR 分阶段实施计划

依据 `docs/plan.md` 拆分为 5 个可独立验证阶段。每阶段完成后必须构建 `index.html` 并跑对应测试，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零 CDN / 零外链）
- 开发拆分：`src/` 源码，由 `python -B tools/build.py` 内联生成
- 测试：`tests/test_phaseN.py`，日志与截图写入 `artifacts/`
- 探测句柄：`window.MedScan`
- 临时产物仅写入本项目 `.tmp/` 与 `artifacts/`

## 阶段 1 — 暗室 UI 框架与程序化 HU 体数据

对应 plan.md 第一节与第五节壳层。

- [x] 深石墨暗室阅片布局：工具栏、2×2 四联视窗、状态栏
- [x] 胸部高分辨 CT / 颅脑 CT 两套 Int16Array HU 体素（≥128×128×96）
- [x] 真实 HU 标尺：空气 / 肺 / 脂肪 / 水 / 软组织 / 皮质骨
- [x] 胸部解剖：气管支气管、肺实质与血管、纵隔心脏、肋骨、胸椎、脂肪与胸壁
- [x] 颅脑解剖：颅骨内外板、头皮脂肪、脑室、灰白质、钙化脉络丛
- [x] 模拟病灶（实性结节、GGO、钙化、出血、腔隙）与「重置新病例」
- [x] 异步体素构建，不阻塞主线程
- [x] 默认胸部 + 肺窗

验证：`python -B tools/build.py` 后 `python -B tests/test_phase1.py`

## 阶段 2 — 四联 MPR 与同步定位十字线

对应 plan.md 第二节。

- [x] 轴位 / 矢状 / 冠状正交切片实时重建
- [x] 十字线点击拖拽双向同步，三维切面框线联动
- [x] 各视窗滚轮逐层翻片
- [x] DICOM 风格角标：层号、层厚、XYZ、A/P/L/R/S/I
- [x] 十字线青 / 品红 / 琥珀方位配色

验证：`python -B tests/test_phase2.py`

## 阶段 3 — 窗宽窗位与阅片测量工具

对应 plan.md 第三节。

- [x] 右键或调窗工具拖拽：横向 WW、纵向 WL，线性 HU→灰阶
- [x] 肺窗 / 纵隔窗 / 骨窗 / 脑窗预设
- [x] 实时灰阶直方图与窗斜坡指示线
- [x] 卡尺测距（mm），多条保留与清空
- [x] HU 探针：HU、组织推断、3×3 ROI 均值与标准差

验证：`python -B tests/test_phase3.py`

## 阶段 4 — 结节检出阅片考核

对应 plan.md 第四节。

- [x] 诊断考核模式隐藏病灶提示
- [x] 切片标记作答
- [x] 提交报告：三维距离匹配、命中率、漏诊 / 误报、敏感度
- [x] 点击报告条目跳转十字线并揭示直径与 HU 特征

验证：`python -B tests/test_phase4.py`

## 阶段 5 — 三维 MIP / 体绘制与交付打磨

对应 plan.md 第二节三维窗与第五节交互规范。

- [x] 右下角 MIP 与半透明体渲染，拖拽旋转
- [x] 叠加当前三正交切面三维框线
- [x] 全屏自适应、无溢出、交互即时
- [x] 单文件 `index.html` 全量回归

验证：`python -B tests/test_phase5.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `python -B tools/build.py` + `python -B tests/test_phase1.py` | 通过（28/28） |
| Phase 2 | `python -B tests/test_phase2.py` | 通过（9/9） |
| Phase 3 | `python -B tests/test_phase3.py` | 通过（11/11） |
| Phase 4 | `python -B tests/test_phase4.py` | 通过（7/7） |
| Phase 5 | `python -B tests/test_phase5.py` | 通过（24/24） |
