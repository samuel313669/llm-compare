# 第 169 题：Kubernetes 集群调度与混沌工程自愈沙盒（K8sChaos Sim）实现计划

## 1. 总体约束与技术选型
- **单文件零外链（Zero-CDN）**：所有 HTML、CSS 与原生 JavaScript 内聚于工作区根目录 `index.html`，零 CDN、零外部字体/图片、零外部网络请求。
- **视觉美学与无障碍规范（遵循 Modern Web Guidance）**：
  - 石墨深蓝控制台底色（`color-scheme: dark`），配青绿健康（`#10b981`/`#22d3ee`）、琥珀告警（`#f59e0b`）、绯红异常（`#f43f5e`）与虚线待调度框；所有状态同时配备文本标签/图标，不单纯依赖颜色。
  - 原生语义地标（`<header>`、`<main>`、`<aside>`、`<footer>`）、`<dialog>` 模态表单、`accent-color` 统一表单控件、`:focus-visible` 高对比焦点框、仿真暂停/倍速控制与 `prefers-reduced-motion` 适配。
- **真实仿真内核驱动**：所有调度装箱、配额记账、探针状态机、HPA 扩缩容、零停机滚动更新、金丝雀灰度切流、混沌故障与流量脉冲粒子均由同一份确定性前端状态机实时驱动，严禁假动画或空壳控件。

## 2. 核心模块与状态机设计

### 2.1 控制平面与四节点调度引擎
- **Control Plane 组件心跳**：`kube-apiserver`、`kube-scheduler`、`kube-controller-manager`、`etcd`（含 Raft Revision 递增与活跃度脉冲）。
- **四台工作节点 (`node-1` ~ `node-4`)**：
  - 单节点规格：`4000m` (4.0 vCPU) / `8192Mi` (8.0 GiB)，总计 `16.0 vCPU` / `32.0 GiB`。
  - 支持单节点操作：`Cordon / Uncordon`（封锁新调度）、`Drain`（封锁并平滑驱逐非 DaemonSet 副本）、`Kill / Restore`（物理宕机标为 `NotReady`，超时触发 `Evicted`，恢复后参与 `Pending` 绑定与温和零停机再均衡）。
  - 双进度条实时渲染：配额请求占有率（`Requests / Capacity`）与实时使用率（`Live Usage / Capacity`）。
- **真实 `kube-scheduler` 过滤器与打分器**：
  - **Filter（过滤）**：节点须 `Ready` 且 `!cordoned`，且剩余可分配算力满足 `cpuRequest` 与 `memRequest`（DaemonSet 遵循每节点一副本亲和）。
  - **Score（打分）**：综合剩余资源比例（LeastRequested）+ 资源均衡度 + 同工作负载反亲和分散（Spread across nodes）。
  - **Pending 队列**：无节点满足约束时，副本真实滞留底部虚线待调度区，并计算输出具体失败原因（如 `0/4 nodes available: 3 Insufficient cpu, 1 node(s) Cordoned`）。

### 2.2 入口流量网关与高清粒子路由
- 使用随 DOM 自适应坐标的 `<canvas>` 粒子层连接 `Ingress Gateway -> Service Proxy -> Ready Pods`。
- **严格就绪隔离**：仅处于 `Running && ready === true` 的副本参与权重分流；`Pending`、`Creating`、`Terminating`、`OOMKilled`、`CrashLoopBackOff`、`Evicted` 或处于 `NotReady` 节点的副本绝不接收流量粒子。
- 支持 Canary 权重染色分流（Stable `v1` 青绿粒子 vs Canary `v2` 紫蓝粒子）及过载/无可用副本时的红色告警丢包反馈（直接拉低请求成功率并推高 P95 延迟）。

### 2.3 多工作负载、HPA、滚动更新与金丝雀发布
- **预设工作负载（5 套，涵盖 Deployment / StatefulSet / DaemonSet）**：
  - `gateway`（Deployment，4 副本，入口核心，HPA 默认启用）
  - `orders`（Deployment，4 副本，交易服务，HPA 默认启用）
  - `payment`（StatefulSet，3 副本，有序命名 `payment-0..2`，HPA 可启用）
  - `cache`（Deployment，4 副本，分布式缓存，HPA 默认启用）
  - `net-agent`（DaemonSet，每 Ready 节点 1 副本，展示 DaemonSet 调度及 Drain 豁免行为）
  - 支持通过「新建工作负载」弹窗（原生 `<dialog>`）创建自定义工作负载并交由真调度器调度。
- **HPA 自动扩缩容**：按 `ceil(currentReplicas * (avgCpuUsage / targetCpuRequest))`（含 ±10% 防抖死区及可调冷却窗口）自动扩容与平稳缩容。
- **零停机滚动更新（RollingUpdate）**：支持配置 `maxSurge` 与 `maxUnavailable`，严格执行「新建 v2 → 等待 Readiness Probe 就绪 → 切入流量 → 摘除并 Terminating 旧 v1」，实时统计滚动期间最小可用率与零中断证明。
- **金丝雀灰度发布（Canary）**：支持一键启动金丝雀版本，提供 `10% → 50% → 100%` 权重分流步进与滑块，实时对比 Stable (`v1`) 与 Canary (`v2`) 延迟及错误率（支持可选注入 Canary 异常退化），支持一键全量晋级或秒级回滚。

### 2.4 混沌工程一键实验与自愈闭环
1. **击杀二号节点（Kill Node #2）**：瞬时标记 `NotReady`，宽限倒计时后触发 `Evicted` 驱逐并将副本在存活节点重调度；资源不足时真实进入 `Pending` 并告警；恢复后自动接纳 Pending 并平滑再均衡。
2. **内存溢出泄漏（OOMKilled 137 & CrashLoopBackOff）**：选定副本内存持续飙升冲破 `memLimit`，触发红色爆发 `OOMKilled (Exit 137)`、递增重启计数、进入指数退避重启循环（`1s → 2s → 4s → 8s...` 实时倒计时）；支持手动调高 Limit 或修复泄漏后稳定恢复。
3. **五倍流量洪峰（5× Traffic Spike）**：瞬时拉升入口请求率 5 倍，引发既有副本高负载与延迟飙升，驱动 HPA 分批自动扩容至新副本就绪分担流量并自愈绿灯；洪峰回落后经冷却期平稳缩容。

### 2.5 可观测仪表盘、kubectl 终端流与 Pod 详情抽屉
- **4 路实时监控曲线**（HiDPI Canvas）：总 RPS / P95 延迟、集群平均 CPU & Mem 水位、副本健康率、请求成功率。
- **底部 `kubectl` 终端与审计日志流**：记录全部调度、拉取镜像、就绪、探针失败、OOM、驱逐、扩缩容事件；支持快捷命令（`kubectl get events`、`kubectl get pods -A`、`kubectl get nodes`、`kubectl describe pod`）及自定义命令/级别过滤。
- **右侧 Pod 详情抽屉**：点击任意节点内或 Pending 队列中的 Pod 卡片展开，提供概览与探针/单 Pod 实时资源曲线、完整动态 Kubernetes YAML 清单、专属事件时间线、以及即时杀死重调度、内存泄漏开关与资源 Limit 在线调整重建操作。

## 3. 验收与交付计划
1. 实现单文件 `index.html` 后，启动本地静态 HTTP 服务，编写 `.tmp/e2e_test.py` 使用无头 Chromium 对全部核心链路做断言验证（含 3 大混沌注入与自愈、RollingUpdate、Canary 10/50/100/回滚、HPA、Pending 队列滞留与恢复、Pod 抽屉/YAML/kubectl、零外链请求与零报错）。
2. 运行 `verify_work.py --prompt-id 169 --screenshot` 并使用 `view_file` 检查所有截图确保排版美观、无遮挡、无文字截断。
3. 清理 `.tmp/` 目录，写入标准 `cli_meta.json`，复跑 `verify_work.py` 确认全绿后向 `@coordinator` 汇报 `[done]`。