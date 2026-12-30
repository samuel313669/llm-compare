/* WebGL multi-pass chroma keyer with ImageData fallback */
(function (global) {
  "use strict";

  const CVFX = global.CVFX;
  const { W, H, state, clamp, chromaDist, makeCanvas } = CVFX;

  const VERT = `
    attribute vec2 aPos;
    varying vec2 vUv;
    void main() {
      vUv = aPos * 0.5 + 0.5;
      gl_Position = vec4(aPos, 0.0, 1.0);
    }
  `;

  const FRAG_KEY = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uFg;
    uniform vec3 uKey;
    uniform float uSimilarity;
    uniform float uSmoothness;
    uniform float uSpill;
    uniform float uTemp;
    uniform float uBright;
    uniform float uSat;
    uniform vec2 uOffset;
    uniform float uScale;
    uniform vec2 uParallax;

    vec2 ycbcr(vec3 c) {
      float y = 0.299 * c.r + 0.587 * c.g + 0.114 * c.b;
      return vec2(0.564 * (c.b - y), 0.713 * (c.r - y));
    }

    float keyDist(vec3 rgb) {
      vec2 c = ycbcr(rgb);
      vec2 k = ycbcr(uKey);
      float dc = distance(c, k);
      float dr = distance(rgb, uKey);
      return dc * 0.72 + dr * 0.28;
    }

    vec3 despill(vec3 c) {
      float keyG = uKey.g - max(uKey.r, uKey.b);
      float keyB = uKey.b - max(uKey.r, uKey.g);
      if (keyG > keyB) {
        float lim = max(c.r, c.b);
        float spill = max(0.0, c.g - lim);
        c.g = mix(c.g, lim, uSpill);
        c.r += spill * uSpill * 0.10;
        c.b += spill * uSpill * 0.05;
      } else {
        float lim = max(c.r, c.g);
        float spill = max(0.0, c.b - lim);
        c.b -= spill * uSpill;
        c.r += spill * uSpill * 0.06;
        c.g += spill * uSpill * 0.05;
      }
      return c;
    }

    vec3 grade(vec3 c) {
      c.r += uTemp * 0.12;
      c.b -= uTemp * 0.12;
      c += uBright;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      c = mix(vec3(l), c, uSat);
      return clamp(c, 0.0, 1.0);
    }

    void main() {
      vec2 uv = (vUv - 0.5 - uOffset - uParallax) / max(0.05, uScale) + 0.5;
      if (uv.x < 0.0 || uv.x > 1.0 || uv.y < 0.0 || uv.y > 1.0) {
        gl_FragColor = vec4(0.0);
        return;
      }
      vec3 fg = texture2D(uFg, uv).rgb;
      float d = keyDist(fg);
      float alpha = smoothstep(uSimilarity, uSimilarity + max(0.001, uSmoothness), d);
      vec3 clean = grade(despill(fg));
      gl_FragColor = vec4(clean, alpha);
    }
  `;

  const FRAG_CHOKE = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2 uTexel;
    uniform float uChoke;
    void main() {
      vec4 c = texture2D(uTex, vUv);
      if (abs(uChoke) < 0.01) {
        gl_FragColor = c;
        return;
      }
      float a = c.a;
      float acc = a;
      float wsum = 1.0;
      for (int y = -2; y <= 2; y++) {
        for (int x = -2; x <= 2; x++) {
          if (x == 0 && y == 0) continue;
          vec2 o = vec2(float(x), float(y)) * uTexel * abs(uChoke);
          float na = texture2D(uTex, vUv + o).a;
          acc = uChoke > 0.0 ? min(acc, na) : max(acc, na);
        }
      }
      c.a = acc;
      gl_FragColor = c;
    }
  `;

  const FRAG_BLUR = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uTex;
    uniform vec2 uDir;
    void main() {
      vec4 s = texture2D(uTex, vUv) * 0.227027;
      s += texture2D(uTex, vUv + uDir * 1.384615) * 0.316216;
      s += texture2D(uTex, vUv - uDir * 1.384615) * 0.316216;
      s += texture2D(uTex, vUv + uDir * 3.230769) * 0.070270;
      s += texture2D(uTex, vUv - uDir * 3.230769) * 0.070270;
      gl_FragColor = s;
    }
  `;

  const FRAG_COMP = `
    precision highp float;
    varying vec2 vUv;
    uniform sampler2D uFg;
    uniform sampler2D uBg;
    uniform sampler2D uBgBlur;
    uniform sampler2D uMatte;
    uniform float uLightWrap;
    uniform int uView;
    uniform float uSplit;
    uniform vec2 uTexel;

    void main() {
      vec3 bg = texture2D(uBg, vUv).rgb;
      vec4 fg = texture2D(uFg, vUv);
      float alpha = fg.a;
      vec3 wrap = texture2D(uBgBlur, vUv).rgb;
      float edge = smoothstep(0.05, 0.55, alpha) * (1.0 - smoothstep(0.55, 0.98, alpha));
      vec3 lit = mix(fg.rgb, wrap, edge * uLightWrap);
      vec3 comp = mix(bg, lit, alpha);

      if (uView == 1) {
        gl_FragColor = vec4(vec3(alpha), 1.0);
        return;
      }
      if (uView == 2) {
        vec3 src = texture2D(uMatte, vUv).rgb;
        float m = step(uSplit, vUv.x);
        vec3 col = mix(src, comp, m);
        if (abs(vUv.x - uSplit) < uTexel.x * 1.5) col = vec3(0.95, 0.72, 0.18);
        gl_FragColor = vec4(col, 1.0);
        return;
      }
      if (uView == 3) {
        vec2 q = vUv * 2.0;
        vec2 luv = fract(q);
        vec3 src = texture2D(uMatte, luv).rgb;
        float a = texture2D(uFg, luv).a;
        vec3 desp = texture2D(uFg, luv).rgb;
        vec3 fin = texture2D(uBg, luv).rgb;
        vec4 fgs = texture2D(uFg, luv);
        float edge2 = smoothstep(0.05, 0.55, fgs.a) * (1.0 - smoothstep(0.55, 0.98, fgs.a));
        vec3 lit2 = mix(fgs.rgb, texture2D(uBgBlur, luv).rgb, edge2 * uLightWrap);
        fin = mix(fin, lit2, fgs.a);
        vec3 col = src;
        if (vUv.x >= 0.5 && vUv.y >= 0.5) col = vec3(a);
        else if (vUv.x < 0.5 && vUv.y < 0.5) col = desp;
        else if (vUv.x >= 0.5 && vUv.y < 0.5) col = fin;
        if (abs(vUv.x - 0.5) < uTexel.x || abs(vUv.y - 0.5) < uTexel.y) col = vec3(0.12);
        gl_FragColor = vec4(col, 1.0);
        return;
      }
      gl_FragColor = vec4(comp, 1.0);
    }
  `;

  function compile(gl, type, src) {
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(sh) || "shader compile failed");
    }
    return sh;
  }

  function program(gl, frag) {
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
    gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
    gl.bindAttribLocation(p, 0, "aPos");
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(p) || "program link failed");
    }
    return p;
  }

  function makeTex(gl) {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  }

  function makeFbo(gl, w, h) {
    const tex = makeTex(gl);
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    return { fbo, tex, w, h };
  }

  const Keyer = {
    gl: null,
    canvas: null,
    cpuCanvas: null,
    cpuCtx: null,
    programs: null,
    quad: null,
    texFg: null,
    texBg: null,
    fboKey: null,
    fboChoke: null,
    fboBlurA: null,
    fboBlurB: null,
    pixels: new Uint8Array(W * H * 4),
    matteDirty: true,
    coverageTick: 0,
    ready: false,

    init(viewCanvas) {
      this.canvas = viewCanvas;
      this.displayCtx = viewCanvas.getContext("2d", { willReadFrequently: true });
      const glCanvas = document.getElementById("glCanvas") || viewCanvas;
      this.glCanvas = glCanvas;
      const gl = glCanvas.getContext("webgl", {
        premultipliedAlpha: false,
        preserveDrawingBuffer: true,
        antialias: false,
      }) || glCanvas.getContext("experimental-webgl", { preserveDrawingBuffer: true });

      if (gl) {
        try {
          this.gl = gl;
          this.programs = {
            key: program(gl, FRAG_KEY),
            choke: program(gl, FRAG_CHOKE),
            blur: program(gl, FRAG_BLUR),
            comp: program(gl, FRAG_COMP),
          };
          this.quad = gl.createBuffer();
          gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
          gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
          this.texFg = makeTex(gl);
          this.texBg = makeTex(gl);
          this.fboKey = makeFbo(gl, W, H);
          this.fboChoke = makeFbo(gl, W, H);
          this.fboBlurA = makeFbo(gl, W, H);
          this.fboBlurB = makeFbo(gl, W, H);
          gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 1);
          state.engine = "webgl";
          this.ready = true;
          return;
        } catch (err) {
          console.warn("WebGL keyer fallback", err);
        }
      }

      this.gl = null;
      this.cpuCanvas = viewCanvas;
      this.cpuCtx = this.displayCtx;
      state.engine = "cpu";
      this.ready = true;
    },

    parallaxOffset(t) {
      const a = state.parallax;
      return [
        Math.sin(t * 0.55) * 0.012 * a,
        Math.cos(t * 0.41) * 0.008 * a,
      ];
    },

    upload(gl, tex, source) {
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
    },

    drawQuad(gl, prog) {
      gl.useProgram(prog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
      gl.enableVertexAttribArray(0);
      gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    },

    bindTarget(gl, fbo) {
      if (fbo) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, fbo.fbo);
        gl.viewport(0, 0, fbo.w, fbo.h);
      } else {
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.viewport(0, 0, W, H);
      }
    },

    renderGL(fgCanvas, bgCanvas, t) {
      const gl = this.gl;
      this.upload(gl, this.texFg, fgCanvas);
      this.upload(gl, this.texBg, bgCanvas);

      const par = this.parallaxOffset(t);
      const key = this.programs.key;
      this.bindTarget(gl, this.fboKey);
      gl.useProgram(key);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texFg);
      gl.uniform1i(gl.getUniformLocation(key, "uFg"), 0);
      gl.uniform3f(gl.getUniformLocation(key, "uKey"), state.keyColor[0] / 255, state.keyColor[1] / 255, state.keyColor[2] / 255);
      gl.uniform1f(gl.getUniformLocation(key, "uSimilarity"), state.similarity);
      gl.uniform1f(gl.getUniformLocation(key, "uSmoothness"), state.smoothness);
      gl.uniform1f(gl.getUniformLocation(key, "uSpill"), state.spill);
      gl.uniform1f(gl.getUniformLocation(key, "uTemp"), state.temp);
      gl.uniform1f(gl.getUniformLocation(key, "uBright"), state.bright);
      gl.uniform1f(gl.getUniformLocation(key, "uSat"), state.sat);
      gl.uniform2f(gl.getUniformLocation(key, "uOffset"), state.offsetX, state.offsetY);
      gl.uniform1f(gl.getUniformLocation(key, "uScale"), state.scale);
      gl.uniform2f(gl.getUniformLocation(key, "uParallax"), par[0], par[1]);
      this.drawQuad(gl, key);

      const choke = this.programs.choke;
      this.bindTarget(gl, this.fboChoke);
      gl.useProgram(choke);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboKey.tex);
      gl.uniform1i(gl.getUniformLocation(choke, "uTex"), 0);
      gl.uniform2f(gl.getUniformLocation(choke, "uTexel"), 1 / W, 1 / H);
      gl.uniform1f(gl.getUniformLocation(choke, "uChoke"), state.choke);
      this.drawQuad(gl, choke);

      const blur = this.programs.blur;
      this.bindTarget(gl, this.fboBlurA);
      gl.useProgram(blur);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.texBg);
      gl.uniform1i(gl.getUniformLocation(blur, "uTex"), 0);
      gl.uniform2f(gl.getUniformLocation(blur, "uDir"), 2.2 / W, 0);
      this.drawQuad(gl, blur);

      this.bindTarget(gl, this.fboBlurB);
      gl.bindTexture(gl.TEXTURE_2D, this.fboBlurA.tex);
      gl.uniform2f(gl.getUniformLocation(blur, "uDir"), 0, 2.2 / H);
      this.drawQuad(gl, blur);

      const viewMap = { final: 0, matte: 1, split: 2, quad: 3 };
      const comp = this.programs.comp;
      this.bindTarget(gl, null);
      gl.useProgram(comp);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.fboChoke.tex);
      gl.uniform1i(gl.getUniformLocation(comp, "uFg"), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.texBg);
      gl.uniform1i(gl.getUniformLocation(comp, "uBg"), 1);
      gl.activeTexture(gl.TEXTURE2);
      gl.bindTexture(gl.TEXTURE_2D, this.fboBlurB.tex);
      gl.uniform1i(gl.getUniformLocation(comp, "uBgBlur"), 2);
      gl.activeTexture(gl.TEXTURE3);
      gl.bindTexture(gl.TEXTURE_2D, this.texFg);
      gl.uniform1i(gl.getUniformLocation(comp, "uMatte"), 3);
      gl.uniform1f(gl.getUniformLocation(comp, "uLightWrap"), state.lightWrap);
      gl.uniform1i(gl.getUniformLocation(comp, "uView"), viewMap[state.view] || 0);
      gl.uniform1f(gl.getUniformLocation(comp, "uSplit"), state.split);
      gl.uniform2f(gl.getUniformLocation(comp, "uTexel"), 1 / W, 1 / H);
      this.drawQuad(gl, comp);

      this.displayCtx.drawImage(this.glCanvas, 0, 0);
      this.matteDirty = true;
    },

    ensureMatte() {
      if (!this.gl || !this.matteDirty) return;
      const gl = this.gl;
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.fboChoke.fbo);
      gl.readPixels(0, 0, W, H, gl.RGBA, gl.UNSIGNED_BYTE, this.pixels);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      this.matteDirty = false;
    },

    renderCPU(fgCanvas, bgCanvas, t) {
      const fg = fgCanvas.getContext("2d").getImageData(0, 0, W, H);
      const bg = bgCanvas.getContext("2d").getImageData(0, 0, W, H);
      const out = this.cpuCtx.createImageData(W, H);
      const key = state.keyColor;
      const par = this.parallaxOffset(t);
      const keyed = new Uint8ClampedArray(W * H * 4);

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const u = (x / (W - 1) - 0.5 - state.offsetX - par[0]) / state.scale + 0.5;
          const v = (y / (H - 1) - 0.5 - state.offsetY - par[1]) / state.scale + 0.5;
          const i = (y * W + x) * 4;
          if (u < 0 || u > 1 || v < 0 || v > 1) {
            keyed[i + 3] = 0;
            continue;
          }
          const sx = clamp(Math.round(u * (W - 1)), 0, W - 1);
          const sy = clamp(Math.round(v * (H - 1)), 0, H - 1);
          const si = (sy * W + sx) * 4;
          let r = fg.data[si] / 255, g = fg.data[si + 1] / 255, b = fg.data[si + 2] / 255;
          const d = chromaDist(r, g, b, key);
          const alpha = CVFX.smoothstep(state.similarity, state.similarity + state.smoothness, d);
          const keyG = key[1] - Math.max(key[0], key[2]);
          if (keyG > 0) {
            const lim = Math.max(r, b);
            const sp = Math.max(0, g - lim) * state.spill;
            g -= sp; r += sp * 0.08; b += sp * 0.04;
          } else {
            const lim = Math.max(r, g);
            const sp = Math.max(0, b - lim) * state.spill;
            b -= sp; r += sp * 0.06; g += sp * 0.05;
          }
          r = clamp(r + state.temp * 0.12 + state.bright, 0, 1);
          b = clamp(b - state.temp * 0.12 + state.bright, 0, 1);
          g = clamp(g + state.bright, 0, 1);
          const l = 0.299 * r + 0.587 * g + 0.114 * b;
          r = clamp(l + (r - l) * state.sat, 0, 1);
          g = clamp(l + (g - l) * state.sat, 0, 1);
          b = clamp(l + (b - l) * state.sat, 0, 1);
          keyed[i] = r * 255;
          keyed[i + 1] = g * 255;
          keyed[i + 2] = b * 255;
          keyed[i + 3] = alpha * 255;
        }
      }

      if (Math.abs(state.choke) >= 0.1) {
        const srcA = new Uint8ClampedArray(W * H);
        for (let i = 0; i < W * H; i++) srcA[i] = keyed[i * 4 + 3];
        const rad = Math.max(1, Math.round(Math.abs(state.choke)));
        for (let y = 0; y < H; y++) {
          for (let x = 0; x < W; x++) {
            let a = srcA[y * W + x];
            for (let oy = -rad; oy <= rad; oy++) {
              for (let ox = -rad; ox <= rad; ox++) {
                const xx = clamp(x + ox, 0, W - 1);
                const yy = clamp(y + oy, 0, H - 1);
                const na = srcA[yy * W + xx];
                a = state.choke > 0 ? Math.min(a, na) : Math.max(a, na);
              }
            }
            keyed[(y * W + x) * 4 + 3] = a;
          }
        }
      }

      for (let i = 0; i < W * H; i++) {
        this.pixels[i * 4] = keyed[i * 4];
        this.pixels[i * 4 + 1] = keyed[i * 4 + 1];
        this.pixels[i * 4 + 2] = keyed[i * 4 + 2];
        this.pixels[i * 4 + 3] = keyed[i * 4 + 3];
      }

      for (let y = 0; y < H; y++) {
        for (let x = 0; x < W; x++) {
          const i = (y * W + x) * 4;
          const alpha = keyed[i + 3] / 255;
          let r = keyed[i], g = keyed[i + 1], b = keyed[i + 2];
          const br = bg.data[i], bgc = bg.data[i + 1], bb = bg.data[i + 2];
          const edge = CVFX.smoothstep(0.05, 0.55, alpha) * (1 - CVFX.smoothstep(0.55, 0.98, alpha));
          r = r * (1 - edge * state.lightWrap) + br * edge * state.lightWrap;
          g = g * (1 - edge * state.lightWrap) + bgc * edge * state.lightWrap;
          b = b * (1 - edge * state.lightWrap) + bb * edge * state.lightWrap;
          let or = br * (1 - alpha) + r * alpha;
          let og = bgc * (1 - alpha) + g * alpha;
          let ob = bb * (1 - alpha) + b * alpha;
          if (state.view === "matte") {
            or = og = ob = keyed[i + 3];
          } else if (state.view === "split") {
            if (x / W < state.split) {
              or = fg.data[i]; og = fg.data[i + 1]; ob = fg.data[i + 2];
            }
          } else if (state.view === "quad") {
            const qx = x < W / 2 ? x * 2 : (x - W / 2) * 2;
            const qy = y < H / 2 ? y * 2 : (y - H / 2) * 2;
            const qi = (Math.min(H - 1, qy) * W + Math.min(W - 1, qx)) * 4;
            if (x < W / 2 && y < H / 2) {
              or = fg.data[qi]; og = fg.data[qi + 1]; ob = fg.data[qi + 2];
            } else if (x >= W / 2 && y < H / 2) {
              or = og = ob = keyed[qi + 3];
            } else if (x < W / 2 && y >= H / 2) {
              or = keyed[qi]; og = keyed[qi + 1]; ob = keyed[qi + 2];
            }
          }
          out.data[i] = or;
          out.data[i + 1] = og;
          out.data[i + 2] = ob;
          out.data[i + 3] = 255;
        }
      }
      this.cpuCtx.putImageData(out, 0, 0);
    },

    render(fgCanvas, bgCanvas, t) {
      if (this.gl) this.renderGL(fgCanvas, bgCanvas, t);
      else this.renderCPU(fgCanvas, bgCanvas, t);
      this.updateCoverage();
    },

    updateCoverage() {
      this.coverageTick++;
      if (this.coverageTick % 8 !== 1) return;
      this.ensureMatte();
      let sum = 0;
      const step = 16;
      let n = 0;
      for (let i = 3; i < this.pixels.length; i += 4 * step) {
        sum += this.pixels[i] / 255;
        n++;
      }
      state.matteCoverage = n ? sum / n : 0;
    },

    sampleComp(nx, ny) {
      const x = clamp(Math.round(nx * (W - 1)), 0, W - 1);
      const y = clamp(Math.round(ny * (H - 1)), 0, H - 1);
      const p = this.displayCtx.getImageData(x, y, 1, 1).data;
      return [p[0], p[1], p[2], p[3]];
    },

    sampleKeyed(nx, ny) {
      this.ensureMatte();
      const x = clamp(Math.round(nx * (W - 1)), 0, W - 1);
      const yGL = this.gl ? (H - 1 - clamp(Math.round(ny * (H - 1)), 0, H - 1)) : clamp(Math.round(ny * (H - 1)), 0, H - 1);
      const i = (yGL * W + x) * 4;
      return [this.pixels[i], this.pixels[i + 1], this.pixels[i + 2], this.pixels[i + 3]];
    },

    sampleMatte(nx, ny) {
      this.ensureMatte();
      const x = clamp(Math.round(nx * (W - 1)), 0, W - 1);
      const yGL = this.gl ? (H - 1 - clamp(Math.round(ny * (H - 1)), 0, H - 1)) : clamp(Math.round(ny * (H - 1)), 0, H - 1);
      const i = (yGL * W + x) * 4;
      return this.pixels[i + 3];
    },

    blitTo(targetCanvas) {
      const ctx = targetCanvas.getContext("2d");
      ctx.drawImage(this.canvas, 0, 0, targetCanvas.width, targetCanvas.height);
    },

    presentOverlay(drawFn) {
      if (drawFn) drawFn(this.displayCtx);
    },
  };

  CVFX.Keyer = Keyer;
})(window);
