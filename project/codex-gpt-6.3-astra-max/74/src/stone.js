import { Group } from '../vendor/three.js'
import { Vox } from './voxel.js'
import { C, V, rng, mix, TAU } from './common.js'
import { surface } from './surface.js'

// Irregularly spaced *integer* planes; contiguous runs of identical
// unit voxels are represented by a single box during surface extraction.
function planes(radius, random) {
  const a=[0], stride=Math.max(1,radius/Math.min(35,17+radius*.165))
  let hi=0,lo=0
  while(hi<radius*1.75 || lo>-radius*1.75) {
    hi+=Math.max(1,Math.round(stride*(.46+random()*1.08)))
    lo-=Math.max(1,Math.round(stride*(.46+random()*1.08)))
    a.push(hi)
    a.unshift(lo)
  }
  return a
}

function strata(random) {
  const table=Float32Array.from({length:4096},()=>random()*2-1)
  return (x,y,z)=>{
    const i=Math.floor(x), j=Math.floor(y), k=Math.floor(z)
    const a=(i+17*j+251*k)&4095, b=a+251
    x-=i; y-=j; z-=k
    x*=x*(3-2*x); y*=y*(3-2*y); z*=z*(3-2*z)
    return mix(
      mix(mix(table[a],table[(a+1)&4095],x),mix(table[(a+17)&4095],table[(a+18)&4095],x),y),
      mix(mix(table[b&4095],table[(b+1)&4095],x),mix(table[(b+17)&4095],table[(b+18)&4095],x),y),
      z)
  }
}

export function stone(radius,seed,split=false) {
  const random=rng(seed), rock=new Group()
  const noise=strata(random)
  const X=planes(radius,random), Y=planes(radius,random), Z=planes(radius,random)
  const widths=[1+random()*.25,.75+random()*.28,.9+random()*.22]
  const angle=random()*TAU, slope=random()*.8-.4
  const tunnelX=.52*Math.cos(angle), tunnelY=.52*Math.sin(angle)
  const chambers=Array.from({length:7},(_,i)=>{
    const y=(i-3)*.26, r=Math.sqrt(1-y*y)*(.48+.23*random())
    return V(r*Math.cos(i*2.4+angle),y*.73,r*Math.sin(i*2.4+angle))
  })
  const pieces=Array.from({length:split?7:1},()=>({v:new Vox(),sum:V(),mass:0}))
  const coords=(a,w)=>a.slice(1).map((n,i)=>(a[i]+n)*.5/(radius*w))
  const xs=coords(X,widths[0]), ys=coords(Y,widths[1]), zs=coords(Z,widths[2])
  // Each interior point belongs to a unique cell in a warped Voronoi
  // partition. The same relief and fracture cuts are used in both versions.
  for(let k=0;k<zs.length;k++)for(let j=0;j<ys.length;j++) {
    const y=ys[j], z=zs[k], yz=y*y+z*z
    if(yz>1.78)continue
    for(let i=0;i<xs.length;i++) {
      const x=xs[i], r2=yz+x*x
      if(r2>1.78)continue
      const low=noise(1.75*x+7,1.75*y,1.75*z)
      const mid=noise(4.2*x+3,4.2*y,4.2*z)
      const high=noise(9*x,9*y+2,9*z)
      const rim=1+.28*low+.151*mid+.07*high-.07*Math.abs(y-z)
      const elevation=Math.sqrt(r2)-rim
      if(elevation>0)continue
      // A skewed through-hole and a bowl carved into one exposed face.
      const bore=(x-tunnelX-slope*z*.32)**2+(y-tunnelY+z*.05)**2
      const bowl=(x+.53)**2+(y-.33)**2+(z-.78)**2
      if(bore<.029+.017*mid+.008*high || bowl<.157+.055*mid)continue

      const u=x+.081*mid+.03*high, v=y+.102*low-.045*high, w=z-.09*mid+.048*high
      let nearest=10, second=10, side=0
      for(let n=0;n<7;n++) {
        const p=chambers[n]
        const d=(u-p.x)**2+(v-p.y)**2+(w-p.z)**2
        if(d<nearest){second=nearest;nearest=d;side=n}
        else if(d<second)second=d
      }
      const seam=second-nearest
      if(seam<.05 && elevation>-.245-.13*mid)continue
      const band=Math.sin((y+x*slope+.12*z+.086*mid+.034*high)*19)
      const tint=.46*band+.69*mid+.58*low+.26*high
      const color=seam<.102 || bore<.046 ? C.rock4 :
        tint>.67 ? C.rock3 : tint>-.08 ? C.rock2 : C.rock
      const chunk=pieces[split?side:0]
      chunk.v.box(i,j,k,1,1,1,color)
      const m=(X[i+1]-X[i])*(Y[j+1]-Y[j])*(Z[k+1]-Z[k])
      chunk.mass+=m
      chunk.sum.x+=m*(X[i+1]+X[i])*.5
      chunk.sum.y+=m*(Y[j+1]+Y[j])*.5
      chunk.sum.z+=m*(Z[k+1]+Z[k])*.5
    }
  }

  for(const {v,sum,mass} of pieces) {
    if(!mass)continue
    const part=new Group(), mesh=v.mesh(surface), g=mesh.geometry
    const p=g.attributes.position.array
    const centre=split?sum.divideScalar(mass).round():V()
    for(let i=0;i<p.length;i+=3) {
      p[i]=X[p[i]]-centre.x
      p[i+1]=Y[p[i+1]]-centre.y
      p[i+2]=Z[p[i+2]]-centre.z
    }
    g.computeBoundingBox(); g.computeBoundingSphere()
    part.position.copy(centre)
    part.userData.mass=mass
    part.add(mesh)
    rock.add(part)
  }
  return rock
}
