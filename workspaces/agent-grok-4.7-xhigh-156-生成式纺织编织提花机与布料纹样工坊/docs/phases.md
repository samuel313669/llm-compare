# LoomWeaver Craft 分阶段实施计划

依据 `docs/plan.md` 拆分为四个可独立验证的阶段。每阶段完成后必须跑对应测试，通过后再进入下一阶段。

交付物：完全自包含的单文件 `index.html`（零 CDN、零外部纹理/字体）。开发源码位于 `src/`，由 `build.mjs` 打包。

测试入口：

```text
node build.mjs
python -B tests/test_phaseN.py
```

临时产物仅写入本项目 `artifacts/` 与 `.tmp/`。

## Phase 1 — 四象限织造内核与组织图编辑器

- [x] 经/纬/综框/踏脚尺寸可调（综框、踏脚 2–16）
- [x] 标准四象限：穿综、捆综、踏脚、组织图，实时布尔公式生成 Drawdown
- [x] 左键涂抹、右键擦除；组织图只读并由矩阵运算生成
- [x] 亚麻织坊视觉壳层，默认载入经典织物
- [x] 调试钩子 `window.__lw`

验证：`python -B tests/test_phase1.py`

## Phase 2 — 编辑工具箱与经纬色序

- [x] 镜像对称画笔、经/纬循环平移、上下/左右翻转、经纬反相、随机提花
- [x] 浮长安全检测与暖橙高亮
- [x] 经纱/纬纱配色条，单根涂色与周期条纹填充

验证：`python -B tests/test_phase2.py`

## Phase 3 — 写实纱线微距布料渲染

- [x] 双股螺旋捻度、毛羽、拱起弯曲、交叉接触软阴影
- [x] 1×–6× 无级缩放；粗细 / 密疏 / 捻度 / 光影四滑块
- [x] 全景平铺 / 微距织孔 / 循环边界网格

验证：`python -B tests/test_phase3.py`

## Phase 4 — 预设、逐梭演示、统计与导出

- [x] 六套真实织谱：平纹、2/2 斜纹、五枚二飞缎、千鸟格、苏格兰格、云锦提花
- [x] 逐梭动画、速度、木梭音效
- [x] 工艺仪表卡
- [x] 无缝 PNG、工艺单 PNG/SVG、JSON 工程导入导出

验证：`python -B tests/test_phase4.py`
