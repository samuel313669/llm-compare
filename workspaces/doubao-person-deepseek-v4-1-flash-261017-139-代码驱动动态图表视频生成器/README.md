# DataMotion Studio

单文件、零外部依赖的**代码驱动动态图表视频生成器**：所有画面由 Canvas 实时绘制，所有音乐与音效由 Web Audio 实时合成，所有成片由逐帧渲染 + 实时混音 + MediaRecorder 在浏览器本地导出为 `.webm`。

直接双击打开根目录的 `index.html` 即可使用（离线可用，无 CDN、无外部图片/字体/音频、无网络请求）。

## 功能一览

| 模块 | 能力 |
| --- | --- |
| 4 套数据驱动模板 | 折线竞速（line-race）、气泡演进（bubble）、能量桑基（sankey）、版图树图（treemap，支持双击/选项缩放聚焦） |
| 4 套主题 | 极客深空蓝、经济学人纸媒、金融暗金、荧光赛博紫 |
| 2 种画幅 | 16:9（1280×720）、9:16（720×1280），30fps |
| 确定性渲染 | `renderFrame(t)` 为 `(t, 状态)` 纯函数；正放、倒放、逐帧、导出共用同一渲染入口 |
| 数据编辑器 | 侧栏 CSV / JSON 双格式实时编辑，应用后重算并重播；语法/结构校验失败时保留原模型，一键恢复示例数据 |
| 导演时间轴 | 4 轨叙事：标题/致谢、运镜聚焦、历史事件慢放弹窗、片尾；播放头与标记可拖拽/缩放；属性面板编辑开始时间、时长、目标、强度、标题、描述；缓动曲线 cubic / spring / elastic；总时长 6–18s 滑杆 |
| 纯 Web Audio 音频 | 120 BPM 16 分音符步进 BGM（kick/clap/hat/bass/arp/pad）+ 关键帧音效（rise / tick / push / ding / outro），首次交互后解锁，支持静音、音量、键盘 M |
| 播放器 | 播放/暂停、重播、逐帧、进度拖拽、循环、0.5–2× 倍速、静音与音量、实时时间码 |
| 成片导出 | 逐帧 `renderFrame(t)` + 导出混音轨 + `MediaRecorder`（VP8+Opus WebM），30fps 实时进度/帧数/速度/大小/ETA，支持取消、成片预览、下载 `.webm`、系统分享/回退提示；写入 EBML Duration，解决 live WebM 预览时长为 Infinity 的问题 |

## 目录结构

```
index.html                 # 最终单文件交付物（约 402 KB，由脚本拼装，请勿手改）
src/
  core.js                  # 状态、主题、缓动、数据集解析、时间映射/慢放积分、通用画布工具
  templates/line-race.js   # 折线竞速
  templates/bubble.js      # 气泡演进
  templates/sankey.js      # 能量桑基
  templates/treemap.js     # 版图树图
  audio.js                 # Web Audio 合成器、实时与导出音轨调度
  exporter.js              # 逐帧渲染、MediaRecorder 封装、EBML Duration 注入、取消与状态
  app.js                   # 交互、时间轴、编辑器、播放器、导出弹窗
  body.html / styles.css   # 页面外壳与视觉样式
scripts/build.py           # 把 src/ 拼装为单文件 index.html，并输出 bundle 供 node --check
tests/                     # Playwright(Python) 自动化验收
artifacts/                 # 截图、导出样片、测试报告（全部留在项目目录内）
.tmp/                      # 构建中间产物、运行日志、临时文件
docs/                      # 需求与实施计划
```

## 构建与测试

```powershell
python scripts/build.py               # 重新拼装 index.html
python tests/test_phase1.py           # Phase 1：26 checks
python tests/test_phase2.py           # Phase 2：103 checks
python tests/test_phase3.py           # Phase 3：124 checks
python tests/test_phase4.py           # Phase 4：72 checks
python tests/test_phase5.py           # Phase 5：97 checks
python tests/test_full.py             # Phase 6 全量验收：129 checks
```

最终回归结果：**Phase 1–5 全部通过（422 checks），Phase 6 全量验收 129/129 通过**。报告位于 `artifacts/reports/phase{1..5}.json` 与 `artifacts/reports/full.json`。

## 性能基准（1440×900，16:9，深空蓝，含强制栅格刷新的单帧耗时）

| 模板 | 平均 | 中位数 | P95 | 最大 |
| --- | --- | --- | --- | --- |
| 折线竞速 | 16.6 ms | 15.5 ms | 23.4 ms | 25.0 ms |
| 气泡演进 | 17.1 ms | 16.1 ms | 24.0 ms | 24.5 ms |
| 能量桑基 | 19.9 ms | 19.0 ms | 26.9 ms | 35.1 ms |
| 版图树图 | 22.1 ms | 21.1 ms | 31.7 ms | 32.5 ms |

四套模板平均帧耗时均低于 30fps 的 33.3ms 预算。

## 验收产物

| 产物 | 路径 | 说明 |
| --- | --- | --- |
| 单文件应用 | `index.html` | 402,494 字节，8 个模块按序拼装，自包含扫描 0 违规 |
| 18s 展示成片 | `artifacts/demo/datamotion-demo-18s-16x9.webm` | 折线竞速 · 深空蓝 · 1280×720 · 540 帧 · VP8+Opus · 12.68 MB · 导出耗时 18.3s |
| 9:16 竖版成片 | `artifacts/phase6/full-flow-treemap-dark-gold-9x16.webm` | 版图树图 · 暗金 · 720×1280 · 180 帧 · 4.26 MB · 导出耗时 6.3s |
| 视觉矩阵（32 张） | `artifacts/phase6/matrix/` | 4 模板 × 4 主题 × 2 画幅，单帧 1280×720 / 720×1280 |
| 矩阵总览拼版 | `artifacts/phase6/contact-16x9.png`、`contact-9x16.png` | 4×4 网格，全部帧唯一哈希且非空 |
| 整页界面截图 | `artifacts/phase6/studio-default-16x9.png`、`studio-portrait-9x16.png` | 1440×900，无横向溢出 |
| 全链路导出截图 | `artifacts/phase6/full-flow-export-done-9x16.png`、`full-flow-demo-18s-done-16x9.png` | 完成态预览已清除原生加载转圈并回到首帧 |
| 测试报告 | `artifacts/reports/full.json` | 129 项断言明细、性能、ffprobe 与 EBML 复核数据 |

## 导出成片技术说明

- 逐帧导出使用 `canvas.captureStream(0)` + `track.requestFrame()`，按 AudioContext 时钟推进，拿到音轨与视频轨后经 `MediaRecorder` 封装为 WebM（VP8/VP9 + Opus 48kHz 立体声，6 Mbps 视频 / 128 kbps 音频）。
- MediaRecorder 生成的 live WebM 缺少 Segment/Info Duration，因此导出完成后由 `exporter.js` 在 Info 元素中注入大端 float64 的 `Duration`（毫秒），并在预览前写入，浏览器预览即可显示有限时长与可拖拽进度；同时通过一次极小的首帧 seek 清掉 Chromium 原生的加载转圈。
- 所有导出、下载、测试截图与日志均写入本项目目录；`index.html` 自包含扫描覆盖外链、CDN、`fetch`、`XMLHttpRequest`、`TODO`、`FIXME` 等关键字，结果为零命中。