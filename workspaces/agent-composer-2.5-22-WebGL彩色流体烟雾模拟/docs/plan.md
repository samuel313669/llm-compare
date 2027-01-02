请在一个完全自包含的单文件 HTML 中（纯原生 WebGL + 自定义 GLSL 着色器，无任何外部库依赖），实现一个媲美艺术装置的 **“实时交互式 Navier-Stokes 彩色流体模拟器”**。

流体物理与渲染架构要求：
1. 真实欧拉流体网格求解管线（FBO Ping-Pong 双缓冲）：
   - 维护高分辨率染料密度场（Dye）与中等分辨率速度场（Velocity）、散度场（Divergence）、压力场（Pressure）；
   - 完整实现标准半拉格朗日流体步进：外力/染料注入（Splat） → 旋度计算与涡流增强（Curl & Vorticity Confinement，呈现迷人的烟雾卷边细节） → 散度计算 → 雅可比压力投影迭代（15–20 次迭代保证不可压缩流体旋涡形态） → 梯度相减修正速度 → 平流扩散与自然衰减（Advection & Dissipation）；
   - 做好浮点纹理兼容性回退（优先检测 `EXT_color_buffer_float` / `OES_texture_half_float`，确保在主流桌面与移动端浏览器绝不黑屏崩溃）。
2. 惊艳交互与开场体验：
   - 打开页面瞬间自动随机爆发 3–5 股交织碰撞的霓虹流光烟雾，立刻呈现震撼视觉效果；
   - 鼠标移动/拖拽与手指触控实时沿滑动矢量注入高饱和荧光渐变的彩色染料与推力；按下空格键可在屏幕随机位置触发绚丽彩色喷射（Random Splats）。
3. 极简悬浮控制面板（默认可折叠）：
   - 可实时调节：流体消散速度（Density Dissipation）、速度衰减（Velocity Dissipation）、涡流卷曲强度（Vorticity）、笔刷半径（Splat Radius）；
   - 提供“霓虹极光 / 炽热熔岩 / 幽蓝深海 / 水墨丹青”配色预设，以及一键暂停、清空画布、截屏保存高清壁纸按钮。

---

## 交付物

- `index.html`：唯一运行时文件（内联 CSS / GLSL / JS，零外部依赖）
- `tests/verify.py`：分阶段 Playwright 验收（`npm test` / `npm run test:phase-N`）

## 分阶段实施计划

> 每阶段完成后运行对应测试，全部通过再进入下一阶段。  
> 测试钩子：`window.__FLUID_SIM__`（仅用于自动化，不影响正常体验）。

### 阶段 0：骨架与测试基建

- [x] 创建 `index.html`（Canvas + WebGL 占位与样式）
- [x] 创建 `package.json` 与 `tests/verify.py` 分阶段脚本
- [x] **验证**：`npm run test:phase-0`

### 阶段 1：WebGL 基建与 FBO Ping-Pong（需求 §1 基础）

- [x] 浮点纹理检测与 `EXT_color_buffer_float` / `OES_texture_half_float` 回退
- [x] 高分辨率 Dye、中等分辨率 Velocity / Divergence / Pressure 双缓冲 FBO
- [x] **验证**：`npm run test:phase-1`

### 阶段 2：Navier-Stokes 求解管线（需求 §1 求解）

- [x] Splat → Curl & Vorticity → Divergence → Pressure（15–20 次）→ Gradient → Advection
- [x] **验证**：`npm run test:phase-2`

### 阶段 3：交互与开场（需求 §2）

- [x] 开场 3–5 股随机霓虹爆发；指针/触控注入；空格 Random Splats
- [x] **验证**：`npm run test:phase-3`

### 阶段 4：悬浮控制面板（需求 §3）

- [x] 可折叠面板、四项滑块、四套配色、暂停 / 清空 / 截屏
- [x] **验证**：`npm run test:phase-4`

### 阶段 5：全量验收

- [x] 开场多彩、窗口缩放、移动端视口、无外部资源请求
- [x] **验证**：`npm run test:phase-5` 与 `npm test`