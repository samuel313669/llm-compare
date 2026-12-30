const {chromium}=require('playwright'),assert=require('node:assert/strict')
;(async()=>{
const browser=await chromium.launch({channel:'msedge'})
try{
const p=await browser.newPage()
const errors=[]
p.on('pageerror',e=>errors.push(e))
await p.goto(require('url').pathToFileURL(require('path').resolve('index.html')).href)
await p.waitForTimeout(150)
assert(await p.evaluate(()=>{
 angle=0; speed.value=90;rotate(1)
 speed.value=0;rotate(.5)
 if(angle!==Math.PI/2)return false
 speed.value=-90;rotate(1)
 return angle===0&&vertices.length===7&&vertices.every(v=>Math.abs(Math.hypot(v.x,v.y)-350)<1e-8)
}))
console.log('1 rotation OK')
assert(await p.evaluate(()=>{
 speed.value=120;gravity=0;balls.length=0
 const b=ball(0,0,0,-50000);balls.push(b)
 for(let i=0;i<100;i++){
 step(.01)
 if(!vertices.every((v,j)=>{
 const q=vertices[(j+1)%7],x=q.x-v.x,y=q.y-v.y
 return (x*(b.y-v.y)-y*(b.x-v.x))/Math.hypot(x,y)>=r-.001
 }))return false
 }
 return Math.abs(b.spin)>0
}))
console.log('2 fast vertex impact and friction OK')
assert(await p.evaluate(()=>{
 bounce=1
 const a=ball(0,0,100,25),b=ball(42,0,-30,25)
 pair(a,b)
 return a.vx===-30&&b.vx===100&&a.vy===25&&b.vy===25&&b.x-a.x===44
}))
console.log('3 elastic momentum and energy OK')
await p.reload()
await p.locator('canvas').click()
assert.equal(await p.inputValue('#count'),'11')
await p.click('#pause')
assert.equal(await p.inputValue('#speed'),'0')
await p.locator('#count').press('End')
assert.equal(await p.evaluate(()=>balls.length),30)
await p.click('#restart')
assert.equal(await p.inputValue('#count'),'10')
await p.setViewportSize({width:375,height:812})
assert(await p.evaluate(()=>document.documentElement.scrollWidth<=375))
console.log('4 controls, add, reset, mobile OK')
// next
assert.deepEqual(errors,[])
}finally{await browser.close()}
})()



