import * as T from '../vendor/three.js'
import { mix } from './common.js'

// A solid is a sequence of writes on the unit lattice. A zero cuts a void.
// Only two rasterised XY layers are needed, even for a kilometre-long hull.
export class Vox {
  constructor() {
    this.ops=[]
    this.min=[Infinity,Infinity,Infinity]
    this.max=[-Infinity,-Infinity,-Infinity]
  }
  box(x,y,z,w,h,d,c) {
    x=Math.round(x); y=Math.round(y); z=Math.round(z)
    w=Math.round(w); h=Math.round(h); d=Math.round(d)
    if (w<1 || h<1 || d<1) return this
    if (!Number.isInteger(c) || c<0 || c>255) throw Error('Invalid voxel material '+c)
    const {min,max}=this
    min[0]=Math.min(min[0],x); min[1]=Math.min(min[1],y); min[2]=Math.min(min[2],z)
    max[0]=Math.max(max[0],x+w); max[1]=Math.max(max[1],y+h); max[2]=Math.max(max[2],z+d)
    this.ops.push([x,y,z,w,h,d,c])
    return this
  }
  block(x,y,z,w,h,d,c) {
    w=Math.round(w); h=Math.round(h); d=Math.round(d)
    return this.box(x-w/2,y-h/2,z-d/2,w,h,d,c)
  }
  bevel(x,y,z,w,h,d,cut,c) {
    w=Math.round(w); h=Math.round(h)
    const r=Math.max(0,Math.min(Math.round(cut),(w-1)>>1,(h-1)>>1))
    this.block(x,y,z,w,h-2*r,d,c)
    for(let i=1;i<=r;i++) for(const s of [-1,1])
      this.block(x,y+s*((h-1)/2-r+i),z,w-2*i,1,d,c)
    return this
  }
  // Stations are [z, x centre, y centre, width, height, chamfer].
  loft(c,stations,step=2) {
    for(let j=1;j<stations.length;j++) {
      const a=stations[j-1], b=stations[j]
      for(let z=a[0];z<b[0];z+=step) {
        const d=Math.min(step,b[0]-z), t=(z-a[0]+d/2)/(b[0]-a[0])
        const v=i=>mix(a[i],b[i],t)
        this.bevel(v(1),v(2),z+d/2,v(3),v(4),d,v(5),c)
      }
    }
    return this
  }
  ringZ(x,y,z,w,h,d,r,cut,c) {
    this.bevel(x,y,z,w,h,d,cut,c)
    this.bevel(x,y,z,w-2*r,h-2*r,d,Math.max(0,cut-r/2),0)
    return this
  }
  mesh(material) { return new T.Mesh(this.geometry(),material) }
  geometry() {
    const [ox,oy,oz]=this.min, [mx,my,mz]=this.max
    const W=mx-ox+2, H=my-oy+2, D=mz-oz
    const starts=Array.from({length:D},()=>[])
    this.ops.forEach((op,i)=>starts[op[2]-oz].push(i))
    let active=[], prev=new Uint8Array(W*H), cur=prev.slice()
    const base=[ox-1,oy-1,oz]
    const pos=[], norm=[], mat=[], idx=[]
    // One entry per open run. Extend identical strips into a single quad.
    const open=Array.from({length:3},(_,i)=>new Int32Array((i===2? W:W*H)*4))
    function span(axis,x,y,z,len,color) {
      const list=open[axis], k=(axis===2?x:y*W+x)*4, v=axis===2?y:z
      if(list[k]===v && list[k+1]===len && list[k+2]===color) {
        const p=list[k+3]+(axis===2?1:2)
        pos[p+6]++; pos[p+9]++; list[k]++
        return
      }
      list[k]=v+1; list[k+1]=len; list[k+2]=color; list[k+3]=pos.length
      const n=mat.length, id=Math.abs(color), sign=Math.sign(color)
      const a=axis===0?len:0, b=axis===0?0:len, e=axis===2?1:0, f=1-e
      x+=base[0]; y+=base[1]; z+=base[2]
      pos.push(x,y,z, x+b,y+a,z, x+b,y+a+e,z+f, x,y+e,z+f)
      for(let i=0;i<4;i++) norm.push(axis===0?sign:0,axis===1?sign:0,axis===2?sign:0)
      mat.push(id,id,id,id)
      if((color>0)!==(axis===1)) idx.push(n,n+1,n+2,n,n+2,n+3)
      else idx.push(n,n+2,n+1,n,n+3,n+2)
    }
    // Signed material encodes the outward normal. Interior faces are discarded.
    const face=(a,b)=> a ? (b?0:a) : -b
    const lastX=new Int16Array(W), fromY=new Int32Array(W)
    for(let z=0;z<=D;z++) {
      cur.fill(0)
      // XY rectangles cannot merge into the next depth slice.
      open[2].fill(0)
      active=active.filter(i=>{ const op=this.ops[i]; return op[2]+op[5]>z+oz })
      if(z<D && starts[z].length) {
        active=active.concat(starts[z])
        active.sort((a,b)=>a-b)
      }
      for(const i of active) {
        const [x,y,,w,h,,c]=this.ops[i]
        let k=(y-oy+1)*W+x-ox+1
        for(let j=0;j<h;j++,k+=W) cur.fill(c,k,k+w)
      }
      for(let y=1;y<H;y++) {
        let sy=0,sz=0,fy=0,fz=0
        for(let x=1,p=y*W+1;x<W;x++,p++) {
          const c=cur[p], X=face(cur[p-1],c), Y=face(cur[p-W],c), Z=face(prev[p],c)
          if(lastX[x]!==X) {
            if(lastX[x]) span(0,x,fromY[x],z,y-fromY[x],lastX[x])
            lastX[x]=X; fromY[x]=y
          }
          if(Y!==fy) {
            if(fy) span(1,sy,y,z,x-sy,fy)
            fy=Y; sy=x
          }
          if(Z!==fz) {
            if(fz) span(2,sz,y,z,x-sz,fz)
            fz=Z; sz=x
          }
        }
      }
      const tmp=prev; prev=cur; cur=tmp
    }
    const g=new T.BufferGeometry()
    g.setAttribute('position',new T.Float32BufferAttribute(pos,3))
    g.setAttribute('normal',new T.Int8BufferAttribute(norm,3))
    g.setAttribute('key',new T.Uint8BufferAttribute(mat,1))
    g.setIndex(idx)
    g.computeBoundingBox(); g.computeBoundingSphere()
    return g
  }
}
