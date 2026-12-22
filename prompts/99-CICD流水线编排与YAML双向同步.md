请在一个完全自包含的单文件 HTML 中（纯 HTML + CSS + SVG + 原生 JavaScript，严禁引入 js-yaml、Monaco、CodeMirror 或任何外部库，禁止使用 TODO、占位符或空壳假界面），仿照 GitHub Actions 与 GitLab CI 的工业级体验，打造一款真正实现 **YAML ↔ DAG 双向同步与并发构建故障演练** 的 **“CI/CD 流水线编排与实时监控台（PipeOps CI）”**。

核心双向同步、并发构建引擎与故障演练要求：
1. 纯手写轻量 YAML 解析/序列化器与 DAG 双向实时同步（核心硬核考点！）：
   - 左侧为带行号与语法着色（键名/字符串/数字/布尔/注释分色）的声明式 **CI/CD YAML 编辑器**，支持声明 `pipeline` 名称、`stages` 阶段顺序以及每个 `job` 的 `stage`、`needs` 依赖列表、`manual`（是否人工审批卡点）、`retry`（自动重试次数）、`timeout`、`allow_failure` 与 `script` 执行步骤命令；
   - 右侧为按 `stages` 与 `needs` 自动拓扑分层的 **多阶段并行 DAG 流水线画布**（绘制平滑彩色贝塞尔依赖连线，清晰区分并行扇出与扇入汇聚）；
   - **真正的双向同步**：① 在左侧修改 YAML（新增 Job、改 `needs` 依赖、切换 `manual: true`），右侧 DAG 画布毫秒级自动重绘（语法缩进错误、未知依赖或出现循环依赖时，立即弹出精准红色行号报错提示且不崩溃！）；② 在右侧通过可视化按钮/弹窗 **“添加 Job / 修改依赖关系 / 切换人工卡点 / 调整重试次数”**，左侧 YAML 源码实时无损同步重写并保持清晰缩进格式！
2. 真实感并发构建引擎、人工门禁与 ANSI 彩色流式日志：
   - 点击 **“触发构建（Run Pipeline）”**，引擎严格遵守拓扑 `needs` 依赖调度各 Job **真正并行并发执行**（如默认微服务发布流水线：`checkout` → 3 路并行 `[eslint, unit_tests, security_scan]` → `build_docker` → `deploy_staging` → **人工审批发布门禁 `approve_prod`（执行到这里自动暂停等待用户亲手点击绿色“批准上线”按钮！）** → `canary_rollout (20%→100%)` → `prod_verify`）；
   - 每个 Job 卡片实时呈现清晰状态机（`QUEUED` 灰、`RUNNING` 蓝光旋转环、`WAITING_MANUAL` 琥珀脉冲、`SUCCESS` 绿勾、`FAILED` 红叉、`SKIPPED` 虚线灰、`RETRYING` 橙）与跳动的执行秒表计时；
   - 点击任意 Job 在底部展开 **实时流式滚动终端日志抽屉**，支持渲染真实感 **ANSI 彩色终端高亮**（绿 PASS、红 FAIL、黄 WARN、青步骤头、时间戳与进度条）、按关键词搜索过滤日志与复制全部日志。
3. 故障演练、精准跳过/回滚与“仅重跑失败任务”：
   - 顶部提供显眼的 **“故障演练控制开关”**：① 正常全绿通过；② **注入单元测试失败**（验证 `unit_tests` 自动按 `retry` 配置重跑、最终失败后自动阻断并把下游 `build_docker → prod` 标为 `SKIPPED`！）；③ **注入灰度健康检查失败**（触发自动 `auto_rollback` 回滚提示并记录告警）；
   - 支持 **“仅重跑失败/跳过任务（Retry Failed）”**——保留已成功的上游 Job 绿勾缓存不重跑，仅从失败节点精准恢复向下游续跑至全绿上线！
   - 提供 **构建历史侧栏/对比栏**：保留多次触发记录（Build `#101`, `#102`...），以微型横向耗时条对比各阶段耗时变化；暗黑现代 DevOps 工程美学，开屏预置完整微服务 CI/CD 流水线点击即可开跑。
