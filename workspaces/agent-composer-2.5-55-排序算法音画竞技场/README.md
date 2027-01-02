# SortArena Studio · 排序算法音画竞技场

零依赖单文件演示：在浏览器中打开 `sortarena-studio.html` 即可（无需服务器）。

## 开发

- 逻辑源码：`lib/*.mjs`
- 打包单文件：`npm run build` → `sortarena-studio.html`
- 测试：`npm run test:all`（分阶段见 `docs/plan-phases.md`）

## 功能概览

- 10 种排序算法，暂停 / 重置，结束后绿色扫描校验 + 琶音
- 单屏教学：条形柱 / 彩虹圆盘 / 散点图，复杂度徽章，比较与读写统计，伪代码高亮
- 4 宫格竞速：同数组四算法同屏，金银铜排名与操作数对比
- Web Audio 高度映射发声，一键静音
- 规模 15–200，四种数据分布，可调演化速度