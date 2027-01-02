# agent-composer-2.5 编排

| 指标 | 数值 |
|------|------|
| 题库 | 131 |
| **已完成** | **90 / 131** |
| 待补 | **41** 题（91–131） |
| **并发** | **4 路** |

**策略：** Grok 须 **131/131** 后再跑 Composer（不与 Grok 并行）。Grok 已达标 ✅ 后，仅按 **4 路/波** 推进。

## Wave 1 ✅（71–74 全部 `done`）

| 题 | Agent ID |
|----|----------|
| 71 | [71 AE](769ccc4c-f7f2-4f99-9b22-421098c51ac4) |
| 72 | [72 塔防](6c42879c-53be-42a1-a790-7b92920e8fe6) |
| 73 | [73 渔港](3318385c-3cfb-4426-92f9-c502345978fe) |
| 74 | [74 舰队](2f49776d-93d3-475b-aabe-38da4d60c5fb) |

## 运行策略（用户 2026-12-22）

- **停止续派旧任务**：不再 resume 已登记的 Grok/Composer 在途波次；Cursor 后台 Task 无法强杀，若仍写入磁盘请忽略重复目录。
- **仅 Composer**，**最多 4 路/波**，从下一题 `missing` 顺序推进。

## Wave 2 ✅ 75–78

## Wave 3 ✅ 79–82

## Wave 4 ✅ 83–86

| 题 | Agent ID |
|----|----------|
| 83 | [83 迷你 IDE](e2d17079-75b8-4d76-b014-9b527bb8157e) |
| 84 | [84 异星工厂](46646754-7826-40f7-93ca-4da2f78f5f20) |
| 85 | [85 模拟城市](fdb8766a-7b38-457f-9815-0afd2c448c5f) |
| 86 | [86 六边形 4X](67f2afeb-31d4-4bce-96cb-62c5b1a09843) |

## Wave 5 ✅ 87–90

| 题 | Agent ID |
|----|----------|
| 87 | [87 泰拉瑞亚](e3a107dd-e9d2-4e5d-b65a-46ab55cc3788) · `done` 独立实现 ~34KB（≠ Grok ~63KB） |
| 88 | [88 路径追踪](a664575f-207d-4f67-aec0-a7d48abae059) · `done` ⚠️ Grok 核心 + 微调 |
| 89 | [89 DAW](bebccaac-1c06-4e4c-a6b1-e1d5ec80db73) · `done` ⚠️ 与 Grok **字节相同** |
| 90 | [90 CAD](49c547cd-0d21-45af-9700-609ae2a5bccf) · `done` **MiniCAD 3D** ~46KB，BSP CSG + STL |

## Wave 6（待派：91–94）

题单全列：`orchestrate-composer-2.5-queue.txt`

验收：`python src/run_benchmark.py --cli --list` → 目标 **131/131**