请在一个独立的单文件 HTML 中（纯 HTML + CSS + SVG + 原生 JavaScript，零外部依赖），设计并制作一个达到顶刊科普博客（如 Distill.pub / 3Blue1Brown）水准的 **“Transformer 自注意力机制交互式实验室”**。

核心教学模块与交互要求：
1. 经典语义消歧例句切换（直观展示注意力为何重要）：
   - 内置至少 3 组极具启发性的预设句子（且支持用户输入自定义短句并自动分词）：
     * 例句 1A：`"The animal didn't cross the street because it was too tired."`（悬停 `it` 时强关注 `animal` 与 `tired`）；
     * 例句 1B：`"The animal didn't cross the street because it was too wide."`（悬停 `it` 时注意力明显切换至 `street` 与 `wide`！）；
     * 例句 2（中文例句）：`"小明 给 朋友 寄了 一封 信 ， 他 非常 开心 。"`。
2. 多头注意力连线视图（Multi-Head Attention Arcs）：
   - 上下对称或并排展示所有 Token 卡片，鼠标悬停/点击任意 Token 时，通过流畅的 SVG 贝塞尔曲线连接所有相关 Token，**线条粗细与透明度严格对应 Softmax 注意力权重值**，并在每个目标词旁标注实时百分比（例如 `58%`）；
   - 提供 **3–4 个独立注意力头（Head 1: 指代消歧、Head 2: 动宾语法、Head 3: 局部邻近词、Head 4: 全局语义）** 一键切换，支持“全部合并视图”并高亮展示不同 Head 的分工差异；
   - 支持一键开启/关闭 **因果掩码（Causal Mask，GPT 解码器模式）**——开启后自动遮蔽未来 Token 的注意力权重，让矩阵右上角清晰灰显为 `-∞ → 0%`。
3. Q / K / V 逐步计算沙盘与热力图矩阵：
   - 右侧/下方联动展示 $N \times N$ **注意力权重热力图（Attention Matrix Heatmap）**，悬停矩阵任意单元格 `(i, j)` 高亮对应的 Query 词与 Key 词；
   - 提供可交互的 **温度滑块（Temperature / 缩放因子 $\sqrt{d_k}$）**：实时拖动温度参数，亲眼观察 Softmax 分布如何从“尖锐聚焦单一词（低温）”平滑过渡为“雨露均沾（高温）”；
   - 底部附带简洁的分步流程图（Tokenization → Embedding → 生成 Q/K/V 向量 → 点积缩放 $QK^T/\sqrt{d_k}$ → Softmax 归一化 → 加权求和输出 $V$），点击每一步均可联动高亮对应区域的数值演示。
4. 视觉审美：
   - 干净清爽的现代科研交互界面（支持柔和暗色或精致学术浅色主题），数学符号排版规范清晰，手机与桌面均能优雅自适应。
