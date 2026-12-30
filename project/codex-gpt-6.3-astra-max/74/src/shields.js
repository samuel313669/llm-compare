import * as T from '../vendor/three.js'
import {V,TAU,DURATION,smooth,envelope,mod,rng} from './common.js'
import {light} from './surface.js'
import {distance} from './field.js'
import {Radiance} from './radiance.js'

export function throttle(t,i=0) {
  const d=i===0?0:mod(i*1.739,2.12)
  return envelope(68.8+d,72.83+d,76.4+d*.34,82+d*.38,t<12?t+DURATION:t)
}

// The transverse shape has a flatter keel and broader shoulders than a sphere.
const shell=new T.SphereGeometry(1,72,40)
const vertex=`
  uniform vec3 radii;
  uniform float progress;
  varying vec3 p,n,v;
  void main(){
    p=sign(position)*pow(abs(position),vec3(.655));
    vec3 pos=p*radii*mix(.76,1.,smoothstep(.02,.79,progress));
    vec4 view=modelViewMatrix*vec4(pos,1.);
    n=mat3(modelViewMatrix)*(sign(p)*pow(abs(p),vec3(2.05))/radii);
    v=-view.xyz;
    gl_Position=projectionMatrix*view;
  }`
const fragment=`
  uniform float progress, alpha, clock, rows;
  varying vec3 p,n,v;
  float hex(vec2 p) {
    vec2 size=vec2(1.73205,1.);
    vec2 a=mod(p,size)-size*.5;
    vec2 b=mod(p+size*.5,size)-size*.5;
    vec2 c=abs(dot(a,a)<dot(b,b)?a:b);
    float edge=.5-max(dot(vec2(.866025,.5),c),c.y);
    float aa=clamp(fwidth(edge),.008,.21);
    return (1.-smoothstep(.003,.012+aa,edge))*.024/aa;
  }
  void main(){
    vec3 N=normalize(n),V=normalize(v);
    float edge=pow(1.-abs(dot(N,V)),2.17);
    float angle=atan(p.y,p.x);
    float u=p.z*.5+.5;
    float d=progress*1.32-u-.04*sin(5.*angle+clock*.37)*sin(u*3.1415926);
    float arrival=smoothstep(.0,.055,d);
    float surge=exp(-100.*abs(d-.071))+exp(-16.*abs(d-.084))*.39;
    float wave=.5+.5*cos(24.*u-3.*clock+sin(angle*5.));
    float bands=pow(wave,9.);
    float pattern=hex(vec2(p.z*rows,angle*rows*.477465));
    float retreat=.52+.48*sin(2.*angle+clock-13.*u);
    float line=pow(.5+.5*cos(73.*(u+.019*cos(angle*5.))-.92*clock),26.);
    float intensity=.011+edge*(.52+.63*retreat)+.017*bands+.014*line;
    intensity+=pattern*(.027+.061*bands+.13*surge+.033*edge);
    vec3 base=mix(vec3(.027,.24,.95),vec3(.015,.93,1.46),wave);
    vec3 c=base*intensity + surge*vec3(.1,.93,1.9)*(.61+edge);
    c+=vec3(.27,.92,1.37)*pow(edge,4.)*(.4+retreat);
    gl_FragColor=vec4(c*alpha*arrival,1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function shields(fleet){
  const fx=new Radiance(600), rand=rng(42)
  fleet.root.add(fx.root)
  const streaks=Array.from({length:520},()=>V((rand()-.5)*3050,(rand()-.5)*1500,rand()*4100))
  const shells=fleet.all.map((ship,i)=>{
    const r=i===0?V(329,211,649):ship.kind==='guard'?V(82,54,121):V(87,42,135)
    const uniforms={radii:{value:r},progress:{value:0},alpha:{value:0},clock:{value:0},rows:{value:i?5:14}}
    const mesh=new T.Mesh(shell,new T.ShaderMaterial({
      uniforms,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
      vertexShader:vertex,fragmentShader:fragment
    }))
    mesh.frustumCulled=false
    mesh.position.y=i===0?23:1
    mesh.renderOrder=3
    ship.root.add(mesh)
    const start=i===0?64.15:64.65+1.35*(ship.home.z+1000)/1900+mod(i*1.337,1.36)
    return {mesh,uniforms,start}
  })
  function update(t){
    const time=t<10?t+DURATION:t
    shells.forEach(({mesh,uniforms:u,start},i)=>{
      const progress=smooth(start,start+(i===0?3.35:1.84),time)
      const alpha=envelope(start,start+.38,71.3,79.1,time)*.92+.08*envelope(start,start+.5,76,81,time)
      u.alpha.value=alpha
      u.progress.value=progress
      u.clock.value=time
      mesh.visible=alpha>.001
      if(i===0 && alpha>0) {
        light(6,V(94,137,-573+progress*1196),333,0x1cd5ff,3.54*alpha)
        light(7,V(255,59,28),355,0x137bff,alpha*1.93)
      }
    })
    fx.begin()
    const boost=throttle(t)
    if(boost>0)for(let i=0;i<streaks.length;i++){
      const {x,y,z}=streaks[i]
      const p=V(x,y,mod(z+distance(t),4100)-2050)
      const gain=boost*(1-smooth(1250,1890,Math.abs(p.z)))
      fx.line(p,p.clone().add(V(0,0,boost*(22+i%37))),1.5,[.28,.51,.9],gain*.87,.1)
    }
    fx.end()
  }
  return {shells,update}
}
