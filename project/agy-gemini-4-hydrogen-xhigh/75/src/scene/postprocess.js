import * as THREE from 'three';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';

export function createPostPipeline(renderer, scene, camera) {
  const size = renderer.getSize(new THREE.Vector2());
  const pr = renderer.getPixelRatio();
  const rw = Math.max(1, Math.floor(size.width * pr));
  const rh = Math.max(1, Math.floor(size.height * pr));

  const sceneRT = new THREE.WebGLRenderTarget(rw, rh, {
    type: THREE.UnsignedByteType,
    minFilter: THREE.LinearFilter,
    magFilter: THREE.LinearFilter,
    depthBuffer: true,
  });

  const gbufRT = new THREE.WebGLRenderTarget(rw, rh, {
    type: THREE.UnsignedByteType,
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    depthBuffer: true,
  });

  // Encodes view-space normal (xy in RG) + 16-bit linear depth (BA) into plain UnsignedByte RGBA
  const gbufMaterial = new THREE.ShaderMaterial({
    side: THREE.FrontSide,
    vertexShader: /* glsl */ `
      varying vec3 vViewN;
      varying float vViewZ;
      void main() {
        vec4 mvPos = vec4(position, 1.0);
        vec3 nObj = normal;
        #ifdef USE_INSTANCING
          mvPos = instanceMatrix * mvPos;
          nObj = mat3(instanceMatrix) * nObj;
        #endif
        mvPos = modelViewMatrix * mvPos;
        vViewZ = -mvPos.z;
        vViewN = normalize(normalMatrix * nObj);
        gl_Position = projectionMatrix * mvPos;
      }
    `,
    fragmentShader: /* glsl */ `
      varying vec3 vViewN;
      varying float vViewZ;
      void main() {
        vec3 n = normalize(vViewN);
        if (!gl_FrontFacing) n = -n;
        float dNorm = clamp(vViewZ / 68.0, 0.0, 0.9999);
        float dHi = floor(dNorm * 255.0) / 255.0;
        float dLo = fract(dNorm * 255.0);
        gl_FragColor = vec4(n.x * 0.5 + 0.5, n.y * 0.5 + 0.5, dHi, dLo);
      }
    `,
  });

  // Composite pass: sepia-indigo anime ink outlines + subtle bloom + tone mapping & sRGB output
  const compositeMat = new THREE.ShaderMaterial({
    uniforms: {
      tScene: { value: sceneRT.texture },
      tGBuf: { value: gbufRT.texture },
      uResolution: { value: new THREE.Vector2(rw, rh) },
      uInkColor: { value: new THREE.Color(0x3a2b36) },
      uInkOpacity: { value: 0.52 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = vec4(position.xy, 0.0, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tScene;
      uniform sampler2D tGBuf;
      uniform vec2 uResolution;
      uniform vec3 uInkColor;
      uniform float uInkOpacity;
      varying vec2 vUv;

      float decodeDepth(vec4 g) {
        return (g.b + g.a / 255.0) * 68.0;
      }

      vec3 decodeNormal(vec4 g) {
        vec2 xy = g.rg * 2.0 - 1.0;
        float nz = sqrt(max(0.0, 1.0 - dot(xy, xy)));
        return normalize(vec3(xy, nz));
      }

      void main() {
        vec2 px = 1.0 / max(uResolution, vec2(1.0));
        vec4 c0 = texture2D(tScene, vUv);
        vec4 gC = texture2D(tGBuf, vUv);
        float zC = decodeDepth(gC);

        vec3 b1 = texture2D(tScene, vUv + vec2(px.x, px.y) * 2.2).rgb;
        vec3 b2 = texture2D(tScene, vUv + vec2(-px.x, px.y) * 2.2).rgb;
        vec3 b3 = texture2D(tScene, vUv + vec2(px.x, -px.y) * 2.2).rgb;
        vec3 b4 = texture2D(tScene, vUv + vec2(-px.x, -px.y) * 2.2).rgb;
        vec3 avgB = (b1 + b2 + b3 + b4) * 0.25;
        float bLuma = dot(avgB, vec3(0.299, 0.587, 0.114));
        vec3 bloomAdd = avgB * smoothstep(0.76, 1.0, bLuma) * 0.20;

        vec3 col = c0.rgb + bloomAdd;

        if ((gC.r + gC.g + gC.b + gC.a) >= 0.002 && zC < 67.5) {
          vec4 gL = texture2D(tGBuf, vUv - vec2(px.x, 0.0));
          vec4 gR = texture2D(tGBuf, vUv + vec2(px.x, 0.0));
          vec4 gD = texture2D(tGBuf, vUv - vec2(0.0, px.y));
          vec4 gU = texture2D(tGBuf, vUv + vec2(0.0, px.y));

          float zL = decodeDepth(gL);
          float zR = decodeDepth(gR);
          float zD = decodeDepth(gD);
          float zU = decodeDepth(gU);

          float lapX = abs(zL + zR - 2.0 * zC);
          float lapY = abs(zD + zU - 2.0 * zC);
          float depthEdge = smoothstep(0.018, 0.055, (lapX + lapY) / max(0.35, zC));

          vec3 nC = decodeNormal(gC);
          vec3 nR = decodeNormal(gR);
          vec3 nU = decodeNormal(gU);
          float contR = 1.0 - smoothstep(0.015, 0.05, abs(zR - zC) / max(0.5, zC));
          float contU = 1.0 - smoothstep(0.015, 0.05, abs(zU - zC) / max(0.5, zC));
          float crease = max((1.0 - clamp(dot(nC, nR), 0.0, 1.0)) * contR, (1.0 - clamp(dot(nC, nU), 0.0, 1.0)) * contU);
          float normalEdge = smoothstep(0.24, 0.56, crease) * 0.62;

          float distFade = 1.0 - smoothstep(32.0, 58.0, zC);
          float edge = clamp(max(depthEdge, normalEdge), 0.0, 1.0) * distFade * uInkOpacity;
          col = mix(col, uInkColor, edge);
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });

  const quad = new FullScreenQuad(compositeMat);
  const _prevClearColor = new THREE.Color();

  function setSize(width, height, pixelRatio = renderer.getPixelRatio()) {
    renderer.setPixelRatio(pixelRatio);
    renderer.setSize(width, height, false);
    const ew = Math.max(1, Math.floor(width * pixelRatio));
    const eh = Math.max(1, Math.floor(height * pixelRatio));
    sceneRT.setSize(ew, eh);
    gbufRT.setSize(ew, eh);
    compositeMat.uniforms.uResolution.value.set(ew, eh);
  }

  function render() {
    const prevFog = scene.fog;
    const prevOverride = scene.overrideMaterial;
    renderer.getClearColor(_prevClearColor);
    const prevClearAlpha = renderer.getClearAlpha();

    // Pass 1: Normal full-color cel-shaded scene -> sceneRT
    renderer.setRenderTarget(sceneRT);
    renderer.clear();
    renderer.render(scene, camera);

    // Pass 2: Lightweight normal + depth -> gbufRT, skipping sky/fog/mist/steam/sunbeams
    const hidden = [];
    scene.traverse((obj) => {
      if (obj.isMesh && obj.visible && obj.material && obj.material.depthWrite === false) {
        hidden.push(obj);
        obj.visible = false;
      }
    });

    scene.fog = null;
    scene.overrideMaterial = gbufMaterial;
    renderer.setRenderTarget(gbufRT);
    renderer.setClearColor(0x000000, 0.0);
    renderer.clear();
    renderer.render(scene, camera);

    // Restore visibility, clear color, fog, overrideMaterial
    for (let i = 0; i < hidden.length; i++) hidden[i].visible = true;
    scene.overrideMaterial = prevOverride;
    scene.fog = prevFog;
    renderer.setClearColor(_prevClearColor, prevClearAlpha);

    // Pass 3: Composite anime outlines, glow, tone mapping & sRGB directly to screen
    renderer.setRenderTarget(null);
    quad.render(renderer);
  }

  return { setSize, render };
}
