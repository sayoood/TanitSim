// Ingo City: the filmed streets as part of the large map, build 0.120. Pure functions.
// Two roads lead from the business park into tunnels. In the dark of the tunnel the world changes: the car comes out in the
// filmed centre, from there the streets lead on to the filmed village and through the second tunnel back.
// The films stay on the computer of their owner. Without them a tunnel leads back to where one came from.
const {sin,cos,atan2,min,max,PI}=Math
const smooth=(a,b,x)=>{const t=max(0,min(1,(x-a)/(b-a)));return t*t*(3-2*t)}
// [world, road (name or number), end of that road] on both sides.
export const PASSAGES=[
 [['land','Ingo-City-Allee','end'],['real:city','1','start']],
 [['real:city','3','end'],['real:village','1','start']],
 [['real:city','2','end'],['real:village','4','end']],
 [['real:village','3','end'],['land','Lindenweg','end']]
]
const side=([site,road,end])=>({site,road,end}),same=(road,name)=>road.name===name||road.id===name
/** Where a lane that ends leads to: {to, from}, or null. */
export function beyond(key,lane){
 if(!lane||lane.junction||lane.next.length||lane.type!=='driving')return null
 const end=lane.dir>0?'end':'start'
 for(const [a,b] of PASSAGES)for(const [p,q] of [[a,b],[b,a]])if(p[0]===key&&p[2]===end&&same(lane.road,p[1]))return {from:side(p),to:side(q)}
 return null
}
// Metres before the end of the road at which the world changes: in a tunnel deep in the dark, on a filmed street in its last metres.
const depth=lane=>lane.road.tunnel?42:5
/** The passage the car has just reached, or null. */
export function leaving(sim){
 const p=sim.ego.site,w=sim.world,lane=p?.lane!=null?w.net?.lanes[p.lane]:null,g=beyond(w.key,lane);if(!g||lane.length-p.m>depth(lane)||sim.ego.v<.5)return null
 return {...g,v:sim.ego.v}
}
/** The filmed street the car will reach within so many metres, to load it before. */
export function ahead(sim,reach=500){
 const p=sim.ego.site,net=sim.world.net;if(p?.lane==null||!net)return null
 let lane=net.lanes[p.lane],d=lane.length-p.m,i=0;for(;;){const g=beyond(sim.world.key,lane);if(g)return d<reach?g.to:null;if(d>reach||i>=(sim.site.path?.length??0))return null;lane=net.lanes[sim.site.path[i++]];d+=lane.length}
}
/** Pose of a car that comes in there: on the outer lane that leads away from the end of the road. */
export function arrival(world,{road,end},v=8){
 const r=world.net.roads.find(r=>r.junction==='-1'&&same(r,road));if(!r)return null
 const dir=end==='end'?-1:1,lanes=world.net.lanesOfRoad[r.index].filter(l=>l.dir===dir&&l.type==='driving'),lane=lanes.at(-1);if(!lane)return null
 const first=lanes.filter(l=>dir>0?l.road.sections[0]===l.sec||l.sec?.index===0:l.sec?.index===r.sections.length-1).at(-1)??lane
 const q=world.net.along(first,r.tunnel?min(24,first.length/2):min(16,first.length/3));return {x:q.x,z:q.z,h:q.h,v:min(v,first.speed)}
}
/** Light and weather of the clock for a filmed street, as settings of its picture. sun: [elevation, azimuth] in degrees, azimuth from south, west positive. */
export function ingoLook(w,[high,turn]){
 const rain=w.rain??0,snow=w.snow??0,fog=w.fog??0,o={follow:true,to:null,f:0,dusk:0,part:1},steps=v=>Math.round(v*32)/32
 if(high>1&&rain>.04){
  o.look='rain';o.mix=smooth(.04,.4,rain)*smooth(1,4,high)
 }else if(rain<=.04&&high>-.8){
  // The sun stays until the evening sky has taken over. Summer colours only under a high sun.
  const free=(1-smooth(.5,.92,w.clouds??0))*(1-smooth(.25,.6,fog)),q=steps(smooth(6,-.8,high)),wetter=smooth(0,.04,rain)*(1-smooth(1,-3.2,high))
  o.look=(w.season==='summer'||w.season==='spring')&&high>7?'sun':'clear';o.part=o.look==='sun'?steps(smooth(7,12,high)):1;o.dusk=q;o.mix=(free+(1-free)*q)*(1-wetter)
 }else if(high>-3.5){o.look='evening';o.mix=rain>.04?smooth(1,-3.2,high):1}
 else{o.look='evening';o.mix=1;o.to='night';o.f=Math.round(smooth(-3.5,-9,high)*32)/32}
 // The picture counts the direction of the sun from east to north, in steps that keep the shadows calm.
 const a=turn*PI/180,step=v=>Math.round(v*2)/2;o.sunTurn=step(((atan2(-cos(a),-sin(a))*180/PI)%360+360)%360);o.sunHigh=step(max(2,min(62,high)))
 o.mix=+o.mix.toFixed(3);o.wet=+min(1,max(w.wet??0,rain*1.2)).toFixed(3);o.snow=+min(1,snow).toFixed(3);o.fog=+fog.toFixed(3);o.rain=+rain.toFixed(3)
 o.lamps=high<-1.2;o.light=+(-.25*smooth(9,1,high)*smooth(-3,1,high)).toFixed(3);// Mist is grey by day, dark blue in the dusk and nearly black at night.
 const day3=rain>.04?[.47,.49,.53]:[.74,.77,.80],dusk=[.40,.41,.47],dark=[.05,.055,.075],a1=smooth(3,-3,high),a2=smooth(-3,-9,high)
 o.hue=day3.map((v,i)=>{const m=v+(dusk[i]-v)*a1;return +(m+(dark[i]-m)*a2).toFixed(3)});return o
}
/** Rain, snow and water on a filmed street for the tyres, from the settings of its picture. */
export function streetWeather(look,k=look?.mix??1){
 const q=look??{},style=q.look
 return {rain:q.follow?q.rain??0:style==='rain'?.85*k:0,snow:max(q.snow??0,style==='snow'?.75*k:0),fog:q.fog??0,wind:0,wet:max(q.wet??0,style==='rain'?k:0)}
}
