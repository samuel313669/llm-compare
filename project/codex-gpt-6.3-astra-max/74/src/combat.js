import * as T from '../vendor/three.js'
import {V,rng,smooth,TAU,mix,clamp,envelope,mod} from './common.js'
import {light} from './surface.js'
import {Radiance} from './radiance.js'
import {muzzle} from './flagship.js'
import {targets,center} from './field.js'
import {fractures} from './fracture.js'

const aqua=[.015,.72,1.7], ice=[.54,1.32,1.8], fire=[1.92,.29,.037], sun=[1.7,.87,.22]
const axis=V(0,0,-1), zero=new T.Quaternion()
const fronts=[48.96,53.6,56.8,62.5,63.2,54.1]

function primary(t,fx) {
  const charge=envelope(44.55,47.48,49.89,50.35,t)
  if(!charge)return
  for(let i=0;i<8;i++){
    const k=envelope(44.55+i*.23,45.07+i*.23,49.62+i*.047,49.89+i*.08,t)
    const p=V(0,56-i*2,-223-32*i)
    fx.glow(p,29,aqua,k*2.2)
    fx.line(p,p.clone().add(V(0,0,-23)),10,ice,k*1.6)
  }
  const core=muzzle.clone().add(V(0,0,-22))
  const pulse=1+.054*Math.sin(t*39)
  const r=84*charge*pulse
  fx.glow(core,r*1.48,aqua,3.2*charge,2.9)
  fx.glow(core,r*.86,ice,5*charge)
  light(3,core,194,0x16dfff,12*charge)
  light(4,V(5,83,-342),176,0x08daff,charge*3)
  for(let i=0;i<3;i++){
    const f=mod(t*1.85+i/3,1)
    fx.ring(core.clone().add(V(0,0,-53*f)),axis,charge*(29+60*f),3-f,aqua,1.6*charge*(1-f))
  }
  for(let i=0;i<59;i++){
    const f=mod(t*1.2+i*.382,1), a=i*13.256+t*1.56
    const radial=V(Math.cos(a),Math.sin(a),-.5+.46*Math.sin(i))
    const p=core.clone().addScaledVector(radial,26+f*84)
    fx.line(p,p.clone().addScaledVector(radial,12),2,aqua,charge*(1-f)*1.5,.12)
  }
  if(t<47.32)return
  const target=center(0,t), end=muzzle.clone().lerp(target,smooth(47.32,47.74,t))
  const fade=1-smooth(49.94,50.35,t)
  const start=muzzle.clone().lerp(target,smooth(50.09,50.42,t))
  const width=pulse*(1-.81*smooth(49.89,50.32,t))*(1+.56*Math.exp(-((t-47.53)**2)/.008))
  fx.line(start,end,128*width,aqua,.46*fade)
  fx.line(start,end,56*width,aqua,2.6*fade)
  fx.line(start,end,27*width,[1.15,1.7,1.7],5*fade)
  for(let i=0;i<58;i++) {
    const a=i*2.4+t*1.4,rad=(17+i%15)*width
    const p=start.clone().lerp(end,mod(1.5*t+i*.38197,1))
    p.add(V(Math.cos(a)*rad,Math.sin(a)*rad,0))
    fx.line(p,p.clone().lerp(end,.14),1.4,ice,fade*1.9,.15)
  }
}

function shotTarget(index,t,s) {
  const r=targets[index][3]
  return center(index,t).add(V(.33*r*Math.sin(s*2.4),.35*r*Math.cos(s*1.6),.71*r))
}
function batteries(fleet) {
  const groups=[], shots=[]
  function setup(mount,id,pulse,index) {
    const muzzles=pulse?[V(-8,17,-51),V(8,17,-51)]:mount.userData.muzzles
    const n=pulse?9:23
    const start=pulse?(index===5?51.57:50.28)+.126*(id%4):54.32+id*.056
    const flight=pulse?1.02:.58
    function aim(t) {
      const origin=mount.position.clone().applyMatrix4(mount.parent.matrixWorld)
      const local=center(index,t+flight).sub(origin).normalize().transformDirection(mount.parent.matrixWorld.clone().invert())
      const q=new T.Quaternion().setFromUnitVectors(axis,local)
      mount.quaternion.slerpQuaternions(zero,q,envelope(start-.9,start-.17,start+(pulse?3.4:2.78),start+4,t))
      mount.updateMatrixWorld()
    }
    groups.push(aim)
    for(let i=0;i<n;i++){
      const time=start+(pulse?(i%3)*.19+Math.floor(i/3)*1.12:i*.121)
      fleet.update(time)
      aim(time)
      const end=time+flight
      const barrel=muzzles[i%muzzles.length]
      const p=barrel.clone().applyMatrix4(mount.matrixWorld)
      const q=shotTarget(index,end,i+17*id)
      shots.push({time,end,p,q,pulse,mount,barrel,id,index})
    }
  }
  fleet.flag.turrets.forEach((gun,i)=>setup(gun,i,true,i<4?5:1))
  fleet.escorts[0].guns.forEach((gun,i)=>setup(gun,i,false,2))
  return function update(t,fx,impact) {
    groups.forEach(fn=>fn(t))
    if(t<49.85||t>58.7)return
    let max=0
    for(const {time,end,p,q,pulse,mount,barrel,id,index} of shots){
      if(t<time-.21||t>end+.46)continue
      const k=envelope(time-(pulse?.16:.025),time,time+.03,time+(pulse?.14:.083),t)
      const color=pulse?aqua:sun
      if(k>0){
        const tip=barrel.clone().applyMatrix4(mount.matrixWorld)
        fx.glow(tip,pulse?35:17,color,3*k,1.5)
        if(k>max){
          max=k
          light(4,tip,pulse?92:55,pulse?0x16beff:0xff9d29,6*k)
        }
      }
      const f=clamp((t-time)/(end-time))
      if(t>time&&t<end+.063) {
        const head=p.clone().lerp(q,f)
        const tail=p.clone().lerp(q,clamp((t-time-(pulse?.094:.053))/(end-time)))
        fx.line(head,tail,pulse?13:3.24,color,pulse?2.1:3.2,pulse?.51:1.8)
        fx.line(head,tail,pulse?4.8:1.6,pulse?ice:sun,2,.31)
        fx.glow(head,pulse?19:4,color,2.3)
      }
      if(t>end)impact(q.clone().add(V(0,0,(t-end)*25)),t-end,pulse?31:14,id+time,pulse?10:4,.36)
    }
  }
}

function ordnance(fleet,root) {
  const launches=[]
  for(const [shipId,target] of [[18,3],[19,4]]) {
    const racks=fleet.escorts[shipId].racks
    for(let i=0;i<8;i++){
      const slot=racks[(i%2)*4+Math.floor(i/2)]
      const time=57.54+i*.26+(shipId-18)*.84
      const end=(shipId===18?61:61.97)+i*(shipId===18?.31:.24)
      fleet.update(time)
      const origin=slot.getWorldPosition(V()), forward=axis.clone().transformDirection(slot.matrixWorld)
      const final=shotTarget(target,end,i)
      const flare=V((i%2===0?-1:1)*(98+12*i),69+46*(i%4),0)
      const path=f=>{
        const k=clamp(f)
        const u=.38*k+.62*k*k
        const p=origin.clone().addScaledVector(forward,225*k*(1-k))
        return p.lerp(final,u).addScaledVector(flare,Math.sin(k*Math.PI)*smooth(0,.29,k))
      }
      const shell=slot.clone()
      root.add(shell)
      launches.push({shell,slot,time,end,path,final,i})
    }
  }
  return function update(t,fx,impact) {
    for(const {shell,slot,time,end,path,final,i} of launches) {
      shell.visible=t>=time&&t<end
      slot.visible=t<time
      if(t<time||t>end+1.6)continue
      const f=(t-time)/(end-time)
      const head=path(f)
      const dir=path(f+.001).sub(path(f-.001)).normalize()
      const fireUp=smooth(.12,.31,t-time)
      if(shell.visible) {
        shell.position.copy(head)
        shell.quaternion.setFromUnitVectors(axis,dir)
        const tail=head.clone().addScaledVector(dir,-7)
        fx.glow(tail,24,fire,fireUp*3,1.6)
        fx.line(tail,tail.clone().addScaledVector(dir,-39),6,sun,fireUp*4,.3)
      }
      if(t>time && t<time+.3) {
        const opening=path(0)
        fx.glow(opening,19,fire,2*(1-smooth(.05,.3,t-time)))
        light(4,opening,54,0xff6228,5*(1-smooth(.05,.3,t-time)))
      }
      const start=Math.max(.023,f-.55)
      const last=Math.min(1,f-.009)
      if(last>start){
        let prev=path(start)
        for(let j=1;j<=32;j++) {
          const k=mix(start,last,j/32), pt=path(k), age=f-k
          const life=(1-smooth(0,.55,age))*fireUp
          fx.line(prev,pt,3+age*16,fire,life*1.48)
          fx.line(prev,pt,1.7+age*2,sun,life*2.57)
          if(j%2===0)fx.line(pt,pt,9+age*26,[.27,.18,.15],life*.33,9+age*26,3)
          prev=pt
        }
      }
      if(t>=end)impact(final.clone().add(V(0,0,25*(t-end))),t-end,94,i+time,48,1.13)
    }
  }
}

export function combat(fleet,field) {
  const root=new T.Group(), fx=new Radiance(6800)
  const split=fractures(field)
  const fireGuns=batteries(fleet), missiles=ordnance(fleet,root)
  root.add(fx.root)
  let flash=0
  function impact(p,age,size,seed,count,life) {
    const u=age/life
    if(u<0||u>=1)return
    const rand=rng(Math.floor(seed*4191))
    const k=1-smooth(.035,.89,u)
    const b=size*(.57+2.2*Math.sqrt(u))
    fx.glow(p,b,fire,k*4,2)
    fx.glow(p,b*.52,sun,k*2)
    if(size>50)fx.ring(p,V(.31,.37,1).normalize(),b*.68,4*k+1,fire,k*.78)
    if(size*k>flash){
      flash=size*k
      light(5,p.clone().add(V(0,0,7)),size*2.76,0xff6d22,14*k)
    }
    for(let j=0;j<count;j++) {
      const a=rand()*TAU
      const r=size*(.4+rand()*1.7)
      const d=V(Math.cos(a),Math.sin(a),rand()*1.4-.2)
      const q=p.clone().addScaledVector(d,r*Math.sqrt(u))
      const length=size*(.035+rand()*.18)
      fx.line(q,q.clone().addScaledVector(d,-length),size*.022+1,j%4?fire:sun,(1-u)*3,.12)
      if(j%5===0)fx.line(q,q,b*.5,[.33,.14,.06],(1-u)*.23,b*.5,3)
    }
  }
  function update(t){
    fx.begin()
    flash=0
    split(t)
    fireGuns(t,fx,impact)
    missiles(t,fx,impact)
    primary(t,fx)
    if(t>47.7&&t<50.64) {
      const p=shotTarget(0,t,0)
      p.y=0; p.z+=31
      const k=envelope(47.7,47.88,50.08,50.64,t)
      light(6,p,325,0x28ccff,13*k)
      fx.glow(p,164,aqua,k*3.6,2.7)
      for(let j=0;j<5;j++)impact(p,mod(t+j*.144,.72),62,537+j,19,.74)
    }
    fronts.forEach((time,i)=>{
      const r=targets[i][3]
      impact(center(i,t),t-time,r*1.5,33+i,112,2.1)
    })
    fx.end()
  }
  return {root,update,fx}
}
