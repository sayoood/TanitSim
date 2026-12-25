// Seeded light, weather and season, build 0.110. One integer gives one set of
// conditions, so a drive can be repeated and a dataset can be stratified.
const frac=x=>x-Math.floor(x)
export function conditions(seed){
 let r=1+Math.abs(Math.imul(seed|0,69621)^0x2545f491)%2147483645
 const next=()=>{r=r*48271%2147483647;return (r-1)/2147483646}
 for(let i=0;i<6;i++)next()
 const within=(a,b)=>a+(b-a)*next(),round=(x,k=100)=>Math.round(x*k)/k
 const season=['spring','summer','autumn','winter'][Math.floor(next()*4)]
 // Half of the drives in full day, the rest around sunrise, sunset and at night.
 const [rise,set]={spring:[6.9,19.4],summer:[6.1,21.2],autumn:[7.6,18.3],winter:[8.3,17.1]}[season]
 const t=next(),hour=t<.52?within(rise+1.4,set-1.6):t<.64?within(rise-.5,rise+1.2):t<.80?within(set-1.4,set+.5):(set+.7+next()*(rise+23.3-set-1.4))%24
 const kind=next(),cold=season==='winter'
 const sky=kind<.24?{name:'Clear',clouds:within(0,.16),fog:within(.03,.09)}
  :kind<.50?{name:'Partly cloudy',clouds:within(.24,.56),fog:within(.04,.12)}
  :kind<.70?{name:'Overcast',clouds:within(.80,1),fog:within(.08,.22)}
  :cold&&kind<.90?{name:'Snow',clouds:within(.78,1),fog:within(.18,.42),snow:within(.35,1)}
  :kind<.92?{name:'Rain',clouds:within(.78,1),fog:within(.12,.34),rain:within(.18,1)}
  :{name:'Fog',clouds:within(.55,1),fog:within(.45,.85)}
 const {name,...air}=sky
 for(const k of Object.keys(air))air[k]=round(air[k])
 const w={rain:0,snow:0,...air,season,hour:round(hour,10)%24,wind:round(within(.5,name==='Rain'||name==='Snow'?11:6),10),azimuth:Math.round(within(-180,180)),sodium:next()<.32}
 return {name,w}
}
export function describe({name,w}){
 const h=Math.floor(w.hour),m=Math.floor(frac(w.hour)*60)
 return name+' · '+w.season+' · '+String(h).padStart(2,'0')+':'+String(m).padStart(2,'0')
}
