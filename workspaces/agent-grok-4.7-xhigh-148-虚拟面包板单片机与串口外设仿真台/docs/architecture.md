# Breadboard MCU 模块契约

最终运行时全部内联进 `index.html`。开发期模块位于 `src/`，测试用 Node 直接 `import`。

## 节点 ID

| 类型 | 格式 | 示例 |
| --- | --- | --- |
| 面包板插孔 | `bb:{col}:{row}` | `bb:12:A` |
| 电源轨 | `rail:{top\|bot}:{+\|-}:{col}` | `rail:top:+:3` |
| MCU 引脚 | `mcu:{pin}` | `mcu:D13` `mcu:5V` `mcu:GND` `mcu:A0` |
| 元件引脚 | `comp:{id}:{pin}` | `comp:led1:A` |

面包板：`COLS=30`，`row ∈ A B C D E F G H I J`。

内部导通：
- 同列 A–E 连通，同列 F–J 连通
- 上排全部 `+` 连通，上排全部 `-` 连通；下排同理
- 元件引脚若吸附到插孔，则与该插孔并查集合并
- 导线合并两端节点
- 按下的按键合并其两脚

## `src/circuit.js`

```js
export class UnionFind { find(x); union(a,b); connected(a,b); groups(); }
export function breadboardInternalUnions(uf);
export function createCircuit(state); // state: wires, components, mcuPins, powerOn
export function solveCircuit(circuit, simMillis);
// 返回 { nets, nodeVoltage, nodeCurrent, nodePwm, faults, components, shortCircuit, mcuTripped }
```

故障：
- `overcurrent`：LED 电流 > 30mA
- `reverse`：LED 极性反接
- `short`：5V 与 GND 同网
- MCU 在 short 且 powerOn 时 `mcuTripped=true`

LED 正向压降：红 1.9V、黄 2.0V、绿 2.1V、蓝 3.0V。无限流时串联电阻按 8Ω 估算。

## `src/interpreter.js`

```js
export function compileArduino(source); // { ast, errors:[{line,message}] }
export class ArduinoVM {
  constructor(compiled, host);
  reset(); start(); pause(); step(); setSpeed(x);
  tick(realDtMs); // 非阻塞
  getState(); // { running, paused, line, error, simMillis }
}
```

`host` 由仿真台注入：`pinMode/digitalWrite/digitalRead/analogWrite/analogRead/tone/noTone/pulseIn/millis/delay` 由 VM 内部调度；`serialBegin/serialWrite/serialAvailable/serialReadByte/servoAttach/servoWrite`。

必须支持：`setup` `loop`、整型/浮点/布尔、数组、`if/else`、`for` `while`、`#define`、`HIGH/LOW/INPUT/OUTPUT/INPUT_PULLUP`、`map/constrain/abs/min/max/sin/cos`、`Serial.begin/print/println/available/read/readStringUntil`、`Servo.attach/write`。

`delay(ms)` 与长循环不得阻塞；用仿真时钟推进。

## `src/presets.js`

导出 `PRESETS`：每套含 `id, name, code, components, wires, extras`。导线两端必须是真实节点，加载后 `solveCircuit` 能点亮对应外设。

## 宿主测试 API（页面）

`window.__BBMCU__`：`ready, loadPreset, getState, solve, serialText, plotChannels, hoverHole, setPower, faults, leds, sevenSeg, fanRpm, servoAngle, distanceCm, temperatureC`
