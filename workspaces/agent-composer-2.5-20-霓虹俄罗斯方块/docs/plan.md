请在一个完全自包含的单文件 HTML 中（纯 HTML5 Canvas + 原生 JavaScript + Web Audio API，无任何外部素材与库），打造一款手感媲美商业独立游戏的 **“赛博霓虹俄罗斯方块（Neon Tetris）”**。

核心玩法与“游戏手感（Game Juice）”要求：
1. 严谨的标准俄罗斯方块规则：
   - 标准 10×20 棋盘 + 7-Bag 随机发牌系统（保证每 7 块必不重复出现，绝不出现连续 5 个 S 块的恶臭随机）；
   - **半透明落点投影（Ghost Piece）**、下一个方块预览队列（Next 3）以及 **暂存方块槽（Hold，按 C / Shift 键）**；
   - 支持基础踢墙旋转（Wall Kick），靠墙旋转不卡死；支持软降（↓）、硬降瞬间落底（空格键）以及锁定前短暂缓冲（Lock Delay）。
2. 爽感拉满的视听反馈：
   - 暗黑赛博网格背景 + 发光渐变霓虹方块；
   - 硬降时带向下拖影微震屏；消除行（特别是 4 行 Tetris 消除或 Combo 连击）时触发绚丽的方块爆裂发光粒子特效与动态飘字（`SINGLE / DOUBLE / TRIPLE / TETRIS! / COMBO x3`）；
   - 使用 Web Audio API 纯代码合成清脆的移动、旋转、硬降落底、消行升调连击与 Game Over 复古电子音效（支持一键静音）。
3. 完整产品闭环：
   - 精致的开始界面、随时暂停（P/Esc）、结算弹窗与 `localStorage` 最高分持久化记录；
   - 同步显示分数、已消行数、当前等级（随等级平滑加快下落速度），同时兼顾桌面键盘与移动端触控按钮操作。

---

## 实施计划（分阶段）

> 严格对应上文三个编号章节。每阶段完成后运行对应测试，全部通过后再勾选并进入下一阶段。

### 阶段 1 — 1. 严谨的标准俄罗斯方块规则
- [x] 单文件 `index.html`、`tests/` 与 `package.json`
- [x] 10×20 棋盘、7-Bag、Next 3、Hold、Ghost、SRS 踢墙、软/硬降、Lock Delay
- [x] 消行计分、Combo、等级与下落速度曲线、Canvas 基础渲染与 HUD
- **验证**：`node tests/phase1-core.test.js` ✅

### 阶段 2 — 2. 爽感拉满的视听反馈
- [x] 霓虹渐变方块与赛博网格、硬降拖影与微震屏
- [x] 消行粒子/冲击波/飘字（SINGLE…TETRIS! / COMBO）
- [x] Web Audio 合成音效与一键静音
- **验证**：`node tests/phase2-juice.test.js` ✅

### 阶段 3 — 3. 完整产品闭环
- [x] 开始界面、暂停/继续、结算弹窗
- [x] `localStorage` 最高分与静音持久化
- [x] 桌面键盘 + 移动端触控、响应式布局
- **验证**：`node tests/phase3-product.test.js` ✅
