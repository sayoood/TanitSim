import * as T from 'three'
import {mesh,block,contact} from './models.js'
import {PI,cos,sin,abs,pow,sqrt,min,max,sat,mix,spow,physical,light,patch,cord,bezel,solid,rings,batch,grid} from './a6-shapes.js'
import {plate} from './fleet.js'

const sportPaint=new T.MeshPhysicalMaterial({color:0x9caab5,roughness:.245,metalness:.61,clearcoat:1,clearcoatRoughness:.103,envMapIntensity:1.55,side:T.DoubleSide})
const lens=physical(0x33030d,.164,.34),piano=physical(0x11151c,.16,.47)
const shade=physical(0x06080c,.5,.21),chrome=physical(0xbcc4cc,.225,.82),tire=physical(0x151619,.76,.006)
const bright=physical(0xe1e7ee,.17,.81),rubber=physical(0x151619,.67)
const glass=new T.MeshPhysicalMaterial({color:0x1d2b37,roughness:.115,metalness:.48,clearcoat:.85,envMapIntensity:2,side:T.DoubleSide})
// Exterior display only. Reflect the environment while transmitting the actual
// seats, wheel, sill and opposite side windows. No screen-space background.
function glazing(alpha){
 const m=new T.MeshPhysicalMaterial({color:0x243338,metalness:.29,roughness:.096,
  clearcoat:.95,clearcoatRoughness:.082,envMapIntensity:1.55,
  side:T.DoubleSide,transparent:true,opacity:alpha,depthWrite:false,forceSinglePass:true})
 m.name='Solar glass'
 m.onBeforeCompile=shader=>{
  shader.fragmentShader=shader.fragmentShader.replace('#include <opaque_fragment>',[
   'float mu=abs(dot(normalize(vViewPosition),normal));',
   'diffuseColor.a += (1.0-diffuseColor.a)*pow(1.0-clamp(mu,0.0,1.0),3.7);',
   '#include <opaque_fragment>'
  ].join('\n'))
 }
 return m
}
const screenGlass=glazing(.43),rearGlass=glazing(.637),doorGlass=glazing(.385)
const {atan2}=Math
// Section samples in metres, interpolated with monotone cubic tangents.
const shape=[
 [-2.464,.676,.624],[-2.409,.787,.714],[-2.274,.864,.812],[-2.11,.907,.858],[-1.81,.94,.901],
 [-1.475,.9615,.931],[-1.174,.948,.952],[-.878,.931,.966],[-.125,.914,.964],
 [.758,.927,.992],[1.08,.947,1.016],[1.475,.9615,1.049],[1.895,.949,1.066],
 [2.187,.908,1.061],[2.349,.84,1.058],[2.442,.745,1.042],[2.464,.685,1.016]]
function sample(z,i){
 const n=shape.length
 let a=0
 while(a<n-2&&z>shape[a+1][0])a++
 const slope=k=>(shape[k+1][i]-shape[k][i])/(shape[k+1][0]-shape[k][0])
 function tang(k){
  if(k===0)return slope(0)
  if(k===n-1)return slope(n-2)
  const l=slope(k-1),r=slope(k)
  return l*r>0?2*l*r/(l+r):0
 }
 const l=shape[a],r=shape[a+1],d=r[0]-l[0],t=sat((z-l[0])/d)
 return mix(l[i],r[i],t*t*(3-2*t))+t*(1-t)*d*((1-t)*tang(a)-t*tang(a+1))
}
const wid=z=>sample(z,1),belt=z=>sample(z,2)
const arch=z=>{
 const q=abs(abs(z)-1.501)
 return q>.419?.156:.156+.216*sqrt(sat((.419-q)/.008))+.421*sqrt(sat(1-(q/.419)**2))
}
function sideAt(z,y){
 const h=1-sat((belt(z)-y)/.24),b=1-sat((y-.156)/.213)
 const door=1-sat((abs(z)-.7)/.63)
 return wid(z)-.078*h*h-.046*b*b-.043*door*Math.exp(-((y-.473)**2)/.024)+.011*door*Math.exp(-((y-.657)**2)/.0027)
}
function wheels(car){
 const parts=[]
 for(const dir of [-1,1])for(const s of [-1,1]){
  const pivot=new T.Group(),spin=new T.Group()
  pivot.position.set(s*(dir===-1?.8305:.8115),.373,dir*1.475)
  pivot.name=(dir<0?'Front':'Rear')+(s<0?' left':' right')+' knuckle'
  spin.name=pivot.name.replace('knuckle','wheel')
  pivot.add(spin);car.add(pivot)
  const profile=[[.26,-.12],[.314,-.129],[.346,-.125],[.365,-.108],[.373,-.083],[.373,.083],[.365,.108],[.346,.125],[.314,.129],[.26,.122],[.257,.113],[.257,-.114],[.26,-.12]]
  patch(spin,tire,64,profile.length-1,(u,v)=>{
   const [r,x]=profile[Math.round(v*(profile.length-1))]
   return [s*x,r*cos(u*PI*2),r*sin(u*PI*2)]
  })
  for(const a of [-.067,-.022,.022,.067])mesh(spin,new T.TorusGeometry(.371,.0026,4,50),shade,a,0,0,0,PI/2)
  for(const [r,x,m] of [[.267,.119,bright],[.251,.113,piano],[.223,.066,chrome],[.093,.118,shade],[.041,.133,chrome]]){
   mesh(spin,new T.TorusGeometry(r,.006,6,56),m,s*x,0,0,0,PI/2)
  }
  mesh(spin,new T.CylinderGeometry(.25,.25,.115,48),shade,0,0,0,0,0,PI/2)
  mesh(spin,new T.CylinderGeometry(.216,.216,.013,48),chrome,s*.055,0,0,0,0,PI/2)
  block(pivot,physical(0x9c2021,.31,.34),s*.079,.021,.168,.041,.19,.075,.018)
  for(let i=0;i<5;i++){
   const a=2*PI*i/5
   const spoke=(p,m,x)=>{
    const g=solid(spin,m,p,.012,.003,s*x,0,0)
    g.rotation.set(a,s*PI/2,0,'XYZ')
   }
   spoke([[-.028,.034],[.018,.034],[.123,.228],[.005,.254],[-.044,.215]],piano,.095)
   spoke([[-.027,.049],[-.009,.041],[.021,.239],[.004,.26],[-.025,.229]],bright,.113)
   spoke([[.009,.048],[.018,.043],[.121,.221],[.097,.232]],chrome,.113)
   mesh(spin,new T.CylinderGeometry(.008,.008,.013,10),chrome,s*.13,.066*cos(a),.066*sin(a),0,0,PI/2)
  }
  mesh(spin,new T.CylinderGeometry(.08,.08,.096,36),piano,s*.082,0,0,0,0,PI/2)
  rings(spin,bright,s*.135,0,0,.009,s*PI/2)
  batch(spin)
  parts.push({pivot,spin,front:dir<0})
 }
 return parts
}

// Audi's unloaded side and rear elevations, July 2024. The rear quarter
// window rolls inward before the glass hatch. Coordinates are in metres.
// The loaded 2.95 m chassis retains the same underbody as the Sportback.

// Mount each optical strip against the swept bumper, including the returns
// on the outside corners. A plane at the centre datum would float there.
function estateTrim(skin,lamps,paint,s){
 function skinEnd(x,y,end=1){
  if(x<=sideAt(end*2.464,y))return end*2.464
  let a=1.86,b=2.464
  for(let i=0;i<15;i++){
   const h=(a+b)*.5
   if(sideAt(end*h,y)>x)a=h
   else b=h
  }
  return end*a
 }
 function strip(m,x1,x2,fn,height,d,end=1,segments=40){
  if(Math.abs(end)!==1)throw Error('Incorrect bumper orientation')
  const profile=(u,v)=>{
   const x=mix(x1,x2,u),y=fn(u)+height(u)*(v-.5)
   return [s*x,y,skinEnd(x,y,end)+end*(d+.0015*sin(PI*v))]
  }
  patch(skin,m,segments,5,profile)
  for(const k of [0,1]){
   patch(skin,m,segments,1,(u,v)=>{
    const p=profile(u,k);p[2]-=end*(d+.005)*v;return p
   })
   patch(skin,m,1,6,(u,v)=>{
    const p=profile(k,v);p[2]-=end*(d+.005)*u;return p
   })
  }
 }
 const y=u=>.889+.026*u**5
 strip(piano,0,.881,y,u=>.106+.056*u**3,.006)
 strip(lens,0,.873,y,u=>.089+.057*u**4,.012)
 strip(lamps.rear,0,.873,u=>y(u)+.016,u=>.009+.004*u**4,.016)
 strip(lamps.rear,0,.835,u=>y(u)-.021,()=>.003,.016)
 for(let i=0;i<15;i++){
  const t=i/14,a=.438+t*.397,h=.05+.036*sin(t*PI)
  strip(lamps.stop,a,a+.016,u=>y(a/.881)+.007-.013*u,()=>h,.018,1,4)
  strip(lamps.rear,a,a+.019,u=>y(a/.881)+.035-.011*u,()=>.008,.021,1,4)
 }
 strip(lamps.turn[s>0?1:0],.46,.811,u=>.845+.014*u**3,()=>.009,.019)
 strip(shade,.61,.848,u=>.389-.015*u, u=>.057+.026*sin(u*PI),.006)
 strip(lens,.625,.842,u=>.391-.012*u, u=>.022+.009*sin(u*PI),.011)
 strip(piano,.003,.839,u=>.256+.047*u**4,u=>.163-.119*u**4,.009)
 strip(chrome,0,.829,u=>.337-.014*u**3,u=>.006,.015)
 strip(paint,0,.817,u=>.994+.006*u,u=>.036-.028*u**2,.007)
 const seam=[[.632,.954,2.463],[.644,.804,2.465],[.607,.578,2.463],[.574,.426,2.462],[.46,.394,2.461],[.31,.391,2.426],[.01,.391,2.421]]
 cord(skin,piano,seam.map(([x,y,z])=>[x*s,y,z]),.0032,30)
 // Segmented optics following the rounded front shoulders.
 const brow=u=>.702+.072*u+.013*u**4
 strip(piano,.459,.833,brow,u=>.049+.014*sin(PI*u),.005,-1)
 strip(lamps.head,.46,.833,u=>brow(u)+.012,u=>.011-.004*u,.012,-1)
 for(let j=0;j<13;j++){
  const a=.48+j*.025
  strip(lamps.turn[s>0?1:0],a,a+.018,u=>brow((a-.459)/.374)-.007+.004*u,()=>.008,.012,-1,4)
 }
 strip(shade,.549,.824,u=>.437-.037*u,u=>.164+.203*sin(PI*u)**.52,.012,-1)
 strip(glass,.562,.769,u=>.515+.013*u,u=>.057+.037*sin(PI*u),.019,-1)
 strip(lamps.head,.58,.751,u=>.524+.012*u,u=>.018,.021,-1)
 for(let i=0;i<3;i++)strip(piano,.611,.786,u=>.327+.039*i-.015*u,u=>.012,.02,-1)
 strip(piano,0,.787,u=>.212+.021*u**3,u=>.078,.009,-1)
}

function estate(canopy,paint,lamps){
 function roof(u,v){
  const x=2*u-1,z=mix(-.391,1.607,v)
  const dy=z<.5?.076:.058
  return [x*(.656+.029*sin(PI*v)-.006*v),1.515-dy*(z-.5)**2-.041*x*x,z]
 }
 patch(canopy,piano,42,37,roof)
 const wind=(u,v)=>{
  const x=u*2-1,edge=roof(u,0)
  return [mix(x*.839,edge[0],v),mix(.959-.022*x*x,edge[1],v)+.03*sin(v*PI),
    mix(-1.309+.191*x*x,edge[2],v)-.044*sin(v*PI)]
 }
 const pane=grid(40,20,wind)
 mesh(canopy,pane,screenGlass).castShadow=false
 const hatch=(u,v)=>{
  const x=u*2-1,a=roof(u,1)
  return [x*mix(.65,.695,v),mix(a[1]-.018,1.099-.017*x*x,v)+.015*sin(v*PI),
    mix(1.605,2.273-.122*x*x,v)+.034*sin(PI*v)]
 }
 patch(canopy,rearGlass,44,18,hatch).castShadow=false
 const path=(n,f)=>Array.from({length:n+1},(_,i)=>f(i/n))
 // Black frit, the lower seal and an inset wiper seated above the belt.
 patch(canopy,paint,34,7,(u,v)=>{
  const [x,y,z]=hatch(u,1)
  return [x,mix(y,belt(z+.06)+.005,v),z+.06*v]
 })
 cord(canopy,rubber,path(26,u=>hatch(u,1)),.013,38)
 for(const h of [.31,.402,.494,.586,.678,.77,.862]){
  cord(canopy,filament,path(14,t=>hatch(.043+.914*t,h)),.00074,18,4)
 }
 const base=hatch(.5,.922)
 mesh(canopy,new T.CylinderGeometry(.026,.026,.067,20),piano,0,base[1]+.015,base[2]+.01,1.02)
 cord(canopy,piano,[[0,base[1]+.024,base[2]+.02],[.115,base[1]+.017,base[2]+.032],[.247,base[1]+.014,base[2]+.023]],.011)
 cord(canopy,rubber,path(12,t=>{
  const [x,y,z]=hatch(.533+.269*t,.951)
  return [x,y+.018,z+.012]
 }),.008,20)
 for(const s of [-1,1]){
  const u=s>0?1:0
  // t is proportional to the horizontal side projection. Split the rear
  // door and quarter light with a forward-raked structural pillar.
  function top(t){
   if(t<.222)return wind(u,t/.222)
   if(t<.834)return roof(u,(t-.222)/.612)
   return hatch(u,(t-.834)/.166)
  }
  function flank(t,v,offset=0){
   const [x,y,z]=top(t)
   return [mix(s*(wid(z)-.072),x,v)+s*(.012*sin(v*PI)+offset),mix(belt(z)-.011,y,v),z]
  }
  patch(canopy,doorGlass,106,14,flank).castShadow=false
  for(const [a,b,d] of [[.433,.034,.027],[.718,.029,-.05]]){
   patch(canopy,piano,10,12,(x,v)=>flank(a+d*v+b*x,v,.006))
   cord(canopy,rubber,path(12,v=>flank(a+.46*b+d*v,v,.009)),.003,22)
  }
  // Body-colored wrap between the rear sail panel and the tailgate.
  const sail=v=>.891-.12*v+.012*sin(PI*v)
  patch(canopy,paint,39,13,(x,v)=>flank(mix(sail(v),1,x),v,.007+.005*sin(PI*v)))
  cord(canopy,piano,path(20,v=>flank(sail(v),v,.013)),.014,28)
  cord(canopy,paint,path(22,v=>flank(1,v,.005)),.018,26)
  // Narrow trim band continuing over the D-pillar to the spoiler.
  cord(canopy,paint,path(50,t=>flank(.849*t,1,.003)),.031,75)
  cord(canopy,piano,path(48,t=>flank(.888*t,.078,.007)),.021,60)
  cord(canopy,chrome,path(48,t=>flank(.885*t,.081,.027)),.0045,60)
  cord(canopy,paint,path(55,t=>flank(t,0,.001)),.021,71)
  cord(canopy,piano,path(46,t=>flank(.806*t,.944,.009)),.024,60)
  patch(canopy,bright,68,4,(t,v)=>flank(t*.852,.947+.066*v,.031+.003*sin(PI*v)))
  cord(canopy,chrome,path(29,t=>roof(.5+s*.43,t)),.007,44)
  cord(canopy,rubber,path(24,t=>hatch(u,t)),.023,36)
  const end=hatch(u,1)
  patch(canopy,paint,16,6,(t,v)=>[s*mix(.695,wid(end[2]+.1*t)-.078,v),
   mix(end[1]-.03*t,belt(end[2]+.1*t),v),end[2]+.1*t])
 }
 // Deep aerofoil, shadowed underside and a separate high stop light.
 const foil=(u,v,lower)=>{
  const x=2*u-1,y=roof(u,1)[1]
  return [x*(.67-.039*v),y-.041*v+.007*sin(v*PI)-(lower?.067-.052*v:0),1.58+.407*v-.055*x*x*v]
 }
 for(const low of [false,true])patch(canopy,low?piano:paint,40,9,(u,v)=>foil(u,v,low))
 for(const end of [0,1]){
  patch(canopy,paint,32,1,(u,v)=>foil(u,end,v>0))
  patch(canopy,paint,9,1,(u,v)=>foil(end,u,v>0))
 }
 cord(canopy,lamps.stop,path(22,t=>{
  const [x,y,z]=foil(.21+t*.58,1,true)
  return [x,y+.003,z+.003]
 }),.008,34)
 const fin=solid(canopy,paint,[[-.128,.01],[-.096,.037],[.077,.081],[.06,.02],[.117,-.027],[-.093,-.012]],.019,.005,0,1.441,1.416)
 fin.rotation.y=-PI/2
 // The dorsal antenna defines the highest point of the 1.527 m envelope.
 fin.geometry.computeBoundingBox()
 fin.position.y=1.527-fin.geometry.boundingBox.max.y
 return {pane,wind}
}
const filament=physical(0x39211c,.63,.1)
const avantPaint=new T.MeshPhysicalMaterial({color:0x50687b,metalness:.68,roughness:.228,clearcoat:1,clearcoatRoughness:.091,envMapIntensity:1.75,side:T.DoubleSide})

export function a6Body(car,avant=false){
 const paint=avant?avantPaint:sportPaint
 const skin=new T.Group(),canopy=new T.Group()
 skin.name='Painted body and optics';canopy.name='Exterior glazing and roof'
 car.add(skin,canopy)
 const lamps={head:light(0xe5f4ff,2.1),rear:light(0xe20c21,.54),stop:light(0xff0821,0),turn:[light(0xff8516,0),light(0xff8516,0)]}
 if(avant)for(const m of lamps.turn)m.color.set(0x18161a)
 const axle=wheels(car)
 // Concentrate sections near the edges of the four wheel openings.
 const stations=[]
 for(let i=0;i<=172;i++)stations.push(mix(-2.464,2.464,i/172))
 for(const z of [-1.501,1.501])for(let i=0;i<=46;i++)stations.push(z+.419*cos(i*PI/46))
 stations.sort((a,b)=>a-b)
 const top=(u,v)=>{
  const z=mix(-2.464,2.464,v),x=2*u-1
  const shoulder=.049*Math.exp(-((abs(x)-.85)**2)/.008)*sat((-z-.59)/.6)*sat((z+2.464)/.63)
  const y=belt(z)+.014*(1-x*x)+shoulder
  return [x*(wid(z)-.078),y,z]
 }
 patch(skin,paint,38,32,(u,v)=>top(u,v*(1.241+.18*(2*u-1)**2)/4.928))
 patch(skin,paint,38,24,(u,v)=>top(u,1-v*(.418+.218*(2*u-1)**2)/4.928))
 for(const s of [-1,1]){
  patch(skin,paint,stations.length-1,27,(u,v)=>{
   const z=stations[Math.round(u*(stations.length-1))],y=mix(arch(z),belt(z),v)
   return [s*sideAt(z,y),y,z]
  })
  const line=(y,z0,z1,m,r,dx=0)=>cord(skin,m,Array.from({length:35},(_,i)=>{
   const z=mix(z0,z1,i/34),Y=typeof y==='function'?y(z):y
   return [s*(sideAt(z,Y)+dx),Y,z]
  }),r,54)
  if(avant)for(const z of [-1.475,1.475]){
   // Inboard wheel-well liner and the shadows behind the tyres.
   block(skin,shade,s*.535,.427,z,.212,.56,.905,.036)
   block(skin,shade,s*.681,.264,z,.24,.209,.917,.029)
   mesh(skin,new T.CylinderGeometry(.379,.379,.226,56),shade,s*.54,.38,z,0,0,PI/2)
  }
  line(.193,-1.052,1.05,shade,.039,-.005)
  line(.254,-1.04,1.041,piano,.044,-.026)
  line(.293,-1.022,1.017,chrome,.005)
  line(z=>belt(z)-.155,-1.837,2.283,chrome,.0028,-.002)
  for(const z of [-1.501,1.501]){
   const arc=Array.from({length:37},(_,j)=>{
    const t=j*PI/36,Z=z+.419*cos(t),Y=.372+.421*sin(t)
    return [s*(sideAt(Z,Y)-.006),Y,Z]
   })
   cord(skin,paint,arc,.011,56)
   patch(skin,shade,36,1,(u,v)=>{
    const [x,y,z]=arc[Math.round(u*36)]
    return [x-s*.194*v,y-.006,z]
   })
  }
  for(const z of [-.996,.149,1.056]){
   const pts=Array.from({length:14},(_,j)=>{
    const u=j/13,Z=z+.055*sin(u*PI)+(z>1?.109*u:0),y=mix(z>1?.572:.292,belt(Z),u)
    return [s*(sideAt(Z,y)+.001),y,Z]
   })
   cord(skin,shade,pts,.0024,18)
  }
  for(const z of [-.047,.941]){
   const y=belt(z)-.119
   block(skin,piano,s*sideAt(z,y),y,z,.009,.037,.162,.005)
   block(skin,paint,s*(sideAt(z,y)+.004),y,z,.012,.027,.154,.005)
  }
  // Slim virtual side-camera arms and their outboard lenses.
  cord(skin,piano,[[s*.852,.961,-.835],[s*.934,1.024,-.855],[s*1.037,1.035,-.89]],.023,12)
  block(skin,paint,s*1.027,1.048,-.909,.083,.045,.171,.018)
  block(skin,shade,s*1.027,1.027,-.897,.08,.033,.154,.014)
  mesh(skin,new T.CylinderGeometry(.011,.011,.014,16),glass,s*1.026,1.032,-.814,PI/2)
 }
 block(skin,shade,0,.15,0,1.51,.06,4.234)
 const {pane,wind}=avant?estate(canopy,paint,lamps):fastback()
 function fastback(){
 // The fastback has separate roof, glazing and continuous belt mouldings.
 function roof(u,v){
  const z=mix(-.391,.871,v),x=2*u-1
  return [x*(.656-.049*v),1.467-.038*x*x-.047*((z-.143)/.68)**2,z]
 }
 patch(canopy,piano,30,30,roof)
 const wind=(u,v)=>{
  const x=2*u-1,edge=roof(u,0)
  return [mix(x*.839,edge[0],v),mix(.959-.022*x*x,edge[1],v)+.03*sin(v*PI),
   mix(-1.309+.191*x*x,edge[2],v)-.044*sin(v*PI)]
 }
 const pane=grid(40,20,wind)
 mesh(canopy,pane,screenGlass).castShadow=false
 const back=(u,v)=>{
  const x=2*u-1,a=roof(u,1)
  return [mix(a[0],x*.774,v),mix(a[1],1.082-.017*x*x,v)+.013*sin(PI*v),mix(.871,2.14-.192*x*x,v)]
 }
 patch(canopy,rearGlass,30,16,back).castShadow=false
 for(const s of [-1,1]){
  const u=s>0?1:0
  function high(t){
   if(t<.263)return wind(u,t/.263)
   if(t<.683)return roof(u,(t-.263)/.42)
   return back(u,(t-.683)/.317)
  }
  const along=(t,v)=>{
   const [x,y,z]=high(t)
   return [mix(s*(wid(z)-.074),x,v)+s*.017*sin(v*PI),mix(belt(z)-.014,y,v),z]
  }
  patch(canopy,doorGlass,80,10,along).castShadow=false
  patch(canopy,paint,26,12,(u,v)=>{
   const p=along(.787+.213*u-.097*v*(1-u),v)
   p[0]+=s*(.011+.005*sin(PI*v))
   return p
  })
  for(const t of [.4,.712]){
   patch(canopy,piano,7,9,(u,v)=>{const a=along(t+.046*u+.019*v,v);a[0]+=s*.005;return a})
  }
  const path=(v,d=0)=>Array.from({length:51},(_,i)=>{const a=along(i/50,v);a[0]+=s*d;return a})
  cord(canopy,paint,path(1),.033,74)
  cord(canopy,piano,path(.056,.006),.022,78)
  cord(canopy,chrome,path(.079,.022),.005,78)
  cord(canopy,paint,path(0),.021,78)
 }
 return {pane,wind}
 }
 // Closing panels, contrasting lower valances and split optical blocks.
 for(const s of [-1,1]){
  patch(skin,paint,48,18,(u,v)=>{
   const z=s*2.464,y=mix(.16,belt(z)+.014*(1-(2*u-1)**2),v)
   const x=(2*u-1)*sideAt(z,y)
   const cut=s<0?0:Math.pow(1-Math.pow(Math.abs(2*u-1),5),2)*Math.sin(v*PI)*
    (.071*Math.exp(-((y-.51)**2)/.022)+.026*Math.exp(-((y-.691)**2)/.008))
   return [x,y,z-cut]
  })
  if(avant)estateTrim(skin,lamps,paint,s)
  else{
  // Wrap the rear centre onto the flanks, with a continuous red graphic.
  const tail=(x,y,d=0)=>[x,y,2.467-.274*pow(abs(x),11)+d]
  const across=(m,y,d,r)=>cord(skin,m,Array.from({length:27},(_,j)=>tail(s*.87*j/26,y+.051*(j/26)**6,d)),r,45)
  across(piano,.856,-.036,.058)
  across(lens,.853,.001,.025)
  across(lamps.rear,.853,.033,.007)
  across(paint,1.023,-.026,.041)
  across(piano,.994,.009,.008)
  across(chrome,.276,.022,.005)
  const shut=[[.701,.833,2.453],[.66,.745,2.461],[.613,.45,2.462],[.54,.399,2.456],[.36,.389,2.433],[.01,.386,2.43]]
  cord(skin,piano,shut.map(([x,y,z])=>[x*s,y,z]),.0032,30)
  const lip=[[.48,.823,2.466],[.435,.757,2.467],[.355,.705,2.458],[.145,.688,2.436],[0,.688,2.436]]
  cord(skin,chrome,lip.map(([x,y,z])=>[s*x,y,z]),.006,26)
  across(shade,.232,-.056,.094)
  for(let i=0;i<11;i++){
   const t=i/10,x=s*(.448+.354*t)
   const [X,Y,Z]=tail(x,.849+.041*t,-.012)
   block(skin,lens,X,Y,Z,.052,.109,.081,.013,0,s*.209,-s*.26)
   block(skin,lamps.stop,X,Y+.008,Z+.045,.021,.062,.007,.003,0,s*.209,-s*.38)
   block(skin,lamps.rear,X,Y+.031,Z+.049,.023,.013,.008,.003,0,s*.209,-s*.38)
  }
  block(skin,lamps.turn[s>0?1:0],s*.647,.802,2.478,.224,.011,.014,.004,0,s*.187)
  block(skin,shade,s*.708,.322,2.428,.236,.153,.062,.024,0,s*.29)
  block(skin,lens,s*.701,.371,2.461,.207,.019,.016,.005,0,s*.29)
  }
  const face=[[-.043,.252],[.463,.245],[.592,.398],[.513,.606],[.391,.641],[-.043,.64]]
  const front=(p,m,z,b)=>solid(skin,m,p.map(([x,y])=>[x*s,y]),.023,b,0,0,z)
  front(face,piano,-2.477,.008)
  front(face.map(([x,y])=>[x*.948,.437+(y-.442)*.901]),paint,-2.492,.005)
  if(avant)continue
  front([[.507,.224],[.751,.274],[.826,.456],[.806,.621],[.565,.602],[.63,.379]],piano,-2.443,.011)
  block(skin,glass,s*.706,.51,-2.431,.187,.116,.067,.022,0,-s*.32)
  block(skin,lamps.head,s*.705,.529,-2.469,.132,.026,.008,.005,0,-s*.32)
  const points=Array.from({length:17},(_,j)=>{const t=j/16;return [s*(.477+.388*t),.691+.051*t+.036*t*t,-2.422+.181*t*t]})
  cord(skin,piano,points,.039,24)
  cord(skin,lamps.head,points.map(([x,y,z])=>[x,y+.012,z-.039]),.007,24)
  for(let i=2;i<16;i++){
   const [x,y,z]=points[i]
   block(skin,lamps.turn[s>0?1:0],x,y-.005,z-.039,.015,.013,.008,.002,0,-s*.394,s*.314)
  }
 }
 for(let j=0;j<5;j++)for(let i=-9;i<=9;i++){
  const x=.052*i+.018*(j%2)
  if(j===4&&abs(x)<.151)continue
  block(skin,physicalInset,x,.307+.057*j,-2.497,.023,.009,.006)
 }
 if(!avant)block(skin,piano,0,.199,-2.404,1.541,.099,.156,.033)
 block(skin,shade,0,.514,2.42,.563,.141,.029,.008)
 for(let j=-3;j<=3;j++)block(skin,piano,.12*j,.194,2.45,.021,.081,.105,.006,.39)
 block(skin,piano,0,.622,2.397,.28,.022,.06,.008)
 block(skin,glass,0,.613,2.434,.057,.024,.021,.006)
 mesh(skin,new T.PlaneGeometry(.516,.111),plate(616),0,.514,2.438)
 mesh(skin,new T.PlaneGeometry(.516,.111),plate(616),0,.381,-2.508,0,PI)
 rings(skin,shade,0,.594,-2.501,.037,PI)
 rings(skin,bright,0,avant?.9:.94,avant?2.492:2.469,.032)
 const badge=textureBadge(avant)
 mesh(skin,new T.PlaneGeometry(.245,.061),badge,-.517,.683,2.468)
 if(!avant)block(canopy,lamps.stop,0,1.343,.959,.62,.013,.021,.006)
 // Fit the completed end trim and plates within the published overall length.
 let nose=0,tail=0
 for(const o of skin.children){
  o.updateMatrix()
  const pts=o.geometry.attributes.position,p=new T.Vector3()
  for(let i=0;i<pts.count;i++){
   const z=p.fromBufferAttribute(pts,i).applyMatrix4(o.matrix).z
   nose=Math.min(nose,z);tail=Math.max(tail,z)
  }
 }
 const scale=4.928/(tail-nose),dz=-(tail+nose)*scale*.5
 if(avant&&(Math.abs(dz)>.055||Math.abs(scale-1)>.035))throw Error('Trim projects outside vehicle envelope')
 skin.scale.z=scale;skin.position.z=dz
 // A small correction keeps windscreen, roof and side trim on the same datum.
 canopy.scale.z=scale;canopy.position.z=dz
 batch(skin);batch(canopy)
 contact(car,0,0,3.54,6.21)
 return {skin,canopy,axle,lamps,wind,pane,scale,dz}
}
const physicalInset=physical(0x62707d,.344,.63)
function textureBadge(avant){
 const c=document.createElement('canvas');c.width=512;c.height=128
 const ctx=c.getContext('2d');ctx.fillStyle=avant?'#d7e3ed':'#252b30';ctx.font='600 74px Arial';ctx.fillText('A6',14,88)
 ctx.font='italic 52px Arial';ctx.fillText('e-tron',174,88)
 const t=new T.CanvasTexture(c);t.colorSpace=T.SRGBColorSpace
 return new T.MeshBasicMaterial({map:t,alphaTest:.5})
}
