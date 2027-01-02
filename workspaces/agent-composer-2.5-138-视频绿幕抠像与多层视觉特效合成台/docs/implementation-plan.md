# ChromaVFX Comp · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部绿幕素材或背景图片、零 TODO 或空壳控件。打开页面即呈现程序化绿幕前景经专业键控后融入动态电影背景的合成画面。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 工作室壳层、动画主循环、宇航员绿幕前景（含柔边绿溢）、赛博雨夜背景、基础 YCbCr 软蒙版键控 | `tests/phase1_shell.py` |
| 阶段 2 | 3 组程序化前景（宇航员 / 全息主播机械臂 / 蓝幕发丝球）与 4 组动态电影背景 | `tests/phase2_sources.py` |
| 阶段 3 | 吸管拾取、相似度/羽化、边缘收缩扩张、溢色抑制、环境光包裹 | `tests/phase3_keyer.py` |
| 阶段 4 | 前景调色匹配、位置缩放拖拽、视差呼吸、4 种氛围粒子 | `tests/phase4_layers.py` |
| 阶段 5 | 四诊断视图、3 套参数预设、自动推荐参数 | `tests/phase5_views.py` |
| 阶段 6 | 本地视频/图片上传、摄像头、PNG 静帧、`captureStream(30)` + `MediaRecorder` 导出 `.webm` | `tests/phase6_export.py` |
| 阶段 7 | 自包含检查、全量回归与浏览器验收 | `tests/phase7_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 冻结 `window.ChromaVFX` 与画布契约后，前景绘制、背景绘制与粒子层可作为独立模块并行实现。

## 架构

- `src/template.html`：单文件拼装模板
- `src/styles.css`：电影视效合成台暗色设计系统
- `src/body.html`：工作站 DOM
- `src/js/00-core.js`：工具、状态、公共常量
- `src/js/10-keyer.js`：WebGL / ImageData 键控与合成管线
- `src/js/20-foreground.js`：3 组带真实溢色的程序化前景
- `src/js/30-background.js`：4 组动态电影背景
- `src/js/40-particles.js`：前景氛围粒子
- `src/js/50-ui.js`：面板、吸管、拖拽、诊断视图
- `src/js/60-export.js`：PNG / WebM 导出与素材导入
- `src/js/90-app.js`：主循环与 `window.ChromaVFX` 公共 API
- `scripts/build.py`：拼装单文件 `index.html`

内部预览分辨率 960×540，导出静帧 1920×1080。前景与背景在离屏 2D 画布程序化绘制，键控与融合走 WebGL 多 Pass；WebGL 不可用时回退优化 ImageData 管线。

## 公共 API（测试与调试）

`window.ChromaVFX` 暴露：`state`、`ready`、`setForeground`、`setBackground`、`setKeyColor`、`pickKeyAt`、`setParam`、`getParam`、`applyPreset`、`autoRecommend`、`setView`、`setParticle`、`setTransform`、`sampleFg`、`sampleBg`、`sampleComp`、`sampleMatte`、`analyzeFrame`、`renderFrame`、`exportPNG`、`exportWebM`、`getFPS`、`listSources`。

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
- [x] 阶段 5
- [x] 阶段 6
- [x] 阶段 7
