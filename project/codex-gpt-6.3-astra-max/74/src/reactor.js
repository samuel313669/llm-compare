import * as T from '../vendor/three.js'
import {Vox} from './voxel.js'
import {C,V,TAU,rng,mod} from './common.js'
import {surface,light} from './surface.js'
import {Radiance} from './radiance.js'
import {dais} from './bridge.js'

function gallery(v,y,i) {
  // Cantilevered galleries around a large octagonal void.
  for(let z=-125;z<125;z++){
    const r=Math.min(96,144-Math.abs(z))
    for(const s of [-1,1]){
      const x=Math.abs(z)>=96?0:r
      const fill=(a,b,h,d,c)=>v.box(s===1?a:-b,y+h,z,b-a,d,1,c)
      fill(x,126,-4,4,C.slate)
      fill(x,123,0,1,C.iron)
      if(x>0 || Math.abs(z)<100){
        fill(x,x+6,-6,6,C.grey)
        fill(x,x+1,-3,1,i%2===1?C.warm:C.cyan)
        if(x>0) fill(x+2,x+3,3,1,C.iron)
      }
    }
  }
  for(const s of [-1,1]){
    v.block(0,y-2,s*96,102,5,3,C.grey)
    v.block(0,y-2,s*94,98,1,1,i%2===1?C.warm:C.cyan)
    for(let j=-5;j<=5;j++){
      v.block(s*98,y+2,j*9,1,4,1,C.steel)
      v.block(j*9,y+2,s*96,1,4,1,C.steel)
      v.block(s*113,y-7,j*16,20,6,9,C.steel)
      v.block(j*16,y-7,s*113,9,6,20,C.steel)
    }
    v.block(0,y+4,s*96,96,1,1,C.edge)
  }
}

function drum(radius,width,index) {
  const v=new Vox()
  for(let x=-radius;x<=radius;x++)for(let z=-radius;z<=radius;z++){
    const r=Math.hypot(x+.5,z+.5)
    if(r>radius||r<radius-width)continue
    const theta=Math.atan2(z+.5,x+.5)
    const f=mod((theta/TAU+.5)*(index===1?14:10),1)
    if(f<.145)continue
    const h=f>.24?(index===1?8:7):5
    v.box(x,-h,z,1,h*2,1,r>radius-3?C.grey:C.slate)
    if(f>.27 && f<.93) {
      v.box(x,-h+2,z,1,2*h-4,1,r>radius-3?C.hull:C.iron)
      v.box(x,-3,z,1,6,1,f<.41?C.orange:C.dark)
      v.box(x,-1,z,1,2,1,f<.41?C.red:index===1?C.warm:C.cyan)
    }
    if(f>.16&&f<.2)v.box(x,-6,z,1,12,1,C.steel)
    if(f>.7&&f<.75)v.box(x,-h,z,1,2*h,1,C.steel)
    if(f>.83&&f<.88)v.box(x,h-2,z,1,2,1,C.orange)
    if(r<radius-width+1)v.box(x,-7,z,1,14,1,C.teal)
  }
  return v.mesh(surface)
}

export function reactor(){
  const root=new T.Group(), v=new Vox(), f=new Radiance(), rand=rng(720)
  v.box(-125,-5,-125,250,6,250,C.slate)
  v.box(-125,249,-125,250,5,250,C.dark)
  for(const s of [-1,1]){
    v.block(s*125,125,0,4,250,250,C.dark)
    v.block(0,125,s*125,250,250,4,C.dark)
    for(let i=-4;i<=4;i++){
      const z=i*23
      v.block(s*115,125,z,16,250,12,C.steel)
      v.block(z,125,s*115,12,250,16,C.steel)
      v.block(s*106,125,z,3,248,4,C.black)
      v.block(z,125,s*106,4,248,3,C.black)
      for(let j=0;j<24;j++){
        v.block(s*104,j*10+5,z,2,rand()*6+2,2,rand()>.88?C.lamp:C.teal)
        v.block(z,j*10+5,s*104,2,rand()*6+2,2,rand()>.88?C.lamp:C.teal)
      }
    }
  }
  for(let i=0;i<7;i++)gallery(v,15+i*36,i)
  for(const s of [-1,1])for(const a of [-1,1]){
    v.block(s*84,125,a*84,23,248,23,C.iron)
    v.block(s*75,125,a*75,13,248,13,C.dark)
    v.block(s*69,125,a*70,3,248,3,C.warm)
    for(let j=0;j<7;j++) {
      v.block(s*77,j*36+19,a*77,24,14,24,C.grey)
      v.block(s*73,j*36+19,a*73,19,9,19,C.orange)
      v.block(s*70,j*36+19,a*70,15,5,15,C.steel)
    }
    for(const y of [35,215]) for(let j=0;j<24;j++) {
      const x=78-j*2
      const h=y+(y<125?-1:1)*j*.58
      v.block(s*x,h,a*x,18,19,18,C.grey)
      v.block(s*(x-2),h,a*(x-2),19,11,19,C.dark)
      v.block(s*(x-3),h,a*(x-3),19,3,19,C.cyan)
    }
  }
  for(const s of [-1,1]){
    for(const y of [60,190]){
      v.block(s*70,y,0,75,12,17,C.iron)
      v.block(s*70,y,0,74,7,20,C.slate)
      v.block(s*70,y,0,74,2,22,C.teal)
      for(let i=0;i<7;i++) v.bevel(s*(45+i*9),y,0,4,19,23,2,i===0?C.orange:C.grey)
    }
    for(let i=0;i<5;i++) {
      const y=s<0?i*7:243-i*7
      dais(v,0,y,0,55-i*5,8,i%2?C.slate:C.grey)
      dais(v,0,y+3,0,56-i*5,2,i===1?C.orange:C.teal)
    }
  }
  // Vaulted containment cage. The vertical slots expose the inner filament.
  dais(v,0,32,0,13,186,C.warm)
  for(let i=0;i<8;i++) {
    const a=TAU*(i+.5)/8
    const x=Math.round(Math.cos(a)*22),z=Math.round(Math.sin(a)*22)
    v.bevel(x,125,z,7,190,7,2,C.slate)
    for(let j=0;j<12;j++) {
      const y=j*15+42
      v.block(x,y,z,8,10,8,j%4?C.steel:C.brass)
      v.block(x+Math.cos(a)*4,y,z+Math.sin(a)*4,3,7,3,C.warm)
    }
  }
  const structure=v.mesh(surface)
  root.add(structure,f.root)
  const rings=[drum(39,10,0),drum(48,10,1),drum(39,10,2)]
  root.add(...rings)
  const stream=new Vox()
  stream.bevel(0,0,0,6,22,6,2,C.lamp)
  const proto=stream.mesh(surface)
  const currents=Array.from({length:22},()=>proto.clone())
  root.add(...currents)
  function update(t) {
    const breath=.82+.18*Math.sin(t*2.31)
    f.begin()
    for(const [i,ring] of rings.entries()){
      ring.rotation.order='YXZ'
      ring.position.y=125+(i-1)*46+4*Math.sin(i+t*1.72)
      ring.rotation.set(.23*Math.sin(t*.94+i*2),t*(i===1?-.44:.58),.23*Math.cos(t*1.14+i*2))
    }
    currents.forEach((bar,i)=>{
      const a=(i%4)*TAU/4+t*(i%2===0?1.4:-1.4)
      const y=40+mod(41*t+i*32.2,169)
      bar.position.set(14*Math.cos(a),y,14*Math.sin(a))
      f.glow(bar.position,19,[1,.36,.06],breath)
    })
    const gold=[1.5,.36,.016], cyan=[.02,.78,1.85]
    f.line(V(0,20,0),V(0,227,0),101,gold,.28*breath)
    for(let i=0;i<9;i++){
      const y=36+mod(i*22+40*t,180)
      f.ring(V(0,y,0),V(0,1),18+9*Math.sin(y*.05),1.8,gold,breath)
    }
    for(const s of [-1,1])for(const y of [60,190]){
      const x=37+mod(40*t,66)
      f.glow(V(s*x,y,12),16,cyan,1.75,1.4)
      f.glow(V(s*39,y,11),14,cyan,1)
    }
    for(let i=0;i<230;i++){
      const a=i*3.79+t*.32,r=24+(Math.sin(i*34)*.5+.5)*24
      const q=V(r*Math.cos(a),32+mod(47*t+i*14.65,194),r*Math.sin(a))
      f.line(q,q.clone().add(V(0,2+i%7,0)),.71,gold,.79,.05)
    }
    f.end()
    for(let i=0;i<5;i++)light(i,V(0,36+i*45,0),128,0xff8e32,3.2*breath)
    light(5,V(0,120,86),99,0x208bff,2.35)
    light(6,V(0,150,-80),109,0x1386fe,2.15)
    light(7,V(29*Math.sin(t),120,33*Math.cos(t)),91,0xffaa44,3.2)
  }
  return {root,update,structure}
}
