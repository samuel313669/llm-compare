import { Group, Mesh } from '../vendor/three.js'
import { C, V } from './common.js'
import { Vox } from './voxel.js'
import { surface } from './surface.js'
import { drive } from './drives.js'

const sides=[-1,1]
const mounts=[[15,24,-50],[49,17,3]]
const barrels=[[-3,0],[0,1],[3,0]]
let bodyGeometry, gunGeometry

function armour(v,s) {
  const section=(c,rows)=>v.loft(c,rows.map(([z,x,y,w,h,r])=>[z,x*s,y,w,h,r]),2)
  // A pair of short projecting jaws lock over the central visor.
  section(C.slate,[[-91,10,0,10,12,3],[-60,14,0,22,26,6],[-25,18,0,30,37,9],[33,20,0,36,34,7]])
  for(const u of sides) {
    const front=(c,rows)=>section(c,rows.map(([z,x,y,w,h,r])=>[z,x,y*u,w,h,r]))
    front(u>0?C.hull:C.grey,[[-93,10,5,10,8,2],[-76,14,8,20,14,4],[-44,15,11,25,17,5],[-20,18,12,28,16,5]])
    front(C.orange,[[-80,13,8,20,14,4],[-72,14,9,24,16,5]])
    front(C.red,[[-70,14,9,24,16,5],[-68,14,9,24,16,5]])
    front(C.hull,[[-32,16,15,19,8,3],[-10,17,16,28,14,5],[23,21,17,28,14,5],[53,22,14,26,11,4]])
    v.block(s*26,18*u,17,5,10,28,C.iron)
    for(let i=0;i<6;i++)v.block(s*26,23*u,5+i*4,4,1,2,i===0?C.cyan:C.dark)
  }
  for(let i=0;i<8;i++) {
    const x=s*(17+Math.min(10,2*i)),z=-86+i*7
    v.block(x,0,z,5,5,5,C.iron)
    v.block(x+2*s,0,z,2,1,3,i%3===0?C.warm:C.cyan)
  }
  // The broad shoulders straddle a cut-out separating them from the bow.
  section(C.dark,[[-27,39,0,12,12,4],[-4,43,0,32,22,5],[38,45,0,32,19,6],[58,42,0,18,16,4]])
  section(C.steel,[[-12,30,0,26,25,8],[18,36,0,37,32,8],[42,36,0,29,31,6],[58,31,0,26,23,6]])
  for(const u of sides) {
    const wing=(c,rows)=>section(c,rows.map(([z,x,y,w,h,r])=>[z,x,y*u,w,h,r]))
    wing(u>0?C.white:C.grey,[[-30,39,5,11,8,2],[1,44,9,30,12,4],[34,46,10,32,13,4],[56,47,6,22,10,3]])
    wing(C.orange,[[16,46,10,33,14,4],[26,46,10,34,16,4]])
    wing(C.red,[[29,46,10,32,14,4],[31,46,10,33,15,4]])
    v.bevel(39*s,14*u,37,9,7,35,2,C.shadow)
    v.block(39*s,18*u,38,3,2,21,C.slate)
    for(let k=0;k<3;k++) v.block(39*s,19*u,31+4*k,3,1,2,C.warm)
  }
  for(let i=0;i<8;i++) {
    const z=1+i*5
    v.block(59*s,0,z,6,6,3,C.steel)
    v.block(62*s,0,z,1,2,3,i%5===0?C.lamp:C.cyan)
  }
  // Aft casing and raised stabiliser.
  v.bevel(27*s,0,60,27,27,28,7,C.iron)
  v.bevel(27*s,0,63,29,29,8,8,C.hull)
  v.bevel(27*s,0,71,24,23,6,6,C.dark)
  section(C.hull,[[26,22,19,8,7,2],[52,22,23,9,16,3],[63,22,16,8,23,3],[68,22,10,7,9,2]])
  section(C.orange,[[46,22,23,10,15,3],[52,22,23,10,17,3]])
  v.block(s*26,20,46,2,3,15,C.slate)
  v.block(s*26,21,48,2,1,7,C.ice)
  for(const [x,y,z] of mounts) {
    v.bevel(x*s,y-6,z,18,7,20,3,C.dark)
    v.bevel(x*s,y-4,z,14,3,14,1,C.iron)
    v.block(x*s,y-2,z,10,2,10,C.black)
  }
}

function hull() {
  const v=new Vox()
  v.loft(C.dark,[[-72,0,0,22,16,5],[-35,0,0,48,36,10],[-7,0,0,60,44,11],[44,0,0,62,42,9],[74,0,0,36,31,7]])
  v.bevel(0,0,-72,23,16,6,4,C.iron)
  v.bevel(0,0,-75,17,10,4,3,C.black)
  v.block(0,0,-77,12,2,2,C.cyan)
  v.loft(C.hull,[[-43,0,15,15,6,2],[-20,0,20,24,9,3],[6,0,22,27,10,4],[23,0,22,27,10,4]])
  v.bevel(0,26,16,30,9,27,3,C.slate)
  v.bevel(0,30,20,24,6,25,2,C.hull)
  for(let i=-3;i<=3;i++)v.block(i*3,28,2,2,1,2,i%3===0?C.lamp:C.ice)
  for(const s of sides) {
    for(let i=0;i<6;i++)v.block(s*15,27,6+i*4,1,1,2,i%4===0?C.warm:C.ice)
    v.block(s*8,33,21,3,2,16,C.orange)
  }
  v.bevel(0,19,45,24,9,37,3,C.steel)
  for(let i=0;i<7;i++)v.block(0,24,33+i*4,18,3,2,i%3?C.iron:C.teal)
  v.loft(C.grey,[[-56,0,-15,12,8,3],[-17,0,-20,28,12,5],[24,0,-21,28,13,5],[61,0,-15,19,8,3]])
  for(let i=0;i<9;i++){
    v.bevel(0,-22,-25+i*8,29,9,4,4,C.steel)
    v.block(0,-27,-25+i*8,10,2,3,i%3===0?C.cyan:C.black)
  }
  v.bevel(0,0,68,36,35,30,8,C.steel)
  v.bevel(0,0,70,39,38,9,9,C.hull)
  v.bevel(0,0,76,35,33,4,8,C.orange)
  for(const s of sides)armour(v,s)
  return v.geometry()
}

function battery() {
  const v=new Vox()
  v.bevel(0,0,1,14,8,13,2,C.hull)
  v.bevel(0,0,-3,11,7,10,2,C.slate)
  v.block(0,3,0,6,3,8,C.orange)
  v.block(0,4,-4,4,1,2,C.ice)
  for(const s of sides) {
    v.block(7*s,0,2,2,5,8,C.steel)
    v.block(8*s,0,1,1,1,4,C.warm)
  }
  for(const [x,y] of barrels) {
    v.block(x,y,-12,2,2,14,C.iron)
    v.block(x,y,-17,2,2,2,C.orange)
    v.block(x,y,-19,2,2,2,C.black)
    v.block(x,y,-20,2,2,1,C.warm)
  }
  return v.geometry()
}

export function guard() {
  bodyGeometry??=hull()
  gunGeometry??=battery()
  const root=new Group(), guns=[]
  root.add(new Mesh(bodyGeometry,surface))
  for(const [x,y,z] of mounts) for(const s of sides) {
    const gun=new Mesh(gunGeometry,surface)
    gun.position.set(x*s,y,z)
    gun.userData.muzzles=barrels.map(([bx,by])=>V(bx,by,-20))
    guns.push(gun)
    root.add(gun)
  }
  const engines=[drive(root,0,0,83,26,24,88,2),...sides.map(s=>drive(root,27*s,0,74,18,16,58,6+s))]
  function update(t,boost=0) {
    engines.forEach(jet=>jet(t,boost))
  }
  return {root,guns,update}
}
