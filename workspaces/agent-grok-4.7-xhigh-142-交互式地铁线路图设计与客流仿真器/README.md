# MetroCraft GIS · 交互式地铁线路图设计与客流仿真器

单文件、零外部依赖的八向斜角地铁制图与 OD 客流仿真台。打开 `index.html` 即加载运转中的「星港都会」路网，可切换主题与城市剧本、编辑线网、观察列车与客流、叠加拥堵热力图并导出截图或 JSON 存档。

## 使用

直接打开根目录 `index.html`。开发时：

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
python -B tests/test_phase5.py
python -B tests/test_full.py
```

源码在 `src/`，由 `scripts/build.py` 拼装为单文件。截图与报告在 `artifacts/`。
