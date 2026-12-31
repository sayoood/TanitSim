// Where the undergrowth, rocks, logs and street furniture of the second world stand.
// Pure and deterministic (Node and browser): the same world always gives the same lists.
// Results are plain records. Ground plants: {kind,x,z,y,h,size,seed,solid?}. Street props: {kind,x,z,y,h,district,road,side,solid}.
// Solids use the schema of decor.js: {x,z,r|(h,w,l),y,height,kind,event}.
import {COURSE,partAt} from './mixed.js'
import {noise,fractal} from './land.js'
import {edges} from './decor.js'
import {PLANTS} from './nature-data.js'
const {sin,cos,abs,min,max,hypot,floor,ceil,PI,sqrt,round}=Math
const half=PI/2
export const hash=n=>{n=Math.imul(n^n>>>15,0x2c1b3c6d);n=Math.imul(n^n>>>12,0x297a2d39);return ((n^n>>>15)>>>0)/4294967296}
const hashText=s=>{let h=7;for(const c of s)h=Math.imul(h,31)+c.charCodeAt(0)|0;return h}
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
const defs=new Map(PLANTS.map(d=>[d.kind,d]))
// Scale of a record, shared with the renderer so that solids match the pictures.
export function scaleOf(def,seed,size=1){return (def.scale[0]+(def.scale[1]-def.scale[0])*hash((seed|0)*7+2))*size}
// ------------------------------------------------------------ street furniture
// [width across x, depth along z, height] in metres, origin at the ground centre, front towards -z. `r` marks round footprints.
export const STREET={
 hydrant:{w:.26,l:.28,h:.8,r:.15,d:'us'},mailbox:{w:.52,l:.62,h:1.14,d:'us'},newsbox:{w:.52,l:.49,h:1.0,d:'us'},bin_us:{w:.82,l:.58,h:.95,r:.3,d:'us'},
 meter:{w:.16,l:.15,h:1.33,r:.08,d:'us'},cone:{w:.4,l:.4,h:.67,r:.2,d:'all'},busbench:{w:1.9,l:.56,h:1.01,d:'us'},utilitypole:{w:2.2,l:.77,h:10.5,r:.2,d:'us'},
 letterbox:{w:.34,l:.3,h:1.74,r:.17,d:'de'},litfass:{w:1.24,l:1.29,h:3.07,r:.62,d:'de'},bikestand:{w:2.1,l:.3,h:.92,d:'de'},stadtbank:{w:1.9,l:.54,h:.95,d:'de'},
 bin_de:{w:.54,l:.54,h:.96,r:.27,d:'de'},planter:{w:1.01,l:1.02,h:1.31,d:'de'},busstop:{w:.4,l:.4,h:2.7,r:.05,d:'de'},busshelter:{w:3.3,l:1.4,h:2.61,d:'de'},beertable:{w:2.2,l:1.5,h:.76,d:'de'},
 sharedbikes:{w:2.4,l:1.82,h:.99,d:'cn'},ebike:{w:1.74,l:.56,h:1.13,d:'cn'},greenbin:{w:.62,l:.64,h:.91,d:'cn'},lantern:{w:.34,l:.49,h:3.14,r:.07,d:'cn'},
 elbox:{w:.96,l:.52,h:1.56,d:'cn'},guardbooth:{w:1.4,l:1.4,h:2.3,d:'cn'},fruitstall:{w:2.6,l:1.5,h:2.1,d:'cn'},
 picnic:{w:3.02,l:2.24,h:.75,d:'service'},bin_big:{w:.74,l:.74,h:1.09,r:.37,d:'service'},airstation:{w:.56,l:.54,h:1.37,d:'service'},
 tyrestack:{w:1.26,l:.6,h:.81,d:'race'},marshalpost:{w:2.4,l:2.4,h:3.55,d:'race'}
}
const solidOf=(k,x,z,y,h)=>{const s=STREET[k],t=s.r?{r:s.r}:{w:s.w,l:s.l,h};return {x,z,...t,y:y-.05,height:s.h,kind:'furniture',event:'Street furniture contact'}}
// ------------------------------------------------------------------- helpers
function solidGrid(world){
 // the same 12 m cells as site.js; built lazily when the lead has not yet
 if(world.grid)return (x,z,r)=>{const out=[];for(let i=floor((x-r)/12);i<=floor((x+r)/12);i++)for(let j=floor((z-r)/12);j<=floor((z+r)/12);j++)for(const k of world.grid.get(i*65536+j)??[])out.push(world.solids[k]);return out}
 return ()=>[]
}
const inBox=(s,x,z,pad)=>{
 if(s.r!=null)return hypot(s.x-x,s.z-z)<s.r+pad
 const c=cos(s.h),n=sin(s.h),dx=x-s.x,dz=z-s.z,u=dx*c+dz*n,v=-dx*n+dz*c
 return abs(u)<s.w/2+pad&&abs(v)<s.l/2+pad
}
// ---------------------------------------------------------------- undergrowth
export function undergrowth(world,opt={}){
 const {net,land}=world,{origin}=net,out=[],[bx0,by0,bx1,by1]=land.bounds,near=solidGrid(world)
 const at=(x,y)=>({x:origin.x+x,z:origin.z-y}),park=world.trail?at(-1545,1075):null,trail=world.trail,pond=world.pond
 const dens=opt.density??1
 const free=(x,z,pad,slope=.8,steep=false)=>{
  const lx=x-origin.x,ly=origin.z-z;if(lx<bx0+6||ly<by0+6||lx>bx1-6||ly>by1-6)return false
  if(land.clear(x,z)<pad)return false
  if(pond&&hypot(x-pond.x,z-pond.z)<pond.r+(steep?4:2.5))return false
  if(land.normal(x,z)[1]<slope)return false
  for(const p of world.pads??[])if(lx>p.x0-5&&lx<p.x1+5&&ly>p.y0-5&&ly<p.y1+5)return false
  if(trail&&park&&hypot(x-park.x,z-park.z)<330){const q=net.projectOn(trail,x,z);if(abs(q.t)<4.3+pad)return false}
  if(net.locate(x,z))return false
  return true
 }
 const blocked=(x,z,r)=>{for(const s of near(x,z,r+3))if(inBox(s,x,z,r))return true;return false}
 const add=(kind,x,z,seed,o={})=>{
  const def=defs.get(kind);if(!def)return null
  const size=o.size??1,sc=scaleOf(def,seed,size),h=o.h??hash(seed*3+4)*2*PI,y=land.height(x,z)
  const rec={kind,x:+x.toFixed(2),z:+z.toFixed(2),y:+y.toFixed(2),h:+h.toFixed(3),size,seed}
  const v=floor(hash(seed*5+1)*def.variants.length)%def.variants.length,d=def.dims[v],s=def.solid
  if(s){
   const height=d[2]*sc*.9
   if(s.lengthAxis){const l=d[0]*sc,w=max(.2,d[1]*sc);if(height>=s.min)rec.solid={x:rec.x,z:rec.z,h:+(half-h).toFixed(3),w:+w.toFixed(2),l:+l.toFixed(2),y:+(y-.1).toFixed(2),height:+height.toFixed(2),kind:'log',event:'Log contact'}}
   else{const r=.5*sqrt(d[0]*d[1])*sc*(def.kind==='shrub'?.5:.82);if(height>=s.min)rec.solid={x:rec.x,z:rec.z,r:+r.toFixed(2),y:+(y-.1).toFixed(2),height:+height.toFixed(2),kind:def.kind==='stump'?'stump':'rock',event:def.kind==='stump'?'Stump contact':'Rock contact'}}
  }
  // A trunk does not reach onto the way: its ends and sides are asked, not only its middle.
  const t=rec.solid;if(world.wide&&t?.l){const c=cos(t.h),s=sin(t.h);for(const v of [-.5,0,.5])for(const u of [-.5,.5])if(net.locate(t.x+u*t.w*c-v*t.l*s,t.z+u*t.w*s+v*t.l*c))return null}
  out.push(rec);return rec
 }
 // ---- soil weights of the ground plants
 const W={
  grass:{grass:.26,tuft:.2,fern:.09,shrub:.025,lowshrub:.06,weed:.06,nettle:.02,dandelion:.07,pebble:.02,branches:.02},
  dirt:{tuft:.1,weed:.16,pebble:.2,branches:.03,grass:.06,lowshrub:.02},
  gravel:{pebble:.34,tuft:.05,weed:.08},
  rock:{pebble:.2,lowshrub:.03,tuft:.05},
  sand:{tuft:.03,pebble:.06},mud:{nettle:.05}
 }
 const pickKind=(soil,wet,r)=>{
  const w={...(W[soil]??W.grass)}
  if(wet>0){w.fern=(w.fern??0)+wet*.3;w.nettle=(w.nettle??0)+wet*.12;w.shrub=(w.shrub??0)+wet*.05;w.grass=(w.grass??0)*(1-wet*.5)}
  let t=0;for(const k in w)t+=w[k]
  if(r>t)return null
  let a=0;for(const k in w){a+=w[k];if(r<=a)return k}
  return null
 }
 const sizeOf=(kind,s)=>kind==='shrub'?.8+.7*hash(s*9+1):1
 // ---- park: dense floor with noise patches
 if(park){
  const step=3.4
  for(let y=-310;y<=310;y+=step)for(let x=-310;x<=310;x+=step){
   const gx=floor((park.x+x)/step),gz=floor((park.z+y)/step),s0=gx*7919+gz*104729
   const px=park.x+x+hash(s0)*step,pz=park.z+y+hash(s0+1)*step,d=hypot(px-park.x,pz-park.z);if(d>300)continue
   const edgeFade=1-smooth(230,300,d)
   if(hash(s0+2)>edgeFade*dens*1.5)continue
   if(!free(px,pz,1.2,.74))continue
   const soil=world.soil(px,pz),wet=smooth(-.02,.14,fractal(px/31+4,pz/31-2,3))
   const kind=pickKind(soil,wet,hash(s0+3)*1.0);if(!kind)continue
   if(blocked(px,pz,.5))continue
   add(kind,px,pz,s0&0xffffff,{size:sizeOf(kind,s0)})
   // clumps: more of the same around it
   if(kind==='fern'||kind==='grass'||kind==='tuft')for(let k=0;k<2;k++){const a=hash(s0+10+k)*2*PI,r=.5+hash(s0+20+k)*1.4,qx=px+cos(a)*r,qz=pz+sin(a)*r;if(free(qx,qz,1.2,.74)&&!blocked(qx,qz,.4))add(kind,qx,qz,(s0*3+k)&0xffffff)}
  }
  // rocks, logs and stumps: sparse and in groups
  const rstep=15
  for(let y=-300;y<=300;y+=rstep)for(let x=-300;x<=300;x+=rstep){
   const gx=floor((park.x+x)/rstep),gz=floor((park.z+y)/rstep),s0=gx*6007+gz*92821+17
   const px=park.x+x+hash(s0)*rstep,pz=park.z+y+hash(s0+1)*rstep;if(hypot(px-park.x,pz-park.z)>298)continue
   const n=land.normal(px,pz)[1],rockiness=smooth(.97,.82,n)+.14+.35*smooth(.1,.3,fractal(px/90,pz/90+3,3))
   const roll=hash(s0+2)
   if(!free(px,pz,2.6,.6,true))continue
   if(roll<rockiness*.62){
    const kinds=['boulder','mossrock','mossstone','mossstone','boulder'],kk=kinds[floor(hash(s0+3)*kinds.length)]
    if(!blocked(px,pz,1.5)){add(kk,px,pz,s0&0xffffff);const m=floor(hash(s0+4)*3);for(let i=0;i<m;i++){const a=hash(s0+30+i)*2*PI,r=1.5+hash(s0+40+i)*2.6,qx=px+cos(a)*r,qz=pz+sin(a)*r;if(free(qx,qz,2.2,.6,true)&&!blocked(qx,qz,1))add(i%2?'mossstone':'boulder',qx,qz,(s0*5+i)&0xffffff,{size:.55+.4*hash(s0+50+i)})}}
   }else if(roll<rockiness*.62+.2){
    const kk=hash(s0+5)<.55?'log':hash(s0+6)<.5?'stump':'branches'
    if(!blocked(px,pz,1.6))add(kk,px,pz,s0&0xffffff)
   }
  }
 }
 // ---- verges and embankments of the country roads and the motorway
 const verge=/Feldstraße|Waldweg|Paddock road|Landstraße|Interstate|环城|Test gate|^Ring |Service/
 for(const road of net.roads){
  if(road.junction!=='-1'||road.trail)continue
  const town=road.sections[0].left.concat(road.sections[0].right).some(l=>l.type==='sidewalk')
  if(town&&!verge.test(road.name))continue
  if(road.name==='Tanit Ring'||road.name==='Pit lane')continue
  const R0=hashText(road.name+road.id)
  for(const side of [1,-1])for(let s=2;s<road.length-2;s+=3.2){
   const e=edges(road,s,side),k=(R0^floor(s*10)^(side*7919))|0
   const n=1+(hash(k)<.55?1:0)+(hash(k+1)<.3?1:0)
   for(let i=0;i<n;i++){
    const t=e.out+.9+(hash(k+2+i)**1.8)*(road.district==='ring'?16:11)*(1+dens*0)
    const p=net.pose(road,s+hash(k+9+i)*3.2,side*t)
    if(!free(p.x,p.z,.9,.55))continue
    const soil=world.soil(p.x,p.z),wet=smooth(-.02,.14,fractal(p.x/31+4,p.z/31-2,3)),nn=land.normal(p.x,p.z)[1]
    let kind=pickKind(soil,wet*.6,hash(k+20+i)*.62);if(!kind)continue
    if(nn<.74&&!['grass','tuft','lowshrub','weed'].includes(kind))kind=nn<.7?'lowshrub':'grass'
    if(t>5&&hash(k+30+i)<.18&&nn>.7)kind=hash(k+31+i)<.5?'shrub':'lowshrub'
    if(blocked(p.x,p.z,.6))continue
    add(kind,p.x,p.z,(k*3+i)&0xffffff,{size:sizeOf(kind,k+i)})
   }
   if(road.mixed){
    // The mixed course: rock beside the ridge, trunks along the mud, stones at the ford.
    const what=COURSE[partAt(s)][1],rocky=what==='rock'?.5:what==='ford'?.8:what==='strips'?.06:.03
    if(hash(k+50)<rocky){const p=net.pose(road,s,side*(e.out+1.1+hash(k+51)**2*7));if(free(p.x,p.z,.9,.4,true)&&!blocked(p.x,p.z,.7))add(['boulder','mossrock','mossstone','boulder'][floor(hash(k+52)*4)],p.x,p.z,(k*11)&0xffffff,{size:.45+.7*hash(k+53)})}
    if(what==='mud'&&hash(k+54)<.34){const p=net.pose(road,s,side*(e.out+.9));if(free(p.x,p.z,.7,.5,true)&&!blocked(p.x,p.z,1.2))add('log',p.x,p.z,(k*13)&0xffffff,{h:p.h+half+(hash(k+55)-.5)*.25})}
   }
   // riprap and boulders where a cutting falls away
   if(hash(k+40)<.012){const p=net.pose(road,s,side*(e.out+3+hash(k+41)*6));if(free(p.x,p.z,2.4,.5,true)&&!blocked(p.x,p.z,1.2))add(hash(k+42)<.5?'boulder':'mossstone',p.x,p.z,(k*7)&0xffffff)}
  }
 }
 // ---- under the trees near roads and in the park
 for(const t of world.trees??[]){
  if(t.kind!=='fir'&&t.kind!=='leaf')continue
  const c=land.clear(t.x,t.z),inPark=park&&hypot(t.x-park.x,t.z-park.z)<290
  if(c>70&&!inPark)continue
  const k=(floor(t.x*3.1)*31+floor(t.z*2.7)*17)|0
  const n=hash(k)<.45?1:hash(k)<.62?2:0
  for(let i=0;i<n;i++){
   const a=hash(k+1+i)*2*PI,r=1.6+hash(k+4+i)*4.2,px=t.x+cos(a)*r,pz=t.z+sin(a)*r
   if(!free(px,pz,1,.74))continue
   const q=hash(k+8+i),kind=q<.55?'fern':q<.72?'shrub':q<.84?'branches':q<.94?'lowshrub':'mossstone'
   if(blocked(px,pz,.8))continue
   add(kind,px,pz,(k*5+i)&0xffffff,{size:kind==='shrub'?.7+.5*hash(k+12):kind==='mossstone'?.5:1})
  }
 }
 return out
}
// ------------------------------------------------------------- street furniture
// Rules per district: kind, spacing in metres along a sidewalk, phase, needs a walkway of at least this much beside it, probability to keep.
const RULES={
 de:[['bin_de',46,5,2.2,.9],['stadtbank',72,29,2.8,.9],['bikestand',64,14,2.6,.8],['planter',54,40,2.6,.8],['letterbox',150,60,2.0,.8],['litfass',190,100,2.7,.7],['busstop',180,120,2.4,.8],['busshelter',380,210,2.7,.9],['beertable',88,35,2.7,.7]],
 us:[['hydrant',110,25,2.0,.95],['mailbox',210,70,2.0,.8],['newsbox',90,50,2.0,.85],['bin_us',58,12,2.2,.9],['busbench',230,130,2.8,.8],['utilitypole',46,9,1.6,1]],
 cn:[['sharedbikes',50,18,3.5,.85],['ebike',44,30,2.4,.8],['greenbin',42,8,2.0,.9],['lantern',26,3,1.6,.9],['elbox',140,70,2.0,.8],['guardbooth',320,150,3.2,.5],['fruitstall',120,64,3.5,.8]]
}
export function streetPlaces(world){
 const {net,land}=world,out=[],lamps=world.lamps??[],trees=world.trees??[],blds=world.buildings??[],near=solidGrid(world)
 const crosswalks=new Map()
 for(const road of net.roads)crosswalks.set(road.id,(road.objects??[]).filter(o=>o.type==='crosswalk').map(o=>o.s))
 const front=blds.map(b=>({x:b.x+sin(b.h)*b.l/2*.999,z:b.z-cos(b.h)*b.l/2*.999}))
 const clearOf=(x,z,k)=>{
  const S=STREET[k],R=hypot(S.w,S.l)/2
  for(const l of lamps)if(hypot(l.x-x,l.z-z)<R+1.1)return false
  for(const t of trees)if(t.kind==='street'&&hypot(t.x-x,t.z-z)<R+1.6)return false
  for(const f of front)if(hypot(f.x-x,f.z-z)<R+1.6)return false
  for(const s of near(x,z,R+1))if(s.kind!=='furniture'&&s.kind!=='pole'&&s.kind!=='tree'&&inBox(s,x,z,R*.7))return false
  return true
 }
 for(const road of net.roads){
  if(road.junction!=='-1'||road.trail)continue
  const rules=RULES[road.district];if(!rules)continue
  const walk=road.sections[0].left.concat(road.sections[0].right).some(l=>l.type==='sidewalk');if(!walk||road.length<60)continue
  const R0=hashText(road.name+road.id),cw=crosswalks.get(road.id)
  for(const side of [1,-1]){
   const placed=[]
   for(const [kind,spacing,phase,need,keep] of rules){
    const S=STREET[kind],deep=S.r?S.r*2:S.l,wide=S.r?S.r*2:S.w
    for(let s=14+((phase+side*9+(R0&15))%spacing);s<road.length-14;s+=spacing){
     const k=(R0^round(s*4)^hashText(kind)^(side*131))|0
     if(hash(k)>keep)continue
     const ss=s+(hash(k+1)-.5)*spacing*.3,e=edges(road,ss,side),room=e.out-e.kerb
     if(room<need||kind==='busshelter'&&(ss<30||ss>road.length-30))continue
     if(cw.some(c=>abs(c-ss)<5+wide/2))continue
     // the furniture strip is next to the kerb, the walkway keeps its centre line
     const t=e.kerb+.35+deep/2+(kind==='utilitypole'?.35:0),p=net.pose(road,ss,side*t)
     // props that run along the kerb are turned with the road, the rest face it
     const h=p.h+(side>0?half:-half)
     if(!clearOf(p.x,p.z,kind))continue
     if(placed.some(q=>hypot(q.x-p.x,q.z-p.z)<(q.reach+hypot(S.w,S.l)/2)*.9))continue
     const y=p.y+.15,rec={kind,x:+p.x.toFixed(2),z:+p.z.toFixed(2),y:+y.toFixed(2),h:+h.toFixed(3),district:road.district,road:road.id,side,s:+ss.toFixed(1)}
     rec.solid=solidOf(kind,rec.x,rec.z,y,rec.h)
     if(S.r)rec.solid={x:rec.x,z:rec.z,r:S.r,y:+(y-.05).toFixed(2),height:S.h,kind:'furniture',event:'Street furniture contact'}
     placed.push({x:p.x,z:p.z,reach:hypot(S.w,S.l)/2});out.push(rec)
    }
   }
   // parking meters on streets with a parking lane (US), one per two bays
   if(road.district==='us'){
    const e0=edges(road,road.length/2,side)
    if(e0.parkA!=null)for(let s=20;s<road.length-20;s+=12.6){
     const e=edges(road,s,side);if(e.parkA==null||e.out-e.kerb<2.2||cw.some(c=>abs(c-s)<6))continue
     const p=net.pose(road,s,side*(e.kerb+.3));if(!clearOf(p.x,p.z,'meter'))continue
     out.push({kind:'meter',x:+p.x.toFixed(2),z:+p.z.toFixed(2),y:+(p.y+.15).toFixed(2),h:+(p.h+(side>0?half:-half)).toFixed(3),district:'us',road:road.id,side,s:+s.toFixed(1),solid:{x:+p.x.toFixed(2),z:+p.z.toFixed(2),r:.1,y:+p.y.toFixed(2),height:1.3,kind:'furniture',event:'Street furniture contact'}})
    }
   }
  }
 }
 // service area: tables, bins and the tyre-air station around the forecourt and the service road
 for(const road of net.roads)if(road.district==='service'&&road.junction==='-1'){
  for(const side of [1,-1])for(let s=30;s<road.length-120;s+=58){
   const k=(hashText(road.name)^round(s)^side*17)|0,e=edges(road,s,side),p=net.pose(road,s+hash(k)*10,side*(e.out+3.2+hash(k+1)*2.5))
   if(land.clear(p.x,p.z)<1.5||net.locate(p.x,p.z))continue
   const kind=hash(k+2)<.45?'picnic':hash(k+2)<.8?'bin_big':'picnic'
   if(!clearOf(p.x,p.z,kind))continue
   out.push({kind,x:+p.x.toFixed(2),z:+p.z.toFixed(2),y:+land.height(p.x,p.z).toFixed(2),h:+(p.h+hash(k+3)*.4-.2).toFixed(3),district:'service',road:road.id,side,solid:solidOf(kind,p.x,p.z,land.height(p.x,p.z),p.h)})
  }
 }
 for(const p of world.props??[])if(p.kind==='station'){
  const c=cos(p.h),n=sin(p.h);for(const [u,v,kind] of [[-9.5,-18,'airstation'],[11,-17,'bin_big'],[-9,17,'bin_big']]){
   const x=p.x+u*c-v*n,z=p.z+u*n+v*c
   out.push({kind,x:+x.toFixed(2),z:+z.toFixed(2),y:+land.height(x,z).toFixed(2),h:+p.h.toFixed(3),district:'service',road:null,side:0,solid:solidOf(kind,x,z,land.height(x,z),p.h)})
  }
 }
 // race track: tyre stacks outside the corners, marshal posts on the outside of the track
 const track=net.roads.find(r=>r.name==='Tanit Ring')
 if(track)for(let s=60;s<track.length-60;s+=210){
  const p0=net.pose(track,s,0),side=p0.k>0?-1:1,wide=(abs(p0.k)>.008?30:20),p=net.pose(track,s,side*wide),q=net.projectOn(track,p.x,p.z)
  if(abs(q.t)<wide-3||net.locate(p.x,p.z)||land.clear(p.x,p.z)<1)continue
  const kind=floor(s/210)%3===0?'marshalpost':'tyrestack',y=land.height(p.x,p.z)
  out.push({kind,x:+p.x.toFixed(2),z:+p.z.toFixed(2),y:+y.toFixed(2),h:+(p.h+(side>0?half:-half)).toFixed(3),district:'race',road:track.id,side,s,solid:solidOf(kind,p.x,p.z,y,p.h+(side>0?half:-half))})
 }
 return out
}
