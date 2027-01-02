import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CAMERA_PRESETS } from './config.js';

const _scnTransitionDuration = 0.65;

function _scnEaseOutCubic(t) {
  const inv = 1 - t;
  return 1 - inv * inv * inv;
}

/**
 * Generates a soft radial warm tungsten bokeh glow texture for subtle
 * off-center studio desk-lamp atmospheric spill behind the upper-left edge.
 */
function _scnCreateDeskLampHaloTexture() {
  const size = 256;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');

  const half = size * 0.5;
  const grad = ctx.createRadialGradient(half, half, 0, half, half, half);
  grad.addColorStop(0.0, 'rgba(255, 224, 168, 0.85)');
  grad.addColorStop(0.24, 'rgba(255, 188, 108, 0.48)');
  grad.addColorStop(0.55, 'rgba(235, 134, 58, 0.16)');
  grad.addColorStop(0.82, 'rgba(180, 86, 30, 0.04)');
  grad.addColorStop(1.0, 'rgba(120, 50, 16, 0.0)');

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;
  return texture;
}

/**
 * Manages the Three.js WebGLRenderer, warm tungsten studio PMREM environment,
 * desk-lamp lighting rig, PerspectiveCamera, OrbitControls, smooth preset
 * camera transitions, resize handling, and requestAnimationFrame render loop.
 */
export class SceneController {
  constructor(container, textureFactory) {
    this.container = container;
    this._frameCount = 0;
    this._rafId = null;
    this._lastTime = 0;
    this._onFrame = null;
    this._activePreset = 'hero';
    this._envRenderTarget = null;
    this._haloTexture = null;
    this._haloMaterial = null;
    this._disposed = false;
    this._renderPaused = false;

    const width = (container && container.clientWidth) || window.innerWidth || 1280;
    const height = (container && container.clientHeight) || window.innerHeight || 720;

    // 1. WebGLRenderer (museum-grade ACESFilmic + PCFSoft shadows)
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
      preserveDrawingBuffer: true,
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.12;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.domElement.style.display = 'block';

    if (container) {
      container.appendChild(this.renderer.domElement);
    }

    // 2. Scene & Warm Studio PMREM Environment
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x140e0a);
    this.scene.fog = new THREE.FogExp2(0x140e0a, 0.042);

    this._setupEnvironment(textureFactory);

    // 3. Warm Vintage Desk-Lamp Ambient Lighting Rig
    this.lights = this._setupLights();
    this._setupStudioHalo();

    // 4. Camera & OrbitControls initialized to 'hero' preset
    const hero = CAMERA_PRESETS.hero;
    this.camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 60);
    this.camera.position.set(hero.position[0], hero.position[1], hero.position[2]);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.065;
    this.controls.minDistance = 2.2;
    this.controls.maxDistance = 9.8;
    this.controls.maxPolarAngle = Math.PI * 0.475;
    this.controls.minPolarAngle = 0.08;
    this.controls.enablePan = false;
    this.controls.target.set(hero.target[0], hero.target[1], hero.target[2]);
    this.controls.update();

    // Smooth camera transition state
    this._transition = {
      active: false,
      elapsed: 0,
      duration: _scnTransitionDuration,
      fromPos: new THREE.Vector3(),
      toPos: new THREE.Vector3(),
      fromTarget: new THREE.Vector3(),
      toTarget: new THREE.Vector3(),
    };

    // Cancel camera preset easing immediately when the user orbits/zooms manually
    this._onControlsStart = () => {
      if (this._transition.active) {
        this._transition.active = false;
      }
    };
    this.controls.addEventListener('start', this._onControlsStart);

    // 5. Window resize handling
    this._onResize = () => this._handleResize();
    window.addEventListener('resize', this._onResize);
  }

  _setupEnvironment(textureFactory) {
    if (!textureFactory || typeof textureFactory.createWarmEnvEquirectTexture !== 'function') {
      return;
    }
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    pmrem.compileEquirectangularShader();

    const envEquirect = textureFactory.createWarmEnvEquirectTexture();
    this._envRenderTarget = pmrem.fromEquirectangular(envEquirect);
    this.scene.environment = this._envRenderTarget.texture;
    this.scene.environmentIntensity = 0.92;

    envEquirect.dispose();
    pmrem.dispose();
  }

  _setupLights() {
    // Cozy warm room fill
    const hemi = new THREE.HemisphereLight(0xffdfb8, 0x2a180d, 0.55);
    this.scene.add(hemi);

    // Primary warm tungsten desk-lamp spotlight with crisp soft shadows
    const deskSpot = new THREE.SpotLight(0xffc47a, 58, 18, Math.PI * 0.36, 0.62, 1.35);
    deskSpot.position.set(-2.85, 4.95, 2.35);
    deskSpot.target.position.set(-0.25, 1.0, 0.05);
    deskSpot.castShadow = true;
    deskSpot.shadow.mapSize.set(1024, 1024);
    deskSpot.shadow.bias = -0.00035;
    deskSpot.shadow.normalBias = 0.015;
    deskSpot.shadow.camera.near = 1.2;
    deskSpot.shadow.camera.far = 14;
    this.scene.add(deskSpot);
    this.scene.add(deskSpot.target);

    // Secondary butterfly-sheen key light opposite desk lamp across the platter
    const butterflyKey = new THREE.DirectionalLight(0xffdfa8, 1.35);
    butterflyKey.position.set(2.4, 4.2, -1.8);
    butterflyKey.target.position.set(-0.45, 1.05, 0.0);
    this.scene.add(butterflyKey);
    this.scene.add(butterflyKey.target);

    // Warm amber rim accent light carving out S-tonearm, counterweight & walnut bevels
    const rimPoint = new THREE.PointLight(0xff9a44, 6.5, 10, 1.6);
    rimPoint.position.set(3.4, 2.3, -2.6);
    this.scene.add(rimPoint);

    return { hemi, deskSpot, butterflyKey, rimPoint };
  }

  _setupStudioHalo() {
    // Subtle distant warm desk-lamp bokeh spill tucked behind the upper-left studio edge
    this._haloTexture = _scnCreateDeskLampHaloTexture();
    this._haloMaterial = new THREE.SpriteMaterial({
      map: this._haloTexture,
      color: 0xffc882,
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });

    const haloSprite = new THREE.Sprite(this._haloMaterial);
    haloSprite.name = 'DeskLampWarmHalo';
    haloSprite.position.set(-3.55, 2.15, -2.85);
    haloSprite.scale.set(5.4, 5.4, 1);
    haloSprite.raycast = () => {};
    this.scene.add(haloSprite);
    this._haloSprite = haloSprite;
  }

  _handleResize() {
    if (this._disposed) return;
    const width = (this.container && this.container.clientWidth) || window.innerWidth || 1280;
    const height = (this.container && this.container.clientHeight) || window.innerHeight || 720;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
  }

  add(obj) {
    if (obj) {
      this.scene.add(obj);
    }
    return obj;
  }

  setCameraPreset(key, options = {}) {
    const preset = CAMERA_PRESETS[key];
    if (!preset) return false;

    this._activePreset = key;

    if (options && options.immediate) {
      this._transition.active = false;
      this.camera.position.set(preset.position[0], preset.position[1], preset.position[2]);
      this.controls.target.set(preset.target[0], preset.target[1], preset.target[2]);
      this.controls.update();
      return true;
    }

    this._transition.fromPos.copy(this.camera.position);
    this._transition.toPos.set(preset.position[0], preset.position[1], preset.position[2]);
    this._transition.fromTarget.copy(this.controls.target);
    this._transition.toTarget.set(preset.target[0], preset.target[1], preset.target[2]);
    this._transition.elapsed = 0;
    this._transition.duration = _scnTransitionDuration;
    this._transition.active = true;
    return true;
  }

  setOrbitEnabled(enabled) {
    this.controls.enabled = Boolean(enabled);
  }

  getFrameCount() {
    return this._frameCount;
  }

  getActivePreset() {
    return this._activePreset;
  }

  setRenderPaused(paused) {
    this._renderPaused = Boolean(paused);
    if (this._renderPaused) {
      if (this._rafId !== null) {
        cancelAnimationFrame(this._rafId);
        this._rafId = null;
      }
    } else if (this._rafId === null && !this._disposed && this._onFrame) {
      this.startLoop(this._onFrame);
    }
  }

  startLoop(onFrame) {
    if (this._disposed) return;
    this._onFrame = typeof onFrame === 'function' ? onFrame : null;

    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }

    this._lastTime = performance.now();

    const tick = (now) => {
      if (this._disposed) return;
      this._rafId = requestAnimationFrame(tick);

      if (this._renderPaused) {
        this._lastTime = now;
        return;
      }

      const rawDt = (now - this._lastTime) * 0.001;
      this._lastTime = now;
      const dt = rawDt > 0 ? Math.min(rawDt, 0.12) : 0;

      if (this._onFrame) {
        this._onFrame(dt);
      }

      if (this._transition.active) {
        this._transition.elapsed += dt;
        const progress = Math.min(1, this._transition.elapsed / this._transition.duration);
        const eased = _scnEaseOutCubic(progress);

        this.camera.position.lerpVectors(
          this._transition.fromPos,
          this._transition.toPos,
          eased
        );
        this.controls.target.lerpVectors(
          this._transition.fromTarget,
          this._transition.toTarget,
          eased
        );

        if (progress >= 1) {
          this._transition.active = false;
        }
      }

      this.controls.update();
      this.renderer.render(this.scene, this.camera);
      this._frameCount += 1;
    };

    this._rafId = requestAnimationFrame(tick);
  }

  stopLoop() {
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
  }

  dispose() {
    if (this._disposed) return;
    this._disposed = true;

    this.stopLoop();
    window.removeEventListener('resize', this._onResize);
    this.controls.removeEventListener('start', this._onControlsStart);
    this.controls.dispose();

    if (this._haloSprite) {
      this.scene.remove(this._haloSprite);
      this._haloSprite = null;
    }
    if (this._haloMaterial) {
      this._haloMaterial.dispose();
      this._haloMaterial = null;
    }
    if (this._haloTexture) {
      this._haloTexture.dispose();
      this._haloTexture = null;
    }
    if (this._envRenderTarget) {
      this.scene.environment = null;
      this._envRenderTarget.dispose();
      this._envRenderTarget = null;
    }

    this.renderer.dispose();
    if (this.renderer.domElement && this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
