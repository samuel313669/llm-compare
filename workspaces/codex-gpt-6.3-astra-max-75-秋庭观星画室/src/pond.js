import {T, PI, TAU, group, mesh, ball, rock, box, ring, flatRing, cyl, floor, rod, tube,
  paint, lit, mat, shade, mix, clamp, rng, pick, smooth, animate} from './art.js'
import {pond} from './layout.js'

const {cos,sin,atan2}=Math
const rim=3.83, edge=12-pond.z, sea=pond.water, base=-1.46
const lo=.831, hi=1.315, mid=(lo+hi)/2
const polar=(a,r)=>[r*sin(a),r*cos(a)]
const cut=r=>Math.acos(edge/r)
const flecks=['#ae542a','#e89536','#ffd772','#fff5aa','#e69435']
let rand

// The rear channel, the wedge, the pastry folds and the water all share
// the same polar profile. At the front each fold ends precisely on the cut.
function band(p,m,nu,nv,sample){
  const v=[],uv=[],index=[]
  for(let j=0;j<=nv;j++)for(let i=0;i<=nu;i++){
    const [x,y,z,s=i/nu,t=j/nv]=sample(i/nu,j/nv,i,j)
    v.push(x,y,z);uv.push(s,t)
    if(i*j){
      let k=j*(nu+1)+i
      index.push(k-nu-2,k-nu-1,k,k-nu-2,k,k-1)
    }
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(v,3))
  g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
  g.setIndex(index)
  g.computeVertexNormals()
  return mesh(p,g,m)
}
function pastry(){
  const skin=paint(1024,256,(c,w,h)=>{
    const grad=c.createLinearGradient(0,0,0,h)
    ;['#ffedaf','#ffcb61','#f39c38','#c46323','#f5a13f','#b65527','#723027'].forEach((col,i)=>grad.addColorStop(i/6,col))
    c.fillStyle=grad;c.fillRect(0,0,w,h)
    for(let j=0;j<9;j++){
      const x=(j-.5)*128
      const g=c.createLinearGradient(x-64,0,x+64,0)
      g.addColorStop(.03,'#992d1466');g.addColorStop(.45,'#ffefb430')
      g.addColorStop(.74,'#fff9b518');g.addColorStop(1,'#992d1466')
      c.fillStyle=g;c.fillRect(x-64,0,128,h)
    }
    for(let i=0;i<5200;i++){
      c.fillStyle=pick(rand,flecks)+'8f'
      c.beginPath();c.ellipse(w*rand(),h*rand(),.45+rand()*2,.34+rand()*1.6,rand()*PI,0,TAU);c.fill()
    }
  })
  skin.wrapS=T.RepeatWrapping
  const cookie=mat('#fff',{map:skin,side:T.DoubleSide})
  const crumb=paint(1024,128,(c,w,h)=>{
    const grad=c.createLinearGradient(0,0,0,h)
    ;['#fff2bd','#ffe88e','#f7b94e','#fab752','#e6832e','#994121'].forEach((col,i)=>grad.addColorStop(i/5,col))
    c.fillStyle=grad;c.fillRect(0,0,w,h)
    for(let i=0;i<3600;i++){
      c.fillStyle=pick(rand,flecks)+'90'
      c.beginPath();c.ellipse(w*rand(),h*rand(),.8+rand()*3,.3+rand()*1.9,rand()-.5,0,TAU);c.fill()
    }
  })
  return [cookie,lit('#ffedd1',.36,{map:crumb,emissiveMap:crumb,side:T.DoubleSide})]
}
function crust(g,slice,skin,crumb){
  const contour=[[3.79,pond.bed,.17],[3.79,.07,.42],[3.814,.22,.6],[3.88,.34,.9],[3.99,.39,1],
    [4.11,.37,.91],[4.19,.284,.77],[4.2,.13,.54],[4.16,-.14,.4],[4.07,pond.bed,0]]
  function position(section,u,j){
    const [r,h,t]=contour[j]
    const a=slice?mix(lo,hi,u):section===-1?mix(cut(r),lo,u):mix(hi,TAU-cut(r),u)
    const gate=smooth(.065,.147,Math.abs(a-PI+.067))
    const fluting=.5+.5*cos(48*a)
    const taper=slice?1:section===-1?smooth(0,.22,u):1-smooth(.986,1,u)
    const R=r+(.12*fluting-.055)*smooth(3.79,4.19,r)*taper
    const y=h>=.07?mix(.066,h+fluting*.055,gate):h
    return [R*sin(a),y,Math.min(edge,R*cos(a)),a*6/TAU,t]
  }
  for(const [section,n] of slice?[[0,48]]:[[-1,20],[1,384]]){
    // Split parameterization avoids building a strip across the removed wedge.
    const evalAt=(u,j)=>position(section,u,j)
    band(g,skin,n,contour.length-1,(u,v,i,j)=>evalAt(u,j))
    for(const side of [0,1]){
      band(g,crumb,1,contour.length-1,(u,v,i,j)=>{
        const [x,y,z]=evalAt(side,j),[a,b,c]=evalAt(side,0)
        const offset=(!slice&&(section===-1?side===0:side===1)) ? .009 : 0
        return [mix(a,x,u),mix(b,y,u),mix(c,z,u)+offset,Math.hypot(x-a,z-c)*u*.41,(mix(b,y,u)-pond.bed)*.45]
      })
    }
  }
  for(let i=0;i<(slice?32:245);i++){
    const a=slice?mix(lo,hi,rand()):mix(hi,TAU-.75,rand())
    if(Math.abs(a-PI+.067)<.16)continue
    const r=rand()**2*.049+.009,R=rand()<.23?4.32+rand()*.15:3.945+rand()*.14
    const [x,z]=polar(a,R)
    rock(g,pick(rand,flecks),x,R>4.3?.019:.373+.057*(.5+.5*cos(48*a)),z,r,r*.88,r)
  }
}

const vert=`
varying vec3 local;
varying vec2 v;
uniform float clock, gust;
void main(){
  local=position; v=uv;
  #if TYPE == 1
    float ripple=sin(1.85*local.x+clock*1.37)+cos(2.31*local.z-clock*1.11);
    float limit=smoothstep(.0,.22,v.y)*(1.-smoothstep(.81,1.,v.y));
    local.y+=limit*(.007*ripple+.013*gust*sin(7.*local.z+clock*2.));
  #endif
  gl_Position=projectionMatrix*modelViewMatrix*vec4(local,1.);
}`
const waves=`
varying vec3 local;
varying vec2 v;
uniform float clock, gust, clear;
float ripple(vec2 p){
  p+=vec2(.32*sin(p.y*2.1+clock*.71),.28*cos(p.x*2.3-clock*.64));
  return sin(2.7*p.x+clock*.35)+sin(2.96*p.y-clock*.3)+.4*sin(5.2*(p.x+p.y)+clock*.43);
}
void main(){
  vec2 p=local.xz;
  float d=length(p);
  float n=ripple(p*.85);
  float n2=ripple(vec2(p.x*1.65,p.y*1.82)+3.);
  float glow=1.-smoothstep(.01,.19,abs(n2*.64+n*.5));
  float shade=clamp(.1+.7*smoothstep(2.3,4.1,d+.13*n)+.16*n,.0,1.);
  vec3 col;
  float alpha=1.;
  #if TYPE == 0
    col=mix(vec3(.009,.41,.56),vec3(.006,.087,.236),shade);
    col+=vec3(.015,.124,.11)*glow*clear;
    col+=vec3(.06,.13,.096)*smoothstep(1.57,1.77,n);
  #elif TYPE == 1
    float band=ripple(vec2(1.2*p.x,3.14*p.y)+.15*clock);
    float wisp=smoothstep(1.29,1.36,band)*step(-.27,n);
    float beam=smoothstep(1.82,1.97,band);
    float sparkle=smoothstep(1.82,2.11,band)*smoothstep(.51,.72,n2);
    float foam=smoothstep(3.69,3.78,d+.104*n2);
    float wind=gust*smoothstep(.91,.99,sin(p.y*39.+.67*n+clock*3.))*smoothstep(.32,1.2,n2);
    col=mix(vec3(.02,.56,.87),vec3(.05,.84,.81),smoothstep(-.55,.03,n));
    col+=vec3(.37,.41,.45)*(wisp+wind)*clear;
    col+=vec3(.26,.22,.23)*(foam+beam+sparkle);
    alpha=.165+.047*shade+clear*(.255*wisp+.226*beam+.294*wind+.54*sparkle)+.73*foam;
  #elif TYPE == 3
    float sun=smoothstep(-1.5,.13,local.y);
    float crest=ripple(vec2(1.4*local.x-local.y*2.5,local.z*2.+local.y*1.7));
    col=mix(vec3(.01,.16,.29),vec3(.018,.45,.61),sun);
    col+=vec3(.03,.11,.12)*smoothstep(.69,.85,crest);
    col+=vec3(.14,.32,.18)*smoothstep(1.55,1.74,crest)*clear;
    col+=vec3(.03,.12,.16)*glow*clear;
  #else
    float y=local.y;
    float streak=smoothstep(.91,.98,sin(v.x*23.+n*1.9+clock*.39));
    float sun=smoothstep(-1.34,.45,y);
    col=mix(vec3(.002,.045,.33),vec3(.01,.68,.76),sun);
    col+=.067*streak*sun+.17*glow*sun;
    float lip=smoothstep(.063,.1,y+.027*n);
    col=mix(col,vec3(.65,1.,.96),lip);
    alpha=.35+.19*streak*sun+.5*lip;
  #endif
  gl_FragColor=vec4(col,min(1.,alpha));
  #include <colorspace_fragment>
}`
function jelly(p,slice,uniforms,crumb){
  const water=(type)=>new T.ShaderMaterial({vertexShader:vert,fragmentShader:waves,
    uniforms,defines:{TYPE:type},transparent:type===1||type===2,depthWrite:type===0||type===3,side:T.DoubleSide})
  const bed=water(0),surface=water(1),glass=water(2)
  const coords=[]
  function arc(a,b,n){
    for(let i=0;i<=n;i++)coords.push(polar(mix(a,b,i/n),rim))
  }
  if(slice)arc(lo,hi,40)
  else{arc(hi,TAU-cut(rim),210);arc(cut(rim),lo,9)}
  const border=[[0,0],...coords,[0,0]]
  const lined=slice?[[lo,hi]]:[[hi,TAU-cut(3.78)],[cut(3.78),lo]]
  for(const [a,b] of lined){
    const lining=band(p,water(3),Math.ceil((b-a)*63),1,(u,v)=>{
      const [x,z]=polar(mix(a,b,u),3.78)
      return [x,mix(base,.088,v),z]
    })
    lining.castShadow=false
  }
  for(const [h,m] of [[sea,surface],[base,bed],[pond.bed,crumb]]){
    const d=band(p,m,coords.length-1,h===sea?14:1,(u,v,i)=>[coords[i][0]*v,h,coords[i][1]*v])
    d.castShadow=false
    d.renderOrder=h===sea?5:0
  }
  const wall=(m,h0,h1)=>band(p,m,border.length-1,1,(u,v,i)=>[border[i][0],mix(h0,h1,v),border[i][1],(border[i][0]+border[i][1])*.186,v])
  const face=wall(glass,base,sea)
  face.renderOrder=4;face.castShadow=false
  wall(crumb,pond.bed,base)
  const gleam=lit('#bbfff6',.75)
  for(const a of [lo,hi]){
    const [x,z]=polar(a,rim)
    rod(p,gleam,[0,.132,0],[x,.132,z],.012,.012,6)
  }
  if(!slice){
    const x=Math.sqrt(rim*rim-edge*edge)
    rod(p,gleam,[-x,.131,edge],[x,.131,edge],.016,.016)
    for(let i=0;i<60;i++){
      const a=(rand()-.5)*2*x*.98,y=mix(base,.07,rand()),r=.012+rand()**3*.056
      const b=ring(p,gleam,a,y,edge+.002,r,.004,10,4.81)
      b.rotation.z=rand()*3.1
      ball(p,gleam,a-.16*r,y+.55*r,edge+.003,r*.19,r*.18,.01,6)
    }
  }
}
function server(p){
  const metal=mat('#c4d9de',{emissive:'#82aabb',emissiveIntensity:.44,side:T.DoubleSide})
  const blade=band(p,metal,1,1,(u,v)=>{
    const [x,z]=polar(mid,4.08*v)
    return [x+(.02+1.004*v)*(2*u-1)*cos(mid),pond.bed-.017,z-(.02+1.004*v)*(2*u-1)*sin(mid)]
  })
  blade.castShadow=false
  const h=group(p)
  h.rotation.y=mid+.024
  for(const side of [-1,1]){
    const [x,z]=polar((hi-lo)*.44*side,4.26)
    rod(h,metal,[0,-1.797,0],[x,-1.745,z],.038)
    rod(h,metal,[x,-1.745,z],[x,-.5,z],.038)
    tube(h,metal,[[x,-.5,z],[x*.86,-.311,z+.026],[x*.66,-.298,z+.14],[0,-.278,4.34]],.05,13,8)
  }
  const points=[[0,-1.78,4.24],[0,-1.66,4.34],[0,.11,4.46],[0,.204,4.69],[0,.147,4.93]]
  tube(h,metal,points,.105,23,12)
  tube(h,'#fffce6',points.map(([x,y,z])=>[x-.029,y+.09,z+.092]),.019)
  const handle=group(h,0,.205,4.68)
  handle.rotation.x=.248
  rod(handle,'#674028',[0,0,0],[0,0,1.3],.129,.163,16)
  rod(handle,'#9c4828',[0,.027,.12],[0,.027,1.28],.124,.151,16)
  for(const z of [.02,.1,1.21,1.33])ring(handle,'#efbc6d',0,0,z,z>1?.16:.134,.027)
  for(const z of [.32,.98])ball(handle,'#ffdf86',0,.164,z,.037,.014,.037)
  ball(handle,'#683727',0,0,1.33,.149,.148,.136)
}

function citrus(){
  const tex=paint(512,512,(c,w)=>{
    c.translate(w/2,w/2)
    function ellipse(color,x,y,a,b=a,tilt=0){
      c.fillStyle=color;c.beginPath();c.ellipse(x,y,a,b,tilt,0,TAU);c.fill()
    }
    ellipse('#398a2d',0,0,255)
    ellipse('#88c920',0,0,246)
    ellipse('#b0e12d',0,0,237)
    ellipse('#fff9b2',0,0,222)
    for(let i=0;i<9;i++){
      c.save();c.rotate(TAU*i/9)
      const a=PI/9-.028
      c.beginPath()
      c.moveTo(21,-3);c.lineTo(172,-61);c.quadraticCurveTo(192,-68,198,-50)
      c.bezierCurveTo(204,-32,206,32,198,48)
      c.quadraticCurveTo(192,70,172,61);c.lineTo(21,3);c.closePath()
      const g=c.createLinearGradient(40,0,202,0)
      g.addColorStop(0,'#edf778');g.addColorStop(.55,i%3?'#b0de2b':'#99d829');g.addColorStop(1,'#83c420')
      c.fillStyle=g;c.fill();c.clip()
      for(let j=0;j<92;j++){
        const r=25+rand()*179,t=a*(2*rand()-1)
        ellipse(pick(rand,['#ffffdb73','#ffffc679','#83a5283b','#ffc72261']),r*cos(t),r*sin(t),4+rand()*14,.88+rand()*2.7,t)
      }
      if(!(i%3)){
        ellipse('#77b126',71,5,19,6,.2)
        ellipse('#fffad1',73,2,17,6,.14)
      }
      c.restore()
    }
    for(let j=0;j<320;j++){
      const t=rand()*TAU,r=228+rand()*20
      ellipse(j%2?'#6aa519a6':'#fffe89aa',r*sin(t),r*cos(t),2.3,1.8)
    }
    ellipse('#faf6cc',0,0,24)
    ellipse('#d2de68',0,0,10)
  })
  return lit('#ffffff',.115,{map:tex,emissiveMap:tex,alphaTest:.48,side:T.DoubleSide})
}
function lime(g,tex,r){
  cyl(g,'#70b524',0,0,0,r*.985,r*.962,r*.19,40)
  cyl(g,'#a1cb18',0,r*.05,0,r*.99,r*.995,r*.07,40)
  floor(g,tex,0,r*.098,0,r*2,r*2)
  floor(g,tex,0,-r*.098,0,r*1.95,r*1.95).rotation.x=PI/2
  for(let i=0;i<5;i++){
    const a=rand()*TAU,d=rand()*.6+.22,s=rand()*.032+.012
    ball(g,'#fff8cc',d*sin(a)*r,.106*r,d*cos(a)*r,r*s,.018*r,r*s,7)
  }
}
function mint(g,r){
  for(let i=0;i<3;i++){
    const leaf=group(g,0,.06,0)
    leaf.rotation.y=i*2.17+1.74
    leaf.rotation.x=-.22-.35*rand()
    ball(leaf,i===2?'#6fbe34':'#40ac55',0,0,.31*r,.17*r,.049*r,.345*r,10)
    rod(leaf,'#a3d13f',[0,.046*r,0],[0,.049*r,.57*r],.012*r,.004*r)
    for(let j=1;j<5;j++)for(const s of [-1,1]){
      rod(leaf,'#a2d440',[0,.051*r,.1*j*r],[s*.13*r,.035*r,(.1*j+.085)*r],.008*r,.004*r,5)
    }
  }
}
function berry(g,r){
  const b=group(g)
  b.rotation.z=-.53+.87*rand()
  b.rotation.x=.29+.74*rand()
  ball(b,'#394895',0,0,0,r,r*.92,r,14)
  flatRing(b,'#303473',0,.852*r,0,r*.245,r*.085,12)
  cyl(b,'#211b55',0,.923*r,0,r*.19,r*.23,r*.029,5)
  for(let j=0;j<5;j++){
    const [x,z]=polar(TAU*j/5,r*.27)
    cyl(b,'#22275a',x,.926*r,z,.008,r*.108,r*.193,5)
  }
  ball(b,'#98aae0',-.34*r,.69*r,.536*r,.21*r,.121*r,.18*r,7).rotation.z=.389
}
function star(g,r){
  const shape=new T.Shape()
  for(let j=0;j<10;j++){
    const [x,z]=polar(j*PI/5,(j%2?.51:1)*r)
    shape[j?'lineTo':'moveTo'](x,z)
  }
  shape.closePath()
  const f=mesh(g,new T.ExtrudeGeometry(shape,{depth:.16*r,bevelSize:r*.042,bevelThickness:r*.03,bevelSegments:2}), '#ffa31b',0,-.09*r,0)
  f.rotation.x=-PI/2
  const fill=mesh(g,new T.ShapeGeometry(shape),'#fff05c',0,.104*r,0)
  fill.rotation.x=-PI/2;fill.scale.set(.94,.94,.94)
  for(let j=0;j<5;j++){
    const a=j*TAU/5
    const [x,z]=polar(a,r*.83)
    rod(g,'#ffe468',[0,.108*r,0],[x,.108*r,z],.023*r,.012*r,6)
    const s=ball(g,j%2?'#c57a16':'#f6b226',.29*x,.115*r,.29*z,.073*r,.022*r,.123*r,8)
    s.rotation.y=a
  }
}
function drifting(g,x,z,r,h=.18){
  const phase=rand()*TAU,theta=rand()*TAU
  const holder=group(g,x,h,z)
  animate(holder,(t,e)=>{
    const breeze=e.gust(x)
    holder.position.set(x+(.029+.046*breeze)*sin(.58*t+phase),h+.014*sin(1.36*t+x),z+.036*cos(.47*t+phase))
    holder.rotation.set(.034*sin(.9*t+phase),theta+.16*sin(.26*t+phase),(.036+breeze*.05)*cos(t+phase))
  })
  if(r>.21){
    const shadow=ball(g,'#077e9d',x-.04,.078,z+.028,r*1.01,.017,r*.99,24)
    shadow.castShadow=false
  }
  return holder
}
function toppings(p,w){
  const rind=citrus()
  for(const [x,z,r] of [[-2.07,-2.32,.51],[-1.57,-1.36,.49],[-.58,-1.12,.53],[.41,-1.54,.47],
    [1.14,-2.16,.426],[1.99,-2.43,.44],[-2.39,.53,.756],[.08,2.13,.675],[2.49,-.72,.5]]){
    lime(drifting(p,x,z,r),rind,r)
  }
  for(const [x,z,r] of [[-2.39,1.71,.39],[-1.33,2.37,.31],[-.94,-2.72,.34],[1.52,-.94,.315],[.08,-2.82,.239],[-3.04,-.83,.232]]){
    star(drifting(p,x,z,r),r)
  }
  for(const [x,z] of [[-3.12,-.24],[-1.48,-2.54],[-.84,2.66],[1.7,-3.01],[2.44,-1.52],[3.12,.12],[-2,.99]]){
    const d=drifting(p,x,z,.18)
    mint(d,.64)
    berry(group(d,0,.07,0),.175)
    berry(group(d,.23,.064,.102),.131)
  }
  for(const [x,y,z,r] of [[-1.25,-.865,2.71,.484],[1.49,-.74,2.73,.445],[.7,-.82,-1.64,.36]]){
    const d=group(p,x,y,z)
    d.rotation.set(1.13+rand()*.46,rand()-.48,.14)
    lime(d,rind,r)
  }
  for(const [x,y,z,r] of [[-1.94,-.471,2.77,.275],[.4,-1.07,2.83,.31],[1.8,-.312,2.93,.197]]){
    const d=group(p,x,y,z)
    d.rotation.set(1.06+rand()*.64,.15,rand())
    star(d,r)
  }
  for(let i=0;i<15;i++){
    const x=rand()*3.78-1.89,y=-.2-rand()*1.06,z=rand()*4-1.4
    berry(group(p,x,y,z),.065+rand()*.06)
  }
  const [x,z]=polar(mid,2.69)
  lime(drifting(w,x,z,.56),rind,.54)
  star(drifting(w,x-.82,z-.5,.28),.328)
  const b=drifting(w,x+.68,z+.31,.17)
  mint(b,.63);berry(b,.149);berry(group(b,.16,.02,-.19),.133)
  const hidden=group(w,x-1.08,-.79,z+.04)
  hidden.rotation.set(1.17,-.41,.16)
  lime(hidden,rind,.347)
  star(group(w,x-.42,-.51,z+.37),.247)
}
function ripple(p,x,z,r,delay,life=3.1){
  const c=new T.MeshBasicMaterial({color:'#ddffff',transparent:true,depthWrite:false})
  const f=flatRing(p,c,x,sea+.022,z,1,.012,52)
  f.renderOrder=7
  animate(f,t=>{
    const a=((t-delay+18)%18)/life
    f.visible=a<1
    f.scale.setScalar(r*(.083+.93*clamp(a)))
    c.opacity=.92*(1-smooth(.06,1,a))
  })
}
function leaf(d,c,r){
  const s=new T.Shape()
  for(let j=0;j<14;j++){
    const k=j*PI/7,a=(j%2?.44:1)*(.79+.21*cos(k))
    const [x,y]=polar(k,a*r)
    s[j?'lineTo':'moveTo'](x,y)
  }
  const m=mesh(d,new T.ShapeGeometry(s),c)
  m.rotation.x=-PI/2
  for(let j=-2;j<=2;j++){
    const [x,z]=polar(j*TAU/7,r*.69)
    rod(d,'#fbb132',[0,.002,-r*.11],[x,.002,z],r*.037,r*.012,5)
  }
  rod(d,'#793726',[0,0,0],[0,.009,-r],r*.046,r*.019)
}
function falling(p){
  for(let i=0;i<24;i++){
    const a=mix(hi+.18,TAU-.59,rand()),r=mix(1.8,3.56,rand())
    const [x,z]=polar(a,r)
    if(z>2.97)continue
    const d=group(p,x,.156,z)
    d.rotation.y=rand()*TAU
    leaf(d,pick(rand,['#f55020','#fa8414','#ffd235','#ff4321']),.067+rand()*.103)
  }
  const d=group(p,-.58,.165,.51)
  leaf(d,'#ff5024',.171)
  animate(d,t=>{
    const dt=(t+13)%18
    d.visible=dt<15
    d.scale.setScalar(1-smooth(14,15,dt))
    d.position.x=-.58-.032*dt
    d.position.z=.51+.084*dt
    d.rotation.y=.38*dt
  })
  for(let i=0;i<3;i++)ripple(p,-.58,.51,.86,5+.52*i)
  for(let i=0;i<2;i++)ripple(p,-.62,.64,.39,6.6+.31*i,1.92)
}

export function buildPond(scene){
  rand=rng(9240)
  const p=group(scene,pond.x,0,pond.z,'水果塔水池')
  const uniforms={clock:{value:0},gust:{value:0},clear:{value:1}}
  animate(p,(t,e)=>{
    uniforms.clock.value=t
    uniforms.gust.value=e.gust(0)
    uniforms.clear.value=1-e.cloud*.67
  })
  const wedge=group(p,.35,.39,.211,'蛋糕铲')
  const [skin,crumb]=pastry()
  for(const [g,slice] of [[p,false],[wedge,true]]){
    crust(g,slice,skin,crumb)
    jelly(g,slice,uniforms,crumb)
  }
  server(wedge)
  toppings(p,wedge)
  falling(p)
  school(p)
  terrapin(p)
  skimmer(p)
  bank(p)
}

// Longitudinal paint coordinates follow the fish rather than the water.
function scales(gold,variant){
  const tex=paint(512,256,(c,w,h)=>{
    c.fillStyle=gold?'#ffe27e':'#fff8e6'
    c.fillRect(0,0,w,h)
    const swath=(x,y,r,a,color)=>{
      c.fillStyle=color
      for(let i=-1;i<2;i++){
        c.beginPath();c.ellipse(x,y+i*h,r,a,.21,0,TAU);c.fill()
      }
    }
    for(const [x,y,r,s] of [[433,64,49,38],[319,-2,50,68],[270,36,68,61],[182,106,46,55],[98,40,39,31],[68,89,30,37],[246,130,28,26]]){
      swath(x,y+sin(variant*x)*19,r,s,gold?'#ffa10f':'#ff4016')
      swath(x+12,y+cos(variant*x)*13,r*.74,s*.72,gold?'#ffb611':'#ff5512')
    }
    if(variant===2){
      swath(320,91,30,23,'#2f3150');swath(129,38,44,26,'#313952')
    }
    for(let i=0;i<10;i++)for(let j=0;j<10;j++){
      c.beginPath();c.arc(71+32*i+(j%2)*15,j*17,13,2.03,4.2)
      c.strokeStyle='#fff6b880';c.lineWidth=2;c.stroke()
    }
    swath(358,62,30,3,'#fff6d1');swath(279,62,39,4,'#fff8d5')
  })
  return lit('#fff6df',.43,{map:tex,emissiveMap:tex,side:T.DoubleSide})
}
function koi(p,id,gold,size,points,period,phase){
  const root=group(p)
  root.scale.setScalar(size)
  const white=gold?'#ffc32d':'#fff7db', orange=gold?'#ff9e15':'#ff6a2d'
  const profile=[.02,.052,.062,.082,.109,.136,.156,.169,.162,.15,.135,.093,.012]
  const body=band(root,scales(gold,id),profile.length-1,24,(u,v,i)=>{
    const r=profile[i]
    return [-.49+u*.98,r*sin(v*TAU),r*.91*cos(v*TAU),u,v]
  })
  body.castShadow=false
  const tail=group(root,-.38,0,0)
  for(const sign of [-1,1]){
    const points=[[-.29,.165*sign,0],[-.143,.13*sign,0],[.008,.046*sign,0],[-.087,0,0],[-.196,.039*sign,0]]
    const s=new T.Shape(points.map(([x,y])=>new T.Vector2(x,y)))
    mesh(tail,new T.ShapeGeometry(s),mat(white,{side:T.DoubleSide}))
    rod(tail,orange,[-.03,.034*sign,0],[-.264,.156*sign,0],.022,.006)
    ball(tail,white,-.156,.051*sign,0,.122,.041,.021,9).rotation.z=-sign*.45
    const fin=group(root,.11,0,sign*.096)
    const petal=ball(fin,white,-.09,0,.114*sign,.083,.031,.184,12)
    petal.rotation.y=-sign*.69
    ball(fin,orange,-.056,.012,.119*sign,.046,.018,.103,9).rotation.y=-sign*.69
    animate(fin,t=>{fin.rotation.x=sign*(.25+.38*sin(t*4.8+id))})
    const eye=group(root,.372,.036,sign*.104)
    ball(eye,'#ffe58d',0,0,0,.04,.039,.026,10)
    ball(eye,'#292037',.006,.007,.011*sign,.026,.026,.026,10)
    ball(eye,'#fffcea',.018,.019,.029*sign,.009,.009,.009,7)
    tube(root,white,[[.466,-.015,sign*.04],[.48,-.039,sign*.075],[.429,-.07,sign*.109]],.007,6,4)
  }
  ball(root,white,-.018,.139,0,.156,.045,.021,12)
  const path=new T.CatmullRomCurve3(points.map(a=>new T.Vector3(...a)),true)
  const pos=new T.Vector3(),dir=new T.Vector3()
  animate(tail,t=>{
    tail.rotation.y=.56*sin(4.54*t+id)
    tail.rotation.x=.37+.29*cos(3.22*t+id)
  })
  animate(root,(t,e)=>{
    const alert=e.near?.('fish')||0
    const u=((t+period+phase)%period)/period
    path.getPoint(u,pos);path.getTangent(u,dir)
    const scatter=alert*.164
    root.position.set(pos.x*(1+scatter),pos.y-.15*alert,pos.z*(1+.55*scatter))
    root.rotation.order='YXZ'
    root.rotation.y=atan2(-dir.z,dir.x)+.087*sin(t*4.54+id+.24)
    root.rotation.z=.52*Math.asin(clamp(dir.y,-1,1))+.02*sin(2.12*t+id)
  })
}
function school(p){
  koi(p,0,false,1.11,[[-1.16,.025,.46],[-.17,-.19,.75],[.49,-.53,1.71],
    [.12,-.66,2.24],[-1.72,-.58,2.07],[-2.55,-.41,.87],[-2.37,-.39,-.19],[-1.94,-.59,.24]],18,-6.6)
  koi(p,1,true,1.04,[[-.76,-.28,-.41],[1.64,-.41,-.47],[2.47,-.32,-.82],[1.69,-.57,-1.81],
    [.56,-.5,-2.43],[-1.39,-.59,-1.73],[-1.64,-.45,-1.16]],19.3,.6)
  koi(p,2,false,.98,[[.68,-.33,1.44],[.88,-.41,2.21],[.18,-.37,2.52],[-.8,-.45,2.37],
    [-1.32,-.65,1.74],[-.26,-.77,.95]],15.8,12)
  koi(p,3,true,.78,[[-2.21,-.58,-.96],[-2.69,-.47,-.14],[-2.15,-.66,1.04],
    [-1.2,-.88,.63],[-1.13,-.58,-.59]],14.6,8.53)
}
function terrapin(g){
  const turtle=group(g)
  const shell=group(turtle,0,.049,0)
  ball(shell,'#688e34',0,.05,0,.325,.201,.265,22)
  ball(shell,'#f0c369',0,-.018,0,.334,.085,.276,20)
  const hoop=flatRing(shell,'#445535',0,.023,0,.27,.024,28)
  hoop.scale.x*=1.2
  for(let i=0;i<8;i++){
    const a=i*PI/4
    const seg=group(shell,.237*sin(a),.146,.19*cos(a))
    seg.rotation.order='YXZ';seg.rotation.y=a;seg.rotation.x=.78
    cyl(seg,'#455734',0,0,0,.103,.122,.044,6)
    cyl(seg,i%2?'#8ba03d':'#788e34',0,.027,0,.082,.094,.022,6)
  }
  const hex=cyl(shell,'#3e593b',0,.213,0,.13,.15,.056,6)
  hex.scale.x*=1.3
  const center=cyl(shell,'#a8b749',0,.249,0,.097,.117,.021,6)
  center.scale.x*=1.29
  const head=group(turtle,.33,.081,0)
  ball(head,'#83ac44',.038,.004,0,.166,.117,.128,16)
  ball(head,'#d1c75a',.072,-.046,0,.131,.061,.11,12)
  for(const s of [-1,1]){
    ball(head,'#ffdc5e',.065,.031,.107*s,.056,.049,.022,10)
    ball(head,'#372534',.107,.049,.099*s,.03,.034,.028,11)
    ball(head,'#fffef0',.117,.066,.12*s,.01,.01,.009,8)
    ball(head,'#c96416',.008,.014,.117*s,.036,.019,.014,10)
    ball(head,'#5e722f',.191,.03,.038*s,.011,.011,.011,7)
    for(const x of [-1,1]){
      const foot=group(turtle,.195*x,.004,.159*s)
      ball(foot,'#7c9c40',x*.046,-.024,.078*s,.062,.058,.108,11)
      for(const j of [-1,0,1])ball(foot,'#ead275',x*.05+j*.027,-.047,.168*s,.012,.012,.023,7)
      animate(foot,t=>{
        const dt=t%19
        const swim=smooth(8.6,9.5,dt)*(1-smooth(16.6,17.8,dt))
        foot.rotation.y=.44*x*s+.6*swim*sin(5.61*t+x+s)
      })
    }
  }
  rod(turtle,'#799b45',[-.285,0,0],[-.436,0,0],.057,.008)
  animate(head,t=>{head.rotation.y=.27*sin(.8*t);head.rotation.z=.22+.17*cos(1.44*t)})
  const path=new T.CatmullRomCurve3([
    [-2.39,.328,.53],[-1.9,.34,.72],[-1.51,.045,.86],[-1.21,-.25,1.12],
    [-.62,-.17,1.43],[-.32,.266,1.83],[.08,.316,2.13]].map(a=>new T.Vector3(...a)))
  animate(turtle,t=>{
    const dt=t%19,reverse=t%38>=19,u=smooth(8.43,18.21,dt)
    path.getPoint(reverse?1-u:u,turtle.position)
    const dir=path.getTangent(reverse?1-u:u)
    const turn=smooth(4.6,8.43,dt)
    turtle.rotation.y=atan2(-dir.z,dir.x)+PI*(reverse?turn:turn-1)
    turtle.rotation.z=Math.asin(clamp(dir.y,-1,1))*.76*sin(PI*u)
    turtle.position.y+=.012*sin(t*1.36+(reverse?.08:-2.39))
  })
}
function skimmer(p){
  const dragonfly=group(p)
  const wings=mat('#dbffff',{opacity:.68,transparent:true,depthWrite:false,emissive:'#d4fcff',emissiveIntensity:.21})
  rod(dragonfly,'#ea2518',[.15,0,0],[-.35,.042,0],.038,.016,9)
  for(let i=0;i<6;i++)ball(dragonfly,'#8a251c',-.056*i,.012+.005*i,0,.008,.026-i*.0014,.026-i*.0014,8)
  ball(dragonfly,'#f23f19',.085,.01,0,.084,.062,.06,12)
  for(const sign of [-1,1]){
    ball(dragonfly,'#943522',.167,.036,.028*sign,.052,.048,.041,12)
    ball(dragonfly,'#ffe79f',.184,.063,.051*sign,.013,.013,.011,7)
    const wing=group(dragonfly,.073,.051,0)
    for(let k=0;k<2;k++){
      const petal=group(wing)
      petal.rotation.y=sign*(k?-.42:.19)
      const m=ball(petal,wings,0,0,.211*sign,.058,.009,.222,12)
      m.renderOrder=11
      rod(petal,'#a6613b',[.023,0,0],[.032,.003,.39*sign],.004,.002,5)
      ball(petal,'#d86522',.037,.007,.342*sign,.013,.007,.032,7)
      ball(petal,'#f0982a',0,.005,.059*sign,.018,.006,.074,8)
    }
    animate(wing,t=>{
      const dt=t%13
      const fly=smooth(3.7,4.2,dt)*(1-smooth(11.47,12.07,dt))
      wing.rotation.x=-sign*(.12+.046*sin(4.7*t)+fly*.52*sin(52*t))
    })
    for(let i=0;i<3;i++)rod(dragonfly,'#643229',[.085,0,0],[.094+.053*(i-1),-.074,sign*.068],.006,.005)
  }
  const path=new T.CatmullRomCurve3([[.31,.32,-1.53],[.52,.97,-1.35],[1.63,.89,-.13],
    [.38,.66,.85],[-.94,.78,.43],[-2.63,.82,-.84],[-1.96,1.3,-1.76],[-.59,.69,-1.87],[.31,.32,-1.53]].map(a=>new T.Vector3(...a)))
  animate(dragonfly,t=>{
    const u=smooth(3.93,11.84,t%13)
    path.getPoint(u,dragonfly.position)
    const d=path.getTangent(u)
    // The dragonfly turns on landing and takes off on the following loop.
    const inFlight=smooth(.001,.055,u)*(1-smooth(.946,.999,u))
    const a=atan2(-d.z,d.x)
    dragonfly.rotation.y=-.42+atan2(sin(a+.42),cos(a+.42))*inFlight
    dragonfly.position.y+=.032*sin(t*4.58)*sin(u*PI)+.012*cos(t*1.36)
  })
}

function padTexture(){
  return paint(512,320,(c,w,h)=>{
    c.fillStyle='#fff0c9';c.fillRect(0,0,w,h)
    c.lineCap='round'
    const line=(path,color='#5c5750',width=2)=>{
      c.lineWidth=width;c.strokeStyle=color;c.beginPath()
      path.forEach(([x,y],i)=>c[i?'lineTo':'moveTo'](x,y))
      c.stroke()
    }
    // A field sketch in sepia and a few washes of vermilion.
    for(let i=0;i<4;i++)line([[247+i*2,0],[247+i*2,320]],'#e2c6a5',2)
    for(let k=0;k<8;k++){
      const y=31+k*14
      for(let j=0;j<5;j++)line([[296+j*34,y],[304+j*34,y-3*rand()],[316+j*34,y+1],[325+j*34,y-rand()*5]],'#867055',2)
    }
    for(let j=0;j<3;j++){
      const x=j*61+307,y=183+rand()*41
      c.beginPath();c.ellipse(x,y,25,23,0,0,TAU);c.fillStyle=['#91b454','#cc7f36','#77adb3'][j];c.fill()
      c.strokeStyle='#735747';c.stroke()
    }
    for(let j=0;j<2;j++){
      c.save();c.translate(73+j*94,66+j*93);c.rotate(j?1.6:.82)
      c.beginPath();c.ellipse(0,35,26,69,0,0,TAU)
      c.fillStyle=j?'#d39d40':'#e7cfa9';c.fill();c.lineWidth=3;c.strokeStyle='#6d473a';c.stroke()
      c.beginPath();c.ellipse(-1,-14,15,10,0,0,TAU);c.fillStyle='#d64116';c.fill()
      c.beginPath();c.ellipse(5,26,19,23,.26,0,TAU);c.fill()
      for(const s of [-1,1]){
        line([[0,96],[28*s,133],[14*s,94]])
        line([[20*s,17],[38*s,51],[22*s,36]])
        c.beginPath();c.arc(15*s,-8,4,0,TAU);c.fillStyle='#392d2b';c.fill()
      }
      c.restore()
    }
    for(let j=0;j<13;j++){
      const t=rand()*3.4
      c.strokeStyle='#776b5b';c.beginPath();c.arc(122,159,81+rand()*47,t,t+.77*rand());c.stroke()
    }
  })
}
function stool(p){
  const g=group(p,-4.17,0,2.39)
  g.rotation.y=-.51
  shade(g,0,.015,0,.641,.49)
  for(const s of [-1,1]){
    const z=s*.31
    for(const t of [-1,1]){
      const leg=box(g,'#825230',0,.34,z+.042*t,.071,.955,.086)
      leg.rotation.z=t*.75
    }
    rod(g,'#ecb466',[0,.34,z-.11],[0,.34,z+.11],.045)
    box(g,'#a6652d',.35*s,.682,0,.074,.101,.79)
    rod(g,'#9c6039',[s*.21,.122,-.34],[s*.21,.122,.34],.032)
  }
  box(g,'#e1ab52',0,.69,0,.722,.053,.675)
  for(let i=-3;i<=3;i++)box(g,'#f7d480',0,.718,.091*i,.676,.006,.021)
  const book=group(g,-.04,.744,-.044)
  book.rotation.y=.105
  box(book,'#623328',0,-.013,0,.527,.035,.361)
  box(book,'#efd9af',0,.017,0,.495,.04,.343)
  floor(book,mat('#fff',{map:padTexture()}),0,.038,0,.495,.342)
  for(let i=0;i<3;i++){
    const pencil=group(g,.194,.735,.237-i*.043)
    pencil.rotation.y=i*.67+.94
    rod(pencil,['#ba3023','#495858','#c8832a'][i],[-.122,0,0],[.107,0,0],.014,.014,6)
    rod(pencil,'#fad496',[.107,0,0],[.13,0,0],.014,.003)
    ball(pencil,'#3a3336',.13,0,0,.006)
  }
}
function lantern(p){
  const lamp=group(p,-3.59,0,-3.18)
  const sand='#a9a396',slate='#736e66',moss=['#a9b334','#91a03d','#728e32']
  lamp.rotation.y=-.09
  shade(lamp,0,.015,0,.86,.81)
  for(const x of [-1,1])for(const z of [-1,1]){
    rod(lamp,slate,[.287*x,.057,.287*z],[.166*x,.335,.166*z],.083,.101)
    box(lamp,sand,.159*x,.613,.159*z,.085,.34,.085)
  }
  cyl(lamp,slate,0,.344,0,.41,.338,.153,8)
  cyl(lamp,sand,0,.425,0,.344,.398,.071,8)
  box(lamp,lit('#ffbf62',.89),0,.605,0,.321,.331,.321)
  cyl(lamp,slate,0,.797,0,.284,.262,.089,8)
  cyl(lamp,sand,0,.91,0,.201,.583,.161,12)
  cyl(lamp,slate,0,.849,0,.576,.477,.055,12)
  cyl(lamp,slate,0,1.019,0,.118,.218,.075)
  ball(lamp,sand,0,1.11,0,.107,.103,.107,12)
  cyl(lamp,sand,0,1.214,0,.015,.074,.122,8)
  for(let i=0;i<30;i++){
    const a=rand()*TAU,d=.1+rand()*.36
    ball(lamp,pick(rand,moss),d*sin(a),1.081-d*.433,d*cos(a),.075,.048,.079,7)
  }
  for(const [x,z,r] of [[-.12,.19,.31],[.45,-.17,.223],[-.28,.64,.34],[.73,-.46,.317],[-.61,.19,.3],[-.48,1.32,.19]]){
    rock(lamp,pick(rand,[sand,slate,'#92806b']),x,r*.26,z,r*1.28,r,r)
    for(let k=0;k<5;k++){
      const a=rand()*TAU
      ball(lamp,pick(rand,moss),x+r*sin(a),r*.42,z+r*cos(a),.113,.091,.122,8)
    }
  }
}
function pampas(p){
  for(const [x,z,h] of [[-3.987,-2.92,1.1],[-4.245,-1.99,.72],[-3.805,-2.44,.95],[2.646,-3.74,.81]]){
    const g=group(p,x,0,z)
    for(let i=0;i<26;i++){
      const a=rand()*TAU,d=mix(.18,.47,rand()),y=mix(.42,.9,rand())*h
      const [u,v]=polar(a,d)
      const tip=i<6
      const blade=pick(rand,['#9b9834','#cfad40','#729128','#b8b638','#8a9139'])
      const middle=[u*.43,y*.77,v*.45],end=[u,tip?y:y*.49,v]
      rod(g,blade,[u*.26,.021,v*.21],middle,.019,.023,5)
      rod(g,blade,middle,end,tip?.009:.021,.004,5)
      if(tip){
        const heading=[u*1.46,y+.344*h,v*1.38]
        rod(g,'#ffe4a7',end,heading,.036,.012,6)
        for(let k=0;k<8;k++){
          const f=k/9,r=rand()*TAU
          const a=end.map((n,j)=>mix(n,heading[j],f))
          rod(g,k%2?'#f8e6b3':'#fff7cd',a,[a[0]+.046*sin(r),a[1]+.095*h,a[2]+.051*cos(r)],.02,.003,5)
        }
      }
    }
    animate(g,(t,e)=>{
      g.rotation.z=.046*sin(1.52*t+z*2)+.32*e.gust(x)
      g.rotation.x=.021*cos(2*t+x)
    })
  }
}
function bank(p){
  lantern(p)
  stool(p)
  pampas(p)
  for(const [x,z,r] of [[-2.87,-4.57,.369],[-2.57,-3.81,.383],[-2.31,-3.3,.35],
    [2.52,-4.61,.36],[2.18,-4.01,.323],[2.28,-3.276,.32]]){
    rock(p,pick(rand,['#baa586','#d2c6a5','#bcb2a1']),x,.067,z,r*1.2,.111,r,1)
    shade(p,x,.011,z,r*1.54,r*1.32)
  }
}
