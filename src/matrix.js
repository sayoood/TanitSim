// Electronic signs of the motorways on the large map, build 0.120.
// One state for everybody: the controller reads traffic, events and weather and
// sets the signs. Lanes, drivers, picture, recordings and messages read them.
// Plain data only in sim.site.signs, so a recording can carry it. No drawing here.
import {crossSection} from './net.js'
const {min,max,abs,hypot,sin,cos,round,floor,ceil,exp}=Math
const clamp=(v,l,h)=>max(l,min(h,v))
export const GAP=1000,STEPS=[40,60,80,100,120]
// Cause codes of a decentralised environmental notification (ETSI EN 302 637-3).
export const CAUSE={
 jam:{code:1,sub:0,name:'trafficCondition',de:'Stau',en:'Traffic jam',sign:'124'},
 queue:{code:27,sub:0,name:'dangerousEndOfQueue',de:'Stauende',en:'End of a queue',sign:'124'},
 works:{code:3,sub:0,name:'roadworks',de:'Baustelle',en:'Road works',sign:'123'},
 breakdown:{code:94,sub:0,name:'stationaryVehicle',de:'Panne',en:'Broken-down vehicle',sign:'101'},
 grip:{code:6,sub:0,name:'adverseWeatherCondition-Adhesion',de:'Glätte',en:'Slippery road',sign:'114'},
 fog:{code:18,sub:0,name:'adverseWeatherCondition-Visibility',de:'Nebel',en:'Fog',sign:'101'},
 rain:{code:19,sub:0,name:'adverseWeatherCondition-Precipitation',de:'Starkregen',en:'Heavy rain',sign:'114'},
 wind:{code:17,sub:0,name:'adverseWeatherCondition-ExtremeWeatherCondition',de:'Seitenwind',en:'Strong side wind',sign:'117'}
}
// ------------------------------------------------------------------- layout
const chainOf=r=>r.junction!=='-1'?null:r.motorway?.name??(/^Ring (outer|inner) \d+[a-z]?$/.exec(r.name)?'A 88 '+r.name.split(' ')[1]:null)
// Carriageways with their pieces in driving order, and a place for a gantry about every kilometre.
export function layout(w){
 if(w.signs!==undefined)return w.signs
 if(!w.wide)return w.signs=null
 const net=w.net,groups=new Map()
 for(const r of net.roads){const k=chainOf(r);if(k)(groups.get(k)??groups.set(k,[]).get(k)).push(r)}
 const chains=[],displays=[]
 for(const [name,roads] of groups){
  const set=new Set(roads),after=r=>{for(const l of net.lanesOfRoad[r.index])if(l.dir===1&&l.type==='driving')for(const n of l.next)if(n.road!==r&&set.has(n.road))return n.road;return null}
  const later=new Set(roads.map(after).filter(Boolean)),first=roads.find(r=>!later.has(r))??roads[0],order=[],ring=!roads.some(r=>!later.has(r))
  for(let r=first;r&&!order.includes(r);r=after(r))order.push(r)
  const chain={index:chains.length,name,ring,pieces:[],length:0,displays:[]};chains.push(chain)
  for(const road of order){chain.pieces.push({road,from:chain.length});chain.length+=road.length}
  // The fixed boards, bridges and the ends of a piece stay free.
  const taken=chain.pieces.flatMap(({road,from})=>(road.gantries??[]).map(g=>from+g.s))
  const good=S=>{const p=pieceAt(chain,S),s=S-p.from;return s>25&&s<p.road.length-25&&taken.every(t=>abs(t-S)>105)&&!(p.road.bridge&&s>p.road.bridge[0]-45&&s<p.road.bridge[1]+45)}
  const n=max(1,round(chain.length/GAP)),pitch=chain.length/n
  for(let i=0;i<n;i++){
   const goal=(i+.45)*pitch;let S=null
   for(let d=0;d<=pitch*.42&&S==null;d+=10)for(const q of [goal-d,goal+d])if(q>30&&q<chain.length-30&&good(q)){S=q;break}
   if(S==null)continue
   const p=pieceAt(chain,S),s=S-p.from,rows=crossSection(p.road,s).rows.filter(q=>q.lane.id<0&&['driving','entry','exit'].includes(q.lane.type)&&q.w>2.8)
   const main=net.lanesOfRoad[p.road.index].filter(l=>l.type==='driving'&&l.sec.s<=s&&l.sec.end>s&&l.dir===1),through=main.filter(l=>!l.next.some(o=>/^(Exit|Service exit|Entry A 88)/.test(o.road.name))||l.id>=-(p.road.motorway?.n??3))
   const at=net.pose(p.road,s),lanes=through.slice(0,p.road.motorway?.n??3).map(l=>{const q=rows.find(r=>r.lane===l.data);return {id:l.id,t:q?(q.t0+q.t1)/2:-(abs(l.id)-.5)*3.75}})
   const d={i:displays.length,id:name+' km '+(S/1000).toFixed(1),chain:chain.index,S,road:p.road.name,roadIndex:p.road.index,s,x:at.x,y:at.y,z:at.z,h:at.h,lanes}
   displays.push(d);chain.displays.push(d.i)
  }
 }
 // Which sign holds on which part of a lane.
 const zones=new Map()
 for(const chain of chains)for(const {road,from} of chain.pieces)for(const lane of net.lanesOfRoad[road.index]){
  if(lane.dir!==1||!['driving','entry','exit'].includes(lane.type))continue
  const a=from+lane.sec.s,b=from+lane.sec.end,k=lane.length/max(.01,b-a),marks=[],list=chain.displays.map(i=>displays[i])
  let held=null;for(const d of list)if(d.S<=a)held=d
  if(!held&&chain.ring)held=list.at(-1)
  if(held)marks.push([0,held.i]);for(const d of list)if(d.S>a&&d.S<b)marks.push([(d.S-a)*k,d.i])
  zones.set(lane.index,{chain:chain.index,a,b,k,marks,n:abs(lane.id)-1})
 }
 return w.signs={chains,displays,zones}
}
const pieceAt=(chain,S)=>{let p=chain.pieces[0];for(const q of chain.pieces)if(q.from<=S)p=q;return p}
/** Station of a place on a lane along its carriageway, null beside the motorways. */
export function stationOf(w,lane,m){const z=layout(w)?.zones.get(lane);return z?{chain:z.chain,S:z.a+m/z.k}:null}
/** Pose of a station: x, y, z, h at t metres to the left of the road line. */
export function placeOf(w,chain,S,t=0){const c=layout(w).chains[chain],p=pieceAt(c,S);return {...w.net.pose(p.road,clamp(S-p.from,0,p.road.length),t),road:p.road,s:S-p.from}}
// Metres from station a on to station b in driving direction.
const onward=(chain,a,b)=>chain.ring?((b-a)%chain.length+chain.length)%chain.length:b-a
// ------------------------------------------------------------------- events
// What really happens on the road. The signs only report it.
const pick=(seed,a,b)=>{let n=Math.imul(seed|0,374761393)+Math.imul(a|0,668265263)+Math.imul(b|0,1442695041)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
const LONG={jam:900,works:520,breakdown:60}
export function addEvent(sim,kind,chain,from,{length=LONG[kind],lane=-2,start=sim.time,seconds=1200,speed=3.2}={}){
 const L=layout(sim.world),c=L?.chains[chain],site=sim.site
 if(!c||!LONG[kind])return null
 const s=site.signs??=fresh(L)
 const n=c.pieces[0].road.motorway?.n??3,e={id:++s.serial,kind,chain,from:c.ring?(from+c.length)%c.length:clamp(from,40,c.length-40),length,start,end:start+seconds,...(kind==='jam'?{speed}:{lane:clamp(lane,-n,-1)})}
 if(!c.ring)e.length=min(length,c.length-20-e.from)
 s.events.push(e);return e
}
/** Something happens ahead of the own car, at the given distance. */
export function eventAhead(sim,kind,distance=1800,o={}){
 const e=sim.ego.site,at=e?.lane!=null?stationOf(sim.world,e.lane,e.m):null
 return at?addEvent(sim,kind,at.chain,at.S+distance,o):null
}
// The automatic plan: one event for every carriageway and period, by the seed alone.
const PERIOD=420
function plan(sim,L,s){
 const epoch=floor(sim.time/PERIOD);if(s.epoch===epoch)return
 s.epoch=epoch
 for(const c of L.chains){
  const u=pick(sim.cfg.seed??42,c.index+11,epoch),kind=u<.42?'jam':u<.66?'works':u<.86?'breakdown':null;if(!kind)continue
  const p=.12+.76*pick(sim.cfg.seed??42,c.index+31,epoch)
  addEvent(sim,kind,c.index,p*c.length,{seconds:PERIOD*(.8+.6*pick(sim.cfg.seed??42,c.index+53,epoch)),lane:pick(sim.cfg.seed??42,c.index+71,epoch)<.7?-9:-1,start:sim.time,length:kind==='jam'?500+900*pick(sim.cfg.seed??42,c.index+97,epoch):undefined})
 }
}
/** Speed of stop-and-go traffic at a place, Infinity outside of a jam. */
export function jamSpeed(sim,lane,m){
 const s=sim.site.signs;if(!s?.events.length)return Infinity
 const at=stationOf(sim.world,lane,m);if(!at)return Infinity
 const c=layout(sim.world).chains[at.chain];let v=Infinity
 for(const e of s.events){if(e.kind!=='jam'||e.chain!==at.chain)continue
  const d=onward(c,e.from,at.S);if(d<0||d>e.length)continue
  // Waves travel against the driving direction with about 15 km/h.
  v=min(v,max(0,e.speed*(1+1.15*sin((at.S+4.2*sim.time)/62))))
 }
 return v
}
// ------------------------------------------------------------------ control
const fresh=L=>({t:-1,serial:0,epoch:-1,events:[],messages:[],state:L.displays.map(d=>({limit:d.lanes.map(()=>0),lane:d.lanes.map(()=>'open'),icon:'',text:'',cause:'',since:-99}))})
export const visibility=fog=>1.73/(.0024+.0185*max(0,fog)**1.65)
// Limit for the weather alone, 0: none.
export function weatherLimit(w={}){
 const see=visibility(w.fog??0),out=[]
 if(see<100)out.push([60,'fog']);else if(see<160)out.push([80,'fog']);else if(see<260)out.push([100,'fog'])
 const cold=max(w.snow??0,w.ice??0);if(cold>.6)out.push([60,'grip']);else if(cold>.2)out.push([80,'grip'])
 if((w.rain??0)>.7)out.push([80,'rain']);else if((w.rain??0)>.4)out.push([100,'rain'])
 if((w.wind??0)>15)out.push([80,'wind']);else if((w.wind??0)>11)out.push([100,'wind'])
 return out.sort((a,b)=>a[0]-b[0])[0]??[0,'']
}
/** Once per second of the simulation. Everything follows from the state, never from the clock of the computer. */
export function stepSigns(sim){
 const L=layout(sim.world);if(!L||sim.cfg.signs===false)return null
 const s=sim.site.signs??=fresh(L)
 if(sim.time-s.t<.999)return s
 s.t=sim.time
 if((sim.cfg.roadEvents??'auto')==='auto')plan(sim,L,s)
 s.events=s.events.filter(e=>e.end>sim.time)
 const [wet,why]=weatherLimit(sim.site.weather),live=s.events.filter(e=>e.start<=sim.time)
 // Mean speed measured between a sign and the next one.
 const seen=new Map()
 for(const c of sim.cars){if(c.lane==null||c.parked||c.pinned)continue;const z=L.zones.get(c.lane);if(!z)continue;let i=null;for(const [m,d] of z.marks)if(m<=c.m)i=d;if(i==null)continue;const q=seen.get(i)??[0,0];q[0]++;q[1]+=c.v;seen.set(i,q)}
 for(const chain of L.chains){
  const list=chain.displays.map(i=>L.displays[i]),want=list.map(d=>{
   const o={limit:wet,lane:d.lanes.map(()=>'open'),icon:why?CAUSE[why].sign:'',text:why?CAUSE[why].de:'',cause:why}
   const lower=(v,cause,text)=>{if(!o.limit||v<=o.limit){o.limit=v;o.cause=cause;o.icon=CAUSE[cause].sign;o.text=text??CAUSE[cause].de}}
   for(const e of live){
    if(e.chain!==chain.index)continue
    const to=onward(chain,d.S,e.from),past=onward(chain,e.from,d.S),inside=past>=0&&past<e.length,far=!inside&&to>=0?to:Infinity
    const km=far<Infinity?(max(100,round(far/100)*100)/1000).toFixed(1).replace('.',',')+' km':''
    if(e.kind==='jam'){
     if(inside)lower(60,'jam');else if(far<900)lower(60,'queue','Stau '+km);else if(far<1900)lower(80,'queue','Stau '+km);else if(far<2900)lower(100,'queue','Stau '+km)
    }else{
     const k=d.lanes.findIndex(l=>l.id===e.lane),name=e.kind
     if(inside||far<650){lower(e.kind==='works'?60:80,name,inside?undefined:CAUSE[name].de+' '+km);if(k>=0)o.lane[k]='closed'}
     else if(far<1750){lower(80,name,CAUSE[name].de+' '+km);if(k>=0)o.lane[k]=k>0?'left':'right'}
     else if(far<2750)lower(100,name,CAUSE[name].de+' '+km)
    }
   }
   const q=seen.get(d.i);if(q&&q[0]>=5&&q[1]/q[0]<9)lower(60,'jam')
   return o
  })
  // Against the driving direction: a limit falls by 20 from sign to sign, at most by 40.
  for(let pass=0;pass<(chain.ring?2:1);pass++)for(let i=list.length-1;i>=0;i--){const n=want[i+1]??(chain.ring?want[0]:null);if(!n?.limit||n.limit>=100)continue;const v=n.limit+(n.limit<=60?20:40);if(v<=120&&(!want[i].limit||want[i].limit>v)){want[i].limit=v;if(!want[i].cause){want[i].cause=n.cause;want[i].icon=n.icon;want[i].text=n.text}}}
  list.forEach((d,i)=>{
   const now=s.state[d.i],o=want[i],was=now.limit[0],lanes=o.lane.join()
   // Danger shows at once. Release waits half a minute and goes up in steps.
   const tighter=o.limit&&(!was||o.limit<was)||o.lane.some((q,k)=>q!=='open'&&now.lane[k]==='open')
   if(!tighter&&(o.limit===was&&lanes===now.lane.join()&&o.text===now.text))return
   if(!tighter&&o.limit!==was&&sim.time-now.since<30)return
   let v=o.limit;if(!tighter&&was&&(!v||v>was+20))v=was+20<=120?was+20:v
   if(v===was&&lanes===now.lane.join()&&o.text===now.text&&o.icon===now.icon)return
   if(v!==was||lanes!==now.lane.join())now.since=sim.time
   now.limit=d.lanes.map(()=>v);now.lane=o.lane;now.icon=v?o.icon||now.icon:'';now.text=v?o.text||now.text:'';now.cause=v?o.cause||now.cause:''
  })
 }
 s.messages=messages(sim,L,s,live)
 return s
}
// ------------------------------------------------------------------ drivers
/** Limit that holds at a place of a lane, in m/s. */
export function legal(sim,lane,m){
 const s=sim.site?.signs,z=s&&sim.world.signs?.zones.get(lane.index);if(!z)return lane.speed
 let i=null;for(const [a,d] of z.marks)if(a<=m)i=d
 const v=i==null?0:s.state[i].limit[min(z.n,s.state[i].limit.length-1)]
 return v?min(lane.speed,v/3.6):lane.speed
}
/** The next sign on the same lane within reach: distance and limit, or null. */
export function legalAhead(sim,lane,m,reach){
 const s=sim.site?.signs,z=s&&sim.world.signs?.zones.get(lane.index);if(!z)return null
 for(const [a,d] of z.marks)if(a>m){if(a-m>reach)return null;const v=s.state[d].limit[min(z.n,s.state[d].limit.length-1)];return {d:a-m,v:v?min(lane.speed,v/3.6):lane.speed}}
 return null
}
/** Metres until a lane is closed for traffic, as the signs say. 0: closed here. Infinity: open. */
function closure(sim,lane,m){
 const s=sim.site?.signs,w=sim.world,z=s?.events.length&&w.signs?.zones.get(lane.index);if(!z||lane.type!=='driving')return Infinity
 const L=w.signs,c=L.chains[z.chain],S=z.a+m/z.k;let i=null,near=Infinity
 for(const [a,d] of z.marks){if(a<=m)i=d}
 // A driver also reads the sign ahead.
 for(const j of c.displays){const d=onward(c,S,L.displays[j].S);if(d>=0&&d<220&&d<near){near=d;if(s.state[j].lane[z.n]!=='open')i=j}}
 if(i==null||s.state[i].lane[z.n]==='open')return Infinity
 for(const e of s.events)if(e.kind!=='jam'&&e.chain===z.chain&&e.lane===-(z.n+1)&&e.start<=sim.time){const to=onward(c,S,e.from),past=onward(c,e.from,S);if(past>=0&&past<e.length)return 0;if(to>=0&&to<2400)return to}
 return Infinity
}
/** Room left on a lane that closes ahead. Who is already beside the closed part drives on and looks out. */
export const openFor=(sim,lane,m)=>{const d=closure(sim,lane,m);return d>0?d:Infinity}
/** Nobody changes into a lane that is closed or closes soon. */
export const shut=(sim,lane,m)=>closure(sim,lane,m)<900
// Broken-down car, warning triangle and the beacons of road works. They exist while the own car is near.
const PROPS=47000
export function dress(sim){
 const s=sim.site.signs;if(!s||sim.tick%30)return
 const w=sim.world,L=w.signs,e=sim.ego,wanted=new Set()
 for(const v of s.events){
  if(v.kind==='jam'||v.start>sim.time)continue
  const at=placeOf(w,v.chain,v.from,(v.lane+.5)*3.75);if(hypot(at.x-e.x,at.z-e.z)>900)continue
  const base=PROPS+(v.id%100)*60,put=(k,o)=>{wanted.add(base+k);const list=o.object?sim.objects:sim.cars;if(!list.some(a=>a.id===base+k))list.push({id:base+k,x:o.at.x,z:o.at.z,h:o.at.h+(o.turn??0),ground:o.at.y+(o.object?0:.018),v:0,s:0,d:0,event:v.id,...o.more})}
  const spot=(d,t)=>placeOf(w,v.chain,L.chains[v.chain].ring?(v.from+d+L.chains[v.chain].length)%L.chains[v.chain].length:v.from+d,t),mid=(v.lane+.5)*3.75,n=L.chains[v.chain].pieces[0].road.motorway?.n??3,out=v.lane===-n
  if(v.kind==='breakdown'){
   put(0,{at:spot(24,out?mid-1.1:mid),more:{kind:'car',dir:1,track:0,still:true,pinned:true,brake:false,hazard:true,w:1.86,l:4.6,height:1.5,roll:[0,0,0,0,0]}})
   put(1,{object:true,at:spot(-90,out?-n*3.75-.7:-.5),turn:0,more:{kind:'triangle',object:true,role:'warning',w:.5,l:.3,height:.45,r:.3,mass:2}})
  }else{
   // Beacons slant across the lane and then follow its line.
   const line=out?v.lane*3.75+3.75-.35:v.lane*3.75+.35,edge=out?v.lane*3.75-.3:v.lane*3.75+3.75+.3
   for(let k=0;k<44;k++){const d=k<9?k*6:54+(k-9)*13;if(d>v.length)break;const t=k<9?edge+(line-edge)*k/8:line;put(k,{object:true,at:spot(d,t),more:{kind:'beacon',object:true,role:'works',side:out?1:-1,flash:k<9,w:.25,l:.12,height:1.25,r:.16,mass:12}})}
  }
 }
 for(const list of [sim.cars,sim.objects])for(let i=list.length-1;i>=0;i--){const a=list[i];if(a.event!=null&&a.id>=PROPS&&!wanted.has(a.id)&&!a.loose)list.splice(i,1)}
}
/** Free places of a queue around the own car, [lane, m], filled by the traffic. Out of sight or at least far away. */
export function queuePlaces(sim,near=230,far=395){
 const s=sim.site.signs,L=sim.world.signs,e=sim.ego.site;if(!s||e?.lane==null)return []
 const net=sim.world.net,at=stationOf(sim.world,e.lane,e.m),out=[]
 for(const v of s.events){
  if(v.kind!=='jam'||v.start>sim.time)continue
  const c=L.chains[v.chain],mine=at&&at.chain===v.chain
  if(!mine)continue
  const to=onward(c,at.S,v.from),past=onward(c,v.from,at.S),a=past>=0&&past<v.length?near:max(near,to),b=min(far,(past>=0&&past<v.length?v.length-past:to+v.length))
  for(let d=ceil(a/12)*12;d<b;d+=12){
   const S=c.ring?(at.S+d)%c.length:at.S+d,p=pieceAt(c,S),u=S-p.from
   for(const l of net.lanesOfRoad[p.road.index]){
    if(l.dir!==1||l.type!=='driving'||l.sec.s>u||l.sec.end<=u||abs(l.id)>(p.road.motorway?.n??3))continue
    const m=(u-l.sec.s)*L.zones.get(l.index).k+(l.id%2?0:5);if(m<l.length-6)out.push([l,m])
   }
  }
 }
 return out
}
// ----------------------------------------------------------------- messages
// What a sign means, for a vehicle. Fields after the usual message sets for
// signs (IVI) and hazards (DENM), written as plain data, not in their coding.
const LANE={closed:'closed',left:'change to the left',right:'change to the right',open:'open'}
function messages(sim,L,s,live){
 const e=sim.ego,at=e.site?.lane!=null?stationOf(sim.world,e.site.lane,e.site.m):null;if(!at)return []
 const chain=L.chains[at.chain],out=[],who=x=>'TaniWorld '+x
 // Signs: the one that holds here and those ahead.
 let held=null;for(const i of chain.displays){const past=onward(chain,L.displays[i].S,at.S);if(past>=0&&(held==null||past<onward(chain,L.displays[held].S,at.S)))held=i}
 for(const i of chain.displays){
  const d=L.displays[i],q=s.state[i],to=onward(chain,at.S,d.S),here=i===held
  if(!here&&(to<0||to>2000)||!q.limit[0]&&q.lane.every(l=>l==='open'))continue
  out.push({id:'IVI-'+i+'-'+round(q.since*10),type:'IVI',source:who(d.id),road:chain.name,received:to<=1500||here,readable:here||to<=180,holds:here,distance_m:here?0:round(to),position:{x:+d.x.toFixed(1),z:+d.z.toFixed(1),heading_deg:round(((d.h*180/Math.PI)%360+360)%360)},
   lanes:d.lanes.map((l,k)=>({lane:k+1,limit_kmh:q.limit[k]||null,state:LANE[q.lane[k]]})),reason:q.cause?{cause:CAUSE[q.cause].name,code:CAUSE[q.cause].code}:null,sign:q.limit[0]?'DE 274-'+q.limit[0]:null,text:{de:q.text,en:q.cause?CAUSE[q.cause].en:''},since_s:+q.since.toFixed(1)})
 }
 // Hazards themselves, sent by the road operator along the way there.
 for(const v of live){
  if(v.chain!==at.chain)continue
  const to=onward(chain,at.S,v.from),past=onward(chain,v.from,at.S),inside=past>=0&&past<v.length;if(!inside&&(to<0||to>3000))continue
  const c=CAUSE[v.kind==='jam'?inside?'jam':'queue':v.kind],p=placeOf(sim.world,v.chain,v.from,-4)
  out.push({id:'DENM-'+v.id,type:'DENM',source:who('road operator'),road:chain.name,received:inside||to<=2500,readable:false,holds:inside,distance_m:inside?0:round(to),position:{x:+p.x.toFixed(1),z:+p.z.toFixed(1),heading_deg:round(((p.h*180/Math.PI)%360+360)%360)},
   length_m:round(v.length),lanes:v.lane?[{lane:-v.lane,limit_kmh:null,state:'closed'}]:[],reason:{cause:c.name,code:c.code},speed_kmh:v.kind==='jam'?round(v.speed*3.6):null,text:{de:c.de,en:c.en},since_s:+v.start.toFixed(1),until_s:+v.end.toFixed(1)})
 }
 const w=weatherLimit(sim.site.weather);if(w[1])out.push({id:'DENM-W-'+w[1],type:'DENM',source:who('road operator'),road:chain.name,received:true,readable:false,holds:true,distance_m:0,position:null,length_m:null,lanes:[],reason:{cause:CAUSE[w[1]].name,code:CAUSE[w[1]].code},speed_kmh:null,text:{de:CAUSE[w[1]].de,en:CAUSE[w[1]].en},since_s:0,until_s:null})
 return out.sort((a,b)=>a.distance_m-b.distance_m)
}
/** Speed a car with radio messages keeps on its way to a hazard it cannot see yet, m/s. */
export function advised(sim){
 if(sim.cfg.messages===false)return Infinity
 let v=Infinity
 for(const q of sim.site.signs?.messages??[]){if(q.type!=='DENM'||!q.received||q.position==null)continue
  const slow=q.reason.code===27||q.reason.code===1?22:q.lanes.length?24:Infinity
  if(slow<Infinity)v=min(v,q.holds?slow:Math.sqrt(slow*slow+2*.7*max(0,q.distance_m-180)))}
 return v
}
/** The message a driver should read now, or null: what holds here first, then the nearest one ahead. */
export function news(sim){
 const list=(sim.site?.signs?.messages??sim.messages??[]).filter(q=>q.received||q.readable);if(!list.length)return null
 const q=list.find(q=>q.type==='DENM'&&q.position&&q.distance_m<2500)??list.find(q=>q.type==='IVI'&&q.reason)??list[0],lane=list.find(q=>q.type==='IVI'&&q.lanes.some(l=>l.state!=='open')&&q.distance_m<700)?.lanes.find(l=>l.state!=='open')
 const far=q.distance_m>0?' in '+(q.distance_m<950?Math.round(q.distance_m/50)*50+' m':(q.distance_m/1000).toFixed(1)+' km'):''
 return {title:q.text.en+far,lane:lane?'Lane '+lane.lane+(lane.state==='closed'?' closed':' closes, '+lane.state):'',sign:Object.values(CAUSE).find(c=>c.name===q.reason?.cause)?.sign??'101',cause:q.reason?.cause??'',radio:q.type==='DENM'}
}
/** What a recording keeps: the messages received and the state of the signs within 1.5 km. */
export function signRow(sim){
 const s=sim.site?.signs,L=sim.world?.signs;if(!s||!L)return null
 const near={};for(const d of L.displays)if(hypot(d.x-sim.ego.x,d.z-sim.ego.z)<1500){const q=s.state[d.i];near[d.i]={limit:q.limit.slice(),lane:q.lane.slice(),icon:q.icon,text:q.text,cause:q.cause,at:[+d.x.toFixed(2),+d.y.toFixed(2),+d.z.toFixed(2),+d.h.toFixed(4)],lanes:d.lanes.map(l=>+(-l.t).toFixed(2))}}
 return {near,messages:structuredClone(s.messages.filter(q=>q.received||q.readable)),events:s.events.map(e=>({...e}))}
}
