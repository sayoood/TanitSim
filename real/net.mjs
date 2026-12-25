// Lanes of a filmed street as an OpenDRIVE network. Roads follow the filmed way of the car or points read from the top view; heights come from the measured road.
// node real/net.mjs <clip>   (after scene.py; adds "net" to public/real/<clip>/scene.json)
import fs from 'node:fs'
import {Builder} from '../src/net-build.js'
import {compile} from '../src/net.js'
const id=process.argv[2],dir=new URL('../public/real/'+id+'/',import.meta.url),S=JSON.parse(fs.readFileSync(new URL('scene.json',dir))),buf=fs.readFileSync(new URL('ground.bin',dir)),g=S.ground,H=new Int16Array(buf.buffer,buf.byteOffset,g.nx*g.ny),{sin,cos,atan2,hypot,min,max,PI}=Math
export const ground=(x,y)=>{const u=max(0,min(g.nx-1.001,(x-g.x0)/g.step)),v=max(0,min(g.ny-1.001,(y-g.y0)/g.step)),i=u|0,j=v|0,a=u-i,b=v-j,k=j*g.nx+i;return ((H[k]*(1-a)+H[k+1]*a)*(1-b)+(H[k+g.nx]*(1-a)+H[k+g.nx+1]*a)*b)/500}
// the filmed way in map metres (x east, y north), one point per metre
const e=S.ego,way=[];{let s=0,px=e.x[0]-S.origin.x,py=S.origin.z-e.z[0];way.push([px,py,0]);for(let i=1;i<e.t.length;i++){const x=e.x[i]-S.origin.x,y=S.origin.z-e.z[i];s+=hypot(x-px,y-py);px=x;py=y;if(s-way.at(-1)[2]>.9)way.push([x,y,s])}}
export const at=s=>{let i=0;while(i<way.length-2&&way[i+1][2]<s)i++;const a=way[i],b=way[i+1],u=(s-a[2])/(b[2]-a[2]),q=way[max(0,i-3)],r=way[min(way.length-1,i+4)];return [a[0]+(b[0]-a[0])*u,a[1]+(b[1]-a[1])*u,atan2(r[1]-q[1],r[0]-q[0])]}
export const length=way.at(-1)[2]
/** Value at way s of a table [[s,value],...], as read from the unrolled top view. */
export const table=q=>s=>{let i=0;while(i<q.length-2&&q[i+1][0]<s)i++;const [a,b]=[q[i],q[i+1]],u=max(0,min(1,(s-a[0])/(b[0]-a[0])));return a[1]+(b[1]-a[1])*u*u*(3-2*u)}
/** Poses along the filmed way, moved t metres to the left (a number or a function of the way). */
export const follow=(s0,s1,q,step=10)=>{const f=typeof q==='function'?q:()=>q;const n=max(1,Math.round((s1-s0)/step)),o=[];for(let i=0;i<=n;i++){const s=s0+(s1-s0)*i/n,[x,y,h]=at(s),t=f(s);o.push([x-t*sin(h),y+t*cos(h),h+atan2(f(s+1)-f(s-1),2)])}return o}
/** Poses through points read from the top view. */
export const through=p=>p.map((q,i)=>{const a=p[max(0,i-1)],b=p[min(p.length-1,i+1)];return [q[0],q[1],q[2]??atan2(b[1]-a[1],b[0]-a[0])]})
export const back=p=>p.slice().reverse().map(([x,y,h])=>[x,y,h+PI])
const B=new Builder(S.name,S.origin)
export function road(name,poses,o={}){
 const r=B.road(name,{start:poses[0],plan:poses.slice(1).map(p=>['H',...p]),elev:[[0,0]],...o})
 // height of the measured road below the reference line every 10 m
 const n=max(1,Math.round(r.length/10)),P=[],Q=[];let i=0
 for(let k=0;k<=n;k++){const s=r.length*k/n;while(i<r.plan.length-1&&r.plan[i+1].s<=s)i++;const q=poses,u=(s-r.plan[i].s)/r.plan[i].length,a=q[i],b=q[i+1];const x=a[0]+(b[0]-a[0])*u,y=a[1]+(b[1]-a[1])*u,h=a[2]+atan2(sin(b[2]-a[2]),cos(b[2]-a[2]))*u,w=2.6;P.push([s,ground(x,y)])
  // side slope of the measured road, positive when the left side is higher
  Q.push([s,max(-.08,min(.08,atan2(ground(x-w*sin(h),y+w*cos(h))-ground(x+w*sin(h),y-w*cos(h)),2*w)))])}
 const smooth=P=>P.slice(0,-1).map(([s,z],k)=>{const L=P[k+1][0]-s,m=j=>{const a=P[max(0,j-1)],b=P[min(P.length-1,j+1)];return (b[1]-a[1])/(b[0]-a[0])},g0=m(k),g1=m(k+1),dz=P[k+1][1]-z;return {s,a:z,b:g0,c:(3*dz/L-2*g0-g1)/L,d:(g0+g1-2*dz/L)/L**2}});r.elevation=smooth(P);if(o.slope!==false)r.superelevation=smooth(Q);return r
}
const {default:draw}=await import('./street-'+id+'.mjs');draw({B,road,follow,table,through,back,at,length,ground})
const net=compile(B.net),far=[];for(const l of net.lanes)if(!l.junction)for(let m=0;m<l.length;m+=5){const p=net.along(l,m);far.push(Math.abs(p.y-ground(p.x-S.origin.x,S.origin.z-p.z)))}
// middle of every lane, one point per metre, for the planner of imagined views (real/plan.py)
if(process.env.REAL_WORK)fs.writeFileSync(process.env.REAL_WORK+'/'+id+'/lanes.json',JSON.stringify(net.lanes.map(l=>({road:l.road?.name??l.name??'',junction:!!l.junction,next:(l.next??[]).map(q=>q.index),index:l.index,length:l.length,p:Array.from({length:Math.ceil(l.length)+1},(_,m)=>{const q=net.along(l,Math.min(m,l.length));return [q.x-S.origin.x,S.origin.z-q.z,PI/2-q.h].map(v=>+v.toFixed(3))})}))))
S.net=B.net;fs.writeFileSync(new URL('scene.json',dir),JSON.stringify(S));console.log(id,'roads',net.roads.length,'lanes',net.lanes.length,'junctions',net.junctions.length,'height against the measured road: worst',max(...far).toFixed(2),'m')
