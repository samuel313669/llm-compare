import * as T from '../vendor/three.js'
import {DURATION,mod} from './common.js'
import {resetLighting} from './surface.js'
import {sky} from './sky.js'
import {field} from './field.js'
import {fleet} from './fleet.js'
import {combat} from './combat.js'
import {shields,throttle} from './shields.js'
import {bridge} from './bridge.js'
import {reactor} from './reactor.js'
import {conduit} from './conduit.js'
import {hangar} from './hangar.js'
import {optics} from './optics.js'
import {aim} from './tour.js'

const renderer=new T.WebGLRenderer({antialias:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
document.body.appendChild(renderer.domElement)
renderer.setSize(innerWidth,innerHeight,false)
const camera=new T.PerspectiveCamera(43,innerWidth/innerHeight,.62,15000)
const scene=new T.Scene()
const rocks=field(), ships=fleet(), battle=combat(ships,rocks), protection=shields(ships)
const rooms={bridge:bridge(),reactor:reactor(),conduit:conduit(),hangar:hangar()}
scene.add(sky(),rocks.root,ships.root,battle.root)
for(const room of Object.values(rooms))scene.add(room.root)
const lens=optics(renderer,scene,camera)

function render(time) {
  const t=mod(time,DURATION)
  const room=rooms[aim(camera,t)]
  resetLighting(t,room?1:0)
  for(const r of Object.values(rooms))r.root.visible=r===room
  ships.root.visible=rocks.root.visible=battle.root.visible=!room
  if(room) {
    room.update(t)
  } else {
    ships.update(t,i=>throttle(t,i))
    const localTime=rocks.update(t,throttle(t))
    battle.update(localTime)
    protection.update(t)
  }
  lens.render()
}

// Both presentation modes use exactly the same analytic scene and camera.
let clock=0, start=0, raf=0, exporting=false, rate=60, frames=0
function paint(time,complete=false) {
  clock=time
  render(time)
  if(complete)renderer.getContext().finish()
}
function tick() {
  if(exporting)return
  paint(mod((performance.now()-start)/1000,DURATION))
  raf=requestAnimationFrame(tick)
}
function play() {
  cancelAnimationFrame(raf)
  exporting=false
  start=performance.now()-clock*1000
  raf=requestAnimationFrame(tick)
}
window.addEventListener('resize',()=>{
  if(innerWidth<=0||innerHeight<=0)return
  camera.aspect=innerWidth/innerHeight
  lens.size(innerWidth,innerHeight)
  paint(clock,exporting)
})
paint(0,true)
window.videoExport={
  runs:['tour'],
  async begin(runId,{fps=60}={}) {
    if(runId!=='tour')throw new RangeError('Unknown run')
    if(!Number.isFinite(fps)||fps<=0)throw new RangeError('Invalid fps')
    cancelAnimationFrame(raf)
    exporting=true
    rate=fps
    frames=Math.round(DURATION*rate)
    paint(0,true)
    return {frames}
  },
  async frame(i) {
    if(!exporting)throw new Error('Call begin before frame')
    if(!Number.isInteger(i)||i<0||i>=frames)throw new RangeError('Frame outside tour')
    paint(i/rate,true)
  },
  end(){ if(exporting)play() }
}
play()
