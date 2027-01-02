# CineGrade Studio · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部测试片或预设文件、零 TODO 或空壳控件。打开页面即进入电影感暗房调色状态，示波器随动态画面实时跳动。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 暗房工作站壳层、四套程序化动态 HDR 测试画面、本地图片/视频拖拽上传、摄像头接入 | `tests/phase1_shell.py` |
| 阶段 2 | Lift/Gamma/Gain 三路色轮、Master/RGB 样条曲线、一级调色与电影质感参数、6 套大师预设（色轮与滑块真实同步） | `tests/phase2_grade.py` |
| 阶段 3 | 四大真像素采样示波器：RGB Parade、Luma Waveform（0–100 IRE）、Vectorscope（六色靶 + 肤色线）、RGB Histogram | `tests/phase3_scopes.py` |
| 阶段 4 | Before/After 卷帘对比、Bypass、全局复位、标准 `.cube` 3D LUT、PNG 快照、5 秒 `.webm` 导出 | `tests/phase4_export.py` |
| 阶段 5 | 视觉打磨、自包含检查、全量回归与浏览器验收 | `tests/phase5_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 冻结画布与状态接口后，程序化场景与示波器绘制可并行实现。

## 架构

- `src/template.html`：单文件拼装模板
- `src/styles.css`：达芬奇风格暗房设计系统
- `src/body.html`：工作站 DOM
- `src/js/00-math.js`：色彩数学、样条曲线、Lift/Gamma/Gain、预设
- `src/js/10-scenes.js`：四套程序化动态测试画面
- `src/js/20-pipeline.js`：WebGL/像素级调色管线、媒体源、卷帘与旁通
- `src/js/30-scopes.js`：四大真像素采样示波器
- `src/js/40-ui.js`：色轮、曲线、滑块、媒体箱与导出交互
- `src/js/90-app.js`：主循环与 `window.CineGrade` 公共 API
- `scripts/build.py`：拼装单文件 `index.html`

内部监看分辨率 **1280 × 720**。示波器从调色后输出画布降采样读取真实像素。`.cube` LUT 采样完整非空间调色函数（三色轮 + 曲线 + 曝光/对比度/高光阴影/色温色调/饱和度），暗角、颗粒与遮幅为空间效果，不写入 LUT。

## 公共 API（测试与调试）

`window.CineGrade` 暴露：`state`、`setScene`、`getScene`、`setGrade`、`getGrade`、`applyPreset`、`resetGrade`、`setBypass`、`setWipe`、`setLetterbox`、`setScopeLayout`、`gradePixel`、`sampleOutput`、`getScopeStats`、`exportCubeText`、`exportPNG`、`loadImageBitmap`、`getViewerStats`。

## 阶段勾选

- [x] 阶段 1（`tests/phase1_shell.py` PASS）
- [x] 阶段 2（`tests/phase2_grade.py` PASS）
- [x] 阶段 3（`tests/phase3_scopes.py` PASS）
- [x] 阶段 4（`tests/phase4_export.py` PASS）
- [x] 阶段 5（`tests/phase5_full.py` PASS）
