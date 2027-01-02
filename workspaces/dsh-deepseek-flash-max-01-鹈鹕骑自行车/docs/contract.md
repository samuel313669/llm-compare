# 实现契约（与 docs/plan.md 配套）

本文件是 `docs/plan.md` 的工程化落地约定：最终交付物是仓库根目录的**单文件** `index.html`，
无任何外部图片、字体、脚本或网络请求。源码位于 `src/`，由 `scripts/build.mjs` 内联生成 `index.html`。

## 1. 目录与构建

```
src/index.template.html      HTML 模板（含占位符）
src/styles.css               页面布局与少量 CSS 动效
src/app.js                   全部 JS 动画与调试接口
src/parts/backdrop.svg       背景（天空/太阳/云/海/海浪/海堤/公路）  -> 内联到 <!-- INLINE:backdrop -->
src/parts/legs-far.svg       远侧腿（大腿/小腿/脚蹼）              -> 内联到 <!-- INLINE:legs-far -->
src/parts/bike.svg           自行车（轮/车架/传动/车把/车座）       -> 内联到 <!-- INLINE:bike -->
src/parts/pelican.svg        鹈鹕上半身（尾/身/颈/头/喙/喉囊/翅）   -> 内联到 <!-- INLINE:pelican -->
src/parts/legs-near.svg      近侧腿（大腿/小腿/脚蹼）              -> 内联到 <!-- INLINE:legs-near -->
```

`svg` 为内联 `<svg id="scene" viewBox="0 0 1200 800">`，**不要写 `xmlns`**，最终文件里不允许出现 `http://` 或 `https://`。
每个 part 的 `<g>` 根节点即为其图层；`<defs>` 可放在图层内部，渐变/裁剪 id 必须使用各自前缀：
`bd-`（背景）、`bk-`（自行车）、`pl-`（鹈鹕）。不得使用 `<style>`、`<script>`、外部引用或 `filter: blur()` 动画。
通用描边墨色 `#20364a`。

## 2. 画布与配色

- viewBox：`0 0 1200 800`，场景人物朝右，自行车向右骑行。
- 关键水平线：地平线 `y=415`；海面 `415..552`；海堤顶 `y=536`、堤面 `536..548`、堤身 `548..576`；公路 `574..800`；轮胎着地线 `GROUND_Y=686`。
- 主色板：
  - 墨线 `#20364a`；天空 `#2c7fa8 → #74c3d6 → #ffe0ad`；太阳 `#fff2c4 / #ffd27a`
  - 海 `#247f92 / #3fa8ae / #7fd4cc`，浪花 `#e8fbf6`；海堤 `#f4e2c2 / #6a8fa3 / #4c6d84`
  - 公路 `#33425a / #415571 / #566c89`，标线 `#ffe7b3`
  - 鹈鹕羽毛 `#fff8ea / #e6f0f4 / #c5dbe5 / #8fb1c4`，羽尖深色 `#3d5f76`
  - 喙/喉囊 `#ff9a3c / #ffc56b / #ef8a2c / #ffe0a3`；脚蹼 `#ff9e42 / #ffc06b`
  - 自行车珊瑚红 `#e85d5d / #b83f4c / #ff8f7d`；轮胎 `#243242 / #3d5368`；金属 `#dbe7ea / #93aab5`；车座皮革 `#8a5735 / #5f3a24`

## 3. 自行车几何（bike.svg 必须遵守）

- 后轮轴 `RA=(424, 574)`，前轮轴 `FA=(758, 574)`；外胎外半径 `112`（圆 `r=104` + `stroke-width=16` 居中描边），着地 `574+112=686`。
- 五通（牙盘中心）`BB=(572, 588)`；曲柄长 `42`；牙盘半径 `32`；飞轮半径 `16`。
- 车架节点：座管上端 `SC=(538, 440)`；头管上端 `HT=(680, 414)`；头管下端 `HB=(692, 466)`。
  - 上管 `SC→HT`，下管 `HB→BB`，座管 `BB→SC`，后下叉 `RA→BB`，后上叉 `RA→SC`，头管 `HT→HB`，前叉 `HB→FA`（向前弯曲，避开前轮）。
  - 座管延长到 `(523, 427)`，车座 `#saddle` 包围盒约 `x 484..552, y 412..438`。
  - 把立 `HT(680,414)→(686,384)`；车把经过握把中心 `GRIP=(652, 372)`，握把 `#grip` 包围盒必须包含 `(652, 372)`。
- 链条路径（顺时针循环，top run 向右）必须精确为：
  `M 423.78 558 L 571.57 556 A 32 32 0 1 1 565.58 619.35 L 420.79 589.67 A 16 16 0 0 1 423.78 558 Z`
  `#chain`（深色链体）与 `#chain-links`（亮色虚线链节，JS 动画 `stroke-dashoffset`）共用该 `d`。
- 必须提供的结构 / id：
  - `#bike`（根图层），`#bike-shadow`（地面椭圆阴影，约中心 `(585, 690)`，`rx≈235 ry≈15`）
  - 轮组：`#wheel-rear` / `#wheel-front`（静态外胎、轮圈），内部旋转组 `#spokes-rear` / `#spokes-front`，各含 ≥12 根 `.spoke` 以及 `.reflector`、`.valve` 等非对称细节。外胎/轮圈本身保持不动，由 JS 旋转内部组。
  - 车架：`#frame` 内 `.frame-tube`，其中主路径 id：`frame-top-tube`、`frame-down-tube`、`frame-seat-tube`、`frame-chain-stay`、`frame-seat-stay`、`frame-head-tube`；另有 `#fork`、`#seatpost`、`#saddle`、`#stem`、`#handlebar`、`#grip`。
  - 传动：`#cog-rear`（以 RA 为圆心的旋转组，半径 16）、`#crank-far`（以 BB 为旋转中心，含一根从 BB 指向 `(614,588)` 的曲柄臂）、`#pedal-far`（平台以局部原点 `(0,0)` 居中，矩形约 `x -20..20, y -4..4`，顶面 `y=-4`）、`#crank-near`（含 `#chainring` 与 `#crank-arm-near`，同样以 BB 为旋转中心、臂指向 `(614,588)`）、`#chain`、`#chain-links`、`#pedal-near`（同局部坐标）。
  - `#bike` 内部图层顺序：shadow → crank-far → pedal-far → wheel-rear → wheel-front → frame/fork/seatpost/saddle/stem/handlebar/grip → cog-rear → crank-near → chain → chain-links → pedal-near。
  - 初始 `transform` 留空，由 JS 统一设置（`#crank-far` 初始旋转基准同为 0°，JS 会加 180°）。

## 4. 鹈鹕几何（pelican.svg 必须遵守）

- 身体坐在车座上：躯干约 `x 445..650, y 250..435`，重心约 `(548, 345)`，腹部最低点约 `(532, 437)` 与车座接触。
- 头部中心约 `(658, 202)`（半径约 42），颈部自肩部 `(600, 292)` S 形上扬连接头部。
- 长喙：上喙从 `(692, 190)` 一直延伸到喙尖约 `(852, 232)`，喙尖带下钩；下喙 + 大喉囊从 `(696, 216)` 垂挂到最低约 `(772, 318)`，喉囊宽度约 140、深度约 95。`#beak-upper` 包围盒宽度 ≥ 140；`#pouch` 包围盒高度 ≥ 65。
- 眼睛 `#eye` 位于约 `(670, 190)`，含眼白/虹膜/瞳孔/高光与眉羽；神情自信友好。
- 羽毛层次：`#tail`（尾羽 3–4 片，`x 410..470`）、`#body`、`#body-feathers`（腹部/背部鳞片状羽纹，至少 8 片 `.feather` 或 `.feather-mark`）。
- 翅膀 `#wing`：肩部约 `(598, 300)`，前缘延伸为扶把的“翼臂”，末端 `#wing-hand` 包裹握把 `(652, 372)`（`#wing-hand` 包围盒必须覆盖 `(652, 372)`）；飞羽分层后掠，至少 5 片 `.feather`，羽尖深色。
- 根图层 `<g id="pelican">`；顺序：尾羽 → 身体 → 羽纹 → 颈部 → 头/冠羽 → 喉囊/下喙 → 上喙 → 眼/眉 → 翅膀（含 `#wing-hand`）。
- 所有渐变/裁剪 id 以 `pl-` 开头。

## 5. 腿与脚蹼（legs-far.svg / legs-near.svg，由 JS 驱动）

- 近侧髋 `H_near=(552, 438)`，远侧髋 `H_far=(536, 432)`；大腿长 `L1=98`，小腿长 `L2=104`。
- 脚蹼组 `#foot-near` / `#foot-far` 以踏板中心为局部原点 `(0,0)` 绘制，脚底贴在踏板顶面 `y=-4`；踝关节局部坐标 `(-6, -16)`，即世界坐标 `ankle = pedal + (-6, -16)`。脚蹼为橙色蹼足，3 趾，含趾线 `.toe`。
- 腿段：`#thigh-near` / `#shin-near` / `#thigh-far` / `#shin-far` 为描边路径（`fill="none"`，圆头圆角），`d` 由 JS 每帧写入 `M hip L knee` / `M knee L ankle`；另有同几何的描边轮廓路径 `.leg-outline`（可用 `data-for` 关联）。远侧腿配色更暗、图层在自行车之后、鹈鹕主体之前；近侧腿图层在鹈鹕主体之后。
- IK：膝盖朝前（`+x` 方向）弯曲。
- 根图层：`<g id="leg-far-layer">` / `<g id="leg-near-layer">`，内部顺序：大腿（轮廓→填充）→ 小腿（轮廓→填充）→ 脚蹼组。

## 6. 背景（backdrop.svg 必须遵守）

- 根图层 `<g id="backdrop">`，顺序：天空 `#sky` → 太阳 `#sun-glow`/`#sun-disc`（中心约 `(952, 150)`）→ 云 `#clouds` → 远山/灯塔 `#islands` → 海面 `#sea` → 阳光倒影 `#sun-glints` → 远/中/近三层海浪 → 海堤（含 `#wall-seams`）→ 公路（含 `#road-edge`、`#road-texture`、`#road-dashes`）。
- 云：`#clouds` 内 5–7 个 `<g class="cloud" data-base-x="..." data-y="..." data-scale="..." data-speed="...">`，图形以局部原点 `(0,0)` 为中心（宽约 160–260、高约 50–80）。JS 每帧写入 `transform="translate(x y) scale(s)"`，`x` 按 `W=1200`、`margin=260` 循环回绕。speed 取 6–16 px/s。
- 视差滚动层（JS 写入 `translate(-(t*speed % period), 0)`）：
  - `#waves-far`：`data-period="600" data-speed="12"`，覆盖 x 至少到 `1200+600`
  - `#waves-mid`：`data-period="480" data-speed="22"`，覆盖 x 至少到 `1200+480`
  - `#waves-near`：`data-period="400" data-speed="36"`，覆盖 x 至少到 `1200+400`
  - `#wall-seams`：`data-period="240" data-speed="72"`，覆盖 x 至少到 `1200+240`
  - `#road-texture`：`data-period="600" data-speed="240"`，覆盖 x 至少到 `1200+600`
  - `#road-dashes`：`data-period="300" data-speed="190"`，覆盖 x 至少到 `1200+300`；虚线在 300px 周期内为 150px 实线 + 150px 空白，居中于 `y=742`，`stroke-width≈14`，圆头，颜色 `#ffe7b3`。
- 每个周期层必须是**严格周期 P** 的图案（平移 `P` 后与原图重合），且 `#clouds` 之外的层请使用 `<use href="#bd-...">` 或直接重复图形铺满所需宽度；不可使用 `<pattern>`。
- 不得使用 `<style>`、`<script>`、外部资源或 `filter: blur()`；渐变/裁剪 id 以 `bd-` 开头。

## 7. 动画与调试接口（app.js）

- 所有运动都是时间 `t`（秒）的确定性函数，`poseAt(t)` 写入 DOM；`requestAnimationFrame` 循环累加 `dt=min((now-last)/1000, 0.05)`。
- 常量：
  - `wheelOmega = 2π * 0.85` rad/s（顺时针）；`crankOmega = π` rad/s（0.5 rev/s，顺时针）；`crankPhase0 = 0.7` rad。
  - 近侧踏板 `P_near = BB + 42*(cos θ, sin θ)`；远侧踏板 `P_far = BB - 42*(cos θ, sin θ)`，`θ = crankPhase0 + crankOmega * t`。
  - 车轮旋转角 `wheelAngle = wheelOmega * t`（弧度，SVG 正角即屏幕顺时针）。
  - 链节：`#chain-links` 的 `stroke-dashoffset = -(θ * CHAINRING_R) mod dashPeriod`；牙盘/曲柄 `#crank-near` 旋转 `deg(θ, BB)`，`#crank-far` 旋转 `deg(θ)+180`；`#cog-rear` 随车轮 `deg(wheelAngle, RA)`。
  - 踏板组 `translate(px, py)`；脚蹼组 `translate(px, py)`；腿段由 IK 写入。
- 调试接口 `window.__pelicanRide`：
  ```js
  {
    version: '1.0.0',
    config: { /* 可序列化：viewBox, groundY, wheels, bb, crankLen, crankOmega, crankPhase0, wheelOmega, chainringR, cogR, hips, thighLen, shinLen, footAnkleOffset, grip, layerSpeeds, cloudWrap:{margin}, chainPath */ },
    getState(), // { time, running, wheelAngleDeg, crankAngleDeg, nearPedal, farPedal, nearKnee, farKnee, nearAnkle, farAnkle, offsets:{wavesFar,wavesMid,wavesNear,wallSeams,roadDashes,roadTexture}, frames }
    setTime(t), pause(), resume(), isRunning()
  }
  ```
- 离屏或隐藏时 rAF 自然暂停；`dt` 上限 0.05s 防止切回页面时跳帧。

## 8. 测试

- `npm run build`：内联生成 `index.html`，校验所有占位符被替换、无外部资源。
- `npm test`：`node --test` 依次运行 `tests/static.test.mjs`、`tests/runtime.test.mjs`、`tests/visual.test.mjs`（Node 内置测试器 + Chrome/Edge Headless CDP，无 npm 依赖）。
- `tests/helpers/browser.mjs` 封装无头浏览器；`scripts/screenshot.mjs` 用于截图预览。

## 9. 实现落地补充说明

最终实现与上文契约完全兼容，补充以下已落地的细节：

- 链条动画：`#chain-links` 的 `stroke-dasharray="6 6"`，周期 `12` 与 `config.chainDashPeriod` 一致；每帧写入 `stroke-dashoffset = -((crankAngleRad * chainringRad) mod 12)`，保证链节匀速流转且无相位跳变。
- 车把为复古上升弯把（riser bar）：`#handlebar` 路径经过握把中心 `(652, 372)` 与把立顶 `(686, 384)`，握把套 `#grip` 包围盒包含 `(652, 372)`，鹈鹕 `#wing-hand` 恰好包覆握把。
- `#fork`、`#crank-arm-near`、`#crank-far` 为路径（或含主路径的组合），前叉内芯/高光/轴盖放在紧随其后的 `.fork-details`，曲柄端盖放在 `.crank-arm-near-details`。
- 背景为无缝平铺：`#backdrop` 额外包含 `#seawall` 与 `#road` 容器；为让太阳倒影显示在海浪之上，`#seawall` 首部以 `<use href="#bd-glints">` 复用了波光模板（`#sun-glints` 本体仍按契约位于海浪之前）。
- `app.js` 的 `getState()` 在契约字段之外还返回 `frames`、`wheelAngleRad`（累计弧度）、`crankAngleRad`（累计弧度）、`chainDashOffset`、`nearHip`/`farHip`、`clouds`（各云 `{baseX,y,scale,speed,x}`）；`setTime()` 对非有限数抛出 `TypeError`；`pause()` 取消 rAF，`resume()` 重新调度。
- 页面层在 `src/styles.css` 中使用 `stage::after` 做内阴影与高光，并用 CSS `@keyframes` 给 `#sun-glow`、`#sun-glints` 添加极轻微的呼吸/闪烁微动效（`prefers-reduced-motion: reduce` 下关闭）；主要运动（车轮、曲柄/双腿、背景视差、云）全部由 JS 按时间确定性驱动。
- 测试共三个文件：`tests/static.test.mjs`（结构/离线/几何/布局）、`tests/runtime.test.mjs`（自动播放/运动学/IK/视差/暂停恢复/性能）、`tests/visual.test.mjs`（真实截图像素：动态差异、配色、圆角与响应式渲染），均使用 Node 内置测试器与零依赖 CDP 驱动。
