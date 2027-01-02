# DataMotion Studio · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部依赖、零 CDN、零外部数据/音频、零 TODO 或空壳控件。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与导出样片进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 构建管线、确定性 `renderFrame(t)`、4 套主题、16:9 / 9:16、播放器（播放/暂停/循环/倍速/逐帧）、片头片尾与默认折线竞速成片自动播放 | `tests/test_phase1.py` |
| 阶段 2 | Gapminder 气泡、动态桑基、缩放树图；侧边 CSV / JSON 实时编辑器，保存后立即按新数据重算 | `tests/test_phase2.py` |
| 阶段 3 | 多轨导演时间轴（可调总时长）、4 类关键帧可拖动编排、缓动曲线、Web Audio BGM 与节点音效、节拍脉冲 | `tests/test_phase3.py` |
| 阶段 4 | 逐帧合成 + 混音的真实 `.webm` 导出（进度/帧数/耗时、预览、下载分享）与全量回归打磨 | `tests/test_phase4.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。阶段 2 的三套新模板在接口冻结后可并行实现。

## 架构

- `src/core.js`：状态、主题、缓动、时间映射、镜头、叙事包装、画布工具
- `src/templates/*.js`：四套模板，统一 `render(ctx, env)` 并返回锚点
- `src/audio.js`：Web Audio 合成与导出音轨
- `src/exporter.js`：逐帧渲染 + MediaRecorder `.webm`
- `src/app.js`：界面、时间轴、编辑器、播放器、导出
- `src/styles.css` + `src/body.html`：外壳
- `scripts/build.py`：拼装单文件 `index.html`

## 确定性约束

`renderFrame(t)` 是 `(t, 当前状态)` 的纯函数。粒子、气泡、树图矩形、运镜、慢放全部由 `t` 与数据直接计算；拖动播放头前后倒放结果一致；导出复用同一入口。
