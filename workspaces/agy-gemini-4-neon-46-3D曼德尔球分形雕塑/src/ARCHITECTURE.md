# Architecture & Module Interface Contract

## Deliverable
- Standalone single-file HTML: `index.html` (pure native WebGL + GLSL Raymarching, zero external dependencies, works via `file://`).

## Modules (assembled by `scripts/build.py` into `index.html`)

### 1. `src/shaders.js`
Exports global `window.MandelbulbShaders = { vertexSource, fragmentSource, PALETTES }`.
- GLSL ES 1.00 compatible (works natively in both WebGL 2 and WebGL 1).
- Vertex shader attribute: `attribute vec2 a_position;` (fullscreen triangle or quad covering NDC `[-1, 1]`).
- Fragment shader uniforms:
  - `uniform vec2 u_resolution;` — drawing buffer width, height in pixels
  - `uniform float u_time;` — elapsed time in seconds
  - `uniform float u_power;` — fractal power in `[2.0, 12.0]`, default `8.0`
  - `uniform vec3 u_camPos;` — camera position in world space
  - `uniform vec3 u_camTarget;` — camera look-at target in world space
  - `uniform vec3 u_camUp;` — camera up vector (default `(0, 1, 0)`)
  - `uniform float u_fov;` — vertical field of view in radians (default `0.785398`, 45 deg)
  - `uniform int u_palette;` — color palette index (`0`: Coral Temple, `1`: Obsidian Gold, `2`: Abyssal Jade, `3`: Ivory Relic)
  - `uniform float u_detail;` — raymarch detail multiplier (default `1.0`)
  - `uniform float u_aoStrength;` — ambient occlusion strength (default `1.0`)

### 2. `src/camera.js`
Exports global `window.MandelbulbCamera = { createCameraController, estimateMandelbulbDE }`.
- `createCameraController(canvas, options)` returns:
  - `update(dt)`: advances damped spherical orbit (`yaw`, `pitch`, `radius`, `target`), optional auto-orbit, and subtle surface proximity guard.
  - `getUniformData()`: returns `{ camPos: [x,y,z], camTarget: [x,y,z], camUp: [0,1,0], fov, radius, yaw, pitch, surfaceDist }`.
  - `setAutoOrbit(enabled)` / `getAutoOrbit()`
  - `setPowerHint(power)` — keeps JS proximity DE synced with current fractal power
  - `reset()` — smoothly resets to sculptural hero framing (`yaw: 0.58`, `pitch: 0.28`, `radius: 3.22`, `target: [0,0,0]`)
  - `zoomBy(factor)` / `orbitBy(dYaw, dPitch)` — programmatic helpers (also great for tests/keyboard)
  - `destroy()` — removes event listeners
- Interactions:
  - Left mouse drag / 1-finger touch: 360° yaw & damped pitch orbit
  - Right mouse drag or Shift + Left drag: screen-space target pan (dive into off-center canyons)
  - Mouse wheel / 2-finger pinch: exponential zoom from `0.45` (deep canyon interior) to `5.5` (wide orbital overview)
  - Double-click on canvas: smoothly reset camera

### 3. `src/styles.css` & `src/ui.js`
Exports global `window.MandelbulbUI = { createUIController }`.
- `createUIController(container, callbacks)` creates the sculptural dark-glass HUD panel and returns:
  - `update(dt)`: advances smooth Auto-Breathing Morph Animation when active, updating power and slider UI in real time.
  - `getState()`: `{ power, breathing, breathSpeed, palette, autoOrbit, detail, collapsed }`
  - `setPower(value, { fromUser })`: clamps to `[2.0, 12.0]`, updates slider + numeric readout, pauses breathing if `fromUser === true`.
  - `setBreathing(enabled)`: toggles auto-breathing animation seamlessly from the current power phase.
  - `setPalette(index)`
  - `setTelemetry({ fps, surfaceDist, radius })`
  - `showError(message)`: graceful WebGL fallback overlay if WebGL is unavailable.
  - Required DOM IDs / data attributes:
    - `#power-slider` (`min="2.0"`, `max="12.0"`, `step="0.01"`, `value="8.0"`)
    - `#power-value` (formatted `8.00`)
    - `#breathing-toggle` (button/checkbox for "自动呼吸变形动画")
    - `#auto-orbit-toggle`
    - `#reset-view-btn`
    - `#panel-toggle-btn`
    - `[data-palette="0..3"]`

### 4. `src/engine.js`
- Initializes WebGL (`webgl2` fallback to `webgl`), compiles & links shaders, binds fullscreen triangle, drives `requestAnimationFrame` loop, connects Camera + UI + Shaders, exposes `window.__MANDELBULB_APP__` for clean programmatic/test inspection.
