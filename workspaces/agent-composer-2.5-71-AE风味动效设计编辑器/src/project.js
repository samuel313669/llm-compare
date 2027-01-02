import { uid, clone, hexToRgb } from "./math.js";
import { rectPath, ellipsePath } from "./geom.js";

export const LAYER_TYPES = {
  shape: "形状",
  text: "文字",
  null: "空对象",
  adjustment: "调整",
  precomp: "预合成",
  camera: "摄像机",
  light: "灯光",
  mesh: "三维几何",
  particles: "粒子",
  audio: "音色",
};

export function prop(value, extra = {}) {
  return { v: clone(value), a: false, k: [], e: "", ee: false, ...extra };
}

export function key(t, value, extra = {}) {
  return {
    t,
    v: clone(value),
    in: extra.in || "bezier",
    out: extra.out || "bezier",
    ei: extra.ei ?? 33.3,
    eo: extra.eo ?? 33.3,
    si: extra.si || null,
    so: extra.so || null,
    hold: extra.hold || false,
  };
}

export function defaultTransform(three = false) {
  return {
    anchor: prop(three ? [0, 0, 0] : [0, 0]),
    position: prop(three ? [0, 0, 0] : [0, 0]),
    scale: prop(three ? [100, 100, 100] : [100, 100]),
    rotation: prop(0),
    rotationX: prop(0),
    rotationY: prop(0),
    opacity: prop(100),
  };
}

export function createComp(opts = {}) {
  return {
    id: opts.id || uid("comp"),
    name: opts.name || "合成",
    width: opts.width ?? 1920,
    height: opts.height ?? 1080,
    fps: opts.fps ?? 30,
    duration: opts.duration ?? 10,
    workStart: opts.workStart ?? 0,
    workEnd: opts.workEnd ?? (opts.duration ?? 10),
    bg: opts.bg || [0.06, 0.05, 0.045, 1],
    motionBlur: { enabled: false, shutterAngle: 180, shutterPhase: -90 },
    layers: opts.layers || [],
  };
}

export function createShapeItem(kind, extra = {}) {
  if (kind === "rect") {
    return {
      id: uid("sh"),
      kind: "rect",
      name: extra.name || "矩形",
      x: prop(extra.x ?? -80),
      y: prop(extra.y ?? -50),
      w: prop(extra.w ?? 160),
      h: prop(extra.h ?? 100),
    };
  }
  if (kind === "ellipse") {
    return {
      id: uid("sh"),
      kind: "ellipse",
      name: extra.name || "椭圆",
      x: prop(extra.x ?? 0),
      y: prop(extra.y ?? 0),
      rx: prop(extra.rx ?? 80),
      ry: prop(extra.ry ?? 50),
    };
  }
  return {
    id: uid("sh"),
    kind: "path",
    name: extra.name || "路径",
    path: extra.path || { closed: true, verts: [] },
    morph: extra.morph || null,
  };
}

export function createOperator(kind, extra = {}) {
  const base = { id: uid("op"), kind, name: extra.name || kind, enabled: true };
  if (kind === "trim") return { ...base, start: prop(0), end: prop(100), offset: prop(0), mode: "simultaneous" };
  if (kind === "repeater") {
    return {
      ...base,
      copies: prop(3),
      offset: prop(0),
      anchor: prop([0, 0]),
      position: prop([120, 0]),
      rotation: prop(0),
      scale: prop([100, 100]),
      startOpacity: prop(100),
      endOpacity: prop(100),
    };
  }
  if (kind === "boolean") return { ...base, op: extra.op || "union" };
  if (kind === "fill") return { ...base, color: prop(extra.color || [0.92, 0.78, 0.42, 1]) };
  if (kind === "stroke") return { ...base, color: prop(extra.color || [0.95, 0.9, 0.8, 1]), width: prop(extra.width ?? 4) };
  if (kind === "merge") return { ...base };
  return base;
}

export function createLayer(type, opts = {}) {
  const three = type === "mesh" || type === "camera" || type === "light" || type === "particles" || !!opts.threeD;
  const layer = {
    id: opts.id || uid("ly"),
    name: opts.name || LAYER_TYPES[type] || type,
    type,
    visible: true,
    locked: false,
    solo: false,
    inPoint: opts.inPoint ?? 0,
    outPoint: opts.outPoint ?? 1e9,
    startTime: opts.startTime ?? 0,
    parentId: opts.parentId || null,
    threeD: three,
    motionBlur: false,
    blendMode: "normal",
    castShadow: true,
    receiveShadow: true,
    transform: defaultTransform(three),
    masks: [],
    effects: [],
    trackMatte: { type: "none", invert: false },
    expressionsNote: "",
  };
  layer.transform.position.v = opts.position || (three ? [960, 540, 0] : [960, 540]);
  if (type === "shape") {
    layer.shapes = opts.shapes || [createShapeItem("rect")];
    layer.operators = opts.operators || [createOperator("fill"), createOperator("stroke", { width: 0 })];
    layer.operators[1].width.v = 0;
  }
  if (type === "text") {
    layer.text = {
      content: opts.content || "文字",
      font: opts.font || "Noto Sans SC",
      size: prop(opts.size ?? 120),
      leading: prop(opts.leading ?? 140),
      tracking: prop(opts.tracking ?? 0),
      align: opts.align || "center",
      fill: prop(opts.fill || [0.95, 0.9, 0.82, 1]),
      animator: {
        enabled: false,
        basedOn: "chars",
        start: prop(0),
        end: prop(100),
        offset: prop(0),
        softness: prop(20),
        position: prop([0, 0]),
        rotation: prop(0),
        scale: prop([100, 100]),
        opacity: prop(100),
      },
    };
  }
  if (type === "mesh") {
    layer.mesh = {
      source: opts.source || "paths",
      paths: opts.paths || [rectPath(-80, -50, 160, 100)],
      textLayerId: opts.textLayerId || null,
      shapeLayerId: opts.shapeLayerId || null,
      depth: prop(opts.depth ?? 40),
      bevel: prop(opts.bevel ?? 4),
      bend: prop(0),
      twist: prop(0),
      pins: opts.pins || [],
      fieldIds: opts.fieldIds || [],
    };
    layer.material = {
      color: prop(opts.color || [0.72, 0.7, 0.66, 1]),
      metalness: prop(opts.metalness ?? 0.85),
      roughness: prop(opts.roughness ?? 0.28),
      emission: prop(opts.emission || [0, 0, 0]),
      opacity: prop(1),
    };
  }
  if (type === "camera") {
    layer.camera = {
      target: prop(opts.target || [960, 540, 0]),
      fov: prop(opts.fov ?? 39.6),
      focus: prop(opts.focus ?? 1200),
      aperture: prop(opts.aperture ?? 0),
    };
    layer.transform.position.v = opts.position || [960, 540, 1400];
  }
  if (type === "light") {
    layer.light = {
      kind: opts.kind || "point",
      color: prop(opts.color || [1, 0.92, 0.8]),
      intensity: prop(opts.intensity ?? 1.4),
      direction: prop(opts.direction || [-0.4, -0.7, -0.6]),
      shadows: opts.shadows !== false,
    };
    layer.transform.position.v = opts.position || [700, 280, 600];
  }
  if (type === "particles") {
    layer.particles = {
      emitters: opts.emitters || [createEmitter()],
      rate: prop(opts.rate ?? 40),
      speed: prop(opts.speed ?? 180),
      life: prop(opts.life ?? 1.2),
      drag: prop(opts.drag ?? 0.4),
      seed: opts.seed ?? 7,
      gravity: prop(opts.gravity || [0, 420, 0]),
      wind: prop(opts.wind || [0, 0, 0]),
      attract: prop(0),
      attractPoint: prop([960, 540, 0]),
      size0: prop(6),
      size1: prop(1),
      color0: prop([1, 0.75, 0.25, 1]),
      color1: prop([0.4, 0.08, 0.02, 0]),
      trail: { enabled: true, length: prop(10), width: prop(2.2), fade: prop(0.7) },
      collide: true,
      bounce: prop(0.35),
      friction: prop(0.2),
      collideLayerIds: opts.collideLayerIds || [],
      fieldIds: opts.fieldIds || [],
      secondary: { enabled: false, count: 6, speed: 80 },
    };
  }
  if (type === "precomp") {
    layer.precompId = opts.precompId;
    layer.timeRemap = prop(0);
    layer.timeRemapEnabled = false;
    layer.collapse = false;
  }
  if (type === "audio") {
    layer.audio = {
      wave: opts.wave || "sine",
      freq: prop(opts.freq ?? 220),
      gain: prop(opts.gain ?? 0.2),
      attack: prop(0.01),
      decay: prop(0.2),
      sustain: prop(0.4),
      release: prop(0.25),
      noise: prop(opts.noise ?? 0),
      filter: prop(opts.filter ?? 1800),
      notes: opts.notes || [],
    };
  }
  if (type === "null") layer.transform.opacity.v = 0;
  if (opts.transform) Object.assign(layer.transform, opts.transform);
  return layer;
}

export function createEmitter(extra = {}) {
  return {
    id: uid("em"),
    kind: extra.kind || "point",
    position: extra.position || [0, 0, 0],
    layerId: extra.layerId || null,
    enabled: true,
  };
}

export function createMask(kind = "rect") {
  return {
    id: uid("mk"),
    kind,
    invert: false,
    feather: prop(0),
    opacity: prop(100),
    path: kind === "ellipse" ? ellipsePath(0, 0, 120, 80) : kind === "path" ? { closed: true, verts: [] } : rectPath(-120, -80, 240, 160),
    mode: "add",
  };
}

export function createEffect(kind) {
  const e = { id: uid("fx"), kind, enabled: true, name: kind };
  if (kind === "blur") e.radius = prop(8);
  if (kind === "glow") { e.radius = prop(16); e.intensity = prop(1.2); e.threshold = prop(0.55); e.color = prop([1, 0.7, 0.3]); }
  if (kind === "shadow") { e.offset = prop([8, 10]); e.radius = prop(12); e.opacity = prop(60); e.color = prop([0, 0, 0]); }
  if (kind === "hsl") { e.hue = prop(0); e.sat = prop(0); e.light = prop(0); }
  return e;
}

export function createField(kind = "falloff") {
  return {
    id: uid("fd"),
    name: kind === "noise" ? "噪声场" : kind === "vortex" ? "旋涡场" : "距离场",
    kind,
    position: prop([960, 540, 0]),
    radius: prop(280),
    strength: prop(1),
    falloff: prop(1.4),
    frequency: prop(0.012),
    axis: prop([0, 0, 1]),
  };
}

export function createPin(x, y, z = 0) {
  return {
    id: uid("pin"),
    rest: [x, y, z],
    position: prop([x, y, z]),
    rotation: prop(0),
    scale: prop(100),
  };
}

export function createEmptyProject() {
  const comp = createComp({ name: "合成 1", duration: 10, workEnd: 10 });
  return {
    name: "未命名工程",
    comps: [comp],
    activeCompId: comp.id,
    fields: [],
    nodes: { nodes: [], edges: [], groups: [] },
    fonts: {
      family: "Noto Sans SC",
      range: "ASCII、拉丁补充、常用标点、GB2312 汉字（6763 字）",
    },
    time: 0,
    selection: [],
  };
}

export function findComp(project, id) { return project.comps.find((c) => c.id === id); }
export function activeComp(project) { return findComp(project, project.activeCompId) || project.comps[0]; }
export function findLayer(comp, id) { return comp.layers.find((l) => l.id === id); }
export function layerByName(comp, name) { return comp.layers.find((l) => l.name === name); }

export function walkProps(obj, path, fn) {
  if (!obj || typeof obj !== "object") return;
  if (obj.v !== undefined && obj.k !== undefined && obj.a !== undefined) { fn(obj, path); return; }
  if (Array.isArray(obj)) { obj.forEach((x, i) => walkProps(x, `${path}[${i}]`, fn)); return; }
  for (const k of Object.keys(obj)) walkProps(obj[k], path ? `${path}.${k}` : k, fn);
}

export function getByPath(obj, path) {
  if (!path) return obj;
  const parts = path.replace(/\[(\d+)\]/g, ".$1").split(".").filter(Boolean);
  let cur = obj;
  for (const p of parts) { if (cur == null) return undefined; cur = cur[p]; }
  return cur;
}

export function serializeProject(project) {
  const { time, selection, ...rest } = project;
  return JSON.stringify({ ...rest, time: 0, selection: [] }, null, 2);
}

export function deserializeProject(text) {
  const p = JSON.parse(text);
  p.time = 0;
  p.selection = [];
  return p;
}

export { rectPath, ellipsePath, hexToRgb };
