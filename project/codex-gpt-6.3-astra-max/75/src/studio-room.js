import {T,PI,TAU,group,box,ball,cyl,rod,tube,ring,flatRing,plane,floor,shade,mesh,mat,lit,paint,pick,animate,smooth,clamp,mix} from './art.js'
import {r,sin,cos,timber,walnut,redwood,ink,iron,brass,gold,cream,teal,slate,coral,lamps,leaf,crate,pot,herb,illustration,aura,bowlColors,steam,book,clockFace,lamp,haloMap} from './studio-craft.js'

function table(p,x,z,w,h,d,c=walnut){
 const g=group(p,x,.026,z)
 shade(g,0,0,0,w*.78,d*.93)
 box(g,timber,0,h-.123,0,w-.145,.098,d-.147)
 box(g,c,0,h-.051,0,w,.102,d)
 for(let a of [-1,1])for(let b of [-1,1])box(g,timber,a*(w*.5-.127),h*.5-.034,b*(d*.5-.122),.103,h-.065,.102)
 return group(g,0,h,0)
}
function pillow(p,x,z,c){
 const g=group(p,x,.043,z)
 shade(g,0,0,0,.612,.537)
 ball(g,c,0,.076,0,.478,.11,.43)
 for(const a of [-1,1])for(const b of [-1,1])ball(g,c,a*.268,.069,b*.245,.181,.093,.162,8)
 ball(g,gold,0,.178,0,.021)
 return g
}
function drawing(p){
 const g=group(p,-1.507,.033,2.129)
 g.rotation.y=.283
 shade(g,0,0,0,.856,.746)
 for(let x of [-.49,.49])rod(g,walnut,[x,0,0],[x*.21,1.76,-.241],.037,.045)
 rod(g,timber,[0,0,-.719],[0,1.851,-.24],.052)
 box(g,redwood,0,.612,-.071,1.33,.078,.203)
 box(g,walnut,0,1.289,-.202,.065,1.674,.055)
 box(g,cream,0,1.297,-.076,1.119,1.345,.047).rotation.x=-.114
 plane(g,illustration('gate'),0,1.297,-.039,1.045,1.269).rotation.x=-.114
 box(g,redwood,0,1.96,-.133,.259,.092,.135)
 ball(g,brass,0,1.955,-.066,.029)
 const palette=group(g,.395,.038,.526)
 ball(palette,'#c99054',0,0,0,.309,.021,.189,15)
 ball(palette,timber,.088,.018,.081,.042,.019,.026)
 const pigments=['#ea321c','#fdaf23','#8ec532','#2ca8bb','#5347c6','#d486e5','#c6224d',cream]
 for(let i=0;i<8;i++)ball(palette,pigments[i],.228*cos(i*.725),.022,.137*sin(i*.725),.045,.018,.045,7)
 const boxKit=group(g,-.795,0,.266);boxKit.rotation.y=.287
 crate(boxKit,0,0,0,.59,.274,.387)
 for(let i=0;i<14;i++){
   const a=group(boxKit,(i%7-3)*.069,.22,.077*(i<7?1:-1));a.rotation.z=(r()-.5)*.48
   cyl(a,cream,0,.1,0,.024,.037,.206,6)
   cyl(a,pigments[i%8],0,.134,0,.032,.034,.044,6)
   cyl(a,iron,0,.213,0,.019,.019,.033,6)
 }
 box(g,teal,-.259,.02,.841,.565,.039,.269)
 for(let i=0;i<8;i++)box(g,pigments[i],-.256+(i%4-1.5)*.127,.048,.841+(i<4?1:-1)*.056,.111,.021,.09)
 for(let i=0;i<2;i++){
   const x=i?-.071:-.36,z=i?.416:.342
   pot(g,x,.027,z,i?.149:.196,i?'#ae8372':teal)
   if(i)cyl(g,'#7d6355',x,.178,z,.093,.093,.009)
   for(let j=0;j<(i?2:9);j++){
     const a=group(g,x,.111,z);a.rotation.z=(r()-.5)*.991;a.rotation.x=(r()-.5)*.73
     const h=.33+r()*.31
     rod(a,i?redwood:walnut,[0,0,0],[0,h,0],.012)
     cyl(a,brass,0,h,0,.021,.017,.07,6)
     cyl(a,pick(r,pigments),0,h+.075,0,.003,.021,.081,6)
   }
 }
 rod(g,'#d99739',[.472,.026,.948],[.826,.026,.78],.017)
 for(let i=0;i<13;i++)ball(g,cream,.722+.144*r(),.016,.574+r()*.141,.012,.008,.01,6)
 const sheets=['maple','draft','sky'].map(illustration)
 for(let i=0;i<5;i++){
   const x=-1.88+r()*1.72,z=.991+r()*2.32
   const page=group(p,x,.039+i*.002,z);page.rotation.y=r()-.5
   const sheet=group(page)
   floor(sheet,sheets[i%3],0,0,.243,.389,.483)
   animate(sheet,(t,e)=>{sheet.rotation.x=-e.gust(-8+x)*(.22+.2*sin(t*6+i))})
 }
 for(let i=0;i<3;i++){
   const paper=group(p,-3.287,.486,1.057+i*.591)
   paper.rotation.y=PI/2;paper.rotation.z=.16*sin(i*3)
   plane(paper,sheets[i],0,0,0,.452,.584)
   box(paper,'#f4cc7b',0,.275,.009,.207,.064,.005)
 }
 for(let i=0;i<3;i++){
   const a=group(p,-3.128+i*.123,.593,2.57+i*.194)
   a.rotation.y=PI/2;a.rotation.x=-.213
   box(a,walnut,0,0,0,.86,1.19,.073)
   box(a,cream,0,0,.048,.777,1.106,.031)
 }
 for(let j=0;j<7;j++){
   const a=group(p,-3.25+r()*.32,.514,.186+r()*.44);a.rotation.z=-.131+r()*.168
   cyl(a,j%2?cream:'#e0c58c',0,0,0,.067,.067,.996,8)
   cyl(a,'#9f7652',0,.5,0,.042,.042,.003,8)
   cyl(a,coral,0,.031,0,.069,.069,.046,8)
 }
 // A scarf and splattered apron share the hook on the cut edge.
 const hook=group(p,-3.241,1.905,3.384)
 rod(hook,brass,[-.124,0,0],[.171,0,0],.014)
 ring(hook,teal,0,-.172,0,.154,.013,16)
 box(hook,teal,0,-.521,.028,.316,.531,.046)
 box(hook,teal,0,-.928,.028,.569,.664,.071)
 box(hook,'#459d99',0,-.98,.071,.319,.257,.017)
 for(let i=0;i<28;i++)ball(hook,pick(r,pigments),.364*r()-.19,-.47-r()*.68,.083,.013+r()*.021,.019,.008,6)
 box(hook,'#cd5222',.183,-.382,.061,.145,.881,.071).rotation.z=.08
 for(let j=0;j<3;j++)box(hook,gold,.211,-.72+j*.064,.101,.146,.026,.01)
}
function kettle(g,x,y,z,c){
 ball(g,c,x,y+.136,z,.176,.137,.173)
 cyl(g,c,x,y+.276,z,.076,.132,.058)
 ball(g,brass,x,y+.319,z,.034)
 ring(g,c,x,y+.217,z,.169,.017,18,PI)
 rod(g,c,[x+.117,y+.112,z],[x+.271,y+.259,z],.066,.038)
}
function tea(p){
 const g=table(p,1.919,1.783,1.897,.458,1.269,'#ad592b')
 pillow(p,1.928,.687,'#b65f27')
 pillow(p,3.124,1.945,'#a14a2b').rotation.y=.27
 pillow(p,1.443,2.917,'#bb4330').rotation.y=-.23
 kettle(g,-.452,.016,-.281,teal)
 for(let i=0;i<2;i++){
   const x=i?-.336:.025,z=i?.092:-.305
   cyl(g,teal,x,.018,z,.152,.133,.033)
   cyl(g,cream,x,.105,z,.093,.066,.148)
   flatRing(g,brass,x,.151,z,.089,.008,14)
   cyl(g,'#876314',x,.182,z,.082,.082,.009)
   steam(g,x,.202,z)
 }
 const b=book(g,.477,.001,.306,.652);b.rotation.y=-.28
 for(let s of [-1,1]){
   flatRing(b,iron,.235+.088*s,.149,.032,.073,.009,16).rotation.z=-.1
   rod(b,iron,[.23+s*.17,.156,.032],[.22+s*.14,.143,-.185],.009)
 }
 rod(b,iron,[.196,.151,.033],[.279,.151,.033],.01)
 cyl(g,walnut,.565,.057,-.282,.248,.196,.114)
 for(let j=0;j<8;j++)ball(g,j%3?'#ff8d0e':'#ffbe23',.559+.153*cos(j),.154+(j>5?.095:0),-.278+.147*sin(j),.081,.071,.081,8)
 cyl(g,cream,-.614,.032,.354,.249,.2,.044,20)
 for(let i=0;i<3;i++)ball(g,['#ef9396',cream,'#96a541'][i],-.615+.102*cos(i*2.09),.106,.354+.1*sin(i*2.09),.081,.065,.081,8)
 cyl(g,teal,-.034,.036,.384,.206,.164,.036,18)
 for(let i=0;i<2;i++)mesh(g,new T.CylinderGeometry(.189,.192,.063,14,1,false,-2.21,1.39),i?'#69c2dc':'#ffb64b',.051,.087+i*.061,.378)
 for(let i=0;i<4;i++)ball(g,[coral,'#de6336',slate,'#9db52b'][i],-.079+r()*.066,.198,.327+r()*.103,.038)
 const hibachi=group(p,2.656,.042,2.991)
 shade(hibachi,0,0,0,.46,.417)
 cyl(hibachi,'#3c3640',0,.158,0,.305,.226,.316)
 cyl(hibachi,coral,0,.316,0,.274,.274,.023)
 for(let i=0;i<8;i++)ball(hibachi,i%3?ink:'#ff6b09',.178*sin(i*.785),.345,.178*cos(i*.785),.078,.061,.066,7)
 flatRing(hibachi,brass,0,.306,0,.31,.018,22)
 kettle(hibachi,0,.381,0,iron)
 steam(hibachi,.274,.642,0,1.265)
}
function study(p){
 const g=table(p,-1.362,-2.342,2.21,.518,.957)
 pillow(p,-1.563,-1.488,teal)
 const ledger=book(g,0,0,.021,.825)
 const page=group(ledger,0,.123,0)
 box(page,cream,.228,0,0,.47,.009,.606)
 for(let j=0;j<5;j++)box(page,'#796151',.23,.006,(j-2)*.082,.331,.007,.009)
 animate(page,(t,e)=>{page.rotation.z=.072+e.gust(-9.2)*(1.45-1.37*cos(t*3.15))})
 cyl(g,teal,-.596,.072,.106,.08,.098,.143)
 cyl(g,ink,-.596,.163,.106,.068,.064,.044)
 rod(g,slate,[-.583,.181,.122],[-.648,.487,.009],.014)
 rod(g,brass,[.571,.029,.121],[.786,.029,-.169],.012)
 rod(g,iron,[.398,.029,-.037],[.786,.029,-.169],.012)
 flatRing(g,brass,.749,.048,.219,.127,.014,18)
 rod(g,timber,[.871,.041,.226],[1.044,.041,.304],.019)
 lamp(g,-.862,0,-.118)
 const shelves=group(p,-2.581,.039,-3.125)
 shade(shelves,0,0,0,1.178,.74)
 box(shelves,timber,0,1.011,-.274,1.47,2.012,.08)
 for(let x of [-.738,.738])box(shelves,walnut,x,1.022,0,.077,2.044,.538)
 const bindings=[slate,walnut,teal,cream,'#cf5f39','#873342','#183d45','#57628d']
 for(let i=0;i<5;i++){
   const y=i*.501
   box(shelves,walnut,0,y,0,1.587,.068,.622)
   if(i===4)break
   for(let j=0;j<13;j++){
     const h=.295+r()*.13,k=group(shelves,(j-6)*.103,y+.035,.058+r()*.04)
     if(i===1&&j>8){
       for(let m=0;m<4;m++)rod(k,cream,[0,.067+m*.102,-.198],[0,.067+m*.102,.253],.05,.05)
     }else{
       box(k,pick(r,bindings),0,h*.5,0,.093,h,.397)
       box(k,gold,0,h*.281,.199,.081,.026,.004)
       box(k,cream,0,h*.772,.199,.068,.039,.004)
     }
   }
 }
 const earth=group(shelves,0,2.493,0)
 ball(earth,'#368cab',0,0,0,.319)
 ring(earth,brass,0,0,0,.353,.021,25)
 cyl(earth,timber,0,-.414,0,.082,.199,.086)
 for(let i=0;i<47;i++){
   const a=r()*TAU,y=r()*.388-.194,k=Math.sqrt(.304**2-y**2)
   ball(earth,i%2?'#abc254':'#749f44',cos(a)*k,y,sin(a)*k,.044,.072,.044,6)
 }
 for(let j=0;j<2;j++){
   const x=j?-1.176:-.209
   box(p,walnut,x,2.296,-3.521,.914,1.264,.055)
   plane(p,illustration(j?'moon':'sky'),x,2.296,-3.484,.833,1.171)
 }
 const clock=group(p,1.489,2.79,-3.382)
 box(clock,timber,0,-.404,0,.616,1.237,.194)
 box(clock,ink,0,-.556,.107,.51,.841,.017)
 for(let y of [-1.014,.251])box(clock,walnut,0,y,.005,.782,.071,.283)
 ring(clock,brass,0,0,.135,.278,.018,23)
 mesh(clock,new T.CircleGeometry(.271,28),clockFace(),0,0,.147)
 const arm=group(clock,0,-.247,.129)
 rod(arm,brass,[0,0,0],[0,-.52,0],.012)
 ball(arm,gold,0,-.515,0,.112,.113,.02)
 animate(arm,t=>{arm.rotation.z=.238*sin(t*PI)})
 const mobiles=group(p,-2.227,3.453,-.304)
 for(let j=0;j<7;j++){
   const a=j*2.45,d=.345+j*.11,x=cos(a)*d,z=sin(a)*d,h=.421+.333*sin(.67*j)
   rod(mobiles,brass,[0,0,0],[x,0,z],.009)
   rod(mobiles,timber,[x,0,z],[x,-h,z],.005)
   ball(mobiles,pick(r,[cream,coral,'#5587b7',brass]),x,-h,z,.067+r()*.086)
   if(j===3)flatRing(mobiles,brass,x,-h,z,.19,.015,16).rotation.x=.911
 }
 animate(mobiles,t=>{mobiles.rotation.y=t*.193})
}
function furnishings(p){
 const s=group(p,2.453,.033,-2.981)
 shade(s,0,0,0,1.247,.778)
 box(s,timber,0,.506,0,1.784,.991,.874)
 for(let i of [-1,1])for(let j=0;j<3;j++){
   box(s,walnut,.426*i,.196+j*.309,.445,.821,.267,.056)
   ball(s,gold,.426*i,.196+j*.309,.503,.042)
   for(let x of [-1,1])box(s,brass,.426*i+x*.343,.196+j*.309,.478,.073,.071,.011).rotation.z=.785
 }
 box(s,redwood,0,1.042,0,1.872,.083,.951)
 lamp(s,.592,1.086,-.09)
 box(s,'#b25d31',-.456,1.33,-.112,.811,.491,.384)
 box(s,timber,-.519,1.341,.092,.58,.316,.042)
 for(let j=0;j<7;j++)box(s,brass,-.519,1.221+j*.041,.134,.537,.014,.018)
 for(let j=0;j<2;j++)ball(s,cream,-.133,1.215+.217*j,.118,.059)
 box(s,ink,.226,1.213,.238,.41,.26,.23)
 box(s,'#a49c87',.227,1.33,.237,.411,.059,.225)
 rod(s,iron,[.224,1.219,.331],[.224,1.219,.469],.102)
 rod(s,'#52789f',[.224,1.219,.472],[.224,1.219,.479],.062)
 for(let i=0;i<3;i++)pot(s,-.745+i*.199,1.592,-.145,.28+r()*.11,pick(r,bowlColors),true)
 // Raised alcove and autumn arrangement below the hanging scroll.
 box(p,'#ab5731',.581,.133,-3.182,1.471,.217,.678)
 box(p,teal,.522,1.876,-3.462,.817,2.206,.067)
 plane(p,illustration('script'),.522,1.877,-3.418,.641,1.897)
 for(let y of [.753,2.998])rod(p,timber,[-.01,y,-3.401],[1.061,y,-3.401],.041)
 function ikebana(x,y,z,m){
   const g=pot(p,x,y,z,m,'#346882',true)
   for(let i=0;i<5;i++){
     const a=(i-2)*.725,b=1.36+r()*1.018,d=(r()-.5)*1.053
     rod(g,timber,[0,.956,0],[a,b,d],.018,.01)
     for(let j=0;j<4;j++){
       const k=j*.098
       leaf(g,a*(1-k)+r()*.179,b-k*2,d+r()*.134,i%2?'#eb5621':'#ba201d',.316).rotation.x=-.751
     }
   }
 }
 ikebana(.496,.245,-3.088,.376)
 ikebana(3.057,.035,-1.014,.594)
 for(let j=0;j<3;j++)herb(p,3.209,.032,-.27+j*.432,.182+r()*.112)
 const andon=group(p,-3.034,.036,-1.333)
 box(andon,lamps,0,.448,0,.438,.797,.414)
 for(let i of [-1,1])for(let j of [-1,1])box(andon,timber,.223*i,.471,.211*j,.038,.889,.034)
 for(let y of [.079,.833])box(andon,timber,0,y,0,.49,.081,.481)
 for(let y of [.225,.653])box(andon,walnut,0,y,0,.477,.018,.449)
 aura(andon,0,.452,0,'#ffb247',2.376,.55)
}
function cat(p){
 const kitty=group(p,1.443,.196,2.917,'三花')
 const ginger='#d97530',white='#fff2d0',dark='#4a3a39'
 const body=group(kitty),head=group(kitty),tail=group(kitty)
 ball(body,white,0,0,0,.198,.167,.313)
 ball(body,ginger,-.04,.067,-.083,.187,.122,.189)
 ball(body,dark,.137,.04,.056,.091,.122,.126)
 tube(tail,ginger,[[0,0,0],[.13,.054,-.101],[.297,.07,.047],[.263,.06,.364],[.111,.068,.555]],.05,14,7)
 ball(tail,dark,.113,.074,.554,.058)
 const legs=[]
 for(let i=0;i<4;i++){
   const leg=group(kitty)
   ball(leg,i%2?white:ginger,0,-.085,0,.058,.112,.061,8)
   ball(leg,white,0,-.183,.031,.06,.046,.089,8)
   legs.push(leg)
 }
 ball(head,white,0,0,0,.187,.162,.172,16)
 ball(head,ginger,-.082,.073,.059,.108,.106,.105)
 ball(head,dark,.082,.077,.06,.102,.094,.099)
 for(let x of [-1,1]){
   cyl(head,x<0?ginger:dark,x*.115,.148,0,.011,.093,.182,6).rotation.z=-x*.228
   cyl(head,'#f5967b',x*.119,.164,.053,.007,.042,.101,5).rotation.z=-x*.228
   tube(head,ink,[[.041*x,.016,.171],[.082*x,.001,.165],[.119*x,.015,.133]],.009,5,5)
   for(let j=0;j<3;j++)rod(head,dark,[.065*x,-.039,.162],[.232*x,-.052+(j-1)*.037,.19],.003)
 }
 ball(head,'#b35c4e',0,-.034,.174,.022,.018,.013,7)
 cyl(head,coral,0,-.123,-.032,.141,.129,.035)
 ball(head,gold,0,-.144,.099,.027)
 const paw=legs[2]
 for(const part of [head,body,tail,...legs])part.userData.moving=true
 const route=variant=>new T.CatmullRomCurve3([[1.443,.198,2.917],[1.075,.058,3.58],[.79,.01,4.869],[.754,-.193,5.222],[.707,-.409,5.522],[.719,-.636,5.829],[.792,-.827,6.148],[.873,-.912,6.658],[1.412,-.957,7.176],[2.351,-.957,7.532],[3.295,-.956,8.349+variant],[4.7,-.956,9.177+variant],[5.777+variant,-.953,10.04],[6.48+variant,-.696,10.55]].map(a=>new T.Vector3(...a)))
 const curves=[route(0),route(.461),route(-.274)]
 const foot=shade(kitty,0,0,0,.417,.423);foot.userData.moving=true
 animate(kitty,(t,e)=>{
   const phase=((t+22)%86), near=e.near?.('cat')||0
   const path=curves[Math.floor((t+22)/86)%3], progress=clamp((phase-51)/8.5)-clamp((phase-66)/8)
   const sit=smooth(49,51,phase)-smooth(74,76,phase)
   const reach=smooth(60,61,phase)-smooth(65,66,phase)
   const step=smooth(51,51.3,phase)-smooth(59,59.6,phase)+smooth(66,66.4,phase)-smooth(73.6,74,phase)
   const stretch=smooth(48,49,phase)-smooth(49.6,50.8,phase)
   const nod=near*(1-sit)
   kitty.position.copy(path.getPointAt(progress))
   const a=path.getTangentAt(progress)
   const yaw=Math.atan2(a.x,a.z)
   kitty.rotation.y=mix(-.82, yaw+PI*smooth(65.5,66.3,phase),sit)
   const bounce=.021*step*sin(t*16)
   body.position.y=.177+.102*sit+bounce
   body.scale.z=.928+.177*sit+.24*stretch
   body.rotation.x=.344*stretch
   body.scale.y=1+.027*sin(t*3.2)
   head.position.set(-.088*(1-sit),.173+.192*sit+.136*nod+bounce,.197+.147*sit+.113*stretch)
   head.rotation.y=.773*(1-sit)+.189*nod
   head.rotation.x=.028+.305*reach-.379*nod
   tail.position.set(0,.062+.14*sit,-.213)
   tail.rotation.x=1.98*sit;tail.rotation.z=.221*sit*sin(t*3)
   legs.forEach((leg,i)=>{
     leg.position.set(i%2?.113:-.113,.141+.083*sit,(i>1?1:-1)*(.172+.07*stretch))
     leg.rotation.x=(i>1?-1:1)*(1.42*(1-sit))+.71*step*sin(t*8+(i%2?PI:0)+(i>1?PI:0))
   })
   paw.rotation.x-=reach*(1.18+.381*sin(t*4))
 })
}
export function rooms(p){
 study(p);drawing(p);tea(p);furnishings(p);cat(p)
}

