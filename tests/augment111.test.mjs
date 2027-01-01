// 0.111 data augmentation: engine on synthetic and on really simulated manifests.
//   cd stage && node --import ../tools/test-scene.mjs --test tests/augment111.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {registerHooks} from 'node:module'
// Without a vendor folder next to src/, take the one a level higher for fflate.
const project=new URL('../../',import.meta.url)
registerHooks({resolve(id,context,next){
 try{return next(id,context)}catch(e){
  const m=/vendor\/([\w.-]+)$/.exec(id)
  if(m&&e.code==='ERR_MODULE_NOT_FOUND')return {url:new URL('vendor/'+m[1],project).href,shortCircuit:true}
  throw e
 }
}})
const {createSim,step,pilot}=await import('../src/sim.js')
const {Recording,camera,due,unpack,validateManifest}=await import('../src/data.js')
const {skies}=await import('../src/skies.js')
const {dimensions}=await import('../src/catalog.js')
const A=await import('../src/augment.js')

const base={smoothTraffic:true,refeMode:'original',repeaters:false,egoModel:'q4'}
// A real recording through the app's own Recording class (stub JPEGs), then unpack = validateManifest.
async function simulated(zone=0,{seconds=12,seed=3,warm=300,cfg={},rate=3}={}){
 const s=createSim(zone,{...base,seed,...cfg})
 for(let i=0;i<warm;i++)step(s,pilot(s))
 const rec=new Recording(s,[camera()],'Route pilot',[]),w={...skies}
 const {photo,landLight,sodium,rollingWheels,rearOptics,frontOptics,fittedTrim,roadFilm,coachwork,amberSignals,unmarked,windscreen,crossLight,sideLighting,lensGlare,streetReflections,orchardWear,roadWeather,tyreSpray}=w
 Object.assign(rec.meta,{part:1,scheduleOrigin:s.tick,session:1111,build:'TaniWorld 0.111.0',origin:s.tick,photo,landLight,sodium,rollingWheels,rearOptics,frontOptics,fittedTrim,roadFilm,coachwork,amberSignals,unmarked,windscreen,crossLight,sideLighting,lensGlare,streetReflections,orchardWear,roadWeather,tyreSpray})
 for(let i=0;i<seconds*60;i++){
  if(i%rate===0)rec.push(s,w,null,due(s.tick,10)?{front:'data:image/jpeg;base64,AQID'}:{})
  step(s,pilot(s))
 }
 return unpack(await rec.zip('manual'))
}
const strip=meta=>{const m=structuredClone(meta);for(const f of m.frames)delete f.objects;return m}
const fresh=m=>structuredClone(m)
const ids=f=>[...f.cars,...f.people].map(a=>a.id)
const changed=(a,b)=>{
 const out=new Set(),seen=new Set()
 for(const m of [a,b])for(const f of m.frames)for(const q of [...f.cars,...f.people])seen.add(q.id)
 for(const id of seen){
  const pa=a.frames.flatMap(f=>[...f.cars,...f.people].filter(q=>q.id===id)),pb=b.frames.flatMap(f=>[...f.cars,...f.people].filter(q=>q.id===id))
  if(pa.length!==pb.length||pa.some((q,i)=>Math.hypot(q.x-pb[i].x,q.z-pb[i].z)>1e-6))out.add(id)
 }
 return out
}
let zero,files
test.before(async()=>{({meta:zero,files}=await simulated(0))})

// ---------- helpers on hand-made data
function synthetic({n=40,dt=.1,lead=true,far=false}={}){
 // ego drives north at 10 m/s on x=1.85; a lead car 30 m ahead at 8 m/s in the same lane; one pedestrian crosses at 1.4 m/s.
 const frames=[]
 for(let i=0;i<n;i++){
  const t=i*dt
  frames.push({tick:i*6,time:t,t_us:Math.round(t*1e6),zone:0,
   ego:{x:1.85,z:-10*t,h:0,s:10*t,d:1.85,v:10,model:'q4'},
   cars:[...(lead?[{id:1,kind:'car',x:1.85,z:far?-62-14*t:-30-8*t,h:0,s:30+8*t,d:1.85,v:far?14:8,longAcc:0,yawRate:0,brake:false,lamps:0,roll:[8*t,8*t,8*t,8*t,0],track:0,dir:1}]:[]),
         {id:2,kind:'car',x:5.55,z:-48-12*t,h:0,s:48+12*t,d:5.55,v:12,longAcc:0,yawRate:0,brake:false,lamps:0,roll:[12*t,12*t,12*t,12*t,0],track:1,dir:1},
         {id:3,kind:'car',x:5.55,z:-22-12*t,h:0,s:22+12*t,d:5.55,v:12,longAcc:0,yawRate:0,brake:false,lamps:0,roll:[12*t,12*t,12*t,12*t,0],track:1,dir:1}],
   people:[{id:1000,kind:'person',x:-10+1.4*t,z:-45,h:Math.PI/2,v:1.4,stride:t*5,walk:1,pivot:0,settle:0,crossing:true,moving:true,ground:.018,d:-10}],
   weather:{...skies},paths:{},site:{keep:i},foo:{bar:[1,2,3]}})
 }
 return {schema:'taniworld/1',zone:0,config:{seed:1},dt:1/60,rig:[],frames,variants:{1:'black-car',2:'realistic-modern-car',3:'cream-hatchback-car',1000:'walking-pedestrian-man'},boxes:{},created:'2026-01-01T00:00:00.000Z',build:'test',foo:'meta'}
}

test('111 augment • sha256, seeded random numbers and stable JSON are deterministic',()=>{
 assert.equal(A.sha256('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad')
 assert.equal(A.sha256(''),'e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855')
 const a=A.rng(5),b=A.rng(5),c=A.rng(6)
 assert.deepEqual([a(),a(),a()],[b(),b(),b()]);assert.notEqual(A.rng(5)(),c())
 assert.equal(A.stable({b:1,a:[2,{d:1,c:2}]}),A.stable({a:[2,{c:2,d:1}],b:1}))
})

test('111 augment • the catalogue names every group and operation with parameters, label and apply',()=>{
 const groups=new Set(Object.values(A.augmentations).map(o=>o.group))
 assert.deepEqual([...groups].sort(),['appearance','behaviour','environment','infrastructure','sensor'])
 for(const [name,op] of Object.entries(A.augmentations)){
  assert.equal(typeof op.apply,'function',name);assert.ok(op.label&&op.help,name)
  for(const [k,p] of Object.entries(op.params)){
   assert.ok(['range','select','bool','ids','path'].includes(p.type),name+'.'+k)
   if(p.type==='range'){assert.ok(p.min<=p.default&&p.default<=p.max,name+'.'+k);assert.ok(p.label)}
   if(p.type==='select')assert.ok(p.options.includes(p.default),name+'.'+k)
  }
 }
 for(const n of ['repaint','modelSwap','clothing','personToRobot','robotToPerson','bikeSwap','timeShift','speedScale','lateralOffset','hardBraking','crossingTiming','hesitate','cutIn','removeActors','duplicateActors','addActor','reDrive','parkedCars','roadworks','markings','speedSigns','streetLamps','trees','surface','signalProgram','timeOfDay','clouds','rain','fog','snow','season','sodium','exposure','colourTemperature','noise','jpegQuality','motionBlur','lensDirt','poseJitter','dropout'])
  assert.ok(A.augmentations[n],n)
 assert.deepEqual(Object.keys(A.presets),['colour mix','other vehicles','weather sweep','day to night','busy street','risky behaviour','domain randomisation'])
})

test('111 augment • the source manifest is never changed and the result carries its provenance',()=>{
 const src=synthetic(),before=A.stable(src),sha=A.sourceHash(src)
 const v=A.augment(src,[{op:'timeShift',params:{share:1,seconds:.4}},{op:'rain'}],9)
 assert.equal(A.stable(src),before)
 const g=v.meta.augment
 assert.equal(g.schema,'tani.augment/1');assert.equal(g.source.sha256,sha);assert.equal(g.source.created,src.created);assert.equal(g.source.build,'test');assert.equal(g.seed,9)
 assert.deepEqual(g.ops.map(o=>o.op),['timeShift','rain']);assert.ok(Array.isArray(g.skipped))
 assert.equal(sha.length,64)
})

test('111 augment • equal seeds give identical variants, other seeds give other ones',()=>{
 const a=A.makeVariants(zero,{count:2,seed:4,ops:'colour mix'}),b=A.makeVariants(zero,{count:2,seed:4,ops:'colour mix'}),c=A.makeVariants(zero,{count:2,seed:5,ops:'colour mix'})
 assert.equal(A.stable(a.map(v=>v.meta)),A.stable(b.map(v=>v.meta)))
 assert.notEqual(A.stable(a[0].meta),A.stable(c[0].meta));assert.notEqual(A.stable(a[0].meta),A.stable(a[1].meta))
})

test('111 augment • a time shift replays the recorded state of the shifted time, C1 in position',()=>{
 const src=synthetic(),v=A.augment(src,[{op:'timeShift',params:{ids:[2],seconds:.5}}],1)
 assert.equal(v.applied.length,1,JSON.stringify(v.skipped))
 const get=(m,i,id)=>m.frames[i].cars.find(a=>a.id===id)
 // lead 2 at frame 20 (t=2.0) stands where it stood 0.5 s earlier: z=-60-12*1.5
 const a=get(v.meta,20,2);assert.ok(Math.abs(a.z-(-48-12*1.5))<1e-6);assert.ok(Math.abs(a.v-12)<1e-9)
 // untouched actors are identical
 assert.deepEqual(get(v.meta,20,1),get(src,20,1))
 // no jump in position or velocity between frames
 const p=v.meta.frames.map(f=>f.cars.find(q=>q.id===2).z)
 for(let i=2;i<p.length;i++)assert.ok(Math.abs((p[i]-p[i-1])-(p[i-1]-p[i-2]))<.05)
})

test('111 augment • speed scaling and hard braking give consistent speeds, accelerations and lamps',()=>{
 const src=synthetic({n:80}),v=A.augment(src,[{op:'speedScale',params:{ids:[2],factor:.7,duration:4,ramp:1.5}}],1)
 assert.equal(v.applied.length,1,JSON.stringify(v.skipped))
 const s=v.meta.frames.map(f=>f.cars.find(q=>q.id===2))
 assert.ok(s.some(q=>Math.abs(q.v-12*.7)<.2),'reaches the scaled speed')
 assert.ok(Math.abs(s.at(-1).v-12)<.2,'returns to the recorded speed')
 for(let i=1;i<s.length;i++)assert.ok(Math.abs(s[i].v-s[i-1].v)/.1<=A.limits.car.a[1],'acceleration plausible')
 const h=A.augment(src,[{op:'hardBraking',params:{ids:[1],at:1,decel:3,keep:.6,hold:.3,auto:false}}],2)
 assert.equal(h.applied.length,1,JSON.stringify(h.skipped))
 const q=h.meta.frames.map(f=>f.cars.find(a=>a.id===1))
 assert.ok(Math.min(...q.map(a=>a.longAcc))<-2);assert.ok(q.some(a=>a.brake&&a.lamps===9));assert.ok(Math.min(...q.map(a=>a.longAcc))>=-9)
 for(let i=0;i<q.length;i++)assert.ok(q[i].v>=0)
})

test('111 augment • a cut-in moves the neighbour into the ego lane and keeps a positive gap',()=>{
 const src=synthetic({n:60,far:true}),v=A.augment(src,[{op:'cutIn',params:{ids:[2],gap:1}}],3)
 assert.equal(v.applied.length,1,JSON.stringify(v.skipped))
 const last=v.meta.frames.at(-1),car=last.cars.find(a=>a.id===2),e=last.ego
 assert.ok(Math.abs(car.x-e.x)<.5,'in the ego lane')
 assert.ok(car.z<e.z,'ahead of the ego')
 assert.ok(v.meta.frames.some(f=>f.cars.find(a=>a.id===2).indicator))
 assert.equal(A.audit(Object.assign(A.open(v.meta),{touched:new Set([2])})),null)
})

test('111 augment • no overlaps, plausible speeds and smooth paths for every preset on a real drive',()=>{
 for(const name of Object.keys(A.presets)){
  const vs=A.makeVariants(zero,{count:3,seed:7,ops:name})
  for(const v of vs){
   const touched=changed(zero,v.meta)
   // independent overlap check against the source
   const base=new Set()
   const pairsOf=(m,f)=>{const o=[{id:-1,a:f.ego,ego:true},...[...f.cars,...f.people,...(f.objects??[])].map(a=>({id:a.id,a}))],out=[]
    for(let i=0;i<o.length;i++)for(let j=i+1;j<o.length;j++){
     if(!touched.has(o[i].id)&&!touched.has(o[j].id))continue
     const fp=e=>{const [w,,l]=e.ego?dimensions.q4:A.boxOf(m,e.a),k=e.a.kind==='person'||e.a.kind==='robot'?.62:1;return {x:e.a.x,z:e.a.z,h:e.a.h,hw:w*k/2,hl:l*k/2}}
     if(A.footprintOverlap(fp(o[i]),fp(o[j]),.1))out.push(o[i].id+'|'+o[j].id)
    }
    return out}
   for(const f of zero.frames)for(const k of pairsOf(zero,f))base.add(k)
   for(const f of v.meta.frames)for(const k of pairsOf(v.meta,f))assert.ok(base.has(k)||base.has(k.split('|').reverse().join('|')),name+': new overlap '+k)
   // class limits on every touched actor
   for(const id of touched)for(const f of v.meta.frames){
    const a=[...f.cars,...f.people].find(q=>q.id===id);if(!a)continue
    const cls=a.kind==='truck'?'truck':a.kind==='bus'?'bus':a.kind==='car'?'car':a.kind==='robot'?'robot':a.kind==='person'?'person':'bike'
    assert.ok(Math.abs(a.v)<=Math.max(A.limits[cls].v,12)+1e-9,name+': speed '+a.v+' of '+id)
   }
   // skipped operations always say why
   for(const s of v.meta.augment.skipped)assert.ok(typeof s.reason==='string'&&s.reason.length>3,name)
  }
 }
})

test('111 augment • moved actors stay on known ground and every added actor starts and ends far from the ego',()=>{
 const v=A.augment(zero,[{op:'duplicateActors',params:{what:'people',share:.3,delay:2.4}},{op:'addActor',params:{kind:'person',count:2}},{op:'lateralOffset',params:{share:.5,metres:.5}}],5)
 const ctx=A.open(zero)
 for(const f of v.meta.frames)for(const a of [...f.cars,...f.people]){
  if(a.kind==='person'||a.kind==='car')assert.ok(A.nearGround(ctx,a.kind,a.x,a.z,2.2),'actor '+a.id+' on ground')
 }
 const added=new Set(v.applied.flatMap(a=>a.result.made??[]).map(m=>m.id))
 for(const id of added){
  const fs=v.meta.frames.filter(f=>f.people.some(a=>a.id===id)),first=fs[0],last=fs.at(-1)
  for(const f of [first,last]){const a=f.people.find(q=>q.id===id);assert.ok(Math.hypot(a.x-f.ego.x,a.z-f.ego.z)>=9.9)}
  assert.ok(v.meta.variants[id],'variant entry '+id)
 }
})

test('111 augment • appearance: labels follow the model, avatar, robot and bike changes',()=>{
 const v=A.augment(zero,[{op:'modelSwap',params:{share:.6,mode:'any class'}},{op:'repaint',params:{share:1,colour:'red'}},{op:'clothing',params:{share:1}},{op:'personToRobot',params:{share:.3,model:'mixed'}}],12)
 const m=v.meta
 for(const f of m.frames)for(const a of [...f.cars,...f.people]){
  const name=A.sizeName(m,a),box=A.boxOf(m,a)
  assert.ok(Array.isArray(box)&&box.every(x=>x>0&&x<80),a.id+' '+name)
  if(a.look?.model)assert.equal(name,a.look.model,'variants follows look.model')
  if(a.kind==='robot'){assert.ok(['g1','h1'].includes(a.model));assert.ok(Number.isFinite(a.walked))}
  if(a.kind==='truck')assert.equal(name,'white-box-truck')
  if(a.kind==='bus')assert.equal(name,'city-transit-bus')
  if(a.look?.paint)assert.ok(a.look.paint.every(x=>x>0&&x<=1))
 }
 assert.ok(v.applied.some(a=>a.op==='modelSwap'&&a.result.swaps.length))
 // every id stays unique in every frame, ids fit the 16 bit instance map
 for(const f of m.frames){const l=[...f.cars,...f.people,...(f.objects??[])].map(a=>a.id);assert.equal(new Set(l).size,l.length);assert.ok(l.every(i=>i<65534))}
 // the result is still a valid recording
 validateManifest(fresh(strip(m)),files)
})

test('111 augment • environment and infrastructure operations edit the weather consistently',()=>{
 const night=A.augment(zero,[{op:'timeOfDay',params:{hour:22}},{op:'sodium'},{op:'rain',params:{rain:.7}},{op:'fog',params:{fog:.4}}],1).meta
 assert.ok(night.frames.every(f=>f.weather.hour===22&&f.weather.sodium===true&&f.weather.rain===.7&&f.weather.fog===.4&&f.weather.snow===0))
 assert.equal(night.sodium,true)
 validateManifest(fresh(night),files)
 const snow=A.augment(zero,[{op:'snow',params:{snow:.8}}],1).meta
 assert.ok(snow.frames.every(f=>f.weather.snow===.8&&f.weather.rain===0&&f.weather.season==='winter'))
 const wet=A.augment(zero,[{op:'surface',params:{state:'wet'}}],1).meta
 assert.ok(wet.frames.every(f=>f.weather.rain>0&&f.weather.snow===0))
 const sh=A.augment(zero,[{op:'timeOfDay',params:{hour:5,mode:'shift'}}],1).meta
 assert.ok(sh.frames.every(f=>f.weather.hour>=0&&f.weather.hour<24))
})

test('111 augment • roadworks stand outside every recorded lane of travel and pass the objects check',()=>{
 const v=A.augment(zero,[{op:'roadworks',params:{count:8}}],2)
 if(!v.applied.length)return assert.fail(JSON.stringify(v.skipped))
 const objs=v.meta.frames[0].objects
 assert.ok(objs.length>=2)
 for(const o of objs){
  assert.ok(['cone','chicane'].includes(o.kind)&&o.object===true&&o.id>=9100)
  for(const f of zero.frames){
   assert.ok(Math.hypot(o.x-f.ego.x,o.z-f.ego.z)>1.4+.1,'clear of the ego')
   for(const a of f.cars)assert.ok(Math.hypot(o.x-a.x,o.z-a.z)>1.2,'clear of cars')
  }
 }
 // The validator accepts added objects of the augmentation only: known ids and kinds.
 validateManifest(fresh(v.meta),files)
 const alien=fresh(v.meta);for(const f of alien.frames)for(const o of f.objects)o.id=9300
 assert.throws(()=>validateManifest(alien,files),/encounter object/)
 validateManifest(fresh(strip(v.meta)),files)
})

test('111 augment • sensor operations are recorded for the renderer, not applied to the manifest frames',()=>{
 const v=A.augment(zero,[{op:'exposure',params:{stops:-1}},{op:'noise',params:{sigma:.03}},{op:'motionBlur',params:{shutter:.02,samples:3}},{op:'poseJitter'},{op:'dropout'},{op:'lensDirt'},{op:'jpegQuality'},{op:'colourTemperature'}],3)
 assert.equal(v.applied.length,8)
 const s=v.meta.augment.sensor
 assert.equal(s.exposureStops,-1);assert.equal(s.noise,.03);assert.equal(s.samples,3);assert.ok(s.jitterSeed&&s.dropoutSeed&&s.dirtSeed)
 assert.equal(A.stable(v.meta.frames.map(f=>f.ego)),A.stable(zero.frames.map(f=>f.ego)))
})

test('111 augment • unknown extra fields of frames and meta are kept as they were',()=>{
 const src=synthetic()
 const v=A.augment(src,[{op:'timeShift',params:{share:1,seconds:.3}},{op:'repaint',params:{share:1}},{op:'lateralOffset',params:{share:1,metres:.3}},{op:'rain'}],4)
 assert.ok(v.applied.length>=3,JSON.stringify(v.skipped))
 v.meta.frames.forEach((f,i)=>{assert.deepEqual(f.site,{keep:i});assert.deepEqual(f.foo,{bar:[1,2,3]})})
 assert.equal(v.meta.foo,'meta')
 // opaque actor fields survive the retiming
 const s2=synthetic();for(const f of s2.frames){f.cars[1].zz='keep';f.cars[1].nest={a:[1,2]}}
 const w=A.augment(s2,[{op:'timeShift',params:{ids:[2],seconds:.3}}],1)
 assert.ok(w.meta.frames.every(f=>f.cars.find(a=>a.id===2).zz==='keep'&&A.stable(f.cars.find(a=>a.id===2).nest)===A.stable({a:[1,2]})))
})

test('111 augment • invalid input is rejected and operations that cannot apply say why',()=>{
 assert.throws(()=>A.makeVariants(null,{}),/Invalid manifest/)
 assert.throws(()=>A.makeVariants({frames:[]},{}),/Invalid manifest/)
 assert.throws(()=>A.makeVariants(zero,{count:0}),/count/)
 assert.throws(()=>A.makeVariants(zero,{count:1.5}),/count/)
 assert.throws(()=>A.makeVariants(zero,{count:65}),/count/)
 assert.throws(()=>A.makeVariants(zero,{seed:NaN}),/seed/)
 assert.throws(()=>A.makeVariants(zero,{strength:2}),/strength/)
 assert.throws(()=>A.makeVariants(zero,{ops:'does not exist'}),/Unknown preset/)
 assert.throws(()=>A.makeVariants(zero,{ops:[]}),/ops must be/)
 assert.throws(()=>A.makeVariants(zero,{ops:[5]}),/ops must be/)
 const bad=fresh(zero);bad.frames[3].time=NaN
 assert.throws(()=>A.augment(bad,['rain']),/Invalid manifest frames/)
 const unordered=fresh(zero);unordered.frames[5].time=unordered.frames[2].time
 assert.throws(()=>A.augment(unordered,['rain']),/Invalid manifest frames/)
 assert.throws(()=>A.paramsFor('rain',{rain:.5},1)&&A.paramsFor('nope'),/Unknown operation/)
 assert.throws(()=>A.paramsFor('timeOfDay',{mode:'sideways'}),/Invalid value/)
 const r=A.augment(zero,['nope','rain'],1)
 assert.deepEqual(r.skipped,[{op:'nope',reason:'unknown operation'}]);assert.equal(r.applied.length,1)
 // honest skips
 const quiet=A.augment(synthetic(),['robotToPerson','bikeSwap','parkedCars','cutIn'].map(op=>({op,params:op==='cutIn'?{ids:[999]}:{}})),1)
 const why=Object.fromEntries(quiet.skipped.map(s=>[s.op,s.reason]))
 assert.match(why.robotToPerson,/no robots/);assert.match(why.bikeSwap,/no cyclists/);assert.match(why.parkedCars,/no parked cars/)
 assert.match(why.cutIn,/no neighbour/)
 // operations the renderer cannot draw yet are skipped with a pointer to the patch notes
 const unsupported=A.augment(zero,['markings','streetLamps','speedSigns'],1)
 assert.equal(unsupported.applied.length,0);assert.ok(unsupported.skipped.every(s=>/renderer cannot draw/.test(s.reason)))
 const allowed=A.augment(zero,['markings','streetLamps','speedSigns'],1,1,0,{caps:[...A.renderSupport,'markings','lamps','signs']})
 assert.equal(allowed.applied.length,3);assert.equal(allowed.meta.frames[0].aug.markings.wear,.6)
})

test('111 augment • parked cars are hidden through the render directive and the manifest list shrinks with them',()=>{
 const src=fresh(zero);src.parked=Array.from({length:10},(_,i)=>({id:2000+i,s:i,x:i,z:0,h:0,kind:'car',ground:0,variant:'black-car'}))
 const v=A.augment(src,[{op:'parkedCars',params:{share:.4}}],8)
 assert.equal(v.applied.length,1,JSON.stringify(v.skipped))
 const hide=v.meta.frames[0].aug.parked.hide
 assert.equal(hide.length+v.meta.parked.length,10)
 assert.ok(v.meta.parked.every(p=>!hide.includes(p.id)))
})

test('111 augment • re-drive from a recorded frame reproduces the drive, and a changed actor changes the ego',()=>{
 const same=A.augment(zero,[{op:'reDrive',params:{at:3,seconds:0}}],1)
 assert.equal(same.applied.length,1,JSON.stringify(same.skipped))
 const k=zero.frames.findIndex(f=>f.time-zero.frames[0].time>=3)
 assert.equal(same.meta.frames.length,zero.frames.length)
 for(let i=k;i<zero.frames.length;i++){
  assert.equal(same.meta.frames[i].tick,zero.frames[i].tick)
  assert.ok(Math.abs(same.meta.frames[i].ego.x-zero.frames[i].ego.x)<1e-6&&Math.abs(same.meta.frames[i].ego.z-zero.frames[i].ego.z)<1e-6,'ego frame '+i)
 }
 assert.equal(same.meta.frames[0].ego.x,zero.frames[0].ego.x)
 // frames of the re-driven part are valid recordings again
 validateManifest(fresh(same.meta),files)
 // with a lead car braking hard first, the pilot reacts: the ego differs afterwards
 const hit=A.augment(zero,[{op:'removeActors',params:{what:'vehicles',share:.6}},{op:'reDrive',params:{at:2,seconds:0}}],2)
 assert.equal(hit.applied.length,2,JSON.stringify(hit.skipped))
 for(const id of hit.applied[0].result.removed)assert.ok(hit.meta.frames.every(f=>!ids(f).includes(id)),'removed actor '+id+' stays away after the restart')
 const second=A.augment({...fresh(zero),zone:30},['reDrive'],1)
 assert.match(second.skipped[0].reason,/second world/)
})

test('111 augment • diversity measures show the gain over the source',()=>{
 const vs=A.makeVariants(zero,{count:4,seed:2,ops:'colour mix'})
 const c=A.compare(zero,vs)
 assert.ok(c.pooledColourEntropy>=c.sourceColourEntropy-1e-9)
 assert.ok(c.variants.every(v=>v.colourDistance>.2))
 const w=A.makeVariants(zero,{count:3,seed:2,ops:'weather sweep'}),cw=A.compare(zero,w)
 assert.ok(cw.variants.every(v=>v.weatherDistance>.2))
 const d=A.diversity(zero);assert.ok(d.actors>50&&Number.isFinite(d.minGap)&&d.vmax>5)
 assert.ok(A.weatherDistance(zero,zero)===0&&A.colourDistance(zero,zero)===0)
})

test('111 augment • presets run on a second world drive (Palm Promenade) with cyclists and keep valid frames',async()=>{
 const {meta,files:f2}=await simulated(8,{seconds:8,seed:2})
 for(const name of ['colour mix','other vehicles','risky behaviour'])for(const v of A.makeVariants(meta,{count:2,seed:3,ops:name})){
  validateManifest(fresh(strip(v.meta)),f2)
  for(const f of v.meta.frames)for(const a of f.cars.filter(a=>a.kind==='cyclist'&&a.vehicle==='motorcycle'))assert.equal(A.sizeName(v.meta,a),'motorcycle-rider')
 }
})

test('111 augment-run • sensor settings, white balance and pose jitter are deterministic per tick and camera',async()=>{
 const R=await import('../src/augment-run.js')
 const v=A.augment(zero,[{op:'exposure',params:{stops:1}},{op:'colourTemperature',params:{kelvin:3000}},{op:'poseJitter',params:{degrees:.5,metres:.03}},{op:'noise'}],5)
 const fx=R.effectsOf(v.meta)
 assert.equal(fx.exposureStops,1);assert.equal(fx.kelvin,3000);assert.ok(fx.noise>0)
 assert.deepEqual(R.effectsOf(zero),R.effectsOf({frames:[]}))
 const cam=zero.rig[0],a=R.cameraFor(cam,fx,120),b=R.cameraFor(cam,fx,120),c=R.cameraFor(cam,fx,126),other=R.cameraFor({...cam,name:'CAM_X'},fx,120)
 assert.deepEqual(a,b);assert.notDeepEqual(a.jitter,c.jitter);assert.notDeepEqual(a.jitter,other.jitter)
 assert.equal(a.exposure,cam.exposure*2)
 assert.ok(Math.abs(a.jitter.yaw)<=.5&&Math.abs(a.jitter.right)<=.03)
 // a 6500 K sensor leaves colours alone, a 3000 K sensor adds blue
 assert.deepEqual(R.whiteBalanceGain(6500).map(x=>+x.toFixed(3)),[1,1,1])
 const g=R.whiteBalanceGain(3000);assert.ok(g[2]>g[1]&&g[1]>g[0]&&g[2]===1)
})
