# iPod Classic · 单文件交互复刻

一个完全自包含的 `index.html`：纯 HTML + CSS + 原生 JavaScript + Web Audio API + Canvas + 内联 SVG，无外链图片、字体、音频素材或第三方库。打开即用，像素级还原经典 Apple iPod Classic（经典银灰 / 磨砂黑双色可选）。

## 快速开始

- 直接双击打开项目根目录的 `index.html`（无需构建、无需本地服务器、无需联网）。
- 建议使用最新版 Chrome / Edge / Safari，桌面端体验最完整；手机端（如 390×844）同样可以完整显示和触控操作。

## 还原内容

### 工业机身与屏幕

- 两种阳极氧化铝质感外壳：经典银灰与磨砂黑（CSS 金属渐变 + 拉丝高光 + 倒角高光 + 投影）。
- 玻璃质感内嵌彩屏：顶部状态栏（当前标题、播放图标、四格绿色电量）、抗眩光玻璃叠层、内凹边框。
- 标志性 Click Wheel 触控圆盘（上 MENU / 下 ▶︎❙❙ / 左 |◀◀ / 右 ▶▶| 四分区压印）与中央微凹确认键。
- 侧边说明区、实时状态说明与「操作指南」，随设置同步更新。

### Click Wheel 手势

- **画圈滚动**：鼠标 / 触摸按住圆盘绕圆心拖动，基于 `atan2` 计算角度增量（约 15° 一格），支持顺时针 / 逆时针，并带累计角度与跨圈处理。
- **其他输入**：鼠标滚轮、键盘 ↑ / ↓、Enter / Space、Esc（返回）、范围键。
- **四分区点击**：圆环上 / 下 / 左 / 右分别对应 MENU、播放暂停、上一首、下一首；列表内左右边缘也可返回 / 进入。
- **机械咔嗒声**：每次有效滚动通过 Web Audio 合成短促清脆的 Click Sound，可在 Settings 中开关。
- **长按快进 / 快退**：在 Now Playing 页面按住圆环右 / 左边缘约 460ms 进入 8× 快进 / 快退，松开恢复；暂停态下长按仅拖动进度、不自动开始播放。

### 多级菜单与内置曲库

- 根菜单：`Music`、`Photos`、`Extras`、`Settings`、`Shuffle Songs`。
- `Music`：`Cover Flow`、`Playlists`、`Artists`、`Albums`、`Songs`、`Genres`；后四项分别按歌单 / 艺人 / 专辑 / 风格筛出对应歌曲列表。
- 页面切换采用真实滑入 / 滑出过渡，返回时保留上级列表滚动位置与 Now Playing 位置。
- `Shuffle Songs` 随机抽取一首开始播放。
- `Photos`：3 张纯 SVG 艺术画作列表 → 全屏查看器（↓ / ↑ 切换）。
- `Extras`：`Brick` 打砖块彩蛋、`Notes` 便签、`About` 关于页。
- `Settings`：`Front Color`（Silver / Black）、`Click Sound`（On / Off）、`Backlight`（On / Off）、`Reset Settings`、`About`。
  - 所有设置与音量（`ipod-classic-settings-v1`）持久化到 `localStorage`。
  - 背光关闭时屏幕变暗并保留微光可读。

### Now Playing 与实时合成配乐

六首原创怀旧旋律全部由 Web Audio API 实时合成（振荡器 / 噪声 / 滤波器 / ADSR / 共享延迟 / 动态压缩），没有任何音频文件或 Base64：

| # | 歌名 | 风格 | BPM | 和弦进行 | 时长 |
|---|------|------|-----|----------|------|
| 1 | Midnight Drive | Synthwave | 104 | Am–F–C–G | 55s |
| 2 | Summer Tape | City Pop | 108 | Dm7–G7–Cmaj7–Am7 | 53s |
| 3 | Rainy Window | Lo-fi | 76 | Dm9–G13–Cmaj9–Am9 | 51s |
| 4 | Paper Planes | Indie Pop | 120 | G–D–Em–C | 56s |
| 5 | Last Bus Home | Dream Pop | 84 | Bbmaj7–Gm7–Ebmaj7–F | 57s |
| 6 | Neon Arcade | Synthpop | 122 | Cm–Ab–Eb–Bb | 55s |

- 每首配有独立的 4 小节和弦进行、32 步主旋律、贝斯型与不同配器（Pad / 锯齿主音 / 电钢 / 三角波 / 吉他琶音 / 铃铛 / Square 芯片音 / 鼓组 / 沙锤 / 铃鼓 / 雨声与黑胶噪声床等）。
- **详情视图**：纯 SVG 封面、歌名、艺人、专辑、风格、年份、PLAYING 徽标与 5 根实时均衡器柱；底部进度条显示已播时间、进度填充、旋钮与剩余时间。
- **大封面视图**：点击中央键在详情 / Art 大封面之间切换；暂停时封面出现半透明 Pause 遮罩。
- **静态音量 HUD**：Now Playing / Cover Flow 下滚轮调节音量（每格 ±0.05），顶部滑入 HUD 并显示百分比，约 1.4 秒后自动隐藏。
- 曲终自动切到下一首；离开 Now Playing 返回列表后音乐继续，状态栏播放图标保持亮起。
- 原生 `AudioContext` 在首次用户手势后解锁（浏览器自动播放策略）。

### 纯 SVG / Canvas 视觉

- 6 张专辑封面与 Photos 画作全部为内联 SVG 渐变 / 图案（按实例加唯一 ID 前缀，避免重复）。
- `Brick`：640×438 内联 Canvas（9 列 × 多行彩色砖块、3 条命、挡板物理反弹、计分、发球 / 暂停 / 继续）。
- 无 `<img>`、无位图、无外链图标字体；所有图标为内联 SVG path。

## 操作速查

| 场景 | 操作 |
|------|------|
| 菜单 | 圆盘画圈 / 滚轮 / ↑↓ 移动选中项；Enter / Space / 中央键进入；Esc / 圆环上缘 / 左缘返回 |
| 任意界面 | 圆环上缘 = MENU，下缘 = 播放/暂停，左缘 = 上一首，右缘 = 下一首；中央键 = 确认 |
| Now Playing | 滚轮调音量；Space 或圆环下缘播放/暂停；圆环左右缘切歌；中央键切换详情/Art；长按圆环左右缘 8× 快进/快退 |
| Cover Flow | 滚轮 / 圆盘左右滑动 3D 封面；中央键播放当前封面对应歌曲 |
| Photos | 列表 Enter 全屏查看；↓ / ↑ 切换；Esc 返回 |
| Brick | 滚轮 / 圆盘左右移动挡板；Enter / Space / 中央键发球、暂停、继续；Esc 退出并停止循环 |
| Settings | Enter 选择；Front Color 即时换色；Backlight 即时生效；Reset Settings 一键恢复默认并持久化 |

## 无障碍与适配

- `<html lang="zh-CN">`、唯一 `<h1>`、`role="menu" / "menuitem"` 与 `aria-selected`、屏幕页 `aria-live="polite"`。
- Click Wheel 与中央键有中文 `aria-label`，可通过 Tab 聚焦并用 Enter 激活；`:focus-visible` 轮廓清晰。
- 状态栏电池带 `role="img"` 与中文 `aria-label`，Canvas 带可读说明。
- 支持 `prefers-reduced-motion: reduce`：页面过渡近乎即时、均衡器 / HUD 过渡关闭。
- 390×844 移动端：自适应缩放整机完整落在视口内，无横向溢出，圆盘与中央键保持可触控尺寸。

## 测试与验证

自动化测试位于 `tests/`，使用 Playwright 驱动本机缓存的 headless Chromium，全部针对本地 `file://` 打开 `index.html`，并校验无 console error / page error / 外部请求。

```powershell
$root = (Get-Location).Path
$env:TEMP = Join-Path $root '.tmp'
$env:TMP = Join-Path $root '.tmp'
$env:NODE_COMPILE_CACHE = Join-Path $root '.tmp\node-compile-cache'

node tests/phase1.test.cjs   # 舞台布局 / 机身 / 静态骨架（6 项）
node tests/phase2.test.cjs   # 导航 / 圆盘手势 / 点击音 / 设置基础（9 项）
node tests/phase3.test.cjs   # Cover Flow / Photos / Brick / Notes / Settings（7 项）
node tests/phase4.test.cjs   # Now Playing UI / 6 首实时合成 / 音量 HUD / 快进快退（12 项）
node tests/phase5.test.cjs   # 静态自包含审计 / 无障碍 / 减弱动效 / 移动端 / 最终视觉（6 项）
```

- `tests/helpers.cjs` 封装浏览器启动、错误与外部请求采集。
- 所有测试产物、截图与临时文件均限定在当前项目目录内：截图在 `artifacts/`，临时缓存与调试脚本在 `.tmp/`。
- `tests/phase5.test.cjs` 的静态审计会检查：仅 1 个内联 `<style>` 与 1 个内联 `<script>`、无 `<script src>`、无 `<link>`、无 `<img>` / 音视频 / iframe / SVG `<image>`、无 `http(s)://`、无 Base64 data URI、无 `@import`、无 `fetch` / `XHR` / `WebSocket`、无 `xmlns`、无 TODO / 占位 / Lorem、无 console 输出。

## 目录结构

```
.
├── index.html               # 唯一交付物：单文件自包含 iPod Classic
├── README.md                # 本说明
├── docs/
│   └── plan.md              # 原始需求
├── tests/
│   ├── helpers.cjs
│   ├── phase1.test.cjs
│   ├── phase2.test.cjs
│   ├── phase3.test.cjs
│   ├── phase4.test.cjs
│   └── phase5.test.cjs
├── artifacts/               # 各阶段与最终截图（PNG）
└── .tmp/                    # 临时缓存与调试脚本（非交付）
```

## 实现要点

- 状态集中管理：`window.iPod.getState()` 返回主题、音量、当前页、曲目、实时播放位置、`npView`、`seeking` 等；`getDebug()` 暴露导航栈与音乐引擎统计，便于自动化测试。
- 音乐调度：25ms 定时前瞻调度（horizon ≈ 0.18s，落后跳步），70ms 时钟刷新进度 / 曲终切歌；`musicFade → musicGain → DynamicsCompressor → AnalyserNode → destination` 链路，暂停与切歌平滑淡出并回收节点，避免爆音与节点泄漏。
- 手势：圆盘按下记录基准角度，移动累计角度差，每超过 15° 触发一步并播放 click；支持跨 ±π 回绕与多圈。
- 所有视觉资源（封面、图标、Photos、状态栏、均衡器）均为内联 SVG 或 CSS / Canvas 绘制，零网络请求。

## 已知边界

- 音频合成依赖浏览器 Web Audio API 支持；首次发声需要一次用户手势解锁 `AudioContext`。
- `localStorage` 在部分浏览器 `file://` 隐私模式下可能不可用，此时设置仅在当前会话生效（代码已做 try/catch 降级）。
- 字体使用系统字体栈（`-apple-system, "Segoe UI", "PingFang SC", "Microsoft YaHei", sans-serif`），不加载外部字体。