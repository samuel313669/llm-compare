# 世界场景模块开发规约（供并行实现使用）

## 文件与导出

- 每个世界一个文件：`src/worlds/worldNN.js`（`NN` 为两位序号，例如 `world01.js` 对应 docs/plan.md 的 4.1）。
- 固定导出：
  ```js
  export const scene = {
    build(root) {
      root.innerHTML = `...SVG 片段（只写 <g> 内的内容，不要写 <svg>）...`;
      // 查询元素引用...
      return (t) => { /* t 为本地秒数，范围 0..6；此函数必须只依赖 t，可重复调用 */ };
    },
  };
  ```
- 可以导入公共工具：`../lib/anim.js`（clamp/norm/lerp/easeOutCubic/easeInOutCubic/easeOutBack/pulseWindow/key/rng/typed 等）、`../lib/svg.js`（starPts/burstPts/polar/gearPts/wavePath/smoothPath/boatEgg 等）、`./meta.js`（`WORLD_META[序号]`，含 `boat` 坐标、`uiColor`、`stampAt`、`accentBeats`）。
- `build(root)` 内 `root` 是 SVG `<g>`；画面坐标固定 `viewBox="0 0 1920 1080"`，不要自己加全屏 `<svg>` 根或修改外层。
- 不要修改其它文件（registry、测试、公共库由主流程统一处理）。不要写截图或临时文件。

## 时间结构（本地 0–6 秒，120 BPM，一小节 2 秒）

- 0–2.0s：鹈鹕到达，交代世界与居民；标题卡出现并清晰可读。
- 2.0–4.0s：题面「那件事」高光（可在 2.0–4.2 内安排；关键动作落在 meta.accentBeats 对应的拍点附近：beat 4 = 2.0s，beat 6 = 3.0s，beat 7 = 3.5s，beat 8 = 4.0s）。
- 邮戳必须在 `meta.stampAt` 前后出现（约 ±0.15s），并一直保持到 6s（或至少到 5.4s 后随离场淡出）。
- 4.0–6.0s：世界作出回应，鹈鹕带着信离开。
- 所有变化必须由 `update(t)` 直接设置属性/transform/文本得到；同一 t 多次渲染结果必须一致；禁止使用当前时钟、Math.random()（构建期可用 rng(seed)）；禁止 CSS animation/transition 驱动画面。`t` 传入可能略超 0..6，请用 `clamp` 或 `norm` 自行兜底。

## 视觉与内容硬要求

1. 每个世界是一张完整的「媒介本身」画面（海报拼贴、星图、奇幻横幅、校园游戏 UI、Galgame 对话框、地图、音游、默片、宽银幕动画、报纸、监控画面、蓝图、立轴、木版画、纸雕盒、油画、漫画页、涂鸦墙、像素游戏、赛博雨夜、复古桌面、故障播放器），构图与视角必须与相邻世界明显不同，不能只是同一侧视骑行换配色。
2. 鹈鹕和自行车都要按该世界的画法重新造型（轮廓、比例、头身比、线条、上色、帧率、视角），不能只换颜色。允许下车、被拦、飞行、变成画面元素等。
3. 信要换成该媒介里的样子（剪报、车票、信件、图标、道具等），并在事件中充当有分量的道具；离场前出现该世界的邮戳。
4. 标题卡必须同时包含中文名与英文名（文字与 `docs/plan.md` 第 4 节完全一致），在 1920×1080 下字号足够清晰（中文建议 ≥42px，英文建议 ≥20px），采用该媒介自己的文字样式/位置。
5. 纯 SVG：只使用 `<g> <rect> <path> <circle> <ellipse> <polygon> <line> <polyline> <text> <tspan> <defs> <linearGradient> <radialGradient> <pattern> <filter> <mask> <clipPath> <use>` 等 SVG 元素；禁止 `<image>`、`<canvas>`、`<video>`、`<foreignObject>`、外部字体或网络资源。可用 SVG 滤镜/图案/蒙版做纸纹、颗粒、网点、扫描线等质感；避免每帧触发整屏重滤镜。
6. 所有 `id` 使用该世界专属前缀（如 `w01-`），避免与其它场景或全局 `#g-vignette` 冲突。
7. 文字使用本机字体栈，例如：
   - 宋/标题：`'Noto Serif SC','SimSun',serif`
   - 黑体：`'Noto Sans SC','SimHei',sans-serif`
   - 楷体：`'KaiTi','STKaiti',serif`
   - 隶书/装饰：`'LiSu','STLiti',serif`
   - 手写/行楷：`'STXingkai','KaiTi',cursive`
   - 等宽：`Consolas,'Courier New',monospace`
   - 西文衬线：`Georgia,'Times New Roman',serif`
   - 粗海报：`Impact,'Arial Black',sans-serif`
8. 主动彩蛋：必须用 `boatEgg(x, y, s, r, fill, stroke)` 在画面角落/背景中藏一只小小的折纸船（坐标取 `WORLD_META[序号].boat`，配色随画风），并给它加 `opacity="0.8"` 左右的低调效果（boatEgg 已自带 `data-egg="boat"`，不要再包一层 `data-role="egg"` 必需，但船必须存在）。
9. 必须包含 `data-role="title-zh"`、`data-role="title-en"`、`data-role="postmark"`（邮戳文字或图形组）以及下文列出的关键 `data-role`。文字内容始终保留在 DOM 文本中；显隐可以用属性 `opacity` 或 `display`，但测试会检查关键角色在目标时刻可见（opacity > 0.5 且 display 非 none），请确保这些元素在目标时刻真实可见。
10. 性能：单场景元素数量适中（建议 80–260 个节点），避免每帧重排 innerHTML；更新时只改必要属性（transform/opacity/textContent/stroke-dashoffset）。画面要丰富、有层次、一眼能认出风格；不要只画几个几何图形敷衍。
11. 自行车/车轮/踏板若在画面中真实骑行：车轮转角必须等于 `位移 / 半径`（弧长不打滑），脚踏一圈对应 1 秒（两拍）；慢放/定格时一起停。若该世界按题意是立绘起伏、跳帧、漂浮等非真实骑行方式，则不做此约束。
12. 不写注释性说明文字堆砌；代码清晰、可读、避免过长的重复模板。用中文 UI 文案。

## 各世界必须出现的关键文字与 data-role

| 序号 | 文件 | 必须出现的文字 / data-role |
|---|---|---|
| 01 | world01.js | `红黑拼贴风` / `Red-Black Collage`；散字拼成标题「急件·鹈鹕」（`data-role="fly-title"`）；大印章盖在信封上（`data-role="big-stamp"`）；邮戳「急件」 |
| 02 | world02.js | `星际列车风` / `Interstellar Railway`；车票文字「终点站：下一种画法」（`data-role="ticket-text"`）；检票钳星形孔（`data-role="postmark"`） |
| 03 | world03.js | `奇幻冒险金饰风` / `Fantasy Adventure`；骑士拦路问「通行证」（`data-role="pass-gate"`）；金色纹章火漆印（`data-role="postmark"`） |
| 04 | world04.js | `清爽蓝白校园风` / `Bright Campus`；消息「鹈鹕骑车来送信了」（`data-role="notification"`）；淡蓝圆角访客章「访客」（`data-role="postmark"`） |
| 05 | world05.js | `Galgame 美术风` / `Galgame Art`；台词「……那个，这封信是给我的吗？」（`data-role="dialogue"`）；选项「是的」「不是，借过」（`data-role="option-yes"` / `option-no`）；心形樱花贴纸（`data-role="postmark"`） |
| 06 | world06.js | `萌系 Q 版` / `Chibi`；咬痕与糖果贴纸（`data-role="postmark"`）；可加「啊呜」（`data-role="bite-sfx"`） |
| 07 | world07.js | `偶像音游风` / `Idol Rhythm Game`；`PERFECT`（`data-role="judgement-perfect"`）；`MISS`（`data-role="judgement-miss"`）；偶像念地址（`data-role="address"`，可写「地址：画风的尽头」）；星形 PERFECT 评级章（`data-role="postmark"`） |
| 08 | world08.js | `1930 年代黑白橡皮管卡通` / `Rubber Hose Cartoon`；默片字幕卡「好家伙！」（`data-role="intertitle"`）；4:3 画幅与圆形遮罩开合；花边框印章（`data-role="postmark"`） |
| 09 | world09.js | `现代数码动画` / `Modern Digital Anime`；上下黑边；车站纪念章带站名与日期「12.21」（`data-role="postmark"`） |
| 10 | world10.js | `复古神秘学印刷风` / `Retro Occult Print`；头条「神秘信使穿越画风」（`data-role="headline"`）；星盘圆章（`data-role="postmark"`） |
| 11 | world11.js | `工业机能风` / `Industrial Tech`；条码「已检」（`data-role="postmark"`）；扫描透视里的鹈鹕简图（`data-role="xray"`） |
| 12 | world12.js | `蓝图工程绘图` / `Blueprint`；零件表含「车架」「链条」「车铃」「信」「鹈鹕，数量 1，材料：不详」（`data-role="parts-pelican"`）；审核签章（`data-role="postmark"`） |
| 13 | world13.js | `水墨国风` / `Chinese Ink Painting`；竖长立轴；朱文印章「鹈鹕」（`data-role="postmark"`）；画卷里早已有骑车送信的鹈鹕（`data-role="scroll-painting"`） |
| 14 | world14.js | `浮世绘` / `Ukiyo-e`；巨浪、飞脚信使、富士、樱花；驿站题签印（`data-role="postmark"`） |
| 15 | world15.js | `剪纸艺术` / `Paper Cut`；狐狸、纸层视差、空白背面；窗花镂空印（`data-role="postmark"`） |
| 16 | world16.js | `印象派` / `Impressionism`；画架与画布边缘推进；画家签名式邮戳（`data-role="postmark"`） |
| 17 | world17.js | `波普艺术` / `Pop Art`；喊话「等等！那是我的信吗？」（`data-role="shout"`）；拟声词「叮！」（`data-role="ding"`）；`POW!` 网点邮戳（`data-role="postmark"`）；2×2 四色复制格 |
| 18 | world18.js | `街头涂鸦` / `Graffiti`；砖墙横向长镜头；喷漆模板印（`data-role="postmark"`） |
| 19 | world19.js | `像素艺术` / `Pixel Art`；分数/命数 HUD；「1UP」（`data-role="oneup"`）；像素字「STAGE CLEAR」（`data-role="postmark"`） |
| 20 | world20.js | `赛博朋克` / `Cyberpunk`；「地址不存在」（`data-role="scan-invalid"`）→「已授权」（`data-role="scan-authorized"`）；全息广告牌出现鹈鹕本人；发光二维码印（`data-role="postmark"`） |
| 21 | world21.js | `蒸汽波` / `Vaporwave`；桌面窗口、透视网格、大理石胸像；回收站与文件图标；复古对话框「邮件已发送」（`data-role="postmark"`）；卡顿循环感 |
| 22 | world22.js | `故障艺术` / `Glitch Art`；报错框「信件无法投递」（`data-role="error-box"`）；乱码归位（`data-role="address-raw"` 与 `data-role="address-fixed"` 可选）；错位分色错误图标（`data-role="postmark"`） |