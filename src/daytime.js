// The course of a day, build 0.120: sun and moon by date and place, weather that
// changes over the hours, wet roads that dry, and traffic by the clock.
// Pure functions of a plan and the time of the simulation, so the same drive has
// the same light. The picture keeps its own scale of the hour: `hour` and
// `azimuth` below are chosen so that its sun stands where the real one stands.
const {PI,sin,cos,tan,asin,acos,atan2,min,max,floor,round,abs,exp}=Math
const rad=PI/180,clamp=(v,l=0,h=1)=>max(l,min(h,v)),smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)},turn=v=>((v+180)%360+360)%360-180
export const SPEEDS=[0,1,10,60,300,1800,3600]
// Round numbers for the south of Germany, not a certain town.
export const PLACE={lat:49,lon:10}
// Hours the local clock is ahead of world time in Central Europe.
export const ahead=date=>date>=88&&date<298?2:1
/** Sun: elevation in degrees with refraction, azimuth in degrees from south, west positive. date: day of the year, clock: local hours. */
export function sunAt(date,clock,{lat,lon}=PLACE){
 const utc=clock-ahead(date),g=2*PI/365*(date-1+(utc-12)/24)
 const decl=.006918-.399912*cos(g)+.070257*sin(g)-.006758*cos(2*g)+.000907*sin(2*g)-.002697*cos(3*g)+.00148*sin(3*g)
 const minutes=229.18*(.000075+.001868*cos(g)-.032077*sin(g)-.014615*cos(2*g)-.040849*sin(2*g))
 const hour=turn((utc*60+minutes+4*lon)/4-180)
 return {...horizon(decl,hour,lat),decl,hour}
}
function horizon(decl,hour,lat){
 const f=lat*rad,t=hour*rad,e=asin(clamp(sin(f)*sin(decl)+cos(f)*cos(decl)*cos(t),-1,1)),az=atan2(cos(decl)*sin(t),cos(t)*cos(decl)*sin(f)-sin(decl)*cos(f))/rad,d=e/rad
 // Air lifts the sun by half a degree at the horizon.
 return {elevation:d+1.02/tan((max(d,-1.2)+10.3/(max(d,-1.2)+5.11))*rad)/60*smooth(-3,-1.2,d),azimuth:az}
}
/** Moon of 2026/27 from the date: share of light, elevation, azimuth. The tilt of its way (5 degrees) is left out. */
export function moonAt(date,clock,place=PLACE){
 const age=(((date+(clock-ahead(date))/24-18.83)%29.5306)+29.5306)%29.5306,phase=age/29.5306,s=sunAt(date,clock,place)
 const long=(date-80)/365.25*2*PI+phase*2*PI,decl=asin(sin(23.44*rad)*sin(long))
 return {...horizon(decl,turn(s.hour-phase*360),place.lat),age,light:(1-cos(phase*2*PI))/2}
}
/** Sunrise and sunset, local hours. */
export function sunTimes(date,place=PLACE){
 const find=(a,b)=>{for(let i=0;i<40;i++){const m=(a+b)/2;if((sunAt(date,m,place).elevation>-.27)===(sunAt(date,b,place).elevation>-.27))b=m;else a=m}return (a+b)/2}
 const noon=12+ahead(date)-place.lon/15;return {rise:find(noon-11.9,noon),set:find(noon+11.9,noon),noon}
}
// Hour on the scale of the picture for a sun at this height, see solarElevation in atmosphere.js.
export function pictureHour(elevation,afternoon){const h=asin(clamp(tan(clamp(elevation,-80,80)*rad)*68/106,-1,1))*12/PI;return afternoon?(18-h)%24:(6+h+24)%24}
// ------------------------------------------------------------------ weather
const hash=(a,b,c=0)=>{let n=Math.imul(a|0,374761393)+Math.imul(b|0,668265263)+Math.imul(c|0,1442695041)|0;n=Math.imul(n^n>>>13,1274126177);return ((n^n>>>16)>>>0)/4294967296}
export const seasonOf=date=>date<60||date>=335?'winter':date<152?'spring':date<244?'summer':'autumn'
const DAYS=new Map(),STEP=1/12
// Air of one day at an hour, before the days are joined.
function air(seed,d,h){
 const u=i=>hash(seed,d,i),t=u(1),{rise,set}=sunTimes(((d-1)%365+365)%365+1),mean=9.5-10*cos((d-20)/365*2*PI)
 const kind=t<.26?'clear':t<.56?'fair':t<.80?'showers':t<.92?'rain':'grey',damp=u(2)
 const showers=kind==='showers'?[0,1,2].slice(0,1+floor(u(4)*3)).map(i=>({at:9+11*u(10+i),long:.35+1.1*u(20+i),much:.35+.6*u(30+i)})):kind==='rain'?[{at:2+14*u(10),long:3+5*u(20),much:.25+.45*u(30)}]:[]
 const mist=(kind==='clear'||kind==='fair')&&damp>(seasonOf(((d-1)%365+365)%365+1)==='autumn'?.25:.6)?.35+.5*u(5):0
 const sun=sin(clamp((h-rise)/(set-rise))*PI),heap=smooth(rise+2.5,rise+7,h)*(1-smooth(set-3,set,h))
 let rain=0,veil=0;for(const s of showers){const a=smooth(s.at,s.at+.12+.1*s.long,h)*(1-smooth(s.at+s.long*.8,s.at+s.long,h));rain=max(rain,a*s.much);veil=max(veil,smooth(s.at-1.1,s.at-.15,h)*(1-smooth(s.at+s.long,s.at+s.long+.8,h)))}
 const ripple=.05*sin(h*2.1+9*u(6))+.04*sin(h*5.3+7*u(7)),base={clear:.04,fair:.14+.36*heap,showers:.30+.25*heap,rain:.72,grey:.86}[kind],clouds=clamp(max(base+ripple,veil*.92))
 return {clouds,rain,sun,fog:clamp(.045+.03*clouds+.25*rain+mist*smooth(rise-3,rise-.3,h)*(1-smooth(rise+.8,rise+3.4,h))),wind:max(.5,1.2+3.4*sun*(.5+.5*u(8))+5*rain+(kind==='rain'?2.5:0)+.6*sin(h*3.1)),temp:mean+6*(u(3)-.5)+(5.5-3.5*clouds)*sin((h-9.5)/24*2*PI)-2.5*rain}
}
// One day in steps of five minutes. The day before runs along, so that its rain is still on the road at midnight.
function table(seed,date){
 const key=seed+'/'+date;if(DAYS.has(key))return DAYS.get(key)
 const rows=[];let wet=0,snow=0
 for(let k=-1;k<=0;k++)for(let i=0;i<24/STEP;i++){
  // Two hours around midnight lead from one day into the next.
  const d=date+k,h=i*STEP,a=air(seed,d,h),edge=h<2?d-1:h>22?d+1:null
  if(edge!=null){const b=air(seed,edge,h<2?24:0),w=.5+.5*smooth(0,2,h<2?h:24-h);for(const q in a)a[q]=a[q]*w+b[q]*(1-w)}
  const {clouds,rain,sun,fog,wind,temp}=a,frozen=smooth(1.2,-.4,temp)
  // Rain wets within minutes. Sun, wind and warmth dry the road within one to four hours.
  const drying=(.16+.75*sun*(1-clouds*.75)+.035*wind+.012*max(0,temp))*(1-.8*fog);wet=rain>.02?min(1,max(wet,wet+(rain*1.15-wet)*.45)):max(0,wet-drying*STEP)
  snow=frozen>.5&&rain>.02?min(1,snow+rain*.05):max(0,snow-(temp>0?.02+.03*temp*.3:.002))
  if(k===0)rows.push({clouds,rain:rain*(1-frozen),fog,wind,temp,wet:wet*(1-frozen*.6),snow})
 }
 const out={rows};DAYS.set(key,out);if(DAYS.size>12)DAYS.delete(DAYS.keys().next().value);return out
}
export function weatherAt(seed,date,clock){
 const {rows}=table(seed,date),q=clamp(clock,0,23.999)/STEP,i=floor(q),f=q-i,a=rows[i],b=rows[i+1]??rows[i],o={}
 for(const k in a)o[k]=+(a[k]+(b[k]-a[k])*f).toFixed(4);return o
}
// ------------------------------------------------------------------- people
// Share of the traffic of the busiest hour, working day: own round values after the usual two peaks.
const ROAD=[.14,.09,.08,.10,.22,.52,.86,1,.92,.80,.76,.77,.80,.82,.88,.97,1,.95,.80,.62,.48,.38,.30,.20],FOOT=[.03,.02,.02,.02,.03,.08,.25,.60,.75,.80,.88,.95,1,.95,.90,.92,1,1,.88,.65,.42,.28,.16,.07]
const curve=(c,h)=>{const i=floor(h)%24,f=h-floor(h);return c[i]+(c[(i+1)%24]-c[i])*f}
export const trafficAt=clock=>+(curve(ROAD,clock)/.82).toFixed(3)
export const crowdAt=clock=>+(curve(FOOT,clock)/.92).toFixed(3)
// --------------------------------------------------------------------- plan
/** plan {date, clock, t0, speed, weather, seed}. Returns what the picture and the simulation need at a time. */
export function dayAt(plan,time){
 const passed=(time-(plan.t0??0))*(plan.speed??0)/3600,total=(plan.clock??12)+passed,date=((plan.date-1+floor(total/24))%365+365)%365+1,clock=((total%24)+24)%24
 const place=plan.place??PLACE,s=sunAt(date,clock,place),m=moonAt(date,clock,place),hour=pictureHour(s.elevation,s.hour>0)
 const o={clock:+clock.toFixed(5),date,hour,azimuth:turn(s.azimuth-((hour-12)*.235+.04)/rad),season:seasonOf(date),moon:{elevation:m.elevation,azimuth:m.azimuth,light:m.light,age:m.age},sunTrue:[s.elevation,s.azimuth]}
 if(plan.weather)Object.assign(o,weatherAt(plan.seed??42,date,clock));return o
}
/** Direction in world axes, x east, y up, z south. */
export const direction=(elevation,azimuth)=>{const e=elevation*rad,a=azimuth*rad;return [-sin(a)*cos(e),sin(e),cos(a)*cos(e)]}
export const clockText=c=>{const m=floor(((c%24)+24)%24*60+1e-6);return String(floor(m/60)).padStart(2,'0')+':'+String(m%60).padStart(2,'0')}
const MONTHS=[31,28,31,30,31,30,31,31,30,31,30,31],NAMES='January February March April May June July August September October November December'.split(' ')
export function dateText(date){let d=date,i=0;while(d>MONTHS[i]){d-=MONTHS[i];i++}return d+' '+NAMES[i]}
