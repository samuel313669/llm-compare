# DataMotion Studio · 分阶段实施与验收计划

> 依据 `docs/plan.md` 拆解。最终交付物：项目根目录下的完全自包含单文件 `index.html`（零外部依赖、零 CDN、零外部数据/音频、零 TODO）。
> 所有源码、测试、截图、日志、临时产物均写入当前项目目录；临时产物仅进入 `.tmp/`，截图与导出样片进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收方式 |
| --- | --- | --- |
| Phase 1 | 构建管线（`src/` → 单文件 `index.html`）、确定性 `renderFrame(t)` 核心、4 套主题色板、16:9 / 9:16 画幅、背景/片头/片尾/水印/进度条、应用外壳、动态折线竞速模板 | `tests/test_phase1.py`：构建 + `node --check`；零外链/零 TODO 扫描；自动播放；前进/倒放确定性像素比对；主题/画幅切换；无控制台错误；截图存档 |
| Phase 2 | Gapminder 气泡演进、动态桑基流向（带状贝塞尔 + 发光粒子）、缩放矩形树图（平滑补间 + 双击聚焦）；侧边 CSV / JSON 实时数据编辑器、校验、应用重播、恢复示例 | `tests/test_phase2.py`：4 模板切换与渲染；CSV/JSON 应用、校验报错、数值改动后像素变化；每模板确定性；各模板 16:9/9:16 截图 |
| Phase 3 | 多轨导演时间轴、播放头拖拽、4 类叙事编排（标题/致谢、运镜聚焦、历史事件慢放弹窗、缓动曲线）+ 时长 6–18s 调节、标记拖动/缩放/属性编辑、完整播放器控制（播放/暂停/循环/0.5–2×/逐帧） | `tests/test_phase3.py`：指针拖动播放头与标记；慢放映射单调性；运镜/事件弹窗像素生效；文本/时长/缓动修改；传输控件；倒放确定性；截图 |
| Phase 4 | 纯 Web Audio 实时合成 BGM（120 BPM）+ 节拍脉冲微缩放呼吸感 + 节点“叮/推”提示音、音量/静音、导出音轨调度 | `tests/test_phase4.py`：首次交互后 AudioContext 运行；BGM/SFX 调度无异常；音量/静音状态；节拍脉冲改变画面；导出流含音频轨 |
| Phase 5 | `t=0 → duration` 逐帧渲染 + Web Audio 混音 + MediaRecorder 真实 `.webm` 导出；渲染进度、帧数、耗时；成片预览、下载、分享 | `tests/test_phase5.py`：短时长实导 `.webm`，校验 EBML 头、大小、MIME、预览视频元数据、下载文件名；ffmpeg/ffprobe 复核音视频轨；进度字段与取消逻辑；样片存入 `artifacts/` |
| Phase 6 | 全量回归与视觉打磨：4 模板 × 4 主题 × 2 画幅截图审查，交互全链路回归，性能与自包含检查，最终交付 | `tests/test_full.py`：跨阶段全量断言；截图矩阵；`index.html` 自包含扫描；最终简报 |

## 架构约定

- `src/core.js`：状态、主题、缓动、数据集解析、时间映射 / 慢放积分、通用画布工具。
- `src/templates/*.js`：4 套模板，统一 `render(ctx, env)`，返回锚点映射（供事件弹窗引线定位）。
- `src/audio.js`：Web Audio 合成器与导出音轨调度。
- `src/exporter.js`：逐帧渲染 + MediaRecorder `.webm` 管线。
- `src/app.js`：界面交互、时间轴、数据编辑器、播放器、导出弹窗。
- `src/styles.css` + `src/body.html`：页面外壳与样式。
- `scripts/build.py`：拼装单文件 `index.html`，并将 JS 副本写入 `.tmp/build/` 供 `node --check`。
- `tests/`：Playwright（Python）+ Chromium；所有测试设置 `TEMP/TMP` 指向项目 `.tmp/`。

## 确定性约束

`renderFrame(t)` 必须是 `(t, 当前状态)` 的纯函数：
- 不使用上一帧缓存做增量位移；所有粒子、气泡、树图矩形、运镜均由 `t` 与数据直接计算（或基于离散关键帧的显式插值表）。
- 慢放通过 `t → 数据进度` 的确定性积分表实现，拖动/倒放结果完全一致。
- 导出逐帧调用同一个 `renderFrame(t)`，音频由同一时间轴调度。