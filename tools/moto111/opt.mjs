// GLB geometry optimiser: weld, optional meshopt simplification to a triangle budget, quantised vertex data (KHR_mesh_quantization).
// node opt.mjs in.glb out.glb [--tris N] [--err m] [--lockw 1]
import {readFileSync,writeFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const argv=process.argv.slice(2),opt=(n,d)=>argv.includes(n)?argv[argv.indexOf(n)+1]:d
const [inf,outf]=argv
const SHARE=opt('--share','')?opt('--share','').split(',').map(Number):null,WELDANG=+opt('--weldang',25),ATTW=+opt('--attw',.7),NOLOCK=argv.includes('--nolock')
const TRIS=+opt('--tris',0),ERR=+opt('--err',.03),MINR=+opt('--minratio',.0)
const {MeshoptSimplifier:MS}=await import(pathToFileURL(process.env.TANI_MODULES+'/meshoptimizer/index.js').href)
await MS.ready
const b=new Uint8Array(readFileSync(inf)),dv=new DataView(b.buffer,b.byteOffset,b.byteLength)
let off=12,json,bin
while(off<b.byteLength){const len=dv.getUint32(off,true),type=dv.getUint32(off+4,true);const d=b.subarray(off+8,off+8+len);if(type===0x4e4f534a)json=JSON.parse(Buffer.from(d).toString('utf8'));else if(type===0x004e4942)bin=d;off+=8+len}
const CT={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array},NC={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}
const bdv=new DataView(bin.buffer,bin.byteOffset,bin.byteLength)
function acc(i){
 const a=json.accessors[i],bv=json.bufferViews[a.bufferView],n=NC[a.type],C=CT[a.componentType],es=C.BYTES_PER_ELEMENT
 const stride=bv.byteStride||n*es,base=(bv.byteOffset||0)+(a.byteOffset||0),out=a.componentType===5126?new Float32Array(a.count*n):new C(a.count*n)
 const get={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType]
 const nm=a.normalized?{5120:127,5121:255,5122:32767,5123:65535}[a.componentType]:0
 const res=nm?new Float32Array(a.count*n):out
 for(let k=0;k<a.count;k++)for(let c=0;c<n;c++){let v=bdv[get](base+k*stride+c*es,true);if(nm)v=Math.max(v/nm,-1);res[k*n+c]=v}
 return res
}
// keep non-geometry buffer views (images)
const geoViews=new Set()
for(const m of json.meshes)for(const p of m.primitives){for(const a of Object.values(p.attributes))geoViews.add(json.accessors[a].bufferView);if(p.indices!=null)geoViews.add(json.accessors[p.indices].bufferView)}
const chunks=[];let len=0
const add=(ta,target,stride)=>{const pad=(4-ta.byteLength%4)%4,buf=new Uint8Array(ta.byteLength+pad);buf.set(new Uint8Array(ta.buffer,ta.byteOffset,ta.byteLength));chunks.push(buf);const v={buffer:0,byteOffset:len,byteLength:ta.byteLength};if(target)v.target=target;if(stride)v.byteStride=stride;len+=buf.length;return {v}}
const newViews=[],newAcc=[]
const mapView=new Map()
json.bufferViews.forEach((bv,i)=>{if(geoViews.has(i))return;const d=bin.subarray(bv.byteOffset||0,(bv.byteOffset||0)+bv.byteLength);mapView.set(i,newViews.length);const {v}=add(d);newViews.push(v)})
// weld + collect primitives
const prims=[]
const pk=(p,i)=>Math.round(p[i*3]*20000)+','+Math.round(p[i*3+1]*20000)+','+Math.round(p[i*3+2]*20000)
for(const [mi,m] of json.meshes.entries())for(const [pi,p] of m.primitives.entries()){
 const textured=p.material!=null&&/"index"/.test(JSON.stringify(json.materials[p.material]))
 const pos=acc(p.attributes.POSITION),nrm=p.attributes.NORMAL!=null?acc(p.attributes.NORMAL):null,uv=textured&&p.attributes.TEXCOORD_0!=null?acc(p.attributes.TEXCOORD_0):null
 const idx=p.indices!=null?Uint32Array.from(acc(p.indices)):Uint32Array.from({length:pos.length/3},(_,i)=>i)
 const map=new Map(),P=[],N=[],U=[],remap=new Int32Array(pos.length/3),CA=Math.cos(WELDANG*Math.PI/180)
 for(let i=0;i<pos.length/3;i++){
  const k=pk(pos,i)+(uv?','+Math.round(uv[i*2]*4000)+','+Math.round(uv[i*2+1]*4000):'')
  let l=map.get(k);if(!l){l=[];map.set(k,l)}
  let j=-1
  if(nrm){const nx=nrm[i*3],ny=nrm[i*3+1],nz=nrm[i*3+2];for(const c of l){const L=Math.hypot(N[c*3],N[c*3+1],N[c*3+2])||1;if((N[c*3]*nx+N[c*3+1]*ny+N[c*3+2]*nz)/L>CA){j=c;break}}
   if(j<0){j=P.length/3;l.push(j);P.push(pos[i*3],pos[i*3+1],pos[i*3+2]);N.push(nx,ny,nz);if(uv)U.push(uv[i*2],uv[i*2+1])}
   else{N[j*3]+=nx;N[j*3+1]+=ny;N[j*3+2]+=nz}}
  else{if(l.length)j=l[0];else{j=P.length/3;l.push(j);P.push(pos[i*3],pos[i*3+1],pos[i*3+2]);if(uv)U.push(uv[i*2],uv[i*2+1])}}
  remap[i]=j
 }
 const I=[];for(let t=0;t<idx.length;t+=3){const a=remap[idx[t]],b2=remap[idx[t+1]],c=remap[idx[t+2]];if(a!==b2&&b2!==c&&a!==c)I.push(a,b2,c)}
 prims.push({mi,pi,p,pos:new Float32Array(P),nrm:nrm?new Float32Array(N):null,uv:uv?new Float32Array(U):null,idx:Uint32Array.from(I),inTris:idx.length/3})
}
console.log('prims',prims.map(q=>q.p.material+':'+q.idx.length/3+'t/'+q.pos.length/3+'v').join(' '))
if(opt('--topo','')){for(const [qi,q] of prims.entries()){const dir=new Map();let same=0,two=0,one=0,many=0
 for(let t=0;t<q.idx.length;t+=3)for(let e=0;e<3;e++){const a=q.idx[t+e],b=q.idx[t+(e+1)%3];const k=a<b?a*4294967296+b:b*4294967296+a;const v=a<b?1:2;let r=dir.get(k)||[0,0];r[v-1]++;dir.set(k,r)}
 for(const [k,[f,g]] of dir){const n=f+g;if(n===1)one++;else if(n===2){if(f===1&&g===1)two++;else same++}else many++}
 console.log('prim',qi,'tris',q.idx.length/3,'edges: border',one,'manifold-ok',two,'inconsistent',same,'nonmanifold',many)}}
const totalIn=prims.reduce((a,q)=>a+q.idx.length/3,0)
console.log('welded: tris',totalIn,'->',prims.reduce((a,q)=>a+q.idx.length/3,0),'verts',prims.reduce((a,q)=>a+q.pos.length/3,0))
// lock verts shared between primitives of the same mesh
for(const [mi] of json.meshes.entries()){
 const ps=prims.filter(q=>q.mi===mi),cnt=new Map()
 for(const q of ps){const seen=new Set();for(let i=0;i<q.pos.length/3;i++){const k=pk(q.pos,i);if(!seen.has(k)){seen.add(k);cnt.set(k,(cnt.get(k)||0)+1)}}}
 for(const q of ps){q.lock=new Uint8Array(q.pos.length/3);if(!NOLOCK)for(let i=0;i<q.lock.length;i++)if(cnt.get(pk(q.pos,i))>1)q.lock[i]=1}
}
if(opt('--dbg','')){for(const [qi,q] of prims.entries()){let l=0;for(const v of q.lock)l+=v;console.log('prim',qi,'verts',q.pos.length/3,'locked',l)}}
if(opt('--dbg2','')){const q=prims[+opt('--dbg2')];let el=[];for(let t=0;t<Math.min(q.idx.length,30000);t+=3){const a=q.idx[t],b=q.idx[t+1];el.push(Math.hypot(q.pos[a*3]-q.pos[b*3],q.pos[a*3+1]-q.pos[b*3+1],q.pos[a*3+2]-q.pos[b*3+2]))}
 el.sort((x,y)=>x-y);console.log('edge len p10/p50/p90',el[el.length/10|0],el[el.length/2|0],el[el.length*.9|0])
 for(const e of [.001,.004,.02]){const [r,er]=MS.simplify(q.idx,q.pos,3,3,e,['ErrorAbsolute']);console.log('plain simplify',e,r.length/3,er)}
 for(const n of [3000,30000,100000,200000]){const sub=q.idx.slice(0,n*3);const [r,er]=MS.simplify(sub,q.pos,3,3,0.004,['ErrorAbsolute']);console.log('subset',n,'->',r.length/3)}
 // bbox of first 3000 tris
 const sub=q.idx.slice(0,9000);let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9];for(const v of sub)for(let c=0;c<3;c++){mn[c]=Math.min(mn[c],q.pos[v*3+c]);mx[c]=Math.max(mx[c],q.pos[v*3+c])};console.log('bbox first 3000',mn.map(x=>x.toFixed(3)),mx.map(x=>x.toFixed(3)))}
function compact(q,idx){
 const re=new Int32Array(q.pos.length/3).fill(-1);let n=0;const I=new Uint32Array(idx.length)
 for(let i=0;i<idx.length;i++){const v=idx[i];if(re[v]<0)re[v]=n++;I[i]=re[v]}
 const pos=new Float32Array(n*3),nrm=q.nrm?new Float32Array(n*3):null,uv=q.uv?new Float32Array(n*2):null,lock=new Uint8Array(n)
 for(let i=0;i<re.length;i++)if(re[i]>=0){const j=re[i];pos.set(q.pos.subarray(i*3,i*3+3),j*3);if(nrm)nrm.set(q.nrm.subarray(i*3,i*3+3),j*3);if(uv)uv.set(q.uv.subarray(i*2,i*2+2),j*2);lock[j]=q.lock[i]}
 return {...q,pos,nrm,uv,idx:I,lock}
}
function simp(q,target,err){
 const att=new Float32Array(q.pos.length/3*(3+2));const n=q.pos.length/3
 for(let i=0;i<n;i++){if(q.nrm)att.set(q.nrm.subarray(i*3,i*3+3),i*5);if(q.uv)att.set(q.uv.subarray(i*2,i*2+2),i*5+3)}
 const [idx,e]=MS.simplifyWithAttributes(q.idx,q.pos,3,att,5,[ATTW,ATTW,ATTW,ATTW*.8,ATTW*.8],q.lock,Math.max(3,Math.round(target)*3),err,['ErrorAbsolute','Prune'])
 return {q:compact(q,idx),e}
}
if(opt('--simpl','')){const es=opt('--simpl').split(',').map(Number);for(const [qi,q] of prims.entries()){const r=simp(q,0,es[Math.min(qi,es.length-1)]);Object.assign(q,r.q)};console.log('simpl',es.join(','),prims.map(q=>q.idx.length/3).join(' '))}
if(TRIS&&totalIn>TRIS&&!opt('--comp','')){
 let cur=prims.reduce((a,q)=>a+q.idx.length/3,0)
 if(cur>TRIS){
  let k=TRIS/cur
  // protect small primitives (<400 tris) partly; iterate on error until budget is met
  for(let it=0;it<12;it++){
   let tot=0,emax=0;const res=[]
   for(const [qi,q] of prims.entries()){const t0=q.idx.length/3;const target=SHARE?Math.min(t0,TRIS*SHARE[qi]*(it?k/(TRIS/cur):1)):Math.max(q.idx.length/3*k,Math.min(t0,60));const r=simp(q,target,ERR*Math.pow(1.35,it));res.push(r.q);tot+=r.q.idx.length/3;emax=Math.max(emax,r.e)}
   console.log('iter',it,'tris',tot,'err',ERR*Math.pow(1.35,it),'maxerr',emax.toFixed(4))
   if(tot<=TRIS*1.03||it===11){prims.forEach((q,i)=>{const r=res[i];q.pos=r.pos;q.nrm=r.nrm;q.uv=r.uv;q.idx=r.idx;q.lock=r.lock});break}
   k*=TRIS/tot*.98
  }
 }
}
// per connected component simplification (big CAD scenes do not simplify as one soup)
if(opt('--comp','')){
 const MINDIAG=+opt('--mindiag',.02),REL=+opt('--rel',.012),BUD=+opt('--tris',0)
 const comps=[]
 for(const [qi,q] of prims.entries()){
  const n=q.pos.length/3,par=new Int32Array(n);for(let i=0;i<n;i++)par[i]=i
  const find=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x}
  for(let t=0;t<q.idx.length;t+=3){const a=find(q.idx[t]),b=find(q.idx[t+1]),c=find(q.idx[t+2]);par[b]=a;par[find(c)]=a}
  const groups=new Map()
  for(let t=0;t<q.idx.length;t+=3){const r=find(q.idx[t]);let g=groups.get(r);if(!g)groups.set(r,g=[]);g.push(q.idx[t],q.idx[t+1],q.idx[t+2])}
  for(const g of groups.values()){
   const qc=compact(q,Uint32Array.from(g));let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]
   for(let i=0;i<qc.pos.length/3;i++)for(let c=0;c<3;c++){const v=qc.pos[i*3+c];if(v<mn[c])mn[c]=v;if(v>mx[c])mx[c]=v}
   comps.push({qi,q:qc,diag:Math.hypot(mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]),tris:qc.idx.length/3})
  }
 }
 const kept=comps.filter(c=>c.diag>=MINDIAG)
 console.log('components',comps.length,'kept',kept.length,'tris',kept.reduce((a,c)=>a+c.tris,0))
 let fac=1,res
 for(let it=0;it<14;it++){
  res=[];let tot=0
  for(const c of kept){const e=(.0006+REL*c.diag)*fac;const r=simp(c.q,1,e);res.push(r.q);tot+=r.q.idx.length/3}
  if(it===0){const L=kept.map((c,i)=>[res[i].idx.length/3,c.tris,c.diag,c.qi]).sort((a,b)=>b[0]-a[0]).slice(0,14);console.log('top comps [after,before,diag,prim]',JSON.stringify(L.map(x=>[x[0],x[1],+x[2].toFixed(3),x[3]])))}
  if(it===0){const L=kept.map((c,i)=>[res[i].idx.length/3,c.tris,c.diag,c.qi]).sort((a,b)=>b[0]-a[0]).slice(0,14);console.log('top comps [after,before,diag,prim]',JSON.stringify(L.map(x=>[x[0],x[1],+x[2].toFixed(3),x[3]])))}
  console.log('comp iter',it,'fac',fac.toFixed(2),'tris',tot)
  if(!BUD||tot<=BUD*1.02)break
  fac*=Math.max(1.15,Math.min(2.5,Math.sqrt(tot/BUD)))
 }
 for(const q of prims){q.parts=[]}
 kept.forEach((c,i)=>prims[c.qi].parts.push(res[i]))
 for(const q of prims){
  let nv=0,ni=0;for(const r of q.parts){nv+=r.pos.length/3;ni+=r.idx.length}
  const pos=new Float32Array(nv*3),nrm=q.nrm?new Float32Array(nv*3):null,uv=q.uv?new Float32Array(nv*2):null,idx=new Uint32Array(ni);let vo=0,io=0
  for(const r of q.parts){pos.set(r.pos,vo*3);if(nrm)nrm.set(r.nrm,vo*3);if(uv)uv.set(r.uv,vo*2);for(let i=0;i<r.idx.length;i++)idx[io+i]=r.idx[i]+vo;vo+=r.pos.length/3;io+=r.idx.length}
  q.pos=pos;q.nrm=nrm;q.uv=uv;q.idx=idx
 }
 for(let i=prims.length-1;i>=0;i--)if(prims[i].idx.length===0){prims[i].p.__drop=true}
}
// per connected component simplification (big CAD scenes do not simplify as one soup)
if(opt('--comp','')){
 const MINDIAG=+opt('--mindiag',.02),REL=+opt('--rel',.012),BUD=+opt('--tris',0)
 const comps=[]
 for(const [qi,q] of prims.entries()){
  const n=q.pos.length/3,par=new Int32Array(n);for(let i=0;i<n;i++)par[i]=i
  const find=x=>{while(par[x]!==x){par[x]=par[par[x]];x=par[x]}return x}
  for(let t=0;t<q.idx.length;t+=3){const a=find(q.idx[t]),b=find(q.idx[t+1]),c=find(q.idx[t+2]);par[b]=a;par[find(c)]=a}
  const groups=new Map()
  for(let t=0;t<q.idx.length;t+=3){const r=find(q.idx[t]);let g=groups.get(r);if(!g)groups.set(r,g=[]);g.push(q.idx[t],q.idx[t+1],q.idx[t+2])}
  for(const g of groups.values()){
   const qc=compact(q,Uint32Array.from(g));let mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]
   for(let i=0;i<qc.pos.length/3;i++)for(let c=0;c<3;c++){const v=qc.pos[i*3+c];if(v<mn[c])mn[c]=v;if(v>mx[c])mx[c]=v}
   comps.push({qi,q:qc,diag:Math.hypot(mx[0]-mn[0],mx[1]-mn[1],mx[2]-mn[2]),tris:qc.idx.length/3})
  }
 }
 const kept=comps.filter(c=>c.diag>=MINDIAG)
 console.log('components',comps.length,'kept',kept.length,'tris',kept.reduce((a,c)=>a+c.tris,0))
 let fac=1,res
 for(let it=0;it<14;it++){
  res=[];let tot=0
  for(const c of kept){const e=(.0006+REL*c.diag)*fac;const r=simp(c.q,1,e);res.push(r.q);tot+=r.q.idx.length/3}
  console.log('comp iter',it,'fac',fac.toFixed(2),'tris',tot)
  if(!BUD||tot<=BUD*1.02)break
  fac*=Math.max(1.15,Math.min(2.5,Math.sqrt(tot/BUD)))
 }
 for(const q of prims){q.parts=[]}
 kept.forEach((c,i)=>prims[c.qi].parts.push(res[i]))
 for(const q of prims){
  let nv=0,ni=0;for(const r of q.parts){nv+=r.pos.length/3;ni+=r.idx.length}
  const pos=new Float32Array(nv*3),nrm=q.nrm?new Float32Array(nv*3):null,uv=q.uv?new Float32Array(nv*2):null,idx=new Uint32Array(ni);let vo=0,io=0
  for(const r of q.parts){pos.set(r.pos,vo*3);if(nrm)nrm.set(r.nrm,vo*3);if(uv)uv.set(r.uv,vo*2);for(let i=0;i<r.idx.length;i++)idx[io+i]=r.idx[i]+vo;vo+=r.pos.length/3;io+=r.idx.length}
  q.pos=pos;q.nrm=nrm;q.uv=uv;q.idx=idx
 }
 for(let i=prims.length-1;i>=0;i--)if(prims[i].idx.length===0){prims[i].p.__drop=true}
}
// write geometry
for(const m of json.meshes)m.primitives=m.primitives.filter(p=>!p.__drop)
for(const n of json.nodes)if(n.mesh!=null&&json.meshes[n.mesh].primitives.length===0)delete n.mesh
for(const q of prims.filter(q=>!q.p.__drop)){
 const n=q.pos.length/3,mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]
 for(let i=0;i<n;i++)for(let c=0;c<3;c++){const v=q.pos[i*3+c];if(v<mn[c])mn[c]=v;if(v>mx[c])mx[c]=v}
 const prim=q.p;const attrs={}
 let vv=add(q.pos,34962);newViews.push(vv.v);newAcc.push({bufferView:newViews.length-1,componentType:5126,count:n,type:'VEC3',min:mn,max:mx});attrs.POSITION=newAcc.length-1
 if(q.nrm&&argv.includes('--n8')){const nr=new Int8Array(n*4);for(let i=0;i<n;i++){const x=q.nrm[i*3],y=q.nrm[i*3+1],z=q.nrm[i*3+2],l=Math.hypot(x,y,z)||1;nr[i*4]=Math.round(x/l*127);nr[i*4+1]=Math.round(y/l*127);nr[i*4+2]=Math.round(z/l*127)}
  vv=add(nr,34962,4);newViews.push(vv.v);newAcc.push({bufferView:newViews.length-1,componentType:5120,normalized:true,count:n,type:'VEC3'});attrs.NORMAL=newAcc.length-1}
 else if(q.nrm&&argv.includes('--n8')){const nr=new Int8Array(n*4);for(let i=0;i<n;i++){const x=q.nrm[i*3],y=q.nrm[i*3+1],z=q.nrm[i*3+2],l=Math.hypot(x,y,z)||1;nr[i*4]=Math.round(x/l*127);nr[i*4+1]=Math.round(y/l*127);nr[i*4+2]=Math.round(z/l*127)}
  vv=add(nr,34962,4);newViews.push(vv.v);newAcc.push({bufferView:newViews.length-1,componentType:5120,normalized:true,count:n,type:'VEC3'});attrs.NORMAL=newAcc.length-1}
 else if(q.nrm){const nr=new Int16Array(n*4);for(let i=0;i<n;i++){const x=q.nrm[i*3],y=q.nrm[i*3+1],z=q.nrm[i*3+2],l=Math.hypot(x,y,z)||1;nr[i*4]=Math.round(x/l*32767);nr[i*4+1]=Math.round(y/l*32767);nr[i*4+2]=Math.round(z/l*32767)}
  vv=add(nr,34962,8);newViews.push(vv.v);newAcc.push({bufferView:newViews.length-1,componentType:5122,normalized:true,count:n,type:'VEC3'});attrs.NORMAL=newAcc.length-1}
 if(q.uv){let inr=true;for(const v of q.uv)if(v<0||v>1){inr=false;break}
  if(inr){const u=new Uint16Array(n*2);for(let i=0;i<n*2;i++)u[i]=Math.round(q.uv[i]*65535);vv=add(u,34962,4);newViews.push(vv.v);newAcc.push({bufferView:newViews.length-1,componentType:5123,normalized:true,count:n,type:'VEC2'})}
  else{vv=add(q.uv,34962,8);newViews.push(vv.v);newAcc.push({bufferView:newViews.length-1,componentType:5126,count:n,type:'VEC2'})}
  attrs.TEXCOORD_0=newAcc.length-1}
 const u16=n<65536,ia=u16?Uint16Array.from(q.idx):q.idx
 vv=add(ia,34963);newViews.push(vv.v);newAcc.push({bufferView:newViews.length-1,componentType:u16?5123:5125,count:q.idx.length,type:'SCALAR'})
 prim.attributes=attrs;prim.indices=newAcc.length-1
}
// remap image bufferViews, rebuild accessors list (only the new ones remain; non geometry accessors do not exist)
for(const im of json.images||[])if(im.bufferView!=null)im.bufferView=mapView.get(im.bufferView)
json.bufferViews=newViews;json.accessors=newAcc;json.buffers=[{byteLength:len}]
json.extensionsUsed=[...new Set([...(json.extensionsUsed||[]),'KHR_mesh_quantization'])];json.extensionsRequired=[...new Set([...(json.extensionsRequired||[]),'KHR_mesh_quantization'])]
let js=Buffer.from(JSON.stringify(json));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)])
const binb=Buffer.concat(chunks.map(c=>Buffer.from(c)))
const head=Buffer.alloc(12);head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(12+8+js.length+8+binb.length,8)
const h1=Buffer.alloc(8);h1.writeUInt32LE(js.length,0);h1.writeUInt32LE(0x4e4f534a,4);const h2=Buffer.alloc(8);h2.writeUInt32LE(binb.length,0);h2.writeUInt32LE(0x004e4942,4)
writeFileSync(outf,Buffer.concat([head,h1,js,h2,binb]))
console.log('wrote',outf,Buffer.concat([head,h1,js,h2,binb]).length,'bytes, tris',prims.reduce((a,q)=>a+q.idx.length/3,0))
