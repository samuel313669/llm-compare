# ML Playground · 分阶段实施与测试记录

最终交付物：项目根目录下的单文件 `ml-playground.html`（纯 HTML + CSS + Canvas 2D + 原生 JavaScript，零外部依赖）。

## 阶段划分

| 阶段 | 范围 | 验证方式 | 证据 |
| --- | --- | --- | --- |
| Phase 1 | 页面骨架、高清方形画布、5 套数据集生成、噪声/样本数滑块、4 类画笔与橡皮擦、80/20 训练测试划分、清空/随机重置 | `tests/test_phase1.py` | `artifacts/phase1-*.png`、`artifacts/phase1-test.log` |
| Phase 2 | 概率置信度渐变等高线场引擎、KNN（K 1..25、欧氏/曼哈顿、K 误差曲线）、K-Means（K 2..6、Step/自动收敛、质心动画、Voronoi、SSE 曲线）、监控卡片、原理口诀卡 | `tests/test_phase2.py` | `artifacts/phase2-*.png`、`artifacts/phase2-test.log` |
| Phase 3 | CART（Gini/Entropy、Max Depth 1..8、轴对齐边界、右侧真实树拓扑 SVG）、逻辑回归 + 7 项特征映射（训练动画、方程、损失曲线） | `tests/test_phase3.py` | `artifacts/phase3-*.png`、`artifacts/phase3-test.log` |
| Phase 4 | MLP（1/2 隐藏层、神经元数、tanh/ReLU、学习率、L2、Adam 反向传播、开始/暂停/重置、双螺旋训练动画） | `tests/test_phase4.py` | `artifacts/phase4-*.png`、`artifacts/phase4-test.log` |
| Phase 5 | 全算法端到端回归、响应式与视觉打磨、性能优化、约束检查、最终交付 | `tests/test_phase5.py` | `artifacts/phase5-*.png`、`artifacts/phase5-test.log` |

## 代码组织（单文件内部）

1. 工具与 RNG（mulberry32 + Box–Muller）
2. 数据集生成器（双螺旋 / 双月牙 / 同心圆环 / 经典异或 / 多高斯簇）与 80/20 分层划分
3. 数学内核（KNN、K-Means、CART、Softmax 逻辑回归、MLP + Adam）
4. 场渲染引擎（网格预测 → 置信度配色 LUT → 等值线 / 决策边界 marching squares）
5. 状态机与统一 rAF 动画循环（K-Means 单步与自动收敛、逻辑回归训练、MLP 反向传播）
6. 视图层（画布、左侧参数、右侧监控 / 损失曲线 / 决策树 SVG / 原理口诀）
7. 调试观测接口 `window.__ML__`（只读快照与场数据，供自动化测试断言）

## 测试环境

- Node v22（算法原型调参，`.tmp/proto.js`）
- Python Playwright + 系统 Microsoft Edge headless（1440×900 视口，DPR=1）
- 所有截图、日志写入 `artifacts/`，临时文件写入 `.tmp/`，仅限项目目录内。

## 阶段验证记录

| 阶段 | 测试脚本 | 结果 | 日志 | 关键截图 |
| --- | --- | --- | --- | --- |
| Phase 1 | `tests/test_phase1.py` | 39 passed, 0 failed | `artifacts/phase1-test.log` | `phase1-final.png` 等 5 张 |
| Phase 2 | `tests/test_phase2.py` | 128 passed, 0 failed | `artifacts/phase2-test.log` | `phase2-knn-k1.png`、`phase2-knn-k15.png`、`phase2-kmeans-init.png`、`phase2-kmeans-converged.png`、`phase2-kmeans-blobs.png` 等 |
| Phase 3 | `tests/test_phase3.py` | 137 passed, 0 failed | `artifacts/phase3-test.log` | `phase3-cart.png`、`phase3-cart-d1.png`、`phase3-cart-d8.png`、`phase3-cart-entropy.png`、`phase3-logreg-spirals.png`、`phase3-logreg-training.png`、`phase3-logreg-circles.png`、`phase3-logreg-xor.png` 等 |
| Phase 4 | `tests/test_phase4.py` | 158 passed, 0 failed | `artifacts/phase4-test.log` | `phase4-mlp-init.png`、`phase4-mlp-training.png`、`phase4-mlp-paused.png`、`phase4-mlp-done.png`、`phase4-mlp-relu1.png`、`phase4-mlp-circles.png`、`phase4-mlp-xor.png`、`phase4-mlp-blobs.png`、`phase4-mlp-moons.png` |

### Phase 2 实现要点

- 场引擎：32 级置信度 LUT（边界米色 → 类别/簇色内芯，`smoothstep(0.03,0.55,margin)`），叠加 3 档白色置信度等高线（0.16/0.32/0.52）与 marching-squares 决策边界（白晕 + 深色描边）。
- KNN：K=1..25 训练/测试误差谱（整型坐标排序 + 数组计数投票快速求谱）、max-heap 实时预测器、L1/L2 度量切换、`试 K = 1 / 15` 快捷按钮。
- K-Means：k-means++ 初始化、单步/自动收敛、380ms 质心轨迹动画 + 动画中粗网格预渲染、收敛后以训练集多数类映射评估准确率、SSE 历史曲线。
- 视图状态：`state.lossInfo.meta` 暴露谱/SSE/迭代/质心等只读元数据供 `window.__ML__.snapshot()` 断言；切换算法时保留各自模型状态并正确恢复场与监控卡片。
- 过程修正：KNN 误差谱累加 bug（误把累计正确数当单点命中）、快捷按钮激活态 CSS、K-Means 动画/自动状态与 `lossInfo` 同步、收敛后耗时归零显示。

### Phase 3 实现要点

- **CART 决策树**：纯手写 Gini / Entropy 递归最优轴对齐切分（`buildCartTree`，阈值取相邻样本中点 `(v1+v2)/2`，节点结构 `{n, depth, counts, imp, pred, leaf, f, threshold, gain, left, right}`），Max Depth 1..8、默认 4 / Gini；叶节点输出类概率，场分辨率 148×148。
  - 损失卡片改为「误差随树深变化」深度误差谱（`cart-spectrum`）：一次构建 1..8 深度谱，绘制训练/测试误差双折线并标记当前深度；`lossInfo.meta` 暴露 `trainErr[8]/testErr[8]/bestDepth/bestErr/nodes/leaves/rootThreshold` 等。
  - 右侧「决策树拓扑」卡片由 `drawTreeUI()` 生成真实 SVG：内部节点白底圆角标注 `x₁ ≤ 0.47` 形式阈值，叶节点为类别色药丸字母，超过 3 层的子树折叠为 `字母·叶数` 虚线药丸；`window.__ML__.getTree()` 返回完整递归树对象。仅 CART 视图显示，其余算法隐藏并清空。
  - 默认双螺旋（depth 4 / Gini）实测：192 训练 / 48 测试，准确率 79.7% / 68.8%，11 节点 6 叶，根节点 `x₁ ≤ 0.47`，建树+场耗时 ~4.5ms；depth 8：100% / 95.8%，29 节点 15 叶。
- **逻辑回归 + 特征映射**：7 项可选特征 `x, y, x², y², x·y, sin(x), sin(y)`（默认 `x, y`，至少保留 1 项）；多分类 Softmax + 交叉熵 + Adam（240 轮，lr 0.15，L2 1e-4）。
  - 切换算法 / 改动特征 / 数据变更后自动开始训练：rAF 每帧推进 ≤10 步（预算 6ms），训练中以 92² 网格实时重建等高线场、准确率与方程，完成后以 140² 网格出最终场；暂停与恢复沿用全局暂停按钮，重新训练按钮重置参数后重跑。
  - 方程框 `#logEquation` 每类一行真实权重方程（如 `z_A = +0.38·x +0.09·y −10.13·x² −10.29·y² +2.77`）。
  - 实测：双螺旋仅 x,y → 63.0% / 60.4%（欠拟合，直线）；同心圆环仅 x,y → 54.2% / 45.8%，勾选 x²,y² 后 100% / 100%（CE 0.034）；经典异或仅 x,y → ≈50%，勾选 x·y 后 99.5% / 100%（CE 0.036）。
- **布局打磨**：压缩右侧监控卡片间距与损失图高度，使 1440×900 下 CART / 逻辑回归视图左右面板 `scrollHeight == clientHeight`（746px）完整容纳全部内容；较窄视口仍可面板内滚动。
- **测试**：`tests/test_phase3.py` 137 项断言覆盖 CART 场/树/误差谱/深度 1 与 8/Entropy/清空与加点重建，以及逻辑回归自动训练、损失曲线、方程、暂停恢复、特征工程（圆环 x²+y²、异或 x·y）、至少保留一项特征、探针置信度与清空重置。

### Phase 4 实现要点

- **真实 MLP + Adam 反向传播**：`sizes = [2, hidden × layers, C]`（1/2 隐藏层、每层 4–24 神经元、tanh / ReLU、学习率 0.002–0.06、L2 0–0.01）；手写前向、softmax 交叉熵、按层 delta 缓存的反向传播与 Adam（β1 0.9 / β2 0.999 / ε 1e-8，含 L2 权重衰减）全批量更新。
  - 初始化：tanh 隐藏层采用 Glorot（Xavier）缩放 `sqrt(2/(fin+fout))`、ReLU 采用 He 缩放 `sqrt(2/fin)`。Node 48 种子调参实测：旧 `sqrt(1/fin)` 有 9/48 个坏局部极小（其中多个卡在 44–51% 随机准确率），改为 Glorot 后 0 个坏解，43/48 达到训练 ≥95% 且测试 ≥90%（其余 5 个也在 92–96% / 83–92%）。
  - 训练循环：点击“开始训练”后 rAF 每帧推进最多 8 步（预算 7ms），默认 1200 步；训练中以 88² 网格实时重建等高线场、准确率、损失曲线与状态行，完成后以 140² 网格出最终场并标记“训练完成”。初始/重置后为 112² 随机场（空闲，第 0 步）。
  - 状态与按钮：`#btnMlpStart` 开始训练 / 训练中（禁用）/ 继续训练（暂停或完成后；完成后继续训练会从当前权重续训并扩展 600 步到 1800 步）；`#btnMlpPause` 在“暂停训练 / 继续训练”间切换（暂停保留会话，状态胶囊显示已暂停）；`#btnMlpReset` 重新随机初始化。全局暂停按钮同样冻结 MLP 训练。
  - 参数联动：隐藏层数 / 每层神经元 / 激活函数变更后重新随机初始化等待开始；学习率与 L2 实时写入网络并即时生效（不重置权重、不中断训练）。切换算法离开时暂停时钟，切回自动恢复训练；数据变更（预设/噪声/样本/画笔/清空/随机重置）重建为空闲随机网络，需重新点击开始训练。
  - 实测（默认双螺旋 192/48）：2×16 tanh 1200 步训练/测试 97.4% / 95.8%（CE 0.078，约 2.9s）；1×12 ReLU（训练中把 lr 调到 0.04）94.3% / 93.8%（CE 0.246）；同心圆环与经典异或 100% / 100%；4 类高斯簇 4 输出 100% / 100%；双月牙 ≥90% / 85%。
- **布局继续压缩**：学习率与 L2 改为双列 `.param-duo` 并排；压缩算法列表按钮、参数组间距与模型状态行距；至此 K-Means / KNN / CART / 逻辑回归 / MLP 五个视图在 1440×900 下左右面板 `scrollHeight == clientHeight`（746px）全部完整容纳，较窄视口仍支持面板内滚动。
- **测试**：`tests/test_phase4.py` 158 项断言覆盖初始化结构与参数量、每帧多步训练与实时场/损失、完成后 140² 最终场与收敛精度、专用暂停/继续、全局暂停、完成后续训 1800 步、重置、1 层/ReLU/神经元/学习率/L2 控件联动、圆环/异或/4 类高斯簇/双月牙、空闲加点的重建、清空/重置、切走再切回自动恢复训练，以及阶段 1–3 功能回归。

### Phase 5 实现要点与最终验收

- **响应式与视觉打磨**：
  - `@media (max-width: 680px)` 下数据集栏改为换行布局（`.dataset-bar{flex-wrap:wrap; overflow-x:visible}`、`.preset-group{flex:1 1 100%; flex-wrap:wrap}`、隐藏 `.db-divider`），390px 手机端 5 套预设分两行全部可见，不再依赖隐藏的横向滚动。
  - `@media (max-width: 1220px)`（1024px 三栏窄桌面）隐藏画笔/probe 的前缀小标签并收紧内边距，避免底部探针文字被截断；MLP 学习率/L2 标签缩短为“学习率”“L2 正则化 λ”（`title` 保留完整中英文说明）并给 `.field-label span` 加 `white-space:nowrap`，1024px 下双列参数标签保持单行不换行。
  - 1440×900 下五个算法视图左右面板仍完整容纳（746 / 746）。
- **约束与自包含检查**（`tests/test_phase5.py` 静态段）：无 `<script src>`、`<link href>`、iframe/img/媒体标签、`@import`、CSS 外链、任何 `http(s)://` URL、外部库关键字（scikit / sklearn / TensorFlow / TFJS / Chart.js / ECharts / d3 / ml5 / onnx / brain.js）、网络 API（fetch / XHR / WebSocket / importScripts）、TODO / FIXME / XXX / 占位 / 待实现 / 敬请期待 / Lorem 等残留；仅两个内联画布（`mainCanvas` + `lossChart`）、单 `<style>`、单 `<script>`，内联 JS 通过 `node --check` 语法校验。
- **交互回归**（`tests/test_phase5.py` UI 与交互段）：5 个算法视图激活态 / HUD 序号与名称 / 损失卡标题 / 口诀卡内容 / 树拓扑卡显示规则 / HUD 耗时毫秒标签全部一致；画笔切换（C 点击、D 拖动连续播撒）、橡皮擦删除、切回画笔、噪声 0.65 重生成、样本数 200 重生成与 80/20 划分、随机重置换种子、清空后空状态与预设恢复、全局暂停冻结 MLP 步数并恢复、MLP 重置回第 0 步全部通过。
- **5 算法 × 5 数据集端到端矩阵**：25 组组合全部真实运行完成（K-Means 自动收敛、KNN/CART 即时重算、逻辑回归 240 轮、MLP 1200 步反向传播），决策场网格与输出类别数正确（K-Means 144²/3；KNN 与 CART 148²、逻辑回归与 MLP 完成后 140²；多高斯簇 4 输出、其余 2 输出），全矩阵无 console/page 错误；原始结果与耗时落盘 `artifacts/phase5-matrix.json`、`artifacts/phase5-timings.json`：

| 算法 | 双螺旋 | 双月牙 | 同心圆环 | 经典异或 | 多高斯簇 |
| --- | --- | --- | --- | --- | --- |
| K-Means（K=3） | 59.4% / 52.1% | 77.1% / 81.2% | 56.2% / 54.2% | 74.5% / 75.0% | 75.0% / 75.0% |
| KNN（K=7 欧氏） | 100.0% / 97.9% | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| CART（Gini 深度 4） | 79.7% / 68.8% | 92.7% / 95.8% | 100.0% / 100.0% | 100.0% / 100.0% | 100.0% / 100.0% |
| 逻辑回归（默认 x,y） | 63.0% / 60.4% | 87.0% / 93.8% | 54.2% / 45.8% | 49.5% / 52.1% | 100.0% / 100.0% |
| MLP（2×16 tanh，1200 步） | 96.9% / 93.8% | 100.0% / 100.0% | 100.0% / 97.9% | 100.0% / 100.0% | 100.0% / 100.0% |

  > 表内为 训练集准确率 / 测试集准确率；MLP 每次重建随机初始化不同（受全局 rng 计数影响），与 Phase 4 单独调参的 97.4% / 95.8% 同属 48 种子调参验证过的收敛区间（训练 ≥95%、测试 ≥90%）。

- **实测耗时**（最终展示流程，Windows + Edge headless）：KNN 重算 18.1ms；K-Means 单步重算 0.9ms、自动收敛动画墙钟 ≈8.85s（13 步 × 380ms 轨迹动画节奏）；CART 建树 5.0ms；逻辑回归 240 轮 414ms；MLP 1200 步 ≈3.02s（完成时 140² 最终场）。
- **响应式探测**：

| 视口 | 文档横向溢出 | 画布 CSS 尺寸 | 5 套预设可见 | MLP 启动训练 |
| --- | --- | --- | --- | --- |
| 1280×800 | 无（1280/1280） | 550×550 正方形 | 是 | 正常，无 console/page 错误 |
| 1024×768 | 无（1024/1024） | 448×448 正方形 | 是（学习率/L2 标签单行） | 正常，无错误 |
| 820×1000 | 无（820/820） | 620×620 正方形 | 是 | 正常，无错误 |
| 390×844 | 无（390/390） | 359×359 正方形 | 是（换行两行全可见） | 正常，无错误 |

- **测试**：`tests/test_phase5.py` 347 项断言全部通过（静态合规 31、5 视图 UI 一致性 50、交互回归与最终展示/耗时 44、5×5 矩阵 200、响应式 22）；日志 `artifacts/phase5-test.log`。

### 最终回归总览（全部改动完成后的最终代码）

| 阶段 | 测试脚本 | 断言结果 | 日志 |
| --- | --- | --- | --- |
| Phase 1 | `tests/test_phase1.py` | 39 passed, 0 failed | `artifacts/phase1-test.log` |
| Phase 2 | `tests/test_phase2.py` | 128 passed, 0 failed | `artifacts/phase2-test.log` |
| Phase 3 | `tests/test_phase3.py` | 137 passed, 0 failed | `artifacts/phase3-test.log` |
| Phase 4 | `tests/test_phase4.py` | 158 passed, 0 failed | `artifacts/phase4-test.log` |
| Phase 5 | `tests/test_phase5.py` | 347 passed, 0 failed | `artifacts/phase5-test.log` |
| **合计** | — | **809 passed, 0 failed** | — |

最终展示截图（1440×900）：`artifacts/phase5-final-knn.png`、`phase5-final-kmeans.png`、`phase5-final-cart.png`、`phase5-final-logreg.png`、`phase5-final-mlp.png`；响应式截图：`artifacts/phase5-resp-1280.png`、`phase5-resp-1024.png`、`phase5-resp-820.png`、`phase5-resp-390.png` 及 `phase5-probe-*.png`。最终交付文件：项目根目录 `ml-playground.html`（单文件、零外部依赖）。