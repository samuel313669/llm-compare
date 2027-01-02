# CyberPinball · 赛博霓虹物理弹球机

> 单文件、零依赖、可离线运行的赛博霓虹街机弹球机：**纯 HTML5 Canvas + 原生 JavaScript + 手写 2D 刚体物理 + Web Audio 实时合成音效**，无任何外部库、外部字体、图片或网络请求。

直接双击打开 **`index.html`** 即可游玩（约 194 KB，一个文件包含全部 HTML / CSS / JS）。

| 桌面端（1440×900，居中 9:16） | 移动端（390×844，满宽） |
| --- | --- |
| ![桌面主画面](artifacts/screenshots/phase5_desktop_action.png) | ![移动端双球](artifacts/screenshots/phase5_mobile_action.png) |
| ![桌面结束面板](artifacts/screenshots/phase5_desktop_gameover.png) | ![移动端蓄力](artifacts/screenshots/phase4_mobile_charge.png) |

---

## 一、玩法规则

- **3 颗生命球**：球从底部落球口掉落后扣 1 命；仍有剩余生命时 0.85 秒后自动补球到发射道，3 颗全部用完进入 `GAME OVER`（按 `Enter` / 点击屏幕重新开始）。
- **翻滚通道升倍率**：顶部 3 条翻滚通道全部点亮 → 立即获得 **1500** 分并永久点亮倍率徽章：`×1 → ×2 → ×3`（封顶 3 倍，第 3 次全亮仍发封顶奖励）。全亮后通道短暂闪烁约 0.9 秒再熄灭；倍率跨球保留，新开一局重置为 `×1`。
- **左右靶牌组（Drop Targets）**：左 3 张、右 3 张霓虹靶牌，击中即倒下；一组 3 张全倒触发 **Bank Clear +2000**，1.35 秒后（且确认球不在靶牌位置时）自动复位。
- **双球狂欢 Multiball**：清空**两个靶牌组**（左右各一次）后，额外释放第 2 颗金色发光弹球同场作战（+2000）；连击达到 8 且本球尚未用过 Multiball 时会提前触发（奖励 1500×倍率）。每颗球只触发一次，掉落一命后重置。
- **连击 Combo**：3.2 秒内连续命中任意机关累计连击，额外奖励 `min(600, combo × 15) × 倍率`（连击 ≥2 起算），每 4 连击弹出 `COMBO MILESTONE` 庆祝。连击数实时显示在顶部 `COMBO ×N` 胶囊中，结束面板会记录本局最佳连击。
- **轻摇（Nudge）**：轻微晃动台面给球一个扰动，带冷却时间；连续滥用会自动累积 `autoNudge`（自动回正/警告效果音）。
- **最高分**：破纪录时 HUD 的 `BEST` 下方出现 `NEW RECORD`，结束后写入 `localStorage`，刷新或重开浏览器仍保留。

### 计分表

| 事件 | 基础分 | 说明 |
| --- | ---: | --- |
| 弹射蘑菇 Pop Bumper（PULSE / HEXA / NOVA / VOLT） | 100 | 强冲量弹开 + 火花 + 闪缩 |
| 三角弹力壁 Slingshot（左 / 右） | 60 | 白热闪光 |
| 翻滚通道 Rollover Lane（左 / 中 / 右） | 250 | 3 条全亮额外 +1500 |
| 靶牌 Drop Target | 300 | 一组 3 张全倒 +2000（Bank Clear） |
| 双球 Multiball | 2000 | 第 2 次清空靶组时释放金球 |
| Multiball Jackpot | 1500 × 倍率 | 已用过 Multiball 后再次满足条件 |
| Combo 奖励 | `min(600, combo×15) × 倍率` | 连击 ≥2，3.2s 窗口 |

得分 = 基础分 × 当前倍率（+ 连击奖励）。

---

## 二、操作方式

| 动作 | 键盘 | 鼠标 / 触屏 |
| --- | --- | --- |
| 左挡板 | `A` / `←` / 左 `Shift` | 点击或按住**左半屏** |
| 右挡板 | `D` / `→` / 右 `Shift` | 点击或按住**右半屏**（游玩中） |
| 弹簧蓄力 / 发射 | 按住 `空格` / `↓` 蓄力（约 0.85s 满），松开发射 | 发射待机时按住**右半屏**蓄力，松开发射 |
| 轻摇台面 | `Z` 或点击底部 `NUDGE 轻摇` 按钮 | 点击底部 `NUDGE 轻摇` 按钮 |
| 静音 / 取消静音 | `M` 或点击右上角扬声器按钮 | 点击右上角扬声器按钮 |
| 游戏结束后重开 | `Enter` / `空格` | 点击屏幕任意处 |

- **多点触控**：移动端支持双指同时按住左右半屏分别控制两块挡板，也支持一指按住右半屏蓄力、另一指拍挡板。
- **蓄力命中区**：发射道右侧 PWR 能量条实时显示蓄力百分比（发射速度 2100 → 2950 px/s）；挡板会按当前蓄力给出提示胶囊（「按住 空格 / 右半屏 蓄力」/「POWER xx%」）。
- 切到后台或窗口失焦时自动松开所有按键/触点，防止挡板卡住。

---

## 三、球台机关布局（逻辑画布 720 × 1280，9:16 竖向）

- **右侧弹簧发射通道**（x 636–680）：锯齿弹簧随蓄力压缩 + 推板 + 球杆旋钮；松手后金属球沿顶部弧形导轨射出，通过顶部单向门进入主台面，进入后单向门自动关闭（红色发光条），防止球倒流回发射道。
- **顶部 3 条翻滚计分通道**（y≈222）：左 / 中 / 右三条通道，中间由导流隔板分隔；全亮升倍率。
- **4 个高能弹射蘑菇**（物理半径 31、视觉半径 35、kick 560）：PULSE（青，344,326）、HEXA（粉，240,434）、NOVA（紫，448,434）、VOLT（金，344,544），各自带旋转分段光环与名字。
- **左右下角三角弹力壁**（Slingshots）：左 (40,860)-(40,1000)-(164,1000)，右 (636,860)-(636,1000)-(512,1000)，kick 620。
- **左右侧边 6 张靶牌**：左 x 40–55、右 x 621–636，三排 y=575/630/685，倒牌后自动复位。
- **底部挡板**：左枢轴 (196,1074)、右枢轴 (480,1074)，长 128、半径 11，最高角速度 17.5 rad/s；持球 Trapping 可稳稳接球瞄准，尖端击球线速度 `ω × r` 更大、飞得更快更有力。
- **落球口**：y=1192 居中漏斗，球掉出即失一命；两侧 (160,800) / (516,800) 各有一根发光立柱；HUD 与底部控制条常驻显示键位提示。

---

## 四、技术实现

### 模块结构（`src/` 经 `tools/build.py` 内联进单个 `index.html`）

| 源文件 | 职责 |
| --- | --- |
| `src/index.template.html` | 单页骨架：`<canvas id="game" width="720" height="1280">` + 内联 `<style>` / `<script>` 占位 |
| `src/style.css` | 深黑底 + 霓虹氛围、居中 9:16 舞台、移动端满宽适配、禁止滚动/缩放/长按菜单 |
| `src/physics.js` | 手写 2D 刚体物理：刚体球、线段/圆/胶囊/旋转挡板碰撞体、8 子步长求解、位置投影、速度钳制、NaN 保护、事件冷却 |
| `src/table.js` | 球台几何、机关与全部碰撞体定义（id 一一对应）、颜色与 UI 命中矩形、发射道/单向门/靶牌/蘑菇/通道参数 |
| `src/game.js` | 规则状态机：`serve / inTransit / playing / drained / gameover`，计分、连击、倍率、靶组复位、Multiball、生命、最高分、存档读写、事件总线 |
| `src/audio.js` | Web Audio 纯代码合成音效引擎（振荡器/噪声/滤波器/包络），按手势懒解锁，主增益与静音持久化 |
| `src/effects.js` | 确定性（xorshift）粒子上限 260、球体流光拖尾（最多 18 点）、冲击波光环、漂浮得分、屏闪、碰撞震屏 |
| `src/render.js` | 赛博霓虹渲染器：720×1280 离屏静态层预渲染 + 动态层裁剪重绘，HUD、Game Over 面板、控制条提示、移动端提示、兜底渲染 |
| `src/main.js` | 启动引导、固定 60Hz 步进、键盘/鼠标/多点触控输入、静音与重开、`window.__CYBER_PINBALL__` 调试与测试 API |
| `tools/build.py` | 单文件构建器：内联 CSS + 7 个 JS 模块，静态扫描禁止任何外部引用，`--strict` 校验模块齐全 |

### 物理引擎（`src/physics.js`）
- **固定步长 1/60 s，每帧 8 次子步长（h = 1/480 s）**；每子步依次执行：积分 → 边界/静态碰撞体求解（圆-线段、圆-圆、圆-胶囊）→ 旋转挡板碰撞（相对速度 = 球速 − `ω × r`）→ 严格位置投影 → 速度钳制（`maxSpeed = 3000 px/s`）→ NaN 守卫。
- 重力 1500 px/s²，球半径 11.5，碰撞恢复系数/摩擦按材质配置；弹力壁/蘑菇/靶牌生效后带事件冷却（0.06–0.075 s）避免单次接触刷事件。
- 每帧末尾再做 3 次位置投影 + 速度钳制 + NaN 保护，形成「子步求解 + 帧末安全网」双保险；`hookErrors` / `bridgeErrors` 计数在零穿墙测试中始终为 0。

### 音频（`src/audio.js`）
- 所有音效均由 Web Audio API 实时合成：弹簧蓄力拉紧（锯齿波上滑 + 滤波）、发射冲击、挡板机械「咔嗒」、蘑菇叮咚、弹力壁、靶牌、通道、升倍率琶音、Bank Clear、Multiball、失球、Game Over 等，并带低频氛围脉冲。
- **懒解锁**：页面加载时不创建 `AudioContext`（静音状态也不创建），首次键盘/触控手势后才创建并 `resume()`；`MASTER_GAIN = 0.62`，静音时主增益压到 0.0001 且写入 `localStorage`。
- Phase 3 用 `OfflineAudioContext` 对各类音效做波形级校验（非零峰值、时长、频谱特征、淡出无爆音）。

### 渲染与特效（`src/render.js` / `src/effects.js`）
- 静态层（背景网格、柜体边框、HUD 底、穹顶弧、墙/弹力壁/漏斗/通道/靶牌壳/柱/挡板轴/发射道箭头与 PWR 扫描线、暗角）一次预渲染到离屏 `720×1280` 画布；每帧仅裁剪 `(0, 89, 720, 1098)` 区域重绘动态内容 + 震屏位移，最后叠加 HUD、屏闪与遮罩。
- 以 `game.time` 为动画时钟，画面完全确定、可回放（测试中 `setAutoLoop(false)` + `advanceFrames(n)` 逐帧复现）。
- 特效由 `game` 事件驱动：bumper / sling / target / lane / lanesComplete / bankClear / multiball / comboMilestone / drain / ballLost / gameOver / nudge / launch / gateClose / newHighScore / flipper 等均有独立粒子、光环、漂浮文字与屏闪；拖尾按球轨迹采样，传送（距离 >110）自动清空旧轨迹。
- **响应式**：桌面端 9:16 居中并按设备像素比渲染；移动端满宽适配，底部控制条追加触控提示行（「移动端：左右半屏拍打挡板 · 发射时按住右半屏蓄力」）。

### 持久化
| `localStorage` 键 | 内容 |
| --- | --- |
| `cyberpinball.highscore.v1` | 历史最高分（整数） |
| `cyberpinball.muted.v1` | 静音状态（`'1'` / `'0'`） |

读写均做 `try/catch` 与合法性校验，禁用 `localStorage` 的环境下自动退化为内存态，不影响游玩。

### 测试与调试 API
`window.__CYBER_PINBALL__` 暴露：`phase / version / game / table / physics / renderer / audio / effects / ui / autoLoop / setAutoLoop / advance / advanceFrames / renderOnce / restart / toggleMute / nudge / snapshot()`；`game` 上另有 `debugStartPlaying / debugTeleport / debugSpawnBall / debugDrainAll / debugResetHighScore` 等确定性调试入口，供 E2E 与压力测试复用。

---

## 五、分阶段实施与验收结果

按 `docs/PHASES.md` 推进：**每个阶段先跑通对应测试（日志留档 `artifacts/logs/`）再进入下一阶段**，Phase 4–6 额外人工复核截图（`artifacts/screenshots/`）。

| 阶段 | 内容 | 验收测试 | 结果 |
| --- | --- | --- | ---: |
| Phase 0 | 工程脚手架、单文件构建、Playwright 测试底座 | `tests/test_phase0_boot.py` | **21 / 21** |
| Phase 1 | 手写 2D 刚体物理引擎 + 极限压力 | `tests/test_phase1_physics.js`（Node）+ `tests/test_phase1_browser.py` | **52 / 52**、**11 / 11** |
| Phase 2 | 球台几何、机关、游戏状态机与规则 | `tests/test_phase2_game.py` | **116 / 116** |
| Phase 3 | Web Audio 合成音效与氛围脉冲 | `tests/test_phase3_audio.py` | **60 / 60** |
| Phase 4 | 霓虹渲染、HUD、特效、交互、响应式 | `tests/test_phase4_visual.py` + 截图复核 | **60 / 60** |
| Phase 5 | 全链路 E2E、80 秒随机压力、性能、持久化、移动端触控、最终截图 | `tests/test_phase5_e2e.py` | **39 / 39** |
| Phase 6 | 交付：README、交付验收、单文件发布/本地交付 | `tests/test_phase6_delivery.py` | **45 / 45** |

### Phase 5 关键验收数据（`artifacts/logs/phase5_e2e.log`）
- **80 秒随机压力**（4800 帧，含真实点按、轻摇、周期扰动与失球）：5 次发射、330 次挡板按压、21 次蘑菇、16 次弹力壁、23 次靶牌、5 次落球、1 次完整游戏结束并重开；零穿墙 / 零 NaN / 零超速 / 挡板角度零越界，平均 1.1 ms/帧（headless）。
- **真实键盘全链路**：按住 `空格` 蓄力 0.784 → 发射进入主台面（300 分）→ 单向门关闭 → 首次手势解锁音频（35 个音效）→ `A`+`→` 双挡板 → 撞蘑菇 100 分 → 弹力壁 → 3 条通道两次全亮升到 `×2`、`×3` → 左靶组全倒 → 右靶组全倒触发 Multiball 生成金色奖励球（2 球在场）→ 总分 32,415；事件流覆盖 17 类事件，音频触发 166 次 / 事件音效 35 次 / 零错误。
- **结束与持久化**：3 次落球进入 Game Over 并写入 `localStorage`（`'32415'`）；`Enter` 重开保留最高分；`M` 静音写入 `'1'`；刷新页面后 `highScore` 与 `muted` 均恢复，且刷新后未创建 `AudioContext`；再按 `M` 解锁并写回 `'0'`。
- **性能（headless）**：完整帧（物理 + 特效 + 渲染）1.5 ms、纯渲染 0.33 ms、快照 0.003 ms。
- **移动端 390×844**：触控蓄力发射、双指挡板、双球 + 粒子特效截图；零控制台错误 / 零页面异常 / 零外部请求。

> 说明：`tests/test_phase5_e2e.py` 随机压力段的阈值（如发射 ≥5、蘑菇 ≥5、落球 ≥3）用于保证测试确实玩到了各条路径而非静置空转；物理与规则本身的断言（零穿墙、零 NaN、计分、事件、持久化）均为硬断言。

---

## 六、构建与测试

环境：Windows + Python 3.13（`playwright`、`Pillow`、`pytest` 可选）+ Node.js 22 + Microsoft Edge（Playwright 持久化上下文；缺失时自动回退到本机 Playwright Chromium headless shell）。所有临时文件、浏览器 Profile、日志、截图均写入项目目录内（`.tmp/`、`artifacts/`）。

```powershell
# 重新构建单文件（严格模式：要求 7 个 JS 模块齐全）
python tools/build.py --strict

# 各阶段验收（可单独运行；退出码 0 表示全部通过，日志写入 artifacts/logs/）
python tests/test_phase0_boot.py
node tests/test_phase1_physics.js
python tests/test_phase1_browser.py
python tests/test_phase2_game.py
python tests/test_phase3_audio.py
python tests/test_phase4_visual.py
python tests/test_phase5_e2e.py
python tests/test_phase6_delivery.py
```

- 构建器会静态扫描产物：禁止 `<script src>`、`<link href>`、`@import`、`url(http…)`、任何 `http(s)://` 字面量、`<img>`、`<audio>/<video>/<iframe>` 等外部引用，命中即构建失败。
- Phase 6 测试会重新执行 `tools/build.py --strict` 校验 `index.html` 与源码同步，扫描产物自包含性，核对 README、全部阶段日志与最终截图，并在桌面 + 移动端真实浏览器中做最终交付冒烟（版本号 `1.0.0` / phase `6`、零报错、零外部请求、触控发射、本地存档键存在）。

---

## 七、目录结构

```
├─ index.html                  ← 最终交付物（单文件自包含，~194 KB）
├─ README.md
├─ docs/
│  ├─ plan.md                  原始需求规格
│  └─ PHASES.md                Phase 0–6 实施与验收计划
├─ src/
│  ├─ index.template.html      单页模板
│  ├─ style.css
│  ├─ physics.js  table.js  game.js  audio.js  effects.js  render.js  main.js
├─ tools/build.py              单文件构建 + 自包含扫描
├─ tests/
│  ├─ harness.py               Reporter / BrowserSession / run_main
│  ├─ test_phase0_boot.py  test_phase1_physics.js  test_phase1_browser.py
│  ├─ test_phase2_game.py  test_phase3_audio.py  test_phase4_visual.py
│  ├─ test_phase5_e2e.py   test_phase6_delivery.py
├─ artifacts/
│  ├─ logs/                    phase0_boot.log … phase6_delivery.log
│  └─ screenshots/             phase0_boot.png、phase2_*、phase4_*、phase5_*、phase6_*
└─ .tmp/                       临时浏览器 Profile / 缓存（可随时删除）
```

---

## 八、自包含与交付

- `index.html` 为**唯一运行产物**：CSS 内联在唯一的 `<style>`，7 个 JS 模块按 `physics → table → audio → effects → game → render → main` 顺序内联在唯一的 `<script>`；无外部脚本/样式/字体/图片/音频，无 `fetch` / `XMLHttpRequest`，可直接 `file://` 双击离线运行，也可放进任意静态服务器或作为网页链接访问。
- 交付时默认发布为在线网页链接（`present_files` 展示在线页面）；若发布不可用或超时，则降级为直接交付本目录下的 `index.html` 本地文件。
- 兼容目标：现代桌面与移动浏览器（Chrome / Edge / Safari，支持 ES5+ 语法特性：`PointerEvent`、`Map`、`localStorage`、Web Audio API）；不支持 Web Audio 的环境下静默降级为无声运行，所有玩法不受影响。

## 九、设计取舍

- **确定性**：固定 60Hz 步进 + 确定性 RNG，保证测试可逐帧复现；真实浏览器由 `requestAnimationFrame` 驱动并在帧间累计时间补齐固定步。
- **性能**：静态层离屏预渲染、发光贴图缓存、粒子数量上限 260、拖尾最多 18 点，保证多球 + 满特效仍远低于 16.6 ms 帧预算。
- **手感**：挡板用角加速度 + 角速度上限驱动，允许轻微惯性过冲；`ω × r` 线速度传递让挡板尖端击球明显强于根部，支持按住挡板持球瞄准。
- **离线存档**：仅保存最高分与静音偏好，不保存局内进度；清空站点数据即可重置。