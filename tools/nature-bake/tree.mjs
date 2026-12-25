// node tree.mjs <cfg.json>  -> bakes billboard cloud + impostor frames of one tree variant
import fs from 'node:fs'
import path from 'node:path'
import {loadGltf,primitive,texture,sample,Target,raster,resolve,makeView,dot,cross,norm,eigen3,octa,rng,writeRaw} from './lib.mjs'
const {sin,cos,sqrt,min,max,floor,ceil,abs,hypot,PI,tan}=Math
const cfg=JSON.parse(fs.readFileSync(process.argv[2]))
const t0=Date.now(),log=(...a)=>console.log(((Date.now()-t0)/1000).toFixed(1)+'s',...a)
const g=loadGltf(cfg.dir,cfg.file),node=g.json.nodes[cfg.node],off=node.translation||[0,0,0]
const tex=Object.fromEntries(Object.entries(cfg.textures).map(([k,v])=>[k,texture(cfg.raw,v.name,v.transform)]))
// ---- collect primitives
const prims=g.json.meshes[node.mesh].primitives.map((p,k)=>({...primitive(g,node.mesh,k),k}))
const matName=m=>g.json.materials[m].name
const leaf=prims.find(p=>new RegExp(cfg.leafMat).test(matName(p.material))),wood=prims.filter(p=>p!==leaf&&!/^$/.test(matName(p.material)))

log('leaf tris',leaf.idx.length/3,'wood prims',wood.map(p=>matName(p.material)+':'+p.idx.length/3).join(' '))
for(const p of prims)if(p!==leaf){const m=matName(p.material);p.tex=tex[cfg.wood[Object.keys(cfg.wood).find(k=>new RegExp(k).test(m))]??cfg.wood[Object.keys(cfg.wood)[0]]];p.dead=/dead/.test(m)}
leaf.tex=tex.leaf;leaf.lodBias=cfg.lodBias??.6
// ---- height, envelope
let H=0,Rm=0;const P=leaf.pos
for(let i=0;i<P.length;i+=3){H=max(H,P[i+1]);Rm=max(Rm,hypot(P[i],P[i+2]))}
for(const p of wood)for(let i=0;i<p.pos.length;i+=3)H=max(H,p.pos[i+1])
let crownLo=1e9;for(let i=1;i<P.length;i+=3)crownLo=min(crownLo,P[i])
const bins=ceil(H)+1,env=new Float32Array(bins)
{const lists=Array.from({length:bins},()=>[]);for(let i=0;i<P.length;i+=3*7)lists[floor(P[i+1])].push(hypot(P[i],P[i+2]))
 for(let b=0;b<bins;b++){const l=lists[b].sort((a,c)=>a-c);env[b]=l.length>20?l[floor(l.length*.93)]:0}
 // smooth
 for(let k=0;k<3;k++)for(let b=1;b<bins-1;b++)if(env[b]===0)env[b]=(env[b-1]+env[b+1])/2}
const envAt=y=>{const f=max(0,min(bins-1.001,y)),b=floor(f),t=f-b;return max(.4,env[b]*(1-t)+env[min(bins-1,b+1)]*t)}
log('H',H.toFixed(2),'Rmax',Rm.toFixed(2),'crown from',crownLo.toFixed(2))
const crownMid=crownLo+(H-crownLo)*.45
function foliageNormal(ctx,tri,dirV){
 const {b,i}=ctx,n=tri.nor,pos=tri.pos
 let nx=0,ny=0,nz=0,px=0,py=0,pz=0
 for(let k=0;k<3;k++){const j=i[k]*3;nx+=b[k]*n[j];ny+=b[k]*n[j+1];nz+=b[k]*n[j+2];px+=b[k]*pos[j];py+=b[k]*pos[j+1];pz+=b[k]*pos[j+2]}
 return [nx,ny,nz,px,py,pz]
}
const rgbaTmp=[0,0,0,0]
function shadeLeaf(view){
 return (ctx,T)=>{
  const tri=leaf,i=ctx.i,b=ctx.b,uv=tri.uv
  const u=b[0]*uv[2*i[0]]+b[1]*uv[2*i[1]]+b[2]*uv[2*i[2]],v=b[0]*uv[2*i[0]+1]+b[1]*uv[2*i[1]+1]+b[2]*uv[2*i[2]+1]
  const s=sample(tri.tex,u,v,ctx.lod,rgbaTmp);if(s[3]<cfg.alphaCut)return false
  const [nx,ny,nz,px,py,pz]=foliageNormal(ctx,tri)
  let n=norm([nx,ny,nz]);if(dot(n,view.toward)<0)n=[-n[0],-n[1],-n[2]]
  const rl=hypot(px,pz)||1,rad=norm([px/rl,(py-crownMid)*.0+cfg.radialUp,pz/rl])
  const q=cfg.radialMix,nn=norm([n[0]*(1-q)+rad[0]*q,n[1]*(1-q)+rad[1]*q,n[2]*(1-q)+rad[2]*q])
  const ratio=rl/envAt(py),h=(py-crownLo)/(H-crownLo)
  const ao=max(.18,min(1,(.28+.72*smooth(.08,.96,ratio))*(.62+.38*smooth(-.02,.75,h))))
  const o=ctx.o
  T.c[3*o]=s[0];T.c[3*o+1]=s[1];T.c[3*o+2]=s[2];T.a[o]=1;T.n[3*o]=nn[0];T.n[3*o+1]=nn[1];T.n[3*o+2]=nn[2];T.ao[o]=ao;T.sz[o]=px*view.toward[0]+py*view.toward[1]+pz*view.toward[2]
  return true
 }
}
function smooth(a,b,x){const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
function shadeWood(p,view){
 return (ctx,T)=>{
  const i=ctx.i,b=ctx.b,uv=p.uv
  const u=b[0]*uv[2*i[0]]+b[1]*uv[2*i[1]]+b[2]*uv[2*i[2]],v=b[0]*uv[2*i[0]+1]+b[1]*uv[2*i[1]+1]+b[2]*uv[2*i[2]+1]
  const s=sample(p.tex,u,v,ctx.lod,rgbaTmp)
  let nx=0,ny=0,nz=0,py=0,px=0,pz=0
  for(let k=0;k<3;k++){const j=i[k]*3;nx+=b[k]*p.nor[j];ny+=b[k]*p.nor[j+1];nz+=b[k]*p.nor[j+2];px+=b[k]*p.pos[j];py+=b[k]*p.pos[j+1];pz+=b[k]*p.pos[j+2]}
  let n=norm([nx,ny,nz]);if(dot(n,view.toward)<0)n=[-n[0],-n[1],-n[2]]
  const inside=smooth(crownLo-1,crownLo+(H-crownLo)*.5,py),ao=1-.62*inside*(1-smooth(.5,1.05,hypot(px,pz)/envAt(py)))
  const o=ctx.o
  T.c[3*o]=s[0]*cfg.woodGain;T.c[3*o+1]=s[1]*cfg.woodGain;T.c[3*o+2]=s[2]*cfg.woodGain;T.a[o]=1;T.n[3*o]=n[0];T.n[3*o+1]=n[1];T.n[3*o+2]=n[2];T.ao[o]=ao;return true
 }
}
// ================================================================= clustering
const nT=leaf.idx.length/3,cen=new Float32Array(nT*3)
for(let t=0;t<nT;t++)for(let k=0;k<3;k++){const j=leaf.idx[3*t+k]*3;cen[3*t]+=leaf.pos[j]/3;cen[3*t+1]+=leaf.pos[j+1]/3;cen[3*t+2]+=leaf.pos[j+2]/3}
function stats(ids){
 let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]
 for(let i=0;i<ids.length;i++){const t=ids[i];for(let k=0;k<3;k++){const v=cen[3*t+k];if(v<mn[k])mn[k]=v;if(v>mx[k])mx[k]=v}}
 return {mn,mx}
}
let clusters=[{ids:Uint32Array.from({length:nT},(_,i)=>i)}]
const score=c=>{c.s??=stats(c.ids);const d=hypot(c.s.mx[0]-c.s.mn[0],c.s.mx[1]-c.s.mn[1],c.s.mx[2]-c.s.mn[2]);return c.ids.length<cfg.minTris?0:d*Math.pow(c.ids.length,.28)}
const R=rng(cfg.seed)
while(clusters.length<cfg.clusters){
 let bi=0,bs=-1;clusters.forEach((c,i)=>{c.sc??=score(c);if(c.sc>bs){bs=c.sc;bi=i}});if(bs<=0)break
 const c=clusters[bi],s=c.s,ext=[0,1,2].map(k=>s.mx[k]-s.mn[k]),ax=ext.indexOf(max(...ext))
 const samp=[];for(let q=0;q<801;q++)samp.push(cen[3*c.ids[floor(R()*c.ids.length)]+ax]);samp.sort((a,b)=>a-b);const med=samp[400]
 const ids=c.ids;let lo=0,hi=ids.length-1
 while(lo<=hi){if(cen[3*ids[lo]+ax]<med)lo++;else{const t=ids[lo];ids[lo]=ids[hi];ids[hi]=t;hi--}}
 if(lo===0||lo===ids.length){c.sc=0;continue}
 clusters.splice(bi,1,{ids:ids.subarray(0,lo)},{ids:ids.subarray(lo)})
}
log('clusters',clusters.length)
// ================================================================= cards
const TILE=cfg.tile,cards=[]
for(const c of clusters){
 const ids=c.ids,n=ids.length;if(n<cfg.minTris/2)continue
 let mean=[0,0,0];const step=max(1,floor(n/20000)),sub=[]
 for(let i=0;i<n;i+=step){const t=ids[i];sub.push(t);for(let k=0;k<3;k++)mean[k]+=cen[3*t+k]}
 mean=mean.map(v=>v/sub.length)
 const C=new Array(9).fill(0)
 for(const t of sub){const d=[0,1,2].map(k=>cen[3*t+k]-mean[k]);for(let a=0;a<3;a++)for(let b=0;b<3;b++)C[3*a+b]+=d[a]*d[b]/sub.length}
 const e=eigen3(C)
 const planes=[e.vectors[0]]
 // volumetric blobs get a second card across the first
 if(cards.length<cfg.maxCards*.72&&e.values[0]/max(1e-9,e.values[1])>cfg.crossAt)planes.push(e.vectors[1])
 for(const [pi,nrm0] of planes.entries()){
  let nrm=norm(nrm0);const rl=hypot(mean[0],mean[2])||1,radial=[mean[0]/rl,0,mean[2]/rl]
  if(abs(nrm[1])>.5){if(nrm[1]<0)nrm=nrm.map(x=>-x)}else if(dot(nrm,radial)<0)nrm=nrm.map(x=>-x)
  let up=[0,1,0];up=norm([up[0]-nrm[0]*nrm[1],up[1]-nrm[1]*nrm[1],up[2]-nrm[2]*nrm[1]])
  if(hypot(...up)<.2||abs(nrm[1])>.95)up=norm([radial[0]-nrm[0]*dot(radial,nrm),radial[1]-nrm[1]*dot(radial,nrm),radial[2]-nrm[2]*dot(radial,nrm)])
  const right=norm(cross(up,nrm))
  // extents from the vertices of the cluster
  const us=[],vs=[]
  for(let i=0;i<n;i+=max(1,floor(n/8000))){const t=ids[i];for(let k=0;k<3;k++){const j=leaf.idx[3*t+k]*3,p=[leaf.pos[j]-mean[0],leaf.pos[j+1]-mean[1],leaf.pos[j+2]-mean[2]];us.push(dot(p,right));vs.push(dot(p,up))}}
  us.sort((a,b)=>a-b);vs.sort((a,b)=>a-b)
  const q=(a,f)=>a[min(a.length-1,floor(a.length*f))],u0=q(us,.004),u1=q(us,.996),v0=q(vs,.004),v1=q(vs,.996)
  const half=max(u1-u0,v1-v0)/2*1.04+.03,cu=(u0+u1)/2,cv=(v0+v1)/2
  const centre=[mean[0]+right[0]*cu+up[0]*cv,mean[1]+right[1]*cu+up[1]*cv,mean[2]+right[2]*cu+up[2]*cv]
  cards.push({ids,centre,right,up,n:nrm,half,pass:pi})
 }
}
// sort by height so the geometry is coherent, cap the count
cards.sort((a,b)=>a.centre[1]-b.centre[1])
if(cards.length>cfg.maxCards)cards.length=cfg.maxCards
const cols=ceil(sqrt(cards.length*(cfg.atlasAspect||1))),rows=ceil(cards.length/cols),AW=cols*TILE,AH=rows*TILE
log('cards',cards.length,'atlas',AW,AH)
const colour=new Uint8Array(AW*AH*4),data=new Uint8Array(AW*AH*4)
const S=cfg.ss
cards.forEach((cd,ci)=>{
 const T=new Target(TILE,TILE,S),view=makeView({right:cd.right,up:cd.up,toward:cd.n,sx:TILE*S/(2*cd.half),sy:TILE*S/(2*cd.half),w:TILE*S,h:TILE*S,cx:dot(cd.centre,cd.right),cy:dot(cd.centre,cd.up)})
 raster(T,view,{pos:leaf.pos,uv:leaf.uv,idx:leaf.idx,list:cd.ids,tex:leaf.tex,lodBias:leaf.lodBias},shadeLeaf(view))
 const r=resolve(T),cx=(ci%cols)*TILE,cy=floor(ci/cols)*TILE
 // mean depth of three columns for a slight curve
 const dcol=[0,0,0],ncol=[0,0,0]
 for(let y=0;y<TILE*S;y++)for(let x=0;x<TILE*S;x++){const o=y*T.w+x;if(T.a[o]>0){const k=min(2,floor(x/(TILE*S)*3));dcol[k]+=T.sz[o];ncol[k]++}}
 const base=dot(cd.centre,cd.n);cd.bend=dcol.map((s,k)=>ncol[k]>20?max(-.4,min(.4,s/ncol[k]-base)):0)
 cd.tile=[ci%cols,floor(ci/cols)]
 for(let y=0;y<TILE;y++)for(let x=0;x<TILE;x++){
  const o=y*TILE+x,d=((cy+y)*AW+cx+x)*4,al=min(1,r.a[o]*cfg.alphaBoost)
  colour[d]=r.c[3*o];colour[d+1]=r.c[3*o+1];colour[d+2]=r.c[3*o+2];colour[d+3]=al*255
  const nn=[r.n[3*o],r.n[3*o+1],r.n[3*o+2]],oc=octa(nn)
  data[d]=oc[0]*255;data[d+1]=oc[1]*255;data[d+2]=r.ao[o]*255;data[d+3]=al*255
 }
})
dilate(colour,data,AW,AH,6)
writeRaw(path.join(cfg.out,cfg.id+'.near.colour'),AW,AH,colour);writeRaw(path.join(cfg.out,cfg.id+'.near.data'),AW,AH,data)
// ================================================================= near geometry (cards)
const geo={pos:[],nor:[],uv:[],card:[],idx:[]}
cards.forEach((cd,ci)=>{
 const base=geo.pos.length/3,[tc,tr]=cd.tile
 for(let row=0;row<2;row++)for(let col=0;col<3;col++){
  const sx=col-1,sy=row?1:-1,off=cd.bend[col]
  const p=[0,1,2].map(k=>cd.centre[k]+cd.right[k]*sx*cd.half+cd.up[k]*sy*cd.half+cd.n[k]*off)
  geo.pos.push(...p)
  // bend the normal with the column slope so the card shades like a round spray
  const sl=(col-1)*(cd.bend[2]-cd.bend[0])/(2*cd.half*2),nn=norm([cd.n[0]-cd.right[0]*sl,cd.n[1]-cd.right[1]*sl,cd.n[2]-cd.right[2]*sl])
  geo.nor.push(...nn)
  geo.uv.push((tc+(sx+1)/2)*TILE/AW,1-(tr+(1-(sy+1)/2))*TILE/AH);geo.card.push(ci/cards.length)
 }
 for(const [a,b,c] of [[0,1,3],[1,4,3],[1,2,4],[2,5,4]])geo.idx.push(base+a,base+b,base+c)
})
// ================================================================= wood (near): tube along the real trunk + clustered boughs
function trunkProfile(){
 const t=wood.find(p=>/trunk/.test(matName(p.material)));const P=t.pos,bins=ceil(H/.5)+1,acc=Array.from({length:bins},()=>({x:[],z:[]}))
 for(let i=0;i<P.length;i+=3){const b=floor(P[i+1]/.5);if(b<0||b>=bins)continue;acc[b].x.push(P[i]);acc[b].z.push(P[i+2])}
 const med=a=>a.sort((p,q)=>p-q)[floor(a.length/2)]
 let rmax=1e9
 return acc.map((a,b)=>{
  if(a.x.length<8)return null
  const x=med(a.x),z=med(a.z),d=[];for(let i=0;i<a.x.length;i++)d.push(hypot(a.x[i]-x,a.z[i]-z))
  d.sort((p,q)=>p-q);const r=min(rmax,d[floor(d.length*cfg.trunkQ)]);rmax=max(.02,r)
  return {y:b*.5+.25,x,z,r:rmax}
 }).filter(Boolean)
}
const prof=trunkProfile().filter(p=>p.y<H*cfg.trunkTop)
const wgeo={pos:[],nor:[],uv:[],idx:[]}
{
 const SIDES=cfg.sides,rings=prof.length,skip=max(1,floor(rings/cfg.trunkRings))
 const sel=prof.filter((p,i)=>i%skip===0||i===rings-1)
 let acc=0
 sel.forEach((p,r)=>{
  if(r)acc+=hypot(p.y-sel[r-1].y,p.x-sel[r-1].x,p.z-sel[r-1].z)
  const rad=max(.03,p.r*cfg.trunkScale)
  for(let s=0;s<=SIDES;s++){const a=s/SIDES*2*PI;wgeo.pos.push(p.x+cos(a)*rad,p.y,p.z+sin(a)*rad);wgeo.nor.push(cos(a),.1,sin(a));wgeo.uv.push(s/SIDES*cfg.barkU,acc/cfg.barkV)}
 })
 for(let r=0;r<sel.length-1;r++)for(let s=0;s<SIDES;s++){const a=r*(SIDES+1)+s,b=a+1,c=a+SIDES+1,d=c+1;wgeo.idx.push(a,c,b,b,c,d)}
}
const trunkVerts=wgeo.pos.length/3
// boughs: vertex clustering of the real branch meshes
const boughs=[]
for(const p of wood){const m=matName(p.material);if(/trunk/.test(m))continue;boughs.push(p)}
let bought=0
for(const p of boughs){
 const cell=p.dead?cfg.boughCell*1.6:cfg.boughCell,map=new Map(),remap=new Uint32Array(p.pos.length/3),rep=[]
 for(let i=0;i<p.pos.length/3;i++){
  const key=floor(p.pos[3*i]/cell)+','+floor(p.pos[3*i+1]/cell)+','+floor(p.pos[3*i+2]/cell)
  let r=map.get(key);if(r==null){r=rep.length;map.set(key,r);rep.push({n:0,x:0,y:0,z:0,nx:0,ny:0,nz:0,u:p.uv[2*i],v:p.uv[2*i+1]})}
  const q=rep[r];q.n++;q.x+=p.pos[3*i];q.y+=p.pos[3*i+1];q.z+=p.pos[3*i+2];q.nx+=p.nor[3*i];q.ny+=p.nor[3*i+1];q.nz+=p.nor[3*i+2];remap[i]=r
 }
 const base=wgeo.pos.length/3
 // only keep branches inside the lower part, they are hidden by cards above
 for(const q of rep){const nn=norm([q.nx,q.ny,q.nz]);wgeo.pos.push(q.x/q.n,q.y/q.n,q.z/q.n);wgeo.nor.push(...nn);{const tr=p.tex.transform;wgeo.uv.push(tr?q.u*tr.scale[0]+tr.offset[0]:q.u,tr?q.v*tr.scale[1]+tr.offset[1]:q.v)}}
 const seen=new Set()
 for(let t=0;t<p.idx.length;t+=3){const a=remap[p.idx[t]],b=remap[p.idx[t+1]],c=remap[p.idx[t+2]];if(a===b||b===c||a===c)continue;const key=[a,b,c].sort((x,y)=>x-y).join(',');if(seen.has(key))continue;seen.add(key);wgeo.idx.push(base+a,base+b,base+c);bought++}
}
log('wood tris',wgeo.idx.length/3,'trunk verts',trunkVerts,'boughs tris',bought)
// ================================================================= impostor frames
const FW=cfg.frameW,FH=cfg.frameH,az=cfg.azimuths,ring2=cfg.highAz,elLo=cfg.elLo*PI/180,elHi=cfg.elHi*PI/180
const frames=[]
for(let k=0;k<az;k++)frames.push({az:k/az*2*PI,el:elLo})
for(let k=0;k<ring2;k++)frames.push({az:k/ring2*2*PI+(cfg.highPhase||0),el:elHi})
const pxm=cfg.pxPerM,Rw=Rm*1.03,Hc=H*1.03
// vertical cell: union of sheared extents
let ymin=1e9,ymax=-1e9
for(const f of frames){const h=[sin(f.az),0,cos(f.az)],tn=tan(f.el)
 for(const p of [leaf,...wood])for(let i=0;i<p.pos.length;i+=3*11){const y=p.pos[i+1]-(p.pos[i]*h[0]+p.pos[i+2]*h[2])*tn;if(y<ymin)ymin=y;if(y>ymax)ymax=y}}
const cellY0=ymin-.05,cellY1=ymax+.05,cellH=cellY1-cellY0,cellW=2*Rw
const fw=ceil(cellW*pxm/4)*4,fh=ceil(cellH*pxm/4)*4
const fcols=cfg.frameCols,frows=ceil(frames.length/fcols),IW=fcols*fw,IH=frows*fh
log('impostor frame',fw,fh,'atlas',IW,IH,'cell',cellW.toFixed(2),cellH.toFixed(2),'y0',cellY0.toFixed(2))
const icol=new Uint8Array(IW*IH*4),idat=new Uint8Array(IW*IH*4)
frames.forEach((f,fi)=>{
 const h=[sin(f.az),0,cos(f.az)],right=[cos(f.az),0,-sin(f.az)],ce=cos(f.el),se=sin(f.el)
 const T=new Target(fw,fh,cfg.ssFar),view=makeView({right,up:[0,1,0],toward:h,shear:tan(f.el),dk:ce,dy:se,sx:fw*cfg.ssFar/cellW,sy:fh*cfg.ssFar/cellH,w:fw*cfg.ssFar,h:fh*cfg.ssFar,cx:0,cy:(cellY0+cellY1)/2})
 // for the shaders the toward vector is the direction to the camera
 const tv={right,up:[0,1,0],toward:[h[0]*ce,se,h[2]*ce]}
 raster(T,view,{pos:leaf.pos,uv:leaf.uv,idx:leaf.idx,tex:leaf.tex,lodBias:(leaf.lodBias||0)+1.2},shadeLeaf(tv))
 for(const p of wood)raster(T,view,{pos:p.pos,uv:p.uv,idx:p.idx,tex:p.tex},shadeWood(p,tv))
 const r=resolve(T),cx=(fi%fcols)*fw,cy=floor(fi/fcols)*fh
 for(let y=0;y<fh;y++)for(let x=0;x<fw;x++){
  const o=y*fw+x,d=((cy+y)*IW+cx+x)*4,al=min(1,r.a[o]*cfg.alphaBoostFar)
  icol[d]=r.c[3*o];icol[d+1]=r.c[3*o+1];icol[d+2]=r.c[3*o+2];icol[d+3]=al*255
  const oc=octa([r.n[3*o],r.n[3*o+1],r.n[3*o+2]]);idat[d]=oc[0]*255;idat[d+1]=oc[1]*255;idat[d+2]=r.ao[o]*255;idat[d+3]=al*255
 }
 log('frame',fi)
})
dilate(icol,idat,IW,IH,6)
writeRaw(path.join(cfg.out,cfg.id+'.far.colour'),IW,IH,icol);writeRaw(path.join(cfg.out,cfg.id+'.far.data'),IW,IH,idat)
function dilate(col,dat,W,Hh,iters){
 const has=new Uint8Array(W*Hh);for(let o=0;o<W*Hh;o++)has[o]=col[o*4+3]>0?1:0
 for(let it=0;it<iters;it++){
  const add=[]
  for(let y=0;y<Hh;y++)for(let x=0;x<W;x++){
   const o=y*W+x;if(has[o])continue
   let r=0,gg=0,b=0,n=0
   for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,-1],[1,-1],[-1,1]]){const xx=x+dx,yy=y+dy;if(xx<0||yy<0||xx>=W||yy>=Hh)continue;const q=yy*W+xx;if(has[q]){r+=col[q*4];gg+=col[q*4+1];b+=col[q*4+2];n++}}
   if(n)add.push(o,r/n,gg/n,b/n)
  }
  for(let i=0;i<add.length;i+=4){const o=add[i];col[o*4]=add[i+1];col[o*4+1]=add[i+2];col[o*4+2]=add[i+3];has[o]=1}
 }
}
// ================================================================= write meta
const meta={id:cfg.id,H,Rmax:Rm,crownLo,near:{atlas:[AW,AH],tile:TILE,cards:cards.length,geo,wood:wgeo,woodTrunkVerts:trunkVerts},
 far:{atlas:[IW,IH],frame:[fw,fh],cols:fcols,frames:frames.map(f=>[f.az,f.el]),cell:{w:cellW,h:cellH,y0:cellY0,y1:cellY1,pxm}}}
fs.writeFileSync(path.join(cfg.out,cfg.id+'.meta.json'),JSON.stringify(meta))
log('done',cfg.id)
