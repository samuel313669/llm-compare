import * as T from '../vendor/three.js'
import {palette, V} from './common.js'

export const sun=V(.38,.85,.37).normalize()
export const lighting={
  time:{value:0}, palette:{value:palette}, sun:{value:sun},
  shadowVP:{value:new T.Matrix4()}, shadowDepth:{value:null},
  indoors:{value:0}, lights:{value:Array.from({length:8},()=>new T.Vector4(0,0,0,0))},
  colors:{value:Array.from({length:8},()=>V())}
}
export function resetLighting(t,inside=0) {
  lighting.time.value=t
  lighting.indoors.value=inside
  lighting.lights.value.forEach(v=>v.w=0)
}
export function light(i,pos,r,color,k=1) {
  lighting.lights.value[i].set(pos.x,pos.y,pos.z,1/r)
  const c=new T.Color(color)
  lighting.colors.value[i].set(c.r*k,c.g*k,c.b*k)
}
export const surface=new T.ShaderMaterial({
  uniforms:lighting,
  vertexShader:`
    attribute float key;
    uniform vec4 palette[${palette.length}];
    varying vec4 paint;
    varying vec3 N,P,Q;
    void main(){
      paint=palette[int(key)];
      Q=position;
      N=mat3(modelMatrix)*normal;
      vec4 p=modelMatrix*vec4(position,1.);
      P=p.xyz;
      gl_Position=projectionMatrix*viewMatrix*p;
    }`,
  fragmentShader:`
    varying vec4 paint;
    varying vec3 N,P,Q;
    uniform vec3 sun;
    uniform float time, indoors;
    uniform vec4 lights[8];
    uniform vec3 colors[8];
    uniform mat4 shadowVP;
    uniform sampler2D shadowDepth;
    float shadow(vec3 n) {
      if(indoors>.5)return 1.;
      vec3 q=(shadowVP*vec4(P+n*.94,1.)).xyz*.5+.5;
      if(max(abs(q.x-.5),abs(q.y-.5))>.499 || q.z>1.)return 1.;
      float s=0.;
      for(int i=-1;i<=1;i++)for(int j=-1;j<=1;j++){
        float depth=textureLod(shadowDepth,q.xy+vec2(i,j)/4096.,0.).r;
        s+=step(q.z-.00019,depth);
      }
      return s/9.;
    }
    float voxelTone(vec3 q){
      vec3 p=fract(q*.1031);
      p+=dot(p,p.zyx+31.32);
      return fract((p.x+p.y)*p.z);
    }
    void main(){
      vec3 n=normalize(N), v=normalize(cameraPosition-P);
      float ndl=max(0.,dot(n,sun));
      float shade=shadow(n);
      vec3 amb=mix(vec3(.019,.029,.074),vec3(.197,.31,.49),n.y*.46+.54);
      vec3 rim=normalize(vec3(-.72,.12,-.61));
      vec3 diff=amb*(.66+.34*shade)+vec3(1.68,1.44,1.26)*ndl*shade+vec3(.16,.33,.71)*max(0.,dot(n,rim));
      diff=mix(diff,amb*.38+vec3(.11,.14,.21)*ndl,indoors);
      float metal=1.-smoothstep(.07,.52,max(paint.r,paint.g));
      float h=pow(max(0.,dot(n,normalize(sun+v))),mix(15.,66.,metal))*shade;
      float fres=pow(1.-max(0.,dot(v,n)),4.);
      vec3 spec=(h*vec3(.39,.34,.29)+vec3(.11,.22,.34)*fres)*mix(1.,.25,indoors);
      spec*=mix(1.,.43,metal);
      for(int i=0;i<8;i++){
        vec4 L=lights[i];
        if(L.w==0.)continue;
        vec3 l=(L.xyz-P)*L.w;
        float d=length(l);
        if(d>1.)continue;
        l/=max(.001,d);
        vec3 irradiance=colors[i]*pow(1.-d,2.);
        diff+=irradiance*(.15+.85*max(0.,dot(n,l)));
        spec+=irradiance*(.017+.32*pow(max(0.,dot(n,normalize(l+v))),22.));
      }
      vec3 cell=Q-vec3(.0002);
      float detail=1.-smoothstep(.14,1.15,length(fwidth(Q)));
      float mottling=(voxelTone(floor(cell))-.5)*detail*.064;
      vec3 col=paint.rgb*diff*(1.+mottling)+spec;
      if(paint.w>0.)col=paint.rgb*(paint.w+.2*diff)+spec*.5;
      float dist=length(cameraPosition-P);
      float fog=1.-exp(-max(0.,dist-300.)*.00022);
      if(indoors>.5)fog=1.-exp(-max(0.,dist-60.)*.0019);
      gl_FragColor=vec4(mix(col,vec3(.018,.045,.098),fog),1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`
})
