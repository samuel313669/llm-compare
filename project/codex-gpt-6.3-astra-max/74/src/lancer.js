import * as T from '../vendor/three.js'
import { Vox } from './voxel.js'
import { C, V } from './common.js'
import { surface } from './surface.js'
import { drive } from './drives.js'

const sides=[-1,1]
const sockets=[]
let body, missile

function airframe(){
  const v=new Vox()
  v.loft(C.slate,[[-81,0,-1,8,8,2],[-37,0,-1,25,16,5],[18,0,-1,36,24,6],
    [75,0,0,37,24,7],[96,0,0,27,13,4]])
  v.loft(C.grey,[[-68,0,-5,8,5,2],[-20,0,-9,21,10,4],[56,0,-11,22,11,4],[88,0,-6,13,6,2]])
  // Along the keel, the split prow becomes a pair of separate jet housings.
  for(const s of sides) {
    const rib=(c,profile)=>v.loft(c,profile.map(([z,x,y,w,h,k])=>[z,s*x,y,w,h,k]))
    rib(C.steel,[[-104,7,0,3,5,1],[-55,9,0,14,13,4],[4,12,0,19,19,6],[61,11,0,19,17,4]])
    rib(C.hull,[[-106,7,2,4,4,1],[-73,9,4,10,10,3],[-22,11,6,14,13,4],[5,12,7,15,11,4]])
    rib(C.grey,[[-98,7,-3,4,4,1],[-56,10,-6,10,7,3],[-7,13,-7,14,10,3]])
    rib(C.orange,[[-72,9,0,11,18,3],[-62,9,0,13,20,4]])
    rib(C.red,[[-59,9,0,14,19,4],[-57,9,0,14,20,4]])
    v.block(s*7,10,-26,2,2,30,C.grey)
    for(let k=0;k<7;k++){
      const x=s*(16+Math.floor(k/2)),z=-49+k*6
      v.block(x,0,z,3,5,5,C.dark)
      v.block(x+s,0,z,2,1,3,k===0?C.warm:C.ice)
    }
    rib(C.iron,[[32,13,0,24,20,6],[69,12,0,22,25,6],[100,10,0,20,18,5]])
    for(const t of sides){
      rib(t>0?C.hull:C.grey,[[2,14,t*6,11,10,4],[46,13,t*9,20,14,5],
        [76,13,t*10,20,13,4],[95,10,t*7,16,8,3]])
      rib(C.orange,[[65,13,t*10,21,14,5],[72,13,t*10,21,14,5]])
    }
    // Slender aft stabilisers, leaving the space above the launcher open.
    rib(C.steel,[[36,18,9,5,6,1],[69,20,15,6,18,2],[83,20,15,6,17,2],[90,18,8,4,6,1]])
    rib(C.hull,[[45,18,14,5,5,1],[72,21,21,5,11,2],[83,21,19,5,12,2]])
    v.block(s*21,25,77,4,3,6,C.orange)
    v.block(s*21,27,80,2,1,3,C.ruby)
    v.bevel(s*10,0,97,20,18,6,4,C.steel)
    v.bevel(s*10,0,96,21,19,2,4,C.grey)
    // Two swept braces carry the launch rails. The triangular gap stays open.
    for(let j=0;j<18;j++) {
      const x=s*(20+j*2)
      v.block(x,-2,-32+j*3,3,8,18,C.iron)
      v.block(x,2,-32+j*3,3,3,10,C.hull)
      v.block(x,4,-32+j*3,3,2,3,C.orange)
      v.block(x,-3,31+j*2,3,10,22,C.steel)
      v.block(x,2,31+j*2,3,6,15,C.grey)
      v.block(x,5,31+j*2,3,2,5,C.dark)
    }
    for(let i=0;i<4;i++){
      const x=s*(34+8*i), z=-32+12*i
      sockets.push(V(x,8,z))
      v.bevel(x,-1,z+22,9,12,75,3,C.slate)
      v.bevel(x,-5,z+24,9,7,74,2,C.grey)
      v.block(x,4,z+6,8,4,42,C.black)
      v.block(x,5,z,6,2,28,C.iron)
      v.block(x,5,z,4,2,28,C.dark)
      for(const j of sides){
        v.block(x+3*j,6,z,1,4,30,C.steel)
        v.block(x+3*j,8,z-7,1,1,12,C.cyan)
        v.block(x+3*j,8,z+5,1,1,6,C.edge)
      }
      v.block(x,2,z-15,6,3,1,C.black)
      v.block(x,2,z-16,4,1,1,C.warm)
      v.bevel(x,6,z+19,8,9,16,2,C.iron)
      v.bevel(x,9,z+24,8,6,19,2,C.hull)
      v.block(x,12,z+22,6,2,4,C.orange)
      for(let j=0;j<3;j++) v.block(x,8,z+37+j*5,6,4,3,j===0?C.warm:C.iron)
      v.bevel(x,4,z+52,8,8,20,2,C.hull)
    }
    rib(C.steel,[[-25,63,0,3,5,1],[10,65,1,10,15,4],[60,60,2,15,17,4],[78,52,1,15,11,3]])
    for(const t of sides){
      rib(t>0?C.hull:C.grey,[[-26,64,t*2,4,4,1],[12,65,t*6,9,11,3],[53,63,t*7,12,11,4],[75,55,t*5,10,6,2]])
      rib(C.orange,[[4,65,t*5,10,10,3],[12,65,t*6,11,12,3]])
    }
    for(let j=0;j<6;j++){
      v.block(s*69,0,18+j*5,3,5,4,C.dark)
      v.block(s*70,0,18+j*5,1,1,3,j===5?C.warm:C.cyan)
    }
    v.bevel(s*52,0,75,14,13,12,3,C.iron)
    v.bevel(s*52,0,77,15,14,3,3,C.hull)
  }
  v.block(0,3,-51,4,6,49,C.black)
  v.block(0,6,-53,2,1,41,C.cyan)
  v.loft(C.hull,[[-41,0,7,6,6,2],[-8,0,11,18,10,3],[23,0,13,22,12,4],[60,0,11,10,8,3]])
  v.bevel(0,16,10,20,8,24,3,C.dark)
  v.bevel(0,19,13,21,4,22,1,C.white)
  v.block(0,17,-2,16,2,2,C.cyan)
  for(const s of sides) {
    v.block(s*10,17,6,1,2,14,C.ice)
    v.block(s*13,-11,38,3,2,13,C.orange)
  }
  for(let k=0;k<5;k++) {
    v.bevel(0,11,56+k*6,12,11,4,2,C.steel)
    v.block(0,16,56+k*6,6,2,2,k===0?C.cyan:C.black)
  }
  return v.geometry()
}

function rocket(){
  const v=new Vox()
  v.block(0,0,-6,2,2,2,C.warm)
  v.bevel(0,0,-4,4,4,2,1,C.orange)
  v.bevel(0,0,0,4,4,6,1,C.white)
  v.block(0,0,4,4,4,2,C.red)
  v.bevel(0,0,6,4,4,2,1,C.steel)
  v.block(0,0,6.5,2,2,1,C.cyan)
  return v.geometry()
}

export function lancer(){
  body??=airframe()
  missile??=rocket()
  const root=new T.Group(), engines=[]
  root.add(new T.Mesh(body,surface))
  const racks=sockets.map(p=>{
    const shot=new T.Mesh(missile,surface)
    shot.position.copy(p)
    root.add(shot)
    return shot
  })
  for(const s of sides) {
    engines.push(drive(root,s*10,0,100,16,14,74,5+s))
    engines.push(drive(root,s*52,0,81,10,8,43,7+s))
  }
  function update(t,boost=0) {
    for(const engine of engines) engine(t,boost)
  }
  return {root,racks,update}
}
