import {T,bake,tick} from './art.js'
import {terrain} from './terrain.js'
import {grove} from './grove.js'
import {garden} from './garden.js'
import {buildShrine} from './shrine.js'
import {buildPond} from './pond.js'
import {buildStudio} from './studio.js'
import {afternoon} from './afternoon.js'
import {illustration} from './illustration.js'
import {controls} from './views.js'
import {seasons,weatherAt,glassChime} from './seasons.js'
import {makeExport} from './tour.js'

const canvas=document.getElementById('garden')
const renderer=new T.WebGLRenderer({canvas,antialias:false,alpha:false,preserveDrawingBuffer:true,powerPreference:'high-performance'})
renderer.info.autoReset=false
const gl=renderer.getContext(),info=gl.getExtension('WEBGL_debug_renderer_info')
const software=!!info&&/SwiftShader|llvmpipe|Software|Basic Render/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL))
const scene=new T.Scene(),camera=new T.PerspectiveCamera(31,1,.09,150)
const navigation=controls(camera,canvas)

terrain(scene)
grove(scene)
garden(scene)
buildShrine(scene)
buildPond(scene)
buildStudio(scene)
seasons(scene)
const stats=bake(scene)
const sunlight=afternoon(scene,renderer,software)
const draw=illustration(renderer,scene,camera,software)
const chime=glassChime(canvas)
function resize(){
  const ratio=Math.min(3840/innerWidth,2160/innerHeight,devicePixelRatio||1)
  const w=Math.round(ratio*innerWidth),h=Math.round(ratio*innerHeight)
  if(canvas.width!==w||canvas.height!==h)renderer.setSize(w,h,false)
  camera.aspect=innerWidth/innerHeight
  camera.updateProjectionMatrix()
}
let pending=null
function render(t,exporting=false){
  const weather=weatherAt(t,camera)
  sunlight(t,weather)
  tick(t,weather)
  if(!exporting)chime(weather)
  renderer.info.reset()
  draw()
  if(software&&!exporting){
    if(pending)gl.deleteSync(pending)
    pending=gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE,0)
    gl.flush()
  }
}
resize()
navigation.update(performance.now()/1000)
render(0)
let last=performance.now()*.001,elapsed=0
addEventListener('resize',()=>{
  resize()
  if(!exporting())navigation.update(performance.now()*.001)
})
const exporting=makeExport(camera,navigation,render,()=>{
  last=performance.now()*.001
  render(elapsed)
})
function step(now){
  if(!exporting()&&(!pending||gl.clientWaitSync(pending,0,0)!==gl.TIMEOUT_EXPIRED)){
    const t=now*.001
    elapsed+=Math.max(0,t-last)
    last=t
    navigation.update(t)
    render(elapsed)
  }
  requestAnimationFrame(step)
}
window.__ready={stats,info:()=>renderer.info.render,stage:5}
requestAnimationFrame(step)
