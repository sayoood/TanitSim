// The front of the A6 cabin, shaped after photographs of the real car: one curved panel with pointed ends, a dashboard that wraps
// around into the doors, fabric with a double seam, a band of knurled metal, mirror screens in the corners of the doors.
//
// Everything follows one line, the "rail": seen from above it runs from the left rear door along the dashboard to the right rear door.
// A place is (s, d, y): s metres along the rail (0 in the middle of the car, left is negative), d metres towards the people, y height.
import * as T from 'three'
import {mesh,block} from './models.js'
import {PI,cos,sin,abs,min,max,mix,physical,light,cord,bezel,solid,tex,trimGrain} from './a6-shapes.js'
import {MINT,thread} from './cabin-dress.js'

const smoothstep=(a,b,x)=>{const t=min(1,max(0,(x-a)/(b-a)));return t*t*(3-2*t)}
const picture=(w,h,draw,space=T.SRGBColorSpace)=>{const c=document.createElement('canvas');c.width=w;c.height=h;draw(c.getContext('2d'),w,h);const t=new T.CanvasTexture(c);t.wrapS=t.wrapT=T.RepeatWrapping;t.colorSpace=space;t.anisotropy=8;return t}
// woven fabric: 8 x 8 threads in 12 x 12 mm. Surfaces here have their texture coordinates in metres
const weave=picture(128,128,(g,w,h)=>{g.fillStyle='#585858';g.fillRect(0,0,w,h);for(let i=0;i<8;i++)for(let j=0;j<8;j++){const over=(i+j)%2,k=205+((i*37+j*61)%5)*10,q=g.createLinearGradient(over?i*16:0,over?0:j*16,over?i*16+16:0,over?0:j*16+16);q.addColorStop(0,'#4a4a4a');q.addColorStop(.5,`rgb(${k},${k},${k})`);q.addColorStop(1,'#4a4a4a');g.fillStyle=q;g.beginPath();g.roundRect(i*16+(over?1:-3),j*16+(over?-3:1),over?14:22,over?22:14,5);g.fill()}})
weave.repeat.set(1/.012,1/.012)
// knurled metal: rows of short bars, each row half a step aside
const knurl=picture(64,64,(g,w,h)=>{g.fillStyle='#6d6d6d';g.fillRect(0,0,w,h);for(let j=0;j<4;j++)for(let i=-1;i<3;i++){g.fillStyle='#fff';g.beginPath();g.roundRect(i*32+(j%2)*16+3,j*16+4,25,8,4);g.fill()}})
knurl.repeat.set(1/.0085,1/.0085)

export const fabric=physical(0x55585e,.95,0,{map:weave,bumpMap:weave,bumpScale:.7})
const metal=physical(0x5b5f66,.36,.72,{map:knurl,bumpMap:knurl,bumpScale:.5})
export const pad=trimGrain(0x2d2f34),shell=trimGrain(0x2b2d32),seat=trimGrain(0x8d8f93)
const gloss=physical(0x07080a,.1,.35),dark=physical(0x0b0c0e,.85),satin=physical(0xa9acb1,.3,.82),chrome=physical(0xd4d7da,.16,.95),graphite=physical(0x2c2f34,.3,.75)
const glow=light(MINT,.8)
// bright metal shines by its surroundings, not by itself
for(const [m,k] of [[chrome,.05],[satin,.10],[graphite,.22],[metal,.24]]){m.emissive.copy(m.color);m.emissiveIntensity=k}

// smooth line through points of a plane
const smooth=(P,k=5)=>{const o=[];for(let i=0;i<P.length-1;i++){const a=P[max(0,i-1)],b=P[i],c=P[i+1],d=P[min(P.length-1,i+2)];for(let j=0;j<k;j++){const t=j/k,f=n=>.5*(2*b[n]+(c[n]-a[n])*t+(2*a[n]-5*b[n]+4*c[n]-d[n])*t*t+(3*b[n]-a[n]-3*c[n]+d[n])*t*t*t);o.push([f(0),f(1)])}}o.push(P.at(-1));return o}
// closed outline with soft corners: points [x, y, r], r: how far before and after the point the curve begins
export function outline(P,k=12){const o=[],n=P.length;for(let i=0;i<n;i++){const a=P[(i+n-1)%n],b=P[i],c=P[(i+1)%n],e=(q)=>{const L=Math.hypot(q[0]-b[0],q[1]-b[1]),r=min(b[2],L/2);return [b[0]+(q[0]-b[0])/L*r,b[1]+(q[1]-b[1])/L*r]},A=e(a),C=e(c);for(let j=0;j<=k;j++){const t=j/k,u=1-t;o.push([u*u*A[0]+2*u*t*b[0]+t*t*C[0],u*u*A[1]+2*u*t*b[1]+t*t*C[1]])}}
 // long straight pieces get points too, because the plates are bent
 const f=o.filter((p,i)=>{const q=o[(i+1)%o.length];return Math.hypot(p[0]-q[0],p[1]-q[1])>1e-5});return f.flatMap((p,i)=>{const q=f[(i+1)%f.length],m=Math.ceil(Math.hypot(p[0]-q[0],p[1]-q[1])/.02);return Array.from({length:m},(_,j)=>[mix(p[0],q[0],j/m),mix(p[1],q[1],j/m)])})}
const bounds=O=>[min(...O.map(p=>p[0])),max(...O.map(p=>p[0])),min(...O.map(p=>p[1])),max(...O.map(p=>p[1]))]
// lowest and highest point of an outline at x
function span(O,x){let a=1e9,b=-1e9;for(let i=0;i<O.length;i++){const p=O[i],q=O[(i+1)%O.length];if((p[0]-x)*(q[0]-x)<=0){const t=abs(q[0]-p[0])<1e-9?0:(x-p[0])/(q[0]-p[0]);for(const y of abs(q[0]-p[0])<1e-9?[p[1],q[1]]:[mix(p[1],q[1],t)]){a=min(a,y);b=max(b,y)}}}return [a,b]}
function surface(n,m,at){
 const p=[],uv=[],ix=[];for(let j=0;j<=m;j++)for(let i=0;i<=n;i++){const q=at(i/n,j/m);p.push(q[0],q[1],q[2]);uv.push(q[3]??i/n,q[4]??j/m);if(i&&j){const k=j*(n+1)+i;ix.push(k-n-2,k-n-1,k,k-n-2,k,k-1)}}
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.setIndex(ix);g.computeVertexNormals();return g
}
// a curved plate with this outline. place(x, y, depth) puts it into the car; texture coordinates: 0..1 over the whole width and height
export function sheet(O,place,n=96,m=8){const [x0,x1,y0,y1]=bounds(O);return surface(n,m,(u,v)=>{const x=mix(x0,x1,.5-.5*cos(PI*u)),[a,b]=span(O,min(x1-1e-6,max(x0+1e-6,x))),y=mix(a,b,v);return [...place(x,y,0),(x-x0)/(x1-x0),(y-y0)/(y1-y0)]})}
// the edge around such a plate. layers: [how far outside the outline, depth]
export function rim(O,place,layers){
 const n=O.length,N=O.map((p,i)=>{const a=O[(i+n-1)%n],c=O[(i+1)%n],x=c[1]-a[1],y=a[0]-c[0],l=Math.hypot(x,y)||1;return [x/l,y/l]}),area=O.reduce((s,p,i)=>s+p[0]*O[(i+1)%n][1]-O[(i+1)%n][0]*p[1],0),f=area>0?1:-1,g=surface(n,layers.length-1,(u,v)=>{const i=Math.round(u*n)%n,[o,d]=layers[Math.round(v*(layers.length-1))];return place(O[i][0]+N[i][0]*o*f,O[i][1]+N[i][1]*o*f,d)})
 // the ring closes: same normals at its start and end
 const a=g.attributes.normal;for(let j=0;j<layers.length;j++){const p=j*(n+1),q=p+n,x=a.getX(p)+a.getX(q),y=a.getY(p)+a.getY(q),z=a.getZ(p)+a.getZ(q),l=Math.hypot(x,y,z)||1;for(const k of [p,q])a.setXYZ(k,x/l,y/l,z/l)}return g
}

// ---- the rail, and further out the line where the dashboard meets the windscreen wrap
const both=H=>[...H.slice(1).reverse().map(([x,...r])=>[-x,...r]),...H]
function line(H,n=900){
 const c=new T.CatmullRomCurve3(both(H).map(([x,z,y=0])=>new T.Vector3(x,y,z)),false,'centripetal');c.arcLengthDivisions=1200;const P=c.getSpacedPoints(n),L=c.getLength()/2
 return {L,at(s){const f=min(n,max(0,(s/L+1)/2*n)),i=min(n-1,Math.floor(f)),t=f-i,a=P[i],b=P[i+1],x=b.x-a.x,z=b.z-a.z,l=Math.hypot(x,z);return {x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t),nx:-z/l,nz:x/l}}}
}
const RAIL=line([[0,-.712],[.25,-.703],[.45,-.681],[.60,-.642],[.70,-.584],[.755,-.505],[.778,-.41],[.786,-.25],[.789,0],[.79,.30],[.79,.64]])
const BACK=line([[0,-1.10,.972],[.30,-1.075,.970],[.55,-.995,.962],[.71,-.865,.952],[.79,-.70,.945],[.826,-.52,.938],[.842,-.32,.932],[.848,-.05,.929],[.85,.25,.927],[.85,.64,.926]])
const GLASS=line([[0,-1.335,.962],[.33,-1.30,.958],[.58,-1.22,.950],[.76,-1.08,.940],[.85,-.90,.934],[.872,-.64,.930],[.874,-.38,.926],[.874,-.10,.924],[.874,.25,.922],[.874,.64,.921]])
export const L=RAIL.L
export const at=(s,d,y)=>{const p=RAIL.at(s);return [p.x+p.nx*d,y,p.z+p.nz*d]}
const angle=s=>{const p=RAIL.at(s);return Math.atan2(p.nx,p.nz)}
// where the rail passes this z on the right side
const sOf=z=>{let a=0,b=L;for(let i=0;i<40;i++){const m=(a+b)/2;RAIL.at(m).z<z?a=m:b=m}return a}
const DOOR=sOf(-.462),GAP=.0022
// a profile [d, y] (or a function of s that gives one) moved along the rail
function loft(parent,m,s0,s1,profile,step=.012){
 const n=Math.ceil(abs(s1-s0)/step),f=typeof profile==='function'?profile:()=>profile,k=f(s0).length-1
 return mesh(parent,surface(n,k,(u,v)=>{const s=mix(s0,s1,u),P=f(s),i=Math.round(v*k);let len=0;for(let j=1;j<=i;j++)len+=Math.hypot(P[j][0]-P[j-1][0],P[j][1]-P[j-1][1]);return [...at(s,...P[i]),s,len]}),m)
}
// dashboard and both doors, with a thin gap between them
const parts=(f)=>{f(-DOOR+GAP,DOOR-GAP,0);f(DOOR+GAP,L-.002,1);f(-L+.002,-DOOR-GAP,-1)}
const line3=(parent,m,s0,s1,d,y,r,n=60)=>cord(parent,m,Array.from({length:n+1},(_,i)=>at(mix(s0,s1,i/n),d,y)),r,n*2,6)
function stitches(parent,s0,s1,d,y,step=.0066){const n=Math.floor((s1-s0)/step);for(let i=0;i<n;i++){const s=s0+i*step;cord(parent,thread,[at(s,d,y),at(s+step*.31,d+.0004,y+.0004),at(s+step*.62,d,y)],.00068,2,3)}}
// upper side of the dashboard: from the metal band (v = 0) to the step before the windscreen (v = 1)
const top=(s,v)=>{const a=at(s,-.020,.9405),b=BACK.at(s/L*BACK.L);return [mix(a[0],b.x,v),mix(a[1],b.y,v)+.006*sin(PI*v),mix(a[2],b.z,v)]}

// ---- the curved panel. x across the car, y from the middle of the panel
export const MIDDLE=.906,PANEL=outline([[-.607,.043,.030],[-.522,-.093,.052],[.166,-.099,.050],[.249,.030,.034],[.182,.082,.085],[-.20,.112,.26],[-.538,.092,.085]])
export const panelBox=bounds(PANEL)
const bow=x=>-.652+.30*(x+.19)**2
export const onPanel=(x,y,d=0)=>{const k=.60*(x+.19),l=Math.hypot(1,k,.19);return [x-k/l*d,MIDDLE+y+.19/l*d,bow(x)-.19*y+d/l]}

export function front(soft,screen,passenger,air){
 // panel: picture, a fine edge with a real radius, and a slim body behind it
 mesh(soft,sheet(PANEL,onPanel,150,14),screen).name='Panoramic instrument display'
 mesh(soft,rim(PANEL,onPanel,[[0,0],[.0012,.0004],[.0024,-.0002],[.0034,-.0016],[.0039,-.0036]]),graphite)
 mesh(soft,rim(PANEL,onPanel,[[.0039,-.0036],[.0040,-.0075],[.0026,-.0115],[-.004,-.0165],[-.030,-.024],[-.06,-.027]]),gloss)
 // hood: from the upper edge of the panel down to the dashboard
 {const [x0,x1]=panelBox;mesh(soft,surface(80,14,(u,v)=>{const x=mix(x0+.004,x1-.004,.5-.5*cos(PI*u)),a=onPanel(x,span(PANEL,x)[1]-.002,-.009),e=1-smoothstep(.0,.07,min(x-x0,x1-x)),b=top(x,mix(.40,.16,e)),w=smoothstep(0,1,v);return [mix(a[0],b[0],v),mix(a[1],b[1]-.002,w)+.004*sin(PI*v),mix(a[2],b[2],v),x,v*.2]}),pad)}
 parts((a,b,side)=>{
  const n=Math.ceil((b-a)/.014)
  mesh(soft,surface(n,12,(u,v)=>{const s=mix(a,b,u);return [...top(s,v),s,v*.34]}),pad)
  loft(soft,pad,a,b,smooth([[-.0205,.9405],[-.0145,.9390],[-.0110,.9350],[-.0100,.9290]],4))
  loft(soft,metal,a,b,smooth([[-.0115,.9300],[-.0085,.90],[-.0060,.86],[-.0035,.8040]],3))
  line3(soft,satin,a,b,-.0015,.8035,.0021)
  loft(soft,fabric,a,b,smooth([[-.012,.7985],[.006,.8010],[.022,.7990],[.0335,.7915],[.0395,.7785],[.0400,.7630],[.0345,.7480],[.0230,.7375],[.0080,.7320],[-.012,.7300]],4))
  for(const [d,y] of [[.0345,.7912],[.0382,.7842]])stitches(soft,a+.004,b-.004,d,y)
  line3(soft,glow,a+.004,b-.004,.0065,.7298,.0016)
 })
 // dark ground behind the gaps between dashboard and doors
 for(const s of [-DOOR,DOOR])loft(soft,dark,s-.012,s+.012,[[-.03,.936],[-.016,.92],[-.010,.80],[.010,.795],[.030,.780],[.030,.755],[.004,.735],[-.02,.60],[-.03,.30]])
 // side walls of the foot space
 for(const k of [-1,1])loft(soft,dark,k*(DOOR-.42),k*(DOOR+.05),[[-.028,.76],[-.034,.45],[-.030,.14]],.04)
 // step and wrap before the windscreen, with the light line
 mesh(soft,surface(120,8,(u,v)=>{const f=mix(-1,1,u),s=f*L*.60,b=BACK.at(s/L*BACK.L),g=GLASS.at(s/L*GLASS.L),h=.015*(1-smoothstep(.62,.95,abs(f))),P=[[0,0],[.03,.55],[.08,.92],[.16,1],[.30,.98],[.55,.8],[.8,.45],[1,0],[1.05,-.2]][Math.round(v*8)];return [mix(b.x,g.x,P[0]),mix(b.y,g.y,P[0])+h*P[1],mix(b.z,g.z,P[0]),s,P[0]*.25]}),shell)
 for(const side of [-1,1])mesh(soft,surface(60,2,(u,v)=>{const s=side*mix(L*.59,L,u),b=BACK.at(s/L*BACK.L),g=GLASS.at(s/L*GLASS.L);return [mix(b.x,g.x,v),mix(b.y,g.y,v),mix(b.z,g.z,v),s,v*.03]}),shell)
 cord(soft,glow,Array.from({length:61},(_,i)=>{const s=mix(-.50,.50,i/60)*L,b=BACK.at(s/L*BACK.L);return [b.x,b.y+.0032,b.z+.0012]}),.0016,140,6)
 // small speaker in the middle, with the name
 {const O=outline([[-.078,-.0075,.008],[.078,-.0075,.008],[.074,.0085,.012],[-.074,.0085,.012]]),place=(x,y,d)=>{const b=BACK.at(x);return [b.x,b.y+.0075+y+.15*d,b.z+.004+d-.5*y]};mesh(soft,sheet(O,(x,y)=>place(x,y,.006),30,4),satin);mesh(soft,rim(O,place,[[0,.006],[.0012,.0052],[.0018,.003],[.0018,-.004]]),satin)
  const word=tex((g,w,h)=>{g.clearRect(0,0,w,h);g.fillStyle='#24282c';g.font='600 40px "Segoe UI",Arial';g.letterSpacing='6px';g.textAlign='center';g.textBaseline='middle';g.fillText('TANIWORLD',w/2,h/2+2)},400,56);word.transparent=true;word.depthWrite=false;word.polygonOffset=true;word.polygonOffsetFactor=-3;word.polygonOffsetUnits=-3;mesh(soft,surface(8,1,(u,v)=>[...place(mix(-.034,.034,u),mix(-.0046,.0050,v),.0066)]),word)}
 // screen for the passenger, let into the metal band
 {const on=(s,y,d)=>at(s,.0035+d,y),O=outline([[.252,.797,.004],[.578,.797,.010],[.562,.9085,.012],[.252,.9085,.004]]),I=outline([[.262,.8035,.006],[.5535,.8035,.006],[.5535,.9025,.006],[.262,.9025,.006]]);mesh(soft,sheet(O,on,24,4),gloss);mesh(soft,rim(O,on,[[0,0],[.0012,-.0004],[.0018,-.0018],[.0018,-.010]]),graphite);mesh(soft,sheet(I,(s,y)=>on(s,y,.0006),24,4),passenger).name='Passenger display'}
 // slim air vents at both ends
 for(const k of [-1,1]){const a=k*.640,b=k*.762,s0=min(a,b),s1=max(a,b),on=(s,y,d)=>at(s,-.004+d,y),O=outline([[s0,.838,.010],[s1,.838,.010],[s1,.888,.010],[s0,.888,.010]]);mesh(soft,sheet(O,on,14,3),dark);mesh(soft,rim(O,on,[[0,0],[.0004,.0040],[.0018,.0050],[.0032,.0036],[.0034,-.006]]),graphite);for(const y of [.848,.8555,.8705,.878])line3(soft,graphite,s0+.004,s1-.004,-.0005,y,.0013,10);line3(soft,chrome,s0+.003,s1-.003,.0030,.863,.0021,10);const m=(s0+s1)/2,q=at(m,.004,.863);bezel(turn(soft,q,angle(m)),satin,0,0,-.004,.010,.013,.002,.008,.001)}
 // lower part of the dashboard
 loft(soft,shell,-DOOR+GAP,DOOR-GAP,smooth([[-.014,.7305],[-.020,.708],[-.040,.660],[-.090,.580],[-.160,.500],[-.230,.400],[-.250,.240]],4),.03)
 cord(soft,dark,Array.from({length:21},(_,i)=>at(mix(.24,.66,i/20),-.0365,.664)),.0016,30,4)
 middle(soft,air);for(const k of [-1,1])door(soft,k,air)
}
function turn(parent,q,a){const g=new T.Group();g.position.set(...q);g.rotation.y=a;g.userData.bake=true;parent.add(g);return g}

// centre air vent and console
function middle(soft,air){
 const V=(x,y,d=0)=>[x,y,-.676+(y-.728)*.42+d],O=outline([[-.196,.7275,.010],[.196,.7275,.010],[.150,.646,.018],[-.150,.646,.018]]),I=outline([[-.180,.7215,.006],[.180,.7215,.006],[.140,.6545,.014],[-.140,.6545,.014]])
 mesh(soft,rim(O,(x,y,d)=>V(x,y,d),[[-.012,.016],[-.006,.021],[-.001,.020],[.0015,.016],[.002,.008],[.001,-.05]]),graphite)
 mesh(soft,rim(I,(x,y,d)=>V(x,y,d),[[.004,.0205],[0,.016],[-.002,-.008]]),gloss);mesh(soft,sheet(O,(x,y)=>V(x,y,-.004),20,3),dark)
 const half=y=>mix(.136,.176,(y-.6545)/.067)
 for(const y of [.663,.673,.683,.701,.711])block(soft,graphite,0,y,V(0,y,.004)[2],half(y)*2,.0022,.014,0,.25)
 for(let i=-8;i<=8;i++)if(i)block(soft,dark,i*.0185,.688,V(0,.688,-.001)[2],.0016,.052,.010)
 cord(soft,chrome,[V(-half(.692)+.002,.692,.017),V(-.07,.6905,.019),V(.07,.6905,.019),V(half(.692)-.002,.692,.017)],.0028,20,8)
 for(const x of [-.085,.085])bezel(turn(soft,V(x,.6905,.018),0),satin,0,0,-.002,.017,.013,.003,.007,.0012)
 // sloping plate with two sockets
 const S=(x,y,d=0)=>[x,mix(.560,.646,y)+.55*d,mix(-.560,-.694,y)+.83*d],P=outline([[-.118,0,.012],[.118,0,.012],[.128,1,.02],[-.128,1,.02]]);mesh(soft,sheet(P,S,16,3),gloss)
 for(const x of [-.040,.006]){const g=turn(soft,S(x,.56,.0008),0);g.rotation.set(-.99,0,0);bezel(g,satin,0,0,-.001,.0150,.0066,.0032,.0016,.0003);bezel(g,dark,0,0,.0002,.0118,.0040,.0020,.0010,.0002)}
 {const g=turn(soft,S(.066,.56,.0008),0);g.rotation.set(-.99,0,0);mesh(g,new T.TorusGeometry(.0128,.0016,8,36),chrome);mesh(g,new T.CylinderGeometry(.0118,.0118,.004,32),graphite,0,0,0,PI/2)}
 block(soft,shell,0,.395,-.170,.292,.268,1.02,.045)
 // the upper side lies flat: x to the right, y forward, z up
 const g=new T.Group();g.position.set(0,.530,0);g.rotation.x=-PI/2;g.userData.bake=true;soft.add(g)
 const mid=.185,len=.73;bezel(g,satin,0,mid,0,.272,len,.030,.0095,.003);bezel(g,gloss,0,mid,.0085,.260,len-.012,.026,.0055,.0022)
 const cap=(x,y,r,h,m,z=.0150)=>mesh(g,new T.CylinderGeometry(r,r*1.03,h,44),m,x,y,z+h/2,PI/2)
 const print=(x,y,w,h,z,draw,px=5200)=>{const m=tex((c,a,b)=>{c.clearRect(0,0,a,b);draw(c,a,b)},Math.round(w*px),Math.round(h*px));m.transparent=true;m.depthWrite=false;m.polygonOffset=true;m.polygonOffsetFactor=-2;m.polygonOffsetUnits=-2;const q=mesh(soft,new T.PlaneGeometry(w,h),m,x,.530+z,-y,-PI/2);q.receiveShadow=q.castShadow=false}
 // start button, bar with the hazard key, volume knob
 cap(-.092,.484,.0175,.004,chrome);cap(-.092,.484,.0150,.0056,graphite);print(-.092,.484,.026,.026,.0212,(c,w)=>{c.fillStyle='#e6eaec';c.textAlign='center';c.font='600 24px "Segoe UI"';c.fillText('START',w/2,w/2+2);c.fillText('STOP',w/2,w/2+27);c.strokeStyle='#e6eaec';c.lineWidth=3;c.beginPath();c.arc(w/2,w/2-34,9,-1,PI+1);c.stroke()})
 bezel(g,satin,0,.484,.0135,.114,.0265,.005,.0022,.0006);bezel(g,gloss,0,.484,.0150,.110,.0225,.004,.0022,.0005)
 print(0,.484,.108,.021,.0182,(c,w,h)=>{c.fillStyle='#dfe4e6';c.font='500 25px "Segoe UI"';c.textAlign='left';c.fillText('drive',36,h/2-3);c.fillText('select',36,h/2+24);c.textAlign='right';c.fillText('hold',w-40,h/2+10);c.strokeStyle='#ff3b30';c.lineWidth=5;c.lineJoin='round';for(const k of [26,13]){c.beginPath();c.moveTo(w/2,h/2-k*1.05);c.lineTo(w/2+k*1.1,h/2+k*.82);c.lineTo(w/2-k*1.1,h/2+k*.82);c.closePath();c.stroke()}})
 cap(.092,.484,.0180,.015,satin);cap(.092,.484,.0155,.0168,graphite);for(let i=0;i<30;i++){const a=i/15*PI;block(g,chrome,.092+.0184*cos(a),.484+.0184*sin(a),.0225,.0010,.0010,.012)}
 // gear selector in its frame
 bezel(g,satin,-.066,.350,.0135,.080,.182,.018,.0030,.0010);bezel(g,dark,-.066,.350,.0150,.073,.175,.016,.0026,.0006);bezel(g,graphite,-.066,.352,.0170,.050,.066,.012,.0090,.0040);bezel(g,satin,-.066,.352,.0290,.040,.007,.003,.0020,.0010)
 print(-.066,.412,.044,.034,.0184,(c,w,h)=>{c.fillStyle='#e9edee';c.font='600 40px "Segoe UI"';c.textAlign='center';for(const [i,s] of ['R','N','D'].entries()){c.fillStyle=s==='D'?'#5ff0d0':'#e9edee';c.fillText(s,w*(.2+.3*i),h/2+14)}})
 bezel(g,gloss,-.066,.286,.0170,.030,.022,.005,.0030,.0010);print(-.066,.286,.020,.016,.0224,(c,w,h)=>{c.fillStyle='#e9edee';c.font='700 52px "Segoe UI"';c.textAlign='center';c.fillText('P',w/2,h/2+18)})
 // tray that charges a telephone: soft ribs
 bezel(g,satin,.056,.350,.0135,.112,.182,.016,.0026,.0008);bezel(g,dark,.056,.350,.0150,.105,.175,.014,.0022,.0005);for(let i=0;i<19;i++)mesh(g,new T.CylinderGeometry(.0027,.0027,.094,8,1,true),graphite,.056,.270+i*.0089,.0166,0,0,PI/2)
 // two cup holders, then the armrest
 bezel(g,satin,0,.176,.0135,.232,.118,.050,.0026,.0008);bezel(g,dark,0,.176,.0148,.226,.112,.047,.0020,.0004);for(const x of [-.054,.054]){mesh(g,new T.TorusGeometry(.0428,.0022,8,40),satin,x,.176,.0172);mesh(g,new T.CylinderGeometry(.0425,.0425,.002,40),air,x,.176,.0166,PI/2);mesh(g,new T.TorusGeometry(.030,.0009,6,36),graphite,x,.176,.0178)}
 block(soft,fabric,0,.566,.140,.246,.074,.430,.030);cord(soft,thread,[[-.112,.594,-.055],[-.113,.5975,.02],[-.113,.5975,.25],[-.112,.594,.335]],.0008,30,4);cord(soft,thread,[[.112,.594,-.055],[.113,.5975,.02],[.113,.5975,.25],[.112,.594,.335]],.0008,30,4)
}

function door(soft,k,air){
 const a=DOOR+GAP,b=L-.002,z=s=>RAIL.at(s).z,arm=s=>smoothstep(-.43,-.27,z(s)),end=s=>1-smoothstep(.40,.60,z(s)),span=k>0?[a,b]:[-b,-a]
 // recess under the fabric, armrest, pocket
 loft(soft,shell,...span,s=>{const q=arm(abs(s))*end(abs(s));return smooth([[-.012,.7305],[-.022,.722],[-.026,.700],[mix(-.024,-.012,q),mix(.672,.668,q)],[mix(-.022,.048,q),mix(.640,.660,q)],[mix(-.020,.080,q),mix(.610,.652,q)],[mix(-.018,.090,q),mix(.580,.630,q)],[mix(-.016,.080,q),mix(.540,.585,q)],[mix(-.014,.040,q),mix(.480,.510,q)],[-.008,.420],[.020,.340],[.022,.230],[.010,.160]],3)},.02)
 // handle in a dark recess
 const sh=sOf(-.262),h=turn(soft,at(k*sh,-.0045,.862),angle(k*sh));{const O=outline([[-.098,-.030,.022],[.098,-.030,.022],[.098,.030,.022],[-.098,.030,.022]]),on=(x,y,d)=>[x,y,d];mesh(h,sheet(O,on,20,2),gloss);mesh(h,rim(O,on,[[0,0],[.0006,.0026],[.0022,.0034],[.0036,.0022],[.0038,-.006]]),satin)}
 mesh(h,surface(40,14,(u,v)=>{const x=mix(-.082,.082,u),e=Math.pow(max(0,1-Math.pow(abs(x)/.082,6)),.5),a=v*2*PI,bend=.018*(1-Math.pow(x/.082,2));return [x,.0105*e*sin(a)+.006*x/.082*-k,.010+bend+.0045*e*cos(a)]}),satin)
 // keys for the windows, on the armrest
 const sw=sOf(-.150),q=at(k*sw,.047,.6625);const w=turn(soft,q,0);w.rotation.x=-PI/2;bezel(w,satin,0,0,-.004,.070,.206,.014,.0045,.0010);bezel(w,gloss,0,0,-.002,.065,.201,.012,.0040,.0010)
 for(let j=0;j<4;j++)bezel(w,graphite,-.0145+.029*(j%2),.050-.040*Math.floor(j/2),.0020,.022,.030,.004,.0050,.0022);bezel(w,graphite,0,-.056,.0020,.044,.020,.005,.0030,.0014)
}

// ---- the screens instead of door mirrors, in the front corner of each door: face, slim edge, and a body that runs into the corner
export function wedge(parent,k,face){
 const p=new T.Group();p.position.set(k*.728,.946,-.512);p.rotation.set(-.05,-k*.86,0,'YXZ');parent.add(p)
 const O=outline([[-.079,.041,.016],[.079,.041,.016],k<0?[.074,-.041,.014]:[.052,-.041,.030],k<0?[-.052,-.041,.030]:[-.074,-.041,.014]]),on=(x,y,d)=>[x,y,d]
 const out=new T.Vector3(k,0,-.62).normalize().applyAxisAngle(new T.Vector3(0,1,0),k*.86)
 const q=mesh(p,sheet(O,on,40,6),face);q.castShadow=false
 mesh(p,rim(O,on,[[0,0],[.0022,.0003],[.0042,-.0004],[.0056,-.0022],[.0061,-.0050]]),gloss)
 mesh(p,rim(O,(x,y,d)=>{const f=-d*7;return [x*(1-.10*f)+out.x*f*.085,y*(1-.30*f)-.010*f,-.005+out.z*f*.085]},[[.0061,0],[.0058,-.012],[.0040,-.045],[0,-.09],[-.004,-.142]]),pad)
 return {p,q}
}
// boxes and bars inside turned groups become direct children, so that batch() can join them
export function flatten(parent){parent.updateMatrixWorld(true);const inv=new T.Matrix4().copy(parent.matrixWorld).invert();for(const g of [...parent.children])if(g.userData.bake){const list=[];g.traverse(o=>o.isMesh&&list.push(o));for(const o of list){const m=new T.Matrix4().multiplyMatrices(inv,o.matrixWorld);o.removeFromParent();m.decompose(o.position,o.quaternion,o.scale);parent.add(o)}g.removeFromParent()}}
export const finishes=[[pad,6,6],[shell,6,6],[seat,5,5]]
