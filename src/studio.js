// Tools of the driving view added with 0.111: lidar and surround view insets,
// driving tasks (parking, drifting, racing, trail), scenario runs with their
// result card, the 2D scenario editor and the RL lab. main.js owns the clock.
import {siteZones,siteWorld,toSkidPad} from './site.js'
import {freeBays,seekParking,leaveBay} from './kerb-park.js'
import {freeKerbBays,seekKerbParking} from './loop-physics.js'
import {startStory,storyStatus,egoCommand,egoStart} from './story.js'
import {buildNcap,ncapScenario,ncapScenarios,ncapGroups,ncapTour} from './ncap.js'
import {insTools} from './ins-ui.js'
import {semanticTools} from './semantic-ui.js'
export const firstSite=25
export const siteIndex=region=>firstSite+siteZones.findIndex(z=>z.region===region)
const esc=s=>String(s??'').replace(/[&<>"]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]))
// Configuration of a run that belongs to a story. Everything is plain data, so
// that a recording and a restart contain the scenario.
export function storyConfig(cfg,model,map=null){
 const custom=map?.kind==='custom',zone=custom?siteIndex('map'):siteIndex('ncap')
 const net=siteWorld(custom?'map':'ring',custom?map.source:null).net,s=egoStart(net,model),next={...cfg}
 delete next.map;delete next.parkingTask
 return {zone,cfg:{...next,physics:'rigid',...(model.environment?.friction>0&&model.environment.friction<1?{friction:model.environment.friction}:{}),story:model,start:{x:s.x,z:s.z,h:s.h},speed:s.speed,quietSite:true,...(custom?{map:map.source}:{})}}
}
// The assistance that each protocol tests. null keeps the function named in the scenario.
export const assistFor=id=>/^(ACC|SLA|Sbend)/.test(id)?null:id==='CBDA'?'cruise+door':/LKA|LDW/.test(id)?'aeb+lka':'aeb+elk'
export const withoutStory=cfg=>{const next={...cfg};for(const k of ['story','start','speed','map','quietSite'])delete next[k];if(cfg.story?.environment?.friction)delete next.friction;if(cfg.real?.gate)delete next.real;return next}
export function studio(ctx){
 const {$,on,toast,panel,add,fields,select,close,v}=ctx,canvas=$('world')
 const state={lidar:[],index:0,cloud:{mode:'height',size:1.2,rMax:80},surround:{enabled:false,auto:true},show:{cloud:false,overlay:false}}
 const insT=insTools(ctx),semT=semanticTools(ctx)
 let lidar=null,cloudView=null,surround=null,loading=null,clouds={},busy=false,lastTop=-1e9,topCam=0,topCost=12,driver=null,tour=null,editor=null,lab=null,records=[]
 const box=document.createElement('div');box.id='insets';box.hidden=true
 box.innerHTML='<figure id="cloudInset" hidden><figcaption></figcaption></figure><figure id="topInset" hidden><figcaption>Top view</figcaption></figure>'
 $('hud').append(box)
 const card=document.createElement('section');card.id='storyCard';card.className='glass';card.hidden=true;$('hud').append(card)
 const overlay=document.createElement('canvas');overlay.id='cloudOverlay';overlay.hidden=true;canvas.after(overlay)
 // ----------------------------------------------------------------- sensors
 async function sensors(){
  loading??=Promise.all([import('./lidar.js'),import('./surround.js'),import('./sensor-panel.js'),import('./lidar-files.js')]).then(([l,s,p,f])=>{
   lidar=l.makeLidar(v);surround=s.makeSurround(v,{model:ctx.sim.ego.model??'concept',camera:{width:640,height:480,fov:190,face:384,far:45,vignette:.35,noise:.4,blur:.5}})
   surround.config.view.width=480;surround.config.view.height=640;surround.config.live=true
   cloudView=l.pointCloudView(v.renderer);cloudView.attach($('cloudInset'))
   state.lidar.push(...lidar.defaults(ctx.sim.ego.model??'concept'));lidar.set(state.lidar)
   return {...l,...s,...p,...f}
  })
  return loading
 }
 // The housings of the switched-on lidars sit on the car, also before the panel was opened.
 const houses=import('./lidar.js').then(l=>{const fit=()=>v.fitSensors(model=>(lidar?state.lidar:l.lidarDefaults(model)).filter(s=>s.enabled).map(s=>l.placeHousing(l.lidarHousing(s.model),s.mount,model)));fit();return fit}).catch(()=>()=>{})
 function changed(){
  houses.then(fit=>fit())
  lidar.set(state.lidar);for(const id of Object.keys(clouds))if(!state.lidar.some(s=>s.id===id&&s.enabled)){delete clouds[id];cloudView.remove(id)}
  Object.assign(cloudView.state,{mode:state.cloud.mode,size:state.cloud.size,rMax:state.cloud.rMax})
  surround.setConfig(surround.config);ctx.invalidate();layout()
 }
 async function openSensors(){
  const m=await sensors(),show=()=>{
   m.sensorPanel({panel,add,fields,select,on,toast,lidar,surround,egoModel:()=>ctx.sim.ego.model??'concept',state,changed,preview:what=>{if(what==='surround'){state.surround.enabled=true}else state.show.cloud=true;changed()},
    sections:[()=>insT.panel({add,select,on,toast}),()=>semT.panel({add,select,on,toast})]})
   select('Point cloud inset',['Off','On'],state.show.cloud?1:0,i=>{state.show.cloud=!!i;changed()}).id='cloudShow'
   select('Points over the camera',['Off','On'],state.show.overlay?1:0,i=>{state.show.overlay=!!i;changed()}).id='cloudCamera'
   select('Record point clouds',['Off','On'],state.record?1:0,i=>{state.record=!!i}).id='cloudRecord'
   select('Top view while parking',['Off','Automatic'],state.surround.auto?1:0,i=>{state.surround.auto=!!i}).id='topAuto'
  }
  show()
 }
 const parking=sim=>!!(sim.site?sim.site.pilot==='park'&&sim.site.park?.legs&&!sim.site.park.done||sim.site?.park?.done&&!sim.site.park.leaving:sim.parking?.legs)||!!sim.garage&&sim.ego.gear<0
 const cloudOn=()=>!!lidar&&(state.show.cloud||state.show.overlay)&&!ctx.replay
 const topOn=()=>!!surround&&!ctx.replay&&(state.surround.enabled||state.surround.auto&&(parking(ctx.sim)||ctx.sim.ego.gear<0&&Math.abs(ctx.sim.ego.v)<5))
 function layout(){
  const c=cloudOn()&&state.show.cloud,t=topOn()
  $('cloudInset').hidden=!c;$('topInset').hidden=!t;box.hidden=!c&&!t;overlay.hidden=!(cloudOn()&&state.show.overlay)
  if(c)$('cloudInset').querySelector('figcaption').textContent=state.lidar.filter(s=>s.enabled).map(s=>s.model.toUpperCase()).join(' + ')+' · '+Object.values(clouds).reduce((n,q)=>n+q.n,0).toLocaleString('en')+' points'
 }
 const rectOf=el=>{const a=el.getBoundingClientRect(),b=canvas.getBoundingClientRect(),k=v.renderer.domElement.width/b.width;return {x:Math.round((a.left-b.left)*k),y:Math.round((a.top-b.top)*k),width:Math.round(a.width*k),height:Math.round(a.height*k)}}
 // Once per simulated tick. Scans are asynchronous and carry their own time.
 function tick(sim,w,recording){
  if(tour||sim.story)storyTick(sim)
  insT.tick(sim,recording)
  if(!lidar||!(cloudOn()||recording?.meta.lidar))return
  const ids=lidar.due(sim.tick-(recording?.meta.scheduleOrigin??0));if(!ids.length||busy)return
  busy=true;v.update(sim,w)
  const at=sim.tick
  lidar.scan(sim,w,ids).then(out=>{
   Object.assign(clouds,out);for(const [id,cloud] of Object.entries(out))cloudView.setCloud(id,cloud)
   if(recording?.meta.lidar)recording.sensorFiles(at,{lidar:out})
   layout()
  }).catch(e=>toast('Lidar stopped · '+e.message,5000)).finally(()=>busy=false)
 }
 // After the main picture, in the same frame.
 function paint(sim,w,camera){
  if(!lidar&&!surround)return
  layout()
  if(!$('cloudInset').hidden&&Object.keys(clouds).length){cloudView.setEgo?.(sim.ego);cloudView.draw(rectOf($('cloudInset')))}
  if(!$('topInset').hidden){
   const r=rectOf($('topInset'))
   // One of the four cameras is renewed per picture. Pictures in between repeat the last one.
   const now=performance.now()
   if(now-lastTop>topCost*1.6){surround.render(sim,w,{rect:r},topCam);topCam=(topCam+1)%4;lastTop=performance.now();topCost=topCost*.8+.2*Math.min(80,lastTop-now)}
   else surround.show(r)
  }
  if(!overlay.hidden&&camera){
   const W=overlay.width=canvas.clientWidth,H=overlay.height=canvas.clientHeight,g=overlay.getContext('2d')
   loading.then(m=>m.overlayOnCamera(g,clouds,sim.ego,{...camera,width:W,height:H},{rMax:state.cloud.rMax,size:2.2}))
  }
 }
 // ------------------------------------------------------------ driving tasks
 function tasks(){
  const sim=ctx.sim,site=sim.site
  if(ctx.replay)return toast('Open driving tasks from Drive')
  panel('Driving tasks','<p>The route pilot drives the task. Press M to take over.</p>')
  const go=(label,fn,hint='')=>{const id='task'+content().children.length;add('<button class="secondary task" id="'+id+'">'+label+(hint?'<small>'+hint+'</small>':'')+'</button>');on(id,()=>{close();fn()})}
  const content=()=>$('panelContent')
  add('<h3>Parking</h3>')
  const bays=site?freeBays(sim).length:sim.kerb?freeKerbBays(sim).length:0,done=site?site.park?.done:sim.parking?.done
  if(done)go('Leave the bay',()=>{ctx.setMode(1);if(!leaveBay(sim))toast('No bay to leave')})
  if(sim.garage)add('<p>The garage has its own parking tasks. Open Garage.</p>')
  else if(bays){
   go('Park in the next free bay',()=>park(null),bays+' free '+(bays===1?'bay':'bays')+' ahead')
   if(site)go('Reverse in',()=>park(true));if(site)go('Drive in forwards',()=>park(false))
  }else add('<p>No free bay ahead. Try Little Germany, the Service Area or Market Crossing.</p>')
  if(site){
   add('<h3>Track and trail</h3>')
   go('Race the ring',()=>pilotAt('race','race'),'Racing line · Lap timing')
   go('Drift the skid pad',()=>pilotAt('race','drift'),'Stability control off')
   go('Drive the forest trail',()=>pilotAt('offroad','trail'),'Mud, rock and ruts')
   if(site.pilot)go('Back to normal driving',()=>{site.pilot=null;ctx.setMode(1)})
  }else{
   add('<h3>Track and trail</h3>')
   go('Race the ring',()=>pilotAt('race','race'));go('Drift the skid pad',()=>pilotAt('race','drift'));go('Drive the forest trail',()=>pilotAt('offroad','trail'))
  }
  add('<h3>NCAP City</h3>')
  go('Run every scenario',()=>startTour(),ncapTour.length+' scenarios one after the other')
  let group=0
  const list=()=>ncapScenarios.filter(s=>s.group===ncapGroups[group])
  select('Group',ncapGroups,0,i=>{group=i;pick.replaceChildren(...list().map(s=>new Option(s.id+' · '+s.name)));})
  const pick=select('Scenario',list().map(s=>s.id+' · '+s.name),0,()=>{})
  const pilots=[id=>assistFor(id),()=>'aeb',()=>'cruise',()=>'driver'];let who=0
  select('Ego control',['Assistance under test','Emergency braking only','No reaction','You drive'],0,i=>who=i)
  go('Start the scenario',()=>{const s=list()[pick.selectedIndex];runNcap(s.id,null,pilots[who](s.id))})
 }
 function park(reverse){
  const sim=ctx.sim;ctx.setMode(1);sensors()
  const slot=sim.site?seekParking(sim,null,reverse):seekKerbParking(sim)
  toast(slot?'Parking in the next free bay'+(slot.parallel?' · Parallel':''):'No free bay ahead',3200)
 }
 // The place where a learned task was trained.
 async function placeFor(task){
  const n=siteIndex({race:'race',drift:'race',trail:'offroad'}[task]??'ring')
  driver=null;ctx.reset(n,withoutStory({...ctx.sim.cfg,density:task==='race'||task==='drift'?0:ctx.sim.cfg.density}));await ctx.ready();const s=ctx.sim;if(task==='drift')toSkidPad(s)
 }
 function pilotAt(region,name){
  const n=siteIndex(region)
  if(ctx.zone!==n)ctx.reset(n,withoutStory(ctx.sim.cfg))
  ctx.ready().then(()=>{const s=ctx.sim;ctx.setMode(1);s.site.pilot=name;if(name==='drift')toSkidPad(s);toast({race:'Racing pilot',drift:'Drift pilot · Stability control off',trail:'Trail pilot'}[name])})
 }
 // --------------------------------------------------------------- scenarios
 function run(model,{map=null}={}){
  if(ctx.recording||ctx.replay)return toast('Finish the current run first')
  const next=storyConfig(ctx.sim.cfg,model,map)
  editor?.close();driver=null
  ctx.reset(next.zone,next.cfg)
  ctx.ready().then(()=>{ctx.setMode((model.ego.controller??'').includes('driver')?0:1);toast(model.name??'Scenario',2600)})
 }
 // Called by reset() for a simulation whose configuration holds a scenario.
 function begin(sim){
  if(!sim.cfg.story)return
  sim.site.quiet=true;sim.cars=sim.cars.filter(c=>c.slot!=null&&Math.hypot(c.x-sim.ego.x,c.z-sim.ego.z)>25);sim.people=[]
  startStory(sim,sim.cfg.story,{onEnvironment:env=>ctx.environment?.(env)});sim.cfg.story.environment&&ctx.environment?.(sim.cfg.story.environment)
 }
 function runNcap(id,params=null,controller=null){
  const def=ncapScenario(id),model=buildNcap(id,params??{...def.defaults},{})
  if(controller)model.ego.controller=controller
  run(model,{map:model.map?.kind==='custom'?model.map:{kind:'ring'}})
 }
 function startTour(){records=[];tour={i:0,wait:0};runNcap(ncapTour[0].id,ncapTour[0].params,assistFor(ncapTour[0].id))}
 function storyTick(sim){
  // A finished run counts once, also when steps follow before the next one loads.
  if(!tour||!sim.story||sim.story===tour.last)return
  const s=storyStatus(sim);if(!s.done)return
  if(!tour.wait){const r=sim.story.data.result;const def=ncapScenario(ncapTour[tour.i].id);records.push({id:def.id,label:ncapTour[tour.i].label,pass:!!r?.criteria.every(c=>c.pass),score:def.score?.(r)??null,result:r});}
  if(++tour.wait<75)return
  tour.wait=0;tour.i++;tour.last=sim.story
  if(tour.i>=ncapTour.length){tour=null;setTimeout(results);return}
  const next=ncapTour[tour.i];setTimeout(()=>tour&&runNcap(next.id,next.params,assistFor(next.id)))
 }
 function results(){
  ctx.pause(true)
  const points=records.reduce((a,r)=>a+(r.score?.points??(r.pass?1:0)),0)
  panel('NCAP results','<p>'+records.filter(r=>r.pass).length+' of '+records.length+' scenarios passed with the simulated assistance. '+points.toFixed(2)+' of '+records.length+' points. This is not an official rating.</p>')
  add('<table class="ncapTable">'+records.map(r=>'<tr><td>'+esc(r.label)+'</td><td>'+(r.score?.vImpact>0?'Impact '+r.score.vImpact.toFixed(0)+' km/h':r.result?.minTTC<20?'TTC '+r.result.minTTC.toFixed(1)+' s':'')+'</td><td class="'+(r.pass?'ok':'bad')+'">'+(r.score?'<i style="background:'+({green:'#3fa36b',yellow:'#e8c93c',orange:'#e58a2f',brown:'#8a5a3a',red:'#c8453b'}[r.score.colour]??'#888')+'"></i>':'')+(r.pass?'Pass':'Fail')+'</td></tr>').join('')+'</table>')
 }
 function command(sim){
  if(driver&&!sim.story)return driver(sim)
  if(!sim.story||(sim.story.data.model.ego.controller??'').includes('driver'))return null
  return egoCommand(sim)
 }
 function hud(sim){
  insT.replayHud(sim)
  const s=!ctx.replay&&sim.story?storyStatus(sim):null
  card.hidden=!s?.active
  if(!s?.active)return
  const ttc=s.minTTC<20?s.minTTC.toFixed(2)+' s':'—',list=s.criteria.slice(0,5)
  const html='<strong>'+esc(s.name)+'</strong><div class="row"><span>'+s.t.toFixed(1)+' s</span><span>Min. TTC '+ttc+'</span><span>'+(s.collisions.length?'Contact':'No contact')+'</span></div>'+list.map(c=>'<div class="crit '+(c.pass===false?'bad':c.pass?'ok':'')+'">'+esc(c.label??c.name??c.type)+'</div>').join('')+(tour?'<div class="tour">'+(tour.i+1)+' / '+ncapTour.length+'</div>':'')
  if(card.dataset.html!==html){card.dataset.html=html;card.innerHTML=html}
 }
 async function openEditor(){
  if(!editor){const m=await import('./scenario-ui.js');editor=m.scenarioEditor({getSim:()=>ctx.sim,run,pause:ctx.pause,toast,close:()=>{}});document.body.append(editor.element)}
  close();ctx.pause(true);editor.open()
 }
 async function openLab(){
  if(!lab){const m=await import('./rl-lab.js'),st=document.createElement('style');st.textContent=m.rlLabCSS;document.head.append(st);lab=m.rlLab({getSim:()=>ctx.sim,toast,place:placeFor,drive:fn=>{driver=fn;ctx.setMode(1);lab.close();toast('The trained policy drives · M for manual')}});$('hud').after(lab.el)}
  close();lab.toggle()
 }
 on('sensors',()=>openSensors().catch(e=>toast('Sensors unavailable · '+e.message,5000)));on('tasks',tasks)
 on('scenarios',()=>openEditor().catch(e=>toast('Editor unavailable · '+e.message,5000)));on('rl',()=>openLab().catch(e=>toast('RL lab unavailable · '+e.message,5000)))
 return {state,sensors,tick,paint,begin,command,hud,run,runNcap,startTour,results,layout,openEditor,openLab,openSensors,tasks,changed,
  stop(){tour=null;driver=null},get clouds(){return clouds},get lidar(){return lidar},get surround(){return surround},get records(){return records},get tour(){return tour},get editor(){return editor},get lab(){return lab},
  manifest(){return {...insT.manifest(),...lidarManifest()}},get ins(){return insT},get semantic(){return semT}}
 function lidarManifest(){return lidar&&state.record&&state.lidar.some(s=>s.enabled)?{lidar:state.lidar.filter(s=>s.enabled).map(s=>({name:s.id,model:s.model,mount:{...s.mount},hz:s.hz,mode:s.mode,startAz:s.startAz??180,format:'pcd'}))}:null}
}
