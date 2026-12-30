import * as T from '../vendor/three.js'
import {flagship} from './flagship.js'
import {guard} from './guard.js'
import {lancer} from './lancer.js'
import {envelope,V,TAU,DURATION} from './common.js'

// Positions are in the convoy frame. The entire scene shares the flagship's
// forward velocity. Wider gaps open on the firing side several seconds early.
const close=[
  [429,36,-288],[-373,126,-347],[321,-253,40],[-447,15,2],
  [462,166,381],[-362,191,394],[38,-193,683],[-206,125,772],
  [365,-66,775],[-551,-188,641],[605,18,1035],[-81,357,1127],
  [-733,67,1007],[117,-298,1138],[-350,-23,1364],[469,251,1460],
  [-948,-208,1450],[25,63,1784]
]
const forward=[
  [376,92,-699],[-222,24,-698],[71,236,-1019],[-536,301,-484],
  [755,-43,-565],[-104,-278,-697],[948,244,-190],[-976,21,-458],
  [-833,-368,89],[715,-237,230],[-635,306,402],[1042,317,686],
  [-1266,-166,827],[867,-109,982],[-1012,195,1190],[222,-510,-296],
  [-375,-353,437],[113,-195,1644]
]

export function fleet() {
  const root=new T.Group(), flag=flagship()
  const escorts=close.concat(forward).map(([x,y,z],i)=>{
    const kind=i<close.length?'guard':'lancer'
    const ship=kind==='guard'?guard():lancer()
    const home=V(x,y,z)
    ship.root.name=kind+'-'+i
    root.add(ship.root)
    return {...ship,home,kind}
  })
  root.add(flag.root)
  const all=[flag,...escorts]
  function update(t,throttle=()=>0) {
    flag.update(t,throttle(0))
    const phase=t*TAU/DURATION
    escorts.forEach(({home,root,update,kind},i)=>{
      const {x,y,z}=home
      const a=phase*3+i*3.147, b=phase*2+i*2.4
      const open=envelope(40+i%4*.5,47+i%3,61+i%3,69,t)
      const boost=throttle(i+1)
      root.position.set(
        x+Math.sign(x)*(open*(kind==='lancer'?101:67)+Math.sin(b)*12),
        y+Math.cos(a)*9+open*27*Math.sign(y),
        z+Math.sin(phase*2+4*i)*16-boost*(36+9*(i%6))
      )
      root.rotation.set(.017*Math.cos(b),.024*Math.sin(a)-Math.sign(x)*open*.035,.033*Math.sin(b))
      update(t,boost)
    })
    root.updateMatrixWorld()
  }
  return {root,flag,escorts,all,update}
}
