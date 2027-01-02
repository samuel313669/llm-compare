请在一个完全自包含的单文件 HTML 中，全程零外部依赖、零 CDN、零外部后端，利用浏览器原生 **`window.crypto.subtle`（Web Crypto API）真实密码学算力** 与精美 SVG 动画时序图打造一套安全工程师直呼过瘾的 **「OAuth 2.0 / OIDC + PKCE 授权时序与 JWT 调试台（OAuth2 & JWT Lab）」**。严禁出现 TODO、占位符、空壳按钮、假 Base64 字符串冒充签名、写死“验证通过”徽章或空壳漏洞演示。打开页面即进入清爽沉稳的安全审计双模式工作台——左侧是实时三色语法着色的 JWT 令牌与真密码学签验器，右侧是可单步放慢观看数据包穿梭飞行的 **OAuth 2.0 Authorization Code + PKCE 动画时序剧场**，甚至能亲手发动一次经典 `alg: none` 与 CSRF `state` 劫持攻击并亲眼看它如何被精准拦截！

一、真 Web Crypto API JWT 签发、解析、篡改与算法漏洞演练：
1. **三段式 Base64URL 实时双向解码与规范审查**：清晰用玫瑰红（Header）、紫蓝（Payload）、青绿（Signature）高亮 JWT 三段结构，实时双向编辑 JSON Payload（改角色 `role: "user"` 为 `"admin"` 立刻直观展示签名失效报警！）与标准 Claims 释义及实时倒计时（`iss / sub / aud / exp / nbf / iat / jti / nonce`）；内置一键时间拨快滑块实时体验令牌 `Expired` 过期判定。
2. **真密码学签名验证（零假校验）**：真正调用 **`SubtleCrypto`** 执行 ① **对称 `HS256`（HMAC-SHA256）** 自定义密钥签名与验签；② **非对称 `RS256`（现场真实生成 2048-bit RSA 公私钥对！）**，导出标准 PEM 与 **JWKS JSON 公钥集** 并支持公钥验签/私钥签发严格分离校验！
3. **经典 JWT 安全漏洞红蓝演示**：内置一键切换的三大历史真实漏洞实验——**① `alg: none` 无签名绕过攻击**（展示不安全校验器如何放行篡改后的管理员令牌 vs 安全白名单校验器当场拒收！）；**② `RS256 → HS256` 算法混淆攻击（Algorithm Confusion）**（演示错误服务把公开的 RSA 公钥误当 HMAC 对称密钥验签而被伪造令牌）；**③ 弱密钥字典爆破演示**（现场对简单密钥秒速哈希穷举提醒启用高熵密钥！）。

二、OAuth 2.0 / OIDC + PKCE 动画时序演练与攻击拦截：
1. **四泳道交互式协议流（浏览器用户 / 前端 SPA / 授权服务器 / 资源 API）**：支持在 **「Authorization Code + PKCE（现代推荐） / 传统隐式流 Implicit（已废弃风险演示） / Client Credentials」** 间切换，每步严格真实调用 `crypto.getRandomValues` 与 **`SHA-256`** 计算 **`code_verifier`、`code_challenge`（`S256`）、`state` 与 `nonce`**！支持 **「单步推进 / 自动动画播放」**，每飞行一个发光 HTTP 数据包点击即可展开完整请求头、URL Query、HTTP 响应体与返回 ID Token 实时流入左侧 JWT 调试台检验！
2. **交互式攻击开关（直观理解 PKCE 与 State 的存在意义）**：提供三大故障/攻击注入按钮——**「拦截篡改授权码 `code`（演示没有正确 `code_verifier` 的窃贼换 Token 必然 `400 invalid_grant`！）」**、**「模拟 CSRF 登录劫持（篡改/丢失 `state` 触发前端精准告警阻断！）」** 与 **「模拟 `Refresh Token` 轮换重放检测」**。

三、安全审计清单与稳健编解码规范：
- 严格正确处理 UTF-8 中文及 Base64URL 字符映射（`+ / =` 替换），确保零 `atob` 崩溃，并在页面醒目标注全部操作均为纯浏览器本地沙盒密码运算；
- 附可勾选中文协议安全审计清单、时序播放倍速/重放控制与一键复制 cURL / JWKS / 解码结果功能。
