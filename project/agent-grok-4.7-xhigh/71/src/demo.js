import {
  createComp, createLayer, createOperator, createShapeItem, createField, createPin, createEffect, createEmitter, prop, key,
} from "./project.js";
import { rectPath } from "./geom.js";

function anim(p, keys) {
  p.a = true;
  p.k = keys.map((k) => key(k[0], k[1], k[2] || { in: "bezier", out: "bezier", ei: 40, eo: 40 }));
  p.v = keys[0][1];
  return p;
}

export function createDemoProject() {
  const W = 1920, H = 1080;
  const comp = createComp({
    name: "锻字",
    width: W, height: H, fps: 30, duration: 15, workStart: 0, workEnd: 15,
    bg: [0.045, 0.032, 0.026, 1],
  });
  comp.motionBlur = { enabled: true, shutterAngle: 180, shutterPhase: -90 };

  const bg = createLayer("shape", { name: "炉膛背景", position: [W / 2, H / 2] });
  bg.shapes = [createShapeItem("rect", { x: -W / 2, y: -H / 2, w: W, h: H })];
  bg.operators = [createOperator("fill", { color: [0.07, 0.045, 0.03, 1] })];
  bg.locked = true;

  const floor = createLayer("mesh", { name: "砧台", position: [W / 2, 820, 0], depth: 36, bevel: 3, color: [0.18, 0.16, 0.15, 1], metalness: 0.7, roughness: 0.45 });
  floor.mesh.paths = [rectPath(-520, -40, 1040, 80)];
  floor.mesh.source = "paths";
  floor.threeD = true;

  const glyph = createLayer("text", { name: "字形", content: "锻", size: 420, position: [W / 2, H / 2 + 40] });
  glyph.text.fill.v = [1.0, 0.72, 0.32, 1];
  glyph.text.trim = { start: prop(0), end: prop(0), offset: prop(0) };
  anim(glyph.text.trim.end, [[0.0, 18], [1.1, 40], [2.1, 68], [2.9, 100], [3.3, 100]]);
  anim(glyph.transform.opacity, [[0, 100], [3.35, 100], [3.7, 0]]);
  glyph.effects = [createEffect("glow")];
  glyph.effects[0].intensity.v = 1.6;
  glyph.effects[0].radius.v = 22;

  const solid = createLayer("mesh", {
    name: "字块",
    position: [W / 2, H / 2 + 20, 0],
    depth: 0.2,
    bevel: 5,
    color: [1.0, 0.45, 0.12, 1],
    metalness: 0.92,
    roughness: 0.22,
    emission: [1.4, 0.45, 0.08],
  });
  solid.mesh.source = "text";
  solid.mesh.textLayerId = glyph.id;
  solid.motionBlur = true;
  anim(solid.transform.opacity, [[0, 0], [3.25, 0], [3.55, 100]]);
  anim(solid.mesh.depth, [[3.3, 0.4], [4.4, 28], [5.6, 72], [15, 72]]);
  anim(solid.mesh.bevel, [[3.3, 0.5], [5.6, 7]]);
  anim(solid.material.emission, [
    [3.3, [1.8, 0.55, 0.08]],
    [6.2, [2.2, 0.7, 0.1]],
    [9.6, [1.6, 0.4, 0.06]],
    [12.4, [0.25, 0.06, 0.02]],
    [15, [0.04, 0.02, 0.01]],
  ]);
  anim(solid.material.color, [
    [3.3, [1.0, 0.48, 0.12, 1]],
    [11.2, [0.95, 0.42, 0.14, 1]],
    [13.6, [0.62, 0.6, 0.56, 1]],
    [15, [0.58, 0.57, 0.54, 1]],
  ]);
  anim(solid.material.roughness, [[3.3, 0.18], [12.0, 0.2], [15, 0.32]]);
  solid.mesh.pins = [
    createPin(-70, -40, 36),
    createPin(80, -20, 36),
    createPin(-20, 90, 36),
    createPin(40, 30, 36),
  ];
  const hit = (t, dx, dy) => {
    anim(solid.mesh.pins[3].position, [
      [t - 0.18, [40, 30, 36]],
      [t, [40 + dx, 30 + dy, 18]],
      [t + 0.22, [40 + dx * 0.35, 30 + dy * 0.35, 30]],
      [t + 0.55, [40, 30, 36]],
    ]);
  };
  hit(6.55, 18, 26);
  // additional hits via bend
  anim(solid.mesh.bend, [[6.4, 0], [6.55, 10], [6.85, 2], [8.15, 0], [8.32, -12], [8.6, -3], [9.75, 0], [9.92, 14], [10.25, 3], [11.2, 0]]);
  anim(solid.mesh.twist, [[6.5, 0], [6.6, 6], [7.0, 0], [8.3, -5], [8.7, 0], [9.9, 7], [10.3, 0]]);
  anim(solid.transform.scale, [[6.5, [100, 100, 100]], [6.58, [108, 86, 110]], [6.9, [100, 100, 100]], [8.28, [100, 100, 100]], [8.36, [94, 112, 108]], [8.7, [100, 100, 100]], [9.88, [100, 100, 100]], [9.96, [110, 88, 112]], [10.3, [100, 100, 100]]]);

  const hammer = createLayer("mesh", {
    name: "锻锤",
    position: [W / 2 + 40, 120, 80],
    depth: 50,
    bevel: 4,
    color: [0.25, 0.24, 0.23, 1],
    metalness: 0.8,
    roughness: 0.35,
  });
  hammer.mesh.paths = [rectPath(-70, -28, 140, 56), rectPath(-16, 28, 32, 150)];
  hammer.motionBlur = true;
  hammer.transform.rotation.v = -18;
  anim(hammer.transform.position, [
    [5.7, [W / 2 + 220, 80, 120]],
    [6.15, [W / 2 + 160, 40, 140]],
    [6.42, [W / 2 + 90, 180, 90]],
    [6.55, [W / 2 + 30, 430, 40]],
    [6.78, [W / 2 + 80, 260, 80]],
    [7.3, [W / 2 + 240, 90, 130]],
    [7.85, [W / 2 + 200, 50, 140]],
    [8.12, [W / 2 + 70, 190, 90]],
    [8.32, [W / 2 + 10, 450, 36]],
    [8.55, [W / 2 + 90, 250, 80]],
    [9.15, [W / 2 + 250, 70, 140]],
    [9.5, [W / 2 + 180, 40, 150]],
    [9.75, [W / 2 + 60, 200, 90]],
    [9.92, [W / 2 + 20, 440, 34]],
    [10.2, [W / 2 + 70, 280, 80]],
    [11.1, [W / 2 + 420, -40, 180]],
    [15, [W / 2 + 520, -80, 200]],
  ]);
  anim(hammer.transform.rotation, [
    [5.7, -28], [6.42, -8], [6.55, 12], [6.8, -6], [8.12, -4], [8.32, 14], [9.75, -2], [9.92, 16], [11.1, -40],
  ]);
  anim(hammer.transform.opacity, [[0, 0], [5.55, 0], [5.8, 100], [11.3, 100], [11.8, 0]]);

  const sparks = createLayer("particles", { name: "火星", position: [0, 0, 0] });
  sparks.particles.emitters = [createEmitter({ kind: "surface", layerId: solid.id })];
  sparks.particles.collideLayerIds = [solid.id, floor.id];
  sparks.particles.seed = 21;
  sparks.particles.rate.v = 0;
  anim(sparks.particles.rate, [
    [6.5, 0], [6.55, 420], [6.85, 40], [8.28, 20], [8.32, 480], [8.6, 30], [9.88, 20], [9.92, 520], [10.25, 20], [11.4, 0],
  ]);
  sparks.particles.speed.v = 260;
  sparks.particles.life.v = 0.9;
  sparks.particles.drag.v = 0.55;
  sparks.particles.gravity.v = [0, 680, 40];
  sparks.particles.size0.v = 14;
  sparks.particles.size1.v = 2.2;
  sparks.particles.color0.v = [1, 0.82, 0.35, 1];
  sparks.particles.color1.v = [0.7, 0.12, 0.02, 0];
  sparks.particles.secondary = { enabled: true, count: 5, speed: 90 };
  sparks.particles.trail.enabled = true;

  const field = createField("vortex");
  field.name = "热流场";
  field.position.v = [W / 2, H / 2, 0];
  field.radius.v = 360;
  field.strength.v = 0.35;
  sparks.particles.fieldIds = [field.id];
  solid.mesh.fieldIds = [];

  const cam = createLayer("camera", { name: "摄像机", position: [W / 2, H / 2 - 20, 1280], target: [W / 2, H / 2, 0], fov: 36, focus: 1280, aperture: 0.15 });
  anim(cam.transform.position, [
    [0, [W / 2, H / 2 + 40, 980]],
    [3.2, [W / 2 - 40, H / 2 + 10, 1100]],
    [5.6, [W / 2 + 80, H / 2 - 30, 1240]],
    [6.55, [W / 2 + 40, H / 2 + 20, 1080]],
    [8.32, [W / 2 - 30, H / 2 + 10, 1060]],
    [9.92, [W / 2 + 20, H / 2 + 30, 1040]],
    [12.2, [W / 2, H / 2 - 10, 1320]],
    [15, [W / 2, H / 2 - 10, 1360]],
  ]);
  anim(cam.camera.aperture, [[0, 0.05], [6.5, 0.35], [10.2, 0.4], [13.5, 0.08], [15, 0.02]]);
  anim(cam.camera.focus, [[0, 980], [5.6, 1240], [10, 1060], [15, 1360]]);

  const keyL = createLayer("light", { name: "主光", kind: "point", position: [620, 220, 740], intensity: 2.1, color: [1, 0.78, 0.5], shadows: true });
  anim(keyL.light.intensity, [[0, 1.2], [3.4, 2.4], [6.55, 3.2], [11.5, 1.8], [15, 1.3]]);
  anim(keyL.light.color, [[0, [1, 0.7, 0.4]], [11.2, [1, 0.75, 0.5]], [15, [0.85, 0.88, 0.95]]]);
  const fill = createLayer("light", { name: "补光", kind: "directional", position: [1400, 200, 400], intensity: 0.55, color: [0.45, 0.55, 0.75], shadows: false });
  fill.light.direction.v = [0.4, 0.5, -0.7];

  const ctrl = createLayer("null", { name: "控制器", position: [160, 160] });
  ctrl.transform.rotation.v = 0;
  anim(ctrl.transform.rotation, [[0, 0], [15, 12]]);
  solid.material.metalness.ee = true;
  solid.material.metalness.e = "linear(time, 3.3, 5.6, 0.35, 0.92)";

  const fire = createLayer("audio", { name: "炉鸣", wave: "sawtooth", freq: 62, gain: 0.05, noise: 0.4 });
  fire.audio.filter.v = 420;
  fire.audio.notes = [{ t: 0, dur: 15, freq: 58 }];
  fire.inPoint = 0; fire.outPoint = 15;

  const hits = createLayer("audio", { name: "锤击", wave: "square", freq: 90, gain: 0.28 });
  hits.audio.attack.v = 0.002;
  hits.audio.decay.v = 0.12;
  hits.audio.sustain.v = 0.05;
  hits.audio.release.v = 0.18;
  hits.audio.filter.v = 900;
  hits.audio.notes = [
    { t: 6.55, dur: 0.16, freq: 78 },
    { t: 8.32, dur: 0.16, freq: 72 },
    { t: 9.92, dur: 0.18, freq: 68 },
  ];

  const writeSfx = createLayer("audio", { name: "写笔", wave: "triangle", freq: 520, gain: 0.06 });
  writeSfx.audio.notes = [
    { t: 0.2, dur: 0.18, freq: 640 },
    { t: 0.7, dur: 0.18, freq: 580 },
    { t: 1.2, dur: 0.18, freq: 700 },
    { t: 1.8, dur: 0.2, freq: 620 },
    { t: 2.4, dur: 0.22, freq: 540 },
  ];

  const cool = createLayer("audio", { name: "冷却", wave: "sine", freq: 240, gain: 0.05 });
  cool.audio.notes = [{ t: 11.4, dur: 3.2, freq: 196 }];

  const adj = createLayer("adjustment", { name: "成片调色", position: [W / 2, H / 2] });
  adj.effects = [createEffect("hsl")];
  adj.effects[0].sat.v = 8;
  adj.effects[0].light.v = -2;
  adj.inPoint = 0; adj.outPoint = 15;

  for (const ly of [bg, floor, glyph, solid, hammer, sparks, cam, keyL, fill, ctrl, fire, hits, writeSfx, cool, adj]) {
    ly.outPoint = 15;
  }

  // paint order: first = top in AE; we store top-first
  comp.layers = [adj, hammer, sparks, solid, glyph, floor, cam, keyL, fill, ctrl, fire, hits, writeSfx, cool, bg];

  const nodes = {
    nodes: [
      { id: "n_text", type: "text", name: "文字轮廓", x: 40, y: 60, params: { content: "锻", size: 180 } },
      { id: "n_trim", type: "trim", name: "修剪路径", x: 240, y: 60, params: { start: 0, end: 100, offset: 0 } },
      { id: "n_ext", type: "extrude", name: "挤出", x: 450, y: 60, params: { depth: 72, bevel: 6 } },
      { id: "n_disp", type: "display", name: "显示", x: 660, y: 40, params: {} },
      { id: "n_emit", type: "emit", name: "发射", x: 660, y: 140, params: {} },
    ],
    edges: [
      { from: "n_text", fromPort: "path", to: "n_trim", toPort: "path" },
      { from: "n_trim", fromPort: "path", to: "n_ext", toPort: "path" },
      { from: "n_ext", fromPort: "mesh", to: "n_disp", toPort: "geom" },
      { from: "n_ext", fromPort: "mesh", to: "n_emit", toPort: "geom" },
    ],
    groups: [],
  };

  return {
    name: "锻字示例",
    comps: [comp],
    activeCompId: comp.id,
    fields: [field],
    nodes,
    fonts: { family: "Noto Sans SC", range: "ASCII、拉丁补充、常用标点、GB2312 汉字（6763 字）" },
    time: 0,
    selection: [solid.id],
    demo: true,
  };
}
