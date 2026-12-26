请在一个完全自包含的单文件 HTML 中（纯 HTML + CSS + SVG/HTML5 Canvas + 原生 JavaScript，严禁引入 sql.js、SQLite WASM 或任何外部库，禁止使用 TODO、占位符或空壳假界面），从零手写一套完整的 **“浏览器内置关系型数据库内核、SQL 执行引擎与 B+ 树索引可视化工作台（MiniSQLite Studio）”**。

数据库内核、B+ 树引擎与执行分析要求：
1. 纯手写关系型 SQL 词法分析器、语法解析器与执行引擎：
   - 从零构建递归下降 SQL 解析器（支持大小写不敏感、字符串字面量、数值与 NULL、精准行列语法报错提示，严禁使用 `eval` 或正则硬编码匹配整句假装执行）；
   - 真实支持完整核心 SQL 语句：`CREATE TABLE`、`INSERT INTO`、`UPDATE ... SET ... WHERE ...`、`DELETE FROM ... WHERE ...`、`CREATE INDEX idx ON table(col)`、`DROP INDEX`、`SHOW TABLES` 以及复杂 `SELECT`（含多表 `INNER JOIN` 与 `LEFT JOIN`、别名 `AS`、复合 `WHERE` 与 `= / != / < / <= / > / >= / AND / OR / NOT / LIKE / IN / BETWEEN`、聚合函数 `COUNT / SUM / AVG / MIN / MAX`、`GROUP BY`、`HAVING`、`ORDER BY ASC/DESC` 与 `LIMIT`）；
   - 支持一键将任意查询结果导出为标准 CSV 文件，并完整保留最近执行历史列表与耗时记录。
2. 真实可交互 B+ 树索引引擎与动态结构可视化：
   - 为每张表的索引字段维护真实的 **B+ 树数据结构**（支持用户在 UI 上实时切换阶数 `Order 3 / 4 / 5 / 6` 并自动重建索引）：严格实现**键值有序插入、节点溢满分裂并向父节点提升分割键、非叶子路由节点与底层叶子节点分离、以及叶子节点双向链表 `next/prev` 指针串联**；
   - 在专设的 SVG/Canvas **B+ 树可视化画布** 上清晰分层绘制根节点、内部节点、叶子节点及底部横向绿色虚线双向链表（支持滚轮缩放与拖拽平移）；
   - 当用户插入/删除新行导致节点分裂，或执行带索引列的等值/范围查询（如 `WHERE id BETWEEN 120 AND 165`）时，**以平滑逐步高亮动画真实追踪从根节点向下查找、再沿叶子链表横向扫描命中的完整路径**！
3. 执行计划（EXPLAIN AST）与真实索引性能对比面板：
   - 右侧提供可切换视图的 **语法树（AST）/ 物理执行计划（EXPLAIN）** 与 **性能对照卡**，针对同一条带 `WHERE` 条件的查询，真实同时统计并直观用柱状条对比 **“全表顺序扫描（Seq Scan）扫描行数与毫秒耗时”** vs **“B+ 树索引扫描（Index Scan）回表行数、树高跳跃次数与耗时”**；
   - 开屏默认已建好 3 张互相关联的业务示例表并预灌数百条仿真数据（`users` 200 人、`products` 40 件、`orders` 400 条订单），并在 `users(id)` 与 `orders(amount)` 上预建 B+ 树索引；
   - 顶部提供 **6 条一键填入并执行的经典 SQL 预设**（含多表 `JOIN` 统计用户消费 Top 10、范围查询走索引演示、聚合分组 `GROUP BY`、插入新键触发 B+ 树分裂演示、`UPDATE` 与 `DELETE`）；界面采用现代数据库客户端暗黑专业配色，信息密度高、表格支持点击列头排序与分页浏览，零运行时报错。
