// Picture of the electronic signs: portal over one carriageway, black housings
// with one light dot per pixel, and the beacons of road works. The state comes
// from matrix.js. Own drawings after the German signs 101, 114, 117, 123, 124,
// 274 and the lane signals, white and red light on black as such signs show them.
import * as T from 'three'
import {Mesher} from './mesher.js'
import {plainAttributes} from './mesher.js'
import {LED,ledVertex} from './led-flicker.js'
const {sin,cos,PI,max,min,abs}=Math
const N=64,COLS=8,ROWS=2,TW=104,TH=44
const NAME=['','40','60','80','100','120','closed','left','right','down','101','114','117','123','124']
export const symbolOf=s=>max(0,NAME.indexOf(String(s)))
const RED='#ff1208',WHITE='#fff3dc',YELLOW='#ffb000',GREEN='#12e860'
export function symbol(g,name){
 g.save();g.lineJoin='round';g.lineCap='butt'
 const line=(w,c,pts,close)=>{g.strokeStyle=c;g.lineWidth=w;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));if(close)g.closePath();g.stroke()}
 const area=(c,pts)=>{g.fillStyle=c;g.beginPath();pts.forEach(([x,y],i)=>i?g.lineTo(x,y):g.moveTo(x,y));g.closePath();g.fill()}
 if(/^\d+$/.test(name)&&+name>=274||['40','60','80','100','120'].includes(name)){
  g.strokeStyle=RED;g.lineWidth=5.5;g.beginPath();g.arc(32,32,27.5,0,2*PI);g.stroke()
  g.fillStyle=WHITE;g.textAlign='center';g.textBaseline='alphabetic';const wide=name.length>2;g.font='bold '+(wide?25:33)+'px "DIN 1451","Bahnschrift","Arial Narrow",Arial,sans-serif';const w=g.measureText(name).width,m=wide?40:36;g.translate(32,wide?41:44);if(w>m)g.scale(m/w,1);g.fillText(name,0,0)
 }else if(name==='closed'){line(8,RED,[[11,11],[53,53]]);line(8,RED,[[53,11],[11,53]])
 }else if(name==='left'||name==='right'){if(name==='right'){g.translate(64,0);g.scale(-1,1)}line(8,YELLOW,[[52,12],[18,46]]);area(YELLOW,[[10,54],[13,27],[37,51]])
 }else if(name==='down'){line(8,GREEN,[[32,8],[32,42]]);area(GREEN,[[32,58],[13,36],[51,36]])
 }else if(name){
  line(5,RED,[[32,7],[59,55],[5,55]],true)
  const W=WHITE;g.fillStyle=W
  if(name==='101'){area(W,[[29.4,22],[34.6,22],[33.6,41],[30.4,41]]);g.beginPath();g.arc(32,46.5,2.7,0,2*PI);g.fill()}
  else if(name==='124')for(const [x,y,k] of [[32,26,.72],[27.5,36,.95],[36,47,1.15]]){const r=6*k;area(W,[[x-r*.68,y-r*.75],[x+r*.68,y-r*.75],[x+r,y],[x+r,y+r*.62],[x-r,y+r*.62],[x-r,y]]);g.fillStyle='#000';g.fillRect(x-r*.55,y-r*.5,r*1.1,r*.42);g.fillStyle=RED;g.fillRect(x-r*.9,y+.5,1.6,1.4);g.fillRect(x+r*.9-1.6,y+.5,1.6,1.4)}
  else if(name==='114'){area(W,[[25,24],[37,22],[41,31],[24,34]]);g.fillStyle='#000';g.fillRect(28,25,7.5,3.4);for(const x of [26,37]){g.strokeStyle=W;g.lineWidth=2.3;g.beginPath();g.moveTo(x,36);g.bezierCurveTo(x+7,40,x-8,45,x+1,51);g.stroke()}}
  else if(name==='117'){line(2.4,W,[[21,50],[21,23]]);area(W,[[22,23],[45,31],[45,37],[22,36]]);g.fillStyle=RED;g.fillRect(28,25.4,4,10.7);g.fillRect(37,28.4,4,8.2)}
  else if(name==='123'){g.beginPath();g.arc(30,24,3.1,0,2*PI);g.fill();line(4.2,W,[[29,28],[26,38]]);line(2.8,W,[[26,38],[31,44],[29,51]]);line(2.8,W,[[26,38],[21,51]]);line(2.4,W,[[28,30],[35,35],[37,41]]);line(1.9,W,[[33,30],[42,47]]);area(W,[[39,51],[45,44],[52,51]])}
 }
 g.restore()
}
function canvas(w,h,draw){const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,w,h);draw(g);const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace;t.magFilter=T.LinearFilter;t.minFilter=T.LinearMipmapLinearFilter;t.anisotropy=8;return t}
const shine={value:1}
// Light dots behind black louvres. Far away the dots melt into their mean light.
function dots(map,size){
 const m=new T.MeshBasicMaterial({map,toneMapped:false});m.userData={lidar:'sign'}
 m.onBeforeCompile=sh=>{
  Object.assign(sh.uniforms,{uLed:LED,dotSize:{value:new T.Vector2(...size)},dotLight:shine})
  sh.vertexShader=ledVertex+sh.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vLed=1.;if(uLed.y>0.){float s=fract(uLed.x+fract(sin(dot(floor(modelMatrix[3].xz),vec2(12.99,78.23)))*4375.85));vLed=min(1.5,(ledUntil(s+uLed.y)-ledUntil(s))/(uLed.y*uLed.z));}`)
  sh.fragmentShader='varying float vLed;uniform vec2 dotSize;uniform float dotLight;\n'+sh.fragmentShader.replace('#include <map_fragment>',`
   vec2 px=vMapUv*dotSize;float wide=max(fwidth(px.x),fwidth(px.y)),near=1.-smoothstep(.30,.75,wide);
   vec3 mean=texture2D(map,vMapUv).rgb,one=texelFetch(map,ivec2(clamp(px,vec2(0.),dotSize-1.)),0).rgb;
   float r=length(fract(px)-.5),lit=1.-smoothstep(.24-.5*wide,.30+.5*wide,r);
   vec3 close=one*lit*3.1*(1.05-.5*r)+vec3(.010,.011,.012)+vec3(.012)*lit;
   diffuseColor.rgb=mix(mean*.78+vec3(.011),close,near)*vec3(dotLight*vLed);
   diffuseColor.rgb+=vec3(.007,.008,.009);
  `)
 }
 m.customProgramCacheKey=()=>'matrix-dots';return m
}
let atlas=null,board=null
const symbols=[],texts=new Map()
function prepare(){
 if(atlas)return
 atlas=canvas(N*COLS,N*ROWS,g=>NAME.forEach((n,i)=>{g.save();g.beginPath();g.rect(i%COLS*N,(i/COLS|0)*N,N,N);g.clip();g.translate(i%COLS*N,(i/COLS|0)*N);symbol(g,n);g.restore()}))
 board=dots(atlas,[N*COLS,N*ROWS])
 NAME.forEach((n,i)=>{const p=new T.PlaneGeometry(1,1),u=p.attributes.uv,x=i%COLS,y=ROWS-1-(i/COLS|0);for(let k=0;k<4;k++)u.setXY(k,(x+u.getX(k))/COLS,(y+u.getY(k))/ROWS);p.userData.shared=true;symbols.push(p)})
}
const strip=new T.PlaneGeometry(1,1);strip.userData.shared=true
function words(s){
 if(!texts.has(s)){const t=canvas(TW,TH,g=>{g.fillStyle=WHITE;g.textAlign='center';g.textBaseline='alphabetic';g.font='bold 20px "Bahnschrift","Arial Narrow",Arial,sans-serif';const m=/^(.+?) ([\d,]+ km)$/.exec(s),rows=m?[m[1],m[2]]:[s];rows.forEach((r,i)=>{g.save();const w=g.measureText(r).width;g.translate(TW/2,rows.length>1?19+21*i:29);if(w>TW-6)g.scale((TW-6)/w,1);g.fillText(r,0,0);g.restore()})});texts.set(s,dots(t,[TW,TH]))}
 return texts.get(s)
}
/** Portal with housings. edge: metres from the road line to the right end of the pavement. */
export function portal(d,edge,{plain,metal}){
 prepare()
 const q=new T.Group(),b=new Mesher(plainAttributes),box=new Mesher(plainAttributes),zinc={color:[.44,.46,.47]},dark={color:[.055,.060,.064]},shell={color:[.13,.14,.15]},xr=edge+1.55,xl=-1.55,Y0=6.15,Y1=7.55,Z0=-.35,Z1=-1.15
 for(const x of [xl,xr]){
  b.box(x,3.75,(Z0+Z1)/2,.34,7.5,.34,0,zinc);b.box(x,.10,(Z0+Z1)/2,.80,.20,.80,0,{color:[.36,.35,.33]});b.box(x,7.55,(Z0+Z1)/2,.40,.10,1.1,0,zinc)
  for(let i=0;i<4;i++)b.tube([x+(i%2?.27:-.27),.20,(Z0+Z1)/2+(i<2?.27:-.27)],[x+(i%2?.27:-.27),.31,(Z0+Z1)/2+(i<2?.27:-.27)],.026,.026,zinc,6)
 }
 for(const y of [Y0,Y1])for(const z of [Z0,Z1])b.box((xl+xr)/2,y,z,xr-xl,.12,.12,0,zinc)
 const n=max(4,Math.round((xr-xl)/1.45)),step=(xr-xl)/n
 for(let i=0;i<n;i++){const x=xl+i*step,u=x+step;for(const z of [Z0,Z1])b.tube(i%2?[x,Y0,z]:[x,Y1,z],i%2?[u,Y1,z]:[u,Y0,z],.034,.034,zinc,7);b.tube([u,Y0,Z0],[u,Y0,Z1],.028,.028,zinc,6);b.tube([u,Y1,Z0],[u,Y1,Z1],.028,.028,zinc,6)}
 // Walkway behind the signs with its rail, cable tray, cabinet beside the post.
 b.box((xl+xr)/2,Y0+.09,(Z0+Z1)/2,xr-xl-.3,.035,.62,0,{color:[.30,.31,.31]});for(const y of [Y1+.45,Y1+.95])b.tube([xl,y,Z1],[xr,y,Z1],.021,.021,zinc,6);for(let i=0;i<=n;i+=2)b.tube([xl+i*step,Y1,Z1],[xl+i*step,Y1+.95,Z1],.021,.021,zinc,6)
 box.box(xr+.95,.68,-.75,.82,1.36,.46,0,{color:[.42,.44,.42]});box.box(xr+.95,1.39,-.75,.90,.05,.54,0,{color:[.36,.38,.36]})
 const panels=[],panel=(x,y,w,h,kind,i)=>{
  const z=-.02,e=.075,D=.26
  box.box(x,y,z-D/2-.012,w+2*e,h+2*e,D,0,shell)
  // Frame and hood stand before the face and shade it.
  box.box(x-w/2-e/2,y,z+.03,e,h+2*e,.07,0,dark);box.box(x+w/2+e/2,y,z+.03,e,h+2*e,.07,0,dark);box.box(x,y-h/2-e/2,z+.03,w,e,.07,0,dark);box.box(x,y+h/2+e*.6,z+.10,w+2*e,e*.8,.24,0,dark)
  for(const u of [-w*.32,w*.32])b.box(x+u,y,(z-D+Z0)/2,.07,h*.9,abs(z-D-Z0),0,zinc)
  const p=new T.Mesh(kind==='text'?strip:symbols[0],kind==='text'?words(''):board);p.scale.set(w,h,1);p.position.set(x,y,z);p.userData.noShadow=true;q.add(p);panels.push({p,kind,i,now:''})
 }
 const xs=d.lanes.map(l=>-l.t),y=6.95
 xs.forEach((x,i)=>panel(x,y,1.55,1.55,'lane',i))
 // Reason between the two right lanes, its text below.
 const xm=xs.length>1?(xs.at(-1)+xs.at(-2))/2:xs[0]+2.1;panel(xm,y+.42,1.18,1.18,'icon',0);panel(xm,y-.66,1.56,.66,'text',0)
 // One detector for each lane.
 for(const x of xs){box.box(x,Y0-.16,Z0+.02,.20,.16,.24,0,{color:[.60,.61,.60]});b.tube([x,Y0-.06,Z0],[x,Y0-.12,Z0+.02],.022,.022,zinc,6)}
 for(const [m,mat] of [[b,metal],[box,plain]]){const o=new T.Mesh(m.geometry(),mat);o.castShadow=o.receiveShadow=true;q.add(o)}
 q.name='portal '+d.id;q.userData.panels=panels;q.userData.display=d.i;return q
}
/** Shows a state of matrix.js on a portal. */
export function show(q,state){
 for(const o of q.userData.panels){
  const s=!state?'':o.kind==='lane'?state.lane[o.i]!=='open'?state.lane[o.i]:state.limit[o.i]?String(state.limit[o.i]):state.lane.some(l=>l!=='open')?'down':'':o.kind==='icon'?state.icon:state.text
  if(o.now===s)continue
  o.now=s;if(o.kind==='text')o.p.material=words(s);else o.p.geometry=symbols[symbolOf(s)]
 }
}
/** Light of the dots: full by day, less at night so that nobody is dazzled. */
export const setShine=day=>{shine.value=.34+.86*max(0,min(1,day))}
// -------------------------------------------------------------------- beacons
let beacons=null
/** Beacon of road works (sign 605): slanted red and white bars on a rubber foot, a yellow lamp on the taper. */
export function beacon(a,{plain}={}){
 beacons??={}
 const k=(a.side>0?'r':'l')+(a.flash?'f':'')
 if(!beacons[k]){
  const m=new Mesher({color:3}),red={color:[.62,.02,.015]},white={color:[.80,.80,.77]},H=1,W=.25,y0=.20,s=a.side>0?1:-1
  m.box(0,.05,0,.42,.10,.80,0,{color:[.035,.035,.037]});m.box(0,.14,0,.10,.12,.10,0,{color:[.05,.05,.05]});m.box(0,y0+H/2,0,W,H,.045,0,{color:[.70,.70,.68]})
  // Bars fall towards the side where traffic passes.
  for(const f of [1,-1]){const z=f*.0235,P=.19;for(let i=-3;i<12;i++){const c=i%2?white:red,lo=y0+i*P/1,cut=v=>max(y0,min(y0+H,v)),L=lo,R=lo+s*f*W*1.0;const v=[[-W/2*f,cut(L),z],[W/2*f,cut(R),z],[W/2*f,cut(R+P),z],[-W/2*f,cut(L+P),z]];if(v[0][1]===v[3][1]&&v[1][1]===v[2][1])continue;m.quad(...v,c)}}
  if(a.flash){m.tube([0,1.2,0],[0,1.27,0],.03,.03,{color:[.1,.1,.1]},8);m.box(0,1.36,0,.20,.20,.07,0,{color:[.09,.09,.09]});for(const f of [1,-1])m.quad([-.075*f,1.29,f*.037],[.075*f,1.29,f*.037],[.075*f,1.43,f*.037],[-.075*f,1.43,f*.037],{color:[1.5,.62,.02]})}
  beacons[k]=m.geometry();beacons[k].userData.shared=true;beacons.paint??=new T.MeshStandardMaterial({vertexColors:true,roughness:.5})
 }
 const g=new T.Group(),o=new T.Mesh(beacons[k],beacons.paint);o.castShadow=o.receiveShadow=true;g.add(o);return g
}
