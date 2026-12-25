// Orthographic engineering view. All plan outlines are in the same X/Z frame.
import {slices} from '../src/contact.js'
import {market} from '../src/q4-market.js'
import {hubs} from '../src/q4-profile.js'
import {cornerOutline} from '../src/corner.js'
import {dimensions} from '../src/catalog.js'
import {readFile,writeFile} from 'node:fs/promises'
import {chromium} from 'playwright-core'
import assert from 'node:assert/strict'
const a=JSON.parse(await readFile('evidence/market-footprint.json')).updated
const p={...a.traces[1].end,model:'q4'}
assert.equal(a.oldTick,p.tick)
const wheels=slices(p,p.steer,'market',{hubs,market}).slice(1)
const body=slices(p,p.steer,'full')[0],corner=cornerOutline().map(([x,z])=>[x,z+92])
const [w,,l]=dimensions.q4,c=Math.cos(p.h),s=Math.sin(p.h)
const at=(u,v)=>[p.x+u*c-v*s,p.z+u*s+v*c]
const box=[at(-w/2,-l/2),at(w/2,-l/2),at(w/2,l/2),at(-w/2,l/2)]
let best=Infinity,pair
for(const [v,e] of [[wheels[3],corner],[corner,wheels[3]]])for(const [x,z] of v){
 for(let i=0,j=e.length-1;i<e.length;j=i++){
  const [u,k]=e[j],dx=e[i][0]-u,dz=e[i][1]-k
  const t=Math.max(0,Math.min(1,((x-u)*dx+(z-k)*dz)/(dx*dx+dz*dz)))
  const b=[u+t*dx,k+t*dz],d=Math.hypot(x-b[0],z-b[1])
  if(d<best){best=d;pair=[[x,z],b];if(v===corner)pair.reverse()}
 }
}
assert.ok(Math.abs(best*1000-a.gapAtRejectedPose.mm)<1e-8)
const white='#f4f8fc',teal='#53e2bd',amber='#ffba70',soft='#aac1d2'
let svg='<svg xmlns="http://www.w3.org/2000/svg" width="1440" height="814" viewBox="0 0 1440 814"><rect width="1440" height="814" fill="#0d1924"/><g font-family="Segoe UI, sans-serif">'
function text(x,y,label,size=21,color=white,weight=500){
 svg+='<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" font-weight="'+weight+'">'+label+'</text>'
}
function line(a,b,color=soft,width=2,dash=''){
 svg+='<line x1="'+a[0]+'" y1="'+a[1]+'" x2="'+b[0]+'" y2="'+b[1]+'" stroke="'+color+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
}
function dot([x,y],r,t){svg+='<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+t+'"/>'}
text(44,45,'TANIWORLD    /    MARKET    /    Q4 e-tron',19,teal,650)
text(44,99,'Why the body box stopped the turn',40,white,650)
text(1108,47,'RECORDED CONTROLS',17,soft,600)
text(1108,88,'Tick '+p.tick+'    /    '+(p.tick/60).toFixed(2)+' s',24,white,600)
for(const detail of [false,true]){
 const left=detail?851:44,W=detail?545:788,H=503,top=143
 const cx=detail?(pair[0][0]+pair[1][0])/2:p.x,cz=detail?(pair[0][1]+pair[1][1])/2:p.z
 const scale=detail?5800:111
 const map=([x,z])=>[left+W/2+(x-cx)*scale,top+H/2+(z-cz)*scale]
 const shape=(points,fill,stroke,width=2,dash='')=>{
  svg+='<polygon points="'+points.map(map).map(a=>a.map(v=>v.toFixed(2)).join(',')).join(' ')+'" fill="'+fill+'" stroke="'+stroke+'" stroke-width="'+width+'" stroke-dasharray="'+dash+'"/>'
 }
 const id=detail?'zoom':'plan'
 const rect='<rect x="'+left+'" y="'+top+'" width="'+W+'" height="'+H+'" rx="10" fill="#172b3b"/>'
 svg+='<clipPath id="'+id+'">'+rect+'</clipPath><g clip-path="url(#'+id+')">'+rect
 const step=detail?.01:.5
 for(let j=-10;j<=10;j++){
  const [x,y]=map([cx+j*step,cz+j*step])
  line([x,top],[x,top+H],'#253b4c',1)
  line([left,y],[left+W,y],'#253b4c',1)
 }
 shape(corner,'#475865','#b6c1ca')
 if(!detail){
  shape(body,'#254557','#86acc0')
  shape(box,'none',amber,2.4,'9 6')
  dot(map(box[2]),6,amber)
  const tip=map(at(0,-.8))
  line(map(at(0,.82)),tip,white,3)
  line(map(at(-.14,-.5)),tip,white,3)
  line(map(at(.14,-.5)),tip,white,3)
 }
 for(const tire of wheels)shape(tire,'#1f806d',teal,2.2)
 if(detail){
  const [u,v]=pair.map(map)
  line(u,v,white,2.5)
  dot(u,5,white);dot(v,5,white)
  text(left+26,top+48,'Rear right tire',23,white,650)
  text(left+338,top+H-29,'Paving edge',21,white,600)
 }else{
  const [x,y]=map(pair[0])
  dot([x,y],4,white)
  line([x,y],[x+56,y+54],white,1.7)
  line([x+56,y+54],[x+128,y+54],white,1.7)
  text(x+140,y+61,'Detail at right',18,white,650)
  text(left+23,top+41,'Overhead view',20,soft,600)
  line([left+25,top+H-29],[left+25+scale,top+H-29],white,3)
  text(left+25,top+H-43,'1 m',17)
 }
 svg+='</g>'
}
text(44,691,'Body box',21,amber,650)
text(171,691,'Body outline',21,'#99c2da',650)
text(348,691,'Tire footprints below 151 mm',21,teal,650)
text(852,691,(best*1000).toFixed(2)+' mm clearance',26,teal,650)
text(1192,691,'10 mm grid',19,soft)
line([44,718],[1396,718],'#314b60',1)
text(44,758,'The rear corner of the box crossed the old boundary by '+((box[2][0]-9.785)*1000).toFixed(2)+' mm. The tire cleared the rounded edge.',22)
text(44,790,'The smallest modeled gap was '+a.traces[1].minimum.mm.toFixed(2)+' mm at tick '+a.traces[1].minimum.tick+'. The calculation uses the maximum height across the dropped curb.',19,soft)
svg+='</g></svg>'
await writeFile('evidence/market-footprint.svg',svg)
const browser=await chromium.launch({channel:'chrome',headless:true,args:['--disable-gpu']})
try{
 const page=await browser.newPage({viewport:{width:1440,height:814}})
 await page.setContent('<style>body{margin:0}</style>'+svg)
 await page.screenshot({path:'evidence/market-footprint.png'})
}finally{await browser.close()}
