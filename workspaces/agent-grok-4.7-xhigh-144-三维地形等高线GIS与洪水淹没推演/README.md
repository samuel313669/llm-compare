# TopoFlood GIS · 三维地形等高线与洪水淹没推演

单文件、零外部依赖的水文 GIS 工作台。打开 `index.html` 即生成完整流域地形，并开始演进降雨与河道洪水淹没态势。

## 使用

直接打开根目录 `index.html`。开发时：

```powershell
python -B scripts/build.py
python -B -m http.server 8765
```

操作要点：
- 切换「双江平原都会 / 峡谷水库下游 / 滨海三角洲堤防」，或输入新种子重建地形
- 在 2D 与 2.5D 视图间并排或单独放大；2.5D 可拖拽旋转俯仰、滚轮缩放
- 用剖面工具在地图上拖出 A→B 采样线，底部剖面图会同步高程、洪水位与堤坝
- 调节雨强、暴雨剧本、上游入流与渗透排水；用「堤坝决口」点击河岸释放水头
- 自绘防洪墙、开挖滞洪池，再点「防洪前后对比」查看保护区与溢出区
- 导出当前地形与灾情快照 PNG

## 测试

```powershell
python -B tests/test_phase1.py
python -B tests/test_phase2.py
python -B tests/test_phase3.py
python -B tests/test_phase4.py
python -B tests/test_phase5.py
python -B tests/test_phase6.py
python -B tests/test_phase7.py
python -B tests/test_phase8.py
python -B tests/test_full.py
```

源码在 `src/`，由 `scripts/build.py` 拼装为单文件。截图与报告在 `artifacts/`。
