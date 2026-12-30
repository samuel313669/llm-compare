import {T,rng,pick,group,mesh,mat,lit,paint,box,plane,ball,cyl,rod,ring,flatRing,tube,rock,shade,floor,animate,PI,TAU,smooth} from './art.js'
import {pine,leaf} from './grove.js'
import {streamX} from './layout.js'
const r=rng(38006), sin=Math.sin,cos=Math.cos
const wood='#7c472c',cedar='#ba743a',dark='#4f302a',bamboo='#c6944e',ink='#302736',paper='#fff4d6',lacquer='#d72b1b',edge='#872b25'
const leaves=['#638626','#73952b','#90a536','#476a28','#b2bc33']
const pebbles=['#786f68','#83817b','#a09481','#928e7e','#797473','#a3a296']
const potters=['#905339','#c26435','#4c8190','#8b492b','#575670','#407362']
function vessel(p,x,y,z,s,color){
  const g=group(p,x,y,z);g.scale.setScalar(s)
  cyl(g,color,0,.194,0,.25,.168,.39,14)
  cyl(g,color,0,.387,0,.284,.28,.069,14)
  cyl(g,'#463529',0,.416,0,.251,.24,.014,14)
  return g
}
function flower(p,x,y,z,color,size,n=9){
  const g=group(p,x,y,z)
  g.rotation.set(r()*1.12,r()*TAU,.2*r())
  g.scale.setScalar(size)
  for(let i=0;i<n;i++){
    const a=TAU*i/n
    const m=ball(g,color,.56*sin(a),0,.56*cos(a),.31,.265,.576,6)
    m.rotation.order='YXZ';m.rotation.set(-.34,a,0)
  }
  ball(g,'#ffb428',0,.14,0,.45,.35,.45,8)
}
function strawFence(g,x0,x1,z){
  for(let i=0;i<2;i++)rod(g,wood,[x0,.29+i*.51,z],[x1,.29+i*.51,z],.06)
  let n=Math.ceil((x1-x0)/.119)
  for(let j=0;j<=n;j++){
    const x=x0+(x1-x0)*j/n,h=1+r()*.09
    cyl(g,pick(r,[bamboo,'#d9ac5a','#b39847','#d2a658']),x,h*.5,z-.05,.054,.056,h,7)
    if(j%5===0){
      cyl(g,dark,x,.56,z,.079,.08,1.16,8)
      for(let i=0;i<2;i++)flatRing(g,ink,x,.48*i+.3,z,.085,.023,10)
    }
  }
}
function tileRoof(p,x,y,z,w,d){
  const g=group(p,x,y,z)
  for(const s of [-1,1]){
    const h=group(g);h.rotation.x=s*.45
    box(h,dark,0,-.11,d*.25*s,w,.18,d*.55)
    box(h,'#3b3941',0,.012,d*.25*s,w+.087,.085,d*.567)
    for(let j=0;j<=w/.13;j++){
      let x=-w/2+.13*j
      const c=pick(r,['#4f5256','#515460','#5e6266','#4c4b53'])
      rod(h,c,[x,.067,0],[x,.067,d*.544*s],.035,.058)
      ball(h,c,x,.058,d*.54*s,.066,.062,.061,8)
    }
    for(let j=0;j<12;j++)leaf(h,j%4?'maple':'gold',(r()-.5)*w,.129,d*.45*r()*s,.12+r()*.14,j%4)
    for(const k of [-1,1])box(h,cedar,k*w*.43,-.219,d*.22*s,.11,.11,d*.6)
  }
  rod(g,'#484653',[-w*.535,.131,0],[w*.535,.131,0],.098,.097,12)
}
function cycle(g){
  const p=group(g,-10.63,0,11.42);p.rotation.y=.24;p.rotation.z=-.042
  const iron='#356b69',steel='#bcb8a6'
  for(let x of [-.552,.552]){
    ring(p,'#312c2b',x,.324,0,.312,.033,25)
    ring(p,steel,x,.324,0,.28,.012,25)
    for(let i=0;i<10;i++)rod(p,steel,[x,.32,0],[x+.282*cos(i*.628),.32+.282*sin(i*.628),0],.006)
    rod(p,iron,[x,.32,0],[x-.09,.841,0],.019)
  }
  const rear=[-.54,.318,0],seat=[-.19,.833,.03],pedals=[-.07,.326,.037],bar=[.418,.826,.025]
  for(let [a,b] of [[rear,seat],[rear,pedals],[seat,pedals],[seat,bar],[pedals,bar],[bar,[.507,.49,0]]])rod(p,iron,a,b,.022)
  ring(p,ink,-.07,.326,.057,.11,.016,18)
  box(p,dark,-.23,.87,.01,.278,.065,.15)
  rod(p,steel,bar,[.398,1,0],.019)
  rod(p,iron,[.4,1,-.206],[.4,1,.207],.022)
  vessel(p,.671,.68,0,.644,bamboo)
  for(let j=0;j<8;j++)flower(p,.65+r()*.24,1+r()*.18,r()*.29-.12,pick(r,['#eb6452','#ffbb2f',paper]),.071)
}
function gate(p){
  const g=group(p,-8.17,0,10.35)
  shade(g,0,0,0,2.6,1.62)
  for(const s of [-1,1]){
    box(g,'#837563',s*1.09,.16,0,.42,.32,.43)
    box(g,wood,s*1.09,1.49,0,.24,2.75,.248)
    box(g,dark,s*1.09,2.2,0,.31,.18,.32)
    box(g,cedar,s*1.09,2.62,0,.39,.19,.66)
    rod(g,wood,[s*1.09,.31,-.82],[s*1.09,1.68,0],.078)
    box(g,wood,s*1.09,.15,-.86,.19,.34,.211)
    for(let i=0;i<5;i++)box(g,dark,s*(.15*i+.2),2.36,0,.047,.29,.094)
  }
  box(g,wood,0,2.21,0,2.77,.132,.218)
  box(g,dark,0,2.54,0,3.12,.186,.286)
  tileRoof(g,0,3.04,0,3.64,1.67)
  strawFence(p,-11.94,-9.31,10.34)
  strawFence(p,-7.03,-4.07,10.34)
  const rail=group(p,-11.83,0,10.32);rail.rotation.y=PI/2;strawFence(rail,0,3.8,0)
  const post=group(p,-6.47,0,11.13)
  cyl(post,ink,0,.139,0,.245,.312,.28)
  cyl(post,'#ae251c',0,.53,0,.114,.113,.86,12)
  cyl(post,lacquer,0,1.068,0,.261,.25,.776,18)
  for(let i=0;i<2;i++)cyl(post,'#b61d10',0,.68+.774*i,0,.295,.295,.078,18)
  ball(post,'#f33b17',0,1.493,0,.296,.124,.296,18)
  box(post,ink,0,1.302,.253,.329,.097,.031)
  box(post,paper,0,.902,.255,.265,.211,.023)
  for(let i=0;i<2;i++)box(post,lacquer,0,.934+i*.048,.269,.146,.02,.011)
  box(post,lacquer,0,.888,.269,.023,.097,.011)
  shade(post,0,0,0,.57,.48)
  cycle(p)
  const well=group(p,-10.04,0,7.48)
  shade(well,0,0,0,1.46,1.32)
  cyl(well,'#272a39',0,.34,0,.647,.657,.59,17)
  for(let i=0;i<3;i++)for(let j=0;j<13;j++){
    const a=(j+i*.49)*TAU/13
    box(well,pick(r,pebbles),.644*sin(a),.141+i*.232,.644*cos(a),.32,.22,.22).rotation.y=a
  }
  for(let j=0;j<5;j++)box(well,cedar,-.15+j*.164,.746,0,.153,.067,1.37)
  for(const s of [-1,1])box(well,wood,s*.806,1.017,0,.102,2.02,.153)
  rod(well,cedar,[-.89,1.36,0],[1.05,1.36,0],.12,.12)
  for(let i=-4;i<=4;i++)ring(well,'#d4b366',i*.05,1.36,0,.135,.028,12).rotation.y=PI/2
  rod(well,bamboo,[0,1.46,.14],[0,.716,.14],.014)
  rod(well,ink,[1,1.36,0],[1,1.12,.26],.03)
  rod(well,cedar,[1,1.12,.26],[1.28,1.12,.26],.055)
  tileRoof(well,0,2.12,0,2.13,1.41)
  const bucket=vessel(well,.73,0,.86,1,cedar)
  for(const y of [.11,.314])flatRing(bucket,ink,0,y,0,.177+.21*y,.018)
  ring(bucket,wood,0,.41,0,.235,.024,14,PI)
}
function bonsai(p){
  const g=group(p,-9.842,0,.862)
  for(let i=0;i<2;i++){
    const y=.686-i*.397,z=.632*i
    box(g,wood,0,y,z,2.99,.125,.61)
    for(const s of [-1,1])box(g,dark,1.28*s,y/2,z,.09,y,.14)
    shade(g,0,.012,z,1.87,.57)
    for(let j=0;j<4;j++){
      const x=(j-1.5)*.72
      const pot=vessel(g,x,y+.052,z,.798,pick(r,potters))
      ball(pot,'#719136',0,.44,0,.256,.078,.235)
      if((j+i)%3===0)pine(pot,0,.46,0,.208)
      else if((j+i)%3===1){
        rod(pot,dark,[0,.43,0],[-.05,1.093,0],.042,.017)
        for(let k=0;k<41;k++){
          const a=r()*3.17,b=r()*TAU
          const q=leaf(pot,'maple',cos(b)*sin(a)*.39,1.029+.234*cos(a),.31*sin(b)*sin(a),.262,k%5)
          q.rotation.x=-r()*PI
        }
      }else{
        ball(pot,'#738f23',0,.64,0,.272,.23,.239)
        for(let k=0;k<11;k++)ball(pot,pick(r,leaves),sin(k)*.16,.83,cos(k)*.16,.064,.17,.038,6).rotation.z=sin(-k)
      }
    }
  }
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){
    const x=-6.12+i*.647,z=.2+j*.626
    const pot=vessel(p,x,.02,z,1.074,pick(r,potters))
    shade(p,x,.015,z,.46,.448)
    for(let k=0;k<11;k++){
      const t=TAU*k/11
      ball(pot,pick(r,leaves),sin(t)*.215,.553,cos(t)*.215,.093,.231,.088,7).rotation.z=-sin(t)
      const c=['#ffba26','#fffbe9','#b45cce'][i]
      if(k%2===0){
        const yy=.846+r()*.232
        rod(pot,'#476323',[0,.42,0],[sin(t)*.19,yy,cos(t)*.19],.016)
        flower(pot,sin(t)*.19,yy,cos(t)*.19,c,.152,13)
      }
    }
  }
  const urn=group(p,-4.14,0,1.31)
  shade(urn,0,0,0,.779,.6)
  cyl(urn,'#903f27',0,.26,0,.481,.302,.49,20)
  cyl(urn,'#a6512a',0,.586,0,.386,.481,.192,20)
  flatRing(urn,'#78361e',0,.72,0,.396,.051)
  cyl(urn,'#478d88',0,.677,0,.4,.4,.026,24)
  for(let i=0;i<3;i++){
    const f=group(urn,0,.697,0)
    ball(f,i%2?'#ff6b17':'#fff6c6',.17,0,0,.056,.036,.103,8)
    ball(f,'#fe4914',.17,.018,.044,.038,.03,.071,7)
    for(let s of [-1,1])ball(f,'#ec8a2f',.17+s*.043,0,.12,.042,.027,.068,7).rotation.y=s*.63
    animate(f,t=>{f.rotation.y=t*.667+i*2.2;f.position.x=.037*cos(t+i)})
  }
  leaf(urn,'maple',-.274,.704,.007,.166)
  vessel(p,-4.69,0,1.956,.75,'#b05624')
  rod(p,wood,[-4.73,.08,2.325],[-4.22,.082,1.888],.026)
  ball(p,'#707076',-4.73,.079,2.314,.09,.029,.14).rotation.y=-.85
}
function zen(p){
  const g=group(p,-5.681,0,7.463)
  const sand=paint(384,768,(c,w,h)=>{
    c.fillStyle='#f8edd3';c.fillRect(0,0,w,h)
    for(let i=0;i<27000;i++){c.fillStyle=i%2?'#45332128':'#ffffffad';c.fillRect(r()*w,r()*h,1.8,1.9)}
    for(let i=0;i<24;i++){
      const path=new Path2D()
      for(let j=0;j<h;j++)path.lineTo(i*17+6*sin(j*.023),j)
      c.strokeStyle='#bfa884';c.lineWidth=3;c.stroke(path)
      c.translate(4,0);c.strokeStyle='#fffce0';c.stroke(path);c.translate(-4,0)
    }
    for(let [x,y,n] of [[156,210,9],[210,521,10],[93,646,5]]){
      for(let i=n;i>0;i--){
        c.beginPath();c.arc(x,y,i*17,0,TAU);c.fillStyle='#ede1c8';c.fill()
        c.lineWidth=5;c.strokeStyle='#faf7e5';c.stroke();c.lineWidth=2;c.strokeStyle='#b29e82';c.stroke()
      }
    }
  })
  floor(g,mat('#fff',{map:sand}),0,.044,0,2.56,5.202)
  for(let s of [-1,1]){
    box(g,'#7c6142',s*1.314,.056,0,.089,.146,5.32)
    box(g,wood,0,.056,s*2.64,2.69,.122,.081)
  }
  for(const [x,z,size] of [[-.27,-1.19,.566],[.1,1,.457],[-.67,1.806,.23],[.56,1.02,.188],[-.85,-1.51,.22]]){
    const m=rock(g,'#696562',x,size*.39,z,size*.82,size*1.15,size,0)
    m.rotation.set(.21,r()*2,r()-.5)
    shade(g,x,.049,z,size*1.42,size*1.47)
    for(let j=0;j<8;j++)ball(g,pick(r,leaves),x+size*.71*sin(j),.098,z+size*.76*cos(j),size*.277,.11,size*.33,8)
  }
  for(let j=0;j<10;j++)leaf(g,'maple',r()*2-1,.071,r()*4.8-2.4,.206,j%5)
  const rake=group(g,-1.08,.067,.45);rake.rotation.y=-.152
  box(rake,cedar,0,.093,0,.513,.056,.07)
  rod(rake,bamboo,[0,.103,0],[0,.12,1.65],.029)
  for(let i=-4;i<=4;i++)rod(rake,wood,[i*.058,.1,0],[i*.058,.005,-.025],.018)
}
function rest(p){
  const g=group(p,-1.145,0,-1.975)
  shade(g,.061,0,0,1.862,1.035)
  box(g,wood,0,.467,0,2.386,.134,.727)
  box(g,'#dd1615',0,.545,0,2.197,.066,.769)
  for(let s of [-1,1]){
    box(g,'#c90812',s*1.105,.41,0,.047,.287,.76)
    for(let k of [-1,1])box(g,dark,s*1.009,.198,k*.25,.09,.413,.1)
  }
  for(const x of [-.619,.69])vessel(g,x,.574,0,.395,'#f1e0bc')
  cyl(g,'#473539',0,.604,0,.254,.197,.057,18)
  for(let j=0;j<2;j++){
    rod(g,cedar,[-.22,.664,-.08+j*.16],[.334,.665,-.08+j*.16],.009)
    for(let i=0;i<3;i++)ball(g,['#fdb498','#fff6db','#93ac4a'][i],-.149+i*.13,.679,j*.16-.08,.069)
  }
  const u=group(g,-.293,2.954,-.497)
  u.rotation.z=.085
  cyl(u,'#6b4131',0,-1.492,0,.051,.058,3.056,10)
  for(let j=0;j<32;j++){
    const a=j*TAU/32, b=a+TAU/32
    const v=(a,f,h)=>[1.86*sin(a)*f,h,1.86*cos(a)*f]
    rod(u,'#6d2c1c',v(a,0,-.016),v(a,1,-.545),.015)
    const geom=new T.BufferGeometry()
    const vv=[v(a,0,0),v(a,.68,-.298),v(b,.68,-.298),v(a,1,-.571),v(b,1,-.571)]
    geom.setAttribute('position',new T.Float32BufferAttribute(vv.flat(),3))
    geom.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,0,1,0,1,1,1],2))
    geom.setIndex([0,1,2,2,1,3,3,4,2]);geom.computeVertexNormals()
    mesh(u,geom,j%2?'#fb3320':'#de1a12')
    geom.index=new T.Uint16BufferAttribute([2,1,0,3,1,2,2,4,3],1)
    const upper=geom.clone()
    geom.setIndex([0,1,2,2,1,3,3,4,2])
    upper.computeVertexNormals()
    mesh(u,upper,'#9d2019')
    for(let [d,h,c] of [[1,-.571,ink],[.875,-.457,'#f8c281'],[.21,-.089,'#942517']])rod(u,c,v(a,d,h),v(b,d,h),.014)
  }
  cyl(u,'#34222a',0,.046,0,.098,.204,.148)
  ball(u,'#f7cd62',0,.134,0,.069)
  const heap=group(p,-.277,0,-.865)
  ball(heap,'#c05b13',0,.054,0,.55,.19,.423)
  for(let j=0;j<178;j++){
    const a=j*2.4,d=r()*.627
    leaf(heap,j%4?'gold':'maple',d*sin(a),.11+r()*.081+.112*(1-d/.627),d*.72*cos(a),.198,j%5)
  }
  for(let j=0;j<3;j++)ball(heap,'#a33844',.19*j-.26,.204,.135,.129,.081,.09).rotation.z=-.34
  rod(g,bamboo,[1.046,.18,.6],[.966,1.67,-.237],.03)
  for(let j=0;j<15;j++)rod(g,'#b9833f',[.837+r()*.42,.032,.696],[1.05,.473,.439],.031,.01)
  const smoke=mat('#ffeada',{transparent:true,opacity:.26,depthWrite:false})
  for(let j=0;j<8;j++){
    const m=ball(heap,smoke,0,0,0,.061,.07,.068,9)
    animate(m,(t,e)=>{
      const h=(t*.32+j/8)%1
      m.position.set((sin(t*.92+h*5)*.126-e.gust(-3)*.78)*h,h*1.76+.28,.06)
      m.scale.setScalar(.126*(1-h)*sin(h*2.3+.2))
    })
  }
}
function waterway(p){
  const g=group(p,.8,0,3.3)
  const arch=x=>.191+.318*(1-x*x/.99)
  for(let j=-6;j<=6;j++){
    let x=j*.157
    box(g,j%2?'#c3301b':'#d94622',x,arch(x),0,.157,.12,1.065).rotation.z=-x*.562
  }
  for(const s of [-1,1]){
    for(let j=-3;j<=3;j++){
      const x=j*.31,y=arch(x)
      box(g,lacquer,x,y+.218,s*.512,.083,.702,.082)
      box(g,edge,x,y+.491,s*.512,.126,.063,.123)
      if(j%3===0){
        ball(g,ink,x,y+.634,s*.512,.088)
        cyl(g,'#ffcb5b',x,y+.575,s*.512,.077,.085,.052,8)
      }
    }
    for(const [h,d,color] of [[-.063,.077,edge],[.438,.061,lacquer],[.266,.036,lacquer]]){
      tube(g,color,Array.from({length:9},(_,i)=>{const x=(i-4)*.271;return [x,h+arch(x),s*.518]}),d,18)
    }
  }
  for(let j=0;j<6;j++)box(p,j%2?wood:cedar,.82+(j-2.48)*.309,.154,4.19+.086*Math.abs(j-3),.281,.083,.437).rotation.y=.06*(j-3)
  const k=group(p,2.112,0,.037)
  shade(k,0,0,0,.65,.88)
  for(let i=-1;i<=1;i+=2)rod(k,'#859035',[0,0,i*.21],[0,.835,i*.21],.061)
  rod(k,bamboo,[0,.731,-.283],[0,.731,.285],.043)
  const cant=group(k,0,.736,0)
  rod(cant,'#a1ab39',[-.741,0,0],[.612,0,0],.099,.117,12)
  for(const x of [-.566,.313,.528])rod(cant,'#4e632a',[x,0,0],[x+.031,0,0],.117)
  rod(cant,'#413a28',[-.75,0,0],[-.74,0,0],.078)
  rock(k,'#6d716a',-.731,.184,0,.29,.271,.265)
  animate(cant,t=>{const f=(t%8)/8;cant.rotation.z=-.327+.886*(smooth(.65,.731,f)-smooth(.814,.983,f))+.047*sin(f*67)*smooth(.731,.74,f)*(1-smooth(.74,.82,f))})
  rod(k,'#83953c',[.396,0,-.412],[.396,1.456,-.412],.081)
  rod(k,bamboo,[.396,1.43,-.412],[-.491,1.309,0],.067)
  rod(k,'#b8f8f4',[-.491,1.294,0],[-.491,.736,0],.016)
  const b=group(k,.182,0,1.226)
  ball(b,'#797c70',0,.221,0,.568,.371,.525)
  cyl(b,'#4c9c94',0,.583,0,.382,.314,.063,22)
  flatRing(b,'#858572',0,.564,0,.429,.096)
  rod(b,bamboo,[-.448,.652,.23],[.523,.679,.169],.022)
  cyl(b,cedar,.29,.715,.198,.115,.116,.146,13)
  cyl(b,dark,.29,.794,.198,.091,.091,.009,13)
  for(let j=0;j<16;j++){
    const m=ball(p,'#acefda',0,.079,0,.012,.007,.1,7)
    animate(m,t=>{
      const z=(t*.81+j*151.42)%8.19-3.23
      m.position.set(streamX(z)+sin(j*4.35)*.273,.079,z)
    })
  }
}
function pinwheel(p,x,y,z,size,idx){
  const g=group(p,x,y,z)
  g.scale.setScalar(size)
  const colors=['#ff411d','#ff9836','#ffce26',paper]
  for(let j=0;j<4;j++){
    const q=group(g);q.rotation.z=j*PI/2
    const paperGeo=new T.BufferGeometry()
    paperGeo.setAttribute('position',new T.Float32BufferAttribute([0,0,0,-.8,.78,0,.31,1,0,-.23,.62,.41],3))
    paperGeo.setAttribute('uv',new T.Float32BufferAttribute([0,0,1,0,1,1,0,1],2))
    paperGeo.setIndex([0,2,3,0,3,1,2,1,3]);paperGeo.computeVertexNormals()
    mesh(q,paperGeo,colors[idx%4])
    rod(q,colors[(idx+1)%4],[-.8,.78,0],[-.25,.63,.41],.04,.132)
  }
  ball(g,'#f8c43c',0,0,.11,.156)
  animate(g,(t,e)=>{
    const delay=idx*.053,phase=t*(.08+.008*(idx%5))+idx*.74
    const wind=(t-17.76-(7-3.7)*.269-delay+40)%40
    g.rotation.z=delay+TAU*smooth(.23,.91,phase%1)+TAU*3*smooth(0,4.56,wind)
  })
}
function crossroads(p){
  const g=group(p,3.433,0,2.425)
  g.rotation.y=-.22
  for(let s of [-1,1]){
    box(g,wood,s*.89,.942,0,.104,1.91,.118)
    box(g,dark,s*.89,.109,0,.147,.178,.51)
  }
  shade(g,0,0,0,1.44,.61)
  for(let i=0;i<3;i++){
    box(g,wood,0,.721+.471*i,0,1.945,.058,.091)
    for(let j=0;j<4;j++)pinwheel(g,(j-1.5)*.431,.734+.471*i,.087,.178,4*i+j)
  }
  const line=group(p,9.446,0,6.843)
  line.rotation.y=-1.093
  for(let i=-1;i<=1;i++){
    const q=group(line,i*.76,.038,0)
    q.scale.setScalar(i===0?1.17:.943)
    shade(q,0,-.015,0,.46,.52)
    cyl(q,'#837667',0,.084,0,.292,.329,.151,9)
    ball(q,'#989587',0,.427,0,.258,.32,.225,10)
    ball(q,'#aaa89a',0,.833,0,.241,.234,.218,14)
    ball(q,lacquer,0,.531,.156,.175,.177,.087)
    flatRing(q,lacquer,0,.628,0,.189,.043)
    for(let s of [-1,1]){
      tube(q,dark,[[s*.04,.824,.221],[s*.103,.814,.208],[s*.139,.828,.18]],.011,5)
      ball(q,'#b7ac97',.042*s,.438,.239,.051,.103,.079)
      ball(q,'#afab97',.226*s,.811,0,.037,.072,.057)
    }
    ball(q,'#be1b18',0,.991,0,.238,.113,.231)
    flatRing(q,'#ef3628',0,.966,0,.212,.037)
    ball(q,'#e82318',0,1.116,0,.066)
    ball(q,'#ff8213',-.16,.189,.23,.087)
    cyl(q,'#ebb757',.083,.162,.22,.053,.053,.018,12)
  }
  rod(line,bamboo,[.382,0,.156],[.382,.531,.121],.011)
  pinwheel(line,.382,.533,.13,.11,15)
}
function lantern(p,x,z,h,flat=false){
  const g=group(p,x,0,z)
  shade(g,0,0,0,.797,.69)
  const stone='#82786b'
  cyl(g,'#625b54',0,.124,0,.277,.394,.229,8)
  cyl(g,'#918979',0,h*.318,0,.145,.172,h*.578,8)
  box(g,stone,0,h*.61,0,.584,.131,.608)
  box(g,lit('#ffbe5d',.64),0,h*.758,0,.37,h*.253,.367)
  for(const a of [-1,1])for(const b of [-1,1])box(g,stone,.221*a,h*.75,.214*b,.067,h*.263,.069)
  cyl(g,stone,0,h*.915,0,.179,flat?.573:.475,h*.177,flat?8:4).rotation.y=PI/4
  cyl(g,'#839238',0,h*.926,0,.104,.358,.124,8)
  ball(g,stone,0,h+.061,0,.113,.157,.11)
}
function meadow(p){
  for(const [x,z,spread,n] of [[-10.96,3.25,1.12,23],[-11.14,5.74,.84,20],[-4.03,4.472,1.09,9],[-5.15,9.852,.76,12],[-2.84,-.055,1.19,17],[2.93,-2.106,1.235,17],[10.443,3.112,1.28,25],[10.826,-1.544,1.21,20],[10.5,8.3,1.264,18],[10.7,10.12,1.134,19],[-10.941,9.42,.74,15],[3.881,5.592,.55,9]]){
    shade(p,Math.min(12-spread*1.39,Math.max(x,-12+spread*1.39)),0,z,spread*1.39,spread*1.19)
    for(let j=0;j<n;j++){
      const a=2.4*j,dist=spread*Math.sqrt(r()),d=.211+r()*.225,u=x+cos(a)*dist,v=z+sin(a)*dist
      ball(p,pick(r,leaves),u,.003,v,d*1.08,d*(.64+r()*.32),d,9)
      for(let i=0;i<9;i++){
        const ang=TAU*r(),sz=.035+r()*.045
        const blade=ball(p,pick(r,leaves),u+sin(ang)*d*.4,d*.694,v+d*.4*cos(ang),sz,d*.61,sz*.512,6)
        blade.rotation.set(.96*cos(ang),ang*.34,sin(ang))
      }
      if(j%7===0){
        const s=.078+r()*.069
        cyl(p,'#ede2ba',u,d,v,s*.31,s*.5,s*2.1,6)
        ball(p,j%2?'#fd5121':'#e58b18',u,d+s*.86,v,s,.64*s,s,8)
      }
      if(j%6===0)rock(p,pick(r,pebbles),u,.05,v,d*.85,d*1.27,d*.96,0)
      if((z>7||x>10)&&j%3===0)flower(p,u,d+.06,v,pick(r,['#f48183','#d33846','#fac0aa']),.121)
      if(z>8&&j%4===0){
        rod(p,'#47652c',[u,d,v],[u,d+.482,v],.019)
        for(let i=0;i<9;i++)ball(p,'#f63012',u+r()*.148-.074,d+.347+r()*.156,v+r()*.08,.053,.058,.041,7)
      }
    }
  }
  for(let i=0;i<37;i++){
    const z=r()*6.13-3.06,x=streamX(z)+(i%2?1:-1)*(.628+.23*r())
    for(let j=0;j<7;j++){
      const a=j*2.41
      const frond=group(p,x,.084,z);frond.rotation.y=a;frond.rotation.x=.6+r()*.97
      for(let k=0;k<6;k++)ball(frond,pick(r,leaves),.05*(k%2-.5),.044*k,0,.049,.059,.014,6).rotation.z=(k%2-.5)*1.6
    }
    if(i%6===0){
      const h=.458+r()*.21
      rod(p,'#588037',[x,.043,z],[x,h,z],.012)
      for(let j=0;j<9;j++){
        const a=j*2.4
        tube(p,'#f32a0f',[[x,h,z],[x+cos(a)*.082,h+.054,z+sin(a)*.073],[x+cos(a)*.149,h+.014,z+sin(a)*.146]],.014,5,4)
        rod(p,'#f73b13',[x,h+.04,z],[x+cos(a)*.144,h+.173,z+sin(a)*.124],.005)
      }
    }
  }
  for(const [x,z] of [[2.64,-2.23],[11.182,3.24],[-10.64,4.58],[10.72,8.52]]){
    const g=group(p,x,0,z)
    for(let j=0;j<26;j++){
      const h=.51+r()*.531,d=r()-.5,u=r()-.5
      rod(g,'#b39733',[d*.39,0,u*.37],[d,h,u],.016,.009,5)
      ball(g,j%3?'#fff3c2':'#f7cc7f',d,h,u,.032,.144,.038,6).rotation.z=-d
    }
    animate(g,(t,e)=>g.rotation.z=.075*sin(t*.92+z)+.43*e.gust(x))
  }
  lantern(p,-6.315,3.495,1.254,true)
  lantern(p,-3.295,-1.819,1.756)
  lantern(p,3.79,-1.429,1.35,true)
}
export function garden(scene){
  const p=group(scene,0,0,0,'庭院')
  gate(p);zen(p);bonsai(p);rest(p);waterway(p);crossroads(p);meadow(p)
}
