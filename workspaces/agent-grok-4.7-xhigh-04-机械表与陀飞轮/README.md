# 镂空陀飞轮机械腕表

按 `docs/plan.md` 实现的实时交互模拟器。交付物是根目录单文件 **`index.html`**：样式、脚本、渐开线齿轮、陀飞轮机芯全部内联，不依赖外部图片或第三方库。用浏览器直接打开即可。

![经典蓝金](docs/screenshots/desktop-classic.png)

| 暗夜黑钢 | 复古象牙白 | 夜光模式 |
| --- | --- | --- |
| ![暗夜黑钢](docs/screenshots/watch-obsidian.png) | ![复古象牙白](docs/screenshots/watch-ivory.png) | ![夜光](docs/screenshots/watch-lume.png) |

## 使用

- 直接打开根目录 `index.html`。
- 改源码后执行 `npm run build` 重新打包。
- 主题：经典蓝金 / 暗夜黑钢 / 复古象牙白。
- 走时：实时模式，或加速演示 60x。
- 夜光模式：时标与指针发出绿色夜光，表盘压暗。
- 点击表冠可为发条上链。快捷键：`1/2/3` 切换主题，`D` 切换演示，`L` 夜光，`W` 上链。

## 目录

```text
.
├─ index.html
├─ build.mjs
├─ package.json
├─ src/
│  ├─ core/          # 极坐标、走时、齿轮、陀飞轮
│  ├─ render/        # SVG 表盘
│  ├─ ui/            # 主题与交互
│  └─ styles.css
├─ tests/
└─ docs/
   ├─ plan.md
   ├─ phase-log.md
   └─ screenshots/
```

## 测试

```powershell
npm run build
npm test
npm run test:e2e
npm run check
```

## 实现要点

- 表盘角 0° 对准 12 点，经 `watchDeg - 90` 换到 SVG 坐标；60 分钟刻度按 6°、12 时标按 30° 排布。
- 时针、分针按毫秒连续推进；秒针按 8Hz（每秒 8 步，每步 0.75°）。
- 日期窗显示本地当日日期；动力储存按 72 小时消耗，表冠可上链。
- 4 枚同模数渐开线齿轮按节圆半径之和布置中心距，相邻轮转向相反，角速度与齿数成反比。
- 6 点陀飞轮框架 60 秒一周；摆轮 4Hz 往复；擒纵轮每拍步进 12°。演示模式保持擒纵可视频率，避免频闪。
