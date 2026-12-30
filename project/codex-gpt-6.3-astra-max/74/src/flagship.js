import * as T from '../vendor/three.js'
import {Vox} from './voxel.js'
import {C,V,rng,mod,TAU,smooth} from './common.js'
import {surface,light} from './surface.js'
import {drive} from './drives.js'
import {skiff} from './skiff.js'

const sides=[-1,1]
const cold=[C.steel,C.dark,C.iron,C.black,C.slate,C.shadow]
export const muzzle=V(0,0,-483)
export const port=V(174,0,69)

function spine(v) {
  v.loft(C.slate,[[-284,0,0,60,68,15],[-80,0,0,232,116,30],[152,0,0,274,145,31],
    [305,0,0,305,158,35],[457,0,0,250,121,19],[513,0,0,224,88,19]],4)
  // Armoured keel and overlapping dorsal shell.
  for(const s of sides) {
    for(let j=0;j<6;j++) {
      const z=-194+j*112, y=[46,56,67,77,83,75][j]*s, x=[64,94,128,124,114,93][j]
      v.loft(j===5?C.grey:s<0?C.shadow:C.hull,[
        [z,0,y-13*s, x*1.38,22,9],[z+26,0,y,x*1.6,28,11],[z+105,0,y,x*1.8,29,13]],3)
      v.bevel(0,y+11*s,z+55,26,9,98,3,C.steel)
      v.block(0,y+16*s,z+55,7,3,88,C.dark)
      for(let k=0;k<5;k++) v.block(0,y+16*s,z+24+k*6,5,3,3,C.warm)
      for(const i of sides) {
        v.block(i*31,y+15*s,z+67,12,3,60,C.grey)
        v.block(i*26,y+17*s,z+75,2,1,40,C.steel)
        v.block(i*x*.57,y+14*s,z+67,6,2,78,C.orange)
      }
    }
  }
  // Raised citadel with recessed observation galleries and twin combs.
  v.loft(C.dark,[[22,0,68,50,18,6],[148,0,92,118,58,20],[282,0,97,108,80,14],[396,0,63,65,26,8]],4)
  for(let i=0;i<4;i++) {
    const y=106+i*15,z=126+i*36,w=112-i*16
    v.bevel(0,y,z+48,w,18,96,6,i===2?C.orange:C.grey)
    v.bevel(0,y+2,z+22,w+10,10,64,3,C.hull)
    v.bevel(0,y+8,z+19,w-6,6,52,1,C.black)
    for(let u=-w/2+9;u<w/2-5;u+=7) v.block(u,y+8,z-7,5,2,2,C.ice)
    for(const s of sides) for(let k=0;k<6;k++)v.block(s*(w/2-3),y+8,z+5+6*k,2,2,4,k%3?C.cyan:C.warm)
  }
  for(const s of sides) {
    v.bevel(s*18,166,272,16,12,59,4,C.hull)
    for(let j=0;j<4;j++) {
      const y=185-j*6
      v.block(s*18,(150+y)/2,269+j*6,4,y-150,4,C.steel)
      v.block(s*18,y,269+j*6,2,2,2,j?C.ice:C.ruby)
    }
    for(let k=0;k<8;k++){
      v.block(s*(48-k*2),120+k*3,209+k*9,8,8,14,C.steel)
      v.block(s*(52-k*2),120+k*3,209+k*9,2,1,8,k%2?C.warm:C.cyan)
    }
    v.loft(C.hull,[[235,s*71,80,18,10,3],[343,s*78,105,26,60,6],[388,s*83,111,19,69,7],[403,s*84,88,15,39,4]],3)
    v.loft(C.orange,[[323,s*76,115,26,22,4],[347,s*79,127,27,23,3]],2)
  }
}

function accelerator(v) {
  v.loft(C.dark,[[-467,0,0,58,55,15],[-362,0,0,74,76,19],[-220,0,0,104,92,26],[-130,0,0,134,106,33]],3)
  for(let j=0;j<8;j++) {
    const z=-447+j*32, r=37+j*2
    v.bevel(0,0,z,2*r,2*r,21,r*.55,j%3===0?C.grey:C.iron)
    v.bevel(0,0,z-8,2*r+4,2*r+4,5,r*.55,C.steel)
    v.bevel(0,0,z-11,2*r-6,2*r-6,3,r*.55,C.cyan)
    for(const s of sides) {
      v.block(0,s*(r+2),z,19,6,29,C.black)
      v.block(0,s*(r+5),z,8,2,22,C.teal)
      v.block(s*(r+2),0,z,7,18,31,C.black)
    }
  }
  for(const [z,r,d,w,c] of [[-456,47,16,11,C.hull],[-467,46,7,5,C.orange],[-473,43,5,7,C.steel],[-477,41,4,6,C.hull],[-481,39,4,3,C.edge]]) {
    v.ringZ(0,0,z,2*r,2*r,d,w,r*.56,c)
  }
  v.bevel(0,0,-460,63,63,10,18,C.teal)
  v.bevel(0,0,-466,50,50,5,15,C.cyan)
  v.bevel(0,0,-469,34,34,3,9,C.ice)
  for(const s of sides) {
    v.block(0,s*33,-470,12,12,26,C.dark)
    v.block(0,s*33,-483,6,6,1,C.cyan)
  }
}

function blade(v,s) {
  const section=(color,stations)=>v.loft(color,stations.map(([z,x,y,w,h,r])=>[z,s*x,y,w,h,r]),3)
  section(C.dark,[[-539,58,0,19,31,6],[-475,69,0,45,66,10],[-204,88,0,81,92,16],[-56,99,0,97,98,21]])
  // Burnt orange leading blade, with a continuous exposed channel between its two leaves.
  for(const u of sides) {
    section(u>0?C.hull:C.grey,[[-552,54,12*u,16,12,4],[-495,66,23*u,43,30,11],[-437,75,28*u,56,39,13],
      [-313,87,33*u,64,47,16],[-231,87,35*u,68,52,20]])
    section(C.orange,[[-488,68,u*24,48,36,10],[-455,72,u*26,56,39,12]])
    section(C.red,[[-448,73,27*u,57,40,12],[-442,74,28*u,58,40,12]])
    section(C.white,[[-348,82,u*35,24,14,5],[-265,84,51*u,36,29,9],[-112,87,52*u,61,34,12],
      [-48,99,40*u,59,17,6]])
    section(C.steel,[[-404,83,42*u,15,7,2],[-252,93,61*u,16,13,4]])
    for(let i=0;i<7;i++)v.block(86*s,(51+i*1.7)*u,-374+13*i,7,4,8,C.shadow)
  }
  for(let i=0;i<15;i++) {
    const z=-516+22*i, x=81+Math.min(43,i*4.6)
    v.block(s*(x-6),0,z,10,31,12,i%3?C.iron:C.black)
    v.block(s*x,0,z,6,14,17,C.slate)
    v.block(s*(x+3),0,z,2,4,11,i%4===0?C.warm:C.cyan)
  }
  section(C.hull,[[-318,120,-4,14,13,5],[-267,122,-2,36,42,12],[-122,131,0,43,72,13],[-71,121,0,41,64,14]])
  v.block(s*143,0,-202,4,9,73,C.steel)
  v.block(s*146,0,-206,2,3,55,C.orange)
  for(let j=0;j<19;j++){
    v.block(s*145,-6,-230+4*j,7,2,3,C.dark)
    v.block(s*148,-6,-230+4*j,1,1,j%5===0?2:1,j%4?C.ice:C.warm)
  }
  for(let j=0;j<2;j++)for(let k=-5;k<=5;k++){
    v.block(s*149,k*2,-148+12*j+Math.abs(k)*2,9,2,6,j?C.steel:C.orange)
  }
  for(let j=0;j<20;j++) {
    const x=64+Math.min(j,14)*1.6
    const z=-444+9*j
    const h=46+Math.round(j*.82)
    v.block(s*x,h,z,5,3,7,C.iron)
    v.block(s*x,h+1,z,3,2,4,j%5?C.slate:C.warm)
  }
}

function flank(v,s,rand) {
  const x=s*141
  v.bevel(x,0,82,60,108,360,23,C.dark)
  for(const u of sides) {
    for(let j=0;j<4;j++) {
      const z=-127+j*103, w=[65,80,82,72][j], h=u*(43+(j>0?5:0))
      v.loft(j===3?C.grey:u===1?C.hull:C.grey,[
        [z,s*123,h-7*u,w-32,22,7],[z+30,x,h,w,42,14],[z+93,x,h,w+5,47,14]],3)
      v.bevel(s*142,h+20*u,z+61,w*.55,12,65,4,C.grey)
      v.block(s*158,h+26*u,z+62,9,3,51,C.steel)
      for(let k=0;k<6;k++)v.block(s*159,h+28*u,z+41+k*7,7,3,4,k===0?C.warm:C.iron)
      if(j===1 || j===3)for(let k=0;k<7;k++)v.block(s*(122+k*6),h+24*u,z+47+k*3,6,8,22,C.orange)
      for(let k=0;k<5;k++)v.block(s*182,h,z+47+8*k,4,9,5,C.steel)
      v.block(s*181,h-6*u,z+66,7,3,54,C.slate)
      for(let k=0;k<16;k++) {
        v.block(s*185,h-6*u,z+44+3*k,2,1,rand()>.64?2:1,rand()<.33?C.warm:C.ice)
      }
      for(let k=0;k<6;k++){
        v.block(s*179,h+9*u,z+36+3*k,3,3,1,C.shadow)
        v.block(s*174,h+15*u,z+72+k*3,3,1,1,C.steel)
      }
    }
  }
  // Inset docking aperture. Carve all the way back into the primary hull.
  v.box(s>0?56:-196,-23,1,140,46,136,0)
  for(let k=0;k<6;k++) {
    const X=s*(61+k*21)
    for(const u of sides) {
      v.block(X,22*u,69,9,5,136,C.iron)
      v.block(X+2*s,19*u,69,3,2,123,u>0?C.lamp:C.cyan)
      v.block(X,0,69+66*u,9,46,7,C.edge)
    }
    if(k<3)v.block(X,-18,95,18,9,27,C.steel)
  }
  for(const u of sides) {
    v.block(s*174,u*26,69,15,9,149,C.orange)
    v.block(s*181,u*24,69,2,3,132,C.lamp)
    v.block(s*172,0,69+70*u,20,48,11,C.hull)
    for(let k=0;k<7;k++)v.block(s*184,k*6-18,69+70*u,4,4,7,C.warm)
  }
  // Service trench: irregular runs of pipe, cross ties, bridgework and cabin lights.
  for(const z0 of [-120,150,265,383]) {
    for(let j=0;j<29;j++) {
      const z=z0+rand()*90, y=Math.floor(rand()*27)-13, w=4+rand()*11
      v.block(s*(168+rand()*5),y,z,w,2+rand()*7,4+rand()*26,cold[Math.floor(rand()*6)])
    }
    for(let j=0;j<16;j++)v.block(s*178,-9+Math.floor(rand()*2)*10,z0+j*6,2,2,2+rand()*3,rand()<.35?C.warm:C.ice)
  }
  for(let k=0;k<13;k++) {
    const z=-90+k*39
    v.bevel(s*94,-62,z,82,37,22,9,C.steel)
    v.bevel(s*98,-73,z,64,24,15,8,k%3===0?C.hull:C.iron)
    v.block(s*88,-86,z,14,3,5,k%3?C.dark:C.warm)
  }
}

function nacelle(v,s) {
  const side=(color,stations)=>v.loft(color,stations.map(([z,x,y,w,h,r])=>[z,s*x,y,w,h,r]),3)
  side(C.steel,[[162,148,0,64,74,21],[257,163,0,105,107,26],[402,165,0,132,115,32],[478,161,0,114,84,24],[518,179,0,88,81,20]])
  side(C.dark,[[118,198,0,18,23,8],[247,207,0,57,74,16],[433,205,0,81,109,21],[509,189,0,83,81,23]])
  for (const u of sides) {
    side(u>0?C.hull:C.grey,[[121,200,u*13,18,19,6],[196,204,u*24,54,42,11],[312,210,u*35,73,54,12],
      [399,210,u*39,75,49,15],[468,205,u*34,76,42,12],[502,186,u*29,74,37,12]])
    side(C.orange,[[303,210,u*35,77,55,12],[343,211,u*38,80,57,13]])
    side(C.red,[[352,211,u*39,80,55,13],[360,211,u*39,80,55,13]])
    for(let j=0;j<7;j++) {
      v.bevel(s*207,61*u,375+j*11,28,13,8,4,C.steel)
      v.block(s*207,68*u,375+j*11,22,3,3,j%3?C.black:C.cyan)
    }
    side(C.grey,[[224,233,u*9,14,10,3],[361,251,u*14,29,22,6],[460,259,u*20,23,30,9],[482,252,u*14,18,19,6]])
  }
  for(let i=0;i<13;i++) {
    v.block(s*244,0,269+14*i,17,12,10,C.iron)
    v.block(s*253,0,269+14*i,3,5,7,i%4===0?C.warm:C.cyan)
  }
  v.bevel(s*185,0,485,93,92,72,23,C.iron)
  v.bevel(s*185,0,514,88,87,21,19,C.hull)
}

function turret() {
  const v=new Vox()
  v.bevel(0,3,0,39,9,37,4,C.dark)
  v.bevel(0,7,0,34,7,34,3,C.iron)
  v.bevel(0,14,3,29,16,32,5,C.hull)
  v.block(0,16,-5,12,15,27,C.slate)
  for(const s of sides) {
    v.bevel(s*8,17,-21,9,12,28,3,C.steel)
    v.bevel(s*8,17,-36,10,10,10,2,C.orange)
    v.bevel(s*8,17,-44,8,8,11,2,C.dark)
    v.block(s*8,17,-50,6,5,2,C.cyan)
    v.block(s*15,14,3,4,8,17,C.grey)
    v.block(s*17,16,7,2,2,7,C.warm)
    v.block(s*9,22,10,5,2,13,C.grey)
    for(let k=0;k<4;k++)v.block(s*9,23,5+k*3,4,2,1,C.dark)
    v.block(s*8,23,-17,3,1,23,C.blue)
  }
  return v.mesh(surface)
}

export function flagship() {
  const root=new T.Group(), v=new Vox(), rand=rng(173)
  spine(v); accelerator(v)
  const motors=[[0,0,526,68,56,288]]
  for (const s of sides) {
    blade(v,s); flank(v,s,rand); nacelle(v,s)
    for(const [x,y,z,w,h,d] of [[0,0,514,94,89,24],[76,0,513,84,75,68],[58,49,495,49,46,73],[58,-49,495,49,46,73]]) {
      if(!x && s===1)continue
      v.bevel(s*x,y,z,w,h,d,h*.24,C.steel)
      v.ringZ(s*x,y,z+d/2-10,w+6,h+5,10,6,h*.24,C.grey)
      v.bevel(s*x,y,z+d/2-7,w-7,h-6,14,h*.23,C.dark)
    }
    motors.push([s*76,0,547,56,50,236],[s*185,0,524,68,56,251],[s*58,49,532,36,32,147],[s*58,-49,532,36,32,147])
  }
  const proto=turret(), turrets=[]
  for (const s of sides)for(const [x,y,z] of [[88,68,-201],[134,75,-52],[134,76,148],[211,59,287]]) {
    v.bevel(s*x,y-9,z,48,21,52,8,C.slate)
    const mount=proto.clone()
    root.add(mount)
    mount.position.set(s*x,y,z)
    turrets.push(mount)
  }
  const body=v.mesh(surface)
  root.add(body)
  const engines=motors.map(([x,y,z,w,h,l],i)=>drive(root,x,y,z,w,h,l,i))
  const boats=[]
  for(const s of sides) {
    for(let i=0;i<4;i++) {
      const boat=skiff(i!==3)
      root.add(boat)
      const path=new T.CatmullRomCurve3([
        [82,2,51],[192,2,51],[238,5,24],[239,20,-125],[173,40,-288],[175,71,-447],[191,116,-389],
        [215,122,-132],[281,84,162],[326,43,442],[320,10,541],[306,-45,424],[302,-53,206],
        [256,-13,119],[196,3,94],[83,3,94],[75,2,66]
      ].map(([x,y,z])=>V(x*s,y,z)),true)
      boats.push(t=>{
        if(i===3) { boat.position.set(s*99,-11,107); boat.rotation.y=-s*Math.PI/2; return }
        const f=mod(t/26+[0,.363,.92][i],1)
        boat.position.copy(path.getPointAt(f))
        boat.lookAt(path.getPointAt(mod(f-.002,1)))
        boat.rotateZ(.26*Math.sin(f*TAU*4)*s)
        boat.userData.update(t)
      })
    }
  }
  function update(t,boost=0) {
    engines.forEach(fn=>fn(t,boost))
    boats.forEach(fn=>fn(t))
    light(0,V(0,0,573),186,0x34ceff,3+6*boost)
    light(1,V(186,0,548),134,0x38cfff,3+5*boost)
    light(2,V(161,1,64),102,0xff9554,4.5)
    light(3,V(0,0,-495),113,0x00ccff,3.2)
  }
  return {root,turrets,body,engines,update}
}
