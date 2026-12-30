/**
 * Stage 3: High-Performance Canvas 2D Bioluminescent Renderer
 *
 * Renders the Ant Colony Simulation at 60 FPS with:
 * - Pre-rendered obsidian-slate laboratory substrate with subtle micro-grid & vignette
 * - Offscreen ImageData buffers for bidirectional pheromones, granular food, and sculpted rocks
 * - Electric cyan-blue home pheromones + warm amber-gold food pheromones with additive highway shimmer
 * - Neighbor-beveled volcanic slate rocks with cached soft drop-shadow depth
 * - Organic bronze-amber central nest with breathing ambient halo & expanding delivery pulse ring
 * - Zero-allocation batched rendering for 400-800+ crisp biological ant silhouettes
 * - Interactive dashed circular brush preview matching exact world grid radius
 */

const RENDER_CELL_ROCK = typeof CELL_ROCK !== 'undefined' ? CELL_ROCK : 1;
const RENDER_ANT_RETURNING = typeof ANT_RETURNING !== 'undefined' ? ANT_RETURNING : 1;
const RENDER_TWO_PI = Math.PI * 2;
const PHEROMONE_MIN_VISIBLE = Math.fround(0.002);
const PHEROMONE_LUT_STEPS = 2048;

// Precomputed nonlinear glow curve (val^0.72) for atmospheric wisps & radiant trails
const PHEROMONE_GLOW_LUT = new Float32Array(PHEROMONE_LUT_STEPS + 1);
for (let i = 0; i <= PHEROMONE_LUT_STEPS; i++) {
  PHEROMONE_GLOW_LUT[i] = Math.pow(i / PHEROMONE_LUT_STEPS, 0.72);
}

/**
 * Write RGBA pixel buffer for bidirectional pheromone clouds.
 * Works purely on typed arrays (headless Node.js compatible).
 *
 * @param {Float32Array} toHome
 * @param {Float32Array} toFood
 * @param {Uint8Array} obstacles
 * @param {Uint8ClampedArray} rgbaBuffer
 */
function writePheromonePixels(toHome, toFood, obstacles, rgbaBuffer) {
  const len = Math.min(
    toHome.length,
    toFood.length,
    obstacles.length,
    rgbaBuffer.length >>> 2
  );

  for (let i = 0, o = 0; i < len; i++, o += 4) {
    if (obstacles[i] === RENDER_CELL_ROCK) {
      rgbaBuffer[o] = 0;
      rgbaBuffer[o + 1] = 0;
      rgbaBuffer[o + 2] = 0;
      rgbaBuffer[o + 3] = 0;
      continue;
    }

    const h = toHome[i];
    const f = toFood[i];

    if (h <= PHEROMONE_MIN_VISIBLE && f <= PHEROMONE_MIN_VISIBLE) {
      rgbaBuffer[o] = 0;
      rgbaBuffer[o + 1] = 0;
      rgbaBuffer[o + 2] = 0;
      rgbaBuffer[o + 3] = 0;
      continue;
    }

    let hGlow = 0;
    if (h > PHEROMONE_MIN_VISIBLE) {
      const hc = h >= 1 ? 1 : h;
      hGlow = PHEROMONE_GLOW_LUT[(hc * PHEROMONE_LUT_STEPS + 0.5) | 0];
    }

    let fGlow = 0;
    if (f > PHEROMONE_MIN_VISIBLE) {
      const fc = f >= 1 ? 1 : f;
      fGlow = PHEROMONE_GLOW_LUT[(fc * PHEROMONE_LUT_STEPS + 0.5) | 0];
    }

    let r;
    let g;
    let b;
    let alphaGlow;

    if (hGlow > 0 && fGlow === 0) {
      // Pure toHome: luminous electric cyan-blue (R~18..90, G~185..240, B=255)
      r = 18 + 72 * hGlow;
      g = 185 + 55 * hGlow;
      b = 255;
      alphaGlow = hGlow;
    } else if (fGlow > 0 && hGlow === 0) {
      // Pure toFood: vibrant warm amber-gold (R=255, G~148..215, B~24..85)
      r = 255;
      g = 148 + 67 * fGlow;
      b = 24 + 61 * fGlow;
      alphaGlow = fGlow;
    } else {
      // Bidirectional overlap: preserve chromatic directional gradient (cyan near nest,
      // amber-gold near food) while adding a luminous highlight at equal-strength midpoints.
      const hR = 16 + 68 * hGlow;
      const hG = 188 + 52 * hGlow;
      const hB = 255;

      const fR = 255;
      const fG = 145 + 65 * fGlow;
      const fB = 20 + 56 * fGlow;

      const maxGlow = hGlow >= fGlow ? hGlow : fGlow;
      const minGlow = hGlow < fGlow ? hGlow : fGlow;

      // Quadratic weighting highlights whichever pheromone dominates the local gradient
      const hW = hGlow * hGlow;
      const fW = fGlow * fGlow;
      const invSum = 1 / (hW + fW);
      const tH = hW * invSum;
      const tF = fW * invSum;

      // Subtle luminous lift strongest where both opposing streams meet equally
      const balance = minGlow / maxGlow;
      const lift = 68 * balance * maxGlow;

      r = hR * tH + fR * tF + lift;
      g = hG * tH + fG * tF + lift;
      b = hB * tH + fB * tF + lift;
      alphaGlow = maxGlow + minGlow * 0.22 * (1 - maxGlow);
    }

    const a = alphaGlow * 235;
    rgbaBuffer[o] = r >= 255 ? 255 : (r + 0.5) | 0;
    rgbaBuffer[o + 1] = g >= 255 ? 255 : (g + 0.5) | 0;
    rgbaBuffer[o + 2] = b >= 255 ? 255 : (b + 0.5) | 0;
    rgbaBuffer[o + 3] = a >= 235 ? 235 : (a + 0.5) | 0;
  }
}

/**
 * Write RGBA pixel buffer for lush granular emerald/lime food piles.
 * Every food unit decrement visibly alters density/brightness or erodes pixels.
 *
 * @param {Uint8Array} food
 * @param {Uint8Array} rockNoise
 * @param {number} maxFoodPerCell
 * @param {Uint8ClampedArray} rgbaBuffer
 */
function writeFoodPixels(food, rockNoise, maxFoodPerCell, rgbaBuffer) {
  const len = Math.min(food.length, rgbaBuffer.length >>> 2);
  const maxVal = maxFoodPerCell > 0 ? maxFoodPerCell : 3;
  const hasNoise = Boolean(rockNoise && rockNoise.length >= len);

  for (let i = 0, o = 0; i < len; i++, o += 4) {
    const val = food[i];
    if (val === 0) {
      rgbaBuffer[o] = 0;
      rgbaBuffer[o + 1] = 0;
      rgbaBuffer[o + 2] = 0;
      rgbaBuffer[o + 3] = 0;
      continue;
    }

    const noiseByte = hasNoise ? rockNoise[i] : 128;
    const n = noiseByte / 255 - 0.5; // [-0.5, +0.5]

    let r;
    let g;
    let b;
    let a;

    if (val === 1) {
      // Outer crumb / delicate leaf green
      r = 36 + n * 22;
      g = 172 + n * 34;
      b = 78 + n * 22;
      a = 212 + n * 24;
    } else if (val === 2 && maxVal >= 3) {
      // Mid-density vivid emerald
      r = 46 + n * 24;
      g = 218 + n * 26;
      b = 104 + n * 26;
      a = 242;
    } else if (val >= maxVal || val >= 3) {
      // Core luminous mint-emerald with subtle organic highlight grains
      const sparkle = noiseByte > 224 ? 26 : 0;
      r = 104 + n * 32 + sparkle;
      g = 250 + n * 10 + (sparkle > 0 ? 5 : 0);
      b = 142 + n * 30 + sparkle;
      a = 255;
    } else {
      // Intermediate tier when maxFoodPerCell > 3
      const t = (val - 1) / Math.max(1, maxVal - 1);
      r = 42 + t * 62 + n * 24;
      g = 188 + t * 62 + n * 24;
      b = 90 + t * 52 + n * 24;
      a = 232 + t * 23;
    }

    rgbaBuffer[o] = r < 0 ? 0 : r > 255 ? 255 : (r + 0.5) | 0;
    rgbaBuffer[o + 1] = g < 0 ? 0 : g > 255 ? 255 : (g + 0.5) | 0;
    rgbaBuffer[o + 2] = b < 0 ? 0 : b > 255 ? 255 : (b + 0.5) | 0;
    rgbaBuffer[o + 3] = a < 0 ? 0 : a > 255 ? 255 : (a + 0.5) | 0;
  }
}

/**
 * Write RGBA pixel buffer for sculpted dark volcanic slate rock formations.
 * Uses cardinal neighbor checks for top-left lit bevels, textured slate interior,
 * and darker bottom-right contour rims.
 *
 * @param {Uint8Array} obstacles
 * @param {Uint8Array} rockNoise
 * @param {number} width
 * @param {number} height
 * @param {Uint8ClampedArray} rgbaBuffer
 */
function writeObstaclePixels(obstacles, rockNoise, width, height, rgbaBuffer) {
  const total = Math.min(width * height, obstacles.length, rgbaBuffer.length >>> 2);
  const hasNoise = Boolean(rockNoise && rockNoise.length >= total);

  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      const idx = row + x;
      if (idx >= total) return;
      const o = idx * 4;

      if (obstacles[idx] !== RENDER_CELL_ROCK) {
        rgbaBuffer[o] = 0;
        rgbaBuffer[o + 1] = 0;
        rgbaBuffer[o + 2] = 0;
        rgbaBuffer[o + 3] = 0;
        continue;
      }

      const leftOpen = x > 0 && obstacles[idx - 1] !== RENDER_CELL_ROCK;
      const upOpen = y > 0 && obstacles[idx - width] !== RENDER_CELL_ROCK;
      const rightOpen = x + 1 < width && obstacles[idx + 1] !== RENDER_CELL_ROCK;
      const downOpen = y + 1 < height && obstacles[idx + width] !== RENDER_CELL_ROCK;

      const noiseByte = hasNoise ? rockNoise[idx] : 128;
      const grain = (noiseByte - 128) * 0.14;

      let r;
      let g;
      let b;

      if (leftOpen || upOpen) {
        if (leftOpen && upOpen) {
          // Sharp sun-kissed top-left bevel crest
          r = 122 + grain * 0.5;
          g = 138 + grain * 0.5;
          b = 158 + grain * 0.5;
        } else if (rightOpen || downOpen) {
          // Thin exposed ridge edge
          r = 88 + grain * 0.6;
          g = 100 + grain * 0.6;
          b = 118 + grain * 0.6;
        } else {
          // Cool slate top-left lit bevel (#6b7a8f)
          r = 107 + grain * 0.6;
          g = 122 + grain * 0.6;
          b = 143 + grain * 0.6;
        }
      } else if (rightOpen || downOpen) {
        // Darker bottom-right contour rim (#1b222c)
        const cornerDepth = rightOpen && downOpen ? -5 : 0;
        r = 27 + cornerDepth + grain * 0.35;
        g = 34 + cornerDepth + grain * 0.35;
        b = 44 + cornerDepth + grain * 0.35;
      } else {
        // Check 2-pixel soft inner bevel transition for sculpted relief
        const left2Open = x > 1 && obstacles[idx - 2] !== RENDER_CELL_ROCK;
        const up2Open = y > 1 && obstacles[idx - width * 2] !== RENDER_CELL_ROCK;
        const right2Open = x + 2 < width && obstacles[idx + 2] !== RENDER_CELL_ROCK;
        const down2Open = y + 2 < height && obstacles[idx + width * 2] !== RENDER_CELL_ROCK;

        if (left2Open || up2Open) {
          r = 71 + grain * 0.8;
          g = 82 + grain * 0.8;
          b = 98 + grain * 0.8;
        } else if (right2Open || down2Open) {
          r = 39 + grain * 0.7;
          g = 47 + grain * 0.7;
          b = 58 + grain * 0.7;
        } else {
          // Textured dark volcanic slate body (#333d4b) with mineral grain flecks
          const mineral = noiseByte < 26 ? -8 : noiseByte > 236 ? 10 : 0;
          r = 51 + grain + mineral;
          g = 61 + grain + mineral;
          b = 75 + grain + mineral;
        }
      }

      rgbaBuffer[o] = r < 0 ? 0 : r > 255 ? 255 : (r + 0.5) | 0;
      rgbaBuffer[o + 1] = g < 0 ? 0 : g > 255 ? 255 : (g + 0.5) | 0;
      rgbaBuffer[o + 2] = b < 0 ? 0 : b > 255 ? 255 : (b + 0.5) | 0;
      rgbaBuffer[o + 3] = 255;
    }
  }
}

/**
 * Write a soft dark shadow mask matching rock obstacle footprints.
 * Updated only when obstaclesDirty is true so runtime shadow rendering is zero-blur-cost.
 *
 * @param {Uint8Array} obstacles
 * @param {Uint8ClampedArray} rgbaBuffer
 */
function _writeObstacleShadowPixels(obstacles, rgbaBuffer) {
  const len = Math.min(obstacles.length, rgbaBuffer.length >>> 2);
  for (let i = 0, o = 0; i < len; i++, o += 4) {
    if (obstacles[i] === RENDER_CELL_ROCK) {
      rgbaBuffer[o] = 3;
      rgbaBuffer[o + 1] = 6;
      rgbaBuffer[o + 2] = 11;
      rgbaBuffer[o + 3] = 148;
    } else {
      rgbaBuffer[o] = 0;
      rgbaBuffer[o + 1] = 0;
      rgbaBuffer[o + 2] = 0;
      rgbaBuffer[o + 3] = 0;
    }
  }
}

/**
 * Map client/pointer coordinates accurately into simulation grid space.
 * Handles non-square display rectangles cleanly and reports whether the pointer
 * lies inside the canvas bounds while clamping returned coordinates to [0, worldDim].
 *
 * @param {number} clientX
 * @param {number} clientY
 * @param {{ left: number, top: number, width: number, height: number }} rect
 * @param {number} worldWidth
 * @param {number} worldHeight
 * @returns {{ x: number, y: number, inside: boolean }}
 */
function mapClientToGrid(clientX, clientY, rect, worldWidth, worldHeight) {
  if (!rect || rect.width <= 0 || rect.height <= 0) {
    return { x: 0, y: 0, inside: false };
  }
  const normX = (clientX - rect.left) / rect.width;
  const normY = (clientY - rect.top) / rect.height;
  const inside = normX >= 0 && normX <= 1 && normY >= 0 && normY <= 1;
  const clampedX = normX < 0 ? 0 : normX > 1 ? 1 : normX;
  const clampedY = normY < 0 ? 0 : normY > 1 ? 1 : normY;

  return {
    x: clampedX * worldWidth,
    y: clampedY * worldHeight,
    inside,
  };
}

class AntRenderer {
  constructor(canvas, world, options = {}) {
    this.canvas = canvas;
    this.world = world;
    this.options = options;

    this.ctx =
      canvas.getContext('2d', { alpha: false }) || canvas.getContext('2d');

    this.showPheromones =
      options.showPheromones !== undefined
        ? Boolean(options.showPheromones)
        : true;

    this.cursor = {
      visible: false,
      x: 0,
      y: 0,
      mode: 'wall',
      radius: 10,
    };

    const gw = world.width;
    const gh = world.height;

    // 3 core grid-sized offscreen pixel buffers + lightweight cached shadow mask
    this.pheromoneCanvas = this._createOffscreen(gw, gh);
    this.pheromoneCtx = this.pheromoneCanvas.getContext('2d');
    this.pheromoneImg = this.pheromoneCtx.createImageData(gw, gh);

    this.foodCanvas = this._createOffscreen(gw, gh);
    this.foodCtx = this.foodCanvas.getContext('2d');
    this.foodImg = this.foodCtx.createImageData(gw, gh);

    this.obstacleCanvas = this._createOffscreen(gw, gh);
    this.obstacleCtx = this.obstacleCanvas.getContext('2d');
    this.obstacleImg = this.obstacleCtx.createImageData(gw, gh);

    this._obstacleShadowCanvas = this._createOffscreen(gw, gh);
    this._obstacleShadowCtx = this._obstacleShadowCanvas.getContext('2d');
    this._obstacleShadowImg = this._obstacleShadowCtx.createImageData(gw, gh);

    // Pre-rendered dark obsidian-slate laboratory substrate background
    const initW = canvas.width > 0 ? canvas.width : gw;
    const initH = canvas.height > 0 ? canvas.height : gh;
    this.bgCanvas = this._createOffscreen(initW, initH);
    this.bgCtx = this.bgCanvas.getContext('2d');

    this.dpr = 1;
    this.cssWidth = initW;
    this.cssHeight = initH;
    this.scaleX = initW / gw;
    this.scaleY = initH / gh;

    // Reusable per-frame ant orientation scratch arrays (zero GC allocations)
    this._antScratchCap = 1024;
    this._antCos = new Float32Array(this._antScratchCap);
    this._antSin = new Float32Array(this._antScratchCap);

    this._rebuildBackground(initW, initH);
  }

  _createOffscreen(width, height) {
    if (typeof this.options.createCanvas === 'function') {
      return this.options.createCanvas(width, height);
    }
    const c = document.createElement('canvas');
    c.width = width;
    c.height = height;
    return c;
  }

  /**
   * Resize display canvas cleanly to match physical display pixels and rebuild
   * the cached dark laboratory substrate background.
   */
  resize(
    cssWidth,
    cssHeight,
    dpr = typeof window !== 'undefined' && window.devicePixelRatio
      ? window.devicePixelRatio
      : 1
  ) {
    const safeCssW = Math.max(1, Math.round(cssWidth));
    const safeCssH = Math.max(1, Math.round(cssHeight));
    const safeDpr = Math.max(1, Math.min(3, dpr || 1));

    const pixelW = Math.max(1, Math.round(safeCssW * safeDpr));
    const pixelH = Math.max(1, Math.round(safeCssH * safeDpr));

    this.cssWidth = safeCssW;
    this.cssHeight = safeCssH;
    this.dpr = safeDpr;

    this.canvas.width = pixelW;
    this.canvas.height = pixelH;

    this.scaleX = pixelW / this.world.width;
    this.scaleY = pixelH / this.world.height;

    this._rebuildBackground(pixelW, pixelH);
  }

  setShowPheromones(visible) {
    this.showPheromones = Boolean(visible);
  }

  setCursor(cursorState) {
    if (!cursorState) {
      this.cursor.visible = false;
      return;
    }
    this.cursor.visible = Boolean(cursorState.visible);
    if (cursorState.x !== undefined) this.cursor.x = cursorState.x;
    if (cursorState.y !== undefined) this.cursor.y = cursorState.y;
    if (cursorState.mode !== undefined) this.cursor.mode = cursorState.mode;
    if (cursorState.radius !== undefined) this.cursor.radius = cursorState.radius;
  }

  /**
   * Pre-render the dark obsidian-slate scientific substrate with micro-grid lines,
   * intersection registration marks, subtle mineral speckles, and center vignette.
   */
  _rebuildBackground(width, height) {
    if (this.bgCanvas.width !== width || this.bgCanvas.height !== height) {
      this.bgCanvas.width = width;
      this.bgCanvas.height = height;
    }

    const ctx = this.bgCtx;
    const gw = this.world.width;
    const gh = this.world.height;
    const sx = width / gw;
    const sy = height / gh;

    // 1) Deep obsidian-slate base
    ctx.fillStyle = '#0a0f17';
    ctx.fillRect(0, 0, width, height);

    // 2) Subtle radial center spotlight & atmospheric corner vignette
    const cx = width * 0.5;
    const cy = height * 0.5;
    const maxR = Math.hypot(cx, cy);
    const vignette = ctx.createRadialGradient(cx, cy, maxR * 0.05, cx, cy, maxR);
    vignette.addColorStop(0, 'rgba(26, 40, 62, 0.42)');
    vignette.addColorStop(0.55, 'rgba(13, 21, 33, 0.16)');
    vignette.addColorStop(1, 'rgba(3, 5, 9, 0.62)');
    ctx.fillStyle = vignette;
    ctx.fillRect(0, 0, width, height);

    // 3) Subtle deterministic mineral speckles on dark lab substrate
    let seed = 48271;
    const speckleCount = Math.min(750, Math.round((width * height) / 1800));
    const dotSize = Math.max(1, Math.round(this.dpr * 0.75));
    ctx.fillStyle = 'rgba(170, 205, 240, 0.032)';
    for (let i = 0; i < speckleCount; i++) {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const px = (seed / 4294967296) * width;
      seed = (seed * 1664525 + 1013904223) >>> 0;
      const py = (seed / 4294967296) * height;
      ctx.fillRect(px, py, dotSize, dotSize);
    }

    // 4) Fine scientific micro-grid (minor every 15 cells, major every 75 cells)
    const minorStep = 15;
    const majorStep = 75;

    ctx.beginPath();
    for (let gx = minorStep; gx < gw; gx += minorStep) {
      if (gx % majorStep === 0) continue;
      const x = Math.round(gx * sx) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let gy = minorStep; gy < gh; gy += minorStep) {
      if (gy % majorStep === 0) continue;
      const y = Math.round(gy * sy) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.strokeStyle = 'rgba(130, 178, 228, 0.034)';
    ctx.lineWidth = Math.max(1, this.dpr * 0.65);
    ctx.stroke();

    // Major grid lines
    ctx.beginPath();
    for (let gx = majorStep; gx < gw; gx += majorStep) {
      const x = Math.round(gx * sx) + 0.5;
      ctx.moveTo(x, 0);
      ctx.lineTo(x, height);
    }
    for (let gy = majorStep; gy < gh; gy += majorStep) {
      const y = Math.round(gy * sy) + 0.5;
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
    }
    ctx.strokeStyle = 'rgba(148, 196, 245, 0.068)';
    ctx.lineWidth = Math.max(1, this.dpr * 0.8);
    ctx.stroke();

    // Delicate laboratory crosshair ticks at major intersections
    const tick = Math.max(3, 3.5 * this.dpr);
    ctx.beginPath();
    for (let gx = majorStep; gx < gw; gx += majorStep) {
      const x = Math.round(gx * sx) + 0.5;
      for (let gy = majorStep; gy < gh; gy += majorStep) {
        const y = Math.round(gy * sy) + 0.5;
        ctx.moveTo(x - tick, y);
        ctx.lineTo(x + tick, y);
        ctx.moveTo(x, y - tick);
        ctx.lineTo(x, y + tick);
      }
    }
    ctx.strokeStyle = 'rgba(170, 215, 255, 0.13)';
    ctx.lineWidth = Math.max(1, this.dpr * 0.85);
    ctx.stroke();

    // Subtle inset laboratory frame line
    ctx.strokeStyle = 'rgba(130, 180, 230, 0.09)';
    ctx.lineWidth = Math.max(1, this.dpr);
    ctx.strokeRect(0.5, 0.5, width - 1, height - 1);
  }

  /**
   * Render one complete simulation frame.
   *
   * @param {AntColony|null} colony
   * @param {number} timestamp Animation frame timestamp in ms
   */
  render(colony, timestamp = 0) {
    const ctx = this.ctx;
    const world = this.world;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    if (cw <= 0 || ch <= 0) return;

    if (this.bgCanvas.width !== cw || this.bgCanvas.height !== ch) {
      this.scaleX = cw / world.width;
      this.scaleY = ch / world.height;
      this._rebuildBackground(cw, ch);
    }

    // 1) Draw cached dark laboratory substrate
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;
    ctx.drawImage(this.bgCanvas, 0, 0);

    // 2) Draw bidirectional luminous pheromone clouds
    if (this.showPheromones) {
      writePheromonePixels(
        world.toHome,
        world.toFood,
        world.obstacles,
        this.pheromoneImg.data
      );
      this.pheromoneCtx.putImageData(this.pheromoneImg, 0, 0);

      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(this.pheromoneCanvas, 0, 0, cw, ch);

      // Subtle additive bloom pass makes strong highways radiate bioluminescent glow
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = 0.22;
      ctx.drawImage(this.pheromoneCanvas, 0, 0, cw, ch);
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
    }

    // 3) Update & draw depletable granular emerald food piles
    if (world.foodDirty) {
      writeFoodPixels(
        world.food,
        world.rockNoise,
        world.maxFoodPerCell,
        this.foodImg.data
      );
      this.foodCtx.putImageData(this.foodImg, 0, 0);
      world.foodDirty = false;
    }

    // Soft emerald glow behind food piles
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = 0.22;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.foodCanvas, 0, 0, cw, ch);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = 1;

    // Crisp granular food pixels so every ant bite visibly carves pixels away
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(this.foodCanvas, 0, 0, cw, ch);
    ctx.imageSmoothingEnabled = true;

    // 4) Update & draw sculpted volcanic slate rock formations with drop shadow
    if (world.obstaclesDirty) {
      writeObstaclePixels(
        world.obstacles,
        world.rockNoise,
        world.width,
        world.height,
        this.obstacleImg.data
      );
      this.obstacleCtx.putImageData(this.obstacleImg, 0, 0);

      _writeObstacleShadowPixels(world.obstacles, this._obstacleShadowImg.data);
      this._obstacleShadowCtx.putImageData(this._obstacleShadowImg, 0, 0);

      world.obstaclesDirty = false;
    }

    // Faint soft shadow cast bottom-right beneath rocks for tactile physical depth
    ctx.globalAlpha = 0.65;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(
      this._obstacleShadowCanvas,
      2.1 * this.scaleX,
      2.6 * this.scaleY,
      cw,
      ch
    );
    ctx.globalAlpha = 1;
    ctx.drawImage(this.obstacleCanvas, 0, 0, cw, ch);

    // 5) Draw central earthy bronze-amber Nest mound & delivery pulse
    this._drawNest(ctx, colony, timestamp);

    // 6) Draw all ants in fast zero-allocation batched passes
    if (colony && colony.ants && colony.ants.length > 0) {
      this._drawAnts(ctx, colony);
    }

    // 7) Draw interactive circular brush cursor preview
    if (this.cursor.visible) {
      this._drawBrushCursor(ctx, timestamp);
    }
  }

  /**
   * Draw the central earthy bronze-amber ant nest mound with ambient pulse,
   * sculpted burrow contours, dark subterranean entrance, and delivery ripple.
   */
  _drawNest(ctx, colony, timestamp) {
    const world = this.world;
    const r = world.nestRadius;
    const pulse = colony && colony.deliveryPulse > 0 ? colony.deliveryPulse : 0;
    const breath = 0.5 + 0.5 * Math.sin(timestamp * 0.0024);

    ctx.save();
    ctx.translate(world.nestX * this.scaleX, world.nestY * this.scaleY);
    ctx.scale(this.scaleX, this.scaleY);

    // Ambient warm burrow glow halo
    const auraR = r * (1.72 + breath * 0.14 + pulse * 0.16);
    const auraGrad = ctx.createRadialGradient(0, 0, r * 0.35, 0, 0, auraR);
    auraGrad.addColorStop(0, `rgba(226, 152, 74, ${(0.28 + breath * 0.07 + pulse * 0.14).toFixed(3)})`);
    auraGrad.addColorStop(0.55, `rgba(176, 102, 38, ${(0.11 + breath * 0.04).toFixed(3)})`);
    auraGrad.addColorStop(1, 'rgba(130, 68, 22, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.arc(0, 0, auraR, 0, RENDER_TWO_PI);
    ctx.fill();

    // Expanding luminous ripple ring on food delivery
    if (pulse > 0.01) {
      const progress = 1 - pulse;
      const ringR = r * (0.92 + progress * 1.55);
      ctx.beginPath();
      ctx.arc(0, 0, ringR, 0, RENDER_TWO_PI);
      ctx.strokeStyle = `rgba(255, 214, 102, ${(pulse * 0.86).toFixed(3)})`;
      ctx.lineWidth = 1.15 + pulse * 1.15;
      ctx.stroke();

      // Secondary subtle emerald-gold shimmer ring
      const innerRingR = r * (0.82 + progress * 0.95);
      ctx.beginPath();
      ctx.arc(0, 0, innerRingR, 0, RENDER_TWO_PI);
      ctx.strokeStyle = `rgba(116, 255, 168, ${(pulse * 0.42).toFixed(3)})`;
      ctx.lineWidth = 0.8;
      ctx.stroke();
    }

    // Soft cast shadow under earthen mound
    ctx.beginPath();
    ctx.arc(1.1, 1.5, r * 1.04, 0, RENDER_TWO_PI);
    ctx.fillStyle = 'rgba(4, 6, 10, 0.55)';
    ctx.fill();

    // Main concentric bronze-amber burrow mound
    const moundGrad = ctx.createRadialGradient(-r * 0.28, -r * 0.28, r * 0.15, 0, 0, r * 1.04);
    moundGrad.addColorStop(0, '#c28344');
    moundGrad.addColorStop(0.42, '#8b5428');
    moundGrad.addColorStop(0.76, '#4d2d16');
    moundGrad.addColorStop(1, '#24140a');
    ctx.fillStyle = moundGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 1.02, 0, RENDER_TWO_PI);
    ctx.fill();

    // Sculpted concentric soil terrace rings
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.82, 0, RENDER_TWO_PI);
    ctx.strokeStyle = 'rgba(238, 178, 104, 0.34)';
    ctx.lineWidth = 0.95;
    ctx.stroke();

    // Top-left lit rim crescent matching world stone lighting
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.96, Math.PI * 0.88, Math.PI * 1.66);
    ctx.strokeStyle = 'rgba(255, 206, 138, 0.45)';
    ctx.lineWidth = 1.05;
    ctx.stroke();

    // Inner raised crater lip
    const lipGrad = ctx.createRadialGradient(-r * 0.12, -r * 0.12, r * 0.2, 0, 0, r * 0.58);
    lipGrad.addColorStop(0, '#a66d38');
    lipGrad.addColorStop(0.7, '#643a1c');
    lipGrad.addColorStop(1, '#321b0d');
    ctx.fillStyle = lipGrad;
    ctx.beginPath();
    ctx.arc(0, 0, r * 0.58, 0, RENDER_TWO_PI);
    ctx.fill();

    ctx.beginPath();
    ctx.arc(0, 0, r * 0.57, 0, RENDER_TWO_PI);
    ctx.strokeStyle = `rgba(255, 202, 126, ${(0.34 + pulse * 0.36).toFixed(3)})`;
    ctx.lineWidth = 0.75;
    ctx.stroke();

    // Deep dark subterranean entrance tunnel
    const holeR = r * 0.36;
    const holeGrad = ctx.createRadialGradient(0, 0, holeR * 0.15, 0, 0, holeR);
    holeGrad.addColorStop(0, '#040305');
    holeGrad.addColorStop(0.72, '#120a07');
    holeGrad.addColorStop(1, '#2d180c');
    ctx.fillStyle = holeGrad;
    ctx.beginPath();
    ctx.arc(0, 0, holeR, 0, RENDER_TWO_PI);
    ctx.fill();

    // Subtle warm golden center glow flash upon delivery
    if (pulse > 0.05) {
      ctx.beginPath();
      ctx.arc(0, 0, holeR * 0.72, 0, RENDER_TWO_PI);
      ctx.fillStyle = `rgba(255, 212, 110, ${(pulse * 0.42).toFixed(3)})`;
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Draw all ants using fast zero-allocation batched Canvas 2D paths.
   * Each ant displays a crisp 3-segment silhouette (abdomen, thorax, head),
   * dark contrast under-silhouette, V-shaped antennae, and a luminous emerald
   * food morsel carried in front of returning ants.
   */
  _drawAnts(ctx, colony) {
    const ants = colony.ants;
    const count = ants.length;
    if (count === 0) return;

    // Ensure scratch orientation arrays can hold all ants without per-frame allocation
    if (count > this._antScratchCap) {
      this._antScratchCap = Math.max(count, this._antScratchCap * 2);
      this._antCos = new Float32Array(this._antScratchCap);
      this._antSin = new Float32Array(this._antScratchCap);
    }

    const cosArr = this._antCos;
    const sinArr = this._antSin;

    // Preserve crisp biological legibility even on smaller viewports
    const minScale = this.scaleX < this.scaleY ? this.scaleX : this.scaleY;
    const s = minScale < 1.3 ? Math.min(1.35, 1.3 / Math.max(0.5, minScale)) : 1.0;

    const abdOff = 1.24 * s;
    const headOff = 0.94 * s;
    const abdR = 0.78 * s;
    const retAbdR = 0.82 * s;
    const thoraxR = 0.52 * s;
    const headR = 0.58 * s;
    const antBaseOff = 1.08 * s;
    const antLen = 1.28 * s;
    const morselOff = 1.88 * s;
    const morselHaloR = 1.48 * s;
    const morselCoreR = 0.78 * s;
    const morselSpecR = 0.34 * s;
    const haloRear = 1.48 * s;
    const haloFront = 1.12 * s;

    // cos(38°), sin(38°) for crisp V-shaped antennae
    const vCos = 0.788;
    const vSin = 0.616;

    ctx.save();
    ctx.scale(this.scaleX, this.scaleY);

    let hasSearching = false;
    let hasReturning = false;

    // Pass 1: Precompute cos/sin & draw dark contrast under-silhouette for all ants
    // Keeps ants razor-sharp against dark ground AND bright cyan/gold pheromone clouds!
    ctx.beginPath();
    for (let i = 0; i < count; i++) {
      const ant = ants[i];
      const c = Math.cos(ant.angle);
      const sn = Math.sin(ant.angle);
      cosArr[i] = c;
      sinArr[i] = sn;

      if (ant.state === RENDER_ANT_RETURNING) hasReturning = true;
      else hasSearching = true;

      const x = ant.x;
      const y = ant.y;
      ctx.moveTo(x - c * haloRear, y - sn * haloRear);
      ctx.lineTo(x + c * haloFront, y + sn * haloFront);
    }
    ctx.lineCap = 'round';
    ctx.lineWidth = 1.9 * s;
    ctx.strokeStyle = 'rgba(9, 7, 6, 0.84)';
    ctx.stroke();

    // Pass 2: Searching ants — delicate V-antennae + 3-segment warm pearl-sand body
    if (hasSearching) {
      // Antennae + tiny mid-legs
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state === RENDER_ANT_RETURNING) continue;
        const x = ant.x;
        const y = ant.y;
        const c = cosArr[i];
        const sn = sinArr[i];

        const hx = x + c * antBaseOff;
        const hy = y + sn * antBaseOff;

        // Left & right V-shaped antennae
        const ldx = (c * vCos - sn * vSin) * antLen;
        const ldy = (sn * vCos + c * vSin) * antLen;
        const rdx = (c * vCos + sn * vSin) * antLen;
        const rdy = (sn * vCos - c * vSin) * antLen;

        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + ldx, hy + ldy);
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + rdx, hy + rdy);

        // Subtle mid-thorax leg tick
        const px = -sn * 0.92 * s;
        const py = c * 0.92 * s;
        ctx.moveTo(x - px, y - py);
        ctx.lineTo(x + px, y + py);
      }
      ctx.lineCap = 'round';
      ctx.lineWidth = 0.36 * s;
      ctx.strokeStyle = 'rgba(228, 204, 174, 0.72)';
      ctx.stroke();

      // Searching abdomens (warm bronze-sand)
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state === RENDER_ANT_RETURNING) continue;
        const ax = ant.x - cosArr[i] * abdOff;
        const ay = ant.y - sinArr[i] * abdOff;
        ctx.moveTo(ax + abdR, ay);
        ctx.arc(ax, ay, abdR, 0, RENDER_TWO_PI);
      }
      ctx.fillStyle = '#c19668';
      ctx.fill();

      // Searching thorax + head (bright warm pearl-amber)
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state === RENDER_ANT_RETURNING) continue;
        const x = ant.x;
        const y = ant.y;
        const hx = x + cosArr[i] * headOff;
        const hy = y + sinArr[i] * headOff;

        ctx.moveTo(x + thoraxR, y);
        ctx.arc(x, y, thoraxR, 0, RENDER_TWO_PI);
        ctx.moveTo(hx + headR, hy);
        ctx.arc(hx, hy, headR, 0, RENDER_TWO_PI);
      }
      ctx.fillStyle = '#f2dfc7';
      ctx.fill();
    }

    // Pass 3: Returning ants — radiant copper-gold body + glowing emerald food morsel
    if (hasReturning) {
      // Golden V-antennae + legs
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state !== RENDER_ANT_RETURNING) continue;
        const x = ant.x;
        const y = ant.y;
        const c = cosArr[i];
        const sn = sinArr[i];

        const hx = x + c * antBaseOff;
        const hy = y + sn * antBaseOff;

        const ldx = (c * vCos - sn * vSin) * antLen;
        const ldy = (sn * vCos + c * vSin) * antLen;
        const rdx = (c * vCos + sn * vSin) * antLen;
        const rdy = (sn * vCos - c * vSin) * antLen;

        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + ldx, hy + ldy);
        ctx.moveTo(hx, hy);
        ctx.lineTo(hx + rdx, hy + rdy);

        const px = -sn * 0.96 * s;
        const py = c * 0.96 * s;
        ctx.moveTo(x - px, y - py);
        ctx.lineTo(x + px, y + py);
      }
      ctx.lineCap = 'round';
      ctx.lineWidth = 0.38 * s;
      ctx.strokeStyle = 'rgba(255, 224, 130, 0.85)';
      ctx.stroke();

      // Returning abdomens (rich copper-amber)
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state !== RENDER_ANT_RETURNING) continue;
        const ax = ant.x - cosArr[i] * abdOff;
        const ay = ant.y - sinArr[i] * abdOff;
        ctx.moveTo(ax + retAbdR, ay);
        ctx.arc(ax, ay, retAbdR, 0, RENDER_TWO_PI);
      }
      ctx.fillStyle = '#e69b36';
      ctx.fill();

      // Returning thorax + head (bright copper-gold #ffd066)
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state !== RENDER_ANT_RETURNING) continue;
        const x = ant.x;
        const y = ant.y;
        const hx = x + cosArr[i] * headOff;
        const hy = y + sinArr[i] * headOff;

        ctx.moveTo(x + thoraxR * 1.05, y);
        ctx.arc(x, y, thoraxR * 1.05, 0, RENDER_TWO_PI);
        ctx.moveTo(hx + headR * 1.04, hy);
        ctx.arc(hx, hy, headR * 1.04, 0, RENDER_TWO_PI);
      }
      ctx.fillStyle = '#ffd066';
      ctx.fill();

      // Carried emerald food morsel: soft outer glow halo
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state !== RENDER_ANT_RETURNING) continue;
        const fx = ant.x + cosArr[i] * morselOff;
        const fy = ant.y + sinArr[i] * morselOff;
        ctx.moveTo(fx + morselHaloR, fy);
        ctx.arc(fx, fy, morselHaloR, 0, RENDER_TWO_PI);
      }
      ctx.fillStyle = 'rgba(77, 255, 136, 0.32)';
      ctx.fill();

      // Carried emerald food morsel: vivid glowing core (#4dff88)
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state !== RENDER_ANT_RETURNING) continue;
        const fx = ant.x + cosArr[i] * morselOff;
        const fy = ant.y + sinArr[i] * morselOff;
        ctx.moveTo(fx + morselCoreR, fy);
        ctx.arc(fx, fy, morselCoreR, 0, RENDER_TWO_PI);
      }
      ctx.fillStyle = '#4dff88';
      ctx.fill();

      // Carried emerald food morsel: crisp specular dewdrop center
      ctx.beginPath();
      for (let i = 0; i < count; i++) {
        const ant = ants[i];
        if (ant.state !== RENDER_ANT_RETURNING) continue;
        const fx = ant.x + cosArr[i] * morselOff;
        const fy = ant.y + sinArr[i] * morselOff;
        ctx.moveTo(fx + morselSpecR, fy);
        ctx.arc(fx, fy, morselSpecR, 0, RENDER_TWO_PI);
      }
      ctx.fillStyle = '#e0ffec';
      ctx.fill();
    }

    ctx.restore();
  }

  /**
   * Draw interactive dashed/translucent circular brush preview matching exact grid radius.
   */
  _drawBrushCursor(ctx, timestamp) {
    const cur = this.cursor;
    const cx = cur.x * this.scaleX;
    const cy = cur.y * this.scaleY;
    const rx = Math.max(2, cur.radius * this.scaleX);
    const ry = Math.max(2, cur.radius * this.scaleY);

    let strokeColor;
    let fillColor;
    let centerColor;

    if (cur.mode === 'food') {
      strokeColor = 'rgba(77, 255, 136, 0.92)';
      fillColor = 'rgba(64, 232, 122, 0.13)';
      centerColor = '#7effaa';
    } else if (cur.mode === 'eraser') {
      strokeColor = 'rgba(255, 118, 134, 0.92)';
      fillColor = 'rgba(255, 96, 116, 0.14)';
      centerColor = '#ff9aa6';
    } else {
      // 'wall' (default): cool slate-blue
      strokeColor = 'rgba(136, 178, 224, 0.92)';
      fillColor = 'rgba(107, 138, 178, 0.14)';
      centerColor = '#a6c9ef';
    }

    ctx.save();

    // Translucent brush fill footprint
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, RENDER_TWO_PI);
    ctx.fillStyle = fillColor;
    ctx.fill();

    // Subtle dark backing ring for visibility over bright food/pheromones
    ctx.strokeStyle = 'rgba(6, 10, 16, 0.65)';
    ctx.lineWidth = Math.max(2, 2.4 * this.dpr);
    ctx.stroke();

    // Crisp animated dashed brush boundary
    const dashLen = Math.max(4, 5 * this.dpr);
    const gapLen = Math.max(3, 4 * this.dpr);
    ctx.setLineDash([dashLen, gapLen]);
    ctx.lineDashOffset = -(timestamp * 0.025) * this.dpr;
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = Math.max(1.25, 1.5 * this.dpr);
    ctx.stroke();
    ctx.setLineDash([]);

    // Fine center precision reticle dot
    ctx.beginPath();
    ctx.arc(cx, cy, Math.max(1.5, 1.8 * this.dpr), 0, RENDER_TWO_PI);
    ctx.fillStyle = centerColor;
    ctx.fill();

    ctx.restore();
  }
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    AntRenderer,
    writePheromonePixels,
    writeFoodPixels,
    writeObstaclePixels,
    mapClientToGrid,
  };
}
