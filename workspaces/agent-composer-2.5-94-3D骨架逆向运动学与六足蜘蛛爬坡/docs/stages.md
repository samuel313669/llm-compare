# Kinematics Lab 分阶段实施与验收

主交付物为单文件 [`KinematicsLab.html`](../KinematicsLab.html)（Three.js importmap CDN + 原生 ES Module，无外部 3D 模型）。

| 阶段 | 对应 plan.md | 验收命令 |
|------|----------------|----------|
| 1 | 壳层：importmap、场景/光影/网格、三模式 Tab、工程面板折叠、FPS、OrbitControls | `python -B tests/test_phase1_shell.py` |
| 2 | 模式一：六足蜘蛛、程序化地形与高度查询、三角步态、3-DOF IK、WASD/自动巡航 | `python -B tests/test_phase2_hexapod.py` |
| 3 | 模式二：6 轴机械臂、FABRIK/CCD、限位、目标球拖拽/滑块、轨迹演示与拖尾 | `python -B tests/test_phase3_arm.py` |
| 4 | 模式三：Verlet 布娃娃、楼梯坠落/推力；IK 调试透视与参数滑块 | `python -B tests/test_phase4_ragdoll_debug.py` |

截图与 JSON 日志写入 `artifacts/screenshots/`、`artifacts/logs/`。

## 运行

浏览器打开 `KinematicsLab.html`，或本地静态服务。自动化测试需本机 Playwright Chromium。

## 测试 API

页面暴露 `window.KL`：`getShellStats()`、`getHexStats()`、`getArmStats()`、`getRagStats()`、`switchMode(name)`。