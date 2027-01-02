import {T} from './art.js'

// Depth-dependent ink. Work in units of the projected pixel so the line stays
// fine from the full view down to a single brush or the graduations on a ring.
const fragmentShader=`
  uniform sampler2D colorPass,depthPass;
  uniform vec2 pixel,range;
  uniform float scale,worldStep;
  varying vec2 vUv;
  float distanceAt(vec2 p){
    float d=texture2D(depthPass,p).r;
    return range.x*range.y/(range.y-(range.y-range.x)*d);
  }
  float grain(vec2 p){
    return fract(52.982*fract(.06711056*p.x+.00583715*p.y));
  }
  void main(){
    vec3 color=texture2D(colorPass,vUv).rgb;
    float depth=distanceAt(vUv);
    float delta=depth*worldStep;
    float border=0.,shade=0.;
    vec3 glow=vec3(0.);
    vec2 dir=vec2(.915,.403);
    vec2 offset=pixel*scale;
    for(int i=0;i<8;i++){
      vec2 d=dir*offset;
      float diff=(distanceAt(vUv+d)-depth)/delta;
      border+=smoothstep(1.15,4.1,diff/scale);
      float radius=3.+float(i-2*(i/2))*3.85;
      float height=(depth-distanceAt(vUv+d*radius))/(delta*radius*scale);
      shade+=smoothstep(.13,1.5,height)*(1.-smoothstep(1.9,6.,height));
      vec3 halo=texture2D(colorPass,vUv+d*(radius+1.)).rgb;
      glow+=max(vec3(0.),min(halo,vec3(2.8))-vec3(.88));
      dir=mat2(.707107,-.707107,.707107,.707107)*dir;
    }
    float visible=1.-step(range.y-.81,depth);
    color=mix(color,color*vec3(.175,.12,.176)+vec3(.026,.009,.015),visible*smoothstep(.22,3.62,border)*.468);
    color*=1.-min(.46,shade*.089)*vec3(1.,1.,.811)*visible;
    color+=glow*.022;
    float y=dot(color,vec3(.23,.67,.1));
    color=mix(vec3(y),color,1.028);
    color=max(vec3(0.),color)*vec3(1.04,1.015,.989);
    color+=vec3(.008,.004,.012)*(1.-smoothstep(.03,.35,y))*visible;
    color=mix(color,vec3(1.)-exp(-color*1.85),.138*visible);
    color*=1.-.094*dot(vUv-.5,vUv-.5);
    gl_FragColor=vec4(color,1.);
    #include <colorspace_fragment>
    gl_FragColor.rgb+=(grain(gl_FragCoord.xy)-.5)*.014;
  }`
export function illustration(renderer,scene,camera,software=false){
  const hdr=renderer.extensions.has('EXT_color_buffer_float')&&!software
  const pass=new T.WebGLRenderTarget(2,2,{
    depthTexture:new T.DepthTexture(2,2,T.UnsignedIntType),
    type:hdr?T.HalfFloatType:T.UnsignedByteType,
    minFilter:T.LinearFilter,magFilter:T.LinearFilter
  })
  const blit=new T.Scene()
  // The screen pass runs in clip space, independent of the perspective lens.
  const uniforms={pixel:{value:new T.Vector2()},range:{value:new T.Vector2(camera.near,camera.far)},
    scale:{value:1},worldStep:{value:1},
    colorPass:{value:pass.texture},depthPass:{value:pass.depthTexture}}
  const paper=new T.Mesh(new T.PlaneGeometry(2,2),new T.ShaderMaterial({
    uniforms,fragmentShader,depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 vUv;
      void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`
  }))
  paper.frustumCulled=false
  blit.add(paper)
  return function paint(){
    const {width:w,height:h}=renderer.domElement
    if(w!==pass.width||h!==pass.height){
      pass.samples=software?0:(w*h>4500000?2:4)
      pass.setSize(w,h)
    }
    uniforms.pixel.value.set(1/w,1/h)
    uniforms.worldStep.value=2*Math.tan(camera.fov*Math.PI/360)/h
    uniforms.scale.value=Math.max(1,h/1080)
    renderer.setRenderTarget(pass)
    renderer.render(scene,camera)
    renderer.setRenderTarget(null)
    renderer.render(blit,camera)
  }
}
