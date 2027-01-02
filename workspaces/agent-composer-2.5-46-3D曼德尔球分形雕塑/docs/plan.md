请在一个独立的单文件 HTML 中（纯原生 WebGL + GLSL Raymarching），实时渲染一颗令人震撼的 **“3D 曼德尔球（Mandelbulb）分形雕塑”**。

要求：
1. 使用基于球坐标幂次的 3D Mandelbulb 距离估计场（Distance Estimator）执行 Raymarching 光线步进，结合精细法线估算、柔和环境光遮蔽（Ambient Occlusion）与轨道陷阱染色（Orbit Trap Coloring），赋予分形结构如异星圣殿/珊瑚化石般的立体光影质感。
2. 鼠标拖拽 360° 环绕旋转观察、滚轮拉近深入分形峡谷内部；
3. 控制面板支持实时拖动 **分形幂次滑块（Power: `2.0` → `12.0`，默认经典 `8.0`）** 及开启“自动呼吸变形动画”，亲眼观看三维分形雕塑在眼前不断生长裂变的奇观！

## 分阶段实施（与 `tests/mandelbulb.spec.js` 对应）

| 阶段 | 内容 | 验证 |
|------|------|------|
| 一 | WebGL 全屏、`mandelbulbDE` Raymarching、基础命中着色 | `npx playwright test --grep "阶段一"` |
| 二 | 法线、AO、`u_enableTrap` 轨道陷阱珊瑚色 | `npx playwright test --grep "阶段二"` |
| 三 | 指针环绕拖拽 + 滚轮缩放距离 | `npx playwright test --grep "阶段三"` |
| 四 | 面板 Power 2–12、呼吸动画 | `npx playwright test --grep "阶段四"` |

交付物：`index.html`（单文件）、`npm test` 全量回归。