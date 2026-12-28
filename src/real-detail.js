// Fine structure of a filmed street. The 3D world keeps shape and light; what it misses in every film picture (film minus drawn picture) is stored in
// detail.bin. While driving, the missing part of the nearest film pictures is laid on the surfaces: every pixel knows its distance and its road user,
// so its place in those pictures is known, and a depth map of each picture tells whether the film saw this place or something in front of it.
import * as T from 'three'
import {recorded} from './real-world.js'
import {COAT,SHAPE,onCar} from './real-splats.js'
const {min,max,abs,hypot,log}=Math,SLOTS=6,NEAR=.5,SPAN=log(400)
/** Distance at which a view meets the measured road, or a large number (needs the picture `road` and `field`). Newton steps with the slope of the road: where it climbs about as fast as the view sinks, plain repetition never settles. */
export const MEET=`float meet(vec3 E,vec3 v,float d){if(v.y>-.012)return 1e9;float s=d;for(int i=0;i<6;i++){vec3 X=E+v*s;vec2 q=vec2(X.x-field.x,field.y-X.z)/field.z;if(q.x<.5||q.y<.5||q.x>float(textureSize(road,0).x)-1.5||q.y>float(textureSize(road,0).y)-1.5)return 1e9;ivec2 a=ivec2(floor(q));vec2 f=q-vec2(a);vec2 h0=texelFetch(road,a,0).xy,h1=texelFetch(road,a+ivec2(1,0),0).xy,h2=texelFetch(road,a+ivec2(0,1),0).xy,h3=texelFetch(road,a+ivec2(1,1),0).xy;if(min(min(h0.y,h1.y),min(h2.y,h3.y))<.5)return 1e9;
 float h=mix(mix(h0.x,h1.x,f.x),mix(h2.x,h3.x,f.x),f.y),climb=(mix(h1.x-h0.x,h3.x-h2.x,f.y)*v.x-mix(h2.x-h0.x,h3.x-h1.x,f.x)*v.z)/field.z,n=clamp(s-(E.y+v.y*s-h)/min(v.y-climb,-.006),s*.6,s*1.6);bool there=abs(n-s)<.002*s;s=n;if(s<.3||s>400.)return 1e9;if(there)break;}return s;}`
/** Header, picture and depth map of every film picture; the pictures stay packed until they are needed. */
/** Where a view from E along v (depth 1) meets the measured road, starting at distance r: the distance, or 1e9 when there is none. The same search as MEET. */
export function meetRoad(land,E,v,r){
 for(let i=0;i<6&&r<400;i++){const X=E[0]+v[0]*r,Z=E[2]+v[2]*r;if(!land.kind(X,Z))return 1e9;const h=land.height(X,Z),climb=(land.height(X+v[0]*.1,Z+v[2]*.1)-h)/.1,n=Math.min(r*1.6,Math.max(r*.6,r-(E[1]+v[1]*r-h)/Math.min(v[1]-climb,-.006))),there=Math.abs(n-r)<.002*r;r=n;if(r<.3)return 1e9;if(there)break}
 return r}
/** The same rule in JavaScript, for real/plates.mjs and real/data.mjs: (raw number, eye, view, distance) to the number of the road user. */
export function whose(users){
 const O=new T.Vector3(),W=new T.Vector3(),one=new T.Vector3(1,1,1),list=users.map(a=>({...a,inv:new T.Matrix4().compose(new T.Vector3(a.x,a.y,a.z),new T.Quaternion().setFromEuler(new T.Euler(a.pitch??0,-a.h,0)),one).invert()})),at=new Map(list.map(a=>[a.n,a]))
 const misfit=(a,E,v,d)=>{if(!a)return 1e9;O.fromArray(E).applyMatrix4(a.inv);W.fromArray(v).transformDirection(a.inv);const s=Math.hypot(...v),[L,B,H]=a.size,t=onCar([O.x,O.y,O.z],[W.x*s,W.y*s,W.z*s],a.size,a.plain);if(t<1e8)return Math.abs(t-d)*s
  const X=O.addScaledVector(W,d*s);return .9+2*Math.hypot(Math.max(Math.abs(X.x)-B/2,0),Math.max(Math.abs(X.y-H/2)-H/2,0),Math.max(Math.abs(X.z)-L/2,0))}
 return (raw,E,v,d)=>{const id=Math.round(raw);if(misfit(at.get(id),E,v,d)<(Math.abs(raw-id)<.06?6:1.2+.05*d))return id;let low=2.5,best=id;for(const a of list){const f=misfit(a,E,v,d);if(f<low){low=f;best=a.n}}return best}
}
/** A car that the camera passes shows sides which no training could learn. In the exact replay it is carried: the film pixels of the car travel on its simple shape (a little larger, so that its whole outline fits). Returns (eye, view, distance behind it) to [number, distance] or null. */
export const GROW=[[1.04,1.04,1.02],[1.1,1.3,1.1]]
/** An oncoming vehicle in its last metres: it is gone after half a second, stands at the border of the picture, and no training could learn its side. a: road user (l: its length), e: own car {x,z,h}. */
export const passing=(a,e,more=0)=>!/person|bike/.test(a.label??a.kind??'')&&Math.cos(a.h-e.h)<-.5&&Math.hypot(a.x-e.x-1.7*Math.sin(e.h),a.z-e.z+1.7*Math.cos(e.h))<5+2*a.l+more
export function riding(users){
 const one=new T.Vector3(1,1,1),O=new T.Vector3(),W=new T.Vector3(),list=users.filter(a=>a.carry).map(a=>({...a,inv:new T.Matrix4().compose(new T.Vector3(a.x,a.y,a.z),new T.Quaternion().setFromEuler(new T.Euler(a.pitch??0,-a.h,0)),one).invert()}))
 return (E,v,d)=>{let best=null;for(const a of list){O.fromArray(E).applyMatrix4(a.inv);W.fromArray(v).transformDirection(a.inv);const s=Math.hypot(...v),e=[O.x,O.y,O.z],w=[W.x*s,W.y*s,W.z*s];let t=onCar(e,w,a.size.map((l,i)=>l*GROW[0][i]));if(t>1e8)t=onCar(e,w,a.size.map((l,i)=>l*GROW[1][i]),true);if(t<(best?.[1]??d))best=[a.n,t]}return best}
}
export function parseDetail(buf){
 const d=new DataView(buf);if(d.getUint32(0,true)!==0x31445254)throw Error('Not a detail file')
 const l=d.getUint32(4,true),head=JSON.parse(new TextDecoder().decode(new Uint8Array(buf,8,l))),base=8+l
 return {...head,part:([o,n])=>new Uint8Array(buf,base+o,n)}
}
/** The film pictures for an eye: two around it on the filmed way, and earlier ones for what already left the picture. Returns [{i, w}], w: weight 0 to 1. */
export function choose(items,x,y,z,fx,fz,t=null){
 let best=-1,cost=1e9;for(let i=0;i<items.length;i++){const q=items[i],c=hypot(q.x-x,q.y-y,q.z-z)+5*(1-(q.fx*fx+q.fz*fz))+(t==null?0:.02*abs(q.t-t));if(c<cost){cost=c;best=i}}
 if(best<0||cost>14)return []
 let a=best,b=best,u=0
 if(t!=null&&hypot(items[best].x-x,items[best].z-z)<1.6){
  // replay: the pictures before and after this moment
  a=0;while(a<items.length-2&&items[a+1].t<=t)a++;b=min(a+1,items.length-1);u=b>a?max(0,min(1,(t-items[a].t)/(items[b].t-items[a].t))):0
 }else{
  const q=items[best],s=(x-q.x)*q.fx+(z-q.z)*q.fz,near=(from,step)=>{for(let i=from+step;i>=0&&i<items.length;i+=step)if(hypot(items[i].x-q.x,items[i].z-q.z)>.25)return i;return -1}
  const o=near(best,s>0?1:-1);if(o>=0){const L=hypot(items[o].x-q.x,items[o].z-q.z),k=max(0,min(1,abs(s)/L));a=min(best,o);b=max(best,o);u=a===best?k:1-k}
 }
 const out=[{i:a,w:1-u}];if(b!==a)out.push({i:b,w:u})
 // 3, 7, 14 and 24 m further back
 let i=a;for(const back of [3,10]){while(i>0&&hypot(items[i].x-items[a].x,items[i].z-items[a].z)<back)i--;if(i<=0&&hypot(items[0].x-items[a].x,items[0].z-items[a].z)<back*.7)break;if(!out.some(o=>o.i===i))out.push({i,w:.012})}
 return out
}
/** Painted views (places the film never had) near an eye; the weights change without a jump while driving. */
export function chooseExtra(items,x,y,z,fx,fz,most=2){
 const l=[];items.forEach((q,i)=>{const c=hypot(q.x-x,q.y-y,q.z-z)+7*(1-(q.fx*fx+q.fz*fz));if(c<11)l.push({i,v:(1-c/11)**2})});l.sort((a,b)=>b.v-a.v);const rest=l[most]?.v??0;return l.slice(0,most).map(q=>({i:q.i,w:.12*(q.v-rest)+1e-5}))
}
/** Height of the measured road and where it is known, as a picture for the card. */
export function roadOf(real){const g=real.scene.ground,n=g.nx*g.ny,a=new Float32Array(n*4);for(let i=0;i<n;i++){a[i*4]=real.H[i]/500;a[i*4+1]=real.kind[i]?1:0;a[i*4+2]=real.paved?.[i]?1:0}const t=new T.DataTexture(a,g.nx,g.ny,T.RGBAFormat,T.FloatType);t.internalFormat='RGBA32F';t.minFilter=t.magFilter=T.NearestFilter;t.needsUpdate=true;return t}
/** Filmed colour, distance and road user of every pixel for an eye. */
export function realPlate(renderer,splat){
 let plate=null;const scene=new T.Scene,twin=splat.twin();scene.add(twin);let bodies=null
 function draw(cam,W,H){
  if(!plate||plate.width!==W||plate.height!==H){plate?.dispose();plate=new T.WebGLRenderTarget(W,H,{count:2,type:T.HalfFloatType,format:T.RGBAFormat,minFilter:T.NearestFilter,magFilter:T.NearestFilter})}
  const old=renderer.getRenderTarget(),clear=renderer.getClearColor(new T.Color),alpha=renderer.getClearAlpha(),tone=renderer.toneMapping,shadows=renderer.shadowMap.autoUpdate,auto=renderer.autoClear;renderer.shadowMap.autoUpdate=false;renderer.toneMapping=T.NoToneMapping;renderer.autoClear=true;renderer.setClearColor(0,0);renderer.setRenderTarget(plate);renderer.clear();renderer.render(scene,cam);renderer.setRenderTarget(old);renderer.setClearColor(clear,alpha);renderer.toneMapping=tone;renderer.shadowMap.autoUpdate=shadows;renderer.autoClear=auto;return plate
 }
 return {draw,set bodies(b){if(bodies)scene.remove(bodies);bodies=b;if(b)scene.add(b)},dispose(){plate?.dispose();twin.material.dispose()}}
}
export function realDetail(renderer,splat,real,file,origin={x:0,z:0}){
 const {w,h,mw,mh,f}=file,gl=renderer.getContext(),items=file.items.map(q=>{const m=new T.Matrix4().fromArray(q.m);return {...q,world:m,view:m.clone().invert(),x:q.m[12],y:q.m[13],z:q.m[14],fx:-q.m[8]/hypot(q.m[8],q.m[10]),fz:-q.m[10]/hypot(q.m[8],q.m[10])}})
 const film=items.filter(q=>q.t!=null),extra=items.filter(q=>q.t==null) // the file has the film first
 // ---- store on the card: one layer per film picture
 const array=(w,h,format,inner,filter)=>{const t=gl.createTexture(),old=gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY);gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.texStorage3D(gl.TEXTURE_2D_ARRAY,1,inner,w,h,SLOTS);for(const [k,v] of [[gl.TEXTURE_MIN_FILTER,filter],[gl.TEXTURE_MAG_FILTER,filter],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D_ARRAY,k,v);gl.bindTexture(gl.TEXTURE_2D_ARRAY,old);const q=new T.DataArrayTexture(null,w,h,SLOTS);q.isRenderTargetTexture=true;const p=renderer.properties.get(q);p.__webglTexture=t;p.__webglInit=true;return {t,q}}
 const pictures=array(w,h,gl.RGBA,gl.RGBA8,gl.LINEAR),soft=array(64,36,gl.RGBA,gl.RGBA8,gl.LINEAR),maps=array(mw,mh,gl.RG,gl.RG8,gl.NEAREST),cars=file.items.some(q=>q.car)?array(w,h,gl.RGBA,gl.RGBA8,gl.LINEAR):null
 const slots=Array.from({length:SLOTS},()=>({i:-1,ready:false,use:0})),cache=new Map();let clock=0,jobs=new Set()
 const inflate=async b=>new Uint8Array(await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer())
 /** Unpacks a film picture; the last 24 stay in memory. */
 function open(i){
  if(cache.has(i)){const q=cache.get(i);cache.delete(i);cache.set(i,q);return q}
  const q=items[i],blob=new Blob([file.part(q.img)],{type:'image/webp'}),o={colorSpaceConversion:'none',premultiplyAlpha:'none'}
  const job=Promise.all([createImageBitmap(blob,o),createImageBitmap(blob,{...o,resizeWidth:64,resizeHeight:36,resizeQuality:'medium'}),inflate(file.part(q.map)),q.car?createImageBitmap(new Blob([file.part(q.car)],{type:'image/webp'}),o):null]).then(([a,b,m,c])=>{job.done=[a,b,m,c];jobs.delete(job);return job.done},e=>{jobs.delete(job);cache.delete(i);throw e});jobs.add(job);cache.set(i,job)
  for(const [k,v] of cache){if(cache.size<=24)break;if(!v.done||slots.some(s=>s.i===k))continue;v.done[0].close();v.done[1].close();v.done[3]?.close();cache.delete(k)}
  return job
 }
 function upload(s,[a,b,m,c]){
  const old=gl.getParameter(gl.TEXTURE_BINDING_2D_ARRAY),flip=gl.getParameter(gl.UNPACK_FLIP_Y_WEBGL),pre=gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL),al=gl.getParameter(gl.UNPACK_ALIGNMENT);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);gl.pixelStorei(gl.UNPACK_ALIGNMENT,1);gl.bindBuffer(gl.PIXEL_UNPACK_BUFFER,null)
  const put=(t,w,h,fmt,data)=>{gl.bindTexture(gl.TEXTURE_2D_ARRAY,t);gl.texSubImage3D(gl.TEXTURE_2D_ARRAY,0,0,0,s,w,h,1,fmt,gl.UNSIGNED_BYTE,data)};put(pictures.t,w,h,gl.RGBA,a);put(soft.t,64,36,gl.RGBA,b);put(maps.t,mw,mh,gl.RG,m);if(c)put(cars.t,w,h,gl.RGBA,c)
  gl.bindTexture(gl.TEXTURE_2D_ARRAY,old);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,flip);gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,pre);gl.pixelStorei(gl.UNPACK_ALIGNMENT,al)
 }
 const plates=realPlate(renderer,splat)
 // ---- where every road user was in each film picture: matrix from now to then; then for cars in a new paint: matrix from the street to the car, paint, filmed paint, size
 const WM=SLOTS*3+6,moves=new Float32Array(256*WM*4),texM=new T.DataTexture(moves,WM,256,T.RGBAFormat,T.FloatType);texM.internalFormat='RGBA32F';texM.minFilter=texM.magFilter=T.NearestFilter;texM.needsUpdate=true
 const U={colour:{value:null},depth:{value:null},pictures:{value:pictures.q},soft:{value:soft.q},maps:{value:maps.q},moves:{value:texM},last:{value:0},moment:{value:new Float32Array(SLOTS)},carried:{value:[0,0,0,0]},cars:{value:cars?.q??null},has:{value:new Float32Array(SLOTS)},before:{value:new Float32Array(SLOTS)},road:{value:roadOf(real)},field:{value:new T.Vector4(origin.x+real.scene.ground.x0,origin.z-real.scene.ground.y0,real.scene.ground.step,0)},toWorld:{value:new T.Matrix4},open:{value:new T.Vector2},clip:{value:new T.Vector2},cam:{value:Array.from({length:SLOTS},()=>new T.Matrix4)},at:{value:Array.from({length:SLOTS},()=>new T.Vector4)},count:{value:0},lens:{value:new T.Vector4(f,file.cx,file.cy,h)},screen:{value:new T.Vector2},rim:{value:new Float32Array(file.rim??Array(33).fill(h))},gain:splat.uniforms.gain,lift:splat.uniforms.lift,haze:splat.uniforms.haze,amount:{value:1},gone:{value:Array.from({length:SLOTS*4},()=>new T.Vector4)},goneSize:{value:Array.from({length:SLOTS*4},()=>new T.Vector2)},calm:{value:0},linear:{value:0},mode:{value:0},sign:{value:1}}
 const shader={glslVersion:T.GLSL3,uniforms:U,transparent:true,depthTest:true,depthWrite:false,toneMapped:false,fog:false,vertexShader:'void main(){gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:`precision highp float;precision highp int;precision highp sampler2DArray;
uniform sampler2D colour,depth,moves,road;uniform vec4 field;uniform sampler2DArray pictures,soft,maps;uniform mat4 toWorld,cam[${SLOTS}];uniform vec4 at[${SLOTS}],lens,haze;uniform vec2 open,clip,screen;uniform float rim[33];uniform vec3 gain;uniform int count,mode,last;uniform float moment[${SLOTS}];uniform int carried[4];uniform float amount,linear,sign,calm;uniform vec4 gone[${SLOTS*4}];uniform vec2 goneSize[${SLOTS*4}];out vec4 result;
vec3 lin(vec3 c){c=max(c,0.);return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c));}
// Lowest row of the film picture above the bonnet of the filming car.
float edge(float x){float k=clamp(x/(lens.y*2.)*32.,0.,31.99);int i=int(k);return mix(rim[i],rim[i+1],k-float(i));}
// Nothing is seen behind the measured road
${MEET}
${COAT}
${SHAPE}
vec3 inCar(int k,vec4 p){return vec3(dot(texelFetch(moves,ivec2(${SLOTS*3},k),0),p),dot(texelFetch(moves,ivec2(${SLOTS*3+1},k),0),p),dot(texelFetch(moves,ivec2(${SLOTS*3+2},k),0),p));}
float misfit(int k,vec3 E,vec3 v,float d){vec4 b=texelFetch(moves,ivec2(${SLOTS*3+5},k),0);if(b.x<=0.)return 1e9;vec3 e=inCar(k,vec4(E,1.)),w=inCar(k,vec4(v,0.));float t=onCar(e,w,b.xyz,b.w>1.5);if(t<1e8)return abs(t-d)*length(v);return .9+2.*length(max(abs(e+w*d-vec3(0.,b.z*.5,0.))-vec3(b.y,b.z,b.x)*.5,0.));}
// where soft points of two road users overlap, the picture holds a mean of their numbers, often that of a third one. The one whose shape stands at the drawn distance is right (same rule: whose() below)
int whose(float raw,vec3 E,vec3 v,float d){int id=int(raw+.5),best=id;if(misfit(id,E,v,d)<(abs(raw-float(id))<.06?6.:1.2+.05*d))return id;float low=2.5;for(int k=1;k<=last;k++){float f=misfit(k,E,v,d);if(f<low){low=f;best=k;}}return best;}
void main(){
 vec2 s=gl_FragCoord.xy/screen;ivec2 pt=ivec2(s*vec2(textureSize(depth,0)));vec4 D=texelFetch(depth,pt,0);bool empty=D.w<.6||D.z<-.3*D.w;vec3 E=toWorld[3].xyz,v=mat3(toWorld)*vec3((s*2.-1.)*open,-1.);
 float d=0.;
 // where the page has only a glow of soft points before the sky, the film counts at its own moment: number 252 in its map, a place far away
 float now=0.;for(int i=0;i<count;i++)now+=moment[i];bool sky=empty&&now>0.&&mode==0;
 if(empty&&!sky)discard;bool mover=false;int id=0;float ground=0.,other=0.,far=0.;vec3 X=E;
 vec3 fine=vec3(0.),broad=vec3(0.);float wf=0.,wb=0.,top=0.,topB=0.;vec4 fresh=vec4(-1.);
 // up to two tries: what is drawn here, then its other distance. A place near the limit of the road rule can be road here and not road in the depth map of the film, or the other way round
 // One flat loop: with a loop inside a loop the compiler of the graphics driver lost every try after the first
 int go=0;for(int step_=0;step_<${SLOTS*2};step_++){int i=step_%${SLOTS};
 if(i==0){if(wf>0.)break;go++;
  if(go==1){id=sky?252:0;d=sky?190.:D.x/D.w;mover=!sky&&D.y>.5*D.w;
   if(!sky&&!mover){float g=meet(E,v,d);if(g<1e8){ground=1.-smoothstep(.05,.12,abs(d-g)/g);if(d>g*.5)other=d>g*.86?d:g;}if(d>g*.86)d=g; // soft points hang a little above the road; the same limit as in real/plates.mjs, or the depth maps disagree
   }else if(!sky)id=whose(D.z/D.y*255.,E,v,d);X=E+v*d;if(mover)fresh=texelFetch(moves,ivec2(${SLOTS*3+3},id),0);}
  else{if(other<=0.)break;X=E+v*other;}
  far=length(X-E);}
 if(i>=count)continue;
  vec3 Y0=X,Ei=at[i].xyz;
  // the shadow and the lamp light of a road user who stood here in that picture, and is somewhere else now
  if(!mover&&!sky){bool stale=false;for(int j=0;j<4;j++){vec2 b=goneSize[i*4+j];if(b.x<=0.)break;vec4 g=gone[i*4+j];vec2 q=X.xz-g.xy;float along=q.x*g.z-q.y*g.w;if(along<b.x+1.2&&along>-b.x-4.&&abs(q.x*g.w+q.y*g.z)<b.y+.6)stale=true;}if(stale)continue;}
  if(mover){vec4 a=texelFetch(moves,ivec2(i*3,id),0),b=texelFetch(moves,ivec2(i*3+1,id),0),c=texelFetch(moves,ivec2(i*3+2,id),0);if(a.w<-1e6)continue;Y0=vec3(dot(a,vec4(X,1.)),dot(b,vec4(X,1.)),dot(c,vec4(X,1.)));}
  vec3 Y=(cam[i]*vec4(Y0,1.)).xyz;float z=-Y.z;if(z<.3)continue;vec2 p=vec2(lens.y+lens.x*Y.x/z,lens.z-lens.x*Y.y/z);
  float low=edge(p.x)-p.y,e0=min(min(p.x,lens.y*2.-p.x),min(p.y,low));if(e0<=.5)continue;
  // did the film see this place? the best of the four nearest cells of its depth map
  vec2 q=p/vec2(lens.y*2.,lens.w);vec2 mp=q*vec2(${mw}.,${mh}.)-.5;ivec2 m0=ivec2(floor(mp));float seen=0.,loose=1.+12.*smoothstep(.6,.95,moment[i]); // at the moment of a film picture the eye is the same, so its place in the picture does not depend on the distance
  for(int k=0;k<4;k++){ivec2 o=clamp(m0+ivec2(k&1,k>>1),ivec2(0),ivec2(${mw-1},${mh-1}));vec2 m=texelFetch(maps,ivec3(o,i),0).xy*255.;if(m.x<.5||id==252&&moment[i]<=0.||int(m.y+.5)!=id&&!(moment[i]>0.&&m.y>252.5&&m.y<254.5&&(id==0||m.y<253.5)))continue;float dd=${NEAR}*exp((m.x-1.)/254.*${SPAN.toFixed(6)});seen=max(seen,1.-clamp(abs(z-dd)/((z*.045+.05)*loose)-1.,0.,1.));}
  // the sky: a picture of this moment without a mark says that nothing is to be corrected
  if(id==252&&seen<=0.&&moment[i]>0.){float n=max(at[i].w,.0004);wf+=n;wb+=n;top=topB=1.;}
  if(seen<=0.)continue;
  vec3 v0=normalize(mover?Y0-Ei:X-Ei);float di=length(Y0-Ei);vec3 v1=normalize(X-E);if(mover)v1=normalize(v1);float turn=mover?0.:acos(clamp(dot(v0,v1),-1.,1.));
  float good=seen*clamp(e0/8.,0.,1.)*clamp(low/90.,0.,1.)*clamp(1.-turn/.65,0.,1.)*clamp(1.35-.35*di/max(far,.1),0.,1.);if(good<=0.)continue;
  float wide=clamp(min(min(p.x,lens.y*2.-p.x),min(p.y+70.,low))/150.,.02,1.),share=max(at[i].w,.0004)/(1.+turn*far*1.2)*exp2(-12.*(1.-clamp(low/100.,0.,1.))); // the picture of this moment outweighs its neighbours by thousands: only an even fall in powers of two gives a soft change to them at its lower edge
  vec3 a=texture(pictures,vec3(q,float(i))).rgb-${(128/255).toFixed(7)},b=texture(soft,vec3(q,float(i))).rgb-${(128/255).toFixed(7)};float n=good*share*wide;
  fine+=(a-b)*n;wf+=n;top=max(top,good);n*=wide;broad+=b*n;wb+=n;topB=max(topB,good*smoothstep(0.,1.,wide));}
 if(wf<=0.&&fresh.a<=0.)discard;
 // a broad tint on the road is a reflection in the windscreen: without the windscreen only its brightness stays
 broad/=max(wb,1e-9);broad=mix(broad,vec3(dot(broad,vec3(.3,.59,.11))),calm*ground);vec3 det=wf>0.?fine/wf*top+broad*topB:vec3(0.);
 vec3 base=id==252?vec3(.85):texelFetch(colour,pt,0).rgb/max(D.w,.01);det*=amount;
 // a car in another paint: the film picture is complete here (points and fine structure), so every pixel can tell body from wheel, window and lamp.
 // The drawn distance is too rough for that (what the paint mirrors lies metres inside the car); where the view meets the shape of this car is better.
 // Deeper than the shape is a mirror image in the paint; clearly nearer is something else, for example the garden wall in front of a parked car
 if(fresh.a>0.){vec3 big=texelFetch(moves,ivec2(${SLOTS*3+5},id),0).xyz,e=inCar(id,vec4(E,1.)),w=inCar(id,vec4(v,0.)),own=e+w*d,room=max(abs(own-vec3(0.,big.z*.5,0.))-vec3(big.y,big.z,big.x)*.5,0.);float t0=onCar(e,w,big,false);
  if(t0>1e8?length(room)<.45:(d-t0)*length(v)<(abs(D.z/D.y*255.-float(id))<.06?6.:1.5+.05*far)&&(t0-d)*length(v)<.7+.02*far)det=coat(clamp(base+det,0.,1.),t0>1e8?own:e+w*t0,big,texelFetch(moves,ivec2(${SLOTS*3+4},id),0).rgb,fresh.rgb)-base;}
 if(id!=252)det*=exp(-haze.w*far);
 gl_FragDepth=clamp((clip.x/max(.02,d*.985-.04)+clip.y)*.5+.5,0.,1.);
 if(mode==0){vec3 g=det*gain;if(linear>.5){vec3 c=base*gain;result=vec4(lin(c+g)-lin(c),0.);}else result=vec4(max(g*sign,0.),0.);}
 else{vec3 r=max(base+det,.0)/max(base,.02);if(linear>.5)r=pow(r,vec3(2.2));r=clamp(r,.0,4.);result=vec4(sign>0.?max(sqrt(max(r,1.))-1.,0.):max(1.-r,0.),0.);}
}`}
 // Vehicles that are carried (passing(), riding()): nothing of them is drawn as points. Their film pixels, with their outline as alpha, lie on their simple shape and cover what is behind. What stands in front of them is not part of the outline.
 // A difference to the background, as above, would be wrong between two film pictures: the background moves on
 const cover={...shader,fragmentShader:shader.fragmentShader.slice(0,shader.fragmentShader.indexOf('void main(){'))+`uniform sampler2DArray cars;uniform vec3 lift;uniform float has[${SLOTS}],before[${SLOTS}];
bool hole(vec2 p,int i){vec2 size=vec2(lens.y*2.,lens.w);int n=0;if(abs(texture(cars,vec3(p/size,float(i))).a-.25)>.07)return false;for(int k=0;k<4;k++){vec2 o=k<2?vec2(float(k)*8.-4.,0.):vec2(0.,float(k)*8.-20.);if(abs(texture(cars,vec3((p+o)/size,float(i))).a-.25)<.07)n++;}return n>2;}   // the soft outline of the vehicle has this value, too, but only as a thin line
void main(){
 vec2 s=gl_FragCoord.xy/screen;vec3 E=toWorld[3].xyz,v=mat3(toWorld)*vec3((s*2.-1.)*open,-1.);
 int ride=0;float d=1e9;for(int k=0;k<4;k++){int j=carried[k];if(j==0)break;vec3 big=texelFetch(moves,ivec2(${SLOTS*3+5},j),0).xyz,e=inCar(j,vec4(E,1.)),w=inCar(j,vec4(v,0.));float t=onCar(e,w,big*vec3(${GROW[0].map(v=>v.toFixed(3)).join()}),false);if(t>1e8)t=onCar(e,w,big*vec3(${GROW[1].map(v=>v.toFixed(3)).join()}),true);if(t<d){d=t;ride=j;}}
 if(ride==0)discard;
 vec3 X=E+v*d,own=inCar(ride,vec4(X,1.));vec4 sum=vec4(0.);float all_=0.;
 for(int i=0;i<count;i++){float k=moment[i];if(k<=0.)continue;k*=k;k*=k; // the nearest film picture, nearly alone: two of them would show the car twice
  vec4 a=texelFetch(moves,ivec2(i*3,ride),0),b=texelFetch(moves,ivec2(i*3+1,ride),0),c=texelFetch(moves,ivec2(i*3+2,ride),0);if(a.w<-1e6)continue;
  vec3 Y=(cam[i]*vec4(dot(a,vec4(X,1.)),dot(b,vec4(X,1.)),dot(c,vec4(X,1.)),1.)).xyz;float z=-Y.z;if(z<.3)continue;all_+=k;
  vec2 p=vec2(lens.y+lens.x*Y.x/z,lens.z-lens.x*Y.y/z);p.x=clamp(p.x,20.,lens.y*2.-28.);float end=edge(p.x)-4.;if(p.y>end){if(own.y<.24)continue;p.y=end;}
  if(has[i]<=0.)continue;vec2 size=vec2(lens.y*2.,lens.w);
  // something of the street stands in front of it, a sign for example (alpha .25): it has a distance of its own and moves in another way
  if(before[i]>0.){vec3 e=(cam[i]*vec4(E,1.)).xyz,w=mat3(cam[i])*v,S=e+w*((-before[i]-e.z)/w.z);vec2 r=vec2(lens.y-lens.x*S.x/S.z,lens.z+lens.x*S.y/S.z);if(hole(r,i)){sum+=vec4(texture(cars,vec3(r/size,float(i))).rgb,1.)*k;continue;}}
  vec4 q=texture(cars,vec3(p/size,float(i)));
  // what the sign hid in that picture: the colour of the vehicle around it
  if(before[i]>0.&&hole(p,i)){vec4 f=vec4(0.);for(int j=0;j<24;j++){float g=float(j)*2.4,r=12.+5.*float(j);vec4 o=texture(cars,vec3((p+vec2(cos(g),sin(g))*r)/size,float(i)));if(o.a>.5)f+=vec4(o.rgb,1.)/r;}q=f.a>0.?vec4(f.rgb/f.a,1.):vec4(0.);}
  sum+=vec4(q.rgb*q.a,q.a)*k;}
 if(sum.a<.02*all_||all_<=0.)discard;
 vec3 c=max(sum.rgb/sum.a*gain+lift,0.);gl_FragDepth=clamp((clip.x/max(.02,d*.985-.04)+clip.y)*.5+.5,0.,1.);result=vec4(linear>.5?lin(c):c,sum.a/all_);
}`}
 const group=new T.Group();group.name='real-detail';const tri=new T.BufferGeometry;tri.setAttribute('position',new T.BufferAttribute(new Float32Array([-1,-1,0,3,-1,0,-1,3,0]),3))
 // passes: brighter, brighter again (only for looks), darker
 const pass=(n,sign)=>{const m=new T.ShaderMaterial({...shader,name:'real-detail-'+n,blending:T.CustomBlending}),q=new T.Mesh(tri,m);m.uniforms={...U,sign:{value:sign}};q.frustumCulled=false;q.renderOrder=-4+n*.1;group.add(q);return q}
 const [plus,plus2,minus]=[pass(0,1),pass(1,1),pass(2,-1)],over=new T.Mesh(tri,new T.ShaderMaterial({...cover,name:'real-detail-cars',blending:T.CustomBlending,blendSrc:T.SrcAlphaFactor,blendDst:T.OneMinusSrcAlphaFactor,blendSrcAlpha:T.ZeroFactor,blendDstAlpha:T.OneFactor}));over.material.uniforms={...U,sign:{value:1}};over.frustumCulled=false;over.renderOrder=-3.6;group.add(over)
 for(const q of [plus,plus2,minus,over])q.onBeforeRender=(r,s,cam)=>{const t=r.getRenderTarget(),v=r.getCurrentViewport(new T.Vector4);U.screen.value.set(t?t.width:v.z,t?t.height:v.w);U.linear.value=t&&!group.userData.encoded?1:0;q.material.uniformsNeedUpdate=true}
 const blend=(m,eq,src,dst)=>{if(m.blendEquation!==eq||m.blendSrc!==src||m.blendDst!==dst){m.blendEquation=eq;m.blendSrc=src;m.blendDst=dst;m.needsUpdate=true}}
 const P=new T.Vector3,F=new T.Vector3,A=new T.Matrix4,B=new T.Matrix4,Qt=new T.Quaternion,Eu=new T.Euler(0,0,0,'YXZ'),one=new T.Vector3(1,1,1);let wanted=[],state={actors:[],t:0,replay:true,style:0}
 const matrix=(m,x,y,z,h,p)=>m.compose(P.set(x,y,z),Qt.setFromEuler(Eu.set(p??0,-h,0)),one)
 /** Road users of this moment: [{n, x, y, z, h, pitch, size, plain, actor, painted: {paint, was} or nothing, soft}] , film time, replay or not, strength of another look. */
 function set(s){state=s}
 function select(cam){cam.updateMatrixWorld();const e=cam.matrixWorld.elements,L=hypot(e[8],e[10])||1;const a=[e[12],e[13],e[14],-e[8]/L,-e[10]/L];return [...choose(film,...a,state.replay?state.t:null),...chooseExtra(extra,...a).map(q=>({i:q.i+film.length,w:q.w}))].slice(0,SLOTS)}
 function fill(list,now=false){
  clock++;for(const q of list){const s=slots.find(s=>s.i===q.i);if(s)s.use=clock}
  for(const q of list){if(slots.some(s=>s.i===q.i))continue;const job=open(q.i);if(!job.done)continue;const s=slots.reduce((a,b)=>b.use<a.use?b:a);if(s.use===clock)continue;s.i=q.i;s.use=clock;s.ready=true;upload(slots.indexOf(s),job.done)}
 }
 /** Prepares the plate and the pictures for this eye; false when the film has nothing to say here. */
 function before(cam,W,H,exact=false,given=null){
  group.visible=false;const fresh=state.actors.some(a=>a.painted);if(!U.amount.value&&!fresh)return false;const list=select(cam);wanted=list;if(!list.length&&!fresh)return false;fill(list)
  // the next pictures of the way are unpacked early
  if(!exact&&list.length){const a=list[Math.min(1,list.length-1)].i;if(a<film.length)for(let k=1;k<=3;k++)if(a+k<film.length)open(a+k)}
  const live=list.map(q=>({q,s:slots.findIndex(s=>s.i===q.i&&s.ready)})).filter(o=>o.s>=0);if(!live.length&&!fresh)return false
  const K=exact?1:.67,plate=given??plates.draw(cam,Math.round(W*K),Math.round(H*K)),old=given?null:renderer.getRenderTarget()
  U.colour.value=plate.textures[0];U.depth.value=plate.textures[1];U.toWorld.value.copy(cam.matrixWorld);const e=cam.projectionMatrix.elements;U.open.value.set(1/e[0],1/e[5]);U.clip.value.set(e[14],-e[10])
  // the store has a fixed order; pictures that are not wanted get no weight
  U.count.value=SLOTS;for(let i=0;i<SLOTS;i++){const o=live.find(o=>o.s===i),it=o&&items[o.q.i];if(o){U.cam.value[i].copy(it.view);U.at.value[i].set(it.x,it.y,it.z,o.q.w)}else{U.cam.value[i].set(0,0,0,0,0,0,0,0,0,0,0,1,0,0,0,1);U.at.value[i].set(0,0,0,0)}}
  for(let i=0;i<SLOTS;i++){const o=live.find(o=>o.s===i),t=o&&items[o.q.i].t;U.has.value[i]=o&&items[o.q.i].car?1:0;U.before.value[i]=o&&items[o.q.i].front||0;U.moment.value[i]=state.pure&&t!=null?Math.max(0,1-abs(t-state.t)/.12):0}
  moves.fill(-1e7);for(const a of state.actors){matrix(B,a.x,a.y,a.z,a.h,a.pitch).invert();for(const o of live){const t=items[o.q.i].t,r=t==null?null:recorded(a.actor,t,true);if(!r||a.soft&&abs(t-state.t)>.22)continue;matrix(A,r.x,r.y,r.z,r.h,r.pitch??a.actor.p??0).multiply(B);const m=A.elements,k=(a.n*WM+o.s*3)*4;for(let j=0;j<3;j++)for(let c=0;c<4;c++)moves[k+j*4+c]=m[c*4+j]}
   const k=(a.n*WM+SLOTS*3)*4,m=B.elements;for(let j=0;j<3;j++)for(let c=0;c<4;c++)moves[k+j*4+c]=m[c*4+j];moves.set([...(a.painted?.paint??[0,0,0]),a.painted?1:0,...(a.painted?.was??[0,0,0]),1,...a.size,a.plain?2:1],k+12)}U.last.value=Math.max(0,...state.actors.map(a=>a.n));{const c=state.actors.filter(a=>a.carry).map(a=>a.n);for(let i=0;i<4;i++)U.carried.value[i]=c[i]??0}texM.needsUpdate=true
  // Road users of the film who are not where that picture shows them: in a replay those who were taken away, otherwise all who move
  {const here=new Set(state.actors.map(a=>a.n));for(const s of U.goneSize.value)s.set(0,0)
   for(const o of live){const t=items[o.q.i].t;if(t==null)continue;const near=[];for(const a of real.scene.actors){if(!a.path||a.kind==='person'||state.replay&&(here.has(a.n)||!recorded(a,state.t)))continue;const r=recorded(a,t,true);if(!r)continue;const g=hypot(r.x-cam.matrixWorld.elements[12],r.z-cam.matrixWorld.elements[14]);if(g<60)near.push([g,a,r])}
    near.sort((a,b)=>a[0]-b[0]).slice(0,4).forEach(([,a,r],j)=>{U.gone.value[o.s*4+j].set(r.x,r.z,Math.sin(r.h),Math.cos(r.h));U.goneSize.value[o.s*4+j].set(a.size[0]/2,a.size[1]/2)})}}
  const looks=state.style>.001;U.mode.value=looks?1:0;const signed=!!old&&!looks
  // sum of light in a floating point picture, otherwise brighter and darker one after the other
  if(looks){for(const q of [plus,plus2])blend(q.material,T.AddEquation,T.DstColorFactor,T.OneFactor);blend(minus.material,T.ReverseSubtractEquation,T.DstColorFactor,T.OneFactor)}else{blend(plus.material,T.AddEquation,T.OneFactor,T.OneFactor);blend(minus.material,T.ReverseSubtractEquation,T.OneFactor,T.OneFactor)}
  plus2.visible=looks;minus.visible=!signed;over.visible=!!cars&&!looks&&U.carried.value[0]>0;group.visible=true;return true
 }
 /** Waits until all pictures for this eye are on the card (kept pictures, films). */
 async function settle(cam){for(let k=0;k<4;k++){const list=select(cam);await Promise.all(list.map(q=>open(q.i)));fill(list);if(list.every(q=>slots.some(s=>s.i===q.i)))return true}return false}
 return {group,items,set bodies(b){plates.bodies=b},set,before,settle,select,uniforms:U,get wanted(){return wanted},dispose(){for(const v of cache.values())if(v.done)for(const k of [0,1,3])v.done[k]?.close();for(const a of [pictures,soft,maps,cars])if(a)gl.deleteTexture(a.t);plates.dispose();texM.dispose();tri.dispose();for(const q of [plus,plus2,minus,over])q.material.dispose()}}
}
