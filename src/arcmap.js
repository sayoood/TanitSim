// Road coordinate s: our linear parameter <-> true arc length of the reference line.
// net.js walks a paramPoly3 (and poly3) geometry with the parameter p = u/length, OpenDRIVE (and esmini) measure s along the curve itself.
// The two differ on every curve whose speed |dr/dp| is not constant (up to 70 m on the 2.6 km road of the ring). This module builds, per road,
// a monotone table with the arc length of every such geometry and converts s values and polynomials of elevation, lane offset and widths.
// Pure logic, no imports. Used by xodr.js (files) and osc.js (positions of scenarios).
const GL=[[.1127016653792583,.2777777777777778],[.5,.4444444444444444],[.8872983346207417,.2777777777777778]]
const CELL=.25
// speed |dr/du| of a geometry in its own parameter u in [0,length], or null when u is already the arc length (line, arc, spiral)
function speedFn(g){
 if(g.kind==='param'){
  const f=g.range==='normalized'?1/g.length:1
  return u=>{const p=u*f,dU=g.bu+p*(2*g.cu+3*p*g.du),dV=g.bv+p*(2*g.cv+3*p*g.dv);return Math.hypot(dU,dV)*f}
 }
 if(g.kind==='poly3')return u=>Math.hypot(1,g.b+u*(2*g.c+3*u*g.d))
 return null
}
// arc length table of one geometry: a(u), monotone cubic Hermite between nodes (value and the exact speed at the nodes)
function table(sp,len){
 const N=Math.max(4,Math.ceil(len/CELL)),h=len/N,A=new Float64Array(N+1),V=new Float64Array(N+1)
 V[0]=sp(0)
 for(let k=0;k<N;k++){
  let q=0;for(const [x,w] of GL)q+=w*sp((k+x)*h)
  A[k+1]=A[k]+q*h;V[k+1]=sp((k+1)*h)
 }
 const cell=(A0,A1,v0,v1,t)=>{const t2=t*t,t3=t2*t;return (2*t3-3*t2+1)*A0+(t3-2*t2+t)*h*v0+(-2*t3+3*t2)*A1+(t3-t2)*h*v1}
 const d=(A0,A1,v0,v1,t)=>{const t2=t*t;return ((6*t2-6*t)*A0+(3*t2-4*t+1)*h*v0+(-6*t2+6*t)*A1+(3*t2-2*t)*h*v1)/h}
 return {
  total:A[N],
  at(u){
   if(u<=0)return u*V[0]
   if(u>=len)return A[N]+(u-len)*V[N]
   const k=Math.min(N-1,Math.floor(u/h)),t=u/h-k
   return cell(A[k],A[k+1],V[k],V[k+1],t)
  },
  speed(u){const k=Math.max(0,Math.min(N-1,Math.floor(u/h)));return d(A[k],A[k+1],V[k],V[k+1],Math.max(0,Math.min(1,u/h-k)))},
  inv(a){
   if(a<=0)return a/V[0]
   if(a>=A[N])return len+(a-A[N])/V[N]
   let lo=0,hi=N;while(hi-lo>1){const m=(lo+hi)>>1;if(A[m]<=a)lo=m;else hi=m}
   let t0=0,t1=1
   for(let i=0;i<50;i++){const m=(t0+t1)/2;if(cell(A[lo],A[lo+1],V[lo],V[lo+1],m)<a)t0=m;else t1=m}
   return (lo+(t0+t1)/2)*h
  }
 }
}
// plan: geometries [{s,length,kind,...}] of the linear parameter. trueStarts/trueLengths: given for files (foreign or restored), else cumulative arc lengths.
export function roadMap(plan,{trueStarts=null,trueLengths=null}={}){
 const G=[];let cum=0
 plan.forEach((g,i)=>{
  const sp=speedFn(g),tab=sp?table(sp,g.length):null
  const A=tab?tab.total:g.length,Tl=trueLengths?trueLengths[i]:A,Ts=trueStarts?trueStarts[i]:(i?cum:g.s)
  G.push({s:g.s,len:g.length,tab,k:tab&&A>0?Tl/A:1,Ts,Tl,end:g.s+g.length})
  cum=Ts+Tl
 })
 const identity=G.every(g=>!g.tab&&Math.abs(g.Ts-g.s)<1e-9&&Math.abs(g.Tl-g.len)<1e-9)
 const idxLin=l=>{let i=0;while(i+1<G.length&&G[i+1].s<=l+1e-12)i++;return i}
 const idxTrue=t=>{let i=0;while(i+1<G.length&&G[i+1].Ts<=t+1e-12)i++;return i}
 const M={
  identity,geoms:G,
  total:G.length?G.at(-1).Ts+G.at(-1).Tl:0,
  toTrue(l){
   if(identity||!G.length)return l
   const g=G[idxLin(l)],u=l-g.s
   if(!g.tab)return g.Ts+u
   return g.Ts+(u<=g.len?g.tab.at(u)*g.k:g.Tl+(u-g.len)*g.tab.speed(g.len)*g.k)
  },
  toLin(t){
   if(identity||!G.length)return t
   const g=G[idxTrue(t)],x=t-g.Ts
   if(!g.tab)return g.s+x
   return g.s+g.tab.inv(x/g.k)
  },
  // d true / d lin
  slope(l){
   if(identity||!G.length)return 1
   const g=G[idxLin(l)];if(!g.tab)return 1
   return g.tab.speed(Math.max(0,Math.min(g.len,l-g.s)))*g.k
  },
  // shift (true - lin) when the whole interval lies in geometries without a table, else null
  shift(l0,l1){
   if(identity||!G.length)return 0
   const a=idxLin(l0),b=idxLin(l1-1e-9)
   if(a!==b||G[a].tab)return null
   return G[a].Ts-G[a].s
  }
 }
 return M
}
const PTS=[.25,.5,.75]
const polyAt=(p,x)=>p.a+x*(p.b+x*(p.c+x*p.d))
const dpolyAt=(p,x)=>p.b+x*(2*p.c+3*x*p.d)
// F: {f:abs->abs', df:slope, finv, shift(x0,x1)}. segs: segments {[key]:x,a,b,c,d}; base: absolute origin of key; endAbs: end of the last segment (absolute, source side).
// Returns segments in the destination coordinates (key relative to f(base)). A segment is kept when it is constant, lies in a pure shift,
// or the mapping changes its values by less than tol (2 mm); otherwise it is cut into cubic Hermite pieces (error below 0.5 mm).
// info.resampled tells whether pieces had to be cut.
export function mapSegments(segs,key,base,endAbs,F,{tol=2e-3,fit=5e-4}={}){
 const out=[],fb=F.f(base);let resampled=false
 for(let i=0;i<segs.length;i++){
  const p=segs[i],x0=base+p[key],x1=i+1<segs.length?base+segs[i+1][key]:endAbs,d0=F.f(x0),d1=F.f(Math.max(x0,x1))
  const k0=d0-fb
  const constant=!p.b&&!p.c&&!p.d
  if(constant||x1-x0<1e-9||F.shift(x0,x1)!==null){out.push({...p,[key]:k0});continue}
  // does the old coefficient set stay within tol?
  let worst=0
  for(const q of [0,...PTS,1]){const d=d0+(d1-d0)*q,l=F.finv(d);worst=Math.max(worst,Math.abs(polyAt(p,d-d0)-polyAt(p,l-x0)))}
  if(worst<tol){out.push({...p,[key]:k0});continue}
  resampled=true
  const piece=(da,db,depth)=>{
   const la=F.finv(da),lb=F.finv(db),h=db-da
   const v0=polyAt(p,la-x0),v1=polyAt(p,lb-x0),m0=dpolyAt(p,la-x0)/F.df(la),m1=dpolyAt(p,lb-x0)/F.df(lb)
   const D=v1-v0,c=(3*D-2*m0*h-m1*h)/(h*h),d=(-2*D+(m0+m1)*h)/(h*h*h)
   const q={a:v0,b:m0,c,d}
   let err=0;for(const t of PTS){const x=da+h*t;err=Math.max(err,Math.abs(polyAt(q,h*t)-polyAt(p,F.finv(x)-x0)))}
   if(err>fit&&depth<14&&h>1e-3){piece(da,da+h/2,depth+1);piece(da+h/2,db,depth+1);return}
   out.push({...p,[key]:da-fb,a:q.a,b:q.b,c:q.c,d:q.d})
  }
  piece(d0,d1,0)
 }
 return {segments:out,resampled}
}
// ready made F for the two directions of a road map
export const forward=M=>({f:l=>M.toTrue(l),df:l=>M.slope(l),finv:t=>M.toLin(t),shift:(a,b)=>M.shift(a,b)})
export const backward=M=>({f:t=>M.toLin(t),df:t=>1/M.slope(M.toLin(t)),finv:l=>M.toTrue(l),shift:(a,b)=>{const la=M.toLin(a),lb=M.toLin(b);return M.shift(la,lb)}})
