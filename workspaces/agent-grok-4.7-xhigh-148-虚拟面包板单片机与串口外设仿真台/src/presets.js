/** Four ready-to-run breadboard projects with matching sketches. */

const TRAFFIC_CODE = `int pinR = 2;
int pinY = 3;
int pinG = 4;
int pinBtn = 12;
int segA = 5;
int segB = 6;
int segC = 7;
int segD = 8;
int segE = 9;
int segF = 10;
int segG = 11;
int mask0 = 63;
int mask1 = 6;
int mask2 = 91;
int mask3 = 79;
int mask4 = 102;
int mask5 = 109;
int mask6 = 125;
int mask7 = 7;
int mask8 = 127;
int mask9 = 111;
int phase = 0;
int remain = 5;
int lastBtn = 1;
unsigned long lastTick = 0;

int maskOf(int d) {
  if (d == 0) return mask0;
  if (d == 1) return mask1;
  if (d == 2) return mask2;
  if (d == 3) return mask3;
  if (d == 4) return mask4;
  if (d == 5) return mask5;
  if (d == 6) return mask6;
  if (d == 7) return mask7;
  if (d == 8) return mask8;
  return mask9;
}

void showDigit(int d) {
  int m = maskOf(d);
  digitalWrite(segA, m & 1);
  digitalWrite(segB, m & 2);
  digitalWrite(segC, m & 4);
  digitalWrite(segD, m & 8);
  digitalWrite(segE, m & 16);
  digitalWrite(segF, m & 32);
  digitalWrite(segG, m & 64);
}

void applyPhase() {
  digitalWrite(pinR, phase == 2);
  digitalWrite(pinY, phase == 1);
  digitalWrite(pinG, phase == 0);
}

void setup() {
  pinMode(pinR, OUTPUT);
  pinMode(pinY, OUTPUT);
  pinMode(pinG, OUTPUT);
  pinMode(pinBtn, INPUT_PULLUP);
  pinMode(segA, OUTPUT);
  pinMode(segB, OUTPUT);
  pinMode(segC, OUTPUT);
  pinMode(segD, OUTPUT);
  pinMode(segE, OUTPUT);
  pinMode(segF, OUTPUT);
  pinMode(segG, OUTPUT);
  Serial.begin(115200);
  Serial.println("[SYS] Traffic Light Ready");
  lastTick = millis();
  applyPhase();
  showDigit(remain);
}

void loop() {
  if (Serial.available() > 0) {
    String cmd = Serial.readStringUntil('\\n');
    if (cmd == "PED") {
      if (phase == 0) remain = 1;
      Serial.println("[CMD] 串口行人切灯指令");
    }
  }
  int btn = digitalRead(pinBtn);
  if (btn == LOW && lastBtn == HIGH && phase == 0) {
    remain = 1;
    Serial.println("[PED] 行人按键触发，提前切换通行！");
  }
  lastBtn = btn;
  if (millis() - lastTick >= 1000) {
    lastTick = lastTick + 1000;
    remain = remain - 1;
    if (remain < 0) {
      if (phase == 0) { phase = 1; remain = 2; }
      else if (phase == 1) { phase = 2; remain = 5; }
      else { phase = 0; remain = 5; }
      applyPhase();
    }
    showDigit(remain);
    Serial.print("phase:");
    Serial.print(phase);
    Serial.print(",sec:");
    Serial.print(remain);
    Serial.print(",red:");
    Serial.print(phase == 2 ? 1 : 0);
    Serial.print(",yellow:");
    Serial.print(phase == 1 ? 1 : 0);
    Serial.print(",green:");
    Serial.println(phase == 0 ? 1 : 0);
  }
}
`;

const BREATH_CODE = `int pinLed = 9;
int pot = 0;
float volt = 0;
float freq = 0.4;
float pwm = 0;

void setup() {
  pinMode(pinLed, OUTPUT);
  Serial.begin(115200);
  Serial.println("[SYS] PWM Breathing Ready");
}

void loop() {
  pot = analogRead(A0);
  volt = pot * 5.0 / 1023.0;
  freq = 0.25 + volt * 1.4;
  float t = millis() / 1000.0;
  float s = 0.5 + 0.5 * sin(6.2832 * freq * t);
  pwm = s * 255.0;
  analogWrite(pinLed, pwm);
  Serial.print("volt:");
  Serial.print(volt, 2);
  Serial.print(",pwm:");
  Serial.print(pwm, 1);
  Serial.print(",freq_Hz:");
  Serial.println(freq, 2);
  delay(30);
}
`;

const RADAR_CODE = `Servo scan;
int angle = 15;
int dir = 1;
int dist = 80;

void setup() {
  scan.attach(10);
  pinMode(7, OUTPUT);
  pinMode(8, INPUT);
  pinMode(3, OUTPUT);
  pinMode(4, OUTPUT);
  Serial.begin(115200);
  Serial.println("[SYS] Ultrasonic Radar Ready");
}

void loop() {
  scan.write(angle);
  digitalWrite(7, LOW);
  delayMicroseconds(2);
  digitalWrite(7, HIGH);
  delayMicroseconds(10);
  digitalWrite(7, LOW);
  int us = pulseIn(8, HIGH);
  dist = us / 58;
  Serial.print("angle:");
  Serial.print(angle);
  Serial.print(",dist_cm:");
  Serial.print(dist);
  Serial.print(",alarm:");
  Serial.println(dist < 22 ? 40 : 0);
  if (dist < 22) {
    tone(3, 980);
    digitalWrite(4, HIGH);
  } else {
    noTone(3);
    digitalWrite(4, LOW);
  }
  angle = angle + dir * 5;
  if (angle >= 165 || angle <= 15) dir = -dir;
  delay(45);
}
`;

const FAN_CODE = `int pinFan = 9;
int pinCool = 4;
int pinWarm = 5;
int pinHot = 6;
int manual = 0;
int manualPwm = 160;
float tempC = 25;
int pwm = 0;

void setup() {
  pinMode(pinFan, OUTPUT);
  pinMode(pinCool, OUTPUT);
  pinMode(pinWarm, OUTPUT);
  pinMode(pinHot, OUTPUT);
  Serial.begin(115200);
  Serial.println("[SYS] Smart Thermal Fan Ready");
}

void loop() {
  if (Serial.available() > 0) {
    String cmd = Serial.readStringUntil('\\n');
    if (cmd == "AUTO") {
      manual = 0;
      Serial.println("[MODE] 自动滞回温控模式");
    }
    if (cmd == "MAN") {
      manual = 1;
      Serial.println("[MODE] 手动调参对比");
    }
  }
  int raw = analogRead(A0);
  float volts = raw * 5.0 / 1023.0;
  tempC = (volts - 0.5) / 0.01;
  if (manual == 0) {
    if (tempC < 28) pwm = 40;
    else if (tempC < 36) pwm = 110;
    else if (tempC < 46) pwm = 180;
    else pwm = 240;
  } else {
    pwm = manualPwm;
  }
  analogWrite(pinFan, pwm);
  digitalWrite(pinCool, tempC < 32);
  digitalWrite(pinWarm, tempC >= 32 && tempC < 44);
  digitalWrite(pinHot, tempC >= 44);
  Serial.print("temp_C:");
  Serial.print(tempC, 1);
  Serial.print(",pwm_pct:");
  Serial.print(pwm * 100.0 / 255.0, 1);
  Serial.print(",rpm:");
  Serial.println(pwm * 4000.0 / 255.0, 0);
  delay(180);
}
`;

function powerWires() {
  return [
    { id: "pwr5", a: "mcu:5V", b: "rail:top:+:1", color: "#ef4444" },
    { id: "pwrg", a: "mcu:GND", b: "rail:top:-:1", color: "#111827" },
    { id: "pwr5b", a: "rail:top:+:30", b: "rail:bot:+:30", color: "#ef4444" },
    { id: "pwrgb", a: "rail:top:-:30", b: "rail:bot:-:30", color: "#111827" }
  ];
}

function ledChain(prefix, pin, col, color, yRow) {
  const r = yRow || "C";
  return {
    components: [
      { id: prefix + "R", type: "resistor", pins: { 1: "bb:" + col + ":" + r, 2: "bb:" + (col + 2) + ":" + r }, props: { ohms: 220 } },
      { id: prefix + "L", type: "led", pins: { A: "bb:" + (col + 2) + ":E", C: "bb:" + (col + 3) + ":E" }, props: { color, blown: false } }
    ],
    wires: [
      { id: prefix + "w1", a: "mcu:" + pin, b: "bb:" + col + ":A", color: color === "red" ? "#ef4444" : color === "yellow" ? "#eab308" : color === "green" ? "#22c55e" : "#3b82f6" },
      { id: prefix + "w2", a: "bb:" + (col + 3) + ":A", b: "rail:top:-:" + (col + 3), color: "#111827" }
    ]
  };
}

export const PRESETS = {
  traffic: {
    id: "traffic",
    name: "智能交通灯与倒计时",
    code: TRAFFIC_CODE,
    extras: { temperatureC: 25, baffleCm: 40, potWiper: {} },
    build() {
      const red = ledChain("red", "D2", 3, "red");
      const yel = ledChain("yel", "D3", 8, "yellow");
      const grn = ledChain("grn", "D4", 13, "green");
      const components = [
        ...red.components, ...yel.components, ...grn.components,
        {
          id: "seg1", type: "sevenseg",
          pins: {
            A: "bb:19:A", B: "bb:20:A", C: "bb:21:A", D: "bb:22:A",
            COM: "bb:19:F", E: "bb:20:F", F: "bb:21:F", G: "bb:22:F", DP: "bb:23:F"
          },
          props: {}
        },
        {
          id: "btn1", type: "button",
          pins: { "1A": "bb:27:C", "1B": "bb:28:C", "2A": "bb:27:H", "2B": "bb:28:H" },
          props: { debounce: true }
        }
      ];
      const wires = [
        ...powerWires(), ...red.wires, ...yel.wires, ...grn.wires,
        { id: "sA", a: "mcu:D5", b: "bb:19:B", color: "#f97316" },
        { id: "sB", a: "mcu:D6", b: "bb:20:B", color: "#f97316" },
        { id: "sC", a: "mcu:D7", b: "bb:21:B", color: "#f97316" },
        { id: "sD", a: "mcu:D8", b: "bb:22:B", color: "#f97316" },
        { id: "sE", a: "mcu:D9", b: "bb:20:G", color: "#fb923c" },
        { id: "sF", a: "mcu:D10", b: "bb:21:G", color: "#fb923c" },
        { id: "sG", a: "mcu:D11", b: "bb:22:G", color: "#fb923c" },
        { id: "sCOM", a: "bb:19:G", b: "rail:bot:-:19", color: "#111827" },
        { id: "b1", a: "mcu:D12", b: "bb:27:B", color: "#e5e7eb" },
        { id: "b2", a: "bb:27:I", b: "rail:bot:-:27", color: "#111827" }
      ];
      return { components, wires };
    }
  },
  breath: {
    id: "breath",
    name: "PWM 呼吸灯与电位器调频",
    code: BREATH_CODE,
    extras: { temperatureC: 25, baffleCm: 40, potWiper: { pot1: 0.45 } },
    build() {
      const led = ledChain("pwm", "D9", 6, "blue");
      return {
        components: [
          ...led.components,
          { id: "pot1", type: "pot", pins: { GND: "bb:18:C", WIPER: "bb:19:C", VCC: "bb:20:C" }, props: { wiper: 0.45 } }
        ],
        wires: [
          ...powerWires(), ...led.wires,
          { id: "pG", a: "bb:18:A", b: "rail:top:-:18", color: "#111827" },
          { id: "pV", a: "bb:20:A", b: "rail:top:+:20", color: "#ef4444" },
          { id: "pW", a: "bb:19:A", b: "mcu:A0", color: "#a855f7" }
        ]
      };
    }
  },
  radar: {
    id: "radar",
    name: "超声波雷达扫描仪",
    code: RADAR_CODE,
    extras: { temperatureC: 25, baffleCm: 48, potWiper: {} },
    build() {
      const alarm = ledChain("alm", "D4", 4, "red");
      return {
        components: [
          ...alarm.components,
          { id: "sv1", type: "servo", pins: { GND: "bb:12:C", VCC: "bb:13:C", SIG: "bb:14:C" }, props: { angle: 15 } },
          { id: "us1", type: "ultrasonic", pins: { VCC: "bb:18:C", TRIG: "bb:19:C", ECHO: "bb:20:C", GND: "bb:21:C" }, props: { distanceCm: 48 } },
          { id: "bz1", type: "buzzer", pins: { 1: "bb:25:C", 2: "bb:27:C" }, props: {} }
        ],
        wires: [
          ...powerWires(), ...alarm.wires,
          { id: "svG", a: "bb:12:A", b: "rail:top:-:12", color: "#111827" },
          { id: "svV", a: "bb:13:A", b: "rail:top:+:13", color: "#ef4444" },
          { id: "svS", a: "bb:14:A", b: "mcu:D10", color: "#f97316" },
          { id: "usV", a: "bb:18:A", b: "rail:top:+:18", color: "#ef4444" },
          { id: "usT", a: "bb:19:A", b: "mcu:D7", color: "#eab308" },
          { id: "usE", a: "bb:20:A", b: "mcu:D8", color: "#22c55e" },
          { id: "usG", a: "bb:21:A", b: "rail:top:-:21", color: "#111827" },
          { id: "bz1w", a: "bb:25:A", b: "mcu:D3", color: "#3b82f6" },
          { id: "bz2w", a: "bb:27:A", b: "rail:top:-:27", color: "#111827" }
        ]
      };
    }
  },
  fan: {
    id: "fan",
    name: "温控智能散热风扇",
    code: FAN_CODE,
    extras: { temperatureC: 26, baffleCm: 40, potWiper: {} },
    build() {
      const cool = ledChain("cool", "D4", 3, "blue");
      const warm = ledChain("warm", "D5", 8, "yellow");
      const hot = ledChain("hot", "D6", 13, "red");
      return {
        components: [
          ...cool.components, ...warm.components, ...hot.components,
          { id: "tp1", type: "temp", pins: { GND: "bb:19:C", VCC: "bb:20:C", OUT: "bb:21:C" }, props: { temperatureC: 26 } },
          { id: "fn1", type: "fan", pins: { GND: "bb:25:C", VCC: "bb:26:C", PWM: "bb:27:C" }, props: {} }
        ],
        wires: [
          ...powerWires(), ...cool.wires, ...warm.wires, ...hot.wires,
          { id: "tG", a: "bb:19:A", b: "rail:top:-:19", color: "#111827" },
          { id: "tV", a: "bb:20:A", b: "rail:top:+:20", color: "#ef4444" },
          { id: "tO", a: "bb:21:A", b: "mcu:A0", color: "#a855f7" },
          { id: "fG", a: "bb:25:A", b: "rail:top:-:25", color: "#111827" },
          { id: "fV", a: "bb:26:A", b: "rail:top:+:26", color: "#ef4444" },
          { id: "fP", a: "bb:27:A", b: "mcu:D9", color: "#38bdf8" }
        ]
      };
    }
  }
};

export function materializePreset(id) {
  const p = PRESETS[id] || PRESETS.traffic;
  const built = p.build();
  return {
    id: p.id,
    name: p.name,
    code: p.code,
    extras: JSON.parse(JSON.stringify(p.extras)),
    components: built.components.map((c, i) => ({
      ...c,
      x: 0, y: 0, rot: 0,
      snap: { ...c.pins },
      props: { ...(c.props || {}) }
    })),
    wires: built.wires.map((w) => ({ ...w }))
  };
}
