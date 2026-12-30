import { Group, Mesh } from '../vendor/three.js'
import { C, V, smooth } from './common.js'
import { Vox } from './voxel.js'
import { surface, light } from './surface.js'
import { Radiance } from './radiance.js'
import { skiff } from './skiff.js'
import { guard } from './guard.js'

const sides=[-1,1], berths=[126,72,18,-36,-90,-144]

function deck(v) {
  v.box(-68,-4,-180,136,4,360,C.dark)
  v.box(-68,56,-180,136,4,360,C.slate)
  for(const s of sides){
    v.block(66*s,28,0,4,56,360,C.black)
    v.block(57*s,36,0,16,6,360,C.steel)
    v.block(49*s,35,0,2,1,360,C.warm)
    v.block(15*s,54,0,6,5,360,C.steel)
    v.block(15*s,52,0,3,2,360,C.black)
    for(let k=0;k<20;k++) {
      const z=171-18*k
      v.block(12*s,-.5,z,23,1,17,k%3?C.steel:C.slate)
      v.block(21*s,-.5,z,3,1,18,C.black)
      v.block(21*s,-.5,z,1,1,13,C.cyan)
      v.block(24*s,-.5,z,2,1,18,C.orange)
      v.block(26*s,-.5,z,1,1,8,C.hull)
      v.block(3*s,-.5,z,1,1,18,C.grey)
      v.block(8*s,55,z,8,3,16,C.dark)
      v.block(15*s,51,z,2,1,12,k%3?C.teal:C.lamp)
      v.block(35*s,54,z,20,4,15,C.iron)
      v.block(35*s,52,z,16,2,9,C.slate)
      for(let j=0;j<5;j++)v.block(s*(5+j),-.5,z+j,1,1,3,C.edge)
    }
  }
}

// A heavy spar fans out into the walls. Below it two clear lanes continue
// between the docking cradles, even at the inner and outer airlock rims.
function arch(v,z,door) {
  v.bevel(0,49,z,130,16,10,5,C.dark)
  v.bevel(0,44,z,122,8,12,3,C.iron)
  v.block(0,42,z+6,58,2,2,C.black)
  v.block(0,40,z,40,1,3,C.lamp)
  for(const s of sides){
    v.block(42*s,20,z,12,40,9,C.slate)
    v.block(42*s,19,z,14,32,6,C.iron)
    v.block(41*s,20,z+5,6,35,2,C.grey)
    v.block(41*s,15,z+6,3,19,1,C.black)
    v.block(41*s,14,z+7,1,15,1,C.warm)
    for(let j=0;j<9;j++) {
      v.block((42-2*j)*s,32+j,z,7,8,13,C.steel)
      v.block((42-2*j)*s,33+j,z+7,5,4,2,j<3?C.orange:C.grey)
    }
    for(let j=0;j<5;j++){
      v.block((24-5*j)*s,48,z+5,4,4,3,C.glass)
      v.block((24-5*j)*s,47,z+7,3,1,1,j%3?C.ice:C.lamp)
    }
    v.block(24*s,40,z+3,9,7,11,C.orange)
    v.block(24*s,37,z+5,7,2,5,C.dark)
    v.block(24*s,36,z+6,5,1,3,C.ice)
  }
  if(!door)return
  v.ringZ(0,28,z,134,56,13,14,10,C.iron)
  for(const s of sides)v.block(50*s,23,z,32,46,15,C.steel)
  v.bevel(0,22,z,68,42,17,9,C.void)
  for(const [dz,c,r] of [[-6,C.grey,4],[0,C.dark,5],[5,C.orange,4],[8,C.steel,3],[10,C.lamp,1]]) {
    v.ringZ(0,22,z+dz,72,44,dz===10?1:3,r,9,c)
  }
  for(const s of sides){
    v.block(37*s,18,z+9,11,16,6,C.dark)
    for(let i=0;i<4;i++)v.block(37*s,12+i*4,z+12,7,2,2,i?C.cyan:C.warm)
    v.block(48*s,24,z+7,7,41,5,C.orange)
    v.block(48*s,24,z+10,3,32,3,C.iron)
  }
}

function cradle(v,s,z) {
  v.block(47*s,1,z,36,2,44,C.slate)
  v.block(45*s,2,z,27,2,40,C.grey)
  v.block(44*s,3,z,22,2,36,C.steel)
  v.block(31*s,3,z,3,2,30,C.teal)
  for(const u of sides){
    v.block(44*s,3,z+u*18,20,1,1,C.cyan)
    v.block(31*s,4,z+u*16,3,2,4,C.cyan)
    v.bevel(s*58,17,z+u*17,11,34,4,4,C.iron)
    v.block(52*s,20,z+u*17,3,20,4,C.orange)
    v.block(50*s,17,z+u*17,2,8,2,C.lamp)
    v.block(57*s,47,z+u*17,9,18,5,C.steel)
    v.block(58*s,45,z+u*12,8,4,6,C.teal)
  }
  v.block(61*s,17,z,7,28,29,C.slate)
  v.block(57*s,18,z,3,17,23,C.black)
  v.block(56*s,23,z,2,2,21,C.cyan)
  for(let j=0;j<6;j++)v.block(55*s,17,z-10+4*j,4,6,2,C.steel)
  v.block(51*s,30,z,26,7,28,C.steel)
  v.block(41*s,30,z,12,5,30,C.grey)
  v.block(35*s,30,z,2,3,24,C.black)
  v.block(34*s,30,z,1,1,17,C.lamp)
  v.block(45*s,27,z,4,2,22,C.orange)
}

function serviceHead() {
  const v=new Vox()
  v.block(0,6,0,4,14,4,C.dark)
  v.bevel(0,0,0,18,5,8,2,C.orange)
  for(const s of sides) {
    v.block(8*s,-2,0,4,6,5,C.iron)
    v.block(8*s,-5,0,3,3,3,C.black)
    v.block(8*s,-7,0,2,1,2,C.cyan)
    v.block(6*s,0,4,2,2,2,C.lamp)
  }
  return v.geometry()
}

export function hangar() {
  const root=new Group(), v=new Vox(), tackle=serviceHead(), hoists=[]
  const fx=new Radiance(256), outgoing=skiff(), incoming=skiff()
  root.add(fx.root,outgoing,incoming)
  deck(v)
  for(const z of berths) for(const s of sides) {
    cradle(v,s,z)
    if((s===-1 && z===126)||(s===1 && z===18))continue
    const boat=skiff(false), head=new Mesh(tackle,surface)
    boat.position.set(s*44,8,z)
    if(s===1)boat.rotation.y=Math.PI
    head.position.set(s*44,22,z)
    hoists.push({head,z})
    root.add(boat,head)
  }
  for(const z of [153,99,45,-9,-63,-117,-172])arch(v,z,z===-63||z===-172)
  const structure=v.mesh(surface), escorts=[guard(),guard(),guard()]
  root.add(structure,...escorts.map(ship=>ship.root))
  function update(t) {
    const lift=smooth(16,17.35,t), depart=smooth(16.1,17.65,t), bank=smooth(22.25,23.6,t)
    const d=Math.max(0,t-17.6), rise=Math.min(1,Math.max(0,(t-16)/1.6))
    outgoing.position.set(-44+34*depart-32*bank,8+9*lift+12*bank,126-16*rise**5-50*d-2.7*d*d)
    outgoing.rotation.set(.08*Math.sin(Math.PI*lift)+.18*bank,.38*bank-.36*Math.sin(Math.PI*depart),.28*bank-.2*Math.sin(Math.PI*depart))
    outgoing.userData.update(t,.6*depart+.4*bank)
    const eta=Math.max(0,21.4-t), land=smooth(21.15,22.7,t)
    incoming.position.set(13+31*land,16-8*smooth(21.7,22.9,t),18-29*(eta<1?eta*eta:2*eta-1))
    incoming.rotation.set(0,Math.PI+.2*Math.sin(Math.PI*land),-.17*Math.sin(Math.PI*land))
    incoming.userData.update(t,.31*(1-land))
    hoists.forEach(({head,z},i)=>{
      head.position.y=22+1.5*Math.sin(i*2+t)
      head.position.z=z+8*Math.sin(i+t*.65)
    })
    escorts.forEach((ship,i)=>{
      ship.root.position.set([41,-168,199][i]+(t-22)*28,[27,77,-52][i],-461-174*i)
      ship.root.rotation.set(.09,-1.22,.15)
      ship.update(t)
    })
    fx.begin()
    for(const s of sides)for(let i=0;i<18;i++) {
      const z=171-i*19
      const gain=.35+.28*Math.cos(.13*z+7*t)
      fx.glow(V(21*s,.3,z),4,[.07,.8,1.3],gain)
    }
    for(const z of [-63,-172])for(const s of sides)fx.glow(V(26*s,36,z+12),12,[1,.56,.25],.7,2)
    fx.end()
    for(let i=0;i<6;i++)light(i,V(i%2?19:-19,33,berths[i]),84,i%2?0xffbd88:0x61cfff,4.8)
    light(6,V(0,24,-184),91,0xc9e7ff,6)
    light(7,outgoing.position.clone().add(V(0,-1,17)),32,0x1bd7ff,4.7)
  }
  return {root,structure,update,outgoing,incoming}
}
