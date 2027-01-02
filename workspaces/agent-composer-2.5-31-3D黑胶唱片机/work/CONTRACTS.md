# 独立模块接口契约（由 MainAgent 集成进单文件 HTML）

模块文件放在项目根目录的 `work/` 下，使用普通 `<script>`（IIFE），不依赖 Three.js，不访问外部网络，不修改其他文件。

## 1. `work/textures.js` —— 程序化贴图库

挂载 `window.VinylTextures`，所有函数返回 `HTMLCanvasElement`（除非另注），内部必须用确定性伪随机（固定种子），可重复生成一致结果。

```js
window.VinylTextures = {
  // 1024x1024（或 2048x1024）胡桃木纹：温润深棕底色 + 流动木纹 + 少量木节 + 细颗粒；用于底座 map / bumpMap
  createWoodTexture(opts = { size: 1024, tone: 'walnut' }),

  // 拉丝铝：mode='linear' 为横向拉丝（用于转盘侧壁/铭牌底）；mode='radial' 为同心拉丝（转盘顶面）
  createBrushedMetalTexture({ size = 1024, mode = 'linear' } = {}),

  // 转盘顶面 1024：同心拉丝 + 外圈两圈测速频闪点（约 180 点与 216 点，交替暖白/黄铜色，留出黑胶覆盖的中央区域）
  createPlatterTopTexture({ size = 1024 } = {}),

  // 黑胶细密同心圆纹路法线贴图 1024（RGB 法线，切空间，中央到边缘高频细环 + 少量不规则磨损）
  createGrooveNormalMap({ size = 1024 } = {}),

  // 黑胶粗糙度贴图 1024（灰度：环纹有细微粗糙度变化，带极少灰尘点）
  createGrooveRoughnessMap({ size = 1024 } = {}),

  // 复古纸质中央贴纸 1024，variant ∈ 'classic' | 'amber' | 'cream'
  // classic=奶油纸+海军蓝/焦糖橙太阳纹；amber=墨绿+黄铜金 Art Deco 扇形；cream=酒红+奶油色中世纪几何花纹
  // 均包含"AURELIA"、"SIDE A"、"33⅓ RPM" 或 "STEREO" 等复古排版
  createAlbumLabel(variant, { size = 1024 } = {}),

  // 机身正面黄铜铭牌 1024x180："AURELIA" + "ATELIER 33 · HIGH FIDELITY" 雕刻质感
  createBrandPlate({ width = 1024, height = 180 } = {}),

  // 透明底控制标签（用于贴在机身上的小铭文），白色/暖金色文字；返回透明 Canvas
  createControlLabel(text, { width = 512, height = 128, color = '#e8c997', align = 'center' } = {}),

  // 场景背景 1600x900：深咖啡到暖琥珀径向柔光渐变，带轻微暗角/颗粒
  createBackgroundTexture({ width = 1600, height = 900 } = {}),

  // 靠墙陈列的复古唱片封套 768x768，variant ∈ 0|1|2，三张风格统一的抽象爵士封面
  createSleeveArt(variant = 0),

  // 软径向光斑（尘埃粒子/LED 光晕）128
  createGlowTexture({ size = 128 } = {}),

  // 唱盘皮垫 1024：深色毛毡纹理 + 边缘缝线
  createMatTexture({ size = 1024 } = {})
};
```

画布涉及文字的，字体栈使用 `"Noto Serif SC", "Songti SC", Georgia, "Times New Roman", serif` 或 `"Space Mono", "Courier New", monospace` 均可，不加载外部字体。

## 2. `work/audio-engine.js` —— 原生 Web Audio 音频引擎

挂载 `window.VinylAudioEngine`（class）与 `window.VinylAudioEngine.TRACKS`（元数据数组）。

```js
class VinylAudioEngine {
  constructor({ onEnded, onError } = {}) {}
  // 依赖：浏览器 AudioContext；懒创建。ensure() 必须可重复调用（用户手势中调用）。
  async ensure() // -> Promise<boolean>

  // 播放控制：当前源为 procedural 或 local。播放中再次 play 应幂等。
  async play()
  pause()

  // 切换内置曲目（0 或 1），重置到 0；若正在播放则切换后继续播放
  async selectTrack(index)

  // 导入本地文件（.mp3/.wav），校验类型，用隐藏 <audio> + MediaElementSource 接入链路；成功后重置进度、source 为 local，不自动播放
  async loadLocalFile(file) // -> { name, duration }

  // 33⅓ / 45 RPM 真实倍速与升调：rate 为 1（33⅓）或 1.35（45）
  setRate(rate)

  // 音量 0..1（主增益平滑变化）
  setVolume(value)

  // 独立黑胶底噪：开关与调量（0..1）
  setNoiseEnabled(enabled)
  setNoiseVolume(value)

  // 进度（秒）、时长（秒）、0..1
  getPosition()
  getDuration()
  getProgress()
  getSourceInfo() // { kind:'procedural'|'local', trackIndex, title, subtitle, filename, duration }

  // 跳转（0..1）：若正在播放则从新位置继续
  async seekFraction(fraction)

  // 调试/测试指标；未创建 AudioContext 时也应可调用
  getMetrics() // { contextState, playing, rms, peak, activeVoices, noiseLevel, position, duration, progress, rate, kind, title }
}
```

### 音频要求
- **两首内置曲目**均为实时合成，不使用 `<audio>` 或外部链接：
  - 曲 0《雨夜咖啡 · Rainy Café》：约 74 BPM，Dm9–G13–Cmaj9–Am9–Dm9–G13–B♭maj9–A9sus 的 16 小节循环，温暖 Rhodes 电钢、低音贝斯、刷子/轻底鼓、延迟与混响，F 大调五声旋律。
  - 曲 1《黄昏唱片行 · Golden Hour》：约 82 BPM，Fmaj9–Em7–Dm9–Cmaj9–B♭maj9–Am7–Gm9–C13 的 16 小节，更轻快摇摆的 brushes/bossa 感觉，旋律与曲 0 明显不同。
  - 两首时长都由小节与 BPM 计算（约 45–55 秒），不能是静音或单音蜂鸣；要有和弦进行 + 低音 + 打击 + 主旋律。
- 信号链：合成/本地源 → 温和低通/饱和/压缩 → 主音量 → analyser → destination；底噪走独立增益到主音量之后，可独立开关/调量（播放时叠加，暂停时平滑淡出）。底噪需有连续“沙沙”底噪 + 随机“噼啪”爆点。
- `setRate(1.35)`：本地音频 `playbackRate=rate` 且关闭音高保持（`preservesPitch=false`）；实时合成曲目的节拍间隔按 rate 缩短、音高乘 rate，并重新调度当前小节未来音符，保证立即生效。
- `play()` 在曲末后再次调用应自动从 0 开始；曲目自然结束时设置 `playing=false` 并调用 `onEnded()`（只调用一次）。暂停时记住精确位置，恢复后继续。
- 需处理浏览器音频自动播放限制：所有启动都在用户手势触发的 `play()` 内调用 `ctx.resume()`。
- 所有节点/定时器要正确清理，不能因反复暂停恢复导致叠加爆音。暴露可测试的指标（analyser RMS/peak、activeVoices 等）。
- 允许额外内部方法；保持无外部依赖、无网络、无 DOM 结构假设（只自行创建隐藏 audio 元素）。