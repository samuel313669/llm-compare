请在一个完全自包含的单文件 HTML 中，全程零外部依赖、零 CDN、零外部图片/字体/音频，用纯 HTML5 Canvas 2D 与真实可运行的存储引擎数据结构，打造剖析 LevelDB / RocksDB 内脏的 **「LSM-Tree 存储引擎与布隆过滤器压实仿真（LSM-Tree Engine Sim）」**。严禁 TODO、占位符、假数据动画或空壳按钮。打开即呈深色数据库内核监控台：发起 `PUT/GET/DELETE` 后，写入事务先追加 **`WAL 预写日志`**、再插进多层跳跃指针的 **`SkipList MemTable`**——写满 **Flush 刷盘** 成不可变 **`SSTable L0`**，堆积越界即爆发 **k 路归并 Compaction 压实**，将重叠区间、旧版本与墓碑（Tombstone）逐层清洗进 `L1 → L2 → L3`！

一、100% 真实运行的 LSM-Tree 全链路引擎：
1. **WAL + 真实跳表（SkipList）MemTable**：支持手动操作或混合压测流量（可调 QPS/读写比/热点）；Canvas 动画高亮 SkipList 查找插入的 **多层指针跳降光轨** 与 `Immutable` 双缓冲刷盘过渡。一键 **「拔电源崩溃（SIGKILL）」** 清空内存再 **从 WAL 回放恢复**，验证数据零丢失！
2. **分层 SSTable 与双策略压实**：每块 SST 真实维护 **`[minKey, maxKey]`、索引块与有序 KV 明细（点击可展开查看值、`seq` 与 Tombstone！）**。**`L0` 允许键范围重叠**，**`L1–L3` 严格保证层内不重叠**！Compaction 时动画高亮候选重叠文件 → 多路归并游标 → 保留最高 `seq` → 最底层回收墓碑（演示删数据短期内反而膨胀！）。切换对比 **`Leveled`（RocksDB）vs `Size-Tiered`（Cassandra）** 直观印证 RUM 权衡。

二、真·布隆过滤器（Bloom Filter）位数组穿透拦截：
1. **真实 `Uint8Array` 位数组与 `k` 个独立哈希**：可调 **每键比特数 `bpk: 2–16` 与哈希数 `k: 1–8`**。
2. **可视化 `GET(key)` 读路径追踪**：探针依次穿透 `MemTable → Immutable → L0 → L1–L3`，逐槽检视 Bloom Filter：有任一 `0` 位即绿灯 **`DEFINITELY NOT HERE（免读磁盘！）`**；全 `1` 落盘未果则鲜红警报 **`FALSE POSITIVE（假阳性穿透！）`**。支持一键 **开关布隆过滤器** 直观对比读放大暴增，并绘制 **理论 vs 实测假阳性率 `p≈(1-e^{-kn/m})^k`** 曲线！

三、三大放大率遥测与压测预设：
- 实时折线追踪 **`写放大 WA`、`读放大 RA`、`空间放大 SA`、布隆拦截率 % 与 IO 延迟**。
- 内置压测场景：`顺序批量导入 / 随机覆盖风暴 / 海量 Delete 墓碑膨胀 / 99% 不存在键击穿`；支持调节 L0 触发阈值、块大小与自动/手动 Compaction 节奏。Web Audio API 合成 WAL 落盘咔嗒、跳表跃迁微音、布隆拦截叮声与归并低沉滑音（默认静音按钮控制）。
