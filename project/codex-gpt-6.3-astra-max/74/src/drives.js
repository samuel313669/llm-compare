import * as T from '../vendor/three.js'
import { C, DURATION, TAU, V } from './common.js'
import { Vox } from './voxel.js'
import { surface } from './surface.js'

const nozzles = new Map()
const tails = new Map()

function nozzle(w,h,d) {
  const id=w+'x'+h
  if (nozzles.has(id)) return nozzles.get(id)
  const v=new Vox()
  const size=(span,k)=>Math.max(2,Math.round(span*k/2)*2)
  // A bell built from a continuous outside wall and widening, recessed steps.
  const layer=(start,end,scale,mat)=>{
    const a=Math.round(d*start), b=Math.round(d*end)
    const X=Math.min(w,size(w,scale)), Y=Math.min(h,size(h,scale))
    if(b>a) v.bevel(0,0,(a+b)/2,X,Y,b-a,Math.floor(Y*.25),mat)
  }
  if(d<=2){
    v.block(0,0,d/2,w,h,d,C.steel)
    v.block(0,0,d-.5,w-2,h-2,1,C.ice)
  }else{
    layer(0,.24,1,C.iron)
    layer(.24,.35,.9,C.black)
    layer(.35,.42,.93,C.cyan)
    layer(.42,.67,.96,C.steel)
    layer(.67,.8,.94,C.dark)
    layer(.8,.93,.9,C.iron)
    layer(.93,1,.87,C.edge)
    // Ceramic mounting shoes lock into the metal collar.
    for(let i=0;i<4;i++){
      const top=i%2===1, s=i<2?1:-1, extent=top?h:w
      const rail=(a,b,k,thick,c)=>{
        const y=(extent-thick)*.5*s
        const z0=Math.round(a*d), z1=Math.round(b*d)
        const breadth=size(top?w:h,k)
        v.block(top?0:y,top?y:0,(z0+z1)*.5,top?breadth:thick,top?thick:breadth,z1-z0,c)
      }
      rail(.14,.78,.28,size(extent,.095),C.grey)
      rail(0,.35,.35,size(extent,.1),C.hull)
      rail(.35,.48,.28,1,C.orange)
      if(d>8){
        rail(.56,.8,.14,2,C.dark)
        rail(.61,.74,.07,1,C.ice)
      }
    }
    layer(.14,1,.48,C.black)
    layer(.14,.21,.44,C.blue)
    layer(.14,.25,.36,C.cyan)
    layer(.14,.3,.25,C.ice)
    layer(.3,1,.46,C.void)
    for(const [z0,z1,s,c] of [
      [.30,.44,.53,C.teal],[.44,.53,.56,C.cyan],[.53,.63,.59,C.dark],
      [.63,.69,.6,C.blue],[.69,.84,.65,C.slate],[.84,.94,.7,C.dark],[.94,1,.74,C.steel]
    ]){
      layer(z0,z1,s+.06,c)
      layer(z0,z1,s,C.void)
    }
    if(d>=12){
      for(const s of [-1,1]) for(const p of [-1,0,1]){
        const z0=Math.round(.71*d),len=d-z0
        v.block(s*(size(w,.7)/2+1),p*Math.round(h*.12),z0+len/2,2,2,len,C.iron)
        v.block(p*Math.round(w*.13),s*(size(h,.7)/2+1),z0+len/2,2,2,len,C.iron)
        v.block(s*(size(w,.7)/2+1),p*Math.round(h*.12),d-.5,2,2,1,p===0?C.warm:C.grey)
      }
    }
  }
  const g=v.geometry()
  nozzles.set(id,g)
  return g
}

// The plume, lens glow, individual streamers and drifting sparks share a draw.
// Streamers are strips in 3D. Only their thickness is rotated towards the eye.
function ribbons(level){
  if(tails.has(level)) return tails.get(level)
  const verts=[],index=[],ids=[]
  function strip(type,n,id=0) {
    const start=ids.length
    for(let j=0;j<=n;j++){
      const k=start+2*j
      for(const side of [-1,1]) {
        verts.push(j/n,side,type)
        ids.push(id)
      }
      if(j<n)index.push(k,k+1,k+2,k+1,k+3,k+2)
    }
  }
  strip(0,12)
  strip(1,1)
  strip(2,1)
  for(let i=0;i<[3,6,16,28][level];i++) strip(3,12,i+1)
  for(let i=0;i<[3,9,26,52][level];i++) strip(4,1,i+1)
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(verts,3))
  geo.setAttribute('stream',new T.Float32BufferAttribute(ids,1))
  geo.setIndex(index)
  tails.set(level,geo)
  return geo
}

const vertexShader=`
  attribute float stream;
  uniform vec3 plume;
  uniform float phase, boost;
  varying vec4 uvp;
  varying float flicker;
  void main(){
    vec3 axis=normalize(modelViewMatrix[2].xyz);
    vec3 base=modelViewMatrix[3].xyz;
    vec3 eye=normalize(-base);
    vec3 side=normalize(cross(eye,axis)+vec3(.00001));
    float radius=length((side*mat3(modelViewMatrix)).xy*plume.xy);
    float u=position.x, v=position.y, mode=position.z;
    float a=stream*2.39996+phase*.08;
    float hash=fract(stream*.61803+.37);
    vec3 p=base;
    flicker=1.;
    uvp=vec4(u,v,mode,0.);
    if(mode<.5) {
      float r=mix(1.43,.54,u);
      p+=axis*plume.z*u+side*radius*v*r;
    } else if(mode<2.5) {
      uvp.x=u*2.-1.;
      vec2 r=mode<1.5?vec2(2.25):vec2(4.1,.14);
      p.xy+=uvp.xy*plume.y*r;
      flicker=.76+.24*dot(eye,axis);
    } else {
      float x,rad,width;
      if(mode<3.5){
        x=u*(.43+.56*hash);
        rad=(.38+.53*hash)*(1.-x*.56)+.045*sin(phase*1.8-x*11.+a);
        width=.017+.037*fract(stream*.791);
        flicker=.4+.6*pow(.5+.5*cos(phase*1.78+a),2.);
      } else {
        float speed=1.+floor(hash*3.);
        float age=fract(phase*(.07957747*speed)+fract(stream*.712));
        x=age*(.42+.54*hash)+(.016+.041*hash)*u;
        rad=.63+age*(.32+1.19*fract(stream*.193));
        width=.011+.026*fract(stream*.832);
        flicker=smoothstep(.0,.12,age)*(1.-smoothstep(.35,1.,age));
      }
      vec2 offset=vec2(cos(a),sin(a))*plume.xy*rad;
      p+=mat3(modelViewMatrix)*vec3(offset,0.)+axis*plume.z*x+side*radius*width*v;
      uvp.w=hash;
    }
    gl_Position=projectionMatrix*vec4(p,1.);
  }`
const fragmentShader=`
  uniform float phase, boost;
  varying vec4 uvp;
  varying float flicker;
  void main(){
    float u=clamp(uvp.x,0.,1.), v=min(1.,abs(uvp.y)), mode=uvp.z;
    vec3 ice=vec3(.56,1.25,1.75), cyan=vec3(.02,.71,1.4), blue=vec3(.008,.19,.93);
    vec3 col;
    if(mode<.5){
      float f=1.-u;
      float r=v*(1.43-.89*u);
      float compress=1.+.092*cos(u*26.-phase*1.02)*f;
      float radius=(.38+.15*boost)*compress;
      float spine=exp(-pow(r/radius,2.)*2.6);
      float fringe=exp(-5.*r*r);
      float wave=.78+.22*cos(phase*1.86-u*39.+r*4.);
      col=(fringe*blue*wave+spine*cyan*1.72)*f*f;
      col+=ice*exp(-10.*u-7.*r*r)*(1.6+boost);
      col+=vec3(.08,.53,1.)*exp(-abs(r-.46*compress)*20.)*f*f*f;
      col*=(1.-smoothstep(.65,1.,v))*smoothstep(0.,.035,u);
    } else if(mode<1.5){
      float r=length(uvp.xy);
      col=(ice*exp(-45.*r*r)+cyan*.32*exp(-7.*r*r))*(1.-smoothstep(.62,1.,r));
    } else if(mode<2.5){
      u=min(1.,abs(uvp.x));
      col=cyan*.45*exp(-3.4*u-6.*v)*(1.-u);
    } else if(mode<3.5) {
      float flow=.39+.61*pow(.5+.5*sin(phase*2.64-12.*u+uvp.w*16.),2.);
      col=mix(ice,blue,u)*(1.-u)*(1.-v*v)*flow*.68;
    } else {
      col=mix(ice,cyan,uvp.w)*smoothstep(.0,.69,u)*(1.-v*v)*1.7;
    }
    col*=max(0.,flicker)*(1.+boost*.91);
    gl_FragColor=vec4(max(col,vec3(0.)),1.);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }`

export function drive(parent,x,y,z,w,h,length,seed=0) {
  const d=Math.max(2,Math.floor(w*.42))
  const housing=new T.Mesh(nozzle(w,h,d),surface)
  housing.position.set(x,y,z)
  parent.add(housing)
  const uniforms={
    plume:{value:V(w*.42,h*.42,length)},phase:{value:0},boost:{value:0}
  }
  const flame=new T.Mesh(ribbons(w>=48?3:w>=28?2:w>=9?1:0),new T.ShaderMaterial({
    vertexShader,fragmentShader,uniforms,transparent:true,depthWrite:false,
    blending:T.AdditiveBlending,side:T.DoubleSide,forceSinglePass:true
  }))
  flame.position.z=d-.5
  flame.boundingSphere=new T.Sphere(V(0,0,1.45*length),1.45*length+1.75*Math.max(w,h))
  housing.add(flame)
  const update=(t,boost=0)=>{
    const phase=(t%DURATION)*50*TAU/DURATION+seed*7.323
    uniforms.phase.value=phase
    uniforms.boost.value=boost
    uniforms.plume.value.z=length*(1+.052*Math.sin(phase)+.024*Math.sin(phase*2.4)+1.58*boost*boost)
  }
  update(0)
  return update
}
