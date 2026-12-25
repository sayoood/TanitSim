import * as T from 'three'
import {mergeGeometries} from '../vendor/BufferGeometryUtils.js'
// Wheel kit of the traffic cars (0.112): tyre with rounded shoulders, sidewall relief and lettering, grooved tread,
// seven rim designs (five alloy, one pressed steel with hub cap, one truck wheel), brake disc, caliper, wheel house.
// All parts are built here from profiles (lathe) and extruded spokes, axis = x, outer face = +x. Pure geometry, cached by size.
const {PI,sin,cos,sqrt,max,min,abs,floor}=Math
const h01=n=>{const s=sin(n*127.1+311.7)*43758.5453;return s-floor(s)}

// ---------- textures: tread, sidewall and dust of the rubber, painted once ----------
let tyreSet=null
function noise2(w,h,cell,seed){
 const gw=floor(w/cell)+2,gh=floor(h/cell)+2,g=new Float32Array(gw*gh);for(let i=0;i<g.length;i++)g[i]=h01(i*1.37+seed)
 const out=new Float32Array(w*h)
 for(let y=0;y<h;y++){const fy=y/cell,y0=floor(fy),ty=fy-y0,sy=ty*ty*(3-2*ty)
  for(let x=0;x<w;x++){const fx=x/cell,x0=floor(fx),tx=fx-x0,sx=tx*tx*(3-2*tx),i=y0*gw+x0
   out[y*w+x]=(g[i]*(1-sx)+g[i+1]*sx)*(1-sy)+(g[i+gw]*(1-sx)+g[i+gw+1]*sx)*sy}}
 return out
}
export function tyreTextures(){
 if(tyreSet)return tyreSet
 const W=2048,H=512,cv=document.createElement('canvas');cv.width=W;cv.height=H
 const c=cv.getContext('2d')
 // v layout of the tyre uv: 0..0.27 inner sidewall, 0.27..0.73 tread, 0.73..1 outer sidewall (outer = +x side)
 c.fillStyle='#000';c.fillRect(0,0,W,H)
 const v0=Math.round(H*.27),v1=Math.round(H*.73)
 // tread: five ribs split by four grooves, directional V sipes and lugs, height 0..255 (white = high)
 c.fillStyle='#d0d0d0';c.fillRect(0,v0,W,v1-v0)
 const tw=v1-v0
 c.fillStyle='#000'
 for(const f of [.18,.38,.62,.82]){const y=v0+tw*f;c.fillRect(0,y-tw*.035,W,tw*.07)}
 c.strokeStyle='#202020';c.lineCap='butt'
 for(let band=0;band<5;band++){
  const yA=v0+tw*[.04,.2,.4,.64,.84][band],yB=v0+tw*[.16,.36,.6,.8,.96][band],dir=band<2.5?1:-1
  const pitch=band===2?42:34,n=Math.round(W/pitch)
  c.lineWidth=band===2?2.4:4.2
  for(let i=0;i<n;i++){const x=i*pitch+(band%2)*pitch/2;c.beginPath();c.moveTo(x,yA);c.lineTo(x+dir*(band===2?8:20),yB);c.stroke()}
  if(band%2===0){c.lineWidth=1.4;for(let i=0;i<n*2;i++){const x=i*pitch/2+4;c.beginPath();c.moveTo(x,yA+(yB-yA)*.3);c.lineTo(x+dir*7,yB-(yB-yA)*.3);c.stroke()}}
 }
 // sidewall: fine rib ring, brand, size, DOT code; outer side carries the large text
 const sw0=Math.round(H*.73),sw1=H
 c.fillStyle='#777';c.fillRect(0,sw0,W,sw1-sw0);c.fillRect(0,0,W,v0)
 c.fillStyle='#8a8a8a';for(let i=0;i<W;i+=7){c.fillRect(i,sw0+(sw1-sw0)*.04,3,(sw1-sw0)*.08)}
 c.fillStyle='#b4b4b4';c.fillRect(0,sw0+(sw1-sw0)*.30,W,2);c.fillRect(0,sw0+(sw1-sw0)*.72,W,2)
 c.textBaseline='middle';c.fillStyle='#d8d8d8'
 c.font='bold 30px "Arial Narrow",Arial,sans-serif'
 const label='ROADMAX  PRIMACY TOURING   225/45 R18 95W   TUBELESS RADIAL   '
 for(let x=-40;x<W;x+=c.measureText(label).width){c.fillText(label,x,sw0+(sw1-sw0)*.52)}
 c.font='bold 17px Arial,sans-serif';c.fillStyle='#bdbdbd'
 c.fillText('DOT  4B2X  H5K9  1623',W*.62,sw0+(sw1-sw0)*.86)
 c.fillStyle='#9a9a9a';for(let a=0;a<4;a++){c.fillRect(W*(.1+a*.25),sw0+(sw1-sw0)*.18,26,5)}
 // inner sidewall: simple ribs and a plain label
 c.fillStyle='#8a8a8a';for(let i=0;i<W;i+=9)c.fillRect(i,v0*.2,4,v0*.2)
 c.fillStyle='#b0b0b0';c.font='bold 20px Arial,sans-serif';c.fillText('INSIDE   MADE IN EU',W*.3,v0*.62)
 const src=c.getImageData(0,0,W,H).data
 const hgt=new Float32Array(W*H),n1=noise2(W,H,3,11),n2=noise2(W,H,23,5),n3=noise2(W,H,90,2)
 for(let i=0;i<W*H;i++)hgt[i]=src[i*4]/255*.9+n1[i]*.07+n2[i]*.05
 const nm=new Uint8ClampedArray(W*H*4),al=new Uint8ClampedArray(W*H*4),ro=new Uint8ClampedArray(W*H*4)
 const k=5.0
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){
  const i=y*W+x,xl=hgt[y*W+(x+W-1)%W],xr=hgt[y*W+(x+1)%W],yu=hgt[max(0,y-1)*W+x],yd=hgt[min(H-1,y+1)*W+x]
  let nx=(xl-xr)*k,ny=(yu-yd)*k,nz=1,l=sqrt(nx*nx+ny*ny+nz*nz);nx/=l;ny/=l;nz/=l
  nm[i*4]=127.5+nx*127.5;nm[i*4+1]=127.5-ny*127.5;nm[i*4+2]=127.5+nz*127.5;nm[i*4+3]=255
  // albedo: dark grey rubber, lighter on the raised lettering (matt grey-brown ozone bloom), dust in the low parts
  const raised=hgt[i],dust=n3[i]*.55+n2[i]*.45,g=21+raised*17+dust*13
  al[i*4]=g*1.02;al[i*4+1]=g;al[i*4+2]=g*.97;al[i*4+3]=255
  const rg=210-raised*50+n1[i]*20;ro[i*4]=0;ro[i*4+1]=min(255,rg);ro[i*4+2]=0;ro[i*4+3]=255
 }
 const tex=(d,srgb)=>{const cc=document.createElement('canvas');cc.width=W;cc.height=H;cc.getContext('2d').putImageData(new ImageData(d,W,H),0,0)
  const t=new T.CanvasTexture(cc);t.wrapS=T.RepeatWrapping;t.flipY=false;t.anisotropy=8;if(srgb)t.colorSpace=T.SRGBColorSpace;return t}
 tyreSet={normal:tex(nm),albedo:tex(al,true),rough:tex(ro)}
 return tyreSet
}

// ---------- materials ----------
const mats=new Map()
const once=(k,f)=>{if(!mats.has(k))mats.set(k,f());return mats.get(k)}
export const finishes={
 silver:{face:[0x9a9fa4,1,.33],lip:[0xb4b8bc,1,.22]},
 machined:{face:[0x2b2e32,.8,.34],lip:[0xc4c8cc,1,.2]},
 anthracite:{face:[0x34373b,.85,.36],lip:[0x34373b,.85,.36]},
 black:{face:[0x0d0d0f,.55,.24],lip:[0x0d0d0f,.55,.24]},
 gunmetal:{face:[0x5a5e63,.9,.3],lip:[0x6a6e73,.95,.26]},
 steel:{face:[0xd4d6d6,.25,.5],lip:[0xb9bdc0,.9,.4]},
 truck:{face:[0xa8aeb2,.7,.5],lip:[0xa0a5a8,.8,.45]}
}
export function wheelMaterial(kind,spec,near){
 return once(kind+(spec??'')+(near?'n':'f'),()=>{
  switch(kind){
   case 'rubber':{const t=tyreSet??tyreTextures()
    return near?new T.MeshStandardMaterial({color:0xffffff,map:t.albedo,normalMap:t.normal,normalScale:new T.Vector2(1.1,1.1),roughnessMap:t.rough,roughness:1,metalness:0,envMapIntensity:.55})
     :new T.MeshStandardMaterial({color:0x1f1f20,map:t.albedo,roughness:.9,metalness:0,envMapIntensity:.45})}
   case 'rim':{const f=finishes[spec][near==='lip'?'lip':'face']
    return new T.MeshStandardMaterial({color:f[0],metalness:f[1],roughness:f[2],envMapIntensity:1.0,side:T.DoubleSide})}
   case 'lip':{const f=finishes[spec].lip
    return new T.MeshStandardMaterial({color:f[0],metalness:f[1],roughness:f[2],envMapIntensity:1.0,side:T.DoubleSide})}
   case 'barrel':return new T.MeshStandardMaterial({color:0x35383b,metalness:.9,roughness:.5,envMapIntensity:.6,side:T.DoubleSide})
   case 'disc':return new T.MeshStandardMaterial({color:0x6c6a68,metalness:.85,roughness:.42,envMapIntensity:.7,side:T.DoubleSide})
   case 'hub':return new T.MeshStandardMaterial({color:0x16171a,metalness:.7,roughness:.5,envMapIntensity:.7,side:T.DoubleSide})
   case 'cap':return new T.MeshStandardMaterial({color:0x101113,metalness:.3,roughness:.28,envMapIntensity:1,side:T.DoubleSide})
   case 'nut':return new T.MeshStandardMaterial({color:0xaeb2b6,metalness:1,roughness:.3,envMapIntensity:1})
   case 'caliper':return new T.MeshStandardMaterial({color:spec,metalness:.15,roughness:.35,envMapIntensity:.8})
   case 'house':return new T.MeshStandardMaterial({color:0x0b0b0c,metalness:0,roughness:.95,side:T.DoubleSide,envMapIntensity:.15})
  }
 })
}

// ---------- geometry ----------
function lathe(pts,seg,{uv='v',phi=[0,2*PI],uvRep=1}={}){
 const g=new T.LatheGeometry(pts.map(p=>new T.Vector2(p[0],p[1])),seg,phi[0],phi[1])
 g.rotateZ(-PI/2)
 return g
}
function tyreGeometry(R,w,rr,seg,fine){
 const hw=w/2,sh=min(.024,(R-rr)*.2),P=[],V=[]
 const add=(r,a,v)=>{P.push([r,a]);V.push(v)}
 const H=R-sh-rr-.004,n=fine?6:3
 // inner liner, inner bead, inner sidewall (v .02..0.25)
 add(rr-.012,-hw*.80,.0);add(rr+.001,-hw*.86,.02)
 for(let i=0;i<=n;i++){const t=i/n;add(rr+.004+H*t,-hw*(.88+.12*sin(PI*min(1,t*1.12))),.04+.2*t)}
 // inner shoulder
 for(let q=1;q<=3;q++){const t=q/3;add(R-sh+sh*sin(t*PI/2),-hw*(.88*(1-t)+.82*t)+0*t,.25+.02*t)}
 // tread from -.82 to .82 hw (v .27..0.73) with four V grooves (flag 1 = groove bottom)
 const tv=f=>.27+.46*((f+1)/2)
 const prof=[[-.82,0],[-.66,0],[-.62,1],[-.58,1],[-.54,0],[-.40,0],[-.36,1],[-.32,1],[-.28,0],[-.06,0],[.06,0],[.28,0],[.32,1],[.36,1],[.40,0],[.54,0],[.58,1],[.62,1],[.66,0],[.82,0]]
 for(const [f,d] of prof)add(R-d*.0085,hw*f,tv(f))
 // outer shoulder
 for(let q=0;q<=2;q++){const t=q/3;add(R-sh+sh*cos(t*PI/2)*1,hw*(.82+.06*t),.73-.02*(1-t))}
 // outer sidewall up to the bead (lettering band at v .78..0.95)
 for(let i=n;i>=0;i--){const t=i/n;add(rr+.004+H*t,hw*(.88+.12*sin(PI*min(1,t*1.12))),.76+.22*(1-t))}
 add(rr+.001,hw*.86,.985);add(rr-.012,hw*.80,1)
 const gm=new T.LatheGeometry(P.map(p=>new T.Vector2(p[0],p[1])),seg,0,2*PI)
 // uv: u around, v from our table
 const uv=gm.attributes.uv,cnt=P.length
 for(let i=0;i<uv.count;i++){const j=i%cnt;uv.setXY(i,uv.getX(i)*2,V[j])}
 gm.rotateZ(-PI/2)
 return gm
}
// rim barrel: outer flange, visible dark inner barrel, inner flange
function barrelGeometry(rr,w,seg){
 const hw=w/2
 const P=[[rr-.006,hw*.965],[rr+.016,hw*.965],[rr+.018,hw*.93],[rr+.006,hw*.905],[rr+.001,hw*.86],[rr-.01,hw*.80],[rr-.030,hw*.66],[rr-.036,hw*.35],[rr-.036,-hw*.3],[rr-.030,-hw*.7],[rr-.002,-hw*.86],[rr+.004,-hw*.9],[rr+.018,-hw*.93],[rr+.012,-hw*.965]]
 const g=new T.LatheGeometry(P.map(p=>new T.Vector2(p[0],p[1])),seg)
 g.rotateZ(-PI/2);return g
}
function nonIndexed(g){const n=g.index?g.toNonIndexed():g;for(const k of Object.keys(n.attributes))if(!['position','normal','uv'].includes(k))n.deleteAttribute(k);if(!n.attributes.uv)n.setAttribute('uv',new T.BufferAttribute(new Float32Array(n.attributes.position.count*2),2));return n}
// spoke: a curved grid patch (crowned top, rounded edges, side walls) so the face catches highlights; wf = half width, of = sideways offset over s=0..1
function spokeGeometry({rh,rt,wf,of,depth=.02,groove=0},a0,rr,dish,ang,fine){
 const M=fine?12:7,N=fine?6:4,pos=[],idx=[],at=(i,j)=>i*(N+1)+j
 const hOf=u=>depth*((1-.30*u*u)*(1-.85*Math.pow(abs(u),7))-groove*Math.exp(-(u/.22)*(u/.22)))
 for(let i=0;i<=M;i++){const s=i/M,y=rh+(rt-rh)*s,o=of(s),w=wf(s)
  for(let j=0;j<=N;j++){const u=-1+2*j/N,z=-(o+u*w),r=sqrt(y*y+z*z)/rr
   pos.push(a0-dish*(1-min(1,r*r))+hOf(u),y,z)}}
 const top=pos.length/3
 // side walls: base vertices under the two edge columns
 for(let i=0;i<=M;i++)for(const j of [0,N]){const k=at(i,j);pos.push(pos[k*3]-depth*.9,pos[k*3+1],pos[k*3+2])}
 for(let i=0;i<M;i++)for(let j=0;j<N;j++){const a=at(i,j),b=at(i,j+1),c=at(i+1,j),d=at(i+1,j+1);idx.push(a,b,c,b,d,c)}
 for(let i=0;i<M;i++){
  const b0=top+i*2,b1=top+(i+1)*2
  idx.push(at(i,0),b0,at(i+1,0),b0,b1,at(i+1,0))
  idx.push(at(i,N),at(i+1,N),top+i*2+1,at(i+1,N),top+(i+1)*2+1,top+i*2+1)
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(pos,3));g.setIndex(idx);g.computeVertexNormals()
 g.setAttribute('uv',new T.BufferAttribute(new Float32Array(pos.length/3*2),2))
 g.rotateX(ang);return g
}
const DESIGNS=[
 {name:'y5',n:5,build:rr=>{const rt=rr*.97
  return [{rh:.04,rt:rt*.60,wf:s=>.024-.004*s,of:s=>0},...[-1,1].map(sg=>({rh:rt*.52,rt,wf:s=>.012+.004*(1-s),of:s=>sg*(.003+s*.05),groove:.25}))]},dish:.035},
 {name:'ten',n:10,build:rr=>[{rh:.04,rt:rr*.97,wf:s=>.011+.004*(1-s),of:s=>0}],dish:.022},
 {name:'five wide',n:5,build:rr=>[{rh:.04,rt:rr*.97,wf:s=>.03+.022*s,of:s=>0,groove:.3}],dish:.04},
 {name:'turbine',n:7,build:rr=>[{rh:.04,rt:rr*.97,wf:s=>.016+.01*s,of:s=>.07*s*s*(rr/.23)}],dish:.03},
 {name:'twin',n:6,build:rr=>[{rh:.04,rt:rr*.97,wf:s=>.011,of:s=>.019},{rh:.04,rt:rr*.97,wf:s=>.011,of:s=>-.019}],dish:.032},
 {name:'aero',n:9,build:rr=>[{rh:.04,rt:rr*.97,wf:s=>.02+.012*s,of:s=>.018*s,groove:.2}],dish:.018},
 {name:'mesh',n:14,build:rr=>[{rh:.04,rt:rr*.97,wf:s=>.006+.005*s,of:s=>.035*s*s}],dish:.026}
]
export const designCount=DESIGNS.length
function ringGeometry(r0,r1,a0,a1,seg){return nonIndexed(new T.LatheGeometry([new T.Vector2(r0,a0),new T.Vector2(r1,a0),new T.Vector2(r1,a1),new T.Vector2(r0,a1),new T.Vector2(r0,a0)],seg).rotateZ(-PI/2))}
function alloyFace(design,rr,w,fine){
 const D=DESIGNS[design%DESIGNS.length],hw=w/2,out=[]
 const a0=hw*.58
 for(let k=0;k<D.n;k++){const ang=k*2*PI/D.n
  for(const sp of D.build(rr))out.push(nonIndexed(spokeGeometry(sp,a0,rr,D.dish,ang,fine)))}
 const hubR=.075
 out.push(nonIndexed(new T.LatheGeometry([new T.Vector2(.012,a0-D.dish+.002),new T.Vector2(hubR,a0-D.dish+.004),new T.Vector2(hubR+.012,a0-D.dish+.012),new T.Vector2(hubR+.012,a0-D.dish+.002)],fine?40:20).rotateZ(-PI/2)))
 out.push(ringGeometry(rr*.93,rr+.004,hw*.80,hw*.905,fine?72:36))
 return mergeGeometries(out)
}
function steelFace(rr,w,seg,truck){
 const hw=w/2,out=[],a=hw*.55,dish=truck?.012:.045
 const P=[[.02,a-dish+.012],[.05,a-dish+.016],[.08,a-dish+.004],[.11,a-dish+.004],[.13,a-dish+.016],[rr*.52,a-dish*.55],[rr*.74,a-dish*.15],[rr*.93,a],[rr+.004,hw*.86]]
 out.push(nonIndexed(new T.LatheGeometry(P.map(p=>new T.Vector2(p[0],p[1])),seg).rotateZ(-PI/2)))
 return mergeGeometries(out)
}
function holes(rr,w,n,r0,rad,len,seg,truck){
 // dark vents / hand holes on the steel face
 const hw=w/2,dish=truck?.012:.045,out=[]
 for(let k=0;k<n;k++){const ang=k*2*PI/n+(truck?0:PI/n)
  const e=new T.CircleGeometry(rad,seg);if(len)e.scale(1,len,1)
  e.rotateY(PI/2)
  const rr0=r0
  const x=hw*.55-dish*(1-(rr0/rr)*(rr0/rr))+.004
  e.translate(x,rr0,0);e.rotateX(ang);out.push(nonIndexed(e))}
 return mergeGeometries(out)
}
function hubcapGeometry(rr,w,seg){
 const hw=w/2,a=hw*.55,dish=.045,top=a-dish*.1+.012
 const P=[[.0,top+.008],[.03,top+.008],[rr*.2,top+.004],[rr*.5,top-.004],[rr*.66,top-.01],[rr*.74,top-.02],[rr*.76,a-dish*.15]]
 return new T.LatheGeometry(P.map(p=>new T.Vector2(p[0],p[1])),seg).rotateZ(-PI/2)
}
function discGeometry(rr,w,seg){
 const hw=w/2,r1=rr*.77,r0=rr*.40,a=hw*.12,t=.012
 const P=[[r0,a-.012-.02],[r0+.012,a-.012],[r0+.03,a-t],[r1,a-t],[r1,a+t],[r0+.03,a+t],[r0+.012,a+.012+.0],[r0,a+.02]]
 return new T.LatheGeometry(P.map(p=>new T.Vector2(p[0],p[1])),seg).rotateZ(-PI/2)
}
function hubGeometry(rr,w,seg,cap){
 const hw=w/2,a=hw*.56,P=[[.02,a-.012],[.062,a-.012],[.066,a-.02],[.034,a-.03]]
 const out=[new T.LatheGeometry(P.map(p=>new T.Vector2(p[0],p[1])),seg).rotateZ(-PI/2)]
 return out[0]
}
function nutsGeometry(n,pcd,a,r,truck){
 const out=[]
 for(let k=0;k<n;k++){const g=new T.CylinderGeometry(r,r*1.03,truck?.024:.016,6,1);g.rotateZ(-PI/2);g.translate(a+(truck?.01:.004),pcd,0);g.rotateX(k*2*PI/n+PI/2/n);out.push(nonIndexed(g))}
 return mergeGeometries(out)
}
function capGeometry(w,seg,ringR){
 const hw=w/2,a=hw*.56
 const P=[[.0,a+.006],[.024,a+.006],[.03,a+.002],[.034,a-.01]]
 return new T.LatheGeometry(P.map(p=>new T.Vector2(p[0],p[1])),seg).rotateZ(-PI/2)
}
function caliperGeometry(rr,w,left){
 const hw=w/2,a=hw*.12,r1=rr*.77,r0=r1-.058
 const sh=new T.Shape();const t0=-.30,t1=.30,k=12
 for(let i=0;i<=k;i++){const t=t0+(t1-t0)*i/k;const x=(r1+.012)*cos(t),y=(r1+.012)*sin(t);i?sh.lineTo(x,y):sh.moveTo(x,y)}
 for(let i=k;i>=0;i--){const t=t0+(t1-t0)*i/k;sh.lineTo(r0*cos(t),r0*sin(t))}
 const g=new T.ExtrudeGeometry(sh,{depth:.034,bevelEnabled:true,bevelThickness:.008,bevelSize:.007,bevelSegments:3,curveSegments:6})
 // shape plane = (x forward, y up) -> wheel plane (y,z); extrude -> x
 g.translate(0,0,-.017)
 g.rotateY(-PI/2)
 g.translate(a,0,0)
 g.rotateX(left?.5:-.5)
 return nonIndexed(g)
}
// wheel house: open dark half tube behind the tyre so the arch is never see-through
export function wheelHouseGeometry(R,w){
 const hw=w/2,rad=R+.06,seg=32
 const g=new T.LatheGeometry([new T.Vector2(rad,hw*.15),new T.Vector2(rad,-hw-.30),new T.Vector2(.0,-hw-.30)],seg,PI-.35,PI+.7)
 g.rotateZ(-PI/2);return g
}

// ---------- assembly ----------
const geoCache=new Map()
const keep=(k,f)=>{if(!geoCache.has(k))geoCache.set(k,f());return geoCache.get(k)}
const q=v=>Math.round(v*400)/400
// spec: {R, w, rr, design (0..6 alloy, 7 steel, 8 truck), finish, caliper (hex), lod 0|1}
export function buildWheel(spec){
 const {design,lod}=spec,R=q(spec.R),w=q(spec.w),rr=q(spec.rr),fine=lod===0
 const seg=fine?(R>.42?80:64):34,rseg=fine?48:24
 const steel=design===7,truck=design===8
 const key=[R,w,rr,design,spec.finish,lod,spec.left?1:0].join('|')
 const parts=keep(key,()=>{
  const p={tyre:tyreGeometry(R,w,rr,seg,fine),barrel:barrelGeometry(rr,w,rseg)}
  if(steel||truck){
   p.face=steelFace(rr,w,rseg,truck)
   if(fine){p.holes=holes(rr,w,truck?10:8,truck?rr*.52:rr*.78,truck?.03:.014,truck?1.5:2.4,10,truck)
    if(steel)p.cap=hubcapGeometry(rr,w,rseg)}
   if(fine)p.nuts=nutsGeometry(truck?10:5,truck?.09:.057,w/2*.56-(truck?.012:.045),truck?.016:.0105,truck)
  }else{
   p.face=alloyFace(design,rr,w,fine)
   if(fine){p.nuts=nutsGeometry(5,.057,w/2*.56-.02,.0105,false);p.cap=capGeometry(w,40)}
  }
  p.disc=discGeometry(rr,w,fine?48:28)
  if(!fine){p.face=mergeGeometries([p.face,nonIndexed(p.barrel),nonIndexed(p.disc)]);delete p.barrel;delete p.disc}
  if(fine&&!truck&&!steel)p.hub=hubGeometry(rr,w,40)
  if(fine&&!truck)p.caliper=caliperGeometry(rr,w,spec.left)
  return p
 })
 const near=fine
 const spin=new T.Group(),fixed=new T.Group()
 const add=(g,m,grp=spin)=>{if(!g)return;const o=new T.Mesh(g,m);o.castShadow=false;o.receiveShadow=false;grp.add(o);return o}
 add(parts.tyre,wheelMaterial('rubber',null,near))
 if(parts.barrel)add(parts.barrel,wheelMaterial('barrel'))
 const kind=steel||truck?(steel?'steel':'truck'):spec.finish
 add(parts.face,wheelMaterial('rim',kind,true))
 if(parts.holes)add(parts.holes,wheelMaterial('hub'))
 if(parts.cap)add(parts.cap,steel?wheelMaterial('rim','steel',true):wheelMaterial('cap'))
 if(parts.nuts)add(parts.nuts,wheelMaterial('nut'))
 if(parts.disc)add(parts.disc,wheelMaterial('disc'))
 if(parts.hub)add(parts.hub,wheelMaterial('hub'))
 if(parts.caliper)add(parts.caliper,wheelMaterial('caliper',spec.caliper??0x9a1a16),fixed)
 return {spin,fixed}
}

// Rim radius, width and design for a car: class and key decide, the id picks the design and finish.
export function wheelSpec(entry,id,tag){
 const r=entry.wheels?.[tag]?.r??entry.wheelRadius,kind=entry.kind
 const spec={R:r}
 const hs=h01(id*3.7+1.3),hf=h01(id*5.1+.7),hc=h01(id*9.3+2.1)
 const caliper=[0x2b2b2d,0x2b2b2d,0x3a3b3d,0x7d8083,0x1d1d1f,0x9a1a16,0x2b2b2d,0xa8801a][floor(hc*8)]
 spec.caliper=caliper
 if(kind==='truck'||kind==='firetruck'||kind==='bus'){spec.design=8;spec.finish='truck';spec.w=.315;spec.rr=r*.60;return spec}
 if(kind==='van'){spec.design=7;spec.finish='steel';spec.w=.235;spec.rr=r*.62;return spec}
 if(kind==='pickup'){spec.design=hs<.5?2:4;spec.finish=hf<.5?'gunmetal':'black';spec.w=.285;spec.rr=r*.60;return spec}
 if(kind==='racecar'){spec.design=6;spec.finish='black';spec.w=entry.wheels?.[tag]?.width??.3;spec.rr=r*.62;return spec}
 // cars: class 3/4 compact use smaller, plainer wheels
 const cls=entry.class
 const sporty=entry.key==='rs6'||entry.key==='etrongt'||entry.key==='e63wagon'||entry.key==='eqe'
 spec.w=cls>=3?.195:cls===2?.235:.225
 spec.rr=r*(cls>=3?.68:sporty?.755:.72)
 const pool=cls>=3?[1,5,0,2]:sporty?[3,4,0,6,1]:[0,1,2,5,4,3]
 spec.design=pool[floor(hs*pool.length)]
 spec.finish=sporty?['anthracite','machined','black','silver','gunmetal'][floor(hf*5)]:['silver','silver','machined','anthracite','gunmetal'][floor(hf*5)]
 return spec
}
