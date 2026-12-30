import {T,vec,PI,clamp,mix,smooth} from './art.js'

// Eye, focus, vertical field of view, then the permitted orbit in degrees.
// For the enclosed views a short dolly hands off to the zoom lens.
const stations=[
 ['全景',[5.5,26.4,42.4],[0,1.33,0],31,[360,6,86,.51,1.63,5]],
 ['底座剖面',[1.73,1.51,20.4],[.25,-.24,10.79],35,[61,-3,37,.55,2.05,4.5]],
 ['鸟居与参道',[6.18,2.69,17.53],[6.6,2.49,7.12],42,[39,-6,51,.77,1.8,2.3]],
 ['手水舍',[.41,5.88,-.68],[1.62,4.7,-4.85],44,[36,-2,32,.65,1.47,.77]],
 ['社殿',[6.27,5.59,1.79],[6.6,5.16,-6.55],42,[29,1,43,.47,1.27,1.46]],
 ['稻荷小祠',[10.64,4.23,-3.33],[10.56,4.2,-7.62],51,[12,-2,9,.61,1.52,.42]],
 ['御神木与红伞',[.44,3.02,4.56],[-.66,2.68,-3.18],53,[49,-10,54,.64,1.79,2]],
 ['溪桥与枯山水',[-.42,8.41,11.46],[-2.03,.27,3.91],49,[52,15,72,.51,1.73,2.8]],
 ['庭门与盆景',[-5.32,5.05,16.62],[-8.31,1.37,7.51],43,[48,3,68,.68,1.6,3.1]],
 ['甜点水池',[2.71,8.52,18.55],[.15,-.1,8.99],40,[170,16,81,.43,1.74,2.5]],
 ['檐廊与花摊',[-7.68,3.37,3.1],[-9.67,2.39,-1.14],49,[32,-6,39,.61,1.43,.98]],
 ['画室全貌',[-6.61,10.39,3.16],[-7.65,2.8,-4.47],52,[38,14,74,.67,1.6,1.36]],
 ['观星球',[-7.27,3.14,-1.82],[-8,2.606,-5.5],51,[25,-14,28,.63,1.4,.48],'inside'],
 ['画架与茶席',[-7.52,3.37,-.33],[-8.02,2.03,-4.56],57,[18,0,34,.8,1.36,.57],'inside'],
 ['观星书桌',[-10.19,2.86,-5.61],[-9.434,2.34,-8.149],62,[22,-4,27,.71,1.28,.24],'desk'],
 ['从拉门远眺',[-8.67,3.58,-3.63],[3.04,.53,8.28],56,[13,1,15,.955,1.016,.24],'out'],
 ['猫与茶桌',[-7.53,2.38,-.676],[-6.462,1.626,-3.19],48,[24,-1,36,.67,1.47,.4],'inside'],
 ['鸟居回望',[5.32,3.01,11.91],[-5.91,1.23,-1.48],35,[24,-3,26,.73,1.4,.98]]
]
const radians=PI/180
export const views=stations.map(([name,pos,look,fov,range,room],i)=>{
  const eye=vec(pos),at=vec(look),d=eye.clone().sub(at)
  const radius=d.length()
  return {name,eye,at,fov,range,room,i,radius,theta:Math.atan2(d.x,d.z),phi:Math.asin(d.y/radius)}
})
function menu(choose,delta){
  const host=document.createElement('nav')
  host.setAttribute('aria-label','观景点')
  host.id='locations'
  const left='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M14.5 5 7.5 12l7 7"/></svg>'
  host.innerHTML=`
    <div id="places" hidden></div>
    <div class="control">
      <button id="open" type="button" aria-label="切换观景点" aria-expanded="false" aria-controls="places">
        <svg class="seal" viewBox="0 0 36 36" aria-hidden="true">
          <circle cx="18" cy="18" r="17"/>
          <path d="M18 29l.5-7L25 24l-1.3-2.4 6-4.1-3.2-.8.6-3.1-4 1.5-.4-2.4-3.25 4.8.55-6-1.5.4L16 5.6l-1.2 6.1-1.9-.7 1.3 6.3-4-3.5-.2 2-4.5-.5 2 3.2-2.1 1.4 6.7 2-.8 2.9 5.9-2.6-.7 7.9z"/>
        </svg>
        <span></span>
        <svg class="lift" viewBox="0 0 20 20"><path d="m5 12 5-5 5 5"/></svg>
      </button>
      <button id="previous" aria-label="上一个观景点" title="上一个观景点 (←)">${left}</button>
      <button id="next" aria-label="下一个观景点" title="下一个观景点 (→)">${left}</button>
    </div>`
  document.body.append(host)
  const switcher=host.querySelector('#open'),options=host.querySelector('#places')
  function expand(show){
    options.hidden=!show
    switcher.setAttribute('aria-expanded',String(show))
    if(show)options.querySelector('[aria-current=true]')?.scrollIntoView({block:'nearest'})
  }
  const items=views.map((s,i)=>{
    const item=document.createElement('button')
    item.innerHTML='<small>'+String(i+1).padStart(2,'0')+'</small>'+s.name
    item.onclick=()=>{choose(i);switcher.focus({preventScroll:true})}
    options.append(item)
    return item
  })
  switcher.onclick=()=>expand(options.hidden)
  host.querySelector('#previous').onclick=()=>delta(-1)
  host.querySelector('#next').onclick=()=>delta(1)
  document.addEventListener('pointerdown',e=>{if(!host.contains(e.target))expand(false)})
  addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||host.hidden)return
    if(e.key==='Escape')expand(false)
    else if(e.key==='ArrowLeft'||e.key==='ArrowRight')delta(e.key==='ArrowLeft'?-1:1)
    else if(e.key==='Home'||e.key==='0')choose(0)
    else if(/^[1-9]$/.test(e.key))choose(Number(e.key)-1)
    else if(e.key==='ArrowDown'||e.key==='ArrowUp'){
      if(options.hidden)expand(true)
      const i=items.indexOf(document.activeElement)
      items[(i+(e.key==='ArrowDown'?1:-1)+items.length)%items.length].focus()
    }else return
    e.preventDefault()
  })
  function set(i){
    expand(false)
    switcher.querySelector('span').textContent=views[i].name
    items.forEach((b,j)=>b.setAttribute('aria-current',String(i===j)))
  }
  return {host,set}
}
export function project(camera,pos,focus,fov){
  camera.position.copy(pos)
  camera.lookAt(focus)
  // A narrow desktop window keeps the same horizontal subject margin.
  const fit=Math.max(1,1.28/camera.aspect)
  camera.fov=2*Math.atan(Math.tan(fov*PI/360)*fit)/radians
  camera.updateProjectionMatrix()
  camera.updateMatrixWorld()
}
function passage(s){
  if(!s.room)return []
  const way=[vec([-7.48,3.21,1.37])]
  if(s.room==='desk')way.push(vec([-8.93,2.98,-2.6]),vec([-10.41,2.81,-4.2]))
  if(s.room==='out')way.push(vec([-7.93,2.89,-2.86]))
  return way
}
export function controls(camera,canvas){
  let current=views[0],focus=current.at.clone(),fov=current.fov
  let alpha=0,beta=0,zoom=0,desired=0,flight=null,drag=null,lastTime=0,locked=false
  const target=current.at.clone(),eye=new T.Vector3(),pan=new T.Vector3()
  const ui=menu(choose,d=>choose((current.i+d+views.length)%views.length))
  const minHeight=[.38,-.91,.68,3.86,4.16,3.87,1.03,1.05,1.66,1.51,1.5,2.03,1.82,1.68,1.86,1.88,1.566,1.42]
  function orbit(){
    const {theta,phi,radius,range,i,room}=current
    const yaw=theta+alpha,angle=phi+beta
    const k=Math.exp(zoom)
    let len=clamp(k,range[3],range[4])
    if(i===0&&angle<.48)len=Math.max(len,.58)
    const reach=radius*len
    target.copy(current.at).add(pan)
    eye.set(Math.cos(angle)*Math.sin(yaw),Math.sin(angle),Math.cos(angle)*Math.cos(yaw)).multiplyScalar(reach).add(target)
    let low=minHeight[i]
    if(eye.z< -3.3&&eye.x>=-3.14)low=Math.max(low,4.2)
    if(i===0&&eye.z<9)low=Math.max(low,4.71)
    if(room){
      if(room==='desk')eye.x=clamp(eye.x,-11.03,-9.72)
      else if(room==='out'){
        eye.x=clamp(eye.x,-9.23,-7.67);eye.z=clamp(eye.z,-4.19,-2.93)
      }else if(eye.z<-.98)eye.x=clamp(eye.x,-8.92,-6.23)
      if(i===12||i===13)eye.z=Math.max(eye.z,-3.09)
      if(i===16)eye.z=Math.max(eye.z,-1.91)
      eye.y=Math.min(eye.y,3.76)
    }
    if(i===5){eye.x=clamp(eye.x,10.28,10.88);eye.y=Math.min(eye.y,4.39)}
    if(i===4&&eye.y<5.12&&eye.z< -2.4)eye.x=clamp(eye.x,5.36,7.86)
    if(i===1)eye.z=Math.max(eye.z,12.64)
    if(i===6&&eye.z<1.5)low=Math.max(low,3.38)
    if(i===9){
      low=Math.max(low,4.46*(1-smooth(5.9,7.2,eye.z)))
      if(eye.x>3.5)low=Math.max(low,5.66*(1-smooth(1.03,2.72,Math.abs(eye.z-9.55))))
      if(eye.x< -4.5)low=Math.max(low,3.68*(1-smooth(1.04,2.47,Math.abs(eye.z-10.35))))
    }
    if(i===10){
      eye.z=Math.max(.65,eye.z)
      if(eye.x< -8.52&&eye.z<2.2)low=Math.max(low,2.04)
    }
    if(i===17&&eye.x<5.1&&eye.z<8.1)low=Math.max(low,3.3)
    eye.y=Math.max(low,eye.y)
    fov=clamp(current.fov*k/len,14,75)
  }
  function choose(i,instant=false){
    if(locked||!views[i])return
    const old=current,origin=camera.position.clone(),start=focus.clone(),fromFov=2*Math.atan(Math.tan(camera.fov*radians/2)/Math.max(1,1.28/camera.aspect))/radians
    current=views[i]
    drag=null;pan.set(0,0,0)
    alpha=beta=zoom=desired=0
    orbit()
    ui.set(i)
    if(instant){flight=null;focus.copy(target);project(camera,eye,focus,fov);return}
    let distance=origin.distanceTo(eye)
    const path=[origin]
    const through=old.room!==current.room||old.room==='desk'||distance>6
    if(through&&old.room&&origin.x< -5.2&&origin.z<1.5)path.push(...passage(old).reverse())
    const dest=through?passage(current):[]
    if(dest.length&&path.at(-1).distanceTo(dest[0])<.05)dest.shift()
    const p=path.at(-1),q=dest[0]||eye
    if(p.distanceTo(q)>8&&Math.min(p.z,q.z)<10&&Math.min(p.y,q.y)<10){
      const high=p.clone().lerp(q,.5)
      high.y=Math.max(7.61,p.y*.56+q.y*.56+3)
      if(p.z< -2&&q.z< -2)high.z+=4.9
      path.push(high)
    }
    path.push(...dest,eye.clone())
    const curve=new T.CatmullRomCurve3(path)
    const a=new T.Spherical().setFromVector3(start.clone().sub(origin))
    const b=new T.Spherical().setFromVector3(target.clone().sub(eye))
    const turn=Math.atan2(Math.sin(b.theta-a.theta),Math.cos(b.theta-a.theta))
    const duration=clamp(.675+Math.sqrt(curve.getLength())*.148,.65,1.906)
    flight={curve,fromFov,start,time:performance.now()*.001,duration,a,b,turn}
  }
  function update(t){
    if(locked)return
    const dt=clamp(t-lastTime,0,.071);lastTime=t
    if(flight){
      const f=flight,u=smooth(0,1,(t-f.time)/f.duration)
      const position=f.curve.getPointAt(u)
      focus.lerpVectors(f.start,target,u)
      // Looking out through the door reverses the viewing direction. Interpolate
      // heading, not a line through the camera, to keep the horizon level.
      if(Math.abs(f.turn)>1.92)focus.setFromSphericalCoords(
        mix(f.a.radius,f.b.radius,u),mix(f.a.phi,f.b.phi,u),f.a.theta+f.turn*u
      ).add(position)
      project(camera,position,focus,mix(f.fromFov,fov,u))
      if(u>=1)flight=null
    }else{
      zoom=mix(zoom,desired,1-Math.exp(-dt*15))
      if(Math.abs(zoom-desired)<.00001)zoom=desired
      orbit();focus.copy(target)
      project(camera,eye,focus,fov)
    }
  }
  canvas.addEventListener('contextmenu',e=>e.preventDefault())
  canvas.addEventListener('pointerdown',e=>{
    if(locked)return
    canvas.setPointerCapture(e.pointerId)
    drag={x:e.clientX,y:e.clientY,mode:e.button!==0||e.shiftKey}
  })
  canvas.addEventListener('pointermove',e=>{
    if(locked||!drag)return
    const dx=e.clientX-drag.x,dy=e.clientY-drag.y
    drag.x=e.clientX;drag.y=e.clientY
    const {range,phi}=current
    if(drag.mode){
      const factor=2*eye.distanceTo(target)*Math.tan(camera.fov*radians/2)/canvas.clientHeight
      const axis=new T.Vector3()
      pan.addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld,0),-dx*factor)
      pan.addScaledVector(axis.setFromMatrixColumn(camera.matrixWorld,1),dy*factor)
      pan.clampLength(0,range[5])
    }else{
      alpha-=dx*.0051
      if(range[0]<360)alpha=clamp(alpha,-range[0]*radians,range[0]*radians)
      beta=clamp(beta+dy*.0045,range[1]*radians-phi,range[2]*radians-phi)
    }
  })
  const stop=()=>{drag=null}
  canvas.addEventListener('lostpointercapture',stop)
  canvas.addEventListener('pointerup',stop)
  canvas.addEventListener('pointercancel',stop)
  canvas.addEventListener('wheel',e=>{
    e.preventDefault()
    if(locked)return
    const change=e.deltaY*(e.deltaMode?17:1)
    desired=clamp(desired+clamp(change*.00132,-.258,.258),-1.22,.73)
  },{passive:false})
  canvas.addEventListener('dblclick',()=>choose(current.i))
  choose(0,true)
  return {update,choose,active:()=>current.i,freeze(value){
    locked=value;drag=null;ui.host.hidden=value
    if(!locked){flight=null;update(performance.now()/1000)}
  }}
}


