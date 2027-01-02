# SliceFlow 3D · 分阶段实施与验收计划

依据 `docs/plan.md` 的三项核心要求，拆分为 4 个阶段推进；每个阶段必须完成测试并留存日志/截图后，才进入下一阶段。
所有代码、测试、截图、日志与临时文件均写入本项目目录内（临时产物位于 `.tmp/`，过程产物位于 `artifacts/`）。

| 阶段 | 内容 | 主要文件 | 验收方式与产物 |
| --- | --- | --- | --- |
| Phase 1 | 几何与模型层：2D 多边形工具（面积/方向/自交检测/等距偏移/扫描线裁剪）、4 个内置工业模型（安装支架、扭转花瓶、阶梯金字塔、渐开线齿轮）、手绘截面拉伸模型 | `src/js/geometry.js`、`tests/phase1.test.mjs` | Node 单元测试：多边形算法、偏移鲁棒性、4 模型多层截面闭合/无自交/床面范围、手绘模型壁厚与校验；日志 `artifacts/logs/phase1-test.log` |
| Phase 2 | 切片引擎与 G-Code 层：逐层截面、内外壁多圈偏移、顶/底实心层、Grid/Honeycomb/Triangles 填充裁剪、G-Code 生成、解析器、耗时/耗材统计 | `src/js/gcode.js`、`src/js/slicer.js`、`tests/phase2.test.mjs` | Node 单元测试：层数、路径分类、填充图案与密度单调性、E 累计、坐标合法、解析回读一致、耗时/重量合理性；样例 `.gcode` 输出至 `artifacts/gcode/`；日志 `artifacts/logs/phase2-test.log` |
| Phase 3 | 应用界面 + Three.js 视口：模板/CSS、左侧参数与 G-Code 实时高亮面板、热床与喷头、走刀动画、双滑块、手绘弹窗、G-Code 编辑与下载 | `src/template.html`、`src/styles.css`、`src/js/viewport.js`、`src/js/app.js`、`build.mjs` → `SliceFlow3D.html` | Playwright E2E：零控制台报错、4 模型切换重切片、参数联动、手绘建模、G-Code 编辑、下载、双滑块/倍速/播放；截图 `artifacts/screenshots/phase3-*.png`；日志 `artifacts/logs/phase3-e2e.log` |
| Phase 4 | 全量回归与交付：跨模型/图案/参数矩阵回归、视觉走查、交互复检、发布与最终交付 | `tests/phase4.e2e.py`、`SliceFlow3D.html` | 全量 E2E 通过 + 各模型/图案/剖面截图；日志 `artifacts/logs/phase4-e2e.log`；交付单文件 HTML |

## 阶段状态

- [x] Phase 1 — `node --test tests/phase1.test.mjs` 17/17 通过（日志 `artifacts/logs/phase1-test.log`）
- [x] Phase 2 — `node --test tests/phase2.test.mjs` 12/12 通过（日志 `artifacts/logs/phase2-test.log`；样例 G-Code 见 `artifacts/gcode/`）
- [x] Phase 3 — `python tests/phase3.e2e.py` 73/73 通过（日志 `artifacts/logs/phase3-e2e.log`；截图 `artifacts/screenshots/phase3-01-initial.png` … `phase3-13-final-bracket.png`；Playwright headless Chromium + SwiftShader 下零 console error / pageerror）
- [x] Phase 4 — `python tests/phase4.e2e.py` 111/111 通过（日志 `artifacts/logs/phase4-e2e.log`；截图 `artifacts/screenshots/phase4-cutaway-*.png`、`phase4-params-*.png`、`phase4-draw-bowtie.png`、`phase4-final.png`）；回归复跑 Phase 1（17/17）、Phase 2（12/12）、Phase 3（73/73）全部通过

> 说明：Phase 2 的 Honeycomb 实现采用逐格闭合六边形环并裁剪到填充区域（等效单墙网络总挤出长度按 `R = 4·lw/(√3·density)` 标定，与 Grid/Triangles 同密度误差 ≤1.2%），再由 0.05mm 顶点量化串链合并为少量长走刀轨迹；G-Code 校验器支持 `G28 X Y` 这类裸轴标志。
>
> Phase 3 说明：`build.mjs` 将 `template.html` + `styles.css` + 5 个 ES 模块（geometry / gcode / slicer / viewport / app）合并为单文件 `SliceFlow3D.html`（Three.js r170 经 importmap 固定从 jsDelivr 引入，含 OrbitControls 与 RoomEnvironment）。视口走刀采用自定义 GLSL 带状几何：外壁橙 / 内壁黄 / 填充绿 / 当前层未走完部分青色幽灵预览，空移为半透明天蓝细线（深度写入避免多层叠加成雾，可一键开关）。OrbitControls 0.170 在构造时缓存 `camera.up` 四元数，因此俯视预设不翻转 `camera.up`，而是把 `minPolarAngle` 放宽到 1e-4 并给相机一个极小 +Z 偏移，使俯视严格垂直且可平滑切回等轴测。
>
> Phase 4 说明：全量回归覆盖 4 模型 × 3 图案矩阵（层数 / 行数 / 路径缓冲 / 头部 / 中间稀疏层填充方向签名 / 填充长度与耗时耗材标定）、重载与精细参数极值（齿轮 0.8mm/4圈/60%/240°C/120mm/s → 25 层 46,407 行；金字塔 0.2mm/1圈/10%/180°C/30mm/s/三角格 → 320 层 21,220 行）、速度/密度/壁圈单调性、keepView 重切片保持层内进度、OrbitControls 拖拽+滚轮缩放及预设回位、Space/Esc 快捷键、20x 播到结尾自动停止、手绘自交蝴蝶结多边形拦截、手工编辑 G-Code 后下载字节一致与自动恢复。回归中发现并修复：OrbitControls 阻尼惯性在用户拖拽后残留会干扰相机预设，`setCameraPreset()` 现先关闭阻尼执行一次 `update()` 清空惯性再启动预设补间。最终单文件 `SliceFlow3D.html`（183,014 字节）已发布为在线网页（app_17mhwcmcf6f）。