import * as T from '../vendor/three.js'

export const TAU = 2 * Math.PI
export const DURATION = 78
export const V = (x=0,y=0,z=0) => new T.Vector3(x,y,z)
export const mix = (a,b,t) => a+(b-a)*t
export const clamp = a => Math.max(0,Math.min(1,a))
export function smooth(a,b,x) {
  const v = clamp((x-a)/(b-a))
  return v*v*(3-2*v)
}
export const envelope = (a,b,c,d,t) => smooth(a,b,t)*(1-smooth(c,d,t))
export const mod = (a,b) => a - b*Math.floor(a/b)
export function rng(seed) {
  return () => {
    seed = (Math.imul(1664525,seed)+1013904223)>>>0
    return seed/4294967296
  }
}

export const dims = { flagship:1104, guard:186, lancer:212, skiff:30, rocket:14 }
// Ceramic cladding, recessed metal, bronze trim, illuminated inlays.
const swatches = {
  void: [0,0], black:[0x0b1524,0], dark:[0x192637,0], steel:[0x384a5f,0],
  iron:[0x566b80,0], edge:[0x92a8ba,0], slate:[0x253951,0],
  hull:[0xd1dce2,0], white:[0xf2f1e9,0], grey:[0x97acbd,0], shadow:[0x698094,0],
  orange:[0xff4a0a,0], red:[0xad2509,0], gold:[0xffaa39,0], brass:[0xbb6941,0],
  cyan:[0x31eeff,2.8], ice:[0xbbfaff,4.5], blue:[0x1285ff,1.8], teal:[0x187d99,0.5],
  warm:[0xff982f,2.6], lamp:[0xffedd1,3.2], ruby:[0xff2d0a,2.8], glass:[0x124464,0.25],
  rock:[0x554b50,0], rock2:[0x786664,0], rock3:[0x968990,0], rock4:[0x37303b,0],
  lava:[0xff440d,4.5], mint:[0x37ffd6,1.8], violet:[0x9972ff,2.6]
}
export const C = Object.fromEntries(Object.keys(swatches).map((name,i)=>[name,i]))
export const palette = Object.values(swatches).map(([hex,k]) => new T.Vector4(...new T.Color(hex).toArray(),k))
