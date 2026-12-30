import {T,PI,TAU,group,box,ball,cyl,rod,tube,ring,flatRing,mesh,plane,floor,shade,mat,paint,pick,animate} from './art.js'
import {r,sin,cos,timber,walnut,redwood,ink,iron,brass,gold,cream,teal,slate,coral,lamps,leaf,crate,pot,herb,illustration,aura,bowlColors} from './studio-craft.js'
import {orrery} from './studio-stars.js'
import {rooms} from './studio-room.js'
import {flowers} from './studio-flowers.js'

const posts='#502921',beams='#77412b',wood=[walnut,'#96512f','#ac5e37','#b46b3b','#9a5032']
const glass=mat('#9fd3e2',{transparent:true,opacity:.25,depthWrite:false,side:T.DoubleSide})
const plaster='#f0d6a1'
function flooring(p){
 // Small, separate foundation piers leave the storage bays open to view.
 for(let x of [-3.27,-1.55,1.5,3.54,4.61])for(let z of [-3.4,0,3.32,4.88]){
   cyl(p,'#796861',x,-.93,z,.235,.287,.245,8)
   box(p,posts,x,-.542,z,.268,.74,.263)
 }
 box(p,timber,.64,-.163,.65,8.23,.194,8.78)
 for(let j=0;j<3;j++){
   crate(p,-2.62+j*.82,-1.015,4.23,.768,.647,.83)
   pot(p,2.36+j*.39,-1.028,4.68,.31+r()*.32,pick(r,bowlColors),j!==1)
   crate(p,4.21,-1.019,-2.15+j*.94,.62,.5,.68)
 }
 const grain=paint(1024,256,c=>{
   c.fillStyle='#f5dbbc';c.fillRect(0,0,1024,256)
   for(let i=0;i<420;i++){
     c.strokeStyle=pick(r,['#fff3cc3d','#8f3d1d2c','#451f1524'])
     const a=r()*256,x=r()*1024
     c.lineWidth=r()**3*3+.4;c.beginPath();c.moveTo(x,a)
     c.bezierCurveTo(x+80,a+4,x+200,a-2,x+200+r()*626,a+r()*9);c.stroke()
   }
 })
 const boards=wood.map(c=>new T.MeshPhongMaterial({color:c,map:grain,shininess:16,specular:'#644b39'}))
 for(let j=0;j<6;j++)box(p,pick(r,boards),.64,-.051,3.56+j*.271,8.23,.109,.261)
 for(let j=0;j<4;j++)box(p,pick(r,boards),3.7+j*.298,-.051,-.155,7.153,.106,.287).rotation.y=PI/2
 box(p,teal,.029,-.036,-.08,7.005,.096,7.06)
 const weave=paint(512,512,c=>{
   c.fillStyle='#e2c883';c.fillRect(0,0,512,512)
   for(let i=0;i<512;i+=5){
     c.fillStyle='#a58a4f6a';c.fillRect(i,0,2,512)
     c.fillStyle='#faf3acb0';c.fillRect(i+2,0,1,512)
   }
   for(let j=0;j<512;j+=6){
     c.fillStyle='#9e89552b';c.fillRect(0,j,512,2)
   }
 })
 const straw=mat('#fff',{map:weave})
 for(let i=0;i<4;i++)for(let j=0;j<2;j++){
   const x=-2.575+i*1.739,z=-1.815+j*3.474
   box(p,straw,x,.014,z,1.665,.026,3.454)
   box(p,'#91683a',x-.849,.018,z,.013,.025,3.454)
 }
 // The line of the stairs continues into the stepping stone path.
 for(let j=0;j<4;j++){
   const z=5.207+j*.32,y=-.21-j*.21
   box(p,beams,.65,y-.134,z,2.05,.23,.252)
   box(p,boards[j],.65,y-.043,z,2.19,.086,.344)
   for(let x of [-.17,1.47])box(p,posts,x,(y-1)*.5,z,.14,1+y,.141)
 }
 box(p,'#aea08d',.65,-1,6.55,2.36,.152,.615)
 for(const s of [-1,1]){
   let slipper=group(p,.19+s*.113,-.908,6.58)
   slipper.rotation.y=s*.26
   ball(slipper,'#733b26',0,0,0,.096,.033,.218)
   ball(slipper,'#d89a51',0,.021,0,.088,.026,.205)
   ball(slipper,teal,0,.067,-.09,.091,.063,.113)
   box(slipper,cream,0,.119,-.092,.113,.009,.016)
 }
}
function holePanel(g,w,h,c,radius){
 const a=w/2,b=h/2,s=new T.Shape()
 s.moveTo(-a,-b);s.lineTo(a,-b);s.lineTo(a,b);s.lineTo(-a,b);s.closePath()
 const hole=new T.Path()
 hole.absarc(0,0,radius,0,TAU,true);s.holes.push(hole)
 mesh(g,new T.ExtrudeGeometry(s,{depth:.126,curveSegments:44,bevelEnabled:false}),c,0,0,-.063)
}
function frame(p){
 box(p,plaster,.043,1.787,-3.62,7.169,3.574,.148)
 for(let i=0;i<30;i++)box(p,pick(r,wood),-3.387+i*.236,1.74,-3.72,.23,3.48,.092)
 for(let x of [-3.37,-1.79,1.95,3.51])box(p,posts,x,1.843,-3.495,.155,3.686,.21)
 const side=group(p,3.558,1.81,-.12)
 side.rotation.y=-PI/2
 holePanel(side,7.17,3.59,plaster,1.223)
 ring(side,timber,0,0,0,1.231,.111,54)
 ring(side,brass,0,0,.103,1.231,.019,54)
 mesh(side,new T.CircleGeometry(1.21,44),glass)
 for(let y of [-.78,-.64,.66])box(side,timber,0,y,.044,2*Math.sqrt(1.48-y*y),.034,.041)
 for(let j=0;j<27;j++)box(side,pick(r,wood),-3.444+j*.263,-1.441,-.043,.255,.728,.13)
 for(const x of [-3.4,3.53]){
   for(let z of [-3.53,3.43]){
     box(p,posts,x,1.89,z,.186,3.77,.188)
     box(p,brass,x,.122,z,.199,.158,.201)
   }
   box(p,beams,x,3.61,.12,.21,.216,7.89)
   box(p,timber,x,.151,-.04,.123,.233,7.12)
 }
 // Two stacked glass leaves on either side of the central cutaway.
 for(let s of [-1,1]){
   const x=s<0?-2.55:3.007,z=3.431,w=s<0?1.635:.988
   box(p,beams,x,3.581,z,w,.17,.195)
   box(p,posts,x,2.963,z,w,.102,.178)
   box(p,timber,x,.286,z,w,.51,.081)
   for(let i=0;i<=4;i++){
     const a=x-w/2+w*i/4
     box(p,beams,a,1.467,z,.051,2.924,.077)
     box(p,walnut,a,3.24,z,.042,.51,.052)
     box(p,walnut,a-.144,3.24,z,.024,.51,.049)
   }
   for(let j=0;j<=6;j++)box(p,walnut,x,.544+j*.398,z,w,.036,.088)
   plane(p,glass,x,1.72,z,w,2.42)
   box(p,timber,x-s*w/2,1.52,z,.09,2.86,.115)
   box(p,brass,x-s*w/2,1.27,z+.058,.045,.23,.037)
   box(p,lamps,x,3.241,z-.046,w,.48,.018)
   for(let j=0;j<2;j++){
     const edge=group(p,x+(j-.5)*w*.5,1.724,z+.038)
     edge.rotation.z=-.434
     plane(edge,glass,0,0,0,.099,.59)
     plane(edge,glass,.089,.05,0,.028,.46)
   }
 }
 box(p,timber,0,.057,3.393,7.016,.095,.153)
 // Truncated wall and cedar wainscot on the cut side.
 box(p,plaster,-3.39,.438,.035,.125,.83,6.908)
 box(p,beams,-3.38,.833,.044,.154,.095,6.918)
 for(let j=0;j<22;j++)box(p,pick(r,wood),-3.46,.459,-3.253+j*.305,.061,.739,.291)
 for(let x of [-2.33,2.06]){
   box(p,posts,x,3.945,-1.745,.114,.151,3.636).rotation.x=-.16
   box(p,timber,x,3.754,-1.78,.141,.165,3.816)
 }
 for(let i=0;i<2;i++){
   const x=i?3.52:-3.39,s=i?-1:1
   box(p,beams,x+s*.555,3.673,1.12,1.344,.135,.144)
   rod(p,timber,[x,3.623,2.332],[x+s*.826,3.673,1.12],.058)
   box(p,posts,x+s*(i?.618:.856),3.684,3.652,i?1.38:1.868,.121,.242)
   for(let j=0;j<3;j++){
     const a=x+s*j*.532
     box(p,walnut,a,3.696,4.06,.065,.08,.936)
   }
   for(let j=0;j<10;j++){
     const u=3.58+j*.117
     box(p,j%2?slate:'#516071',x+s*(i?.324:.531),3.917-j*.013,u,i?1.601:2.015,.082,.132)
   }
   for(let j=0;j<(i?6:8);j++){
     const a=x+s*(j*.254-.364)
     rod(p,slate,[a,3.986,3.556],[a,3.839,4.728],.073)
     rod(p,'#778094',[a,3.839,4.722],[a,3.839,4.741],.042)
   }
   for(let j=0;j<11;j++)leaf(p,x+s*(r()*(i?1.346:1.72)-.345),3.978,3.81+r()*.799,j%2?'#fd871e':'#d43e14',.084+r()*.057)
 }
 box(p,posts,.065,3.633,-3.365,7.738,.214,.218)
}
function roof(p){
 // The tiled rear slope ends around a real circular aperture above the instrument.
 const g=group(p,.124,4.036,-1.587)
 g.rotation.x=-1.731
 // Local Y points to the back along the pitch. Centre the opening at the instrument.
 const panel=group(g,-.124,-1.607,0)
 const s=new T.Shape()
 s.moveTo(-3.85,-1.33);s.lineTo(4.34,-1.33);s.lineTo(4.34,4.72);s.lineTo(-3.85,4.72);s.closePath()
 const hole=new T.Path();hole.absarc(0,0,1.107,0,TAU,true);s.holes.push(hole)
 // Face the outer surface towards the sky.
 mesh(panel,new T.ExtrudeGeometry(s,{depth:.117,curveSegments:38,bevelEnabled:false}),slate)
 ring(panel,timber,0,0,.116,1.124,.089,64)
 ring(panel,brass,0,0,.189,1.114,.034,64)
 const roofTile=['#334056','#44536a','#4a5668','#526078','#3e495f']
 function cut(x,extra=0){return Math.sqrt(Math.max(0,1.17**2-Math.max(0,Math.abs(x)-extra)**2))}
 for(let i=0;i<27;i++){
   const x=-3.834+i*.313,d=cut(x)
   for(let j=0;j<15;j++){
     const y=-1.326+j*.403
     if(y+.403>-d&&y<d&&d>0)continue
     box(panel,pick(r,roofTile),x,y+.202,.144,.313,.395,.073).rotation.x=-.094
   }
   const runs=d>0?[[-1.339,-d],[d,4.738]]:[[-1.339,4.738]]
   for(let [a,b] of runs)if(b-a>.04)rod(panel,pick(r,roofTile),[x,a,.206],[x,b,.206],.078,.078,10)
   for(let y of [-1.34,4.739]){
     rod(panel,'#242e42',[x,y-.037,.207],[x,y+.037,.207],.087,.087,12)
     rod(panel,'#69717f',[x,y-.049,.207],[x,y+.049,.207],.049,.049,12)
   }
 }
 for(let y of [-1.37,4.75]){
   box(panel,beams,.244,y,-.047,8.55,.16,.18)
   box(panel,slate,.244,y,.119,8.56,.139,.153)
 }
 for(let x of [-4.004,4.52]){
   box(panel,timber,x,1.71,-.033,.171,6.217,.235)
   box(panel,'#394258',x,1.71,.12,.21,6.217,.186)
   rod(panel,'#536172',[x,-1.468,.269],[x,4.817,.269],.126,.126,12)
   rod(panel,'#293147',[x,-1.47,.269],[x,-1.519,.269],.141,.141,12)
 }
 for(let y of [-1.448,-1.323])rod(panel,'#2b374c',[-4.134,y,.31],[4.67,y,.31],.105,.105,12)
 for(let j=0;j<72;j++){
   const x=-3.8+r()*8.19,y=r()>.58?3.312+r()*1.197:-1.07+r()*2.21
   if(x*x+y*y<1.44)continue
   const patch=group(panel,x,y,.281)
   patch.rotation.x=PI/2
   leaf(patch,0,0,0,pick(r,['#b93314','#e55216','#ffae28','#df4313']),.097+r()*.07)
 }
 // A transverse half-truss records the line of the missing roof.
 for(let i=0;i<2;i++){
   const x=i===0?-3.409:3.542
   box(p,timber,x,4.042,2.62,.197,.191,3.666).rotation.x=.248
   box(p,beams,x,3.729,2.58,.201,.187,3.613)
   box(p,timber,x,3.959,2.474,.133,.43,.124)
   box(p,posts,x,4.128,1.217,.19,1.137,.186)
   box(p,timber,x,3.609,4.327,.254,.194,.681)
   box(p,beams,x,3.711,4.547,1.936,.123,.174)
 }
}
function lantern(p,x,y,z){
 const g=group(p,x,y,z)
 rod(g,timber,[0,0,0],[0,-.39,0],.012)
 ball(g,lamps,0,-.614,0,.216,.313,.216,16)
 for(let i=-3;i<=3;i++)flatRing(g,'#d1803c',0,-.614+i*.067,0,.219*Math.sqrt(1-i*i*.048),.009,16)
 for(let d of [-1,1])cyl(g,timber,0,-.612+d*.289,0,.121,.121,.089)
 cyl(g,coral,0,-1.081,0,.023,.037,.21)
 aura(g,0,-.61,0,'#ffb334',1.68)
 animate(g,(t,e)=>{g.rotation.z=.03*sin(t*1.5+x)+.11*e.gust(x-8)})
}
function details(p){
 for(let x of [-2.77,2.731])lantern(p,x,3.658,1.12)
 const fan=group(p,1.971,3.566,-1.45)
 cyl(fan,brass,0,.22,0,.032,.032,.475)
 cyl(fan,timber,0,0,0,.154,.112,.191)
 for(let i=0;i<4;i++){
   const wing=group(fan);wing.rotation.y=i*PI/2
   box(wing,beams,.559,0,0,.914,.039,.19).rotation.x=.124
   box(wing,gold,.206,0,0,.204,.05,.074)
 }
 animate(fan,t=>{fan.rotation.y=-t*.59})
 // Dried persimmon strings, rolled reed shade and a blown-glass wind chime.
 for(let i=0;i<7;i++){
   const strand=group(p,-3.308+i*.236,3.75,4.559)
   const n=3+i%3
   rod(strand,cream,[0,0,0],[0,-.179*n-.125,0],.008)
   for(let j=0;j<n;j++){
     ball(strand,pick(r,['#d8420c','#ec6613','#ef871e']),0,-.198-j*.178,0,.087,.09,.085,8)
     cyl(strand,'#61431c',0,-.115-j*.178,0,.052,.032,.04,6)
   }
   animate(strand,(t,e)=>{strand.rotation.z=(.033+e.gust(-11)*.19)*sin(t*2.3+i*.32)})
 }
 for(let i=0;i<21;i++)rod(p,i%2?'#c68844':'#f0c374',[3.65,3.582-i*.045,2.341],[3.65,3.582-i*.045,3.61],.019)
 rod(p,'#c9994f',[3.65,2.658,2.34],[3.65,2.658,3.615],.109)
 for(let z of [2.511,3.443])cyl(p,timber,3.65,3.138,z,.014,.014,.986)
 const chime=group(p,2.95,3.729,4.56)
 rod(chime,ink,[0,0,0],[0,-.746,0],.007)
 ball(chime,glass,0,-.279,0,.151,.159,.151)
 flatRing(chime,brass,0,-.387,0,.106,.014,16)
 ball(chime,coral,0,-.41,0,.03)
 box(chime,'#c9ecf2',0,-.724,0,.127,.38,.011)
 box(chime,coral,0,-.704,.01,.08,.105,.005).rotation.z=.6
 animate(chime,(t,e)=>{chime.rotation.z=(.072+.32*e.gust(-5))*sin(t*3.74);chime.rotation.y=.38*sin(t*1.3)})
 for(let i=0;i<13;i++){
   const k=group(p,4.456,3.605-i*.243,4.52)
   ring(k,'#845734',0,0,0,.145,.018,12)
   k.rotation.y=i%2?0:1.43
   if(i%3===0)cyl(k,brass,0,.014,0,.116,.03,.19,8)
 }
 cyl(p,'#867971',4.462,.244,4.51,.354,.296,.492,12)
 cyl(p,'#66afbd',4.462,.49,4.51,.307,.307,.018,24)
 flatRing(p,'#b2a389',4.462,.493,4.51,.323,.052,14)
 // Brass refractor.
 const scope=group(p,3.624,0,4.117)
 shade(scope,0,.005,0,.829,.698)
 for(let i=0;i<3;i++){
   const a=i*TAU/3
   rod(scope,beams,[.53*cos(a),0,.53*sin(a)],[0,1.36,0],.034,.057)
   rod(scope,brass,[.36*cos(a),.437,.36*sin(a)],[0,.438,0],.017)
 }
 ball(scope,iron,0,1.397,0,.149)
 const barrel=group(scope,0,1.521,0);barrel.rotation.z=.564;barrel.rotation.y=-.67
 for(const [a,b,rad,c] of [[-.921,-.61,.078,iron],[-.707,.71,.131,brass],[.514,.821,.173,gold],[-.41,-.293,.161,timber],[.258,.34,.163,timber],[.806,.836,.175,ink],[.826,.845,.134,'#2982a1']])rod(barrel,c,[a,0,0],[b,0,0],rad,rad,16)
 const parasol=group(p,3.78,.019,1.617)
 parasol.rotation.z=.145
 cyl(parasol,coral,0,.82,0,.172,.032,1.627,14)
 for(let i=0;i<12;i++)rod(parasol,timber,[0,0,0],[.173*cos(i*.524),1.618,.173*sin(i*.524)],.008)
 cyl(parasol,walnut,0,1.03,0,.024,.025,2.04)
 cyl(parasol,cream,0,.76,0,.104,.104,.115)
 pot(p,3.98,.008,2.429,.406,'#b6793b')
 for(let j=0;j<23;j++)ball(p,pick(r,['#6e301d','#b5552c','#ce7845']),3.98+r()*.336-.16,.42+r()*.15,2.429+r()*.311-.165,.063,.082,.066,7)
}
export function buildStudio(scene){
 const p=group(scene,-8,1.05,-5.5,'星见画室')
 flooring(p);frame(p);roof(p);details(p)
 rooms(p);orrery(p);flowers(p)
}

