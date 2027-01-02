# CaptionFlow Studio · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部音视频或字体文件、零 TODO 或空壳按钮。打开页面即预载 30 秒双语科技播客演示工程。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 工作室壳层、30 秒双语演示工程、词级时间戳、`.srt` / `.vtt` 双向解析与导出 | `tests/phase1_engine.py` |
| 阶段 2 | 纯 Web Audio 合成节奏人声包络 + 氛围底乐、真实样本波形峰值 | `tests/phase2_audio.py` |
| 阶段 3 | 程序化科技背景、6 套动态花字模板、画布预览与播放同步 | `tests/phase3_templates.py` |
| 阶段 4 | 波形时间轴缩放/拖拽/拆分合并、字幕列表原位编辑、关键词高亮与 `*星号*` 标记 | `tests/phase4_timeline.py` |
| 阶段 5 | `9:16` / `16:9` / `1:1` 画幅、平台安全区、本地视频/图片/音频替换 | `tests/phase5_studio.py` |
| 阶段 6 | `canvas.captureStream(30)` + Web Audio 混流 + `MediaRecorder` 烧录 `.webm`，透明字幕与 PNG 封面 | `tests/phase6_export.py` |
| 阶段 7 | 自包含检查、全量回归与浏览器验收 | `tests/phase7_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 冻结字幕数据模型与 `window.CaptionFlow` 接口后，音频合成与花字渲染可并行实现。

## 架构

- `src/template.html`：单文件拼装模板
- `src/styles.css`：创作者工作室暗色设计系统
- `src/body.html`：工作站 DOM
- `src/js/00-core.js`：工具函数、演示工程、全局状态
- `src/js/10-subtitle.js`：分词、词级时间戳、SRT/VTT、强调词
- `src/js/20-audio.js`：离线合成、解码、峰值、播放时钟
- `src/js/30-render.js`：科技背景、6 套花字、安全区遮罩
- `src/js/40-timeline.js`：波形时间轴与字幕条交互
- `src/js/50-ui.js`：面板、列表编辑、素材导入、画幅
- `src/js/60-export.js`：WebM / 透明字幕 / PNG
- `src/js/90-app.js`：主循环与 `window.CaptionFlow` 公共 API
- `scripts/build.py`：拼装单文件 `index.html`

内部预览分辨率随画幅切换：`9:16` 为 720×1280，`16:9` 为 1280×720，`1:1` 为 1080×1080。安全区绘制在独立 overlay，不烧录进导出画面。

## 公共 API（测试与调试）

`window.CaptionFlow` 暴露：`state`、`getCues`、`setCues`、`getCueAt`、`parseSRT`、`parseVTT`、`exportSRT`、`exportVTT`、`splitWords`、`applyHighlights`、`toggleWordHighlight`、`splitCueAt`、`mergeCueWithNext`、`shiftCue`、`resizeCue`、`seek`、`play`、`pause`、`setTemplate`、`setAspect`、`setSafeZone`、`setStyle`、`getPeaks`、`getAudioStats`、`renderFrame`、`samplePreview`、`exportSRTFile`、`exportVTTFile`、`exportPNG`、`exportTransparent`、`exportWebM`、`loadDemo`。

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
- [x] 阶段 5
- [x] 阶段 6
- [x] 阶段 7
