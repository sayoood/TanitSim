import {graphUI} from './flow-ui.js'
import {dayAt,trafficAt,crowdAt,sunTimes,clockText,dateText,SPEEDS} from './daytime.js'
import {eventAhead} from './matrix.js'
import {garagePanel,parkingHud} from './garage-ui.js'
import {garageZone} from './garage.js'
import {atlas} from './atlas.js'
import {rideNames,selectRide} from './ride.js'
import {observeJunctionStop,junctionContact,junctionStopCue} from './junction-stop.js'
import {keyboardSteer,keyboardCurbHint,keyboardHolding,keyboardMovedClear,keyboardRollStop,keyboardRetry} from './keyboard.js'
import {isAudi,egoSize} from './catalog.js'
import {cameraBrake,signalVersion} from './signal-assist.js'
const visionBrakes=new WeakMap()
import {loadQ4} from './q4.js'
import {progressHint} from './progress.js'
import {beginTrip} from './navigator.js'
import {enginePicker,engines,syncOnly} from './engines.js'
import {rateOptions,rateWarning,frequency} from './cadence.js'
import {canEncodeJPEG,canParallelJPEG,jpegOptions} from './sync-jpeg.js'
import {cameraReport,checkCameras} from './camera-check.js'
import {tripPanel} from './trip-panel.js'
import {finishTrip,outcomes,tripEnd} from './route-track.js'
import {inspector as rasterInspector,readMaps} from './raster-view.js'
import {calibratedRig,isC1Calibration,isCalibrated} from './calibrated.js'
import {delayPanel,delayCursor,replayPrediction} from './delays.js'
import {manualSample} from './manual.js'
import {wipe,wiperModes} from './wipers.js'
import {impressions,trackHistory} from './imprints.js'
import {build} from './build.js'
import {gamepads,handwheel,interlock,normalized,released,sample,saveProfile,restoreProfile} from './wheel.js'
import {wheelPanel} from './wheel-panel.js'
import {inspector} from './contact-view.js'
import {eligible,choices,readComparison,showChoices} from './commands.js'
import {groupRuns,splitBundle,exportGroup} from './bundle.js'
import {openTimeline} from './timeline.js'
import {replayAudio} from './audio-export.js'
import {audioDevice} from './audio.js'
import {labelFile} from './labels.js'
import {details,sampleDetails,chart,positionAt} from './reports.js'
import {rigCost,rigProfile,readRig} from './rig.js'
import {paintBoxes} from './projection.js'
import {conditions,describe} from './conditions.js'
import {createSim,step,pilot,zones,defaults,DT,clamp,navigation} from './sim.js'
import {makeView,skies,droneDefault} from './view.js'
import {icons,icon,$,clock,instruments} from './hud.js'
import {LOOK_PRESETS,readLook,cameraSettings} from './camera-look.js'
import {IMAGERS,sizes,reach} from './imagers.js'
import {imagerRig,Recording,db,download,Controller,observation,calibrate,camera,cameraRig,lensPreset,refeRig,c1Rig,due} from './data.js'
import {reviveFrame} from './site-record.js'
import {studio,firstSite,withoutStory} from './studio.js'
import {isReal,hasReal,loadReal,blocked} from './real-world.js'
import {takeWheel,siteWorld} from './site.js'
import {leaving,ahead,arrival,beyond,ingoLook,streetWeather} from './ingo.js'
import {solarElevation} from './atmosphere.js'
import {realUI} from './real-ui.js'
icons()
const modeNames=['Manual','Route pilot','Manual + shadow','External · live','External · sync']
let batchReads=false,fastSync=false,syncJPEG='serial',shadowHz=0,displayFrames=0,lastPaint=-Infinity,sensorPaint=false
const roadDefaults={workCrew:true,smoothTraffic:true,orbitPreview:true,refeMode:'original',repeaters:false,physics:'rigid'}
let userEvents,filmMode=false
let ros=null
let sim=createSim(0,roadDefaults),w={...skies},drone={...droneDefault},rig=[camera()],quality='Balanced',mode=0,zone=0
const views=['drone','front','cabin','sensor']
let paused=false,view='drone',recording=null,replay=null,rawUrl='',camIdx=0,toastTimer,showHud=true,input=0
let wheelProfile=restoreProfile(),calibrating=null
const wheelLock=interlock()
const controller=new Controller(),keys=new Set(),fixed=new URLSearchParams(location.search).has('test')
// Remember the exact in-flight observation whose display has already
// replaced the sensor framebuffer. No retained texture or canvas copy.
let presented=null,held=null
function invalidateDisplay(){presented=held=null}
const navMap=atlas(invalidateDisplay)
for(const event of ['resize','input','change','click','visibilitychange','fullscreenchange']){
 window.addEventListener(event,invalidateDisplay,true)
}
$('world').addEventListener('webglcontextrestored',invalidateDisplay)
const requestedCar=new URLSearchParams(location.search).get('vehicle')??(fixed?'concept':'q4')
const initialBody=requestedCar==='q4'?loadQ4().then(()=>true,()=>false):true
let v
try{v=await makeView($('world'))}catch(err){$('loading').textContent='Renderer unavailable. Enable WebGL 2 and reload. '+err.message;throw err}
roadDefaults.cityScan=sim.cfg.cityScan=!!v.world.scan
$('loading').querySelector('span').textContent='Preparing cameras…'
const on=(id,fn)=>$(id).onclick=fn
const toast=(text,ms=2800)=>{
 clearTimeout(toastTimer);$('toast').hidden=false;$('toast').textContent=text
 toastTimer=setTimeout(()=>$('toast').hidden=true,ms)
}
const close=()=>{
 if(calibrating){calibrating();calibrating=null;keys.clear();wheelLock.reset()}
 $('paths').hidden=$('panel').hidden=$('menu').hidden=true
}
const graph=graphUI({build,toast,read:()=>({sim,paused,replay,mode:sim.garage&&mode===1?'Parking pilot':modeNames[mode]}),pause:value=>{accumulator=0;last=performance.now();pause(value)},clear:()=>{keys.clear();wheelLock.reset();invalidateDisplay()}})
on('runGraph',()=>{
 if(replay||loadingSession||calibrating)return toast('Open the run graph from Drive')
 close();navMap.close();graph.show()
})
on('close',close)
let tools=null
$('world').onpointerdown=close
function menu(el,items,current,callback,above=false){
 const m=$('menu')
 if(!m.hidden&&m.dataset.owner===el.id){close();return}
 close();m.hidden=false;m.dataset.owner=el.id;m.replaceChildren()
 items.forEach((item,i)=>{
  if(item.group&&item.group!==items[i-1]?.group){const head=document.createElement('h4');head.textContent=item.group;m.append(head)}
  const b=document.createElement('button'),t=document.createElement('div')
  t.textContent=item.name||item
  if(item.tag){const small=document.createElement('small');small.textContent=item.tag;t.append(small)}
  b.append(t)
  if(i===current){b.classList.add('current');b.insertAdjacentHTML('beforeend',icon('check'))}
  b.onclick=()=>{close();callback(i)};m.append(b)
 })
 const r=el.getBoundingClientRect(),hh=document.querySelector('header').offsetHeight
 m.style.left=clamp(r.left+(r.width-m.offsetWidth)/2,8,innerWidth-m.offsetWidth-8)+'px'
 m.style.top=Math.max(7,(above?r.top-hh-m.offsetHeight-17:r.bottom-hh+6))+'px'
}
const content=$('panelContent')
function panel(title,html=''){
 close();$('panel').hidden=false;$('panel').querySelector('h2').textContent=title
 content.innerHTML=html;content.scrollTop=0;$('panel').scrollTop=0
}
function add(html){content.insertAdjacentHTML('beforeend',html)}
function fields(target,list,cb=()=>{}){
 for(const [key,label,min,max,step=1,unit='',type='range'] of list){
  const row=document.createElement('label')
  row.className='field'
  const output=type==='range'?'<output></output>':''
  row.innerHTML='<span>'+label+'</span><input type="'+type+'" min="'+min+'" max="'+max+'" step="'+step+'">'+output
  const input=row.querySelector('input')
  input.value=target[key]
  const update=()=>{
   target[key]=clamp(step===1?Math.round(Number(input.value)):Number(input.value),min,max)
   if(output)row.querySelector('output').textContent=target[key]+unit
   cb(key)
  }
  if(output){input.oninput=update;row.querySelector('output').textContent=target[key]+unit}
  else input.onchange=()=>{update();input.value=target[key]}
  content.append(row)
 }
}
function select(label,values,i,cb){
 const row=document.createElement('label');row.className='field'
 row.innerHTML='<span>'+label+'</span><select></select>'
 const s=row.lastChild
 values.forEach(t=>s.add(new Option(t,t)));s.selectedIndex=i
 s.onchange=()=>cb(s.selectedIndex);content.append(row);return s
}
function chooseView(name){
 invalidateDisplay()
 if(name==='sensor'&&replay){
  $('channel').selectedIndex=1;showRaw();return
 }
 view=name
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',b.dataset.view===view))
 if(replay){$('channel').selectedIndex=0;showRaw()}
}
document.querySelectorAll('[data-view]').forEach(b=>b.onclick=()=>chooseView(b.dataset.view))
function setMode(m){
 invalidateDisplay()
 close()
 if(recording||replay)return toast('Finish the current run first')
 filmMode=m===1;if(sim.site?.real?.replay&&m)takeWheel(sim)
 if((m===2||m===3)&&syncOnly(controller.engine))return toast('This engine needs synchronized mode. Choose a different engine in Settings.',4500)
 if(m===mode&&visionBrakes.has(sim.trip))return
 if(m!==mode){wheelLock.reset();leaveRoute()}
 if(m===1||m>=3)reverse=false
 manualSignal=0;mode=m;controller.clear();$('mode').querySelector('span').textContent=sim.garage&&m===1?'Parking pilot':modeNames[m]
 if(mode>1){
  const targets=new Set(rig.filter(c=>c.maps).map(c=>c.name))
  rig=isC1Calibration(rig)?calibratedRig():c1Rig();camIdx=0
  for(const c of rig)if(targets.has(c.name))c.maps=true
  v.resetOptics();v.prepareRig(rigCost(rig))
  toast(m===4?'Synchronized driving · The simulation waits for REFe':'REFe C1 · Four cameras · Local bridge on port 8787',4200)
 }
 if(mode<2)v.releaseRig()
 if(m===1)toast('Built-in route follower · Press M for manual')
}
function leaveRoute(){
 if(!sim.trip)return
 delete sim.trip;delete sim.ego.route;if(sim.site)sim.site.goal=null
 $('place').textContent=zones[sim.zone].name
}
function pause(value=!paused){
 if(replay?replay.play:value)sound.silence()
 invalidateDisplay()
 if(replay){replay.play=!replay.play;$('play').innerHTML=icon(replay.play?'pause':'play');return}
 if(!value&&sim.trip&&sim.trip.status!=='driving'){
  leaveRoute()
  if(mode===4)controller.clear()
 }
 if(paused!==value)wheelLock.reset()
 paused=value
 if(mode!==4)controller.clear()
 $('pause').innerHTML=icon(paused?'play':'pause');$('pause').title=paused?'Resume (P)':'Pause (P)'
 $('pause').setAttribute('aria-label',paused?'Resume':'Pause')
}
let beforeGarageScan,opening=null
function reset(n=zone,cfg=sim.cfg,planned=null){
 if(recording||replay)return toast('Finish the current run first')
 const film=zones[n].site
 if(isReal(film)&&!hasReal(film.slice(5))){
  $('indexing').hidden=false;$('loadProgress').textContent='Loading '+zones[n].name+'…';$('cancelLoad').hidden=true
  return loadReal(film.slice(5)).then(()=>reset(n,cfg,planned)).catch(error=>{$('indexing').hidden=true;$('cancelLoad').hidden=false;toast('Filmed street unavailable · '+error.message,6500)})
 }
 if(!isReal(film)&&cfg.real){cfg={...cfg};delete cfg.real}
 $('film').hidden=!isReal(film);if(!isReal(film)&&view==='film')chooseView('drone')
 if(zones[zone].incidents&&userEvents==null&&!planned&&cfg.incidents!=null){cfg={...cfg};delete cfg.incidents}
 if(zone!==garageZone&&n===garageZone)beforeGarageScan=sim.cfg.cityScan
 if(zone===garageZone&&n!==garageZone){
  cfg={...cfg,cityScan:beforeGarageScan??!!v.world.scan}
  delete cfg.parkingTask;delete cfg.rampPhysics;delete cfg.rampStart;delete cfg.rampPaceKmh
  if(planned){planned.cfg.cityScan=cfg.cityScan;delete planned.cfg.parkingTask;delete planned.cfg.rampPhysics;delete planned.cfg.rampStart;delete planned.cfg.rampPaceKmh}
 }
 wheelLock.reset();manualSignal=0;zone=n;sim=planned??createSim(n,cfg);controller.clear();keys.clear();reverse=false
 $('mode').querySelector('span').textContent=sim.garage&&mode===1?'Parking pilot':modeNames[mode]
 graph.reset()
 $('place').textContent=planned?'To '+planned.trip.spec.destination:zones[n].name;pause(false)
 if(!cfg.story)tools?.stop()
 tools?.begin(sim)
 ros?.reset(sim)
 if(zones[n].fleet)startFleet(sim,zones[n].fleet)
 if(sim.site)openSite(sim)
 else{opening=null;v.resetOptics();v.warm(sim,w,rig)}
 last=performance.now();accumulator=0
}
// The autonomous fleet of the operation center (docs/agent.md) drives in the town of this simulation.
function startFleet(target,config){import('./ops-live.js').then(m=>{if(sim===target&&!target.ops)m.opsLive(target,{...config,seed:target.cfg.seed??1})}).catch(e=>toast('Fleet unavailable · '+e.message,6500))}
// The second world loads its surfaces once, then every start is immediate.
function openSite(target){
 const token={};$('indexing').hidden=false;$('loadProgress').textContent='Building '+zones[target.zone].name+'…';$('cancelLoad').hidden=true
 const task=v.prepareSite(target).then(()=>v.actors.ready?.()).then(()=>{
  if(opening?.token!==token)return
  opening=null;v.resetOptics();v.warm(target,w,rig);invalidateDisplay();last=performance.now();accumulator=0
 }).catch(error=>{if(opening?.token===token)opening=null;toast('Area unavailable · '+error.message,6500)}).finally(()=>{if(!opening){$('indexing').hidden=true;$('cancelLoad').hidden=false}})
 opening={token,task}
}
async function startCheckedTrip(from,to,driver,storage,engine,fast,ticks,jpeg,check,assist=false){
 if(assist&&(driver!=='refe'||ticks!==6||!isC1Calibration(rig)||!sim.cfg.repeaters||sim.cfg.refeMode!=='feedback'))
  return toast('Camera brake needs calibrated C1, Short horizon + DDC, Near + far side and 10 Hz.',6500)
 if(!check)return startTrip(from,to,driver,storage,engine,fast,ticks,jpeg,null,assist)
 if(driver!=='refe'||jpeg!=='serial'||recording||replay||loadingSession)return toast('Camera check requires synchronized REFe and standard JPEGs')
 const planned=beginTrip(from,to,driver,sim.cfg)
 const cameras=isC1Calibration(rig)?calibratedRig():c1Rig()
 const invalid=cameras.map(v.sensorIssue).find(Boolean)
 if(invalid)return toast(invalid,5200)
 const token=loadingSession=new AbortController()
 let proof
 try{
  close();keys.clear();wheelLock.reset()
  $('indexing').hidden=false
  $('loadProgress').textContent='Preparing four cameras…'
  $('cancelLoad').focus()
  await new Promise(resolve=>requestAnimationFrame(resolve))
  token.signal.throwIfAborted()
  v.prepareRig(rigCost(cameras));v.warm(planned,w,cameras)
  proof=await checkCameras(()=>{
   v.resetOptics();v.update(planned,w)
   const frames=v.captureRig(planned,w,cameras,{},batchReads)
   v.show(planned,w,'front')
   return frames
  },token.signal,(i,n)=>{$('loadProgress').textContent=i>n?'Checking again  ·  '+i:'Checking stationary cameras  ·  '+i+' / '+n})
 }catch(error){
  if(!token.signal.aborted)toast('Camera check failed · '+error.message,5000)
  return
 }finally{
  if(loadingSession===token){
   loadingSession=null;$('indexing').hidden=true
   v.resetOptics();invalidateDisplay();last=performance.now();accumulator=0
  }
 }
 if(!token.signal.aborted)startTrip(from,to,driver,storage,engine,fast,ticks,jpeg,proof,assist)
}
function startTrip(from,to,driver,storage,engine=controller.engine,fast=fastSync,ticks=controller.syncTicks,jpeg=syncJPEG,proof=null,assist=false){
 if(recording||replay||loadingSession)return toast('Finish the current run first')
 const planned=beginTrip(from,to,driver,sim.cfg)
 if(driver==='refe'){
  if(jpeg!=='serial'&&(jpeg!=='workers'||!canParallelJPEG))return toast('Parallel JPEGs unavailable')
  controller.selectEngine(engine);controller.setIntervalTicks(ticks);fastSync=fast;syncJPEG=jpeg
 }
 setMode(driver==='pilot'?1:4)
 if(assist)visionBrakes.set(planned.trip,cameraBrake(calibrate(rig[0]),egoSize(planned.ego)[2]/2))
 reset(from,sim.cfg,planned)
 if(storage){
  captureLimit=storage
  startRecording(proof,true)
  if(!recording){pause(true);return}
 }else if(proof)capture(true,proof)
 if(!proof)toast(planned.trip.spec.start+' → '+planned.trip.spec.destination)
}
function endTrip(){
 const t=sim.trip
 if(!t||t.status==='driving')return
 if(t.status==='offline')t.failure=controller.failure?.reason
 pause(true)
 if(recording){
  recording.meta.route.end=tripEnd(sim)
  stopRecording(outcomes[t.status])
 }
 controller.clear()
}
on('navigator',()=>{
 if(recording||replay||loadingSession)return toast('Finish the current run first')
 tripPanel({panel,zone:sim.garage?0:zone,active:sim.trip,mode,limit:captureLimit,engine:controller.engine,fastSync,syncJPEG,syncTicks:controller.syncTicks,go:startCheckedTrip})
})
on('reset',()=>reset())
on('previousSensor',()=>cycleSensor(-1))
on('nextSensor',()=>cycleSensor(1))
on('sensorLabel',()=>cameraPanel())
function cycleSensor(direction){
 invalidateDisplay()
 camIdx=(camIdx+direction+rig.length)%rig.length
 v.resetPreview()
 if(!$('panel').hidden)cameraPanel()
}
on('garageLaunch',()=>{
 if(recording||replay||loadingSession)return toast('Finish the current run first')
 navMap.close();close()
 const wasPaused=paused
 keys.clear();pause(true)
 let started=false
 garagePanel({sim,go:(parkingTask,driver,record,rampPhysics,rampStart,rampPaceKmh)=>{
  if((driver===2||driver===3)&&syncOnly(controller.engine))return toast('This engine requires synchronized mode.')
  started=true;setMode(driver)
  reset(garageZone,{...sim.cfg,parkingTask,rampPhysics,rampStart,rampPaceKmh,cityScan:false})
  chooseView('drone')
  if(record)startRecording()
  toast('Garage · X changes gear at rest · G opens the floor plan',4300)
 }})
 $('parkDialog').addEventListener('close',()=>{if(!started&&!wasPaused)pause(false)})
})
on('location',()=>{
 // The countries and test areas come first.
 const order=[...zones.keys()].sort((a,b)=>(b>=firstSite)-(a>=firstSite)||a-b)
 menu($('location'),[...order.map(i=>({...zones[i],group:i>=firstSite?'Countries and test areas':'TaniWorld'})),{name:'Random drive',tag:'New place, light, weather and events'}],order.indexOf(zone),k=>{
  const n=order[k];if(k===order.length)randomDrive();else if(n===garageZone)$('garageLaunch').click();else reset(n,withoutStory(sim.cfg))
 })
})
// The seed in the message repeats the drive: randomDrive(seed).
function randomDrive(seed=1+Math.floor(Math.random()*99999)){
 if(recording||replay)return toast('Finish the current run first')
 const pick=conditions(seed),places=[0,2,3,4,5,6,7,8,14,22,23,24]
 w={...w,...pick.w};invalidateDisplay()
 userEvents=2
 reset(places[seed*7919%places.length],{...sim.cfg,seed,incidents:2})
 toast(zones[zone].name+' · '+describe(pick)+' · Drive '+seed,6000)
}
on('pause',()=>pause())
on('mode',()=>menu($('mode'),modeNames.map((name,i)=>({name,tag:['Keyboard, gamepad or wheel','Built-in controller','Log external predictions only','400 ms deadline · Select engine in settings','Step with full-resolution REFe'][i]})),mode,setMode,true))
function setQuality(q){invalidateDisplay();quality=q;v.resize(q);$('quality').querySelector('span').textContent=q}
const profiles=['Eco','Balanced','Ultra']
on('quality',()=>menu($('quality'),profiles,profiles.indexOf(quality),i=>setQuality(profiles[i])))
window.addEventListener('resize',()=>v.resize(quality))
const full=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen().catch(()=>toast('Full screen unavailable'))
on('full',full)
function weatherPanel(){
 if(replay)return toast('Replay uses recorded weather')
 panel('Weather & time','<div class="split"><button id="clear">Day</button><button id="dusk">Dusk</button><button id="rain">Rain</button><button id="snow">Snow</button></div>')
 for(const [id,p] of Object.entries({clear:{},dusk:{hour:17.8,clouds:.1},rain:{clouds:.89,rain:.84,wind:6,fog:.25,hour:16},snow:{season:'winter',snow:.85,clouds:.8,fog:.3}}))on(id,()=>{dayPlan=null;if(sim.site){delete sim.site.traffic;delete sim.site.crowd}w={...skies,...p,photo:w.photo,landLight:w.landLight,sodium:w.sodium,roadWeather:w.roadWeather,tyreSpray:w.tyreSpray,rearOptics:w.rearOptics,roadFilm:w.roadFilm,coachwork:w.coachwork,amberSignals:w.amberSignals,unmarked:w.unmarked,orchardWear:w.orchardWear,streetReflections:w.streetReflections,lensGlare:w.lensGlare,windscreen:w.windscreen,crossLight:w.crossLight,sideLighting:w.sideLighting};weatherPanel()})
 // Clock and calendar
 {
  const words=['Set by hand','Stands still','Real time','10 times as fast','1 minute per second','5 minutes per second','30 minutes per second','1 hour per second']
  const pace=select('Clock',words,dayPlan?1+SPEEDS.indexOf(dayPlan.speed):0,i=>{setDay(i?{speed:SPEEDS[i-1]}:null);weatherPanel()});pace.id='dayPace';pace.disabled=!!recording||sim.trip?.status==='driving'
  if(dayPlan){
   const now={clock:+(w.clock??12).toFixed(1),date:w.date??172},{rise,set}=sunTimes(now.date)
   fields(now,[['clock','Time of day',0,23.9,.1,' h'],['date','Day of the year',1,365,1]],()=>{setDay({clock:now.clock,date:now.date});$('sunTimes').textContent=sunText()})
   const sunText=()=>{const t=sunTimes(now.date);return dateText(now.date)+': sunrise '+clockText(t.rise)+', sunset '+clockText(t.set)+', moon '+Math.round(w.moon.light*100)+' % lit'}
   add('<p id="sunTimes"></p>');$('sunTimes').textContent=sunText()
   const live=select('Weather',['As set below','Changes over the day'],dayPlan.weather?1:0,i=>{setDay({weather:!!i});if(!i)delete w.wet;weatherPanel()});live.id='dayWeather';live.disabled=pace.disabled
  }
 }
 if(sim.world?.wide){
  // Events on the motorway of the large map. The electronic signs and messages follow by themselves.
  add('<div class="split"><button id="jamAhead">Traffic jam</button><button id="worksAhead">Road works</button><button id="stopAhead">Breakdown</button><button id="roadFree">Clear road</button></div><p>Two kilometres ahead on the motorway. The electronic signs and the messages to the car follow by themselves.</p>')
  for(const [id,kind,words] of [['jamAhead','jam','Traffic jam'],['worksAhead','works','Road works'],['stopAhead','breakdown','Broken-down vehicle']])on(id,()=>toast(eventAhead(sim,kind,2000)?words+' in 2 km':'Drive on a motorway first'))
  on('roadFree',()=>{if(sim.site.signs)sim.site.signs.events=[];toast('The road is free')})
  select('Events on motorways',['Automatic','Only by button'],sim.cfg.roadEvents==='none'?1:0,i=>{sim.cfg.roadEvents=i?'none':'auto';if(i&&sim.site.signs)sim.site.signs.events=[]})
  select('Radio messages',['Car uses them','Off'],sim.cfg.messages===false?1:0,i=>sim.cfg.messages=!i)
 }
 const seasons=['spring','summer','autumn','winter']
 select('Season',seasons,seasons.indexOf(w.season),i=>w.season=seasons[i])
 const repeaters=select('Main signals',['Near side','Near + far side'],sim.cfg.repeaters?1:0,i=>{sim.cfg.repeaters=!!i;controller.clear()})
 repeaters.id='mainSignals'
 repeaters.disabled=!!recording||sim.trip?.status==='driving'
 const flow=select('Promenade markings',['Dashed','Solid centre + arrows'],sim.cfg.flowPaint?1:0,i=>{
  if(i)sim.cfg.flowPaint=true
  else delete sim.cfg.flowPaint
  controller.clear()
 })
 flow.id='flowPaint'
 flow.disabled=repeaters.disabled
 const stands=select('Boulevard cycles',['Original','Bike sharing'],sim.cfg.cycleDocks?1:0,i=>{
  if(i)sim.cfg.cycleDocks=true
  else delete sim.cfg.cycleDocks
  controller.clear()
 })
 stands.id='cycleDocks'
 stands.disabled=repeaters.disabled||sim.cfg.walkways===false
 flow.title='Both Promenade entrances. Mark the centre line and the two lanes leaving each junction.'
 const painted=select('Signal housings',['Graphite','Amber'],w.amberSignals?1:0,i=>w.amberSignals=!!i)
 painted.id='signalPaint'
 painted.disabled=!!recording||sim.trip?.status==='driving'
 const stone=select('Stone Lane',['Painted','Unmarked'],w.unmarked?1:0,i=>w.unmarked=!!i)
 stone.id='stonePaint'
 stone.disabled=!!recording||sim.trip?.status==='driving'
 const image=select('Image',['Photographic','Original'],w.photo?0:1,i=>w.photo=i===0)
 image.id='photoImage'
 image.title='Measured skies, camera exposure, contact shading and photographed asphalt. Eco quality always uses the original image.'
 image.disabled=!!recording||sim.trip?.status==='driving'
 const lamps=select('Street lamps',['LED','Sodium'],w.sodium?1:0,i=>w.sodium=i===1)
 lamps.id='streetLamps'
 lamps.title='Colour of the street lighting in the photographic image.'
 lamps.disabled=image.disabled||!w.photo
 const land=select('Light outdoors',['Far shadows, clouds, bounced light','As in build 0.120'],w.landLight?0:1,i=>w.landLight=i===0)
 land.id='landLight'
 land.title='Shadows up to 190 m, shadows of drifting clouds, and light that the walls of a street throw on each other. Photographic image only.'
 land.disabled=lamps.disabled
 image.addEventListener('change',()=>land.disabled=lamps.disabled=image.disabled||!w.photo)
 const roadWeather=select('Rain and snow',['Surface detail','Original'],w.roadWeather?0:1,i=>w.roadWeather=i===0)
 roadWeather.id='roadWeather'
 roadWeather.disabled=!!recording||sim.trip?.status==='driving'
 const tyreSpray=select('Tyre spray',['On','Off'],w.tyreSpray?0:1,i=>w.tyreSpray=i===0)
 tyreSpray.id='tyreSpray'
 tyreSpray.disabled=roadWeather.disabled||!w.roadWeather
 roadWeather.addEventListener('change',()=>tyreSpray.disabled=roadWeather.disabled||!w.roadWeather)
 const finish=select('Orchard surfaces',['Curve wear','Original'],w.orchardWear?0:1,i=>w.orchardWear=i===0)
 const finishCars=select('Traffic vehicle finish',['Original scan','Separated materials','Light road dust','Road spray'],w.coachwork?1+(w.roadFilm??0):0,i=>{w.coachwork=!!i;w.roadFilm=Math.max(0,i-1)})
 finishCars.id='coachwork'
 finishCars.disabled=!!recording||sim.trip?.status==='driving'
 const rear=select('Rear lamps',['Light guides','Original'],w.rearOptics?0:1,i=>w.rearOptics=i===0)
 rear.id='rearOptics'
 const enableRear=()=>rear.disabled=finishCars.disabled||!w.coachwork
 finishCars.addEventListener('change',enableRear)
 enableRear()
 const glass=select('Vehicle reflections',['Environment','Boulevard','Boulevard + side streets','Streets + windshields'],w.windscreen?3:w.sideLighting?2:w.streetReflections?1:0,i=>{
  w.streetReflections=i!==0
  w.sideLighting=i>=2
  w.windscreen=i===3
 })
 const cross=select('Night illumination',['Original','Crossings'],w.crossLight?1:0,i=>w.crossLight=i===1)
 cross.id='crossLight'
 cross.disabled=!!recording||sim.trip?.status==='driving'
 const glare=select('Headlight glare',['Original','Lens'],w.lensGlare?1:0,i=>w.lensGlare=i===1)
 glare.id='lensGlare'
 glare.disabled=!!recording||sim.trip?.status==='driving'
 glass.id='streetReflections'
 glass.disabled=!!recording||sim.trip?.status==='driving'
 finish.id='orchardSurfaces'
 finish.disabled=!!recording||sim.trip?.status==='driving'
 select('Cabin wiper',['Automatic','Parked','Intermittent','Low','High'],Math.max(0,wiperModes.indexOf(w.wipers)),i=>w.wipers=wiperModes[i])
 fields(w,[...(dayPlan?[]:[['hour','Time of day',0,23.9,.1,' h'],['azimuth','Sun direction offset',-180,180,1,'°']]),['sun','Sun intensity',0,2,.05],['exposure','Exposure',.1,3,.05],['bounce','Façade bounce',0,2,.05],['shafts','Light shafts',0,2,.05],...(dayPlan?.weather?[]:[['clouds','Cloud cover',0,1,.01],['rain','Rain',0,1,.01],['snow','Snow',0,1,.01],['wind','Wind',0,22,.5,' m/s'],['fog','Fog',0,1,.01]])])
}
const film=realUI({look:name=>name?chooseView(name):view,$,panel,add,fields,select,toast,close,redraw:()=>{invalidateDisplay();render()},restart:real=>{filmMode=false;reset(zone,{...sim.cfg,real})},get:()=>({sim,w,styles:()=>v.stage.looks,light:streetLight})})
on('film',()=>film.open())
on('weather',()=>sim.site?.real&&!replay?film.open():weatherPanel())
function vehiclePicker(){
 const vehicles=['concept','a6','avant','q4'],current=vehicles.indexOf((replay?.current??sim).ego.model??'concept')
 const locked=()=>!!recording||!!replay||!!loadingSession||sim.trip?.status==='driving'
 const model=select('Ego vehicle',['Concept','Audi A6 e-tron','Audi A6 Avant e-tron','Audi Q4 e-tron · A6 cabin'],current,i=>{
  load.hidden=i===current
  if(angle)angle.disabled=i!==current
 })
 model.id='egoModel'
 model.disabled=locked()
 add('<button class="secondary" id="loadEgo" hidden>Load vehicle & restart here</button>')
 const load=$('loadEgo')
 let angle
 load.onclick=async()=>{
  if(locked())return toast('Finish the current run first')
  const next=vehicles[model.selectedIndex],audi=isAudi(next)
  if(current===model.selectedIndex||!next)return
  if(next==='q4'){
   const previous=sim
   load.disabled=model.disabled=true
   load.textContent='Loading Q4…'
   try{await loadQ4()}
   catch{return toast('Could not load the Q4 body. Check public/q4-body.glb and retry.',6000)}
   finally{load.textContent='Load vehicle & restart here';load.disabled=model.disabled=locked()}
   if(locked()||previous!==sim||!load.isConnected||$('panel').hidden)return
  }
  close()
  drone.cabinIndex=0
  reset(zone,{...sim.cfg,egoModel:next,curbMode:'profile'})
  chooseView(audi?'cabin':'drone')
  toast(audi?(next==='q4'?'Q4':next==='avant'?'A6 Avant':'A6 Sportback')+' e-tron · Press J to change the cabin angle':'Concept · Drone view')
 }
 if(current){
  angle=select('Cabin angle',['Road','Cockpit','Passenger display'],drone.cabinIndex??0,i=>{
   drone.cabinIndex=i;chooseView('cabin')
   if($('cameraView'))$('cameraView').selectedIndex=2
  })
  angle.id='cabinAngle'
 }
}
// Kind of camera and how much of each effect: 0 none, 1 as this camera, more is stronger. get and set exchange {preset, amounts}
// pick: false when the imager is chosen elsewhere
function cameraLook(now,get,set,prefix='look',pick=true){
 const names=Object.keys(LOOK_PRESETS),kind=pick&&select('Camera',names.map(k=>LOOK_PRESETS[k].name),names.indexOf(now.preset),i=>{set(readLook({preset:names[i],amounts:get().amounts}));show()});if(kind)kind.id=prefix+'Preset'
 const note=document.createElement('p');content.append(note);const from=content.children.length,a={...now.amounts}
 fields(a,[['noise','Sensor noise',0,3,.1,' ×'],['lens','Lens distortion',0,2,.1,' ×'],['fringe','Colour fringe',0,3,.1,' ×'],['corner','Darker corners',0,1.5,.1,' ×'],['blur','Blur',0,3,.1,' ×'],['sharp','Sharpening',0,3,.1,' ×']],()=>set(readLook({preset:get().preset,amounts:a})))
 const rows=[...content.children].slice(from),show=()=>{const p=LOOK_PRESETS[get().preset];note.textContent=pick?p.note:'';note.hidden=!pick;for(const r of rows)r.hidden=get().preset==='off'};show()
}
// The image sensor of one camera of the rig: which part, how many of its pixels, what it does against LED flicker, and how far it sees
const lookOn=(c,x)=>{if(x.preset==='off'){delete c.look;return}if(!c.optics)Object.assign(c,c.sigma!=null?{optics:true}:lensPreset);const {limited,...o}=cameraSettings(x,c);Object.assign(c,o)}
function imagerPicker(c){
 add('<h3>Imager</h3>')
 if(!v.opticalSupport){add('<p>Imagers need half-float color rendering. This graphics card does not offer it.</p>');return}
 const names=Object.keys(LOOK_PRESETS),look=c.look??readLook(),m=IMAGERS[look.preset],again=()=>{v.resetOptics();v.prepareRig(rigCost(rig));cameraPanel()}
 select('Image sensor',names.map(k=>k==='off'?'None: clean picture':LOOK_PRESETS[k].name),names.indexOf(look.preset),i=>{const x=readLook({preset:names[i],amounts:look.amounts}),n=IMAGERS[x.preset];if(n)Object.assign(c,(({width,height})=>({width,height}))(sizes(n).find(s=>s.width<=1928)));else if(x.preset==='dash')Object.assign(c,{width:1920,height:1080});lookOn(c,x);again()}).id='sensorPreset'
 add('<p>'+LOOK_PRESETS[look.preset].note+'</p>')
 if(m){
  const all=sizes(m),own=all.findIndex(s=>s.width===c.width&&s.height===c.height),word=s=>s.width+' × '+s.height+(s.full?' · every pixel':' · '+s.k+' × '+s.k+' pixels as one')
  select('Picture size',[...all.map(word),...(own<0?['Own size: '+c.width+' × '+c.height]:[])],own<0?all.length:own,i=>{if(!all[i])return;c.width=all[i].width;c.height=all[i].height;lookOn(c,c.look);again()}).id='imagerSize'
  if(m.led)select('LED lamps',['Less flicker (LFM on)','As they are (LFM off)'],look.led===false?1:0,i=>{lookOn(c,{...look,led:i?false:undefined});again()}).id='imagerLed'
  else add('<p>No mode against LED flicker is published for this imager: traffic lights can look dark in single pictures by day.</p>')
  add('<p id="imagerReach"></p>')
 }
 add('<div class="split"><button id="imagerAll">Use for all cameras</button><button id="imagerCompareGo">Compare imagers</button></div>')
 on('imagerAll',()=>{let n=0;for(const q of rig){if(q===c||isCalibrated(q))continue;if(m){const same=sizes(m).find(s=>s.width===c.width)??sizes(m)[1];q.width=same.width;q.height=same.height}lookOn(q,look);n++}again();toast('Imager set for '+(n+1)+' cameras')})
 on('imagerCompareGo',async()=>{const {comparePanel}=await import('./imager-compare.js');v.update(sim,w);comparePanel(c,{base:lensPreset,shot:q=>v.sensor(sim,w,q,false,null,.93),done:()=>{v.resetOptics();invalidateDisplay()}})})
}
function imagerReach(c){const e=$('imagerReach'),m=IMAGERS[c.look?.preset];if(!e||!m)return;const r=reach(m,c);e.textContent='Lens '+r.focal.toFixed(1)+' mm for '+Math.round(c.fov)+'°. '+r.perDegree.toFixed(0)+' pixels per degree. A person 100 m away is '+Math.round(r.person)+' pixels tall in the recording'+(c.width<m.px[0]*.98?', '+Math.round(r.personFull)+' on the imager.':'.')}
function cameraPanel(){
 navMap.close();panel('Cameras & drone')
 vehiclePicker()
 fields(drone,[['lift','Seat height',-4,16,1,' cm']],()=>{chooseView('cabin');$('cameraView').selectedIndex=2})
 content.lastElementChild.querySelector('input').id='seatLift'
 const scan=select('3DGS City',['Original road','Campus crossing'],(replay?.meta?.config??sim.cfg).cityScan?1:0,i=>{
  sim.cfg.cityScan=!!i;controller.clear();invalidateDisplay()
 })
 scan.id='cityScan';scan.disabled=!!sim.garage||!v.world.scan||!!recording||!!replay||sim.trip?.status==='driving'
 if(!v.world.scan)add('<p>Campus scan unavailable. Original road active.</p>')
 const suspension=select('Suspension',rideNames,(replay?.current??sim).ego.ride?(replay?.meta?.config??sim.cfg).suspension??1:0,i=>{
  selectRide(sim,i);controller.clear();invalidateDisplay()
 })
 suspension.id='suspension';suspension.disabled=!!sim.ego.body||!!recording||!!replay||sim.trip?.status==='driving'
 select('View',['Drone','Front','Cabin','Sensor'],views.indexOf(view),i=>chooseView(views[i])).id='cameraView'
 fields(drone,[['back','Follow distance',3,25,.1,' m'],['height','Height',1.2,15,.1,' m'],['side','Side offset',-6,6,.1,' m'],['tilt','Tilt',-10,52,1,'°'],['fov','Vertical FOV',35,95,1,'°']])
 add('<h3>Camera look</h3>')
 cameraLook(v.screenLook.choice,()=>v.screenLook.choice,x=>{v.screenLook.choice=x;try{localStorage.setItem('camera-look',JSON.stringify(x))}catch{}})
 add('<p>Shows the view as this camera would take it. It changes only the screen. Recorded cameras have their own setting under Sensors.</p>')
 add('<h3>Recording</h3>')
 if(!recording&&!replay){
  const limits=[0,1024,4096]
  select('Storage',['Single clip','Continuous · 1 GiB','Continuous · 4 GiB'],limits.indexOf(captureLimit),i=>captureLimit=limits[i])
  add('<p>Continuous mode saves numbered ZIP clips to this browser, with one shared sensor clock. Recording stops near the selected size, at 180,000 states or 4,096 parts, or earlier if the encoder or storage fills.</p>')
 }
 add('<h3>Sensor rig</h3>')
 if(!replay)add('<p id="rigStatus">'+(isC1Calibration(rig)?'C1 calibrated · Brown–Conrady · 4 × 960 × 512':mode>1?'C1 pinhole · 4 × 960 × 512':rig.length+(rig.length===1?' camera':' cameras'))+'</p>')
 if(mode>1||recording||replay){add('<p>Camera settings are locked during capture, external control and replay.</p>');return}
 add('<div class="split"><button id="single">Front only</button><button id="c1">C1 · Four</button><button id="refe">v6.1 · Six</button></div>')
 add('<div class="split"><button id="saveRig">Export rig</button><button id="loadRig">Import rig</button><input id="rigFile" type="file" accept=".json,application/json" hidden></div>')
 on('saveRig',()=>{
  try{
   const a=document.createElement('a')
   a.href=URL.createObjectURL(new Blob([rigProfile(rig)],{type:'application/json'}))
   a.download='TaniWorld-rig.json';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }catch(err){toast(err.message)}
 })
 on('loadRig',()=>$('rigFile').click())
 $('rigFile').onchange=async e=>{
  const file=e.target.files[0];if(!file)return
  try{
   if(file.size>32*1048576)throw Error('Rig file is too large')
   const loaded=readRig(JSON.parse(await file.text()))
   if(mode>1||recording||replay||!e.target.isConnected)return
   const issue=loaded.map(v.sensorIssue).find(Boolean)
   if(issue)throw Error(issue)
   rig=loaded;camIdx=0;v.resetOptics();v.prepareRig(rigCost(rig));cameraPanel();toast('Loaded '+rig.length+(rig.length===1?' camera':' cameras'))
  }catch(err){toast('Cannot load rig · '+err.message,5000)}
  e.target.value=''
 }
 on('c1',()=>{rig=c1Rig();camIdx=0;cameraPanel()});on('single',()=>{rig=[camera()];camIdx=0;cameraPanel()});on('refe',()=>{rig=refeRig();camIdx=0;cameraPanel()})
 add('<div class="split"><button id="opticalRig">Six · Auto</button><button id="brown">C1 · Calibrated</button></div>')
 $('brown').disabled=!v.opticalSupport
 on('brown',()=>{rig=calibratedRig();camIdx=0;v.resetOptics();v.prepareRig(rigCost(rig));cameraPanel()})
 add('<button id="imagerRig">Six cameras with real imagers</button>')
 $('imagerRig').disabled=!v.opticalSupport
 on('imagerRig',()=>{rig=imagerRig();camIdx=0;v.resetOptics();v.prepareRig(rigCost(rig));cameraPanel()})
 $('opticalRig').disabled=!v.opticalSupport
 if(!v.opticalSupport)add('<p>Optical capture requires half-float color rendering. The pinhole rig remains available.</p>')
 on('opticalRig',()=>{rig=cameraRig();camIdx=0;v.resetOptics();cameraPanel()})
 select('Camera',rig.map(c=>c.name),camIdx,i=>{camIdx=i;v.resetPreview();cameraPanel()})
 add('<div class="split"><button id="plus">+ Add camera</button><button id="minus">Remove</button></div>')
 on('plus',()=>{let i=1;while(rig.some(c=>c.name==='camera_'+i))i++
  rig.push(camera('camera_'+i,180,0,-1.7));camIdx=rig.length-1;cameraPanel()})
 $('plus').disabled=rig.length>=128
 $('minus').disabled=rig.length<2
 on('minus',()=>{rig.splice(camIdx,1);camIdx=0;cameraPanel()})
 const c=rig[camIdx]
 select('Ground truth',['3D boxes','Boxes + depth + IDs'],c.maps?1:0,i=>{
  if(i){c.maps=true;v.warm(sim,w,rig);last=performance.now()}
  else delete c.maps
  cameraPanel()
 })
 if(c.maps)add('<p>Two 16-bit PNGs per frame for this camera. Depth in cm and visible actor IDs. Adds a geometry pass and storage.</p>')
 if(isCalibrated(c)){
  const {tickMiB,mpPerSecond,scratchMiB,mapMiB,rayMiB}=rigCost(rig)
  add('<p>'+mpPerSecond.toFixed(1)+' MP/s · '+tickMiB.toFixed(1)+' MiB per full tick · '+scratchMiB.toFixed(1)+' MiB HDR · '+rayMiB+' MiB shared ray map'+(mapMiB?' · '+mapMiB.toFixed(1)+' MiB label buffers':'')+'.</p>')
  add('<p>Fixed C1 camera · 10 Hz. Focal lengths 772.5 / 732.44 px. Optical center 480 / 265.48 px. Five lens coefficients. The complete preset stays active in REFe modes.</p><div class="split"><button id="previewLens">Preview sensor</button><button id="freeLens">Edit as pinhole</button></div>')
  on('previewLens',()=>{chooseView('sensor');close()})
  on('freeLens',()=>{delete c.profile;c.optics=false;v.resetOptics();cameraPanel()})
  add('<p>Mount at '+c.forward.toFixed(3)+' m forward, '+c.right.toFixed(3)+' m right, '+c.up.toFixed(3)+' m above road. Yaw '+c.yaw.toFixed(3)+'°, pitch '+c.pitch.toFixed(3)+'°, roll '+c.roll.toFixed(3)+'°.</p>')
  return
 }
 imagerPicker(c)
 add('<h3>Picture & mount</h3>')
 fields(c,[['width','Width · px',128,5888,1,'','number'],['height','Height · px',96,3072,1,'','number'],['fps','Frames / s',1,60,1],['fov','Horizontal FOV',25,150,1,'°'],['exposure','Exposure gain',.1,4,.05,'×'],['right','Right',-4,4,.01,' m'],['up','Height',.1,6,.01,' m'],['forward','Forward',-4,4,.01,' m'],['yaw','Yaw',-180,180,.5,'°'],['pitch','Pitch',-90,90,.5,'°'],['roll','Roll',-180,180,.5,'°']])
 add('<h3>Lens & response</h3>')
 select('Image model',v.opticalSupport?['Pinhole','Optical']:['Pinhole'],c.optics?1:0,i=>{
  if(i)Object.assign(c,c.sigma!=null?{optics:true}:lensPreset)
  else{c.optics=false;delete c.look}
  v.resetOptics();cameraPanel()
 })
 if(c.optics){
  select('Exposure',['Manual','Automatic'],c.auto?1:0,i=>{c.auto=!!i;v.resetOptics();cameraPanel()})
  if(c.auto)fields(c,[['middleGray','Meter target',.05,.42,.005],['slew','Adaptation',.5,12,.5,' EV/s']])
  if(c.look)cameraLook(c.look,()=>c.look??readLook(),x=>{lookOn(c,{...x,...(c.look?.led===false?{led:false}:{})});v.resetPreview()},'sensor',false)
  if(c.look)add('<p>Lens, blur and corners below come from the imager\'s typical lens. You can change them. '+(cameraSettings(c.look,c).limited?'This lens would bend more than the recorder supports; the strongest supported value is used. ':'')+'Boxes, depth and IDs follow the lens and never get noise.</p>')
  fields(c,[['cornerK','Radial at corner',-.12,.2,.001],['sigma','Optical blur',0,2,.02,' px'],['vignette','Corner falloff',0,2,.05,' EV'],['veil','Veiling light',0,.05,.001],...(c.look?[]:[['noise','Noise level',0,2,.05]])])
  add('<div class="split"><button id="previewLens">Preview sensor</button></div>')
  on('previewLens',()=>{chooseView('sensor');close()})
  add('<p>Optical preview meters at display rate. Capture uses the selected sensor rate and saves the measured gain for every frame. Exposure gain acts as compensation in automatic mode.</p>')
 }
 add('<p id="cost"></p>')
 function reportCost(){
  imagerReach(c)
  const {tickMiB,scratchMiB,mapMiB,mpPerSecond}=rigCost(rig),cost=$('cost')
  const msg=tickMiB>128?'Capture blocked above 128 MiB per tick. ':scratchMiB>85||mpPerSecond>110?'Heavy rig. Check frame timing before use. ':''
  cost.textContent=msg+mpPerSecond.toFixed(1)+' MP/s · '+tickMiB.toFixed(1)+' MiB per full tick · '+scratchMiB.toFixed(1)+' MiB HDR'+(mapMiB?' · '+mapMiB.toFixed(1)+' MiB label buffers':'')+'.'
  cost.style.color=msg?'#ffc68a':''
 }
 for(const i of content.querySelectorAll('input'))i.addEventListener(i.type==='range'?'input':'change',reportCost)
 reportCost()
 add('<p>Sensor output excludes the HUD and ego body. Choose C1 · Calibrated before switching to REFe for the calibrated optics. Other rigs switch to C1 pinhole.</p>')
}
on('rig',cameraPanel)
on('traffic',()=>{
 if(recording||replay)return toast('Finish the current run first')
 const opts={...sim.cfg}
 panel('Traffic & pedestrians','<p>Changes take effect on restart. The seed fixes initial traffic variation.</p>')
 // Keep the alternative oncoming rule in the offline scenario harness only.
 select('Traffic response',['Reference','Progressive starts'],opts.smoothTraffic?1:0,i=>opts.smoothTraffic=!!i).id='trafficResponse'
 select('Street events',['Off','Occasional','Frequent'],opts.incidents??0,i=>{if(i)opts.incidents=i;else if(zones[zone].incidents)opts.incidents=0;else delete opts.incidents}).id='streetEvents'
 select('Pedestrian wardrobe',['Mixed','Light & office','Winter coats'],opts.wardrobe??0,i=>opts.wardrobe=i)
 select('Mill Narrows priority',['Arrival order','Ego first','Oncoming first'],opts.meeting??0,i=>opts.meeting=i)
 select('Roadworks crew',['Off','Inspection patrols'],opts.workCrew?1:0,i=>opts.workCrew=!!i)
 select('Orchard following',['Route only','Curve preview'],opts.orbitPreview?1:0,i=>opts.orbitPreview=!!i)
 const mu=[0,1,.75,.45,.25,.12]
 select('Ego tire grip',['Reference','μ 1.00','μ 0.75','μ 0.45','μ 0.25','μ 0.12'],mu.indexOf(opts.friction||0),i=>opts.friction=mu[i]).id='egoFriction'
 select('Rolling drag',['Reference','Smooth near rest'],opts.rolling==='smooth'?1:0,i=>opts.rolling=i?'smooth':'reference')
 select('A6 overtaking',['Off','Freight Pass','All starts'],opts.passing,i=>opts.passing=i)
 fields(opts,[['approach','A6 car starts behind',30,95,1,' m'],['truckSpeed','Freight speed',55,90,1,' km/h'],['courtesy','Lane change courtesy',0,.6,.05],['rearLimit','Follower brake limit',1.8,4,.1,' m/s²'],['density','Main road cars',0,75],['sideTraffic','Cross cars per approach',0,5],['promenade','Promenade cars',0,48],['transit','Promenade buses',0,1],['overhead','Bridge cars per direction',0,5],['circleCars','Orchard cross traffic',0,18],['yieldGap','Roundabout gap',3.3,6.6,.1,' s'],['bike','Canal Passage cyclist',0,1],['walkers','Crossings & paths',0,28],['shopWalkers','Shopping streets',0,36],['pace','Traffic speed',.35,1.35,.05,'×'],['gap','Following gap',.75,3,.05,' s'],['seed','Seed',1,999999,1,'','number']])
 add('<button class="primary" id="apply">Apply & restart</button>')
 on('apply',()=>{userEvents=opts.incidents;reset(zone,opts);close()})
})
function calibrateWheel(){
 if(replay||recording||mode===1||mode>=3){
  settings()
  return toast('Set up the wheel in Manual or Manual + shadow before recording',4500)
 }
 panel('Wheel & pedals')
 wheelLock.reset();keys.clear()
 calibrating=wheelPanel(content,wheelProfile,profile=>{
  const stored=saveProfile(profile)
  wheelProfile=profile;input=2
  close()
  toast(stored?'Wheel active · K for keyboard':'Wheel active for this tab · Profile storage unavailable',4000)
 },settings)
}
const sound=audioDevice()
function soundUpdate(force=false){
 if(!sound.active)return
 const state=replay?.current??sim
 sound.update(state,replay?state.weather:w,view,!loadingSession&&!calibrating&&(replay?replay.play:!paused),force)
}
function soundIcon(){
 $('sound').innerHTML=icon(sound.active?'volume':'mute')
 $('sound').style.color=sound.active?'var(--a)':''
 $('sound').title=sound.active?'Driving audio · On':'Driving audio · Off'
}
async function toggleSound(){
 const button=$('enableSound')
 if(button)button.disabled=true
 try{
  if(sound.active)await sound.dispose()
  else await sound.enable()
  soundUpdate(true)
 }catch(err){toast('Driving audio unavailable · '+err.message,5000)}
 finally{
  soundIcon()
  if(button?.isConnected){
   button.disabled=false
   button.textContent=sound.active?'Mute driving audio':'Enable driving audio'
   button.setAttribute('aria-pressed',String(sound.active))
  }
 }
}
function mixer(){
 if(!$('panel').hidden&&$('enableSound')){close();return}
 panel('Driving audio')
 add('<button class="primary" id="enableSound" style="width:100%" aria-pressed="'+sound.active+'">'+(sound.active?'Mute driving audio':'Enable driving audio')+'</button>')
 on('enableSound',toggleSound)
 const m=sound.mix
 select('Listening position',['Follow view','Cabin','Exterior'],m.listener,i=>{m.listener=i;soundUpdate(true)}).id='listening'
 fields(m,[['level','Master volume'],['motor','Electric motor'],['road','Tire contact'],['air','Wind'],['traffic','Other vehicles']].map(([key,title])=>[key,title,0,100,1,'%']),()=>soundUpdate(true))
 add('<h3>Inside the cabin</h3>')
 fields(m,[['cabin','Indicators & wipers',0,100,1,'%']],()=>soundUpdate(true))
 select('Radio',['Off','After Hours','Transit'],m.station,i=>{m.station=i;soundUpdate(true)}).id='station'
 fields(m,[['radio','Radio level',0,100,1,'%']],()=>soundUpdate(true))
 add('<p>Replay synthesizes sound from saved motion and weather. The radio plays original instrumental loops. Audio stays out of camera recordings and REFe inputs.</p>')
}
on('sound',mixer)
soundIcon()
document.addEventListener('visibilitychange',()=>soundUpdate(true))
window.addEventListener('pagehide',()=>sound.silence())
// Compile weather-specific materials while the car is stationary. All
// views are discarded here. Only the normal acquisition loop may dispatch.
function canPrepareWeather(){
 return mode===0&&!replay&&!loadingSession&&!recording&&!calibrating&&Math.abs(sim.ego.v)<.01
}
async function prepareWeather(){
 if(!canPrepareWeather())return toast('Stop in Manual before preparing camera weather')
 const cams=calibratedRig()
 const invalid=cams.map(v.sensorIssue).find(Boolean)
 if(invalid)return toast(invalid,5200)
 const passes=[
  ['Rain',{rain:.84,snow:0,clouds:.81,hour:15.7}],
  ['Snow',{season:'winter',hour:12.3,rain:0,snow:.79,fog:.29}],
  ['Wet night',{hour:22.3,rain:.45,snow:0}],
  ['Current weather',{}]
 ]
 const token=loadingSession=new AbortController(),start=performance.now()
 try{
  close();keys.clear();wheelLock.reset()
  $('indexing').hidden=false
  $('cancelLoad').focus()
  for(const [i,[name,preset]] of passes.entries()){
   $('loadProgress').textContent='Preparing C1 cameras · '+name+' · '+(i+1)+' / '+passes.length
   // Paint the progress text before each synchronous GPU read.
   await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
   token.signal.throwIfAborted()
   const sky={...w,...preset}
   v.resetOptics();v.update(sim,sky)
   v.captureRig(sim,sky,cams)
   v.show(sim,sky,'front')
  }
  toast('C1 weather prepared in '+((performance.now()-start)/1000).toFixed(1)+' s')
 }catch(error){
  toast(token.signal.aborted?'Camera preparation cancelled':'Weather preparation failed · '+error.message,5000)
 }finally{
  if(loadingSession===token){
   if(!batchReads)v.releaseRig()
   v.resetOptics();invalidateDisplay();keys.clear();wheelLock.reset()
   loadingSession=null;$('indexing').hidden=true
   render();last=performance.now();accumulator=0
  }
 }
}
function settings(){
 panel('Simulation settings')
 vehiclePicker()
 const tune=select('REFe control',['Original','Short horizon + DDC'],(replay?replay.meta.config:sim.cfg).refeMode==='feedback'?1:0,i=>{
  sim.cfg.refeMode=i?'feedback':'original'
  if(i)sim.ego.junctionsOnly=true
  else delete sim.ego.junctionsOnly
  $('feedbackNote').hidden=!i
  controller.clear()
 })
 tune.id='refeControl'
 add('<p id="feedbackNote" class="sub">Experimental. C1 can miss red lights and drive too slowly. To match the comparison, set Main signals to Near + far side in Weather.</p>')
 $('feedbackNote').hidden=!tune.selectedIndex
 tune.title='Short horizon uses measured steering, a bounded acceleration input and junction commands. A red light can still be missed.'
 tune.disabled=!!recording||!!replay||sim.trip?.status==='driving'
 const physics=replay?replay.meta.config:sim.cfg
 if(physics.egoModel==='q4'){
  const curb=select('Q4 Promenade curbs',['Body box','Tire profile · experimental'],physics.marketTires?1:0,i=>{
   if(i)sim.cfg.marketTires=true
   else delete sim.cfg.marketTires
  })
  curb.id='marketTires';curb.disabled=tune.disabled
  curb.title='This setting applies to the two Promenade entrances. Q4 tires are always checked on the four short street corners.'
 }
 add('<div id="enginePanel"></div>')
 enginePicker($('enginePanel'),controller.engine,v=>controller.selectEngine(v),!!recording||!!replay||sim.trip?.status==='driving',
  mode>1?null:()=> (isC1Calibration(rig)?calibratedRig():c1Rig()).map(calibrate),mode!==2&&mode!==3)
 select('Quality',profiles,profiles.indexOf(quality),i=>setQuality(profiles[i]))
 const pace=document.createElement('label')
 pace.className='field'
 pace.innerHTML='<span>Sync pace</span><select id="syncPace"><option>Display steps</option><option>Fast capture</option></select>'
 content.append(pace)
 const speed=pace.lastElementChild
 speed.selectedIndex=+fastSync
 speed.disabled=!!recording||!!replay||sim.trip?.status==='driving'
 speed.onchange=()=>{fastSync=!!speed.selectedIndex;accumulator=0}
 add('<label class="field"><span>Sync JPEGs</span><select id="syncJPEG"></select></label>')
 const enc=$('syncJPEG')
 jpegOptions(enc,syncJPEG)
 enc.disabled=speed.disabled||mode===2||mode===3
 const reads=select('REFe camera reads',['One at a time','Batch four'],+batchReads,i=>{
  batchReads=!!i
  if(!batchReads)v.releaseRig()
 })
 reads.id='cameraReads'
 add('<button class="secondary" id="prepareWeather">Prepare C1 weather</button><p>Stop in Manual before recording. This loads rain, snow and night effects for the current scene. It takes a few seconds. No frames are saved or sent.</p>')
 $('prepareWeather').disabled=!canPrepareWeather()
 on('prepareWeather',prepareWeather)
 reads.title='Batch four queues all 960 × 512 views before encoding. Parallel workers use their own queue.'
 const readState=()=>{reads.disabled=speed.disabled||mode===4&&syncJPEG==='workers'}
 readState()
 enc.onchange=()=>{syncJPEG=enc.value;readState();if(syncJPEG==='workers')v.releaseRig()}
 add('<label class="field"><span>Sync planner</span><select id="syncPlanner"></select></label><p class="engineNote" id="syncHelp"></p>')
 const planner=$('syncPlanner'),help=$('syncHelp')
 rateOptions(planner,controller.syncTicks)
 planner.disabled=speed.disabled||mode===2||mode===3
 const cadenceNote=()=>{
  help.textContent=rateWarning(controller.syncTicks)
  help.classList.toggle('warn',controller.syncTicks>6)
 }
 planner.onchange=()=>{
  controller.setIntervalTicks(+planner.value);accumulator=0;cadenceNote()
 }
 cadenceNote()
 const renderRate=select('Live & shadow display',['Full rate','30 Hz target','20 Hz target','10 Hz target'],[0,30,20,10].indexOf(shadowHz),i=>{shadowHz=[0,30,20,10][i]})
 renderRate.disabled=!!recording||!!replay
 select('Input',['Keyboard','Gamepad','Wheel & pedals'],input,i=>{
  if(i===2)return calibrateWheel()
  input=i;wheelLock.reset();keys.clear()
  $('wheelStatus').hidden=true
 })
 add('<button class="secondary" id="wheelSetupButton"></button><p>Gamepad uses left stick steering, right trigger throttle and left trigger brake. Wheel setup detects steering and pedals across browser-visible controllers. K returns to keyboard.</p>')
 $('wheelSetupButton').textContent=wheelProfile?'Check saved wheel profile':'Calibrate wheel & pedals'
 $('wheelSetupButton').onclick=calibrateWheel
 add('<h3>ROS 2</h3><button class="secondary" id="rosOpen">ROS 2 link</button>')
 on('rosOpen',()=>openRos().catch(e=>toast('ROS 2 unavailable · '+e.message,5000)))
 add('<h3>Driving stack</h3><p>Manual + shadow logs predictions while you drive. Reduce the live or shadow display rate to leave more GPU time for inference. Physics and camera schedules stay at 60 Hz and 10 Hz. In live and shadow, each capture refreshes the display. External stack uses validated controls only. Start REFe defaults to FP32. Select an engine here or in Navigator. TensorRT accelerates image processing and retains the FP32 planner. Fast capture advances the selected interval after each synchronized response. Display steps spreads the same physics ticks over the configured interval. In Manual, choose the rig and use Warm up engine before a live TensorRT drive. A cold start can miss a live deadline. Use 10 Hz for the original six physics ticks per response. This may run slower than wall time. External · live brakes when a plan is older than 24 ticks or 400 ms from dispatch. Camera rendering adds time before dispatch. Replay shows the age measured from capture. Only the external and shadow modes send four C1 JPEGs and ego inputs to 127.0.0.1 on port 8787.</p><h3>Runtime</h3><p id="runtime"></p>')
 const info=v.renderer.info.render
 $('runtime').textContent=$('world').width+' × '+$('world').height+' px · '+info.calls+' draw calls · '+info.triangles.toLocaleString()+' triangles · 60 Hz simulation'
}
on('settings',settings)
on('help',()=>{
 panel('Driving controls')
 for(const [label,key] of [['Accelerate','W / ↑'],['Brake','S / ↓ / Space'],['Steer','A D / ← →'],['Drive or reverse at rest','X'],['Align at tight curb when prompted in reverse','Hold Z'],['Use keyboard','K'],['Left, right or hazard lights','Q / E / B'],['Drone · Front · Cabin · Sensor','1 2 3 4'],['Audi cabin angle','J'],['Seat height','PgUp / PgDn'],['Expand map','G'],['Change sensor','[ ]'],['Cycle camera','C'],['Replay analysis','I'],['Replay sample','← / →'],['Pause or resume','P'],['Restart location','R'],['Navigator','N'],['Record or stop','V'],['Return to manual','M'],['Hide or show HUD','H'],['Full screen','F'],['Close panel','Esc']])add('<div class="field"><span>'+label+'</span><kbd>'+key+'</kbd></div>')
 add('<p>Open Navigator to choose a start, destination and driver. Route pilot in the mode menu follows an open-ended circuit. Use Replay to inspect saved sessions.</p>')
 add('<h3>Credits</h3><p>Traffic vehicles, motorcycles and helmets: authors on Sketchfab via Objaverse, CC BY 4.0. People: Microsoft Rocketbox, MIT. Robots: Unitree, BSD 3-Clause. Nature and skies: Poly Haven, CC0. All authors are listed in docs/assets.md and docs/notes-111.</p>')
})
let reverse=false,manualSignal=0,arrowKeys=false
window.addEventListener('keydown',e=>{
 if(graph.open||$('parkDialog')?.open)return
 if(loadingSession){if(e.key==='Escape')loadingSession.abort();return}
 if(calibrating){if(e.key==='Escape')close();return}
 if(e.ctrlKey||e.altKey||e.metaKey||e.key!=='Escape'&&['INPUT','SELECT'].includes(e.target.tagName))return
 const k=e.key.toLowerCase()
 if([' ','arrowleft','arrowright','arrowdown','arrowup'].includes(k))e.preventDefault()
 keys.add(k)
 if(e.repeat)return
 if(k==='escape'){navMap.close();close()}
 if(k==='g'){close();navMap.toggle()}
 if(view==='cabin'&&(k==='pageup'||k==='pagedown')){
  e.preventDefault();drone.lift=clamp(drone.lift+(k==='pageup'?1:-1),-4,16)
  if($('seatLift')){$('seatLift').value=drone.lift;$('seatLift').dispatchEvent(new Event('input'))}
  invalidateDisplay();toast('Seat height · '+drone.lift+' cm')
 }
 if(k==='p')pause()
 if(k==='?')$('help').click()
 if(k==='h'){$('hud').hidden=showHud;showHud=!showHud}
 if(k==='f')full()
 if(k==='j'&&isAudi((replay?.current??sim).ego.model)){
  drone.cabinIndex=((drone.cabinIndex??0)+1)%3
  chooseView('cabin')
  if($('cabinAngle'))$('cabinAngle').selectedIndex=drone.cabinIndex
  if($('cameraView'))$('cameraView').selectedIndex=2
 }
 if(k==='c')chooseView(views[(views.indexOf(view)+1)%(replay?3:4)])
 if(!replay&&view==='sensor'&&(k==='['||k===']'))cycleSensor(k==='['?-1:1)
 if('1234'.includes(k)&&k.length===1)chooseView(views[Number(k)-1])
 if(replay){
  if(k==='arrowleft'||k==='arrowright')jump(clamp(replay.desired+(k==='arrowright'?1:-1),0,replay.rows.length-1))
  if(k==='i')$('inspect').click()
  return
 }
 if(k.startsWith('arrow'))arrowKeys=true
 else if(['w','a','s','d'].includes(k))arrowKeys=false
 if((mode===0||mode===2)&&['q','e','b'].includes(k)){
  const side=k==='q'?-1:k==='e'?1:2;manualSignal=manualSignal===side?0:side
 }
 if(k==='k'&&(mode===0||mode===2)){input=0;wheelLock.reset();keys.clear();toast('Keyboard active');close()}
 if(k==='n')$('navigator').click()
 if(k==='m'){if(recording)stopRecording('manual override');setMode(0)}
 if(k==='v')$('record').click()
 if(k==='r')reset()
 if(k==='x'&&Math.abs(sim.ego.v)<.3)reverse=!reverse
})
window.addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()))
window.addEventListener('blur',()=>{keys.clear();wheelLock.reset()})
window.addEventListener('gamepaddisconnected',()=>wheelLock.reset())
document.addEventListener('visibilitychange',()=>wheelLock.reset())
function drive(){
 const rosCommand=ros?.command()
 if(rosCommand)return rosCommand
 if(mode===1){
  const auto=tools.command(sim);if(auto)return auto
  const cmd=pilot(sim);return sim.garage||sim.ego.body?cmd:{...cmd,reverse:false}
 }
 if(mode>=3){
  const cmd=controller.get(sim.tick)
  return {...cmd,reverse:!!sim.garage&&(cmd.reverse??(sim.ego.gear<0))}
 }
 const stop=keys.has(' ')||keys.has('s')||keys.has('arrowdown')
 if(input===2){
  const snap=sample(gamepads()),values=normalized(wheelProfile,snap)
  const q=wheelLock.step(values,performance.now(),!document.hidden&&document.hasFocus(),released(wheelProfile,snap,values))
  q.angle=handwheel(wheelProfile,snap)
  if(stop){q.brake=1;q.throttle=0}
  return {indicator:manualSignal,reverse,steer:q.steer,throttle:q.throttle,brake:q.brake,wheel:q}
 }
 const pad=input===1?gamepads()[0]:null
 const axis=pad?.axes[0]||0,steer=Number(keys.has('d')||keys.has('arrowright'))-Number(keys.has('a')||keys.has('arrowleft'))
 return {indicator:manualSignal,steer:(input===0?keyboardSteer(sim,steer,reverse,keys.has('z')):steer||(Math.abs(axis)>.07?axis:0))/Math.max(1,Math.abs(sim.ego.v)*.123),throttle:stop?0:keys.has('w')||keys.has('arrowup')?1:pad?.buttons[7]?.value||0,brake:stop?1:pad?.buttons[6]?.value||0,reverse}
}
const MiB=1048576
tools=studio({$,on,toast,panel,add,fields,select,close,v,invalidate:invalidateDisplay,get sim(){return sim},get w(){return w},get zone(){return zone},get mode(){return mode},get replay(){return replay},get recording(){return recording},
 reset,pause,setMode,ready:()=>opening?.task??Promise.resolve(),seek:i=>jump(i),redraw:()=>render(),rigCamera:()=>rig[camIdx],
 environment(env){
  if(env.timeOfDay!=null)w.hour=env.timeOfDay%24
  const q=env.weather??{}
  for(const [k,to] of [['rain','rain'],['snow','snow'],['cloud','clouds']])if(q[k]!=null)w[to]=q[k]
  // OpenSCENARIO gives fog as a visual range in metres.
  if(q.fog!=null)w.fog=q.fog>0&&q.fog<1200?Math.min(1,(Math.max(0,3/q.fog-.0024)/.0185)**(1/1.65)):0
  invalidateDisplay()
 }})
let captureLimit=0,clipTarget=60,session=null
const saving=new Set(),draining=new Set()
let latestID=0
function runID(){latestID=Math.max(Date.now(),latestID+1);return latestID}
function startClip(){
 recording=new Recording(sim,rig,sim.garage&&mode===1?'Parking pilot':modeNames[mode],sim.garage?[]:v.world.parked)
 if(graph.active)recording.meta.runGraph={origin:graph.active.origin,config:structuredClone(graph.active.config)}
 if(mode>1){
  recording.meta.engine=controller.engine
  recording.meta.cameraReadPolicy=mode===4&&syncJPEG==='workers'?'workers':batchReads?'batch-if-available':'single'
  recording.meta.jpegQuality=.92
 }
 if(mode===3){
  recording.meta.liveTargetHz=shadowHz
  recording.meta.driverHz=60
  recording.meta.driverConvention='Actions at 60 Hz. tick is the resulting state. sourceTick identifies the planner image. ageMs is measured from dispatch to use. sensorAgeMs starts before rendering. The 400 ms limit starts at dispatch. Fallback means full braking. Prediction is a 20 Hz display snapshot.'
 }
 if(mode===4){
  recording.meta.syncPace=fastSync?'immediate':'paced'
  recording.meta.syncTicks=controller.syncTicks
  recording.meta.syncJPEG=syncJPEG
  if(visionBrakes.has(sim.trip))recording.meta.signalAssist=signalVersion
 }
 if(mode===0||mode===2){
  recording.meta.driverHz=60
  if(mode===2)recording.meta.shadowTargetHz=shadowHz
  recording.meta.driverConvention='actions holds the normalized driver request applied at each 60 Hz tick after the initial state. tick is the resulting state. steer is right-positive. Throttle and brake are 0 to 1. In shadow, result.tick identifies the image, result.arrived is the integration tick at receipt. Shadow results never control the car.'
 }
 Object.assign(recording.meta,{build,quality,photo:w.photo===true,landLight:w.landLight===true,sodium:w.sodium===true,roadWeather:w.roadWeather,tyreSpray:w.tyreSpray,rollingWheels:w.rollingWheels,rearOptics:w.rearOptics,frontOptics:w.frontOptics,fittedTrim:w.fittedTrim,roadFilm:w.coachwork?w.roadFilm:0,coachwork:w.coachwork,amberSignals:w.amberSignals,unmarked:w.unmarked,orchardWear:w.orchardWear,streetReflections:w.streetReflections,lensGlare:w.lensGlare,windscreen:w.windscreen,crossLight:w.crossLight,sideLighting:w.sideLighting,clock:mode===4?'synchronized':'real-time',
   ...tools.manifest(),session:session.id,scheduleOrigin:session.origin,part:++session.parts})
}
function startRecording(proof=null,launch=false){
 if(!launch&&visionBrakes.has(sim.trip))return toast('For camera braking, start recording from Navigator at the beginning of a trip.',5500)
 if(replay||recording||loadingSession)return
 if(sim.trip&&sim.trip.status!=='driving')return toast('Open Navigator for a new trip or resume free driving first')
 const invalid=rig.map(v.sensorIssue).find(Boolean)
 if(invalid)return toast(invalid,5200)
 if(saving.size>=2)return toast('Finishing previous recording')
 const backlog=Array.from(draining)
 const bytes=backlog.reduce((n,r)=>n+r.queuedBytes,0),meters=backlog.reduce((n,r)=>n+r.meterCount,0)
 if(rigCost(rig).tickMiB>128)return toast('Rig exceeds 128 MiB per tick · Reduce resolution or count')
 if(bytes+rigCost(rig).tickMiB*MiB>128*MiB||meters+rig.filter(c=>c.optics).length>256)return toast('Finishing previous recording')
 session={id:runID(),origin:sim.tick,limit:captureLimit*MiB,parts:0,states:0,total:0,bytes:0,failure:'',writes:[]}
 sim.actions=[]
 close();controller.clear();v.resetOptics();v.prepareRig(rigCost(rig));v.warm(sim,w,rig);startClip()
 $('record').classList.add('recording');$('record').querySelector('span').textContent='Stop'
 pause(false);capture(false,proof)
}
function finalizeClip(rec,group,reason){
 if(!rec.meta.frames.length){group.parts--;return}
 const duration=(rec.meta.frames.at(-1).tick-rec.meta.origin)*DT
 const estimated=rec.size+rec.queuedBytes
 group.total+=rec.meta.samples;group.bytes+=estimated
 const id=runID()
 const task=(async()=>{
  // During rollover the following clip can capture while this part awaits
  // its last request. Explicit stops instead record a pending-at-stop state.
  if(reason==='continuation'&&rec.lastRequest)await rec.lastRequest
  rec.sealed=true
  for(const f of rec.meta.frames)if(f.request==='pending')f.request='pendingAtStop'
  let blob
  try{blob=await rec.zip(reason)}catch(err){group.failure='Capture failed · '+err.message;return}
  group.bytes+=blob.size-estimated
  const run={id,session:group.id,part:rec.meta.part,firstTick:rec.meta.origin,lastTick:rec.meta.frames.at(-1).tick,blob,zone:rec.meta.zone,total:rec.meta.samples,duration,reason}
  try{await db('put',run)}
  catch(err){
   const detail=err?.name==='QuotaExceededError'?'Local storage full':'Local save failed ('+(err?.name||'storage error')+')'
   group.failure=detail+' · Download requested';download(run)
  }
  return run
 })()
 saving.add(task);draining.add(rec)
 // Retain completion only. Holding every resolved promise would retain every Blob.
 const release=()=>{saving.delete(task);draining.delete(rec)}
 const completion=task.then(release,release)
 group.writes.push(completion)
 return task
}
let lastStop
async function stopRecording(reason='manual'){
 if(!recording)return
 const group=session,rec=recording;recording=null;session=null
 lastStop={reason,tick:sim.tick,queuedBytes:rec.queuedBytes,bytes:group.bytes+rec.size,parts:group.parts,
  error:rec.error?.message??group.failure??null,saving:saving.size,states:group.states}
 $('record').classList.remove('recording');$('record').querySelector('span').textContent='Record'
 const run=await finalizeClip(rec,group,reason)
 await Promise.all(group.writes)
 if(!recording)v.releaseMaps()
 if(group.failure)toast(group.failure,5500)
 else if(!group.parts)toast('Recording stopped before the first sample · '+reason)
 else toast('Saved '+group.parts+(group.parts===1?' clip':' clips')+' · '+group.total+' images'+(reason==='manual'?'':' · '+reason))
 return run
}
function rotateBeforeTick(){
 const rec=recording
 if(!rec)return
 if(session.failure){stopRecording('write failure');return}
 if(!session.limit)return
 if(session.states>=180000){stopRecording('180,000 state limit');return}
 if(session.parts>=4096){stopRecording('4,096 clip limit');return}
 if(session.bytes+rec.size>=session.limit){stopRecording('session size');return}
 const elapsed=sim.tick-session.origin
 const split=elapsed%60===0&&(rec.size>=clipTarget*MiB||rec.meta.frames.length>=1200)
 const urgent=elapsed%3===0&&(rec.size>105*MiB||rec.meta.frames.length>=3000)
 const ready=()=>rec.capacity(rig.filter(c=>due(elapsed,c.fps)),draining)!=='backlog'
 if((split||urgent)&&saving.size<2&&rec.meta.frames.length&&ready()){
  finalizeClip(rec,session,'continuation')
  startClip()
 }
}
on('record',()=>recording?stopRecording():startRecording())
function capture(observationOnly=false,proof=null){
 const tick=sim.tick
 if(!observationOnly)rotateBeforeTick()
 const dueControl=mode===4?controller.completed===null||tick-controller.completed>=controller.syncTicks:(tick-(session?.origin??0))%6===0
 const send=mode>1&&dueControl&&!controller.abort&&(!sim.trip||sim.trip.status==='driving')
 const elapsed=recording?tick-session.origin:0
 const cams=rig.filter(c=>send||(recording&&due(elapsed,c.fps)))
 if(!cams.length&&(!recording||elapsed%3!==0))return
 // Unusually large sensors can exhaust the raw-frame reserve between
 // scheduled clip boundaries even when the encoders are keeping up.
 if(recording&&session.limit&&recording.meta.frames.length&&saving.size<2&&recording.capacity(cams,draining)==='rotate'){
  finalizeClip(recording,session,'continuation')
  startClip()
 }
 if(recording&&!recording.accepts(cams,draining)){stopRecording('encoder capacity');return}
 const captureStart=send&&mode===3?performance.now():null
 const measurements={}
 if(cams.length){v.update(sim,w);sensorPaint=true}
 // Worker results are shared by the recorder and synchronized planner.
 // Live and shadow dispatch retain the original synchronous deadline.
 const parallel=mode===4&&send&&syncJPEG==='workers'
 const intermediate=mode===4&&!send&&controller.syncTicks>6&&typeof Worker!=='undefined'&&typeof OffscreenCanvas!=='undefined'
 const workers=canEncodeJPEG&&(mode<2||parallel||intermediate||(mode===2||mode===3)&&!send&&!location.search.includes('bench-sync-encode'))
 // Keep readback and dispatch inside this tick. Record the very same JPEGs.
 let images={}
 try{
  if(send&&!workers)images=v.captureRig(sim,w,cams,measurements,batchReads)
  else for(const c of cams)images[c.name]=v.sensor(sim,w,c,workers,
    value=>{measurements[c.name]=value},workers&&mode<2 ? .91 : .92)
 }catch(error){
  // Drop the entire failed observation. Never drive on a partial packet
  // or kill the animation loop on a synchronous canvas allocation error.
  Promise.allSettled([...Object.values(images),...Object.values(measurements)])
  const external=mode>=3
  const reason='Camera stopped · '+error.message
  const finalizing=recording?stopRecording(reason):null
  v.releaseRig()
  if(mode===2)setMode(0)
  if(external){controller.clear();pause(true)}
  const warning=reason+(external?' · P to retry or M then P for manual':'')
  toast(warning,6500)
  if(finalizing)finalizing.then(run=>{if(run)toast(warning+' · Earlier frames saved',6500)})
  return false
 }
 graph.capture(tick,cams)
 if(proof){
  const report=cameraReport(proof,images)
  if(recording)recording.meta.cameraCheck=report
  toast(report.matched?'Four cameras matched at launch':'Camera variation detected at launch',4800)
 }
 const shared=send&&recording&&!parallel?Object.create(null):null
 if(send){
  const rec=recording,policy=mode===4?'sync':mode===2?'shadow':'live'
  const response=controller.request(observation(sim,images,rig),{x:sim.ego.x,z:sim.ego.z,h:sim.ego.h},policy,captureStart,visionBrakes.get(sim.trip),shared).then(r=>{
   if(!rec||rec.sealed)return
   const frame=rec.meta.frames.findLast(f=>f.tick===tick)
   if(frame){
    if(!r){
     frame.request='failedOrCancelled'
     if(controller.failure?.tick===tick)frame.failure={...controller.failure}
     return
    }
    frame.request='received'
    frame.result={tick,transport:r.transport,wireBytes:r.wireBytes,...(parallel?{jpegWaitMs:r.jpegWaitMs}:{}),...(policy==='shadow'?{arrived:sim.tick}:policy==='live'?{captureMs:r.sent-r.captureStart}:{}),...r.control,plan:r.plan,origin:r.origin,latencyMs:r.received-r.sent,policy}
    if(policy!=='live')frame.prediction=frame.result
    rec.accountResult(frame,policy!=='live')
   }
  })
  if(rec)rec.lastRequest=response
 }
 if(recording&&!observationOnly){
  const selected={}
  for(const c of cams)if(due(elapsed,c.fps))selected[c.name]=shared?.[c.name]??images[c.name]
  const maps={}
  for(const c of cams)if(c.maps&&Object.hasOwn(selected,c.name)){
   try{maps[c.name]=v.raster(sim,c)}catch(err){maps[c.name]=Promise.reject(err)}
  }
  recording.push(sim,w,mode!==2&&controller.fresh(tick)?controller.last:null,selected,maps)
  session.states++
  const frame=recording.meta.frames.at(-1)
  if(Object.keys(measurements).length)recording.attachMeter(measurements)
  frame.quality=quality
  if(mode>1&&dueControl&&(!sim.trip||sim.trip.status==='driving'))frame.request=send?'pending':'busy'
  if(recording.full)stopRecording(recording.error?'encoder error':'clip limit')
 }
}
let loadingSession=null,libraryRequest=0
async function library(){
 if(recording)return toast('Stop recording to inspect saved runs')
 panel('Replay','<p>Open a ZIP, numbered parts, a TAR session or a TanitRL action trace. For command comparisons, select a C1 ZIP and its matching .commands.json together.</p><button class="primary" id="import">Import recording</button><button id="policyDemo" class="secondary">Play TanitRL demo · P3 to P2</button><button id="hillDemo" class="secondary">Play TanitRL hill start · P2 to P1</button>')
 on('import',()=>$('upload').click())
 const showPolicy=async hill=>{
  try{
   const {default:trace}=hill?await import('./hill-replay.js'):await import('./ramp-replay.js')
   await loadRun(new File([JSON.stringify(trace)],'TanitRL.json',{type:'application/json'}))
  }catch(err){toast(err.message,5000)}
 }
 on('policyDemo',()=>showPolicy(false))
 on('hillDemo',()=>showPolicy(true))
 const request=++libraryRequest
 const groups=groupRuns(await db('getAll'))
 if(request!==libraryRequest||!$('import'))return
 if(!groups.length)add('<p>No runs saved yet. Press V to start a recording.</p>')
 for(const group of groups){
  const first=group[0],last=group.at(-1),many=group.length>1
  const gap=group.some((r,i)=>r.part!=null&&r.part!==i+1)||last.reason==='continuation'
  const item=document.createElement('div')
  item.className='run'
  item.innerHTML='<strong></strong><small></small><small></small><div class="split"><button>Play</button><button>Export</button></div>'
  item.firstChild.textContent=(zones[first.zone]?.name||'Imported run')+(many?' · '+group.length+' parts':first.part>1?' · Part '+first.part:'')
  item.children[1].textContent=new Date(first.session||first.id).toLocaleString()
  const sum=f=>group.reduce((n,r)=>n+f(r),0)
  const span=Number.isFinite(first.firstTick)&&Number.isFinite(last.lastTick)?(last.lastTick-first.firstTick)*DT:null
  item.children[2].textContent=(span==null?(many?'≈ ':'')+sum(r=>r.duration).toFixed(1):span.toFixed(1))+' s · '+sum(r=>r.total).toLocaleString()+' images · '+(sum(r=>r.blob.size)/MiB).toFixed(1)+' MiB'+(gap?' · Incomplete':'')
  function actions(target,run){
   const [play,save,del]=target.querySelectorAll('button')
   play.onclick=()=>loadRun([run.blob])
   save.textContent='ZIP';save.onclick=()=>download(run)
   del.onclick=async()=>{if(del.textContent==='Delete'){del.textContent='Confirm';return}await db('delete',run.id);library()}
  }
  if(many){
   const [play,save]=item.querySelectorAll('button')
   play.textContent='Play session';play.disabled=gap
   play.onclick=()=>loadRun(group.map(r=>r.blob))
   save.textContent='Export TAR';save.disabled=gap
   save.onclick=()=>{try{exportGroup(group)}catch(err){toast(err.message)}}
   const clips=document.createElement('details')
   clips.innerHTML='<summary>Individual clips</summary>'
   for(const run of group){
    const row=document.createElement('div')
    row.className='split part'
    row.innerHTML='<span></span><button>Play</button><button>ZIP</button><button>Delete</button>'
    row.firstChild.textContent='Part '+run.part
    actions(row,run);clips.append(row)
   }
   item.append(clips)
  }else{
   const del=document.createElement('button');del.textContent='Delete';item.lastChild.append(del)
   actions(item,first)
  }
  content.append(item)
 }
}
on('library',()=>library().catch(err=>toast('Cannot list runs · '+err.message)))
$('upload').onchange=e=>{
 const files=Array.from(e.target.files)
 e.target.value=''
 if(files.length)loadRun(files)
}
const rasterView=rasterInspector()
function releaseRaw(){
 rasterView.clear()
 if(rawUrl)URL.revokeObjectURL(rawUrl)
 rawUrl='';$('raw').hidden=true;$('raw').removeAttribute('src')
 $('paths').hidden=true;$('truth').hidden=true;$('boxes').hidden=true;$('imageAge').hidden=true
}
function drawSample(run,i,j,name,candidate,url,pixels){
 invalidateDisplay()
 const f=run.get(i)
 if(!f)throw Error('Missing replay state')
 run.current=f.weather.snow>0||f.weather.tyreSpray&&f.weather.roadWeather&&f.weather.rain>.03?reviveFrame({...f,snowTracks:trackHistory(run.rows,i)},run.meta):f;run.index=i;run.t=run.desiredTime??f.time;run.image=j;run.channel=name
 const r=run.rows[i]
 $('seek').value=r.tick-run.rows[0].tick
 $('position').textContent=(r.time-run.rows[0].time).toFixed(2)+' s'
 $('analysis').textContent=run.policyVerified&&f.policy?'Return '+f.policy.score.toFixed(2):run.parts>1?'Part '+r.part+' / '+run.parts:Math.round(f.ego.v*3.6)+' km/h'
 chart(run);sampleDetails(run);delayCursor(run)
 if($('recordedEngine'))updateEngineLabel(run,$('recordedEngine'))
 document.querySelectorAll('[data-view]').forEach(b=>b.classList.toggle('on',b.dataset.view===(name?'sensor':view)))
 if(!name||j<0){
  releaseRaw()
  if(name){$('imageAge').textContent='No preceding image in this clip';$('imageAge').hidden=false}
 }else{
  if(candidate){
   if(rawUrl)URL.revokeObjectURL(rawUrl)
   rawUrl=url;run.pixelData=pixels
   const old=$('raw')
   candidate.id='raw';candidate.alt='Recorded camera';old.replaceWith(candidate)
  }
  $('raw').hidden=false;$('truth').hidden=false
  rasterView.show(run.pixelData)
  const stamp=run.get(j),age=Math.round((f.time-stamp.time)*1000)
  $('imageAge').textContent=name+'  ·  '+((stamp.time-run.rows[0].time).toFixed(3))+' s'+(age?'  ·  held '+age+' ms':'')
  const meter=stamp.imaging?.[name]
  if(meter)$('imageAge').textContent+='  ·  '+meter.gain.toFixed(2)+'×  ·  '+meter.ev.toFixed(2)+' EV'
  $('imageAge').hidden=false
  $('boxes').hidden=!$('truth').classList.contains('selected')
  if(!$('boxes').hidden)paintBoxes($('boxes'),run.meta,stamp,run.meta.rig.find(c=>c.name===name))
 }
 showChoices(run)
 run.ahead(i)
}
function seek(i,targetTime=null){
 const run=replay
 if(!run)return
 run.desiredTime=targetTime
 run.desired=clamp(Math.round(i),0,run.rows.length-1)
 run.ticket++
 if(run.loading)return run.loading
 const update=async()=>{
  while(run===replay){
   const ticket=run.ticket,index=run.desired,name=$('channel').value
   const j=run.sample(index,name)
   let candidate,url,pixels
   try{
    if(!run.get(index)||j>=0&&!run.get(j))await run.ensure(index,j)
    if(run!==replay)return
    if(ticket!==run.ticket)continue
    if(name&&j>=0&&(run.channel!==name||run.image!==j||!rawUrl)){
     const image=run.imageBlob(j,name)
     const c=run.meta.rig.find(c=>c.name===name)
     url=URL.createObjectURL(image);candidate=new Image();candidate.src=url
     ;[,pixels]=await Promise.all([candidate.decode(),readMaps(run,j,c)])
     if(candidate.naturalWidth!==c.width||candidate.naturalHeight!==c.height)throw Error('Image size does not match calibration')
    }
    if(run!==replay)return
    if(ticket!==run.ticket)continue
    drawSample(run,index,j,name,candidate,url,pixels)
    return
   }catch(err){
    if(replay===run&&ticket===run.ticket){
     if(run.play)pause()
     $('channel').value=run.channel||''
     $('seek').value=run.rows[run.index].tick-run.rows[0].tick
     toast('Replay paused · '+err.message,5000)
     return
    }
   }finally{if(url&&url!==rawUrl)URL.revokeObjectURL(url)}
  }
 }
 // Coalesce rapid scrubbing into the last request, including a burst
 // where the first seek was completely resident and needed no decode.
 const task=Promise.resolve().then(async()=>{
  let ticket
  try{
   do{ticket=run.ticket;await update()}while(run===replay&&run.ticket!==ticket&&run.desired!==run.index)
  }finally{if(run.loading===task)run.loading=null}
 })
 run.loading=task
 return task
}
function showRaw(){if(replay)return seek(replay.desired)}
const jump=i=>{if(replay?.play)pause();return seek(i)}
on('truth',()=>{$('truth').classList.toggle('selected');showRaw()})
$('channel').onchange=showRaw
$('seek').oninput=e=>{
 const rows=replay.rows
 jump(positionAt(rows,rows[0].time+(+e.target.value+.0001)/60))
}
on('graph',e=>{
 const rect=$('graph').getBoundingClientRect()
 const time=replay.rows[0].time+replay.summary.duration*(e.clientX-rect.left)/rect.width
 jump(positionAt(replay.rows,time))
})
function decisionPanel(){
 const run=replay
 if(!run||!eligible(run.meta))return
 if(run.play)pause()
 panel('REFe  /  Command comparison')
 choices(run,content,{jump,again:analysisPanel,live:()=>run===replay,notify:toast})
 $('channel').value='CAM_F0';showRaw()
}
function updateEngineLabel(replay,label){
 const selected=replay.meta.engine
 const actual=replay.current?.result?.plan?.profile||replay.current?.prediction?.plan?.profile
  label.textContent='REFe engine · '+engines[selected]+(selected==='auto'&&actual?' · '+String(actual).slice(0,40):'')
  if(replay.meta.syncTicks)label.textContent+=' · '+frequency(replay.meta.syncTicks)+' planner · 10 Hz cameras'
  if(replay.meta.signalAssist)label.textContent+=' · Camera brake enabled'
  if(selected==='trt-review'){
   const p=replay.current?.prediction?.plan??replay.current?.result?.plan
   const r=p?.review
   if(r){
    const engine=r.triggered?'Native FP32':'FP16 graph'
    label.textContent+=' · '+engine+' · score gap '+r.margin.toPrecision(10)+' · '+(r.triggered?r.mixed_index+' → '+p.index:'plan '+p.index)
   }
  }
}
function exportButton(run,wav=false){
 const b=document.createElement('button')
 b.id=wav?'audioWav':'avLabels';b.className='secondary';b.style.width='100%'
 const title=wav?'Export driving audio · WAV':'Export driving labels · JSONL'
 b.textContent=title
 b.title=wav?'Stereo at 48 kHz · Uses the current mixer and listening position':'10 Hz · Context, maneuvers, controls and observed paths'
 content.querySelector('.split').after(b)
 b.onclick=async()=>{
  if(run.play)pause()
  b.disabled=true
  b.textContent=wav?'Rendering stereo…':'Preparing labels…'
  try{
   const cancelled=()=>run!==replay||!b.isConnected
   const blob=wav?await replayAudio(run,view,sound.mix,{cancelled,progress:n=>b.textContent='Rendering stereo · '+n+'%'}):
    await labelFile(run,{cancelled,progress:n=>b.textContent='Preparing labels · '+n})
   if(run!==replay||!b.isConnected)return
   const link=document.createElement('a')
   link.href=URL.createObjectURL(blob)
   link.download='TaniWorld-'+(run.meta.session??'replay')+(wav?'-audio.wav':'-labels.jsonl')
   link.click()
   setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }catch(err){if(run===replay&&b.isConnected)toast('Export failed · '+err.message)}
  finally{b.disabled=false;b.textContent=title}
 }
}
function analysisPanel(){
 if(!replay)return
 panel('Run analysis');details(replay,content,jump);exportButton(replay,true);exportButton(replay)
 const scores=replay.policyVerified&&replay.meta.policy
 if(scores&&replay.current?.policy){
  const card=document.createElement('section')
  card.id='policySummary'
  const title=document.createElement('strong')
  title.textContent='TanitRL Gym  ·  '+scores.reason.replaceAll('_',' ')
  const total=document.createElement('span')
  total.textContent='Return '+scores.total.toFixed(2)
  title.append(total)
  card.append(title)
  const details=document.createElement('p')
  details.textContent=scores.steps+' decisions at '+(60/scores.repeat).toFixed(1)+' Hz. Replayed from actions without stored images.'
  card.append(details)
  for(const [name,value] of Object.entries(scores.parts)){
   const row=document.createElement('div'),num=document.createElement('span')
   row.className='row'
   const label={red:'Red light',pace:'Speed',time:'Time cost',contact:'Contact',departure:'Off route'}[name]??name[0].toUpperCase()+name.slice(1)
   num.className=value>.0005?'gain':value<-.0005?'cost':'neutral'
   num.textContent=(value>.0005?'+':'')+value.toFixed(3)
   row.append(label,num)
   card.append(row)
  }
  content.querySelector('.summary').after(card)
 }
 const selected=replay.meta.engine
 if(selected&&Object.hasOwn(engines,selected)){
  const label=document.createElement('p')
  label.id='recordedEngine'
  updateEngineLabel(replay,label)
  content.querySelector('.summary').after(label)
 }
 if(replay.meta.mode==='Manual + shadow'&&replay.rows.some(r=>Number.isSafeInteger(r.arrived))){
  const b=document.createElement('button')
  b.id='delayInspect';b.className='secondary';b.textContent='Review shadow timing'
  b.onclick=()=>{
   if(replay.play)pause()
   panel('Shadow timing')
   delayPanel(replay,content,jump,analysisPanel)
  }
  content.querySelector('.summary').after(b)
 }
 const events=[]
 for(const [index,row] of replay.rows.entries())for(const hit of row.impacts||[]){
  if(hit.event==='Island'||hit.event==='Splitter island')events.push({hit,index})
 }
 if(events.length){
  const b=document.createElement('button')
  b.id='curbCheck';b.className='secondary';b.textContent='Inspect island stops'
  b.onclick=()=>{
   if(replay.play)pause()
   panel('Curb contact')
   inspector(replay,content,jump,analysisPanel,events)
  }
  content.querySelector('.summary').after(b)
 }
 if(eligible(replay.meta)){
  const b=document.createElement('button')
  b.id='alternates';b.className='secondary';b.textContent='Compare REFe commands'
  b.onclick=decisionPanel;content.querySelector('.summary').after(b)
 }
}
// The picture for the photo pass has 1600 x 900 pixels or the size on screen,
// cut to 16:9 in the middle.
on('photo',async()=>{
 const {photoPanel}=await import('./photo-ui.js')
 photoPanel({panel,add,select,on,toast,shot:async()=>{
  render();const src=$('world'),W=src.width,H=src.height,w=Math.min(W,Math.round(H*16/9)),h=Math.min(H,Math.round(W*9/16)),k=document.createElement('canvas');k.width=Math.min(1920,w);k.height=Math.round(k.width*9/16)
  k.getContext('2d').drawImage(src,(W-w)/2,(H-h)/2,w,h,0,0,k.width,k.height)
  return {url:k.toDataURL('image/jpeg',.93),blob:await new Promise(r=>k.toBlob(r,'image/jpeg',.93))}
 }})
})
on('augment',async()=>{
 if(!replay)return
 try{
  const {augmentPanel}=await import('./augment-ui.js')
  augmentPanel({panel,add,fields,select,on,toast,close,get replay(){return replay},view:v,openRun:f=>openRun([f]),
   download:({blob,id})=>{const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=id+'.zip';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)}})
 }catch(e){toast('Augmentation unavailable · '+e.message,5000)}
})
on('inspect',()=>{
 if(!replay)return
 if($('frameTime')&&!$('panel').hidden){close();return}
 analysisPanel()
})
on('play',()=>{if(replay.index===replay.rows.length-1)seek(0);pause()})
async function loadRun(input){
 try{await openRun(input)}catch(err){if(err.message!=='Cancelled')toast('Cannot open recording · '+err.message,6000)}
}
on('cancelLoad',()=>loadingSession?.abort())
async function openRun(input){
 if(recording)return
 wheelLock.reset()
 loadingSession?.abort()
 const token=loadingSession=new AbortController()
 close();$('indexing').hidden=false;$('loadProgress').textContent='Reading recording…'
 try{
  let blobs=Array.isArray(input)?input:[input]
  const policy=blobs.length===1&&blobs[0].name?.toLowerCase().endsWith('.json')
  const comparisons=policy?[]:blobs.filter(f=>f.name?.toLowerCase().endsWith('.json'))
  if(comparisons.length){
   if(comparisons.length!==1||blobs.length!==2)throw Error('Select one C1 ZIP and one .commands.json file')
   blobs=blobs.filter(f=>f!==comparisons[0])
  }
  if(blobs.some(f=>f.name?.toLowerCase().endsWith('.tar')||f.type==='application/x-tar')){
   if(blobs.length!==1)throw Error('Select one TAR session')
   blobs=await splitBundle(blobs[0])
  }
  const clip=await openTimeline(blobs,(i,n)=>{$('loadProgress').textContent=(policy?'Replaying actions':'Checking clips')+'  ·  '+i+' / '+n},token.signal)
  if(clip.meta.variants?.ego==='q4'&&!token.signal.aborted){
   $('loadProgress').textContent='Loading Q4…'
   try{await loadQ4()}catch{throw Error('Replay requires the Q4 body. Check public/q4-body.glb and retry.')}
  }
  if(comparisons.length)await readComparison(clip,comparisons[0])
  if(token.signal.aborted||recording)return
  // Synchronized assisted driving must retain its last planner tick on return.
  if(!visionBrakes.has(sim.trip))controller.clear()
  releaseRaw()
  if(view==='sensor')view='front'
  const get=i=>reviveFrame(clip.get(i),clip.meta)
  if(get(0).site){$('loadProgress').textContent='Building '+zones[clip.meta.zone].name+'…';await v.prepareSite(get(0));await v.actors.ready?.()}
  if(token.signal.aborted)return
  replay={...clip,get,imageBlob:clip.image,image:-1,index:0,current:get(0),desired:0,ticket:0,play:true}
  $('timeline').hidden=false;$('transport').hidden=true;$('play').innerHTML=icon('pause')
  $('library').classList.add('selected');$('drive').classList.remove('selected')
  $('seek').max=clip.rows.at(-1).tick-clip.rows[0].tick
  $('channel').replaceChildren(new Option('3D view',''))
  for(let c of clip.meta.rig)$('channel').add(new Option(c.name,c.name))
  $('place').textContent=zones[clip.meta.zone]?.name||'Replay';$('location').disabled=true
  await seek(0)
  if(comparisons.length&&!token.signal.aborted&&replay?.rows===clip.rows)decisionPanel()
 }finally{
  if(loadingSession===token){loadingSession=null;$('indexing').hidden=true;last=performance.now()}
 }
}
function exitReplay(){
 if(replay||loadingSession)wheelLock.reset()
 loadingSession?.abort();replay=null;releaseRaw();close()
 chooseView(view)
 $('location').disabled=false;$('place').textContent=zones[zone].name
 $('timeline').hidden=true;$('transport').hidden=false
 $('drive').classList.add('selected');$('library').classList.remove('selected')
}
on('drive',exitReplay);on('exit',exitReplay)

let last=performance.now(),accumulator=0,fpsTime=last,num=0
// ROS 2 (0.113): created on first use. While it is off nothing below costs anything.
async function openRos(){
 if(!ros){
  const {createRosBrowser}=await import('./ros-browser.js')
  ros=createRosBrowser({sim:()=>sim,rig:()=>rig,toast,reset:seed=>reset(zone,seed==null?sim.cfg:{...sim.cfg,seed}),
   jpeg:cams=>{v.update(sim,w);sensorPaint=true;return Object.fromEntries(cams.map(c=>[c.name,v.sensor(sim,w,c,false,null,.85)]))},
   lidars:()=>tools.state.lidar.filter(s=>s.enabled),clouds:()=>tools.clouds,
   enableLidar:async()=>{await tools.sensors();tools.state.show.cloud=true;tools.changed()}})
 }
 ros.panel({panel,add,select,on,$})
}
// The clock of the day. It runs with the simulation, so a pause stops the sun as well.
let dayPlan=null
function daylight(){
 if(!dayPlan||sim.site?.real&&!w.real?.follow)return
 if(sim.time<dayPlan.t0)Object.assign(dayPlan,{clock:w.clock??dayPlan.clock,date:w.date??dayPlan.date,t0:sim.time})
 Object.assign(w,dayAt(dayPlan,sim.time))
 if(sim.site){sim.site.traffic=trafficAt(w.clock);sim.site.crowd=crowdAt(w.clock)}
}
// A filmed street takes light, clouds, rain and lamps from the panel "Weather" and the clock.
function streetLight(){
 const R=w.real;if(!sim.site?.real||!R?.follow)return
 Object.assign(R,ingoLook(w,dayPlan&&w.sunTrue?w.sunTrue:[solarElevation(w.hour),((w.hour-12)*.235+.04)*180/Math.PI+(w.azimuth??0)]))
}
// Ingo City: tunnels and open streets lead from the large map to the filmed streets and back (ingo.js).
let passage=null
const asked=new Set(),veil=document.createElement('div');veil.id='veil';$('indexing').before(veil)
const open=()=>!!sim.site&&!recording&&!replay&&!sim.trip&&!sim.cfg.story&&mode<=2&&!sim.site.real?.replay
function gates(){
 const on=sim.site.gates=open();if(!on||passage)return
 const next=sim.tick%30===0?ahead(sim):null,id=next&&isReal(next.site)?next.site.slice(5):null
 if(id&&!hasReal(id)&&!asked.has(id)){asked.add(id);loadReal(id).catch(()=>{})}
 const g=leaving(sim);if(g)pass(g)
}
async function pass({from,to}){
 passage={from,to};veil.classList.add('on');const speed=sim.ego.v,wait=ms=>new Promise(go=>setTimeout(go,ms));let place=to
 try{
  await wait(320)
  if(isReal(to.site))await loadReal(to.site.slice(5)).catch(()=>{place=from;toast('The filmed streets of Ingo City are not on this computer · The tunnel leads back',6000)})
  const real=isReal(place.site),n=real?zones.findIndex(z=>z.site===place.site):zones.findIndex(z=>z.site===place.site&&z.from?.[0]===place.road)
  const zoneTo=n<0?zones.findIndex(z=>z.site===place.site):n;$('indexing').hidden=false;$('loadProgress').textContent=real?'Ingo City…':'Leaving Ingo City…';$('cancelLoad').hidden=true;await wait(40)
  const at=arrival(siteWorld(place.site),place,speed);if(!at)throw Error('No street at '+place.site+' '+place.road)
  const cfg={...sim.cfg,start:{...at,zone:zoneTo}};if(real){cfg.real={replay:false,gate:true};if(!w.real?.follow)w.real={follow:true,auto:true}}
  filmMode=false;reset(zoneTo,cfg);streetLight();$('place').textContent=real?zones[zoneTo].name:'TaniWorld · '+place.road
  await opening?.task;if(place===to)toast(real?'Ingo City · Filmed streets':'Back on the large map',3200)
 }catch(error){$('indexing').hidden=true;$('cancelLoad').hidden=false;toast('Passage closed · '+error.message,6500)}
 finally{passage=null;veil.classList.remove('on');last=performance.now();accumulator=0}
}
function setDay(o){
 if(!o){dayPlan=null;for(const k of ['clock','date','moon','sunTrue','wet','temp'])delete w[k];if(sim.site){delete sim.site.traffic;delete sim.site.crowd}return}
 dayPlan={date:w.date??172,clock:w.clock??w.hour,speed:0,weather:false,seed:sim.cfg.seed??42,...dayPlan,...(dayPlan?{date:w.date,clock:w.clock}:{}),t0:sim.time,...o};daylight()
}
function advance(n){
 if(calibrating)return
 for(let i=0;i<n;i++){
  if(ros&&!ros.canStep())break
  if(mode===4){
   if(controller.abort)break
   if(controller.completed===null){capture(true);break}
   if(sim.trip&&!controller.last){finishTrip(sim,'offline');endTrip();break}
  }
  if(mode===0&&blocked(sim)){setMode(1);toast('A change is in the way of the filmed drive. The pilot drives now and reacts to it.',5200)}
  if(sim.site)gates();if(passage)break
  if(sim.tick%6===0){daylight();streetLight()}
  const command=drive()
  if(sim.site?.real?.replay&&(mode===1&&filmMode||mode===0&&(command.throttle>.02||command.brake>.02||Math.abs(command.steer)>.02)))takeWheel(sim)
  // Rain, snow and wind reach the tyres and the electronic signs. Until 0.119 they stayed in the picture.
  if(sim.site?.real)sim.site.weather=sim.site.real.replay?{}:streetWeather(w.real)
  else if(sim.site)sim.site.weather={rain:w.rain??0,snow:w.snow??0,fog:w.fog??0,wind:w.wind??0,...(w.wet!=null?{wet:w.wet}:{})}
  step(sim,command)
  // the reconstructed street ends: say so once
  if(sim.site?.real&&!sim.site.real.replay&&!sim.site.real.told&&sim.ego.v<2){const q=sim.ego.site,l=q&&sim.world.net?.lanes[q.lane];if(l&&!l.next.length&&l.length-q.m<16&&!(sim.site.gates&&beyond(sim.world.key,l))){sim.site.real.told=true;toast('Here the reconstructed world ends · Press R to start again',6000)}}
  if(sim.site?.real?.over&&sim.site.real.replay){sim.site.real.over=false;pause(true);toast('End of the film · Press P to go on driving from here, or R to watch it again',6000);takeWheel(sim)}
  ros?.after(sim)
  observeJunctionStop(sim,mode===0&&input===0)
  if(recording&&mode===3)manualSample(sim,command,controller.applied.sourceTick===null?'fallback':'refe',controller.applied)
  if(recording&&(mode===0||mode===2))manualSample(sim,command,['keyboard','gamepad','wheel'][input])
  if(command.wheel){
   sim.ego.wheel=command.wheel
   // Carry transitions between two 20 Hz recorder samples.
   const log=sim.wheelCommands??=[]
   log.push({tick:sim.tick,...command.wheel})
   while(log.length>3)log.shift()
  }else if(sim.ego.wheel)delete sim.ego.wheel
  wipe(sim,w)
  impressions(sim,w.snow,w.roadWeather&&w.tyreSpray?w.rain:0)
  const failed=(recording||mode>1)&&capture()===false
  tools.tick(sim,w,recording)
  const stop=graph.sample(sim,w)
  if(sim.trip&&sim.trip.status!=='driving'){endTrip();break}
  if(failed||stop)break
 }
}
function render(){
 held=null
 soundUpdate()
 let state=replay?replay.current:sim,env=replay?state.weather:w
 if(view==='sensor'&&!replay){
  const invalid=v.sensorIssue(rig[camIdx]);if(invalid){chooseView('front');toast(invalid)}
 }
 const monitor=view==='sensor'&&!replay?rig[camIdx]:null
 $('monitor').hidden=!monitor
 if(monitor){
  const label=monitor.name+'   ·   '+monitor.width+' × '+monitor.height+'   ·   '+(isCalibrated(monitor)?'Calibrated':monitor.optics?monitor.auto?'Auto':'Manual':'Pinhole')
  if($('sensorLabel').textContent!==label)$('sensorLabel').textContent=label
 }
 if($('raw').hidden){v.filmView=view==='film';v.update(state,env);v.show(state,env,view,drone,replay?replayPrediction(replay):controller.fresh(sim.tick)?controller.last:null,monitor)}
 presented=mode===4&&!replay&&$('raw').hidden?controller.abort:null
 if($('raw').hidden&&!replay)tools.paint(state,env,monitor)
 sensorPaint=false
 renderHud(state,env)
}
function renderHud(state,env){
 graph.refresh()
 instruments(state,env,navMap.previousRoute(replay?.meta?.route))
 parkingHud(state,(replay?.meta?.config??state.cfg)?.rampPhysics)
 navMap.draw(state,replay?.meta?.route)
 tools.hud(state)
 const wheel=replay?state.ego.wheel:input===2&&(mode===0||mode===2)?state.ego.wheel:null
 $('wheelStatus').hidden=!wheel||!!calibrating
 if(wheel){
  const {steer,throttle,brake,state:status}=wheel
  $('wheelStatus').className=status==='ready'?'':'inactive'
  $('wheelStatus').textContent=status==='ready'?'Wheel   '+Math.round(steer*100)+'%   /   T '+Math.round(throttle*100)+'   B '+Math.round(brake*100):
    status==='missing'?'Disconnected · Braking':status==='focus'?'Focus lost · Braking':'Center & release · Braking'
 }
 let message=''
 if(!replay){
  if(recording)message='REC  '+clock((sim.tick-session.origin)*DT)+' · '+(session.total+recording.meta.samples)+' images'+(session.limit?' · Part '+session.parts:'')
  if(mode===4)message+=(message?'  ·  ':'')+'Sync · '+frequency(controller.syncTicks)+' · '+(controller.abort?controller.engine==='auto'?'Waiting for REFe':engines[controller.engine]:controller.state)
  else if(mode===2)message+=(message?'  ·  ':'')+'Shadow · '+controller.state+' · '+controller.replies+' replies · Driver in control'
  else if(mode>1)message+=(message?'  ·  ':'')+(!controller.fresh(sim.tick)&&controller.last?'Stale':controller.state)+(mode===3&&!controller.fresh(sim.tick)?' · Braking':'')
  if(mode===4&&visionBrakes.has(sim.trip)){
   const stage=controller.last?.plan?.cameraBrake?.action
   message=stage==='hold'?'Camera brake · Waiting for green · M for manual':'Camera brake'+(stage?' · '+stage:'')+'   /   '+message
  }
  if(paused)message='Paused · P to resume'
  if(calibrating)message='Wheel setup · Simulation held'
  if(sim.zone===13&&!paused&&mode===1){
   const decision=sim.passingEvents?.findLast(p=>p.actor===5203)
   if(decision&&sim.tick-decision.tick<102)message='Car 5203 · '+({signal:'Signaling',commit:'Merging',cancel:'Canceled merge',complete:'Established'})[decision.type]+' '+(decision.to?'right':'left')
  }
  if(sim.encounter&&sim.encounter.phase!=='approach'&&!message)message=zones[sim.zone].name+' · '+sim.encounter.phase
  if(sim.zone===7&&sim.people.at(-1)?.inhibited)message='Cyclist held · No safe gap'
  if(mode===4&&!paused&&!calibrating){
   const hint=progressHint(sim)
   if(hint)message=(recording?'REC · ':'')+'REFe #'+controller.replies+' · '+hint
  }
  const guard=sim.interventions?.at(-1)
  if(guard&&guard.blocker===-1&&sim.tick-guard.tick<111)message='Traffic guard · #'+guard.actor+' braked instantly behind ego'
  const backing=(mode===0||mode===2)&&input===0&&keyboardHolding(sim)
  if(backing&&sim.ego.v<0&&!message)message=arrowKeys?'Steering held · ← or → to steer':'Steering held · A or D to steer'
  if(mode===0&&input===0&&!message&&!sim.ego.v&&!paused&&!calibrating){
   const gas=keys.has('w')||keys.has('arrowup')
   const brake=keys.has('s')||keys.has('arrowdown')||keys.has(' ')
   const turning=keys.has('arrowleft')||keys.has('arrowright')||keys.has('a')||keys.has('d')
   const power=arrowKeys?'↑':'W'
   if(gas&&brake)message='Brake held · Accelerator inactive'
   else if(turning&&!gas&&!brake)message=sim.ego.gear===1?'Steering at rest · '+power+' to move':'Check behind · '+power+' to back up'
   else if(!gas)message=junctionStopCue(sim,arrowKeys,keys)
  }
  const stoppedHit=!sim.event&&sim.lastEvent&&!keyboardMovedClear(sim)&&(sim.tick-sim.lastHit<210||backing||junctionContact(sim)||input===0&&(keyboardRollStop(sim)||keyboardRetry(sim)))&&Math.abs(sim.ego.v)<.001&&!paused&&(mode===0||mode===2)
  if(sim.event||stoppedHit){
   const recover=(mode===0||mode===2)&&input===0
   const hint=(recover&&keyboardCurbHint(sim))||(sim.ego.gear===1?'X for reverse, then W':'W to reverse · X for Drive')
   const hit=sim.impacts.at(-1),event=sim.event||sim.lastEvent
   const tire=event==='Side street curb'&&hit?.event===event&&hit.feature==='curb'&&hit.part?' · '+hit.part+' tire':''
   const guide=arrowKeys?hint.replace(/\b[WAD]\b/g,key=>({W:'↑',A:'←',D:'→'})[key]):hint
   message=sim.ego.body&&event==='Off road'?event:event+tire+(recover?' · '+guide+(recording?'':' · R to restart'):' · Reverse or restart')
  }
  if(sim.trip&&sim.trip.status!=='driving')message=outcomes[sim.trip.status]+(sim.trip.failure?' · '+sim.trip.failure:'')+' · '+sim.trip.spec.destination+' · N for Navigator'
 }
 if(replay&&replay.index===replay.rows.length-1&&replay.meta.route?.end){
  const r=replay.meta.route
  message=outcomes[r.end.status]+' · '+r.destination+' · '+r.end.remaining.toFixed(2)+' m remaining'
 }
 if(replay?.meta.signalAssist){
  const cmd=state.result||state.prediction
  const stop=cmd?.plan?.cameraBrake
  const pedals=c=>c.brake>0?'brake '+Math.round(c.brake*100)+'%':c.throttle>0?'power '+Math.round(c.throttle*100)+'%':'coast'
  const note=stop?' · '+stop.color+' · '+stop.action+' · REFe '+pedals(stop.raw)+' → applied '+pedals(cmd):''
  message='Camera brake'+note+(message?' · '+message:'')
 }
 $('hint').hidden=!!message||!!replay||sim.meters>1||mode!==0||input===2
 $('status').hidden=!message;$('status').textContent=message
}
function animate(now){
 const elapsed=Math.max(0,Math.min((now-last)/1000,.2));last=now
 if(loadingSession||opening||passage){sound.silence();requestAnimationFrame(animate);return}
 // A paused tick stays on the compositor. Keep handling UI events and repaint
 // on an actual change, including late inference, frame decode and seek completion.
 // Never infer pause from speed. A stationary car can still observe moving actors.
 if(!calibrating&&(replay?!replay.play:paused)){
  const state=replay?.current??sim
  if(sensorPaint||held?.state!==state||held.tick!==state.tick||
      held.answer!==controller.last||held.request!==controller.abort){
   render();displayFrames++;lastPaint=now
   held={state,tick:state.tick,answer:controller.last,request:controller.abort}
  }
  if($('fps').textContent!=='PAUSED')$('fps').textContent='PAUSED'
  num=0;fpsTime=now
  requestAnimationFrame(animate);return
 }
 if(held){held=null}
 if($('fps').textContent==='PAUSED')$('fps').textContent='— FPS'
 if(calibrating)accumulator=0
 else if(replay&&replay.play&&!replay.loading){
  const frames=replay.rows,t=replay.t+elapsed*parseFloat($('rate').value)
  let i=replay.index
  while(i<frames.length-1&&frames[i+1].time<=t+1e-8)i++
  if(i!==replay.index)seek(i,t)
  else replay.t=t
  if(i===frames.length-1)pause()
 }else if(!replay&&!paused){
  if(mode===4&&controller.abort){
   accumulator=0
   // Frozen simulation state. Paint once per observation or explicit
   // display change. Rewriting the same HUD can disturb sensor repeatability.
   if(sensorPaint||presented!==controller.abort){
    render();displayFrames++;lastPaint=now
   }
   if($('fps').textContent!=='SYNC')$('fps').textContent='SYNC'
   requestAnimationFrame(animate);return
  }
  if(mode===4&&fastSync){
   // The synchronous controller still owns the clock. Each physics tick
   // visits capture(), collision handling and the recording schedule.
   accumulator=0
   advance(controller.syncTicks)
  }else{
   accumulator+=elapsed
   const ticks=Math.min(12,Math.floor(accumulator/DT));accumulator-=ticks*DT
   advance(ticks)
  }
 }
 // An acquisition draws into the default framebuffer. Always replace it
 // with the display view before yielding to the browser compositor.
 if((mode===2||mode===3)&&shadowHz&&!replay&&!paused&&!sensorPaint&&now-lastPaint<1000/shadowHz-1.6){
  requestAnimationFrame(animate);return
 }
 render();displayFrames++;lastPaint=now
 if(mode===4&&controller.abort&&!paused&&!replay){
  if($('fps').textContent!=='SYNC')$('fps').textContent='SYNC'
  fpsTime=now;num=0
 }else if(++num&&now-fpsTime>=800){
  $('fps').textContent=Math.round(num*1000/(now-fpsTime))+' FPS';fpsTime=now;num=0
 }
 requestAnimationFrame(animate)
}
if(fixed||location.search.includes("bench"))window.lab={
 get graph(){return graph.active},reset,setMode,setQuality,chooseView,advance,render,startTrip,get paused(){return paused},startRecording,stopRecording,openRun,exitReplay,seek,
 get lastStop(){return lastStop},setLimit:(n,partMiB=60)=>{captureLimit=n;clipTarget=partMiB},setRig:r=>{rig=r;camIdx=0;invalidateDisplay()},configure:(weather={},cfg={})=>{invalidateDisplay();w={...skies,...weather};if(!w.coachwork)w.roadFilm=0;drone={...droneDefault,...cfg}},
 setShadowRate:n=>{shadowHz=n},get displayFrames(){return displayFrames},
 get audio(){return sound},get rig(){return rig},get state(){return sim},get controller(){return controller},get clip(){return replay},get studio(){return tools},get view(){return v},get rec(){return recording},
 setDay,get day(){return dayPlan},get weather(){return w},get busy(){return !!(opening||passage)},follow(){w.real={follow:true};streetLight()},
 shot:c=>{v.update(sim,w);v.resetOptics();return v.sensor(sim,w,c,false,null,.93)},paint:(c,cc,fresh=true)=>{if(fresh)v.update(sim,w);v.paintSensor(sim,w,c,cc)},
 raw:()=>{render();return $('world').toDataURL('image/jpeg',.94)}
}
await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
if(isAudi(requestedCar)&&await initialBody){
 try{v.screenLook.choice=readLook(JSON.parse(localStorage.getItem('camera-look')))}catch{}
 sim=createSim(0,{...roadDefaults,egoModel:requestedCar});drone.cabinIndex=0;chooseView(requestedCar==='a6'?'cabin':'drone')
}
v.warm(sim,w,rig);render();$('loading').hidden=true;window.ready=true;last=performance.now()
if(!await initialBody)toast('Q4 asset unavailable · Started in Concept. Retry in Cameras & drone.',8500)
if(!fixed)requestAnimationFrame(animate)


