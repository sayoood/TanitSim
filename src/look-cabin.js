// Hall 4: materials and displays of the cabin (model: gym/model/cabin_fine.py). Leather with a photographed grain, perforated leather on the wheel, brushed aluminium, keys with pictures, two displays.
import * as T from 'three'
import {chunk,head,state} from './rig-stations.js'
import {INFO,LOOK,CARS,MEM,situations,rules,places} from './look-core.js'
import {LOOKPX} from './look-street.js'
const std=q=>new T.MeshStandardMaterial(q)
export async function loadGrain(base='public/'){const t=await new T.TextureLoader().loadAsync(base+'a6-grain.png');t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.anisotropy=8;return t}
// Surface detail from the place in the car, without texture coordinates: the picture is laid on along the axis that fits best. h: height in metres
const bump=(f,h,pre='')=>s=>f.uniforms(s)||(s.fragmentShader='uniform sampler2D grainMap;\nvec2 onFace(vec3 v,vec3 n){return n.x>n.y&&n.x>n.z?v.yz:n.y>n.z?v.xz:v.xy;}\n'+pre+s.fragmentShader.replace('#include <normal_fragment_maps>',`#include <normal_fragment_maps>
{vec3 fx=dFdx(vL),fy=dFdy(vL),fn=abs(cross(fx,fy));vec2 q=onFace(vL,fn),gx=onFace(fx,fn),gy=onFace(fy,fn);float width_=max(length(gx),length(gy));float fade_=1.-smoothstep(.0004,.0022,width_);
 if(fade_>.01){${h}
 vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float det=dot(sx,r1);normal=normalize(abs(det)*normal-sign(det)*fade_*((hx-h0)*r1+(hy-h0)*r2));}}`))
const grainOf=(size,deep)=>`vec2 k=q/${size.toFixed(4)};vec2 kx=gx/${size.toFixed(4)},ky=gy/${size.toFixed(4)};float h0=textureGrad(grainMap,k,kx,ky).g*${deep},hx=textureGrad(grainMap,k+kx,kx,ky).g*${deep},hy=textureGrad(grainMap,k+ky,kx,ky).g*${deep};diffuseColor.rgb*=.80+.55*textureGrad(grainMap,k,kx,ky).g;`
// fine holes in the leather of the rim: rows around the ring, half a step apart
const HOLES=`float hole(vec3 v){float a=atan(v.z,v.y),rr=length(v.yz)-.135,b=atan(v.x,rr);float side=smoothstep(.02,.05,abs(abs(a)-1.5708)-.48)*step(-.42,cos(a)*0.+sin(a));if(side<.01)return 0.;vec2 c=vec2(a*.135/.0040,b*.015/.0034);c.y+=.5*mod(floor(c.x),2.);vec2 d=(fract(c)-.5)*vec2(.0040,.0034);return side*(1.-smoothstep(.00060,.00095,length(d)));}\n`
export function cabinMaterial(st,name,low){
 const U=st.ringU,uni={uniforms:s=>{Object.assign(s.uniforms,U);return 0}},glow=c=>s=>{Object.assign(s.uniforms,U);s.fragmentShader='uniform float dim,eyeOnly;\n'+s.fragmentShader.replace('#include <opaque_fragment>',`outgoingLight=${c};\n#include <opaque_fragment>`)}
 switch(name){
  case'skin':return [std({color:'#3a3c40',roughness:.60}),low?null:bump(uni,grainOf(.085,'.00050'))]
  case'leather':return [std({color:'#8a4a26',roughness:.52}),low?null:bump(uni,grainOf(.085,'.00050'))]
  case'rimskin':return [std({color:'#4c4e52',roughness:.70}),low?null:s=>{bump(uni,grainOf(.070,'.00036'),HOLES)(s);s.fragmentShader=s.fragmentShader.replace('#include <opaque_fragment>','{float w=length(fwidth(vL));outgoingLight*=1.-.93*hole(vL)*(1.-smoothstep(.0006,.0018,w));}\n#include <opaque_fragment>')}]
  case'marker':return [std({color:'#12705d',roughness:.5}),low?null:bump(uni,grainOf(.070,'.00036'))]
  case'piano':return [std({color:'#050608',roughness:.07}),null]
  case'alu':return [std({color:'#a9adb1',roughness:.36,metalness:1}),null]
  case'letter':return [std({color:'#c9cdd0',roughness:.3,metalness:.6}),glow('outgoingLight+vec3(.16)*dim')]
  case'logo':return [std({color:'#8af4d8',roughness:.20,metalness:1}),glow('outgoingLight+vec3(.02,.16,.12)*mix(.6,1.,1.-dim)')]
  case'lining':return [std({color:'#a5a29b',roughness:.96}),low?null:bump(uni,'float f1=3141.;float h0=(sin(q.x*f1)*sin(q.y*f1))*.00005,hx=(sin((q.x+gx.x)*f1)*sin((q.y+gx.y)*f1))*.00005,hy=(sin((q.x+gy.x)*f1)*sin((q.y+gy.y)*f1))*.00005;')]
  // light lines inside the car: soft, darker at night, so that they do not dazzle
  case'amb':return [std({color:'#06110f',roughness:.4}),glow('outgoingLight+vec3(.07,.80,.60)*mix(.55,1.1,dim)')]
  case'glow':return st.solo?[std({color:'#06110f',roughness:.4}),glow('outgoingLight+vec3(.07,.80,.60)*mix(.45,.9,dim)')]:null
  case'lamp':return [std({color:'#d8d5cc',roughness:.4}),null]
  case'icon':{const m=std({color:'#000',roughness:.5,transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2});return [m,s=>{Object.assign(s.uniforms,U);s.vertexShader='varying vec2 vIc;\n'+s.vertexShader.replace('#include <begin_vertex>','vIc=vec2(uv.x,1.-uv.y);\n#include <begin_vertex>').replace('vec3 transformed=placeP(position);share();','vec3 transformed=placeP(position);share();vIc=vec2(uv.x,1.-uv.y);');s.fragmentShader='uniform sampler2D iconMap;uniform float dim;varying vec2 vIc;\n'+s.fragmentShader.replace('#include <opaque_fragment>','outgoingLight=vec3(.86,.90,.92)*mix(.55,.85,dim);diffuseColor.a=texture2D(iconMap,vIc).r;if(diffuseColor.a<.02)discard;\n#include <opaque_fragment>')}]}
 }
 return null
}
// pictures of the keys, 8 x 2 fields: wheel left (voice, star, back, menu), wheel right (telephone, volume, faster, distance), console (seat, wind, window, fan), park, hold, start, home
export function icons(){
 const c=document.createElement('canvas');c.width=1024;c.height=256;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,1024,256);g.strokeStyle=g.fillStyle='#fff';g.lineWidth=8;g.lineCap=g.lineJoin='round';const L=(...p)=>{g.beginPath();p.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.stroke()},A=(x,y,r,a=0,b=7)=>{g.beginPath();g.arc(x,y,r,a,b);g.stroke()},word=(s,px=54)=>{g.font=`600 ${px}px "Segoe UI",Arial`;g.textAlign='center';g.textBaseline='middle';g.fillText(s,64,68)}
 const f=[()=>{g.beginPath();g.roundRect(50,26,28,50,14);g.stroke();A(64,62,28,.1,3.04);L([64,92],[64,106])},()=>{g.beginPath();for(let i=0;i<10;i++){const a=-Math.PI/2+i*Math.PI/5,r=i%2?17:40;g[i?'lineTo':'moveTo'](64+r*Math.cos(a),68+r*Math.sin(a))}g.closePath();g.stroke()},()=>{L([76,34],[42,64],[76,94])},()=>{for(const y of [40,64,88])L([34,y],[94,y])},
  ()=>{g.lineWidth=15;g.beginPath();g.moveTo(38,36);g.quadraticCurveTo(38,92,92,94);g.stroke();g.lineWidth=8;L([30,44],[48,32]);L([84,100],[98,84])},()=>{g.beginPath();g.moveTo(26,52);g.lineTo(42,52);g.lineTo(62,32);g.lineTo(62,96);g.lineTo(42,76);g.lineTo(26,76);g.closePath();g.fill();A(66,64,20,-.8,.8);A(66,64,36,-.8,.8)},()=>{A(64,72,36,Math.PI*.8,Math.PI*2.2);L([64,72],[84,50])},()=>{g.strokeRect(28,66,36,22);L([78,96],[98,96]);L([82,80],[96,80]);L([86,64],[94,64])},
  ()=>{L([42,30],[50,78],[88,82],[90,100]);A(40,24,5)},()=>{for(const y of [42,64,86]){g.beginPath();g.moveTo(28,y);g.bezierCurveTo(48,y-18,72,y+18,100,y);g.stroke()}},()=>{g.beginPath();g.moveTo(26,90);g.quadraticCurveTo(64,20,102,90);g.closePath();g.stroke();for(const x of [48,64,80])L([x,56],[x-6,80])},()=>{A(64,64,8);for(let i=0;i<4;i++){const a=i*Math.PI/2;g.beginPath();g.ellipse(64+24*Math.cos(a),64+24*Math.sin(a),17,9,a+.5,0,7);g.stroke()}},
  ()=>{A(64,64,38);word('P')},()=>{A(64,64,38);word('A')},()=>{A(64,66,32,-1.0,4.14);L([64,26],[64,62])},()=>{L([28,66],[64,32],[100,66]);L([40,60],[40,98],[88,98],[88,60])}]
 f.forEach((d,i)=>{g.save();g.translate(i%8*128,Math.floor(i/8)*128);g.lineWidth=8;d();g.restore()});const t=new T.CanvasTexture(c);t.colorSpace=T.NoColorSpace;t.anisotropy=8;return t
}
// ---------------------------------------------------------------- displays
const lower=s=>s.replace('Straight over the crossing','Over the crossing').replace('Merge before the lane ends','Merge').replace('Make way for the ambulance','Follow the car ahead').replace('Pass a van in the way','Pass the van').replace('No sign: right before left','Right before left').replace('No sign','Free road')
export function displays(st){
 const extra=['km/h','Go','What I know now','Looks at'],rows=[...situations,...rules,...places,...extra].map(lower),N=rows.length,c=document.createElement('canvas');c.width=1024;c.height=64*N;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,c.width,c.height);g.fillStyle='#fff';g.font='600 46px "Segoe UI Variable Display","Segoe UI",Arial';g.textBaseline='middle';rows.forEach((t,i)=>g.fillText(t,8,i*64+33));const t=st.words=new T.CanvasTexture(c);t.anisotropy=8
 const d=document.createElement('canvas');d.width=640;d.height=96;const h=d.getContext('2d');h.fillStyle='#000';h.fillRect(0,0,640,96);h.fillStyle='#fff';h.textAlign='center';h.textBaseline='middle';h.font='600 84px "Segoe UI Variable Display","Segoe UI",Arial';for(let i=0;i<10;i++)h.fillText(String(i),i*64+32,52);const dt=st.nums=new T.CanvasTexture(d);dt.anisotropy=8
 const R=situations.length,Z=R+rules.length,X=Z+places.length,at=k=>LOOKPX+(k>>2),ch=k=>'xyzw'[k&3],uniforms={...st.U,words:{value:t},nums:{value:dt},iconMap:st.ringU.iconMap,dim:st.ringU.dim,eyeOnly:st.ringU.eyeOnly,clock:st.ringU.rainT}
 const vertexShader=chunk('static',st.G)+`varying vec2 vU;flat varying vec4 vA,vB,vC,vD;flat varying float vSign,vRow;vec4 tb(int c){return texelFetch(poseB,ivec2(c,gRow()),0);}
 void main(){share();vU=vec2(uv.x,1.-uv.y);vRow=float(gRow());float sg=tb(${at(23)}).${ch(23)};vSign=abs(sg)<.01?-1.:sg>.9?3.:sg>.5?1.:sg>.2?5.:sg>0.?6.:2.;vA=px(INFO);vB=tb(${at(4)});vC=vec4(tb(${at(3)}).${ch(3)},tb(${at(8)}).${ch(8)},tb(${at(9)}).${ch(9)},tb(${at(16)}).${ch(16)});vD=vec4(tb(${at(35)}).${ch(35)},tb(${at(39)}).${ch(39)},tb(${at(10)}).${ch(10)}-tb(${at(0)}).${ch(0)},tb(${at(1)}).${ch(1)});gl_Position=projectionMatrix*modelViewMatrix*vec4(placeP(position),1.);}`
 const lib=head+state+`uniform sampler2D words,nums,iconMap,poseB;uniform float dim,eyeOnly,clock;varying vec2 vU;flat varying vec4 vA,vB,vC,vD;flat varying float vSign,vRow;
 const vec3 MINT=vec3(.10,.86,.62),SOFT=vec3(.30,.36,.38),INK=vec3(.90,.94,.95);
 int zone(float a){a*=57.29578;return a>70.?0:a>28.?1:a>-16.?2:a>-46.?3:a>-81.?4:5;}
 float bx(vec2 p,vec2 c,vec2 h,float r){vec2 d=abs(p-c)-h+r;float e=length(max(d,0.))+min(max(d.x,d.y),0.)-r,w=fwidth(e)*.7+1e-5;return 1.-smoothstep(-w,w,e);}
 float word(vec2 p,vec2 at,float h,float row){vec2 w=vec2((p.x-at.x)/(h*8.8),(p.y-at.y)/h);vec2 gx=dFdx(vec2(w.x*.55,w.y/${N}.)),gy=dFdy(vec2(w.x*.55,w.y/${N}.));return w.x>0.&&w.x<1.&&w.y>0.&&w.y<1.?textureGrad(words,vec2(w.x*.55,1.-(row+1.-w.y)/${N}.),gx,gy).r:0.;}
 float num(vec2 p,float v){float x=p.x*3.,i=floor(x);if(i<0.||i>2.||p.y<0.||p.y>1.)return 0.;float e=pow(10.,2.-i),k=mod(floor((v+.01)/e),10.);if(v<e&&i<2.)return 0.;vec2 s=vec2((k+.14+.72*fract(x))/10.,p.y);return textureLod(nums,s,clamp(log2(max(length(dFdx(p)),length(dFdy(p)))*110.),0.,4.)).r;}
 float ic(vec2 p,vec2 c,float s,float k){vec2 q=(p-c)/s+.5;return q.x>0.&&q.x<1.&&q.y>0.&&q.y<1.?texture2D(iconMap,vec2((mod(k,8.)+q.x)/8.,1.-(floor(k/8.)+1.-q.y)/2.)).r:0.;}
 float arc(vec2 p,vec2 c,float r,float w,float a0,float a1){vec2 d=p-c;float l=length(d),a=atan(d.x,-d.y);a=a<0.?a+6.2831853:a;float e=abs(l-r)-w,f=fwidth(l);return (1.-smoothstep(-f,f,e))*step(a0,a)*step(a,a1);}
`
 const mk=(name,body)=>{const src=st.models['rig-'+name+'-screen'][0].geometry,g2=new T.BufferGeometry();g2.index=src.index;for(const k of ['position','normal','uv'])g2.setAttribute(k,src.attributes[k]);st.instanced(g2,null,new T.ShaderMaterial({uniforms,vertexShader,fragmentShader:lib+'void main(){'+body+'gl_FragColor=vec4(c*1.75*dim,1.);}'}))}
 // instruments: speed in the middle, left what the right foot does, right the speed that is allowed; two arrows
 mk('cluster',`vec2 p=vec2(vU.x*3.19,vU.y);vec3 c=mix(vec3(.004,.008,.011),vec3(.010,.022,.027),p.y);c+=vec3(.008,.030,.030)*exp(-3.*abs(length(p-vec2(1.595,.42))-.62));
  c=mix(c,INK,num(vec2((p.x-1.165)/.86,(p.y-.36)/.50),vC.x*3.6));c=mix(c,SOFT,word(p,vec2(1.47,.10),.165,${X}.));
  vec2 L=vec2(.60,.50),Q=vec2(2.59,.50);float a0=.79,a1=5.49;c=mix(c,vec3(.05,.065,.07),arc(p,L,.36,.030,a0,a1));c=mix(c,MINT,arc(p,L,.36,.030,a0,a0+(a1-a0)*clamp(vA.y,0.,1.)*step(.02,vA.y)));c=mix(c,vec3(.80,.10,.02),arc(p,L,.28,.022,a0,a0+(a1-a0)*clamp(vA.z,0.,1.)*step(.02,vA.z)));c=mix(c,SOFT,ic(p,L,.26,6.));
  c=mix(c,vec3(.80,.05,.04),arc(p,Q,.315,.045,0.,6.3));c=mix(c,INK,num(vec2((p.x-2.375+(vD.x*3.6<99.?.07:0.))/.43,(p.y-.36)/.28),floor(vD.x*.36+.5)*10.));
  float n=vB.z,on=step(.5,fract(clock*1.5)),s=n>4.5&&n<5.5?-1.:n>5.5&&n<6.5?1.:n>.5&&n<3.5?sign(vD.y):0.;for(int i=0;i<2;i++){float k=i==0?1.:-1.;vec2 d=(p-vec2(1.595-k*.56,.80))*vec2(-k,1.);float w=fwidth(d.x),t=max(-d.x-.085,abs(d.y)-(.10-(d.x+.085)*.62));float v=1.-smoothstep(-w,w,t);c=mix(c,mix(vec3(.02,.05,.04),vec3(.10,.95,.35),s*k>.5?on:0.),v);}`)
 // centre: left the road users that the robot knows of, from its own memory; right what it does, where it looks, whether it wants to go
 mk('center',`vec2 p=vec2(vU.x*1.747,vU.y);vec3 c=mix(vec3(.004,.008,.011),vec3(.009,.019,.024),p.y);
  if(p.x<1.02&&p.y>.13){vec2 q=vec2((p.x-.51)/.51,(p.y-.13)/.87);float X=7.5/(1.09-q.y)-13.,Y=-q.x*(X+15.)*.50,wx=fwidth(X),wy=fwidth(Y);vec2 m=vec2(X,Y+vD.w);float town=step(3.5,vB.z)*step(vB.z,9.5),fog=exp(-max(X,0.)*.018);vec3 g=vec3(.012,.018,.020);
   float road=step(-5.25+3.35*town,m.y)*step(m.y,5.25);if(town>.5&&vD.z>-60.&&vD.z<200.)road=max(road,step(vD.z+3.,X)*step(X,vD.z+10.));g=mix(g,vec3(.034,.042,.046),road);
   for(int i=0;i<4;i++){float y=i==0?5.2:i==1?1.75:i==2?-1.75:-5.2;if(town>.5&&i==3)continue;float l=1.-smoothstep(.08,.08+wy,abs(m.y-y));if((i==1||i==2)&&!(town>.5&&i==2))l*=step(.5,fract((X+clock*vC.x*0.)/6.));g=mix(g,vec3(.30,.33,.34),l*.8);}
   for(int i=0;i<${MEM};i++){vec4 o=texelFetch(poseB,ivec2(${LOOKPX+(LOOK+CARS*8)/4}+i,int(vRow+.5)),0);if(o.w<.5)continue;vec2 h=o.w>3.5&&o.w<4.5?vec2(.5,.45):o.w>2.5&&o.w<5.5?vec2(1.,.42):o.w>1.5?vec2(3.,1.1):vec2(2.3,.95);vec2 e=abs(vec2(X,Y)-o.xy)-h;float v=(1.-smoothstep(-wx,wx,e.x))*(1.-smoothstep(-wy,wy,e.y));g=mix(g,o.z<.25?vec3(.12,.95,.68):vec3(.95,.55,.14)*(1.-.2*o.z),v*.95);}
   {vec2 e=abs(vec2(X,Y))-vec2(2.35,.95);float v=(1.-smoothstep(-wx,wx,e.x))*(1.-smoothstep(-wy,wy,e.y));g=mix(g,INK,v);}c=mix(c,g*(.45+.55*fog),smoothstep(0.,.03,q.x+1.)*smoothstep(0.,.03,1.-q.x));}
  c=mix(c,vec3(.05,.07,.075),bx(p,vec2(1.022,.565),vec2(.002,.41),0.));c=mix(c,INK,word(p,vec2(1.065,.835),.092,vB.z));if(vSign>-.5&&eyeOnly<.5)c=mix(c,SOFT*1.4,word(p,vec2(1.065,.735),.074,${R}.+vSign));
  c=mix(c,SOFT,word(p,vec2(1.065,.600),.062,${X+3}.));int z=zone(vB.x);for(int i=0;i<6;i++){float x=1.105+float(i)*.108;c=mix(c,MINT*(z==i?1.05:.13),bx(p,vec2(x,.510),i==2?vec2(.046,.060):i==3?vec2(.040,.020):i==1||i==4?vec2(.030,.036):vec2(.036,.060),.010));}
  c=mix(c,SOFT,word(p,vec2(1.065,.335),.062,${X+1}.));c=mix(c,vec3(.05,.065,.07),bx(p,vec2(1.375,.275),vec2(.310,.020),.020));float w=clamp(vC.w/.5,0.,1.);w=vC.y>.5?1.:w;if(w>.03)c=mix(c,vC.y>.5?INK:MINT,bx(p,vec2(1.065+.310*w,.275),vec2(.310*w,.020),.020));
  c=mix(c,vec3(.020,.030,.034),bx(p,vec2(.8735,.062),vec2(.855,.050),.020));for(int i=0;i<5;i++)c=mix(c,SOFT*1.2,ic(p,vec2(.34+float(i)*.267,.062),.085,i==0?15.:i==1?8.:i==2?11.:i==3?9.:5.));`)
}
