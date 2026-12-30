import {T,PI,TAU,group,mesh,box,cyl,rod,tube,ball,rock,plane,floor,ring,flatRing,shade,mat,lit,paint,rng,pick,animate,smooth,mix} from './art.js'
import {stair,plot} from './layout.js'

const {sin,cos,pow,abs}=Math, rnd=rng(79931), pair=[-1,1]
const herb=rng(1307)
const red='#eb3716', scarlet='#ff5424', wine='#9c2717', black='#262433', brown='#502f2b', cedar='#82472b'
const gold='#ffc15f', straw='#eab56a', pale='#ffefcb', slate='#313744', tile='#455066', rim='#d99848'
const stone=['#817f76','#9d9586','#b6ab94','#a3988c'], greens=['#63782e','#a6b338','#8caa42','#63732f']
const litGold=lit('#ffcd65',.37), glow=lit('#ffd796',.76)
const moss=(p,x,y,z,u=1)=>{for(let i=0;i<4;i++)ball(p,pick(rnd,greens),x+(rnd()-.5)*u*.35,y+rnd()*.044*u,z+.08*(rnd()-.5),u*(.07+rnd()*.085),.058*u,u*.112,7)}
function ferns(parent,x,y,z,scale=1){
  const p=group(parent,x,y,z)
  p.scale.setScalar(scale)
  for(let j=0;j<9;j++){
    const a=TAU*j/9+herb()*.14,h=.121+herb()*.123
    const frond=group(p,0,0,0)
    frond.rotation.y=a
    const leaf=rock(frond,pick(herb,['#6b9337','#9fab37','#457647','#80941f']),0,h*.705,h*.54,.034,h,.018)
    leaf.rotation.x=.144+herb()*.997
  }
}
function inscription(str,ink,bg,frame=true){
  const map=paint(144,456,(c,w,h)=>{
    c.fillStyle=bg;c.fillRect(0,0,w,h)
    if(frame){
      c.strokeStyle=ink;c.lineWidth=4;c.strokeRect(8,9,w-16,h-18);c.lineWidth=1;c.strokeRect(16,17,w-32,h-34)
    }
    c.font='bold '+Math.min(98,390/str.length)+'px "KaiTi","STKaiti","Yu Mincho",serif'
    c.textAlign='center';c.textBaseline='middle';c.fillStyle=ink
    for(let i=0;i<str.length;i++)c.fillText(str[i],w*.51,32+(h-64)*(i+.5)/str.length)
  })
  return mat('#fff',{map,side:T.DoubleSide,transparent:!frame,alphaTest:frame?0:.55})
}
const crestMat=mat('#fff',{map:paint(256,256,(c,w)=>{
  c.fillStyle='#363443';c.fillRect(0,0,w,w)
  c.translate(128,128)
  c.strokeStyle=c.fillStyle='#ffd277';c.lineWidth=7
  for(const r of [112,100]){c.beginPath();c.arc(0,0,r,0,TAU);c.stroke()}
  for(let i=0;i<8;i++){
    c.rotate(PI/4)
    c.beginPath();c.moveTo(-2,-18);c.quadraticCurveTo(-32,-46,0,-93);c.quadraticCurveTo(32,-46,2,-18);c.fill()
  }
  c.beginPath();c.arc(0,0,12,0,TAU);c.fill()
}),alphaTest:.55})
function crest(p,x,y,z,r){
  const g=new T.CircleGeometry(r,32)
  mesh(p,g,crestMat,x,y,z)
}
function shide(p,x,y,z,h,worldX){
  const g=group(p,x,y,z)
  for(let j=0;j<4;j++){
    const s=j%2?1:-1
    box(g,'#fff8e6',s*.04*h,-(.16+j*.223)*h,0,.23*h,.325*h,.012).rotation.z=s*.52
  }
  animate(g,(t,e)=>{
    g.rotation.x=.075*sin(t*1.54+x*7)+e.gust(worldX+x)*.56*sin(t*4+x*5)
    g.rotation.z=.1*sin(t*1.07+x*4)-e.gust(worldX+x)*.49
  })
}
function shimenawa(p,width,y,z,drop,r,portal=false){
  const curve=(t,k,off=0)=>[width*t/2,y-drop*(1-t*t)+off*cos(k),z+off*sin(k)]
  for(let j=0;j<3;j++){
    const pts=[]
    for(let i=-90;i<=90;i++)pts.push(curve(i/90,i*.94+j*TAU/3,.45*r))
    tube(p,j===0?'#c07e3c':j===1?'#ffdb8a':straw,pts,r*.56,170,5)
  }
  for(let i=-3;i<=3;i++){
    if(portal&&i===0)continue
    let [x,b]=curve(i/(portal?4.94:3.8),0)
    if(portal?i%2!==0:i%2===0)shide(p,x,b-r*.54,z,r*5.2,plot.axis)
    else{
      cyl(p,straw,x,b-2.1*r,z,.66*r,1.23*r,r*3.9,8)
      cyl(p,'#a76b39',x,b-1.37*r,z,.84*r,.84*r,r*.42,9)
      for(let j=-2;j<=2;j++)rod(p,'#ffce7a',[x+j*r*.3,b-r*1.6,z+r*.74],[x+j*r*.51,b-r*4.3,z+r*1.08],r*.07,r*.04,4)
    }
  }
}
// A loft across the curved eaves. Each cross section keeps square edges.
function beam(p,c,w,h,d,profile,n=22){
  const s=new T.Shape()
  for(let j=0;j<=n;j++){const x=2*j/n-1;s[j?'lineTo':'moveTo'](x*w/2,profile(x)-h/2)}
  for(let j=n;j>=0;j--){const x=2*j/n-1;s.lineTo(x*w/2,profile(x)+h/2)}
  s.closePath()
  return mesh(p,new T.ExtrudeGeometry(s,{depth:d,bevelEnabled:false}),c,0,0,-d/2)
}
const lacquer=mat('#fff',{map:paint(512,512,(c,w,h)=>{
  c.fillStyle='#eb3b15';c.fillRect(0,0,w,h)
  for(let i=0;i<1200;i++){
    c.fillStyle=pick(rnd,['#bf331221','#ff852331','#fccc9655','#f4771a29'])
    c.fillRect(w*rnd(),h*(1-rnd()**2),rnd()*1.8,rnd()*16)
  }
  for(let j=0;j<25;j++){
    const x=w*rnd(),y=h*(1-rnd()**3)
    for(let i=0;i<16;i++){
      c.fillStyle=pick(rnd,['#db571a','#dd8151','#fe9852','#ad4729'])
      c.fillRect(x+rnd()*8,y+rnd()*18,rnd()*3,rnd()*6)
    }
  }
})})
function torii(parent,x,y,z,size=1){
  const front=size===1
  const p=group(parent,x,y,z,front?'星見神社':'稲荷参道')
  p.scale.setScalar(size)
  for(const s of pair){
    const col=group(p,s*1.94,0,0)
    col.rotation.z=s*.044
    cyl(col,front?lacquer:red,0,2.29,0,.19,.225,4.51,16)
    cyl(col,black,0,.36,0,.24,.27,.68,16)
    cyl(col,slate,0,.1,0,.281,.297,.1,16)
    cyl(col,black,0,.693,0,.262,.25,.063,16)
    cyl(col,rim,0,.738,0,.23,.227,.031,16)
    cyl(col,wine,0,4.37,0,.27,.21,.18,16)
    cyl(col,red,0,4.436,0,.325,.292,.09,16)
    for(let j=0;j<3;j++)cyl(col,j===1?'#996136':straw,0,3.52+.065*j,0,.23,.23,.067,12)
    box(p,wine,s*1.52,3.995,0,.23,.14,.29).rotation.z=-s*.1
    box(p,black,s*2.636,3.802,0,.035,.236,.27)
    if(front){
      shade(p,s*1.94,.039,0,.61,.54)
      moss(p,s*2.18,.046,.137,.95)
      cyl(p,'#76685b',s*1.94,.045,0,.374,.36,.105,10)
      cyl(p,'#a79a85',s*1.94,.106,0,.328,.376,.047,10)
      ball(p,gold,s*1.733,4.6,.246,.076,.076,.025,8)
      ferns(p,s*2.177,.046,-.135,1.342)
    }
  }
  box(p,red,0,3.8,0,5.26,.229,.253)
  box(p,scarlet,0,3.916,0,5.26,.028,.27)
  box(p,wine,0,4.08,0,.34,.414,.22)
  beam(p,red,5.91,.246,.45,u=>4.53+.255*u**4)
  beam(p,scarlet,6.07,.068,.49,u=>4.68+.276*u**4)
  beam(p,black,6.42,.173,.59,u=>4.797+.338*u**4)
  beam(p,slate,6.46,.045,.604,u=>4.894+.349*u**4)
  if(!front)return
  shimenawa(p,3.61,3.596,0,.322,.083)
  box(p,brown,0,4.146,.244,.612,1.04,.111)
  box(p,gold,0,4.146,.303,.552,.97,.042)
  plane(p,inscription('星見宮','#ffde81','#292c3b'),0,4.143,.327,.49,.913)
  const mon=group(p,3.18,0,.38)
  mon.rotation.y=-.14
  shade(mon,0,.011,0,.76,.56)
  box(mon,'#817567',0,.128,0,.916,.256,.786)
  box(mon,'#a89a88',0,.278,0,.74,.151,.663)
  box(mon,'#aea594',0,1.37,0,.573,2.126,.46)
  cyl(mon,'#9a8b7d',0,2.49,0,.242,.407,.127,4).rotation.y=PI/4
  plane(mon,inscription('星見神社','#393135','#0000',false),0,1.47,.232,.449,1.984)
  moss(mon,-.17,.318,.28)
  moss(mon,.278,.064,.37,1.67)
}
function lantern(p,x,y,z,s=1){
  const g=group(p,x,y,z)
  g.scale.setScalar(s)
  const ash='#968f7e',lily='#c3b8a3'
  for(const [base,rt,rb,h,c,n] of [
    [.078,.346,.398,.15,ash,6],[.215,.175,.302,.13,lily,6],[.581,.112,.124,.66,ash,8],
    [.32,.165,.17,.069,lily,8],[.856,.174,.16,.069,lily,8],[.944,.273,.156,.112,ash,6],
    [1,.332,.349,.08,lily,6],[1.433,.267,.278,.073,ash,6],[1.503,.448,.447,.098,ash,6],
    [1.623,.165,.441,.17,lily,6],[1.729,.066,.172,.09,ash,6],[1.85,.012,.111,.156,ash,7]
  ])cyl(g,c,0,base,0,rt,rb,h,n)
  cyl(g,glow,0,1.221,0,.194,.194,.35,6)
  for(let j=0;j<6;j++)box(g,ash,.235*sin(TAU*j/6),1.22,.235*cos(TAU*j/6),.072,.371,.076)
  ball(g,lily,0,1.787,0,.107,.088,.108,7)
  moss(g,-.183,1.585,.189,.852)
  moss(g,.154,.126,.187,1.02)
  for(let j=0;j<3;j++)rock(g,j===0?'#ed6f1f':'#b9351e',-.186+j*.123,1.655,.199+rnd()*.067,.062,.01,.045).rotation.x=.33
}
function spiderLily(p,x,y,z,h){
  const f=group(p,x,y,z)
  rod(f,'#436131',[0,-.07,0],[.03,h,0],.014,.008,5)
  for(let j=0;j<6;j++){
    const a=j*TAU/6, X=cos(a),Z=sin(a)
    tube(f,j%2?'#ef1933':'#ff4720',[[.03,h,0],[.03+.085*X,h+.09,.085*Z],[.03+.134*X,h+.018,.134*Z],[.03+.113*X,h,.113*Z]],.017,5,4)
    const b=[.03+.154*X,h+.165,.154*Z]
    tube(f,'#fc282a',[[.03,h+.02,0],[.03+.106*X,h+.058,.106*Z],b],.004,4,3)
    rock(f,'#ffca4b',...b,.013,.007,.008)
  }
}
function stairLights(scene){
  const p=group(scene,plot.axis,0,0,'表参道')
  for(const side of pair){
    for(let i=0;i<17;i++){
      const [,y,z]=stair(i),x=side*2.382
      const height=y-.067
      box(p,pick(rnd,stone),x,height*.5,z,.774,height,.348)
      box(p,'#788337',x,height,z,.795,.087,.35)
      for(let j=0;j<Math.ceil(y/.4);j++){
        const width=rnd()*.23+.245
        rock(p,pick(rnd,stone),x+.418*side,height-.153-j*.392,z,width,.336,.289)
        if(rnd()<.3)moss(p,x+side*(.474+width*.55),height-j*.394,z,1.19)
      }
      const edge=x+side*.411
      moss(p,edge,height+.034,z,1.289)
      if([0,5,10,15].includes(i)){
        box(p,'#aca08e',x,height+.04,z,.66,.111,.651)
        lantern(p,x,height+.107,z,.88)
      }else if(i%5!==1){
        for(let j=0;j<4;j++)spiderLily(p,x+side*(rnd()-.44)*.68,y,z+rnd()*.221,.24+rnd()*.438)
        for(let j=0;j<3;j++)ferns(p,x+(herb()-.5)*.685,height+.02,z+(herb()-.5)*.309,.84+herb()*.847)
      }
    }
    const x=side*2.288
    cyl(p,cedar,x,3.28,.587,.056,.074,3.638,9)
    cyl(p,'#222028',x,5.075,.587,.069,.069,.12,9)
    ball(p,gold,x,5.145,.587,.077,.097,.077,8)
  }
  const wire=t=>[2.29*t,5.004-.388*(1-t*t),.587]
  tube(p,brown,[-1,-.5,0,.5,1].map(wire),.024,12)
  const ivory=lit('#fff4c7',.38),ruby=lit('#ff4e27',.26)
  for(let i=-4;i<=4;i++){
    const [x,y,z]=wire(i*.21)
    const g=group(p,x,y,z)
    cyl(g,black,0,-.052,0,.08,.08,.087,9)
    ball(g,i%2?ivory:ruby,0,-.245,0,.153,.207,.153,12)
    for(let j=-2;j<=2;j++){
      let r=.155*Math.sqrt(1-(j*.34)**2)
      cyl(g,i%2?'#deb36b':'#c63617',0,-.245+.07*j,0,r,r,.009,12)
    }
    cyl(g,black,0,-.444,0,.076,.077,.059,9)
    crest(g,0,-.245,.158,.069)
    animate(g,(t,e)=>{
      const gust=e.gust(x+plot.axis)
      g.rotation.x=.087*sin(t*1.42+i)+gust*.49*cos(4*t+i*.2)
      g.rotation.z=-gust*.55+.093*sin(1.8*t+x)
    })
  }
}

// Cypress gable. Profile measured as a fraction of the half span.
function roof(parent,x,y,z,w,d,scale=1,ornate=false){
  const p=group(parent,x,y,z), span=w/2
  const profile=u=>scale*(1.568*pow(1-abs(u),1.57)+.201*pow(u,6))
  const face=d/2
  function strip(c,h,depth,dY,dZ=0,W=w){
    const m=beam(p,c,W,h*scale,depth,u=>profile(u)+dY*scale,30)
    m.position.z+=dZ
  }
  strip(brown,.25,d,-.121)
  strip(slate,.12,d+.022,.051)
  strip(tile,.084,d+.039,.109)
  strip('#54717a',.029,d+.042,.144)
  for(let j=0;j<(ornate?24:9);j++){
    const u=(herb()>.5?-1:1)*(.61+herb()*.34)
    const x=u*span,z=(herb()-.5)*d
    const incline=(profile(u+.01)-profile(u-.01))/(span*.02)
    const leaf=rock(p,pick(herb,['#ffb329','#ce3410','#ff6325','#ef7c10']),x,profile(u)+.177*scale,z,.079*scale,.016*scale,.045*scale)
    leaf.rotation.z=Math.atan(incline);leaf.rotateY(herb()*PI)
  }
  // Copper seams, a slender fillet around each barge board, and rafter tails.
  const n=ornate?12:7
  for(let i=0;i<=n;i++)strip('#334756',.063,.046*scale,.153,-face+i*d/n)
  for(const s of pair){
    const edge=group(p,0,0,face*s)
    edge.rotation.y=s===1?0:PI
    strip(black,.297,.097*scale,-.021,s*(face+.015*scale))
    strip('#b78a50',.044,.039*scale,-.127,s*(face+.064*scale))
    strip('#776040',.022,.053*scale,.022,s*(face+.064*scale))
    strip('#6f3d2b',.122,.076*scale,-.261,s*(face-.042*scale),w*.951)
    strip('#ffd285',.044,.077*scale,-.285,s*(face-.037*scale),w*.951)
    for(const k of pair){
      crest(edge,k*(span-.186*scale),.087*scale,.094*scale,.112*scale)
      for(let j=1;j<=4;j++){
        const u=j*.198
        ball(edge,gold,k*u*span,profile(u)-.046*scale,.087*scale,.038*scale,.038*scale,.025*scale,6)
      }
    }
    rod(p,slate,[s*span,.263*scale,-face],[s*span,.263*scale,face],.125*scale,.125*scale,10)
    const edgeX=s*(span-.213*scale)
    for(let j=0;j<12;j++)box(p,ornate?wine:brown,edgeX,-.211*scale,-face+.161*scale+j*(d-.322*scale)/11,.36*scale,.12*scale,.113*scale)
    // Plaster infill below the central truss.
    let z0=s*(face-(ornate?.91:.28)*scale)
    const shape=new T.Shape()
    shape.moveTo(-span*.79,-.293*scale)
    shape.lineTo(0,1.362*scale);shape.lineTo(span*.79,-.293*scale);shape.closePath()
    mesh(p,new T.ExtrudeGeometry(shape,{depth:.043*scale,bevelEnabled:false}),pale,0,0,z0)
    for(let j=-3;j<=3;j++){
      const h=scale*(1.504-abs(j)*.359)
      box(p,ornate?red:cedar,j*span*.193,h*.5-.29*scale,z0+s*.053*scale,.126*scale,h,.121*scale)
    }
    for(let j=0;j<3;j++)box(p,ornate?red:cedar,0,(.001+j*.282)*scale,z0+s*.107*scale,w*(.727-j*.153),.117*scale,.091*scale)
    for(let k of pair){
      rod(p,ornate?wine:brown,[0,1.281*scale,z0+s*.141*scale],[k*span*.818,-.241*scale,z0+s*.141*scale],.083*scale)
      box(p,ornate?red:cedar,k*span*.485,.174*scale,z0+s*.147*scale,.172*scale,.196*scale,.136*scale)
    }
    crest(p,0,1.51*scale,s*(face+.103*scale),.168*scale)
  }
  box(p,black,0,1.665*scale,0,.398*scale,.19*scale,d+.27*scale)
  box(p,rim,0,1.773*scale,0,.422*scale,.036*scale,d+.29*scale)
  rod(p,slate,[0,1.837*scale,-face-.187*scale],[0,1.837*scale,face+.187*scale],.168*scale,.168*scale,10)
  for(const s of pair){
    for(let j=0;j<2;j++)rod(p,gold,[0,1.841*scale,s*(face+.068*scale-.094*j*scale)],[0,1.841*scale,s*(face+.114*scale-.094*j*scale)],.175*scale,.175*scale,12)
    if(ornate){
      for(let k of pair){
        const chigi=group(p,0,1.73,s*(face-.263)+k*.062)
        chigi.rotation.z=-k*.684
        box(chigi,brown,0,.415,0,.187,2.057,.117)
        box(chigi,red,0,.475,.074,.148,1.956,.048)
        box(chigi,gold,0,1.282,0,.211,.35,.183)
        for(let j=0;j<2;j++)box(chigi,black,0,1.238-.154*j,0,.218,.033,.202)
      }
    }
  }
  if(ornate){
    for(let j=0;j<5;j++){
      const z=(j-2)*d*.146
      rod(p,'#632b1d',[-.759,2.006,z],[.759,2.006,z],.121,.121,10)
      for(let s of pair)rod(p,litGold,[s*.639,2.006,z],[s*.823,2.006,z],.128,.117,10)
    }
  }
}
function komainu(p,x,z,s){
  const g=group(p,x,0,z)
  const body='#979891',hair='#777870',warm='#b3ae98'
  shade(g,0,.014,0,.742,.656)
  box(g,'#746f6c',0,.069,0,.783,.146,.798)
  box(g,'#a69a88',0,.249,0,.666,.289,.683)
  box(g,'#b5a88e',0,.424,0,.781,.104,.779)
  box(g,body,0,.481,0,.685,.042,.706)
  moss(g,-s*.28,.157,.295,.697);moss(g,s*.208,.502,.24,.85)
  ferns(g,s*.412,.028,.173,.942)
  ferns(g,s*.466,.039,-.158,1.027)
  const dog=group(g,0,.489,0)
  dog.rotation.y=-s*.387
  ball(dog,body,0,.339,-.047,.225,.287,.242,9)
  for(let k of pair){
    ball(dog,body,k*.193,.172,-.106,.134,.179,.175,8)
    rod(dog,body,[k*.152,.074,.207],[k*.119,.412,.072],.084,.095)
    for(let j=-1;j<=1;j++)ball(dog,warm,k*.153+j*.06,.066,.261,.04,.054,.075,7)
    cyl(dog,hair,k*.169,.872,.027,.008,.103,.242,6).rotation.z=-k*.45
  }
  tube(dog,hair,[[.066,.143,-.18],[.124,.202,-.34],[.078,.52,-.381],[.019,.626,-.317]],.076,9)
  ball(dog,hair,.054,.621,-.33,.076,.127,.102,7)
  ball(dog,body,0,.681,.081,.253,.232,.229,10)
  for(let j=0;j<13;j++){
    const a=TAU*j/13,X=.237*sin(a),Y=.696+.246*cos(a)
    ball(dog,hair,X,Y,.056,.094,.097,.139,8)
    ring(dog,body,X,Y,.164,.048,.016,10)
  }
  for(let k of pair){
    ball(dog,warm,k*.092,.723,.276,.051,.045,.031,7)
    ball(dog,black,k*.093,.724,.307,.024,.026,.014,7)
    ball(dog,hair,k*.114,.784,.264,.094,.039,.045,7).rotation.z=k*.286
    ball(dog,warm,k*.082,.623,.305,.083,.057,.047,7)
  }
  if(s===-1){
    ball(dog,black,0,.565,.302,.105,.066,.042,8)
    for(let k of pair)cyl(dog,pale,k*.064,.564,.327,.022,.003,.069,6)
  }
  ball(dog,body,0,s===1?.561:.507,.286,.127,.049,.077,9)
  ball(dog,'#4f4b47',0,.674,.347,.065,.044,.036,8)
}
function offerings(p,x,y,z,s=1){
  const t=group(p,x,y,z);t.scale.setScalar(s)
  box(t,straw,0,.029,0,.301,.059,.22)
  box(t,pale,0,.063,0,.321,.018,.254)
  for(let i=-1;i<=1;i++)ball(t,i?'#fffbea':'#ff942e',i*.075,i?.106:.154,0,.058,.049,.059,8)
}
function hall(scene){
  const p=group(scene,plot.axis,plot.high,-7.866,'星見宮 拝殿')
  shade(p,0,.017,.38,3.138,3.151)
  box(p,'#67594e',0,.226,.032,4.04,.443,3.631)
  for(const s of pair){
    for(let i=0;i<7;i++)box(p,i%2?stone[1]:stone[2],s*2.03,.188,-1.5+i*.525,.162,.378,.49)
    for(let j=0;j<7;j++)box(p,j%2?cedar:brown,s*1.965,.396,-1.572+j*.572,.207,.498,.217)
  }
  box(p,brown,0,.521,.153,4.528,.155,4.099)
  box(p,red,0,.572,.152,4.56,.068,4.13)
  for(let i=0;i<25;i++)box(p,i%2?cedar:'#9e5530',0,.642,-1.794+i*.162,4.47,.084,.156)
  for(let i=0;i<4;i++){
    const y=(4-i)*.137
    box(p,'#623523',0,y*.499,2.337+i*.231,2.102,y,.274)
    box(p,'#b96b3a',0,y,2.35+i*.231,2.131,.047,.249)
  }
  // The mirror reflects the pale sky inside the dark sanctuary.
  box(p,'#522d26',0,1.71,-1.48,3.68,2.085,.117)
  for(let j=-9;j<=9;j++)box(p,j%2?'#623123':'#73422b',j*.19,1.759,-1.389,.181,2.148,.063)
  box(p,wine,0,1.018,-.964,2.415,.64,.698)
  box(p,black,0,1.345,-.953,2.469,.103,.769)
  box(p,gold,0,1.303,-.953,2.481,.038,.784)
  for(let s of pair){
    offerings(p,s*.764,1.395,-.847,1.21)
    rod(p,'#b26938',[s*.297,1.404,-.93],[s*.113,1.711,-.93],.049)
    rod(p,straw,[s*1.094,1.382,-1],[s*.888,2.329,-1],.019)
    for(let j=0;j<3;j++)box(p,pale,s*(1.025-.033*j),2.255-.113*j,-.964,.272,.107,.052).rotation.z=s*.341
  }
  ball(p,lit('#a3dce6',.56),0,1.959,-.9,.449,.449,.063,24)
  const reflection=lit('#fbfbe4',.36)
  for(let j=0;j<2;j++)ball(p,reflection,-.186+j*.113,2.098,-.843,.019+j*.012,.168+j*.098,.011,9).rotation.z=-.563
  ring(p,litGold,0,1.959,-.907,.467,.05,32)
  for(let i=0;i<16;i++)ball(p,rim,.474*sin(i*PI/8),1.959+.474*cos(i*PI/8),-.834,.021,.021,.021,6)
  box(p,brown,0,2.817,0,3.871,.157,3.261)
  for(const s of pair){
    box(p,'#fff0cd',s*1.732,1.72,-.079,.087,2.103,2.777)
    for(let i=0;i<12;i++)box(p,scarlet,s*1.795,1.66,-1.458+i*.24,.051,1.937,.045)
    box(p,red,s*1.787,1.76,-.086,.124,.118,2.834)
    box(p,wine,s*1.287,1.713,1.282,.867,2.031,.074)
    box(p,black,s*1.287,1.824,1.332,.737,1.397,.043)
    box(p,'#f4d49e',s*1.287,1.842,1.359,.684,1.311,.017)
    for(let i=0;i<7;i++)box(p,red,s*(.941+.114*i),1.828,1.375,.041,1.381,.044)
    for(let i=0;i<9;i++)box(p,red,s*1.287,1.167+i*.163,1.378,.729,.039,.047)
    box(p,scarlet,s*.862,1.717,1.382,.083,2.048,.104)
    ring(p,gold,s*.923,1.373,1.447,.059,.011,12)
    for(const z of [-1.471,.059,1.406,2.13]){
      const x=s*(z===2.13?1.869:1.778)
      cyl(p,red,x,1.75,z,.103,.121,2.19,12)
      cyl(p,black,x,.78,z,.127,.138,.196,12)
      cyl(p,rim,x,.899,z,.128,.128,.038,12)
      box(p,wine,x,2.683,z,.314,.179,.316)
      box(p,pale,x,2.768,z,.38,.063,.379)
      box(p,red,x,2.864,z,.477,.118,.453)
      box(p,litGold,x,2.841,z+.237,.096,.069,.036)
    }
    for(let j=0;j<6;j++){
      const z=-1.75+j*.746
      box(p,red,s*2.155,1.005,z,.086,.679,.083)
      ball(p,gold,s*2.155,1.361,z,.061,.061,.061,7)
    }
    for(let j=0;j<2;j++)box(p,red,s*2.155,.812+j*.369,.127,.099,.095,3.874)
    const lamp=group(p,s*1.365,2.554,2.217)
    cyl(lamp,black,0,-.134,0,.019,.019,.267,6)
    cyl(lamp,black,0,-.282,0,.067,.24,.126,8)
    cyl(lamp,glow,0,-.495,0,.179,.152,.35,8)
    cyl(lamp,black,0,-.682,0,.198,.149,.081,8)
    ball(lamp,litGold,0,-.778,0,.045,.076,.044,7)
    for(let i=0;i<8;i++)box(lamp,black,.164*sin(i*PI/4),-.497,.164*cos(i*PI/4),.019,.315,.019)
    komainu(p,s*1.541,3.319,s)
  }
  for(const [h,w,c,d] of [[2.49,4.056,wine,.17],[2.637,4.29,pale,.105],[2.769,4.577,red,.163],[2.906,4.719,cedar,.088]])box(p,c,0,h,2.123,w,d,.312)
  for(let i=-8;i<=8;i++)box(p,i%2?'#2c5951':gold,i*.234,2.622,2.287,.134,.092,.072)
  roof(p,0,2.966,-.013,5.416,4.874,1,true)
  crest(p,0,3.416,1.741,.343)
  shimenawa(p,3.55,2.437,2.263,.175,.101,true)
  rod(p,gold,[0,2.642,2.299],[0,2.226,2.299],.021)
  ball(p,rim,0,2.083,2.299,.172,.179,.17,13)
  flatRing(p,litGold,0,2.082,2.299,.159,.027,18)
  for(let i=0;i<3;i++){
    const a=i*TAU/3,pts=[]
    for(let j=0;j<46;j++)pts.push([.032*cos(a+j*.743),1.976-.026*j,2.303+.032*sin(a+j*.743)])
    tube(p,[scarlet,straw,'#fff5d7'][i],pts,.029,53,6)
  }
  cyl(p,wine,0,.838,2.303,.082,.082,.107,8)
  cyl(p,'#f7d78c',0,.692,2.303,.062,.122,.205,9)
  // Saisen box with open slats, bronze corner strapping and the shrine seal.
  box(p,'#663925',0,.863,1.793,1.037,.412,.614)
  for(let j=0;j<9;j++)box(p,'#bf7746',(j-4)*.124,1.101,1.792,.081,.074,.576)
  for(let s of pair){
    box(p,'#98532c',0,1.063,1.793+s*.309,1.14,.105,.072)
    box(p,'#ae622f',s*.534,1.053,1.793,.074,.122,.632)
    box(p,'#3d3431',s*.467,.889,2.106,.093,.346,.044)
    for(let j=0;j<2;j++)ball(p,gold,s*.467,.782+j*.216,2.139,.021,.021,.018,6)
  }
  crest(p,0,.89,2.122,.123)
}

function riverRibbon(p,points,width,color){
  const curve=new T.CatmullRomCurve3(points.map(v=>new T.Vector3(...v)))
  const a=[],u=[],idx=[]
  for(let i=0;i<=32;i++){
    const t=i/32,{x,y,z}=curve.getPointAt(t)
    for(let k of pair){
      a.push(x+k*width*(.9+.1*cos(24*t)),y,z)
      u.push(k*.5+.5,1-t)
    }
    const j=i*2
    if(j)idx.push(j-2,j,j+1,j-2,j+1,j-1)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(a,3));geo.setAttribute('uv',new T.Float32BufferAttribute(u,2))
  geo.setIndex(idx);geo.computeVertexNormals()
  mesh(p,geo,color)
  return curve
}
function chozuya(scene){
  const p=group(scene,1.62,plot.high,-4.8,'花手水')
  shade(p,0,.022,0,1.422,1.317)
  for(let k of pair)for(let j of pair){
    const x=1.019*k,z=.731*j
    box(p,stone[1],x,.132,z,.271,.254,.268)
    box(p,cedar,x,1.237,z,.157,2.078,.156)
    box(p,brown,x,.358,z,.171,.203,.178)
    box(p,brown,x,2.146,z,.209,.093,.237)
    box(p,gold,x,2.191,z,.228,.028,.243)
    rod(p,brown,[x,1.736,z],[x-.448*k,2.187,z],.056,.056,6)
  }
  for(let k of pair){
    box(p,cedar,0,2.218,.736*k,2.561,.116,.135)
    box(p,brown,1.017*k,2.308,0,.137,.106,1.925)
  }
  roof(p,0,2.381,0,2.943,2.113,.412)
  box(p,'#70655d',0,.222,0,1.397,.374,.736)
  box(p,'#948d75',0,.558,0,1.689,.389,.921)
  box(p,'#605e52',0,.689,0,1.774,.107,1.016)
  box(p,'#827b6c',0,.768,0,1.792,.125,1.046)
  for(let k of pair){
    box(p,'#b6ae96',k*.841,.853,0,.134,.117,1.024)
    box(p,'#b6ae96',k*.501,.866,.458,.733,.103,.15)
    moss(p,k*.686,.674,.505,.978)
  }
  box(p,'#b6ae96',0,.853,-.46,1.569,.117,.127)
  const aqua=lit('#75cdce',.229,{side:T.DoubleSide}),foam=lit('#d9ffff',.389)
  box(p,aqua,0,.849,0,1.57,.067,.814)
  for(let j=0;j<31;j++){
    const x=(rnd()-.5)*1.36,z=(rnd()-.5)*.65
    if(abs(x+.29)<.159&&abs(z+.139)<.163)continue
    const r=.052+rnd()*.061,c=pick(rnd,['#ff502d','#ff95a7','#fdc545','#fff49f','#ff6960','#cf65bf'])
    const g=group(p,x,.885+rnd()*.008,z)
    if(j%5===1){
      for(let i=0;i<5;i++)rock(g,'#f84017',.034*sin(i-.5),.011,.034*cos(i-.5),.022,.009,.059).rotation.y=i-.5
    }else{
      for(let i=0;i<6;i++)rock(g,c,.57*r*sin(i*PI/3),0,.57*r*cos(i*PI/3),r*.373,.029,r*.594).rotation.y=i*PI/3
      ball(g,litGold,0,.021,0,r*.324,.025,r*.324,6)
    }
  }
  rod(p,'#9ca536',[-.294,.69,-.526],[-.294,1.656,-.526],.056,.059)
  for(let j=0;j<4;j++)cyl(p,'#726d25',-.294,.759+j*.265,-.526,.063,.063,.024,8)
  rod(p,'#a6ad43',[-.294,1.518,-.62],[-.294,1.423,-.123],.053,.053,10)
  rod(p,'#354330',[-.294,1.423,-.119],[-.294,1.421,-.116],.041,.042,10)
  tube(p,aqua,[[-.294,1.423,-.111],[-.294,1.375,-.063],[-.294,1.237,-.037],[-.294,.878,-.005]],.024,10)
  for(let k of pair)rod(p,'#93713b',[.221,1,.314*k],[.766,1,.314*k],.027,.026)
  for(let j=0;j<4;j++){
    const x=.29+j*.138
    rod(p,'#d8ae73',[x,1.046,.57],[x,1.061,-.284],.014)
    cyl(p,'#edd69b',x,1.068,-.29,.069,.067,.097,12)
    cyl(p,'#966033',x,1.119,-.289,.054,.054,.005,12)
  }
  const channel=riverRibbon(p,[[0,.876,.366],[0,.873,.582],[0,.742,.712],[0,.126,.771],[0,.063,1.245],[0,.024,1.535],[0,-.268,1.743],[.06,-3.353,2.207]],.13,aqua)
  for(let k of pair)box(p,stone[2],k*.169,.034,1.07,.087,.168,.692)
  for(let i=0;i<26;i++){
    const f=rnd(),x=(rnd()-.5)*.209
    const drop=ball(p,i%3===0?'#42aabb':foam,0,0,0,.011+rnd()*.011,.038+rnd()*.11,.009,6)
    animate(drop,t=>{
      const q=(t*.86+f)%1
      drop.position.copy(channel.getPointAt(q))
      drop.position.x+=x;drop.position.z+=.018
      drop.rotation.x=q>.41?.149:1.356
    })
  }
  for(let i=0;i<18;i++){
    const x=.06+(rnd()-.5)*.404,z=2.2+(rnd()-.5)*.341
    ball(p,i%2?foam:'#95deda',x,-3.334,z,.058,.02+rnd()*.048,.077,7)
  }
  for(let i=0;i<4;i++){
    const pos=i<2?[.062,-3.32,2.22]:[-.294,.89,-.01]
    const r=flatRing(p,foam,...pos,i<2?.337:.16,i<2?.012:.006,25)
    animate(r,t=>{
      let q=(t*.926+i*.503)%1
      r.scale.setScalar((i<2?.314:.145)*q)
      r.scale.z*=1.03-q
    })
  }
}
function emaImage(){
  const tex=paint(224,184,(c,w,h)=>{
    c.fillStyle='#ffc57e'; c.beginPath();c.moveTo(0,41);c.lineTo(112,4);c.lineTo(w,41);c.lineTo(w,h);c.lineTo(0,h);c.closePath();c.fill()
    c.clip()
    for(let i=0;i<16;i++){c.fillStyle='#d9622115';c.fillRect(0,rnd()*h,w,1+randInt(6))}
    c.fillStyle='#783722';c.beginPath();c.arc(112,33,9,0,TAU);c.fill()
    if(rnd()<.5){
      c.strokeStyle='#c93824';c.lineWidth=7;c.beginPath()
      for(let i=0;i<=5;i++)c[i?'lineTo':'moveTo'](84+56*sin(i*TAU*.4),108-56*cos(i*TAU*.4))
      c.stroke()
    }else{
      c.fillStyle='#f24423';c.beginPath();c.arc(84,78,31,0,TAU);c.fill()
      c.fillStyle='#336382';c.beginPath();c.moveTo(0,162);c.lineTo(79,83);c.lineTo(143,162);c.fill()
      c.fillStyle='#fffbf7';c.beginPath();c.moveTo(47,116);c.lineTo(79,83);c.lineTo(106,116);c.lineTo(82,107);c.lineTo(66,121);c.fill()
    }
    c.fillStyle='#54291b';c.font='bold 42px KaiTi,serif'
    const name=pick(rnd,['星願','開運','祈願','良縁'])
    c.fillText(name[0],149,96);c.fillText(name[1],149,144)
  })
  return mat('#fff',{map:tex,alphaTest:.48,side:T.DoubleSide})
}
function randInt(n){return Math.floor(n*rnd())}
function wishes(scene){
  const rack=group(scene,3.639,plot.high,-5.658,'絵馬掛け')
  rack.rotation.y=.436
  shade(rack,0,.02,0,1.235,.543)
  for(let s of pair){
    box(rack,brown,s*.773,.941,0,.101,1.891,.104)
    box(rack,stone[1],s*.773,.073,0,.254,.144,.299)
    box(rack,slate,0,1.982,.118*s,1.972,.078,.287).rotation.x=.448*s
  }
  box(rack,black,0,2.076,0,2.035,.092,.099)
  const images=Array.from({length:5},emaImage)
  for(let i=0;i<3;i++){
    const y=.802+i*.423
    box(rack,cedar,0,y,0,1.599,.094,.056)
    for(let j=0;j<5;j++){
      const x=(j-2)*.281
      const plaque=group(rack,x,y,.059)
      ball(rack,'#574229',x,y,.067,.026,.026,.029,6)
      rod(plaque,'#c13426',[0,0,0],[0,-.158,.029],.009)
      box(plaque,'#ad632f',0,-.256,0,.254,.153,.042)
      plane(plaque,pick(rnd,images),0,-.224,.028,.266,.225)
      const offset=rnd()*2
      animate(plaque,(t,e)=>{
        const g=e.gust(3.6+x)
        plaque.rotation.x=-(.067+.046*sin(2*t+offset)+g*.173)
        plaque.rotation.z=.081*sin(2.6*t+offset)+g*(.294*cos(8*t+offset)-.131)
      })
    }
  }
  const tie=group(scene,9.307,plot.high,-5.682,'おみくじ')
  tie.rotation.y=-1.134
  for(let s of pair){
    box(tie,brown,s*.759,.818,0,.089,1.631,.081)
    box(tie,gold,s*.759,1.653,0,.102,.069,.095)
  }
  for(let i=0;i<3;i++){
    const y=.666+i*.375
    tube(tie,straw,[[-.761,y,0],[0,y-.061,0],[.76,y,0]],.013,9)
    for(let j=-5;j<=5;j++){
      const x=j*.13,Y=y-.061*(1-x*x*1.723)
      const knot=group(tie,x,Y,.019)
      knot.rotation.z=(rnd()-.5)*.648
      for(let k of pair)box(knot,'#fff9e9',.012*k,-.012,.013*k,.035,.18+rnd()*.049,.021).rotation.z=k*.319
      box(knot,'#e7d7b8',0,0,.022,.073,.051,.016)
    }
  }
  const sake=group(scene,3.735,plot.high,-7.799,'奉納酒樽')
  sake.rotation.y=.658
  box(sake,brown,0,.132,0,1.844,.243,.683)
  const wraps=['月','桜','鶴','松'].map((char,i)=>mat('#fff',{map:paint(224,224,c=>{
    c.fillStyle='#fff3c8';c.fillRect(0,0,224,224)
    for(let j=0;j<58;j++){c.fillStyle='#c080492c';c.fillRect(0,4*j,224,2)}
    c.strokeStyle=['#e23521','#14626f','#33323d','#d88628'][i];c.lineWidth=12
    c.beginPath();c.arc(112,112,82,0,TAU);c.stroke()
    c.fillStyle='#2e2731';c.font='bold 120px KaiTi,serif';c.textAlign='center';c.textBaseline='middle';c.fillText(char,110,118)
    c.fillStyle='#ef2e22';c.fillRect(156,151,32,32)
  })}))
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const x=(i-1)*.577,y=.503+j*.544
    cyl(sake,'#d4b879',x,y,0,.275,.275,.524,12)
    for(let k of pair)cyl(sake,'#f9de9c',x,y+.21*k,0,.288,.288,.051,12)
    const label=new T.CylinderGeometry(.289,.289,.39,8,1,true,-.98,1.96)
    mesh(sake,label,wraps[(i+j*3)%4],x,y,0)
  }
}

function fox(parent,x,y,z,size,porcelain,live=false){
  const f=group(parent,x,y,z)
  f.scale.setScalar(size)
  const body=porcelain?'#fff9ed':'#aaa190',light=porcelain?'#fffcfa':'#c2b49d'
  // Seated fox with a long wrapped tail.
  ball(f,body,0,.246,-.078,.184,.253,.217,9)
  for(let k of pair){
    ball(f,body,k*.159,.136,-.057,.09,.133,.139,7)
    rod(f,light,[k*.079,.046,.078],[k*.077,.28,.046],.04,.057,7)
    ball(f,light,k*.076,.031,.111,.047,.031,.068,7)
  }
  if(!live)cyl(f,red,0,.366,.008,.151,.196,.114,9)
  if(!live)ball(f,scarlet,0,.306,.161,.091,.109,.019,7)
  const head=group(f,0,.519,.029)
  ball(head,body,0,0,.017,.21,.162,.157,11)
  ball(head,light,0,-.052,.133,.111,.069,.124,8)
  for(let k of pair){
    cyl(head,body,k*.136,.134,-.012,.004,.096,.203,6).rotation.z=-k*.364
    cyl(head,porcelain?'#df755e':'#746257',k*.137,.143,.03,.001,.048,.117,6).rotation.z=-k*.364
    ball(head,'#30242b',k*.079,.01,.161,.028,.019,.013,7).rotation.z=k*.288
    if(porcelain&&!live)ball(head,'#eb4819',k*.122,-.024,.137,.035,.011,.007,6).rotation.z=k*.164
  }
  ball(head,black,0,-.041,.245,.026,.019,.021,7)
  tube(f,body,[[-.085,.071,-.18],[-.252,.117,-.24],[-.297,.217,-.202],[-.249,.398,-.239]],.062,7)
  cyl(f,light,-.222,.443,-.247,.001,.073,.166,6).rotation.z=-.568
  if(live)animate(head,t=>{head.rotation.y=.43*sin(t*.71);head.rotation.z=.066*cos(t*1.781)})
  return f
}
function inari(scene){
  const p=group(scene,10.659,plot.high,-9.586,'稲荷')
  for(let i=0;i<13;i++)box(p,pick(rnd,stone),0,.026,.926+i*.39,1.314,.056,.374)
  for(let i=0;i<4;i++)box(p,'#bab299',-.644-i*.709,.028,5.445,.693,.052,1.004)
  for(let i=0;i<4;i++)torii(p,0,.045,4.959-i*.879,.352)
  const sign=inscription('奉納稲荷','#fff1d6','#e22e1d')
  for(let i=0;i<6;i++)for(let k of pair){
    const x=k*1.122,z=5.359-i*.826
    rod(p,cedar,[x,0,z],[x,1.786,z],.019,.013,6)
    rod(p,cedar,[x,1.761,z],[x,1.761,z-.399],.014,.011,6)
    const cloth=group(p,x,1.737,z)
    plane(cloth,sign,0,-.506,-.178,.327,1.01).rotation.y=-PI/2
    animate(cloth,(t,e)=>{
      const a=e.gust(10.6+x)
      cloth.rotation.y=(.142+.286*a)*sin(2.78*t+i*1.32+k)
      cloth.rotation.z=.066*sin(t*1.91+i)+a*.339
    })
    if(i%2)moss(p,x,0,z,1.44)
  }
  shade(p,0,.042,0,1.36,1.474)
  for(let i=0;i<4;i++)box(p,pick(rnd,stone),0,.092+i*.136,.352-i*.088,1.854-i*.113,.177,2.526-i*.251)
  box(p,wine,0,1.074,.02,1.442,1.105,1.205)
  box(p,black,0,1.133,.647,.992,.853,.088)
  for(let s of pair){
    box(p,scarlet,s*.671,1.09,.661,.119,1.052,.161)
    for(let j=0;j<4;j++)box(p,red,s*(.25+j*.068),1.101,.694,.042,.835,.043)
    box(p,cedar,s*.391,1.054,.773,.294,.104,.073)
    box(p,stone[1],s*.742,.236,1.765,.433,.408,.46)
    fox(p,s*.744,.441,1.769,.755,false).rotation.y=-s*.401
    for(let i=0;i<3;i++){
      const x=s*(.314+i*.191)
      fox(p,x,.294-.119*(i%2),1.364+.175*(i%2),.233+rnd()*.078,true)
    }
    ball(p,red,s*.589,1.405,.784,.101,.145,.102,8)
    rod(p,gold,[s*.589,1.53,.782],[s*.589,1.754,.783],.008)
    cyl(p,'#fffced',s*.219,.375,1.327,.059,.029,.118,10)
    cyl(p,'#b3a17e',s*.219,.434,1.327,.052,.052,.007,10)
  }
  offerings(p,0,.446,1.216)
  box(p,red,0,1.616,.675,1.637,.129,.167)
  roof(p,0,1.736,0,2.297,1.974,.436)
  crest(p,0,1.844,.938,.103)
  flatRing(p,litGold,0,1.139,.713,.154,.023,12).rotation.x=0
  const f=fox(p,0,.062,2.76,.948,true,true)
  const shadow=shade(p,0,.061,2.763,.449,.331)
  animate(shadow,()=>{})
  animate(f,(t,e)=>{
    const u=(t+6)%34
    const retreat=Math.max(e.near?.('fox')||0,1-smooth(1,4,u)+smooth(15,18,u))
    f.position.set(.812*retreat,.059,2.746-.707*retreat)
    f.rotation.y=-.187+retreat*.891
    f.scale.setScalar(.991-.107*retreat)
    shadow.position.x=f.position.x;shadow.position.z=f.position.z
    f.visible=shadow.visible=u>.8&&u<18.5
  })
}
function sparrows(scene){
  // Each flight has two perches. The birds bend down when visiting the basin.
  const spots=[[5.142,4.964,9.553],[4.222,1.907,2.372],[2.363,4.311,-4.378],[.91,4.311,-4.389],[8.783,1.907,2.372],[8.213,4.976,9.553]]
  for(let i=0;i<3;i++){
    const g=group(scene),head=group(g,0,.218,.069)
    ball(g,'#e2c398',0,.139,0,.099,.086,.141,9)
    ball(head,'#794835',0,.013,.012,.095,.079,.092,9)
    ball(head,'#f2e1c4',0,-.014,.061,.078,.049,.053,8)
    ball(head,black,0,-.015,.092,.042,.032,.019,7)
    rod(head,'#db8d38',[0,0,.077],[0,-.009,.157],.035,.002,5)
    box(g,brown,0,.133,-.167,.083,.026,.156).rotation.x=.3
    const wings=[]
    for(const s of pair){
      ball(head,black,s*.064,.014,.072,.016,.018,.015,6)
      ball(head,'#fff',s*.068,.02,.082,.005,.006,.005,6)
      rod(g,'#905d2a',[s*.036,.014,.032],[s*.036,.073,0],.009,.008,5)
      const wing=group(g,s*.054,.19,-.012)
      ball(wing,'#815036',s*.068,-.022,-.073,.097,.028,.126,7)
      box(wing,'#dfbf86',s*.132,-.006,-.071,.012,.012,.146)
      wings.push(wing)
    }
    const perch=new T.Vector3()
    // Flight is evaluated before its dependent pose, including after a seek.
    for(const part of [...wings,head])part.userData.moving=true
    animate(g,(t,e)=>{
      const q=(t+i*9.69)%48/8, k=Math.floor(q),f=smooth(.721,1,q-k)
      const a=spots[k],b=spots[(k+1)%spots.length]
      const start=mix(a[0],b[0],f),z=mix(a[2],b[2],f)
      const fly=Math.max(e.near('bird',perch.fromArray(a)),e.gust(7.8-i*.31))
      const flying=Math.min(1,Math.max(sin(f*PI)*6,fly*4))
      wings.forEach((wing,j)=>{wing.rotation.z=pair[j]*(-.927+flying*(.927+sin(44*t+i)*.83))})
      head.rotation.x=flying<.01?.24*(1+sin(t*4+i)):0
      head.rotation.y=.409*sin(t*2.2+i)
      g.position.set(start+fly*(4+i),mix(a[1],b[1],f)+sin(f*PI)*3.448+fly*(4.2+i),z-fly*(1+i))
      g.rotation.y=flying>.035?Math.atan2(b[0]-a[0],b[2]-a[2]):k===2||k===3?PI+.363:sin(k+i)*1.191
      g.rotation.x=(k===2||k===3)&&flying<.01?.592*(1+sin(t*3.711+i)):0
    })
  }
}
export function buildShrine(scene){
  const p=group(scene,0,0,0,'社殿与参道')
  torii(p,plot.axis,0,plot.gate)
  stairLights(p)
  hall(p)
  chozuya(p)
  wishes(p)
  inari(p)
  sparrows(p)
}

