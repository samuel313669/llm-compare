import * as T from '../vendor/three.js'
import {V,TAU} from './common.js'

// A batched, camera-facing brush for light only. Rays and particles share a
// material, keeping hundreds of short filaments to a single additive draw.
export class Radiance {
  constructor(capacity=4800) {
    const geo=new T.BufferGeometry()
    const array=new Float32Array(capacity*4*14)
    const buf=new T.InterleavedBuffer(array,14).setUsage(T.DynamicDrawUsage)
    const index=[]
    for(const [name,size,offset] of [['position',3,0],['end',3,3],['ink',3,6],['brush',3,9],['coord',2,12]])
      geo.setAttribute(name,new T.InterleavedBufferAttribute(buf,size,offset))
    for(let i=0;i<capacity*4;i+=4)index.push(i,i+1,i+2,i+2,i+3,i)
    geo.setIndex(index)
    this.buf=buf
    this.count=0
    this.root=new T.Mesh(geo,new T.ShaderMaterial({
      transparent:true,depthWrite:false,side:T.DoubleSide,forceSinglePass:true,blending:T.AdditiveBlending,
      vertexShader:`
        attribute vec3 end,ink,brush;
        attribute vec2 coord;
        varying vec3 col;
        varying vec2 uvp;
        varying float mode;
        void main(){
          vec4 a=modelViewMatrix*vec4(position,1.);
          vec4 b=modelViewMatrix*vec4(end,1.);
          col=ink; uvp=coord; mode=brush.z;
          vec4 p=mix(a,b,coord.x);
          if(mode>0.5) {
            p.xy+=vec2((coord.x*2.-1.)*brush.x,coord.y*brush.y);
          }else{
            vec2 diff=b.xy*a.z-a.xy*b.z;
            vec2 axis=normalize(vec2(-diff.y,diff.x)+vec2(.00001));
            p.xy+=axis*coord.y*mix(brush.x,brush.y,coord.x);
          }
          gl_Position=projectionMatrix*p;
        }`,
      fragmentShader:`
        varying vec3 col;
        varying vec2 uvp;
        varying float mode;
        void main() {
          vec2 q=clamp(vec2(uvp.x*2.-1.,uvp.y),-1.,1.);
          float r=length(q);
          float amount=0.;
          if(mode<.5){
            amount=exp(-uvp.y*uvp.y*32.)+.19*exp(-uvp.y*uvp.y*5.);
          }else if(mode<1.5){
            amount=1.6*exp(-r*r*120.)+.43*exp(-r*r*22.)+.11*exp(-r*r*6.);
          }else if(mode<2.5){
            amount=exp(-q.y*q.y*28.-2.*abs(q.x))*(1.-abs(q.x));
          }else{
            amount=exp(-r*r*4.)*(1.-smoothstep(.25,.95,r));
          }
          gl_FragColor=vec4(amount*col,1.);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`
    }))
    this.root.frustumCulled=false
    this.root.renderOrder=4
  }
  begin() {this.count=0}
  end() {
    const n=this.count
    if(n*4>this.buf.count)throw Error('Light brush overflow '+n)
    this.root.geometry.setDrawRange(0,n*6)
    this.root.visible=!!n
    this.buf.clearUpdateRanges()
    this.buf.addUpdateRange(0,n*56)
    this.buf.needsUpdate=true
  }
  line(a,b,w,c,gain=1,tail=w,type=0) {
    if(gain<.0005)return
    const arr=this.buf.array
    let k=56*this.count++
    for(let i=0;i<4;i++) {
      arr[k++]=a.x;arr[k++]=a.y;arr[k++]=a.z
      arr[k++]=b.x;arr[k++]=b.y;arr[k++]=b.z
      arr[k++]=c[0]*gain;arr[k++]=c[1]*gain;arr[k++]=c[2]*gain
      arr[k++]=w;arr[k++]=tail;arr[k++]=type
      arr[k++]=+(i===1||i===2);arr[k++]=i<2?-1:1
    }
  }
  glow(a,r,c,k=1,flare=0) {
    this.line(a,a,r,c,k,r,1)
    if(flare)this.line(a,a,r*flare,c,k*.39,r*.103,2)
  }
  ring(o,n,r,w,c,k=1,count=52) {
    const right=V().crossVectors(n,Math.abs(n.y)<.95?V(0,1):V(1)).normalize()
    const up=V().crossVectors(n,right).normalize()
    let last=o.clone().addScaledVector(right,r)
    for(let i=1;i<=count;i++) {
      const p=o.clone().addScaledVector(right,r*Math.cos(TAU*i/count)).addScaledVector(up,r*Math.sin(TAU*i/count))
      this.line(last,p,w,c,k)
      last=p
    }
  }
}
