请在一个完全自包含的单文件 HTML 中，全程零外部依赖、零 CDN、零外部库、零外部图片或音频，打造一座精准剖析现代大模型推理系统性能核心的 **「LLM 推理引擎 KV Cache 与 PagedAttention 调度台（vLLM PagedAttention Sim）」**。严禁出现 TODO、占位符、静态示意图或空壳按钮！打开页面即呈献专业 SRE/推理引擎监控室美学工作台，同屏上下或左右对照 **「传统连续预分配（Static Contiguous） vs vLLM 分页块表（PagedAttention）」** 的实时 GPU 显存池调度，让你亲眼看见显存碎片如何腰斩吞吐、分页与前缀共享又如何让并发数暴涨！

一、精确的模型显存计算器与 Prefill / Decode 双阶段建模：
1. **真实 Transformer KV 显存公式演算**：内置 **Llama-3-8B / Llama-3-70B / Qwen2.5-32B / DeepSeek-R1-Distill-14B** 预设参数（亦可手动滑块调节层数 $L$、KV 头数 $H_{kv}$、头维度 $D$、精度 `FP16 / FP8 / INT4`、GQA 分组比率与总显存 `24GB / 48GB / 80GB`）。严格按 $2 \times L \times H_{kv} \times D \times \text{bytes} \times \text{seq\_len}$ 实时计算单 Token KV 体积、权重常驻显存与可用 KV 池物理块总数。
2. **Prefill 计算瓶颈 vs Decode 显存带宽瓶颈双仪表**：实时绘制模拟 GPU 的 **Compute Util（算力利用率）与 HBM Bandwidth Util（显存带宽利用率）双波表**，并清晰展示 **TTFT（首字延迟）与 TPOT（每字吐字间隔）** 在批大小增长时从“Memory-Bound”向“Compute-Bound”转移的 Roofline 拐点曲线。

二、真实可调度的块表映射引擎与并发压力实验：
1. **双引擎同流量公平对决动画**：按可调请求到达率（req/s）、随机 Prompt/输出长度分布（含长短混合与突发流量）持续派发请求：
   - **传统引擎**：必须按 `max_model_len` 一次性连续预留整块显存，用彩色块直观暴露 **内部碎片（未用完的尾段）、外部碎片（无法拼合的夹缝）与预留浪费（Reserved Unused）**，请求很快因 OOM 被迫排队；
   - **PagedAttention 引擎**：将逻辑连续的 KV 序列切分为固定大小物理块（Block Size 可调 `4 / 8 / 16 / 32` tokens），维护真实可检视的 **「逻辑块 → 物理块页表（Block Table）」**，鼠标点击任意活跃请求即高亮其分散在显存池各处的真实物理块与引用计数（Ref Count）！
2. **高级特性一键开关对比**：
   - **Prefix Caching（前缀共享）**：开启后，拥有相同长系统提示词（System Prompt）的多请求共享同一批只读物理块（引用计数 >1 呈现金色锁定徽章），瞬间释放大段显存；
   - **Continuous Batching（连续批处理）vs Static Batching**：直观演示短请求提前完成立即释放槽位接入新请求，避免等最长尾请求空转气泡；
   - **高负载抢占机制（Preemption / Swap-out）**：当显存池打满时真实触发低优先级请求逐出至 CPU 内存等待区并标注延迟惩罚。
3. **实时吞吐量化对比面板**：动态记录并绘制 **有效显存利用率（%）、实时并发请求数、Tokens/s 吞吐曲线与 OOM 拒绝/抢占计数**，支持一键注入 **「长上下文海啸 / 多轮对话共享前缀 / 突发高并发」** 压测场景并附微弱调度脉冲音效（默认静音）。