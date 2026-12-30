import * as T from '../vendor/three.js'
import {Vox} from './voxel.js'
import {C,V,rng,TAU} from './common.js'
import {Radiance} from './radiance.js'
import {surface,light} from './surface.js'
import {guard} from './guard.js'
import {lancer} from './lancer.js'

const cyan=[.013,.8,1.4], amber=[1,.37,.06], up=V(0,1)
const sides=[-1,1]
export function dais(v,x,y,z,r,h,c) {
  for(let i=-r;i<r;i++) {
    const w=Math.min(r,Math.round(1.46*r-Math.abs(i+.5)))
    v.box(x-w,y,z+i,2*w,h,1,c)
  }
}
function consoleBank(v,x,y,z,s,rand) {
  v.block(x,y+1,z,11,2,6,C.black)
  v.block(x,y+3,z,8,4,4,C.iron)
  v.block(x,y+5,z,12,2,7,C.slate)
  v.block(x,y+6,z,14,1,6,C.grey)
  v.block(x,y+6,z,11,1,6,C.dark)
  for(let i=-4;i<=4;i+=2)v.block(x+i,y+6,z+1,1,1,2,i<1?C.cyan:C.warm)
  v.block(x+5*s,y+8,z-2,1,4,1,C.steel)
  v.block(x,y+10,z-2,12,6,1,C.black)
  v.block(x,y+10,z-2,10,4,1,C.glass)
  for(let j=0;j<3;j++){
    v.block(x-4,y+9+j,z-2,1+rand()*5,1,1,j===2?C.ice:C.teal)
    v.block(x+4,y+9+j,z-2,1,1,1,rand()>.56?C.warm:C.blue)
  }
}
export function bridge() {
  const root=new T.Group(), v=new Vox(), rand=rng(9341)
  const f=new Radiance()
  root.add(f.root)
  v.box(-69,-5,-69,138,5,138,C.dark)
  v.box(-69,62,-69,138,6,138,C.slate)
  for(let i=-6;i<=6;i++)for(let j=-6;j<=6;j++) {
    v.box(i*10-4,0,j*10-4,9,1,9,(j+i)%3?C.steel:C.slate)
  }
  for(const s of sides) {
    v.block(s*68,31,0,5,65,140,C.slate)
    v.block(s*55,6,0,26,12,138,C.dark)
    v.block(s*52,12,0,29,3,138,C.iron)
    v.block(s*39,12,0,2,1,135,C.cyan)
    v.block(s*57,28,0,19,5,138,C.steel)
    v.block(s*48,29,0,2,1,138,C.warm)
    v.block(s*62,46,0,8,29,134,C.black)
    for(let k=0;k<7;k++) {
      const z=59-k*19
      for(let j=0;j<7;j++)v.block(s*(64-j*3),46+j*2,z,6,10,5,C.iron)
      v.block(s*47,60,z,17,8,7,C.hull)
      v.block(s*36,59,z,14,3,4,C.lamp)
      v.block(s*29,58,z,4,5,7,C.orange)
      v.block(s*16,59,z,24,4,4,C.steel)
      v.block(s*59,28,z,6,56,5,C.iron)
      v.block(s*55,39,z,2,12,2,C.teal)
      v.block(s*44,21,z,3,22,5,C.slate)
      v.block(s*42,24,z,1,3,3,C.warm)
      consoleBank(v,s*32,1,z,s,rand)
      consoleBank(v,s*50,13,z-4,s,rand)
      consoleBank(v,s*56,31,z,s,rand)
    }
    v.block(s*24,1,1,1,1,123,C.warm)
    v.block(s*26,1,1,1,1,123,C.black)
    v.block(s*28,59,0,2,4,138,C.iron)
    v.block(s*20,59,0,1,2,138,C.cyan)
    for(let k=0;k<3;k++) {
      const z=38-k*34
      v.block(s*39,52,z,2,20,3,C.dark)
      v.block(s*36,43,z,22,14,2,C.steel)
      v.block(s*36,43,z,20,12,2,C.black)
      v.block(s*36,48,z+1,18,1,1,C.teal)
      v.block(s*43,48,z+1,3,1,1,C.warm)
      if((k===0&&s===1)||(k===2&&s===-1)) {
        for(let i=0;i<9;i++) {
          const h=2+Math.floor(rand()*6)
          v.block(s*(28+2*i),39+h/2,z+1,1,h,1,i%5===0?C.warm:i%3===0?C.cyan:C.teal)
        }
      } else if(k===1) {
        for(let i=0;i<6;i++) {
          v.block(s*31,40+i,z+1,3,1,1,i%3?C.teal:C.warm)
          v.block(s*37,40+i,z+1,rand()*7+1,1,1,i%3?C.teal:C.cyan)
        }
      } else {
        v.block(s*36,43,z+1,15,2,1,C.blue)
        v.block(s*38,45,z+1,4,2,1,C.cyan)
        v.block(s*36,42,z+1,10,1,1,C.ice)
        v.block(s*42,39,z+1,3,1,1,C.orange)
        v.block(s*33,39,z+1,10,1,1,C.teal)
      }
    }
    for(const x of [26,53]) {
      v.block(s*x,30,-66,4,60,6,C.iron)
      v.block(s*x,30,-62,2,52,2,C.dark)
      for(let j=0;j<7;j++) for(const u of sides)
        v.block(s*(x+j*u),53+j,-65,4,4,9,C.edge)
    }
    for(let j=0;j<9;j++)v.block(s*(61-j*2),13-j,-63,7,8,12,C.grey)
  }
  v.block(0,5,-65,137,10,9,C.iron)
  v.block(0,10,-60,121,1,2,C.lamp)
  v.block(0,58,-65,137,10,10,C.dark)
  v.block(0,55,-59,122,2,3,C.teal)
  // Nested octagonal projectors, separated by a five-storey light well.
  for(const [r,y,h,c] of [[22,1,2,C.grey],[20,3,1,C.orange],[18,4,2,C.black],[16,6,2,C.iron],
      [17,8,1,C.cyan],[18,9,2,C.slate],[16,11,1,C.hull],[15,12,1,C.black],[12,12,1,C.teal],[10,12,1,C.blue],
      [8,12,1,C.glass],[3,12,1,C.ice],[21,55,7,C.slate],[17,53,3,C.hull],[15,52,1,C.cyan],[12,48,5,C.steel],[10,48,1,C.teal],[5,47,1,C.ice]])
    dais(v,0,y,-6,r,h,c)
  for(const s of sides)for(const u of sides){
    v.block(s*14,15,-6+u*9,3,8,4,C.dark)
    v.block(s*14,19,-6+u*9,3,1,4,C.ice)
    v.block(s*13,49,-6+u*9,3,8,4,C.grey)
    v.block(s*13,45,-6+u*9,3,2,3,C.warm)
  }
  const structure=v.mesh(surface)
  root.add(structure)
  const hologram=surface.clone()
  hologram.uniforms=surface.uniforms
  hologram.transparent=true
  hologram.depthWrite=false
  hologram.blending=T.AdditiveBlending
  hologram.side=T.DoubleSide
  hologram.fragmentShader=hologram.fragmentShader.replace('fog),1.);','fog),.21+.1*sin(Q.y*8.-time*5.));')
  const map=new T.Group()
  root.add(map)
  for(let i=0;i<13;i++){
    const g=new Vox(),s=i%2?1:-1
    const z=i===0?0:Math.floor(i/2)*4-13
    if(i===0) {
      g.bevel(0,0,1,6,4,14,1,C.cyan)
      for(const side of sides) {
        g.block(side*2,0,-5,2,3,12,C.ice)
        g.block(side*4,0,4,2,2,9,C.blue)
      }
      g.block(0,2,2,3,2,6,C.ice)
    } else{
      g.block(0,0,0,1,1,5,C.cyan)
      g.block(0,0,1,3,1,2,i%3?C.ice:C.warm)
    }
    const ship=g.mesh(hologram)
    ship.position.set(i?s*(7+rand()*8):0,i?rand()*10-4:0,z)
    map.add(ship)
  }
  const fleet=[]
  for(let i=0;i<7;i++) {
    const ship=i%2?guard():lancer()
    root.add(ship.root)
    fleet.push(ship)
  }
  function update(t){
    f.begin()
    map.position.set(0,28+Math.sin(t*1.6),-6)
    map.rotation.set(.12*Math.cos(t),-t*.42,.08)
    f.root.position.copy(map.position)
    f.root.rotation.copy(map.rotation)
    for(let i=0;i<map.children.length;i++) {
      const ship=map.children[i],p=ship.position
      if(i)p.y=Math.sin(i+t*.8)*4
      f.line(p,p.clone().add(V(0,0,9)),.29,i%3?cyan:amber,1,.03)
    }
    for(let j=0;j<5;j++) {
      const y=-10+j*4.3
      f.ring(V(0,y,0),up,18-j*.5,.3,cyan,j===0?2:.51)
      const a=t*.53+j*1.44
      f.glow(V(Math.cos(a)*17,y,Math.sin(a)*17),2.2,amber,2,1.4)
    }
    f.line(V(0,-15,0),V(0,18,0),17,cyan,.08,8)
    f.glow(V(0,-14,0),15,cyan,2,2.2)
    f.glow(V(0,18,0),14,cyan,1.36)
    f.end()
    fleet.forEach((ship,i)=>{
      ship.root.position.set((i-3)*182+Math.sin(t*.27+i)*61,45+Math.cos(i*8+t*.25)*59,-350-i%3*185+(t-26)*16)
      ship.root.rotation.set(0,-1.1,.1*Math.sin(i))
      ship.update(t)
    })
    light(0,V(0,23,-6),61,0x16dffe,4.1+.3*Math.sin(t*3))
    light(1,V(0,41,-4),41,0x44adff,2)
    light(2,V(0,27,-72),99,0xffddbd,2.7)
    for(let i=0;i<4;i++) light(3+i,V(i%2?36:-36,17,i<2?29:-28),49,i<2?0x2caaff:0xff8856,2)
  }
  return {root,structure,update}
}
