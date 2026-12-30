import * as THREE from "../vendor/three.module.min.js";

const VERT = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

const BRIGHT_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform float uThreshold;
uniform float uKnee;
void main() {
  vec3 c = texture2D(tScene, vUv).rgb;
  float br = max(max(c.r, c.g), c.b);
  float soft = clamp((br - uThreshold + uKnee) / (2.0 * uKnee), 0.0, 1.0);
  float contrib = max(soft * soft * uKnee * 2.0, br - uThreshold) / max(br, 0.0001);
  gl_FragColor = vec4(c * contrib, 1.0);
}
`;

const BLUR_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tInput;
uniform vec2 uTexel;
uniform vec2 uDirection;
uniform float uRadius;
void main() {
  vec2 dir = uDirection * uTexel * uRadius;
  vec3 sum = texture2D(tInput, vUv).rgb * 0.227027;
  sum += texture2D(tInput, vUv + dir * 1.3846153846).rgb * 0.3162162162;
  sum += texture2D(tInput, vUv - dir * 1.3846153846).rgb * 0.3162162162;
  sum += texture2D(tInput, vUv + dir * 3.2307692308).rgb * 0.0702702703;
  sum += texture2D(tInput, vUv - dir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(max(sum, 0.0), 1.0);
}
`;

const COPY_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tInput;
void main() {
  gl_FragColor = vec4(texture2D(tInput, vUv).rgb, 1.0);
}
`;

const COMPOSITE_FRAG = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D tScene;
uniform sampler2D tHalf;
uniform sampler2D tQuarter;
uniform float uTime;
uniform float uBloom;
uniform float uExposure;
uniform float uGrain;
uniform float uVignette;
uniform vec2 uResolution;
uniform float uDesaturate;
uniform vec3 uTint;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

vec3 aces(vec3 x) {
  const float a = 2.51;
  const float b = 0.03;
  const float c = 2.43;
  const float d = 0.59;
  const float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec3 scene = texture2D(tScene, vUv).rgb;
  vec3 bloomHalf = texture2D(tHalf, vUv).rgb;
  vec3 bloomQuarter = texture2D(tQuarter, vUv).rgb;
  vec3 col = scene + (bloomHalf * 0.56 + bloomQuarter * 0.74) * uBloom;

  // optical edge softening: very subtle warm highlight bloom
  col *= uExposure;
  col = aces(col);

  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(col, col * uTint, 0.32);
  // Deep shadows lean mineral green; warm highlights lean brass.
  col = mix(col, col * vec3(0.88, 1.0, 0.955), (1.0 - smoothstep(0.0, 0.42, l)) * 0.36);
  col = mix(col, col * vec3(1.055, 1.0, 0.92), smoothstep(0.55, 1.0, l) * 0.4);

  if (uDesaturate > 0.001) {
    float g = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(col, vec3(g), uDesaturate);
  }

  vec2 q = vUv - 0.5;
  float vig = smoothstep(0.86, 0.22, length(q * vec2(1.12, 1.0)));
  col *= mix(0.68, 1.0, vig * uVignette + (1.0 - uVignette));

  // cold press paper grain
  vec2 np = floor(vUv * uResolution);
  float grain = hash21(np + fract(uTime) * vec2(17.13, 31.71)) - 0.5;
  float grainSoft = hash21(floor(np * 0.5) + fract(uTime) * vec2(3.1, 7.9)) - 0.5;
  col += (grain * 0.72 + grainSoft * 0.28) * uGrain * mix(1.25, 0.6, l);

  col = max(col, vec3(0.0));
  vec3 lo = col * 12.92;
  vec3 hi = 1.055 * pow(col, vec3(1.0 / 2.4)) - 0.055;
  col = mix(lo, hi, step(vec3(0.0031308), col));
  gl_FragColor = vec4(col, 1.0);
}
`;

export class PostFX {
  constructor(renderer) {
    this.renderer = renderer;
    this.quadScene = new THREE.Scene();
    this.quadCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), null);
    this.quad.frustumCulled = false;
    this.quadScene.add(this.quad);

    const hasFloat =
      renderer.capabilities.isWebGL2 &&
      (renderer.extensions.has("EXT_color_buffer_half_float") ||
        renderer.extensions.has("EXT_color_buffer_float"));
    this.targetType = hasFloat ? THREE.HalfFloatType : THREE.UnsignedByteType;

    const rt = (w, h, depth) =>
      new THREE.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), {
        type: this.targetType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: !!depth,
        stencilBuffer: false,
        generateMipmaps: false,
      });

    this.rtScene = rt(1, 1, true);
    this.rtSceneB = rt(1, 1, true);
    this.rtBright = rt(1, 1, false);
    this.rtHalfA = rt(1, 1, false);
    this.rtHalfB = rt(1, 1, false);
    this.rtQuarterA = rt(1, 1, false);
    this.rtQuarterB = rt(1, 1, false);

    this.materials = {
      bright: new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null },
          uThreshold: { value: 0.72 },
          uKnee: { value: 0.28 },
        },
        vertexShader: VERT,
        fragmentShader: BRIGHT_FRAG,
        depthTest: false,
        depthWrite: false,
      }),
      blur: new THREE.ShaderMaterial({
        uniforms: {
          tInput: { value: null },
          uTexel: { value: new THREE.Vector2(1, 1) },
          uDirection: { value: new THREE.Vector2(1, 0) },
          uRadius: { value: 1.25 },
        },
        vertexShader: VERT,
        fragmentShader: BLUR_FRAG,
        depthTest: false,
        depthWrite: false,
      }),
      copy: new THREE.ShaderMaterial({
        uniforms: { tInput: { value: null } },
        vertexShader: VERT,
        fragmentShader: COPY_FRAG,
        depthTest: false,
        depthWrite: false,
      }),
      composite: new THREE.ShaderMaterial({
        uniforms: {
          tScene: { value: null },
          tHalf: { value: null },
          tQuarter: { value: null },
          uTime: { value: 0 },
          uBloom: { value: 0.78 },
          uExposure: { value: 1.05 },
          uGrain: { value: 0.036 },
          uVignette: { value: 1 },
          uResolution: { value: new THREE.Vector2(1, 1) },
          uDesaturate: { value: 0 },
          uTint: { value: new THREE.Color(1.02, 1.0, 0.97) },
        },
        vertexShader: VERT,
        fragmentShader: COMPOSITE_FRAG,
        depthTest: false,
        depthWrite: false,
      }),
      mix: new THREE.ShaderMaterial({
        uniforms: {
          tA: { value: null },
          tB: { value: null },
          uMix: { value: 0 },
          uMode: { value: 0 },
          uAspect: { value: 1.6 },
        },
        vertexShader: VERT,
        fragmentShader: /* glsl */ `
          precision highp float;
          varying vec2 vUv;
          uniform sampler2D tA;
          uniform sampler2D tB;
          uniform float uMix;
          uniform float uMode;
          uniform float uAspect;
          void main() {
            float m = clamp(uMix, 0.0, 1.0);
            if (uMode < 0.5) {
              // horizontal light sweep with slight zoom
              float edge = mix(-0.25, 1.25, m);
              float d = smoothstep(0.16, 0.0, abs(vUv.x - edge));
              gl_FragColor = vec4(mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, smoothstep(edge - 0.08, edge + 0.08, vUv.x)) + vec3(1.0, 0.82, 0.55) * d * 0.25, 1.0);
            } else if (uMode < 1.5) {
              // radial iris with zoom pull into centre
              vec2 c = vUv - 0.5;
              c.x *= uAspect;
              float r = length(c);
              float radius = mix(1.15, 0.0, m);
              float mask = smoothstep(radius + 0.12, radius - 0.12, r);
              vec2 zUv = 0.5 + (vUv - 0.5) * mix(1.0, 0.62, m);
              vec3 cb = texture2D(tB, zUv).rgb;
              vec3 ca = texture2D(tA, vUv).rgb;
              gl_FragColor = vec4(mix(ca, cb, mask), 1.0);
            } else {
              // soft vertical rise
              float yEdge = mix(-0.2, 1.2, m);
              float mask = smoothstep(yEdge - 0.12, yEdge + 0.12, vUv.y);
              gl_FragColor = vec4(mix(texture2D(tA, vUv).rgb, texture2D(tB, vUv).rgb, mask), 1.0);
            }
          }
        `,
        depthTest: false,
        depthWrite: false,
      }),
    };
    this.size = { w: 1, h: 1 };
  }

  setSize(width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (this.size.w === w && this.size.h === h) return;
    this.size.w = w;
    this.size.h = h;
    const resize = (rt, ww, hh) => rt.setSize(Math.max(1, ww), Math.max(1, hh));
    resize(this.rtScene, w, h);
    resize(this.rtSceneB, w, h);
    resize(this.rtBright, Math.ceil(w / 2), Math.ceil(h / 2));
    resize(this.rtHalfA, Math.ceil(w / 2), Math.ceil(h / 2));
    resize(this.rtHalfB, Math.ceil(w / 2), Math.ceil(h / 2));
    resize(this.rtQuarterA, Math.ceil(w / 4), Math.ceil(h / 4));
    resize(this.rtQuarterB, Math.ceil(w / 4), Math.ceil(h / 4));
    this.materials.composite.uniforms.uResolution.value.set(w, h);
    this.materials.mix.uniforms.uAspect.value = w / h;
  }

  _draw(material, target) {
    this.quad.material = material;
    this.renderer.setRenderTarget(target || null);
    this.renderer.render(this.quadScene, this.quadCamera);
  }

  _renderSceneTo(scene, camera, target) {
    this.renderer.setRenderTarget(target);
    this.renderer.setClearColor(0x050908, 1);
    this.renderer.clear(true, true, true);
    this.renderer.render(scene, camera);
  }

  _bloomPass(params) {
    const renderer = this.renderer;
    const bright = this.materials.bright;
    bright.uniforms.tScene.value = this.rtScene.texture;
    bright.uniforms.uThreshold.value = params.threshold ?? 0.72;
    bright.uniforms.uKnee.value = params.knee ?? 0.28;
    this._draw(bright, this.rtBright);

    const blur = this.materials.blur;
    const halfTexel = new THREE.Vector2(1 / this.rtHalfA.width, 1 / this.rtHalfA.height);
    const quarterTexel = new THREE.Vector2(1 / this.rtQuarterA.width, 1 / this.rtQuarterA.height);

    // Half-resolution blur: H V H V
    blur.uniforms.uTexel.value.copy(halfTexel);
    blur.uniforms.uRadius.value = params.bloomRadius ?? 1.35;
    blur.uniforms.tInput.value = this.rtBright.texture;
    blur.uniforms.uDirection.value.set(1, 0);
    this._draw(blur, this.rtHalfA);
    blur.uniforms.tInput.value = this.rtHalfA.texture;
    blur.uniforms.uDirection.value.set(0, 1);
    this._draw(blur, this.rtHalfB);
    blur.uniforms.uRadius.value *= 1.35;
    blur.uniforms.tInput.value = this.rtHalfB.texture;
    blur.uniforms.uDirection.value.set(1, 0);
    this._draw(blur, this.rtHalfA);
    blur.uniforms.tInput.value = this.rtHalfA.texture;
    blur.uniforms.uDirection.value.set(0, 1);
    this._draw(blur, this.rtHalfB);

    // Quarter-resolution wider halo
    const copy = this.materials.copy;
    copy.uniforms.tInput.value = this.rtHalfB.texture;
    this._draw(copy, this.rtQuarterA);

    blur.uniforms.uTexel.value.copy(quarterTexel);
    blur.uniforms.uRadius.value = 1.9;
    blur.uniforms.tInput.value = this.rtQuarterA.texture;
    blur.uniforms.uDirection.value.set(1, 0);
    this._draw(blur, this.rtQuarterB);
    blur.uniforms.tInput.value = this.rtQuarterB.texture;
    blur.uniforms.uDirection.value.set(0, 1);
    this._draw(blur, this.rtQuarterA);
    blur.uniforms.uRadius.value *= 1.5;
    blur.uniforms.tInput.value = this.rtQuarterA.texture;
    blur.uniforms.uDirection.value.set(1, 0);
    this._draw(blur, this.rtQuarterB);
    blur.uniforms.tInput.value = this.rtQuarterB.texture;
    blur.uniforms.uDirection.value.set(0, 1);
    this._draw(blur, this.rtQuarterA);
    return this.rtQuarterA.texture;
  }

  _composite(params, time) {
    const comp = this.materials.composite;
    comp.uniforms.tScene.value = this.rtScene.texture;
    comp.uniforms.tHalf.value = this.rtHalfB.texture;
    comp.uniforms.tQuarter.value = this.rtQuarterA.texture;
    comp.uniforms.uTime.value = time;
    comp.uniforms.uBloom.value = params.bloom ?? 0.78;
    comp.uniforms.uExposure.value = params.exposure ?? 1.05;
    comp.uniforms.uGrain.value = params.grain ?? 0.036;
    comp.uniforms.uVignette.value = params.vignette ?? 1;
    comp.uniforms.uDesaturate.value = params.desaturate ?? 0;
    if (params.tint) comp.uniforms.uTint.value.copy(params.tint);
    else comp.uniforms.uTint.value.setRGB(1.02, 1.0, 0.97);
    this._draw(comp, null);
  }

  render(scene, camera, params = {}, time = 0) {
    this._renderSceneTo(scene, camera, this.rtScene);
    this._bloomPass(params);
    this._composite(params, time);
    this.renderer.setRenderTarget(null);
  }

  /**
   * Blend two scenes during chapter transitions using a light-sweep or iris
   * mask. Both scenes render into their own HDR buffers before the mix.
   */
  renderBlend(sceneA, cameraA, sceneB, cameraB, mix, mode, params = {}, time = 0) {
    const m = Math.max(0, Math.min(1, mix));
    this._renderSceneTo(sceneA, cameraA, this.rtScene);
    this._renderSceneTo(sceneB, cameraB, this.rtSceneB);

    if (!this.rtMix) {
      this.rtMix = new THREE.WebGLRenderTarget(this.size.w, this.size.h, {
        type: this.targetType,
        format: THREE.RGBAFormat,
        minFilter: THREE.LinearFilter,
        magFilter: THREE.LinearFilter,
        depthBuffer: false,
        stencilBuffer: false,
        generateMipmaps: false,
      });
    }
    this.rtMix.setSize(this.size.w, this.size.h);

    const mixMat = this.materials.mix;
    mixMat.uniforms.tA.value = this.rtScene.texture;
    mixMat.uniforms.tB.value = this.rtSceneB.texture;
    mixMat.uniforms.uMix.value = m;
    mixMat.uniforms.uMode.value = mode;
    this._draw(mixMat, this.rtMix);

    // The mixed full-resolution buffer temporarily stands in for rtScene so
    // the regular bloom + composite pipeline grades the combined image.
    const previous = this.rtScene;
    this.rtScene = this.rtMix;
    this._bloomPass(params);
    this._composite(params, time);
    this.rtScene = previous;
    this.renderer.setRenderTarget(null);
  }
}