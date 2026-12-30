import {Euler,InstancedMesh,Matrix4,Quaternion} from '../vendor/three.js'
import {C,V,rng,smooth,TAU} from './common.js'
import {Vox} from './voxel.js'
import {surface} from './surface.js'
import {targets} from './field.js'

// First surface contact, onset of separation, strongest impulse, last hit.
const timing=[
  [47.7,48.9,50.3,50.3],[51.4,53.6,53.83,54.6],[54.95,56.8,57.1,57.92],
  [61,62.5,62.7,63.2],[62.1,63.2,63.42,63.6],[52.6,54.1,54.3,54.6]
]

function hotSeams(parts,radius,contact) {
  const mat=surface.clone()
  const front={value:0}, heat={value:0}
  mat.uniforms={...surface.uniforms,front,heat}
  // Give each vertex its distance along the pressure front in the original
  // solid. These labels stay locked to the fault even as the pieces tumble.
  mat.vertexShader=`attribute float reach;
    uniform float front,heat;
    `+surface.vertexShader.replace(/\bgl_Position\s*=/,`
      if(key==${C.rock4}. && heat>0.) {
        float advance=front-reach;
        float strata=.82+.24*sin(dot(position,vec3(.16,.086,-.061))+advance*2.)
          +.11*cos(dot(position,vec3(.72,.38,.48)));
        float k=min(1.,smoothstep(0.,.28,advance)*heat*strata);
        float core=k*(.23+.77*exp(-abs(advance-.29)*2.8));
        paint.rgb=mix(paint.rgb,vec3(1.,.084+.42*core,.006+.068*core),k);
        paint.w=k*(1.35+4.*core);
      }
      gl_Position=`)
  const p=V()
  for(const part of parts) {
    const mesh=part.children[0], g=mesh.geometry
    const pos=g.attributes.position, reach=new Float32Array(pos.count)
    for(let i=0;i<pos.count;i++) {
      p.fromBufferAttribute(pos,i).add(part.position)
      reach[i]=p.distanceTo(contact)/radius+.091*Math.sin(.11*p.y+.17*p.z)
    }
    g.setAttribute('reach',new pos.constructor(reach,1))
    mesh.material=mat
  }
  return (spread,power)=>{ front.value=spread; heat.value=power }
}

// Irregular chips and split slabs in integer sizes. Copying the material keeps
// their response to flashes and the distant key light identical to the parent.
function chips() {
  const sizes=[1,2,3,4,6,9,13,18,23], random=rng(7687)
  const mat=surface.clone()
  mat.uniforms=surface.uniforms
  mat.vertexShader=surface.vertexShader.replace(/\bmodelMatrix\b/g,'(modelMatrix*instanceMatrix)')
  return sizes.map((s,i)=>{
    const v=new Vox()
    if(s<=3) v.block(0,0,0,s,Math.ceil(s*.6),s,i===2?C.rock:C.rock2)
    else {
      v.bevel(0,0,0,s,s*.76,s*.72,s*.2,C.rock)
      for(let j=0;j<7;j++)v.block((random()-.5)*s,(random()-.5)*s*.74,(random()-.5)*s*.74,
        s*(.22+.5*random()),s*(.17+.29*random()),s*.44,[C.rock2,C.rock,C.rock3,C.rock4][j%4])
    }
    return {s,g:v.geometry(),mat}
  })
}
const axis=r=>V(r()-.5,r()-.5,r()-.5).normalize()
const orientation=(i,t)=>new Euler(.02*t+i,.035*t+i,.009*t)

function fracture(rock,i,prototypes) {
  const [x,y,,radius]=targets[i]
  const [hit,open,blast,last]=timing[i]
  const minLift=i===2?64:i===5?47:39
  const rand=rng(7271+i*71)
  const impact=V(-x*.00024,-y*.0008,1).normalize().multiplyScalar(radius*.81)
    .applyQuaternion(new Quaternion().setFromEuler(orientation(i,hit)).invert())
  const parts=rock.children.slice()
  const heat=hotSeams(parts,radius,impact)
  const heavy=parts.map(part=>{
    const rest=part.position.clone()
    const d=rest.clone().applyEuler(orientation(i,open)).normalize()
    const spin=axis(rand), rate=(.26+rand()*.46)*Math.sqrt(85/radius)
    const speed=(radius*.33+25)*(.87+rand()*.53)
    return {part,rest,d,spin,rate,speed,lag:rand()*.17}
  })
  const light=prototypes.map(({s,g,mat},j)=>{
    const count=Math.floor((.65+radius/90)*[17,16,12,11,8,7,6,4,3][j])
    if(s>radius*.25)return null
    const mesh=new InstancedMesh(g,mat,count)
    mesh.frustumCulled=false
    mesh.visible=false
    rock.add(mesh)
    const debris=Array.from({length:count},()=>{
      const early=s<=6 && rand()<.45
      const birth=early?hit+rand()*(last-hit):blast-.14+rand()*.56
      const a=rand()*TAU
      const dir=V(Math.cos(a),Math.sin(a),rand()*1.6-.76).normalize()
      const start=early?impact.clone().addScaledVector(axis(rand),radius*.26):
        axis(rand).multiplyScalar(radius*(.44+rand()*.41))
      const speed=(rand()*.92+.81)*(82+123/Math.sqrt(s))
      return {birth,start,spin:axis(rand),rate:rand()*4+2,dir,speed}
    }).sort((a,b)=>a.birth-b.birth)
    return {mesh,debris}
  }).filter(Boolean)

  const inv=new Quaternion(), spin=new Quaternion(), pos=V(), delta=V()
  const matrix=new Matrix4(), unit=V(1,1,1)
  return t=>{
    const u=Math.max(0,t-blast), pressure=smooth(open,blast+.17,t)
    const spread=2.64*smooth(hit-.12,open+.36,t)**.55
    const intensity=smooth(hit,hit+.21,t)*(1-smooth(last+.25,last+2.86,t))
    heat(spread,intensity*(.76+.18*pressure+.06*Math.cos(t*13)))
    inv.copy(rock.quaternion).invert()
    for(const {part,rest,d,spin,rate,speed,lag} of heavy) {
      const drift=Math.max(0,u-lag)
      const separate=radius*.142*smooth(open+lag,blast+.23,t)+speed*drift
      // Most of the initial impulse is radial. Residual lateral motion clears
      // the flight corridor before the fleet overtakes this cloud.
      delta.copy(d).multiplyScalar(separate)
      const lean=drift*(1-Math.exp(-drift*.49))
      delta.y+=Math.sign(d.y)*lean*Math.max(0,minLift-Math.abs(d.y)*speed)
      delta.x+=Math.sign(x)*lean*(i===4?79:32)
      part.position.copy(rest).add(delta.applyQuaternion(inv))
      part.quaternion.setFromAxisAngle(spin,rate*(drift+.1*pressure))
    }
    for(const {mesh,debris} of light) {
      mesh.count=0
      for(const b of debris) {
        const age=t-b.birth
        if(age<0)break
        delta.copy(b.dir).multiplyScalar(b.speed*age)
        delta.y+=Math.sign(b.dir.y)*age*23
        pos.copy(b.start).add(delta.applyQuaternion(inv))
        spin.setFromAxisAngle(b.spin,b.rate*age)
        mesh.setMatrixAt(mesh.count++,matrix.compose(pos,spin,unit))
      }
      mesh.visible=mesh.count>0
      mesh.instanceMatrix.needsUpdate=true
    }
  }
}

export function fractures(field) {
  const prototypes=chips()
  const run=field.rocks.map((r,i)=>fracture(r,i,prototypes))
  return t=>{ for(const place of run)place(t) }
}
