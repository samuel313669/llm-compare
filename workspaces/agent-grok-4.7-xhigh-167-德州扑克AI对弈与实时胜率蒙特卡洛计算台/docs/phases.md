# HoldemEQ AI 分阶段实施计划

依据 `docs/plan.md` 拆成 6 个可独立验证阶段。每阶段完成后必须构建 `index.html` 并跑对应测试，通过后再进入下一阶段。

## 交付形态

- 最终产物：项目根目录 `index.html`（单文件自包含，零 CDN / 零外链 / 零 TODO）
- 开发拆分：`src/` 源码，由 `python -B tools/build.py` 内联生成
- 测试：`tests/test_phaseN.py`，日志与截图写入 `artifacts/`
- 探测句柄：`window.HoldemEQ`
- 临时产物仅写入本项目 `.tmp/` 与 `artifacts/`

## 阶段 1 — 牌组、洗牌审计与七选五评估器

对应 plan.md 第一节第 1、3 点。

- [x] 标准 52 张牌、Fisher-Yates、可复现 RNG
- [x] 牌堆审计：零重复、零缺失、可展开状态
- [x] 十档牌型、Wheel、踢脚比较、七选五最佳五张与中文牌型名

验证：`python -B tools/build.py` 后 `python -B tests/test_phase1.py`

## 阶段 2 — 六人桌规则引擎、合法下注与多级边池

对应 plan.md 第一节第 1、2 点。

- [x] Preflop / Flop / Turn / River / Showdown 推进
- [x] BTN / SB / BB 轮转与行动顺序（含大盲选择权）
- [x] Fold / Check / Call / Bet / Raise / All-In，最小加注校验
- [x] 主池与多级边池、资格集合、奇数筹码、平局分池、筹码守恒

验证：`python -B tools/build.py` 后 `python -B tests/test_phase2.py`

## 阶段 3 — 五类性格 AI 决策树

对应 plan.md 第二节。

- [x] TAG / LAG / 跟注站 / 岩石 / 诈唬狂
- [x] 位置、底池赔率、SPR、成牌与听牌
- [x] 座位徽章、状态标签、决策理由写入牌局记录

验证：`python -B tools/build.py` 后 `python -B tests/test_phase3.py`

## 阶段 4 — 异步蒙特卡洛胜率教练

对应 plan.md 第三节。

- [x] 2000 / 5000 / 15000 次真实模拟，随机或紧凑对手范围
- [x] 分片异步（Worker 或 rAF），不阻塞主线程
- [x] Equity、底池赔率、盈亏平衡、EV、SPR、二四法则、Outs、成牌分布、中文建议

验证：`python -B tools/build.py` 后 `python -B tests/test_phase4.py`

## 阶段 5 — 牌桌视觉、复盘、音效与完整交互

对应 plan.md 开篇与第四节。

- [x] 打开即进入已发底牌与盲注的 6-max 对局
- [x] 翠绿绒面椭圆桌、矢量扑克、筹码堆、庄家按钮
- [x] 加注滑块与 1/3、1/2、2/3、满池、全下快捷按钮
- [x] 历史回放、自动下一手、盲注/筹码设置、重置筹码
- [x] Web Audio：发牌、筹码、敲桌、弃牌、赢池；静音开关

验证：`python -B tools/build.py` 后 `python -B tests/test_phase5.py`

## 阶段 6 — 单文件交付与全量回归

- [x] `index.html` 零外链、零 TODO、控件全部可用
- [x] 阶段 1–5 回归全部通过
- [x] 浏览器实机走通开局、行动、教练 HUD、设置与复盘

验证：`python -B tools/build.py` 后 `python -B tests/test_phase6.py`

打开方式：浏览器直接打开项目根目录 `index.html`。

---

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `python -B tools/build.py` + `python -B tests/test_phase1.py` | 通过（42 项断言） |
| Phase 2 | `python -B tests/test_phase2.py` | 通过（62 项断言） |
| Phase 3 | `python -B tests/test_phase3.py` | 通过（34 项断言） |
| Phase 4 | `python -B tests/test_phase4.py` | 通过（21 项断言） |
| Phase 5 | `python -B tests/test_phase5.py` | 通过（UI / 教练 / 截图） |
| Phase 6 | `python -B tests/test_phase6.py` | 通过（单文件交付 + 1–5 回归） |
