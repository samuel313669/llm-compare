# SmartPort Twin · 分阶段实施与验证报告

> 交付物：`smartport-twin.html`（项目根目录，单文件自包含；仅通过 importmap 引入 `three@0.170.0` 与 `OrbitControls`，其余场景建模 / 调度状态机 / 防撞规划 / 动画 / UI 全部纯原生编写）
> 构建方式：`.tmp/src/{head.html, body.html, js/*.js, tail.html}` → `python .tmp/build.py` 拼装为根目录单文件
> 全部截图、测试报告、临时脚本仅落盘于项目内 `artifacts/` 与 `.tmp/`

---

## 一、阶段总览

| 阶段 | 内容 | 验证脚本 | 结果 | 报告 |
|---|---|---|---|---|
| 阶段一 | 3D 海湾码头场景与程序化设备建模 | `.tmp/tests/stage1_test.py` | 13 / 13 通过 | `artifacts/stage1_report.json` |
| 阶段二 | AGV 状态机、路网防撞、STS→AGV→RMG 全闭环物流与自动航次 | `.tmp/tests/stage2_test.py` | 20 / 20 通过 | `artifacts/stage2_report.json` |
| 阶段三 | 4 视角切换 + 堆场热力 + 第一人称跟随、点击详情卡、KPI HUD、倍速/折叠、故障控制台与 3D 锥桶 | `.tmp/tests/stage3_test.py` | 33 / 33 通过 | `artifacts/stage3_report.json` |
| 回归 | 阶段一 / 二 / 三 全量重跑（最终构建） | 同上三份脚本 + `final_smoke.py` | 全部 OK，`pageerror = 0` | — |

浏览器：Chromium 1260 headless（`--enable-unsafe-swiftshader --ignore-gpu-blocklist`，1600×900）。最终 `final_smoke.py` 去掉 `--disable-web-security` 以真实 `file://` 方式打开，7s 实时运行 `fps=60`、无任何 console error / pageerror。

---

## 二、代码结构

```
.tmp/src/
  head.html            完整页面 CSS（深海蓝 HUD、折叠态、详情卡、热力/跟随浮层、告警横幅、响应式）
  body.html            DOM + importmap + <script type="module">
  tail.html            闭合标签
  js/00_util.js        CFG / 调色板 / RNG / 数学与格式化工具 / 程序化贴图 / 共享材质几何 / WORLD / 集装箱注册表
  js/01_scene.js       渲染器 / 光照与阴影 / 程序化天空 / 动态海面着色器 / 地面标线纹理 / 码头 / 防波堤 / 灯塔 / 灯杆 / 相机与 OrbitControls
  js/02_ship.js        集装箱网格与 ALL_CONTAINERS 注册 / 货轮（船体、上层建筑、烟囱、雷达桅杆、48 动态箱三贝）
  js/03_equipment.js   3 台 STS 岸桥 / 3 台 RMG 场桥 / 4 个堆场区块（80 箱位 × 4 层）/ 12 辆 AGV / 5 个快充桩 / 控制塔 及各自视觉更新函数
  js/04_road.js        单向环路路网（Hq→Vw→H2→Ve）、冲突节点、bay 节点、备用联络道 by_1..by_3、Dijkstra、edgePointAt、cruiseRouteFrom
  js/05_sim.js         仿真引擎：AGV 状态机、跟车/路口锁防撞、STS/RMG 动作状态机、派发/回收/充电/航次切换、三类故障注入与自愈
  js/06_ui.js          阶段三：4 视角补间、堆场热力 InstancedMesh、3D 锥桶/围挡/警示牌/拥堵标红、Raycaster 点击拾取、详情卡、KPI/趋势折线、折叠/倍速/模式/故障按钮、日志流、告警横幅
  js/07_main.js        世界构建 → initSim → syncAllVisuals → initUI3D → rAF 主循环（1/30 固定步长推进 + updateUI）+ window.__SP 测试桥
```

`05_sim.js` 常量口径：12 辆 AGV、4 区块 5 列 × 4 排 × 4 层 = 320 箱位、初始堆场 115 箱、货轮动态舱位 48 箱（`-52 / 0 / +52` 三贝）、快充阈值 20% / 出桩 92%、航次阈值 ≤12 箱。

---

## 三、阶段一 · 3D 港口与程序化设备（已完成）

- 海湾环境：顶点起伏 + 动态法线波纹 + 阳光镜面高光的蓝绿海面；防波堤、灯塔、系缆桩、岸壁水泥纹理；地面交通标线（单向 AGV 环道、路口网格线、充电桩泊位、堆场箱位编码格、备用联络道 BYPASS）。
- 远洋货轮：流线船体、吃水线赤褐涂装、船尾驾驶台 / 烟囱 / 雷达桅杆、三贝 48 个动态彩色集装箱，随海面横摇纵摇并随航次离泊/靠泊。
- 3 台蓝色 STS 岸桥（STS-01/02/03）：门架立柱、前后大梁、可仰起悬臂、小车、钢丝绳滑轮组、可伸缩吊具与名牌。
- 4 个堆场区块（A/B/C/D）+ 3 台黄橙色 RMG（RMG-01 管 A，RMG-02 管 B/C，RMG-03 管 D）+ 5 个带电量指示灯柱的快充桩 + 港务控制塔。

验证：`stage1_test.py` 13 项全部通过（3 STS / 3 RMG / 4 区块 / 12 AGV / 5 充电桩 / 1 控制塔 / 堆场预置 > 90 箱 / 货轮 48 箱 / 连续渲染 / 无 pageerror）。截图：`artifacts/stage1_01_bird.png` … `stage1_07_boom_raised.png`。

---

## 四、阶段二 · 调度状态机、防撞与闭环物流（已完成）

- AGV 独立状态机 13 相：CRUISE / TO_PICKUP_STS / WAIT_STS_PICKUP / TO_DROPOFF_YARD / WAIT_RMG_DROPOFF / TO_PICKUP_YARD / WAIT_RMG_PICKUP / TO_DROPOFF_STS / WAIT_STS_DROPOFF / TO_CHARGER / CHARGING / FAULT，以及 `parked / yielding / locks / battery / container / task` 等完整字段；车顶状态灯绿=满载、青=空载、黄=让行/等待、红=故障。
- 防撞：同车道前车距离跟车减速；路口占用锁（先到先得 + 释放窗口）；停止线留足车长+最小车距（8.5 m）；分叉车侧向间距约束；`h2_main` 路障封锁 + `by_1..by_3` 备用联络道绕行（+16 m）。
- 闭环：STS 抓船箱 → 落至停靠 AGV → AGV 运抵目标堆场 → 对应 RMG 堆存至真实空箱位；电量 < 20% 自动脱线前往快充桩（`free/reserved/charging`），≥ 92% 出桩回主线；模式自动/手动切换（UNLOAD ↔ LOAD）；货轮余箱 ≤ 12 自动排空在途作业 → 悬臂仰起 → 离泊 → 新航次靠泊 → 悬臂回落继续卸船。
- 故障注入：`#2 岸桥突发故障`（吊具急停、红灯爆闪、待接箱 AGV 改派 #1/#3）、`主车道障碍封锁`（等待 `h2_main` 清空 → 激活封闭，受阻 AGV 绕行 + 动态标红）、`低电量高峰`（5 辆 AGV 电量骤降至 16–19.9%，快充排队，随后自动恢复）。清障/抢修一键恢复。

阶段二修复的真实缺陷（均已在最终构建中）：目标到达吸附与充电停靠判据、STS↑AGV 交接 `ensureAgvForSts` 派发回路、`cruiseRouteFrom` 目标不得为冲突节点、路口锁停止线车长补偿、`bayReservedExclude` 路障避让、`replanAffectedAgvs` 绕行计数与日志、航次排空条件、空载取箱 AGV 清理与岸桥改派、低电选车池；阶段三追加：`checkObstacleActivation` 增加 12 s 宽限窗口（C5 / RMG-02 未清空时到期即封锁，避免路障按钮因堆场排队而长时间 pending）。

验证：`stage2_test.py` 20 项全部通过 —— 540 s 卸船 `completedUnload=33`、吞吐 280 TEU/h、最小车距 6.03 m、碰撞帧 0、箱量守恒 0 错误；自动航次 V1→V2、LOAD 模式 280 s、手动航次、STS-02 故障注入与改派、抢修续跑、路障绕行（3 辆）、低电高峰 5 辆，全流程模拟总耗时约 13 s。截图：`artifacts/stage2_01_bird_active.png` … `stage2_10_charging_queue.png`。

---

## 五、阶段三 · 视角 / 热力 / 详情卡 / HUD / 故障控制台（已完成）

- **4 视角平滑切换**（1.3–1.5 s easeInOutCubic 补间，补间期间禁用 OrbitControls，到达后恢复）：码头鸟瞰 `[96,106,158]→[-4,2,16]`、岸桥特写 `[-40,25.5,12]→[2,20,-26]`（STS-02）、堆场热力顶视 `[0,142,112]→[0,0,26]`、AGV 第一人称跟随（车头前 3.55 m / 2.78 m 低机位，位置与视线分别以 λ=5.2 / 7.0 指数阻尼，实时跟随所选 AGV；`◀ 上一辆 / 下一辆 ▶` 切换）。
- **堆场饱和度热力图**：`THREE.InstancedMesh` 80 个半透明色柱（绿 `#27e07d` → 黄绿 `#d9e94b` → 黄 `#ffd23f` → 橙 `#ff8a2b` → 红 `#ff3b4a` 五段插值），柱高 = 0.3 + 现存层数 × 2.63 m；仅热力视角可见，底部浮层图例显示总饱和度与满位箱位数（如 `37% · 满位 3/80`）。
- **点击拾取与单机详情浮卡**：Raycaster 递归求交 `scene.children`，沿父链取 `userData.pick`；真实鼠标点击可命中 STS / RMG / AGV / 集装箱（并支持充电桩、货轮、控制塔），空点击取消选择。详情卡字段：设备 ID、当前状态（含 FAULT 红 / YIELD 橙 / WORKING 绿）、任务指令、当前箱号（`MSCU-xxxxxx` 形式）、电量 / 载重、速度、路段进度、路口锁、实时坐标、底部遥测进度条；每 0.14 s 增量刷新，`×` 按钮关闭；左侧车队列表点击可选中 AGV 并高亮 3D 选中环。
- **深海蓝可折叠 HUD**：顶部 KPI 实时刷新（吞吐量 TEU/h 与 `trendNow`、已完成箱数及卸/装拆分、货轮余箱 + 航次、AGV 平均周期、堆场饱和度与占用数、活跃/让行/充电/故障 AGV 数）+ 320×64 Canvas 迷你吞吐折线（渐变填充 + 呼吸描边点）；时钟 `HH:MM:SS`、航次/模式标签；顶部、左、右三块面板均可折叠（折叠后仅保留品牌胶囊 / 展开按钮，避免遮挡场景）。
- **倍速与暂停**：`❚❚ / 1x / 2x / 5x` 按钮驱动 `SIM.paused / SIM.speed`；实测 2x 实时 1 s 推进 2.03 s、5x 0.8 s 推进 4.09 s、暂停 0.4 s 推进 0.00 s。
- **故障注入控制台 + 3D 反馈**：
  - `#2 岸桥突发故障`：状态灯爆闪、按钮转绿「抢修」、告警横幅红、日志 `[故障]` + `[改派]`；再次点击抢修恢复。
  - `主车道障碍封锁`：`h2_main` 清空后激活，3D 9 只反光锥桶 + 2 组斜纹路障 + 「主车道封闭 · 车辆绕行」警示牌 + 琥珀爆闪灯 + 红色脉冲拥堵标红椭圆；按钮转绿「清障」、告警横幅琥珀色、日志 `[路障]` / `[绕行]` / `[清障]`。
  - `低电量高峰触发`：5 辆 AGV 电量降至 16.2–19.1%，按钮「触发中」，快充区排队，约 75 s 后自动恢复。
- **告警与调度日志滚动流**：按 `seq` 增量追加（上限保留 90 条 DOM），`info/ok/warn/danger` 四色，`LIVE n` 计数 = `SIM.logSeq`，自动滚底。
- **告警横幅**：按优先级（STS 故障 > 路障 > 低电高峰 > 航次切换）显示并切红/琥珀主题，恢复后自动隐藏。

验证：`stage3_test.py` 33 项全部通过（36.7 s 内完成 3 视角补间 + 4 类真实鼠标拾取 + 详情关闭 + 空点取消 + 列表选中 + 模式切换 + 三面板折叠/展开 + 3 类故障注入/恢复 + 告警/日志/热力/折线断言）。
关键实测：热力层 80 实例、5 种颜色、柱高 0.30→10.98 m；跟随相机水平距离 3.55 m、朝向点积 1.00、模拟推进后 AGV 位移 51.7 m / 相机位移 51.6 m / 距离保持 3.40 m；拾取示例 STS-02 / RMG-02 / AGV-01（箱号 `MSCU-749875`）/ `FCIU-751293`（C区-01·排4·层2）；低电高峰注入 5 辆 `AGV-04/01/10/06/02`（16.2–19.1%）。
截图：`artifacts/stage3_00_final_live.png`（实时运行 7 s 首屏）、`stage3_01_hud_active.png`、`stage3_02_view_sts.png`、`stage3_03_view_heat.png`、`stage3_04_view_follow.png`、`stage3_05_view_follow_move.png`、`stage3_06_view_follow_next.png`、`stage3_07_detail_sts.png`、`stage3_08_detail_rmg.png`、`stage3_09_detail_agv.png`、`stage3_10_detail_container.png`、`stage3_11_collapsed.png`、`stage3_12_fault_sts.png`、`stage3_13_fault_obstacle.png`、`stage3_14_battery_peak.png`。

---

## 六、最终回归与交付说明

| 项目 | 结果 |
|---|---|
| 最终构建 | `smartport-twin.html`（约 262 KB，8 个 JS 分片，`node --check` 语法通过） |
| 阶段一回归 | 13 / 13 通过（`artifacts/stage1_report.json`） |
| 阶段二回归 | 20 / 20 通过（`artifacts/stage2_report.json`，540 s 卸船 33 箱、最小车距 6.03 m、碰撞帧 0、守恒 0 错误） |
| 阶段三测试 | 33 / 33 通过（`artifacts/stage3_report.json`，`ok=true`） |
| 真实文件打开冒烟 | 去掉 `--disable-web-security` 后 `file://` 直接打开，7 s 实时运行 `fps=60`，0 console error，0 pageerror |
| 渲染开销 | 鸟瞰全场景 1427 draw calls / 21.9 万三角形（含阴影通道），热力层仅 +1 draw call |

使用方式：直接用 Chrome / Edge 打开 `smartport-twin.html`（需能访问 `fastly.jsdelivr.net` 加载 Three.js r170）；页面首屏即自动运行完整卸船闭环。测试桥 `window.__SP` 暴露 `getSnapshot()` / `getUIState()` / `advance(sec)` / `setViewMode(name)` / `select(type, key)` 等接口，便于无头回归。