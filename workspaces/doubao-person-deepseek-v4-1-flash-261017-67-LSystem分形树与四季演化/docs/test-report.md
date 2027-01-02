# Fractal Seasons · 测试与验收报告

> 产物：`fractal-seasons.html`（单文件自包含，约 122 KB；纯 HTML + CSS + Canvas 2D + 原生 JS，零外部依赖）
> 验证环境：Windows 11 · Edge（Playwright headless，Chromium 内核）· Node v22 · Python 3.13 · 2026-12-21

## 1. 全量回归结果

| 阶段 | 测试脚本 | 用例数 | 结果 |
| --- | --- | ---: | --- |
| 阶段 1 · 核心算法内核 | `node tests/core.test.js` | 42 | ✅ 42 passed |
| 阶段 2 · Canvas 渲染引擎 / 生长动画 / 风摆 | `python tests/stage2_browser.py` | 29 | ✅ 29 passed |
| 阶段 3 · 四季主题 / 氛围粒子 / 季节转场 | `python tests/stage3_browser.py` | 40 | ✅ 40 passed |
| 阶段 4 · 实时调参面板 / 森林 / 底栏 / 导出 | `python tests/stage4_browser.py` | 90（桌面 83 + 移动 7） | ✅ 90 passed |
| 阶段 5 · 打磨 / 自包含 / 响应式边界 | `python tests/stage5_browser.py` | 32（桌面 26 + 平板 4 + 手机 2） | ✅ 32 passed |
| **合计** | | **233** | **✅ 233 passed, 0 failed** |

所有浏览器用例使用真实 Edge 打开 `file://` 本地单文件，全程监听 `pageerror` 与 `console.error`，全部阶段均为 0 报错。

## 2. 需求对照验收

| 计划要求 | 实现要点 | 验证 |
| --- | --- | --- |
| 自然有机递归 / L-System 树，破土逐级生长 | 严格二叉分形（depth 5–11 → 63…4095 枝），有机弯曲 + 分叉扰动 + 渐细宽度 + 深褐树皮渐变；`plantedAt` 时序驱动，根→梢逐级伸展；新树带破土涟漪 | 阶段 1 几何/时序断言；阶段 2 实时生长曲线（0→1.5s→4.6s 完成） |
| 按层级递增的风摆物理 | 三谐波风摆 `sin·0.62 + sin2.07·0.26 + sin·0.43·0.32`，幅度 `base + scale·depth^1.26`，主干稳、树梢颤；阵风因子 | 阶段 2 风摆/暂停/恢复；阶段 4 风力滑块 3%→100% 摆幅 0.28px→7.78px |
| 春 · 樱吹雪 | 粉蓝晨空、层叠粉白樱花簇、旋转花瓣雨 | 阶段 3 粒子/色调；`stage3_spring.png` |
| 夏 · 翠荫流萤（晴空 / 夏夜） | 碧空浓绿渐变叶簇 + 金绿流萤；夏夜星空、月亮、大量流萤 | 阶段 3 晴空/夏夜切换、亮度差；`stage3_summer_day.png`、`stage3_summer_night.png` |
| 秋 · 丹枫落日 | 暖金琥珀斜阳、金黄→枫红的枫叶簇、打转落叶并落地堆积（landed 持续增长） | 阶段 3 落叶堆积计数；`stage3_autumn.png` |
| 冬 · 寒枝飞雪 | 银灰雪天、素雅枯枝 + 顶部积雪白边、三层景深六角雪花、雪面闪点 | 阶段 3 snowCap/雪花层数；`stage3_winter.png` |
| 侧边可折叠毛玻璃调参面板 | 右侧毛玻璃面板（可折叠为侧边「调参」FAB）：递归深度 5–11、分叉张角 12–52°、左右不对称 0–60%、枝干收缩比 0.62–0.84、实时风力 0–100%、随机种子（输入 + 一键「换一棵树」）、恢复默认参数；主题色随四季切换 | 阶段 4 滑块重建模型、值徽标、折叠/展开、真实鼠标拖拽、钳制、确定性复现种子 |
| 多棵远近错落森林 + 空气透视 | 点击草坡任意位置种树（上限 9 棵），近大远小、越远越淡（haze↑ alpha↓）、按 y 排序遮挡；悬停草坡呼吸光环引导；满员 Toast 提示；靠边种植自动收窄树冠 | 阶段 4 远近/haze/alpha 单调性、上限；阶段 5 边缘收窄 |
| 一键清空重种 | 旧画面快照柔化淡出 + 森林清空 + 黄金分割主树重新破土生长 | 阶段 4 清空后状态与转场 |
| 暂停风动 | 底栏按钮（暂停/恢复）+ 空格快捷键；暂停时树/草静止，花瓣等氛围粒子照常飘落 | 阶段 4 暂停摆幅 0.0000px；阶段 2 |
| 隐藏 UI 纯赏画 | 季节栏/面板/底栏/提示整体淡出，光标隐藏；右上角低调「显示界面」按钮或 `H` / `Esc` 恢复 | 阶段 4 opacity/pointer-events 验证、`stage4_pure.png` |
| 一键导出高清 PNG 桌面壁纸 | 离屏 2560×1440 重绘全盛场景（含全部树木、四季背景、静态氛围粒子、暗角颗粒）→ 下载 `fractal-seasons-{theme}-{w}x{h}.png`；支持自定义分辨率；导出不污染实时画面 | 阶段 4/5：PNG 头与 PIL 校验 2560×1440 / 1920×1080 / 1280×720、体积 6.2MB、色调一致；样本见 `tests/screenshots/export_*.png` |
| 开场黄金分割点自动生长春季樱花树 | `HERO = { nx: 0.618, ny: 0.875 }`，页面加载 0.25s 后自动破土，约 4.6s 逐级长成 | 阶段 2 全程实测 |
| 全自包含单文件零外部依赖 | 仅 2 个内联 `<script>`（fs-core / fs-app）+ 1 个内联 `<style>`；favicon 为 data URI；运行时 `performance.getEntriesByType('resource')` 为空 | 阶段 5 静态扫描 + 运行时请求检查 |
| 响应式与快捷键 | ≥1080px 默认展开面板；<1080px 默认收起（平板 1024 展开后与底栏不重叠）；≤720px 季节/底栏紧凑图标化；手机竖屏主树按宽度等比缩放不出画；`1–4` 切季、`空格` 暂停风动、`H` 隐藏 UI、`Esc` 恢复、`E` 导出（输入框内不拦截） | 阶段 4 移动端；阶段 5 平板 / 手机 |

## 3. 关键数值记录（1440×900 桌面）

- 主树默认参数：`seed=482913, depth=8, angle=26°, asym=0.22, taper=0.74, wind=0.35`；511 枝，生长时长 4.36s；主树 `near≈0.627`、`scale≈1.157`、高约 506px。
- 风摆：风 3% → 100% 树梢摆幅约 0.28px → 7.8px；0% / 暂停 / 冻结时摆幅 0.0000px。
- 森林空气透视（实测）：near 0.08 → 0.86 时，scale 0.73 → 1.25（主树 1.16），haze 0.76 → 0.07，alpha 0.58 → 0.96。
- 氛围粒子：春 105 花瓣；夏晴 35 / 夏夜 84 流萤；秋 56 飘叶 + 落地堆积（~1.3s 内 16→27 片）；冬 146 片三层雪花（含六角晶体层）。
- 无头软渲染下单帧 JS 耗时 EMA ≈ 1.8–2.2ms（单树默认），9 树满森林约 7.7ms；导出 2560×1440 PNG 约 6.2 MB。

## 4. 交互与外部接口速查

- 鼠标：点击草坡种树；悬停草坡出现种植光环；面板滑块/种子输入/换一棵树/恢复默认；底栏 4 按钮。
- 键盘：`1` 春 / `2` 夏 / `3` 秋 / `4` 冬；`空格` 暂停/恢复风动；`H` 隐藏 UI；`Esc` 恢复 UI；`E` 导出 2560×1440 PNG。
- 调试/外部接口 `window.FractalSeasons`：`state`、`params`、`plantTree(x,y)`、`setSeason(key)`、`setSummerNight(bool)`、`setParam(key,val)`、`applySeed(seed)`、`newSeed()`、`resetParams()`、`clearAndReplant()`、`setWindFrozen(bool)`、`toggleWind()`、`setUIHidden(bool)`、`toggleUI()`、`setPanelOpen(bool)`、`togglePanel()`、`exportWallpaper({width,height})`，以及 `debug.*`（`finishGrowth` / `freezeWind` / `treeInfo` / `frameStats` / `ambientInfo` / `themeInfo` / `transitionActive` / `transitionT` / `groundY` / `canvasSize` / `panelInfo`）。
- `window.FS` 纯算法内核（Node 可直接单测）：`buildTree`、`windTurnFor`、`getTheme`、`LIMITS`、`TREE`、`SWAY`、`THEMES`、`SEASONS`、`HERO` 等。

## 5. 截图与导出样本（`tests/screenshots/`）

| 文件 | 内容 |
| --- | --- |
| `stage2_growing.png` / `stage2_full.png` | 主树生长中 / 春季长成 |
| `stage3_spring.png` / `stage3_summer_day.png` / `stage3_summer_night.png` / `stage3_autumn.png` / `stage3_winter.png` | 五套主题无 UI 场景 |
| `stage4_desktop.png` | 桌面完整 UI（面板 + 底栏 + 提示） |
| `stage4_forest.png` | 多树森林远近错落（面板收起态 + 侧边「调参」） |
| `stage4_pure.png` | 隐藏 UI 纯赏画态 |
| `stage4_mobile.png` / `stage4_mobile_panel.png` | 移动端默认态 / 展开面板 |
| `stage5_hover.png` | 悬停草坡种植光环 |
| `stage5_ui_autumn.png` / `stage5_ui_winter.png` / `stage5_ui_summer_night.png` | 森林 × 四季主题完整 UI |
| `stage5_final.png` / `stage5_tablet.png` / `stage5_mobile_fit.png` | 终版春景 / 平板 / 手机适配 |
| `export_spring_2560x1440.png` / `export_winter_2560x1440.png` / `export_spring_1920x1080.png` / `export_autumn_1280x720.png` / `export_summerNight_1280x720.png` | 一键导出壁纸实测样本 |

## 6. 说明

- 阶段 2 风摆用例原先在固定 450ms 两点取样，可能撞上谐波瞬时过零导致位移偶发低于 0.4px（无头环境帧时间抖动放大该现象）；阶段 5 改为 0.9s 时间窗内多点采样取最大位移（阈值不变），仅提升测试稳健性，未改动风摆算法。
- 导出 PNG 为 RGBA 无损 PNG（alpha 全不透明），便于任意壁纸工具使用。
- 所有测试脚本均保留在 `tests/` 下，可按上表命令重复执行。