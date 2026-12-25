// Long drives with the built-in pilot, without pictures: distance, contacts, longest stop.
//   node --import ./tools/test-scene.mjs tools/drive112.mjs [minutes=4] [seeds=3,8]
import * as S from '../src/sim.js'
const [minutes=4,seeds='3,8']=process.argv.slice(2),names=['Little Germany','Little America','Little China','Ring Motorway','Service Area','NCAP City','Tanit Ring','Off-road Park','Central Boulevard','Market Crossing','Meadow Valley'];let km=0,hits=0
for(const name of names)for(const seed of seeds.split(',').map(Number)){
 const s=S.createSim(S.zones.findIndex(z=>z.name===name),{seed,smoothTraffic:true,density:30,physics:'rigid'});let d=0,stop=0,long=0
 for(let i=0;i<minutes*3600;i++){S.step(s,{...S.pilot(s)});const v=Math.abs(s.ego.v);d+=v/60;stop=v<.2?stop+1:0;long=Math.max(long,stop)}
 km+=d/1000;hits+=s.contacts;console.log(name.padEnd(18),'seed',seed,(d/1000).toFixed(2),'km contacts',s.contacts,'longest stop',Math.round(long/60),'s')
}
console.log('total',km.toFixed(1),'km',hits,'contacts')
