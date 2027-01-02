# CutFlow NLE · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部媒体、零 TODO。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 对应 plan.md | 内容 | 验收 |
| --- | --- | --- | --- |
| 阶段 1 | 一（骨架） | 暗黑非编壳、5 轨时间轴、素材箱 6 场景 + 2 音频、15–20s 示例工程、`window.CutFlow` API | `tests/phase1_shell.py` |
| 阶段 2 | 一（程序化） | `CutFlowScenes` 六段 `draw(ctx,localTime,w,h)`、监看 Canvas 实时合成、非黑屏动态画面 | `tests/phase2_preview.py` |
| 阶段 3 | 二 | 缩放/磁吸/播放头、Split/Undo/Redo、Ripple、复制粘贴、Trim 与拖拽 | `tests/phase3_timeline.py` |
| 阶段 4 | 三（监看/转场） | 检查器变换与滤镜、6 转场、画中画与字幕、16:9/9:16 | `tests/phase4_inspector.py` |
| 阶段 5 | 一+三 | 本地导入、Web Audio 混音、播放、`.webm` 导出管线 | `tests/phase5_export.py` |
| 阶段 6 | 全量 | 场景孤立绘制、轨道静音、拖放、全功能回归 | `tests/phase6_e2e.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。

## 公共 API

`window.CutFlow`：`state`、`media`、`seek`、`renderProgram`、`projectDuration`、`addClipFromMedia`、`undo`/`redo` 等。

辅助命名空间：`CutFlowScenes`、`CutFlowTransitions`、`CutFlowAudio`。

## 阶段勾选

- [x] 阶段 1（`tests/phase1_shell.py` PASS）
- [x] 阶段 2（`tests/phase2_preview.py` PASS）
- [x] 阶段 3（`tests/phase3_timeline.py` PASS）
- [x] 阶段 4（`tests/phase4_inspector.py` PASS）
- [x] 阶段 5（`tests/phase5_export.py` PASS，导出约 9.7MB）
- [x] 阶段 6（`tests/phase6_e2e.py` PASS）