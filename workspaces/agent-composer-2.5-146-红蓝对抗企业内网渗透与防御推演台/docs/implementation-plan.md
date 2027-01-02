# CyberRange Ops · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部 CDN/脚本/字体/图片、零真实网络请求、零 TODO，打开即呈现运行中的 SOC 指挥台。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 暗黑 SOC 外壳、KPI 栏、演练简报、滚动基线日志、拓扑画布（分域节点/边/粒子）、平移缩放、节点检视、默认剧本与红队视角 | `tests/test_phase1.py` |
| 阶段 2 | 主机资产档案、ACL 可达性、流量语义色与粒子类型联动 | `tests/test_phase2.py` |
| 阶段 3 | 红队终端/战术按钮、`scan`/`exploit`/`dump`/`pivot`/`privesc`/`exfil`、凭据钥匙串、对抗 AI 蓝队 | `tests/test_phase3.py` |
| 阶段 4 | 蓝队 WAF/EDR 滑块、报文追踪抽屉、隔离/凭据轮换/蜜罐伪装、对抗 AI 红队 | `tests/test_phase4.py` |
| 阶段 5 | MITRE ATT&CK 矩阵交互、SOC 告警时间轴与拓扑聚焦 | `tests/test_phase5.py` |
| 阶段 6 | 三剧本切换、倍速/暂停/单步、Web Audio 开关、复盘战报导出 | `tests/test_phase6.py` |
| 阶段 7 | 自包含扫描、全功能回归 | `tests/test_phase7.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。

## 架构

- `src/styles.css` + `src/body.html`：SOC 指挥台布局
- `src/js/00-core.js`：全局状态、事件总线、计时器登记、KPI、日志、`window.CyberRange` API
- `src/js/10-topology.js`：画布渲染、平移缩放、节点点击、边粒子动画
- `src/js/20-network.js`：拓扑数据、ACL、资产档案、可达性
- `src/js/30-red-team.js`：红队指令与 AI 蓝队反击
- `src/js/40-blue-team.js`：蓝队控件与 AI 红队战术链
- `src/js/50-mitre-alerts.js`：MITRE 矩阵与告警轴
- `src/js/60-scenarios.js`：剧本、时间控制、复盘导出
- `src/js/90-ui.js`：绑定与初始化
- `scripts/build.py`：拼装单文件 `index.html`

## 公共 API（测试与调试）

`window.CyberRange` 暴露：`ready`、`inspect`、`setSide`、`getSide`、`setScenario`、`getScenario`、`resetSimulation`、`runCommand`、`getCredentials`、`getHosts`、`getHost`、`setWafLevel`、`setEdrLevel`、`isolateHost`、`rotateCredentials`、`setHoneypotDisguise`、`getPackets`、`banPacket`、`getAlerts`、`getMitreState`、`setSpeed`、`pause`、`resume`、`stepTick`、`setAudioEnabled`、`getReport`、`exportReportText`、`exportReportJson`

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
- [x] 阶段 5
- [x] 阶段 6
- [x] 阶段 7