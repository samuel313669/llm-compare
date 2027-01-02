export const plot={half:12,high:3.4,wall:-3.4,axis:6.6,width:3.5,steps:17,foot:2.55,gate:9.55}
export const pond={x:.2,z:8.85,r:4.22,bed:-1.78,water:.13}
export const studio={left:-11.48,right:-3.25,front:-.45,back:-9.25,y:1.05,door:-7.35}
export function stair(i){return [plot.axis,(i+1)*plot.high/plot.steps,plot.foot-(i+.5)*(plot.foot-plot.wall)/plot.steps]}
export const walkway=[[-7.35,1.16],[-6.55,1.56],[-5.79,1.96],[-5.12,2.44],[-4.43,2.93],[-3.7,3.32],[-2.94,3.59],[-2.09,3.56],[-1.34,3.4],[-.58,3.29],[2.24,3.3],[3.04,3.52],[3.8,3.97],[4.44,4.48],[5.1,4.87]]
export const approach=[[-8.17,11.52],[-8.17,10.39],[-8.17,9.25],[-8.14,8.15],[-8.11,7.02],[-8,5.91],[-7.8,4.92],[-7.65,4.01],[-7.59,3.01],[-7.43,2.1]]
export const stream=[[1.62,-3.38],[1.68,-2.31],[1.55,-1.55],[1.14,-.8],[1.06,-.05],[1.3,.88],[1.2,1.54],[.78,2.6],[.8,3.3],[.77,4.17],[.46,4.96]]
export function streamX(z){
 const j=stream.findIndex(a=>a[1]>=z)
 if(j<=0)return j===0?stream[0][0]:stream.at(-1)[0]
 const [x0,z0]=stream[j-1],[x1,z1]=stream[j]
 return x0+(x1-x0)*(z-z0)/(z1-z0)
}
