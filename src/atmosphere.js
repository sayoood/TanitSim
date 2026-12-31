// Photographic atmosphere, build 0.110. Thirteen measured skies (Poly Haven,
// CC0) drive the dome, reflections, diffuse skylight, haze and exposure from
// one consistent source. Everything here is a pure function of the weather
// object, so a replay or a repeated camera packet sees the same light.
const {PI,sin,cos,exp,max,min,abs,atan2,floor}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v))
const smooth=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
const mix=(a,b,t)=>a+(b-a)*t

// Order matches tools/skies110.py. Second entry: measured solar elevation.
export const captures=[
 ['kloofendal-48d-partly-cloudy',48.52],['kloofendal-43d-clear',42.89],['kloofendal-38d-partly-cloudy',37.27],
 ['syferfontein-18d-clear',18.98],['table-mountain-2',7.73],['syferfontein-6d-clear',6.33],['kloppenheim-06',7.73],
 ['qwantani-dusk-2',11.95],['overcast-soil',34.45],['kloofendal-overcast',23.2],['kloofendal-28d-misty',28.83],
 ['kloppenheim-02',17.58],['kloppenheim-07',38.67]
]
export const baseWidth=256,baseHeight=64
// Solar elevation in degrees. The simulator's sun path peaks near 57°.
export const solarElevation=hour=>atan2(106*sin((hour-6)*PI/12),68)*180/PI
export const cloudCover=w=>clamp((w.clouds??0)+.58*(w.rain??0)+.58*(w.snow??0))

// For each time band, captures in order of growing cloud cover. The dramatic
// overcast is reserved for rain, the mist capture for fog and snowfall.
const bands=[
 [-17,[[11,.55],[12,2]]],
 [-10.5,[[7,.62],[12,2]]],
 [-1,[[7,.16],[6,.68],[9,2]]],
 [5,[[5,.14],[6,.66],[9,2]]],
 [14,[[3,.14],[4,.66],[9,2]]],
 [30,[[1,.13],[0,.52],[2,.74],[9,2]]]
]
function cover(list,c){
 // Narrow cross-fades. Two different cloud photographs should not overlap
 // over a wide range of the control.
 const out=[]
 let i=list.findIndex(([,top])=>c<top);if(i<0)i=list.length-1
 const top=list[i][1],t=i<list.length-1?smooth(top-.05,top,c):0
 out.push([list[i][0],1-t]);if(t>0)out.push([list[i+1][0],t])
 return out
}
export function skyMix(w){
 const E=solarElevation(w.hour),c=cloudCover(w)
 let i=bands.findLastIndex(([from])=>E>=from);if(i<0)i=0
 const next=bands[i+1],span=next?next[0]-bands[i][0]:1
 const t=next?smooth(.62,1,(E-bands[i][0])/span):0
 const sum=new Map(),put=(k,v)=>{if(v>1e-4)sum.set(k,(sum.get(k)??0)+v)}
 for(const [k,v] of cover(bands[i][1],c))put(k,v*(1-t))
 if(t>0)for(const [k,v] of cover(next[1],c))put(k,v*t)
 // Rain clouds and mist replace the fair-weather photographs by day.
 const light=smooth(-7,0,E)
 const storm=light*smooth(.25,.6,w.rain??0),mist=light*(1-storm)*max(smooth(.25,.55,w.snow??0),smooth(.5,.85,w.fog??0))
 if(storm+mist>0){
  for(const [k,v] of sum)sum.set(k,v*(1-storm)*(1-mist))
  put(8,storm);put(10,mist*(1-storm))
 }
 const list=[...sum].filter(([,v])=>v>.002).sort((a,b)=>b[1]-a[1]).slice(0,4)
 const total=list.reduce((n,[,v])=>n+v,0)
 return list.map(([index,v])=>({index,weight:v/total,sun:captures[index][1]}))
}

const curve=(points,x)=>{
 if(x<=points[0][0])return points[0][1]
 for(let i=1;i<points.length;i++)if(x<=points[i][0]){
  const [a,u]=points[i-1],[b,v]=points[i];return mix(u,v,(x-a)/(b-a))
 }
 return points.at(-1)[1]
}
const meanSky=[[-17,.0105],[-12,.021],[-8,.054],[-5,.102],[-1,.175],[5,.235],[15,.31],[30,.37],[57,.41]]
// Scene units keep the established night lamp levels. Day to night therefore
// spans fewer stops than reality, as after a camera's partial adaptation.
export function lightState(w){
 const E=solarElevation(w.hour),c=cloudCover(w),wetAir=max(w.rain??0,w.snow??0)
 const visibleE=max(E,3.5),s=sin(visibleE*PI/180)
 const mass=1/(s+.50572*(visibleE+6.07995)**-1.6364)
 // Rayleigh, ozone and aerosol extinction, balanced for a midday camera.
 const up=smooth(-2.6,2.4,E),veil=(1-smooth(.46,.86,c))*(1-.55*smooth(.2,.75,w.fog??0))*(1-smooth(.12,.5,wetAir))
 const strength=6.6*(w.sun??1)*up*veil
 const sun=[.0445,.089,.196].map((tau,i)=>strength*exp(-tau*mass)*[.985,1.035,1.16][i])
 const overcast=smooth(.5,.95,c)*smooth(-4,6,E)
 const sky=curve(meanSky,E)*(1+.34*overcast-.20*overcast*(w.rain??0)+.22*(w.snow??0)*smooth(-4,6,E))
 const direct=(sun[0]*.2126+sun[1]*.7152+sun[2]*.0722)*max(s,.12)
 const ambient=PI*sky
 // A deterministic exposure programme, never a feedback loop between frames.
 const exposure=clamp(2.72*(.42*direct+ambient)**-.42,1.5,3.3)*(1+.62*overcast*(1-.45*(w.snow??0))+.30*(w.snow??0)*smooth(-4,6,E))
 // Share of hard sunlight. It sets the contrast of the camera look.
 const crisp=clamp(up*veil*(w.sun??1))*smooth(1.2,3.4,direct/ambient)
 return {elevation:E,cover:c,sun,sky,direct,ambient,exposure:exposure*(1-.10*crisp),overcast,visible:up*veil,crisp}
}
// Relative ground radiance per unit irradiance for bounce and reflections.
export function groundAlbedo(w){
 const snow=clamp(w.snow??0),wet=clamp(w.rain??0)
 return [mix(.150,.70,snow)*(1-.42*wet),mix(.146,.73,snow)*(1-.42*wet),mix(.130,.77,snow)*(1-.40*wet)]
}
// The dome maps a view elevation to the capture so that the photographed
// glow around the sun follows the simulated sun. Limit cloud stretching.
export function warpElevation(simulated,captured){
 const s=clamp(simulated,4,70)
 return [s,clamp(captured,s*.62,s*1.62)]
}

// Low resolution radiance on the CPU for spherical harmonics and haze.
export function reduceBase(pixels,index,columns=32,rows=16){
 const out=new Float32Array(columns*rows*3),bw=baseWidth/columns,bh=baseHeight/rows
 for(let y=0;y<rows;y++)for(let x=0;x<columns;x++)for(let j=0;j<bh;j++)for(let i=0;i<bw;i++){
  const k=((index*baseHeight+y*bh+j)*baseWidth+x*bw+i)*4,o=(y*columns+x)*3
  for(let n=0;n<3;n++)out[o+n]+=pixels[k+n]/(bw*bh)
 }
 return out
}
// The capture's sun sits at u=.5. Direction azimuth is measured as
// atan2(z,x), the convention of the dome shader.
export function sampleReduced(map,az,el,columns=32,rows=16){
 const u=((az/(2*PI)+.5)%1+1)%1*columns-.5,v=clamp((1-el/(PI/2))*rows-.5,0,rows-1)
 const x0=floor(u),y0=floor(v),fx=u-x0,fy=v-y0,out=[0,0,0]
 for(const [dx,wx] of [[0,1-fx],[1,fx]])for(const [dy,wy] of [[0,1-fy],[1,fy]]){
  const o=(min(rows-1,y0+dy)*columns+((x0+dx)%columns+columns)%columns)*3
  for(let n=0;n<3;n++)out[n]+=map[o+n]*wx*wy
 }
 return out
}
export function radiance(maps,blend,sunAzimuth,simE,az,el){
 const out=[0,0,0]
 for(const {index,weight,sun} of blend){
  const [s,c]=warpElevation(simE,sun),e=el*180/PI
  const t=e<s?e*c/s:c+(e-s)*(90-c)/(90-s)
  const p=sampleReduced(maps[index],az-sunAzimuth,t*PI/180)
  for(let n=0;n<3;n++)out[n]+=weight*p[n]
 }
 return out
}
const basis=(x,y,z)=>[.282095,.488603*y,.488603*z,.488603*x,1.092548*x*y,1.092548*y*z,.315392*(3*z*z-1),1.092548*x*z,.546274*(x*x-y*y)]
// Second-order harmonics of the sky and its first ground bounce.
export function harmonics(maps,blend,sunAzimuth,light,w){
 const sh=Array.from({length:9},()=>[0,0,0]),N=24,M=12
 const E=[0,0,0]
 for(let j=0;j<M;j++)for(let i=0;i<N;i++){
  const el=(j+.5)/M*PI/2,az=(i+.5)/N*2*PI-PI,solid=cos(el)*(PI/2/M)*(2*PI/N)
  const L=radiance(maps,blend,sunAzimuth,light.elevation,az,el).map(v=>v*light.sky)
  const b=basis(cos(el)*cos(az),sin(el),cos(el)*sin(az))
  for(let n=0;n<3;n++){E[n]+=L[n]*sin(el)*solid;for(let k=0;k<9;k++)sh[k][n]+=L[n]*b[k]*solid}
 }
 const s=max(.06,sin(max(light.elevation,3.5)*PI/180)),albedo=groundAlbedo(w)
 // Buildings and planting shade much of the visible ground.
 const ground=albedo.map((a,n)=>a/PI*(E[n]+.55*light.sun[n]*s))
 for(let j=0;j<M;j++)for(let i=0;i<N;i++){
  const el=-(j+.5)/M*PI/2,az=(i+.5)/N*2*PI-PI,solid=cos(el)*(PI/2/M)*(2*PI/N)
  const b=basis(cos(el)*cos(az),sin(el),cos(el)*sin(az))
  for(let n=0;n<3;n++)for(let k=0;k<9;k++)sh[k][n]+=ground[n]*b[k]*solid
 }
 return {sh,ground,irradiance:E}
}
// Horizon radiance towards and away from the sun. Fog takes these colours,
// which removes the seam between distant geometry and the photographed sky.
export function hazeColours(maps,blend,sunAzimuth,light){
 const pair=[]
 for(const centre of [0,PI]){
  const sum=[0,0,0];let n=0
  for(let i=-4;i<=4;i++)for(const el of [.02,.05,.09]){
   const p=radiance(maps,blend,sunAzimuth,light.elevation,sunAzimuth+centre+i*.17,el)
   for(let k=0;k<3;k++)sum[k]+=p[k];n++
  }
  pair.push(sum.map(v=>v/n*light.sky))
 }
 return pair
}
// Identifies one lighting solution. Quantized finely enough to be invisible.
// A running clock takes finer steps, so that dusk falls without visible jumps.
export const skyKey=(w,urban)=>[w.hour*(w.clock!=null?160:40),(w.clouds??0)*100,(w.rain??0)*100,(w.snow??0)*100,(w.fog??0)*50,(w.sun??1)*50,(w.azimuth??0)*2,urban*8].map(v=>Math.round(v)).join()
