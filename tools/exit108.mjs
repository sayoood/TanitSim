import {readFileSync,writeFileSync} from 'node:fs'
import {beginTrip} from '../src/navigator.js'
import {zc,hub,rotate,splitterHulls,edge} from '../src/round.js'
import {dimensions} from '../src/catalog.js'
import assert from 'node:assert/strict'
const get=name=>JSON.parse(readFileSync('evidence/'+name+'.json'))
const trip=beginTrip(2,12,'pilot',{egoModel:'q4',curbMode:'profile',refeMode:'feedback'}).trip
const f=x=>+x.toFixed(5),xy=p=>[f(p.x),f(p.z-zc)]
const geo={w:dimensions.q4[0],l:dimensions.q4[2],inner:hub.inner,outer:hub.outer,
 path:trip.path.filter(p=>p.m>106).map(xy),arms:[]}
for(let arm=0;arm<4;arm++){
 const side=Array.from({length:161},(_,i)=>hub.minZ+i*(52-hub.minZ)/160)
 const sideAt=(d,f)=>xy(rotate(arm,f*edge(d),d))
 geo.arms.push({shape:[...side.map(d=>sideAt(d,1)),...side.reverse().map(d=>sideAt(d,-1))],
  islands:splitterHulls.map(poly=>poly.map(([x,z])=>xy(rotate(arm,x,z))))})
}
const variants=[
 ['mill-installed','Camera and speed assist · new mill'],
 ['paint-installed','Camera and speed assist'],['vision-installed','Camera only'],['preview-stage','Speed assist only'],
 ['both-stage','Heading and exit cue'],['cue-installed','Exit cue only'],['yaw-installed','Heading only'],
 ['raw','Standard REFe'],['assisted','Route steering and speed assist']
]
const basic=process.argv.includes('--preview')
const series=[]
for(const [id,title] of variants){
 if(basic&&['mill-installed','vision-installed','cue-installed','yaw-installed'].includes(id))continue
 const old=['raw','assisted'].includes(id)
 const pair=get(old?'review107-'+id:'review108-'+id)
 const runs=pair.map(test=>{
  const source=(old?'drive107-installed-':'drive108-'+id+'-')+test.name+(id==='assisted'?'-continuous':'')
  const d=get(source)
  assert.equal(d.rows.length,test.count)
  const data=d.rows.map((r,i)=>{
   const p=i?d.rows[i-1].states.at(-1):d.initial,a=r.answer
   const cmd=a.steer,sensor=Math.abs((a.prePaintSteer??cmd)-cmd)>1e-7
   return [...xy(p),f(p.h),f(p.v*3.6),f(p.error),f(a.arcSteer??cmd),f(cmd),r.navigation.command,
    sensor?1:0,a.temporal?.applied?1:0,f(p.remaining)]
  })
  const e=d.rows.at(-1).states.at(-1)
  data.push([...xy(e),f(e.h),f(e.v*3.6),f(e.error),null,null,'end',0,0,f(e.remaining)])
  return {source,seconds:test.seconds,peak:test.peak,throttle:test.adjustments??0,camera:test.camera?.used??0,
   label:d.end.impact?.event??({reached:'Crossed goal',blocked:'Stopped',offRoute:'Off route',driving:'Test limit'}[d.end.status]??d.end.status),
   success:d.end.status==='reached',data}
 })
 series.push({id,title,runs})
}
const template=readFileSync('tools/exit108.html','utf8')
writeFileSync('docs/exit108.html',template.replace('/*STUDY*/null',()=>JSON.stringify({geo,series}).replaceAll('<','\\u003c')))
console.log(series.map(q=>q.title))
