import {T,vec,clamp} from './art.js'
import {project} from './views.js'

// End time, lens, camera path and the corresponding motion of the focus.
// Times are absolute, with hard cuts between the tracks.
export const shots=[
  [7.5,31,[[5.5,26.4,42.4],[3.64,20.83,32.3]],[[0,1.33,0],[.74,2.46,.07]]],
  [14.5,49,[[6.64,2.01,14.77],[6.6,1.86,9.28],[6.58,2.18,4.4],[6.57,3.37,.64],[6.58,5.42,-2.72]],[[6.6,2.87,7.35],[6.6,2.69,.57],[6.6,3.52,-3.22],[6.6,4.9,-5.2],[6.6,5.39,-7.74]]],
  [18.5,44,[[8.23,5.34,-1.925],[5.48,5.37,-2.25]],[[7.04,5.16,-6.81],[5.64,5.023,-6.51]]],
  [24.5,52,[[3.55,5.57,1.53],[-.86,5.391,2.21]],[[2.47,4.49,-4.93],[-1.59,5.61,-5.31]]],
  [30,53,[[-8.28,1.44,13.56],[-8.11,1.6,10.46],[-7.98,1.86,7.36],[-7.78,2.03,4.86]],[[-8.43,1.37,8.41],[-8.72,1.08,5.37],[-8.26,1.18,1.13],[-7.44,1.36,-1.35]]],
  [35.5,49,[[-2.69,3.23,2.74],[-2.12,3.083,5.53],[-1.52,2.88,8.37]],[[1.32,.39,.53],[.86,.26,3.48],[.37,.12,6.55]]],
  [41.5,40,[[3.52,8.36,18.473],[-1.03,8.627,18.91]],[[.24,-.07,8.86],[.065,-.13,8.86]]],
  [46,36,[[.862,2.211,11.714],[-.759,1.928,11.007]],[[-.365,.051,9.12],[-1.26,.056,8.519]]],
  [51.5,37,[[-1.98,1.912,18.9],[2.07,.019,18.51]],[[-1.09,-.474,10.67],[1.25,-.643,10.47]]],
  [58,51,[[-5.111,11.991,.01],[-7.895,9.8,1.43]],[[-7.61,3.984,-4.76],[-8.124,2.804,-4.625]]],
  [63.5,47,[[-10.83,3.17,2.91],[-7.38,3.152,2.42]],[[-10.17,2.31,-1.18],[-8.251,2.369,-1.9]]],
  [68.5,46,[[-7.8,2.183,-.87],[-7.023,2.336,-.708]],[[-6.66,1.677,-3.12],[-6.24,1.69,-3.11]]],
  [77.5,48,[[-7.161,2.81,.235],[-7.51,2.86,-1.101],[-7.977,2.835,-2.106]],[[-8.02,2.494,-5.49],[-8.01,2.595,-5.498],[-8,2.669,-5.49]]],
  [83,56,[[-8.74,3.5,-3.84],[-8.218,3.36,-2.92]],[[2.528,.445,8.436],[2.74,.487,8.221]]],
  [90,31,[[1.05,21.65,35.32],[5.5,26.4,42.4]],[[.07,1.886,.22],[0,1.33,0]]]
]
const track=points=>new T.CatmullRomCurve3(points.map(vec))
const reel=shots.map(([end,fov,eye,look],i)=>({
  start:i?shots[i-1][0]:0,end,fov,eye:track(eye),look:track(look)
}))
export const duration=reel.at(-1).end
export function at(t){
  const i=reel.findIndex(take=>t<take.end),id=i===-1?reel.length-1:i
  const s=reel[id]
  let u=clamp((t-s.start)/(s.end-s.start))
  if(id===12)u=1.36*u-.36*u*u
  if(id===14)u=u*(1.67-.34*u-.33*u*u)
  return {id,eye:s.eye.getPointAt(u),focus:s.look.getPointAt(u),fov:s.fov}
}
export function makeExport(camera,navigation,render,restore){
  let fps=0,lastFrame=0
  const api={
    runs:['tour'],
    async begin(run,options={}){
      const rate=options.fps??60
      if(run!=='tour')throw new RangeError('Unknown run '+run)
      if(rate!==3&&rate!==60)throw new RangeError('Expected 3 or 60 fps')
      fps=rate
      navigation.freeze(true)
      await api.frame(0)
      return {frames:duration*fps}
    },
    async frame(i){
      if(!fps)throw new Error('Call begin first')
      if(!Number.isInteger(i)||i<0||i>=duration*fps)throw new RangeError('Frame out of range')
      lastFrame=i
      const t=i/fps,shot=at(t)
      project(camera,shot.eye,shot.focus,shot.fov)
      render(t,true)
    },
    end(){
      if(!fps)return
      fps=0
      navigation.freeze(false)
      restore()
    }
  }
  addEventListener('resize',()=>{if(fps)api.frame(lastFrame)})
  window.videoExport=api
  return ()=>fps>0
}
