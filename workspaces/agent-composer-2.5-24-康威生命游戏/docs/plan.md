请在一个独立的单文件 HTML 中（纯 HTML5 Canvas + 原生 JavaScript，无外部依赖），打造一款精致流畅的 **“康威生命游戏（Conway's Game of Life）交互实验室”**。

## 实施阶段（执行记录）

### 阶段 1：演化核心 [x]
- B3/S23、双缓冲 `step`、环面/硬边界切换
- 验证：`npm test` → `tests/life-core.test.js`

### 阶段 2：经典图样预设库 [x]
- 滑翔机、Gosper 机枪（LifeWiki RLE）、脉冲星、LWSS、R-pentomino
- Stamp 放置；机枪 400 代稳定性测试
- 验证：`tests/patterns.test.js`

### 阶段 3：年龄染色渲染 [x]
- `life-render.js` 新生青色 / 衰老紫金 / 死亡残影
- 验证：`tests/life-render.test.js`

### 阶段 4：交互与单文件交付 [x]
- `index.html`（`npm run build` / `node scripts/build-index.mjs` 从 `lib/` 打包）
- 绘制、缩放、平移、控制条与统计
- 验证：`tests/integration.test.js` + 全量 `npm test`

---

功能与细节要求：
1. 严谨的演化核心：
   - 严格遵循 B3/S23 经典生存规则，采用双缓冲网格更新，支持切换“环面无缝边界（Wrap-around）”与“硬边界”；
   - 视觉美学升级：支持开启 **“细胞年龄渐变染色（Age Heat/Neon Trail）”**——新生细胞亮青色，稳定存活细胞逐渐过渡为深蓝/紫金，刚刚死亡的细胞留下柔和暗淡的余晖残影，极具科技艺术感。
2. 必须 100% 坐标精准的经典图样预设库（Stamp 模式一键印章放置）：
   - **滑翔机（Glider）**
   - **高斯帕滑翔机枪（Gosper Glider Gun）**（重点校验：释放后必须能持续稳定地向右下角源源不断发射滑翔机，绝不能自爆！）
   - **脉冲星（Pulsar）**（周期 3 完美对称振荡器）
   - **轻型飞船（LWSS）** 与 **R-五格骨牌（R-pentomino）**
3. 流畅交互操控：
   - 左键点击/拖拽绘制活细胞、右键擦除；支持滚轮缩放画布与空格/中键平移视野；
   - 简洁暗色控制条：播放/暂停、单步演化（Step）、随机播种、清空、演化速度滑块（1–60 代/秒），实时显示当前代数（Generation）与存活细胞总数。