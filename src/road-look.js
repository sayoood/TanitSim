// Which wearing course lies on which road of the second world, build 0.120.
// 0: the one asphalt of all builds before. 1..8: the tiles of site-road.jpg,
// made by tools/roads120.py. Only the look changes. Grip stays that of asphalt.
export const LOOKS=['plain','sma','smaold','porous','concrete','chip','fresh','town','farm']
const id=n=>LOOKS.indexOf(n)
const hash=s=>{let h=2166136261;for(const c of s)h=Math.imul(h^c.charCodeAt(0),16777619);h^=h>>>13;h=Math.imul(h,0x5bd1e995);return ((h^h>>>15)>>>0)/4294967296}
const pick=(u,rows)=>{let n=0;for(const [,w] of rows)n+=w;u*=n;for(const [k,w] of rows){u-=w;if(u<0)return id(k)}return id(rows[0][0])}
// Streets get their surface one name at a time: a street is paved in one go.
const mixes={
 de:[['town',4],['smaold',2],['sma',2],['fresh',1]],us:[['smaold',3],['town',2],['sma',1],['plain',1]],cn:[['sma',3],['fresh',1],['smaold',2]],
 works:[['sma',3],['fresh',1],['smaold',1]],ncap:[['sma',1]],rural:[['chip',3],['smaold',2],['sma',1],['farm',1]],single:[['farm',3],['chip',2]],service:[['smaold',1]]
}
export function roadLook(r){
 if(r.look!=null)return r.look
 const base=r.material&&r.material!=='asphalt',name=r.name??''
 let k=0
 if(!base&&!r.trail){
  const A9=/^A (9[01]) (east|west|north|south) (\d+)/.exec(name)
  if(A9){
   // Motorway contracts of several kilometres: concrete, new asphalt, low-noise asphalt near the villages, old asphalt.
   const n=+A9[3],way=A9[2]
   k=id({east:n<4?'sma':n<9?'concrete':n<11?'porous':'smaold',west:n<5?'smaold':n<8?'sma':'concrete',north:n<5?'porous':n<10?'smaold':'sma',south:n<4?'sma':n<8?'smaold':'porous'}[way])
  }else if(/^Ring (outer|inner)/.test(name)){const n=parseInt(/\d+/.exec(name));k=id(/outer/.test(name)?(n<4?'sma':n<7?'plain':'smaold'):(n<3?'smaold':n<6?'sma':'porous'))}
  else if(r.type?.[0]?.type==='motorway'&&r.district==='ring')k=pick(hash(name),[['sma',2],['smaold',2]])
  else if(r.single)k=pick(hash(name),mixes.single)
  else if(/^Kreisel/.test(name))k=id('sma')
  else if(r.type?.[0]?.type==='rural')k=pick(hash(name),mixes[r.district==='ncap'?'ncap':'rural'])
  else k=pick(hash(name),mixes[r.district]??[['plain',1]])
 }
 return r.look=k
}
// A junction carries the surface of its fastest arm.
export const junctionLook=j=>{const a=j.shape.arms.map(a=>a.road).filter(r=>!r.material||r.material==='asphalt'),v=r=>r.type?.[0]?.speed??0;return a.length?roadLook(a.reduce((p,q)=>v(q)>v(p)?q:p)):0}
// Colour, contrast, roughness, relief, wheel tracks (+ lighter), share of old stains and cracks, gain far away.
const rows=[
 [[.0720,.0715,.0700],.80,.80,1.5,.10,.75,1.088],[[.1270,.1235,.1150],.95,.74,1.0,-.05,1.,1.033],[[.0540,.0540,.0535],.85,.92,2.0,.10,.55,1.088],[[.1960,.1880,.1730],1.0,.86,.9,-.20,.45,1.020],
 [[.1420,.1330,.1230],1.0,.90,1.8,-.10,.85,1.041],[[.0340,.0337,.0335],.45,.60,.9,.16,.25,1.050],[[.1180,.1125,.1040],1.0,.84,1.1,-.08,1.,1.027],[[.1500,.1330,.1090],1.0,.92,1.4,-.10,.9,1.025]
]
const f=v=>Number(v).toFixed(4),table=(name,type,n,g)=>`const ${type} ${name}[8]=${type}[8](${rows.map(g).join(',')});\n`
export const lookGLSL=table('roadTone','vec3',0,r=>`vec3(${r[0].map(f)})`)+table('roadGain','float',1,r=>f(r[1]))+table('roadRough','float',2,r=>f(r[2]))+table('roadBump','float',3,r=>f(r[3]))+table('roadTrack','float',4,r=>f(r[4]))+table('roadOld','float',5,r=>f(r[5]))+table('roadFar','float',6,r=>f(r[6]))+`
   float roadL(vec2 p,int q){vec4 t=texture(surfaceSet,vec3(p,float(5+(q>>2))));int c=q&3;return c==0?t.r:c==1?t.g:c==2?t.b:t.a;}
`
