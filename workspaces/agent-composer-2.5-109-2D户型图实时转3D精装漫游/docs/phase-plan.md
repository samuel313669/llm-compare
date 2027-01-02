# FloorPlan 3D Studio 分阶段实施与测试门禁

依据 `docs/plan.md` 拆分为 3 个阶段，**每个阶段必须先通过自动化测试与产物截图检查，才进入下一阶段**。所有源码、构建产物、测试脚本、截图与临时文件均只写入当前项目目录（临时产物放 `.tmp/`，测试截图放 `artifacts/`）。

| 阶段 | 目标 | 交付/验证 | 状态（2026-12-27 · agent-composer-2.5-109） |
| --- | --- | --- | --- |
| 阶段 1 | 应用外壳 + 状态模型 + 预设户型 + 2D CAD 蓝图编辑器 | 网格缩放平移、工具栏 5 工具、墙体磁吸/正交/长度标注、闭合房间自动识别与面积标注、门洞/窗洞/橡皮擦、清空/预设切换、9 类家具拖拽/移动/R 旋转；`tests/phase1.mjs` 通过 + `artifacts/phase1-*.png` | ✅ 已通过 |
| 阶段 2 | Three.js 实时 3D 精装渲染（importmap 固定 CDN） | 墙体切分（窗台/过梁/侧墙）、门框门扇与点击开关、窗框玻璃窗棂、9 类程序化家具、三套地板/墙面材质与 Canvas 木纹贴图、任意 2D 修改实时重建；`tests/phase2.mjs` 通过 + `artifacts/phase2-*.png` | ✅ 已通过 |
| 阶段 3 | 双视角漫游、昼夜采光、视图模式与完整体验 | 鸟瞰 OrbitControls + 近侧墙淡出、第一人称 WASD + 拖拽环视 + 防穿墙碰撞、晴朗午后斜射窗格阴影 / 温馨夜景暖黄点光源、双栏/仅 2D/仅 3D 切换、开屏精品示范户型；`tests/phase3.mjs` 通过 + `artifacts/phase3-*.png` | ✅ 已通过 |

## 源码与构建

- `src/index.html`、`src/styles.css`、`src/js/*.js`：开发源码片段（最终全部内联）。
- `tools/build.mjs`：把样式与脚本内联为项目根目录的**单文件自包含** `floorplan-3d-studio.html`（仅通过 importmap 引入固定版本 Three.js CDN）。
- `tests/lib.mjs`：Playwright 测试工具（启动本地静态服务、采集控制台错误、截图写入 `artifacts/`、临时目录重定向至 `.tmp/`）。
- 运行方式：`node tools/build.mjs` 后执行对应阶段测试脚本。

## 测试门禁

1. 浏览器无 console error / pageerror；
2. 阶段功能断言全部通过（含真实鼠标/键盘交互与状态断言）；
3. 截图经人工查看确认布局、视觉与 3D 画面无异常；
4. 静态检查：单文件、无外部模型/贴图、无 TODO/占位符。

## 最终验证记录（2026-12-23）

| 检查项 | 命令 | 结果 |
| --- | --- | --- |
| 单文件构建 | `node tools/build.mjs` | ✅ `floorplan-3d-studio.html` · 约 206 KB · 5 个 JS 片段全部内联 |
| 阶段 1 门禁 | `node tests/phase1.mjs` | ✅ 全部断言通过 · 零 console/page error · 12 张截图 `artifacts/phase1-01…12-*.png` |
| 阶段 2 门禁 | `node tests/phase2.mjs` | ✅ 全部断言通过 · 5 次 3D 重建平均 31.6 ms / 最大 35.2 ms · 9 张截图 `artifacts/phase2-01…09-*.png` |
| 阶段 3 门禁 | `node tests/phase3.mjs` | ✅ 全部断言通过 · 零 console/page error · 13 张截图 `artifacts/phase3-01…12-*.png` |
| 静态自检 | 检查最终 HTML | ✅ 单 `<script type="module">` + 单 importmap，仅引用 `fastly.jsdelivr.net` 上 Three.js 0.160.0；无外部模型/贴图、无 `TODO/FIXME/占位/加载中/__INLINE_` 残留 |

### 阶段 3 核心验收点

- **鸟瞰近侧墙智能淡出**：仅外墙参与淡出（按墙体两侧房间多边形采样区分外墙 / 内隔墙），默认机位南、东两墙淡至 0.07、北、西外墙与两片内隔墙保持 1.0；轨道相机绕到背面后淡出组合自动切换为北墙，重置视角恢复默认组合。
- **第一人称漫游**：66° 广角、视线高 1.62 m、示范户型出生点客厅西南角 `(0.95, 5.25)` 朝向 `yaw=-0.52`；WASD 行走 + Shift 加速 + 左键拖拽环视；真实天花板 3 片；墙体厚度+人体半径 0.24 m 碰撞、家具旋转 AABB 碰撞；关闭门阻挡、准星点击开门后可穿过 0.85 m 门洞进入卫生间；重置视角回到出生点；仅 2D 蓝图时暂停移动；切换预设自动在 largest 房间重新找寻出生点。
- **昼夜采光**：晴朗午后 DirectionalLight 3.45 + 半球光/环境光 + PCF 软阴影，斜阳穿过窗洞在木地板与墙面投出窗格与窗棂阴影；温馨夜景深蓝渐变天空 + 3 盏吸顶灯与 2 盏落地灯暖黄点光源（`#ffc07a` / `#ffb866`）点亮，阳光降至 0.24 柔和月光。
- **视图与预设**：双栏 / 仅 2D / 仅 3D 无缝切换；开屏默认「精致一室一厅北欧示范户型」（客厅 25.2 m² / 卧室 9.9 m² / 卫生间 8.1 m²，11 件家具覆盖 9 类）；切换 family / loft 时 3D 场景、家具、门窗、灯具与墙体淡出实时重建。