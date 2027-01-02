请在一个独立的单文件 HTML 中，通过 ES Module CDN（使用 `<script type="importmap">` 固定引入 Three.js r160+ 及 `OrbitControls`），打造一个电影级画质的 **“3D 旧金山金门大桥海湾航拍场景”**。

## 实施阶段（测试闸门）

- [x] **阶段 1** — 场景基础与海湾环境（`python tests/verify_golden_gate.py --phase 1`）
- [x] **阶段 2** — 程序化金门大桥建模（`python tests/verify_golden_gate.py --phase 2`）
- [x] **阶段 3** — 动态元素、氛围切换与电影航拍巡游（`python tests/verify_golden_gate.py --phase 3`）
- [x] **阶段 4** — 整体验收与响应式布局（`python tests/verify_golden_gate.py --phase 4`）

交付物：`golden-gate-flyover.html`（单文件，无外部本地资源）。

三维建模与视觉氛围要求：
1. 标志性金门大桥程序化建模（全部用代码几何构造，无外部 3D 模型文件）：
   - 标志性的“国际橙（`#C0362C`）”金属漆材质；
   - 两座高耸且具 Art Deco 装饰艺术阶梯收分与横梁细节的主桥塔（带桥墩基座）；
   - 严格沿抛物线/悬链线数学方程平滑生成的左右两条巨型主缆（使用 `TubeGeometry` 或 `CatmullRomCurve3`）；
   - 等间距垂直连接主缆与桥面的密集钢丝吊索（推荐使用 `InstancedMesh` 优化性能）；
   - 宽阔的桥面行车道、两侧护栏、路灯杆以及底部钢结构桁架。
2. 鲜活的动态元素：
   - 桥面上双向行驶的简化车辆模型（带白色前大灯与红色尾灯，在黄昏/夜景模式下形成迷人的车流光带）；
   - 桥下海湾水面动态起伏反光，偶有货轮或帆船缓缓驶过，天空中有几只剪影海鸥盘旋；
   - 标志性的旧金山海湾低空漂移薄雾（Fog / 半透明云雾层）与远景马林岬角（Marin Headlands）低多边形连绵山脉。
3. 光影与镜头交互：
   - 支持自由拖拽缩放观察（OrbitControls），并提供一键切换的 **“电影自动航拍巡游模式（Cinematic Flyover）”**（镜头沿平滑曲线低空掠过桥塔与海面）；
   - 右上角提供简洁高级的半透明 HUD 控制条：实时切换 **“金色日落 / 晨雾白昼 / 璀璨夜景”** 三种光照氛围，以及调节海雾浓度与车流密度。
