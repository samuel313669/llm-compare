# 运行结果存放目录说明

将不同大模型生成的单文件结果按模型名分文件夹放于此处，刷新展示台即可自动识别预览与对比：

```text
results/
├── DeepSeek-V3/
│   ├── 01.html        (或 01-鹈鹕骑自行车.html / 01.svg)
│   ├── 05.html
│   └── ...
├── Claude-Sonnet/
│   ├── 01.html
│   └── ...
└── scores.json        (展示台自动保存的评分与简评)
```

也可以直接通过展示台右上角 **「粘贴代码预览/保存」** 或运行 `python src/run_benchmark.py` 自动生成。
