# 3D 互动黑胶唱片机 — 分阶段实施计划

依据 `docs/plan.md` 拆分。交付物为独立单文件 `index.html`。批次间串行：上一阶段测试通过后才进入下一阶段。

## 阶段 1：单文件骨架与 3D 场景

- [x] 单文件 HTML，`<script type="importmap">` 从 CDN 引入 Three.js 与 OrbitControls
- [x] 透视相机、暖色台灯氛围光、可 360° 拖拽的 OrbitControls
- [x] 暴露 `window.__vinylPlayer` 测试接口

验证：`python tests/run_tests.py --stage 1`

## 阶段 2：机身硬件与程序化贴图

- [x] 胡桃木机身底座、金属防震脚垫
- [x] 带测速频闪点的拉丝铝合金转盘
- [x] 离屏 Canvas 程序化贴图（木纹、拉丝金属）

验证：`python tests/run_tests.py --stage 2`

## 阶段 3：黑胶唱片

- [x] 程序化同心圆纹路与旋转时的蝴蝶状反光
- [x] 复古中央纸质贴纸
- [x] 一键更换 3 张配色：经典黑胶 / 琥珀透明彩胶 / 奶油白胶

验证：`python tests/run_tests.py --stage 3`

## 阶段 4：联动机械唱臂

- [x] 配重锤、S 形抛光金属臂管、唱头壳
- [x] 播放时唱臂平滑转动并落到音槽
- [x] 暂停或结束时抬起并归位到支架

验证：`python tests/run_tests.py --stage 4`

## 阶段 5：内置听觉

- [x] 至少 2 首 Web Audio 实时生成的 Lo-Fi 爵士和弦旋律
- [x] 可独立开关/调量的唱针沙沙/噼啪底噪
- [x] 零外链音频即可开箱播放

验证：`python tests/run_tests.py --stage 5`

## 阶段 6：本地唱片

- [x] 「放入本地唱片」导入 `.mp3 / .wav`
- [x] 驱动唱片旋转、进度推进
- [x] 唱臂随播放进度缓慢向内圈移动

验证：`python tests/run_tests.py --stage 6`

## 阶段 7：实体控件与整体验收

- [x] 可点击电源/播放拨杆
- [x] 33⅓ / 45 RPM 切换，转速与音调/倍速同步变化
- [x] 音量旋转电位器
- [x] 对照 `docs/plan.md` 做端到端验收

验证：`python tests/run_tests.py --stage 7`
