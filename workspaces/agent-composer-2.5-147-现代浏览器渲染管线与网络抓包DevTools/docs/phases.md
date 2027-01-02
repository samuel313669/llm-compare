# 分阶段实施计划

依据 `docs/plan.md` 拆解，阶段间串行，每阶段测试通过后再进入下一阶段。

## Phase 0 — 测试骨架
- 静态检查脚本与 Playwright 阶段验收脚本
- 本地静态服务仅服务当前项目目录

## Phase 1 — 双栏工作台与演示网页
- 顶部工具栏、侧边/底部停靠、可拖拽分隔条
- 左侧拟真电商主页：粘性导航、横幅、分类、商品网格、轮播进度、搜索、加购、加载更多
- 右侧 DevTools 壳与四大面板入口

## Phase 2 — 四项性能反模式
- 布局抖动 / 主线程长任务 / 游离 DOM 泄漏 / 未优化资源
- 独立开关、一键全部劣化、一键全部修复
- 保存基线与重新录制入口

## Phase 3 — Network 抓包面板
- 类型筛选、关键词过滤、列头排序
- 六阶段彩色瀑布流、DCL/Load 基准线
- 请求详情抽屉：Headers、Timing、体积、优化建议
- 打开即预载首轮瓶颈抓包

## Phase 4 — Performance 火焰图
- Frames / Main 多轨、滚轮缩放与拖拽平移
- Task/Scripting/Style/Layout/Forced Reflow/Paint/Composite 色块
- 长任务三角、悬停提示、饼图与 Summary

## Phase 5 — Rendering 叠加层
- Paint Flashing、Layout Shift、GPU 合成层透视
- 渲染管线五阶段状态灯

## Phase 6 — Memory 堆内存
- JS Heap / DOM Nodes / Detached DOM / Listeners 曲线
- 强制 GC、堆快照、Delta 对比、Retainer Path

## Phase 7 — Core Web Vitals
- FPS / LCP / INP / CLS / TBT / DOM 三档色标
- Before vs After 对比卡片

## Phase 8 — 全链路联动与验收
- 开关切换驱动面板、叠加层、指标同步刷新
- 零外链、无 TODO/空壳按钮、浏览器端到端验证

## 阶段勾选

- [x] Phase 0 — 测试骨架
- [x] Phase 1 — 双栏工作台与演示网页
- [x] Phase 2 — 四项性能反模式
- [x] Phase 3 — Network 抓包面板
- [x] Phase 4 — Performance 火焰图
- [x] Phase 5 — Rendering 叠加层
- [x] Phase 6 — Memory 堆内存
- [x] Phase 7 — Core Web Vitals
- [x] Phase 8 — 全链路联动与验收
