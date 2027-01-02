# WebSec Range · 分阶段实施计划

依据 `docs/plan.md` 拆解。最终交付物为项目根目录完全自包含的单文件 `index.html`：零外部 CDN/脚本/字体/图片、零真实网络请求、零 TODO、立即可交互，默认载入 SQL 注入实验关。

所有源码、测试、截图、日志与临时产物仅写入当前项目目录；临时产物进入 `.tmp/`，截图与报告进入 `artifacts/`。

## 阶段划分

| 阶段 | 内容 | 验收 |
| --- | --- | --- |
| 阶段 1 | 深色导航、四关卡页签、脆弱/修复切换、CTF 与 Patched 计数、重置、双栏拖拽、左侧模拟浏览器 chrome、右侧 X 光台骨架、默认 SQLi 视图 | `tests/test_phase1.py` |
| 阶段 2 | 迷你内存 SQL 引擎、四表数据、登录/搜索 SQLi、语法高亮与参数化可视化、右侧 HTTP/SQL 透视 | `tests/test_phase2.py` |
| 阶段 3 | 反射型搜索 XSS、存储型留言板、沙盒 Sink 模拟器、转义/textContent/CSP 分层防御 | `tests/test_phase3.py` |
| 阶段 4 | 网银转账、Evil Site 预览、CSRF 令牌 / SameSite / Origin 校验与流水 | `tests/test_phase4.py` |
| 阶段 5 | IDOR 薪酬门户、地址栏 id 篡改、归属鉴权 403、UUID 资源模式 | `tests/test_phase5.py` |
| 阶段 6 | Hint 抽屉、示例载荷、Flag 提交、攻防双验证徽章、审计流水、误修反例、免责与响应式打磨 | `tests/test_phase6.py` |
| 阶段 7 | 自包含扫描、全功能回归、浏览器验收 | `tests/test_phase7.py`、`tests/test_full.py` |

批次间串行：上一阶段测试通过后才进入下一阶段。

## 架构

- `src/styles.css` + `src/body.html`：工作台外壳
- `src/js/00-core.js`：全局状态、会话 Cookie 仿真、审计、CTF、公共 API
- `src/js/10-sqli-engine.js`：迷你 SQL 解析与内存查询
- `src/js/15-sqli-lab.js`：SQLi 业务与 X 光输出
- `src/js/20-xss-lab.js`：反射/存储 XSS 与安全 Sink 模拟
- `src/js/30-csrf-lab.js`：转账与跨站伪造仿真
- `src/js/40-idor-lab.js`：薪酬/订单 IDOR
- `src/js/50-ctf-hints.js`：提示、Flag、误修反例
- `src/js/90-ui.js`：布局、页签、分隔条、绑定
- `scripts/build.py`：拼装单文件 `index.html`

## 公共 API（测试与调试）

`window.WebSecRange` 暴露：`ready`、`inspect`、`setLab`、`getLab`、`setMode`、`getMode`、`resetSandbox`、`submitFlag`、`getProgress`、`runSqliLogin`、`runSqliSearch`、`runXssReflect`、`runXssStore`、`runCsrfTransfer`、`runIdorFetch`、`simulateAttackBlocked`、`verifyDefense`、`getAuditLog`、`applyBadFix`.

## 内置 Flag

- SQLi：`FLAG{sqli_union_secrets_vault}`
- XSS：`FLAG{xss_stored_team_board}`
- CSRF：`FLAG{csrf_forged_wire_transfer}`
- IDOR：`FLAG{idor_admin_payroll_vault}`

## 阶段勾选

- [x] 阶段 1
- [x] 阶段 2
- [x] 阶段 3
- [x] 阶段 4
- [x] 阶段 5
- [x] 阶段 6
- [x] 阶段 7