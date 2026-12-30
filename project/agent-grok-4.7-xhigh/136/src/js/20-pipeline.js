/* Source rendering + WebGL/CPU grading pipeline */
(function (global) {
  "use strict";

  const VERT = "attribute vec2 a_pos;varying vec2 v_uv;void main(){v_uv=a_pos*0.5+0.5;gl_Position=vec4(a_pos,0.0,1.0);}";

  const FRAG = [
    "precision highp float;",
    "varying vec2 v_uv;",
    "uniform sampler2D u_src;",
    "uniform sampler2D u_curve;",
    "uniform float u_exposure,u_contrast,u_highlights,u_shadows,u_temp,u_tint;",
    "uniform float u_sat,u_vib,u_vig,u_grain,u_time,u_letterbox,u_bypass,u_wipe,u_wipeOn;",
    "uniform vec3 u_lift,u_gamma,u_gain;",
    "float luma(vec3 c){return dot(c,vec3(0.2126,0.7152,0.0722));}",
    "float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}",
    "vec3 sampleCurve(vec3 c){",
    "  float m_r=texture2D(u_curve,vec2(c.r,0.5)).a;",
    "  float m_g=texture2D(u_curve,vec2(c.g,0.5)).a;",
    "  float m_b=texture2D(u_curve,vec2(c.b,0.5)).a;",
    "  vec3 m=vec3(m_r,m_g,m_b);",
    "  float r=texture2D(u_curve,vec2(m.r,0.5)).r;",
    "  float g=texture2D(u_curve,vec2(m.g,0.5)).g;",
    "  float b=texture2D(u_curve,vec2(m.b,0.5)).b;",
    "  return vec3(r,g,b);",
    "}",
    "vec3 applyLGG(vec3 c){",
    "  c=c*u_gain+u_lift;",
    "  c=pow(max(c,vec3(0.0)),1.0/max(u_gamma,vec3(0.15)));",
    "  return c;",
    "}",
    "vec3 grade(vec3 c){",
    "  c*=pow(2.0,u_exposure);",
    "  c.r+=u_temp*0.14; c.b-=u_temp*0.14;",
    "  c.g-=u_tint*0.12; c.r+=u_tint*0.06; c.b+=u_tint*0.06;",
    "  c=applyLGG(c);",
    "  c=(c-0.5)*(1.0+u_contrast)+0.5;",
    "  float y=luma(c);",
    "  float sh=u_shadows*(1.0-smoothstep(0.0,0.55,y))*0.42;",
    "  float hi=u_highlights*smoothstep(0.45,1.05,y)*0.42;",
    "  c+=sh+hi;",
    "  c=clamp(c,0.0,1.0);",
    "  c=sampleCurve(c);",
    "  y=luma(c);",
    "  c=mix(vec3(y),c,1.0+u_sat);",
    "  float chroma=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));",
    "  float vib=u_vib*(1.0-clamp(chroma,0.0,1.0));",
    "  c=mix(vec3(y),c,1.0+vib);",
    "  return clamp(c,0.0,1.0);",
    "}",
    "void main(){",
    "  vec2 uv=vec2(v_uv.x,1.0-v_uv.y);",
    "  vec3 src=texture2D(u_src,uv).rgb;",
    "  vec3 col=grade(src);",
    "  if(u_vig>0.0){",
    "    vec2 d=(uv-0.5)*vec2(1.15,1.35);",
    "    float vig=1.0-u_vig*pow(clamp(length(d),0.0,1.4)/1.05,1.55);",
    "    col*=vig;",
    "  }",
    "  if(u_grain>0.0){",
    "    float n=hash(uv*913.7+u_time*17.3)-0.5;",
    "    float n2=hash(uv.yx*751.9-u_time*9.1)-0.5;",
    "    col+=vec3(n,n2,n*0.6+n2*0.4)*u_grain*0.16;",
    "  }",
    "  if(u_letterbox>0.5){",
    "    float visible=(16.0/9.0)/2.39;",
    "    float bar=(1.0-visible)*0.5;",
    "    if(uv.y<bar||uv.y>1.0-bar) col=vec3(0.0);",
    "  }",
    "  if(u_bypass>0.5) col=src;",
    "  else if(u_wipeOn>0.5 && uv.x<u_wipe) col=src;",
    "  gl_FragColor=vec4(clamp(col,0.0,1.0),1.0);",
    "}"
  ].join("\n");

  function compile(gl, type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      throw new Error(gl.getShaderInfoLog(s) || "shader compile failed");
    }
    return s;
  }

  function createGL(canvas) {
    const gl = canvas.getContext("webgl", { preserveDrawingBuffer: true, premultipliedAlpha: false })
      || canvas.getContext("experimental-webgl", { preserveDrawingBuffer: true });
    if (!gl) return null;
    const vs = compile(gl, gl.VERTEX_SHADER, VERT);
    const fs = compile(gl, gl.FRAGMENT_SHADER, FRAG);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      throw new Error(gl.getProgramInfoLog(prog) || "program link failed");
    }
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, "a_pos");
    const tex = gl.createTexture();
    const curve = gl.createTexture();
    function setupTex(t) {
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    }
    setupTex(tex);
    setupTex(curve);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    return { gl: gl, prog: prog, buf: buf, loc: loc, tex: tex, curve: curve };
  }

  function Pipeline(srcCanvas, outCanvas) {
    this.srcCanvas = srcCanvas;
    this.outCanvas = outCanvas;
    this.srcCtx = srcCanvas.getContext("2d", { willReadFrequently: true });
    this.glPack = null;
    try { this.glPack = createGL(outCanvas); } catch (e) { this.glPack = null; }
    this.useGL = !!this.glPack;
    this.outCtx = this.useGL ? null : outCanvas.getContext("2d", { willReadFrequently: true });
    this.scopeCanvas = document.createElement("canvas");
    this.scopeCanvas.width = 320;
    this.scopeCanvas.height = 180;
    this.scopeCtx = this.scopeCanvas.getContext("2d", { willReadFrequently: true });
  }

  Pipeline.prototype.resize = function (w, h) {
    this.srcCanvas.width = w;
    this.srcCanvas.height = h;
    this.outCanvas.width = w;
    this.outCanvas.height = h;
    if (this.glPack) this.glPack.gl.viewport(0, 0, w, h);
  };

  Pipeline.prototype.drawSource = function (state, time) {
    const ctx = this.srcCtx;
    const w = this.srcCanvas.width;
    const h = this.srcCanvas.height;
    if (state.sourceKind === "image" && state.imageEl) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      const iw = state.imageEl.naturalWidth || state.imageEl.width;
      const ih = state.imageEl.naturalHeight || state.imageEl.height;
      const s = Math.max(w / iw, h / ih);
      const dw = iw * s, dh = ih * s;
      ctx.drawImage(state.imageEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
    } else if ((state.sourceKind === "video" || state.sourceKind === "camera") && state.videoEl) {
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, w, h);
      const vw = state.videoEl.videoWidth || w;
      const vh = state.videoEl.videoHeight || h;
      if (vw && vh) {
        const s = Math.max(w / vw, h / vh);
        const dw = vw * s, dh = vh * s;
        ctx.drawImage(state.videoEl, (w - dw) / 2, (h - dh) / 2, dw, dh);
      }
    } else {
      global.CineScenes.draw(ctx, state.sceneId, time, w, h);
    }
  };

  Pipeline.prototype.renderGL = function (state, time) {
    const pack = this.glPack;
    const gl = pack.gl;
    const M = global.CineMath;
    const grade = state.grade;
    const wheels = M.resolvedWheels(grade);
    const luts = state.curveLUTs || M.buildAllLUTs(grade);
    gl.viewport(0, 0, this.outCanvas.width, this.outCanvas.height);
    gl.useProgram(pack.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, pack.buf);
    gl.enableVertexAttribArray(pack.loc);
    gl.vertexAttribPointer(pack.loc, 2, gl.FLOAT, false, 0, 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pack.tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, 0);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.srcCanvas);

    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, pack.curve);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, M.packCurveTexture(luts));

    function u(name) { return gl.getUniformLocation(pack.prog, name); }
    gl.uniform1i(u("u_src"), 0);
    gl.uniform1i(u("u_curve"), 1);
    gl.uniform1f(u("u_exposure"), grade.exposure);
    gl.uniform1f(u("u_contrast"), grade.contrast);
    gl.uniform1f(u("u_highlights"), grade.highlights);
    gl.uniform1f(u("u_shadows"), grade.shadows);
    gl.uniform1f(u("u_temp"), grade.temperature);
    gl.uniform1f(u("u_tint"), grade.tint);
    gl.uniform1f(u("u_sat"), grade.saturation);
    gl.uniform1f(u("u_vib"), grade.vibrance);
    gl.uniform1f(u("u_vig"), grade.vignette);
    gl.uniform1f(u("u_grain"), grade.grain);
    gl.uniform1f(u("u_time"), time);
    gl.uniform1f(u("u_letterbox"), grade.letterbox ? 1 : 0);
    gl.uniform1f(u("u_bypass"), state.bypass ? 1 : 0);
    gl.uniform1f(u("u_wipe"), state.wipe);
    gl.uniform1f(u("u_wipeOn"), state.wipeEnabled ? 1 : 0);
    gl.uniform3f(u("u_lift"), wheels.lift.r, wheels.lift.g, wheels.lift.b);
    gl.uniform3f(u("u_gamma"), wheels.gamma.r, wheels.gamma.g, wheels.gamma.b);
    gl.uniform3f(u("u_gain"), wheels.gain.r, wheels.gain.g, wheels.gain.b);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  };

  Pipeline.prototype.renderCPU = function (state, time) {
    const M = global.CineMath;
    const w = this.srcCanvas.width, h = this.srcCanvas.height;
    const src = this.srcCtx.getImageData(0, 0, w, h);
    const dst = this.outCtx.createImageData(w, h);
    const grade = state.grade;
    const luts = state.curveLUTs || M.buildAllLUTs(grade);
    const wheels = M.resolvedWheels(grade);
    const sd = src.data, dd = dst.data;
    for (let y = 0; y < h; y++) {
      const v = (y + 0.5) / h;
      for (let x = 0; x < w; x++) {
        const i = (y * w + x) * 4;
        const u = (x + 0.5) / w;
        let r = sd[i] / 255, g = sd[i + 1] / 255, b = sd[i + 2] / 255;
        if (state.bypass || (state.wipeEnabled && u < state.wipe)) {
          dd[i] = sd[i]; dd[i + 1] = sd[i + 1]; dd[i + 2] = sd[i + 2]; dd[i + 3] = 255;
          continue;
        }
        const c = M.gradePixel(r, g, b, grade, u, v, time, luts, wheels);
        dd[i] = (c.r * 255) | 0;
        dd[i + 1] = (c.g * 255) | 0;
        dd[i + 2] = (c.b * 255) | 0;
        dd[i + 3] = 255;
      }
    }
    this.outCtx.putImageData(dst, 0, 0);
  };

  Pipeline.prototype.render = function (state, time) {
    this.drawSource(state, time);
    if (this.useGL) this.renderGL(state, time);
    else this.renderCPU(state, time);
  };

  Pipeline.prototype.readOutput = function () {
    const w = this.outCanvas.width, h = this.outCanvas.height;
    if (this.useGL) {
      const gl = this.glPack.gl;
      const pixels = new Uint8Array(w * h * 4);
      gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
      const img = this.outCtx.createImageData(w, h);
      for (let y = 0; y < h; y++) {
        const srcY = h - 1 - y;
        img.data.set(pixels.subarray(srcY * w * 4, (srcY + 1) * w * 4), y * w * 4);
      }
      return img;
    }
    return this.outCtx.getImageData(0, 0, w, h);
  };

  Pipeline.prototype.sampleScopes = function () {
    this.scopeCtx.drawImage(this.outCanvas, 0, 0, this.scopeCanvas.width, this.scopeCanvas.height);
    return this.scopeCtx.getImageData(0, 0, this.scopeCanvas.width, this.scopeCanvas.height);
  };

  Pipeline.prototype.sampleSource = function () {
    return this.srcCtx.getImageData(0, 0, this.srcCanvas.width, this.srcCanvas.height);
  };

  global.CinePipeline = Pipeline;
})(window);
