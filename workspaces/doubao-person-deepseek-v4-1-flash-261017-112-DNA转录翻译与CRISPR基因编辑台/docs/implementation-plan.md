# GeneLab 分阶段实施与验证计划

依据 `docs/plan.md` 的原始要求拆分阶段；每阶段先实现、再运行自动化测试 + 浏览器实测，测试通过后才进入下一阶段。

| 阶段 | 交付内容 | 自动化验证 | 产物位置 |
| --- | --- | --- | --- |
| P1 基因引擎与数据层 | 64 个标准密码子表、氨基酸元数据、3 条真实基因预设、模板校验、转录 / 翻译、突变与五类诊断、野生型 / 突变型 Diff、gRNA+PAM 双链扫描、HDR 同源修复 | `node --test tests/engine.test.mjs`（密码子全表逐一核对、预设翻译、突变分类、镰刀位点、靶点扫描、HDR 修复到野生型） | `src/engine.js`、`tests/engine.test.mjs`、`artifacts/logs/phase1.log` |
| P2 实验台界面与突变工作台 | 单文件模板、深色实验台视觉、预设切换、序列输入校验、双链序列轨、点击碱基操作菜单、突变诊断徽章、红底 Diff、蛋白链详情、64 格密码子速查盘基础交互 | Playwright 交互测试（预设切换、非法字符拦截、同义/错义/无义/移码逐类触发、Diff 红底、同义密码子高亮）+ 截图 | `src/template.html`、`src/styles.css`、`src/app.js`、`GeneLab.html`、`artifacts/screenshots/phase2-*.png`、`artifacts/logs/phase2.log` |
| P3 分子动态舞台（第一幕 + 第二幕） | Canvas DNA 双螺旋旋转解旋 / 转录泡 / RNA 聚合酶 / 核苷酸飞入 / 发光 mRNA；核糖体大小亚基沿密码子步进、tRNA 反密码子进位、氨基酸串珠、终止密码子解离释放；播放 / 暂停 / 单步 / 重置 / 调速 | Playwright 验证两幕 Canvas 非空绘制、播放推进、步进到终止解离、控件交互、突变后重跑 + 截图 | `src/app.js`、`src/styles.css`、`artifacts/screenshots/phase3-*.png`、`artifacts/logs/phase3.log` |
| P4 第三幕构象折叠 + 密码子速查盘 | 电荷 / 疏水性驱动的 2D 折叠算法与 SVG 串珠蛋白、提前终止截断总览、点击氨基酸高亮全部同义密码子、点击密码子反向定位 | `node --test` 折叠坐标性质 + Playwright 点击氨基酸 / 密码子高亮、截断标记 + 截图 | `src/engine.js`、`src/app.js`、`artifacts/screenshots/phase4-*.png`、`artifacts/logs/phase4.log` |
| P5 CRISPR-Cas9 剪切与 HDR 修复 | gRNA 输入校验、一键填入、双链靶点 + NGG PAM 扫描列表、序列轨高亮、Cas9 滑行 / 剪刀切口 / HDR 供体模板修复动画、修复后恢复野生型蛋白；镰刀型贫血全流程演练 | Playwright 全流程：β-珠蛋白 → 模拟 GAG→GUG 错义 → 一键 gRNA → 启动 Cas9 → 等待修复完成 → 序列与蛋白恢复野生型 + 截图 | `src/app.js`、`src/styles.css`、`artifacts/screenshots/phase5-*.png`、`artifacts/logs/phase5.log` |
| P6 总回归与交付 | 合并构建自包含单文件 `GeneLab.html`，核对零外部请求 / 零控制台错误 / 无 TODO 占位、桌面与移动视口视觉检查、全流程回归 | `node --test` + `node tests/e2e.mjs` + 静态扫描（外链 / TODO / 体积）+ 截图 | `GeneLab.html`、`artifacts/screenshots/final-*.png`、`artifacts/logs/final.log` |

## 约束

- 最终交付物为项目根目录下完全自包含的单文件 `GeneLab.html`（纯 HTML + CSS + SVG/Canvas + 原生 JS，无外部库、无外链请求）。
- 所有源码、构建脚本、测试、截图、日志与临时文件只写入当前项目目录；临时文件放 `.tmp/`，截图 / 日志放 `artifacts/`。
- 每阶段测试日志保存到 `artifacts/logs/phaseN.log`，测试失败不得进入下一阶段。