// Finds the wheels of the finished car GLBs by geometry, stands the car on
// them and separates them from the body again.
//   node tools/cars111-wheels.mjs [key ...] [--write] [--turn] [--tyres] [--donor=key] [--cabin=x,y0,y1,z0,z1]
// A tyre is the outermost circle around an axle that is closed on all sides;
// a wheel arch is only closed above. Without --write the tool only reports.
import {readFileSync,writeFileSync,existsSync} from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
import {readGLB,acc,weld,merge,compact,writeGLB} from './cars111-opt.mjs'
const here=path.dirname(fileURLToPath(import.meta.url)),pub=path.resolve(here,'..','public'),data=path.join(here,'cars111-data')
const args=process.argv.slice(2),write=args.includes('--write'),models=JSON.parse(readFileSync(path.join(here,'cars111-models.json'),'utf8'))
const keys=args.filter(a=>!a.startsWith('--')).length?args.filter(a=>!a.startsWith('--')):Object.keys(models).filter(k=>existsSync(path.join(pub,'car-'+k+'.glb'))&&!['coach','firetruck','scooter','f2001'].includes(k))
const WHEEL=new Set(['rim','rubber','trim','chrome']),{hypot,abs,round,min,max,PI,atan2,floor}=Math
function load(key){
 const g=readGLB(readFileSync(path.join(pub,'car-'+key+'.glb'))),levels={near:{},mid:{},far:{}}
 for(const n of g.json.nodes){
  const level=n.name.startsWith('mid')?'mid':n.name.startsWith('far')?'far':'near',wheel=/wheel_/.test(n.name),t=n.translation??[0,0,0]
  for(const p of g.json.meshes[n.mesh].primitives){
   const mat=g.json.materials[p.material].name,pos=acc(g,p.attributes.POSITION,true),nrm=acc(g,p.attributes.NORMAL,true),idx=Uint32Array.from(acc(g,p.indices)),col=p.attributes.COLOR_0!=null?acc(g,p.attributes.COLOR_0,true):null
   for(let i=0;i<pos.length;i++)pos[i]+=t[i%3]
   ;(levels[level][mat]??=[]).push({pos,nrm,idx,...(col?{col}:{}),wheel})
  }
 }
 return levels
}
// Points along the triangles, two centimetres apart at most.
function samples(level){
 const out=[]
 for(const [mat,list] of Object.entries(level))if(WHEEL.has(mat))for(const m of list)for(let t=0;t<m.idx.length;t+=3)for(let e=0;e<3;e++){
  const a=m.idx[t+e]*3,b=m.idx[t+(e+1)%3]*3,p=m.pos,L=hypot(p[a]-p[b],p[a+1]-p[b+1],p[a+2]-p[b+2]),n=min(24,max(1,Math.ceil(L/.02)))
  for(let k=0;k<n;k++){const u=k/n;out.push(p[a]+(p[b]-p[a])*u,p[a+1]+(p[b+1]-p[a+1])*u,p[a+2]+(p[b+2]-p[a+2])*u)}
 }
 return out
}
const A=36,R0=.24,DR=.006,NR=62
function rings(P,z,y,cover){
 cover.fill(0)
 for(let i=0;i<P.length;i+=2){const dz=P[i]-z,dy=P[i+1]-y,r=hypot(dz,dy),k=floor((r-R0)/DR);if(k<0||k>=NR)continue;cover[k*A+min(A-1,floor((atan2(dy,dz)+PI)/(2*PI)*A))]=1}
 const s=new Float32Array(NR);for(let k=0;k<NR;k++){let n=0;for(let a=0;a<A;a++)if(cover[k*A+a]||(k&&cover[(k-1)*A+a]))n++;s[k]=n/A}
 return s
}
const score=s=>{let n=0;for(const v of s)n+=max(0,v-.78);return n}
function fit(pts,side,front,half,len){
 const all=[];for(let i=0;i<pts.length;i+=3)if(pts[i]*side>half*.62&&pts[i+2]*front>len*.1&&pts[i+1]<1.15)all.push(pts[i+2],pts[i+1])
 if(all.length<400)return null
 const step=max(1,floor(all.length/2/5000)),P=[];for(let i=0;i<all.length;i+=2*step)P.push(all[i],all[i+1])
 const cover=new Uint8Array(NR*A);let best={s:-1}
 const scan=(z0,z1,y0,y1,d,Q)=>{for(let z=z0;z<=z1+1e-9;z+=d)for(let y=y0;y<=y1+1e-9;y+=d){const s=score(rings(Q,z,y,cover));if(s>best.s)best={s,z,y}}}
 const lo=front>0?len*.16:-len*.42,hi=front>0?len*.42:-len*.16;scan(lo,hi,.18,.8,.03,P);let b=best;best={s:-1};scan(b.z-.04,b.z+.04,b.y-.04,b.y+.04,.01,P);b=best;best={s:-1};scan(b.z-.01,b.z+.01,b.y-.01,b.y+.01,.0025,all.length>40000?P:all)
 const r=rings(all,best.z,best.y,cover);let k=NR-1;while(k>0&&r[k]<.86)k--
 return {z:best.z,y:best.y,r:R0+(k+.5)*DR,s:best.s,cover:r[k]}
}
export function wheelsOf(levels){
 const pts=samples(levels.near);let half=0,len=0;for(const l of Object.values(levels.near))for(const m of l)for(let i=0;i<m.pos.length;i+=3){len=max(len,abs(m.pos[i+2])*2)}
 const xs=[];for(let i=0;i<pts.length;i+=3)if(pts[i+1]<.5)xs.push(abs(pts[i]));xs.sort((a,b)=>a-b);half=xs[floor(xs.length*.98)]??.9
 return Object.fromEntries([['FL',-1,-1],['FR',1,-1],['RL',-1,1],['RR',1,1]].map(([k,s,f])=>[k,fit(pts,s,f,half,len)]))
}
// Tyre radius from the lowest point under the hub, not from the circle that
// is closed at the top, where hidden triangles are missing.
function settle(levels,w,known){
 const pts=samples(levels.near)
 for(const [k,q] of Object.entries(w)){
  const s=k[1]==='L'?-1:1,ys=[],xs=[]
  for(let i=0;i<pts.length;i+=3){const x=pts[i]*s,dy=pts[i+1]-q.y,dz=pts[i+2]-q.z;if(x<.4)continue;if(abs(dz)<.07&&dy<0&&dy>-q.r-.05)ys.push(-dy);if(hypot(dy,dz)<q.r-.01&&hypot(dy,dz)>q.r*.5)xs.push(x)}
  ys.sort((a,b)=>b-a);xs.sort((a,b)=>b-a);if(ys.length>20)q.r=max(q.r-.01,min(q.r+.045,ys[floor(ys.length*.004)]))
  q.out=xs[floor(xs.length*.002)]??.9;q.s=s
 }
 return w
}
const each=(levels,f)=>{for(const l of Object.values(levels))for(const list of Object.values(l))for(const m of list)f(m)}
// Turn about x and z and lift, so that all four tyres touch y = 0.
function level(levels,w,points){
 const q=Object.values(w),n=4,y=q.map(o=>o.y-o.r),z=q.map(o=>o.z),x=q.map(o=>o.s*(o.out-.12)),mean=a=>a.reduce((u,v)=>u+v,0)/n,mz=mean(z),mx=mean(x),my=mean(y)
 let zz=0,zy=0,xx=0,xy=0;for(let i=0;i<n;i++){zz+=(z[i]-mz)**2;zy+=(z[i]-mz)*(y[i]-my);xx+=(x[i]-mx)**2;xy+=(x[i]-mx)*(y[i]-my)}
 const p=Math.atan(zy/zz),r=Math.atan(xy/xx),cp=Math.cos(p),sp=Math.sin(p),cr=Math.cos(r),sr=Math.sin(r)
 const turn=(a,i)=>{const X=a[i],Y=a[i+1],Z=a[i+2],y1=Y*cp-Z*sp,z1=Z*cp+Y*sp;a[i]=X*cr+y1*sr;a[i+1]=y1*cr-X*sr;a[i+2]=z1}
 const base=[mx,my,mz];turn(base,0);const lift=base[1],shift=mean(q.map(o=>o.s*o.out))
 each(levels,m=>{for(let i=0;i<m.pos.length;i+=3){turn(m.pos,i);m.pos[i+1]-=lift;m.pos[i]-=shift;turn(m.nrm,i)}})
 for(const a of points){turn(a,0);a[1]-=lift;a[0]-=shift}
 return {pitch:p*180/PI,roll:r*180/PI,lift}
}
function split(lv,w,rubberless,all=false){
 const body={},wheels={FL:{},FR:{},RL:{},RR:{}}
 for(const [mat,list] of Object.entries(lv)){
  const m=merge(list),flag=[];for(const q of list)for(let i=0;i<q.idx.length/3;i++)flag.push(q.wheel)
  const keep=[],own={FL:[],FR:[],RL:[],RR:[]},tyre={FL:[],FR:[],RL:[],RR:[]}
  for(let t=0;t<m.idx.length;t+=3){
   let hit=null
   if(all||WHEEL.has(mat)||flag[t/3])for(const [k,q] of Object.entries(w)){
    let inside=true,least=9;for(let e=0;e<3&&inside;e++){const i=m.idx[t+e]*3,x=m.pos[i]*q.s,d=hypot(m.pos[i+1]-q.y,m.pos[i+2]-q.z);least=min(least,d);if(d>q.r+.007||x>q.out+.02||x<q.out-.33)inside=false}
    if(inside){hit=[k,least];break}
   }
   (hit?(rubberless&&hit[1]>w[hit[0]].r*.74?tyre:own)[hit[0]]:keep).push(m.idx[t],m.idx[t+1],m.idx[t+2])
  }
  if(keep.length)body[mat]=compact(m,keep)
  for(const [set,name] of [[own,mat],[tyre,'rubber']])for(const k in set)if(set[k].length){
   const c=compact(m,set[k]),q=w[k];for(let i=0;i<c.pos.length;i+=3){c.pos[i]-=q.s*q.hub;c.pos[i+1]-=q.y;c.pos[i+2]-=q.z}
   wheels[k][name]=wheels[k][name]?merge([wheels[k][name],c]):c
  }
 }
 return {body,wheels}
}
// Lamp points on the skin of the car, equal on both sides.
function lampPoints(levels,side){
 const half=side.side??.8,skin=[];for(const [mat,list] of Object.entries(levels.near))if(mat!=='interior')for(const m of list)for(let i=0;i<m.pos.length;i+=3)skin.push(m.pos[i],m.pos[i+1],m.pos[i+2])
 for(const [k,f] of [['front',-1],['rear',1]]){
  const old=side.lamps[k],ok=old.length>=2,x=ok?old.reduce((n,p)=>n+abs(p[0]),0)/old.length:half*.76,y=ok?old.reduce((n,p)=>n+p[1],0)/old.length:k==='front'?.64:.84
  side.lamps[k]=[-1,1].map(s=>{let z=0;for(let i=0;i<skin.length;i+=3)if(abs(skin[i]-s*x)<.09&&abs(skin[i+1]-y)<.07&&skin[i+2]*f>z)z=skin[i+2]*f;return [round(s*x*1000)/1000,round(y*1000)/1000,round((z||abs(old[0]?.[2]??side.size[2]*.47))*f*1000)/1000]})
 }
}
// Wheels of another model in the size of this one, for cars whose own rims
// did not survive the simplification.
function donate(set,w,from,key){
 const g=load(from)[key],q=settle(load(from),wheelsOf(load(from)));for(const o of Object.values(q))o.hub=o.out-.11
 const own=split(g,q,!g.rubber).wheels
 for(const k in w){const scale=w[k].r/q[k].r;set[k]=Object.fromEntries(Object.entries(own[k]).map(([mat,m])=>{const pos=m.pos.slice();for(let i=0;i<pos.length;i++)pos[i]*=i%3?scale:scale*.96;return [mat,{...m,pos}]}))}
}
// Seats and dashboard in the colour of the body become dark trim.
function cabin(lv,box){
 const list=lv.paint;if(!list)return
 const m=merge(list),a=[],b=[];for(let t=0;t<m.idx.length;t+=3){let inside=true;for(let e=0;e<3&&inside;e++){const i=m.idx[t+e]*3;if(abs(m.pos[i])>box[0]||m.pos[i+1]<box[1]||m.pos[i+1]>box[2]||m.pos[i+2]<box[3]||m.pos[i+2]>box[4])inside=false}(inside?b:a).push(m.idx[t],m.idx[t+1],m.idx[t+2])}
 lv.paint=[{...compact(m,a),wheel:false}];if(b.length)(lv.interior??=[]).push({...compact(m,b),wheel:false})
}
const tri=m=>m.idx.length/3,r3=v=>round(v*1000)/1000
if(process.argv[1]&&path.resolve(process.argv[1])===fileURLToPath(import.meta.url))for(const key of keys){
 const levels=load(key),file=path.join(data,'car-'+key+'.json'),side=JSON.parse(readFileSync(file,'utf8')),points=[...side.lamps.front,...side.lamps.rear,side.plate.front,side.plate.rear,side.roof].filter(Array.isArray)
 let w,log=[]
 if(args.includes('--turn')){
  // The nose has to point along -Z.
  each(levels,m=>{for(let i=0;i<m.pos.length;i+=3){m.pos[i]*=-1;m.pos[i+2]*=-1;m.nrm[i]*=-1;m.nrm[i+2]*=-1}});for(const a of points){a[0]*=-1;a[2]*=-1}
  if(!args.includes('--keeplamps'))for(const l of Object.values(levels)){const f=l.lamp_front,r=l.lamp_rear;delete l.lamp_front;delete l.lamp_rear;if(r)l.lamp_front=r;if(f)l.lamp_rear=f}
  ;[side.lamps.front,side.lamps.rear]=[side.lamps.rear,side.lamps.front];[side.plate.front,side.plate.rear]=[side.plate.rear,side.plate.front]
 }
 for(let i=0;i<3;i++){
  w=settle(levels,wheelsOf(levels))
  // A front arch without gaps can win against the tyre: take the size and height of the rear axle.
  for(const s of ['L','R']){const f=w['F'+s],r=w['R'+s];if(abs(f.r-r.r)>.03||abs(f.y-r.y)>.3||(i&&abs(f.y-r.y)>.03)){const old=side.wheels['wheel_F'+s]?.hub;if(!old)continue;log.push('front '+s+' from the sidecar');Object.assign(f,{z:old[2],y:r.y,r:r.r,out:r.out})}}
  const t=level(levels,w,points);log.push('pitch '+t.pitch.toFixed(2)+' roll '+t.roll.toFixed(2)+' lift '+t.lift.toFixed(3));if(abs(t.pitch)+abs(t.roll)<.15&&abs(t.lift)<.004&&i)break
 }
 w=settle(levels,wheelsOf(levels))
 for(const s of ['L','R']){const f=w['F'+s],r=w['R'+s];if(abs(f.r-r.r)>.03||abs(f.y-r.y)>.03){const old=side.wheels['wheel_F'+s]?.hub;Object.assign(f,{z:old?.[2]??f.z,y:r.y,r:r.r,out:r.out})}}
 for(const q of Object.values(w))q.hub=q.out-.11
 const rubberless=!levels.near.rubber||args.includes('--tyres'),donor=args.find(a=>a.startsWith('--donor='))?.slice(8),box=args.find(a=>a.startsWith('--cabin='))?.slice(8).split(',').map(Number)
 if(box){cabin(levels.near,box);cabin(levels.mid,box)}
 const near=split(levels.near,w,rubberless,!!donor),mid=split(levels.mid,w,rubberless,!!donor)
 if(donor){donate(near.wheels,w,donor,'near');donate(mid.wheels,w,donor,'mid')}
 console.log(key.padEnd(9),[...new Set(log)].join(', '),'|',Object.entries(w).map(([k,q])=>`${k} z${q.z.toFixed(3)} y${q.y.toFixed(3)} r${q.r.toFixed(3)} x${q.out.toFixed(2)} n${Object.values(near.wheels[k]).reduce((a,m)=>a+tri(m),0)}`).join(' | '),rubberless?'(tyres separated)':'')
 lampPoints(levels,side)
 console.log('   lamps',JSON.stringify(side.lamps))
 if(!write)continue
 const nodes=[],mats=new Set(),add=(name,prims,t)=>{if(!prims.length)return;nodes.push({name,prims,t});for(const p of prims)mats.add(p.mat)}
 for(const [c,m] of Object.entries(near.body))add(c,[{mat:c,m}])
 for(const [k,o] of Object.entries(near.wheels))add('wheel_'+k,Object.entries(o).map(([mat,m])=>({mat,m})),[w[k].s*w[k].hub,w[k].y,w[k].z])
 for(const [c,m] of Object.entries(mid.body))add('mid_'+c,[{mat:c,m}])
 for(const [k,o] of Object.entries(mid.wheels))add('midwheel_'+k,Object.entries(o).map(([mat,m])=>({mat,m})),[w[k].s*w[k].hub,w[k].y,w[k].z])
 for(const [c,list] of Object.entries(levels.far))add('far_'+c,[{mat:c,m:merge(list)}])
 const glb=writeGLB(nodes,[...mats]);writeFileSync(path.join(pub,'car-'+key+'.glb'),glb)
 const lo=[1e9,1e9,1e9],hi=[-1e9,-1e9,-1e9];for(const list of Object.values(levels.near))for(const m of list)for(let i=0;i<m.pos.length;i++){lo[i%3]=min(lo[i%3],m.pos[i]);hi[i%3]=max(hi[i%3],m.pos[i])}
 side.size=[r3(hi[0]-lo[0]),r3(hi[1]),r3(hi[2]-lo[2])];side.bytes=glb.length
 for(const a of points)for(let i=0;i<3;i++)a[i]=r3(a[i])
 side.wheels=Object.fromEntries(Object.entries(w).map(([k,q])=>['wheel_'+k,{hub:[r3(q.s*q.hub),r3(q.y),r3(q.z)],r:r3(q.r),width:.22}]))
 writeFileSync(file,JSON.stringify(side))
}
