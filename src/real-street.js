// The clean ground of a filmed street (street.bin from real/street.py): carriageway, kerb stones, paths, grass, islands and covers as one surface, with exact lines.
// The exact replay keeps the ground of the film. Everybody else, who looks from a new place, gets this one: a road picture made from a film of 3 cm per dot can not be sharp there.
// Lines, arrows and letters are kept as distance to their outline, so their edge is as fine as the picture of the camera. Colours are camera colours as in the film.
import * as T from 'three'
import {bring} from './real-world.js'
import {drawSign,fontsReady} from './site-signs.js'
export const KINDS=['grass','road','path','yard','paving','red path','island','cover','kerb','kerb face','concrete','guard rail']
/** Reads street.bin; the parts are packed. */
export async function parseStreet(buf){
 const d=new DataView(buf);if(d.getUint32(0,true)!==0x31525453)throw Error('Not a clean street')
 const l=d.getUint32(4,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,l))),raw=await new Response(new Blob([new Uint8Array(buf,8+l)]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();let at=0
 const get=(C,n)=>{const a=new C(raw,at,n);at+=a.byteLength;at+=(4-at%4)%4;return a},n=head.corners
 return {head,pos:get(Float32Array,n*3),turn:get(Int8Array,n*3),kind:get(Uint8Array,n),tone:get(Uint8Array,n*3),light:get(Uint8Array,n*2),along:get(Float32Array,n),rule:get(Uint32Array,n),index:get(Uint32Array,head.triangles*3),old:get(Uint8Array,Math.ceil(head.old/8)),at:get(Uint8Array,head.nx*head.ny),tiles:get(Uint8Array,head.tiles*head.tile*head.tile*4)}
}
/** Is this old triangle ground that the clean street replaces? */
export const replaced=(street,i)=>!!(street.old[i>>3]&128>>(i&7))
const VERTEX=`precision highp float;precision highp int;in vec3 position,turn;in vec2 light;
#ifdef SIGN
in vec3 place;out vec3 at;
#else
in vec3 tone;in float kind,along;
#endif
uniform mat4 viewMatrix,projectionMatrix,modelMatrix;out vec3 world,tint,N;out vec2 spot,seen;out float s,deep;flat out int what;
#ifdef LAMP
in uint rule;uniform highp sampler2D rules;uniform int hasRule;out vec3 r0,r1,r2,r3;
#endif
void main(){world=(modelMatrix*vec4(position,1.)).xyz;N=mat3(modelMatrix)*turn;seen=light;
#ifdef SIGN
 at=place;
#else
 spot=position.xz;tint=tone;s=along;what=int(kind+.5);
#endif
 vec4 v=viewMatrix*vec4(world,1.);deep=-v.z;gl_Position=projectionMatrix*v;
#ifdef LAMP
 r0=vec3(1.,0.,0.);r1=r0.yxy;r2=r0.yyx;r3=vec3(0.);
 if(hasRule>0){int i=int(rule);ivec2 t=ivec2((i%512)*3,i/512);vec4 a=texelFetch(rules,t,0),b=texelFetch(rules,t+ivec2(1,0),0),c=texelFetch(rules,t+ivec2(2,0),0);r0=a.xyz;r1=vec3(a.w,b.xy);r2=vec3(b.zw,c.x);r3=c.yzw;}
#endif
}`
const FRAGMENT=`precision highp float;precision highp int;precision highp sampler2DArray;precision highp usampler2D;in vec3 world,tint,N;in vec2 spot,seen;in float s,deep;flat in int what;
uniform sampler2DArray tiles,cloth;uniform usampler2D where;uniform vec4 plan;uniform vec3 eye,gain,lift;uniform vec4 haze;uniform mat4 whole;uniform float mixA,linear,snow,clean,leafy,free,rime;uniform vec4 cars[32],carSize[32];uniform int carCount;
#ifdef PLATE
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
#ifdef LAMP
in vec3 r0,r1,r2,r3;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;layout(location=4) out vec4 o4;layout(location=5) out vec4 o5;layout(location=6) out vec4 o6;layout(location=7) out vec4 o7;
#endif
#else
out vec4 o0;
#endif
float hash(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
vec2 hash2(vec2 p){vec3 q=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));q+=dot(q,q.yzx+33.33);return fract((q.xx+q.yz)*q.zy);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y);}
float dot1; // what one dot of the camera covers, metres
// a pattern of this many waves per metre, around 0; it fades where a dot covers more than a wave
float wave(vec2 p,float k){float a=1.-smoothstep(.25,.7,k*dot1);return a<=0.?0.:(noise(p*k)-.5)*a;}
// thin cracks: the lines of equal height of a slow pattern, with their real width
float crack(vec2 p,float k,float wide){vec2 e=vec2(.02,0.);float f=noise(p*k),gx=noise((p+e)*k)-f,gy=noise((p+e.yx)*k)-f,d=abs(f-.5)/max(length(vec2(gx,gy))/.02,1e-3);return (1.-smoothstep(wide*.5,wide*.5+max(dot1,.004),d))*min(1.,wide/max(dot1*.7,wide));}
// fallen leaves: one place per cell, turned at random
vec4 leaves(vec2 p,float many,float cell){float far=smoothstep(.3,.9,dot1/cell);vec3 mean=vec3(.42,.31,.20);vec4 r=vec4(mean,many*.16);if(far<1.){vec4 q=vec4(0.);for(int j=0;j<2;j++){vec2 g=p/cell+float(j)*vec2(.5,.37),i=floor(g),h=hash2(i+float(j)*71.),f=fract(g)-.5-(h-.5)*.5;float on=step(hash(i+13.7+float(j)*7.),many),a=h.x*6.283;f=mat2(cos(a),sin(a),-sin(a),cos(a))*f*cell/.055;float d=length(f*vec2(1.,1.7+h.y))+.16*sin(atan(f.y,f.x)*5.),w=max(dot1/.055,.05),c=on*(1.-smoothstep(.62-w,.62+w,d));if(c>q.a){float k=hash(i+5.);q=vec4(mix(mix(vec3(.36,.25,.16),vec3(.60,.42,.20),k),vec3(.70,.58,.26),step(.86,k))*(.8+.35*h.y),c);}}r=mix(q,r,far);}return r;}
void main(){
 if(clean<1.&&clean<=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;
 vec2 p=spot,dx=dFdx(p),dy=dFdy(p);float big=max(length(dx),length(dy)),small=min(length(dx),length(dy));dot1=max(small,big*.35);
 // lines and edges: tile of the plan, with the true size of a dot
 vec4 L=vec4(0.,0.,what==1||what==5?1.:0.,1.);{vec2 q=(p-plan.xy)/plan.z;float R=8.,W=512.;vec2 cell=floor(q/(W-2.*R));ivec2 n=textureSize(where,0),c=ivec2(cell);if(c.x>=0&&c.y>=0&&c.x<n.x&&c.y<n.y){uint t=texelFetch(where,c,0).r;if(t<255u)L=textureGrad(tiles,vec3((q-cell*(W-2.*R)+R)/W,float(t)),dx/plan.z/W,dy/plan.z/W);}}
 float line=(L.r*2.-1.)*.25,edge=(L.b*2.-1.)*2.,lane=L.a*2.;
 vec3 c=tint;float tar=0.,cover=1.;bool road=what==1||what==5||what==7;
 float n1=noise(p*.33+7.),n2=noise(p*1.45+3.);
 if(what==10){ // concrete: cast between boards, in panels of 2.5 m, with streaks of rain and dirt from above
  vec2 q=N.y>.6?p:vec2(s,world.y);float f=abs(fract(s/2.5)-.5)*2.5,h=hash(vec2(floor(s/2.5),5.)),w=max(dot1*.6,.004),run=noise(vec2(s*5.3,world.y*.45))*.6+noise(vec2(s*17.,world.y*.8))*.4;
  c*=(.95+.10*h)*(1.+.14*wave(q,70.)+.12*wave(q,23.)+.12*(noise(q*vec2(2.2,3.1))-.5)+.16*(noise(q*.55+3.)-.5));if(N.y<.6){float ridge=abs(fract(s/.125)-.5)*2.,seen_=1.-smoothstep(.25,.7,dot1*8.);c*=1.-.10*seen_*smoothstep(.72,.95,ridge)+.03*seen_*(ridge-.5);c*=1.-.34*smoothstep(.50,.86,run)*smoothstep(.3,.6,noise(vec2(s*.31,9.)));c*=1.-.62*(1.-smoothstep(.007,.007+w*2.,1.25-f))*min(1.,.02/max(dot1*.7,.008));}else c=mix(c,c*vec3(.72,.76,.58),.55*smoothstep(.45,.75,noise(q*2.7)));
  cover=snow>0.?(N.y>.6?1.:.10*smoothstep(.6,.8,noise(q*3.))):1.;
 }else if(what==11){ // galvanised steel: a dull grey with the spots of the zinc, lapped joints every 4 m with bolts, grey dirt in the lower wave
  vec2 q=vec2(s,world.y);float w=max(dot1*.6,.002),lap=abs(fract(s/4.)-.5)*4.;c*=1.+.05*wave(q,60.)+.05*wave(q,17.)+.08*(noise(q*vec2(1.3,2.7))-.5);c*=1.-.35*(1.-smoothstep(.003,.003+w*2.,abs(2.-lap)))*min(1.,.008/max(dot1*.7,.005));c*=1.-.22*smoothstep(.45,.8,noise(vec2(s*3.1,world.y*1.7)))*(1.-smoothstep(-.2,.5,N.y));c*=.90+.16*clamp(N.y+.35,0.,1.);cover=snow>0.?(N.y>.5?.9:.04):1.;
 }else if(road){
  tar=1.;c*=1.+.06*(n1-.5)+.05*(n2-.5)+.06*wave(p,6.)+.05*wave(p,19.);
  // where the tyres run the tar is polished, between them drops of oil have darkened it
  float track=exp(-pow((lane-.82)/.30,2.)),oil=exp(-pow(lane/.34,2.));c*=1.+.030*track*(.4+n2)-.055*oil*(.25+1.2*n1);
  // the seam between two laid strips of tar runs along the lanes; a few fine cracks
  c*=1.-.17*smoothstep(.30,.55,noise(p*.21+61.))*(1.-smoothstep(.004,.004+max(dot1,.004),abs(lane-1.27-.02*(n1-.5))))*min(1.,.009/max(dot1,.009))*smoothstep(.55,.70,noise(p*.045+31.));
  c*=1.-.24*crack(p+.35*vec2(n2,n1)+.10*vec2(noise(p*5.),noise(p*5.+9.)),.55,.005)*smoothstep(.70,.84,noise(p*.05+11.))*smoothstep(.42,.60,noise(p*.33+23.));
  c*=1.-.045*smoothstep(.74,.76,noise(floor(p*vec2(.17,.23))*3.7));
  // dirt and leaves gather before the kerb
  float e=max(edge,0.),dirt=exp(-e/.17)*(.55+.6*n2)+exp(-e/.05)*.5;c=mix(c,c*vec3(.70,.67,.62),min(dirt,1.)*.75);
  if(what==5){c=tint*(1.+.10*(n2-.5)+.16*wave(p,9.)+.10*wave(p,31.));c=mix(c,vec3(dot(c,vec3(.333))),.25*smoothstep(.55,.8,noise(p*2.3+2.)));}
  if(what==7){c*=vec3(.80,.79,.78);vec2 g=fract(p/.045)-.5;c*=1.+.35*(1.-smoothstep(.2,.5,dot1/.045))*(smoothstep(.34,.28,max(abs(g.x),abs(g.y)))-.5);}
  else{ // paint: a sharp outline with small losses, a little worn in the tracks
   float rough=line+.005*wave(p,38.)+.006*wave(p,9.),w=max(fwidth(line),1e-4),near=clamp(.5+rough/w,0.,1.),on=mix(near,L.g,smoothstep(.03,.09,w));float worn=1.-.30*smoothstep(.52,.80,noise(p*13.)*.55+noise(p*41.)*.45+.10*track)*(1.-smoothstep(.03,.08,dot1))-.05;vec3 white=vec3(.815,.82,.81)*(1.+.05*(n2-.5)+.05*wave(p,24.));c=mix(c,white,on*worn);if(on>.01)c*=1.;}
  if(leafy>0.&&snow<=0.){vec4 l=leaves(p,leafy*(.34*exp(-e/.22)*smoothstep(.35,.7,noise(p*.8+4.))+.0016),.085);c=mix(c,l.rgb,l.a);}
  if(snow>0.){ // wheels press and melt it: wet tar in the tracks, slush beside them, a wall of old snow before the kerb
   float fine=(1.-smoothstep(.03,.12,dot1)),m=noise(p*.9+20.)*.46+noise(p*3.7)*.26+noise(p*13.)*.14*fine+.10+.07*(1.-fine)+.14*wave(p,31.)*fine,way=lane+.34*(noise(p*.17+7.)-.5)+.16*(noise(p*.9+3.)-.5),tr=(1.-smoothstep(.05,.62,abs(way-.80)))*(.62+.55*noise(p*.31+50.)),mid=1.-smoothstep(.15,.50,way),out1=smoothstep(1.10,1.6,way);cover=.66+.08*mid+.42*out1-.62*tr-.08*smoothstep(.55,.8,noise(p*.06+31.));cover=mix(cover,1.08,1.-smoothstep(.12,.75,e));cover=smoothstep(.05,.98,cover+(m-.5)*.66);cover=mix(cover,.30+.10*m,.55*tr*(1.-smoothstep(.0,.45,cover)));if(what==5)cover=max(cover,.55*smoothstep(.3,.6,m));}
 }else if(what==0||what==6){
  // grass: two turned pictures at two sizes, brought to the tone of the film
  const mat2 M=mat2(.819,.574,-.574,.819);vec2 a=p/1.9,b=M*p/3.3+.31;float k=smoothstep(.35,.65,noise(p*.31+1.)*.7+noise(p*1.9)*.3);vec3 g0=mix(textureGrad(cloth,vec3(a,0.),dx/1.9,dy/1.9).rgb,textureGrad(cloth,vec3(b,0.),M*dx/3.3,M*dy/3.3).rgb,k),m0=textureLod(cloth,vec3(.5,.5,0.),10.).rgb,g1=textureGrad(cloth,vec3(b*1.13+.2,1.),M*dx/2.9,M*dy/2.9).rgb,m1=textureLod(cloth,vec3(.5,.5,1.),10.).rgb;
  float old=leafy*smoothstep(.52,.78,noise(p*.23+40.)*.65+noise(p*1.3+9.)*.35);vec3 ratio=mix(g0/m0,g1/m1*vec3(1.10,.97,.86),old*.8);c*=mix(vec3(1.),ratio,.95)*(1.+.16*(n1-.5)+.10*(n2-.5));if(leafy==0.)c*=mix(vec3(.66,.86,.42),vec3(1.),rime); // without the frost of the filmed morning the lawn is green
  float e=max(-edge-.15,0.);c=mix(c,c*vec3(.80,.74,.62),.6*exp(-e/.16));
  if(leafy>0.){vec4 l=leaves(p,leafy*(.05+.30*old),.10);c=mix(c,l.rgb,l.a*.9);}else c=mix(c,vec3(.72,.74,.73),rime*.22*smoothstep(.45,.8,noise(p*27.)*.6+n2*.4)*(1.-smoothstep(.05,.2,dot1))+.05);
  if(what==6){vec2 g=p/.105,i=floor(g);float d1=9.,d2=9.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 o=vec2(x,y),h=hash2(i+o)*.7+.15;float d=length(fract(g)-o-h);if(d<d1){d2=d1;d1=d;}else d2=min(d2,d);}float gap=1.-smoothstep(.04,.16+dot1*6.,d2-d1);c=tint*mix(1.04+.12*wave(p,9.),.62,gap*(1.-smoothstep(.04,.12,dot1)));}
  cover=snow>0.?smoothstep(.10,.45,.62+.55*(noise(p*2.1)-.5)+.6*wave(p,14.)+.4*wave(p,47.)):1.;tar=what==6?.3:0.;
 }else if(what==4){vec2 q=p/1.25;vec3 g=textureGrad(cloth,vec3(q,2.),dx/1.25,dy/1.25).rgb/textureLod(cloth,vec3(.5,.5,2.),10.).rgb;c*=g*(1.+.12*(n2-.5));tar=.45;cover=snow>0.?smoothstep(.2,.5,.75+.5*(n2-.5)):1.;}
 else if(what>=8){ // kerb stones of one metre, each with its own tone
  float i=floor(s+.5),f=abs(s-i),h=hash(vec2(i,3.));vec2 q=what==9?vec2(s,world.y):p;c*=(.93+.14*h)*(1.+.16*wave(q,90.)+.14*wave(q,31.)+.10*wave(q,9.)+.08*(n2-.5));float w=max(dot1*.6,.003);c*=1.-.50*(1.-smoothstep(.004,.004+w*2.,f))*min(1.,.012/max(dot1*.7,.006));if(what==9)c*=vec3(.66,.655,.65);cover=what==9?.0:smoothstep(.2,.5,.8+.5*(n2-.5));
  if(snow>0.&&what==9)cover=.55+.5*(noise(p*5.)-.5);}
 else{ // paths and yards of tar: finer stones, more patches, worn edges
  tar=what==2?.75:1.;float mend=smoothstep(.62,.64,noise(floor(p*vec2(.37,.31)+.3*n1)*5.1));c*=1.+.10*(n1-.5)+.09*(n2-.5)+.07*wave(p,5.)+.06*wave(p,17.)-.07*mend;c*=1.-.26*crack(p+.35*vec2(n2,n1)+.10*vec2(noise(p*5.),noise(p*5.+9.)),.6,.006)*smoothstep(.60,.76,noise(p*.09+3.))*smoothstep(.42,.60,noise(p*.37+13.));
  if(what==2){float e=max(-edge-.15,0.);c*=1.-.14*exp(-e/.09);}
  if(leafy>0.){vec4 l=leaves(p,leafy*(.02+.20*smoothstep(.55,.82,noise(p*.41+17.))),.09);c=mix(c,l.rgb,l.a);}
  cover=snow>0.?smoothstep(.15,.5,.70+.5*(n2-.5)+.35*wave(p,9.)-.22*smoothstep(.5,.7,noise(p*.9+6.))):1.;}
 // corners that see little sky are darker, as in the film; the light pass divides by the same number
 c*=mix(1.,clamp(seen.y/free,.55,1.),.75);
 // under a car or a person hardly any light comes to the ground. Drawn here and not as a sheet below the model, so it always lies on the ground, also on a slope
 if(what<10){float dark=0.;for(int i=0;i<carCount;i++){vec4 k=cars[i];vec2 o=world.xz-k.xy;if(dot(o,o)>30.)continue;float up=world.y-carSize[i].z;if(up>.45||up<-.6)continue;vec2 l=vec2(abs(dot(o,vec2(k.w,k.z))),abs(dot(o,vec2(k.z,-k.w)))),q=l-carSize[i].xy;float r=min(.55,min(carSize[i].x,carSize[i].y));q+=r;float f=smoothstep(.30,-.38,length(max(q,0.))+min(max(q.x,q.y),0.)-r);dark=max(dark,min(.93,carSize[i].w*1.8)*f*mix(f,1.,.35));}c*=1.-dark;cover*=1.-dark;/* the light pass lays snow after this: no fresh snow under a car */}
 c=clamp(c,0.,1.);
#ifdef PLATE
 // the third number says: a modelled body (-1), here with its own rule for snow (-2 to -3)
 o0=vec4(c,1.);o1=vec4(deep,0.,-2.-cover,1.);
#ifdef LAMP
 o2=vec4(r0,1.);o3=vec4(r1,1.);o4=vec4(r2,1.);o5=vec4(r3,1.);o6=vec4(normalize(N),1.);o7=vec4(seen,tar,1.);
#endif
#else
 float far=length(eye-world);if(mixA>0.)c=mix(c,clamp((whole*vec4(c,1.)).rgb,0.,1.),mixA);
 c=max(c*gain+lift,0.);if(haze.w>0.)c=mix(c,haze.rgb,1.-exp(-haze.w*far));if(linear>.5)c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));o0=vec4(c,1.);
#endif
}`
// ---- signs: the film shows them from one side, small and blurred by the drive. Here every one gets its exact face from the catalogue, at the measured place and size
const SHAPE={circle:Array.from({length:48},(_,i)=>[.5+.5*Math.cos(i*Math.PI/24),.5+.5*Math.sin(i*Math.PI/24)]),triUp:[[.03,.005],[.97,.005],[.995,.04],[.53,.985],[.47,.985],[.005,.04]],diamond:[[0,.5],[.5,0],[1,.5],[.5,1]]}
const SIGN=`precision highp float;precision highp int;precision highp sampler2DArray;in vec3 at,world,N;in vec2 seen;in float deep;uniform sampler2DArray faces;uniform vec3 eye,gain,lift;uniform vec4 haze;uniform mat4 whole;uniform float mixA,linear,clean;
#ifdef PLATE
layout(location=0) out vec4 o0;layout(location=1) out vec4 o1;
#ifdef LAMP
in vec3 r0,r1,r2,r3;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;layout(location=4) out vec4 o4;layout(location=5) out vec4 o5;layout(location=6) out vec4 o6;layout(location=7) out vec4 o7;
#endif
#else
out vec4 o0;
#endif
void main(){if(clean<1.&&clean<=fract(52.9829189*fract(dot(floor(gl_FragCoord.xy),vec2(.06711056,.00583715)))))discard;vec3 c=texture(faces,at).rgb*.90+.015;
#ifdef PLATE
 o0=vec4(c,1.);o1=vec4(deep,0.,-1.,1.);
#ifdef LAMP
 o2=vec4(r0,1.);o3=vec4(r1,1.);o4=vec4(r2,1.);o5=vec4(r3,1.);o6=vec4(normalize(N),1.);o7=vec4(seen,0.,1.);
#endif
#else
 if(mixA>0.)c=mix(c,clamp((whole*vec4(c,1.)).rgb,0.,1.),mixA);c=max(c*gain+lift,0.);if(haze.w>0.)c=mix(c,haze.rgb,1.-exp(-haze.w*length(eye-world)));if(linear>.5)c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));o0=vec4(c,1.);
#endif
}`
function signsOf(renderer,list){
 const kinds=[...new Set(list.map(s=>s.name+'|'+(s.text??'')+'|'+(s.value??'')))],S=512,cv=typeof OffscreenCanvas==='undefined'?null:new OffscreenCanvas(S,S),g=cv?.getContext('2d',{willReadFrequently:true}),data=new Uint8Array(S*S*4*kinds.length),shapes=[]
 const paint=()=>kinds.forEach((k,i)=>{const [name,text,value]=k.split('|'),s=list.find(s=>s.name+'|'+(s.text??'')+'|'+(s.value??'')===k);g.setTransform(1,0,0,1,0,0);g.fillStyle='#8d9092';g.fillRect(0,0,S,S);const W=S,H=S*s.h/s.w;g.setTransform(1,0,0,S/H,0,0);shapes[i]=drawSign(g,name,W,H,{text,value:+value});data.set(g.getImageData(0,0,S,S).data,i*S*S*4)});if(g)paint()
 const map=new T.DataArrayTexture(data,S,S,kinds.length);Object.assign(map,{format:T.RGBAFormat,colorSpace:T.NoColorSpace,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,anisotropy:renderer.capabilities.getMaxAnisotropy(),needsUpdate:true});if(g)fontsReady.then(()=>{paint();map.needsUpdate=true})
 const pos=[],turn=[],place=[],light=[],rule=[],index=[];for(const s of list){const i=kinds.indexOf(s.name+'|'+(s.text??'')+'|'+(s.value??'')),n=new T.Vector3(...s.n),r=new T.Vector3(0,1,0).cross(n).normalize(),u=n.clone().cross(r),P=SHAPE[shapes[i]]??[[0,0],[1,0],[1,1],[0,1]],k=pos.length/3;for(const [x,y] of P){const q=new T.Vector3(...s.p).addScaledVector(r,(x-.5)*s.w).addScaledVector(u,(y-.5)*s.h).addScaledVector(n,.014);pos.push(q.x,q.y,q.z);turn.push(n.x,n.y,n.z);place.push(x,1-y,i);light.push(...s.light);rule.push(s.rule)}for(let j=1;j<P.length-1;j++)index.push(k,k+j,k+j+1)}
 const G=new T.BufferGeometry(),A=(n,a,k)=>G.setAttribute(n,new T.BufferAttribute(new Float32Array(a),k));A('position',pos,3);A('turn',turn,3);A('place',place,3);G.setAttribute('light',new T.BufferAttribute(new Uint8Array(light),2,true));const q=new T.BufferAttribute(new Uint32Array(rule),1);q.gpuType=T.IntType;G.setAttribute('rule',q);G.setIndex(index);return {geometry:G,map}
}
/** U: the shared values of the points (real-splats.js) with clean, 0..1: how much of this ground shows instead of the filmed one. */
export function realStreet(renderer,file,pictures,U,encoded){
 const {head,pos,turn,kind,tone,light,along,rule,index}=file,g=new T.BufferGeometry(),A=(n,a,k,norm)=>g.setAttribute(n,new T.BufferAttribute(a,k,norm));A('position',pos,3);A('turn',turn,3,true);A('kind',kind,1);A('tone',tone,3,true);A('light',light,2,true);A('along',along,1);const r=new T.BufferAttribute(rule,1);r.gpuType=T.IntType;g.setAttribute('rule',r);g.setIndex(new T.BufferAttribute(index,1))
 const aniso=renderer.capabilities.getMaxAnisotropy(),tiles=new T.DataArrayTexture(file.tiles,head.tile,head.tile,head.tiles);Object.assign(tiles,{format:T.RGBAFormat,colorSpace:T.NoColorSpace,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,generateMipmaps:true,anisotropy:aniso,needsUpdate:true});tiles.onUpdate=()=>{tiles.image.data=null}
 const where=new T.DataTexture(file.at,head.nx,head.ny,T.RedIntegerFormat,T.UnsignedByteType);where.internalFormat='R8UI';where.unpackAlignment=1;where.needsUpdate=true
 const size=1024,dots=new Uint8Array(size*size*4*pictures.length),draw=new OffscreenCanvas(size,size).getContext('2d',{willReadFrequently:true});pictures.forEach((p,i)=>{draw.drawImage(p,0,0,size,size);p.close?.();dots.set(draw.getImageData(0,0,size,size).data,i*size*size*4)})
 const cloth=new T.DataArrayTexture(dots,size,size,pictures.length);Object.assign(cloth,{format:T.RGBAFormat,colorSpace:T.NoColorSpace,minFilter:T.LinearMipmapLinearFilter,magFilter:T.LinearFilter,wrapS:T.RepeatWrapping,wrapT:T.RepeatWrapping,generateMipmaps:true,anisotropy:aniso,needsUpdate:true});cloth.onUpdate=()=>{cloth.image.data=null}
 // light of the cloud on open road, the measure for darker corners
 const lit=[];for(let i=0;i<kind.length;i+=7)if(kind[i]===1)lit.push(light[i*2+1]);lit.sort((a,b)=>a-b)
 const own={...U,snow:U.lying,tiles:{value:tiles},where:{value:where},cloth:{value:cloth},plan:{value:new T.Vector4(head.x0,head.z0,head.dot,0)},leafy:{value:head.grass==='leaf'?1:0},rime:U.rime,free:{value:(lit[lit.length>>1]??255)/255}}
 const boards=head.signs?.length?signsOf(renderer,head.signs):null;if(boards)own.faces={value:boards.map}
 const all=[],one=(k,sign)=>{const m=new T.Mesh(sign?boards.geometry:g,new T.RawShaderMaterial({name:(sign?'real-sign-':'real-street-')+k,glslVersion:T.GLSL3,uniforms:own,defines:{...(k==='lamp'?{PLATE:1,LAMP:1}:k==='plate'?{PLATE:1}:{}),...(sign?{SIGN:1}:{})},vertexShader:VERTEX,fragmentShader:sign?SIGN:FRAGMENT,side:T.FrontSide,depthTest:true,depthWrite:true,toneMapped:false}));m.frustumCulled=false;m.name='real-street';m.renderOrder=-9.5;m.visible=false;m.onBeforeRender=(r,s,cam)=>{cam.getWorldPosition(U.eye.value);U.linear.value=k==='film'&&r.getRenderTarget()&&!encoded()?1:0;m.material.uniformsNeedUpdate=true};all.push(m);return m}
 const both=k=>{const q=new T.Group();q.add(one(k));if(boards)q.add(one(k,true));return q}
 return {head,film:both('film'),lamp:both('lamp'),plate:both('plate'),geometry:g,show(v){for(const m of all)m.visible=v},dispose(){boards?.geometry.dispose();boards?.map.dispose();g.dispose();tiles.dispose();where.dispose();cloth.dispose();for(const m of all){m.removeFromParent();m.material.dispose()}}}
}
const CLOTH=['litter.jpg','meadow.jpg','pavers.jpg']
export async function loadStreet(base){
 const r=await bring(base+'street.bin').catch(()=>null);if(!r)return null
 const picture=n=>bring('/public/'+n).then(q=>{if(!q)throw Error(n+' is missing');return q.blob()}).then(b=>createImageBitmap(b,{colorSpaceConversion:'none',premultiplyAlpha:'none'}))
 const [file,...pictures]=await Promise.all([r.arrayBuffer().then(parseStreet),...CLOTH.map(picture)]);return {file,pictures}
}
