// What a real camera adds to a clean picture: lens distortion, colour fringe, darker corners, blur, sharpening, noise of the sensor, steps of the numbers.
// One module for every picture of TaniWorld: driver's view, recorded cameras, robot eyes of hall 4. Depth, class and instance pictures only follow the lens, they never get noise.
// Where each number of the presets comes from (published, derived, estimate): docs/notes-117/automotive-cameras.md. Only the IMX490 has measured noise values.
// Lens: "FOV model" of Devernay and Faugeras, r' = atan(a r) / a on the plane at distance 1. It has one parameter, never folds over and is exact in both directions; for small angles a = sqrt(-3 k1).
import {looks} from './imagers.js'
// real imagers one by one (src/imagers.js), and three cameras without a name
export const LOOK_PRESETS={
 off:{name:'Off',width:0,lens:0,well:0,read:0,prnu:0,gain:[0,0],bits:0,corner:1,fringe:0,blur:0,sharp:0,note:'The clean picture of the simulator.'},
 ...looks(),
 dash:{name:'Dash camera',width:1920,lens:.866,well:9000,read:3.5,prnu:.01,gain:[0,24],bits:8,corner:.55,fringe:1,blur:.8,sharp:.6,head:1,headFull:1,led:false,note:'Cheap small sensor without extra brightness range; all values estimated.'},
 robot:{name:'Robot eye 512 x 320',width:512,lens:.5,well:12000,read:3,prnu:.01,gain:[0,18],bits:8,corner:.7,fringe:.4,blur:.5,sharp:.2,note:'What the detector of hall 4 sees; all values estimated.'}
}
// names of 0.117 for whole classes of cameras
const OLD={hdr8:'imx728',front2:'ar0233'}
export const LOOK_AMOUNTS={noise:1,lens:1,fringe:1,corner:1,blur:1,sharp:1}
const num=(v,lo,hi,d)=>Number.isFinite(+v)?Math.min(hi,Math.max(lo,+v)):d
// what the user has chosen: name of a preset and how much of each effect (0 none, 1 as the preset, 3 three times). Accepts anything, returns something valid
export function readLook(o){
 const name=Object.hasOwn(OLD,o?.preset)?OLD[o.preset]:o?.preset,preset=Object.hasOwn(LOOK_PRESETS,name)?name:'off',amounts={};for(const k in LOOK_AMOUNTS)amounts[k]=num(o?.amounts?.[k],0,3,1);return {preset,amounts,...(o?.led===false&&LOOK_PRESETS[preset].led?{led:false}:{})}
}
// does a lamp that is switched very fast look dark in some pictures of this camera?
export const flickers=o=>{const c=readLook(o),p=LOOK_PRESETS[c.preset];return p.led!==undefined&&(!p.led||c.led===false)}
export const known=preset=>Object.hasOwn(LOOK_PRESETS,preset)||Object.hasOwn(OLD,preset)
// numbers for one picture. width, height: size of the picture in pixels; fov: horizontal angle in radians that the finished picture shows; dark: 0 day to 1 night
export function lookOf(choice,{width,height,fov,dark=0}){
 const {preset,amounts:m,led}=readLook(choice),p=LOOK_PRESETS[preset],a=Math.min(1,p.lens*m.lens),h=Math.min(1.45,fov/2),ratio=height/width,cam=p.width||width,scale=cam/width
 const undo=r=>a>1e-3?Math.tan(Math.min(1.54,r*a))/(a*r):1,x=a>1e-3?Math.atan(a*Math.tan(h))/a:Math.tan(h),out=[x,x*ratio],c=undo(Math.hypot(...out)),cover=c*x/Math.tan(h)
 const G=10**((p.gain[0]+(p.gain[1]-p.gain[0])*dark)/20),N=p.well?p.well/G*Math.max(1,scale)**2:0        // electrons at white, of all camera pixels that fall into one pixel of the picture
 const read=p.read*Math.max(1,scale)
 return {on:preset!=='off',preset,a,out,cover:Math.max(1,cover),source:[Math.tan(h)*Math.max(1,cover),Math.tan(h)*ratio*Math.max(1,cover)],shot:N?m.noise**2/N:0,floor:N?(m.noise*read/N)**2:0,prnu:p.prnu*m.noise,corner:1-(1-p.corner)*m.corner,fringe:p.fringe*m.fringe/cam,blur:p.blur*m.blur/cam,sharp:p.sharp*m.sharp,steps:p.bits>8?2**p.bits-1:0,head:(h=>h>64?0:h)((led===false?p.headFull:p.head)??0),cell:Math.max(1,1/scale),width,height}
}
// the same for a finished picture on the screen that cannot show more than was drawn: the corners stay in the corners, the middle comes a little nearer. tx, ty: half size of the drawn plane at distance 1
export function onScreen(choice,{width,height,tx,ty,dark=0}){
 const L=lookOf(choice,{width,height,fov:2*Math.atan(tx),dark}),r=Math.hypot(tx,ty),k=L.a>1e-3?Math.atan(L.a*r)/(L.a*r):1;L.out=[tx*k,ty*k];L.source=[tx,ty];L.cover=1;return L
}
// settings of a recorded camera (src/optics.js) for a preset. Its lens knows one radial number at the corner of the picture, from -0.12 to 0.2; "limited" tells when the preset would bend more
export function cameraSettings(choice,{width,height,fov}){
 const {preset,amounts:m,led}=readLook(choice),p=LOOK_PRESETS[preset],t=Math.tan(fov*Math.PI/360),r2=t*t*(1+(height/width)**2),k=-((p.lens*Math.min(2,m.lens))**2)/3*r2,cornerK=Math.max(-.12,Math.round(k*1000)/1000),cam=p.width||width
 return {look:{preset,amounts:m,...(led===false?{led}:{})},cornerK:cornerK||0,limited:k<-.12,sigma:Math.round(p.blur*m.blur*Math.max(.35,width/cam)*100)/100,vignette:Math.round(-Math.log2(1-(1-p.corner)*Math.min(1.5,m.corner))*100)/100,noise:0}
}
// a point of the clean picture (x, y from -1 to 1 of the finished field of view, plane at distance 1 scaled by its half angles) in the finished picture, and back. For labels
export const warpPoint=(L,x,y)=>{if(L.a<=1e-3)return [x,y];const c=[x*L.source[0]/L.cover,y*L.source[1]/L.cover],r=Math.hypot(...c);if(r<1e-9)return [x,y];const k=Math.atan(L.a*r)/(L.a*r);return [c[0]*k/L.out[0],c[1]*k/L.out[1]]}
export const unwarpPoint=(L,x,y)=>{if(L.a<=1e-3)return [x,y];const c=[x*L.out[0],y*L.out[1]],r=Math.hypot(...c);if(r<1e-9)return [x,y];const k=Math.tan(Math.min(1.54,r*L.a))/(L.a*r);return [c[0]*k*L.cover/L.source[0],c[1]*k*L.cover/L.source[1]]}
// a box [x0,y0,x1,y1] (in -1..1) around the warped box: corners and middles of its edges
export function warpBox(L,[x0,y0,x1,y1]){if(L.a<=1e-3)return [x0,y0,x1,y1];const xs=[],ys=[];for(let i=0;i<=4;i++){const t=i/4,u=x0+(x1-x0)*t,v=y0+(y1-y0)*t;for(const q of [[u,y0],[u,y1],[x0,v],[x1,v]]){const w=warpPoint(L,...q);xs.push(w[0]);ys.push(w[1])}}return [Math.min(...xs),Math.min(...ys),Math.max(...xs),Math.max(...ys)]}
export const lookGLSL=`
uniform vec4 lkLens,lkSize,lkNoise,lkGlass;uniform vec3 lkMore;
// lkLens: a, 1 / half size of the source plane, on; lkSize: half size of the finished plane, pixels; lkNoise: shot, floor, prnu, seed; lkGlass: corner, fringe, blur, sharpening; lkMore: steps, size of a camera pixel, brightness where a highlight burns out (1 = white, 0 = never)
vec3 lkHash(vec3 p){p=fract(p*vec3(.1031,.1030,.0973));p+=dot(p,p.yxz+33.33);return fract((p.xxy+p.yxx)*p.zyx);}
vec2 lkUndo(vec2 u){vec2 p=(u*2.-1.)*lkSize.xy;float r=length(p),k=lkLens.x>1e-3&&r>1e-5?tan(min(1.54,r*lkLens.x))/(lkLens.x*r):1.;return .5+.5*p*k*lkLens.yz;}
// the picture of the lens: light at place u of the finished picture
vec3 lkGather(sampler2D s,vec2 u){
 if(lkLens.w<.5)return texture2D(s,u).rgb;vec2 g=lkUndo(u),d=u*2.-1.;float r2=dot(d,d)*.5;vec2 o=(g-.5)*2.*lkGlass.y*r2;vec3 c=vec3(texture2D(s,g+o).r,texture2D(s,g).g,texture2D(s,g-o).b);
 if(lkGlass.z>0.){vec2 e=vec2(lkGlass.z,lkGlass.z*lkSize.z/lkSize.w)*1.2247;vec3 b=(texture2D(s,g+vec2(e.x,0.)).rgb+texture2D(s,g-vec2(e.x,0.)).rgb+texture2D(s,g+vec2(0.,e.y)).rgb+texture2D(s,g-vec2(0.,e.y)).rgb)*.25;c=mix(c,b,.45);c=max(vec3(0.),c+(c-b)*lkGlass.w);}
 return c*mix(1.,lkGlass.x,r2);}
// noise of the sensor in linear light, 1 = white: the number of electrons varies by its root, plus the noise of reading and pixels that differ a little for ever
vec3 lkSensor(vec3 c,vec2 frag){
 if(lkLens.w<.5)return c;if(lkNoise.x>0.){vec2 q=floor(frag/lkMore.y);vec3 n=(lkHash(vec3(q,lkNoise.w))+lkHash(vec3(q,lkNoise.w+7.))+lkHash(vec3(q+31.,lkNoise.w+3.))-1.5)*2.;vec3 f=lkHash(vec3(q,1234.))-.5;
 c+=sqrt(max(c,0.)*lkNoise.x+lkNoise.y)*n+c*lkNoise.z*f*3.46;}if(lkMore.x>0.)c=floor(max(c,0.)*lkMore.x+.5)/lkMore.x;if(lkMore.z>0.){float h=lkMore.z,b=smoothstep(.7*h,h,max(c.r,max(c.g,c.b)));c=mix(min(c,vec3(h)),vec3(max(5.,h)),b*b*.9);}return max(c,0.);}
`
// uniforms for lookGLSL; make them once, fill them for every picture
export const lookUniforms=T=>({lkLens:{value:new T.Vector4()},lkSize:{value:new T.Vector4(1,1,1,1)},lkNoise:{value:new T.Vector4()},lkGlass:{value:new T.Vector4(1,0,0,0)},lkMore:{value:new T.Vector3(0,1,1)}})
export function setLook(u,L,seed=0){u.lkLens.value.set(L.a,1/L.source[0],1/L.source[1],L.on?1:0);u.lkSize.value.set(L.out[0],L.out[1],L.width,L.height);u.lkNoise.value.set(L.shot,L.floor,L.prnu,seed%997);u.lkGlass.value.set(L.corner,L.fringe,L.blur,L.sharp);u.lkMore.value.set(L.steps,L.cell,L.head)}
