import * as T from '../vendor/three.js'
import {stone} from './stone.js'
import {V,rng,DURATION,clamp} from './common.js'
import {debris} from './sky.js'

const integral=x=>x*x*x*(1-x*.5)
// Integral of the cruise/acceleration profile. Exactly one dust period per lap.
export function distance(t) {
  const extra=2150/9
  if(t>DURATION)return 4100+distance(t-DURATION)
  const k=clamp(t/4)
  const surge=4*(k-integral(k))+6*integral(clamp((t-68)/6))+Math.max(t-74,0)
  return 25*t+extra*surge
}
export const targets=[
  [0,0,-1540,119],[346,188,-1390,78],[628,150,-1290,46],
  [758,59,-1910,111],[-485,-38,-1455,82],[-286,241,-1620,52]
]
export function center(i,t) {
  const [x,y,z]=targets[i]
  return V(x,y,z+distance(t)-distance(48))
}
export function field() {
  const root=new T.Group(), dust=debris(), random=rng(702)
  root.add(dust.root)
  const rocks=targets.map(([x,y,z,r],i)=>stone(r,4673+147*i,true))
  const proto=[9,12,16,19,23,31,39].map((r,i)=>stone(r,i*7+980))
  const satellites=[]
  for(let i=0;i<65;i++){
    const [x,y,z,r]=targets[i%targets.length]
    const a=random()*6.28, d=r+68+random()*530
    const p=V(x+Math.cos(a)*d,y+Math.sin(a)*d,z-110+random()*610-305)
    if(p.length()<r+10 || (Math.abs(p.x)<130&&Math.abs(p.y)<160))continue
    const shape=proto[Math.floor(random()**2*7)].clone()
    const drift=V(random()-.5,random()-.5,random()-.5)
    satellites.push({shape,p,drift})
    root.add(shape)
  }
  rocks.forEach(rock=>root.add(rock))
  function update(t,boost=0) {
    // Recycle the old field behind the convoy while the view is below deck.
    const time=t<18?t+DURATION:t
    dust.update(distance(t),boost)
    rocks.forEach((rock,i)=>{
      rock.position.copy(center(i,time))
      rock.rotation.set(.02*time+i,.035*time+i,.009*time)
    })
    satellites.forEach(({shape,p,drift},i)=>{
      shape.position.copy(p).addScaledVector(drift,(time-48)*3)
      shape.position.z+=distance(time)-distance(48)
      shape.rotation.set(.049*time+i,.073*time+i*.5,drift.z*time*.23)
    })
    return time
  }
  return {root,rocks,update}
}
