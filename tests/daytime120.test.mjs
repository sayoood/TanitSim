import test from 'node:test'
import assert from 'node:assert/strict'
import {sunAt,sunTimes,moonAt,pictureHour,dayAt,weatherAt,direction,trafficAt,crowdAt,clockText,dateText,PLACE} from '../src/daytime.js'
import {solarElevation} from '../src/atmosphere.js'
const munich={lat:48.14,lon:11.58},near=(a,b,e,m)=>assert.ok(Math.abs(a-b)<=e,(m??'')+' '+a+' instead of '+b)
test('the sun stands where almanacs put it', () => {
 // Height at true noon is 90 - latitude + declination.
 near(sunAt(172,sunTimes(172).noon).elevation,90-PLACE.lat+23.44,.15);near(sunAt(355,sunTimes(355).noon).elevation,90-PLACE.lat-23.44,.2);near(sunAt(80,sunTimes(80).noon+.12).elevation,90-PLACE.lat,.6)
 // Munich: 5:13 and 21:17 at midsummer, 8:01 and 16:22 at midwinter.
 const a=sunTimes(172,munich),b=sunTimes(355,munich);near(a.rise,5+13/60,.07);near(a.set,21+17/60,.07);near(b.rise,8+1/60,.07);near(b.set,16+22/60,.07)
 assert.ok(sunAt(172,9).azimuth<-60&&sunAt(172,17).azimuth>40);near(sunAt(172,sunTimes(172).noon+.03).azimuth,0,2)
})
test('the picture gets the same height of the sun, all day and all year', () => {
 for(const date of [15,80,172,266,355])for(let c=0;c<24;c+=.25){const s=sunAt(date,c),h=pictureHour(s.elevation,s.hour>0),e=solarElevation(h);if(Math.abs(s.elevation)<57)near(e,s.elevation,.05,date+' '+c);else assert.ok(Math.abs(e)>57)
  const o=dayAt({date,clock:c},0),az=(o.hour-12)*.235+.04+o.azimuth*Math.PI/180,d=direction(s.elevation,s.azimuth);near(Math.atan2(-d[0],d[2])%(2*Math.PI),Math.atan2(Math.sin(az),Math.cos(az)),1e-6)}
})
test('the clock runs with the simulation at every speed and over midnight', () => {
 const p={date:365,clock:23.5,t0:10,speed:60};near(dayAt(p,10).clock,23.5,1e-4);const o=dayAt(p,10+60);near(o.clock,.5,1e-4);assert.equal(o.date,1);near(dayAt({...p,speed:3600},11).clock,.5,1e-4);near(dayAt({...p,speed:0},999).clock,23.5,1e-4)
 assert.deepEqual(dayAt({...p,weather:true,seed:4},77),dayAt({...p,weather:true,seed:4},77));assert.equal(clockText(23.9999),'23:59');assert.equal(clockText(7.5),'07:30');assert.equal(dateText(172),'21 June');assert.equal(dateText(365),'31 December')
})
test('sun, sky and weather never jump', () => {
 for(const [date,seed] of [[100,1],[172,3],[300,8],[20,5],[210,2],[60,9],[150,7],[280,4],[330,6]]){let last=null;for(let c=0;c<48;c+=1/60){const o=dayAt({date,clock:c,weather:true,seed},0),d=direction(...o.sunTrue);if(last){near(Math.hypot(d[0]-last.d[0],d[1]-last.d[1],d[2]-last.d[2]),0,.006);for(const [k,most] of [['clouds',.05],['fog',.06],['wet',.2],['rain',.22]])near(o[k],last.o[k],most,k+' '+date+' '+c.toFixed(2));near(o.temp,last.o.temp,.7,'temp '+c)}last={d,o}}}
})
test('moon: full stands opposite the sun, new beside it', () => {
 let full=null,dark=null;for(let d=1;d<=30;d++){const m=moonAt(d,24-1e-6);if(!full||m.light>full.m.light)full={d,m};const n=moonAt(d,13);if(!dark||n.light<dark.m.light)dark={d,m:n}}
 assert.ok(full.m.light>.99&&full.m.elevation>40,'winter full moon high at midnight, '+full.m.elevation);near(dark.d,19,1.5);near(full.d,33.6-29.53,1.6)
 const s=sunAt(dark.d,13);near(dark.m.azimuth,s.azimuth,12)
})
test('rain wets the road, sun and wind dry it, fog lies in the morning', () => {
 let rainy=0,dries=0,mist=0;for(let seed=1;seed<60;seed++){const row=[...Array(288)].map((_,i)=>weatherAt(seed,180,i/12));for(const r of row)for(const k in r)assert.ok(Number.isFinite(r[k])&&(k==='temp'||r[k]>=0)&&(['wind','temp'].includes(k)||r[k]<=1),k+' '+r[k])
  const end=row.findLastIndex(r=>r.rain>.05);if(end>0&&end<250){rainy++;assert.ok(row[end].wet>.15);const dry=row.findIndex((r,i)=>i>end&&r.wet<.03);if(dry>0){dries++;assert.ok(dry-end>4&&dry-end<80,(dry-end)/12+' h')}}
  if(row[70].fog>.3)mist++;assert.ok(row[170].fog<.45)}
 assert.ok(rainy>8&&dries>4&&mist>3,[rainy,dries,mist].join())
 assert.ok([...Array(24)].some((_,i)=>weatherAt(5,15,i).snow>=0));assert.ok(weatherAt(1,200,14).temp>weatherAt(1,15,14).temp+8)
})
test('two peaks of traffic, empty streets at night', () => {assert.ok(trafficAt(7.5)>1.1&&trafficAt(16.5)>1.1&&trafficAt(3)<.15&&crowdAt(3)<.05&&crowdAt(12.5)>1);near(trafficAt(13),1,.03)})
