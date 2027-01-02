# SkyRadar ATC · 全球航线雷达与空中交通管制沙盒

单文件、零外部依赖的终端进近管制沙盒。打开 `index.html` 即进入运转中的天穹终端区：荧光余辉雷达、32 架以上并发航班、风场与 ILS、TCAS 间隔告警、雷暴绕飞和紧急迫降优先级。

## 使用

直接打开根目录 `index.html`。开发时：

```powershell
python -B scripts/build.py
python -B -m http.server 8765
```

操作要点：
- 点击雷达目标或右侧进程单选中航班
- 用指令面板下达 HDG / ALT / SPD / DCT / HOLD / ILS
- 选中后在雷达上拖拽绿色矢量，可直接改航向
- 拖拽标牌避免遮挡
- 顶部可切换三套演练场景、倍速、静音，并注入 MAYDAY / PAN-PAN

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
