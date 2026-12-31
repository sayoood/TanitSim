// The critical scenarios of the fleet. Logical scenario = a list of parameters with ranges, concrete scenario = one number for each (UN R185, 2.34).
// Nothing here has a fixed result: build() gives start positions and speeds, ops-physics.js decides.
//   rules  the software of a system: speeds, distances, waiting times. A release changes only these numbers.
//   causes what each side did wrong, with a repair. The incident room repairs them alone and together to see what caused the damage.
import {run,harm,taxiBody,botBody,humanoidBody,driver,G} from './ops-physics.js'
const {max,min,abs,sqrt}=Math
const K=3.6
// key: start value, the lowest and highest value a release may choose, step, unit, meaning, price (seconds lost for one km at the careful end)
export const ruleTable={
 hidden:{v:42,min:12,max:50,step:3,unit:'km/h',who:'taxi',text:'Highest speed beside parked cars that hide people',price:9},
 side:{v:.8,min:.6,max:1.5,step:.1,unit:'m',who:'taxi',text:'Side distance to parked cars',price:3},
 turn:{v:19,min:7,max:22,step:1.5,unit:'km/h',who:'taxi',text:'Speed in a turn when the cycle path is hidden',price:4},
 door:{v:1.6,min:1,max:6,step:.4,unit:'s',who:'taxi',text:'Free time behind the car before the door opens',price:1},
 gap:{v:1.2,min:.9,max:2.4,step:.15,unit:'s',who:'taxi',text:'Time gap to the car in front',price:4},
 wet:{v:.97,min:.6,max:1,step:.04,unit:'×',who:'taxi',text:'Speed on wet roads, compared with dry',price:6},
 sight:{v:1.55,min:.7,max:1.8,step:.1,unit:'×',who:'taxi',text:'Stopping distance, compared with the view',price:5},
 back:{v:8,min:2.5,max:9,step:.5,unit:'km/h',who:'taxi',text:'Speed while reversing',price:1},
 cross:{v:48,min:20,max:50,step:3,unit:'km/h',who:'taxi',text:'Speed at green lights with hidden side streets',price:4},
 yard:{v:6,min:1.8,max:6,step:.6,unit:'km/h',who:'bot',text:'Speed at driveways',price:14},
 zebra:{v:2.6,min:2,max:7,step:.5,unit:'s',who:'bot',text:'Time gap before crossing a street',price:9},
 near:{v:5.4,min:1.8,max:6,step:.6,unit:'km/h',who:'bot',text:'Speed close to people',price:12},
 room:{v:.35,min:.3,max:1,step:.1,unit:'m',who:'bot',text:'Side distance to people',price:4},
 stride:{v:4.4,min:1.6,max:5,step:.4,unit:'km/h',who:'humanoid',text:'Walking speed close to people',price:12},
 grip:{v:4.2,min:1.4,max:4.6,step:.4,unit:'km/h',who:'humanoid',text:'Walking speed on wet or icy ground',price:10}
}
export const firstRules=Object.fromEntries(Object.entries(ruleTable).map(([k,q])=>[k,q.v]))
const g=(range,unit,label)=>({range,unit,label})
const cause=(id,side,text,law,present,fix)=>({id,side,text,law,present,fix})
// speed of a careful person in the same place, used for "what if the system had driven carefully"
const stopV=(dist,dec,delay)=>dec*(-delay+sqrt(delay*delay+2*dist/dec))*K
const taxi=(p,o)=>({body:taxiBody,margin:.35,...o})
export const cases={
 child:{name:'Child runs out between parked cars',who:'taxi',victim:'child',weight:c=>(c.day?1.3:.2)*(c.rain?.6:1),
  p:{v:g([22,48],'km/h','Speed of the street'),d:g([7,30],'m','Distance when the child starts'),run:g([1.4,3.6],'m/s','Speed of the child'),deep:g([.3,1.6],'m','Start behind the edge of the parked car'),grip:g([.45,1],'','Grip of the road')},
  build(p,r,who){const v=min(p.v,who?p.v:r.hidden)*(p.grip<.8&&!who?r.wet:1),half=taxiBody.w/2,edge=half+r.side
   return taxi(p,{v:v/K,grip:p.grip,actors:[{name:'child',s:p.d,y:-(edge+p.deep),vy:p.run*(p.stops?1:1),stopY:p.stops?-(edge+.1):null,r:.2,visible:(t,e,q)=>q.y>-(edge+.25)}]})},
  causes:[
   cause('hidden','system','Too fast beside parked cars that hide people','§ 3 (2a) StVO; UN R185 5.2',(p,r)=>min(p.v,r.hidden)>19,(p,r)=>[p,{...r,hidden:18}]),
   cause('side','system','Too little side distance to the parked cars','§ 1 (2) StVO',(p,r)=>r.side<1.1,(p,r)=>[p,{...r,side:1.2}]),
   cause('wet','system','Speed not adapted to the wet road','§ 3 (1) StVO',(p,r)=>p.grip<.8&&r.wet>.85,(p,r)=>[p,{...r,wet:.75}]),
   cause('look','other','Child runs onto the road without looking','§ 25 (3) StVO; under ten not responsible, § 828 (2) BGB',()=>true,(p,r)=>[{...p,stops:true},r])]},
 turn:{name:'Cyclist beside the taxi in a right turn',who:'taxi',victim:'cyclist',weight:c=>c.day?1.2:.5,
  p:{v:g([10,24],'km/h','Wanted speed in the turn'),d:g([4,13],'m','Distance to the cycle path'),bike:g([11,30],'km/h','Speed of the cyclist'),shift:g([-1.1,1.3],'s','Cyclist arrives later (+) or earlier'),view:g([6,34],'m','Cyclist is visible from'),grip:g([.45,1],'','Grip of the road')},
  build(p,r,who){const hidden=p.view<22,v=max(1,min(p.v,who?p.v:hidden?r.turn:p.v))/K,b=p.bike/K,arrive=p.d/(p.v/K)+p.shift
   return taxi(p,{v,grip:p.grip,actors:[{name:'cyclist',s:p.d,y:-b*arrive,vy:b,r:.45,visible:(t,e,q)=>-q.y<p.view}]})},
  causes:[
   cause('turn','system','Turned faster than the hidden cycle path allows','§ 9 (3) StVO; AFGBV Annex 1 no. 1',(p,r)=>min(p.v,r.turn)>9,(p,r)=>[p,{...r,turn:7}]),
   cause('fast','other','Cyclist rides faster than 25 km/h','§ 3 (1) StVO',p=>p.bike>25,(p,r)=>[{...p,bike:20,shift:p.shift+.4},r]),
   cause('hide','third','A parked van hides the cycle path','§ 12 StVO',p=>p.view<14,(p,r)=>[{...p,view:34},r])]},
 door:{name:'Guest opens the door in front of a cyclist',who:'taxi',victim:'cyclist',weight:c=>c.day?1:.7,still:true,
  p:{bike:g([12,30],'km/h','Speed of the cyclist'),d:g([4,40],'m','Distance when the guest pulls the handle'),view:g([7,45],'m','Rear sensors see up to'),y:g([-.2,1],'m','Side position of the cyclist'),grip:g([.45,1],'','Grip of the road')},
  build(p,r,who){const v=p.bike/K,seen=p.d<=p.view,arrive=p.d/v,locked=!who&&seen&&arrive<r.door
   return {body:{w:.6,l:1.8,see:.45,delay:.35,dec:4.2,ramp:.35,mass:90},v,grip:p.grip,margin:.1,after:1,T:6,rider:true,locked,
    actors:[{name:'door',s:p.d,y:locked?-3:-.55,vy:0,r:.05+(p.y<.45?.45:0),start:.35,l:.1,visible:t=>t>.35}]}},
  causes:[
   cause('door','system','Door unlocked although a cyclist was close','§ 14 (1) StVO; § 1e (2) no. 2 StVG',(p,r)=>r.door<4,(p,r)=>[{...p,view:max(p.view,p.d+1)},{...r,door:5}]),
   cause('view','holder','Rear sensor dirty: short view','AFGBV § 13 (1)',p=>p.view<16,(p,r)=>[{...p,view:45},r]),
   cause('close','other','Cyclist rides close to the standing cars','§ 1 (2) StVO; courts ask for a distance to parked cars',p=>p.y<.3,(p,r)=>[{...p,y:1},r])]},
 brake:{name:'Car in front brakes hard',who:'taxi',victim:'car',weight:c=>c.rain?1.5:1,
  p:{v:g([25,62],'km/h','Speed'),gap:g([.7,2.4],'s','Time gap after a car moved in'),dec:g([4,9],'m/s²','Braking of the car in front'),grip:g([.4,1],'','Grip of the road')},
  build(p,r,who){const v=p.v/K*(p.grip<.8&&!who?r.wet:1),t=who?max(1.4,p.gap):max(p.gap,min(r.gap,p.gap+.7)),d=min(p.dec,G*p.grip*.95)
   return taxi(p,{v,grip:p.grip,T:10,soft:3.4,actors:[{name:'car',s:t*v+2.3,l:4.6,y:0,r:.9,vs:p.v/K,as:-d,asMin:0}]})},
  causes:[
   cause('gap','system','Distance to the car in front too short','§ 4 (1) StVO',(p,r)=>max(p.gap,min(r.gap,p.gap+.7))<1.9,(p,r)=>[{...p,gap:2.3},{...r,gap:2.3}]),
   cause('wet','system','Speed not adapted to the wet road','§ 3 (1) StVO',(p,r)=>p.grip<.8&&r.wet>.85,(p,r)=>[p,{...r,wet:.72}]),
   cause('hard','other','The car in front brakes hard without need','§ 4 (1) StVO',p=>p.dec>7,(p,r)=>[{...p,dec:4},r])]},
 cutin:{name:'Car leaves a parking space in front of the taxi',who:'taxi',victim:'car',weight:()=>1,
  p:{v:g([22,52],'km/h','Speed'),d:g([7,28],'m','Distance when it starts'),out:g([.7,2],'m/s','Side speed of the car'),vs:g([4,18],'km/h','Speed of the car'),blink:g([0,1.6],'s','Indicator before the start'),grip:g([.45,1],'','Grip of the road')},
  build(p,r,who){const v=min(p.v,who?p.v:r.hidden+8)/K
   return taxi(p,{v,grip:p.grip,actors:[{name:'car',s:p.d+2.3+(v-p.vs/K)*0,l:4.6,y:-(taxiBody.w/2+r.side+.9),vy:p.stops?0:p.out,stopY:-.3,r:.9,vs:p.stops?0:p.vs/K,visible:t=>t>=max(0,.25-p.blink)}]})},
  causes:[
   cause('hidden','system','Too fast beside parked cars','§ 3 (1) StVO',(p,r)=>min(p.v,r.hidden+8)>28,(p,r)=>[p,{...r,hidden:18}]),
   cause('out','other','Car pulls out without looking','§ 10 StVO',()=>true,(p,r)=>[{...p,stops:true},r])]},
 dark:{name:'Person crosses a dark or foggy road',who:'taxi',victim:'adult',weight:c=>(c.day?.15:1.4)*(c.fog?5:1),
  p:{v:g([28,60],'km/h','Speed of the street'),d:g([12,55],'m','Distance when the person starts'),walk:g([.9,2.2],'m/s','Speed of the person'),view:g([11,60],'m','Sensors see up to'),grip:g([.4,1],'','Grip of the road')},
  build(p,r,who){const dec=min(taxiBody.dec,G*p.grip*.9),safe=stopV(p.view*r.sight,dec,.5),v=min(p.v,who?p.v:safe)/K
   return taxi(p,{v,grip:p.grip,T:9,actors:[{name:'person',s:p.d,y:3.4,vy:p.stops?0:-p.walk,r:.25,visible:(t,e,q)=>q.s-e.s<p.view}]})},
  causes:[
   cause('sight','system','Faster than the view allows','§ 3 (1) StVO, driving at sight',(p,r)=>r.sight>1&&stopV(p.view*r.sight,min(taxiBody.dec,G*p.grip*.9),.5)<p.v+15,(p,r)=>[p,{...r,sight:.85}]),
   cause('walk','other','Person crosses without watching the traffic','§ 25 (3) StVO',()=>true,(p,r)=>[{...p,stops:true},r])]},
 reverse:{name:'Child behind the reversing taxi',who:'taxi',victim:'child',weight:c=>c.day?1:.3,back:true,
  p:{v:g([3,10],'km/h','Wanted speed backwards'),d:g([.6,5],'m','Distance of the child'),run:g([0,1.8],'m/s','Speed of the child across'),y:g([.2,2.2],'m','Side position at the start'),view:g([.5,5],'m','Rear detection works up to'),grip:g([.5,1],'','Grip of the road')},
  build(p,r,who){const v=min(p.v,who?p.v:r.back)/K
   return taxi(p,{v,grip:p.grip,T:5,keep:.3,actors:[{name:'child',s:p.d,y:p.y,vy:-p.run,r:.2,visible:(t,e,q)=>q.s-e.s<(who?1.2:p.view)}]})},
  causes:[
   cause('back','system','Reversing too fast','§ 9 (5) StVO; UN R158',(p,r)=>min(p.v,r.back)>4,(p,r)=>[p,{...r,back:3}]),
   cause('view','holder','Rear detection does not reach the area that UN R158 asks for','UN R158 15.3; AFGBV § 13 (1)',p=>p.view<1.2,(p,r)=>[{...p,view:4},r])]},
 red:{name:'Another car drives through a red light',who:'taxi',victim:'car',weight:()=>.7,
  p:{v:g([25,52],'km/h','Speed'),d:g([9,32],'m','Distance to the crossing point'),other:g([30,72],'km/h','Speed of the other car'),shift:g([-1,1],'s','Other car arrives later (+) or earlier'),view:g([9,42],'m','Other car is visible from'),grip:g([.45,1],'','Grip of the road')},
  build(p,r,who){const v=min(p.v,who?p.v:p.view<28?r.cross:p.v)/K,o=p.other/K,arrive=p.d/(p.v/K)+p.shift
   return taxi(p,{v,grip:p.grip,actors:[{name:'car',s:p.d+1,y:p.stops?6:o*arrive,vy:p.stops?0:-o,r:2.2,l:1.8,visible:(t,e,q)=>q.y<p.view}]})},
  causes:[
   cause('cross','system','Fast into a crossing with hidden side streets','§ 1 (2), § 11 (3) StVO',(p,r)=>p.view<28&&min(p.v,r.cross)>32,(p,r)=>[p,{...r,cross:26}]),
   cause('red','other','Other driver ignores the red light','§ 37 (2) StVO',()=>true,(p,r)=>[{...p,stops:true},r])]},
 yard:{name:'Car leaves a driveway across the pavement',who:'bot',victim:'thing',weight:()=>1.2,
  p:{v:g([3,6],'km/h','Wanted speed of the bot'),d:g([.8,5],'m','Distance to the driveway'),car:g([4,20],'km/h','Speed of the car'),view:g([.8,6],'m','Car is visible from'),late:g([.7,2.2],'s','Reaction of the driver'),shift:g([-.8,.8],'s','Car arrives later (+) or earlier')},
  build(p,r,who){const v=min(p.v,who?p.v:r.yard)/K,c=p.car/K,arrive=p.d/(p.v/K)+p.shift
   return {body:botBody,margin:.25,keep:.35,v,grip:1,actors:[{name:'car',s:p.d+.9,y:p.stops?5:c*arrive+.3,vy:p.stops?0:-c,r:.3,l:1.8,visible:(t,e,q)=>q.y<p.view}]}},
  causes:[
   cause('yard','system','Bot too fast at a hidden driveway','duty of care; § 1e (2) no. 2 StVG by analogy',(p,r)=>min(p.v,r.yard)>2.6,(p,r)=>[p,{...r,yard:1.8}]),
   cause('out','other','Driver crosses the pavement without looking','§ 10 StVO',()=>true,(p,r)=>[{...p,stops:true},r])]},
 zebra:{name:'Turning car does not wait for the bot on the crossing',who:'bot',victim:'thing',weight:c=>c.rain?1.3:1,
  p:{v:g([4,6],'km/h','Speed of the bot'),far:g([14,75],'m','Distance of the car at the start'),car:g([18,52],'km/h','Speed of the car'),slow:g([0,3],'m/s²','Braking of the driver'),lane:g([1.4,5],'m','Way to the lane of the car')},
  build(p,r,who){const v=p.v/K,c=p.car/K,time=p.far/c,waits=!who&&time<p.lane/v+r.zebra
   return {body:botBody,margin:.3,keep:.5,v:waits?0:v,grip:1,T:9,waits,actors:[{name:'car',s:p.lane+.9,y:p.far,vy:-c,ay:p.stops?c*c/(2*max(1,p.far-3)):p.slow,stopY:p.slow>0||p.stops?.9:null,r:2.3,l:1.8}]}},
  causes:[
   cause('zebra','system','Bot starts with a short time gap','AFGBV Annex 1 no. 1: more than 3 s',(p,r)=>r.zebra<5,(p,r)=>[p,{...r,zebra:6.5}]),
   cause('wait','other','Driver does not wait at the crossing','§ 9 (3), § 26 (1) StVO',p=>p.slow<2,(p,r)=>[{...p,stops:true},r])]},
 phone:{name:'Person with a phone walks into the bot',who:'bot',victim:'adult',weight:c=>c.day?1.4:.6,
  p:{v:g([3,6],'km/h','Wanted speed of the bot'),d:g([1.5,7],'m','Distance when the person turns'),walk:g([.9,1.9],'m/s','Speed of the person'),side:g([.35,1.3],'m','Free side distance'),turn:g([.25,1.1],'m/s','Side speed after the turn'),note:g([.3,2.6],'s','Person notices the bot after')},
  build(p,r,who){const v=min(p.v,who?p.v:r.near)/K
   return {body:botBody,margin:.2,keep:.45,v,grip:1,T:6,actors:[{name:'person',s:p.d,y:botBody.w/2+.25+max(p.side,r.room),vy:p.stops?0:-p.turn,vs:-p.walk,stopY:0,halt:p.note,r:.25}]}},
  causes:[
   cause('near','system','Bot too fast close to people','duty of care',(p,r)=>min(p.v,r.near)>2.6,(p,r)=>[p,{...r,near:1.8}]),
   cause('room','system','Side distance too small','duty of care',(p,r)=>max(p.side,r.room)<.8,(p,r)=>[p,{...r,room:1}]),
   cause('look','other','Person looks at the phone','§ 1 (1) StVO',()=>true,(p,r)=>[{...p,stops:true},r])]},
 scoot:{name:'Child on a kick scooter comes round the corner',who:'bot',victim:'child',weight:c=>c.day?1.1:.2,
  p:{v:g([3,6],'km/h','Wanted speed of the bot'),ride:g([5,15],'km/h','Speed of the child'),view:g([1.5,9],'m','Child is visible from'),y:g([-.9,.9],'m','Side position'),note:g([.1,.8],'s','Child brakes after')},
  build(p,r,who){const v=min(p.v,who?p.v:p.view<5?r.near:p.v)/K
   return {body:botBody,margin:.2,keep:.4,v,grip:1,T:6,actors:[{name:'child',s:p.view+.2,y:p.y,vs:-p.ride/K,vy:(p.y<0?-1:1)*.45,halt:p.note+p.ride/K/3.5,r:.28}]}},
  causes:[
   cause('near','system','Bot too fast at a hidden corner','duty of care',(p,r)=>p.view<5&&min(p.v,r.near)>2.6,(p,r)=>[p,{...r,near:1.8}]),
   cause('ride','other','Child rides fast round the corner','under ten not responsible, § 828 BGB',p=>p.ride>8,(p,r)=>[{...p,ride:6},r])]},
 step:{name:'Person steps back into the way of the humanoid',who:'humanoid',victim:'adult',weight:()=>1.2,
  p:{v:g([2.5,5],'km/h','Wanted walking speed'),d:g([.9,3.6],'m','Distance when the person steps back'),back:g([.4,1.3],'m/s','Speed of the step'),side:g([.4,1.2],'m','Free side distance'),reach:g([.2,1.2],'m','Length of the step')},
  build(p,r,who){const v=min(p.v,who?p.v:r.stride)/K
   return {body:humanoidBody,margin:.2,keep:.4,v,grip:1,T:5,actors:[{name:'person',s:p.d,y:.5+p.side,vy:p.stops?0:-p.back,stopY:max(.05,.5+p.side-p.reach),r:.25}]}},
  causes:[
   cause('stride','system','Robot walks too fast close to people','duty of care; ISO 13482 as a guide',(p,r)=>min(p.v,r.stride)>2.4,(p,r)=>[p,{...r,stride:1.6}]),
   cause('back','other','Person steps back without looking','§ 1 (2) StVO',()=>true,(p,r)=>[{...p,stops:true},r])]},
 slip:{name:'Humanoid slips next to a person',who:'humanoid',victim:'adult',weight:c=>c.snow?6:c.rain?2:.1,special:true,
  p:{v:g([2,5],'km/h','Wanted walking speed'),grip:g([.14,.6],'','Grip of the ground'),d:g([.3,2.6],'m','Distance of the person'),aside:g([0,1],'','Person steps aside')},
  // A foot slips when the push of the step needs more friction than there is (needed friction of walking about 0.17 to 0.25, more with speed).
  build(p,r,who){const wet=p.grip<.5,v=min(p.v,who?p.v:wet?r.grip:p.v)/K;return {slip:true,need:.10+.115*v*1.05,have:p.grip,v,d:p.d,aside:p.aside}},
  causes:[
   cause('grip','system','Robot walks too fast on slippery ground','duty of care',(p,r)=>p.grip<.5&&min(p.v,r.grip)>2,(p,r)=>[p,{...r,grip:1.4}]),
   cause('salt','third','Pavement not cleared','duty to clear the pavement of the owner of the land',p=>p.grip<.24,(p,r)=>[{...p,grip:.42},r])]}
}
export const caseIds=Object.keys(cases)
for(const id of caseIds)cases[id].id=id
const masses={child:25,adult:75,cyclist:90,car:1500,thing:35}
/** Runs one concrete case. who='driver' uses a careful human driver instead of the system. */
export function play(id,p,rules,{who=null,series=false}={}){
 const c=cases[id],o=c.build(p,rules,who)
 if(o.slip){
  // The body falls 1.2 m far. The arm of a 35 kg robot hits a person at about 3 m/s.
  const falls=o.need>o.have,hit=falls&&o.d<1.25&&o.aside<.8,v=hit?1.4+1.9*(1-o.d/1.4):0
  const list=series?Array.from({length:61},(_,i)=>{const t=i*.05,f=falls?min(1,max(0,(t-1)/.7)**2):0;return {t:+t.toFixed(2),s:+(o.v*min(t,1.2)).toFixed(3),v:+(o.v*(t<1?1:1-f)).toFixed(3),a:0,want:0,fall:+f.toFixed(3),at:[[+(o.v*1+o.d).toFixed(2),0,0,0,1]]}}):null
  return {hit:hit?{t:1.6,actor:'person',v,own:o.v,side:0,place:'front',i:0}:null,falls,v:v*K,gap:falls?max(0,o.d-1.25):max(.6,o.d),ttc:Infinity,dec:0,seen:0,time:3,series:list,harm:hit?.004+.01*v:falls?.001:0,near:falls&&!hit}
 }
 if(who==='driver'&&!o.rider)o.body={...o.body,...driver,dec:min(driver.dec,o.body.dec)}
 o.series=series
 const q=run(o)
 q.speed=o.v*K;q.locked=o.locked;q.waits=o.waits
 const k=q.v
 if(!q.hit)q.harm=0
 else if(c.victim==='thing')q.harm=.002+min(.02,(q.hit.side*K/60)**2*.02)
 else if(c.victim==='car'){const dv=(q.hit.place==='side'?q.hit.side*K*.55:k)*.55;q.harm=.002+.2*max(0,min(1,(dv-6)/50))**1.5}
 else q.harm=c.who==='taxi'?o.rider?.004+.05*min(1,(k/32)**2):harm(q)
  :.003+.02*min(1,((q.hit.v+q.hit.side)*K/16)**2)
 q.near=!q.hit&&(q.gap<.4||q.ttc<.7||q.dec>5.5)
 return q
}
export const severity=(id,q)=>!q.hit?'none':({child:1,adult:1,cyclist:1}[cases[id].victim]?q.harm>.12?'serious':q.harm>.012?'injury':'light':q.harm>.03?'injury':'damage')
/** A concrete case from numbers between 0 and 1. */
export function point(id,u){const c=cases[id],p={};Object.keys(c.p).forEach((k,i)=>{const [a,b]=c.p[k].range;p[k]=+(a+(b-a)*max(0,min(1,u[i]??.5))).toFixed(3)});return p}
export function unit(id,p){return Object.keys(cases[id].p).map(k=>{const [a,b]=cases[id].p[k].range;return (p[k]-a)/(b-a)})}
export const massOf=id=>masses[cases[id].victim]
