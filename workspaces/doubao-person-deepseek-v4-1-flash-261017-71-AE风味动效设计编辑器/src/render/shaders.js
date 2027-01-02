// WebGL2 着色器集合
// 坐标约定：合成像素 x 向右、y 向下；渲染目标 FBO 采用 GL 标准（纹理 v=0 在底，对应画面 y 最大处）

export const VS_QUAD = `#version 300 es
layout(location=0) in vec2 aPos;
out vec2 vUv;
void main(){ vUv = aPos*0.5+0.5; gl_Position = vec4(aPos, 0.0, 1.0); }`;

export const FS_COPY = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
uniform float uWeight;
uniform int uUnpremult;
void main(){
  vec4 c = texture(uTex, vUv);
  if(uUnpremult==1){ o = vec4(c.a>1e-4 ? c.rgb/max(c.a,1e-4) : vec3(0.0), c.a); }
  else { o = c * uWeight; }
}`;

export const FS_ACCUM = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uPrev;
uniform sampler2D uSrc;
uniform float uWeight;
void main(){
  vec4 p = texture(uPrev, vUv);
  vec4 s = texture(uSrc, vUv);
  o = p + vec4(s.rgb * s.a, s.a) * uWeight;
}`;

export const FS_PRESENT = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
uniform vec4 uBg;
void main(){
  vec4 c = texture(uTex, vUv);
  vec3 rgb = mix(uBg.rgb, c.rgb, clamp(c.a,0.0,1.0));
  // 轻微暗角，提升预览质感（仅预览呈现，不影响图层渲染）
  o = vec4(rgb, 1.0);
}`;

export const FS_BLUR = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
uniform vec2 uStep; // 像素步长 * 方向（UV）
void main(){
  vec4 sum = vec4(0.0); float wsum = 0.0;
  for(int i=-12;i<=12;i++){
    float f = float(i);
    float w = exp(-0.5*(f/4.4)*(f/4.4));
    sum += texture(uTex, vUv + uStep*f) * w;
    wsum += w;
  }
  o = sum / wsum;
}`;

export const FS_MASK_COMBINE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uAcc;
uniform sampler2D uMask;
uniform int uMode; // 0 add, 1 subtract, 2 intersect
uniform float uMaskOpacity;
void main(){
  float a = texture(uAcc, vUv).r;
  float m = clamp(texture(uMask, vUv).r * uMaskOpacity, 0.0, 1.0);
  float r;
  if(uMode==0) r = clamp(a + m, 0.0, 1.0);
  else if(uMode==1) r = a * (1.0 - m);
  else r = a * m;
  o = vec4(r, r, r, 1.0);
}`;

export const FS_APPLY_MASK = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uLayer;
uniform sampler2D uMask;
void main(){
  vec4 c = texture(uLayer, vUv);
  float m = clamp(texture(uMask, vUv).r, 0.0, 1.0);
  o = vec4(c.rgb, c.a * m);
}`;

export const FS_APPLY_MATTE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uLayer;
uniform sampler2D uMatte;
uniform vec4 uLayerRect;
uniform vec4 uMatteRect;
uniform int uMode;   // 0 alpha, 1 luma
uniform int uInvert;
void main(){
  vec4 c = texture(uLayer, vUv);
  vec2 compPx = vec2(uLayerRect.x + vUv.x * uLayerRect.z, uLayerRect.y + (1.0 - vUv.y) * uLayerRect.w);
  vec2 muv = vec2((compPx.x - uMatteRect.x) / uMatteRect.z, 1.0 - (compPx.y - uMatteRect.y) / uMatteRect.w);
  float m = 0.0;
  if(muv.x >= 0.0 && muv.x <= 1.0 && muv.y >= 0.0 && muv.y <= 1.0){
    vec4 mc = texture(uMatte, muv);
    m = uMode == 0 ? mc.a : dot(mc.rgb, vec3(0.2126, 0.7152, 0.0722));
  }
  if(uInvert == 1) m = 1.0 - m;
  o = vec4(c.rgb, c.a * clamp(m, 0.0, 1.0));
}`;

export const FS_BRIGHT = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
uniform float uThreshold;
void main(){
  vec4 c = texture(uTex, vUv);
  float l = dot(c.rgb, vec3(0.2126,0.7152,0.0722));
  float f = clamp((l - uThreshold) / max(1.0 - uThreshold, 1e-3), 0.0, 1.0);
  o = vec4(c.rgb * f, c.a * f);
}`;

export const FS_GLOW_ADD = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uSrc;
uniform sampler2D uGlow;
uniform vec4 uTint;
uniform float uIntensity;
void main(){
  vec4 s = texture(uSrc, vUv);
  vec4 g = texture(uGlow, vUv);
  vec3 rgb = clamp(s.rgb + g.rgb * uTint.rgb * uIntensity, 0.0, 1.0);
  float a = clamp(s.a + g.a * uTint.a * uIntensity, 0.0, 1.0);
  o = vec4(rgb, a);
}`;

export const FS_SHADOW_COMPOSE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uSrc;
uniform sampler2D uShadowBlur;
uniform vec2 uOffsetUv; // 在阴影模糊图上取样的偏移（实现投影位移）
uniform float uShadowOpacity;
uniform vec4 uShadowColor;
void main(){
  vec4 s = texture(uSrc, vUv);
  float sa = texture(uShadowBlur, vUv + uOffsetUv).a * uShadowOpacity;
  vec3 sc = s.rgb; float aa = s.a;
  float outA = aa + sa*(1.0-aa);
  vec3 outRgb = outA > 1e-4 ? (sc*aa + uShadowColor.rgb*sa*(1.0-aa)) / outA : vec3(0.0);
  o = vec4(outRgb, outA);
}`;

export const FS_HSL = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
uniform float uHue, uSat, uLight;
vec3 rgb2hsl(vec3 c){
  float mx = max(max(c.r,c.g),c.b), mn = min(min(c.r,c.g),c.b);
  float l = (mx+mn)*0.5; float h=0.0, s=0.0;
  if(mx>mn+1e-5){
    float d = mx-mn; s = l>0.5 ? d/(2.0-mx-mn) : d/(mx+mn);
    if(mx==c.r) h = (c.g-c.b)/d + (c.g<c.b?6.0:0.0);
    else if(mx==c.g) h = (c.b-c.r)/d + 2.0;
    else h = (c.r-c.g)/d + 4.0;
    h /= 6.0;
  }
  return vec3(h,s,l);
}
float hue2rgb(float p,float q,float t){
  if(t<0.0) t+=1.0; if(t>1.0) t-=1.0;
  if(t<1.0/6.0) return p+(q-p)*6.0*t;
  if(t<0.5) return q;
  if(t<2.0/3.0) return p+(q-p)*(2.0/3.0-t)*6.0;
  return p;
}
vec3 hsl2rgb(vec3 hsl){
  float h=hsl.x,s=hsl.y,l=hsl.z;
  if(s<1e-5) return vec3(l);
  float q = l<0.5 ? l*(1.0+s) : l+s-l*s; float p = 2.0*l-q;
  return vec3(hue2rgb(p,q,h+1.0/3.0), hue2rgb(p,q,h), hue2rgb(p,q,h-1.0/3.0));
}
void main(){
  vec4 c = texture(uTex, vUv);
  vec3 h = rgb2hsl(c.rgb);
  h.x = fract(h.x + uHue/360.0 + 1.0);
  h.y = clamp(h.y * (1.0 + uSat), 0.0, 1.0);
  h.z = clamp(h.z + uLight, 0.0, 1.0);
  o = vec4(hsl2rgb(h), c.a);
}`;

export const FS_COMPOSITE = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uDst;
uniform sampler2D uSrc;
uniform vec4 uRect;        // 图层覆盖的合成区域 x0,y0,w,h（合成像素，y 向下）
uniform vec2 uCompSize;
uniform float uOpacity;
uniform int uBlend;        // 0 normal,1 add,2 screen,3 multiply,4 overlay
vec3 blendFn(int m, vec3 s, vec3 d){
  if(m==1) return min(vec3(1.0), s + d);
  if(m==2) return 1.0 - (1.0-s)*(1.0-d);
  if(m==3) return s * d;
  if(m==4) return mix(2.0*s*d, 1.0-2.0*(1.0-s)*(1.0-d), step(0.5, d));
  return s;
}
void main(){
  vec2 compPx = vec2(vUv.x * uCompSize.x, (1.0 - vUv.y) * uCompSize.y);
  vec2 luv = vec2((compPx.x - uRect.x) / uRect.z, 1.0 - (compPx.y - uRect.y) / uRect.w);
  vec4 src = vec4(0.0);
  if(luv.x >= 0.0 && luv.x <= 1.0 && luv.y >= 0.0 && luv.y <= 1.0) src = texture(uSrc, luv);
  float sa = clamp(src.a * uOpacity, 0.0, 1.0);
  if(sa < 1e-5){ o = texture(uDst, vUv); return; }
  vec4 dst = texture(uDst, vUv);
  float da = clamp(dst.a, 0.0, 1.0);
  vec3 blended = blendFn(uBlend, src.rgb, dst.rgb);
  float outA = sa + da * (1.0 - sa);
  vec3 outRgb = outA > 1e-5 ? ((1.0 - sa) * da * dst.rgb + (1.0 - da) * sa * src.rgb + sa * da * blended) / outA : vec3(0.0);
  o = vec4(outRgb, outA);
}`;

export const FS_MIX_ADJ = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uOrig;
uniform sampler2D uAdj;
uniform sampler2D uMask; // 0..1 覆盖率
uniform int uHasMask;
uniform float uAmount;
void main(){
  vec4 a = texture(uOrig, vUv);
  vec4 b = texture(uAdj, vUv);
  float cov = uHasMask==1 ? texture(uMask, vUv).r : 1.0;
  float m = clamp(cov * uAmount, 0.0, 1.0);
  o = vec4(mix(a.rgb, b.rgb, m), max(a.a, mix(a.a, b.a, m)));
}`;

export const VS_2D = `#version 300 es
layout(location=0) in vec2 aPos;
uniform mat4 uWorld;
uniform vec4 uRect; // 合成像素区域 x0,y0,w,h
out vec2 vLocal;
void main(){
  vec4 cp = uWorld * vec4(aPos, 0.0, 1.0);
  float nx = (cp.x - uRect.x) / uRect.z * 2.0 - 1.0;
  float ny = 1.0 - (cp.y - uRect.y) / uRect.w * 2.0;
  gl_Position = vec4(nx, ny, 0.0, 1.0);
  vLocal = aPos;
}`;

export const FS_2D_SOLID = `#version 300 es
precision highp float;
in vec2 vLocal; out vec4 o;
uniform vec4 uColor;
void main(){ o = uColor; }`;

export const VS_PRECOMP = `#version 300 es
layout(location=0) in vec2 aPos;
layout(location=1) in vec2 aUv;
uniform mat4 uWorld;
uniform vec4 uRect;
out vec2 vUv;
void main(){
  vec4 cp = uWorld * vec4(aPos, 0.0, 1.0);
  float nx = (cp.x - uRect.x) / uRect.z * 2.0 - 1.0;
  float ny = 1.0 - (cp.y - uRect.y) / uRect.w * 2.0;
  gl_Position = vec4(nx, ny, 0.0, 1.0);
  vUv = aUv;
}`;

export const FS_PRECOMP = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uTex;
uniform float uOpacity;
void main(){
  vec4 c = texture(uTex, vUv);
  o = vec4(c.rgb, c.a * uOpacity);
}`;

export const VS_MESH = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in vec3 aNormal;
uniform mat4 uModel;
uniform mat4 uViewProj;
uniform mat4 uShadowMat;
out vec3 vWorldPos;
out vec3 vNormal;
out vec3 vLocalPos;
out vec4 vShadowPos;
void main(){
  vec4 wp = uModel * vec4(aPos, 1.0);
  vWorldPos = wp.xyz;
  vNormal = normalize(transpose(inverse(mat3(uModel))) * aNormal);
  vLocalPos = aPos;
  vShadowPos = uShadowMat * wp;
  gl_Position = uViewProj * wp;
}`;

export const FS_MESH = `#version 300 es
precision highp float;
in vec3 vWorldPos;
in vec3 vNormal;
in vec3 vLocalPos;
in vec4 vShadowPos;
uniform vec4 uBaseColor;
uniform float uMetal;
uniform float uRough;
uniform vec4 uEmission;
uniform float uEmissionStrength;
uniform float uOpacity;
uniform vec3 uCamPos;
uniform int uLightCount;
uniform vec3 uLightPos[8];
uniform vec3 uLightColor[8];
uniform vec3 uLightDir[8];
uniform int uLightType[8];
uniform int uShadowLight;
uniform int uHasShadow;
uniform sampler2D uShadowMap;
out vec4 o;
const float PI = 3.14159265;
float D_GGX(float NoH, float a){
  float a2 = a*a;
  float d = NoH*NoH*(a2-1.0)+1.0;
  return a2 / (PI*d*d + 1e-7);
}
float V_Smith(float NoV, float NoL, float a){
  float k = a*0.5;
  float gv = NoV / (NoV*(1.0-k)+k);
  float gl = NoL / (NoL*(1.0-k)+k);
  return gv*gl / (4.0*NoV*NoL + 1e-4);
}
vec3 envColor(vec3 r, float rough){
  float y = clamp(r.y*0.5+0.5, 0.0, 1.0);
  vec3 sky = mix(vec3(0.012,0.014,0.024), vec3(0.075,0.095,0.15), smoothstep(0.1, 1.0, y));
  // 地面暖色反射与暗部
  sky += vec3(0.26,0.10,0.035) * smoothstep(0.62, 0.05, y) * 0.55;
  float sharp = mix(120.0, 7.0, rough);
  float k1 = pow(max(dot(r, normalize(vec3(-0.45, 0.62, -0.62))), 0.0), sharp);
  sky += vec3(1.0, 0.84, 0.66) * k1 * mix(3.2, 0.55, rough);
  float k2 = pow(max(dot(r, normalize(vec3(0.72, 0.22, -0.6))), 0.0), sharp*0.7);
  sky += vec3(0.42, 0.62, 1.0) * k2 * mix(2.0, 0.4, rough);
  float k3 = pow(max(dot(r, normalize(vec3(0.05, 0.95, 0.25))), 0.0), sharp*1.8);
  sky += vec3(1.0, 0.96, 0.9) * k3 * 1.1;
  return sky;
}
void main(){
  vec3 N = normalize(vNormal);
  if(!gl_FrontFacing) N = -N;
  // 细微表面起伏：拉丝与锤纹（粗糙表面更明显）
  float g1 = sin(vLocalPos.x*0.83 + vLocalPos.y*0.31) * sin(vLocalPos.y*0.61 - vLocalPos.z*0.77);
  float g2 = sin(vLocalPos.x*2.7 - vLocalPos.z*1.9);
  N = normalize(N + vec3(g1*0.35 + g2*0.12, -g1*0.25 + g2*0.16, g1*0.18) * (0.035 + 0.075*uRough));
  vec3 V = normalize(uCamPos - vWorldPos);
  float NoV = max(dot(N, V), 1e-3);
  float metal = clamp(uMetal, 0.0, 1.0);
  float rough = clamp(uRough, 0.04, 1.0);
  vec3 albedo = uBaseColor.rgb;
  vec3 F0 = mix(vec3(0.04), albedo, metal);
  vec3 diffColor = albedo * (1.0 - metal);
  vec3 col = vec3(0.0);
  float shadow = 1.0;
  if(uHasShadow == 1 && uShadowLight >= 0){
    vec4 sp4 = vShadowPos / vShadowPos.w;
    vec3 sp = sp4.xyz * 0.5 + 0.5;
    if(sp.x > 0.002 && sp.x < 0.998 && sp.y > 0.002 && sp.y < 0.998 && sp.z < 1.0){
      float bias = 0.0018;
      float sum = 0.0;
      vec2 texel = vec2(1.0/1024.0);
      for(int x=-2; x<=2; x++){
        for(int y=-2; y<=2; y++){
          float d = texture(uShadowMap, sp.xy + vec2(float(x), float(y))*texel).r;
          sum += (sp.z - bias <= d) ? 1.0 : 0.0;
        }
      }
      shadow = sum / 25.0;
    }
  }
  for(int i=0; i<8; i++){
    if(i >= uLightCount) break;
    vec3 L; float atten = 1.0;
    if(uLightType[i] == 1){ L = -uLightDir[i]; }
    else {
      vec3 d = uLightPos[i] - vWorldPos;
      float dist = length(d);
      L = d / max(dist, 1e-4);
      atten = 1.0 / (1.0 + dist*dist/1.5e6);
    }
    float NoL = max(dot(N, L), 0.0);
    if(NoL <= 0.0) continue;
    vec3 H = normalize(L + V);
    float NoH = max(dot(N, H), 0.0);
    float VoH = max(dot(V, H), 0.0);
    float a = rough * rough;
    vec3 F = F0 + (1.0 - F0) * pow(1.0 - VoH, 5.0);
    float D = D_GGX(NoH, a);
    float G = V_Smith(NoV, NoL, a);
    vec3 spec = F * D * G * NoL;
    vec3 diff = diffColor / PI * NoL;
    float sh = 1.0;
    if(i == uShadowLight) sh = shadow;
    col += (diff + spec) * uLightColor[i] * atten * sh;
  }
  // 环境反射与环境漫反射
  vec3 R = reflect(-V, N);
  vec3 env = envColor(R, rough);
  vec3 Fr = F0 + (max(vec3(1.0 - rough), F0) - F0) * pow(1.0 - NoV, 5.0);
  col += env * Fr * mix(0.95, 0.4, rough);
  col += diffColor * envColor(vec3(0.0, 1.0, 0.0), 1.0) * 1.35;
  // 自发光（热金属）
  col += uEmission.rgb * uEmissionStrength;
  o = vec4(col, uOpacity * uBaseColor.a);
}`;

export const VS_SHADOW = `#version 300 es
layout(location=0) in vec3 aPos;
uniform mat4 uModel;
uniform mat4 uLightViewProj;
void main(){ gl_Position = uLightViewProj * uModel * vec4(aPos, 1.0); }`;

export const FS_SHADOW = `#version 300 es
precision highp float;
void main(){}`;

export const VS_PARTICLE = `#version 300 es
layout(location=0) in vec3 aCenter;
layout(location=1) in vec2 aCorner;
layout(location=2) in vec4 aColor;
layout(location=3) in float aSize;
uniform mat4 uView;
uniform mat4 uProj;
out vec2 vCorner;
out vec4 vColor;
void main(){
  vec4 vp = uView * vec4(aCenter, 1.0);
  vp.xy += aCorner * aSize * 0.5;
  gl_Position = uProj * vp;
  vCorner = aCorner;
  vColor = aColor;
}`;

export const FS_PARTICLE = `#version 300 es
precision highp float;
in vec2 vCorner;
in vec4 vColor;
out vec4 o;
void main(){
  float d = length(vCorner);
  if(d > 1.0) discard;
  float a = smoothstep(1.0, 0.18, d);
  float core = pow(max(0.0, 1.0 - d), 2.0);
  vec3 c = vColor.rgb * (1.0 + core * 1.8);
  o = vec4(c * a * vColor.a, a * vColor.a);
}`;

export const VS_TRAIL = `#version 300 es
layout(location=0) in vec3 aPos;
layout(location=1) in float aEdge;
layout(location=2) in vec4 aColor;
uniform mat4 uViewProj;
out float vEdge;
out vec4 vColor;
void main(){
  gl_Position = uViewProj * vec4(aPos, 1.0);
  vEdge = aEdge; vColor = aColor;
}`;

export const FS_TRAIL = `#version 300 es
precision highp float;
in float vEdge;
in vec4 vColor;
out vec4 o;
void main(){
  float a = smoothstep(1.0, 0.15, abs(vEdge));
  o = vec4(vColor.rgb * a * vColor.a, a * vColor.a);
}`;

export const FS_DOF = `#version 300 es
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D uColor;
uniform sampler2D uDepth;
uniform vec2 uTexel;
uniform float uNear, uFar, uFocus, uAperture, uScale;
float linDepth(float d){
  float z = d*2.0 - 1.0;
  return 2.0*uNear*uFar / (uFar + uNear - z*(uFar - uNear));
}
void main(){
  vec4 center = texture(uColor, vUv);
  float d = linDepth(texture(uDepth, vUv).r);
  float delta = abs(d - uFocus) / max(d, 1.0);
  float r = uAperture * 1.35 * uScale * clamp(delta * 2.4, 0.0, 7.0);
  r = clamp(r, 0.0, 14.0);
  if(r < 0.35 || center.a < 0.01){ o = center; return; }
  vec3 acc = center.rgb * center.a;
  float wsum = center.a;
  for(int i=0; i<20; i++){
    float fi = float(i) + 0.5;
    float rr = sqrt(fi / 20.0) * r;
    float ang = fi * 2.39996323;
    vec2 off = vec2(cos(ang), sin(ang)) * rr * uTexel;
    vec4 s = texture(uColor, vUv + off);
    float w = 1.0;
    acc += s.rgb * s.a * w;
    wsum += s.a * w;
  }
  vec3 rgb = wsum > 0.01 ? acc / wsum : center.rgb;
  o = vec4(rgb, center.a);
}`;