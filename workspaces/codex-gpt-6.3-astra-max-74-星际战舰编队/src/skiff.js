import { Group, Mesh } from '../vendor/three.js'
import { C } from './common.js'
import { Vox } from './voxel.js'
import { surface } from './surface.js'
import { drive } from './drives.js'

// The fork stays open for the first seven cells. Reflect the actual cell
// intervals around x = 0 so the one-cell inlays line up on both blades.
function airframe(parked) {
  const v=new Vox()
  function pair(x,y,z,w,h,d,c) {
    v.box(x,y,z,w,h,d,c).box(-x-w,y,z,w,h,d,c)
  }

  // Keel, recessed windscreen and the collar behind the glass.
  v.bevel(0,0,2,8,6,14,1,C.dark)
  v.box(-2,-2,-8,4,4,20,C.steel)
  v.box(-1,-1,-8,2,1,1,C.ice)
  v.box(-2,-4,-3,4,2,10,C.grey)
  v.box(-1,-4,-1,2,1,6,C.slate)
  v.box(-2,1,-7,4,1,3,C.hull)
  v.box(-1,2,-5,2,1,2,C.teal)
  v.box(-2,2,-3,4,1,7,C.glass)
  v.box(-1,3,-1,2,1,4,C.glass)
  v.box(-2,2,4,4,2,2,C.black)
  v.box(-2,3,5,4,1,1,C.orange)
  v.box(-2,2,6,4,1,4,C.iron)
  for(const z of [6,8,10]) v.box(-1,2,z,2,1,1,C.black)
  v.box(-1,0,11,2,1,1,C.blue)

  pair(2,-1,-15,2,2,4,C.orange)
  pair(2,-1,-12,3,2,5,C.white)
  pair(2,-2,-8,4,4,9,C.hull)
  pair(2,-1,-14,1,1,6,C.cyan)
  pair(4,-1,-10,1,1,3,C.steel)
  pair(3,1,-10,2,1,4,C.white)
  pair(5,-1,-7,1,2,10,C.slate)
  pair(5,0,-5,1,1,3,C.teal)
  pair(2,2,-5,2,1,10,C.white)
  pair(2,3,0,1,1,5,C.hull)
  pair(3,2,-2,1,1,2,C.orange)
  pair(2,2,-3,1,1,2,C.orange)

  // Swept armour over the engine pods, with a stepped chevron.
  pair(2,-2,1,4,4,12,C.dark)
  pair(3,-3,4,2,1,7,C.iron)
  for(let x=3;x<=8;x++) {
    const z=2*x-10, top=x<6?2:1
    pair(x,-1,z,1,top+1,11-z,C.hull)
    pair(x,top-1,z,1,1,2,C.white)
    pair(x,top-1,z+2,1,1,2,C.orange)
    pair(x,-1,z+2,1,1,2,C.red)
  }
  pair(8,0,6,1,1,1,C.warm)
  pair(7,-1,11,1,2,2,C.steel)
  pair(6,1,6,1,1,6,C.grey)
  pair(6,2,8,1,1,5,C.white)
  pair(6,3,10,1,1,3,C.orange)
  pair(2,2,6,2,1,4,C.white)
  pair(2,1,10,4,1,2,C.shadow)
  pair(3,1,11,2,1,1,C.cyan)
  if(parked) {
    pair(2,-2,13,4,4,2,C.iron)
    pair(3,-1,14,2,2,1,C.void)
    pair(3,-1,13,2,2,1,C.black)
  }
  return v.geometry()
}

const geometries = new Map()
export function skiff(powered=true) {
  if(!geometries.has(powered)) geometries.set(powered,airframe(!powered))
  const ship=new Group()
  ship.add(new Mesh(geometries.get(powered),surface))
  const jets=powered ? [-4,4].map((x,i)=>drive(ship,x,0,13,4,4,14,7+i)) : []
  ship.userData.update=(t,boost=0)=>{
    for(const jet of jets) jet(t,boost)
  }
  return ship
}
