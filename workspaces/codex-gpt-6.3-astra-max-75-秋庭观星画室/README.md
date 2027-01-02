# 秋日神社旁的观星画室

这是一个可旋转、可进入室内的 Three.js 微缩庭院。入口是项目目录下的 `index.html`，美术资源由场景代码和本地画布生成。随附 Three.js r170，运行时无需安装依赖或连接外网。

## 在本机打开

从项目目录启动静态服务器。

```powershell
python -B -m http.server 17758 --bind 127.0.0.1
```

使用支持 WebGL 2 的桌面浏览器访问 [观星画室](http://127.0.0.1:17758/index.html)。建议开启浏览器硬件加速。

## 游览

| 操作 | 效果 |
| --- | --- |
| 单击左下角枫叶或名称 | 打开 18 个观景点的列表 |
| 单击左右箭头或按方向键 ← → | 切换相邻观景点 |
| 左键拖动 | 围绕当前观景点旋转 |
| 右键拖动或 Shift 加左键拖动 | 在当前视点范围内平移 |
| 滚轮 | 缩放 |
| 双击画面 | 复位当前视点 |
| Home 或 0 | 返回全景 |
| Esc | 关闭列表 |

点击画面后，阵风吹过时可听到轻微的风铃声。画面会随时间变化，可以等猫走到池边，也可以从画室拉门望向鸟居。

## 导出

内置 `tour` 有 15 个透视镜头，总长 90 秒。预览为 3 fps 共 270 帧，正式导出为 60 fps 共 5400 帧。先设置浏览器窗口大小，最大画布为 3840 × 2160。示例在浏览器控制台运行。

```js
const api = window.videoExport
const { frames } = await api.begin('tour', { fps: 60 })
try {
  for (let i = 0; i < frames; i++) {
    await api.frame(i)
    // 在此截取当前画布或由外部录制程序读取画面。
  }
} finally {
  api.end()
}
```

导出期间不显示操作入口。帧序号从 0 开始，允许乱序调用。画面由序号和帧率决定，退出后恢复之前的交互视点。接口只负责绘制，视频编码交给调用方。可直接查看[低帧率预览](./artifacts/tour-preview.mp4)。

## 验证

布局和运镜测试使用 Node.js。浏览器测试使用 Python Playwright 和 Chromium。所有命令在项目目录执行。

```powershell
node tests/layout.mjs
node tests/tour.mjs
python -B tests/check.py models tests/models.py
python -B tests/check.py views tests/views.py
python -B tests/check.py export tests/export.py
python -B tests/check.py preview tests/preview.py
```

浏览器检查依次覆盖几何数据、观景点交互、取帧一致性、4K 输出和完整 270 帧预览。测试使用临时本地 HTTP 服务，缓存和截图分别写入项目的 `.tmp/` 与 `artifacts/`。

