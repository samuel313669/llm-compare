# 3D 曼德尔球分形雕塑 · 分阶段实施计划（依据 docs/plan.md）

> 交付物：项目根目录单文件 `mandelbulb.html`（纯原生 WebGL + GLSL Raymarching，零外部依赖）
> 约束：所有代码 / 测试 / 截图 / 日志 / 临时文件只写入本项目目录；临时产物放 `.tmp/`，截图与报告放 `artifacts/`，测试脚本放 `tests/`。

## 需求对照（docs/plan.md）

| 编号 | 需求 | 落地阶段 |
| --- | --- | --- |
| R1 | 单文件 HTML，纯原生 WebGL + GLSL Raymarching | S1 |
| R2 | 球坐标幂次的 3D Mandelbulb 距离估计场 + Raymarching | S2 |
| R3 | 精细法线估算 | S2 |
| R4 | 柔和环境光遮蔽 AO | S3 |
| R5 | 轨道陷阱染色（Orbit Trap Coloring） | S3 |
| R6 | 异星圣殿 / 珊瑚化石般的立体光影质感 | S3 |
| R7 | 鼠标拖拽 360° 环绕旋转 | S4 |
| R8 | 滚轮拉近深入分形峡谷内部 | S4 |
| R9 | Power 滑块 2.0 → 12.0，默认 8.0 | S4 |
| R10 | 「自动呼吸变形动画」开关 | S4 |

## 阶段与验收门槛

### Stage 0 · 测试环境探针
- 确认 Playwright + Chromium 可创建 WebGL2 上下文并截图。
- 产出：`artifacts/stage0-env.txt`。
- 门槛：GPU 直通 Chromium（RTX 4080 / D3D11）与 SwiftShader 均可 WebGL2。

### Stage 1 · 单文件 HTML 骨架 + WebGL 启动 + 背景
- 全屏 canvas、控制面板 DOM/CSS（暗色玻璃拟态 + 金铜/珊瑚/青色点缀）、WebGL 初始化、着色器编译、全屏三角形、程序化星空/星云背景、resize + DPR、加载态、WebGL 不可用兜底。
- 产出：`mandelbulb.html`、`tests/_pw.py`、`tests/test_stage1.py`、`artifacts/stage1_*.png`。
- 门槛：静态 JS 语法 pass、0 console error、非黑帧（亮度统计）、无水平溢出。

### Stage 2 · Mandelbulb 距离估计场 + Raymarching + 精细法线 + 光照
- 球坐标幂次 DE（`z → z^power + c`，解析导数 `dr`）；包围球加速；动态步数上限；精细法线（6-tap 中心差分 + 自适应 epsilon）；Key/Fill/Rim 光照。
- 门槛：中心区域亮度方差显著（有结构）、power 8 默认出图、power 2/8/12 画面明显不同、GPU 帧率可接受。

### Stage 3 · AO + Orbit Trap 染色 + 异星圣殿 / 珊瑚化石质感
- 5–6 采样多尺度 AO；软阴影；轨道陷阱（min|z|、min|z.x|/|z.y|/|z.z|、相位）驱动调色板；发光纹路；背景光晕；ACES 色调映射；暗角与抖动。
- 门槛：多视角 / 多 power 截图通过像素统计 + 人工视觉审阅；无过曝/死黑。

### Stage 4 · 交互与控制面板
- pointer 拖拽 360° 环绕 + 惯性阻尼；滚轮 / 双指 pinch 拉近（最小距离可深入峡谷内部）；双击重置视角；Power 滑块 2.0–12.0（默认 8.0，步进 0.01）；自动呼吸变形开关（开启时滑块与数值自动跟随，手动拖动滑块自动接管）；重置按钮；FPS / 分辨率 / 迭代显示。
- 门槛：Playwright 模拟拖拽 / 滚轮 / 双击 / 滑块 / 开关 / 呼吸，`window.__MANDELBULB__` 状态断言全部通过。

### Stage 5 · 性能自适应 + 响应式 + 可访问性
- 动态分辨率（按帧时间 EMA 自动升降 quality，地板/天花板）；移动端布局（390×844 底部面板，无溢出）；触摸双指缩放；`prefers-reduced-motion`；键盘（R 重置、Space 切换呼吸、方向键旋转）；aria 标签与 focus-visible。
- 门槛：桌面 + 移动截图通过；全量交互回归通过。

### Stage 6 · 全量回归 + 静态审计 + 截图集 + 交付
- `tests/run_all.py` 全量回归；静态审计：单文件、无外链、无 TODO/占位符、无外部资源；`artifacts/` 截图集（默认 8.0、power 2.0 / 12.0、深入峡谷、自动呼吸、移动端）。
- 重读 html SKILL.md，按发布规范 `lark-cli apps +deploy` 发布并 `present_files` 交付（失败则降级交付本地 HTML）。