// Draws a world made of 3D Gaussians into the normal picture: same depth buffer, so cars, people and the cabin of TaniWorld stand in front of and
// behind it correctly. One file per world (see real/export.py). Colours are camera colours, so no tone mapping is applied.
import * as T from 'three'
import {order as sortNow,opening,fastOrder} from './real-order.js'
import {bring} from './real-world.js'
const {min,max,ceil,floor}=Math,WIDE=2048,LIGHTS=24,CARS=32
export async function readWorld(url,progress){
 const r=await bring(url);if(!r)throw Error('Real world missing: '+url)
 const total=+r.headers.get('content-length')||0,parts=[];let have=0
 const rd=r.body.getReader();for(;;){const {done,value}=await rd.read();if(done)break;parts.push(value);have+=value.length;progress?.(total?have/total:0)}
 const all=new Uint8Array(have);let o=0;for(const p of parts){all.set(p,o);o+=p.length}
 return parseWorld(all.buffer)
}
export function parseWorld(buf){
 const d=new DataView(buf);if(d.getUint32(0,true)!==0x31525354)throw Error('Not a real world file')
 const l=d.getUint32(4,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,l)));let at=8+l;at+=(4-at%4)%4
 const get=(C,n)=>{const a=new C(buf,at,n);at+=a.byteLength;at+=(4-at%4)%4;return a},n=head.count,m=ceil(n/256)
 const box=get(Float32Array,m*6),pos=get(Uint16Array,n*3),size=get(Uint8Array,n*3),turn=get(Uint32Array,n),colour=get(Uint8Array,n*4),kind=get(Uint8Array,n),object=head.objects?get(Uint8Array,n):new Uint8Array(n),sh=head.sh?get(Int8Array,n*9):null,aim=head.limits?get(Int8Array,n*3):null,range=head.limits?get(Uint8Array,n*2):null
 const styles={};for(const s of head.styles??[])styles[s]=get(Uint8Array,n*4)
 const points=new Float32Array(n*3)
 for(let i=0;i<n;i++){const b=(i>>8)*6;for(let a=0;a<3;a++)points[i*3+a]=box[b+a]+(box[b+a+3]-box[b+a])*pos[i*3+a]/65535}
 return {head,n,points,size,turn,colour,kind,object,sh,aim,range,styles}
}
const texture=(data,w,h,format,type,inner)=>{const t=new T.DataTexture(data,w,h,format,type);t.internalFormat=inner;t.minFilter=t.magFilter=T.NearestFilter;t.generateMipmaps=false;t.needsUpdate=true;return t}
/** Exact replay through the lens of the film: the bonnet hid the street nearer than about 7 m, its points there are loose and the painted ground takes over (real-houses.js, from .19 below the horizon). The points of the road thin out before that line, or it shows as a cut through the picture. */
const SOFTLY=`float softly(){if(low<=0.)return 1.;float k=1.-smoothstep(.115,.188,(view.y*.5-gl_FragCoord.y)/focal.y);k*=k;return mix(1.,k*k,low);}`
/** New paint for a filmed car. Only the body gets it: wheels, windows, lamps, grille and sills keep the film. Light and shade stay, measured against the filmed paint. own: place in the car (right, up, back), big: length, width, height. */
/** Where a view ray e+w*t meets the simple shape of a car (body, and a cabin with slanted faces; a van has a steeper one): t, or 1e9 when it passes by. big: length, width, height; own axes: right, up, back. plain: a person or a bicycle, only a box. onCar() below is the same in JavaScript. */
export const SHAPE=`float onCar(vec3 e,vec3 w,vec3 big,bool plain){
 float L=big.x,W=big.y,H=big.z,tall=smoothstep(1.62,1.85,H),b=plain?H:H*mix(.61,.54,tall),up=H-b,f0=L*mix(-.23,-.42,tall),f1=L*mix(-.05,-.26,tall),r0=L*.485,r1=L*mix(.3,.45,tall),s0=W*.475,s1=W*mix(.37,.42,tall),best=1e9;
 vec3 half_=vec3(W*.5,b*.5,L*.5),q=1./(w+1e-7),a=(vec3(0.,b*.5,0.)-half_-e)*q,c=(vec3(0.,b*.5,0.)+half_-e)*q,lo=min(a,c),hi=max(a,c);float t0=max(lo.x,max(lo.y,lo.z)),t1=min(hi.x,min(hi.y,hi.z));if(t1>t0&&t0>0.)best=t0;if(plain)return best;
 vec4 P[6];P[0]=vec4(0.,f1-f0,-up,b*(f1-f0)-up*f0);P[1]=vec4(0.,r0-r1,up,b*(r0-r1)+up*r0);P[2]=vec4(up,s0-s1,0.,up*s0+b*(s0-s1));P[3]=vec4(-up,s0-s1,0.,up*s0+b*(s0-s1));P[4]=vec4(0.,1.,0.,H);P[5]=vec4(0.,-1.,0.,-b+.02);
 t0=0.;t1=1e9;for(int i=0;i<6;i++){float n=dot(P[i].xyz,w),d=P[i].w-dot(P[i].xyz,e);if(abs(n)<1e-7){if(d<0.)t1=-1.;}else if(n<0.)t0=max(t0,d/n);else t1=min(t1,d/n);}
 if(t1>t0&&t0>0.)best=min(best,t0);return best;}`
export function onCar(e,w,[L,W,H],plain=false){
 const mix=(a,b,k)=>a+(b-a)*k,q=Math.max(0,Math.min(1,(H-1.62)/(1.85-1.62))),tall=q*q*(3-2*q),b=plain?H:H*mix(.61,.54,tall),up=H-b,f0=L*mix(-.23,-.42,tall),f1=L*mix(-.05,-.26,tall),r0=L*.485,r1=L*mix(.3,.45,tall),s0=W*.475,s1=W*mix(.37,.42,tall)
 const cut=P=>{let t0=0,t1=1e9;for(const [x,y,z,o] of P){const n=x*w[0]+y*w[1]+z*w[2],d=o-(x*e[0]+y*e[1]+z*e[2]);if(Math.abs(n)<1e-7){if(d<0)return 1e9}else if(n<0)t0=Math.max(t0,d/n);else t1=Math.min(t1,d/n)}return t1>t0&&t0>0?t0:1e9}
 const body=cut([[1,0,0,W/2],[-1,0,0,W/2],[0,1,0,b],[0,-1,0,0],[0,0,1,L/2],[0,0,-1,L/2]]);if(plain)return body
 return Math.min(body,cut([[0,f1-f0,-up,b*(f1-f0)-up*f0],[0,r0-r1,up,b*(r0-r1)+up*r0],[up,s0-s1,0,up*s0+b*(s0-s1)],[-up,s0-s1,0,up*s0+b*(s0-s1)],[0,1,0,H],[0,-1,0,-b+.02]]))
}
export const COAT=`vec3 coat(vec3 rgb,vec3 own,vec3 big,vec3 was,vec3 paint){
 vec3 Y=vec3(.3,.59,.11);float l=dot(rgb,Y),l0=max(dot(was,Y),.05),k=l/l0,h=own.y/big.z,u=abs(own.z)/(.5*big.x),v=abs(own.x)/(.5*big.y),pale=smoothstep(.55,.72,l0);
 float alike=1.-smoothstep(.1,.26,length(rgb-l-(was-l0)*clamp(k,.3,1.6))),red=smoothstep(.12,.3,rgb.r-max(rgb.g,rgb.b)-max(was.r-max(was.g,was.b),0.)),front=smoothstep(.8,.88,u)*(1.-smoothstep(.5,.55,h));
 float body=max(smoothstep(.12,.2,h),alike*smoothstep(.6,.8,k)*smoothstep(.04,.08,h))*(1.-red)*mix(1.,alike,pale)*smoothstep(.2,.45,k);
 float clear=smoothstep(.08,.16,max(was.r,max(was.g,was.b))-min(was.r,min(was.g,was.b)))*step(was.b,max(was.r,was.g));body*=1.-smoothstep(.6,.66,h)*(1.-smoothstep(.9,.95,h))*(1.-clear*alike*smoothstep(.65,.85,k)); // windows; white, grey and bluish paint looks like glass with the sky in it, so there the film stays
 float hub=length(vec2(abs(own.z)-.3*big.x,own.y-.33));body*=1.-smoothstep(.5,.66,v)*mix(1.-smoothstep(.34,.41,hub),1.-smoothstep(.29,.34,hub),alike*smoothstep(.55,.75,k)); // wheels; the arch round the dark tyre is body
 body*=1.-front*smoothstep(1.7,2.5,k)*smoothstep(.45,.62,l)*smoothstep(.34,.4,h)*smoothstep(.45,.55,v); // head lamps
 return mix(rgb,clamp(.03+.13*l+paint*.72*clamp(pow(max(k,.02),mix(.5,.95,smoothstep(.25,.5,l0))),.3,1.22)+.4*max(0.,l-1.1*l0),0.,1.),body);}`
export function realSplats(world,renderer){
 const {n,points,size,turn,colour,kind,object,sh,aim,range}=world,rows=ceil(n/WIDE),A=new Uint32Array(WIDE*rows*4),B=new Uint32Array(WIDE*rows*2),f=new Float32Array(A.buffer),c8=new Uint8Array(A.buffer)
 for(let i=0;i<n;i++){f[i*4]=points[i*3];f[i*4+1]=points[i*3+1];f[i*4+2]=points[i*3+2];for(let a=0;a<4;a++)c8[i*16+12+a]=colour[i*4+a];B[i*2]=turn[i];B[i*2+1]=size[i*3]|size[i*3+1]<<8|size[i*3+2]<<16}
 // shine (first order), kind and object number; limits of a point: direction, widest angle and smallest distance from which it is drawn
 const C=new Uint32Array(WIDE*rows*4);{const b=new Int8Array(C.buffer),u=new Uint8Array(C.buffer);for(let i=0;i<n;i++){if(sh)for(let a=0;a<9;a++)b[i*16+a]=sh[i*9+a];u[i*16+9]=kind[i];u[i*16+10]=object[i];if(aim&&object[i]===0){u[i*16+11]=range[i*2+1];b[i*16+12]=aim[i*3];b[i*16+13]=aim[i*3+1];b[i*16+14]=aim[i*3+2];u[i*16+15]=range[i*2]}}}
 const texA=texture(A,WIDE,rows,T.RGBAIntegerFormat,T.UnsignedIntType,'RGBA32UI'),texB=texture(B,WIDE,rows,T.RGIntegerFormat,T.UnsignedIntType,'RG32UI'),texC=texture(C,WIDE,rows,T.RGBAIntegerFormat,T.UnsignedIntType,'RGBA32UI')
 const pose=new Float32Array(256*7*4),texP=texture(pose,7,256,T.RGBAFormat,T.FloatType,'RGBA32F'),flat=new Float32Array(256*12).fill(-1e7);
 const blank=texture(new Uint8Array(4),1,1,T.RGBAFormat,T.UnsignedByteType,'RGBA8') // what the light needs to know (real/light.py): turn of the surface, open sky, light under the cloud; and the number of the colour rule of every point (real/looks.py)
 const wide=(a,format,type,inner)=>{const q=new Uint8Array(WIDE*rows*4);if(a)q.set(a);return texture(type===T.UnsignedByteType?q:new Uint32Array(q.buffer),WIDE,rows,format,type,inner)}
 let lampT=null,ruleT=null;const prepareLight=()=>{lampT??=world.styles._light?wide(world.styles._light,T.RGBAFormat,T.UnsignedByteType,'RGBA8'):blank;ruleT??=world.styles._rule?wide(world.styles._rule,T.RedIntegerFormat,T.UnsignedIntType,'R32UI'):texture(new Uint32Array(1),1,1,T.RedIntegerFormat,T.UnsignedIntType,'R32UI');U.lampT.value=lampT;U.ruleT.value=ruleT}
 const geometry=new T.InstancedBufferGeometry();geometry.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,1,-1,0,1,1,0,-1,1,0]),3));geometry.setIndex([0,1,2,0,2,3])
 const order=new T.InstancedBufferAttribute(new Uint32Array(n),1);order.gpuType=T.IntType;order.setUsage(T.DynamicDrawUsage);geometry.setAttribute('which',order);geometry.instanceCount=0
 const U={bare:{value:Array.from({length:12},()=>new T.Vector4)},bareAt:{value:Array.from({length:12},()=>new T.Vector2)},bares:{value:0},clean:{value:0},rest:{value:0},texA:{value:texA},texB:{value:texB},texC:{value:texC},texP:{value:texP},lampT:{value:blank},ruleT:{value:null},rules:{value:blank},hasRule:{value:0},glowing:{value:0},whole:{value:new T.Matrix4},mixA:{value:0},view:{value:new T.Vector2(1,1)},focal:{value:new T.Vector2(1,1)},eye:{value:new T.Vector3},leave:{value:new T.Vector2},shine:{value:sh?1:0},gain:{value:new T.Vector3(1,1,1)},lift:{value:new T.Vector3},
  haze:{value:new T.Vector4(.7,.75,.8,0)},wetness:{value:0},snow:{value:0},lying:{value:0},rime:{value:1},lights:{value:Array.from({length:LIGHTS},()=>new T.Vector4)},lightDir:{value:Array.from({length:LIGHTS},()=>new T.Vector4(0,-1,0,-2))},lightHue:{value:Array.from({length:LIGHTS},()=>new T.Vector3)},lightCount:{value:0},open:{value:new Float32Array(9)},cars:{value:Array.from({length:CARS},()=>new T.Vector4)},carSize:{value:Array.from({length:CARS},()=>new T.Vector4)},carCount:{value:0},sunShadow:{value:new T.Vector3},linear:{value:0},grow:{value:1},only:{value:-1},coarse:{value:1},mirror:{value:blank},ripple:{value:0}}
 const material=new T.ShaderMaterial({name:'real-world',glslVersion:T.GLSL3,uniforms:U,transparent:true,depthTest:true,depthWrite:false,toneMapped:false,fog:false,lights:false,premultipliedAlpha:true,blending:T.CustomBlending,blendSrc:T.OneFactor,blendDst:T.OneMinusSrcAlphaFactor,blendEquation:T.AddEquation,
  vertexShader:`precision highp float;precision highp int;precision highp usampler2D;precision highp sampler2D;
${COAT}
uniform float coarse,rest,clean;out float low;in uint which;uniform usampler2D texA,texB,texC;uniform sampler2D texP,lampT;uniform highp sampler2D rules;uniform mat4 whole;uniform vec2 view,focal,leave;uniform vec3 eye,gain,lift,sunShadow;uniform vec4 haze;uniform float shine,mixA,wetness,snow,grow;uniform int hasRule,lightCount,carCount,only;uniform float open[9];
uniform vec4 lights[${LIGHTS}],lightDir[${LIGHTS}],cars[${CARS}],carSize[${CARS}];uniform vec3 lightHue[${LIGHTS}];
out vec4 tint;out vec2 at;out float wetGround;
#ifdef PLATE
out vec2 where;
#endif
#ifdef LAMP
uniform usampler2D ruleT;uniform float glowing;out vec3 r0,r1,r2,r3,turnN,seeE;
#endif
vec3 lin(vec3 c){return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
vec3 enc(vec3 c){return mix(c*12.92,1.055*pow(max(c,0.),vec3(1./2.4))-.055,step(.0031308,c));}
uniform vec4 bare[12];uniform vec2 bareAt[12];uniform int bares;
// road that a car covered in every picture of the film, now without the car: the filmed points hold only its shadow, the modelled road leads (covered in real-world.js)
float openRoad(vec3 w){float k=0.;for(int i=0;i<bares;i++){vec4 b=bare[i];if(abs(w.y-bareAt[i].x)>1.2)continue;vec2 d=b.zw-b.xy;float u=clamp(dot(w.xz-b.xy,d)/max(dot(d,d),1e-4),0.,1.);k=max(k,1.-smoothstep(bareAt[i].y-.35,bareAt[i].y+.15,length(w.xz-b.xy-d*u)));}return k;}
void main(){
 ivec2 t=ivec2(int(which)%${WIDE},int(which)/${WIDE});uvec4 a=texelFetch(texA,t,0);uvec2 b=texelFetch(texB,t,0).xy;uvec4 e=texelFetch(texC,t,0);
 int many=int(e.z>>8u&255u),kind=many&1,gate=many>>1&31,obj=int(e.z>>16u&255u);gl_Position=vec4(0.,0.,2.,1.);if(only==2&&kind==1)return;
 vec3 p=uintBitsToFloat(a.xyz);vec4 col=vec4(a.w&255u,a.w>>8u&255u,a.w>>16u&255u,a.w>>24u)/255.;
 gl_Position=vec4(0.,0.,2.,1.);
 // turn: smallest three, ten bits each
 uint q=b.x;int big=int(q>>30u);vec3 s3=vec3(q&1023u,q>>10u&1023u,q>>20u&1023u)/1023.*1.41421356-.70710678;float r=sqrt(max(0.,1.-dot(s3,s3)));
 vec4 u=big==0?vec4(r,s3):big==1?vec4(s3.x,r,s3.yz):big==2?vec4(s3.xy,r,s3.z):vec4(s3,r);
 float w=u.x,x=u.y,y=u.z,z=u.w;mat3 R=mat3(1.-2.*(y*y+z*z),2.*(x*y+w*z),2.*(x*z-w*y),2.*(x*y-w*z),1.-2.*(x*x+z*z),2.*(y*z+w*x),2.*(x*z+w*y),2.*(y*z-w*x),1.-2.*(x*x+y*y));
 vec3 S=exp(vec3(b.y&255u,b.y>>8u&255u,b.y>>16u&255u)/255.*14.-9.);
 mat3 M=mat3(modelMatrix),Qn=mat3(1.);vec4 paint=vec4(0.);vec3 own=vec3(0.);float lit=0.;
 #define BY(v,s) float(int(v<<(24-s))>>24)
 if(obj>0){vec4 p0=texelFetch(texP,ivec2(0,obj),0),p1=texelFetch(texP,ivec2(1,obj),0),p2=texelFetch(texP,ivec2(2,obj),0);if(p0.w<-1e6)return;vec4 now=texelFetch(texP,ivec2(4,obj),0);lit=now.x;
  // people and cyclists: arms and legs swing as filmed
  p+=(now.y*vec3(BY(e.x,24),BY(e.y,0),BY(e.y,8))+now.z*vec3(BY(e.y,16),BY(e.y,24),BY(e.z,0)))*(.5/127.);
  own=p;mat3 Q=transpose(mat3(p0.xyz,p1.xyz,p2.xyz));p=Q*p+vec3(p0.w,p1.w,p2.w);R=Q*R;Qn=Q;paint=texelFetch(texP,ivec2(3,obj),0);}
 vec4 world=modelMatrix*vec4(p,1.);vec4 c=viewMatrix*world;float d=-c.z;if(d<.12)return;
 vec4 clip=projectionMatrix*c;float edge=1.35*clip.w;if(abs(clip.x)>edge||abs(clip.y)>edge)return;
 // where the clean street lies (real-street.js), the points of the filmed ground go
 if(obj==0&&(many&128)!=0&&clean>0.){col.a*=1.-clean;if(col.a<.004)return;}
 if(obj==0&&bares>0){col.a*=1.-openRoad(world.xyz);if(col.a<.004)return;}
 // streets that the film never entered: what stands there shows only from inside, and what the film saw of them from far away only from outside
 if(obj==0&&gate>0){col.a*=(many&64)!=0?1.-open[gate]:open[gate];if(col.a<.004)return;}
 // a filmed point can be wrong seen from a side the film never saw, and an imagined one seen from where another picture took over (real/growgl.py)
 if(obj==0&&((e.w>>24u)>0u||(e.z>>24u)>0u)){vec3 to=transpose(M)*(eye-world.xyz);float far=length(to);if((e.w>>24u)>0u){float cone=(float(e.w>>24u)-1.)/254.*3.14159265;vec3 aim=vec3(BY(e.w,0),BY(e.w,8),BY(e.w,16));cone-=leave.x;col.a*=1.-smoothstep(cone-.0698,cone+.0698,acos(clamp(dot(to,aim)/max(far*length(aim),1e-6),-1.,1.)));if(leave.y>0.)col.a*=smoothstep(leave.y*.8,leave.y*1.05,far);}
  if((e.z>>24u)>0u){float n=.25*exp2((float(e.z>>24u)-1.)/24.);col.a*=n>30.?smoothstep(.985,1.,far/n):n>8.?smoothstep(.96,1.03,far/n):smoothstep(.85,1.1,far/n);}if(col.a<.004)return;}
 mat3 L=mat3(viewMatrix)*M*R;mat3 LS=mat3(L[0]*S.x,L[1]*S.y,L[2]*S.z);mat3 cov=LS*transpose(LS);
 // projection of the ellipsoid (first order)
 float iz=1./d;vec3 j0=vec3(focal.x*iz,0.,focal.x*c.x*iz*iz),j1=vec3(0.,focal.y*iz,focal.y*c.y*iz*iz);vec3 k0=cov*j0,k1=cov*j1;
 float A0=dot(j0,k0),D0=dot(j1,k1),B0=dot(j0,k1);
 // smoothing of points smaller than a pixel keeps their brightness
 float da=A0*D0-B0*B0,A1=A0+.3,D1=D0+.3,db=A1*D1-B0*B0;float al=col.a*sqrt(clamp(da/max(db,1e-9),0.,1.));
 if(al<.004)return;
 float mid=.5*(A1+D1),rad=length(vec2(.5*(A1-D1),B0)),l1=mid+rad,l2=max(mid-rad,.08);if(l1>1.6e7)return;
 vec2 v1=abs(B0)<1e-6?(A1>=D1?vec2(1.,0.):vec2(0.,1.)):normalize(vec2(B0,l1-A1));float reach=min(3.,sqrt(2.*log(max(al,.0041)/.004)));
 vec2 ax=min(sqrt(l1),1400.)*v1,ay=min(sqrt(l2),1400.)*vec2(-v1.y,v1.x);at=position.xy*reach;
 vec2 px=(at.x*ax+at.y*ay)*grow;gl_Position=vec4(clip.xy+px*2./view*clip.w,clip.z,clip.w);
 vec3 rgb=col.rgb;
#ifndef PLATE
 // mirrors and the light for meshes take one rule for the whole street
 if(mixA>0.)rgb=mix(rgb,clamp((whole*vec4(rgb,1.)).rgb,0.,1.),mixA);
#endif
 // brake lights, indicators and shade of a road user change with one number
 if(obj>0&&lit!=0.)rgb+=lit*vec3(BY(e.x,0),BY(e.x,8),BY(e.x,16))/127.;
 // new paint for a real car where only the points are drawn; otherwise the fine structure does it, pixel by pixel (real-detail.js)
 if(paint.a>0.&&coarse>0.)rgb=coat(rgb,own,texelFetch(texP,ivec2(6,obj),0).xyz,texelFetch(texP,ivec2(5,obj),0).rgb,paint.rgb);
 // points of the road near the filming car (see SOFTLY)
 low=rest>0.?obj==0?1.-smoothstep(.1-rest,.2-rest,c.y):1.-smoothstep(.05-rest,.15-rest,c.y):0.; // and what a road user mirrors in the wet road, which lies below it
 vec3 dir=normalize(world.xyz-eye);
 if(shine>0.&&obj==0){ivec3 g=ivec3(e.xyz);vec3 dl=transpose(M)*dir;
  vec3 sy=vec3(BY(g.x,0),BY(g.x,8),BY(g.x,16)),sz=vec3(BY(g.x,24),BY(g.y,0),BY(g.y,8)),sx=vec3(BY(g.y,16),BY(g.y,24),BY(g.z,0));rgb+=shine*(-dl.y*sy+dl.z*sz-dl.x*sx)*(.4886025/127.);}
#ifdef PLATE
 where=vec2(d,float(obj)/255.);wetGround=0.;tint=vec4(max(rgb,0.),al);
#ifdef LAMP
 vec4 lm=texelFetch(lampT,t,0);turnN=vec3(0.);if(lm.x+lm.y>0.){vec2 e2=(lm.xy*255.-1.)/127.-1.;vec3 n3=vec3(e2,1.-abs(e2.x)-abs(e2.y));if(n3.z<0.)n3.xy=(1.-abs(n3.yx))*vec2(n3.x>=0.?1.:-1.,n3.y>=0.?1.:-1.);turnN=M*(Qn*normalize(n3));}
 seeE=vec3(lm.z,lm.w,kind==1?1.:0.);r0=vec3(1.,0.,0.);r1=r0.yxy;r2=r0.yyx;r3=vec3(0.);
 if(hasRule>0){uint rg=texelFetch(ruleT,t,0).r;int ri=int(rg&0x3ffffffu);ivec2 ra=ivec2((ri%512)*3,ri/512);vec4 k0=texelFetch(rules,ra,0),k1=texelFetch(rules,ra+ivec2(1,0),0),k2=texelFetch(rules,ra+ivec2(2,0),0);r0=k0.xyz;r1=vec3(k0.w,k1.xy);r2=vec3(k1.zw,k2.x);r3=k2.yzw+glowing*float(rg>>26)/63.*vec3(1.,.70,.36);}
#endif
 return;
#endif
 rgb=max(rgb*gain+lift,0.);
 vec3 N=M*R*(S.x<S.y?(S.x<S.z?vec3(1.,0.,0.):vec3(0.,0.,1.)):(S.y<S.z?vec3(0.,1.,0.):vec3(0.,0.,1.)));if(dot(N,dir)>0.)N=-N;
 // cars that TaniWorld adds darken the ground below them
 if(kind==1||obj==0){float dark=0.;for(int i=0;i<carCount;i++){vec4 k=cars[i];vec2 o=world.xz-k.xy;if(dot(o,o)>90.)continue;float up=world.y-carSize[i].z;if(up>.35||up<-.6)continue;vec2 l=vec2(abs(dot(o,vec2(k.w,k.z))),abs(dot(o,vec2(k.z,-k.w))));vec2 e2=l-carSize[i].xy;float s=length(max(e2,0.))+min(max(e2.x,e2.y),0.);dark=max(dark,carSize[i].w*smoothstep(.55,-.35,s));}rgb*=1.-dark;}
 if(wetness>0.&&kind==1)rgb=enc(lin(rgb)*mix(1.,.55,wetness));
 if(snow>0.){float n1=kind==1?1.:smoothstep(.45,.8,N.y);float g1=fract(sin(dot(floor(world.xz*3.),vec2(12.9898,78.233)))*43758.5453);rgb=mix(rgb,vec3(.86,.89,.93)*(.92+.08*g1),snow*n1*(kind==1?.72+.2*g1:.85));}
 if(lightCount>0){vec3 base=lin(rgb),sum=vec3(0.);for(int i=0;i<lightCount;i++){vec3 o=lights[i].xyz-world.xyz;float d2=dot(o,o);if(d2>lights[i].w*lights[i].w)continue;vec3 l=o*inversesqrt(d2);float cone=smoothstep(lightDir[i].w,mix(lightDir[i].w,1.,.55),dot(-l,lightDir[i].xyz));if(lightDir[i].w<-1.)cone=1.;float n2=kind==1?max(l.y,0.)*1.+.12:abs(dot(N,l))*.65+.35;float fade=1.-d2/(lights[i].w*lights[i].w);sum+=lightHue[i]*(cone*n2*fade*fade/(d2+1.));}rgb=enc(base+sum*(base+.02)*3.);}
 if(haze.w>0.)rgb=mix(rgb,haze.rgb,1.-exp(-haze.w*length(world.xyz-eye)));
 wetGround=kind==1?wetness*(.25+.75*pow(1.-clamp(-dir.y,0.,1.),3.)):0.;tint=vec4(rgb,al);}`,
  fragmentShader:`precision highp float;in vec4 tint;in vec2 at;in float wetGround,low;uniform vec2 view,focal;
${SOFTLY}
#ifdef PLATE
in vec2 where;layout(location=0) out vec4 colour;layout(location=1) out vec4 place;
#ifdef LAMP
in vec3 r0,r1,r2,r3,turnN,seeE;layout(location=2) out vec4 o2;layout(location=3) out vec4 o3;layout(location=4) out vec4 o4;layout(location=5) out vec4 o5;layout(location=6) out vec4 o6;layout(location=7) out vec4 o7;
#endif
void main(){float q=dot(at,at);float a=tint.a*exp(-.5*q)*softly();if(a<.0035)discard;colour=vec4(tint.rgb*a,a);place=vec4(where.x*a,where.y>.001?a:0.,where.y*a,a);
#ifdef LAMP
 o2=vec4(r0*a,a);o3=vec4(r1*a,a);o4=vec4(r2*a,a);o5=vec4(r3*a,a);o6=vec4(turnN*a,a);o7=vec4(seeE*a,a);
#endif
}
#else
out vec4 colour;uniform float linear;uniform sampler2D mirror;uniform float ripple;
void main(){float q=dot(at,at);float a=tint.a*exp(-.5*q)*softly();if(a<.0035)discard;vec3 c=tint.rgb;
 if(wetGround>.01){vec2 s=gl_FragCoord.xy/view;vec3 m=textureLod(mirror,vec2(s.x,1.-s.y)+ripple*vec2(sin(gl_FragCoord.y*.9),sin(gl_FragCoord.x*.23+gl_FragCoord.y*.61))*.0015,1.5).rgb;m=mix(m*12.92,1.055*pow(max(m,0.),vec3(1./2.4))-.055,step(.0031308,m));c=mix(c,m,wetGround*.62);}if(linear>.5)c=mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));colour=vec4(c*a,a);}
#endif`})
 let still=null;const cA=new T.Vector3,cB=new T.Vector3,resting=cam=>{U.rest.value=still&&cA.setFromMatrixPosition(still.cam.matrixWorld).distanceTo(U.eye.value)<.05&&cA.setFromMatrixColumn(still.cam.matrixWorld,2).dot(cB.setFromMatrixColumn(cam.matrixWorld,2))>.999?still.up:0}
 const doors=()=>{const g=world.head.gates;if(!g?.length)return;const e=v4.copy(U.eye.value).applyMatrix4(inv2.copy(mesh.matrixWorld).invert());g.forEach((q,i)=>U.open.value[i+1]=opening(q,e.x,e.z))},v4=new T.Vector3,inv2=new T.Matrix4
 const mesh=new T.Mesh(geometry,material);mesh.frustumCulled=false;mesh.renderOrder=-5;mesh.name='real-world'
 const v2=new T.Vector2,v3=new T.Vector3,sizeOf=()=>{const t=renderer.getRenderTarget();if(t)return v2.set(t.width,t.height);const v=renderer.getCurrentViewport(new T.Vector4);return v2.set(v.z,v.w)}
 mesh.onBeforeRender=(r,s,cam)=>{const v=sizeOf();U.view.value.copy(v);U.focal.value.set(cam.projectionMatrix.elements[0]*v.x/2,cam.projectionMatrix.elements[5]*v.y/2);cam.getWorldPosition(U.eye.value);doors();resting(cam);U.linear.value=r.getRenderTarget()&&!mesh.userData.encoded?1:0;material.uniformsNeedUpdate=true}
 /** The same points for the plate: filmed colour, distance and road user. */
 const twin=(lamp=false)=>{if(lamp)prepareLight();const m=material.clone();m.uniforms=U;m.defines=lamp?{PLATE:1,LAMP:1}:{PLATE:1};m.name='real-plate';m.depthTest=true;m.depthWrite=false;const q=new T.Mesh(geometry,m);q.frustumCulled=false;q.onBeforeRender=(r,s,cam)=>{const v=sizeOf();U.view.value.copy(v);U.focal.value.set(cam.projectionMatrix.elements[0]*v.x/2,cam.projectionMatrix.elements[5]*v.y/2);cam.getWorldPosition(U.eye.value);doors();resting(cam);m.uniformsNeedUpdate=true};return q}
 // ---- order
 const worker=new Worker(new URL('./real-sort.js',import.meta.url),{type:'module'});const gates=world.head.gates??[],limits=aim?{aim,range,kind,gates}:null;worker.postMessage({points,objects:object,limits});let busy=false,spare=null,waiting=[],last=new T.Vector3(1e9,0,0),ready=0,moved=true,keyNow=null,exact=0,fast=null,took=0,native=false;const upload=live=>{order.clearUpdateRanges();order.addUpdateRange(0,max(1,live));order.needsUpdate=true;geometry.instanceCount=live}
 worker.onmessage=({data:m})=>{busy=false;if(exact){spare=m.out;for(const w of waiting.splice(0))w();return}const old=order.array;order.array=m.out;upload(m.live);took=m.ms;native=m.fast;spare=old;ready++;for(const w of waiting.splice(0))w()}
 const inv=new T.Matrix4
 function sort(eye,force=false){
  if(busy)return false
  inv.copy(mesh.matrixWorld).invert();v3.copy(eye).applyMatrix4(inv);if(!force&&!moved&&v3.distanceToSquared(last)<.0025)return false
  last.copy(v3);moved=false;busy=true;const out=spare&&spare.length===n?spare:new Uint32Array(n);spare=null;worker.postMessage({eye:v3.toArray(),pose:flat.slice(),out},[out.buffer]);return true
 }
 const settle=eye=>new Promise(done=>{const go=()=>{last.set(1e9,0,0);sort(eye,true);waiting.push(done)};busy?waiting.push(go):go()})
 /** Order for this eye at once, for pictures that are kept (sensors, films). */
 let everything=false // for comparison pictures: also the points that their limits hide from this eye
 function sortExact(eye){inv.copy(mesh.matrixWorld).invert();v3.copy(eye).applyMatrix4(inv);if(!moved&&ready&&v3.distanceToSquared(last)<1e-6)return;last.copy(v3);moved=false;if(fast===null){fast=0;fastOrder(points,object,n,limits).then(f=>fast=f??0)}let live;if(fast&&!everything){live=fast.sort(v3.toArray(),flat);order.array.set(fast.list())}else live=sortNow(points,object,n,v3.toArray(),flat,order.array,keyNow??=new Uint16Array(n),null,-1e9,everything?null:limits);upload(live);ready++}
 /** Paint of a car: colour 0-1, or null for the filmed one; size: length, width, height; tone: the body as the film shows it. */
 function paint(i,c,size=[4.5,1.8,1.5],tone=[.4,.4,.4]){const q=i*28+12,v=c?[...c,1]:[0,0,0,0];if(v.some((x,a)=>pose[q+a]!==x)){pose.set(v,q);if(c)pose.set([...tone,1,...size,0],i*28+20);texP.needsUpdate=true}}
 /** The learned light number of a road user (0 is the mean of the film). */
 function lit(i,v,a=0,b=0){const q=i*28+16;if(Math.abs(pose[q]-v)+Math.abs(pose[q+1]-a)+Math.abs(pose[q+2]-b)>1e-3){pose[q]=v;pose[q+1]=a;pose[q+2]=b;texP.needsUpdate=true}}
 /** Place of an object: column vectors right, up, back and position in the space of the world, or null to hide it. */
 function place(i,m){
  const q=i*28,g=i*12;if(!m){if(pose[q+3]>-1e6){pose[q+3]=-1e7;flat[g+9]=-1e7;texP.needsUpdate=true;moved=true}return}
  const e=m.elements;for(let a=0;a<3;a++){for(let b=0;b<3;b++)pose[q+a*4+b]=flat[g+a*3+b]=e[b*4+a];pose[q+a*4+3]=flat[g+9+a]=e[12+a]}texP.needsUpdate=true;moved=true
 }
 for(let i=1;i<256;i++)place(i,null)
 return {mesh,twin,uniforms:U,set everything(q){everything=!!q;moved=true},set still(q){still=q},sort,sortExact,settle,place,paint,lit,world,set exact(v){exact=v?1:0},get ready(){return ready>0},get sorting(){return {ms:took,native,drawn:geometry.instanceCount,points:n}},/** One rule for the whole street, for mirrors (12 numbers, strength). */
  /** Marks the points of the ground: test(x, y, z) of every fixed point. They go where the clean street takes over. */
  grounded(test){const u=new Uint8Array(C.buffer);let k=0;for(let i=0;i<n;i++)if(object[i]===0&&test(points[i*3],points[i*3+1],points[i*3+2],Math.exp(max(size[i*3],size[i*3+1],size[i*3+2])/255*14-9))){u[i*16+9]|=128;k++}texC.needsUpdate=true;return k},
  rule(m,k){U.mixA.value=m?k:0;if(m)U.whole.value.set(m[0],m[3],m[6],m[9],m[1],m[4],m[7],m[10],m[2],m[5],m[8],m[11],0,0,0,1)},dispose(){worker.terminate();for(const t of [texA,texB,texC,texP,blank,lampT,ruleT])t?.dispose();geometry.dispose();material.dispose()}}
}
