import * as T from '../vendor/three.js'
import {sun,lighting} from './surface.js'

// Scene radiance stays linear through supersampling, the highlight pyramid and contact
// shading. Only the final full-screen pass converts into the display space.
const screen=`
  varying vec2 uv0;
  void main() {
    uv0=uv;
    gl_Position=vec4(position.xy,0.,1.);
  }`
const reduce=`
  varying vec2 uv0;
  uniform sampler2D src;
  uniform vec2 delta;
  uniform bool isolate;
  vec3 fetchColor(vec2 uv){
    vec3 c=texture2D(src,uv).rgb;
    float k=max(c.r,max(c.g,c.b));
    if(isolate)c*=smoothstep(.7,2.55,k)*min(1.,9./max(.001,k));
    return c;
  }
  void main(){
    vec2 d=delta*.83;
    vec3 c=fetchColor(uv0)*4.;
    c+=fetchColor(uv0+d)+fetchColor(uv0-d);
    d.x=-d.x;
    c+=fetchColor(uv0+d)+fetchColor(uv0-d);
    gl_FragColor=vec4(c*.125,1.);
  }`
const finish=`
  varying vec2 uv0;
  uniform sampler2D src, depth, glow0, glow1, glow2, glow3, glow4;
  uniform vec2 pixel;
  uniform vec3 lens;
  uniform float indoor;
  float distanceToEye(vec2 uv){
    return lens.x/(1.-textureLod(depth,uv,0.).r*lens.y);
  }
  float horizon(vec2 pos,float z,float width) {
    float dz=z-distanceToEye(pos);
    return dz*inversesqrt(dz*dz+width*width)*(1.-smoothstep(width*2.3,width*8.,abs(dz)));
  }
  float contact(float z) {
    if(z>3300.)return 1.;
    float radius=clamp(lens.z*mix(19.,4.7,indoor)/z,3.1,.047/pixel.y);
    float sum=0.;
    vec2 dir=vec2(.92388,.382683);
    for(int j=0;j<10;j++){
      float u=(float(j)+.5)/10.;
      vec2 offset=floor(dir*(1.45+radius*u*u)+.5);
      float d=length(offset)*z/lens.z;
      vec2 duv=offset*pixel;
      float h=horizon(uv0+duv,z,d)+horizon(uv0-duv,z,d);
      sum+=max(0.,h-.07);
      dir=mat2(.3623577,.932039,-.932039,.3623577)*dir;
    }
    return exp(-sum*.177);
  }
  vec3 blurred(sampler2D tex, float scale){
    vec2 d=pixel*scale*.59;
    return texture2D(tex,uv0).rgb*.36+.16*(texture2D(tex,uv0+d).rgb+texture2D(tex,uv0-d).rgb
      +texture2D(tex,uv0+vec2(d.x,-d.y)).rgb+texture2D(tex,uv0+vec2(-d.x,d.y)).rgb);
  }
  vec3 tone(vec3 x){
    // Slight toe for deep space and a soft shoulder for the ceramic plates.
    vec3 a=max(vec3(0.),x-.00093);
    vec3 c=a*(1.92*a+.31)/(a*(1.86*a+.84)+.265);
    return min(vec3(1.),c);
  }
  void main(){
    vec3 c=texture2D(src,uv0).rgb;
    float lum=dot(c,vec3(.24,.65,.11));
    float ao=contact(distanceToEye(uv0));
    c*=mix(ao,1.,smoothstep(.88,2.3,lum));
    vec3 bloom=blurred(glow0,2.)*.37+blurred(glow1,4.)*.31+blurred(glow2,8.)*.32+
               blurred(glow3,16.)*.44+blurred(glow4,32.)*.52;
    c+=bloom*mix(.235,.181,indoor);
    vec2 corner=uv0-.5;
    c*=mix(.875,.75,indoor)*(1.-dot(corner,corner)*.65);
    c=tone(c);
    c=mix(c,vec3(1.),smoothstep(7.,24.,lum)*.58);
    gl_FragColor=vec4(c,1.);
    #include <colorspace_fragment>
    float dither=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005838))));
    gl_FragColor.rgb+=(dither-.5)*.0039;
  }`

function stage(fragmentShader,uniforms) {
  const material=new T.ShaderMaterial({vertexShader:screen,fragmentShader,uniforms,depthTest:false,depthWrite:false})
  const quad=new T.Mesh(new T.PlaneGeometry(2,2),material)
  quad.frustumCulled=false
  return quad
}
export function optics(renderer,scene,camera) {
  const shadow=new T.WebGLRenderTarget(4096,4096,{
    depthTexture:new T.DepthTexture(4096,4096),format:T.RedFormat
  })
  const key=new T.OrthographicCamera(-1620,1620,1620,-1620,40,5440)
  key.layers.set(2)
  key.position.copy(sun).multiplyScalar(2600)
  key.lookAt(0,0,0)
  key.updateMatrixWorld()
  lighting.shadowVP.value.multiplyMatrices(key.projectionMatrix,key.matrixWorldInverse)
  lighting.shadowDepth.value=shadow.depthTexture
  const blocker=new T.MeshBasicMaterial({colorWrite:false})
  scene.traverse(o=>{if(o.isMesh&&o.material.uniforms?.palette&&!o.material.transparent)o.layers.enable(2)})
  const target=new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthTexture:new T.DepthTexture(1,1),samples:0})
  const mips=Array.from({length:5},()=>new T.WebGLRenderTarget(1,1,{type:T.HalfFloatType,depthBuffer:false}))
  const pass=stage(reduce,{src:{value:null},delta:{value:new T.Vector2()},isolate:{value:false}})
  const composition=stage(finish,{
    src:{value:target.texture},depth:{value:target.depthTexture},
    lens:{value:new T.Vector3()},pixel:{value:new T.Vector2()},indoor:lighting.indoors,
    ...Object.fromEntries(mips.map((m,i)=>['glow'+i,{value:m.texture}]))
  })
  function size(w,h){
    renderer.setSize(w,h,false)
    // Resolve a regular 2 × 2 sample grid, keeping the internal buffer within UHD.
    const factor=w<=1920 && h<=1080?2:1
    w*=factor;h*=factor
    target.setSize(w,h)
    composition.material.uniforms.pixel.value.set(1/w,1/h)
    for(const mip of mips) {
      w=Math.max(1,w>>1);h=Math.max(1,h>>1)
      mip.setSize(w,h)
    }
  }
  size(renderer.domElement.width,renderer.domElement.height)
  const eye=new T.Camera()
  function render(){
    if(!lighting.indoors.value){
      renderer.setRenderTarget(shadow)
      scene.overrideMaterial=blocker
      renderer.render(scene,key)
      scene.overrideMaterial=null
    }
    renderer.setRenderTarget(target)
    renderer.render(scene,camera)
    let src=target
    for(const mip of mips){
      const u=pass.material.uniforms
      u.src.value=src.texture
      u.delta.value.set(1/src.width,1/src.height)
      u.isolate.value=src===target
      renderer.setRenderTarget(mip)
      renderer.render(pass,eye)
      src=mip
    }
    composition.material.uniforms.lens.value.set(camera.near,1-camera.near/camera.far,
      target.height*.5/Math.tan(camera.fov*Math.PI/360))
    renderer.setRenderTarget(null)
    renderer.render(composition,eye)
  }
  return {size,render}
}
