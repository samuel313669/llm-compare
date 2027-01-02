// HDR 后期管线：多重采样场景缓冲 -> 泛光金字塔 -> ACES 色调映射合成
import { createProgram, createTexture2D, createFBO, createFullscreenVAO } from './gl.js';
import { BG_VS, BRIGHT_FS, DOWN_FS, BLUR_FS, COMPOSITE_FS } from './shaders.js';

export class PostStack {
  constructor(gl, opts = {}) {
    this.gl = gl;
    this.samples = opts.samples ?? 4;
    this.bloomLevels = opts.bloomLevels ?? 5;
    this.width = 0; this.height = 0;
    this.fsVAO = createFullscreenVAO(gl);
    this.progBright = createProgram(gl, BG_VS, BRIGHT_FS, 'bright');
    this.progDown = createProgram(gl, BG_VS, DOWN_FS, 'down');
    this.progBlur = createProgram(gl, BG_VS, BLUR_FS, 'blur');
    this.progComposite = createProgram(gl, BG_VS, COMPOSITE_FS, 'composite');
    this.levels = [];
    this.sceneFBO = null;
    this.resolveFBO = null;
    this.msaaColorRB = null;
    this.msaaDepthRB = null;
    this.depthRB = null;
    this.sceneTex = null;
    this.resolveTex = null;
    this.useMSAA = false;
    this.resize(opts.width || 1280, opts.height || 720);
  }

  resize(w, h) {
    const gl = this.gl;
    w = Math.max(4, Math.floor(w)); h = Math.max(4, Math.floor(h));
    if (w === this.width && h === this.height && this.sceneFBO) return;
    this.width = w; this.height = h;
    // 清理旧资源
    if (this.sceneFBO) {
      gl.deleteFramebuffer(this.sceneFBO);
      if (this.resolveFBO) gl.deleteFramebuffer(this.resolveFBO);
      if (this.msaaColorRB) gl.deleteRenderbuffer(this.msaaColorRB);
      if (this.msaaDepthRB) gl.deleteRenderbuffer(this.msaaDepthRB);
      if (this.depthRB) gl.deleteRenderbuffer(this.depthRB);
      if (this.sceneTex) gl.deleteTexture(this.sceneTex);
      if (this.resolveTex) gl.deleteTexture(this.resolveTex);
      for (const lv of this.levels) {
        gl.deleteFramebuffer(lv.fboA); gl.deleteFramebuffer(lv.fboB);
        gl.deleteTexture(lv.texA); gl.deleteTexture(lv.texB);
      }
      this.levels = [];
    }
    // 场景缓冲（尝试 MSAA RGBA16F）
    this.msaaFBO = null;
    this.msaaColorRB = null;
    this.msaaDepthRB = null;
    this.resolveFBO = null;
    this.resolveTex = null;
    this.depthRB = null;
    this.useMSAA = false;
    let ok = false;
    const maxSamples = gl.getParameter(gl.MAX_SAMPLES) || 0;
    if (this.samples > 0 && maxSamples >= 2) {
      const samples = Math.min(this.samples, maxSamples);
      this.msaaFBO = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaaFBO);
      this.msaaColorRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.msaaColorRB);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.RGBA16F, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, this.msaaColorRB);
      this.msaaDepthRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.msaaDepthRB);
      gl.renderbufferStorageMultisample(gl.RENDERBUFFER, samples, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.msaaDepthRB);
      let status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
      if (status === gl.FRAMEBUFFER_COMPLETE) {
        this.resolveTex = createTexture2D(gl, w, h, { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT });
        this.resolveFBO = createFBO(gl, this.resolveTex);
        this.sceneFBO = this.msaaFBO;
        this.sceneTex = this.resolveTex;
        this.useMSAA = true;
        ok = true;
      } else {
        console.warn('MSAA FBO incomplete, fallback to single-sample', status);
        gl.bindFramebuffer(gl.FRAMEBUFFER, null);
        gl.deleteFramebuffer(this.msaaFBO);
        this.msaaFBO = null;
        if (this.msaaColorRB) { gl.deleteRenderbuffer(this.msaaColorRB); this.msaaColorRB = null; }
        if (this.msaaDepthRB) { gl.deleteRenderbuffer(this.msaaDepthRB); this.msaaDepthRB = null; }
      }
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    }
    if (!ok) {
      this.useMSAA = false;
      this.sceneTex = createTexture2D(gl, w, h, { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT });
      this.sceneFBO = createFBO(gl, this.sceneTex);
      gl.bindFramebuffer(gl.FRAMEBUFFER, this.sceneFBO);
      this.depthRB = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, this.depthRB);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.depthRB);
      gl.bindRenderbuffer(gl.RENDERBUFFER, null);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);

    // 泛光金字塔
    let bw = w, bh = h;
    for (let i = 0; i < this.bloomLevels; i++) {
      bw = Math.max(4, Math.floor(bw / 2));
      bh = Math.max(4, Math.floor(bh / 2));
      const texA = createTexture2D(gl, bw, bh, { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT });
      const texB = createTexture2D(gl, bw, bh, { internalFormat: gl.RGBA16F, format: gl.RGBA, type: gl.HALF_FLOAT });
      const fboA = createFBO(gl, texA);
      const fboB = createFBO(gl, texB);
      this.levels.push({ w: bw, h: bh, texA, texB, fboA, fboB });
    }
  }

  drawFullscreen() {
    const gl = this.gl;
    gl.bindVertexArray(this.fsVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.bindVertexArray(null);
  }

  // drawFn(w, h) 在当前绑定的场景 FBO 中绘制；opts 可覆盖合成参数
  render(drawFn, outFBO = null, outW = null, outH = null, opts = {}) {
    const gl = this.gl;
    const w = this.width, h = this.height;

    // 1) 场景
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.msaaFBO || this.sceneFBO);
    gl.viewport(0, 0, w, h);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clearDepth(1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    drawFn(w, h);

    // 2) 解析 MSAA
    if (this.useMSAA) {
      gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.msaaFBO);
      gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.resolveFBO);
      gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    }
    const sceneTex = this.sceneTex;
    gl.disable(gl.DEPTH_TEST);
    gl.depthMask(false);
    gl.disable(gl.BLEND);
    gl.disable(gl.CULL_FACE);

    // 3) 泛光
    const threshold = opts.bloomThreshold ?? 0.9;
    const knee = opts.bloomKnee ?? 0.45;
    // level 0: 亮部提取 + 半分辨率
    let srcTex = sceneTex, srcW = w, srcH = h;
    for (let i = 0; i < this.levels.length; i++) {
      const lv = this.levels[i];
      if (i === 0) {
        const p = this.progBright.use();
        gl.bindFramebuffer(gl.FRAMEBUFFER, lv.fboA);
        gl.viewport(0, 0, lv.w, lv.h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, srcTex);
        gl.uniform1i(p.loc('uTex'), 0);
        gl.uniform2f(p.loc('uTexel'), 1 / srcW, 1 / srcH);
        gl.uniform1f(p.loc('uThreshold'), threshold);
        gl.uniform1f(p.loc('uKnee'), knee);
        this.drawFullscreen();
      } else {
        const p = this.progDown.use();
        gl.bindFramebuffer(gl.FRAMEBUFFER, lv.fboA);
        gl.viewport(0, 0, lv.w, lv.h);
        gl.activeTexture(gl.TEXTURE0);
        gl.bindTexture(gl.TEXTURE_2D, srcTex);
        gl.uniform1i(p.loc('uTex'), 0);
        gl.uniform2f(p.loc('uTexel'), 1 / srcW, 1 / srcH);
        this.drawFullscreen();
      }
      // 高斯模糊 H、V
      const pb = this.progBlur.use();
      gl.bindFramebuffer(gl.FRAMEBUFFER, lv.fboB);
      gl.viewport(0, 0, lv.w, lv.h);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lv.texA);
      gl.uniform1i(pb.loc('uTex'), 0);
      gl.uniform2f(pb.loc('uDir'), 1 / lv.w, 0);
      this.drawFullscreen();
      gl.bindFramebuffer(gl.FRAMEBUFFER, lv.fboA);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, lv.texB);
      gl.uniform1i(pb.loc('uTex'), 0);
      gl.uniform2f(pb.loc('uDir'), 0, 1 / lv.h);
      this.drawFullscreen();
      srcTex = lv.texA; srcW = lv.w; srcH = lv.h;
    }

    // 4) 合成
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFBO);
    gl.viewport(0, 0, outW || w, outH || h);
    const pc = this.progComposite.use();
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, sceneTex);
    gl.uniform1i(pc.loc('uScene'), 0);
    const bl = this.levels;
    for (let i = 0; i < 5; i++) {
      gl.activeTexture(gl.TEXTURE0 + 1 + i);
      gl.bindTexture(gl.TEXTURE_2D, bl[Math.min(i, bl.length - 1)].texA);
      gl.uniform1i(pc.loc('uB' + i), 1 + i);
    }
    gl.uniform1f(pc.loc('uBloomStrength'), opts.bloomStrength ?? 0.9);
    gl.uniform1f(pc.loc('uExposure'), opts.exposure ?? 1.0);
    gl.uniform1f(pc.loc('uTime'), opts.time ?? 0);
    gl.uniform1f(pc.loc('uVignette'), opts.vignette ?? 0.45);
    gl.uniform1f(pc.loc('uGrain'), opts.grain ?? 0.018);
    gl.uniform1f(pc.loc('uSaturation'), opts.saturation ?? 1.06);
    gl.uniform2f(pc.loc('uRes'), outW || w, outH || h);
    this.drawFullscreen();
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }
}