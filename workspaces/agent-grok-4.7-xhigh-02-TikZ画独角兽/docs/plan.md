请在一个单文件 HTML 中，使用纯手写内联 SVG（模仿 TikZ 矢量绘图的精致线条与几何美感，不使用外部图片），绘制一只优雅奔跑的独角兽。

要求：
1. 解剖比例协调：头部、长颈、螺旋独角、飘逸鬃毛、躯干、四肢奔跑姿态与尾巴清晰自然。
2. 风格精致：采用渐变色填充与细腻的矢量描边，并添加星空/彩虹光晕等点缀元素。
3. 附加要求：请先简短规划各部位的坐标区块，再输出完整且可直接在浏览器打开查看的 HTML 代码。

---

## 实施计划

交付物：`index.html`（单文件、内联 SVG、可直接用浏览器打开）。  
坐标契约：`docs/coordinates.md`。  
验证：`python tests/verify_unicorn.py --stage N`，阶段 N 通过后才进入 N+1。

### 阶段 0 — 坐标规划与页面骨架
- [x] 写出各部位坐标区块与共享锚点（`docs/coordinates.md`）
- [x] 建立单文件 HTML 骨架：居中画布、`viewBox`、图层分组、无外部资源
- [x] 运行 `python tests/verify_unicorn.py --stage 0`

### 阶段 1 — 星空、TikZ 框架与彩虹光晕
- [x] 深空渐变、星点/星座、细线几何框架
- [x] 彩虹光晕与奔跑方向的柔光轨迹
- [x] 运行 `python tests/verify_unicorn.py --stage 1`

### 阶段 2 — 躯干、长颈与头部
- [x] 按锚点绘制躯干、拱颈、头部与耳
- [x] 解剖比例协调，头颈与躯干无缝衔接
- [x] 运行 `python tests/verify_unicorn.py --stage 2`

### 阶段 3 — 独角、鬃毛、尾巴与四肢
- [x] 螺旋独角、飘逸鬃毛、尾巴、四条奔跑姿态的腿（独立模块可并行）
- [x] 各部位落在规划区块内，奔跑姿态清晰
- [x] 运行 `python tests/verify_unicorn.py --stage 3`

### 阶段 4 — 精致风格与整体验收
- [x] 渐变填充、细腻描边、高光阴影、星芒点缀
- [x] 浏览器打开目视检查构图与解剖
- [x] 运行 `python tests/verify_unicorn.py --stage 4`
