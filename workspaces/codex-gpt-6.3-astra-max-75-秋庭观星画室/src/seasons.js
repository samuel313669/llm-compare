import {T,rng,group,animate,ball,box,rod,mat,mix,clamp,PI,TAU,smooth} from './art.js'
import {stair,streamX} from './layout.js'
import {leaf} from './grove.js'

const {sin,cos}=Math
const approach=(d,far,near)=>1-smooth(near,far,d)
const poolPoint=new T.Vector3(.16,.2,8.55)
const foxPoint=new T.Vector3(10.57,3.67,-6.71)
const catPoint=new T.Vector3(-6.56,1.56,-2.54)
export function weatherAt(t,camera){
  const pos=camera.position
  const front=18-((t+12.85)%39)*3.67
  const cloud=1-smooth(12.2,21,Math.abs(front))
  const near=(key,perch)=>{
    switch(key){
      case 'cat':return approach(pos.distanceTo(catPoint),3.59,1.61)
      case 'fox':return approach(pos.distanceTo(foxPoint),2.23,1.23)
      case 'bird':return approach(pos.distanceTo(perch),2.42,1.13)
      case 'fish':return approach(pos.distanceTo(poolPoint),4.4,2.9)*(.64+.36*cos(t*1.5))
    }
    return 0
  }
  const gust=(x,lag=0)=>{
    const s=(t+40-17.76-(7-x)*.269-lag)%40
    return smooth(0,1.74,s)*(1-smooth(2.06,5.46,s))
  }
  return {gust,cloud,front,near,camera}
}
function drift(scene){
  const g=group(scene,0,0,0,'秋风')
  const random=rng(40956)
  // Individual landing and release times make leaf accumulation seekable.
  for(const kind of ['maple','gold']){
    const gold=kind==='gold',n=gold?213:154
    const source=leaf(g,kind,0,0,0,1,gold?3:1)
    source.removeFromParent()
    const motes=new T.InstancedMesh(source.geometry,source.material,n)
    motes.frustumCulled=false
    motes.instanceMatrix.setUsage(T.DynamicDrawUsage)
    g.add(motes)
    const parameters=[]
    for(let i=0;i<n;i++){
      let x,z,y,x1,z1,y1,delay,period,life
      if(gold){
        x=-3+random()*4.6;z=-6.92+random()*2.8;y=8.1+random()*2.93
        x1=-3+random()*5.51;z1=z+2.13+random()*5.87
        if(z1>-.62&&x1<.42)z1+=1.77
        y1=z1<-3.44?3.47:.053
      }else{
        const right=i%5<3
        x=(right?10.62:-11.05)+(random()-.5)*2.9
        z=(right?4.57:5.36)+(random()-.5)*1.82
        y=3.16+random()*1.18
        x1=clamp(x+(right?-1:1)*random()*4.52,-11.86,11.86)
        z1=clamp(z+random()*6.24-2.5,-2.46,11.94)
        y1=.096
        if(i%5===2){
          const [sx,sy,sz]=stair(i%17)
          x=10.31;y=5.01;z=-1.24
          x1=sx+random()*2.91-1.455;z1=sz;y1=sy+.024
        }
        if(i%7===1){
          x=-5.6+random()*1.96;y=7.5;z=-8
          x1=-11.43+random()*3.23;z1=-8.89+random()*2.3;y1=5.055+(z1+9.12)*.161
        }
      }
      const flood=gold&&i>77
      delay=flood?19.95+random()*3.24:random()*31
      period=flood?40:31
      life=gold?(4.63+random()*3.9):(3.24+random()*3.32)
      if(flood)life*=.72
      parameters.push({x,y,z,x1,y1,z1,delay,period,life,size:.111+random()*.133,phi:TAU*random()})
      motes.setColorAt(i,new T.Color().setRGB(1,.51+random()*.53,.48+random()*.6))
    }
    const m=new T.Object3D()
    animate(motes,(t,e)=>{
      for(let i=0;i<n;i++){
        const {x,y,z,x1,y1,z1,delay,period,life,size,phi}=parameters[i]
        const elapsed=(t+period-delay)%period,u=clamp(elapsed/life),fly=sin(u*PI),angle=elapsed*2.98+phi
        const push=e.gust(x)
        m.position.set(
          mix(x,x1,u)+fly*((gold?.732:.39)*sin(angle)-push*.98),
          mix(y,y1,u)+fly*.137*cos(2.41*angle),
          mix(z,z1,u)+fly*(gold?.49:.67)*cos(angle*.84))
        m.rotation.set(-PI*.5+fly*(gold?.615:1.197)*sin(angle*1.51),phi+Math.min(life,elapsed)*(gold?.53:2.07),fly*.57*cos(angle),'YXZ')
        m.scale.setScalar(size*smooth(0,.73,elapsed)*(1-smooth(period-5,period,elapsed)))
        m.updateMatrix();motes.setMatrixAt(i,m.matrix)
      }
      motes.instanceMatrix.needsUpdate=true
    })
  }
  // A maple leaf touches the same point and time as the impulse shader in pond.js.
  const a=leaf(g,'maple',0,0,0,.286,2)
  animate(a,t=>{
    const s=t%18,u=clamp(s/5),sway=sin(PI*u)
    a.visible=s<5
    a.position.set(mix(3.91,-.38,u)+sway*.61*sin(t*2),mix(4.35,.163,u),mix(6.69,9.36,u)+sway*.56*cos(t*2))
    a.rotation.set(-PI*.5+sway*1.482,TAU*u,sway*sin(3*t))
    a.scale.setScalar(.29*smooth(0,1,s))
  })
  const pawLeaf=leaf(g,'maple',0,0,0,.23,1)
  animate(pawLeaf,t=>{
    const s=(t+22)%86
    const side=[0,.461,-.274][Math.floor((t+22)/86)%3]
    const fall=smooth(58,62.1,s),drift=smooth(61.45,67.34,s)
    pawLeaf.position.set(-2.42+fall*(1.016+side)+.63*drift+.163*sin(s*3),
      mix(2.45,.165,fall)+.138*sin(PI*fall),.54+4.79*fall+drift)
    pawLeaf.rotation.set(-PI*.5+(1-fall)*1.41,2.09*s,cos(s*3.2)*(1-fall))
    pawLeaf.scale.setScalar(.246*smooth(57.9,58.7,s)*(1-smooth(66,67,s)))
  })
  for(let j=0;j<3;j++){
    const l=leaf(g,j?'gold':'maple',1,0,0,.235,j%3)
    animate(l,t=>{
      const s=(t+21.5+j*5.33)%16,u=clamp(s/9)
      const z=-2.46+9.14*u
      l.position.set(streamX(z)+sin(3*s+j)*.162,.092+.075*smooth(4.32,4.53,z),z)
      l.rotation.y=s*.96+j
      l.scale.setScalar(.231*smooth(0,.361,s)*(1-smooth(8.12,9,s)))
    })
  }
}
function crow(scene){
  const body=group(scene),dark='#2f2031'
  ball(body,dark,0,0,0,.23,.09,.105,8)
  ball(body,'#332538',-.194,.049,0,.084,.082,.087,8)
  rod(body,dark,[-.246,.045,0],[-.391,.042,0],.036,.004)
  box(body,dark,.242,.019,0,.276,.026,.166)
  for(let s of [-1,1]){
    const wing=group(body)
    ball(wing,dark,0,.02,s*.223,.142,.035,.293,8)
    for(let j=0;j<5;j++)ball(wing,'#36263c',-.074+j*.048,.014,s*(.531-.036*j),.044,.019,.22,7).rotation.y=-s*.35
    animate(wing,t=>{wing.rotation.x=s*(.36*sin(8*t)+.12*sin(15.2*t))})
  }
  animate(body,t=>{
    const u=(t+92)%94
    body.visible=u<8
    body.position.set(22-u*5.56,10.86+.35*sin(t*1.5),-1.89-.12*u)
    body.rotation.z=.1*cos(t*1.5)
  })
}
export function seasons(scene){
  drift(scene);crow(scene)
}
// A light glass impact after a user gesture. The video interface remains silent.
export function glassChime(canvas){
  let audio,previous=0
  canvas.addEventListener('pointerdown',()=>{
    if(!window.AudioContext)return
    audio??=new AudioContext()
    if(audio.state==='suspended')audio.resume().catch(()=>{})
  })
  return (weather)=>{
    const strength=weather.gust(-5)
    if(audio&&previous<.735&&strength>=.735){
      const start=audio.currentTime
      for(const [hz,offset,volume] of [[2556,0,.018],[4112,.004,.006],[6983,0,.003],[2581,.309,.011]]){
        const gain=audio.createGain(),osc=audio.createOscillator()
        const at=start+offset
        osc.type='sine';osc.frequency.value=hz
        gain.gain.setValueAtTime(0,at);gain.gain.linearRampToValueAtTime(volume,at+.004)
        gain.gain.exponentialRampToValueAtTime(.000001,at+1.328)
        osc.connect(gain);gain.connect(audio.destination)
        osc.start(at);osc.stop(at+1.36)
      }
    }
    previous=strength
  }
}
