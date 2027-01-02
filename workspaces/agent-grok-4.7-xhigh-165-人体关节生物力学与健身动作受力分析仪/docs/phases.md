# BioMech Trainer 分阶段实施计划

依据 `docs/plan.md` 拆分为 5 个可独立验证阶段。每阶段完成后必须构建 `index.html` 并跑对应测试，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零 CDN / 零外链）
- 开发拆分：`src/` 源码，由 `python -B tools/build.py` 内联生成
- 测试：`tests/test_phaseN.py`，日志与截图写入 `artifacts/`
- 探测句柄：`window.BioMech` / `window.BioMechAPI`
- 临时产物仅写入本项目 `.tmp/` 与 `artifacts/`

## 阶段 1 — 实验室 UI、铰接骨骼与深蹲慢放循环

对应 plan.md 第一节骨架与开场演练。

- [x] 实验室壳层：顶栏 KPI、左右面板、主 Canvas、示波 Canvas
- [x] 侧视二维多节段骨架：足/踝/胫/膝/股/髋/骨盆/L5-S1/胸廓/肩/上臂/前臂/腕/头
- [x] 真实节段比例与恒定肢长；半透明解剖剪影
- [x] 打开即以杠铃深蹲慢放循环；负重杠铃可见
- [x] 零外部依赖

验证：`python -B tools/build.py` 后 `python -B tests/test_phase1.py`

## 阶段 2 — 逆向动力学、力矢量与 L5/S1 风险区

对应 plan.md 第三节。

- [x] τ = r × F 求解髋/膝/踝（及肩/肘）净力矩与水平力臂
- [x] 足底 COP 处 GRF 矢量（N 与 ×BW）
- [x] L5/S1 压缩力与剪切力，安全/谨慎/高风险分级
- [x] 画布力臂虚线、力矩弧与 HUD 读数
- [x] 右侧瞬时读数与肌肉激活条形图骨架

验证：`python -B tools/build.py` 后 `python -B tests/test_phase2.py`

## 阶段 3 — 四项生物力学滑块实时重算

对应 plan.md 第二节。

- [x] 负重 0–220 kg、躯干前倾、膝前移、站距/步幅
- [x] 改动即重算姿态、力臂与力学输出
- [x] 跑步映射体重/冲击系数；卧推映射握距
- [x] 姿势安全边界提示

验证：`python -B tools/build.py` 后 `python -B tests/test_phase3.py`

## 阶段 4 — 四大动作、播控相位轴与教学对比

对应 plan.md 第一、四节动作与对比。

- [x] 深蹲 / 硬拉 / 卧推 / 跑步一键切换
- [x] 卧推凳与竖直杠铃路径；跑步滚动地面、腾空与着地相位
- [x] 播放暂停、0.15×–1.5×、0–100% 相位轴与关键相位标注
- [x] 标准动作 vs 错误代偿对比预设

验证：`python -B tools/build.py` 后 `python -B tests/test_phase4.py`

## 阶段 5 — 图层、肌群热力与交付抛光

对应 plan.md 第三、四节可视化与界面。

- [x] 四组图层开关
- [x] 肌群热力连续色阶与脉动；周期力矩/腰椎压力示波曲线
- [x] 1280 / 1600 / 1920 全屏无滚动遮挡
- [x] 零 TODO / 空壳按钮；单文件全量回归

验证：`python -B tools/build.py` 后 `python -B tests/test_phase5.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `python -B tools/build.py` + `python -B tests/test_phase1.py` | 通过（23/23） |
| Phase 2 | `python -B tests/test_phase2.py` | 通过（15/15） |
| Phase 3 | `python -B tests/test_phase3.py` | 通过（9/9） |
| Phase 4 | `python -B tests/test_phase4.py` | 通过（24/24） |
| Phase 5 | `python -B tests/test_phase5.py` | 通过（21/21） |
