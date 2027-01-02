import {T,PI,TAU,group,mesh,box,ball,cyl,rod,ring,flatRing,plane,floor,shade,mat,paint,pick,animate,smooth} from './art.js'
import {r,sin,cos,brass,timber,gold,walnut,slate,teal,cream,spark,ink,coral,aura,haloMap} from './studio-craft.js'

function instruments(p){
 const g=group(p,-1,.012,1.13)
 shade(g,0,0,0,.53,.41)
 for(let s of [-1,1]){
   cyl(g,brass,0,.26+s*.106,0,s<0?.014:.094,s<0?.094:.014,.21)
   cyl(g,walnut,0,.26+s*.22,0,.143,.143,.049)
   for(let a of [0,2,4])cyl(g,gold,.108*cos(a),.26,.108*sin(a),.013,.013,.44,6)
 }
 flatRing(g,brass,.48,.042,.05,.24,.027,24)
 cyl(g,slate,.48,.032,.05,.228,.235,.045,24)
 for(let j=0;j<8;j++)rod(g,gold,[.48,.06,.05],[.48+.2*cos(j*PI/4),.06,.05+.2*sin(j*PI/4)],.008)
 const arm=group(p,1,.015,.95);arm.rotation.y=.68
 shade(arm,0,0,0,.46,.29)
 ring(arm,brass,0,.53,0,.48,.035,24,PI/2).rotation.z=PI*1.25
 for(let x of [-1,0,1])rod(arm,brass,[0,.56,0],[.36*x,.53-.48*(x?.707:1),0],.028)
 rod(arm,teal,[-.34,.45,0],[.25,.36,0],.055)
}
function skyGlobe(p){
 const map=paint(1024,512,(ctx,w,h)=>{
   const grad=ctx.createLinearGradient(0,0,0,h)
   ;['#dfffff','#3cecff','#11b6f5','#2680eb','#2a54c1','#5ddaff'].forEach((c,i)=>grad.addColorStop(i/5,c))
   ctx.fillStyle=grad;ctx.fillRect(0,0,w,h)
   for(let j=0;j<25;j++){
     const shade=ctx.createLinearGradient(0,0,w,0)
     for(let i=0;i<7;i++)shade.addColorStop(i/6,'rgba(173,254,255,'+(i&&i!==6?r()*.6:0)+')')
     ctx.strokeStyle=shade;ctx.lineWidth=.8+r()**3*24;ctx.beginPath()
     for(let x=0;x<w;x+=3)ctx.lineTo(x,j*23+17*sin(x/65+j*.44)+10*sin(x/28+j*.62))
     ctx.stroke()
   }
   for(let i=0;i<700;i++){
     const x=w*r(),y=h*r(),d=r()**6*5+1
     ctx.fillStyle=i%3?'#e2fdff':'#fff6c2'
     ctx.fillRect(x,y,2,d);ctx.fillRect(x-d*.5,y+d*.5,d,.9)
   }
 })
 map.wrapS=T.RepeatWrapping
 const m=new T.MeshBasicMaterial({map})
 m.onBeforeCompile=shader=>{
   shader.vertexShader='varying float sheen;\n'+shader.vertexShader.replace('#include <project_vertex>',`#include <project_vertex>
     sheen = pow(1.0-abs(dot(normalize(normalMatrix * normal), normalize(-mvPosition.xyz))), 2.3);`)
   shader.fragmentShader='varying float sheen;\n'+shader.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
     diffuseColor.rgb += sheen*vec3(.69,.99,1.);`)
 }
 const planet=ball(p,m,0,0,0,.72,.72,.72,56)
 planet.rotation.z=.3
 return m
}
function markings(g,j,rad){
 ring(g,'#ae6b28',0,0,0,rad,.042,80)
 ring(g,gold,0,0,.025,rad-.008,.023,80)
 ring(g,brass,0,0,-.027,rad+.018,.012,72)
 for(let i=0;i<64;i++){
   const a=TAU*i/64, k=i%4?.042:.083
   box(g,i%4?brass:spark,cos(a)*(rad-.046),sin(a)*(rad-.046),.024,k,.014,.015).rotation.z=a
   if(i%16===0){
     box(g,gold,cos(a)*rad,sin(a)*rad,.033,.114,.114,.051).rotation.z=a+PI/4
     ball(g,j===0?'#45ccd6':slate,cos(a)*rad,sin(a)*rad,.073,.046,.046,.042,8)
   }
 }
}
function wallStars(p){
 const g=group(p,1.759,2.45,-3.475)
 const star=new T.MeshBasicMaterial({color:'#afffff',transparent:true,depthWrite:false})
 const stars=[[.06,.54],[.37,.66],[.67,.43],[1.06,.51],[.93,.18],[1.25,-.05],[.84,-.43],[1.46,-.6]]
 for(let i=0;i<stars.length;i++){
   const [x,y]=stars[i]
   plane(g,star,x,y,0,.088,.016)
   plane(g,star,x,y,0,.017,.087)
   if(i>0)rod(g,star,[...stars[i-1],0],[x,y,0],.005)
 }
 const c=group(p,.35,4.055,-1.28)
 c.rotation.x=-1.731
 for(let k=0;k<36;k++)ball(c,star,r()*3-1.5,r()*2.5,0,.017,.019,.01,6)
 animate(g,(t,e)=>{g.position.x=1.759+sin(t*.32)*.12;g.position.y=2.45+cos(t*.4)*.12;star.opacity=.56+.38*e.cloud})
 animate(c,t=>{c.rotation.z=.13*sin(t*.19)})
}
export function orrery(p){
 const center=group(p,0,1.62,0,'浑天仪')
 shade(p,0,.008,0,1.91,1.59)
 const pool=new T.MeshBasicMaterial({color:'#64ecff',map:haloMap,transparent:true,opacity:.92,depthWrite:false,blending:T.AdditiveBlending})
 floor(p,pool,0,.048,0,4.9,4.9).renderOrder=4
 for(const [h,rt,rb,y,c] of [[.12,.82,.92,.06,timber],[.048,.77,.82,.14,brass],[.12,.68,.75,.22,walnut],[.092,.56,.74,.31,gold],[.11,.39,.52,.4,teal],[.14,.29,.41,.52,brass]]){
   cyl(p,c,0,y,0,rt,rb,h,24)
 }
 for(let i=0;i<20;i++){
   const a=i*PI*.1
   ball(p,brass,.722*cos(a),.215,.722*sin(a),.047,.053,.047,6)
 }
 for(let s of [-1,1]){
   rod(p,walnut,[s*.52,.2,0],[s*1.3,1.57,0],.096,.058)
   rod(p,gold,[s*1.05,1.62,0],[s*1.44,1.62,0],.04,.083)
   ball(p,brass,s*1.31,1.62,0,.127)
 }
 ring(center,brass,0,0,0,1.306,.045,48,PI).rotation.z=PI
 const layers=[0,1,2].map(j=>{
   const a=group(center)
   markings(a,j,1.23-j*.121)
   return a
 })
 const orbit=group(center)
 for(const [i,c] of [coral,gold,cream,'#7ff1ff'].entries()){
   const rad=1.45+.08*i
   const a=group(orbit)
   a.rotation.y=i*PI/2+.42
   const y=.32*sin(i*7+2)
   ball(a,c,rad,y,0,.085+.024*i)
   if(i===1)flatRing(a,brass,rad,y,0,.178,.017,20).rotation.x=.89
   if(i===0)aura(a,rad,y,0,'#ffd37e',.58)
 }
 const planet=skyGlobe(center)
 const halo=aura(center,0,0,0,'#39d7ff',5.8,.72)
 const light=new T.PointLight('#54d9ff',6.3,5.5,1.65)
 center.add(light)
 const flecks=group(center),burst=group(center)
 for(let i=0;i<69;i++){
   const a=r()*TAU,rad=.85+r()*.91,y=1.48*(r()*2-1)
   ball(flecks,spark,rad*cos(a),y,rad*sin(a),.015,.025,.015,6)
   ball(burst,spark,cos(a),(r()-.5)*.25,sin(a),.014,.027,.014,6)
 }
 animate(orbit,t=>{orbit.rotation.y=-t*.31;orbit.rotation.x=.26*sin(t*.52)})
 animate(flecks,t=>{flecks.rotation.y=t*.28;flecks.position.y=.105*sin(.54*t)})
 animate(burst,t=>{
   const u=(t+16)%30
   burst.visible=u<2
   burst.scale.setScalar(.76+u*.92)
   burst.position.y=u*.22
 })
 for(let j=0;j<3;j++)animate(layers[j],t=>{
   const a=(t-74)*TAU/30
   layers[j].rotation.set([.48,-.69,.99][j]*sin(a),[1.12,-.58,.82][j]*sin(a*.5),a*(j===1?-2:1),'YXZ')
 })
 animate(center,(t,e)=>{
   const u=(t+1)%30-15,pulse=Math.exp(-u*u*4),phase=sin(t*1.94)
   planet.map.offset.x=.047*t
   planet.color.setRGB(1+pulse*.92,1+.067*phase+pulse,1.05+pulse)
   halo.material.opacity=.73+pulse*.26+.09*phase
   halo.scale.setScalar(5.7+pulse*3.4+.29*phase)
   light.intensity=6.3+phase*1.3+pulse*6+e.cloud*1.8
 })
 instruments(p);wallStars(p)
}
