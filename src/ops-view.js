// Pictures of the TanitTaxi and the TanitBot in the world. The models are own work (tools/ops-taxi.py, tools/ops-bot.py).
// view.js asks once per vehicle for an object and poses it from the state of the simulation in every picture.
import * as T from 'three'
import {GLTFLoader} from '../vendor/GLTFLoader.js'
import {people,ride} from './riders.js'
import {castFor,byKey} from './people-cast.js'
const {sin,cos,abs,max,min,PI,hypot}=Math
const files=new Map(),load=n=>{if(!files.has(n))files.set(n,new GLTFLoader().loadAsync('public/'+n+'.glb').then(g=>g.scene));return files.get(n)}
const FAR={taxi:42,bot:16}
export const fleetColour={taxi:'#3987e5',bot:'#199e70',humanoid:'#9085e9'}
/** Light of a lamp part: base and brightness by day and by night. */
const lamps={
 taxi:{front:['#f4faff',5,9],drl:['#e8f6ff',4,3],rear:['#ff1c10',1.2,3],brake:['#ff2414',9,7],ind_l:['#ff9a12',9,7],ind_r:['#ff9a12',9,7],ads:['#2ee6d6',5,3],cabin:['#ffe9c8',1.5,2.6],sign:['#dffcf6',2.2,2.2],screens:['#6fd0dc',1.1,.9]},
 bot:{eyes:['#7dfbe4',6,4],front:['#f4faff',4,8],rear:['#ff1c10',3,4],ind_l:['#ff9a12',9,7],ind_r:['#ff9a12',9,7],beacon:['#2ee6d6',7,5]}
}
const TURN={taxi:['ind_l','ind_r'],bot:['ind_l','ind_r']}
/** A person who sits: used for guests in the taxi and for the operators at the desks. */
export function sitting(id,key,{seat=.47,hands=null,feet=.24,out=.42,lean=-.06,headUp=.06}={}){
 const p=people.person(id,key),spec={pelvis:null,lean,headUp,spineBend:0,reach:[-.12,-1],
  hands:side=>hands?hands(side):[(side==='R'?1:-1)*.15,seat+.16,-.36],
  feet:side=>[(side==='R'?1:-1)*feet*.5,.085,-out],footPitch:()=>0}
 p.userData.ready=p.userData.ready.then(()=>{const S=p.userData.S;spec.pelvis=[0,seat+.095*S,.02];ride(p,spec)})
 p.userData.spec=spec;return p
}
export function opsView({maps,lightField,world}){
 const waiting=new Set(),seen=new WeakSet()
 const join=(o,id)=>o.traverse(m=>{
  if(!m.isMesh)return;m.userData.rasterId=id+1
  if(m.material&&!seen.has(m.material)){seen.add(m.material);if(m.material.isMeshStandardMaterial&&m.material.depthWrite!==false)world.illuminance.affect(m.material,m.userData.person?'walker':'site-plain');lightField.attach({traverse:f=>f(m)})}
 })
 /** One model for all vehicles of a kind; only the lamps have their own material, so that each vehicle blinks for itself. */
 function build(kind,low){
  return load('ops-'+kind+(low?'-low':'')).then(src=>{
   if(!src.userData.ready){src.userData.ready=true
    src.traverse(m=>{if(!m.isMesh)return;m.castShadow=!/glass/.test(m.name);m.receiveShadow=true;const a=m.material;if(!a)return
     if(/glass/.test(m.name)||a.transparent){a.transparent=true;a.depthWrite=false;a.opacity=min(a.opacity,.34);a.roughness=.04;a.metalness=.2;m.renderOrder=3;m.castShadow=false}
     if(/paint|white|body|pearl/i.test(a.name))a.envMapIntensity=1.1})}
   const o=src.clone(true),parts={};o.traverse(n=>{if(n.name)parts[n.name]=n})
   const L={};for(const k in lamps[kind]){const n=parts[k];if(!n)continue;const [c]=lamps[kind][k],list=[];n.traverse(m=>{if(m.isMesh)list.push(m)});const mat=new T.MeshBasicMaterial({color:c,toneMapped:true,fog:true});mat.name='ops lamp '+k;for(const m of list){m.material=mat;m.castShadow=false}L[k]={mat,c:new T.Color(c)}}
   return {o,parts,L,rest:Object.fromEntries(Object.entries(parts).map(([k,n])=>[k,{p:n.position.clone(),q:n.rotation.clone()}]))}
  })
 }
 function make(a){
  // the models look along +x, the world looks along -z
  const g=new T.Group(),inner=new T.Group(),kind=a.ops,u=g.userData={ops:kind,inner,levels:[null,null],now:-1,guests:[]};g.name='ops '+kind;inner.rotation.y=PI/2;g.add(inner)
  const get=k=>{if(u.levels[k]!==null)return;u.levels[k]=false;const p=build(kind,k===1).then(m=>{u.levels[k]=m;m.o.visible=false;inner.add(m.o);join(m.o,a.id);maps.mark(m.o,a.id);u.now=-1},e=>console.warn('ops model',e.message)).finally(()=>waiting.delete(p));waiting.add(p)}
  u.get=get;get(1);return g
 }
 function pose(g,a,distance,time,night){
  const u=g.userData,kind=a.ops,want=distance<FAR[kind]*(u.now===0?1.12:1)?0:1;if(want===0)u.get(0)
  const k=u.levels[want]?want:u.levels[1-want]?1-want:-1;if(k<0)return
  if(k!==u.now){for(let i=0;i<2;i++)if(u.levels[i])u.levels[i].o.visible=i===k;u.now=k}
  const m=u.levels[k],P=m.parts,R=m.rest,blink=(time*1.5+(a.id%7)*.13)%1<.5,day=1-night
  const lit={front:night>.2?1:.35,drl:1,rear:night>.2?1:.25,brake:a.brake?1:0,ind_l:(a.indicator<0||a.hazard)&&blink?1:0,ind_r:(a.indicator>0||a.hazard)&&blink?1:0,ads:1,cabin:a.door>.05||night>.3?1:.25,sign:1,screens:1,eyes:(time*.23+a.id*.31)%1<.02?.06:1,beacon:a.hazard?(blink?1:.1):.55+.45*sin(time*2.4+a.id)}
  for(const q in m.L){const l=m.L[q],[,d,n]=lamps[kind][q],v=(lit[q]??1)*(d*day+n*night);l.mat.color.copy(l.c).multiplyScalar(max(.05,v))}
  if(kind==='taxi'){
   const s=a.door??0;for(const [n,side,dir] of [['door_l1',-1,1],['door_l2',-1,-1],['door_r1',1,1],['door_r2',1,-1]]){const o=P[n];if(!o)continue;const e=side>0?s:0,r=R[n].p;o.position.set(r.x+dir*e*.70,r.y,r.z+side*min(1,e*5)*.075)}
   for(const [n,i] of [['wheel_fl',0],['wheel_fr',1],['wheel_rl',2],['wheel_rr',3]]){const o=P[n];if(!o)continue;o.rotation.order='YXZ';o.rotation.y=i<2?-(a.steer??0):0;o.rotation.z=-(a.roll?.[i]??0)}
   seats(g,a,k,distance)
  }else{
   if(P.lid)P.lid.rotation.z=(R.lid.q.z??0)+(a.lid??0)*1.15
   for(let i=0;i<6;i++){const o=P['wheel_'+i];if(o)o.rotation.z=-(a.rolled??0)/.105}
   const over=(a.crossing?.05:0)*sin(time*3)*min(1,(a.v??0)*3);for(const q of ['rocker_l','rocker_r'])if(P[q])P[q].rotation.z=over*(q==='rocker_l'?1:-1)
   if(a.fall){m.o.rotation.x=min(1,a.fall.t/.6)*1.35;m.o.position.y=.18*min(1,a.fall.t/.6)}else{m.o.rotation.x=0;m.o.position.y=0}
  }
 }
 /** The guests of a ride sit face to face, like in the real car. */
 function seats(g,a,k,distance){
  const u=g.userData,n=distance<60?min(4,a.seats??0):0
  if(u.guests.length!==n||u.ride!==a.rideId){while(u.guests.length>n)u.inner.remove(u.guests.pop())
   while(u.guests.length<n){const i=u.guests.length,front=i%2===1,side=i<2?1:-1,p=sitting(a.id*10+i+(a.rideId??0)%997,byKey.get(a.riders?.[i])??castFor(a.id*31+i*7+(a.rideId??0),3,'eu','ped'),{seat:.44});p.position.set((front?1:-1)*1.16,.36,side*.40);p.rotation.y=front?PI/2:-PI/2;u.inner.add(p);const q=p.userData.ready.then(()=>{join(p,a.id)}).finally(()=>waiting.delete(q));waiting.add(q);u.guests.push(p)}
   u.ride=a.rideId}
  for(const p of u.guests){p.userData.step({id:a.id,v:0,t:performance.now()/1000,mode:'wait'},0);p.userData.lod(distance)}
 }
 return {make,pose,async ready(){while(waiting.size)await Promise.all([...waiting])},preload:()=>Promise.all(['ops-taxi','ops-bot','ops-taxi-low','ops-bot-low'].map(load))}
}
