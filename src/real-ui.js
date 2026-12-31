// Panel of a filmed street: replay or drive, looks, road users, own objects, traffic lights.
import {LOOKS} from './real-view.js'
import {takeWheel} from './site.js'
import {followFilm,place,vary} from './real-world.js'
const PAINTS=[['Filmed paint',null],['White',[.93,.94,.95]],['Black',[.07,.07,.08]],['Red',[.72,.05,.06]],['Blue',[.06,.18,.55]],['Green',[.10,.38,.20]],['Yellow',[.95,.72,.06]],['Orange',[.93,.38,.05]],['Silver',[.68,.70,.72]]]
const NAMES={car:'Car',van:'Van',truck:'Truck',bus:'Bus',bike:'Cyclist',motorbike:'Motorbike',person:'Person'}
export function realUI({look,$,panel,add,fields,select,toast,close,get,redraw,restart}){
 const real=()=>get().sim.site?.real
 function drive(){
  const {sim}=get();if(takeWheel(sim))toast('You have the wheel. The road users keep their filmed way and react to you.',4200);redraw()
 }
 function filmed(t=0){const {sim}=get();restart({...sim.site.real.edits,start:t,replay:true})}
 function open(){
  const {sim,w}=get(),R=real();if(!R)return;const E=R.edits,scene=sim.world.real.scene,L=w.real??={look:'filmed',mix:1}
  E.actors??={};E.add??=[]
  panel('Filmed street','<div class="split"><button id="realReplay">Replay the drive</button><button id="realDrive" class="primary">Take the wheel</button></div>')
  select('View',['Follow camera','Eye of the filming phone','Front','Cabin'],Math.max(0,['drone','film','front','cabin'].indexOf(look())),i=>{look(['drone','film','front','cabin'][i]);redraw()}).id='realView'
  $('realReplay').onclick=()=>filmed(0);$('realDrive').onclick=()=>{close();drive()}
  const ways=[null,'left','straight','right'];select('Pilot at the next crossing',['As in the film','Turn left','Straight on','Turn right'],Math.max(0,ways.indexOf(sim.site.turn??null)),i=>{if(i)sim.site.turn=ways[i];else{delete sim.site.turn;if(!R.replay)followFilm(sim)}}).id='realTurn'
  const keys=['clock',...Object.keys(LOOKS).filter(k=>(!LOOKS[k].style||get().styles().includes(LOOKS[k].style))&&(!LOOKS[k].at||get().styles().includes('sun-anywhere')))]
  select('Weather and light',keys.map(k=>k==='clock'?'By clock and weather':LOOKS[k].name),Math.max(0,keys.indexOf(L.follow?'clock':L.look)),i=>{if(keys[i]==='clock')w.real={follow:true};else{if(L.follow)w.real={look:keys[i],mix:1};else L.look=keys[i];delete w.real.sunTurn;delete w.real.sunHigh}get().light();redraw();open()}).id='realLook'
  if(L.follow)add('<p>Light, clouds, rain and lamps follow the panel “Weather”, with the clock of the day when it runs.</p>')
  const at=!L.follow&&LOOKS[L.look]?.at;if(at){const S={turn:L.sunTurn??at[0],high:L.sunHigh??at[1]};fields(S,[['turn','Direction of the sun',0,360,1,'°'],['high','Height of the sun',2,60,.5,'°']],()=>{L.sunTurn=S.turn;L.sunHigh=S.high;redraw()})}
  L.warm??=0;L.grain??=1;if(!L.follow){L.mix??=1;L.wet??=0;L.haze??=0;L.snow??=0;L.light??=0}
  if(!L.follow)fields(L,[['mix','Strength of the look',0,1,.01],['wet','Wet road',0,1,.01],['snow','Snow on the ground',0,1,.01],['haze','Haze',0,1,.01],['grain','Grain of the asphalt',0,3,.05],['light','Brightness',-2,2,.05,' EV'],['warm','Warm or cool',-1,1,.02]],redraw)
  select('Fine structure',['From the film','3D points only'],L.detail===false?1:0,j=>{L.detail=j===0;redraw()})
  if(!L.follow)select('Lamps',['By the look','On','Off'],L.lamps==null?0:L.lamps?1:2,i=>{if(i)L.lamps=i===1;else delete L.lamps;redraw()})
  add('<h3>Variations</h3><div class="split"><button id="realVary">New variation</button><button id="realVaryBack">Back to the film</button></div>')
  $('realVary').onclick=()=>{const seed=(R.seed??0)+1,v=vary(sim,seed,keys.slice(1));R.seed=seed;if(L.follow)w.real=v.weather;else Object.assign(L,v.weather);for(const c of sim.cars)if(c.realId!=null){delete c.paint;delete c.swap}for(const list of [sim.cars,sim.people,sim.objects])for(let i=list?.length-1;i>=0;i--)if(list[i].added)list.splice(i,1);for(const k of Object.keys(E))delete E[k];Object.assign(E,v.edits);toast('Variation '+seed+' · '+LOOKS[w.real.look].name+(E.add.length?' · '+E.add.length+' new in the street':''),3500);open()}
  $('realVaryBack').onclick=()=>{w.real={look:'filmed',mix:1};restart({start:R.t,replay:R.replay})}
  add('<h3>Road users in the film</h3>')
  const list=scene.actors.filter(a=>a.n).sort((a,b)=>a.seen[0]-b.seen[0]),near=[...sim.cars,...sim.people].filter(c=>c.realId!=null).sort((a,b)=>Math.hypot(a.x-sim.ego.x,a.z-sim.ego.z)-Math.hypot(b.x-sim.ego.x,b.z-sim.ego.z))[0]
  let i=Math.max(0,list.findIndex(a=>a.id===near?.realId))
  select('Road user',list.map(a=>`${NAMES[a.kind]??a.kind} ${a.id} · ${a.seen[0].toFixed(0)}–${a.seen[1].toFixed(0)} s${a.still?' · parked':''}`),i,j=>{i=j;one()}).id='realActor'
  const box=document.createElement('div');$('panelContent').append(box)
  const edit=()=>E.actors[list[i].id]??={}
  function one(){
   box.replaceChildren();const a=list[i];if(!a)return;const e=E.actors[a.id]??{}
   const row=(label,values,at,cb)=>{const s=select(label,values,at,cb);box.append(s.closest('label'));return s}
   row('Shown',['Yes','Removed'],e.hide?1:0,j=>{edit().hide=!!j;redraw()})
   if(a.kind!=='person'){
    if(!a.walled)row('Paint',PAINTS.map(p=>p[0]),Math.max(0,PAINTS.findIndex(p=>p[1]?.join()===e.paint?.join())),j=>{const q=edit();if(PAINTS[j][1])q.paint=PAINTS[j][1];else{delete q.paint;for(const c of sim.cars)if(c.realId===a.id)delete c.paint}redraw()})
    row('Drawn as',['Filmed vehicle','Scanned car model'],e.model?1:0,j=>{const q=edit();if(j)q.model='scan';else{delete q.model;for(const c of sim.cars)if(c.realId===a.id)delete c.swap}redraw()})
    if(!a.still)row('Behaviour',['As filmed','Slower','Faster','Brakes hard now','Pulls out to the left'],e.stop!=null?3:e.cut?4:e.pace>1?2:e.pace<1?1:0,j=>{const q=edit();delete q.stop;delete q.cut;delete q.pace;if(j===1)q.pace=.6;if(j===2)q.pace=1.35;if(j===3)q.stop=R.t;if(j===4)q.cut={at:R.t,by:-1.7};redraw()})
   }
  }
  one()
  add('<h3>Add to the street</h3><div class="split" id="realAdd"></div>')
  for(const [label,o] of [['Car ahead',{kind:'car',d:24}],['Parked car',{kind:'car',d:18,side:2.6,still:true}],['Truck ahead',{kind:'truck',d:34}],['Person crossing',{kind:'person',d:22}],['Cone',{kind:'cone',d:14}],['Broken-down car',{kind:'car',d:30,still:true,hazard:true}]]){const b=document.createElement('button');b.textContent=label;b.onclick=()=>{E.add.push({...o,at:R.t,...place(sim,o)});redraw()};$('realAdd').append(b)}
  if(scene.signals.length){add('<h3>Traffic lights</h3>');select('State',['As filmed','Red','Red and yellow','Green','Yellow','Off'],['film','red','redYellow','green','yellow','off'].indexOf(E.lights??'film'),j=>{const s=['film','red','redYellow','green','yellow','off'][j];if(s==='film')delete E.lights;else E.lights=s;redraw()}).id='realLights'}
  add('<div class="split"><button id="realClear">Undo all changes</button></div>');$('realClear').onclick=()=>{w.real={look:'filmed',mix:1};restart({start:R.t,replay:R.replay})}
 }
 return {open,drive,filmed}
}
