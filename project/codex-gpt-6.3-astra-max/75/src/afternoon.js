import {T,PI,TAU,rng,paint,group,ball,animate,plane,lit} from './art.js'

// The clouds are painted in layers on a wide sheet so the edges can drift.
function cirrus(){
  const r=rng(7823)
  const sky=paint(3072,1536,(c,w,h)=>{
    const grad=c.createLinearGradient(0,0,0,h)
    ;[[0,'#79bfed'],[.39,'#b8e3f4'],[.68,'#f8f1da'],[.93,'#ffe7c4'],[1,'#ffefda']].forEach(([v,col])=>grad.addColorStop(v,col))
    c.fillStyle=grad;c.fillRect(0,0,w,h)
    const bank=(x,y,s,alpha)=>{
      c.save();c.translate(w*x,h*y);c.scale(s,s)
      c.globalAlpha=alpha
      for(let j=0;j<11;j++){
        const cx=510*(r()-.5),cy=j*3+19*r()
        c.fillStyle=j<6?'#fffcdb':'#fffdf4'
        c.beginPath()
        c.moveTo(cx-500,cy+15)
        c.bezierCurveTo(cx-281,cy+6,cx-91,cy+6,cx,cy-6-j*2)
        c.quadraticCurveTo(cx+121,cy-11,cx+470,cy+4)
        c.bezierCurveTo(cx+232,cy+6,cx+28,cy+36,cx-500,cy+15)
        c.fill()
      }
      c.restore()
    }
    for(let i=0;i<18;i++)bank(r(),.07+r()*.58,.28+r()*.79,.065+r()*.16)
    for(let i=0;i<4;i++){
      const u=r()*w
      c.strokeStyle='rgba(255,255,251,.5)'
      for(let j=0;j<26;j++){
        const v=r()*12+i*111
        c.lineWidth=1+r()*5;c.globalAlpha=r()*.12
        c.beginPath();c.moveTo(u-515,v+46+r()*7)
        c.quadraticCurveTo(u,v+13,u+310+r()*216,v-64);c.stroke()
      }
    }
    c.globalAlpha=1
    const sun=c.createRadialGradient(w*.211,h*.34,0,w*.211,h*.34,w*.39)
    sun.addColorStop(0,'#fffbcce8');sun.addColorStop(.33,'#ffefbb80');sun.addColorStop(1,'#fff0c700')
    c.fillStyle=sun;c.fillRect(0,0,w,h)
    for(let j=0;j<3;j++){
      let a=.67+j*.13
      let haze=c.createLinearGradient(0,h*(a-.19),0,h*(a+.192))
      haze.addColorStop(0,'#fff9dd');haze.addColorStop(.46,'#fffff5');haze.addColorStop(1,j%2?'#fbdfcd':'#f8e3cc')
      c.fillStyle=haze;c.globalAlpha=.28-j*.046
      c.beginPath();c.moveTo(0,h)
      let x=0,y=a*h
      while(x<w){
        const d=146+r()**2*463
        let ny=h*a+(r()-.42)*128
        c.lineTo(x,y)
        c.bezierCurveTo(x+d*.15,y-d*.132,x+d*.81,ny-r()*82,x+d,ny)
        x+=d;y=ny
      }
      c.lineTo(w,h);c.closePath();c.fill()
    }
  })
  sky.repeat.set(.89,1);sky.offset.set(.05,0)
  return sky
}
const patchVertex=`
varying vec3 positionInGarden;
uniform float sunTime;
`
const patchFragment=`
varying vec3 positionInGarden;
uniform float sunTime;
uniform float cloudCover;
uniform float cloudFront;
float paperNoise(vec2 p) {
  vec3 p3 = fract(p.xyx * .1031);
  p3 += dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float brush(vec2 p){
  vec2 j=floor(p),f=fract(p);
  f=f*f*(3.-2.*f);
  return mix(mix(paperNoise(j),paperNoise(j+vec2(1.,0.)),f.x),
    mix(paperNoise(j+vec2(0.,1.)),paperNoise(j+1.),f.x),f.y);
}
`
const lighting=`
  vec3 world=positionInGarden;
  vec3 wn=inverseTransformDirection(normal,viewMatrix);
  vec3 eye=normalize(cameraPosition-world);
  vec2 q=world.xz+world.y*vec2(.433,.78);
  float leafshade=brush(q*1.32+sin(sunTime*.67+q.y)*.056)+
    brush(q*3.56+vec2(.11*sin(.83*sunTime),0.))*.37;
  float cloudy=cloudCover*(1.-smoothstep(2.,12.,abs(world.x-.26*world.z-cloudFront)));
  float underTree=clamp(1.42-length((q-vec2(-.42,-.73))*vec2(.24,.23)),.0,1.);
  float garden=(1.-.26*smoothstep(.65,.72,leafshade)*(.45+underTree));
  float light=(1.-.67*cloudy)*garden;
  vec3 direct=reflectedLight.directDiffuse;
  vec3 diffuseBase=reflectedLight.indirectDiffuse;
  float shade=1.-smoothstep(.17,.48,length(direct)/(.023+length(diffuseColor.rgb)));
  vec3 outgoingLight=direct*light+diffuseBase*mix(vec3(1.04,1.01,1.),vec3(.86,.91,1.17),shade);
  outgoingLight*=1.-.296*cloudy;
  float rim=pow(1.-abs(dot(eye,wn)),3.);
  float back=smoothstep(-.09,.71,dot(wn,normalize(vec3(-.39,1.,-.81))));
  outgoingLight+=vec3(1.,.68,.207)*rim*back*light*(.043+.56*length(diffuseColor.rgb));
  float brass=step(diffuseColor.g*1.62,diffuseColor.r)*step(diffuseColor.b*2.,diffuseColor.g)*smoothstep(.35,.68,diffuseColor.r);
  float shine=dot(wn,normalize(eye+normalize(vec3(.13,.68,.31))));
  outgoingLight+=vec3(1.,.85,.49)*smoothstep(.9,.94,shine)*brass*.26*light;
  float inside=1.-smoothstep(.92,1.05,max(abs(world.x+8.)*.279,abs(world.z+5.5)*.263));
  if(inside>.0){
    float spot=1.-smoothstep(.86,1.16,length(world.xz-vec2(-8.,-5.5)));
    outgoingLight*=1.-.202*inside;
    outgoingLight+=spot*light*diffuseColor.rgb*vec3(.46,.35,.24)*max(wn.y,0.);
  }
  float caustic=max((1.-smoothstep(.29,.57,abs(length(world.xz-vec2(.2,8.85))-3.97)))*(1.-smoothstep(.17,.5,world.y)),
    inside*step(4.55,world.y)*step(wn.y,-.01));
  caustic=max(caustic,(1.-smoothstep(.42,.84,abs(world.z+.8)))*step(world.x,-3.2)*step(world.y,1.02));
  if(caustic>.01 && world.y>-.14){
    vec2 lightP=world.xz+world.y;
    float streak=brush(lightP*vec2(1.4,3.5)+.23*sin(sunTime+lightP.yx)*vec2(.7,1.));
    float band=1.-smoothstep(.01,.087,abs(streak-.56));
    outgoingLight+=vec3(.046,.138,.18)*caustic*light*(.23+.72*band);
  }
  // Brushed wood and the darker veins of old lacquer.
  if(diffuseColor.r>diffuseColor.g*1.94&&diffuseColor.b<.088){
    vec2 grainUV=vec2(world.x+world.z*.73,world.y+wn.y*world.z);
    if(length(world.xz-vec2(6.6,9.55))<3.5 && world.y<3.82) grainUV=grainUV.yx;
    float line=brush(grainUV*vec2(.84,49.)+sin(grainUV.x*1.42));
    outgoingLight*=.891+.19*line+.13*smoothstep(.79,.84,line);
  }
  outgoingLight+=totalEmissiveRadiance*(1.+cloudy*.35);
  // A cool wash at the distant tree line.
  float mist=smoothstep(9.7,12.6,-world.z)*smoothstep(5.,16.,length(world-cameraPosition));
  outgoingLight=mix(outgoingLight,vec3(.58,.73,.78),mist*(.36-.18*smoothstep(4.,9.,world.y)));
`
function toon(m,uniforms){
  const foliage=m.userData.foliage
  m.customProgramCacheKey=()=>foliage?'painted-foliage':'painted-solids'
  m.onBeforeCompile=shader=>{
    Object.assign(shader.uniforms,uniforms)
    shader.vertexShader=patchVertex+shader.vertexShader.replace('#include <project_vertex>',`
      #include <project_vertex>
      vec4 gardenCoords=vec4(transformed,1.);
      #ifdef USE_INSTANCING
        gardenCoords=instanceMatrix*gardenCoords;
      #endif
      positionInGarden=(modelMatrix*gardenCoords).xyz;
      ${foliage?`
        float arrival=mod(sunTime-17.76-(7.-positionInGarden.x)*.269,40.);
        float draft=smoothstep(0.,1.7,arrival)*(1.-smoothstep(2.,5.4,arrival));
        float sway=sin(positionInGarden.y*2.13+sunTime*1.87+positionInGarden.z*.56);
        vec3 motion=vec3(.029*sway-draft*(.156+.08*sway),.021*sway,.011*sway);
        mvPosition+=viewMatrix*vec4(motion,0.);
        gl_Position=projectionMatrix*mvPosition;
      `:''}
    `)
    shader.fragmentShader=patchFragment+shader.fragmentShader
      .replace('#include <lights_lambert_pars_fragment>',T.ShaderChunk.lights_lambert_pars_fragment
        .replace('vec3 irradiance = dotNL *',`
          float bands=.32*smoothstep(.03,.075,dotNL)+.46*smoothstep(.435,.49,dotNL)+.24*smoothstep(.81,.87,dotNL);
          vec3 irradiance = mix(dotNL,bands,.6) *`))
      .replace('vec3 outgoingLight = reflectedLight.directDiffuse + reflectedLight.indirectDiffuse + totalEmissiveRadiance;',lighting)
  }
}
function shafts(scene,env){
  const r=rng(901)
  const falloff=paint(192,512,(c,w,h)=>{
    let gr=c.createLinearGradient(0,0,0,h)
    gr.addColorStop(0,'#ffffff00');gr.addColorStop(.26,'#ffffffe3')
    gr.addColorStop(.79,'#ffffffab');gr.addColorStop(1,'#ffffff00')
    c.fillStyle=gr;c.fillRect(0,0,w,h)
    c.globalCompositeOperation='destination-in'
    gr=c.createLinearGradient(0,0,w,0)
    gr.addColorStop(0,'#ffffff00');gr.addColorStop(.29,'#ffffffe0');gr.addColorStop(.74,'#ffffffa8');gr.addColorStop(1,'#ffffff00')
    c.fillStyle=gr;c.fillRect(0,0,w,h)
  })
  const ray=(a,b,r0,r1,gain)=>{
    const start=new T.Vector3(...a),end=new T.Vector3(...b),v=start.clone().sub(end)
    const material=new T.MeshBasicMaterial({map:falloff,transparent:true,depthWrite:false,side:T.DoubleSide,blending:T.AdditiveBlending,color:'#ffe697',opacity:gain})
    const axis=group(scene)
    axis.position.copy(start).lerp(end,.5)
    axis.quaternion.setFromUnitVectors(new T.Vector3(0,1,0),v.clone().normalize())
    const sheet=plane(axis,material,0,0,0,1,v.length())
    const attr=sheet.geometry.clone()
    sheet.geometry=attr
    for(let j=0;j<4;j++)attr.attributes.position.setX(j,attr.attributes.position.getX(j)*(j<2?r0:r1))
    sheet.renderOrder=9
    const eye=new T.Vector3()
    animate(axis,(t,e)=>{
      axis.worldToLocal(eye.copy(e.camera.position))
      sheet.rotation.y=Math.atan2(eye.x,eye.z)
      material.opacity=gain*(1-e.cloud*.76)*(.96+.04*Math.cos(.37*t+a[0]))*Math.min(1,Math.hypot(eye.x,eye.z)*.512)
    })
  }
  ray([-2.5,9.6,-6.9],[.69,-.93,7.87],.97,2.21,.154)
  ray([-1.26,9.76,-6.7],[2.36,-.96,8.76],.38,.959,.19)
  ray([-.14,9.54,-7.16],[3.651,-.5,7.59],.51,.833,.09)
  ray([-8.3,5.46,-5.69],[-7.99,1.56,-5.26],1.65,2.177,.104)
  const points=[],random=[]
  for(let j=0;j<255;j++){
    const f=r()
    points.push(-3.82+5*r()+3.51*f,9.57-f*9.66,-6.35+f*13.81+1.39*r())
    random.push(r())
  }
  const g=new T.BufferGeometry()
  g.setAttribute('position',new T.Float32BufferAttribute(points,3))
  g.setAttribute('phase',new T.Float32BufferAttribute(random,1))
  const dust=new T.Points(g,new T.ShaderMaterial({
    uniforms:env,transparent:true,depthWrite:false,blending:T.AdditiveBlending,
    vertexShader:`attribute float phase;
      uniform float sunTime; varying float energy;
      void main(){
        float t=sunTime*.65+phase*71.;
        vec3 q=position+vec3(sin(t)*.43,sin(t*.97)*.41,cos(t*.58)*.29);
        vec4 mv=modelViewMatrix*vec4(q,1.);
        energy=(.39+.37*sin(t*2.7))*smoothstep(.8,4.,-mv.z);
        gl_PointSize=clamp((73.+phase*71.)/(-mv.z),1.,7.);
        gl_Position=projectionMatrix*mv;
      }`,
    fragmentShader:`varying float energy;
      void main(){gl_FragColor=vec4(1.,.8,.42,energy*(1.-smoothstep(.22,.5,length(gl_PointCoord-.5))));}`
  }))
  dust.renderOrder=10;scene.add(dust)
}
export function afternoon(scene,renderer,software=false){
  const env={sunTime:{value:0},cloudCover:{value:0},cloudFront:{value:0}}
  const sky=cirrus()
  scene.background=sky
  const sun=new T.DirectionalLight('#ffdda4',3.46)
  sun.position.set(-7,16,-12.8)
  sun.castShadow=true
  Object.assign(sun.shadow.camera,{left:-17.85,right:17.85,bottom:-17.85,top:17.85,near:.15,far:55})
  sun.shadow.mapSize.setScalar(software?1536:Math.min(4096,renderer.capabilities.maxTextureSize))
  sun.shadow.normalBias=.018
  sun.shadow.bias=-.000094
  const hemi=new T.HemisphereLight('#e2edff','#e9c6eb',1.62)
  const fill=new T.DirectionalLight('#ffe7cf',.47)
  fill.position.set(-4,9,12)
  scene.add(hemi,sun,fill)
  renderer.shadowMap.enabled=true
  renderer.shadowMap.type=software?T.BasicShadowMap:T.PCFSoftShadowMap
  renderer.shadowMap.autoUpdate=false
  renderer.shadowMap.needsUpdate=true
  const materials=new Set()
  scene.traverse(o=>{if(o.material?.isMeshLambertMaterial)materials.add(o.material)})
  for(const m of materials)toon(m,env)
  shafts(scene,env)
  return function(t,weather){
    sky.offset.x=.057+.043*Math.sin(.025*t)
    env.sunTime.value=t;env.cloudCover.value=weather.cloud
    env.cloudFront.value=weather.front||0
  }
}

