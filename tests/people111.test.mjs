import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync,readdirSync,statSync} from 'node:fs'
import {plan,advance,cycleLength,hash,bodyFor,TAU,crossingPace,groupSlot,clipFor,info} from '../src/gaits.js'
import {cast,castFor,byKey} from '../src/people-cast.js'
import {clips} from '../src/people-clips.js'
const body=bodyFor(1.78,'m','neutral')
test('plan is deterministic and pure',()=>{
 const a={id:7,v:1.3,stride:12.3,gait:true,walk:1,t:4.2,mode:'walk'}
 const x=JSON.stringify(plan(a,body,{layers:[]})),y=JSON.stringify(plan({...a},body,{layers:[]}))
 assert.equal(x,y)
 for(const l of plan(a,body,{layers:[]}).layers)assert.ok(clips[l.clip],l.clip)
})
test('walk phase is continuous and driven by distance',()=>{
 let stride=0,prev=null;const dt=1/60,v=1.4
 for(let i=0;i<600;i++){
  stride=advance(stride,v,dt,body)
  const p=plan({id:3,v,stride,gait:true,walk:1,t:i*dt},body,{layers:[]}).phase
  if(prev!=null){const d=((p-prev+1.5)%1)-.5;assert.ok(d>0&&d<.03,'step '+d)}
  prev=p
 }
 // one cycle covers cycleLength metres
 assert.ok(Math.abs(stride/TAU*cycleLength(v,body)-v*10)<1e-6)
})
test('foot speed matches ground speed by construction of the blend',()=>{
 for(const v of [.6,1,1.4,2,3,4.5]){const D=cycleLength(v,body);assert.ok(D>.7&&D<4.5,v+':'+D)}
 assert.ok(cycleLength(3,body)>cycleLength(1.4,body))
})
test('no two people walk in phase',()=>{
 const ph=[...Array(40).keys()].map(i=>plan({id:i,v:1.4,stride:5,gait:true,walk:1,t:0},body,{layers:[]}).phase)
 const s=new Set(ph.map(p=>Math.round(p*20)));assert.ok(s.size>=14,'distinct phases '+s.size)
})
test('weights sum to one and idle fades in when still',()=>{
 for(const v of [0,.2,.5,1,2,3]){
  const L=plan({id:1,v,stride:0,t:3,mode:'walk'},body,{layers:[]}).layers.filter(l=>!l.mask)
  assert.ok(Math.abs(L.reduce((a,l)=>a+l.w,0)-1)<1e-9,'v '+v)
 }
 const idle=plan({id:1,v:0,t:3,mode:'wait'},body,{layers:[]})
 assert.ok(idle.layers.every(l=>/idle/.test(l.clip)))
})
test('falls blend from the gait and then hold',()=>{
 const f0=plan({id:1,v:1.4,stride:3,gait:true,walk:1,mode:'fall',fallT:0,dir:1},body,{layers:[]})
 assert.ok(f0.layers.some(l=>/^walk/.test(l.clip)))
 const f1=plan({id:1,v:0,mode:'fall',fallT:.5,dir:-1},body,{layers:[]})
 assert.equal(f1.layers.length,1);assert.match(f1.layers[0].clip,/fallFwd/)
 assert.match(plan({id:1,mode:'lying',t:2,dir:1},body,{layers:[]}).layers[0].clip,/lyingBack/)
})
test('required clips exist for both sexes',()=>{
 for(const n of ['walk','walkBrisk','walkSlow','walkOld','jog','run','idleWait','idleLook','idlePhone','idleTalk','wave','hail','sit','walkStart','walkStop'])
  for(const s of 'mf')assert.ok(clips[n+'.'+s],n+'.'+s)
 for(const n of ['fallBack','fallFwd','lyingBack','lyingFwd'])assert.ok(clips[n])
 assert.ok(Object.keys(clips).filter(k=>/^walk/.test(k)&&clips[k].loop).length>=10)
})
test('castFor is varied, deterministic and region aware',()=>{
 const pick=(r)=>[...Array(300).keys()].map(i=>castFor(i,5,r))
 const eu=pick('eu'),cn=pick('cn'),us=pick('us')
 assert.deepEqual(eu.map(c=>c.key),pick('eu').map(c=>c.key))
 assert.ok(new Set(eu.map(c=>c.key)).size>=15)
 const share=(L,look)=>L.filter(c=>c.look===look).length/L.length
 assert.ok(share(cn,'eastasian')>.6&&share(eu,'eastasian')<.25)
 assert.ok(share(us,'african')>.04)
 assert.ok(eu.some(c=>c.age<14)&&eu.some(c=>c.age>60))
 assert.ok(eu.every(c=>c.roles.includes('ped')))
 assert.equal(castFor(3,0,'eu','police').roles[0],'police')
 assert.ok(cast.length>=28&&new Set(cast.map(c=>c.sex)).size===2)
})
test('shipped assets stay within budget and every cast member has a file',()=>{
 let total=0
 for(const c of cast){const f=new URL('../public/person-'+c.key+'.glb',import.meta.url),s=statSync(f).size;assert.ok(s<=2*1024*1024,c.key+' '+s);total+=s}
 for(const f of readdirSync(new URL('../public/',import.meta.url)).filter(n=>/^people-motion/.test(n)))total+=statSync(new URL('../public/'+f,import.meta.url)).size
 assert.ok(total<=50*1024*1024,'total '+total)
})
test('no wall clock or random numbers in the pure modules',()=>{
 for(const f of ['gaits.js','people-cast.js','people.js','riders.js']){
  const s=readFileSync(new URL('../src/'+f,import.meta.url),'utf8')
  assert.ok(!/Math\.random|Date\.now|performance\.now/.test(s),f)
 }
})
test('crossing helpers',()=>{
 assert.equal(crossingPace({id:1},20).factor,1)
 assert.ok(crossingPace({id:1},3).factor>=1||crossingPace({id:1},3).wait)
 const g=[0,1,2].map(i=>groupSlot(9,3,i).offset);assert.ok(Math.abs(g[0]+g[2])<1e-9&&g[1]===0)
})
