import {T,PI,TAU,group,box,ball,cyl,rod,tube,ring,flatRing,mesh,plane,floor,shade,mat,paint,pick,animate} from './art.js'
import {r,sin,cos,ink,timber,walnut,redwood,teal,coral,brass,gold,cream,crate,pot,leaves} from './studio-craft.js'

const varieties=[
 // Petal count per layer, layer count, width, palette, heart
 [6,3,.57,['#cb1343','#f6354b','#ff7258'],'#ffe49d'],
 [9,3,.46,['#f15716','#ff8a11','#ffd754'],'#ffde88'],
 [8,1,.74,['#453db7','#7068f8','#b8a5ff'],'#251c51'],
 [10,3,.34,['#bd1136','#ff4054','#ff8551'],'#ffcc31'],
 [8,1,.46,['#e84749','#ff7764','#ffb06e'],'#ffc63e'],
 [12,2,.35,['#ffbb13','#ffe04d','#ffef95'],'#f9b318'],
 [8,1,.61,['#584dbd','#a785ff','#e5ceff'],'#402168']
]
const petalGeo=(()=>{
  // Slightly cupped petals use separate front and back triangles.
  const pts=[0,0,0,-.51,.088,.61,-.426,.157,.904,0,.21,1,.426,.157,.904,.51,.088,.61,0,-.051,.63]
  const uv=[.5,0,0,.61,.074,.904,.5,1,.926,.904,1,.61,.5,.63]
  const indices=[]
  for(let j=0;j<6;j++)indices.push(6,(j+1)%6,j,6,j,(j+1)%6)
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(pts,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(indices);g.computeVertexNormals()
  const n=g.attributes.normal
  for(let j=0;j<7;j++)n.setXYZ(j,0,1,0)
  return g
})()
function petal(p,c,x,y,z,w,h,a,b){
 const m=mesh(p,petalGeo,c,x,y,z)
 m.scale.set(w,h,h);m.rotation.order='YXZ';m.rotation.y=a;m.rotation.x=b
 return m
}
function bloom(g,i,width){
 const [count,tiers,size,hues,core]=varieties[i]
 if(i===6){
   for(let j=0;j<12;j++){
     const a=j*2.4
     ball(g,hues[j%3],.023*cos(a),.019*j,.023*sin(a),.021,.029,.02,6)
   }
   return
 }
 for(let j=0;j<tiers;j++){
   const h=width*(1-j*.235)
   for(let k=0;k<count;k++){
     const a=k*TAU/count+j*.29
     petal(g,hues[Math.min(2,j+(k%3?0:1))],0,.006*j,0,size*h,h,a,-.022-.39*j-r()*.225)
   }
 }
 ball(g,core,0,tiers===1?.023:width*.424,0,width*.226,width*.194,width*.226,8)
}
const tin=new T.MeshPhongMaterial({color:'#819398',specular:'#a7e1fa',shininess:12})
function bouquet(p,x,y,z,h,i,quantity){
 const bucket=group(p,x,y,z)
 shade(p,x,y,z,h*.908,h*.89)
 cyl(bucket,tin,0,h*.5,0,h*.548,h*.35,h,12)
 for(let d of [.15,.85,.99])flatRing(bucket,'#d3d6ca',0,h*d,0,h*(.368+d*.202),.014,12)
 cyl(bucket,ink,0,h*.986,0,h*.526,h*.526,.009)
 ring(bucket,'#b7bbbe',0,h*.782,h*.146,h*.533,.009,15,PI).rotation.x=-2.627
 const stems=group(bucket,0,h*.849,0)
 const grow=i===6?1.35:1
 for(let k=0;k<quantity;k++){
   const a=k*2.4,rad=Math.sqrt(k/quantity)*h*.878
   const x=rad*cos(a),z=rad*sin(a),y=(.95+r()*.4-rad*.712)*h*grow
   rod(stems,pick(r,leaves),[x*.113,0,z*.113],[x,y,z],.012,.009,5)
   for(let j of [-1,1])petal(stems,pick(r,leaves),x*.5,y*.47,z*.5,.078,h*.527,a+j*1.71,-.416-r()*.531)
   const g=group(stems,x,y,z)
   g.rotation.order='YXZ'
   g.rotation.y=PI*.5-a+(r()-.5)*.462
   g.rotation.x=.453+rad*2.12
   bloom(g,i,h*(.238+r()*.124))
 }
 animate(stems,(t,e)=>{stems.rotation.z=(.027+.145*e.gust(-8+x))*(sin(t*2.41+i*.206)+.331)})
}
function dry(p,x,z,i){
 const g=group(p,x,3.7,z)
 const len=.404+i*.063
 rod(g,'#dfb96e',[0,0,0],[0,-len,0],.009)
 for(let j=0;j<7;j++){
   const a=j*2.4,b=.117*r(),x=b*cos(a),z=b*sin(a)
   rod(g,'#92732c',[0,-len*.55,0],[x,-len,z],.009)
   ball(g,i%2?'#b95328':'#e4a833',x,-len-r()*.171,z,.058,.103,.049,6)
 }
 flatRing(g,cream,0,-len*.741,0,.054,.011,10)
 animate(g,(t,e)=>{g.rotation.z=(.045+e.gust(-10.6)*.233)*sin(2.634*t+i*.51)})
}
function sundries(p){
 const spray=group(p,-1.08,.931,.061)
 cyl(spray,teal,0,.143,0,.101,.123,.279)
 cyl(spray,brass,0,.311,0,.034,.053,.066)
 rod(spray,brass,[0,.315,0],[.187,.389,0],.016,.036)
 ball(spray,coral,-.074,.377,0,.052)
 const shears=group(p,.364,.929,.304)
 shears.rotation.y=.338
 for(let j of [-1,1]){
   flatRing(shears,ink,.047*j,0,0,.046,.012,12)
   rod(shears,'#dee7e1',[.045*j,0,.041],[-.056*j,.012,.238],.017,.003)
 }
 cyl(shears,brass,0,.02,.127,.019,.019,.014)
 for(let j=0;j<9;j++)flatRing(p,'#b7824e',-.634,.939+j*.019,.327,.071,.013,12)
 for(let j=0;j<3;j++)rod(p,'#d69959',[.714+j*.096,.035,.218],[1.009+j*.11,.625+r()*.125,.413],.061,.096)
 for(let i=0;i<26;i++){
   let x=r()*2.54-1.24,z=.279+r()*.284
   petal(p,pick(r,['#ffd656','#cc273a','#ce4a19','#dd8775','#617a3c']),x,.019,z,.043,.079,TAU*r(),.033)
   if(i%5===0)rod(p,'#4e702d',[x,.017,z],[x+.157,.014,z+.047],.007)
 }
}
export function flowers(p){
 const g=group(p,-2.201,.01,4.427,'檐廊花摊')
 shade(g,0,0,0,1.759,.824)
 for(let x of [-1.107,1.12])for(let s of [-1,1])box(g,timber,x,.419,.354*s,.105,.838,.114)
 box(g,walnut,0,.864,0,2.428,.111,.928)
 box(g,timber,0,.701,0,2.214,.229,.816)
 for(let j=0;j<3;j++){
   box(g,redwood,(j-1)*.721,.702,.42,.696,.192,.054)
   ball(g,brass,(j-1)*.721,.694,.471,.037)
 }
 crate(g,-.602,0,.005,1.071,.298,.651)
 crate(g,.216,0,-.157,.572,.472,.429)
 bouquet(g,-.814,.926,-.073,.574,3,16)
 bouquet(g,-.333,.926,.103,.478,1,15)
 bouquet(g,.143,.926,-.139,.621,2,16)
 bouquet(g,.73,.926,.021,.543,0,18)
 bouquet(g,1.107,.926,-.194,.477,6,13)
 bouquet(g,-1.092,.021,.352,.499,6,9)
 bouquet(g,-.693,.312,.262,.411,5,11)
 bouquet(g,-.184,.036,.466,.434,0,13)
 bouquet(g,.761,.036,.264,.348,4,9)
 sundries(g)
 for(let i=0;i<3;i++)dry(p,-3.232+.276*i,3.663,i)
 const sign=group(g,.29,.424,.501)
 sign.rotation.x=-.113
 box(sign,timber,0,-.173,0,.062,.541,.059)
 box(sign,walnut,0,0,.015,.721,.383,.069)
 plane(sign,mat('#fff',{map:paint(320,160,(c,w,h)=>{
   c.fillStyle='#e7b373';c.fillRect(0,0,w,h)
   c.fillStyle='#6b301f';c.font='bold 68px KaiTi, serif';c.textAlign='center';c.fillText('庭の花',160,87)
   c.font='22px Georgia';c.fillText('F L O R I S T',160,124)
 })}),0,0,.054,.668,.341)
 // A muted reflection caught in the blue glass panes behind the stand.
 const reflect=paint(256,384,c=>{
   for(let i=0;i<45;i++){
     c.fillStyle=pick(r,['#fc463ca6','#b286f59c','#e999239b','#ffc02a85'])
     c.beginPath();c.arc(r()*256,216+139*r(),7+r()*17,0,TAU);c.fill()
   }
   c.strokeStyle='#fffffd96';c.lineWidth=6;c.beginPath();c.moveTo(24,161);c.lineTo(74,53);c.stroke()
 })
 plane(p,mat('#fff',{map:reflect,transparent:true,opacity:.45,depthWrite:false}),-2.546,1.827,3.446,1.558,2.083)
}
