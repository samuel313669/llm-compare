# DataMotion Studio

单文件、零外部依赖的代码驱动动态图表视频生成器。打开 `index.html` 即可自动播放数据故事短片，可改数据、编排运镜，并导出真实 `.webm` 成片。

## 功能

- 四套模板：动态折线竞速、Gapminder 气泡演进、能量桑基流向、缩放矩形树图
- 侧边 CSV / JSON 实时编辑器，保存后立即按新数据重算
- 多轨导演时间轴：片头/片尾、运镜聚焦、事件标注、节奏卡点；总时长可调
- 确定性 `renderFrame(t)`，播放头可任意前后倒放
- 16:9 / 9:16 画幅，四套视觉皮肤
- 播放/暂停、循环、0.5x–2x 倍速、逐帧
- Web Audio 实时合成 BGM 与节点音效
- 一键逐帧渲染并混音导出 `.webm`，含进度、预览、下载与分享

## 使用

直接打开根目录 `index.html`。开发时也可：

```powershell
python -B scripts/build.py
python -B -m http.server 8765
```

## 测试

```powershell
python -B tests/test_phase1.py
python -B tests/test_phase2.py
python -B tests/test_phase3.py
python -B tests/test_phase4.py
python -B tests/test_full.py
```

源码位于 `src/`，由 `scripts/build.py` 拼装为单文件 `index.html`。截图与导出样片在 `artifacts/`。
