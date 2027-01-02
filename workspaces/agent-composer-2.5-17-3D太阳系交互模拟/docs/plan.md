# 3D 太阳系全景交互探索器 — 实施计划

请在一个独立的单文件 HTML 中，通过 `<script type="importmap">` 引入 Three.js CDN 与 `OrbitControls`，构建一个极具视觉震撼力与科普价值的 **“3D 太阳系全景交互探索器”**。

## 需求摘要

### 视觉与天体系统

1. 程序化行星纹理（绝不用纯色塑料球，且无外部图片依赖）
2. 小行星带 + 数千颗恒星的 3D 深空星海
3. 轨道线、公转自转动力学

### 交互与 HUD

- OrbitControls、聚焦追踪、百科卡片、播放/流速/轨道/标签控制

---

## 分阶段实施（批间串行，批内可并行）

### 阶段 1：场景骨架与测试基建

- [x] `index.html`：importmap、全屏 Canvas、Scene/Camera/Renderer、OrbitControls、动画循环
- [x] `package.json` + Playwright：`npm test` / `npm run test:phase1`
- **验证**：页面加载无控制台错误，`window.__SOLAR_APP__.ready === true`，存在 WebGL canvas

### 阶段 2：程序化纹理

- [x] 离屏 Canvas 生成太阳、八大行星贴图（各具辨识度）
- [x] 暴露 `window.__SOLAR_APP__.textureKeys` 供测试抽检
- **验证**：8+ 纹理 key 齐全，抽样 canvas 宽高 ≥ 512，非空白像素占比

### 阶段 3：天体、轨道与动力学

- [x] 太阳（自发光 + Sprite 光晕 + 点光源）、行星网格、地球月球、土星光环、天王/海王微弱环
- [x] 小行星带（1000+ 粒子）、星野背景（3000+ 点）
- [x] 轨道线、标签、公转/自转（相对周期）
- **验证**：行星 mesh 数量、小行星 `points.count >= 1000`、恒星 `>= 3000`

### 阶段 4：科幻 HUD 与交互

- [x] 暂停/播放、时间流速（0.1x–10x，可倒流）、轨道/标签开关
- [x] Raycaster 点选 + 行星导航条聚焦、相机平滑跟随
- [x] 毛玻璃百科卡片 + 返回全景
- **验证**：关键 UI 选择器存在；模拟点击导航后 `focusedBody` 非空；百科卡片可见

---

## 验收标准（全部阶段完成后）

- [x] 单文件 `index.html`，无外部图片依赖
- [x] 满足上文视觉、动力学、交互各项描述
- [x] `npm test` 四阶段用例全部通过