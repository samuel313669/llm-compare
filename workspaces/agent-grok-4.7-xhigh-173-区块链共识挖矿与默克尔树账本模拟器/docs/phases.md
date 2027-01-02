# ChainForge PoW 分阶段实施计划

依据 `docs/plan.md` 拆分为可独立验证的阶段。批间串行：上一阶段测试通过后才进入下一阶段。独立引擎模块可并行实现。最终交付物为完全自包含的单文件 `index.html`。

## 交付形态

- 最终：`index.html`（单文件，零 CDN、零外部字体/图片/接口）
- 开发：`src/` 模块 + `scripts/build.js` 内联生成
- 测试：Node 引擎单测 + Playwright 浏览器验收；日志与截图写入 `artifacts/`

## 阶段 1 — 纯原生 SHA-256、UTXO 账本、默克尔树与 PoW 引擎

- [x] FIPS 180-4 `sha256`、雪崩比特差、前导零计数
- [x] UTXO 扫描汇总余额、签名交易构造、余额不足与同池双花拦截、Coinbase + 手续费
- [x] 默克尔树（奇数叶复制末项）与 SPV 审计路径
- [x] 可调难度同步挖矿、全链校验、预载真实挖矿主链
- [x] 验收：`npm run test:phase1`

## 阶段 2 — 深色密码学控制台 UI

- [x] 顶部演练栏、横向区块轨道与前驱锁链、钱包/内存池、挖矿台与算力曲线
- [x] 默克尔树 SVG、点击叶节点高亮 SPV 路径、雪崩对照面板
- [x] 异步切片挖矿、前导零翡翠绿点亮、出块光波
- [x] 开屏预载创世块与主链、UTXO 余额、默克尔树与多节点拓扑
- [x] 验收：`npm run build` + `npm run test:phase2`

## 阶段 3 — 多节点网络、篡改雪崩与 51% 双花重组

- [x] 四诚实节点 + Eve 拓扑、广播脉冲包
- [x] 历史区块交易/时间戳/Nonce 篡改引发全链重验与前驱爆红；从篡改点向后重挖
- [x] 一键与分步 51% 双花：隔离 Eve、秘密分叉、最长链重组、孤块旁置、余额对比报告
- [x] 验收：`npm run test:phase3`

## 验收标准

- [x] 单文件 `index.html`，无外部依赖
- [x] 界面中每个 64 位十六进制摘要、默克尔根与前驱链接均由纯原生 SHA-256 实时算出
- [x] `window.ChainForge.ready === true`
- [x] `npm test` 三阶段全部通过

## 验收记录（2026-12-27）

| 阶段 | 命令 | 结果 |
|------|------|------|
| Phase 1 | `node --test tests/phase1_engine.test.js` | 通过（8/8） |
| Phase 2 | `node scripts/build.js` + `python -B tests/phase2_browser.py` | 通过 |
| Phase 3 | `python -B tests/phase3_browser.py` | 通过 |

打开方式：浏览器直接打开项目根目录 `index.html`。
