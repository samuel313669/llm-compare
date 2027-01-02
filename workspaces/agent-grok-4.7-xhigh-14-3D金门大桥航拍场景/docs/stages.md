# 实施阶段（由 docs/plan.md 拆分）

按批次串行：上一阶段测试通过后才进入下一阶段。

## Stage 0 — 单文件骨架
- [x] 独立 `index.html`
- [x] `<script type="importmap">` 固定 Three.js r160+ 与 addons
- [x] 引入 `OrbitControls`
- [x] 本地静态服务与阶段测试

## Stage 1 — 场景基础
- [x] WebGLRenderer、相机、ACES 色调映射
- [x] OrbitControls 自由拖拽缩放
- [x] 海湾水面与天空
- [x] `window.__GOLDEN_GATE__` 调试接口

## Stage 2 — 金门大桥程序化建模
- [x] 国际橙 `#C0362C` 金属漆
- [x] Art Deco 阶梯收分双主桥塔与桥墩基座
- [x] 抛物线/悬链线主缆（TubeGeometry / CatmullRomCurve3）
- [x] InstancedMesh 吊索
- [x] 桥面、护栏、路灯、底部桁架

## Stage 3 — 环境氛围
- [x] 动态起伏反光水面
- [x] 低空漂移薄雾
- [x] 马林岬角低多边形山脉

## Stage 4 — 动态元素
- [x] 双向车流（白前灯 / 红尾灯）
- [x] 货轮或帆船
- [x] 剪影海鸥

## Stage 5 — 光影、HUD、航拍
- [x] 金色日落 / 晨雾白昼 / 璀璨夜景
- [x] 海雾浓度与车流密度
- [x] 电影自动航拍巡游

## Stage 6 — 验收
- [x] 全量测试
- [x] 浏览器交互验证
