import {T,PI,TAU,group,box,ball,cyl,rod,ring,flatRing,plane,mesh,mat,lit,paint,pick,rng,animate} from './art.js'
export const r=rng(2105), {sin,cos}=Math
export const timber='#633726',walnut='#954626',redwood='#af6234',iron='#383643',ink='#2d2631',brass='#e7a74e',gold='#ffdb77',cream='#ffefc5',teal='#2b646b',slate='#36405a',coral='#d8412e'
export const bowlColors=[teal,'#6d3b32','#c15930','#3c6082','#d7a875',cream]
export const leaves=['#4a832f','#7ba12c','#658918','#2b6834']
export const lamps=lit('#ffe8af',.75), spark=lit('#ffdf87',.66)
export const haloMap=paint(128,128,(ctx,w)=>{
 const g=ctx.createRadialGradient(64,64,0,64,64,64)
 for(const [x,a] of [[0,1],[.17,.65],[.37,.27],[.64,.065],[1,0]])g.addColorStop(x,'rgba(255,255,255,'+a+')')
 ctx.fillStyle=g;ctx.fillRect(0,0,w,w)
})
export function aura(p,x,y,z,c,size,opacity=.55){
 const m=new T.Sprite(new T.SpriteMaterial({map:haloMap,color:c,transparent:true,opacity,depthWrite:false,blending:T.AdditiveBlending}))
 m.position.set(x,y,z);m.scale.setScalar(size);m.renderOrder=6;p.add(m)
 return m
}
export function pot(p,x,y,z,h,color,bud=false){
 const g=group(p,x,y,z)
 g.scale.setScalar(h)
 if(bud){
   ball(g,color,0,.39,0,.39,.4,.39)
   cyl(g,color,0,.76,0,.16,.25,.44)
   flatRing(g,gold,0,1,0,.16,.025,12)
   cyl(g,ink,0,1,0,.14,.14,.012)
 }else{
   cyl(g,color,0,.45,0,.71,.5,.9)
   cyl(g,color,0,.91,0,.77,.77,.18)
   cyl(g,ink,0,.997,0,.68,.68,.012)
 }
 return g
}
export function herb(p,x,y,z,h){
 let g=pot(p,x,y,z,h,pick(r,bowlColors))
 for(let k=0;k<11;k++){
   const a=k*2.4,v=.43+r()*.56
   const leaf=ball(g,pick(r,leaves),v*cos(a),1.34+r()*.61,v*sin(a),.19,.64,.089,7)
   leaf.rotation.order='YXZ';leaf.rotation.y=PI/2-a;leaf.rotation.x=.6+v*.48
 }
}
export function crate(p,x,y,z,w,h,d){
 box(p,timber,x,y+h*.5,z,w,h,d)
 for(let i=0;i<3;i++)box(p,i%2?walnut:redwood,x,y+h*(i+.5)/3,z,w+.025,h*.295,d+.02)
 box(p,ink,x,y+h,z,w-.052,.016,d-.052)
 for(let s of [-1,1])box(p,walnut,x+s*w*.42,y+h*.5,z+d*.5,.066,h,.06)
}
export function lamp(p,x,y,z){
 cyl(p,slate,x,y+.043,z,.17,.21,.084)
 cyl(p,brass,x,y+.23,z,.032,.036,.38)
 cyl(p,'#bb401d',x,y+.44,z,.18,.29,.27,16)
 cyl(p,lamps,x,y+.309,z,.292,.292,.025,16)
 ball(p,lamps,x,y+.315,z,.098)
 aura(p,x,y+.26,z,'#ffab4d',1.37)
}
export function leaf(p,x,y,z,c,w){
 const l=group(p,x,y,z)
 l.rotation.y=r()*TAU
 for(let i=-2;i<=2;i++){
   let a=i*.65
   ball(l,c,w*.33*sin(a),0,w*.33*cos(a),w*.127,w*.03,w*.39,6).rotation.y=a
 }
 rod(l,redwood,[0,0,-w*.52],[0,0,0],.005)
 return l
}
export function book(p,x,y,z,w=.52){
 const g=group(p,x,y,z)
 g.scale.setScalar(w)
 box(g,coral,0,.019,0,1,.038,.67)
 for(let s of [-1,1]){
   const b=group(g);b.rotation.z=s*.106
   box(b,cream,s*.24,.067,0,.47,.079,.623)
   for(let i=0;i<7;i++)box(b,'#967354',s*.223,.109,(i-3)*.071,.285+r()*.082,.003,.011)
 }
 return g
}
export function clockFace(){
 return mat('#fff',{map:paint(192,192,(ctx,w)=>{
   ctx.fillStyle='#f7e4bb';ctx.fillRect(0,0,w,w)
   ctx.translate(96,96);ctx.fillStyle='#493131';ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 21px Georgia'
   for(let i=1;i<=12;i++)ctx.fillText(i,72*sin(i*PI/6),-72*cos(i*PI/6))
   ctx.rotate(.4);ctx.fillRect(-4,-47,8,55);ctx.rotate(1.45);ctx.fillRect(-3,-66,6,74)
 })})
}
export function illustration(name){
 return mat('#fff',{side:T.DoubleSide,map:paint(512,640,(c,w,h)=>{
   const fill=(co,x,y,a,b)=>{c.fillStyle=co;c.fillRect(x,y,a,b)}
   const dot=(x,y,a,b,co)=>{c.beginPath();c.ellipse(x,y,a,b,0,0,TAU);c.fillStyle=co;c.fill()}
   const stroke=(pts,col,t)=>{
     c.lineWidth=t;c.strokeStyle=col;c.beginPath()
     for(const [x,y] of pts)c.lineTo(x,y)
     c.stroke()
   }
   const star=name==='sky', moon=name==='moon'
   fill(star||moon?'#16325a':'#ffeece',0,0,w,h)
   if(star||moon){
     c.translate(256,270)
     if(star)for(let i=0;i<10;i++){
       c.beginPath();c.arc(0,0,25+i*23,0,TAU);c.lineWidth=i%3===0?2:.75;c.strokeStyle='#fff5b583';c.stroke()
       c.rotate(PI*.1);stroke([[0,-232],[0,232]],'#fff5b54d',1)
     }
     for(let i=0;i<260;i++){
       const x=r()*422-211,y=r()*422-211
       dot(x,y,1+r()*2,1+r()*2,'#f1f4fb')
       if(star&&i%9===0){
         stroke([[x,y],[x+28,y-26],[x+58,y+5]],'#e6c58590',1.6);dot(x,y,5,5,'#ffdd91')
       }
     }
     if(moon)for(let i=0;i<8;i++){
       const x=150*cos(i*PI/4),y=150*sin(i*PI/4)
       dot(x,y,43,43,cream)
       if(i!==0)dot(x+(i>=4?1:-1)*(4-Math.abs(i-4))*18,y,42,42,'#16325a')
     }
     c.font='25px Georgia';c.textAlign='center';c.fillStyle=cream;c.fillText(star?'A T L A S   •   1 9 2 5':'P H A S E S',0,296)
     c.font='17px Georgia';c.fillText(star?'THE  AUTUMN  SKY':'L U N A',0,333)
   }else if(name==='script'){
     c.fillStyle=ink;c.textAlign='center';c.font='116px KaiTi,serif'
     ;[...'星月夜'].forEach((t,j)=>c.fillText(t,244,192+j*152))
     fill('#b44434',154,534,37,37)
   }else if(name==='maple'){
     c.translate(260,270)
     for(let j=-2;j<=2;j++){
       c.save();c.rotate(j*.68);stroke([[0,29],[0,-182]],'#ba4a2d',4)
       for(let i=0;i<13;i++)stroke([[-27-i*.6,-150+i*12],[0,-164+i*12],[26+i*.6,-150+i*12]],'#c85832',7)
       c.restore()
     }
     stroke([[0,0],[-30,203]],'#883c24',7)
   }else{
     const art=name==='gate'
     if(art){
       fill('#9ad5f6',0,0,w,244);dot(156,96,36,36,'#fff1a8')
       fill('#aac966',0,244,w,197);dot(176,410,188,65,'#4daebe')
       for(let j=0;j<90;j++){
         const a=r()*150,x=(j%2?w:0)+(j%2?-a:a)
         dot(x,105+r()*149,26+r()*38,12+r()*18,pick(r,['#c23a25','#ec6c27','#f6a23a','#fcce4f']))
       }
     }
     stroke([[220,382],[236,204],[398,204],[415,382]],art?'#dc341e':timber,18)
     stroke([[192,245],[442,245]],art?coral:timber,13)
     stroke([[169,184],[231,196],[394,196],[465,184]],ink,21)
     stroke([[158,473],[246,402],[366,391],[324,610]],'#786352',3)
     for(let i=0;i<6;i++)stroke([[86+i*14,578-i*9],[324+i*6,538-i*10]],'#ac835d',3)
   }
   if(!star&&!moon)for(let i=0;i<6000;i++)fill('#8a55301a',r()*w,r()*h,r()*5,1.5)
 })})
}
export function steam(p,x,y,z,scale=1){
 const vapor=group(p,x,y,z), cloud=[]
 const mist=new T.MeshBasicMaterial({color:'#fffbe9',transparent:true,opacity:.19,depthWrite:false})
 for(let i=0;i<8;i++){
   const node=ball(vapor,mist,0,0,0,.03,.04,.03,6)
   node.userData.moving=true;cloud.push(node)
 }
 animate(vapor,(t,e)=>{
   cloud.forEach((v,i)=>{
     const f=(i/8+t*.32)%1
     v.position.set(.036*sin(f*9+t*2)+.15*e.gust(-7)*f*f,.39*f,.035*f)
     v.scale.setScalar(.05*sin(PI*f))
   })
 })
 vapor.scale.setScalar(scale)
}
