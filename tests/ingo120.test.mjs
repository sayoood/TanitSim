// Ingo City: tunnels between the large map and the filmed streets. The films stay on the computer of their owner, so the last test runs only there.
import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {createSim,step,pilot,zones} from '../src/sim.js'
import {siteWorld} from '../src/site.js'
import {loadReal,phase} from '../src/real-world.js'
import {PASSAGES,beyond,arrival,leaving,ahead,ingoLook,streetWeather} from '../src/ingo.js'
import {dayAt} from '../src/daytime.js'
const start=zones.findIndex(z=>z.name==='Road to Ingo City'),folder=process.env.TANI_REAL,there=!!folder&&fs.existsSync(folder+'/city/scene.json')
const file=async(path,kind)=>{const b=fs.readFileSync(folder+'/'+path);return kind==='json'?JSON.parse(b):b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)}
const off=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)))
test('two roads end in tunnels, and only their ends lead to Ingo City',()=>{
 const w=siteWorld('land'),ends=w.net.lanes.filter(l=>beyond('land',l));assert.equal(ends.length,2);assert.ok(ends.every(l=>l.road.tunnel&&l.dir>0))
 for(const l of ends){const g=beyond('land',l),a=arrival(w,{road:l.road.name,end:'end'},20),p=w.net.along(l,l.length-24);assert.ok(g.to.site.startsWith('real:'));assert.ok(off(a.h,p.h+Math.PI)<.05,'comes out of the tunnel');assert.ok(Math.hypot(a.x-p.x,a.z-p.z)<6);assert.ok(a.v<=l.speed)}
 // Going there and coming back meet at the same pair.
 for(const [a,b] of PASSAGES){assert.notDeepEqual(a,b);assert.equal(PASSAGES.filter(p=>p.some(q=>q.join()===a.join())).length,1)}
 for(const l of siteWorld('ring').net.lanes)assert.equal(beyond('ring',l),null)
})
test('with open gates the pilot drives into the tunnel at speed, without them it stops at the end',()=>{
 const run=gates=>{const s=createSim(start,{seed:3});let g=null,early=null;for(let i=0;i<60*60&&!g;i++){s.site.gates=gates;step(s,pilot(s));early??=ahead(s,150);g=leaving(s)&&gates?leaving(s):null}return {s,g,early}}
 const a=run(true),b=run(false);assert.ok(a.g,'reached');assert.equal(a.g.to.site,'real:city');assert.equal(a.early.site,'real:city');assert.ok(a.g.v>7,'speed '+a.g.v);assert.equal(a.s.contacts,0)
 assert.equal(b.s.contacts,0);assert.ok(b.s.ego.v<.3,'stands');const l=b.s.world.net.lanes[b.s.ego.site.lane];assert.ok(l.length-b.s.ego.site.m>2)
})
test('traffic that enters the tunnel leaves the map there, nobody waits inside',()=>{
 const s=createSim(start,{seed:5,density:1.5}),net=s.world.net;s.ego.v=0;let most=0
 for(let i=0;i<60*70;i++){step(s,{steer:0,throttle:0,brake:1});if(i%60===0){const deep=s.cars.filter(c=>{const l=c.lane!=null?net.lanes[c.lane]:null;return l?.road.tunnel&&!l.next.length&&l.length-c.m<45&&c.v<.5});most=Math.max(most,deep.length)}}
 assert.equal(most,0)
})
test('light of the filmed streets follows the clock without a jump',()=>{
 for(const date of [20,172,300]){let last=null
  for(let c=0;c<24;c+=1/60){const d=dayAt({date,clock:c,weather:false},0),o=ingoLook({season:d.season,clouds:.2,fog:.05,rain:0},d.sunTrue)
   // Shares of the sun, of the summer colours and of the evening.
   const day=o.look==='evening'?0:o.mix*(1-o.dusk),strength=[day,o.look==='sun'?day*o.part:0,o.look==='evening'?o.mix:o.mix*o.dusk]
   if(last){for(const [i,v] of strength.entries())assert.ok(Math.abs(v-last.strength[i])<.09,date+' '+c.toFixed(2)+' '+i+': '+v+' '+last.strength[i]);assert.ok(o.mix>.6,'never the plain film');assert.ok(Math.abs(o.f-last.o.f)<.09);for(let i=0;i<3;i++)assert.ok(Math.abs(o.hue[i]-last.o.hue[i])<.02)}
   last={o,strength}}
 }
 const night=ingoLook({season:'winter',clouds:0},[-30,170]),noon=ingoLook({season:'summer',clouds:0},[55,0]);assert.equal(night.to,'night');assert.equal(night.f,1);assert.ok(night.lamps);assert.ok(!noon.lamps);assert.equal(noon.look,'sun');assert.equal(noon.mix,1);assert.equal(noon.part,1);assert.equal(noon.sunTurn,270)
})
test('rain and snow of the panel reach the tyres on a filmed street',()=>{
 const o=ingoLook({season:'autumn',clouds:.9,rain:.6,wet:.2},[20,10]),r=streetWeather({follow:true,...o});assert.equal(o.look,'rain');assert.equal(r.rain,.6);assert.ok(r.wet>.7);assert.deepEqual(streetWeather({look:'filmed',mix:1}),{rain:0,snow:0,fog:0,wind:0,wet:0});assert.ok(streetWeather({look:'snow',mix:1}).snow>.7)
})
test('lights of a free drive switch, never green for crossing arms, and yellow always comes between',()=>{
 let last=null;for(let t=0;t<120;t+=.1){const a=phase(t,0),b=phase(t,1);assert.ok(a==='red'||b==='red',t+' '+a+' '+b);if(last)for(const [x,y] of [[last[0],a],[last[1],b]])if(x!==y)assert.ok({green:'amber',amber:'red',red:'red-amber','red-amber':'green'}[x]===y,x+' '+y);last=[a,b]}
})
test('every passage has a street on both sides, and the drive goes on there',{skip:!there&&'the filmed streets are not on this computer'},async()=>{
 for(const id of ['city','village'])await loadReal(id,file)
 for(const pair of PASSAGES)for(const [i,[site,road,end]] of pair.entries()){
  const w=siteWorld(site),a=arrival(w,{road,end},9);assert.ok(a,site+' '+road);const g=w.net.lanes.filter(l=>{const b=beyond(site,l);return b&&b.from.road===road&&b.from.end===end});assert.ok(g.length>=1,'a lane leaves at '+site+' '+road);assert.equal(beyond(site,g[0]).to.site,pair[1-i][0])
  if(site==='land')continue
  // Three visitors each: nobody is hit, nobody stands for ever, and every way ends in a passage.
  for(let seed=1;seed<4;seed++){
   const zone=zones.findIndex(z=>z.site===site),s=createSim(zone,{seed,start:{...a,zone},real:{replay:false,gate:true}});assert.ok(Math.abs(s.ego.v-a.v)<.6);let out=null
   for(let k=0;k<60*150&&!out;k++){s.site.gates=true;step(s,pilot(s));if(k>240)out=leaving(s)}
   assert.equal(s.contacts,0,site+' '+road+' seed '+seed);assert.ok(out,site+' '+road+' seed '+seed+' found no way out')
  }
 }
})
