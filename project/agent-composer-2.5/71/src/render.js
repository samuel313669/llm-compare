import {
  mat4, mat4Mul, mat4Perspective, mat4LookAt, mat4Ortho, transformPoint, hexToRgb,
} from "./math.js";
import { classifyContours, triangulateGroups, strokeMesh, flattenPath } from "./geom.js";

const VS2 = `#version 300 es
in vec2 a; uniform mat3 uM; uniform vec2 uRes;
void main(){ vec3 p=uM*vec3(a,1.0); vec2 c=vec2(p.x/uRes.x*2.0-1.0, 1.0-p.y/uRes.y*2.0); gl_Position=vec4(c,0,1); }`;
const FS2 = `#version 300 es
precision highp float; uniform vec4 uColor; out vec4 o; void main(){ o=uColor; }`;
const VSPRES = `#version 300 es
in vec2 a; uniform vec4 uRect; uniform vec2 uView; out vec2 vUv;
void main(){
  float u=a.x*0.5+0.5; float v=a.y*0.5+0.5;
  vUv=vec2(u, v);
  vec2 p=uRect.xy+vec2(u, 1.0-v)*uRect.zw;
  vec2 c=vec2(p.x/uView.x*2.0-1.0, 1.0-p.y/uView.y*2.0);
  gl_Position=vec4(c,0.0,1.0);
}`;
const FSPRES = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; out vec4 o;
void main(){ o=texture(uTex,vUv); }`;

const VSM = `#version 300 es
in vec3 aP; in vec3 aN; uniform mat4 uMVP; uniform mat4 uM; uniform mat4 uLight;
out vec3 vN; out vec3 vW; out vec4 vL;
void main(){ vec4 w=uM*vec4(aP,1.0); vW=w.xyz; vN=mat3(uM)*aN; vL=uLight*w; gl_Position=uMVP*vec4(aP,1.0); }`;
const FSM = `#version 300 es
precision highp float;
in vec3 vN; in vec3 vW; in vec4 vL;
uniform vec4 uColor; uniform float uMetal; uniform float uRough; uniform vec3 uEmit; uniform float uOpacity;
uniform vec3 uCam; uniform vec3 uLPos; uniform vec3 uLDir; uniform vec3 uLCol; uniform float uLInt; uniform int uLKind;
uniform vec3 uLPos2; uniform vec3 uLCol2; uniform float uLInt2; uniform int uHas2;
uniform sampler2D uShadow; uniform int uShadows; uniform vec2 uShSize;
uniform int uReceive;
out vec4 o;
float shadow(){
  if(uShadows==0 || uReceive==0) return 1.0;
  vec3 p=vL.xyz/vL.w*0.5+0.5;
  if(p.x<0.0||p.x>1.0||p.y<0.0||p.y>1.0||p.z>1.0) return 1.0;
  float s=0.0; vec2 t=1.0/uShSize;
  for(int x=-1;x<=1;x++) for(int y=-1;y<=1;y++){
    float d=texture(uShadow, p.xy+vec2(x,y)*t).r;
    s += (p.z-0.0025>d)?0.35:1.0;
  }
  return s/9.0;
}
vec3 env(vec3 r){
  float h=r.y*0.5+0.5;
  vec3 sky=mix(vec3(0.08,0.07,0.06), vec3(0.55,0.42,0.28), h);
  sky += vec3(1.0,0.7,0.35)*pow(max(dot(r, normalize(vec3(0.3,0.8,0.4))),0.0), 24.0)*0.8;
  return sky;
}
void main(){
  vec3 N=normalize(vN); vec3 V=normalize(uCam-vW); if(dot(N,V)<0.0) N=-N;
  vec3 L = uLKind==0 ? normalize(-uLDir) : normalize(uLPos-vW);
  vec3 H=normalize(L+V);
  float ndl=max(dot(N,L),0.0);
  float sh=shadow();
  vec3 albedo=uColor.rgb;
  vec3 F0=mix(vec3(0.04), albedo, uMetal);
  float a=max(0.04,uRough*uRough);
  float spec=pow(max(dot(N,H),0.0), mix(8.0, 256.0, 1.0-uRough));
  vec3 diff=albedo*(1.0-uMetal)*ndl*uLCol*uLInt*sh;
  vec3 sp=F0*spec*uLCol*uLInt*sh*(0.3+0.7*(1.0-uRough));
  if(uHas2==1){
    vec3 L2=normalize(uLPos2-vW); float ndl2=max(dot(N,L2),0.0);
    diff += albedo*(1.0-uMetal)*ndl2*uLCol2*uLInt2;
    sp += F0*pow(max(dot(N,normalize(L2+V)),0.0), mix(8.0,128.0,1.0-uRough))*uLCol2*uLInt2*0.5;
  }
  vec3 R=reflect(-V,N);
  vec3 ibl=env(R)*mix(vec3(0.15), F0, 0.35+0.65*uMetal)*(1.0-uRough*0.7);
  vec3 col=diff+sp+ibl+uEmit + albedo*0.06;
  o=vec4(col, uColor.a*uOpacity);
}`;

const VSD = `#version 300 es
in vec3 aP; uniform mat4 uMVP; void main(){ gl_Position=uMVP*vec4(aP,1.0); }`;
const FSD = `#version 300 es
precision highp float; out vec4 o; void main(){ o=vec4(gl_FragCoord.z,0,0,1); }`;

const VSQ = `#version 300 es
in vec2 a; out vec2 vUv; void main(){ vUv=a*0.5+0.5; gl_Position=vec4(a,0,1); }`;
const FSB = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir; uniform float uRad; out vec4 o;
void main(){
  vec4 c=vec4(0); float w=0.0;
  for(int i=-12;i<=12;i++){ float x=float(i); float g=exp(-x*x/(2.0*max(0.5,uRad*uRad)*0.15+0.001)); c+=texture(uTex, vUv+uDir*x*uRad*0.35)*g; w+=g; }
  o=c/w;
}`;
const FSC = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uA; uniform sampler2D uB; uniform int uMode; uniform float uOp; out vec4 o;
vec3 blend(vec3 a, vec3 b, int m){
  if(m==1) return min(a+b, vec3(1));
  if(m==2) return 1.0-(1.0-a)*(1.0-b);
  if(m==3) return a*b;
  if(m==4) return mix(2.0*a*b, 1.0-2.0*(1.0-a)*(1.0-b), step(0.5,a));
  return b;
}
void main(){
  vec4 A=texture(uA,vUv); vec4 B=texture(uB,vUv); B.a*=uOp;
  vec3 rgb=mix(A.rgb, blend(A.rgb,B.rgb,uMode), B.a);
  float a=A.a+B.a*(1.0-A.a);
  o=vec4(rgb,a);
}`;
const FSH = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform float uHue; uniform float uSat; uniform float uLit; out vec4 o;
vec3 rgb2hsv(vec3 c){ vec4 K=vec4(0.,-1./3.,2./3.,-1.); vec4 p=mix(vec4(c.bg,K.wz),vec4(c.gb,K.xy),step(c.b,c.g)); vec4 q=mix(vec4(p.xyw,c.r),vec4(c.r,p.yzx),step(p.x,c.r)); float d=q.x-min(q.w,q.y); return vec3(abs(q.z+(q.w-q.y)/(6.*d+1e-5)), d/(q.x+1e-5), q.x); }
vec3 hsv2rgb(vec3 c){ vec3 p=abs(fract(c.xxx+vec3(0,2,1)/3.)*6.-3.); return c.z*mix(vec3(1), clamp(p-1.,0.,1.), c.y); }
void main(){ vec4 c=texture(uTex,vUv); vec3 h=rgb2hsv(c.rgb); h.x=fract(h.x+uHue/360.0); h.y=clamp(h.y*(1.0+uSat/100.0),0.0,1.0); h.z=clamp(h.z+uLit/100.0,0.0,1.0); o=vec4(hsv2rgb(h), c.a); }`;
const FSG = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform sampler2D uBlur; uniform vec3 uCol; uniform float uInt; uniform float uThr; out vec4 o;
void main(){ vec4 c=texture(uTex,vUv); vec4 b=texture(uBlur,vUv); float l=dot(c.rgb, vec3(0.3,0.6,0.1)); float m=smoothstep(uThr, uThr+0.2, l); o=vec4(c.rgb + b.rgb*uCol*uInt*m + b.rgb*uInt*0.15, max(c.a, b.a*0.6)); }`;
const FSDROP = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform sampler2D uBlur; uniform vec2 uOff; uniform vec3 uCol; uniform float uOp; out vec4 o;
void main(){ vec4 c=texture(uTex,vUv); float s=texture(uBlur, vUv-uOff).a; vec3 rgb=mix(uCol, c.rgb, c.a); float a=max(c.a, s*uOp); o=vec4(rgb, a); }`;
const FSMASK = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform sampler2D uMask; uniform int uInv; out vec4 o;
void main(){ vec4 c=texture(uTex,vUv); float m=texture(uMask,vUv).a; if(uInv==1) m=1.0-m; o=vec4(c.rgb, c.a*m); }`;
const FSTRACK = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform sampler2D uMatte; uniform int uMode; uniform int uInv; out vec4 o;
void main(){ vec4 c=texture(uTex,vUv); vec4 m=texture(uMatte,vUv); float a = uMode==1 ? dot(m.rgb, vec3(0.3,0.6,0.1))*m.a : m.a; if(uInv==1) a=1.0-a; o=vec4(c.rgb, c.a*a); }`;
const FSDOF = `#version 300 es
precision highp float; in vec2 vUv; uniform sampler2D uTex; uniform sampler2D uDepth; uniform float uFocus; uniform float uAper; uniform vec2 uRes; out vec4 o;
void main(){
  float d=texture(uDepth,vUv).r; float coc=clamp(abs(d-uFocus)*uAper*0.015, 0.0, 8.0);
  if(coc<0.4){ o=texture(uTex,vUv); return; }
  vec4 c=vec4(0); float w=0.0;
  for(int i=-4;i<=4;i++) for(int j=-4;j<=4;j++){ vec2 o2=vec2(i,j)*coc/uRes; float g=1.0; c+=texture(uTex,vUv+o2)*g; w+=g; }
  o=c/w;
}`;
const FSP = `#version 300 es
precision highp float; in vec2 vUv; uniform vec4 uColor; out vec4 o;
void main(){ float d=length(vUv-0.5); if(d>0.5) discard; float a=smoothstep(0.5,0.15,d); o=vec4(uColor.rgb, uColor.a*a); }`;
const VSP = `#version 300 es
in vec2 a; in vec3 iP; in vec4 iC; in float iS; uniform mat4 uVP; uniform vec2 uRes;
out vec2 vUv; out vec4 vC;
void main(){
  vec4 c=uVP*vec4(iP,1.0); vec2 ndc=c.xy/c.w; vec2 off=a*iS/uRes*2.0; gl_Position=vec4(ndc+off, c.z/c.w, 1.0); vUv=a*0.5+0.5; vC=iC;
}`;
const FSP2 = `#version 300 es
precision highp float; in vec2 vUv; in vec4 vC; out vec4 o;
void main(){ float d=length(vUv-0.5); if(d>0.5) discard; o=vec4(vC.rgb, vC.a*smoothstep(0.5,0.12,d)); }`;

function compile(gl, vs, fs) {
  const c = (t, s) => { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) console.warn(gl.getShaderInfoLog(sh), s.slice(0, 80)); return sh; };
  const p = gl.createProgram(); gl.attachShader(p, c(gl.VERTEX_SHADER, vs)); gl.attachShader(p, c(gl.FRAGMENT_SHADER, fs)); gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) console.warn(gl.getProgramInfoLog(p));
  return p;
}

function makeFBO(gl, w, h, depth = false) {
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  let depthTex = null, rb = null;
  if (depth) {
    depthTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, depthTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, depthTex, 0);
  } else {
    rb = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  }
  const ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  if (!ok) console.warn("FBO incomplete", w, h, depth);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return { fb, tex, depthTex, rb, w, h };
}

export function createRenderer(canvas) {
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("需要 WebGL 2");
  gl.getExtension("EXT_color_buffer_float");
  const prog = {
    flat: compile(gl, VS2, FS2),
    mesh: compile(gl, VSM, FSM),
    depth: compile(gl, VSD, FSD),
    blur: compile(gl, VSQ, FSB),
    comp: compile(gl, VSQ, FSC),
    hsl: compile(gl, VSQ, FSH),
    glow: compile(gl, VSQ, FSG),
    drop: compile(gl, VSQ, FSDROP),
    mask: compile(gl, VSQ, FSMASK),
    track: compile(gl, VSQ, FSTRACK),
    dof: compile(gl, VSQ, FSDOF),
    part: compile(gl, VSP, FSP2),
    present: compile(gl, VSPRES, FSPRES),
  };
  const quad = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quad);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  let targets = {};
  let size = [0, 0];

  function ensure(w, h) {
    if (size[0] === w && size[1] === h) return;
    size = [w, h];
    targets = {
      comp: makeFBO(gl, w, h, true),
      a: makeFBO(gl, w, h, true),
      b: makeFBO(gl, w, h, false),
      c: makeFBO(gl, w, h, false),
      mask: makeFBO(gl, w, h, false),
      matte: makeFBO(gl, w, h, false),
      shadow: makeFBO(gl, 1024, 1024, true),
      accum: makeFBO(gl, w, h, false),
      scene3d: makeFBO(gl, w, h, true),
      fx: makeFBO(gl, w, h, false),
    };
  }

  function drawQuad(program) {
    gl.bindVertexArray(null);
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    const loc = gl.getAttribLocation(program, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.bindTexture(gl.TEXTURE_2D, null);
  }

  function blit(src, dst, program, setup) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, dst ? dst.fb : null);
    gl.viewport(0, 0, dst ? dst.w : size[0], dst ? dst.h : size[1]);
    gl.disable(gl.DEPTH_TEST);
    gl.useProgram(program);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(gl.getUniformLocation(program, "uTex"), 0);
    setup?.(program);
    drawQuad(program);
  }

  function clearFBO(t, color = [0, 0, 0, 0]) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.viewport(0, 0, t.w, t.h);
    gl.clearColor(...color);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
  }

  function drawMesh2D(positions, indices, color, world, res) {
    if (!indices.length) return;
    gl.bindVertexArray(null);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, positions, gl.STREAM_DRAW);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STREAM_DRAW);
    const p = prog.flat;
    gl.useProgram(p);
    const loc = gl.getAttribLocation(p, "a");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const m = worldToMat3(world);
    gl.uniformMatrix3fv(gl.getUniformLocation(p, "uM"), false, m);
    gl.uniform2f(gl.getUniformLocation(p, "uRes"), res[0], res[1]);
    gl.uniform4fv(gl.getUniformLocation(p, "uColor"), color);
    gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_INT, 0);
    gl.deleteBuffer(buf); gl.deleteBuffer(ib);
  }

  function worldToMat3(m) {
    return new Float32Array([m[0], m[1], 0, m[4], m[5], 0, m[12], m[13], 1]);
  }

  function uploadMesh(mesh) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const pb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, pb);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.positions, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 0, 0);
    const nb = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, nb);
    gl.bufferData(gl.ARRAY_BUFFER, mesh.normals, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 0, 0);
    const ib = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STREAM_DRAW);
    return { vao, pb, nb, ib, count: mesh.indices.length };
  }

  function cameraMats(ev, w, h) {
    const cam = ev.camera;
    const eye = cam.position, target = cam.target;
    const view = mat4LookAt(eye, target, [0, -1, 0]);
    const proj = mat4Perspective(cam.fov * Math.PI / 180, w / h, 2, 8000);
    return { view, proj, vp: mat4Mul(proj, view), eye };
  }

  function renderShadow(ev, light) {
    const t = targets.shadow;
    gl.bindFramebuffer(gl.FRAMEBUFFER, t.fb);
    gl.viewport(0, 0, t.w, t.h);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    const pos = light.position;
    const view = mat4LookAt(pos, ev.camera.target, [0, -1, 0]);
    const proj = light.kind === "directional" ? mat4Ortho(-900, 900, -900, 900, 1, 4000) : mat4Perspective(1.1, 1, 2, 4000);
    const vp = mat4Mul(proj, view);
    gl.useProgram(prog.depth);
    for (const L of ev.layers) {
      if (!L.visible || L.type !== "mesh" || !L.layer.castShadow) continue;
      const gpu = uploadMesh(L.mesh.worldMesh);
      gl.bindVertexArray(gpu.vao);
      const loc = gl.getAttribLocation(prog.depth, "aP");
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.pb);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.ib);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog.depth, "uMVP"), false, vp);
      gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_INT, 0);
      gl.deleteVertexArray(gpu.vao);
    }
    gl.bindVertexArray(null);
    return vp;
  }

  function renderScene3D(ev, target, w, h) {
    const { vp, eye } = cameraMats(ev, w, h);
    const light = ev.lights.find((l) => l.shadows) || ev.lights[0] || { kind: "point", position: [400, 200, 800], direction: [-0.3, -0.6, -0.7], color: [1, 0.95, 0.85], intensity: 1.2, shadows: true };
    const light2 = ev.lights[1];
    const lightVP = light.shadows ? renderShadow(ev, light) : mat4();
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fb);
    gl.viewport(0, 0, w, h);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog.mesh);
    gl.uniform3fv(gl.getUniformLocation(prog.mesh, "uCam"), eye);
    gl.uniform3fv(gl.getUniformLocation(prog.mesh, "uLPos"), light.position);
    gl.uniform3fv(gl.getUniformLocation(prog.mesh, "uLDir"), light.direction || [0, -1, 0]);
    gl.uniform3fv(gl.getUniformLocation(prog.mesh, "uLCol"), light.color);
    gl.uniform1f(gl.getUniformLocation(prog.mesh, "uLInt"), light.intensity);
    gl.uniform1i(gl.getUniformLocation(prog.mesh, "uLKind"), light.kind === "directional" ? 0 : 1);
    gl.uniform1i(gl.getUniformLocation(prog.mesh, "uHas2"), light2 ? 1 : 0);
    if (light2) {
      gl.uniform3fv(gl.getUniformLocation(prog.mesh, "uLPos2"), light2.position);
      gl.uniform3fv(gl.getUniformLocation(prog.mesh, "uLCol2"), light2.color);
      gl.uniform1f(gl.getUniformLocation(prog.mesh, "uLInt2"), light2.intensity);
    }
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, targets.shadow.depthTex);
    gl.uniform1i(gl.getUniformLocation(prog.mesh, "uShadow"), 1);
    gl.uniform1i(gl.getUniformLocation(prog.mesh, "uShadows"), light.shadows ? 1 : 0);
    gl.uniform2f(gl.getUniformLocation(prog.mesh, "uShSize"), 1024, 1024);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog.mesh, "uLight"), false, lightVP);
    const ident = mat4();
    for (const L of ev.layers) {
      if (!L.visible || L.type !== "mesh") continue;
      const gpu = uploadMesh(L.mesh.worldMesh);
      gl.bindVertexArray(gpu.vao);
      const locP = gl.getAttribLocation(prog.mesh, "aP");
      const locN = gl.getAttribLocation(prog.mesh, "aN");
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.pb);
      gl.enableVertexAttribArray(locP); gl.vertexAttribPointer(locP, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ARRAY_BUFFER, gpu.nb);
      gl.enableVertexAttribArray(locN); gl.vertexAttribPointer(locN, 3, gl.FLOAT, false, 0, 0);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gpu.ib);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog.mesh, "uMVP"), false, vp);
      gl.uniformMatrix4fv(gl.getUniformLocation(prog.mesh, "uM"), false, ident);
      const m = L.mesh.material;
      gl.uniform4fv(gl.getUniformLocation(prog.mesh, "uColor"), m.color);
      gl.uniform1f(gl.getUniformLocation(prog.mesh, "uMetal"), m.metalness);
      gl.uniform1f(gl.getUniformLocation(prog.mesh, "uRough"), m.roughness);
      gl.uniform3fv(gl.getUniformLocation(prog.mesh, "uEmit"), m.emission);
      gl.uniform1f(gl.getUniformLocation(prog.mesh, "uOpacity"), m.opacity * L.opacity);
      gl.uniform1i(gl.getUniformLocation(prog.mesh, "uReceive"), L.layer.receiveShadow ? 1 : 0);
      gl.drawElements(gl.TRIANGLES, gpu.count, gl.UNSIGNED_INT, 0);
      gl.deleteVertexArray(gpu.vao);
    }
    gl.bindVertexArray(null);
    renderParticles(ev, vp, w, h);
  }

  function renderParticles(ev, vp, w, h) {
    const parts = [];
    for (const L of ev.layers) {
      if (!L.particles) continue;
      for (const p of L.particles.particles) parts.push(p);
      if (L.layer.particles.trail?.enabled) {
        for (const p of L.particles.particles) {
          for (let i = 1; i < p.trail.length; i++) {
            const fade = i / p.trail.length;
            parts.push({ p: p.trail[i], size: (L.layer.particles._trailW || 2) * fade, color: [p.color[0], p.color[1], p.color[2], p.color[3] * fade * (L.layer.particles.trail.fade?.v ?? 0.7)] });
          }
        }
      }
    }
    if (!parts.length) return;
    const n = parts.length;
    const ip = new Float32Array(n * 3), ic = new Float32Array(n * 4), is = new Float32Array(n);
    parts.forEach((p, i) => { ip.set(p.p, i * 3); ic.set(p.color, i * 4); is[i] = p.size; });
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.useProgram(prog.part);
    const locA = gl.getAttribLocation(prog.part, "a");
    const locP = gl.getAttribLocation(prog.part, "iP");
    const locC = gl.getAttribLocation(prog.part, "iC");
    const locS = gl.getAttribLocation(prog.part, "iS");
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.enableVertexAttribArray(locA); gl.vertexAttribPointer(locA, 2, gl.FLOAT, false, 0, 0);
    const b1 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b1); gl.bufferData(gl.ARRAY_BUFFER, ip, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(locP); gl.vertexAttribPointer(locP, 3, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(locP, 1);
    const b2 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b2); gl.bufferData(gl.ARRAY_BUFFER, ic, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(locC); gl.vertexAttribPointer(locC, 4, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(locC, 1);
    const b3 = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b3); gl.bufferData(gl.ARRAY_BUFFER, is, gl.STREAM_DRAW);
    gl.enableVertexAttribArray(locS); gl.vertexAttribPointer(locS, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(locS, 1);
    gl.uniformMatrix4fv(gl.getUniformLocation(prog.part, "uVP"), false, vp);
    gl.uniform2f(gl.getUniformLocation(prog.part, "uRes"), w, h);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE);
    gl.disable(gl.DEPTH_TEST);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
    gl.enable(gl.DEPTH_TEST);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.vertexAttribDivisor(locP, 0); gl.vertexAttribDivisor(locC, 0); gl.vertexAttribDivisor(locS, 0);
    gl.deleteVertexArray(vao);
    gl.bindVertexArray(null);
  }

  function renderLayer2D(L, target, res) {
    clearFBO(target);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.disable(gl.DEPTH_TEST);
    if (L.type === "shape" && L.draw) {
      const groups = classifyContours(L.draw.paths);
      const tri = triangulateGroups(groups);
      const fill = L.draw.fill.slice(); fill[3] *= L.opacity;
      drawMesh2D(tri.positions, tri.indices, fill, L.world, res);
      if (L.draw.strokeWidth > 0.1) {
        const st = strokeMesh(L.draw.paths, L.draw.strokeWidth);
        const sc = L.draw.stroke.slice(); sc[3] *= L.opacity;
        drawMesh2D(st.positions, st.indices, sc, L.world, res);
      }
    }
    if (L.type === "text" && L.draw) {
      if (L.layer.text?.trim) {
        const fill = L.draw.fill.slice(); fill[3] *= L.opacity;
        const closed = (L.draw.paths || []).filter((p) => p.closed && p.verts.length >= 3);
        if (closed.length) {
          const groups = classifyContours(closed);
          const tri = triangulateGroups(groups);
          drawMesh2D(tri.positions, tri.indices, fill, L.world, res);
        }
        const st = strokeMesh(L.draw.paths, Math.max(6, (L.draw.size || 80) * 0.045));
        drawMesh2D(st.positions, st.indices, fill, L.world, res);
      } else for (const g of L.draw.glyphs) {
        let paths = g.paths;
        const w = g.weight || 0;
        if (w > 0) {
          const sc = [1 + (g.ascale[0] / 100 - 1) * w, 1 + (g.ascale[1] / 100 - 1) * w];
          paths = paths.map((p) => ({
            closed: p.closed,
            verts: p.verts.map((v) => {
              const rot = (g.arot * w) * Math.PI / 180, c = Math.cos(rot), s = Math.sin(rot);
              const xf = (x, y) => {
                let dx = (x - g.cx) * sc[0], dy = (y - g.cy) * sc[1];
                return [g.cx + dx * c - dy * s + g.apos[0] * w, g.cy + dx * s + dy * c + g.apos[1] * w];
              };
              const p0 = xf(v.x, v.y), i = xf(v.ix, v.iy), o = xf(v.ox, v.oy);
              return { x: p0[0], y: p0[1], ix: i[0], iy: i[1], ox: o[0], oy: o[1] };
            }),
          }));
        }
        const groups = classifyContours(paths);
        const tri = triangulateGroups(groups);
        const fill = L.draw.fill.slice();
        fill[3] *= L.opacity * (w > 0 ? (g.aop / 100) * w + (1 - w) : 1);
        if (w > 0 && g.aop < 1) fill[3] *= g.aop / 100;
        drawMesh2D(tri.positions, tri.indices, fill, L.world, res);
      }
    }
  }

  function applyEffects(src, effects, res) {
    let cur = src;
    for (const fx of effects || []) {
      if (fx.enabled === false) continue;
      if (fx.kind === "blur" || fx.kind === "glow" || fx.kind === "shadow") {
        const rad = fx.radius || 8;
        blit(cur, targets.b, prog.blur, (p) => { gl.uniform2f(gl.getUniformLocation(p, "uDir"), 1 / res[0], 0); gl.uniform1f(gl.getUniformLocation(p, "uRad"), rad); });
        blit(targets.b, targets.c, prog.blur, (p) => { gl.uniform2f(gl.getUniformLocation(p, "uDir"), 0, 1 / res[1]); gl.uniform1f(gl.getUniformLocation(p, "uRad"), rad); });
        if (fx.kind === "blur") { copyTex(targets.c, targets.fx); cur = targets.fx; }
        if (fx.kind === "glow") {
          blit(cur, targets.fx, prog.glow, (p) => {
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, targets.c.tex);
            gl.uniform1i(gl.getUniformLocation(p, "uBlur"), 1);
            gl.uniform3fv(gl.getUniformLocation(p, "uCol"), fx.color || [1, 0.7, 0.3]);
            gl.uniform1f(gl.getUniformLocation(p, "uInt"), fx.intensity ?? 1);
            gl.uniform1f(gl.getUniformLocation(p, "uThr"), fx.threshold ?? 0.5);
          });
          cur = targets.fx;
        }
        if (fx.kind === "shadow") {
          const off = fx.offset || [8, 10];
          blit(cur, targets.fx, prog.drop, (p) => {
            gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, targets.c.tex);
            gl.uniform1i(gl.getUniformLocation(p, "uBlur"), 1);
            gl.uniform2f(gl.getUniformLocation(p, "uOff"), off[0] / res[0], off[1] / res[1]);
            gl.uniform3fv(gl.getUniformLocation(p, "uCol"), fx.color || [0, 0, 0]);
            gl.uniform1f(gl.getUniformLocation(p, "uOp"), (fx.opacity ?? 60) / 100);
          });
          cur = targets.fx;
        }
      }
      if (fx.kind === "hsl") {
        blit(cur, targets.fx, prog.hsl, (p) => {
          gl.uniform1f(gl.getUniformLocation(p, "uHue"), fx.hue || 0);
          gl.uniform1f(gl.getUniformLocation(p, "uSat"), fx.sat || 0);
          gl.uniform1f(gl.getUniformLocation(p, "uLit"), fx.light || 0);
        });
        cur = targets.fx;
      }
    }
    return cur;
  }

  function copyTex(src, dst) {
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, null);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, null);
    blit(src, dst, prog.comp, (p) => {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(gl.getUniformLocation(p, "uA"), 0);
      gl.uniform1i(gl.getUniformLocation(p, "uB"), 0);
      gl.uniform1i(gl.getUniformLocation(p, "uMode"), 0);
      gl.uniform1f(gl.getUniformLocation(p, "uOp"), 1);
    });
  }

  function applyMasks(L, src, res) {
    if (!L.masks?.length) return src;
    clearFBO(targets.mask);
    for (const m of L.masks) {
      const groups = classifyContours([m.path]);
      const tri = triangulateGroups(groups);
      gl.bindFramebuffer(gl.FRAMEBUFFER, targets.mask.fb);
      const col = [1, 1, 1, (m.opacity ?? 1)];
      drawMesh2D(tri.positions, tri.indices, col, L.world, res);
    }
    if (L.masks[0].feather > 0.5) {
      blit(targets.mask, targets.b, prog.blur, (p) => { gl.uniform2f(gl.getUniformLocation(p, "uDir"), 1 / res[0], 0); gl.uniform1f(gl.getUniformLocation(p, "uRad"), L.masks[0].feather); });
      blit(targets.b, targets.mask, prog.blur, (p) => { gl.uniform2f(gl.getUniformLocation(p, "uDir"), 0, 1 / res[1]); gl.uniform1f(gl.getUniformLocation(p, "uRad"), L.masks[0].feather); });
    }
    blit(src, targets.a, prog.mask, (p) => {
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, targets.mask.tex);
      gl.uniform1i(gl.getUniformLocation(p, "uMask"), 1);
      gl.uniform1i(gl.getUniformLocation(p, "uInv"), L.masks[0].invert ? 1 : 0);
    });
    return targets.a;
  }

  const blendIndex = { normal: 0, add: 1, screen: 2, multiply: 3, overlay: 4 };

  function composite(dst, src, mode, opacity) {
    copyTex(dst, targets.b);
    blit(targets.b, dst, prog.comp, (p) => {
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, targets.b.tex);
      gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(gl.getUniformLocation(p, "uA"), 0);
      gl.uniform1i(gl.getUniformLocation(p, "uB"), 1);
      gl.uniform1i(gl.getUniformLocation(p, "uMode"), blendIndex[mode] || 0);
      gl.uniform1f(gl.getUniformLocation(p, "uOp"), opacity);
    });
  }

  function present(src, view) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.bindVertexArray(null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.clearColor(0.043, 0.035, 0.031, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    const dpr = canvas.width / Math.max(1, canvas.clientWidth || canvas.width);
    const rect = [view.ox * dpr, view.oy * dpr, view.scale * src.w, view.scale * src.h];
    gl.useProgram(prog.present);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, src.tex);
    gl.uniform1i(gl.getUniformLocation(prog.present, "uTex"), 0);
    gl.uniform4fv(gl.getUniformLocation(prog.present, "uRect"), rect);
    gl.uniform2f(gl.getUniformLocation(prog.present, "uView"), canvas.width, canvas.height);
    drawQuad(prog.present);
  }

  function renderEval(ev, w, h, destCanvas, view, skipPresent) {
    ensure(w, h);
    const bg = ev.comp.bg || [0.06, 0.05, 0.04, 1];
    clearFBO(targets.comp, bg);
    const has3D = ev.layers.some((L) => L.visible && (L.type === "mesh" || L.type === "particles" || L.threeD));
    if (has3D) {
      clearFBO(targets.scene3d, [0, 0, 0, 0]);
      renderScene3D(ev, targets.scene3d, w, h);
    }
    let composited3D = false;
    const layers = ev.layers;
    for (let i = layers.length - 1; i >= 0; i--) {
      const L = layers[i];
      if (!L.visible) continue;
      if (L.type === "camera" || L.type === "light" || L.type === "null" || L.type === "audio") continue;
      if (L.type === "mesh" || L.type === "particles") {
        if (has3D && !composited3D) { composite(targets.comp, targets.scene3d, "normal", 1); composited3D = true; }
        continue;
      }
      if (L.type === "adjustment") {
        copyTex(targets.comp, targets.a);
        let cur = applyEffects(targets.a, L.effects, [w, h]);
        cur = applyMasks(L, cur, [w, h]);
        clearFBO(targets.comp, [0, 0, 0, 0]);
        composite(targets.comp, cur, "normal", L.opacity);
        continue;
      }
      if (L.type === "precomp" && L.precomp) {
        renderEval(L.precomp, L.precomp.comp.width, L.precomp.comp.height, null);
        copyTex(targets.comp, targets.matte);
        ensure(w, h);
        // nested render reused same targets; re-render current after nested is imperfect.
      }
      renderLayer2D(L, targets.a, [w, h]);
      let cur = targets.a;
      if (L.trackMatte?.type && L.trackMatte.type !== "none" && i > 0) {
        const above = layers[i - 1];
        renderLayer2D(above, targets.matte, [w, h]);
        blit(cur, targets.b, prog.track, (p) => {
          gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, targets.matte.tex);
          gl.uniform1i(gl.getUniformLocation(p, "uMatte"), 1);
          gl.uniform1i(gl.getUniformLocation(p, "uMode"), L.trackMatte.type === "luma" ? 1 : 0);
          gl.uniform1i(gl.getUniformLocation(p, "uInv"), L.trackMatte.invert ? 1 : 0);
        });
        cur = targets.b;
      }
      cur = applyMasks(L, cur, [w, h]);
      cur = applyEffects(cur, L.effects, [w, h]);
      composite(targets.comp, cur, L.blendMode, 1);
    }
    let out = targets.comp;
    if ((ev.camera.aperture || 0) > 0.05) {
      blit(out, targets.a, prog.dof, (p) => {
        gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, targets.comp.depthTex);
        gl.uniform1i(gl.getUniformLocation(p, "uDepth"), 1);
        gl.uniform1f(gl.getUniformLocation(p, "uFocus"), 0.5);
        gl.uniform1f(gl.getUniformLocation(p, "uAper"), ev.camera.aperture);
        gl.uniform2f(gl.getUniformLocation(p, "uRes"), w, h);
      });
      out = targets.a;
    }
    if (!skipPresent) present(out, view || { scale: 1, ox: 0, oy: 0 });
    return out;
  }

  function renderMotionBlur(evalAt, ev0, view) {
    const w = ev0.comp.width, h = ev0.comp.height;
    const mb = ev0.comp.motionBlur;
    const any = mb?.enabled && ev0.layers.some((L) => L.motionBlur);
    if (!any) { renderEval(ev0, w, h, canvas, view, false); return; }
    const samples = 5;
    const fps = ev0.comp.fps || 30;
    const shutter = (mb.shutterAngle || 180) / 360 / fps;
    const phase = (mb.shutterPhase || -90) / 360 / fps;
    ensure(w, h);
    clearFBO(targets.accum, [0, 0, 0, 0]);
    for (let i = 0; i < samples; i++) {
      const t = Math.max(0, ev0.time + phase + shutter * ((i + 0.5) / samples - 0.5));
      const ev = evalAt(t);
      renderEval(ev, w, h, canvas, view, true);
      copyTex(targets.comp, targets.b);
      composite(targets.accum, targets.b, "add", 1 / samples);
    }
    present(targets.accum, view);
  }

  return {
    gl,
    render(ev, evalAt, view) {
      renderMotionBlur(evalAt, ev, view || { scale: canvas.width / ev.comp.width, ox: 0, oy: 0 });
    },
    resize(w, h) { canvas.width = w; canvas.height = h; },
  };
}

export function drawOverlay(ctx, ev, view, selection, project) {
  const { scale, ox, oy } = view;
  ctx.save();
  ctx.translate(ox, oy);
  ctx.scale(scale, scale);
  const W = ev.comp.width, H = ev.comp.height;
  ctx.strokeStyle = "rgba(224,122,61,0.35)";
  ctx.lineWidth = 1 / scale;
  ctx.strokeRect(0, 0, W, H);

  ctx.strokeStyle = "rgba(255,255,255,0.06)";
  for (let x = 0; x <= W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
  for (let y = 0; y <= H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

  for (const f of ev.fields || []) {
    const p = f._pos;
    ctx.beginPath();
    ctx.arc(p[0], p[1], f._radius, 0, Math.PI * 2);
    ctx.strokeStyle = f.kind === "vortex" ? "rgba(120,180,255,0.55)" : f.kind === "noise" ? "rgba(180,140,255,0.5)" : "rgba(255,170,80,0.5)";
    ctx.setLineDash([6 / scale, 4 / scale]);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fillText(f.name, p[0] + 8, p[1] - 8);
  }

  for (const L of ev.layers) {
    if (!L.visible) continue;
    if (L.layer.transform.position.a) {
      const keys = L.layer.transform.position.k;
      if (keys.length > 1) {
        ctx.beginPath();
        ctx.strokeStyle = "rgba(255,210,120,0.7)";
        ctx.lineWidth = 1.2 / scale;
        keys.forEach((k, i) => { const v = k.v; if (i === 0) ctx.moveTo(v[0], v[1]); else ctx.lineTo(v[0], v[1]); });
        ctx.stroke();
        for (const k of keys) {
          ctx.fillStyle = "#ffd278";
          ctx.fillRect(k.v[0] - 3 / scale, k.v[1] - 3 / scale, 6 / scale, 6 / scale);
          if (k.so) { ctx.beginPath(); ctx.moveTo(k.v[0], k.v[1]); ctx.lineTo(k.v[0] + k.so[0], k.v[1] + k.so[1]); ctx.stroke(); }
        }
      }
    }
    if (L.type === "light") {
      const p = L.light.position;
      ctx.fillStyle = "#ffe08a";
      ctx.beginPath(); ctx.arc(p[0], p[1], 8 / scale, 0, 7); ctx.fill();
      ctx.strokeStyle = "#ffe08a"; ctx.strokeRect(p[0] - 10 / scale, p[1] - 10 / scale, 20 / scale, 20 / scale);
    }
    if (L.type === "camera") {
      const p = L.camera.position, t = L.camera.target;
      ctx.strokeStyle = "#8ad4ff";
      ctx.strokeRect(p[0] - 12 / scale, p[1] - 8 / scale, 24 / scale, 16 / scale);
      ctx.beginPath(); ctx.moveTo(p[0], p[1]); ctx.lineTo(t[0], t[1]); ctx.stroke();
    }
    if (L.mesh?.pins) {
      for (const pin of L.mesh.pins) {
        const wp = transformPoint(L.world, pin._evalPos);
        ctx.fillStyle = "#ff6b4a";
        ctx.beginPath(); ctx.arc(wp[0], wp[1], 5 / scale, 0, 7); ctx.fill();
      }
    }
    if (selection.includes(L.id)) {
      const pos = transformPoint(L.world, [0, 0, 0]);
      ctx.strokeStyle = "#e07a3d";
      ctx.lineWidth = 1.5 / scale;
      ctx.strokeRect(pos[0] - 40, pos[1] - 40, 80, 80);
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(pos[0], pos[1], 3 / scale, 0, 7); ctx.fill();
      const anc = L.transform.anchor;
      const ap = transformPoint(L.world, [anc[0] || 0, anc[1] || 0, anc[2] || 0]);
      ctx.strokeStyle = "#7dffb3";
      ctx.beginPath(); ctx.arc(ap[0], ap[1], 6 / scale, 0, 7); ctx.stroke();
      if (L.draw?.paths) {
        ctx.strokeStyle = "rgba(224,122,61,0.9)";
        for (const path of L.draw.paths) {
          const pts = flattenPath(path, 0.8);
          ctx.beginPath();
          pts.forEach((p, i) => { const w = transformPoint(L.world, [p[0], p[1], 0]); if (i === 0) ctx.moveTo(w[0], w[1]); else ctx.lineTo(w[0], w[1]); });
          if (path.closed) ctx.closePath();
          ctx.stroke();
          for (const v of path.verts) {
            const w = transformPoint(L.world, [v.x, v.y, 0]);
            ctx.fillStyle = "#1b140f"; ctx.strokeStyle = "#f0c27a";
            ctx.fillRect(w[0] - 3 / scale, w[1] - 3 / scale, 6 / scale, 6 / scale);
            ctx.strokeRect(w[0] - 3 / scale, w[1] - 3 / scale, 6 / scale, 6 / scale);
          }
        }
      }
    }
  }
  if (!selection.length) {
    ctx.fillStyle = "rgba(255,230,200,0.45)";
    ctx.font = `${12 / scale}px sans-serif`;
    ctx.fillText(ev.layers.length ? "未选择图层" : "空合成 — 使用工具栏创建图层", 16, 24);
  } else if (selection.length > 1) {
    ctx.fillStyle = "rgba(255,230,200,0.7)";
    ctx.fillText(`已选 ${selection.length} 个图层`, 16, 24);
  }
  ctx.restore();
}
