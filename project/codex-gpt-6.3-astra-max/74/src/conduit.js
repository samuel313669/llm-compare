import * as T from '../vendor/three.js'
import {Vox} from './voxel.js'
import {V,C,mod,smooth,TAU} from './common.js'
import {light,surface} from './surface.js'
import {Radiance} from './radiance.js'

const sides=[-1,1]
const gold=[1.35,.26,.024], blue=[.015,.68,1.33]
function chamber(v) {
  for(let k=0;k<8;k++) {
    const r=44-k*4
    v.ringZ(0,36,-179+k*4,2*r,2*r,4,5,.54*r,[C.slate,C.grey,C.dark,C.cyan,C.steel,C.warm,C.black,C.ice][k])
  }
  v.bevel(0,36,-182,76,76,5,21,C.teal)
  v.bevel(0,36,-173,43,43,10,14,C.cyan)
  v.bevel(0,36,-156,21,21,6,8,C.teal)
  v.bevel(0,36,-151,12,12,5,4,C.ice)
  for(const s of sides)for(const u of sides) {
    for(let k=0;k<7;k++) v.block(s*(18+k*3),36+u*(18+k*3),-165-k,5,5,24,C.orange)
    v.block(s*45,36+u*22,-161,20,15,22,C.dark)
  }
}
function rail(v,s,u) {
  const y=u>0?63:9
  v.block(s*16,y,0,17,8,342,C.iron)
  v.block(s*16,y-u*4,0,11,4,340,C.black)
  v.block(s*16,y-u*6,0,7,1,342,C.teal)
  v.block(s*6,y+u*4,0,2,6,342,C.steel)
  v.block(s*6,y+u,0,1,1,340,C.warm)
  for(let i=0;i<43;i++){
    const z=166-8*i
    v.block(s*12,y-u*6,z,3,4,3,C.shadow)
    v.block(s*20,y-u*6,z,3,4,3,C.grey)
    v.block(s*23,y-u*6,z,2,2,3,i%3?C.iron:C.warm)
  }
}
function bay(v,s,z,i) {
  v.block(s*48,36,z,16,64,30,C.slate)
  v.block(s*38,36,z,12,52,26,C.iron)
  v.block(s*33,36,z,12,45,18,C.black)
  v.block(s*32,36,z,14,39,12,C.red)
  v.block(s*29,36,z,9,37,9,C.warm)
  v.block(s*25,36,z,3,36,4,C.lamp)
  for(let j=-3;j<=3;j++)v.block(s*25,36+j*5,z,4,1,9,C.slate)
  for(const k of [-1,1]) {
    v.block(s*31,36,z+10*k,13,54,6,C.grey)
    v.block(s*26,36,z+10*k,7,47,5,C.steel)
    v.block(s*23,36,z+10*k,3,33,2,C.teal)
    for(const u of sides){
      v.bevel(s*29,36+u*21,z+10*k,18,9,8,3,C.hull)
      v.block(s*24,36+u*21,z+10*k,7,5,10,C.orange)
    }
  }
  for(let j=-3;j<=3;j++){
    v.bevel(s*38,36+j*6,z,21,3,32,1,C.dark)
    v.block(s*34,36+j*6,z+16,8,2,2,j%3?C.edge:C.warm)
    v.block(s*39,36+j*6,z-18,7,2,4,C.iron)
  }
  for(const u of sides){
    v.bevel(s*19,36+u*20,z-16,10,9,4,3,C.orange)
    v.block(s*22,36+u*18,z-16,3,5,3,C.blue)
    for(let j=0;j<7;j++)v.block(s*(18+j*3),36+u*(26-j*2),z-19,8,8,5,C.slate)
    v.block(s*34,36+u*10,z-19,13,19,6,C.steel)
    v.block(s*32,36+u*7,z-15,9,9,2,C.teal)
  }
  if(i%2===0) {
    for(let j=0;j<10;j++)for(const u of sides){
      const x=8+2*j, y=36+u*(29-2*j)
      v.block(s*x,y,z+20,9,7,6,C.steel)
      v.block(s*x,y,z+23,6,5,2,C.hull)
      v.block(s*(x-3),y-u*3,z+23,2,2,2,j%4===0?C.orange:C.cyan)
    }
    v.block(s*24,36,z+20,7,20,6,C.grey)
    v.block(s*24,36,z+24,6,12,2,C.slate)
    v.block(s*23,36,z+25,3,5,1,C.lamp)
    for(const u of sides)v.block(0,36+u*28,z+20,18,6,6,C.grey)
  }
}

export function conduit(){
  const root=new T.Group(), v=new Vox(), fx=new Radiance()
  v.box(-55,-6,-181,110,6,362,C.iron)
  v.box(-55,72,-181,110,6,362,C.slate)
  for(const s of sides){
    v.block(s*54,36,0,5,72,360,C.dark)
    for(const u of sides)rail(v,s,u)
    for(let i=0;i<8;i++)bay(v,s,143-i*40,i)
  }
  chamber(v)
  const grip=new Vox()
  grip.bevel(0,0,0,11,10,17,3,C.slate)
  grip.bevel(0,0,0,12,6,11,2,C.orange)
  grip.block(0,0,0,13,3,8,C.black)
  grip.block(0,0,0,14,1,6,C.warm)
  const moving=[], claw=grip.mesh(surface)
  for(const s of sides)for(const u of sides)for(let i=0;i<8;i++) {
    const c=claw.clone()
    root.add(c)
    moving.push({c,i,s,u})
  }
  const plasma=new Vox()
  plasma.bevel(0,0,0,5,4,13,1,C.cyan)
  plasma.bevel(0,0,4,4,4,4,1,C.ice)
  plasma.bevel(0,0,-7,3,3,2,1,C.blue)
  const packet=plasma.mesh(surface)
  const chain=Array.from({length:48},()=>packet.clone())
  const structure=v.mesh(surface)
  root.add(structure,fx.root,...chain)
  function update(t){
    const clock=t-36.5
    fx.begin()
    for(const {c,i,s,u} of moving){
      const phase=mod(clock*.83-i*.28,1)
      const lock=smooth(0,.42,phase)*(1-smooth(.51,.93,phase))
      c.position.set(s*(23-lock*5),36+u*(15-lock*9),143-i*40)
      c.rotation.z=-u*s*.25*(1-lock)
    }
    chain.forEach((packet,j)=>{
      const lane=Math.floor(j/12), u=lane<2?1:-1, s=lane%2?1:-1
      const f=mod(j%3*19+Math.floor(j%12/3)*85+clock*104+lane*12,340)
      packet.position.set(s*16,36+u*19,174-f)
      fx.glow(packet.position,10,blue,.65,0)
      fx.line(packet.position,packet.position.clone().add(V(0,0,26)),4,blue,.9,.3)
    })
    for(let i=0;i<8;i++) {
      const phase=mod(clock*.83-i*.28,1)
      const power=.59+.41*Math.sin(phase*TAU-.94)
      for(const s of sides) {
        const x=s*23,z=143-i*40
        fx.glow(V(x,36,z),20,gold,power*1.09,.96)
        fx.line(V(x,16,z),V(x,55,z),7,gold,power*.87)
      }
      if(i<7) light(i,V(0,36,146-i*46),60,i%2?0x199afa:0xff7b35,1.6+1.6*power)
    }
    fx.glow(V(0,36,-142),41,blue,1.1+.37*Math.sin(7*t),1.5)
    for(let i=0;i<5;i++){
      const u=mod(.64*clock+.2*i,1)
      fx.ring(V(0,36,-146+13*u),V(0,0,1),26*(1-u),1.36,blue,1-u)
    }
    light(7,V(0,36,-138),99,0x1bcaff,7)
    fx.end()
  }
  return {root,structure,update}
}
