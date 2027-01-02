请在一个完全自包含的单文件 HTML 中，全程零外部依赖、零 CDN、零外部图片/字体/音频，用 **纯手写 JavaScript 完整实现一套迷你 WebAssembly 文本格式（WAT）词法/语法汇编器与可视栈式字节码执行虚拟机**，打造令编译器爱好者疯狂心动的 **「迷你 WebAssembly（WAT）汇编器与栈式执行引擎（Mini WASM VM Studio）」**。**【铁律红线】严禁出现 TODO、占位符、假动画或空壳按钮，更严禁以任何形式调用浏览器原生的 `WebAssembly.instantiate`、`WebAssembly.compile`、`WebAssembly.Module`、`WebAssembly.Instance` 或 `WebAssembly.validate` 当作黑盒偷懒！** 所有的 `.wat` 解析、S 表达式 AST、字节码指令编码展示、操作数栈压入弹出、局部变量表、嵌套结构化控制流帧与线性内存读写，**必须 100% 由你自己手写的纯 JS 虚拟机逐条解释执行！** 打开页面即呈献专业硬核的四栏 IDE 调试台：左侧高亮可编辑 WAT 汇编代码，中间是活生生上下跳动的 **操作数栈与结构化控制帧（Call / Block / Loop / If Frames）**，右侧展开完整的 **十六进制线性内存检视器（Hex Dump + ASCII）** 与指令字节码表，每按一次“单步执行”都能看穿 WebAssembly 底层运行的每一个原子动作！

一、真正的纯手写 WAT 解析器与核心指令集虚拟机：
1. **词法分析、S-表达式解析与双语法兼容**：支持注释（`;;` 与 `(; ... ;)`）、折叠与扁平混写风格（如 `(i32.add (local.get $a) (i32.const 1))` 与逐行指令）、`(module ...)`、`(memory N)`、`(data (i32.const offset) "str")`、`(global ...)`、`(func $name (param ...) (result i32) (local ...) ...)` 与 `(export ...)`；报错必须指出 **精确行号与列号**（严禁静默吞错！）。
2. **扎实的 `i32` 核心指令与结构化控制流**：
   - **栈与变量**：`i32.const`、`drop`、`select`、`local.get/set/tee`、`global.get/set`；
   - **算术逻辑与比较**：`i32.add / sub / mul / div_s / div_u / rem_s / and / or / xor / shl / shr_u / shr_s`、`i32.eqz / eq / ne / lt_s / lt_u / gt_s / gt_u / le_s / ge_s`；
   - **结构化跳转（真 Label 栈！）**：完整支持嵌套 **`block`、`loop`、`if ... else ... end`、`br`、`br_if`（正确区分 `block` 跳往结尾、`loop` 跳回开头！）**、函数调用 **`call`、`return`**（带真实递归深度上限防护，防爆栈卡死浏览器！）；
   - **小端序线性内存（Linear Memory）**：完整实现 `i32.load / i32.store`（含 `offset=` 支持！）、`i32.load8_u / i32.store8`、`memory.size`、`memory.grow` 与越界陷阱报警（Out-of-bounds memory access trap）！
3. **教学级二进制编码视图**：在 AST 编译为内部 IR 指令序列时，同步映射并高亮输出对应的 **真实 WebAssembly 标准字节码十六进制预览（如 `i32.const` → `0x41` + LEB128、`local.get` → `0x20`、`i32.add` → `0x6a`）**，清晰对照文本助记符与机器字节！

二、四栏联动可视化单步调试与五大经典内置程序：
1. **单步正/反调试与断点**：支持 **`Compile 汇编`、`Step 单步`、`Step Back 反向回退（快照历史栈！）`、`Run 自动慢放（可调速度）`、`Pause`、`Reset`** 与点击行号设置断点！每一步用柔和彩色飞行动效凸显刚刚 **`PUSH / POP`** 的操作数、被改写的 `local` 变量格、当前指令 PC 光标、以及刚刚被 **`i32.store`** 刷亮的线性内存字节块（小端序高亮标出 4 字节！）。
2. **自定义传参调用与 5 套硬核内置 WAT 范例**：内置函数调用面板可直接选取任意 `export` 函数输入参数运行并打印返回值与执行总指令步数；预置 **①《迭代求斐波那契数（Loop + br_if）》**、**②《递归阶乘与调用栈爆炸观测（Call 帧压栈）》**、**③《欧几里得最大公约数 GCD》**、**④《线性内存原地冒泡排序（Int32 数组读写可视化）》**、**⑤《Data 段字符串异或加解密（ASCII 实时变身）》**。

三、深色编译器工作台美学与执行微音效：
- 高辨识度等宽代码字体与语义着色（指令蓝、变量青、常量橙、控制流紫、内存写红闪），附实时操作数栈深与总执行步数仪表盘；纯 Web Audio API 合成清脆压栈/出栈轻微电子滴音、内存写入短促咔哒、函数返回清亮叮声与越界 Trap 错误低鸣。
