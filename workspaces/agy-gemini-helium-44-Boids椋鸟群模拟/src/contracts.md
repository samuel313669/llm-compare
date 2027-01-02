# 模块接口契约（Boids 椋鸟群模拟）

单文件交付物：`index.html`（由 `scripts/build.py` 将 `src/` 内联打包，零外部依赖）。

## 1. 全局参数 `DEFAULT_PARAMS`（由 `src/simulation.js` 导出到 `window.BoidsSim`）
```js
{
  boidCount: 420,          // 300..500, step 10
  separationWeight: 1.65,  // 0..4, step 0.05
  alignmentWeight: 1.15,   // 0..4, step 0.05
  cohesionWeight: 1.0,     // 0..4, step 0.05
  perceptionRadius: 78,    // 35..150, step 1
  fovDeg: 260,             // 前方视角角度（度），±130°
  maxSpeed: 4.2,           // 1.8..8.0, step 0.1 (每 60Hz tick 逻辑像素)
  trailLength: 20,         // 0..40, step 1
  debugMode: false,        // boolean
  mode: 'predator',        // 'predator' | 'attractor' | 'obstacle'
  paused: false            // boolean
}
```

## 2. `src/simulation.js`（挂载 `window.BoidsSim = { DEFAULT_PARAMS, TRAIL_CAPACITY, SpatialGrid, BoidSimulation }`）

### `SpatialGrid`
- `constructor(maxItems, width, height, cellSize)`
- `configure(width, height, cellSize)` — 自动按需扩容 `head: Int32Array`，不触发每帧 GC。
- `clear()` — `head.fill(-1)`
- `insert(index, x, y)` — 头插法写入链表 `next[index] = head[cell]; head[cell] = index`
- 公开只读字段：`cols`, `rows`, `cellSize`, `head`, `next`, `width`, `height`

### `BoidSimulation`
- `constructor(width, height, initialParams)`
- `resize(width, height)` — 更新逻辑画布尺寸并柔和钳制越界鸟与障碍物。
- `setParams(partial)` — 合并参数；当 `boidCount` 变化时平滑增减活动鸟并保持尾迹有效；返回当前参数快照。
- `setMode(mode)` — `'predator' | 'attractor' | 'obstacle'`
- `setPointer(x, y, active, pressed = false)` — 更新鼠标位置与速度估计。
- `clearPointer()` — 置 `pointer.active = false`。
- `addObstacle(x, y, r = 34)` — 添加柱状障碍物并返回新障碍物对象。
- `removeObstacleAt(x, y, tolerance = 8)` — 移除命中点的障碍物并返回 `boolean`。
- `clearObstacles()` — 清空全部障碍物。
- `pickNextFocalBoid()` — 挑选靠近视野中心的一只活跃鸟作为 `focalIndex` 并返回索引。
- `resetFlock()` — 重新生成自然编队的初始椋鸟群（双簇斜向掠过构图，开屏即震撼）。
- `step(dtSeconds)` — 推进一帧物理（内部钳制 `dt <= 0.05`，按 `dt * 60` 标准化步长）。若 `paused` 为 true 则不推进位移。
- `getStats()` — 返回 `{ boidCount, obstacleCount, avgSpeed, cellSize, gridCols, gridRows, lastStepMs, focalIndex, avgNeighbors }`。
- `getNeighborsBruteForce(index)` — 仅供测试校验：返回指定鸟的暴力 O(N²) 邻鸟索引数组。

### 关键只读数据字段（供 `Renderer` 零拷贝高速读取）
- `width`, `height`, `maxBoids`, `count`, `time`
- `params`（含所有实时参数）
- `px`, `py`, `vx`, `vy`, `ax`, `ay`, `heading`, `speed`, `wingPhase`, `wingRate`, `depth`, `fear`, `bank`（均为 `Float32Array`）
- `trailCapacity` (`44`), `trailX`, `trailY` (`Float32Array`), `trailHead`, `trailCount` (`Int32Array`)
- `obstacles`: `Array<{ id: number, x: number, y: number, r: number }>`
- `pointer`: `{ x, y, vx, vy, active, pressed, heading, wingPhase, smoothedX, smoothedY }`
- `focalIndex`: `number`
- `debugInfo`: `null | { index, x, y, vx, vy, heading, speed, perceptionRadius, separationRadius, fovRad, halfFovCos, neighbors, closeNeighbors, cohesionCenter, forces: { separation, alignment, cohesion, boundary, interaction, total }, counts: { totalNeighbors, closeNeighbors, cellChecks } }`

## 3. `src/renderer.js`（挂载 `window.MurmurationRenderer`）
- `class MurmurationRenderer(canvas, sim)`
- `resize(width, height, dpr)` — 重建黄昏渐变天幕离屏缓存、星点、暮云、远景剪影、噪点防色带层，并设置 DPR 变换。
- `render(dtSeconds)` — 绘制完整画面：天幕背景层 → 远景地平线与飘云 → 柱状障碍物 → 微光飞行尾迹 → 按景深排序/分层的飞鸟剪影 → 食物光晕/老鹰剪影 → 教学调试叠加层（若 `sim.params.debugMode` 为 true）。
- `dispose()` — 可选清理钩子（目前无外部资源）。

## 4. `src/ui.js`（启动与交互层）
- 依赖 DOM ID 见 `src/template.html` 与 `src/styles.css`。
- 绑定 `BoidSimulation` + `MurmurationRenderer` + `requestAnimationFrame` 主循环。
- 提供 `window.__BOIDS_APP__` 调试/测试句柄（`{ sim, renderer, getFps, setParam, setMode, resetDefaults, clearObstacles, togglePanel, toggleDebug, pickFocal, frameCount }`）。
- 键盘快捷键：`1` 老鹰捕食者、`2` 食物吸引点、`3` 放置障碍物、`D` 教学调试、`Space` 暂停/继续、`H` 折叠/展开控制面板、`C` 清空障碍物、`R` 重置参数、`N` 切换聚焦鸟。

## 5. `src/template.html` 关键 DOM ID 契约
- Canvas: `#sky-canvas`
- FPS / 计数 HUD: `#fps-value`, `#bird-count-hud`
- 模式按钮（`data-mode="predator|attractor|obstacle"`）: `#mode-bar`, `#mode-predator`, `#mode-attractor`, `#mode-obstacle`, `#mode-hint`
- 控制面板: `#control-panel`, `#panel-toggle`, `#panel-body`
- 滑块与数值输出:
  - `#slider-count` / `#val-count`
  - `#slider-separation` / `#val-separation`
  - `#slider-alignment` / `#val-alignment`
  - `#slider-cohesion` / `#val-cohesion`
  - `#slider-perception` / `#val-perception`
  - `#slider-speed` / `#val-speed`
  - `#slider-trail` / `#val-trail`
- 开关与操作按钮:
  - `#toggle-debug` (checkbox 或 button with `aria-pressed`)
  - `#btn-next-focal`
  - `#btn-pause`
  - `#btn-clear-obstacles`
  - `#btn-reset`
- 教学调试浮动图例: `#debug-legend`（显示各受力向量颜色与实时数值 `#dbg-neighbors`, `#dbg-sep`, `#dbg-ali`, `#dbg-coh`, `#dbg-int`）
