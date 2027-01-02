# 大模型“做东西”提示词统一评测工作区

单仓库分层结构：源码、题库、批跑预设、工作区产出、单文件结果、配置与工具各归其位。

## 目录结构

```text
test-md/
├── 00-启动展示台.bat         # 启动本地展示台（调用 python src\server.py）
├── .gitignore
├── README.md                 # 本说明文档
├── src/                      # 评测与展示台源码（纯 Python 3 标准库）
│   ├── paths.py              # 统一路径定义
│   ├── server.py             # 展示台 Web 服务
│   ├── cursorbench.py        # CursorBench 4.1 官网数据抓取与规范化（纯标准库）
│   ├── artificialanalysis.py # Artificial Analysis 智力与时间/成本效率数据抓取（纯标准库）
│   ├── run_benchmark.py      # 批量运行脚本（本机 CLI / 云端 API）
│   └── auto_judge.py         # 多裁判 AI 自动打分模块
├── prompts/                  # 题库目录
│   ├── 01-*.md .. 240-*.md   # 240 道独立提示词文件（71–80 源自 MIT 开源项目 Wendystar0628/AI-All-Round-Bench，81–95 为单文件 HTML 终极地狱题，96–100 为工作流编排专题，101–121 为跨领域高阶专题，122–131 为数字孪生/工程仿真/自动游玩专题，132–141 为数据演示/视频剪辑/程序化视频专题，142–156 为 GIS 地图/安全攻防/硬件 SLAM/量化经济/创意工坊专题，157–171 为天体太空/语音古文字/医学影像生物力学/地牢扑克弹幕/云原生与 CPU 流水线专题，172–186 为量子自动机/地学航海生态/模块化乐器DJ/围棋四维非欧/声呐射电与机械擒纵专题，187–200 为模型能力秀场/极限光影物理/创意空间与第 200 题宇宙史诗专题，201–220 为 GitHub / B站 / YouTube 热门媒体实测去重精选专题，221–240 为纯 CSS/纸雕/V8剖面/触感玩具/品牌官网/病毒互动/元规则解谜与 Vending-Bench 跨类型专题）
│   └── READMEtxt             # 分类索引与评分看点（勿改为 .md，避免被 *.bat 当作题目）
├── presets/                  # 本机 CLI 批跑预设脚本（136 个 .bat）及 dsh-patches/
│   └── dsh-patches/
├── workspaces/               # 各模型 CLI 批跑产出的独立项目目录（<preset>-<题号>-<题目>）
├── results/                  # 单文件结果（HTML/SVG、meta.json）、scores.json、cursorbench.json 与 artificialanalysis.json
├── web/                      # 展示台前端静态页面（index.html、cursorbench.html、artificialanalysis.html 及 assets/）
├── config/                   # 模型配置文件
│   ├── models.json           # 本地配置（已在 .gitignore 中忽略）
│   └── models.example.json   # 配置示例
└── tools/                    # 目录迁移脚本、清单与备份
    ├── migrate_layout.py
    ├── migration_manifest.json
    └── migration_backup/
```

## 常用命令

```powershell
# 启动统一评测展示台（或直接双击 00-启动展示台.bat）
python src/server.py

# 抓取并更新 CursorBench 4.1 官网评测数据（启动展示台后访问 /cursorbench）
python -B src/cursorbench.py

# 抓取并更新 Artificial Analysis 智力与时间/成本效率数据（启动展示台后访问 /artificialanalysis）
python -B src/artificialanalysis.py

# 查看本机 CLI 预设列表及完成进度
python src/run_benchmark.py --cli --list

# 批量运行本机 CLI 预设
python src/run_benchmark.py --cli --models <preset1>,<preset2> --prompts 01,05,10

# 查看可用 AI 裁判 / 执行自动打分
python src/auto_judge.py --list-judges
python src/auto_judge.py --cli <judge1>,<judge2> --prompts 01,05 --skip-self

# 补移迁移时被占用而失败的目录
python tools/migrate_layout.py --retry-failed

# 如需回滚至迁移前的根目录平铺结构
python tools/migrate_layout.py --rollback
```
