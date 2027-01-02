请在一个完全自包含的单文件 HTML 中，挑战前端开发极限流派——打造一座 **「零 JS 纯 CSS 极限交互机关盒（Zero-JS Pure CSS Showcase）」**！

**绝对硬性铁律（违规即判零分！）：**
1. **全文严禁出现任何 `<script>` 标签！**
2. **全文严禁出现任何内联 JavaScript 事件属性（禁止 `onclick`、`oninput`、`onchange`、`onmouseover`、`javascript:` 等）！**
3. **全程零外部依赖、零 CDN、零外部图片/字体/音频文件！**
所有状态切换、多视图路由、立体 3D 交互、主题换肤、手风琴/弹窗逻辑乃至游戏击中计分，必须 **100% 纯靠原生 HTML 语义控件（`<input type="radio">` / `<input type="checkbox">` + `<label for="...">`）结合高级 CSS 特性（`:checked`、`:has()`、`:target`、CSS 变量、`transform-style: preserve-3d`、`@keyframes`、`counter-reset` / `counter-increment`）** 优雅实现！严禁出现 TODO、占位符或点不动假按钮。

三大真正可把玩的纯 CSS 机关模块（均置入精致考究的瑞士展览/工业控制面板式交互展盒中）：
1. **模块一：纯 CSS 3D 立体微缩房间机关（CSS Voxel/Diorama）**：
   - 使用纯 `div` 面片与 `transform-style: preserve-3d` 搭出一间层次精致的等轴测微缩书房/客厅（含木地板、双面墙体、落地窗、书桌、显示器、床铺/沙发、台灯、盆栽与书架）；
   - 提供纯 CSS 状态切换按钮：① **多机位旋转观赏**（等轴测 / 正面 / 侧面 / 俯视 / 开启自动缓慢巡航旋转）；② **日夜与灯光机关**（切换晴朗白天 / 黄昏 / 深夜，且独立勾选 **「点亮台灯」「开启赛博霓虹灯带」** 时房间真实投射暖光光晕、窗外星空月影渐变！）。
2. **模块二：零 JS 主题换肤、选项卡与纯 CSS 抽屉弹窗**：
   - 顶栏集成纯 CSS `radio` 驱动的三套截然不同全局美学主题（**「奶油纸感编辑风」/「曜石深空黑金风」/「复古酸橙工业风」**），切换瞬间全页配色、阴影与圆角体系通过 CSS 变量丝滑联动；
   - 实现无 JS 滑动药丸选项卡切换、可折叠手风琴 FAQ、以及点击打开/关闭带遮罩模糊动效的「纯 CSS 原理揭秘模态弹窗」（清晰图解如何利用 `:checked` 与 `counter()` 替代 JS 状态机）。
3. **模块三：纯 CSS 计分打靶 / 打地鼠挑战小游戏**：
   - 在独立的游乐场格栅内布置至少 6–9 个按错开周期与不同节奏 `@keyframes` 动态冒头又缩回的目标靶标（如霓虹小怪兽或机械地鼠）；
   - 每个目标绑定隐藏的 `<input type="checkbox">` + 视觉 `<label>`：玩家在它弹出窗口期内快速点击击中，目标立刻播放受击下沉爆闪动画并禁用重复刷分，**同时底部计分板通过纯 CSS `counter-reset` + `:checked { counter-increment: score; }` + `::after { content: counter(score); }` 实时精确累加显示当前总得分！** 并利用原生 `<button type="reset">` 包裹 `<form>` 实现一键零 JS 清零重开挑战！
