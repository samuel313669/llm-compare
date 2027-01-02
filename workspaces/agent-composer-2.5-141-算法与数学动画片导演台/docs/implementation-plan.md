# MathAnim Studio · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部字体或图片、零 TODO 或伪代码。打开页面即以 3Blue1Brown 深蓝黑底发光描边风格自动演绎首部数学动画大片。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与导出样片进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 导演台壳层、`#0d1117` 画布与发光描边美学、确定性 `renderFrame(t)`、四类动画原语 `Create/StrokeDraw`、`WriteText/Reveal`、`Transform/Morph`、`Highlight/Indicate`、16:9 / 9:16 | `tests/test_phase1.py` |
| 阶段 2 | 四部开箱即播大片：勾股剪切证明、矩阵线性变换与特征向量、泰勒级数逼近 `sin(x)`、二分查找与快排分治 | `tests/test_phase2.py` |
| 阶段 3 | 分镜时间轴（点击直跳、拖拽倒放、0.25x–2x、单幕循环、空格播放）、剧本参数面板即时重算、PNG 关键帧、`canvas.captureStream(30)` + `MediaRecorder` 真 `.webm` 导出 | `tests/test_phase3.py` |
| 阶段 4 | 自包含检查、开箱即播、四片回归、导出抽帧、浏览器验收与打磨 | `tests/test_phase4.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 1 冻结 `window.MathAnimCore` 与影片契约后，四部大片作为独立模块并行实现。

## 架构

- `src/styles.css` + `src/body.html`：导演台外壳
- `src/js/00-core.js`：色彩、缓动、几何、相机、特征分解、公共状态
- `src/js/10-primitives.js`：确定性描边 / 写字 / 变形 / 高亮原语与公式排版
- `src/js/20-engine.js`：影片注册、分镜时间映射、字幕与章节、`renderFrame(t)`
- `src/js/25-film-primitives.js`：原语演示片（阶段 1 验收与回归）
- `src/js/30-film-pythagoras.js`：勾股定理动态剪切证明
- `src/js/31-film-matrix.js`：2D 矩阵线性变换与特征向量
- `src/js/32-film-taylor.js`：泰勒级数逼近正弦
- `src/js/33-film-search.js`：二分查找与快速排序
- `src/js/40-audio.js`：可选 Web Audio 提示音
- `src/js/50-export.js`：PNG 与逐帧 WebM 导出
- `src/js/90-ui.js`：播放器、时间轴、参数面板、画幅
- `scripts/build.py`：拼装单文件 `index.html`

## 确定性约束

`renderFrame(t)` 是 `(t, 当前影片参数, 画幅)` 的纯函数。描边进度、变形顶点、矩阵网格、泰勒曲线、查找/排序步骤全部由归一化进度 `u ∈ [0, 1]` 直接计算，禁止依赖上一帧累加状态。进度条任意拖放、快进、倒放必须回到同一画面。导出复用同一入口，从 `t = 0` 逐帧渲染至结尾。

## 影片契约

每部影片注册到 `MathAnimCore.films[id]`：

- `id` / `title` / `defaultParams` / `paramFields`
- `build(params, aspect)` 返回 `{ scenes: [{ id, title, duration, caption, render(ctx, frame) }] }`
- `render` 只读取 `frame.u`、`frame.params`、画布尺寸与核心工具，不读写播放器内部累加器

用户在面板中改写的字幕与幕时长由引擎覆盖，影片负责按新数学参数重算几何与步骤。

## 公共 API（测试与调试）

`window.MathAnim` 暴露：`ready`、`canvas`、`state`、`play`、`pause`、`toggle`、`seek`、`setSpeed`、`setFilm`、`setAspect`、`setParam`、`setSceneMeta`、`renderFrame`、`exportPNG`、`exportWebM`、`getFilms`、`getScenes`、`sampleHash`。

内部画布分辨率：`16:9` 为 1920×1080，`9:16` 为 1080×1920。

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
