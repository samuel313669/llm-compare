import * as THREE from '../vendor/three.module.min.js';

/**
 * WebGL2 Screen-Space Anime Post-Processor:
 * - Renders scene color + DepthTexture into an offscreen WebGLRenderTarget (samples: 0 for 100% ANGLE/SwiftShader compatibility)
 * - Detects crisp, slender anime illustration outlines (轮廓线清晰而纤细) via depth & reconstructed surface-normal discontinuities
 * - Applies high-key watercolor sunshower warmth and lightweight FXAA anti-aliasing
 */
export class AnimePostProcessor {
  constructor(renderer, width, height) {
    this.renderer = renderer;
    this.width = Math.max(1, width);
    this.height = Math.max(1, height);

    const depthTexture = new THREE.DepthTexture(this.width, this.height, THREE.UnsignedIntType);
    depthTexture.minFilter = THREE.NearestFilter;
    depthTexture.magFilter = THREE.NearestFilter;

    this.target = new THREE.WebGLRenderTarget(this.width, this.height, {
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      format: THREE.RGBAFormat,
      type: THREE.UnsignedByteType,
      depthBuffer: true,
      depthTexture,
      samples: 0,
    });

    this.postScene = new THREE.Scene();
    this.postCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

    this.material = new THREE.ShaderMaterial({
      depthTest: false,
      depthWrite: false,
      uniforms: {
        tDiffuse: { value: this.target.texture },
        tDepth: { value: depthTexture },
        uResolution: { value: new THREE.Vector2(this.width, this.height) },
        uCameraNear: { value: 0.25 },
        uCameraFar: { value: 260.0 },
      },
      vertexShader: /* glsl */ `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = vec4(position.xy, 0.0, 1.0);
        }
      `,
      fragmentShader: /* glsl */ `
        uniform sampler2D tDiffuse;
        uniform sampler2D tDepth;
        uniform vec2 uResolution;
        uniform float uCameraNear;
        uniform float uCameraFar;
        varying vec2 vUv;

        float getLinearDepth(vec2 uv) {
          float z = texture2D(tDepth, clamp(uv, 0.0005, 0.9995)).x;
          float viewZ = (uCameraNear * uCameraFar) / ((uCameraFar - uCameraNear) * z - uCameraFar);
          return -viewZ;
        }

        float luma(vec3 c) {
          return dot(c, vec3(0.299, 0.587, 0.114));
        }

        void main() {
          vec2 texel = 1.0 / uResolution;

          // Lightweight 5-tap FXAA-style edge-aware color smoothing
          vec3 cM = texture2D(tDiffuse, vUv).rgb;
          vec3 cN = texture2D(tDiffuse, vUv + vec2(0.0, texel.y)).rgb;
          vec3 cS = texture2D(tDiffuse, vUv - vec2(0.0, texel.y)).rgb;
          vec3 cE = texture2D(tDiffuse, vUv + vec2(texel.x, 0.0)).rgb;
          vec3 cW = texture2D(tDiffuse, vUv - vec2(texel.x, 0.0)).rgb;

          float lM = luma(cM);
          float lMin = min(lM, min(min(luma(cN), luma(cS)), min(luma(cE), luma(cW))));
          float lMax = max(lM, max(max(luma(cN), luma(cS)), max(luma(cE), luma(cW))));
          vec3 baseCol = (lMax - lMin > 0.08)
            ? (cM * 0.52 + (cN + cS + cE + cW) * 0.12)
            : cM;

          // Slender anime outline detection from depth & second-derivative crease discontinuity
          float dC = getLinearDepth(vUv);
          if (dC < uCameraFar * 0.88) {
            float dL = getLinearDepth(vUv - vec2(texel.x, 0.0));
            float dR = getLinearDepth(vUv + vec2(texel.x, 0.0));
            float dU = getLinearDepth(vUv + vec2(0.0, texel.y));
            float dD = getLinearDepth(vUv - vec2(0.0, texel.y));

            // Silhouette depth jump normalized by view depth
            float gradX = abs(dR - dL);
            float gradY = abs(dU - dD);
            float silhouette = (gradX + gradY) / max(dC * 0.065, 0.12);

            // Crease / corner normal change via Laplacian of linear depth
            float lapX = abs((dR - dC) - (dC - dL));
            float lapY = abs((dU - dC) - (dC - dD));
            float crease = (lapX + lapY) / max(dC * 0.042, 0.08);

            float distFade = 1.0 - smoothstep(26.0, 72.0, dC);
            float edge = max(
              smoothstep(0.55, 1.05, silhouette),
              smoothstep(0.75, 1.35, crease) * 0.62
            ) * distFade;

            // Deep sea-teal / slate anime illustration ink line (#1f4252)
            vec3 inkCol = mix(vec3(0.13, 0.27, 0.34), baseCol * 0.42, 0.28);
            baseCol = mix(baseCol, inkCol, clamp(edge * 0.72, 0.0, 0.76));
          }

          // Subtle high-key watercolor sunshower luminosity polish
          vec2 vig = vUv - 0.5;
          float sunCorner = clamp((0.5 - vUv.y) * -0.25 + (vUv.x - 0.2) * 0.18 + 0.25, 0.0, 0.4);
          baseCol += vec3(0.025, 0.020, 0.008) * sunCorner;
          baseCol *= 1.0 - dot(vig, vig) * 0.08;

          gl_FragColor = vec4(clamp(baseCol, 0.0, 1.0), 1.0);
        }
      `,
    });

    const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.material);
    quad.frustumCulled = false;
    this.postScene.add(quad);
  }

  setSize(width, height) {
    const w = Math.max(1, Math.floor(width));
    const h = Math.max(1, Math.floor(height));
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    this.target.setSize(w, h);
    this.target.depthTexture.image.width = w;
    this.target.depthTexture.image.height = h;
    this.material.uniforms.uResolution.value.set(w, h);
  }

  render(scene, camera) {
    this.material.uniforms.uCameraNear.value = camera.near;
    this.material.uniforms.uCameraFar.value = camera.far;

    this.renderer.setRenderTarget(this.target);
    this.renderer.clear();
    this.renderer.render(scene, camera);

    this.renderer.setRenderTarget(null);
    this.renderer.render(this.postScene, this.postCamera);
  }
}
