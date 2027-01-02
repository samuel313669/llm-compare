# 合成大西瓜（Suika Merge）— 实施报告

## 1. 交付概览

- **交付物**：`index.html`（单文件、完全自包含、零外部依赖；纯 HTML5 Canvas + 原生 JavaScript + Web Audio API）。
- **体积**：135.0 KB，3381 行；6 个内联 `<script>` 模块 + 内联 CSS，无任何 `http(s)` 外链、无字体/图片/音频外部资源。
- **运行**：浏览器直接打开 `index.html` 即可离线秒开；支持桌面（鼠标/键盘）与移动端（触控拖放）。
- **核心玩法**：11 级手绘水果进化链（葡萄→樱桃→橘子→柠檬→猕猴桃→番茄→桃子→菠萝→椰子→半个西瓜→终极无敌大西瓜），前 5 级随机掉落，同级接触合并，连击倍率计分，两颗大西瓜相遇触发“终极爆瓜大满贯”双倍暴击；落定且凸出警戒线超过 1.5s 的水果进入 3s 闪现倒计时，超时结算；最高分 `localStorage` 持久化 + 本局最高水果成就 + 右侧 11 级图鉴。

## 2. 模块架构（均内联于 index.html，顺序即依赖顺序）

| 脚本 id | 全局导出 | 职责 |
| --- | --- | --- |
| `mod-data` | `SuikaData` | 11 级水果表（名称/英文/半径/分数/描述/色板）、`CONFIG` 物理与玩法常量、`fruitByLevel/clamp/easeOutCubic/mulberry32` 工具 |
| `mod-physics` | `SuikaPhysics` | 零依赖手写 2D 圆球物理：固定步长 1/120、每步 16 子步、顺序冲量速度求解（2 轮）+ 位置约束（3 轮）、库仑摩擦、滚动角速度、硬夹墙、静止/休眠判定与锚点休眠；`World/ Body/ DEFAULTS` |
| `mod-art` | `SuikaArt` | 11 级手绘水果（渐变果体、高光、果蒂/绿叶、纹路/籽点、`paintFace` 三套表情：happy 眨眼张嘴笑 / surprised 惊讶 / worried 忧虑+汗珠）；场景（天空、太阳、云、草坡、彩旗）、玻璃盒内部、警戒红线、木质边框渲染；离屏精灵缓存 `getSprite`；`drawStage/drawFruit/drawFruitIcon` |
| `mod-audio` | `SuikaAudio` | 100% Web Audio 合成：`playPop`（随等级更低沉浑厚、更长、更清脆；Combo 升调+泛音）、`playDrop`、`playWarnTick`、`playGrandSlam`、`playGameOver`；`unlock/setMuted/toggleMute/getHistory/getState` |
| `mod-effects` | `SuikaFx` | 果汁飞溅粒子（按水果色板）、闪光星、冲击波环、飘分/Combo/解锁提示/大满贯与金西瓜横幅、彩带、闪白、屏幕震动；`onMerge/onGrandSlam/onDrop/onGameOver/update/draw/getShake/getStats/reset` |
| `mod-game` | `SuikaGame` | 状态机、瞄准/投放/0.4s 冷却、合并扫描与防连击标记、膨胀推开与夹墙、大满贯、Combo 计分、解锁与图鉴、警戒判定与倒计时、结算面板与最高分持久化、输入（鼠标/触控/键盘）、rAF 主循环、调试 API |

数据流：`mod-game` 每帧 `world.step(dt)` → `processMerges()` → `updateWarnings(dt)` → 通过可选钩子调用 `SuikaFx/SuikaAudio`（缺失时自动降级）→ `render()` 按 `drawStage → 水果 → drawWarnings → drawAimAndCurrent → SuikaFx.draw` 绘制。

## 3. 关键实现细节

### 3.1 物理引擎

- 每固定步 1/120：先积分速度（重力 2200 + 指数阻尼 + 限速），再积分位置/角度，再收集接触（墙体 pen>0 + 球对 dist<rA+rB，并对休眠体按穿透/接近速度唤醒），随后 2 轮速度冲量（法向 + 库仑摩擦影响角速度）+ 3 轮位置修正（Baumgarte 比例 0.55、slop 0.04）+ 硬夹墙。
- 休眠：每固定步末基于锚点位移（`sleepMove 0.35px` / `sleepAngle 0.035rad` / `sleepSpinTol 1.5`）且速度 < 120 持续 0.5s → `sleeping=true` 并清零速度；被碰撞/推开/`wakeArea` 唤醒。
- 稳定性实测（Node）：30 颗动态堆叠 28s 后 30/30 休眠、最大重叠 0.086px、越界 0；密集 30 颗 14s 后 30/30 休眠、最大重叠 0.18px；确定性 maxDiff=0；性能约 0.4ms/帧。

### 3.2 合并 / 连击 / 大满贯

- 每帧收集同等级且 `dist ≤ rA+rB+2.4` 的水果对，命中即标记 `mergeFlag` 并 `break`（A-B-C 三连仅合并 A-B），再统一执行 `doMerge`。
- 新水果：接触中点、半径取高一级、位置夹进墙内（留 0.6px 安全边）、速度取父代均值×0.3 并额外上抛 26；`jellyT=0` 果冻缩放、`surprisedT=0.6` 惊讶表情。
- 膨胀推开：对半径 `R+r+96` 内邻居按接近度/重叠度施加温和外推速度（上限 320）并做 ≤24px 的外推位置修正后夹墙，同时唤醒；解决“大水果卡墙/卡邻居”。
- 得分：`FRUITS[newLevel].score × max(1, combo)`；连击窗口 1.15s，同帧多对合并依次累加。得分表 2/4/8/16/32/48/72/100/140/200。
- 大满贯：两颗 11 级相遇不再生成 12 级，两者消失、`base = 200 × 2 = 400` 再乘 Combo，`stats.grandSlams++`，触发全场推离与专属特效/和弦。

### 3.3 操作与冷却

- 鼠标移动实时更新瞄准（`(clientX-rect.left)/rect.width*600` 并按当前水果半径夹到盒内），鼠标按下即尝试投放；触控 pointerdown 仅瞄准、pointerup 投放；键盘 ←/→ 移动（Shift 加速）、空格/Enter 投放、结算时 Enter/Space/R 重开。
- 投放后 0.4s 冷却：当前水果显示环形冷却进度且半透明、不可再次投放；冷却结束前点击被静默拦截。
- 瞄准辅助：白色衬底 + 绿色渐变流动虚线（`setLineDash([7,9])` 负偏移流动）垂直垂落至预测落点，落点绘制半透明预测圈；当前待落水果带柔和光晕与轻微浮动。

### 3.4 反馈与音效

- 果冻缩放 `jellyScale(t) = (1-e^{-26t})·(1 + 0.34 e^{-7.2t} sin(29t))`（<0.85s），配合 0.6s 惊讶脸。
- 粒子/冲击波/飘分/Combo/横幅/彩带/闪白/震屏均按 `level/combo/firstUnlock/grandSlam` 分级；大满贯闪白 0.85、震幅 13、111 粒子 35 色、64 彩带、3 层冲击波。所有特效 2.4s 内自然清空，带数量上限（粒子 650、彩带 180）。
- 渲染震动采用 `translate + 轻微 zoom(≤3%)` 防露边；`ctx.setTransform(DPR… )` 支持 DPR≤2 高清画布（移动端 1200×1640）。
- 音频首次用户手势创建/恢复 `AudioContext`（遵守自动播放策略）；静音状态缓存于 `localStorage(suika_merge_muted_v1)`，开关按钮文案/图标/aria 同步。

### 3.5 警戒红线与结算

- 每颗水果每帧：`settled = speed < 14 && |av| < 0.45` → `settleTime += dt`，否则清零；`overLine = (y - r) < 196`。
- 仅当 `settleTime ≥ 1.5 && overLine` 时进入警告：`warning=true`、`warnTime += dt`、每 0.75s 触发一次滴答音（urgency 1→4）；`warnTime ≥ 3` 立即 `finalizeGame()`。一旦未落定或移出线外：`warning=false、warnTime=0`（倒计时真正取消）。
- 警告渲染：红色流动虚线闪烁圈 + 3s 时钟进度弧 + 数字气泡（剩余整秒）+ 危险光晕 + 水果忧虑表情；`warningIntensity` 驱动警戒线/边框泛红。
- 结算：`finalizeGame()` 固化状态与得分、比较/写入最高分（`suika_merge_best_v1`）、记录 `newRecord`、填充面板（本局得分、最高纪录、最高成就水果图标与全名、新纪录徽标）、播放下行结算音；0.45s 后 `showOverlay()` 淡入面板、`aria-hidden=false` 并聚焦“再来一局”。
- 重开（面板按钮 / 顶栏按钮 / Enter）：清空世界/特效/本局状态/解锁图鉴/冷却/瞄准/警戒强度，保留最高分，隐藏面板。

## 4. 验证结论

全量回归 **395 项断言全部通过**（详见 `artifacts/TEST_LOG.md` 与 `artifacts/logs/`）：

- Node 单元：美术/自包含 25、物理 31、音频 56、特效 40。
- Playwright E2E：Phase1 19、Phase3 71、Phase4 41、Phase5 74、Phase6 38。
- 性能：30 颗密堆单帧物理+渲染 0.62ms；真实 rAF 平均 56.9fps（p95 18.2ms）。
- 离线：CDP 断网重载仅 1 次本地文件请求，功能完好、零报错。
- 稳定性：28 连投长局 0 NaN、0 越界、最大重叠 0.056px、16 颗全部休眠。

## 5. 文件清单

- `index.html` — 最终交付物（单文件游戏）。
- `docs/plan.md` — 原始需求；`docs/phases.md` — 阶段计划；`docs/implementation-report.md` — 本报告。
- `tests/` — `harness.mjs`、`e2e_common.py`、4 个 Node 单测（`test_phase1_art.mjs`、`test_phase2_physics.mjs`、`test_phase4_audio.mjs`、`test_phase4_fx.mjs`）、5 个 E2E（`e2e_phase1.py`、`e2e_phase3.py`、`e2e_phase4.py`、`e2e_phase5.py`、`e2e_phase6.py`）。
- `artifacts/logs/*.log` — 9 份测试原始日志；`artifacts/phase1..6/*.png` — 各阶段验收截图；`artifacts/TEST_LOG.md` — 测试验收汇总。
- `.tmp/` — 临时调试脚本（非交付物）。所有产物均在项目目录内。

## 6. 后续可扩展（不影响当前验收）

- 可加入难度曲线（如随分数收窄掉落池或加快警戒），当前按需求保持 1..5 级均匀随机与固定 1.5s/3s 阈值。
- 可增加成就系统持久化、每日挑战（`?seed=` 已为每日种子预留入口）与音效音色主题切换。