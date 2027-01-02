# ScopeLab DSP 分阶段实施计划

依据 `docs/plan.md`，按可独立验证的阶段推进；每阶段测试通过后再进入下一阶段。最终交付为自包含单文件 `index.html`。

## 阶段 0 — DSP 核心与测试骨架
- [x] `tests/dsp-core.mjs` 纯函数：波形、调制、RC、FFT、触发
- [x] 验证：`node tests/dsp.test.mjs`

## 阶段 1 — 仪器外壳与 CRT 上电
- [x] 深灰机箱、荧光格栅主屏、CH1/CH2 实时迹线、底部 FFT 子视图
- [x] 验证：`python -B tests/phase_runner.py 1`

## 阶段 2 — 默认双通道与触发锁相
- [x] CH1 载波 / CH2 RC 低通、测量栏、触发 TRIG'D、FFT 跳动
- [x] 验证：`python -B tests/phase_runner.py 2`

## 阶段 3 — 旋钮、触发失锁与 MATH 通道
- [x] Time/Div 滚轮与双击复位、触发电平 WAIT、反相、MATH 相加
- [x] 验证：`python -B tests/phase_runner.py 3`

## 阶段 4 — 函数发生器与 AM/FM/PWM
- [x] FG 波形类型、方波占空比、调制实验室与频谱联动
- [x] 验证：`python -B tests/phase_runner.py 4`

## 阶段 5 — RC 网络与李萨如 XY
- [x] LPF/HPF/直通、fc 读数、XY 模式与 3:4 预设
- [x] 验证：`python -B tests/phase_runner.py 5`

## 阶段 6 — 预设、游标、冻结与导出
- [x] 四套实验预设、FFT 折叠/对数、冻结、游标 HUD、余辉
- [x] 验证：`python -B tests/phase_runner.py 6`

## 阶段 7 — 深度交互验收
- [x] 旋钮拖拽、SINGLE、方波 RC 圆化、PNG、Web Audio、AC 耦合
- [x] 验证：`python -B tests/phase_runner.py 7`