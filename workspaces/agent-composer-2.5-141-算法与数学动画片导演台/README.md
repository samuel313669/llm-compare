# MathAnim Studio · 算法与数学动画片导演台

单文件、零外部依赖的 3Blue1Brown / Manim 风格数学动画导演台。打开 `index.html` 即自动播放《勾股定理的动态剪切证明》，可切换四部大片、改参数、拖时间轴，并导出 PNG 与真实 `.webm`。

## 影片

- 勾股定理的动态剪切证明
- 2D 矩阵线性变换与特征向量
- 泰勒级数如何逐步拥抱 sin(x)
- 二分查找与快排的分治之美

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
python -B tests/test_full.py
```

源码在 `src/`，由 `scripts/build.py` 拼装为单文件。截图与导出样片在 `artifacts/`。
