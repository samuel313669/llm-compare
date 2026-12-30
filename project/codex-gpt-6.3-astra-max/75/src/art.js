import * as T from '../vendor/three.js'
export {T}
export const PI=Math.PI, TAU=2*PI
export const clamp=(x,a=0,b=1)=>Math.max(a,Math.min(b,x))
export const mix=(a,b,t)=>a+(b-a)*t
export function smooth(a,b,x){let u=clamp((x-a)/(b-a));return u*u*(3-2*u)}
export const rng=seed=>()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296)
export const pick=(r,array)=>array[Math.floor(r()*array.length)]
export const vec=a=>a.isVector3?a:new T.Vector3(...a)
export function group(parent,x=0,y=0,z=0,name=''){
  let g=new T.Group()
  g.position.set(x,y,z)
  g.name=name
  parent.add(g)
  return g
}
const motions=[]
export function animate(obj,fn){
  obj.userData.moving=true
  motions.push(fn)
  return obj
}
export function tick(t,env){for(const fn of motions)fn(t,env)}
const colors=new Map(), geometries=new Map()
function geo(key,build){
  if(!geometries.has(key))geometries.set(key,build())
  return geometries.get(key)
}
export function mat(color,options={}){
  return new T.MeshLambertMaterial({color,...options})
}
export function lit(color,amt=.5,options={}){
  return mat(color,{emissive:color,emissiveIntensity:amt,...options})
}
export function paint(w,h,fn){
  const canvas=document.createElement('canvas')
  canvas.width=w; canvas.height=h
  fn(canvas.getContext('2d'),w,h)
  const tex=new T.CanvasTexture(canvas)
  tex.colorSpace=T.SRGBColorSpace
  tex.anisotropy=4
  return tex
}
export function mesh(p,geometry,color,x=0,y=0,z=0){
  if(!color?.isMaterial){
    if(!colors.has(color))colors.set(color,mat(color))
    color=colors.get(color)
  }
  const m=new T.Mesh(geometry,color)
  m.position.set(x,y,z)
  m.castShadow=!color.transparent&&!color.isMeshBasicMaterial
  m.receiveShadow=!color.isMeshBasicMaterial
  p.add(m)
  return m
}
function scaled(m,x,y,z){m.scale.set(x,y,z);return m}
export function box(p,c,x,y,z,w,h,d){
  return scaled(mesh(p,geo('b',()=>new T.BoxGeometry()),c,x,y,z),w,h,d)
}
export function ball(p,c,x,y,z,w,h=w,d=w,n=12){
  return scaled(mesh(p,geo('s'+n,()=>new T.SphereGeometry(1,n,Math.max(5,n>>1))),c,x,y,z),w,h,d)
}
export function rock(p,c,x,y,z,w,h=w,d=w,detail=0){
  return scaled(mesh(p,geo('r'+detail,()=>new T.DodecahedronGeometry(1,detail)),c,x,y,z),w,h,d)
}
export function cyl(p,c,x,y,z,rt,rb,h,n=12){
  const ratio=+(rt/(rb||1)).toFixed(4)
  const g=geo('y'+ratio+':'+n,()=>new T.CylinderGeometry(ratio,1,1,n))
  return scaled(mesh(p,g,c,x,y,z),rb,h,rb)
}
const up=new T.Vector3(0,1,0)
export function rod(p,c,a,b,r,rt=r,n=8){
  const v=vec(a), u=vec(b).clone().sub(v), m=cyl(p,c,0,0,0,rt,r,u.length(),n)
  m.position.copy(v).addScaledVector(u,.5)
  m.quaternion.setFromUnitVectors(up,u.normalize())
  return m
}
export function tube(p,c,points,r=.03,steps=12,n=6,loop=false){
  const path=new T.CatmullRomCurve3(points.map(vec),loop)
  return mesh(p,new T.TubeGeometry(path,steps,r,n,loop),c)
}
export function ring(p,c,x,y,z,r,wire,n=32,arc=TAU){
  const k=+(wire/r).toFixed(4)
  return scaled(mesh(p,geo('t'+k+':'+n+arc,()=>new T.TorusGeometry(1,k,6,n,arc)),c,x,y,z),r,r,r)
}
export function flatRing(...args){const m=ring(...args);m.rotation.x=PI/2;return m}
export function plane(p,c,x,y,z,w,h){
  return scaled(mesh(p,geo('p',()=>new T.PlaneGeometry()),c,x,y,z),w,h,1)
}
export function floor(p,c,x,y,z,w,h){
  let m=plane(p,c,x,y,z,w,h)
  m.rotation.x=-PI/2
  return m
}
const shadowMap=()=>paint(128,128,ctx=>{
  let g=ctx.createRadialGradient(64,64,0,64,64,64)
  g.addColorStop(0,'rgba(47,26,50,.74)');g.addColorStop(.52,'rgba(55,30,50,.44)');g.addColorStop(1,'rgba(65,41,65,0)')
  ctx.fillStyle=g;ctx.fillRect(0,0,128,128)
})
let shadowMat
export function shade(p,x,y,z,rx,rz){
  shadowMat??=new T.MeshBasicMaterial({map:shadowMap(),transparent:true,depthWrite:false})
  const m=floor(p,shadowMat,x,y+.012,z,rx*2,rz*2)
  m.renderOrder=1
  return m
}
// Consolidate static shapes in the local frame of their closest animated parent.
// Geometry shared many times uses hardware instancing. Unique tubes share buffers.
export function bake(root){
  const stats={primitives:0,batches:0}
  const white=mat(0xffffff), tinted=mat(0xffffff,{vertexColors:true})
  const simple=new Set(colors.values())
  function compact(frame){
    const buckets=new Map(), moving=[]
    const identity=new T.Matrix4()
    function collect(p,base){
      for(const child of p.children.slice()){
        if(child.userData.moving){
          moving.push(child)
          continue
        }
        child.updateMatrix()
        const m=base.clone().multiply(child.matrix)
        if(child.isGroup||child.isObject3D&&!child.isMesh){
          if(child.isGroup){collect(child,m);if(!child.children.length&&!child.name)p.remove(child)}
          continue
        }
        if(!child.isMesh||child.isInstancedMesh||child.children.length||child.geometry.attributes.color||!child.geometry.attributes.uv||!child.geometry.attributes.normal||Array.isArray(child.material))continue
        const material=simple.has(child.material)?white:child.material
        const key=material.id+':'+child.castShadow+':'+child.receiveShadow+':'+child.renderOrder
        if(!buckets.has(key))buckets.set(key,{material,items:[]})
        buckets.get(key).items.push({child,m,geometry:child.geometry})
        stats.primitives++
      }
    }
    collect(frame,identity)
    for(const child of moving)compact(child)
    for(const {material,items} of buckets.values()){
      if(items.length<2)continue
      const geos=new Map(), other=[]
      function put(obj){
        obj.castShadow=items[0].child.castShadow
        obj.receiveShadow=items[0].child.receiveShadow
        obj.renderOrder=items[0].child.renderOrder
        frame.add(obj);stats.batches++
      }
      for(const it of items){
        let list=geos.get(it.geometry)
        if(!list)geos.set(it.geometry,list=[])
        list.push(it)
      }
      for(const [geometry,list] of geos){
        if(list.length<6){other.push(...list);continue}
        const m=new T.InstancedMesh(geometry,material,list.length)
        list.forEach(({child,m:matrix},i)=>{
          m.setMatrixAt(i,matrix)
          if(material===white)m.setColorAt(i,child.material.color)
          child.removeFromParent()
        })
        put(m)
      }
      if(other.length<2)continue
      const geo=new T.BufferGeometry()
      let size=0,count=0
      for(const {geometry:g} of other){
        size+=g.attributes.position.count
        count+=g.index?g.index.count:g.attributes.position.count
      }
      const pos=new Float32Array(size*3),norm=new Float32Array(size*3),uv=new Float32Array(size*2)
      const rgb=material===white?new Float32Array(size*3):null
      const idx=new (size>65535?Uint32Array:Uint16Array)(count)
      const v=new T.Vector3(),normal=new T.Matrix3()
      let off=0,start=0
      for(const {child,m,geometry:g} of other){
        const a=g.attributes
        normal.getNormalMatrix(m)
        for(let i=0;i<a.position.count;i++){
          v.fromBufferAttribute(a.position,i).applyMatrix4(m).toArray(pos,(off+i)*3)
          v.fromBufferAttribute(a.normal,i).applyNormalMatrix(normal).toArray(norm,(off+i)*3)
          if(rgb)child.material.color.toArray(rgb,(off+i)*3)
        }
        uv.set(a.uv.array,2*off)
        const n=g.index?g.index.count:a.position.count
        for(let i=0;i<n;i++)idx[start++]=off+(g.index?g.index.array[i]:i)
        off+=a.position.count
        child.removeFromParent()
      }
      geo.setAttribute('position',new T.BufferAttribute(pos,3))
      geo.setAttribute('normal',new T.BufferAttribute(norm,3))
      geo.setAttribute('uv',new T.BufferAttribute(uv,2))
      if(rgb)geo.setAttribute('color',new T.BufferAttribute(rgb,3))
      geo.setIndex(new T.BufferAttribute(idx,1))
      put(new T.Mesh(geo,rgb?tinted:material))
    }
  }
  compact(root)
  return stats
}
