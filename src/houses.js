// Parametric buildings for the three districts and the proving grounds.
// Real geometry for reveals, sills, timber, balconies and roofs. Walls use
// photo scans. Rooms behind the panes come from the glass shader.
import * as T from 'three'
import {WALL} from './site-materials.js'
const {sin,cos,abs,min,max,floor,ceil,PI,round,hypot}=Math
function rng(a){a|=0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
const pick=(r,a)=>a[floor(r()*a.length)]
// A wall plane: u to the right as seen from outside, v up, d outward.
class Face{
 constructor(kit,x,z,y,h,out,width){this.kit=kit;this.x=x;this.z=z;this.y=y;this.o=[sin(h),-cos(h)];this.r=[-cos(h),-sin(h)];this.out=out;this.width=width;this.h=h;this.dist=1}
 p(u,v,d=0){const k=this.out+d;return [this.x+this.o[0]*k+this.r[0]*u,this.y+v,this.z+this.o[1]*k+this.r[1]*u]}
 rect(u0,v0,u1,v1,d,tint,shift=0){if(u1-u0<.005||v1-v0<.005)return;this.kit.walls.quad(this.p(u0,v0,d),this.p(u1,v0,d),this.p(u1,v1,d),this.p(u0,v1,d),[[u0,v0],[u1,v0],[u1,v1],[u0,v1]].map(m=>({metre:[m[0]+shift,m[1]],tint})))}
 // Box that stands out of the wall: front, both cheeks, top and bottom.
 slab(u0,v0,u1,v1,d0,d1,tint){
  const q=(a,b,c,d,m)=>this.kit.walls.quad(a,b,c,d,m.map(metre=>({metre,tint}))),p=(u,v,d)=>this.p(u,v,d),D=d1-d0
  q(p(u0,v0,d1),p(u1,v0,d1),p(u1,v1,d1),p(u0,v1,d1),[[u0,v0],[u1,v0],[u1,v1],[u0,v1]])
  q(p(u0,v0,d0),p(u0,v0,d1),p(u0,v1,d1),p(u0,v1,d0),[[0,v0],[D,v0],[D,v1],[0,v1]]);q(p(u1,v0,d1),p(u1,v0,d0),p(u1,v1,d0),p(u1,v1,d1),[[0,v0],[D,v0],[D,v1],[0,v1]])
  q(p(u0,v1,d1),p(u1,v1,d1),p(u1,v1,d0),p(u0,v1,d0),[[u0,0],[u1,0],[u1,D],[u0,D]]);q(p(u0,v0,d0),p(u1,v0,d0),p(u1,v0,d1),p(u0,v0,d1),[[u0,0],[u1,0],[u1,D],[u0,D]])
 }
 // Wall with rectangular openings [u0,v0,u1,v1].
 wall(u0,v0,u1,v1,holes,tint,shift=0){
  const X=[...new Set([u0,u1,...holes.flatMap(h=>[h[0],h[2]])])].filter(x=>x>=u0-1e-6&&x<=u1+1e-6).sort((a,b)=>a-b),Y=[...new Set([v0,v1,...holes.flatMap(h=>[h[1],h[3]])])].filter(y=>y>=v0-1e-6&&y<=v1+1e-6).sort((a,b)=>a-b)
  for(let j=0;j<Y.length-1;j++){
   const y=(Y[j]+Y[j+1])/2,row=holes.filter(h=>y>h[1]&&y<h[3]);let from=null
   for(let i=0;i<X.length-1;i++){const x=(X[i]+X[i+1])/2,open=row.some(h=>x>h[0]&&x<h[2]);if(!open&&from==null)from=X[i];if(from!=null&&(open||i===X.length-2)){this.rect(from,Y[j],open?X[i]:X[i+1],Y[j+1],0,tint,shift);from=null}}
  }
 }
 // Recessed pane with reveals. style 0 house window, 1 shop, 2 office.
 pane(u0,v0,u1,v1,id,style,tint,depth=.16){
  const q=(a,b,c,d,w,h,shade)=>this.kit.walls.quad(a,b,c,d,[[0,0],[w,0],[w,h],[0,h]].map(metre=>({metre,tint:[tint[0]*shade,tint[1]*shade,tint[2]*shade,tint[3]]}))),p=(u,v,d)=>this.p(u,v,d),w=u1-u0,h=v1-v0,D=-depth
  q(p(u0,v0,0),p(u0,v0,D),p(u0,v1,D),p(u0,v1,0),depth,h,.82);q(p(u1,v0,D),p(u1,v0,0),p(u1,v1,0),p(u1,v1,D),depth,h,.82)
  q(p(u0,v1,D),p(u1,v1,D),p(u1,v1,0),p(u0,v1,0),w,depth,.66);q(p(u0,v0,0),p(u1,v0,0),p(u1,v0,D),p(u0,v0,D),w,depth,1)
  this.kit.panes.quad(p(u0,v0,D),p(u1,v0,D),p(u1,v1,D),p(u0,v1,D),[[0,0],[w,0],[w,h],[0,h]].map(metre=>({metre,room:[w,h,id,style>=1&&style<2?style===1?display(this.dist*8+floor(id*7.3)%8):style:style]})))
 }
 // A strip of photographed plants standing on v0, two crossed layers for depth.
 plants(u0,u1,v0,d,k,seed){
  const m=this.kit.boards?.plants;if(!m)return
  const w=u1-u0,hgt=min(.55,w/1.8)
  for(let l=0;l<2;l++){
   const t=(k+l)%4,x0=(seed*.37+l*.3)%.4,x1=x0+.6,y0=1-(t+1)/4+.004,y1=1-t/4-.004,dd=d+l*.07,p=(u,v)=>this.p(u,v,dd)
   m.quad(p(u0,v0-.03+l*.03),p(u1,v0-.03+l*.03),p(u1,v0-.03+l*.03+hgt),p(u0,v0-.03+l*.03+hgt),[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(uv=>({uv})))
  }
 }
 board(u0,v0,u1,v1,d,country,index){
  const m=this.kit.boards?.[country];if(!m)return
  const c=index%2,r=floor(index/2)%8,x0=c/2+.004,x1=c/2+.496,y1=1-r/8-.004,y0=1-(r+1)/8+.004,p=(u,v)=>this.p(u,v,d)
  m.quad(p(u0,v0),p(u1,v0),p(u1,v1),p(u0,v1),[[x0,y0],[x1,y0],[x1,y1],[x0,y1]].map(uv=>({uv})))
 }
}
const PLASTER=new Set([WALL.plaster,WALL.plasterA,WALL.plasterB])
// Detail passes use their own generator so the layout of a house stays as it was.
const grey=[[.34,.34,.33],[.30,.27,.24],[.40,.40,.38],[.22,.22,.22]]
// Dark runs of water under sills, cut off above the next opening.
function stains(f,holes,ok,d,col){
 for(const h of holes){
  if(!ok(h)||d()<.25)continue
  const top=max(0,...holes.filter(g=>g!==h&&g[3]<=h[1]+.02&&g[2]>h[0]&&g[0]<h[2]).map(g=>g[3])),len=min(h[1]-.1-top-.04,.5+d()*1.2)
  if(len<.3)continue
  const w=.28+.5*d(),u0=d()<.5?h[0]+.02:h[2]-.02-w,y=h[1]-.1,k=floor(d()*8),q=(u,v)=>f.p(u,v,.008),m=f.kit.boards?.stains
  // Blended quad (own material, no depth write); alpha comes from a drawn streak strip.
  if(m)m.quad(q(u0,y-len),q(u0+w,y-len),q(u0+w,y),q(u0,y),[[k/8+.004,0],[(k+1)/8-.004,0],[(k+1)/8-.004,1],[k/8+.004,1]].map(uv=>({uv})))
 }
}
// Downpipe with a foot bend and clamps; cable run along the eaves with a drop to a box.
function pipe(f,u,top,d){
 const {steel,solid}=f.kit,c={color:grey[floor(d()*grey.length)]},p=(y,o=.075)=>f.p(u,y,o)
 steel.tube(p(.25),p(top-.15),.042,.042,c,8);steel.tube(p(.25),p(.08,.2),.042,.042,c,8)
 for(let y=.9;y<top-.3;y+=1.35)solid.box(...p(y,.045),.13,.035,.09,f.h,c)
}
function cable(f,u0,u1,y,d,drop=true){
 const {steel,solid}=f.kit,c={color:[.03,.03,.03]},n=5,sag=.12+.2*d(),pts=[...Array(n+1)].map((_,i)=>{const t=i/n;return f.p(u0+(u1-u0)*t,y-sag*4*t*(1-t)+(d()-.5)*.02,.1)})
 for(let i=0;i<n;i++)steel.tube(pts[i],pts[i+1],.006,.006,c,4)
 if(drop){const q=[f.p(u1,y,.1),f.p(u1,y-1.1-d()*1.3,.1)];steel.tube(q[0],q[1],.007,.007,c,4);const b=f.p(u1,q[1][1]-f.y,.12);solid.box(b[0],b[1]-.12,b[2],.26,.3,.1,f.h,{color:[.40,.40,.38]})}
}
function dish(f,u,v,d){
 const {solid}=f.kit,a=f.p(u,v,.34),b=f.p(u,v,.50+.05*d()),c={color:[.74,.74,.72]};solid.tube(a,b,.02,.32,c,12);solid.tube(f.p(u,v-.02,.08),a,.02,.02,c,5)
}
// Plate, bell panel, letter box, lamp beside a door.
function doorKit(f,h,d,de){
 const {solid}=f.kit,s=d()<.5?-1:1,u=s<0?h[0]-.3:h[2]+.3,box=(uu,v,w,hh,dd,color)=>{const q=f.p(uu,v,dd/2);solid.box(q[0],q[1],q[2],w,hh,dd,f.h,{color})}
 box(u,1.55,.17,.12,.02,[.10,.16,.36]);box(u,1.25,.1,.22,.03,[.22,.22,.22]);if(de)box(u,.95,.22,.12,.06,[.78,.62,.12])
 const q=f.p(u,2.15,.14);solid.box(q[0],q[1],q[2],.12,.18,.12,f.h,{color:[.78,.76,.68]})
}
// Window box with geraniums.
function planter(f,h,d){
 const {solid}=f.kit,w=h[2]-h[0]-.1,q=f.p((h[0]+h[2])/2,h[1]-.02,.18),dark=[.20,.12,.07]
 solid.box(q[0],q[1]-.06,q[2],w,.16,.2,f.h,{color:dark})
 f.plants(h[0]+.05,h[2]-.05,h[1]+.04,.14,floor(d()*4),floor(d()*100))
}
const DIST={de:0,us:1,cn:2},closed=(b,i)=>(b.seed*7+i*13)%13===0
const faces=(kit,b,y=b.y)=>[[0,b.l/2,b.w],[PI/2,b.w/2,b.l],[PI,b.l/2,b.w],[-PI/2,b.w/2,b.l]].map(([a,out,width])=>{const f=new Face(kit,b.x,b.z,y,b.h+a,out,width);f.dist=DIST[b.style]??1;return f})
const neighbour=(b,W,side)=>{
 // A blind party wall where the next house stands close by.
 const h=b.h+side*PI/2,x=b.x+sin(h)*(b.w/2+1.3),z=b.z-cos(h)*(b.w/2+1.3)
 return W.buildings.some(q=>q!==b&&abs(q.x-x)<30&&abs(q.z-z)<30&&(()=>{const dx=x-q.x,dz=z-q.z;return abs(dx*cos(q.h)+dz*sin(q.h))<q.w/2&&abs(dx*sin(q.h)-dz*cos(q.h))<q.l/2})())
}
export function house(kit,b){({de:german,us:american,cn:chinese,hall,pits:hall,shop:kiosk})[b.style]?.(kit,b,rng(b.seed+7))}
// --------------------------------------------------------------- Germany
function german(kit,b,r){
 const timbered=r()<.42,F=faces(kit,b),n=b.floors,H=2.95,tall=n*H+.35
 const plaster=pick(r,[[.52,.49,.43],[.55,.47,.33],[.47,.38,.30],[.45,.48,.44],[.56,.55,.51],[.42,.46,.50],[.54,.51,.38],[.50,.46,.45],[.46,.49,.47],[.38,.40,.41],[.60,.57,.48]]),pl=b.seed>>2&1?WALL.plasterB:WALL.plasterA,tint=[...plaster.map(v=>v*(timbered?.98:.92)),pl+(b.seed&1?.25:0)],white=[.58,.56,.50,pl+(b.seed&1?.25:0)]
 const beam=[.085,.055,.036,WALL.wood],base=pick(r,[[.30,.29,.28,WALL.sandstone],[.30,.29,.27,WALL.concrete]]),shutter=pick(r,[[.05,.13,.08],[.16,.05,.04],[.09,.11,.16],[.20,.14,.09]])
 F.forEach((f,k)=>{
  const party=k%2===1&&neighbour(b,kit.W,k===1?1:-1),front=k===0,w=f.width,half=w/2,body=timbered?white:tint
  if(party){f.wall(-half,-.6,half,tall,[],tint);return}
  const holes=[],bays=max(2,floor(w/(timbered?1.55:2.35))),step=w/bays,ww=timbered?.92:1.08,wh=1.38
  const shop=front&&b.shop,door=front&&!shop?floor(bays/2):-1
  for(let j=0;j<n;j++)for(let i=0;i<bays;i++){
   if(shop&&j===0||timbered&&i%2===1&&r()<.45)continue
   const u=-half+(i+.5)*step,v=j*H+.35+.82
   if(j===0&&i===door){holes.push([u-.55,.35-.3,u+.55,.35+2.1,'door']);continue}
   if(!front&&r()<.25||j>0&&(b.seed+i*7+j*3+k)%19===0)continue
   holes.push([u-ww/2,v,u+ww/2,v+wh,'window'])
  }
  if(shop){const m=max(2,round(w/3.4)),s=(w-.8)/m;for(let i=0;i<m;i++){const u=-half+.4+i*s;holes.push(i===floor(m/2)?[u+s/2-.55,.08,u+s/2+.55,2.45,'shop']:[u+.14,.62,u+s-.14,2.55,'shop'])}}
  f.wall(-half,-.6,half,tall,holes,body,(b.seed*5)%37)
  f.slab(-half,-.6,half,.34,-.02,.045,base)
  const d=rng(b.seed*13+k*7+1);stains(f,holes,h=>h[4]==='window',d,body)
  if(front&&d()<.7)pipe(f,(d()<.5?-1:1)*(half-.14),tall,d)
  if(front&&d()<.6)cable(f,-half+.1,half-.1,tall-.4-d()*.3,d)
  if(front&&n>1&&d()<.4)dish(f,(d()-.5)*w*.6,tall-1.4-d()*1.5,d)
  for(const h of holes){
   const id=(b.seed%997)+holes.indexOf(h)*3.7+k*53
   if(h[4]==='door'){doorKit(f,h,d,true);f.pane(h[0],h[1],h[2],h[3],id,3,body);f.slab(h[0]-.10,h[3],h[2]+.10,h[3]+.14,0,.10,base);f.slab(h[0]-.15,-.1,h[2]+.15,.07,0,.55,[.30,.29,.27,WALL.concrete]);continue}
   f.pane(h[0],h[1],h[2],h[3],id,h[4]==='shop'?closed(b,holes.indexOf(h))?4:display(goods.de[b.seed%16]):0,body)
   if(h[4]==='shop')continue
   if(front&&h[1]>.8&&d()<.35)planter(f,h,d)
   f.slab(h[0]-.07,h[1]-.06,h[2]+.07,h[1],-.02,.10,[.52,.50,.46,WALL.concrete])
   if(!timbered){const t=.10;f.slab(h[0]-t,h[1],h[0],h[3]+t,0,.022,[.62,.60,.55,WALL.plaster]);f.slab(h[2],h[1],h[2]+t,h[3]+t,0,.022,[.62,.60,.55,WALL.plaster]);f.slab(h[0],h[3],h[2],h[3]+t,0,.022,[.62,.60,.55,WALL.plaster])
    if(b.seed%3&&front)for(const s of [-1,1]){const a=s<0?h[0]-t-.46:h[2]+t+.02;f.slab(a,h[1]+.02,a+.44,h[3]-.02,0,.05,[...shutter,WALL.wood])}}
  }
  if(timbered){
   // Sill beams, posts, braces and rails of a half-timbered front.
   const d=[-.01,.035],from=b.shop||front?1:0,B=(u0,v0,u1,v1)=>f.slab(u0,v0,u1,v1,...d,beam)
   for(let j=from;j<=n;j++)B(-half,j*H+.35-.13,half,j*H+.35+.13)
   for(let j=from;j<n;j++){
    const y0=j*H+.48,y1=(j+1)*H+.22,win=holes.filter(h=>h[1]>y0-.2&&h[3]<y1+.2)
    for(const u of [-half+.09,half-.09])B(u-.09,y0,u+.09,y1)
    for(const h of win)for(const u of [h[0]-.08,h[2]+.08])B(u-.08,y0,u+.08,y1)
    for(let i=0;i<bays;i++){const u=-half+(i+.5)*step;if(!win.some(h=>abs((h[0]+h[2])/2-u)<step*.5)){B(u-.07,y0,u+.07,y1)}}
    B(-half,y0+.62,half,y0+.74)
    for(const s of [-1,1]){const u=s*(half-.18),e=s*(half-.18-min(1.2,step*.8));brace(f,u,y0,e,y1,.13,beam)}
   }
  }
  if(shop){f.slab(-half+.1,2.62,half-.1,3.18,0,.09,[.09,.085,.08,WALL.wood]);f.board(-min(half-.4,3.1),2.66,min(half-.4,3.1),3.14,.10,'de',b.seed%16)}
 })
 roof(kit,b,tall,b.seed%5<3?'eaves':'gable',r()<.75?pick(r,[[.150,.125,.115,WALL.clay],[.115,.095,.09,WALL.clay],[.175,.155,.14,WALL.clay]]):[.17,.165,.16,WALL.slate],F,timbered?white:tint,r)
}
function brace(f,u0,v0,u1,v1,w,tint){
 const l=hypot(u1-u0,v1-v0),nx=-(v1-v0)/l*w/2,ny=(u1-u0)/l*w/2,d=.034,q=[[u0-nx,v0-ny],[u0+nx,v0+ny],[u1+nx,v1+ny],[u1-nx,v1-ny]],A=q.map(([u,v])=>f.p(u,v,d)),m=[[0,0],[w,0],[w,l],[0,l]].map(metre=>({metre,tint}))
 const o=[f.o[0],0,f.o[1]],a=(q[1][0]-q[0][0])*(q[3][1]-q[0][1])-(q[1][1]-q[0][1])*(q[3][0]-q[0][0])
 a>0?f.kit.walls.quad(A[0],A[1],A[2],A[3],m,o):f.kit.walls.quad(A[1],A[0],A[3],A[2],m,o)
}
function roof(kit,b,y,type,tint,F,gable,r){
 // Ridge along the street (eaves) or across it (gable to the street).
 const a=type==='eaves',span=a?b.l:b.w,len=a?b.w:b.l,pitch=.95+.25*r(),rise=span/2*pitch,over=.45,h=b.h+(a?0:PI/2),Y=b.y+y
 const o=[sin(h),-cos(h)],q=[-cos(h),-sin(h)],P=(u,v,d)=>[b.x+o[0]*d+q[0]*u,Y+v,b.z+o[1]*d+q[1]*u],slope=hypot(span/2+over,rise+over*pitch)
 for(const s of [1,-1]){
  const E=span/2+over,low=-over*pitch,L=len/2+.3,A=P(-L*s,low,s*E),B=P(L*s,low,s*E),C=P(L*s,rise,0),D=P(-L*s,rise,0)
  kit.walls.quad(A,B,C,D,[[0,0],[2*L,0],[2*L,slope],[0,slope]].map(metre=>({metre,tint})))
  // Underside of the overhang and the gutter.
  const e=.12;kit.walls.quad(P(L*s,low-e,s*E),P(-L*s,low-e,s*E),P(-L*s,rise-e,0),P(L*s,rise-e,0),[[0,0],[2*L,0],[2*L,slope],[0,slope]].map(metre=>({metre,tint:[.12,.09,.07,WALL.wood]})))
  kit.walls.quad(P(-L*s,low-e,s*E),P(L*s,low-e,s*E),B,A,[[0,0],[2*L,0],[2*L,e],[0,e]].map(metre=>({metre,tint:[.20,.16,.12,WALL.wood]})))
  kit.steel.tube(P(-L,low-.06,s*(E+.07)),P(L,low-.06,s*(E+.07)),.07,.07,{color:[.36,.33,.30]},8)
 }
 // Rafter ends under the eaves, a few slipped tiles, snow guards on the slope.
 const dd=rng(b.seed*31+5)
 for(const s of [1,-1]){
  const E=span/2+over,low=-over*pitch,L=len/2+.3,A=P(-L*s,low,s*E),B=P(L*s,low,s*E),C=P(L*s,rise,0),D=P(-L*s,rise,0),pt=(t,q,o=0)=>[0,1,2].map(i=>A[i]+(B[i]-A[i])*t+(D[i]-A[i])*q+o*nrm[i])
  const nrm=(()=>{const u=[B[0]-A[0],B[1]-A[1],B[2]-A[2]],v=[D[0]-A[0],D[1]-A[1],D[2]-A[2]],n=[u[1]*v[2]-u[2]*v[1],u[2]*v[0]-u[0]*v[2],u[0]*v[1]-u[1]*v[0]],l=hypot(...n)||1;return n.map(q=>q/l)})()
  for(let u=-L+.4;u<L-.3;u+=.62)kit.solid.box(...P(u*s,low-.04,s*(E-.22)),.1,.14,.42,h,{color:[.11,.08,.06]})
  for(let i=0;i<3;i++){const t=.05+.9*dd(),q=.12+.75*dd(),w=.5/(2*L),hq=.3/slope,col=dd()<.5?.7:1.3;kit.walls.quad(pt(t,q,.025),pt(t+w,q,.025),pt(t+w,q+hq,.025),pt(t,q+hq,.025),[[0,0],[.5,0],[.5,.3],[0,.3]].map(metre=>({metre,tint:[tint[0]*col,tint[1]*col,tint[2]*col,WALL.clay]})),nrm)}
  if(b.seed%3===0)kit.steel.tube(pt(.03,.2,.07),pt(.97,.2,.07),.014,.014,{color:[.3,.3,.3]},5)
 }
 // Gable triangles with a window.
 for(const s of [1,-1]){
  const h2=h+(s>0?PI/2:-PI/2),f=new Face(kit,b.x,b.z,Y,h2,len/2,span),half=span/2,m=(u,v)=>({metre:[u,v],tint:gable})
  const k=[f.p(-half,0),f.p(half,0),f.p(0,rise)].map((p,i)=>kit.walls.v(...p,f.o[0],0,f.o[1],m([-half,half,0][i],[0,0,rise][i])));kit.walls.tri(k[0],k[1],k[2])
  if(rise>2.4&&!(a&&neighbour(b,kit.W,s))){f.slab(-.62,.62,.62,.72,0,.10,[.5,.48,.44,WALL.concrete]);const d=.03;kit.panes.quad(f.p(-.48,.75,d),f.p(.48,.75,d),f.p(.48,1.85,d),f.p(-.48,1.85,d),[[0,0],[.96,0],[.96,1.1],[0,1.1]].map(metre=>({metre,room:[.96,1.1,b.seed%977,0]})));if(PLASTER.has(floor(gable[3]))&&b.seed%2)for(const e of [-1,1])brace(f,e*half*.8,.1,e*half*.12,rise*.86,.14,[.085,.055,.036,WALL.wood])}
 }
 // Dormers and a chimney.
 if(a)for(let i=0,n=max(1,floor(b.w/4.6));i<n;i++){
  const u=-b.w/2+(i+.5)*b.w/n,d0=span/2*.62,base=rise*.38,f=new Face(kit,b.x-0,b.z,Y,h,0,1),w=.72,top=base+1.25,back=span/2*(1-top/rise)
  const fr=(uu,v,d)=>{const p=P(-uu,v,d);return p},U=-u
  const wq=(p,m,t)=>kit.walls.quad(...p,m.map(metre=>({metre,tint:t})))
  const g=(uu,v,d)=>P(U+uu,v,d)
  wq([g(-w,base-.1,d0),g(w,base-.1,d0),g(w,top,d0),g(-w,top,d0)],[[0,0],[2*w,0],[2*w,1.3],[0,1.3]],gable)
  kit.panes.quad(g(-.45,base+.12,d0+.02),g(.45,base+.12,d0+.02),g(.45,top-.12,d0+.02),g(-.45,top-.12,d0+.02),[[0,0],[.9,0],[.9,1],[0,1]].map(metre=>({metre,room:[.9,1,b.seed%911+i*3,0]})))
  for(const s of [1,-1]){const p=[g(s*w,base-.1,d0),g(s*w,top,d0),g(s*w,top,back)];const k=p.map(v=>kit.walls.v(...v,q[0]*s,0,q[1]*s,{metre:[0,0],tint}));s>0?kit.walls.tri(k[0],k[2],k[1]):kit.walls.tri(k[0],k[1],k[2])}
  const e=.14,rt=.34;for(const s of [1,-1]){const p=[g(s*(w+e),top-.05,d0+e),g(0,top+rt,d0+e),g(0,top+rt,max(.05,back-1)),g(s*(w+e),top-.05,max(.05,back-.4))];s>0?wq([p[0],p[3],p[2],p[1]],[[0,0],[1.5,0],[1.5,1],[0,1]],tint):wq([p[1],p[2],p[3],p[0]],[[0,0],[1.5,0],[1.5,1],[0,1]],tint)}
 }
 const c=P(len*.27*(b.seed%2?1:-1),rise+.35,span*.08);kit.walls.box(c[0],c[1],c[2],.62,1.5,.55,h,{metre:[0,0],tint:[.15,.14,.13,WALL.darkBrick]})
 kit.solid.box(c[0],c[1]+.82,c[2],.72,.10,.65,h,{color:[.25,.24,.23]})
 if(b.seed%2){const m=[c[0],c[1]+.85,c[2]],e={color:[.55,.55,.53]};kit.steel.tube(m,[m[0],m[1]+2.2,m[2]],.015,.015,e,4);for(let i=0;i<4;i++){const y=m[1]+.9+i*.4,hl=.5-i*.06;kit.steel.tube([m[0]-cos(h)*hl,y,m[2]-sin(h)*hl],[m[0]+cos(h)*hl,y,m[2]+sin(h)*hl],.008,.008,e,3)}}
}
// --------------------------------------------------------------- America
function american(kit,b,r){
 const F=faces(kit,b),n=b.floors,H=3.55,G=4.3,tall=G+(n-1)*H+.9,vary=.85+.3*rng(b.seed+3)(),brick0=pick(r,[[.175,.16,.155,WALL.brick],[.145,.135,.13,WALL.darkBrick],[.30,.285,.265,WALL.tanBrick],[.40,.41,.41,WALL.tanBrick],[.11,.105,.10,WALL.darkBrick],[.36,.33,.28,WALL.block],[.44,.42,.38,WALL.block]]),brick=[brick0[0]*vary,brick0[1]*vary,brick0[2]*vary,brick0[3]],stone=[.46,.43,.37,WALL.concrete],arched=r()<.3
 const trim=pick(r,[[.05,.075,.065],[.07,.05,.04],[.045,.055,.08],[.10,.095,.085]])
 F.forEach((f,k)=>{
  const w=f.width,half=w/2,front=k===0,party=k%2===1&&neighbour(b,kit.W,k===1?1:-1)
  if(party){f.wall(-half,-.6,half,tall,[],[brick[0]*.8,brick[1]*.8,brick[2]*.8,brick[3]]);return}
  const holes=[],bays=max(2,round(w/2.9)),step=w/bays,ww=1.18,wh=1.95
  for(let j=1;j<n;j++)for(let i=0;i<bays;i++){if(!front&&r()<.3||(b.seed+i*5+j*3+k)%17===0)continue;const u=-half+(i+.5)*step,v=G+(j-1)*H+.75;holes.push([u-ww/2,v,u+ww/2,v+wh])}
  const shops=front||k%2===1&&b.seed%3===0,m=max(1,round(w/5.6)),s=w/m
  if(shops)for(let i=0;i<m;i++){const u=-half+i*s;holes.push([u+.45,.48,u+s*.5-.62,3.05,1],[u+s*.5-.5,.04,u+s*.5+.5,3.05,1],[u+s*.5+.62,.48,u+s-.45,3.05,1])}
  else for(let i=0;i<bays;i+=2){const u=-half+(i+.5)*step;holes.push([u-.6,1.3,u+.6,2.9])}
  f.wall(-half,-.6,half,tall,holes,brick,b.seed%13)
  const d=rng(b.seed*11+k*5+2);stains(f,holes,h=>!h[4],d,brick)
  if(front&&d()<.6)pipe(f,(d()<.5?-1:1)*(half-.2),tall-.9,d)
  if(front&&d()<.7)cable(f,-half+.1,half-.1,G+.6+d(),d)
  holes.forEach((h,i)=>{
   const id=(b.seed%991)+i*3.3+k*71;f.pane(h[0],h[1],h[2],h[3],id,h[4]?closed(b,i+k)?4:display(goods.us[(b.seed+floor(((h[0]+h[2])/2+half)/s)*5)%16]):0,h[4]?[...trim,WALL.wood]:brick,h[4]?.22:.18)
   if(h[4])return
   if(h[1]>G&&d()<.28){const q=f.p((h[0]+h[2])/2,h[1]+.2,.12);kit.solid.box(q[0],q[1],q[2],.62,.4,.5,f.h,{color:[.50+.12*d(),.50+.12*d(),.48+.1*d()]})}
   f.slab(h[0]-.10,h[1]-.13,h[2]+.10,h[1],-.02,.08,stone);f.slab(h[0]-.14,h[3],h[2]+.14,h[3]+(arched?.34:.24),-.02,.05,stone)
  })
  if(shops){
   // Cast-iron shopfront: piers, sign band and awnings.
   for(let i=0;i<=m;i++){const u=min(half-.2,max(-half+.2,-half+i*s));f.slab(u-.2,-.1,u+.2,3.35,0,.12,[...trim,WALL.wood])}
   f.slab(-half,3.35,half,4.0,0,.16,[...trim,WALL.wood]);f.slab(-half,4.0,half,4.14,0,.30,stone)
   for(let i=0;i<m;i++){const u=-half+(i+.5)*s;if(front)f.board(u-min(s*.42,2.6),3.40,u+min(s*.42,2.6),3.94,.17,'us',(b.seed+i*5)%16);if((b.seed+i)%3===0)awning(f,u-s*.42,u+s*.42,3.32,pick(r,[[.30,.03,.03],[.03,.12,.07],[.04,.07,.2],[.35,.32,.27]]))}
  }
  // Cornice with brackets.
  f.slab(-half-.05,tall-.62,half+.05,tall-.42,0,.22,stone);f.slab(-half-.1,tall-.42,half+.1,tall-.12,0,.42,stone);f.slab(-half,tall-.95,half,tall-.85,0,.06,stone)
  for(let u=-half+.4;u<half;u+=.82)f.slab(u-.07,tall-.85,u+.07,tall-.42,0,.30,stone)
  if(front&&n>=3&&b.seed%4===0)fireEscape(kit,f,-half+step*1.5,G,H,n)
 })
 const top=b.y+tall;kit.walls.box(b.x,top-.45,b.z,b.w-.5,.1,b.l-.5,b.h,{metre:[0,0],tint:[.11,.108,.105,WALL.concrete]})
 // Roof plant and, on some blocks, a wooden water tank.
 for(let i=0;i<2+b.seed%3;i++){const u=(r()-.5)*(b.w-5),v=(r()-.5)*(b.l-5),x=b.x+u*cos(b.h)-v*sin(b.h),z=b.z+u*sin(b.h)+v*cos(b.h);kit.solid.box(x,top+.35,z,1.6+r(),1.3,1.4+r(),b.h,{color:[.40,.41,.41]})}
 if(b.seed%5===0&&n>2){const x=b.x+b.w*.2*cos(b.h),z=b.z+b.w*.2*sin(b.h);for(const [i,j] of [[-1,-1],[1,-1],[1,1],[-1,1]])kit.solid.tube([x+i*.9,top-.4,z+j*.9],[x+i*.8,top+2.6,z+j*.8],.07,.07,{color:[.12,.11,.10]},6);kit.solid.tube([x,top+2.6,z],[x,top+5.3,z],1.45,1.4,{color:[.17,.12,.085]},18);kit.solid.tube([x,top+5.3,z],[x,top+6.4,z],1.6,.05,{color:[.10,.085,.075]},18)}
}
function awning(f,u0,u1,v,color){
 const {solid}=f.kit,p=(u,y,d)=>f.p(u,y,d),n=max(3,round((u1-u0)/.3)),s=(u1-u0)/n,P=1.15,hh=i=>{const t=sin(i*12.9898+u0*78.233)*43758.5453;return t-floor(t)}
 for(let i=0;i<n;i++){
  const a=u0+i*s,b=a+s,dirt=.7+.3*hh(i),k=i%2?[.55,.53,.48]:color,c={color:[k[0]*dirt,k[1]*dirt,k[2]*dirt]},sa=.07*sin(PI*i/n),sb=.07*sin(PI*(i+1)/n),fa=.03*sin(i*2.1),fb=.03*sin((i+1)*2.1)
  // Two cloth pieces down the slope; the middle sags and folds between the ribs.
  const m=(u,sg,fo)=>p(u,v-.33-sg-fo,.6)
  solid.quad(p(a,v,.14),p(b,v,.14),m(b,sb,fb),m(a,sa,fa),c);solid.quad(m(b,sb,fb),m(a,sa,fa),p(a,v,.14),p(b,v,.14),c)
  solid.quad(m(a,sa,fa),m(b,sb,fb),p(b,v-.62-sb,P),p(a,v-.62-sa,P),c);solid.quad(p(b,v-.62-sb,P),p(a,v-.62-sa,P),m(a,sa,fa),m(b,sb,fb),c)
  // Valance, every second piece a little longer, grey at the lower edge.
  const L=i%2?.2:.26,g={color:[k[0]*dirt*.82,k[1]*dirt*.82,k[2]*dirt*.82]}
  solid.quad(p(a,v-.62-sa-L,P),p(b,v-.62-sb-L,P),p(b,v-.62-sb,P),p(a,v-.62-sa,P),g);solid.quad(p(b,v-.62-sb-L,P),p(a,v-.62-sa-L,P),p(a,v-.62-sa,P),p(b,v-.62-sb,P),g)
 }
 for(const u of [u0,u1])f.kit.steel.tube(p(u,v,.1),p(u,v-.64,P),.012,.012,{color:[.18,.18,.18]},4)
}
function fireEscape(kit,f,u,G,H,n){
 const c={color:[.045,.045,.05]},{steel}=kit,bar=(a,b,r=.022)=>steel.tube(f.p(...a),f.p(...b),r,r,c,5)
 for(let j=1;j<n;j++){
  const y=G+(j-1)*H+.42,w=1.9;for(let d=.1;d<=1.1;d+=.125)bar([u-w,y,d],[u+w,y,d],.014)
  for(const h of [0,.5,1])bar([u-w,y+h,1.12],[u+w,y+h,1.12]);for(const s of [-1,1])for(const h of [0,.5,1])bar([u+s*w,y+h,.05],[u+s*w,y+h,1.12])
  for(let q=-w;q<=w+.01;q+=.19)bar([q+u,y,1.12],[q+u,y+1,1.12],.009)
  if(j<n-1)for(const d of [.35,.85]){bar([u-w*.7,y,d],[u+w*.6,y+H,d],.03)}
  if(j<n-1)for(let q=0;q<1;q+=.085)bar([u-w*.7+w*1.3*q,y+H*q,.35],[u-w*.7+w*1.3*q,y+H*q,.85],.016)
 }
}
// ----------------------------------------------------------------- China
function chinese(kit,b,r){
 const F=faces(kit,b),n=b.floors,H=3.05,G=4.6,tall=G+(n-1)*H+1.1,skin0=pick(r,[[.82,.72,.60,WALL.panelCn],[.78,.68,.62,WALL.panelCn],[.60,.62,.66,WALL.panelCn],[.84,.82,.76,WALL.panelCn],[.62,.60,.58,WALL.concreteA],[.80,.76,.62,WALL.tileCn],[.74,.72,.68,WALL.tileCn],[.82,.70,.56,WALL.plasterB]]),skin=[skin0[0],skin0[1],skin0[2],skin0[3]+(b.seed>>1&1?.25:0)],accent=pick(r,[[.20,.18,.17,WALL.brick],[.26,.27,.28,WALL.tile],[.55,.53,.47,WALL.plasterB]]),office=n<10&&r()<.5
 F.forEach((f,k)=>{
  const w=f.width,half=w/2,wideSide=k%2===0,holes=[],bays=max(2,round(w/(office?2.2:3.5))),step=w/bays,balcony=[]
  for(let j=1;j<n;j++)for(let i=0;i<bays;i++){
   const u=-half+(i+.5)*step,v=G+(j-1)*H
   if(office){holes.push([u-step/2+.12,v+.75,u+step/2-.12,v+2.6,2]);continue}
   if(!wideSide&&i%2||(b.seed+i*5+j*3+k)%23===0)continue
   if(wideSide&&i%3===1){holes.push([u-1.25,v+.12,u+1.25,v+2.45,0]);if(k===0||k===2)balcony.push([u,v])}else holes.push([u-.75,v+.85,u+.75,v+2.35,0])
  }
  const m=max(1,round(w/5)),s=w/m;if(k!==2)for(let i=0;i<m;i++){const u=-half+i*s;holes.push([u+.25,.10,u+s-.25,3.3,1])}
  f.wall(-half,-.6,half,tall,holes,skin,(b.seed*3)%29)
  const d=rng(b.seed*17+k*3+4);stains(f,holes,h=>h[4]===0,d,skin);if(k!==2&&d()<.6)pipe(f,(d()<.5?-1:1)*(half-.15),tall-.4,d);if(k===0&&d()<.7)cable(f,-half+.1,half-.1,G+1.5+d()*2,d)
  holes.forEach((h,i)=>{f.pane(h[0],h[1],h[2],h[3],(b.seed%983)+i*2.9+k*61,h[4]===1?closed(b,i+k)?4:display(goods.cn[(b.seed+floor(((h[0]+h[2])/2+half)/s)*3+k)%16]):h[4],h[4]===1?[.12,.12,.12,WALL.tile]:skin,h[4]===1?.3:.14)
   if(h[4]===0&&h[1]>G&&h[3]-h[1]<1.8&&(i*7+b.seed)%3!==0){const u=(i%2?h[2]+.5:h[0]-.5),p=f.p(u,h[1]+.05,.30);kit.solid.box(p[0],p[1],p[2],.80,.55,.30,f.h,{color:[.56,.56,.54]});const q=f.p(u,h[1]+.05,.46);kit.solid.box(q[0],q[1],q[2],.44,.44,.02,f.h,{color:[.10,.10,.11]})}})
  for(const [u,v] of balcony){
   for(let q=0,m=1+floor(d()*3);q<m;q++){const x=u-1.2+d()*2.4,col=pick(d,[[.55,.42,.28],[.3,.3,.32],[.65,.2,.15],[.2,.35,.55],[.7,.7,.66]]),pp=f.p(x,v+.12+.2,.3+d()*.7);if(d()<.5)kit.solid.box(pp[0],pp[1],pp[2],.3+d()*.3,.4+d()*.2,.3+d()*.2,f.h,{color:col});else{kit.solid.tube([pp[0],pp[1]-.2,pp[2]],[pp[0],pp[1]+.05,pp[2]],.13,.17,{color:[.45,.22,.14]},7);kit.solid.tube([pp[0],pp[1]+.05,pp[2]],[pp[0],pp[1]+.4,pp[2]],.2,.05,{color:[.06,.16,.05]},6)}}
   if(d()<.6){const c={color:[.30,.30,.30]},y=v+2.15;kit.steel.tube(f.p(u-1.4,y,1.05),f.p(u+1.4,y,1.05),.015,.015,c,5);for(let q=0;q<4+floor(d()*4);q++){const x=u-1.3+q*.35+d()*.12,lenQ=.5+.5*d(),col=pick(d,[[.7,.7,.72],[.2,.3,.55],[.6,.2,.2],[.75,.7,.5],[.3,.45,.3],[.9,.9,.9]]),pp=f.p(x,y-lenQ/2-.03,1.05);kit.solid.box(pp[0],pp[1],pp[2],.32,lenQ,.02,f.h,{color:col})}}
   f.slab(u-1.5,v-.02,u+1.5,v+.12,0,1.25,accent)
   if(b.seed%3){f.slab(u-1.5,v+.12,u+1.5,v+1.05,1.15,1.25,accent);for(const e of [-1.5,1.42])f.slab(u+e,v+.12,u+e+.08,v+1.05,0,1.2,accent)}
   else{const d=1.22,W=3;kit.panes.quad(f.p(u-1.5,v+.12,d),f.p(u+1.5,v+.12,d),f.p(u+1.5,v+2.8,d),f.p(u-1.5,v+2.8,d),[[0,0],[W,0],[W,2.7],[0,2.7]].map(metre=>({metre,room:[W,2.7,b.seed%977+u*3+v,0]})))}
  }
  // Podium: shop signs in rows, coloured vertical bands above.
  if(k!==2){f.slab(-half,3.45,half,4.5,0,.38,[.30,.30,.31,WALL.tile]);for(let i=0;i<m;i++){const u=-half+(i+.5)*s;f.board(u-s*.47,3.5,u+s*.47,4.45,.40,'cn',(b.seed+i*3+k)%16)}}
  if(!office&&wideSide)for(let i=0;i<=bays;i+=3){const u=max(-half+.3,min(half-.3,-half+i*step));f.slab(u-.3,G,u+.3,tall,0,.10,accent)}
  f.slab(-half-.1,tall-.25,half+.1,tall,0,.18,accent)
 })
 const top=b.y+tall;kit.walls.box(b.x,top-.5,b.z,b.w-.4,.1,b.l-.4,b.h,{metre:[0,0],tint:[.24,.235,.22,WALL.concrete]})
 kit.walls.box(b.x,top+1.3,b.z,b.w*.24,3.4,b.l*.42,b.h,{metre:[0,0],tint:skin})
 if(b.seed%3===0){const f=F[0];f.board(-b.w*.32,tall+.3,b.w*.32,tall+2.7,-.6,'cn',(b.seed>>3)%16);for(const u of [-b.w*.3,0,b.w*.3]){const p=f.p(u,tall+1.2,-.9);kit.steel.box(p[0],p[1],p[2],.1,2.8,.1,b.h,{color:[.3,.3,.3]})}}
}
// ------------------------------------------------- halls, pits and shop
function hall(kit,b,r){
 const F=faces(kit,b),tall=b.height,skin=[.50,.51,.51,WALL.tile],dark=[.12,.14,.15,WALL.tile]
 F.forEach((f,k)=>{
  const w=f.width,half=w/2,holes=[],n=max(1,round(w/7)),s=w/n
  if(k===0||k===2)for(let i=0;i<n;i++){const u=-half+(i+.5)*s;holes.push([u-2.3,0,u+2.3,4.4,b.style==='pits'?1:(i%2?4:1)])}
  if(b.style==='pits'&&k===0)holes.push([-half+1.2,5.0,half-1.2,7.6,2])
  else for(let i=0;i<n;i++){const u=-half+(i+.5)*s;holes.push([u-1.9,tall-2.3,u+1.9,tall-1.1,2])}
  f.wall(-half,-.6,half,tall,holes,skin);holes.forEach((h,i)=>f.pane(h[0],h[1],h[2],h[3],b.seed%900+i*4+k*9,h[4]===1?display(9):h[4],dark,.25))
  f.slab(-half-.05,tall-.5,half+.05,tall,0,.12,dark);f.slab(-half,-.6,half,.5,0,.05,[.33,.32,.30,WALL.concrete])
 })
 kit.walls.box(b.x,b.y+tall-.2,b.z,b.w-.3,.1,b.l-.3,b.h,{metre:[0,0],tint:[.20,.20,.20,WALL.concrete]})
 if(b.text)F[0].board(-min(b.w*.35,8),tall-1.05+.05,min(b.w*.35,8),tall-.02,.14,'ncap',b.style==='pits'?1:0)
}
function kiosk(kit,b,r){
 const F=faces(kit,b),tall=b.height
 F.forEach((f,k)=>{const w=f.width,half=w/2,holes=[],n=max(1,round(w/3.4)),s=w/n;if(k!==2)for(let i=0;i<n;i++)holes.push([-half+i*s+.12,.12,-half+(i+1)*s-.12,3.1,1]);f.wall(-half,-.5,half,tall,holes,[.62,.62,.60,WALL.plaster]);holes.forEach((h,i)=>f.pane(h[0],h[1],h[2],h[3],b.seed+i*5+k*31,display(k===0?15:7),[.08,.09,.10,WALL.tile],.12));f.slab(-half-.6,tall-.75,half+.6,tall,0,.75,[.05,.16,.15,WALL.tile])})
 F[0].board(-5,tall-.70,5,tall-.05,.77,'ncap',2)
 kit.walls.box(b.x,b.y+tall-.05,b.z,b.w+1,.1,b.l+1,b.h,{metre:[0,0],tint:[.24,.24,.24,WALL.concrete]})
}
// ------------------------------------------------------------- shop signs
const names={
 de:['Bäckerei Lindner','Apotheke am Markt','Café Morgenrot','Buchhandlung','Metzgerei Vogt','Blumen Rosel','Eiscafé Venezia','Friseur Haarwerk','Weinstube','Modehaus Brandt','Salon Klar','Antiquariat','Gasthof Krone','Drogerie','Mode Kettler','Konditorei Tani'],
 us:['MAIN ST DINER','HARDWARE & PAINT','BARBER SHOP','PIZZA BY THE SLICE','LAUNDROMAT','BOOKS & RECORDS','COFFEE ROASTERS','RECORD EXCHANGE','LIBERTY PHARMACY','DELI · GROCERY','FLOWERS','TACOS AL PASTOR','NAILS & SPA','THRIFT STORE','THE BLUE NOTE','BAGELS'],
 cn:['兰州牛肉面','便民超市','大药房','重庆火锅','新华书屋','福建茶庄','手机维修','文具图书','美发沙龙','水果生鲜','川味饭店','五金建材','烟酒副食','服装店','早餐包子铺','数码配件'],
 ncap:['TANIT SAFETY LAB','TANIT RING','TANIT · SHOP · CAFÉ']
}
// The picture in public/house-shops.jpg behind the windows of each sign above.
// Every sign needs a picture that fits, or the bank sells sausages.
const goods={
 de:[0,2,7,3,1,4,7,6,7,5,6,3,7,2,5,0],
 us:[8,9,10,11,12,13,14,13,2,15,4,8,6,5,7,0],
 cn:[16,17,18,19,20,21,22,20,6,23,19,9,17,5,16,22]
}
const display=layer=>1+(layer+1)*.01
const dress={de:[['#23352b','#f0e7cf'],['#5a1f1b','#f5ecd8'],['#efe6d2','#3a2a1c'],['#1f2d44','#f2ead6']],us:[['#10231d','#f1d9a0'],['#241513','#f4efe4'],['#e9e2d2','#7a1712'],['#13233c','#f0eee6']],cn:[['#b4121b','#ffe36e'],['#c41a12','#ffffff'],['#0d5c3a','#ffffff'],['#f3c517','#a5120f'],['#1238a0','#ffffff']],ncap:[['#0d2229','#8ff2dc']]}
export function boardMaterials(illuminance){
 const out={}
 for(const k in names){
  const c=document.createElement('canvas');c.width=1536;c.height=1536;const g=c.getContext('2d'),w=768,h=192
  // Boards are painted over a photographed fascia surface (scuffs, rust runs, flaking paint) once it has loaded.
  const paint=photo=>names[k].forEach((t,i)=>{const [bg,fg]=dress[k][(i*7+3)%dress[k].length],x=i%2*w,y=floor(i/2)*h;g.globalCompositeOperation='source-over';g.fillStyle=bg;g.fillRect(x,y,w,h);if(photo){const q=(i*5+k.length)%4;g.globalCompositeOperation='multiply';g.drawImage(photo,q%2*512,floor(q/2)*512+(i*53)%380,512,128,x,y,w,h);g.globalCompositeOperation='source-over'}g.fillStyle=fg;g.textAlign='center';g.textBaseline='middle';g.font=(k==='de'?'600 96px Georgia,serif':k==='us'?'bold 92px "Franklin Gothic Medium","Arial Narrow",Arial':k==='cn'?'bold 124px "Microsoft YaHei",SimHei,sans-serif':'bold 84px Bahnschrift,Arial');g.fillText(t,x+w/2,y+h*.53,w*.92);if(k!=='cn'){g.strokeStyle=fg;g.globalAlpha=.55;g.lineWidth=4;g.strokeRect(x+12,y+12,w-24,h-24);g.globalAlpha=1}})
  paint(null)
  const map=new T.CanvasTexture(c);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8
  if(typeof Image!=='undefined'){const ph=new Image();ph.onload=()=>{paint(ph);map.needsUpdate=true};ph.src='public/house-fascia.jpg'}
  const m=out[k]=new T.MeshStandardMaterial({map,emissiveMap:map,emissive:0xffffff,emissiveIntensity:0,roughness:.45});m.userData={lidar:'sign'};illuminance.affect(m,'site-plain')
 }
 // Water runs under sills: soft streaks drawn on a canvas, blended black over the wall.
 {
  const c=document.createElement('canvas');c.width=512;c.height=256;const g=c.getContext('2d');g.fillStyle='#000';g.fillRect(0,0,512,256)
  let s=12345;const R=()=>{s=Math.imul(s^s>>>15,1|s)+0x6D2B79F5|0;return ((s^s>>>14)>>>0)/4294967296}
  for(let k=0;k<8;k++)for(let i=0;i<22;i++){
   const cx=k*64+10+R()*44,wd=.8+R()*3.2,len=90+R()*160,a=.45+R()*.5,gr=g.createLinearGradient(0,0,0,len);gr.addColorStop(0,`rgba(255,255,255,${a})`);gr.addColorStop(.55,`rgba(255,255,255,${a*.5})`);gr.addColorStop(1,'rgba(255,255,255,0)')
   g.fillStyle=gr;g.fillRect(cx,0,wd,len)
  }
  g.filter='blur(1.6px)';g.drawImage(c,0,0);g.filter='none'
  // Fade to the sides of every strip and towards the head.
  for(let k=0;k<8;k++){const e=g.createLinearGradient(k*64,0,k*64+64,0);e.addColorStop(0,'rgba(0,0,0,1)');e.addColorStop(.25,'rgba(0,0,0,0)');e.addColorStop(.75,'rgba(0,0,0,0)');e.addColorStop(1,'rgba(0,0,0,1)');g.fillStyle=e;g.fillRect(k*64,0,64,256)}
  const tex=new T.CanvasTexture(c);tex.anisotropy=4
  const sm=out.stains=new T.MeshBasicMaterial({color:0x17120d,alphaMap:tex,transparent:true,opacity:1,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-2,polygonOffsetUnits:-2})
 }
 // Cut-out photographs of window-box plants: four strips of 1024 x 320 with alpha.
 const pm=new T.TextureLoader().load('public/house-plants.png');pm.colorSpace=T.SRGBColorSpace;pm.anisotropy=8
 const pmat=out.plants=new T.MeshStandardMaterial({map:pm,alphaTest:.5,side:T.DoubleSide,roughness:.85});pmat.userData={lidar:'leaf'};illuminance.affect(pmat,'site-plain')
 return out
}
