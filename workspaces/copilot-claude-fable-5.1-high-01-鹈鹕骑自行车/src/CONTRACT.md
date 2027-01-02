# 坐标与接口契约（所有模块必须遵守）

最终产物是单文件 `index.html`，由 `build.mjs` 把 `src/parts/*.svg` 片段拼进一个
`<svg viewBox="0 0 1200 700">` 中。所有片段都是 **SVG 内部片段**（不含 `<svg>` 根标签、不含 `<?xml`），
只能使用纯 SVG 元素 + `<defs>`（渐变/滤镜可放在各自片段内，id 必须加模块前缀避免冲突：`bg-`、`bk-`、`pl-`）。
禁止外部图片、禁止外部库。

## 全局坐标（单位：viewBox 像素，y 向下）

- 画布：`0 0 1200 700`
- 地平线/海平面：`y = 330`
- 公路路面顶边：`y = 560`（车轮触地线），公路底边 `y = 700`
- 自行车朝 **右** 行驶（右侧是前方）。

## 自行车（模块 bicycle，文件 `src/parts/bicycle.svg`）

| 部件 | 坐标 |
|---|---|
| 车轮半径 R（外胎外沿） | 100 |
| 后轮中心 | (400, 460) |
| 前轮中心 | (690, 460) |
| 五通/牙盘中心 BB | (515, 480) |
| 曲柄长度 | 48 |
| 牙盘半径 | 40 ；后飞轮半径 16（中心 = 后轮中心） |
| 座管顶 / 车座夹点 | (462, 312) |
| 车座（座垫）中心 | (452, 300)，座垫长约 70，前尖朝右 |
| 头管顶 | (653, 318) ；头管底 (665, 352)（头管底到前轮中心距离≈111，前叉肩高于轮胎） |
| 车把立管顶 | (648, 300) |
| 车把握把中心（鹈鹕翅膀搭的位置） | **(640, 292)** |
| 前叉：头管底 (665,352) → 前轮中心 (690,460) | |
| 上管：(462,312) → (653,318)；下管：BB → (665,352)；后下叉：BB → 后轮中心；后上叉：后轮中心 → (462,312) |

**必须的 id / 结构**（JS 会操作这些元素）：

```xml
<g id="bicycle">
  <!-- 远侧曲柄（在车架后面），以 BB 为原点绘制，曲柄朝 +x 方向（角度 0）绘制 -->
  <g id="bk-crank-far" transform="translate(515 480)">
     ... 曲柄臂从 (0,0) 到 (48,0) ...
     <g id="bk-pedal-far" transform="translate(48 0)"> 脚踏（水平小圆角矩形，约 26x8，中心在原点） </g>
  </g>
  <g id="bk-wheel-rear" transform="translate(400 460)">
     <g class="bk-spin"> 轮胎、轮圈、至少 16 根辐条、花鼓，全部以 (0,0) 为中心 </g>
  </g>
  <g id="bk-wheel-front" transform="translate(690 460)">
     <g class="bk-spin"> 同上 </g>
  </g>
  <g id="bk-frame"> 车架所有管材、前叉、车座、座管、车把、立管、挡泥板可选 </g>
  <g id="bk-drivetrain"> 牙盘(含齿)、后飞轮、链条（上下两条切线 + 包角弧），链条用虚线描边并加 class="bk-chain" </g>
  <!-- 近侧曲柄（在车架前面） -->
  <g id="bk-crank-near" transform="translate(515 480)">
     ... 曲柄臂从 (0,0) 到 (48,0) ...
     <g id="bk-pedal-near" transform="translate(48 0)"> 脚踏 </g>
  </g>
</g>
```

JS 会给 `.bk-spin` 设置 `transform="rotate(a)"`，给 `#bk-crank-near` 设置 `translate(515 480) rotate(a)`，
给 `#bk-crank-far` 设置 `translate(515 480) rotate(a+180)`，给两个脚踏设置 `translate(48 0) rotate(-a)` 使其保持水平。
因此曲柄/脚踏 **不要** 自己写 CSS 动画。

## 鹈鹕（模块 pelican，文件 `src/parts/pelican.svg`）

- 鹈鹕坐在车座上，面朝右，身体前倾。
- 臀部/髋关节（两条腿的根部）：**近侧腿髋 (478, 338)**，**远侧腿髋 (470, 334)**。
- 腿由 JS 做 IK：大腿长 **105**，小腿长 **100**。脚蹼踩在脚踏上。
- 翅膀：近侧翅膀从肩部伸向车把，翅尖/翼手搭在 **(640, 292)** 附近并包住握把；远侧翅膀可在身体后方微露。
- 头在身体前上方，长喙朝右前方，喙长明显（≥ 150），喙下有明显的大喉囊（鼓起的下垂囊），眼睛有眼白+瞳孔+高光。
- 羽毛要有层次：至少用 3 层不同色的羽毛轮廓/翼羽/尾羽。

**必须的 id / 结构**：

```xml
<g id="pelican">
  <!-- 远侧腿：JS 会改写 d / transform。请画一个静态初始姿势作为占位 -->
  <g id="pl-leg-far">
    <path id="pl-thigh-far" d="M470 334 L ... " />   <!-- 大腿，stroke 粗线或封闭形状都可，但 JS 只会重写 d 为 "M hx hy L kx ky" -->
    <path id="pl-shin-far"  d="M ... L ... " />      <!-- 小腿，同上 JS 重写为 "M kx ky L fx fy" -->
    <g id="pl-foot-far" transform="translate(563 480)"> 脚蹼（以踝为原点，脚掌向 +x 延伸、略向下，画在脚踏上方） </g>
  </g>
  <g id="pl-body"> 尾羽、身体、翅膀（远）、颈、头、喙、喉囊、眼睛、翅膀（近） 等全部 </g>
  <!-- 近侧腿：绘制在身体前面 -->
  <g id="pl-leg-near">
    <path id="pl-thigh-near" d="..." />
    <path id="pl-shin-near"  d="..." />
    <g id="pl-foot-near" transform="translate(467 480)"> 脚蹼 </g>
  </g>
</g>
```

大腿/小腿必须用 **`stroke`** 表现粗细（`stroke-linecap="round"`，大腿 stroke-width ≈ 22，小腿 ≈ 12，`fill="none"`），
因为 JS 只会重写 `d` 为两点直线。远侧腿颜色应更暗。

## 背景（模块 background，文件 `src/parts/background.svg` + `src/parts/background.css`）

- 包含：天空渐变、太阳、远山/海岸线可选、大海（海平面 y=330 至公路上沿 y=560 之间）、至少两层海浪、
  沙滩/护栏可选、公路（y 560~700，深灰沥青）、公路中线虚线、路肩白线、至少 3 朵云。
- 动画用 **CSS**（写在 `background.css`，动画类名以 `bg-` 前缀），要求：
  - 云朵缓慢向左漂移并无缝循环（例如 `#bg-clouds` 内放两组相同云，整体 translateX 从 0 到 -1200，`linear infinite`），
  - 海浪缓慢水平摆动，
  - 公路中线虚线向左移动（`stroke-dashoffset` 动画，class `bg-dash`，让虚线看起来在向左滚动，周期约 0.6s）。
- 根元素：`<g id="background"> ... </g>`，所有元素 id 加 `bg-` 前缀。
- 不得遮挡 x 340~760 / y 100~560 区域中自行车和鹈鹕（这块只能是天空/海/公路等背景）。

## 图层顺序（由 build.mjs 决定，模块不必关心）

background → pl-leg-far → bk-crank-far → bicycle 车轮/车架/传动 → pl-body → bk-crank-near → pl-leg-near
