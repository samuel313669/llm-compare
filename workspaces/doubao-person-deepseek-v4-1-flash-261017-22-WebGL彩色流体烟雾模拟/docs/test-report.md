# LUMEN · 霓彩流体 — 测试报告

交付物：项目根目录 `index.html`（单文件、100.2 KB / 2542 行、`VERSION = 1.0.0`，无任何外部库/外链/网络请求）
验收基线：`docs/plan.md`（未修改）

---

## 1. 测试环境

| 项目 | 值 |
| --- | --- |
| 操作系统 / Shell | Windows 11 · PowerShell 7.6 |
| 运行时 | Node.js v22 · Playwright 驱动 headless Chromium |
| 真实 GPU 路径 | NVIDIA GeForce RTX 4080 · ANGLE (Direct3D 11) → WebGL2 + `RGBA16F` |
| 软件渲染路径 | ANGLE SwiftShader (Vulkan 1.3, Subzero) → WebGL2 + `RGBA16F`（无 GPU 兜底） |
| 测试入口 | `node tests/phase1.test.js` … `node tests/phase4.test.js` |

## 2. 分阶段测试结果（最终全量回归 33/33 全部通过）

| 阶段 | 测试文件 | 用例数 | 结果 | 覆盖要点 |
| --- | --- | --- | --- | --- |
| Phase 1 | `tests/phase1.test.js` | 10 | 10/10 ✓ | 单文件静态检查、WebGL2/RGBA16F 探测、rAF 主循环、清空、8 段步进顺序 + 20 次 Jacobi、染料注入、压力投影、涡流增强、耗散控制、渲染输出 |
| Phase 2 | `tests/phase2.test.js` | 6 | 6/6 ✓ | 开场 3–5 股霓虹流光自动爆发、悬停注入、拖拽推力尾迹、空格随机喷射、移动端触控（不滚动页面）、全程零控制台错误 |
| Phase 3 | `tests/phase3.test.js` | 8 | 8/8 ✓ | 面板 DOM/折叠（点击头部 + H 键）、4 个滑块实时写入与进度同步、四套配色预设（整幅换色）、暂停/继续（按钮 + P 键）、清空（按钮 + C 键）、保存 3840 长边壁纸 PNG、移动端面板与滑块触控、零控制台错误 |
| Phase 4 | `tests/phase4.test.js` | 9 | 9/9 ✓ | 视觉终检与四预设整幅换色、性能基准、WebGL1 半浮点回退、RGBA8 定点回退（WebGL1/WebGL2）、无 WebGL 错误卡片、SwiftShader 软件渲染、横竖屏 resize、上下文丢失恢复、静态核查 |

最近一次全量回归日志：`tests/final-regression.log`（`P1EXIT=0 / P2EXIT=0 / P3EXIT=0 / P4EXIT=0`）。

## 3. WebGL 能力矩阵与回退验证（Phase 4）

| 能力路径 | 触发条件 | 探测结果 | 验证结果 |
| --- | --- | --- | --- |
| WebGL2 + `RGBA16F` | 默认（RTX 4080） | `webgl2 / RGBA16F / fixedPoint=false` | 全部功能与视觉正常，16 个着色器程序（含 `retint`） |
| WebGL1 + `HALF_FLOAT_OES` | 屏蔽 `webgl2` 上下文 | `webgl / HALF_FLOAT_OES / fixedPoint=false` | 投影、预设重着色、指针交互全部可用；压力投影散度 4.627 → 0.286（ratio 0.062） |
| `RGBA8` 定点编码（WebGL1） | WebGL1 且无半浮点扩展 | `webgl / RGBA8 / fixedPoint=true` | 不黑屏不崩溃；染料、显示、实时爆发、投影均正常（散度 4.646 → 2.659，rmsSpeed 0.121 → 0.088） |
| `RGBA8` 定点编码（WebGL2） | WebGL2 但无浮点颜色缓冲扩展 | `webgl2 / RGBA8 / fixedPoint=true` | 画面正常可见、零控制台错误 |
| SwiftShader 软件渲染 | `--use-gl=angle --use-angle=swiftshader`，`?sim=64&dye=256&iter=12` | `webgl2 / RGBA16F`（sim 102×64，dye 410×256，iter 12） | 可启动、可步进、画面可见；投影散度 4.541 → 0.373（ratio 0.082） |
| 完全无 WebGL | 屏蔽全部 WebGL 上下文 | `__fluid.error = 'webgl-unavailable'` | 展示中文错误卡片「当前浏览器无法启用 WebGL」，无未捕获异常 |

### RGBA8 定点回退说明
- 压力编码半幅由 1.0 调整为 0.0625 后，8bit 压力精度与压力幅值匹配，投影不再发散（此前 4.646 → 7.851，现 4.646 → 2.659）。
- 8bit 速度量化步长（16/255 ≈ 0.0627）在 230×144 网格上带来约 7 rms 的散度测量底噪，因此 RGBA8 路径以「散度下降 + 发散动能去除 + 结果有限 + 画面可见」作为验收判据；渲染呈轻微块状属 8bit 场预期表现，半浮点路径无此现象。

## 4. 关键指标（RTX 4080 · 1440×900 默认画质）

| 指标 | 数值 | 来源 |
| --- | --- | --- |
| 网格分辨率 | 模拟 230×144（20 次 Jacobi）· 染料 1638×1024 | Phase 4 视觉终检 |
| 压力投影收敛 | 散度 rms 5.74 → 0.471（ratio 0.082，Phase 1 探针）；4.627 → 0.286（ratio 0.062，Phase 4 探针） | Phase 1 / Phase 4 |
| 涡流增强 | curl RMS：关闭 0.0094 → 开启 0.0221（×2.35） | Phase 1 |
| 染料耗散 | 1 秒保留率：dissipation 0 时 1.000；dissipation 3 时 0.039 | Phase 1 |
| 单帧耗时（模拟 + 渲染 + `readPixels` 同步） | 0.16 ms（≈ 6 150 fps GPU 容量） | Phase 4 性能基准 |
| rAF 帧率 / 模拟帧率 | 59.4 Hz / 59.4 fps | Phase 4 性能基准 |
| 开场爆发 | 5 股流光交织；约 1.5 s 内共 428 次 splat；2.5 s 内非背景占比 0.152→0.24，6 色相 | Phase 2 / Phase 4 |
| 视觉终检（hero 交互帧） | 非背景 0.265、6 色相、平均饱和度 0.63 | Phase 4 |
| 预设整幅换色（hero 帧接续切换） | 熔岩 warm/cool 3587/0 · 深海 0/3885 · 水墨 亮度 0.839、饱和度 0.12 · 极光 0/2055 | Phase 4 |
| 高清壁纸导出 | `LUMEN-aurora-3840x2400.png`，PNG 3840×2400，8,171,553 字节 | Phase 3 |
| 竖屏旋转（900×1440） | sim 144×230 · dye 1024×1638 · aspect 0.625 · 面板完整位于视口内 | Phase 4 |
| 上下文丢失恢复 | 丢失期间帧计数冻结并提示；恢复后重建求解器，caps 不变，帧数 24 → 56，8 段步进顺序完整，指针交互可用 | Phase 4 |

## 5. 操作方式

| 操作 | 效果 |
| --- | --- |
| 鼠标移动（悬停） | 沿滑动轨迹注入渐变染料与推力 |
| 鼠标按住拖拽 | 更强推力，形成流动尾迹 |
| 触控滑动（移动端） | 实时注入染料与推力，页面不滚动 |
| `空格` | 屏幕随机位置触发彩色喷射 |
| `H` / 点击面板头部 | 折叠 / 展开悬浮控制面板 |
| `P` / 「暂停」按钮 | 暂停 / 继续（暂停时画面冻结、忽略输入） |
| `C` / 「清空」按钮 | 清空画布回到背景基线 |
| `S` / 「保存壁纸」按钮 | 导出长边 3840 px 的高清 PNG（不含 UI） |

控制面板：流体消散（0–3）、速度衰减（0–3）、涡流卷曲（0–40）、笔刷半径（4–100）；配色预设：霓虹极光 / 炽热熔岩 / 幽蓝深海 / 水墨丹青（水墨丹青同时切换浅色纸质 UI 主题）。

URL 参数（可选）：`?sim=24..512&dye=48..2048&iter=4..30&dpr=0.5..3`，用于低性能设备降档或强制高画质。

## 6. 兼容性与已知限制

- 纯原生 WebGL 1.0 / 2.0 + 自写 GLSL ES 1.00，零外部依赖；单文件可离线双击打开。
- 默认桌面配置：模拟基准 144 格、染料基准 1024 格、20 次 Jacobi；移动端自动降为 96 / 512 / 16 并默认折叠面板。
- 浮点纹理回退顺序：WebGL2 `RGBA16F` → WebGL1 `HALF_FLOAT_OES` → `RGBA8` 定点编码（R 通道速度 x、G 通道速度 y、B 通道压力/标量、A 通道辅助），任何路径都不会黑屏崩溃。
- 无 GPU 环境自动落到浏览器软件渲染（SwiftShader），建议通过 `?sim=64&dye=256&iter=12` 获得流畅帧率。
- 预设切换对已有染料做整幅重着色（`retint` 着色器）：连续多次切换后色相分布会收窄，旧流体颜色趋于单一色系（新注入的染料始终使用当前调色板的全色系渐变），可在数秒内随耗散自然淡出。
- RGBA8 回退路径精度受 8bit 量化限制，细节略呈块状；GPU 上下文丢失/恢复由浏览器同步处理，恢复后流体重新开始。

## 7. 截图清单（`tests/shots/`）

| 文件 | 内容 |
| --- | --- |
| `phase1.png` | 核心管线三团霓虹流体光斑 |
| `phase2-opening / mouse / drag / space / touch.png` | 开场爆发、悬停轨迹、拖拽尾迹、空格喷射、移动端触控 |
| `phase3-panel / panel-collapsed / paused / cleared / after-shot.png` | 控制面板交互与状态 |
| `phase3-preset-aurora / lava / ocean / ink.png` | 四套预设整幅画面 |
| `phase3-mobile-collapsed / mobile-panel.png` | 移动端折叠与展开面板 |
| `phase4-opening-early / opening-late.png` | 开场爆发中段与结束后 |
| `phase4-hero.png`、`phase4-hero-lava / ocean / ink / aurora.png` | 视觉终检主视觉与四预设整幅换色 |
| `phase4-webgl1-lava.png` | WebGL1 半浮点回退 + 熔岩预设 |
| `phase4-rgba8.png`、`phase4-rgba8-live.png` | RGBA8 定点回退图案与实时爆发 |
| `phase4-swiftshader.png` | SwiftShader 软件渲染 |
| `phase4-portrait.png` | 900×1440 竖屏旋转 |
| `phase4-context-restored.png` | 上下文丢失恢复后自动重新开场 |
| `phase4-fatal.png` | 无 WebGL 错误卡片 |
| `phase3-wallpaper-preview.png` | 4K 导出壁纸缩略预览（原图在 `tests/downloads/LUMEN-aurora-3840x2400.png`） |