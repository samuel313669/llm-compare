请在一个独立的单文件 HTML 中（纯 HTML + CSS + 原生 JavaScript + Web Audio API，无外部图片与库），像素级还原一台经典的 **Apple iPod Classic（经典银灰/磨砂黑双色可选）**。

还原细节与交互要求：
1. 精致工业机身：细腻金属拉丝梯度外壳、玻璃质感内嵌彩屏（带经典顶部状态栏：标题、播放小图标与绿色电量格）、标志性 **触控圆盘（Click Wheel）** 与中央微凹确认键。
2. 灵魂触控圆盘手势：
   - 既支持**鼠标按住圆盘沿顺时针/逆时针画圈滚动**（精准计算相对圆心的角度增量 `atan2`），也支持滚轮与键盘上下回车键操控；
   - 每滚动一格菜单，通过 Web Audio API 发出短促清脆的经典 iPod **机械“咔嗒”声（Click Sound，可在设置里开关）**！
3. 完整的层级菜单与内置曲库/彩蛋：
   - 真实多级滑入/滑出切换动画（`Music → Songs / Playlists`、`Now Playing`、`Extras → Brick 打砖块小游戏`、`Settings → 机身换色 / 点击音效 / 背光`）；
   - `Now Playing` 界面展示纯 CSS/SVG 艺术专辑封面、歌名、滚动进度条与 Web Audio 实时合成播放的多首怀旧旋律（支持上一首/下一首/播放暂停与长按快进）。

---

## 实施计划

### 阶段 1：机身与屏幕骨架
- [x] 单文件 `index.html`：银灰/黑机身 CSS、玻璃屏、状态栏（标题/播放图标/电量）、Click Wheel 与中央键视觉
- **验证**：`npm test -- tests/phase1-chassis.spec.js`

### 阶段 2：圆盘与键盘输入 + 咔嗒声
- [x] `atan2` 画圈滚动、滚轮、方向键/回车；菜单高亮与 `clickSound` 合成（设置可关）
- **验证**：`npm test -- tests/phase2-input.spec.js`

### 阶段 3：层级菜单与滑入滑出动画
- [x] Music / Extras / Settings 及子页；内置曲目列表；导航栈与 CSS 过渡
- **验证**：`npm test -- tests/phase3-menu.spec.js`

### 阶段 4：Now Playing 与 Web Audio 旋律
- [x] 专辑封面 SVG/CSS、进度条、多曲合成播放、上一首/下一首/暂停、按住快进
- **验证**：`npm test -- tests/phase4-now-playing.spec.js`

### 阶段 5：Brick 小游戏与设置项
- [x] Extras → Brick；Settings：换色 / 点击音效 / 背光
- **验证**：`npm test -- tests/phase5-extras-settings.spec.js`

## 验收标准
- 全部阶段测试通过：`npm test`
- 无外部图片与第三方库；仅 `index.html` 为交付物（测试与 `package.json` 为开发辅助）