请在一个完全自包含的单文件 HTML 中，全程零外部依赖、零 CDN、零外部图片/字体/音频，用纯原生 Canvas/SVG 与严谨的 RFC NAT 映射表和网络包队列状态机，打造一款让音视频与网络工程师拍案叫绝的 **「WebRTC NAT 穿透 ICE/STUN/TURN 与弱网抖动仿真（WebRTC P2P Trace Lab）」**。严禁出现 TODO、占位符、拿两条乱飞虚线冒充打洞或空壳按钮。打开页面即进入清晰锋利的双端拓扑实验室：左端 `Peer A` 与右端 `Peer B` 隔着两台脾气各异的 NAT 路由器遥遥相望，公网中央矗立着 **信令服务器（Signaling）、STUN 反射服务器与 TURN 中继塔**；随着你按下探测按钮，各色 UDP 探测包真实改写端口映射表飞驰交错，而下半屏同步上演着一场惊险刺激的 **弱网抖动丢包自适应 Jitter Buffer 音视频救援大战**！

一、实验室 A：四大 RFC NAT 类型与真实 ICE 打洞状态机：
1. **独立切换两端 NAT 行为模型（共 16 种真实组合！）**：支持为 Peer A 与 Peer B 各自选择 **`Full Cone（完全锥型）`、`Address-Restricted Cone（地址受限锥型）`、`Port-Restricted Cone（端口受限锥型）`、`Symmetric（对称型）`**，并在路由器旁实时展开透明的 **「NAT 端口映射与过滤规则表」**（真实记录：`内网 IP:Port → 外网 Mapping IP:Port → 允许放行来源`！）。
2. **分步可视化的完整 ICE 协商链路**：点击启动（支持 `自动播放 / 逐步 Single-Step`）真实演绎：
   - **① SDP Offer / Answer 信令交换**（经由 Signaling 服务器握手）；
   - **② ICE Candidate 候选收集**：动态生成并列示 `host`（内网直连）、`srflx`（经 STUN 获知公网反射地址！）、`relay`（经 TURN 分配中继地址）；
   - **③ STUN Binding 探测与双向 UDP 打洞**：发出带源/目的 IP:Port 标签的数据包，严格按两端路由器映射表执行 **丢弃（亮红叉弹出原因：“源端口不在受限白名单”/“对称 NAT 重新分配了新端口！”）** 或 **放行打通！**
   - **④ 决策切换与中继代价**：当遇到 **`Symmetric × Symmetric`** 或 **`Symmetric × Port-Restricted`** 绝境时，亲眼见证打洞失败后 **ICE 自动无缝降级至 `TURN Relay`**，并同步对比直连 `P2P` 与 `TURN 中继` 的 **RTT 延迟跳升、每小时服务器流量成本与路径高亮色**！（附加“双向开启端口猜测 Port Prediction 彩蛋开关”演示对称型突破技巧与失败风险）。

二、实验室 B：弱网 RTP 音视频传输与自适应 Jitter Buffer 仿真：
1. **动态注入真实网络恶劣环境**：实时调节 **`基础 RTT 延迟`、`网络抖动 Jitter (0–180 ms)`、`随机丢包率 (0–30%)`、`乱序重排概率` 与 `突发连续丢包 (Burst Loss)`**，连续发射带 **RTP 序号 `Seq#` 与发送时间戳** 的实时音频/视频帧数据包流（彩色小方块真实经历快慢不一、交叉超车、红色炸裂丢失！）。
2. **同屏三策略硬核对照（直观感受毫秒级音画生命线！）**：
   - 可一键切换或上下并排对比 **`① 无缓冲直播`（乱序狂丢、卡顿爆音）**、**`② 固定大缓冲（200ms）`（流畅但延迟拖沓抢麦）**、**`③ 自适应 Jitter Buffer + NACK 重传 + FEC 前向纠错`（动态伸缩目标缓冲水位线并用异或冗余包无感救回单包丢失！）**；
   - 实时滚动绘制 **缓冲槽位水位动画、包到达延迟散点图（Arrival vs Playout 基准线）、连续流畅度 %、有效端到端延迟 (ms)、FEC 救包率以及估算 `MOS` 语音质量评分（1.0–4.5）**！

三、网络取证面板与数据包声景：
- 右侧/底部内置可按协议过滤（`SDP / STUN / ICE / TURN / RTP / NACK`）的 **Wireshark 风格精简抓包日志表**，点击任意报文查看字段详情（源目 IP:Port、Transaction ID、XOR-MAPPED-ADDRESS、Candidate Priority 等）；纯 Web Audio API 合成数据包发出的轻微脉冲滴答声、打洞拦截低沉咚声、P2P 直连成功清脆和弦与弱网模拟“音频卡顿断续提示”。
