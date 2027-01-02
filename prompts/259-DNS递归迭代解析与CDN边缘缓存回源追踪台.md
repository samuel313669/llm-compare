请在一个完全自包含的单文件 HTML 中，全程零外部依赖、零 CDN、零外部图片/字体/音频，用纯 HTML5 Canvas 2D 与严谨协议状态机，打造 **「全球 DNS 递归解析与 CDN 边缘缓存回源追踪台（DNS & CDN Trace Lab）」**。严禁 TODO、占位符、假直线闪光敷衍解析或空壳按钮。打开即呈全球互联网拓扑星图：浏览器、OS/Hosts、ISP 递归解析器、根 `.`、顶级域 `.com/.cn/.io`、权威 NS、多区域 **CDN Anycast 边缘 PoP（北京/东京/法兰克福/弗吉尼亚）** 与源站集群列阵其中——发起请求即见光速数据包逐跳穿梭、缓存表实时倒计时 **`TTL`**，并完整还原 **CNAME 链、DNSSEC 验签防劫持与缓存击穿现场！**

一、全链路 DNS 递归 vs 迭代解析状态机（严禁跳步！）：
1. **8 步分层查询与独立缓存**：输入/选择域名（`shop.example.com / static.cdn-demo.cn / bank.secure.org / evil-spoof.test`），清晰走完：浏览器缓存 → OS 缓存 → ISP **递归解析器** → 根 `.`（Glue Record 转介）→ TLD → 权威 DNS（含 **`CNAME` 别名二轮追踪**！）→ 边缘节点就近连接（标示 TCP/TLS）→ 回传并启动各层 **`TTL` 秒级倒计时**！
2. **可编辑 Zone 记录与负缓存**：点击任意节点打开 **Zone/Cache 面板**（改 TTL、改 A/CNAME、**Flush 清空缓存**，查不存在域名演示 **`NXDOMAIN` 负缓存**！）。
3. **DNSSEC 信任链与投毒攻防**：开关 **「DNSSEC 加密验签」** 与 **「模拟 MITM 缓存投毒」**！逐跳绘出 **`DS/DNSKEY/RRSIG`** 指纹链——伪造记录时未开 DNSSEC 遭劫持红屏警示，开启后递归器验签失败立刻熔断返回 **`SERVFAIL`**！

二、CDN Anycast 调度、边缘缓存与回源击穿：
1. **拖动城市触发 Anycast 路由**：移动客户端位置（上海/伦敦/圣保罗/悉尼）按 RTT 自动连向最近健康 PoP，一键炸毁某 PoP 观测流量秒级飘移容灾。
2. **HTTP 边缘缓存状态**：可调 `max-age / no-cache / stale-while-revalidate`，真实标记 **`HIT (~18ms) / MISS (~220ms) / REVALIDATED 304 / BYPASS`**。
3. **王牌灾难——「500 并发缓存击穿（Thundering Herd）」**：热点 TTL 归零瞬间数十红光砸爆源站 **`CPU 100%` 熔断**；开启 **「Request Coalescing / SingleFlight + SWR」** 后仅放行 **1 道金色探测请求** 回源更新，其余并发稳稳排队共享！

三、瀑布抓包窗与报文解剖：
- 右/底部配 **`dig +trace` 日志与 Waterfall 延迟图**（命中率 %、回源 QPS、TTFB）；支持 **`0.2×` 慢放与单步「下一跳」**，点击飞行包气泡查看报文头（`TXID/QR/RD/RA/Type/TTL/RRSIG`）。
- Web Audio API 合成脉冲微响、`HIT` 叮声、回源提示音与击穿/投毒警报（默认静音按钮控制）。
