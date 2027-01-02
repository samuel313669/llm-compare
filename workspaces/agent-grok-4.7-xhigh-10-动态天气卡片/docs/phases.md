# 动态天气卡片 · 分阶段实施计划

依据 `docs/plan.md` 拆分。批次间串行，每阶段测试通过后再进入下一阶段。阶段 2–5 的四种天气动效互不依赖，可并行实现后合并进单文件 `index.html`。

## 阶段 1：统一设计语言与信息排版

- [x] 单文件 HTML，暗色背景，四张等尺寸圆角卡片
- [x] 温度、城市/状态、体感湿度风速
- [x] 宽屏横排、窄屏 2×2
- [x] 无外部图片、图标库、Emoji

验证：`python -m unittest tests.test_phase1 -v`

## 阶段 2：晴天动效

- [x] 暖金渐白天空
- [x] 呼吸脉冲太阳与缓慢旋转光晕射线
- [x] 轻薄白云飘过并投下淡淡光影

验证：`python -m unittest tests.test_phase2 -v`

## 阶段 3：雨天动效

- [x] 清冷深蓝灰雨幕
- [x] 不同速度与景深透明度的斜落雨丝
- [x] 底部涟漪水花

验证：`python -m unittest tests.test_phase3 -v`

## 阶段 4：雪天动效

- [x] 静谧冬夜靛蓝渐变
- [x] 大小与模糊度各异、左右摇曳飘落的雪花（远小近大）
- [x] 底部微弧雪堆

验证：`python -m unittest tests.test_phase4 -v`

## 阶段 5：雷暴动效

- [x] 厚重翻滚乌云与急促暴雨斜线
- [x] 不规则间隔分叉闪电
- [x] 闪电瞬间照亮云层边缘与卡片微光

验证：`python -m unittest tests.test_phase5 -v`

## 阶段 6：品质与交互

- [x] 循环动画无缝
- [x] Hover 微浮起与光泽扫过
- [x] 全量回归

验证：`python -m unittest discover -s tests -v`
