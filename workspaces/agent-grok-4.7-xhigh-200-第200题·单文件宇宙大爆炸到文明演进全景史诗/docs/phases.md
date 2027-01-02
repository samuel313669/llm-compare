# CosmicEpoch 200 · 分阶段实施

对照 `docs/plan.md`。最终交付物为完全自包含的单文件 `index.html`（零 CDN、零外部字体/图片/音视频）。

开发与验收约定：

- 代码、测试、截图、日志与临时文件仅写入本项目目录
- 截图与 Playwright 产物写入 `artifacts/`，临时文件写入 `.tmp/`
- 每完成一个阶段先跑对应测试，通过后再进入下一阶段
- 七大纪元仿真与 Web Audio 为相对独立模块，接口稳定后可并行实现

| 阶段 | 范围 | 验证 |
|------|------|------|
| 1 | 全视口壳层、开场引导、HUD、对数时间轴、纪元航标、调试 API | `npm run test:phase1` |
| 2 | 纪元 01–03：暴胀、核合成、第一代恒星与超新星 | `npm run test:phase2` |
| 3 | 纪元 04–07：原行星盘、寒武纪海洋、无线电地球、戴森球与热寂 | `npm run test:phase3` |
| 4 | 程序化 Web Audio 宇宙交响、静音/音量/频谱 | `npm run test:phase4` |
| 5 | 电影巡航、键盘、叙事卡、零外链与全量回归 | `npm run test:phase5`、`npm test` |

## 公共调试 API（`window.__COSMIC__`）

- `ready`：启动完成
- `phase`：当前完成阶段（1–5）
- `epochCount`：固定为 7
- `getState()`：`u`、纪元、播放、倍速、遥测、交互计数、聚变计数、音频状态
- `jumpTo(u)`：跳转到对数时间轴位置 `0..1`
- `jumpEpoch(i)`：跳转到纪元 `0..6`
- `play()` / `pause()` / `setSpeed(n)`
- `inject(x, y)`：在舞台坐标注入扰动

## 时间轴

七大纪元在滑块上等宽分段；段内按真实宇宙时间对数插值。HUD 同时给出科学计数法年龄、年数、背景辐射温度、空间尺度与纪元名称。范围从普朗克时期 `10^-43` 秒延伸至 `10^100` 年热寂。

## 使用

- 打开：浏览器直接打开项目根目录 `index.html`
- 跑测试：`npm test` 或 `npm run test:phaseN`

## 验收记录（2026-12-28）

| 阶段 | 命令 | 结果 |
|------|------|------|
| 1 | `npm run test:phase1` | 2 项通过 |
| 2 | `npm run test:phase2` | 1 项通过 |
| 3 | `npm run test:phase3` | 1 项通过 |
| 4 | `npm run test:phase4` | 1 项通过 |
| 5 | `npm run test:phase5` | 1 项通过 |
| 全量 | `npm test` | 6 项通过 |

浏览器验收：开场暴胀与引导按钮、静音进入、画布点击注入扰动、七纪元航标跳转、寒武纪指针悬停、全景自动播放与倍速、空格暂停、戴森球与热寂终章均已走通。桌面与 390px 窄屏布局可用。截图见 `artifacts/`。
