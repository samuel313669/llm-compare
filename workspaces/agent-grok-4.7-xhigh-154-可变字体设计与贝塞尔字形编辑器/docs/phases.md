# GlyphForge Type 分阶段实施计划

依据 `docs/plan.md` 拆分为四个可独立验证的阶段。每阶段完成后必须跑对应测试，通过后再进入下一阶段。

交付物：完全自包含的单文件 `glyphforge.html`（零 CDN、零外部字体/图片）。开发源码位于 `src/`，由 `build.mjs` 打包。

测试入口：

```text
node build.mjs
python -B tests/test_phaseN.py
```

临时产物仅写入本项目 `artifacts/` 与 `.tmp/`。

## Phase 1 — 几何内核、内置字形与铸造厂工作台

- [x] 三次贝塞尔数据模型、路径生成、evenodd / nonzero 填充
- [x] 至少 20 个手工控制点字形母版（含字怀轮廓）
- [x] 瑞士铸造厂工作台 UI：暖白绘图纸 `#f6f4ef`、字形缩略栏、度量参考线
- [x] 默认载入可编辑字形 `R`，编辑画布与瀑布流画布可见
- [x] 调试钩子 `window.__gf` / `window.GlyphForge`

验证：`python -B tests/test_phase1.py`

## Phase 2 — 节点编辑、字怀校验与撤销重做

- [x] 锚点 / 控制柄拖拽；平滑节点共线联动；尖角节点独立；双击切换
- [x] 曲线段加點、删除、框选平移、方向键微调、网格吸附
- [x] Undo / Redo 栈
- [x] 环绕方向指示与反转、曲率梳、极值点提醒
- [x] LSB / RSB / Advance 拖拽与数值、自动居中

验证：`python -B tests/test_phase2.py`

## Phase 3 — 三轴插值与实时瀑布流

- [x] Weight × Width × Slant 同构插值，对比度 / 过冲 / 斜体重心修正
- [x] 预设、二维设计空间靶盘、呼吸轴动画
- [x] 多字号瀑布流，完全基于字形库贝塞尔路径
- [x] 实心 / 线框 / 控制柄叠显 / 字怀反显 / 度量边框

验证：`python -B tests/test_phase3.py`

## Phase 4 — 字偶距、导出与工程完成度

- [x] 字偶对测试台：快捷对、自定义输入、滑块与拖拽第二字
- [x] 单字 SVG、样张图谱 SVG、复制 path `d`、JSON 工程导入导出
- [x] 深色蓝图模式、新建 / 复制 / 重置 / 参考底稿
- [x] 零 TODO、零空壳按钮、零 NaN

验证：`python -B tests/test_phase4.py`
