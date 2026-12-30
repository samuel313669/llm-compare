import {T,TAU,PI,mesh,mat,paint,rng,pick,group,box,rod,cyl,ball,rock,tube,shade,plane,floor,flatRing,ring} from './art.js'
import {plot,pond,stair,stream,streamX,walkway,approach} from './layout.js'
const rand=rng(900)
const stones=['#968a7c','#a99d8c','#7c7873','#837974','#91887a','#9c9485','#746f6a','#a09483']
const grass=['#8caa41','#adb838','#809a31','#729334','#b3c447','#718738']
function mottled(ctx,size,n,palette,spread){
  for(let i=0;i<n;i++){
    const x=rand()*size,z=rand()*size,r=spread*(.14+rand()**2)
    ctx.fillStyle=pick(rand,palette)
    ctx.beginPath()
    ctx.ellipse(x,z,r,r*(.25+rand()*.75),rand()*PI,0,TAU)
    ctx.fill()
  }
}
function groundTexture(){
  const m=paint(2048,2048,(c,w)=>{
    c.fillStyle='#94ab46';c.fillRect(0,0,w,w)
    mottled(c,w,1700,['#9eaf47','#8ca343','#829f49','#a9b84e','#95ac42'],136)
    c.filter='blur(25px)'
    c.drawImage(c.canvas,0,0)
    c.filter='none'
    mottled(c,w,27000,['#d6d85430','#e0df8044','#5c822a24','#42622c18'],9)
    for(let i=0;i<120000;i++){
      c.fillStyle=pick(rand,['#52763a50','#ffeb8077','#77923060','#ffde6640'])
      c.fillRect(rand()*w,rand()*w,rand()*4,rand()*3)
    }
  })
  return mat('#fff',{map:m})
}
function sideTexture(){
  return paint(3072,300,(c,w,h)=>{
    c.fillStyle='#59404a';c.fillRect(0,0,w,h)
    for(const [height,color] of [[265,'#75504b'],[217,'#83564c'],[176,'#935c49'],[154,'#ac6a4b'],[121,'#ac704f'],[85,'#895340'],[61,'#653d34'],[33,'#51652a'],[21,'#768b35'],[12,'#b2b843']]){
      c.beginPath();c.moveTo(0,0)
      for(let i=0;i<=w;i+=3)c.lineTo(i,height+(.5-rand())*5+(height/280)*(14*Math.sin(i*.018)+7*Math.cos(i*.05)+8*Math.sin(i*.0074)))
      c.lineTo(w,0);c.fillStyle=color;c.fill()
    }
    for(let j=0;j<2600;j++){
      const x=rand()*w,y=rand()*h,r=rand()**3*(y>176?14:6)
      c.fillStyle=pick(rand,['#452e3655','#45313760','#d5a67970','#f0be9540'])
      c.beginPath();c.ellipse(x,y,2*r,r,(rand()-.5)*.65,0,TAU);c.fill()
    }
  })
}
function base(p){
  const material=groundTexture()
  // A genuine open bay, common to every layer of the cross section.
  const cutR=pond.r-.14
  const a=Math.asin((12-pond.z)/cutR), dx=Math.cos(a)*cutR
  const shape=new T.Shape()
  shape.moveTo(-12,-12);shape.lineTo(pond.x-dx,-12)
  shape.absarc(pond.x,-pond.z,cutR,PI+a,TAU-a,true)
  shape.lineTo(12,-12);shape.lineTo(12,12);shape.lineTo(-12,12);shape.closePath()
  const top=new T.ShapeGeometry(shape,56)
  const uv=top.attributes.uv
  for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)/24+.5,uv.getY(i)/24+.5)
  mesh(p,top,material).rotation.x=-PI/2
  box(p,'#583f43',0,-2,0,23.99,.62,23.99)
  const soil=sideTexture()
  for(let face=0;face<4;face++){
    const d=group(p);d.rotation.y=face*PI/2
    const runs=face===0?[[-12,pond.x-dx],[pond.x+dx,12], [pond.x-dx,pond.x+dx]]:[[-12,12]]
    for(const [i,[x0,x1]] of runs.entries()){
      const h=i===2?.53:2.31
      const tex=soil.clone();tex.repeat.set((x1-x0)/24,h/2.31);tex.offset.x=(x0+12)/24
      plane(d,mat('#fff',{map:tex}),.5*(x0+x1),h/2-2.31,12,x1-x0,h)
    }
    for(let i=0;i<106;i++){
      const x=rand()*23.55-11.775,r=.04+rand()**2*.24,y=-(1.9+rand()*.23-rand()**3*.95)
      if(face===0&&Math.abs(x-pond.x)<dx+.2)continue
      const m=rock(d,pick(rand,['#73514b','#785c53','#8f6961','#936550','#614546','#96674e','#bc885b']),x,y,11.965,r*1.28,r*.73,.115)
      m.rotation.z=rand()-.5
    }
    for(let i=0;i<161;i++){
      const x=rand()*23.76-11.88
      if(face===0&&Math.abs(x-pond.x)<dx+.1)continue
      const r=.04+rand()**2*.26
      ball(d,pick(rand,grass),x,-r*.33,11.98,r,r*.56,.044+r*.14,8)
    }
  }
  // Traces of earlier inhabitants in the exposed topsoil.
  for(const [x,y] of [[-8,-.8],[-7.72,-.9],[8.24,-1.12],[8.65,-.96]]){
    ring(p,'#e1a641',x,y,12.02,.105,.035,20)
    cyl(p,'#ab6c34',x,y,12.025,.1,.1,.025,20).rotation.x=PI/2
    box(p,'#573337',x,y,12.046,.069,.066,.008).rotation.z=x
  }
  for(let i=0;i<5;i++)box(p,i%2?'#d99561':'#e5c5a6',-5.6+rand()*.61,-.92+rand()*.32,12.01,.15,.14,.03).rotation.z=rand()*3
}
function stone(p,c,x,y,z,w,h,d,bevel=.09){
  const k=Math.min(.24*w,.21*d,bevel)
  const s=new T.Shape()
  const poly=[[-.5*w+k,-d/2],[w/2-k,-d/2],[w/2,-d/2+k],[w/2,d/2-k],[w/2-k,d/2],[-w/2+k,d/2],[-w/2,d/2-k],[-w/2,-d/2+k]]
  poly.forEach(([a,b],i)=>s[i?'lineTo':'moveTo'](a+rand()*k*.51,b+rand()*k*.54))
  const m=mesh(p,new T.ExtrudeGeometry(s,{depth:h,bevelEnabled:true,bevelThickness:.022,bevelSize:.016,bevelSegments:1}),c,x,y-h/2,z)
  m.rotation.x=-PI/2;return m
}
function plateau(p){
  const {wall,axis,width,high}=plot
  box(p,'#60544c',4.55,1.65,-7.82,14.88,3.3,8.28)
  function facing(parent,w,front=false){
    for(let j=0;j<7;j++){
      const n=Math.round(w/1.29)+(j%3),h=.48
      let a=-w/2
      for(let i=0;i<n;i++){
        let b=i==n-1?w/2:(i+1+(rand()-.5)*.46)*w/n-w/2
        let x=(a+b)/2,y=(j+.5)*h
        if(front&&Math.abs(x+4.5-axis)<1.44&&j<6){a=b;continue}
        let z=rand()*.091-j*.032
        stone(parent,pick(rand,stones),x,y,z-.16,b-a-.045,.423,.59,.105+rand()*.12)
        if(rand()<.35){
          for(let k=0;k<4;k++)ball(parent,pick(rand,grass),x+rand()*.4,y+.225,z+.115,.085+rand()*.19,.035+rand()*.09,.098,8)
          if(j>0)for(let k=0;k<7;k++){
            const tilt=(k/6-.5)
            const blade=ball(parent,k%2?'#69862e':'#8fad39',x+.23*tilt,y+.29,z+.23,.035,.14+rand()*.1,.026,7)
            blade.rotation.z=-tilt*2.3;blade.rotation.x=1.8
          }
        }
        a=b
      }
    }
  }
  facing(group(p,4.5,0,wall),15,true)
  const side=group(p,-2.92,0,-7.7);side.rotation.y=-PI/2;facing(side,8.6)
  const edge=group(p,11.86,0,-7.7);edge.rotation.y=PI/2;facing(edge,8.6)
  const back=group(p,4.5,0,-11.88);back.rotation.y=PI;facing(back,15)
  box(p,'#879439',4.5,3.34,-7.72,15,.115,8.53)
  for(let j=0;j<7;j++)for(let i=0;i<6;i++){
    const x=2.98+1.16*i,z=-3.985-j*1.14
    stone(p,pick(rand,['#ab9f89','#b1a490','#bfb498','#bcae94']),x,3.36,z,1.11,.055,1.095)
  }
  // Roots emerge through the face of the dry stone wall.
  for(let i=0;i<10;i++){
    let x=-1.36+rand()*2,tail=(rand()-.46)*3.5
    let pts=[[x-.3,3.55,-4.4],[x,3.49,-3.58],[x+tail*.2,3.27,-3.23],[x+tail*.3,2.88,-3.21],[x+tail*.6,2.66,-3.22],[x+tail*.7,2.16,-3.15],[x+tail,1.77-rand(),-3.4]]
    const curve=new T.CatmullRomCurve3(pts.map(a=>new T.Vector3(...a)))
    for(let j=0;j<18;j++){
      const a=j/18, b=(j+1)/18
      rod(p,'#674333',curve.getPoint(a),curve.getPoint(b),.17-.148*a,.172-.148*b)
    }
    tube(p,'#714937',[pts[3],[x+tail*.25-.19,2.54,-3.2],[x+tail*.11-.14,2.21,-3.18],[x+tail*.04-.27,2.01,-3.43]],.033,11)
  }
  for(let i=0;i<7;i++){
    let x=-1.14+rand()*3
    tube(p,'#533438',[[x,0,-11.93],[x+rand()-.45,-.52,-12.01],[x+rand()-.5,-.96,-12.03],[x+rand()*2-1,-1.5,-12.025]],.042)
  }
  // The worn landing of each step sits a little lower at its centre.
  for(let j=0;j<plot.steps;j++){
    const [x,y,z]=stair(j)
    box(p,'#827666',x,y/2-.038,z,width,y-.076,.355)
    const s=stone(p,pick(rand,['#b9b4a7','#b2a797','#aeab9f','#bda994']),x,y-.067,z,width+.03,.093,.364,.04)
    const a=s.geometry.attributes.position
    for(let i=0;i<a.count;i++)a.setZ(i,a.getZ(i)-.018*Math.exp(-(a.getX(i)**2)/1.1))
    for(const k of [-1,1]){
      stone(p,'#898578',x+k*1.9,y-.01,z,.255,.32,.37,.026)
      if(rand()<.73)ball(p,pick(rand,grass),x+k*1.82,y+.108,z,.113,.079,.16,8)
    }
  }
}
function paths(p){
  // gravel and washed stepping stones
  const sand=paint(512,512,c=>{
    c.fillStyle='#c4b392';c.fillRect(0,0,512,512)
    mottled(c,512,8600,['#e0cda9','#938575','#a79575','#ecd4a2'],1.9)
  })
  sand.wrapS=sand.wrapT=T.RepeatWrapping;sand.repeat.set(1.3,2.8)
  floor(p,mat('#fff',{map:sand}),6.6,.01,7.25,4.24,9.48)
  floor(p,mat('#fff',{map:sand}),-7.4,.009,-4.33,8.97,10.29)
  const flags=['#c8bca5','#d8c9a8','#cdc2a9','#b2ad9d','#d9c9ab']
  for(let i=0;i<9;i++){
    for(const s of [-1,1]){
      stone(p,pick(rand,flags),6.6+s*.769,.039,11.47-i*1.048,1.482,.041,.986,.067)
      stone(p,pick(rand,stones),6.6+s*2.12,.065,11.47-i*1.048,.15,.135,.983,.04)
    }
  }
  for(let i=0;i<approach.length;i++){
    const [x,z]=approach[i],d=i<6?1.055:.841
    stone(p,pick(rand,flags),x,.03,z,1.55-rand()*.19,.083,d,.076+i*.025).rotateZ((rand()-.5)*(i<6?.06:.43))
    shade(p,x,.001,z,1.06,.72)
  }
  for(const [x,z] of walkway){
    stone(p,pick(rand,flags),x,.04,z,.643,.07,.73+rand()*.18,.13+rand()*.095).rotateZ(rand()-.5)
    shade(p,x,0,z,.51,.64)
  }
  shade(p,-7.21,.016,-4.95,4.79,6.16)
  shade(p,.04,.002,-3.2,6.2,2.54)
  for(const [a,b,z] of [[-2.97,1.25,-3.12],[2.28,4.13,-3.08],[9,11.57,-3.03],[9.02,11.45,-.04]]){
    for(let j=0;j<13;j++){
      const x=a+(b-a)*j/13
      const d=.14+rand()*.26
      ball(p,pick(rand,grass),x,.13,z+rand()*.29,d,d*(.72+rand()),d,9)
      rock(p,pick(rand,stones),x-.04,0,z+.23,d*.84,d,d*.88,0)
    }
  }
  // An unbroken ribbon from the spillway to the tart.
  const pts=[],uv=[],index=[]
  for(let j=0;j<86;j++){
    const z=-3.47+j*.1,x=streamX(z)
    for(let s of [-1,1]){
      const r=.46+Math.cos(z*2.1)*.085+rand()*.048
      pts.push(x+s*r,.052,z);uv.push(s*.5+.5,j*.02)
      if(j%2===0){
        const sz=.087+rand()*.18
        rock(p,pick(rand,stones),x+s*(r+.066),.058,z,sz,sz*.7,sz)
        if(rand()>.28)ball(p,pick(rand,grass),x+s*(r+.16),.042,z,.23,.14,.21,8)
      }
    }
    const i=2*j
    if(j)index.push(i-2,i,i+1,i-2,i+1,i-1)
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index);g.computeVertexNormals()
  mesh(p,g,'#56b3b5')
  for(let i=0;i<107;i++){
    const z=-3.33+rand()*8.3,x=streamX(z)+(rand()-.5)*.92
    ball(p,pick(rand,['#89c9ba','#469caa','#397e8c','#88a697']),x,.048,z,.05+rand()*.047,.015,.087,7)
  }
}
export function terrain(scene){
  const p=group(scene,0,0,0,'底座')
  base(p);plateau(p);paths(p)
}
