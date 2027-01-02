# BeatViz MV Studio · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部音频或封面图片、零 TODO 或空壳按钮。点击播放（或页面初始化提示后一键唤醒音频）即可由真实 `AnalyserNode` 驱动卡点 MV 画面。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 工作室壳层、画布主循环、16:9 / 9:16 / 1:1、四套主题色板、粒子/平滑/辉光滑块、唤醒遮罩、`window.BeatViz` 公共 API | `tests/phase1_shell.py` |
| 阶段 2 | 纯 Web Audio 调度器合成 Synthwave 118 / Future Bass 140 / Lo-Fi 85 三首循环曲，BPM 微调、静音预览、AnalyserNode 接管 | `tests/phase2_audio.py` |
| 阶段 3 | `getByteFrequencyData` / `getByteTimeDomainData` 拆分低中高频、平滑镜像频谱、自适应低音瞬态卡点、BEAT 灯与冲击效果 | `tests/phase3_fft.py` |
| 阶段 4 | 6 套 MV 视觉模板：圆形霓虹频谱、3D 音频山脉、粒子波浪海洋、双侧镜像能量柱、万花筒曼陀罗、动态歌词海报 | `tests/phase4_templates.py` |
| 阶段 5 | 本地 mp3/wav/ogg 与封面导入、标题/艺人/时间戳歌词编辑、纯净观赏全屏 | `tests/phase5_studio.py` |
| 阶段 6 | `canvas.captureStream(30)` + `createMediaStreamDestination()` + `MediaRecorder` 导出 `.webm`，录制 HUD 与回放下载 | `tests/phase6_export.py` |
| 阶段 7 | 自包含检查、全量回归与浏览器验收 | `tests/phase7_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 冻结画布契约与 `window.BeatViz` 后，合成器、FFT 卡点与视觉模板可作为独立模块实现。

## 架构

- `src/template.html`：单文件拼装模板
- `src/styles.css`：Trap Nation / 赛博电音工作室设计系统
- `src/body.html`：工作站 DOM
- `src/js/00-core.js`：工具、主题、默认歌词、程序化封面、全局状态
- `src/js/10-audio.js`：三曲合成器、BPM 调度、本地音频接管
- `src/js/20-fft.js`：频谱分析、频段能量、瞬态卡点
- `src/js/30-visuals.js`：6 套模板、粒子爆发、镜头冲击
- `src/js/40-ui.js`：面板、导入、歌词、画幅、全屏
- `src/js/50-export.js`：WebM 录制与回放
- `src/js/90-app.js`：主循环与 `window.BeatViz` 公共 API
- `scripts/build.py`：拼装单文件 `index.html`

内部预览分辨率随画幅切换：`16:9` 为 1280×720，`9:16` 为 720×1280，`1:1` 为 1080×1080。

音频图：合成器或 `MediaElementSource` → 主增益 → `AnalyserNode` → 扬声器；录音时并联 `MediaStreamDestination`。静音只切断扬声器，分析器与导出仍取真实信号。

## 公共 API（测试与调试）

`window.BeatViz` 暴露：`ready`、`state`、`play`、`pause`、`toggle`、`setTrack`、`setBPM`、`setMute`、`setTemplate`、`setTheme`、`setAspect`、`setParticleDensity`、`setSmoothness`、`setGlow`、`setPunch`、`getSpectrum`、`getBands`、`getBeat`、`getAudioStats`、`loadLocalAudio`、`loadCover`、`setMeta`、`setLyrics`、`getLyrics`、`startRecord`、`stopRecord`、`renderFrame`、`sampleCanvas`、`listTracks`、`listTemplates`。

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
- [x] 阶段 5
- [x] 阶段 6
- [x] 阶段 7
