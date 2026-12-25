// Level builder: full-resolution Blender export -> game GLB with near / mid / far levels (meshoptimizer simplification).
//   node cars111-opt.mjs <key>... --in DIR --out DIR --data DIR   (needs TANI_MODULES with meshoptimizer)
// Blender only imports, classifies, orients and scales; all simplification happens here, per material class, with the
// original normals of the surviving vertices kept (indices only, no recompute) and borders locked.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
const argv=process.argv.slice(2),opt=(n,d)=>argv.includes(n)?argv[argv.indexOf(n)+1]:d
const keys=argv.filter((a,i)=>!a.startsWith('--')&&!(i&&argv[i-1].startsWith('--')))
const IN=opt('--in','hi'),OUT=opt('--out','.'),DATA=opt('--data','.')
const mods=process.env.TANI_MODULES
const MAIN=/cars111-opt[.]mjs$/.test(process.argv[1]??''),{MeshoptSimplifier:MS}=MAIN?await import(pathToFileURL(mods+'/meshoptimizer/index.js').href):{}
if(MAIN)await MS.ready
// budgets (triangles) and absolute errors (m)
const SIZE=+opt('--size',3.95e6),NEAR_BODY=+opt('--near',110000),NEAR_WHEEL=+opt('--wheel',9000),MID_BODY=+opt('--mid',30000),MID_WHEEL=+opt('--midwheel',2200),FAR=+opt('--far',4200)
const LOOK={paint:[.8,.8,.82,.35,0],glass:[.02,.025,.03,.05,0],chrome:[.85,.85,.87,.2,1],trim:[.03,.03,.032,.6,0],rubber:[.02,.02,.02,.85,0],rim:[.7,.7,.72,.3,1],lamp_front:[.9,.9,.9,.1,0],lamp_rear:[.5,.02,.02,.1,0],interior:[.06,.06,.065,.7,0],livery:[1,1,1,.38,0]}
const cls=n=>n.replace(/\.\d+$/,'')
// per class error factor: planar glass and the unseen interior tolerate more, lamps and chrome less
const EF={paint:1,glass:2.5,chrome:.8,trim:1,rubber:.9,rim:.7,lamp_front:.6,lamp_rear:.6,interior:5,livery:1}

export function readGLB(b){
 const dv=new DataView(b.buffer,b.byteOffset,b.byteLength);let off=12,json,bin
 while(off<b.byteLength){const len=dv.getUint32(off,true),type=dv.getUint32(off+4,true);const data=b.subarray(off+8,off+8+len)
  if(type===0x4e4f534a)json=JSON.parse(Buffer.from(data).toString('utf8'));else if(type===0x004e4942)bin=data;off+=8+len}
 return {json,bin}
}
const CT={5120:Int8Array,5121:Uint8Array,5122:Int16Array,5123:Uint16Array,5125:Uint32Array,5126:Float32Array}
const NC={SCALAR:1,VEC2:2,VEC3:3,VEC4:4}
export function acc(g,i,asFloat){
 const a=g.json.accessors[i],bv=g.json.bufferViews[a.bufferView],n=NC[a.type],C=CT[a.componentType],es=C.BYTES_PER_ELEMENT
 const stride=bv.byteStride||n*es,base=(bv.byteOffset||0)+(a.byteOffset||0)
 const dv=new DataView(g.bin.buffer,g.bin.byteOffset,g.bin.byteLength),out=asFloat?new Float32Array(a.count*n):new C(a.count*n)
 const get={5120:'getInt8',5121:'getUint8',5122:'getInt16',5123:'getUint16',5125:'getUint32',5126:'getFloat32'}[a.componentType]
 for(let k=0;k<a.count;k++)for(let c=0;c<n;c++){let v=dv[get](base+k*stride+c*es,true);if(asFloat&&a.normalized&&a.componentType!==5126)v=Math.max(v/({5120:127,5121:255,5122:32767,5123:65535}[a.componentType]),-1);out[k*n+c]=v}
 return out
}
// weld by position + normal, drop degenerate triangles, return indexed float arrays
export function weld(pos,nrm,idx,col){
 const map=new Map(),P=[],N=[],C=[],q=v=>Math.round(v*20000)
 const remap=new Int32Array(pos.length/3).fill(-1)
 for(let i=0;i<pos.length/3;i++){
  const x=pos[i*3],y=pos[i*3+1],z=pos[i*3+2],nx=nrm[i*3],ny=nrm[i*3+1],nz=nrm[i*3+2]
  const k=q(x)+','+q(y)+','+q(z)+','+Math.round(nx*60)+','+Math.round(ny*60)+','+Math.round(nz*60)
  let j=map.get(k);if(j===undefined){j=P.length/3;map.set(k,j);P.push(x,y,z);N.push(nx,ny,nz);if(col)C.push(col[i*4],col[i*4+1],col[i*4+2],col[i*4+3])}
  remap[i]=j
 }
 const out=[]
 for(let t=0;t<idx.length;t+=3){const a=remap[idx[t]],b=remap[idx[t+1]],c=remap[idx[t+2]];if(a!==b&&b!==c&&a!==c)out.push(a,b,c)}
 return {pos:new Float32Array(P),nrm:new Float32Array(N),idx:Uint32Array.from(out),...(col?{col:new Float32Array(C)}:{})}
}
export function compact(m,idx){
 const re=new Int32Array(m.pos.length/3).fill(-1);let n=0;const I=new Uint32Array(idx.length)
 for(let i=0;i<idx.length;i++){const v=idx[i];if(re[v]<0)re[v]=n++;I[i]=re[v]}
 const pos=new Float32Array(n*3),nrm=new Float32Array(n*3),col=m.col?new Float32Array(n*4):null
 for(let i=0;i<re.length;i++)if(re[i]>=0){pos.set(m.pos.subarray(i*3,i*3+3),re[i]*3);nrm.set(m.nrm.subarray(i*3,i*3+3),re[i]*3);if(col)col.set(m.col.subarray(i*4,i*4+4),re[i]*4)}
 return {pos,nrm,idx:I,...(col?{col}:{})}
}
const tri=m=>m.idx.length/3
// vertices whose position is used by more than one material class (the borders between classes) are locked;
// open edges inside a class are free, scans have thousands of them and locking all would stall the simplifier
const pk=(p,i)=>Math.round(p[i*3]*5000)+','+Math.round(p[i*3+1]*5000)+','+Math.round(p[i*3+2]*5000)
function markShared(list){
 const cnt=new Map()
 list.forEach((m,mi)=>{const seen=new Set();for(let i=0;i<m.pos.length/3;i++){const k=pk(m.pos,i);if(!seen.has(k)){seen.add(k);cnt.set(k,(cnt.get(k)||0)+1)}}})
 for(const m of list){m.lock=new Uint8Array(m.pos.length/3);for(let i=0;i<m.lock.length;i++)if(cnt.get(pk(m.pos,i))>1)m.lock[i]=1}
}
function simp(m,err,targetTris=0,flags=['ErrorAbsolute','Prune'],w=.8){
 if(!tri(m))return m
 const tgt=Math.min(m.idx.length,Math.round(Math.max(0,targetTris))*3)
 let at=m.nrm,st=3,wt=[w,w,w]
 if(m.col){st=6;at=new Float32Array(m.pos.length/3*6);for(let i=0;i<m.pos.length/3;i++){at.set(m.nrm.subarray(i*3,i*3+3),i*6);at[i*6+3]=m.col[i*4];at[i*6+4]=m.col[i*4+1];at[i*6+5]=m.col[i*4+2]};wt=[w,w,w,1.2,1.2,1.2]}
 const [idx]=MS.simplifyWithAttributes(m.idx,m.pos,3,at,st,wt,m.lock||null,tgt,err,flags)
 return compact(m,idx)
}
// merge meshes (car space), offset t
export function merge(list){
 let nv=0,ni=0;for(const m of list){nv+=m.pos.length/3;ni+=m.idx.length}
 const anyc=list.some(m=>m.col),col=anyc?new Float32Array(nv*4).fill(1):null
 const pos=new Float32Array(nv*3),nrm=new Float32Array(nv*3),idx=new Uint32Array(ni);let vo=0,io=0
 for(const m of list){pos.set(m.pos,vo*3);nrm.set(m.nrm,vo*3);if(m.col)col.set(m.col,vo*4);for(let i=0;i<m.idx.length;i++)idx[io+i]=m.idx[i]+vo;vo+=m.pos.length/3;io+=m.idx.length}
 return {pos,nrm,idx,...(col?{col}:{})}
}
const shift=(m,t)=>{const p=new Float32Array(m.pos);for(let i=0;i<p.length;i+=3){p[i]+=t[0];p[i+1]+=t[1];p[i+2]+=t[2]};return {...m,pos:p}}

function load(file){
 const g=readGLB(new Uint8Array(readFileSync(file))),J=g.json
 const body=[],wheels={}
 const walk=(ni,t)=>{
  const n=J.nodes[ni];let tt=t
  if(n.rotation&&n.rotation.some((v,i)=>Math.abs(v-[0,0,0,1][i])>1e-4))console.warn('node rotation ignored',n.name)
  if(n.scale&&n.scale.some(v=>Math.abs(v-1)>1e-4))console.warn('node scale ignored',n.name)
  if(n.translation)tt=[t[0]+n.translation[0],t[1]+n.translation[1],t[2]+n.translation[2]]
  if(n.mesh!=null){
   const prims=J.meshes[n.mesh].primitives.map(p=>{
    const mat=cls(J.materials[p.material]?.name||'trim')
    const cc=p.attributes.COLOR_0!=null?(a=>{const n=NC[J.accessors[p.attributes.COLOR_0].type];if(n===4)return a;const o=new Float32Array(a.length/3*4).fill(1);for(let i=0;i<a.length/3;i++)o.set(a.subarray(i*3,i*3+3),i*4);return o})(acc(g,p.attributes.COLOR_0,true)):null
    const m=weld(acc(g,p.attributes.POSITION,true),acc(g,p.attributes.NORMAL,true),Uint32Array.from(acc(g,p.indices)),cc)
    return {mat,m}
   })
   const wm=/^wheel_(FL|FR|RL|RR|F|R)$/.exec(n.name)
   if(wm)wheels[wm[1]]={hub:tt,prims:(wheels[wm[1]]?.prims??[]).concat(prims)}
   else for(const p of prims)body.push({mat:p.mat,m:shift(p.m,tt)})
  }
  for(const c of n.children||[])walk(c,tt)
 }
 for(const r of J.scenes[J.scene||0].nodes)walk(r,[0,0,0])
 // merge equal classes of the body
 const byc={}
 for(const b of body)(byc[b.mat]??=[]).push(b.m)
 const cl={};for(const [k,l] of Object.entries(byc))cl[k]=weld(...(m=>[m.pos,m.nrm,m.idx,m.col])(merge(l)))
 return {cl,wheels}
}
function bodyLevel(cl,base,budget,lock=true){
 // phase 1 keeps normal seams (no Permissive); only if the budget cannot be met that way phase 2 allows collapses across seams
 let best
 for(const perm of[false,true]){
  let k=1
  for(let it=0;it<16;it++){
   const res={};let t=0
   for(const [c,m] of Object.entries(cl)){res[c]=simp(lock?m:{...m,lock:null},base*k*(EF[c]??1),0,perm?['ErrorAbsolute','Prune','Permissive']:['ErrorAbsolute','Prune']);t+=tri(res[c])}
   best={res,err:base*k,tris:t}
   if(t<=budget)return best
   k*=1.25
  }
 }
 return best
}
function wheelLevel(w,base,cap,wMul=1,free=false){
 const out=[]
 for(const p of w.prims){
  const pm=free?{...p.m,lock:null}:p.m
  let e=base*(EF[p.mat]??1)*wMul,m=simp(pm,e,0,free?['ErrorAbsolute','Permissive']:undefined)
  out.push({mat:p.mat,m,src:pm})
 }
 // global cap per wheel
 let k=1
 for(let it=0;it<14;it++){
  const t=out.reduce((a,o)=>a+tri(o.m),0);if(t<=cap)break
  k*=1.3;for(let i=0;i<out.length;i++)out[i].m=simp(out[i].src,base*(EF[w.prims[i].mat]??1)*wMul*k,0,free?['ErrorAbsolute','Permissive']:undefined)
 }
 return out
}

// ---- glTF writer: float32 positions, int16 normalised normals (KHR_mesh_quantization), uint16/uint32 indices ----
export function writeGLB(nodes,matNames){
 const chunks=[],bvs=[],accs=[],meshes=[],mats=matNames.map(n=>({name:n,pbrMetallicRoughness:{baseColorFactor:[...(LOOK[n]||LOOK.trim).slice(0,3),1],roughnessFactor:(LOOK[n]||LOOK.trim)[3],metallicFactor:(LOOK[n]||LOOK.trim)[4]},doubleSided:true}))
 let len=0
 const add=(ta,target,stride)=>{const pad=(4-ta.byteLength%4)%4,buf=new Uint8Array(ta.byteLength+pad);buf.set(new Uint8Array(ta.buffer,ta.byteOffset,ta.byteLength));chunks.push(buf);bvs.push({buffer:0,byteOffset:len,byteLength:ta.byteLength,target,...(stride?{byteStride:stride}:{})});len+=buf.length;return bvs.length-1}
 const prim=(m,mat)=>{
  const n=m.pos.length/3,mn=[1e9,1e9,1e9],mx=[-1e9,-1e9,-1e9]
  for(let i=0;i<n;i++)for(let c=0;c<3;c++){const v=m.pos[i*3+c];if(v<mn[c])mn[c]=v;if(v>mx[c])mx[c]=v}
  const nr=new Int16Array(n*4);for(let i=0;i<n;i++){const x=m.nrm[i*3],y=m.nrm[i*3+1],z=m.nrm[i*3+2],l=Math.hypot(x,y,z)||1;nr[i*4]=Math.round(x/l*32767);nr[i*4+1]=Math.round(y/l*32767);nr[i*4+2]=Math.round(z/l*32767)}
  const u32=n>65535,ia=u32?m.idx:Uint16Array.from(m.idx)
  const a0=accs.length;let cb=null
  if(m.col){const c16=new Uint16Array(n*4);for(let i=0;i<n*4;i++)c16[i]=Math.round(Math.min(1,Math.max(0,m.col[i]))*65535);cb=c16}
  accs.push({bufferView:add(m.pos,34962),componentType:5126,count:n,type:'VEC3',min:mn,max:mx})
  accs.push({bufferView:add(nr,34962,8),componentType:5122,normalized:true,count:n,type:'VEC3'})
  accs.push({bufferView:add(ia,34963),componentType:u32?5125:5123,count:m.idx.length,type:'SCALAR'})
  const attrs={POSITION:a0,NORMAL:a0+1}
  if(cb){accs.push({bufferView:add(cb,34962,8),componentType:5123,normalized:true,count:n,type:'VEC4'});attrs.COLOR_0=accs.length-1}
  return {attributes:attrs,indices:a0+2,material:matNames.indexOf(mat),mode:4}
 }
 const nd=[]
 for(const n of nodes){
  const mi=meshes.length;meshes.push({name:n.name,primitives:n.prims.map(p=>prim(p.m,p.mat))})
  nd.push({name:n.name,mesh:mi,...(n.t?{translation:n.t}:{})})
 }
 const json={asset:{version:'2.0',generator:'cars111-opt'},extensionsUsed:['KHR_mesh_quantization'],extensionsRequired:['KHR_mesh_quantization'],scene:0,scenes:[{nodes:nd.map((_,i)=>i)}],nodes:nd,meshes,materials:mats,accessors:accs,bufferViews:bvs,buffers:[{byteLength:len}]}
 let js=Buffer.from(JSON.stringify(json));js=Buffer.concat([js,Buffer.alloc((4-js.length%4)%4,32)])
 const bin=Buffer.concat(chunks.map(c=>Buffer.from(c)))
 const head=Buffer.alloc(12);head.writeUInt32LE(0x46546c67,0);head.writeUInt32LE(2,4);head.writeUInt32LE(12+8+js.length+8+bin.length,8)
 const h1=Buffer.alloc(8);h1.writeUInt32LE(js.length,0);h1.writeUInt32LE(0x4e4f534a,4);const h2=Buffer.alloc(8);h2.writeUInt32LE(bin.length,0);h2.writeUInt32LE(0x004e4942,4)
 return Buffer.concat([head,h1,js,h2,bin])
}

if(MAIN)for(const key of keys){
 const t0=Date.now(),src=load(`${IN}/car-${key}.glb`),side=JSON.parse(readFileSync(`${IN}/car-${key}.json`,'utf8'))
 const rawBody=Object.values(src.cl).reduce((a,m)=>a+tri(m),0),rawW=Object.values(src.wheels).reduce((a,w)=>a+w.prims.reduce((b,p)=>b+tri(p.m),0),0)
 let nb=NEAR_BODY,mb=MID_BODY,glb,nodes,mats,near,mid,nearW,midW,farT
 for(let attempt=0;attempt<5;attempt++){
 nodes=[];mats=new Set()
 const addNode=(name,prims,t)=>{nodes.push({name,prims,t});for(const p of prims)mats.add(p.mat)}
 // near
 near=bodyLevel(src.cl,.0008,nb)
 nearW=0
 for(const [c,m] of Object.entries(near.res))if(tri(m))addNode(c,[{mat:c,m}])
 for(const [tag,w] of Object.entries(src.wheels)){const o=wheelLevel(w,.0006,NEAR_WHEEL);nearW+=o.reduce((a,p)=>a+tri(p.m),0);addNode('wheel_'+tag,o,w.hub)}
 // mid
 mid=bodyLevel(src.cl,.003,mb,false)
 midW=0
 for(const [c,m] of Object.entries(mid.res))if(tri(m)&&c!=='interior'||c==='interior'&&tri(m))addNode('mid_'+c,[{mat:c,m}])
 for(const [tag,w] of Object.entries(src.wheels)){const o=wheelLevel(w,.006,MID_WHEEL,1,true);midW+=o.reduce((a,p)=>a+tri(p.m),0);addNode('midwheel_'+tag,o,w.hub)}
 // far: three merged meshes, wheels fixed in car space
 const G={paint:[],glass:[],trim:[]}
 const farCls=c=>c==='paint'||c==='livery'?'paint':c==='glass'?'glass':c==='interior'?null:'trim'
 for(const [c,m] of Object.entries(src.cl)){const g=farCls(c);if(g)G[g].push(m)}
 for(const w of Object.values(src.wheels))for(const p of w.prims)G.trim.push(shift(p.m,w.hub))
 const share={paint:.55,glass:.15,trim:.3};farT=0
 for(const [g,l] of Object.entries(G)){
  if(!l.length)continue
  const mm=weld(...(m=>[m.pos,m.nrm,m.idx,m.col])(merge(l)));const r=simp(mm,.4,FAR*share[g],['ErrorAbsolute','Prune','Permissive'],.02)
  addNode('far_'+g,[{mat:g==='paint'?(src.cl.livery?'livery':'paint'):g,m:r}]);farT+=tri(r)
 }
 const matNames=[...mats]
 glb=writeGLB(nodes,matNames)
 if(glb.length<=SIZE||nb<50000)break
 nb*=.85;mb*=.9
 }
 mkdirSync(OUT,{recursive:true});mkdirSync(DATA,{recursive:true})
 writeFileSync(`${OUT}/car-${key}.glb`,glb)
 side.near_tris=near.tris+nearW;side.mid_tris=mid.tris+midW;side.far_tris=farT;side.bytes=glb.length;side.raw_tris=rawBody+rawW
 side.near_err=+near.err.toFixed(5)
 writeFileSync(`${DATA}/car-${key}.json`,JSON.stringify(side))
 console.log(`${key} raw ${rawBody}+${rawW} -> near ${near.tris}+${nearW} (err ${(near.err*1000).toFixed(1)} mm) mid ${mid.tris}+${midW} far ${farT} | ${(glb.length/1e6).toFixed(2)} MB ${Date.now()-t0} ms`)
}
