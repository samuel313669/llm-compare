// WebGL2 3D Cyber-Space Graphics Engine + HiDPI 2D Tactical Telemetry Overlay
// Features:
// - 1024x1024 Directional Shadow Map FBO with 3x3 PCF soft shadows
// - Hardware-instanced WebGL2 multi-light & procedural micro-circuit shader
// - Deep multi-layer Protocol Strata below + Distant Network Clusters & moving data trains
// - Articulated multi-part 3D procedural models & continuous animations for all 6 Towers, 6 Enemies, and 3 Bosses
// - Per-entrance color-coded 3D route ribbons, changed-route preview ribbons, blocked-chokepoint 3D warning beacons
// - Crisp HiDPI 2D overlay for world-projected node status pills, HP/Shield/Status bars, Boss warnings, and virtual demo cursor

import {
  clamp,
  lerp,
  mat4Identity,
  mat4Copy,
  mat4Multiply,
  mat4Perspective,
  mat4Ortho,
  mat4LookAt,
  mat4Translate,
  mat4Scale,
  mat4RotateX,
  mat4RotateY,
  mat4RotateZ,
  mat4Invert,
  projectWorldToScreen,
  screenRayToPlaneY
} from '../math/vecMat.js';
import {
  TOWER_CATALOG,
  ITEM_CATALOG,
  ENEMY_CATALOG,
  BOSS_CATALOG
} from '../data/catalog.js';
import { CARDINAL_DIRS } from '../sim/gameState.js';
import { gridToWorld, worldToGrid } from '../sim/routing.js';
import {
  createBoxMesh,
  createCylinderMesh,
  createOctahedronMesh,
  createTorusMesh,
  createFlatRingMesh,
  createSectorMesh,
  createDomeMesh,
  createChevronMesh
} from './meshBuilder.js';

const SHADOW_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 3) in vec4 iMat0;
layout(location = 4) in vec4 iMat1;
layout(location = 5) in vec4 iMat2;
layout(location = 6) in vec4 iMat3;

uniform mat4 uLightVP;

void main() {
  mat4 model = mat4(iMat0, iMat1, iMat2, iMat3);
  gl_Position = uLightVP * (model * vec4(aPos, 1.0));
}
`;

const SHADOW_FS = `#version 300 es
precision highp float;
void main() {}
`;

const MAIN_VS = `#version 300 es
layout(location = 0) in vec3 aPos;
layout(location = 1) in vec3 aNormal;
layout(location = 2) in vec2 aUv;
layout(location = 3) in vec4 iMat0;
layout(location = 4) in vec4 iMat1;
layout(location = 5) in vec4 iMat2;
layout(location = 6) in vec4 iMat3;
layout(location = 7) in vec4 iColor;
layout(location = 8) in vec4 iProps;

uniform mat4 uViewProj;
uniform mat4 uLightVP;

out vec3 vWorldPos;
out vec3 vNormal;
out vec2 vUv;
out vec4 vColor;
out vec4 vProps;
out vec4 vShadowCoord;

void main() {
  mat4 model = mat4(iMat0, iMat1, iMat2, iMat3);
  vec4 wp = model * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;

  mat3 m3 = mat3(model);
  float det = determinant(m3);
  vNormal = abs(det) > 1e-6 ? normalize(transpose(inverse(m3)) * aNormal) : vec3(0.0, 1.0, 0.0);

  vUv = aUv;
  vColor = iColor;
  vProps = iProps;
  vShadowCoord = uLightVP * wp;
  gl_Position = uViewProj * wp;
}
`;

const MAIN_FS = `#version 300 es
precision highp float;

in vec3 vWorldPos;
in vec3 vNormal;
in vec2 vUv;
in vec4 vColor;
in vec4 vProps;
in vec4 vShadowCoord;

uniform vec3 uCamPos;
uniform vec3 uLightDir;
uniform vec3 uFogColor;
uniform float uTime;
uniform float uTransparentPass;
uniform sampler2D uShadowMap;

out vec4 outColor;

float sampleShadow(vec4 sc, float ndotl) {
  vec3 proj = sc.xyz / max(sc.w, 0.0001);
  proj = proj * 0.5 + 0.5;
  if (proj.x < 0.01 || proj.x > 0.99 || proj.y < 0.01 || proj.y > 0.99 || proj.z > 0.995) {
    return 1.0;
  }
  float bias = max(0.0035 * (1.0 - ndotl), 0.0014);
  vec2 texel = vec2(1.0 / 1024.0);
  float lit = 0.0;
  lit += (proj.z - bias <= texture(uShadowMap, proj.xy + vec2(-0.5, -0.5) * texel).r) ? 1.0 : 0.0;
  lit += (proj.z - bias <= texture(uShadowMap, proj.xy + vec2( 0.5, -0.5) * texel).r) ? 1.0 : 0.0;
  lit += (proj.z - bias <= texture(uShadowMap, proj.xy + vec2(-0.5,  0.5) * texel).r) ? 1.0 : 0.0;
  lit += (proj.z - bias <= texture(uShadowMap, proj.xy + vec2( 0.5,  0.5) * texel).r) ? 1.0 : 0.0;
  return mix(0.45, 1.0, lit * 0.25);
}

void main() {
  vec3 N = normalize(vNormal);
  vec3 V = normalize(uCamPos - vWorldPos);
  vec3 L = normalize(uLightDir);

  vec3 baseCol = vColor.rgb;
  float alpha = vColor.a;
  float emissive = vProps.x;
  float pat = vProps.y;
  float specStrength = vProps.z;
  float param = vProps.w;

  // Procedural zoom-in surface micro-details
  if (pat > 0.5 && pat < 1.5) {
    // 1: Standard Link fiber channel + micro circuit traces
    vec2 g = abs(fract(vWorldPos.xz * 4.0) - 0.5);
    float trace = smoothstep(0.045, 0.01, min(g.x, g.y));
    float edge = smoothstep(0.40, 0.48, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
    float pulse = 0.5 + 0.5 * sin(uTime * 3.5 - (vWorldPos.x + vWorldPos.z) * 2.2);
    baseCol += vec3(0.04, 0.16, 0.28) * trace * (0.55 + 0.45 * pulse);
    baseCol += vec3(0.07, 0.24, 0.40) * edge;
  } else if (pat >= 1.5 && pat < 2.5) {
    // 2: Legacy Link / Protocol Downgrade hazard stripes + amber scanlines
    float stripe = step(0.5, fract((vWorldPos.x + vWorldPos.z) * 3.0 - uTime * 0.7));
    float border = smoothstep(0.38, 0.48, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
    baseCol = mix(baseCol * 0.76, baseCol * 1.35 + vec3(0.18, 0.09, 0.0), stripe * 0.65);
    baseCol += vec3(0.35, 0.20, 0.03) * border;
    emissive += 0.16 * stripe;
  } else if (pat >= 2.5 && pat < 3.5) {
    // 3: Elevated Device Platform socket ring & cooling louvers
    vec2 c = vUv - 0.5;
    float r = length(c);
    float ring = smoothstep(0.03, 0.008, abs(r - 0.31));
    float vents = step(0.55, fract(vUv.y * 12.0)) * step(0.35, abs(c.x));
    float corner = step(0.41, abs(c.x)) * step(0.41, abs(c.y));
    baseCol += vec3(0.09, 0.32, 0.48) * ring;
    baseCol *= (1.0 - 0.22 * vents);
    baseCol += vec3(0.15, 0.65, 0.88) * corner;
    emissive += 0.22 * (ring + corner);
  } else if (pat >= 3.5 && pat < 4.5) {
    // 4: Exchange Node 4-way optical cross-bus & router core ring
    vec2 c = vUv - 0.5;
    float r = length(c);
    float crossBus = smoothstep(0.08, 0.03, min(abs(c.x), abs(c.y)));
    float ring = smoothstep(0.035, 0.01, abs(r - 0.28));
    baseCol += vColor.rgb * 0.55 * (crossBus * 0.5 + ring);
    emissive += 0.25 * ring;
  } else if (pat >= 4.5 && pat < 5.5) {
    // 5: Holographic Shield / Forcefield / Sector Cone
    float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 1.75);
    vec2 h = abs(fract(vUv * vec2(10.0, 6.0) + vec2(0.0, -uTime * 0.45)) - 0.5);
    float hexLine = smoothstep(0.08, 0.015, min(h.x, h.y));
    alpha = clamp(alpha * (0.38 + 0.85 * fresnel + 0.42 * hexLine), 0.05, 0.96);
    baseCol += vec3(0.28) * hexLine + baseCol * fresnel * 0.7;
    emissive += 0.55;
  } else if (pat >= 5.5 && pat < 6.5) {
    // 6: High-speed Public Internet Stream / Deep Protocol Grid
    float lane = sin(vWorldPos.z * 14.0) * 0.5 + 0.5;
    float packet = smoothstep(0.65, 0.98, sin(vWorldPos.x * 2.6 - uTime * (4.5 + param) + lane * 4.0));
    vec2 pg = abs(fract(vWorldPos.xz * 0.5) - 0.5);
    float gridLine = smoothstep(0.04, 0.008, min(pg.x, pg.y));
    baseCol += baseCol * packet * 1.1 + baseCol * gridLine * 0.65;
    emissive += packet * 0.55 + gridLine * 0.3;
  } else {
    // 0: Beveled armor panel seam highlight
    float seam = smoothstep(0.43, 0.495, max(abs(vUv.x - 0.5), abs(vUv.y - 0.5)));
    baseCol += baseCol * seam * 0.22;
  }

  float ndotl = max(dot(N, L), 0.0);
  float shadow = uTransparentPass > 0.5 ? 1.0 : sampleShadow(vShadowCoord, ndotl);

  // Hemisphere sky/abyss ambient + cool rim light
  vec3 hemi = mix(vec3(0.11, 0.16, 0.28), vec3(0.36, 0.46, 0.62), N.y * 0.5 + 0.5);
  vec3 rimDir = normalize(vec3(-L.x, 0.35, -L.z));
  float rim = pow(max(dot(N, rimDir), 0.0), 2.0) * 0.28;

  vec3 H = normalize(L + V);
  float spec = pow(max(dot(N, H), 0.0), 28.0) * specStrength * shadow;

  vec3 lit = baseCol * (hemi + ndotl * 0.88 * shadow + rim) + vec3(spec) + baseCol * emissive;

  // Atmospheric depth fog blending into deep cyber space
  float dist = length(uCamPos - vWorldPos);
  float fogT = clamp((dist - 20.0) / 42.0, 0.0, 0.78);
  lit = mix(lit, uFogColor, fogT);

  // Subtle ACES-like filmic roll-off for vivid emissives without harsh clipping
  lit = lit / (vec3(1.0) + lit * 0.18);
  outColor = vec4(lit, alpha);
}
`;

function compileProgram(gl, vsSrc, fsSrc) {
  const compile = (type, src) => {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const info = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error(`WebGL2 Shader compile error: ${info}`);
    }
    return sh;
  };
  const vs = compile(gl.VERTEX_SHADER, vsSrc);
  const fs = compile(gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    throw new Error(`WebGL2 Program link error: ${gl.getProgramInfoLog(prog)}`);
  }
  return prog;
}

function hexToRgb(hex) {
  if (!hex || hex[0] !== '#') return [0.5, 0.8, 1.0];
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

const INSTANCE_FLOATS = 24;

export class GlRenderer {
  constructor(glCanvas, overlayCanvas) {
    this.glCanvas = glCanvas;
    this.overlayCanvas = overlayCanvas;
    this.ctx2d = overlayCanvas.getContext('2d');

    const gl = glCanvas.getContext('webgl2', {
      antialias: true,
      alpha: false,
      depth: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true
    });
    if (!gl) {
      throw new Error('WebGL2 is required to run《网络安全攻防战》');
    }
    this.gl = gl;

    this.width = 1280;
    this.height = 720;
    this.dpr = 1;

    // Blender-style Orbit/Pan/Zoom Camera Rig
    this.camera = {
      target: [0, 0.05, 0.35],
      yaw: 0.0,
      pitch: 0.94,
      distance: 15.2,
      curTarget: [0, 0.05, 0.35],
      curYaw: 0.0,
      curPitch: 0.94,
      curDistance: 15.2,
      eye: [0, 12, 10],
      view: mat4Identity(),
      proj: mat4Identity(),
      viewProj: mat4Identity(),
      invViewProj: mat4Identity()
    };

    this.lightDir = [0.46, 0.84, 0.38];
    this.lightVP = mat4Identity();

    this.shadowProgram = compileProgram(gl, SHADOW_VS, SHADOW_FS);
    this.mainProgram = compileProgram(gl, MAIN_VS, MAIN_FS);
    this._cacheUniformLocations();
    this._initShadowFbo(1024);
    this._initMeshes();

    // Scratch matrices to avoid GC pressure
    this._m0 = mat4Identity();
    this._m1 = mat4Identity();
    this._m2 = mat4Identity();

    // Distant autonomous system cluster layout (deterministic)
    this.distantClusters = this._buildDistantClusters();

    this.virtualCursor = null; // { xNorm, yNorm, clicking, draggingLabel, draggingColor }
    this.resize();
  }

  _cacheUniformLocations() {
    const gl = this.gl;
    this.uShadow = {
      uLightVP: gl.getUniformLocation(this.shadowProgram, 'uLightVP')
    };
    this.uMain = {
      uViewProj: gl.getUniformLocation(this.mainProgram, 'uViewProj'),
      uLightVP: gl.getUniformLocation(this.mainProgram, 'uLightVP'),
      uCamPos: gl.getUniformLocation(this.mainProgram, 'uCamPos'),
      uLightDir: gl.getUniformLocation(this.mainProgram, 'uLightDir'),
      uFogColor: gl.getUniformLocation(this.mainProgram, 'uFogColor'),
      uTime: gl.getUniformLocation(this.mainProgram, 'uTime'),
      uTransparentPass: gl.getUniformLocation(this.mainProgram, 'uTransparentPass'),
      uShadowMap: gl.getUniformLocation(this.mainProgram, 'uShadowMap')
    };
  }

  _initShadowFbo(size) {
    const gl = this.gl;
    this.shadowSize = size;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(
      gl.TEXTURE_2D,
      0,
      gl.DEPTH_COMPONENT24,
      size,
      size,
      0,
      gl.DEPTH_COMPONENT,
      gl.UNSIGNED_INT,
      null
    );
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, tex, 0);
    gl.drawBuffers([gl.NONE]);
    gl.readBuffer(gl.NONE);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    this.shadowTex = tex;
    this.shadowFbo = fbo;
  }

  _initMeshes() {
    const raw = {
      box: createBoxMesh(1, 1, 1),
      octPrism: createCylinderMesh(0.5, 0.54, 1.0, 8),
      hexPrism: createCylinderMesh(0.5, 0.54, 1.0, 6),
      cylinder: createCylinderMesh(0.5, 0.5, 1.0, 16),
      cone: createCylinderMesh(0.04, 0.5, 1.0, 12),
      octa: createOctahedronMesh(0.5, 0.65, 0.5),
      torus: createTorusMesh(0.46, 0.055, 20, 8),
      flatRing: createFlatRingMesh(0.84, 1.0, 36),
      thinRing: createFlatRingMesh(0.93, 1.0, 36),
      sector: createSectorMesh(1.0, Math.acos(0.42), 22),
      sectorWide: createSectorMesh(1.0, Math.acos(0.34), 24),
      dome: createDomeMesh(1.0, 10, 5),
      chevron: createChevronMesh(0.34, 0.38)
    };

    this.meshes = {};
    const gl = this.gl;

    for (const [name, data] of Object.entries(raw)) {
      const vao = gl.createVertexArray();
      gl.bindVertexArray(vao);

      const posBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, posBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.positions, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);

      const normBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, normBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.normals, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(1);
      gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);

      const uvBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, uvBuf);
      gl.bufferData(gl.ARRAY_BUFFER, data.uvs, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(2);
      gl.vertexAttribPointer(2, 2, gl.FLOAT, false, 0, 0);

      const idxBuf = gl.createBuffer();
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idxBuf);
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, data.indices, gl.STATIC_DRAW);

      const instBuf = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, instBuf);
      gl.bufferData(gl.ARRAY_BUFFER, 256 * INSTANCE_FLOATS * 4, gl.DYNAMIC_DRAW);

      const stride = INSTANCE_FLOATS * 4;
      for (let loc = 3; loc <= 8; loc++) {
        gl.enableVertexAttribArray(loc);
        gl.vertexAttribPointer(loc, 4, gl.FLOAT, false, stride, (loc - 3) * 16);
        gl.vertexAttribDivisor(loc, 1);
      }

      this.meshes[name] = {
        vao,
        instBuf,
        indexCount: data.indices.length,
        opaque: new Float32Array(256 * INSTANCE_FLOATS),
        opaqueCount: 0,
        shadow: new Float32Array(256 * INSTANCE_FLOATS),
        shadowCount: 0,
        trans: new Float32Array(256 * INSTANCE_FLOATS),
        transCount: 0
      };
    }
    gl.bindVertexArray(null);
  }

  _buildDistantClusters() {
    const clusters = [];
    const count = 14;
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + 0.22;
      const rad = 20 + (i % 3) * 5.5;
      const cx = Math.cos(ang) * rad;
      const cz = Math.sin(ang) * rad - 1.5;
      const cy = -1.6 - (i % 4) * 0.9;
      clusters.push({
        pos: [cx, cy, cz],
        height: 2.2 + (i % 3) * 1.4,
        width: 1.1 + (i % 2) * 0.65,
        phase: i * 0.8
      });
    }
    return clusters;
  }

  resize() {
    const rect = this.glCanvas.getBoundingClientRect();
    const cssW = Math.max(320, Math.round(rect.width || window.innerWidth || 1280));
    const cssH = Math.max(240, Math.round(rect.height || window.innerHeight || 720));
    const rawDpr = window.devicePixelRatio || 1;
    const dpr = cssW >= 2200 ? 1.0 : clamp(rawDpr, 1, 1.5);

    this.width = cssW;
    this.height = cssH;
    this.dpr = dpr;

    const pw = Math.round(cssW * dpr);
    const ph = Math.round(cssH * dpr);

    if (this.glCanvas.width !== pw || this.glCanvas.height !== ph) {
      this.glCanvas.width = pw;
      this.glCanvas.height = ph;
    }
    if (this.overlayCanvas.width !== pw || this.overlayCanvas.height !== ph) {
      this.overlayCanvas.width = pw;
      this.overlayCanvas.height = ph;
    }
  }

  resetCamera() {
    const aspect = this.width / (this.height || 1);
    const baseDist = aspect < 1.35 ? 19.2 : aspect < 1.6 ? 17.2 : 16.4;
    this.camera.target = [0, 0.0, 0.85];
    this.camera.yaw = 0.0;
    this.camera.pitch = 0.91;
    this.camera.distance = baseDist;
  }

  snapCameraImmediate() {
    this.camera.curTarget = [...this.camera.target];
    this.camera.curYaw = this.camera.yaw;
    this.camera.curPitch = this.camera.pitch;
    this.camera.curDistance = this.camera.distance;
  }

  orbitCamera(deltaX, deltaY) {
    this.camera.yaw -= deltaX * 0.0065;
    this.camera.pitch = clamp(this.camera.pitch + deltaY * 0.0055, 0.36, 1.44);
  }

  panCamera(deltaX, deltaY) {
    const scale = this.camera.distance * 0.0014;
    const cy = Math.cos(this.camera.yaw);
    const sy = Math.sin(this.camera.yaw);
    // Right vector = [cy, 0, -sy], Forward on XZ = [-sy, 0, -cy]
    this.camera.target[0] = clamp(this.camera.target[0] - (cy * deltaX + sy * deltaY) * scale, -8.5, 8.5);
    this.camera.target[2] = clamp(this.camera.target[2] - (-sy * deltaX + cy * deltaY) * scale, -6.5, 6.8);
  }

  zoomCamera(wheelDeltaY) {
    const factor = wheelDeltaY > 0 ? 1.09 : 0.915;
    this.camera.distance = clamp(this.camera.distance * factor, 5.2, 26.0);
  }

  updateCameraMatrices(dt, instant = false) {
    const cam = this.camera;
    if (instant) {
      this.snapCameraImmediate();
    } else {
      const k = clamp(dt * 12, 0.05, 1);
      cam.curTarget[0] = lerp(cam.curTarget[0], cam.target[0], k);
      cam.curTarget[1] = lerp(cam.curTarget[1], cam.target[1], k);
      cam.curTarget[2] = lerp(cam.curTarget[2], cam.target[2], k);
      cam.curYaw = lerp(cam.curYaw, cam.yaw, k);
      cam.curPitch = lerp(cam.curPitch, cam.pitch, k);
      cam.curDistance = lerp(cam.curDistance, cam.distance, k);
    }

    const horiz = Math.cos(cam.curPitch) * cam.curDistance;
    const vert = Math.sin(cam.curPitch) * cam.curDistance;
    cam.eye[0] = cam.curTarget[0] + Math.sin(cam.curYaw) * horiz;
    cam.eye[1] = cam.curTarget[1] + vert;
    cam.eye[2] = cam.curTarget[2] + Math.cos(cam.curYaw) * horiz;

    const aspect = this.width / (this.height || 1);
    mat4Perspective((43 * Math.PI) / 180, aspect, 0.4, 95.0, cam.proj);
    mat4LookAt(cam.eye, cam.curTarget, [0, 1, 0], cam.view);
    mat4Multiply(cam.proj, cam.view, cam.viewProj);
    mat4Invert(cam.viewProj, cam.invViewProj);

    // Directional light shadow matrix covering battlefield
    const lEye = [this.lightDir[0] * 22, this.lightDir[1] * 22, this.lightDir[2] * 22];
    const lView = mat4LookAt(lEye, [0, 0, 0], [0, 1, 0]);
    const lProj = mat4Ortho(-10.2, 10.2, -8.2, 8.2, 2.0, 46.0);
    mat4Multiply(lProj, lView, this.lightVP);
  }

  pickWorldAtScreen(clientX, clientY, planeY = 0) {
    const rect = this.glCanvas.getBoundingClientRect();
    return screenRayToPlaneY(clientX, clientY, rect, this.camera.invViewProj, planeY);
  }

  pickSceneObject(clientX, clientY, game) {
    const rect = this.glCanvas.getBoundingClientRect();
    // 1. Check flying enemies at y = 1.65 first
    const hitAir = screenRayToPlaneY(clientX, clientY, rect, this.camera.invViewProj, 1.65);
    if (hitAir) {
      for (const e of game.enemies) {
        if (e.dead || !e.flying) continue;
        if (Math.hypot(e.pos[0] - hitAir[0], e.pos[2] - hitAir[2]) <= 0.55) {
          return { kind: 'enemy', enemy: e };
        }
      }
    }

    // 2. Check elevated platforms (y = 0.42) for platform towers & tiles
    const hitPlat = screenRayToPlaneY(clientX, clientY, rect, this.camera.invViewProj, 0.42);
    if (hitPlat) {
      for (const t of game.towers) {
        if (t.pos[1] > 0.25 && Math.hypot(t.pos[0] - hitPlat[0], t.pos[2] - hitPlat[2]) <= 0.52) {
          return { kind: 'tower', tower: t };
        }
      }
    }

    // 3. Check ground plane (y = 0.1) for ground towers, ground enemies/bosses, and tiles
    const hitGround = screenRayToPlaneY(clientX, clientY, rect, this.camera.invViewProj, 0.08);
    if (!hitGround) return null;

    for (const t of game.towers) {
      if (Math.hypot(t.pos[0] - hitGround[0], t.pos[2] - hitGround[2]) <= 0.5) {
        return { kind: 'tower', tower: t };
      }
    }

    let bestEnemy = null;
    let bestEnemyDist = 0.58;
    for (const e of game.enemies) {
      if (e.dead || e.flying) continue;
      const rad = e.isBoss ? 0.78 : 0.48;
      const d = Math.hypot(e.pos[0] - hitGround[0], e.pos[2] - hitGround[2]);
      if (d <= rad && d < bestEnemyDist) {
        bestEnemyDist = d;
        bestEnemy = e;
      }
    }
    if (bestEnemy) return { kind: 'enemy', enemy: bestEnemy };

    // Also check if pointer actually hovered a platform tile at y = 0.42
    if (hitPlat) {
      const gp = worldToGrid(game.mapDef, hitPlat[0], hitPlat[2]);
      const pt = game.getTile(gp.col, gp.row);
      if (pt && pt.type === 'P') {
        return { kind: 'tile', tile: pt, col: pt.col, row: pt.row };
      }
    }

    const g = worldToGrid(game.mapDef, hitGround[0], hitGround[2]);
    const tile = game.getTile(g.col, g.row);
    if (tile) {
      return { kind: 'tile', tile, col: tile.col, row: tile.row };
    }
    return null;
  }

  // =========================================================================
  // INSTANCE QUEUEING HELPERS
  // =========================================================================

  _clearBuckets() {
    for (const m of Object.values(this.meshes)) {
      m.opaqueCount = 0;
      m.shadowCount = 0;
      m.transCount = 0;
    }
  }

  _appendInstance(mesh, bucketName, countName, mat, r, g, b, a, emissive, pat, spec, param) {
    let arr = mesh[bucketName];
    const count = mesh[countName];
    const needed = (count + 1) * INSTANCE_FLOATS;
    if (needed > arr.length) {
      const grown = new Float32Array(arr.length * 2);
      grown.set(arr);
      arr = grown;
      mesh[bucketName] = grown;
    }
    const off = count * INSTANCE_FLOATS;
    arr.set(mat, off);
    arr[off + 16] = r;
    arr[off + 17] = g;
    arr[off + 18] = b;
    arr[off + 19] = a;
    arr[off + 20] = emissive;
    arr[off + 21] = pat;
    arr[off + 22] = spec;
    arr[off + 23] = param;
    mesh[countName] = count + 1;
  }

  pushOpaque(meshName, mat, rgb, opts = {}) {
    const mesh = this.meshes[meshName];
    if (!mesh) return;
    const emissive = opts.emissive ?? 0.0;
    const pat = opts.pat ?? 0.0;
    const spec = opts.spec ?? 0.35;
    const param = opts.param ?? 0.0;
    this._appendInstance(mesh, 'opaque', 'opaqueCount', mat, rgb[0], rgb[1], rgb[2], 1.0, emissive, pat, spec, param);
    if (opts.castShadow !== false) {
      this._appendInstance(mesh, 'shadow', 'shadowCount', mat, 1, 1, 1, 1, 0, 0, 0, 0);
    }
  }

  pushTrans(meshName, mat, rgb, alpha = 0.5, opts = {}) {
    const mesh = this.meshes[meshName];
    if (!mesh) return;
    const emissive = opts.emissive ?? 0.45;
    const pat = opts.pat ?? 0.0;
    const spec = opts.spec ?? 0.2;
    const param = opts.param ?? 0.0;
    this._appendInstance(mesh, 'trans', 'transCount', mat, rgb[0], rgb[1], rgb[2], alpha, emissive, pat, spec, param);
  }

  _trs(tx, ty, tz, sx, sy, sz, ry = 0, rx = 0, rz = 0) {
    const m = this._m0;
    mat4Identity(m);
    mat4Translate(m, tx, ty, tz, m);
    if (ry) mat4RotateY(m, ry, m);
    if (rx) mat4RotateX(m, rx, m);
    if (rz) mat4RotateZ(m, rz, m);
    mat4Scale(m, sx, sy, sz, m);
    return m;
  }

  _beamMat(from, to, thickness = 0.06) {
    const dx = to[0] - from[0];
    const dy = to[1] - from[1];
    const dz = to[2] - from[2];
    const len = Math.hypot(dx, dy, dz) || 0.001;
    const mx = (from[0] + to[0]) * 0.5;
    const my = (from[1] + to[1]) * 0.5;
    const mz = (from[2] + to[2]) * 0.5;
    const yaw = Math.atan2(dx, dz);
    const horiz = Math.hypot(dx, dz);
    const pitch = -Math.atan2(dy, horiz);
    return this._trs(mx, my, mz, thickness, thickness, len, yaw, pitch, 0);
  }

  // =========================================================================
  // FULL SCENE ASSEMBLY & RENDER PASSES
  // =========================================================================

  render(game, dt = 0.016, instantCamera = false) {
    this.resize();
    this.updateCameraMatrices(dt, instantCamera);
    this._clearBuckets();

    const t = game.simTime;
    this._assembleEnvironment(game, t);
    this._assembleBattlefieldTiles(game, t);
    this._assembleRoutesAndPreviews(game, t);
    this._assembleTowers(game, t);
    this._assembleEnemies(game, t);
    this._assembleEffectsAndProjectiles(game, t);

    this._executeGlPasses(game, t);
    this._renderOverlay2D(game);
  }

  _assembleEnvironment(game, t) {
    const theme = game.mapDef.theme;
    const pCol = theme.protocolColor;
    const cCol = theme.clusterColor;

    // 1. Deep Protocol Strata Lattice & Concentric Rings beneath the suspended battlefield (zero full-screen overdraw!)
    for (let i = -4; i <= 4; i++) {
      this.pushTrans('box', this._trs(i * 2.8, -3.2, 0, 0.045, 0.03, 22.0), pCol, 0.24, { emissive: 0.7 });
      this.pushTrans('box', this._trs(0, -3.2, i * 2.4, 24.0, 0.03, 0.045), pCol, 0.24, { emissive: 0.7 });
    }
    this.pushTrans('thinRing', this._trs(0, -3.18, 0, 9.5, 1, 9.5, t * 0.12), cCol, 0.28, { emissive: 0.85 });
    this.pushTrans('thinRing', this._trs(0, -6.2, 0, 14.5, 1, 14.5, -t * 0.08), pCol, 0.22, { emissive: 0.75 });

    // Vertical fiber uplinks from Exchange Nodes & Exits down into the deep Protocol Stack
    for (const n of game.mapDef.nodes) {
      const w = gridToWorld(game.mapDef, n.col, n.row, 0);
      this.pushTrans(
        'box',
        this._trs(w[0], -3.1, w[2], 0.08, 6.0, 0.08),
        pCol,
        0.32,
        { emissive: 0.7 }
      );
      const pulseY = -5.6 + ((t * 1.9 + n.col * 0.7) % 5.4);
      this.pushTrans(
        'octa',
        this._trs(w[0], pulseY, w[2], 0.16, 0.28, 0.16, t * 2),
        cCol,
        0.75,
        { emissive: 0.9 }
      );
    }

    // 2. Distant Autonomous-System Network Clusters & Inter-Cluster Data Traffic
    for (let i = 0; i < this.distantClusters.length; i++) {
      const cl = this.distantClusters[i];
      const bob = Math.sin(t * 0.8 + cl.phase) * 0.18;
      this.pushOpaque(
        'octPrism',
        this._trs(cl.pos[0], cl.pos[1] + bob, cl.pos[2], cl.width, cl.height, cl.width, cl.phase),
        [pCol[0] * 0.25, pCol[1] * 0.28, pCol[2] * 0.36],
        { emissive: 0.18, castShadow: false }
      );
      // Glowing beacon crown on distant cluster
      this.pushTrans(
        'flatRing',
        this._trs(cl.pos[0], cl.pos[1] + cl.height * 0.52 + bob, cl.pos[2], cl.width * 0.8, 1, cl.width * 0.8),
        cCol,
        0.48,
        { emissive: 0.85 }
      );

      // Connect adjacent distant clusters with light-bridges and moving data packets
      const nxt = this.distantClusters[(i + 1) % this.distantClusters.length];
      const pA = [cl.pos[0], cl.pos[1] + cl.height * 0.35, cl.pos[2]];
      const pB = [nxt.pos[0], nxt.pos[1] + nxt.height * 0.35, nxt.pos[2]];
      this.pushTrans('box', this._beamMat(pA, pB, 0.045), pCol, 0.18, { emissive: 0.6 });

      const prog = (t * 0.22 + i * 0.31) % 1.0;
      const px = lerp(pA[0], pB[0], prog);
      const py = lerp(pA[1], pB[1], prog);
      const pz = lerp(pA[2], pB[2], prog);
      this.pushTrans('box', this._trs(px, py, pz, 0.24, 0.12, 0.24, t), cCol, 0.82, { emissive: 1.0 });
    }
  }

  _assembleBattlefieldTiles(game, t) {
    const mapDef = game.mapDef;
    const style = mapDef.theme.ambientStyle;

    for (let r = 0; r < mapDef.rows; r++) {
      for (let c = 0; c < mapDef.cols; c++) {
        const tile = game.tiles[r][c];
        if (tile.raw === '.') continue;
        const w = gridToWorld(mapDef, c, r, 0);
        const wx = w[0], wz = w[2];

        // Under-deck structural support strut for every solid tile
        if (tile.type !== '~' && tile.type !== '=') {
          this.pushOpaque(
            'box',
            this._trs(wx, -0.32, wz, 0.86, 0.44, 0.86),
            [0.06, 0.09, 0.15],
            { castShadow: false }
          );
        }

        if (tile.type === 'L' || tile.type === 'O' || tile.type === 'ENT' || tile.type === 'EXIT') {
          const isLegacy = tile.type === 'O' || tile.downgradeTimer > 0;
          const deckColor = isLegacy
            ? [0.34, 0.21, 0.07]
            : style === 'industrial'
              ? [0.10, 0.16, 0.18]
              : [0.09, 0.14, 0.23];
          this.pushOpaque(
            'box',
            this._trs(wx, -0.05, wz, 0.96, 0.12, 0.96),
            deckColor,
            { pat: isLegacy ? 2 : 1, spec: 0.45, castShadow: false }
          );

          // Boss Lockdown / Blackhole visual on Links!
          if (tile.bossLockTimer > 0) {
            if (tile.bossLockKind === 'blackhole') {
              this.pushTrans(
                'torus',
                this._trs(wx, 0.22, wz, 0.85, 0.85, 0.85, t * 3.5, 0.35),
                [0.72, 0.30, 1.0],
                0.86,
                { emissive: 1.1 }
              );
              this.pushTrans(
                'octa',
                this._trs(wx, 0.34, wz, 0.38, 0.45, 0.38, -t * 4.0),
                [0.18, 0.04, 0.32],
                0.92,
                { emissive: 0.6 }
              );
            } else {
              // Zheying industrial crimson cyber-chains lockdown
              this.pushOpaque(
                'box',
                this._trs(wx, 0.18, wz, 0.88, 0.14, 0.16, Math.PI * 0.25),
                [0.95, 0.14, 0.32],
                { emissive: 0.75 }
              );
              this.pushOpaque(
                'box',
                this._trs(wx, 0.18, wz, 0.88, 0.14, 0.16, -Math.PI * 0.25),
                [0.95, 0.14, 0.32],
                { emissive: 0.75 }
              );
            }
          }
        } else if (tile.type === 'P') {
          // Elevated Octagonal Device Platform (y = 0.42 top)
          const platCol =
            style === 'industrial'
              ? [0.16, 0.23, 0.24]
              : style === 'backbone'
                ? [0.16, 0.18, 0.32]
                : [0.14, 0.21, 0.33];
          this.pushOpaque(
            'octPrism',
            this._trs(wx, 0.16, wz, 0.92, 0.52, 0.92),
            platCol,
            { pat: 3, spec: 0.55 }
          );
        } else if (tile.type === 'N') {
          // Exchange Node Junction Hub!
          const nodeBaseCol = tile.isolated
            ? [0.38, 0.12, 0.14]
            : tile.bypassCooldown > 0
              ? [0.34, 0.24, 0.08]
              : [0.09, 0.24, 0.30];
          this.pushOpaque(
            'box',
            this._trs(wx, -0.01, wz, 0.98, 0.18, 0.98),
            nodeBaseCol,
            { pat: 4, spec: 0.6, emissive: 0.16 }
          );

          const ringCol = tile.isolated
            ? [1.0, 0.28, 0.24]
            : tile.bypassCooldown > 0
              ? [1.0, 0.72, 0.2]
              : [0.22, 0.95, 0.75];
          this.pushTrans(
            'flatRing',
            this._trs(wx, 0.095, wz, 0.44, 1, 0.44, t * (tile.isolated ? -1.5 : 2.2)),
            ringCol,
            0.88,
            { emissive: 0.95 }
          );

          // Render physical lockdown corner shutters when Exchange Node is Isolated!
          if (tile.isolated) {
            for (let k = 0; k < 4; k++) {
              const a = (k * Math.PI) / 2;
              const ox = Math.sin(a) * 0.39;
              const oz = Math.cos(a) * 0.39;
              this.pushOpaque(
                'box',
                this._trs(wx + ox, 0.22, wz + oz, 0.36, 0.28, 0.09, a),
                [0.92, 0.32, 0.18],
                { emissive: 0.45 }
              );
            }
          }

          // Render Emergency Isolator item model if active on this node
          if (tile.isolatorItem) {
            const flash = tile.isolatorItem.hitFlash || 0;
            const col = [1.0, 0.58 + flash * 0.35, 0.18 + flash * 0.4];
            this.pushOpaque(
              'hexPrism',
              this._trs(wx, 0.34, wz, 0.52, 0.52, 0.52, t * 1.2),
              col,
              { emissive: 0.35 + flash * 0.5 }
            );
            this.pushTrans(
              'torus',
              this._trs(wx, 0.52, wz, 0.62, 0.62, 0.62, -t * 3.0, Math.PI * 0.5),
              [1.0, 0.75, 0.24],
              0.85,
              { emissive: 0.95 }
            );
          }
        } else if (tile.type === '#') {
          // Map-themed 3D Server / Infrastructure Obstacles!
          const seed = (c * 17 + r * 31) % 5;
          const h = 0.72 + seed * 0.22;
          const obsCol =
            style === 'industrial'
              ? [0.16, 0.19, 0.18]
              : style === 'backbone'
                ? [0.13, 0.14, 0.26]
                : [0.11, 0.16, 0.25];
          this.pushOpaque(
            seed % 2 === 0 ? 'box' : 'hexPrism',
            this._trs(wx, h * 0.5 - 0.08, wz, 0.78, h, 0.78),
            obsCol,
            { spec: 0.5, emissive: 0.06 }
          );
          // Blinking server rack LED band
          const ledCol =
            style === 'industrial'
              ? [0.95, 0.55, 0.16]
              : style === 'backbone'
                ? [0.55, 0.48, 1.0]
                : [0.2, 0.78, 1.0];
          this.pushOpaque(
            'box',
            this._trs(wx, h - 0.18, wz, 0.81, 0.06, 0.81),
            ledCol,
            { emissive: 0.85, castShadow: false }
          );
        } else if (tile.type === '~') {
          // Map 2: Rushing Public Internet Stream (公网干流)!
          this.pushTrans(
            'box',
            this._trs(wx, -0.18, wz, 1.02, 0.16, 0.94),
            [0.24, 0.56, 1.0],
            0.78,
            { pat: 6, emissive: 0.85, param: 3.5 }
          );
        } else if (tile.type === '=') {
          // Map 3: Central Physical Air-Gap Chasm (中央气隙) with perimeter isolation pylons!
          this.pushTrans(
            'box',
            this._trs(wx, -0.68, wz, 0.96, 0.06, 0.96),
            [0.95, 0.35, 0.12],
            0.26,
            { pat: 2, emissive: 0.55 }
          );
          if ((c === 5 || c === 9) && (r === 3 || r === 6)) {
            this.pushOpaque(
              'cylinder',
              this._trs(wx, 0.25, wz, 0.28, 1.1, 0.28),
              [0.28, 0.24, 0.18],
              { spec: 0.6 }
            );
            this.pushTrans(
              'torus',
              this._trs(wx, 0.76, wz, 0.44, 0.44, 0.44, t * 2, Math.PI * 0.5),
              [1.0, 0.52, 0.15],
              0.8,
              { emissive: 1.0 }
            );
          }
        }
      }
    }

    // Render 3D Entrance Portals & Core Vault Monuments
    for (const ent of mapDef.entrances) {
      const w = gridToWorld(mapDef, ent.col, ent.row, 0);
      this.pushOpaque('hexPrism', this._trs(w[0], 0.14, w[2], 0.86, 0.22, 0.86), [0.22, 0.10, 0.18]);
      this.pushTrans(
        'torus',
        this._trs(w[0], 0.62, w[2], 0.78, 0.78, 0.78, t * 1.8, Math.PI * 0.5),
        ent.rgb,
        0.88,
        { emissive: 1.0 }
      );
      this.pushTrans(
        'octa',
        this._trs(w[0], 0.62 + Math.sin(t * 3) * 0.06, w[2], 0.26, 0.36, 0.26, -t * 2.4),
        [1.0, 0.32, 0.48],
        0.88,
        { emissive: 1.1 }
      );
    }

    for (const ex of mapDef.exits) {
      const w = gridToWorld(mapDef, ex.col, ex.row, 0);
      const hpRatio = clamp(game.integrity / (game.maxIntegrity || 20), 0, 1);
      const coreCol = hpRatio > 0.4 ? ex.rgb : [1.0, 0.28, 0.36];

      this.pushOpaque('octPrism', this._trs(w[0], 0.16, w[2], 0.96, 0.26, 0.96), [0.14, 0.22, 0.32]);
      this.pushOpaque(
        'octa',
        this._trs(w[0], 0.74 + Math.sin(t * 2.2) * 0.07, w[2], 0.46, 0.68, 0.46, t * 1.1),
        coreCol,
        { emissive: 0.75, spec: 0.9 }
      );
      this.pushTrans(
        'torus',
        this._trs(w[0], 0.74, w[2], 0.96, 0.96, 0.96, t * 1.5, 0.45),
        coreCol,
        0.82,
        { emissive: 1.0 }
      );
      this.pushTrans(
        'torus',
        this._trs(w[0], 0.74, w[2], 0.76, 0.76, 0.76, -t * 2.1, -0.55),
        [0.25, 0.95, 1.0],
        0.72,
        { emissive: 0.95 }
      );
    }

    // Ambient normal business traffic micro-packets streaming smoothly along active routes!
    for (const bp of game.businessPackets) {
      const route = game.routes[bp.entranceId];
      if (!route || route.points.length < 2) continue;
      const idx = Math.min(route.points.length - 2, Math.floor(bp.progress));
      const frac = bp.progress - idx;
      const p0 = gridToWorld(mapDef, route.points[idx].col, route.points[idx].row, 0.07);
      const p1 = gridToWorld(mapDef, route.points[idx + 1].col, route.points[idx + 1].row, 0.07);
      const px = lerp(p0[0], p1[0], frac) + bp.lane * 0.45;
      const pz = lerp(p0[2], p1[2], frac);
      this.pushTrans(
        'box',
        this._trs(px, 0.07, pz, 0.09, 0.05, 0.09),
        [0.42, 0.96, 0.86],
        0.58,
        { emissive: 0.9 }
      );
    }
  }

  _assembleRoutesAndPreviews(game, t) {
    const mapDef = game.mapDef;
    const previewEval = game.preview?.eval;
    const hasChangedPreview =
      previewEval &&
      previewEval.routingEval &&
      previewEval.routingEval.allowed &&
      previewEval.routingEval.changedEntrances.length > 0;

    const changedSet = new Set(
      hasChangedPreview ? previewEval.routingEval.changedEntrances.map((c) => c.id) : []
    );

    // 1. Current Active Entrance Routes (color-coded & laterally offset so shared links show every entrance clearly!)
    mapDef.entrances.forEach((ent, entIdx) => {
      const route = game.routes[ent.id];
      if (!route || route.points.length < 2) return;
      const lateral = (entIdx - (mapDef.entrances.length - 1) * 0.5) * 0.17;
      const isDimmedByPreview = changedSet.has(ent.id);
      const flashBoost = game.routeFlashTimers[ent.id] ? 0.35 : 0.0;
      const alpha = isDimmedByPreview ? 0.24 : 0.64 + flashBoost;

      this._drawRouteRibbon(mapDef, route.points, ent.rgb, lateral, 0.045, alpha, t, false);
    });

    // 2. Changed-Route Hypothetical Preview Ribbons (high-contrast pulsing electric-white/gold chevrons!)
    if (hasChangedPreview) {
      for (const ch of previewEval.routingEval.changedEntrances) {
        const entIdx = mapDef.entrances.findIndex((e) => e.id === ch.id);
        const ent = mapDef.entrances[entIdx];
        const newRoute = previewEval.routingEval.routes[ch.id];
        if (!newRoute) continue;
        const lateral = (entIdx - (mapDef.entrances.length - 1) * 0.5) * 0.17;
        const highlightRgb = [
          clamp(ent.rgb[0] * 0.65 + 0.45, 0, 1),
          clamp(ent.rgb[1] * 0.65 + 0.45, 0, 1),
          clamp(ent.rgb[2] * 0.65 + 0.45, 0, 1)
        ];
        this._drawRouteRibbon(mapDef, newRoute.points, highlightRgb, lateral, 0.09, 0.94, t * 1.8, true);
      }
    }

    // 3. Placement / Item Hover Footprint, Range Sector & Connectivity Blockage Indicators!
    if (game.preview && game.preview.eval?.tile) {
      const pv = game.preview;
      const ev = pv.eval;
      const w = gridToWorld(mapDef, ev.tile.col, ev.tile.row, ev.tile.type === 'P' ? 0.44 : 0.09);
      const okCol = ev.valid ? [0.24, 1.0, 0.68] : [1.0, 0.24, 0.36];

      this.pushTrans(
        'flatRing',
        this._trs(w[0], w[1], w[2], 0.52, 1, 0.52, t * 2),
        okCol,
        0.9,
        { emissive: 1.0 }
      );

      if (pv.kind === 'tower') {
        const def = TOWER_CATALOG[pv.towerType];
        const lv1 = def?.levels[1];
        if (def && lv1) {
          if (def.directional) {
            const dir = CARDINAL_DIRS[(pv.dirIndex ?? 2) % 4];
            this.pushTrans(
              'sector',
              this._trs(w[0], 0.12, w[2], lv1.range, 1, lv1.range, dir.yaw),
              ev.valid ? [0.28, 0.85, 1.0] : okCol,
              0.38,
              { pat: 5, emissive: 0.7 }
            );
          } else if (lv1.range > 0) {
            const r = lv1.detectRange || lv1.tauntRange || lv1.range;
            this.pushTrans(
              'thinRing',
              this._trs(w[0], 0.12, w[2], r, 1, r),
              hexToRgb(def.color),
              0.72,
              { emissive: 0.9 }
            );
          }
        }
      } else if (pv.kind === 'item' && pv.itemId === 'downgrade') {
        const r = ITEM_CATALOG.downgrade.radius;
        this.pushTrans(
          'flatRing',
          this._trs(w[0], 0.11, w[2], r, 1, r, -t),
          [1.0, 0.82, 0.25],
          0.75,
          { emissive: 0.95 }
        );
      }

      // Highlight stranded entrances/enemies when preview is rejected due to connectivity lock!
      if (ev.connectivityBlocked && ev.routingEval) {
        this._drawBlockageMarkers(mapDef, ev.tile.col, ev.tile.row, ev.routingEval.blockedEntrances, ev.routingEval.strandedEnemies, t);
      }
    }

    // Also render persistent 2.8s blockage rejection flash if player clicked an illegal seal!
    if (game.rejectMarker) {
      const rm = game.rejectMarker;
      this._drawBlockageMarkers(mapDef, rm.col, rm.row, rm.blockedEntrances, rm.strandedEnemies, t);
    }

    // Selected Tower Range Ring / Directional Cone
    if (game.selected?.kind === 'tower') {
      const tower = game.towers.find((tw) => tw.id === game.selected.id);
      if (tower) {
        const def = TOWER_CATALOG[tower.type];
        const st = game.getTowerStats(tower);
        this.pushTrans(
          'flatRing',
          this._trs(tower.pos[0], tower.pos[1] + 0.04, tower.pos[2], 0.56, 1, 0.56, t * 2),
          [1, 1, 1],
          0.9,
          { emissive: 1.0 }
        );
        if (def.directional) {
          const dir = CARDINAL_DIRS[tower.dirIndex % 4];
          this.pushTrans(
            tower.branch === '2B' ? 'sectorWide' : 'sector',
            this._trs(tower.pos[0], 0.11, tower.pos[2], st.range, 1, st.range, dir.yaw),
            hexToRgb(def.color),
            0.30,
            { pat: 5, emissive: 0.6 }
          );
        } else {
          const r = st.detectRange || st.tauntRange || st.range;
          if (r > 0) {
            this.pushTrans(
              'thinRing',
              this._trs(tower.pos[0], 0.11, tower.pos[2], r, 1, r),
              hexToRgb(def.color),
              0.75,
              { emissive: 0.9 }
            );
          }
        }
      }
    }

    // Boss pre-warning terrain telegraphs!
    for (const tg of game.telegraphs) {
      const w = gridToWorld(mapDef, tg.col, tg.row, 0.13);
      const pulse = 0.72 + 0.25 * Math.sin(t * 14);
      const col = tg.kind === 'shenlou_blackhole' ? [0.75, 0.32, 1.0] : [1.0, 0.2, 0.32];
      this.pushTrans('flatRing', this._trs(w[0], 0.13, w[2], 0.75 * pulse, 1, 0.75 * pulse, t * 5), col, 0.95, {
        emissive: 1.2
      });
      this.pushTrans('cylinder', this._trs(w[0], 0.9, w[2], 0.82, 1.6, 0.82), col, 0.24, { pat: 5, emissive: 0.9 });
    }
  }

  _drawRouteRibbon(mapDef, pts, rgb, lateral, y, alpha, t, isPreview) {
    for (let i = 0; i < pts.length - 1; i++) {
      const a = gridToWorld(mapDef, pts[i].col, pts[i].row, y);
      const b = gridToWorld(mapDef, pts[i + 1].col, pts[i + 1].row, y);
      const dx = b[0] - a[0];
      const dz = b[2] - a[2];
      const len = Math.hypot(dx, dz) || 1;
      // Perpendicular offset so multi-entrance shared roads sit cleanly side by side
      const nx = -dz / len;
      const nz = dx / len;
      const ax = a[0] + nx * lateral;
      const az = a[2] + nz * lateral;
      const bx = b[0] + nx * lateral;
      const bz = b[2] + nz * lateral;

      const yaw = Math.atan2(dx, dz);
      this.pushTrans(
        'box',
        this._trs((ax + bx) * 0.5, y, (az + bz) * 0.5, isPreview ? 0.13 : 0.085, 0.018, len, yaw),
        rgb,
        alpha * 0.75,
        { emissive: isPreview ? 1.1 : 0.8 }
      );

      // Animated directional flow chevrons along the ribbon
      const chevPhase = (t * 1.9 + i * 0.45) % 1.0;
      const cx = lerp(ax, bx, chevPhase);
      const cz = lerp(az, bz, chevPhase);
      const chevScale = isPreview ? 0.85 : 0.58;
      this.pushTrans(
        'chevron',
        this._trs(cx, y + 0.014, cz, chevScale, 1, chevScale, yaw),
        isPreview ? [1.0, 0.98, 0.65] : rgb,
        Math.min(1, alpha + 0.2),
        { emissive: 1.15 }
      );
    }
  }

  _drawBlockageMarkers(mapDef, col, row, blockedEntrances, strandedEnemies, t) {
    const pulse = 0.85 + 0.22 * Math.sin(t * 16);
    const w = gridToWorld(mapDef, col, row, 0.16);
    this.pushTrans('flatRing', this._trs(w[0], 0.16, w[2], 0.78 * pulse, 1, 0.78 * pulse), [1, 0.14, 0.26], 0.96, {
      emissive: 1.3
    });
    this.pushOpaque('box', this._trs(w[0], 0.34, w[2], 0.76, 0.09, 0.14, Math.PI * 0.25), [1, 0.15, 0.26], {
      emissive: 1.0
    });
    this.pushOpaque('box', this._trs(w[0], 0.34, w[2], 0.76, 0.09, 0.14, -Math.PI * 0.25), [1, 0.15, 0.26], {
      emissive: 1.0
    });

    for (const entId of blockedEntrances || []) {
      const ent = mapDef.entrances.find((e) => e.id === entId);
      if (!ent) continue;
      const ew = gridToWorld(mapDef, ent.col, ent.row, 0.18);
      this.pushTrans('cylinder', this._trs(ew[0], 0.95, ew[2], 0.9, 1.8, 0.9), [1, 0.14, 0.28], 0.35, {
        pat: 5,
        emissive: 1.1
      });
    }
    for (const se of strandedEnemies || []) {
      const sw = gridToWorld(mapDef, se.col, se.row, 0.18);
      this.pushTrans('flatRing', this._trs(sw[0], 0.18, sw[2], 0.7 * pulse, 1, 0.7 * pulse), [1, 0.2, 0.3], 0.95, {
        emissive: 1.2
      });
    }
  }

  // =========================================================================
  // ARTICULATED 3D PROCEDURAL TOWER MODELS & CONTINUOUS ANIMATIONS
  // =========================================================================

  _assembleTowers(game, t) {
    for (const tw of game.towers) {
      const def = TOWER_CATALOG[tw.type];
      const baseRgb = hexToRgb(def.color);
      const accRgb = hexToRgb(def.accent);
      const flash = tw.hitFlash * 0.45;
      const col = [
        clamp(baseRgb[0] + flash, 0, 1),
        clamp(baseRgb[1] + flash * 0.5, 0, 1),
        clamp(baseRgb[2] + flash * 0.5, 0, 1)
      ];

      const popScale = 1.0 - tw.deployAnim * 0.35;
      const hitTilt = Math.sin(tw.hitFlash * Math.PI) * 0.14;
      const px = tw.pos[0];
      const py = tw.pos[1];
      const pz = tw.pos[2];

      if (tw.type === 'firewall') {
        // Hexagonal Bastion Wall + Hydraulic Shield Plates + Recoiling Counter-Pulse Emitter
        const breath = Math.sin(t * 2.6 + tw.id) * 0.02;
        this.pushOpaque('hexPrism', this._trs(px, py + 0.14, pz, 0.68 * popScale, 0.26, 0.68 * popScale), [0.15, 0.23, 0.34]);
        // Twin front/back armored shield wings
        const spread = 0.24 + (tw.blockedEnemyIds.length > 0 ? 0.05 : 0) - tw.recoil * 0.05;
        this.pushOpaque(
          'box',
          this._trs(px + Math.sin(tw.yaw) * spread, py + 0.36 + breath, pz + Math.cos(tw.yaw) * spread, 0.58, 0.38, 0.13, tw.yaw, hitTilt),
          col,
          { emissive: 0.22 }
        );
        this.pushOpaque(
          'box',
          this._trs(px - Math.sin(tw.yaw) * spread, py + 0.34 + breath, pz - Math.cos(tw.yaw) * spread, 0.52, 0.34, 0.11, tw.yaw, -hitTilt),
          accRgb,
          { emissive: 0.18 }
        );
        // Central pulse core turret
        this.pushOpaque(
          'octa',
          this._trs(px, py + 0.56 - tw.recoil * 0.08, pz, 0.28, 0.34, 0.28, t * 1.8),
          [0.35, 0.92, 1.0],
          { emissive: 0.7 }
        );
        if (tw.level >= 2) {
          // Lv.2 Reactive Armor Shoulders & Dual Spire Halo
          this.pushOpaque('box', this._trs(px - 0.32, py + 0.44, pz, 0.14, 0.46, 0.46, 0, 0, 0.15), col, { emissive: 0.3 });
          this.pushOpaque('box', this._trs(px + 0.32, py + 0.44, pz, 0.14, 0.46, 0.46, 0, 0, -0.15), col, { emissive: 0.3 });
          this.pushTrans('torus', this._trs(px, py + 0.68, pz, 0.52, 0.52, 0.52, -t * 2.5, Math.PI * 0.5), [0.3, 0.95, 1.0], 0.85, {
            emissive: 1.0
          });
        }
      } else if (tw.type === 'honeypot') {
        // Golden Holographic Decoy Core inside Articulated Trap Petals
        this.pushOpaque('octPrism', this._trs(px, py + 0.1, pz, 0.64 * popScale, 0.18, 0.64 * popScale), [0.24, 0.18, 0.09]);
        const clampClose = tw.skillActiveTimer > 0 ? 0.42 : Math.sin(t * 2.4 + tw.id) * 0.1;
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2 + (tw.branch === '2B' ? t * 0.9 : 0.35);
          const r = 0.27 - clampClose * 0.12;
          this.pushOpaque(
            'box',
            this._trs(px + Math.sin(a) * r, py + 0.32, pz + Math.cos(a) * r, 0.14, 0.38, 0.1, a, -0.35 + clampClose),
            tw.branch === '2A' ? [1.0, 0.58, 0.16] : accRgb,
            { emissive: 0.28 }
          );
        }
        // Floating enticing golden server cube
        this.pushOpaque(
          'octa',
          this._trs(px, py + 0.46 + Math.sin(t * 3.4) * 0.06, pz, 0.28, 0.34, 0.28, t * 2.2),
          col,
          { emissive: 0.82 }
        );
        if (tw.branch === '2A') {
          // 2A Deep Tarpit magnetic snare ring
          this.pushTrans('flatRing', this._trs(px, py + 0.06, pz, 0.82, 1, 0.82, t * 1.4), [1.0, 0.65, 0.18], 0.65, {
            emissive: 0.9
          });
        } else if (tw.branch === '2B') {
          // 2B Mirror Honey-Net orbiting prism mirrors
          for (let m = 0; m < 3; m++) {
            const ma = t * 2.8 + (m * Math.PI * 2) / 3;
            this.pushTrans(
              'octa',
              this._trs(px + Math.cos(ma) * 0.44, py + 0.52, pz + Math.sin(ma) * 0.44, 0.14, 0.22, 0.14, -ma),
              [0.5, 0.96, 1.0],
              0.88,
              { emissive: 1.1 }
            );
          }
        }
      } else if (tw.type === 'airgap') {
        // Cruciform Interlocking Physical Circuit-Breaker Shutters + Central Piston Column
        const pistonBob = Math.sin(t * 1.8 + tw.id) * 0.025;
        this.pushOpaque('octPrism', this._trs(px, py + 0.16, pz, 0.8 * popScale, 0.3, 0.8 * popScale), [0.22, 0.20, 0.22]);
        for (let k = 0; k < 4; k++) {
          const a = (k * Math.PI) / 2;
          this.pushOpaque(
            'box',
            this._trs(px + Math.sin(a) * 0.27, py + 0.38, pz + Math.cos(a) * 0.27, 0.26, 0.46, 0.18, a, hitTilt * 0.7),
            col,
            { emissive: 0.24 }
          );
        }
        this.pushOpaque(
          'cylinder',
          this._trs(px, py + 0.52 + pistonBob, pz, 0.28, 0.62, 0.28),
          [0.85, 0.88, 0.92],
          { spec: 0.85 }
        );
        if (tw.level >= 2) {
          // Lv.2 Double Faraday Cage Ribs
          this.pushOpaque('torus', this._trs(px, py + 0.56, pz, 0.56, 0.56, 0.56, t * 0.6, Math.PI * 0.5), [0.3, 0.88, 1.0], {
            emissive: 0.65
          });
          this.pushOpaque('octa', this._trs(px, py + 0.88, pz, 0.22, 0.26, 0.22, -t), [1.0, 0.72, 0.25], { emissive: 0.75 });
        }
      } else if (tw.type === 'interceptor') {
        // Gimbaled Pedestal + Directional Twin-Rail Accelerator Turret with Barrel Recoil!
        this.pushOpaque('cylinder', this._trs(px, py + 0.14, pz, 0.56 * popScale, 0.26, 0.56 * popScale), [0.16, 0.22, 0.32]);
        const sy = Math.sin(tw.yaw);
        const cy = Math.cos(tw.yaw);
        const rec = tw.recoil * 0.14;
        const bx = px - sy * rec;
        const bz = pz - cy * rec;

        // Rotating turret housing
        this.pushOpaque('box', this._trs(bx, py + 0.38, bz, 0.38, 0.24, 0.44, tw.yaw, hitTilt), [0.22, 0.32, 0.46], {
          spec: 0.7
        });

        if (tw.branch === '2A') {
          // 2A Piercing Rail: Elongated twin hyper-rails + glowing plasma spine
          this.pushOpaque(
            'box',
            this._trs(bx + sy * 0.36 + cy * 0.11, py + 0.42, bz + cy * 0.36 - sy * 0.11, 0.07, 0.09, 0.82, tw.yaw),
            col,
            { emissive: 0.35 }
          );
          this.pushOpaque(
            'box',
            this._trs(bx + sy * 0.36 - cy * 0.11, py + 0.42, bz + cy * 0.36 + sy * 0.11, 0.07, 0.09, 0.82, tw.yaw),
            col,
            { emissive: 0.35 }
          );
          this.pushTrans(
            'box',
            this._trs(bx + sy * 0.32, py + 0.42, bz + cy * 0.32, 0.08, 0.05, 0.74, tw.yaw),
            [0.5, 0.98, 1.0],
            0.9,
            { emissive: 1.2 }
          );
        } else if (tw.branch === '2B') {
          // 2B Suppression Matrix: Wide dual rotary EMP pods + spinning radar dish
          this.pushOpaque(
            'cylinder',
            this._trs(bx + sy * 0.24 + cy * 0.2, py + 0.41, bz + cy * 0.24 - sy * 0.2, 0.16, 0.52, 0.16, tw.yaw, Math.PI * 0.5),
            accRgb,
            { emissive: 0.4 }
          );
          this.pushOpaque(
            'cylinder',
            this._trs(bx + sy * 0.24 - cy * 0.2, py + 0.41, bz + cy * 0.24 + sy * 0.2, 0.16, 0.52, 0.16, tw.yaw, Math.PI * 0.5),
            accRgb,
            { emissive: 0.4 }
          );
          this.pushOpaque('cone', this._trs(bx, py + 0.6, bz, 0.34, 0.14, 0.34, t * 4.5), [0.38, 0.92, 1.0], {
            emissive: 0.55
          });
        } else {
          // Lv.1 Twin Rail Barrel
          this.pushOpaque(
            'box',
            this._trs(bx + sy * 0.26 + cy * 0.09, py + 0.41, bz + cy * 0.26 - sy * 0.09, 0.07, 0.08, 0.58, tw.yaw),
            col,
            { emissive: 0.25 }
          );
          this.pushOpaque(
            'box',
            this._trs(bx + sy * 0.26 - cy * 0.09, py + 0.41, bz + cy * 0.26 + sy * 0.09, 0.07, 0.08, 0.58, tw.yaw),
            col,
            { emissive: 0.25 }
          );
        }
      } else if (tw.type === 'sandbox') {
        // Containment Chamber + Counter-Rotating Scanner Arms + Sweeping Inspection Halo
        this.pushOpaque('octPrism', this._trs(px, py + 0.15, pz, 0.62 * popScale, 0.28, 0.62 * popScale), [0.19, 0.15, 0.30]);
        const condenserY = py + 0.46 - tw.recoil * 0.1;
        this.pushOpaque('cylinder', this._trs(px, condenserY, pz, 0.32, 0.46, 0.32), col, { emissive: 0.42 });

        const armCount = tw.level >= 2 ? 4 : 3;
        for (let k = 0; k < armCount; k++) {
          const a = t * 1.9 + (k * Math.PI * 2) / armCount;
          this.pushOpaque(
            'box',
            this._trs(px + Math.cos(a) * 0.34, py + 0.46, pz + Math.sin(a) * 0.34, 0.09, 0.38, 0.14, -a),
            accRgb,
            { emissive: 0.5 }
          );
        }
        this.pushTrans(
          'torus',
          this._trs(px, py + 0.68, pz, tw.level >= 2 ? 0.68 : 0.54, 0.54, tw.level >= 2 ? 0.68 : 0.54, -t * 2.4, Math.PI * 0.5),
          [0.28, 0.95, 1.0],
          0.86,
          { emissive: 1.0 }
        );
      } else if (tw.type === 'repair') {
        // Medical-Emerald Harmonic Spire + Levitating Nano-Repair Drone Petals
        this.pushOpaque('cylinder', this._trs(px, py + 0.16, pz, 0.52 * popScale, 0.3, 0.52 * popScale), [0.12, 0.24, 0.22]);
        this.pushOpaque('cone', this._trs(px, py + 0.48, pz, 0.28, 0.52, 0.28), [0.22, 0.38, 0.34]);
        const bloom = tw.skillActiveTimer > 0 ? 0.18 : 0;
        this.pushOpaque(
          'octa',
          this._trs(px, py + 0.76 + Math.sin(t * 3.2) * 0.05 + bloom * 0.4, pz, 0.24, 0.32, 0.24, t * 2.5),
          col,
          { emissive: 0.9 }
        );
        const petals = tw.level >= 2 ? 4 : 3;
        for (let k = 0; k < petals; k++) {
          const a = t * 2.2 + (k * Math.PI * 2) / petals;
          const pr = 0.34 + bloom;
          this.pushOpaque(
            'octa',
            this._trs(px + Math.cos(a) * pr, py + 0.62 + Math.sin(a * 2) * 0.04, pz + Math.sin(a) * pr, 0.12, 0.22, 0.12, a, 0.4),
            accRgb,
            { emissive: 0.7 }
          );
        }
        if (tw.level >= 2) {
          this.pushTrans('torus', this._trs(px, py + 0.66, pz, 0.62, 0.62, 0.62, t * 1.8, 0.35), col, 0.8, {
            emissive: 1.0
          });
        }
      }

      // Active Tower Hexagonal Shield Dome (from Repair Daemon's Redundant Failover!)
      if (tw.shield > 0) {
        this.pushTrans(
          'dome',
          this._trs(px, py + 0.05, pz, 0.62, 0.82, 0.62, t * 0.6),
          [0.24, 1.0, 0.68],
          0.44,
          { pat: 5, emissive: 0.8 }
        );
      }

      // Active Ransomware Encryption Lock Chains!
      if (tw.encryptTimer > 0) {
        this.pushTrans(
          'torus',
          this._trs(px, py + 0.48, pz, 0.58, 0.58, 0.58, t * 4.2, 0.5),
          [1.0, 0.25, 0.82],
          0.9,
          { emissive: 1.15 }
        );
        this.pushTrans(
          'torus',
          this._trs(px, py + 0.48, pz, 0.58, 0.58, 0.58, -t * 4.2, -0.5),
          [1.0, 0.25, 0.82],
          0.9,
          { emissive: 1.15 }
        );
      }
    }
  }

  // =========================================================================
  // ARTICULATED 3D ENEMY & MULTI-STAGE BOSS MODELS
  // =========================================================================

  _assembleEnemies(game, t) {
    for (const e of game.enemies) {
      const spec = e.isBoss ? BOSS_CATALOG[e.type] : ENEMY_CATALOG[e.type];
      const baseRgb = hexToRgb(spec.color);
      const flash = e.hitFlash * 0.55;
      const col = [
        clamp(baseRgb[0] + flash, 0, 1),
        clamp(baseRgb[1] + flash * 0.6, 0, 1),
        clamp(baseRgb[2] + flash * 0.6, 0, 1)
      ];
      const deathScale = e.dead ? clamp(e.dyingTimer * 2.1, 0.05, 1) : 1.0;

      const ex = e.pos[0];
      const ey = e.pos[1];
      const ez = e.pos[2];
      const sy = Math.sin(e.yaw);
      const cy = Math.cos(e.yaw);
      const ph = e.animPhase;
      const lunge = Math.sin(e.attackAnim * Math.PI) * 0.16;

      if (e.type === 'worm') {
        // 3 Undulating Arthropod Segments + Chomping Front Mandibles
        const segCol = e.isClone ? [1.0, 0.56, 0.28] : col;
        for (let s = 0; s < 3; s++) {
          const back = (s - 0.8) * 0.19 - lunge * (s === 0 ? 1 : 0.3);
          const wig = Math.sin(ph - s * 1.3) * 0.065;
          const wx = ex - sy * back + cy * wig;
          const wz = ez - cy * back - sy * wig;
          const sc = (s === 0 ? 0.24 : s === 1 ? 0.2 : 0.15) * deathScale;
          this.pushOpaque('octa', this._trs(wx, ey + 0.15, wz, sc, sc * 0.85, sc * 1.15, e.yaw), segCol, {
            emissive: 0.32
          });
        }
        // Mandibles
        const jaw = 0.08 + Math.abs(Math.sin(ph * 1.5)) * 0.06;
        this.pushOpaque(
          'box',
          this._trs(ex + sy * 0.24 + cy * jaw, ey + 0.14, ez + cy * 0.24 - sy * jaw, 0.04, 0.05, 0.14, e.yaw - 0.25),
          [1, 0.85, 0.6],
          { emissive: 0.5 }
        );
        this.pushOpaque(
          'box',
          this._trs(ex + sy * 0.24 - cy * jaw, ey + 0.14, ez + cy * 0.24 + sy * jaw, 0.04, 0.05, 0.14, e.yaw + 0.25),
          [1, 0.85, 0.6],
          { emissive: 0.5 }
        );
      } else if (e.type === 'flood') {
        // Heavy Battering-Ram Juggernaut + Twin Swinging Pneumatic Ram Arms + Orbiting DDoS Cubes
        const stride = Math.sin(ph * 0.8) * 0.04;
        this.pushOpaque(
          'hexPrism',
          this._trs(ex + sy * lunge, ey + 0.26 + Math.abs(stride), ez + cy * lunge, 0.52 * deathScale, 0.42 * deathScale, 0.56 * deathScale, e.yaw),
          col,
          { emissive: 0.26 }
        );
        const ramPush = lunge * 1.5;
        this.pushOpaque(
          'box',
          this._trs(ex + sy * (0.26 + ramPush) + cy * 0.28, ey + 0.28, ez + cy * (0.26 + ramPush) - sy * 0.28, 0.14, 0.18, 0.42, e.yaw),
          [0.95, 0.75, 0.3],
          { emissive: 0.45 }
        );
        this.pushOpaque(
          'box',
          this._trs(ex + sy * (0.26 + ramPush) - cy * 0.28, ey + 0.28, ez + cy * (0.26 + ramPush) + sy * 0.28, 0.14, 0.18, 0.42, e.yaw),
          [0.95, 0.75, 0.3],
          { emissive: 0.45 }
        );
        for (let k = 0; k < 3; k++) {
          const a = t * 3.6 + (k * Math.PI * 2) / 3;
          this.pushOpaque(
            'box',
            this._trs(ex + Math.cos(a) * 0.42, ey + 0.54, ez + Math.sin(a) * 0.42, 0.1, 0.1, 0.1, a),
            [1.0, 0.62, 0.22],
            { emissive: 0.75 }
          );
        }
      } else if (e.type === 'trojan') {
        if (!e.revealed) {
          // DISGUISED STATE: Innocent-looking cyan business-data capsule with subtle inner red seam!
          const bob = Math.sin(ph) * 0.03;
          this.pushTrans(
            'box',
            this._trs(ex, ey + 0.22 + bob, ez, 0.32 * deathScale, 0.3 * deathScale, 0.32 * deathScale, e.yaw),
            [0.32, 0.92, 0.95],
            0.78,
            { emissive: 0.55 }
          );
          this.pushOpaque(
            'octa',
            this._trs(ex, ey + 0.22 + bob, ez, 0.14 * deathScale, 0.14 * deathScale, 0.14 * deathScale, t * 2),
            [1.0, 0.2, 0.42],
            { emissive: 0.85, castShadow: false }
          );
        } else {
          // REVEALED STATE: Split-open dark-violet spider core with 4 articulated legs!
          this.pushOpaque(
            'octa',
            this._trs(ex + sy * lunge, ey + 0.26, ez + cy * lunge, 0.32 * deathScale, 0.34 * deathScale, 0.36 * deathScale, e.yaw),
            col,
            { emissive: 0.45 }
          );
          for (let k = 0; k < 4; k++) {
            const side = k < 2 ? 1 : -1;
            const fb = k % 2 === 0 ? 0.15 : -0.15;
            const step = Math.sin(ph * 1.4 + k * 1.6) * 0.08;
            this.pushOpaque(
              'box',
              this._trs(
                ex + cy * side * 0.25 + sy * (fb + step),
                ey + 0.16,
                ez - sy * side * 0.25 + cy * (fb + step),
                0.24,
                0.06,
                0.07,
                e.yaw,
                0,
                side * -0.45
              ),
              [1.0, 0.28, 0.52],
              { emissive: 0.55 }
            );
          }
        }
      } else if (e.type === 'ransom') {
        // Floating Cipher-Caster Octahedron + Orbiting Padlock Rings + Tilting Eye
        const hover = 0.38 + Math.sin(ph * 0.7) * 0.06;
        this.pushOpaque(
          'octa',
          this._trs(ex, ey + hover, ez, 0.34 * deathScale, 0.46 * deathScale, 0.34 * deathScale, e.yaw + Math.sin(ph * 0.4) * 0.2),
          col,
          { emissive: 0.48 }
        );
        this.pushTrans(
          'torus',
          this._trs(ex, ey + hover, ez, 0.48 * deathScale, 0.48 * deathScale, 0.48 * deathScale, t * 3.2, 0.6),
          [1.0, 0.75, 0.25],
          0.88,
          { emissive: 0.95 }
        );
      } else if (e.type === 'hotspot') {
        // Airborne Quad-Rotor Stealth Drone in the Wireless Layer (y = 1.65) + Ground Projection Ring!
        const bank = Math.sin(ph * 0.5) * 0.12;
        this.pushOpaque(
          'octa',
          this._trs(ex, ey, ez, 0.38 * deathScale, 0.14 * deathScale, 0.48 * deathScale, e.yaw, 0, bank),
          col,
          { emissive: 0.55 }
        );
        for (let k = 0; k < 4; k++) {
          const sxOff = k < 2 ? 0.26 : -0.26;
          const szOff = k % 2 === 0 ? 0.22 : -0.22;
          const rx = ex + cy * sxOff + sy * szOff;
          const rz = ez - sy * sxOff + cy * szOff;
          this.pushTrans(
            'flatRing',
            this._trs(rx, ey + 0.05, rz, 0.14 * deathScale, 1, 0.14 * deathScale, t * 18),
            [0.5, 0.98, 1.0],
            0.85,
            { emissive: 1.0 }
          );
        }
        // Ground shadow/altitude beacon so player unmistakably sees its map position!
        this.pushTrans('thinRing', this._trs(ex, 0.08, ez, 0.34, 1, 0.34), [0.24, 0.95, 1.0], 0.55, {
          emissive: 0.9
        });
      } else if (e.type === 'packer') {
        // 4-Legged Armored Shield-Projector Crab + Rotating Dorsal Dome
        this.pushOpaque(
          'octPrism',
          this._trs(ex, ey + 0.24, ez, 0.48 * deathScale, 0.28 * deathScale, 0.48 * deathScale, e.yaw),
          [0.14, 0.34, 0.32],
          { spec: 0.65 }
        );
        this.pushOpaque(
          'dome',
          this._trs(ex, ey + 0.36, ez, 0.30 * deathScale, 0.24 * deathScale, 0.30 * deathScale, t * 3),
          col,
          { emissive: 0.7 }
        );
        for (let k = 0; k < 4; k++) {
          const a = e.yaw + (k * Math.PI) / 2 + Math.PI * 0.25 + Math.sin(ph + k) * 0.16;
          this.pushOpaque(
            'box',
            this._trs(ex + Math.sin(a) * 0.32, ey + 0.12, ez + Math.cos(a) * 0.32, 0.1, 0.16, 0.22, a),
            col,
            { emissive: 0.3 }
          );
        }
      } else if (e.type === 'wankui') {
        // BOSS 1: 万傀 — Colossal 6-Legged Botnet Arachnid Overlord + Siege Hammers + Phase-2 Antenna Crown
        const bodyY = ey + 0.48 + Math.sin(ph * 0.6) * 0.04;
        this.pushOpaque(
          'hexPrism',
          this._trs(ex, bodyY, ez, 0.92 * deathScale, 0.54 * deathScale, 1.02 * deathScale, e.yaw),
          col,
          { emissive: 0.32 }
        );
        for (let leg = 0; leg < 6; leg++) {
          const side = leg < 3 ? 1 : -1;
          const slot = (leg % 3) - 1;
          const swing = Math.sin(ph + leg * 1.1) * 0.12;
          this.pushOpaque(
            'box',
            this._trs(
              ex + cy * side * 0.58 + sy * (slot * 0.32 + swing),
              ey + 0.24,
              ez - sy * side * 0.58 + cy * (slot * 0.32 + swing),
              0.42,
              0.12,
              0.14,
              e.yaw,
              0,
              side * -0.42
            ),
            [0.92, 0.35, 0.25],
            { emissive: 0.35 }
          );
        }
        if (e.stage >= 2) {
          // Phase 2 Unfolded Botnet Antenna Crown
          this.pushTrans('torus', this._trs(ex, bodyY + 0.56, ez, 0.78, 0.78, 0.78, t * 3, Math.PI * 0.5), [1, 0.32, 0.22], 0.9, {
            emissive: 1.2
          });
          this.pushOpaque('octa', this._trs(ex, bodyY + 0.66, ez, 0.34, 0.48, 0.34, -t * 3), [1, 0.7, 0.25], {
            emissive: 0.9
          });
        }
      } else if (e.type === 'shenlou') {
        // BOSS 2: 蜃楼 — Multi-Ringed Prismatic BGP Leviathan + Counter-Rotating Illusion Mirrors
        const hover = ey + 0.62 + Math.sin(ph * 0.5) * 0.08;
        this.pushOpaque(
          'octa',
          this._trs(ex, hover, ez, 0.68 * deathScale, 0.86 * deathScale, 0.68 * deathScale, e.yaw),
          col,
          { emissive: 0.55 }
        );
        for (let seg = 1; seg <= 3; seg++) {
          const back = seg * 0.36;
          const sway = Math.sin(ph - seg * 0.9) * 0.16;
          this.pushOpaque(
            'octa',
            this._trs(ex - sy * back + cy * sway, hover - seg * 0.08, ez - cy * back - sy * sway, 0.42 - seg * 0.07, 0.4, 0.42 - seg * 0.07, e.yaw),
            [0.48, 0.85, 1.0],
            { emissive: 0.6 }
          );
        }
        this.pushTrans('torus', this._trs(ex, hover, ez, 0.92, 0.92, 0.92, t * 2.5, 0.5), [0.5, 0.92, 1.0], 0.85, {
          emissive: 1.1
        });
        if (e.stage >= 2) {
          this.pushTrans('torus', this._trs(ex, hover, ez, 1.12, 1.12, 1.12, -t * 3.8, -0.5), [0.85, 0.36, 1.0], 0.9, {
            emissive: 1.25
          });
        }
      } else if (e.type === 'zheying') {
        // BOSS 3: 蛰影 — 3-Stage Cyber-Phantom (1: Cloaked Stealth -> 2: Golden Privilege Armor -> 3: Crimson Sabotage Blades)
        const hover = ey + 0.58 + Math.sin(ph * 0.7) * 0.06;
        if (e.stage === 1 && !e.revealed) {
          // Stage 1 Cloaked translucent silhouette
          this.pushTrans(
            'octa',
            this._trs(ex, hover, ez, 0.62 * deathScale, 0.92 * deathScale, 0.62 * deathScale, e.yaw),
            [0.35, 0.85, 1.0],
            0.38,
            { pat: 5, emissive: 0.75 }
          );
        } else {
          const coreCol = e.stage === 2 ? [1.0, 0.76, 0.22] : col;
          this.pushOpaque(
            'octa',
            this._trs(ex, hover, ez, 0.64 * deathScale, 0.96 * deathScale, 0.64 * deathScale, e.yaw),
            coreCol,
            { emissive: 0.55 }
          );
        }
        // Articulated Cloak Wings / Exploit Blades
        const wingOpen = e.stage === 1 ? 0.38 : e.stage === 2 ? 0.62 : 0.78;
        const flap = Math.sin(ph) * 0.08;
        const wingCol = e.stage === 2 ? [1.0, 0.78, 0.25] : e.stage === 3 ? [1.0, 0.16, 0.38] : [0.22, 0.26, 0.36];
        for (const side of [-1, 1]) {
          this.pushOpaque(
            'box',
            this._trs(
              ex + cy * side * wingOpen,
              hover + 0.12,
              ez - sy * side * wingOpen,
              0.52,
              0.68,
              0.09,
              e.yaw,
              0.15,
              side * (0.35 + flap)
            ),
            wingCol,
            { emissive: e.stage >= 2 ? 0.65 : 0.25 }
          );
        }
        if (e.stage >= 3) {
          this.pushTrans('torus', this._trs(ex, hover, ez, 1.05, 1.05, 1.05, t * 4.5, 0.35), [1.0, 0.16, 0.36], 0.92, {
            emissive: 1.3
          });
        }
      }

      // Enemy Energy Shield Dome (from Packer!)
      if (e.shield > 0 && !e.dead) {
        const sr = e.isBoss ? 0.95 : 0.46;
        this.pushTrans('dome', this._trs(ex, ey + 0.04, ez, sr, sr * 1.15, sr, -t), [0.18, 0.96, 0.74], 0.45, {
          pat: 5,
          emissive: 0.85
        });
      }

      // Honeypot Snare Clamp Ring around snared enemies
      if (e.snareTimer > 0 && !e.dead) {
        this.pushTrans('torus', this._trs(ex, ey + 0.2, ez, 0.42, 0.42, 0.42, t * 4, Math.PI * 0.5), [1.0, 0.78, 0.22], 0.9, {
          emissive: 1.1
        });
      }
    }
  }

  _assembleEffectsAndProjectiles(game, t) {
    for (const p of game.projectiles) {
      const rgb = hexToRgb(p.color);
      const sz = p.kind === 'sandboxShell' ? 0.2 : 0.14;
      this.pushTrans('octa', this._trs(p.pos[0], p.pos[1], p.pos[2], sz, sz, sz * 1.6, t * 8), rgb, 0.95, {
        emissive: 1.3
      });
    }

    for (const b of game.beams) {
      const ratio = clamp(b.ttl / (b.maxTtl || 0.2), 0, 1);
      const rgb = hexToRgb(b.color);
      const thick = (b.kind === 'pierce' ? 0.11 : b.kind === 'heal' ? 0.075 : 0.055) * b.width * (0.5 + 0.5 * ratio);
      this.pushTrans('box', this._beamMat(b.from, b.to, thick), rgb, ratio * 0.92, { emissive: 1.35 });
    }

    for (const pl of game.pulses) {
      const prog = 1.0 - clamp(pl.ttl / (pl.maxTtl || 0.5), 0, 1);
      const r = Math.max(0.15, pl.radius * (0.25 + 0.75 * prog));
      const rgb = hexToRgb(pl.color);
      this.pushTrans('flatRing', this._trs(pl.pos[0], pl.pos[1], pl.pos[2], r, 1, r, prog * 2), rgb, (1 - prog) * 0.88, {
        emissive: 1.2
      });
    }

    for (const pt of game.particles) {
      const ratio = clamp(pt.ttl / (pt.maxTtl || 0.6), 0, 1);
      const s = pt.size * ratio;
      this.pushTrans('box', this._trs(pt.pos[0], pt.pos[1], pt.pos[2], s, s, s, t * 6), hexToRgb(pt.color), ratio, {
        emissive: 1.15
      });
    }
  }

  // =========================================================================
  // LOW-LEVEL WEBGL2 INSTANCED DRAW PASSES
  // =========================================================================

  _executeGlPasses(game, t) {
    const gl = this.gl;
    const theme = game.mapDef.theme;

    // PASS 1: Directional Shadow Map
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.shadowFbo);
    gl.viewport(0, 0, this.shadowSize, this.shadowSize);
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.shadowProgram);
    gl.uniformMatrix4fv(this.uShadow.uLightVP, false, this.lightVP);

    for (const mesh of Object.values(this.meshes)) {
      if (mesh.shadowCount === 0) continue;
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        mesh.shadow.subarray(0, mesh.shadowCount * INSTANCE_FLOATS),
        gl.STREAM_DRAW
      );
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, mesh.shadowCount);
    }

    // PASS 2: Main Lit Opaque Scene
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.glCanvas.width, this.glCanvas.height);
    gl.clearColor(theme.bgBottom[0], theme.bgBottom[1], theme.bgBottom[2], 1.0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

    gl.useProgram(this.mainProgram);
    gl.uniformMatrix4fv(this.uMain.uViewProj, false, this.camera.viewProj);
    gl.uniformMatrix4fv(this.uMain.uLightVP, false, this.lightVP);
    gl.uniform3fv(this.uMain.uCamPos, this.camera.eye);
    gl.uniform3fv(this.uMain.uLightDir, this.lightDir);
    gl.uniform3fv(this.uMain.uFogColor, theme.fogColor);
    gl.uniform1f(this.uMain.uTime, t);
    gl.uniform1f(this.uMain.uTransparentPass, 0.0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, this.shadowTex);
    gl.uniform1i(this.uMain.uShadowMap, 0);

    for (const mesh of Object.values(this.meshes)) {
      if (mesh.opaqueCount === 0) continue;
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        mesh.opaque.subarray(0, mesh.opaqueCount * INSTANCE_FLOATS),
        gl.STREAM_DRAW
      );
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, mesh.opaqueCount);
    }

    // PASS 3: Translucent / Holographic / Shield / Route / Beam Pass
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.uniform1f(this.uMain.uTransparentPass, 1.0);

    for (const mesh of Object.values(this.meshes)) {
      if (mesh.transCount === 0) continue;
      gl.bindVertexArray(mesh.vao);
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.instBuf);
      gl.bufferData(
        gl.ARRAY_BUFFER,
        mesh.trans.subarray(0, mesh.transCount * INSTANCE_FLOATS),
        gl.STREAM_DRAW
      );
      gl.drawElementsInstanced(gl.TRIANGLES, mesh.indexCount, gl.UNSIGNED_SHORT, 0, mesh.transCount);
    }

    gl.depthMask(true);
    gl.disable(gl.BLEND);
    gl.bindVertexArray(null);
    if (game.exportMode) {
      gl.finish();
    }
  }

  // =========================================================================
  // 2D HIDPI WORLD-PROJECTED TACTICAL TELEMETRY & VIRTUAL DEMO CURSOR
  // =========================================================================

  _renderOverlay2D(game) {
    const ctx = this.ctx2d;
    const w = this.width;
    const h = this.height;
    const dpr = this.dpr;
    const vp = this.camera.viewProj;
    const uiScale = clamp(w / 1440, 0.85, 2.2);

    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const fontFamily = '"Noto Sans CJK SC", "Microsoft YaHei", "PingFang SC", system-ui, sans-serif';

    // 1. Subtle Network Zone Watermarks on Battlefield
    ctx.font = `600 ${Math.round(12 * uiScale)}px ${fontFamily}`;
    ctx.textAlign = 'center';
    for (const z of game.mapDef.zones || []) {
      const zw = gridToWorld(game.mapDef, z.col, z.row, 0.05);
      const sp = projectWorldToScreen(zw, vp, w, h);
      if (!sp || !sp.visible) continue;
      ctx.fillStyle = 'rgba(155, 215, 255, 0.34)';
      ctx.fillText(z.label, sp.x, sp.y);
    }

    // 2. Entrance & Core Destination Callout Badges (clearly indicates which Entrance leads to which Exit!)
    for (const ent of game.mapDef.entrances) {
      const ew = gridToWorld(game.mapDef, ent.col, ent.row, 1.15);
      const sp = projectWorldToScreen(ew, vp, w, h);
      if (!sp || !sp.visible) continue;
      const route = game.routes[ent.id];
      const dst = route?.exitId || '?';
      const label = `入口 ${ent.id} · ${ent.name} → ${dst}`;
      this._drawPill(ctx, sp.x, sp.y, label, ent.color, 'rgba(7, 16, 30, 0.86)', 12.5 * uiScale, fontFamily);
    }

    for (const ex of game.mapDef.exits) {
      const xw = gridToWorld(game.mapDef, ex.col, ex.row, 1.38);
      const sp = projectWorldToScreen(xw, vp, w, h);
      if (!sp || !sp.visible) continue;
      this._drawPill(
        ctx,
        sp.x,
        sp.y,
        `❖ ${ex.name}`,
        ex.color,
        'rgba(10, 18, 32, 0.9)',
        13 * uiScale,
        fontFamily
      );
    }

    // 3. Exchange Node Pass-Through / Isolated / Cooldown Status Pills
    for (const nd of game.mapDef.nodes) {
      const tile = game.getTile(nd.col, nd.row);
      if (!tile) continue;
      const nw = gridToWorld(game.mapDef, nd.col, nd.row, tile.isolated ? 0.96 : 0.34);
      const sp = projectWorldToScreen(nw, vp, w, h);
      if (!sp || !sp.visible) continue;

      let txt = `${nd.name} · 直通`;
      let col = '#43f3b6';
      if (tile.isolatorItem) {
        txt = `${nd.name} · 应急隔离 ${Math.ceil(tile.isolatorItem.timer)}s`;
        col = '#ffaa38';
      } else if (tile.isolated) {
        txt = `${nd.name} · 已隔离`;
        col = '#ff5e4d';
      } else if (tile.bypassCooldown > 0) {
        txt = `${nd.name} · 旁路冷却 ${tile.bypassCooldown.toFixed(1)}s`;
        col = '#ffd15c';
      }
      this._drawPill(ctx, sp.x, sp.y, txt, col, 'rgba(6, 13, 24, 0.82)', 11.5 * uiScale, fontFamily);
    }

    // 4. Tower Health, Shield, Block Count & Status Bars
    for (const tw of game.towers) {
      const sp = projectWorldToScreen([tw.pos[0], tw.pos[1] + 0.95, tw.pos[2]], vp, w, h);
      if (!sp || !sp.visible) continue;
      const st = game.getTowerStats(tw);
      const bw = 54 * uiScale;
      const bh = 6 * uiScale;

      this._drawHealthBar(ctx, sp.x, sp.y, bw, bh, tw.hp / tw.maxHp, tw.shield / tw.maxHp, '#37e89e', '#57f7ff');

      const badges = [];
      if (tw.level >= 2) badges.push(tw.branch || 'Lv2');
      if (st.blockCap > 0) {
        let used = 0;
        for (const id of tw.blockedEnemyIds) {
          const be = game.enemies.find((en) => en.id === id);
          if (be) used += be.blockCost;
        }
        badges.push(`阻${used}/${st.blockCap}`);
      }
      if (tw.encryptTimer > 0) badges.push(`🔒加密 ${tw.encryptTimer.toFixed(0)}s`);

      if (badges.length > 0) {
        ctx.font = `700 ${Math.round(10.5 * uiScale)}px ${fontFamily}`;
        ctx.fillStyle = tw.encryptTimer > 0 ? '#ff6be2' : '#cbeeff';
        ctx.fillText(badges.join(' '), sp.x, sp.y - 7 * uiScale);
      }
    }

    // 5. Enemy & Boss Health, Shield & Status Bars
    for (const e of game.enemies) {
      if (e.dead) continue;
      const yOff = e.isBoss ? 1.45 : e.flying ? 0.42 : 0.68;
      const sp = projectWorldToScreen([e.pos[0], e.pos[1] + yOff, e.pos[2]], vp, w, h);
      if (!sp || !sp.visible) continue;

      const bw = (e.isBoss ? 104 : 42) * uiScale;
      const bh = (e.isBoss ? 8 : 5) * uiScale;
      this._drawHealthBar(
        ctx,
        sp.x,
        sp.y,
        bw,
        bh,
        e.hp / e.maxHp,
        e.shield / (e.maxHp * 0.6),
        e.isBoss ? '#ff4655' : '#ff7b54',
        '#36f5c8'
      );

      const tags = [];
      if (e.isBoss) {
        const bSpec = BOSS_CATALOG[e.type];
        tags.push(`${bSpec.name} · P${e.stage}`);
      }
      if (!e.revealed) tags.push('伪装');
      else if (e.type === 'trojan' || e.type === 'zheying') tags.push('已显形');
      if (e.snareTimer > 0) tags.push('定身');
      else if (e.slowTimer > 0) tags.push('减速');
      if (e.breachNodeTile) tags.push('破障');

      if (tags.length > 0) {
        ctx.font = `700 ${Math.round((e.isBoss ? 12 : 10) * uiScale)}px ${fontFamily}`;
        ctx.fillStyle = e.isBoss ? '#ffd4dc' : !e.revealed ? '#80e9ff' : '#ffe2a8';
        ctx.fillText(tags.join('·'), sp.x, sp.y - (bh + 4 * uiScale));
      }
    }

    // 6. Boss Terrain-Change Pre-Warning Markers
    for (const tg of game.telegraphs) {
      const tw = gridToWorld(game.mapDef, tg.col, tg.row, 1.3);
      const sp = projectWorldToScreen(tw, vp, w, h);
      if (!sp || !sp.visible) continue;
      this._drawPill(
        ctx,
        sp.x,
        sp.y,
        `⚠ ${tg.label} ${tg.timer.toFixed(1)}s`,
        '#ff4d6d',
        'rgba(32, 6, 16, 0.92)',
        12.5 * uiScale,
        fontFamily
      );
    }

    // 7. Route Preview Banner & Connectivity Rejection Callout on Map
    if (game.preview?.eval) {
      const ev = game.preview.eval;
      if (ev.tile) {
        const pw = gridToWorld(game.mapDef, ev.tile.col, ev.tile.row, 0.85);
        const sp = projectWorldToScreen(pw, vp, w, h);
        if (sp && sp.visible) {
          if (ev.connectivityBlocked) {
            this._drawPill(ctx, sp.x, sp.y, '⛔ 封死连通 · 禁止操作', '#ff4757', 'rgba(38, 6, 14, 0.95)', 13 * uiScale, fontFamily);
          } else if (ev.routingEval?.changedEntrances?.length > 0) {
            const summary = ev.routingEval.changedEntrances
              .map((c) => `${c.id}:${c.oldExit}→${c.newExit}`)
              .join(' | ');
            this._drawPill(ctx, sp.x, sp.y, `⇄ 改道预览 ${summary}`, '#ffe066', 'rgba(12, 22, 38, 0.92)', 12.5 * uiScale, fontFamily);
          }
        }
      }
    }

    // 8. Floating Combat Telemetry Popups
    for (const pop of game.popups) {
      const sp = projectWorldToScreen(pop.pos, vp, w, h);
      if (!sp || !sp.visible) continue;
      const alpha = clamp(pop.ttl / pop.maxTtl, 0, 1);
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = `700 ${Math.round(12.5 * uiScale)}px ${fontFamily}`;
      ctx.fillStyle = 'rgba(4, 10, 20, 0.85)';
      ctx.fillText(pop.text, sp.x + 1, sp.y + 1);
      ctx.fillStyle = pop.color;
      ctx.fillText(pop.text, sp.x, sp.y);
      ctx.restore();
    }

    // 9. Virtual Player Mouse Cursor for Real-Time Combat Demos & Video Export!
    if (this.virtualCursor && this.virtualCursor.visible) {
      this._drawVirtualCursor(ctx, this.virtualCursor, w, h, uiScale, fontFamily);
    }

    ctx.restore();
  }

  _drawPill(ctx, x, y, text, strokeColor, bgColor, fontSize, fontFamily) {
    ctx.font = `700 ${Math.round(fontSize)}px ${fontFamily}`;
    const padX = fontSize * 0.65;
    const padY = fontSize * 0.42;
    const tw = ctx.measureText(text).width;
    const bw = tw + padX * 2;
    const bh = fontSize + padY * 1.5;
    const rx = x - bw * 0.5;
    const ry = y - bh * 0.5;

    ctx.fillStyle = bgColor;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.roundRect(rx, ry, bw, bh, 5);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = strokeColor;
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.textBaseline = 'alphabetic';
  }

  _drawHealthBar(ctx, cx, cy, w, h, hpRatio, shieldRatio, hpColor, shieldColor) {
    const x = cx - w * 0.5;
    const y = cy - h * 0.5;
    ctx.fillStyle = 'rgba(5, 11, 20, 0.85)';
    ctx.fillRect(x - 1, y - 1, w + 2, h + 2);

    ctx.fillStyle = hpColor;
    ctx.fillRect(x, y, w * clamp(hpRatio, 0, 1), h);

    if (shieldRatio > 0.01) {
      ctx.fillStyle = shieldColor;
      ctx.fillRect(x, y - 3, w * clamp(shieldRatio, 0, 1), 2.5);
    }
  }

  _drawVirtualCursor(ctx, vc, w, h, uiScale, fontFamily) {
    const cx = vc.xNorm * w;
    const cy = vc.yNorm * h;
    const s = 1.15 * uiScale;

    if (vc.clickPulse > 0) {
      ctx.save();
      ctx.strokeStyle = `rgba(56, 242, 255, ${vc.clickPulse.toFixed(2)})`;
      ctx.lineWidth = 2.6 * s;
      ctx.beginPath();
      ctx.arc(cx, cy, (1.15 - vc.clickPulse) * 34 * s, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    if (vc.draggingLabel) {
      this._drawPill(
        ctx,
        cx + 58 * s,
        cy + 24 * s,
        `拖拽: ${vc.draggingLabel}`,
        vc.draggingColor || '#38f2ff',
        'rgba(8, 18, 34, 0.94)',
        13.5 * uiScale,
        fontFamily
      );
    }

    // Crisp pointer arrow with glowing cyber outline
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(s, s);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(0, 22);
    ctx.lineTo(6, 17);
    ctx.lineTo(11, 26);
    ctx.lineTo(15, 24);
    ctx.lineTo(10, 15);
    ctx.lineTo(17, 15);
    ctx.closePath();
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#071526';
    ctx.lineWidth = 2.2;
    ctx.stroke();
    ctx.fill();
    ctx.restore();
  }
}
