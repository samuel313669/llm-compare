请在一个完全自包含的单文件 HTML 中（纯 HTML + CSS + 原生 JavaScript + Web Audio API，严禁外链任何音频采样文件或第三方库），打造一台令人爱不释手的 **“复古硬件风 TR-808 鼓机与模拟合成器工作站”**。

音频工程与交互功能要求：
1. 100% 纯代码合成的专业音色（Web Audio API）：
   - **底鼓（Kick）**：正弦波振荡器 + 毫秒级指数音高骤降（150Hz → 45Hz）与厚实低频包络；
   - **军鼓（Snare）**：高通滤波白噪声瞬态 + 短促三角波鼓腔基频混合；
   - **闭镲 / 开镲（Closed / Open Hi-Hat）**：金属感高通滤波噪声，支持不同衰减时长（且闭镲可自然截断/Choke 开镲）；
   - **拍手（Clap）**：多段毫秒级错峰微延迟的带通噪声脉冲，模拟真实复古 808 拍手质感；
   - **贝斯 / 合成器旋律（Acid Bass / Lead）**：支持切换波形（Sawtooth / Square / Triangle）、实时调节低通滤波器截止频率（Cutoff）、共振（Resonance）以及 ADSR 包络。
2. 精准 16 步进音序器（16-Step Sequencer）：
   - 至少 6 条鼓组与贝斯轨道 × 16 步进按钮矩阵（每 4 拍按经典红/橙/黄/白 808 色块分组，点亮发光，当前播放头平滑扫过高亮）；
   - 使用基于 `audioCtx.currentTime` 的前瞻调度器（Lookahead Scheduler），确保节拍绝对精准稳健不漂移；
   - 支持实时调节 **BPM（60–180）**、摇摆感（Swing）、单轨静音/音量以及一键清空或随机生成节奏；
   - 内置 4 套开箱即炸的经典节奏预设（如 `Classic Hip-Hop`、`Deep House`、`Detroit Techno`、`Synthwave`），打开点击 Play 就能立刻听到带感律动！
3. 可弹奏迷你合成器键盘 + 实时示波器：
   - 底部附带 1–2 个八度的可点击/电脑键盘弹奏黑白琴键（`A W S E D F T G Y H U J K` 映射，支持多音复音演奏）；
   - 面板顶部嵌入一块深绿/琥珀色复古 OLED 显示屏，通过 `AnalyserNode` 在 Canvas 上实时绘制丝滑的音频波形示波器与频谱柱。
4. 极致拟物工业设计审美：
   - 参照 Roland TR-808 / Teenage Engineering 硬件质感：深炭灰金属拉丝机身、微立体按键反馈、LED 状态灯、顺手的可拖拽旋转旋钮或精致滑块，确保首次点击交互时自动安全解锁浏览器 `AudioContext`。

---

## 实施计划（分阶段）

> 每阶段完成后运行 `npm test`，通过后再勾选并进入下一阶段。

### 阶段 1：脚手架与音频内核
- [x] 单文件 `index.html`、Playwright 测试与 `package.json`
- [x] `AudioContext` 首次交互解锁与安全恢复
- [x] 主混音台（master gain + Analyser 挂接）

### 阶段 2：鼓组音色引擎
- [x] Kick / Snare / Closed & Open Hi-Hat（含 Choke）/ Clap
- [x] 单元测试：各鼓声部 API 可无错触发

### 阶段 3：Acid Bass / Lead 合成器
- [x] 波形切换、LPF Cutoff/Resonance、ADSR 包络
- [x] 音序器轨道与手动触发共用音色

### 阶段 4：前瞻调度器与 16 步音序器 UI
- [x] Lookahead Scheduler（`audioCtx.currentTime`）
- [x] 6 轨 × 16 步、四色步进分组、播放头高亮

### 阶段 5：传输与预设
- [x] BPM 60–180、Swing、轨静音/音量、清空/随机
- [x] 四套节奏预设，Play 即播

### 阶段 6：键盘复音与示波器 OLED
- [x] 电脑/鼠标键盘映射与多音复音
- [x] Canvas 波形 + 频谱柱

### 阶段 7：拟物 UI 打磨
- [x] 金属拉丝机身、旋钮/滑块、LED、按键动效