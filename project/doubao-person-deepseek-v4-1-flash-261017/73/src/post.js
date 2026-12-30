import * as THREE from 'three';

const _v1 = new THREE.Vector3();
const _v2 = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _up = new THREE.Vector3();
const _bias = new THREE.Matrix4().set(
  0.5, 0, 0, 0.5,
  0, 0.5, 0, 0.5,
  0, 0, 0.5, 0.5,
  0, 0, 0, 1
);
const _plane = new THREE.Plane();
const _clipPlane = new THREE.Vector4();
const _q = new THREE.Vector4();
const _planePoint = new THREE.Vector3();
const _planeNormal = new THREE.Vector3(0, 1, 0);

// 平面镜像倒影渲染通道（水面 y=0 / 水洼 y=1.7）
export class ReflectionPass {
  constructor(planeY, { scale = 0.5, maxW = 1280 } = {}) {
    this.planeY = planeY;
    this.scale = scale;
    this.maxW = maxW;
    this.rt = new THREE.WebGLRenderTarget(4, 4, { depthBuffer: true, samples: 0 });
    this.rt.texture.colorSpace = THREE.SRGBColorSpace;
    this.rt.texture.minFilter = THREE.LinearFilter;
    this.rt.texture.magFilter = THREE.LinearFilter;
    this.rt.texture.generateMipmaps = false;
    this.cam = new THREE.PerspectiveCamera();
    this.cam.layers.enable(1);
    this.texMatrix = new THREE.Matrix4();
    this.clip = new THREE.Plane(new THREE.Vector3(0, 1, 0), -(planeY - 0.035));
  }
  resize(w, h) {
    const rw = Math.max(64, Math.min(this.maxW, Math.round(w * this.scale)));
    const rh = Math.max(64, Math.round(rw * h / w));
    if (this.rt.width !== rw || this.rt.height !== rh) this.rt.setSize(rw, rh);
  }
  render(renderer, scene, camera) {
    const c = this.cam;
    const py = this.planeY;
    _v1.setFromMatrixPosition(camera.matrixWorld);
    _dir.set(0, 0, -1).transformDirection(camera.matrixWorld);
    _up.set(0, 1, 0).transformDirection(camera.matrixWorld);
    _v2.copy(_v1).add(_dir);
    // 镜像相机（位于平面下方，向上看）
    c.position.set(_v1.x, 2 * py - _v1.y, _v1.z);
    c.up.set(_up.x, -_up.y, _up.z);
    c.lookAt(_v2.x, 2 * py - _v2.y, _v2.z);
    c.projectionMatrix.copy(camera.projectionMatrix);
    c.projectionMatrixInverse.copy(camera.projectionMatrixInverse);
    c.updateMatrixWorld(true);
    c.matrixWorldInverse.copy(c.matrixWorld).invert();

    // 斜切近裁剪面（Eric Lengyel 方法，同 three Reflector）：裁掉镜面以下的几何
    _planePoint.set(0, py, 0);
    _plane.setFromNormalAndCoplanarPoint(_planeNormal, _planePoint);
    _plane.applyMatrix4(c.matrixWorldInverse);
    _clipPlane.set(_plane.normal.x, _plane.normal.y, _plane.normal.z, _plane.constant);
    const pm = c.projectionMatrix;
    _q.x = (Math.sign(_clipPlane.x) + pm.elements[8]) / pm.elements[0];
    _q.y = (Math.sign(_clipPlane.y) + pm.elements[9]) / pm.elements[5];
    _q.z = -1.0;
    _q.w = (1.0 + pm.elements[10]) / pm.elements[14];
    _clipPlane.multiplyScalar(2.0 / _clipPlane.dot(_q));
    pm.elements[2] = _clipPlane.x;
    pm.elements[6] = _clipPlane.y;
    pm.elements[10] = _clipPlane.z + 1.0 - 0.004;
    pm.elements[14] = _clipPlane.w;

    // 纹理矩阵：bias * projection * viewInverse
    this.texMatrix.copy(_bias).multiply(camera.projectionMatrix).multiply(c.matrixWorldInverse);

    const prevTarget = renderer.getRenderTarget();
    const prevClip = renderer.clippingPlanes;
    renderer.shadowMap.autoUpdate = false;
    renderer.clippingPlanes = [this.clip];
    renderer.setRenderTarget(this.rt);
    renderer.setClearColor(0x000000, 1);
    renderer.clear(true, true, true);
    renderer.render(scene, c);
    renderer.clippingPlanes = prevClip;
    renderer.setRenderTarget(prevTarget);
  }
}

const compositeFrag = /* glsl */`
precision highp float;
varying vec2 vUv;
uniform sampler2D tColor;
uniform sampler2D tNormal;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uAspect;
uniform float uNear;
uniform float uFar;
uniform float uNormalThr;
uniform float uDepthThr;
uniform float uEdgeStrength;
uniform float uEdgeWidth;
uniform vec3 uEdgeColor;

float linDepth(vec2 uv) {
  float d = texture2D(tDepth, uv).x;
  float z = d * 2.0 - 1.0;
  return (2.0 * uNear * uFar) / (uFar + uNear - z * (uFar - uNear));
}
vec3 nrm(vec2 uv) { return texture2D(tNormal, uv).xyz * 2.0 - 1.0; }

void main() {
  vec3 col = texture2D(tColor, vUv).rgb;
  vec2 px = uTexel * uEdgeWidth;

  // 法线边缘（Sobel 简化）
  vec3 nx = nrm(vUv + vec2(px.x, 0.0)) - nrm(vUv - vec2(px.x, 0.0));
  vec3 ny = nrm(vUv + vec2(0.0, px.y)) - nrm(vUv - vec2(0.0, px.y));
  vec3 nd1 = nrm(vUv + px) - nrm(vUv - px);
  vec3 nd2 = nrm(vUv + vec2(px.x, -px.y)) - nrm(vUv - vec2(px.x, -px.y));
  float nEdge = max(max(length(nx), length(ny)) * 1.35, max(length(nd1), length(nd2)) * 0.95);

  // 深度边缘（相对跳变）
  float dC = linDepth(vUv);
  float d1 = linDepth(vUv + vec2(px.x, 0.0));
  float d2 = linDepth(vUv - vec2(px.x, 0.0));
  float d3 = linDepth(vUv + vec2(0.0, px.y));
  float d4 = linDepth(vUv - vec2(0.0, px.y));
  float d5 = linDepth(vUv + px);
  float d6 = linDepth(vUv - px);
  float d7 = linDepth(vUv + vec2(px.x, -px.y));
  float d8 = linDepth(vUv - vec2(px.x, -px.y));
  float dMin = min(dC, min(min(min(d1, d2), min(d3, d4)), min(min(d5, d6), min(d7, d8))));
  float dMax = max(dC, max(max(max(d1, d2), max(d3, d4)), max(max(d5, d6), max(d7, d8))));
  float rel = (dMax - dMin) / max(dC, 0.001);

  float eN = smoothstep(uNormalThr, uNormalThr * 2.1, nEdge);
  float eD = smoothstep(uDepthThr, uDepthThr * 2.2, rel);
  float e = clamp(max(eN, eD) * uEdgeStrength, 0.0, 1.0);

  // 高调通透调色
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  col = mix(vec3(lum), col, 1.08);
  col = col * 1.012 + 0.010;
  // 非常轻的暗角
  vec2 q = (vUv - 0.5) * vec2(1.0, 1.0 / uAspect * 1.15 + 0.12);
  col *= 1.0 - 0.085 * smoothstep(0.32, 0.82, length(q));

  // 轮廓线：深青，随底色微调
  vec3 lineCol = mix(col * 0.32, uEdgeColor, 0.62);
  col = mix(col, lineCol, e * 0.84);

  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}
`;

const compositeVert = /* glsl */`
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

export class RenderPipeline {
  constructor(renderer) {
    this.renderer = renderer;
    this.width = 4; this.height = 4;
    this.reflections = [];
    this.colorRT = null;
    this.normalRT = null;
    this.normalMat = new THREE.MeshNormalMaterial({ side: THREE.DoubleSide });
    this.quadScene = new THREE.Scene();
    this.quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.uniforms = {
      tColor: { value: null },
      tNormal: { value: null },
      tDepth: { value: null },
      uTexel: { value: new THREE.Vector2(1 / 4, 1 / 4) },
      uAspect: { value: 1 },
      uNear: { value: 0.1 },
      uFar: { value: 400 },
      uNormalThr: { value: 0.62 },
      uDepthThr: { value: 0.055 },
      uEdgeStrength: { value: 0.92 },
      uEdgeWidth: { value: 1.0 },
      uEdgeColor: { value: new THREE.Vector3(0.105, 0.215, 0.26) },
    };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.uniforms,
      vertexShader: compositeVert,
      fragmentShader: compositeFrag,
      depthTest: false,
      depthWrite: false,
    });
    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), mat);
    quad.frustumCulled = false;
    this.quadScene.add(quad);
    this.stats = { frames: 0 };
  }

  addReflection(rp) {
    this.reflections.push(rp);
    if (this.width > 4) rp.resize(this.width, this.height);
    return rp;
  }

  setQuality({ edgeStrength, edgeWidth, normalThr, depthThr } = {}) {
    const u = this.uniforms;
    if (edgeStrength !== undefined) u.uEdgeStrength.value = edgeStrength;
    if (edgeWidth !== undefined) u.uEdgeWidth.value = edgeWidth;
    if (normalThr !== undefined) u.uNormalThr.value = normalThr;
    if (depthThr !== undefined) u.uDepthThr.value = depthThr;
  }

  _disposeTargets() {
    if (this.colorRT) { this.colorRT.depthTexture?.dispose(); this.colorRT.dispose(); }
    if (this.normalRT) { this.normalRT.depthTexture?.dispose(); this.normalRT.dispose(); }
    this.colorRT = this.normalRT = null;
  }

  resize(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (w === this.width && h === this.height) return;
    this.width = w; this.height = h;
    this._disposeTargets();
    const samples = (w * h > 5.2e6) ? 2 : 4;
    const colorRT = new THREE.WebGLRenderTarget(w, h, {
      depthBuffer: true, stencilBuffer: false, samples,
      minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, generateMipmaps: false,
    });
    colorRT.texture.colorSpace = THREE.SRGBColorSpace;
    const normalRT = new THREE.WebGLRenderTarget(w, h, {
      depthBuffer: true, stencilBuffer: false, samples: 0,
      minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, generateMipmaps: false,
    });
    const depthTex = new THREE.DepthTexture(w, h);
    depthTex.type = THREE.UnsignedIntType;
    depthTex.minFilter = THREE.NearestFilter;
    depthTex.magFilter = THREE.NearestFilter;
    normalRT.depthTexture = depthTex;
    this.colorRT = colorRT; this.normalRT = normalRT;
    this.uniforms.tColor.value = colorRT.texture;
    this.uniforms.tNormal.value = normalRT.texture;
    this.uniforms.tDepth.value = depthTex;
    this.uniforms.uTexel.value.set(1 / w, 1 / h);
    this.uniforms.uAspect.value = w / h;
    for (const rp of this.reflections) rp.resize(w, h);
  }

  // 主渲染：倒影通道 → 主颜色（MSAA→sRGB）→ 法线/深度 → 合成描边
  render(scene, camera) {
    const r = this.renderer;
    const w = this.width, h = this.height;
    camera.updateMatrixWorld();

    // 1) 倒影通道（使用上一帧阴影贴图即可，本帧主通道前再更新）
    r.shadowMap.autoUpdate = false;
    for (const rp of this.reflections) rp.render(r, scene, camera);

    // 2) 主颜色
    r.shadowMap.needsUpdate = true;
    r.setRenderTarget(this.colorRT);
    r.setClearColor(0xdff3ef, 1);
    r.clear(true, true, true);
    r.render(scene, camera);

    // 3) 法线 + 深度（只渲染不透明主体层 0）
    const mask = camera.layers.mask;
    const prevOverride = scene.overrideMaterial;
    camera.layers.set(0);
    scene.overrideMaterial = this.normalMat;
    r.setRenderTarget(this.normalRT);
    r.setClearColor(0x8080ff, 1);
    r.clear(true, true, true);
    r.render(scene, camera);
    scene.overrideMaterial = prevOverride;
    camera.layers.mask = mask;

    // 4) 合成输出
    this.uniforms.uNear.value = camera.near;
    this.uniforms.uFar.value = camera.far;
    r.setRenderTarget(null);
    r.setViewport(0, 0, w, h);
    r.setScissorTest(false);
    r.render(this.quadScene, this.quadCam);
    r.shadowMap.autoUpdate = true;
    this.stats.frames++;
  }
}