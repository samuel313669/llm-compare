import * as T from '../vendor/three.js'
import {V,rng,TAU} from './common.js'
import {sun,lighting} from './surface.js'

// A continuous volume of dust shared by the stellar nursery and the cloud bands.
// Sampling by viewing ray keeps every distant feature fixed as the camera translates.
let field
function noiseVolume() {
  if(field)return field
  const random=rng(71943), n=64
  const data=Uint8Array.from({length:n*n*n},()=>random()*256)
  field=new T.Data3DTexture(data,n,n,n)
  field.format=T.RedFormat
  field.magFilter=field.minFilter=T.LinearFilter
  field.wrapS=field.wrapT=field.wrapR=T.RepeatWrapping
  field.needsUpdate=true
  return field
}
const bg=`
  precision highp sampler3D;
  varying vec3 ray;
  uniform sampler3D dust;
  uniform vec3 sun;
  float n(vec3 x){return texture(dust,x).r;}
  float f(vec3 p){
    return n(p)*.49+n(p*2.07)*.252+n(p*4.31)*.134+n(p*9.1)*.07+n(p*18.3)*.036+n(p*37.)*.018;
  }
  vec3 planet(vec3 color,vec3 d,vec3 center,float r,vec3 tint,float phase){
    vec3 a=d*dot(d,center)-center;
    float q=length(a)/r;
    if(dot(center,d)<0. || q>1.62)return color;
    float light=clamp(.53+.6*dot(normalize(a),sun),.18,1.);
    float rim=exp(-abs(1.-q)*8.)*.3+exp(-abs(1.-q)*91.)*2.3;
    vec3 atmo=tint*light*rim;
    if(q>1.)return color+atmo;
    vec3 p=(a-d*(sqrt(max(0.,1.-q*q))*r))/r;
    float dl=dot(p,sun);
    vec3 axis=normalize(vec3(-.31,.93,.21));
    float y=dot(p,axis);
    vec3 uv=p*1.07+phase;
    float swirl=f(uv*.1)-.5;
    float front=f(uv*.42+swirl*.22);
    float storm=f(vec3(y*1.8+swirl*.14+front*.02,phase+.12*front,.03));
    float cirrus=f(uv*1.9+.05*swirl);
    float layer=smoothstep(.24,.8,storm*.60+front*.25+cirrus*.15);
    vec3 albedo=mix(vec3(.12,.19,.40),vec3(.45,.74,.92),layer);
    albedo=mix(albedo,vec3(.92,.85,.76),smoothstep(.45,.67,front+.22*(storm-.5)));
    vec3 night=vec3(.003,.009,.026)+vec3(.008,.018,.039)*layer;
    vec3 land=night+albedo*pow(max(0.,dl),1.47)*.53*light;
    land+=tint*light*pow(q,5.)*.12;
    return mix(land,color,smoothstep(.997,1.,q))+atmo;
  }
  void main(){
    vec3 r=normalize(ray);
    float lat=dot(r,normalize(vec3(.34,.94,.16)));
    vec3 uv=r*.112+vec3(.18,.33,.18);
    float a=f(uv), b=f(uv*2.3+a*.088);
    float streak=lat+(a-.51)*.56+(b-.48)*.19;
    float band=exp(-abs(streak-.035)*5.2);
    float m=f(uv*4.1+vec3(b*.083,a*.115,0.));
    float fine=f(uv*15.+m*.22);
    float mist=pow(max(0.,.7*(a+b)+.63*m+.22*fine-.89),2.);
    vec3 nebula=mix(vec3(.19,.119,.41),vec3(.025,.31,.55),smoothstep(.24,.67,a));
    nebula=mix(nebula,vec3(.73,.31,.22),smoothstep(.54,.92,b+.1*r.z));
    vec3 color=vec3(.0015,.003,.011)+nebula*(.017+band*1.37)*mist;
    color+=vec3(.019,.064,.135)*exp(-abs(streak)*20.)*(.26+mist*6.);
    color+=vec3(.016,.027,.057)*(a*.8+fine*.2)*(.2+band);
    color*=.55+.68*m;
    float dist=length(r-sun);
    color+=vec3(1.,.62,.36)*(.0025/(.00022+dist*dist)+.1*exp(-dist*4.));
    color=planet(color,r,normalize(vec3(.018,.104,1.)),.417,vec3(.16,.57,1.1),.24);
    color=planet(color,r,normalize(vec3(-.506,.14,.855)),.059,vec3(.92,.54,.31),.74);
    color=planet(color,r,normalize(vec3(-.705,-.359,-.619)),.21,vec3(.5,.35,.76),.42);
    gl_FragColor=vec4(color,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function sky(){
  const dome=new T.Mesh(new T.SphereGeometry(1,36,24),new T.ShaderMaterial({
    uniforms:{dust:{value:noiseVolume()},sun:{value:sun}},
    side:T.BackSide, depthWrite:false,
    vertexShader:`varying vec3 ray; void main(){
      ray=position;
      gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
      gl_Position.z=gl_Position.w;
    }`,
    fragmentShader:bg
  }))
  dome.renderOrder=-1000
  dome.frustumCulled=false
  const p=[],s=[],rand=rng(24347)
  const planets=[[V(.018,.104,1).normalize(),.417],[V(-.506,.14,.855).normalize(),.059],[V(-.705,-.359,-.619).normalize(),.21]]
  for(let i=0;i<25000;i++) {
    const angle=rand()*TAU,y=2*rand()-1,k=Math.sqrt(1-y*y)
    const d=V(k*Math.cos(angle),y,k*Math.sin(angle))
    if(planets.some(([n,r])=>d.dot(n)>Math.sqrt(1-r*r)))continue
    const lat=Math.abs(.34*d.x+.94*d.y+.16*d.z)
    if(rand()>.36+.64*Math.exp(-lat*10))continue
    p.push(...d.toArray()); s.push(rand()**6,rand())
  }
  const stars=new T.BufferGeometry()
  stars.setAttribute('position',new T.Float32BufferAttribute(p,3))
  stars.setAttribute('seed',new T.Float32BufferAttribute(s,2))
  const points=new T.Points(stars,new T.ShaderMaterial({
    transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`
      attribute vec2 seed;
      varying vec2 st;
      uniform float resolution;
      void main(){
        st=seed;
        gl_Position=projectionMatrix*vec4(mat3(viewMatrix)*position,1.);
        gl_Position.z=gl_Position.w;
        gl_PointSize=max(1.2,(1.9+seed.x*4.+12.*pow(seed.x,45.))*resolution/900.);
      }`,
    fragmentShader:`
      varying vec2 st;
      void main(){
        vec2 q=gl_PointCoord-.5;
        float r=length(q), big=pow(st.x,45.);
        vec3 c=mix(vec3(.37,.64,1.),vec3(1.,.76,.54),st.y);
        float h=(1.-smoothstep(0.,.47-.31*big,r));
        float b=.12+st.x*1.9;
        float crossbar=exp(-min(abs(q.x),abs(q.y))*82.)*exp(-r*5.);
        gl_FragColor=vec4(c*(h+big*crossbar)*b,1.);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,uniforms:{resolution:{value:900}}
  }))
  points.renderOrder=-999
  points.frustumCulled=false
  points.onBeforeRender=renderer=>points.material.uniforms.resolution.value=renderer.domElement.height
  dome.add(points)
  return dome
}

// Wrap an axial field around the formation so that motes pass by at any speed.
export function debris() {
  const random=rng(761), p=[]
  for(let i=0;i<4700;i++) p.push((random()-.5)*3200,(random()-.5)*1900,(random()-.5)*4100)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  const dots=new T.Points(g,new T.ShaderMaterial({
    transparent:true,blending:T.AdditiveBlending,depthWrite:false,
    uniforms:{...lighting,travel:{value:0},velocity:{value:0}},
    vertexShader:`uniform float travel,velocity;
      uniform vec4 lights[8]; uniform vec3 colors[8];
      varying vec3 color;
      void main(){
        vec3 p=position;
        p.z=mod(p.z+travel+2050.,4100.)-2050.;
        vec4 view=viewMatrix*vec4(p,1.);
        gl_Position=projectionMatrix*view;
        gl_PointSize=clamp(980./max(1.,-view.z),1.25,6.);
        color=vec3(.15,.24,.33)*(.4+.7*velocity);
        for(int i=0;i<8;i++)if(lights[i].w>0.)
          color+=colors[i]*max(0.,1.-length(p-lights[i].xyz)*lights[i].w)*.6;
        color*=(1.-smoothstep(200.,1450.,-view.z))*smoothstep(12.,80.,-view.z);
      }`,
    fragmentShader:`varying vec3 color;
      void main(){gl_FragColor=vec4(color*(1.-smoothstep(.04,.46,length(gl_PointCoord-.5))),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
      }`
  }))
  dots.frustumCulled=false
  return {root:dots,update(distance,boost){
    dots.material.uniforms.travel.value=distance
    dots.material.uniforms.velocity.value=boost
  }}
}
