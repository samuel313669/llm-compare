import {T,rng,pick,group,mesh,mat,lit,paint,box,plane,ball,cyl,rod,ring,flatRing,tube,rock,shade,animate,PI,TAU} from './art.js'
import {plot,stair} from './layout.js'
const r=rng(202894), sin=Math.sin,cos=Math.cos
const bark=['#653931','#643e35','#7b4831','#4c3130','#83513b']
const sunLeaves=['#ffeb42','#ffbc0e','#fc8e0e','#ffdb27','#ffe358']
const redLeaves=['#ee3711','#ff7d15','#e41116','#e64412','#e93303']
export function drawLeaf(c,kind,color){
  c.fillStyle=color
  c.beginPath()
  if(kind==='maple'){
    c.moveTo(0,.37)
    for(let j=0;j<7;j++){
      const a=(j-3)*.765, h=1-.058*(j-3)**2
      for(let [da,d] of [[-.38,.32],[-.27,.56],[-.18,.51],[-.19,.72],[-.096,.68],[0,1],[.075,.7],[.14,.74],[.135,.54],[.26,.58],[.34,.32]]){
        c.lineTo(sin(a+da)*d*h,-cos(a+da)*d*h+.18)
      }
    }
  }else if(kind==='gold'){
    c.moveTo(0,.64);c.bezierCurveTo(-.08,.05,-.75,-.02,-.91,-.24)
    for(let j=-9;j<=9;j++)c.lineTo(sin(j*.132)*.94,.13-cos(j*.132)*.91+(j===0?.28:j%2*.045))
    c.quadraticCurveTo(.31,.26,0,.64)
  }else{
    c.moveTo(0,1)
    c.quadraticCurveTo(-.7,.22,.22,-1)
    c.quadraticCurveTo(.51,-.29,0,1)
  }
  c.closePath();c.fill()
  if(kind!=='green'){
    c.strokeStyle=color;c.lineWidth=.044;c.beginPath();c.moveTo(.03,.26);c.lineTo(-.06,.88);c.stroke()
  }
}
const stamps=new Map()
function stamp(type,index){
  const key=type+index
  if(stamps.has(key))return stamps.get(key)
  const rand=rng(218+index),gold=type==='gold',green=type==='green'
  const base=green?['#27462d','#41632b','#688434','#a0b645']:gold?
  ['#d16708','#f99903','#ffbe05','#ffda0d','#fff052']:type==='orange'?
  ['#a52415','#dc3111','#fb5513','#ff7e03','#ffad13']:['#821023','#b41118','#e91b0d','#ff3e0e','#ff6113']
  const tex=paint(384,384,(c,w)=>{
    c.translate(w/2,w/2);c.scale(180,180)
    // Paint a spray in three passes, leaving a few holes against the light.
    for(let layer=0;layer<3;layer++)for(let j=0;j<(green?108:85);j++){
      const a=rand()*TAU,dist=Math.sqrt(rand())*(.95-layer*.12),size=.053+rand()*.078
      c.save()
      c.translate(cos(a)*dist,sin(a)*dist*(.82+rand()*.14)-.09*layer)
      c.rotate(a+rand()*1.7)
      c.scale(size,size*1.15)
      let l=Math.max(0,Math.min(4,index+layer+(rand()>.66?1:0)-(rand()>.75?1:0)))
      drawLeaf(c,green?'green':gold?'gold':'maple',base[l])
      c.restore()
    }
  })
  const m=mat('#fff',{map:tex,side:T.DoubleSide,alphaTest:.39,emissiveMap:tex,emissive:'#fff4dc',emissiveIntensity:green?.055:gold?.28:.26})
  m.userData.foliage=true
  stamps.set(key,m);return m
}
function spray(p,type,x,y,z,s,h,stage){
  for(let k=0;k<3;k++){
    const m=plane(p,stamp(type,stage),x,y+k*.042,z,s*(1+r()*.27),s*h*(1+r()*.36))
    m.rotation.order='YXZ'
    m.rotation.set(-.42-r()*1.03,k*2.22+r(),(r()-.5)*.57)
  }
}
function bough(p,pts,radii,color){
  for(let j=0;j<pts.length-1;j++){
    const t=radii[j],b=radii[j+1]
    rod(p,color,pts[j],pts[j+1],t,b,9)
    if(j>0)ball(p,color,...pts[j],t*1.02,t*1.05,t*1.02,8)
  }
}
function tree(p,type,x,y,z,size,height){
  const g=group(p,x,y,z,type), gold=type==='gold'
  const col=gold?'#775038':'#623b33'
  const h=height*.66,b=size*(gold?.164:.088)
  const trunk=[[0,-.1,0],[-.06,.19*h,-.09],[.22,.37*h,-.13],[-.072,.64*h,.23],[-.25,.8*h,.08],[.12,h,-.15],[.22,height*.89,0]]
  bough(g,trunk,[b*1.24,b*.94,b*.86,b*.75,b*.53,b*.32,.021],col)
  for(let i=0;i<(gold?19:8);i++){
    const a=i*2.4,u=sin(a),v=cos(a),d=b*(1.8+r()*1.8)
    const start=[-.05+u*b*.72,h*(.23+r()*.13),v*b*.72]
    bough(g,[start,[b*u,.34*b,v*b],[u*d,.032,v*d],[u*d*1.23+.17,0,v*d*1.16]],[.035,b*.28,.069,.014],pick(r,bark))
    if(gold){
      const pts=trunk.slice(0,5).map(([a,k,c],j)=>[a+(u+.02*r())*b*[1.22,.91,.85,.736,.51][j],k,c+v*b*[1.22,.91,.85,.736,.51][j]])
      tube(g,pick(r,bark),pts,.021+r()*.032,9,5)
    }
  }
  const count=gold?25:17
  for(let i=0;i<count;i++){
    const f=i/count,a=i*2.4+.25*r(),d=size*(.65+.17*r())*(1-.72*f**2.65)
    const xx=cos(a)*d,zz=sin(a)*d,yy=height*(.55+f*.4+r()*.053)
    const start=trunk[2+Math.floor(3.4*f)]
    const mid=[xx*.49+.13,yy*.84,zz*.55-.11]
    bough(g,[start,[xx*.28,yy*.62,zz*.24],mid,[xx*.81,yy*.915,zz*.82],[xx,yy,zz]],[b*.42,b*.3,b*.19,b*.11,.02],col)
    for(let j=0;j<6;j++){
      const t=TAU*j/6+r(),r1=size*r()*.32
      const end=[xx+cos(t)*r1,yy+(r()-.5)*.78,zz+sin(t)*r1]
      const elbow=[xx*.63+end[0]*.26+.18,yy*.94,end[2]*.72]
      rod(g,col,mid,elbow,b*.105,.045,6)
      rod(g,col,elbow,end,.046,.016,5)
      const s=size*(.31+r()*.16)
      spray(g,type,...end,s,.72,Math.min(2,Math.floor(.3+f*1.7+r())))
    }
  }
  shade(p,Math.min(12-size*.87,Math.max(x,-12+size*.87)),y,z,size*.87,size*.83)
  return g
}
function sacred(g){
  const rope='#d59648'
  for(let i=0;i<3;i++){
    const m=flatRing(g,i%2?rope:'#eab45d',.07,1.38+i*.082,-.1,.62,.057)
    m.rotation.y=.1
  }
  for(let i=0;i<23;i++){
    const a=TAU*i/23,x=.64*sin(a)+.08,z=.64*cos(a)-.1
    rod(g,'#9f6031',[x-.03*cos(a),1.58,z],[x+.072*cos(a),1.3,z],.018)
    if(i%3)continue
    const paper=group(g,x,1.39,z);paper.rotation.y=a
    for(let j=0;j<4;j++)box(paper,'#fffae1',.045*(j%2),-.095*j,0,.105,.142,.016).rotation.z=(j%2?-.61:.61)
    animate(paper,(t,e)=>paper.rotation.x=-.09-.09*cos(1.5*t+a)-e.gust(-1)*.45)
  }
  const k=group(g,-.92,0,1.41)
  shade(k,0,0,0,.75,.53)
  box(k,'#676359',0,.13,0,1,.24,.84)
  box(k,'#a1977a',0,.32,0,.88,.16,.66)
  box(k,'#665a4e',0,.69,0,.64,.63,.52)
  box(k,'#211a22',0,.67,.272,.43,.48,.037)
  for(const s of [-1,1])box(k,'#86806f',s*.27,.66,.3,.1,.53,.13)
  for(let i=0;i<5;i++)box(k,i===4?'#7e8340':'#686863',0,1.01+i*.093,0,1.1-i*.19,.102,.92-i*.121)
  ball(k,'#dda94b',0,.58,.28,.136,.15,.09)
  for(let j=0;j<2;j++)cyl(k,'#fcf4e9',j*.64-.32,.47,.33,.073,.058,.142)
}
function evergreen(p,x,z,h,d){
  const g=group(p,x,3.4,z)
  cyl(g,'#5e4031',0,h*.48,0,.037,.165,h,8)
  for(let i=0;i<10;i++){
    let f=i/10,y=(.21+f*.75)*h,rad=d*(1-f*.81)*(.8+r()*.3)
    for(let k=0;k<5;k++){
      const a=k*TAU/5+2.43*i
      const m=plane(g,stamp('green',i<5?-1:0),sin(a)*rad*.49,y,cos(a)*rad*.49,rad*1.08,rad*1.45)
      m.rotation.order='YXZ'
      m.rotation.set(-.74,a,.12)
      if(!(k%2))rod(g,'#2c4932',[0,y+.22,0],[sin(a)*rad*.89,y-.27,cos(a)*rad*.89],.085,.035,6)
    }
  }
  cyl(g,'#28483b',0,h*.565,0,.039,d*.43,h*.674,10)
  for(let i=0;i<9;i++){
    const f=i/9,a=i*2.4
    spray(g,'green',.28*sin(a),h*(.51+.46*f),.29*cos(a),d*(1.21-.82*f),.78,i<4?-1:0)
  }
}
function bamboo(p){
  for(let i=0;i<35;i++){
    const x=-11.6+8.7*r(),z=-11.73+1.44*r()
    const h=6.2+r()*3,rad=.04+r()*.061
    const g=group(p,x,0,z)
    g.rotation.z=(r()-.5)*.23
    g.rotation.x=(r()-.5)*.11
    const c=pick(r,['#739435','#64854a','#8da848','#688a56','#a1b852'])
    cyl(g,c,0,h/2,0,rad*.71,rad,h,8)
    for(let j=0;j<h;j+=.69){
      cyl(g,'#416343',0,j,0,rad*1.046,rad,.041,8)
      if(j>4.34&&r()>.25){
        let a=r()*TAU
        const tip=[sin(a)*.66,j+.42,cos(a)*.66]
        rod(g,c,[0,j,0],tip,.028,.009)
        for(let k=0;k<11;k++){
          const u=a+(r()-.5)*3,d=r()*.53
          const m=ball(g,pick(r,['#457931','#739532','#99b546','#7d9d32']),tip[0]+sin(u)*d,tip[1]+r()*.34,tip[2]+cos(u)*d,.065,.331,.024,6)
          m.rotation.set(.3+r()*1.7,a+u,r()-.5)
        }
      }
    }
  }
}
export function pine(p,x,y,z,scale=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(scale)
  const trail=[[0,0,0],[-.16,.64,.07],[.33,1.26,-.14],[.05,1.8,-.19],[-.99,2.32,.13],[-1.23,2.83,.1]]
  bough(g,trail,[.235,.146,.16,.124,.084,.022],'#60332a')
  for(let i=0;i<9;i++){
    const a=2.4*i,h=1.42+i*.171
    const t=trail[i<3?2:i<6?3:4]
    const u=[t[0]+(i%2?-.88:.54)+cos(a)*.51,h,sin(a)*.83]
    const b=[(t[0]+u[0])/2,h-.28,u[2]*.41]
    bough(g,[t,b,u],[.115,.063,.025],'#623729')
    for(let j=0;j<4;j++){
      const dx=cos(j*1.57)*r()*.53,dz=sin(j*1.57)*r()*.49
      ball(g,pick(r,['#315638','#467233','#3d602c']),u[0]+dx,h+r()*.107,u[2]+dz,.448,.166,.391,12)
      spray(g,'green',u[0]+dx,h+.193,u[2]+dz,1.24,.766,j%2)
    }
  }
}
function persimmon(p){
  const g=group(p,-3.56,0,-8.6)
  bough(g,[[0,0,0],[.07,2,0],[-.08,3.1,.15],[.21,4.38,0],[.28,5.5,0]],[.19,.16,.14,.084,.018],'#653a28')
  for(let i=0;i<13;i++){
    const a=i*2.4,x=sin(a)*1.23,z=cos(a)*1.19,y=4.12+r()*2
    let c=[x*.86,y*.9,z*.93]
    bough(g,[[0,2.8,0],[x*.36,y*.76,z*.35],c,[x,y,z]],[.082,.061,.033,.014],'#523533')
    for(let j=0;j<5;j++){
      const pt=[x+r()-.5,y-.09+(r()-.5)*.81,z+r()-.5]
      rod(g,'#573832',c,pt,.029,.011)
      ball(g,j%3?'#fc6f0e':'#ed4709',pt[0],pt[1]-.122,pt[2],.133,.116,.128,10)
      ball(g,'#585b26',...pt,.071,.022,.061,6)
    }
  }
}
const singles=new Map()
export function leaf(p,kind,x,y,z,size,idx=0){
  const key=kind+idx
  if(!singles.has(key)){
    const tex=paint(96,96,c=>{c.translate(48,48);c.scale(50,50);drawLeaf(c,kind,(kind==='gold'?sunLeaves:redLeaves)[idx%5])})
    singles.set(key,mat('#fff',{map:tex,alphaTest:.4,side:T.DoubleSide,emissiveMap:tex,emissive:'#ffc9a0',emissiveIntensity:.24}))
  }
  const m=plane(p,singles.get(key),x,y,z,size,size)
  m.rotation.order='YXZ';m.rotation.set(-PI/2,r()*TAU,0)
  m.castShadow=false
  return m
}
function litter(p){
  for(let i=0;i<1190;i++){
    const a=r()*TAU,s=r()**.65*3.59,x=-1+cos(a)*s,z=-5.97+sin(a)*s
    if(x< -2.95||z> -3.51)continue
    leaf(p,'gold',x,3.411+r()*.029,z,.104+r()*.168,i%5)
  }
  for(let i=0;i<255;i++){
    const [x,y,z]=stair(Math.floor(r()*17))
    leaf(p,i%4?'maple':'gold',x+(r()>.5?1:-1)*r()**.38*1.64,y+.022+r()*.009,z+(r()-.5)*.3,.12+r()*.16,i%5)
  }
  for(const [x,z,rad,gold] of [[-1,-2.01,2.6,1],[-11,5.4,3.2,0],[10.3,4.6,4.24,0],[10.1,-1.9,2.6,0],[-3.38,1.71,2.75,0],[6.6,9.8,2.96,0]]){
    for(let j=0;j<198;j++){
      const a=TAU*r(),d=r()**.69*rad,u=x+sin(a)*d,v=z+cos(a)*d
      if(Math.abs(u)>11.86||v>11.88||v< -3.27||(u>4.46&&u<8.81&&v<2.68))continue
      const h=u>4.38&&u<8.81?.091:u< -7&&u> -8.89?.11:.029
      leaf(p,gold?'gold':'maple',u,h+r()*.021,v,.122+r()*.166,j%5)
    }
  }
}
export function grove(scene){
  const p=group(scene,0,0,0,'秋林')
  sacred(tree(p,'gold',-1.1,3.4,-6.08,3.34,8.21))
  tree(p,'maple',10.56,0,4.72,2.31,4.72)
  tree(p,'orange',10.54,0,-1.73,1.84,4.28)
  tree(p,'maple',-11.26,0,5.61,1.94,4.36)
  tree(p,'orange',-2.5,0,-.12,1.335,2.611)
  pine(p,4.06,.03,5.73,.735)
  for(let i=0;i<13;i++)evergreen(p,-2.13+i*1.126,-11.42+r()*.4,4.23+r()*2.79,1.09+r()*.47)
  bamboo(p);persimmon(p);litter(p)
}


