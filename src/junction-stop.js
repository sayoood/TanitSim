import {shortArm} from './side-streets.js'

// Manual HUD only. Count stationary simulation ticks so a hidden tab or a
// pause cannot age the cue. A contact pins its explanation until movement.
const stops=new WeakMap()
export function observeJunctionStop(s,keyboard){
 const p=s.ego
 if(!keyboard||p.v!==0||s.meters===0||Math.abs(p.x)>15||
    Math.abs(Math.sin(p.h))<.28||shortArm(p)==null){
  stops.delete(s);return
 }
 let state=stops.get(s)
 if(!state||state.tick!==s.tick-1){
  state={since:s.tick,hit:false}
  stops.set(s,state)
 }
 state.tick=s.tick
 if(s.event)state.hit=true
}
export function junctionContact(s){
 return stops.get(s)?.hit===true
}
export function junctionStopCue(s,arrows,keys){
 const state=stops.get(s)
 if(!state||state.hit||s.tick-state.since<120||s.ego.v!==0||s.event)return ''
 if(keys.has(' ')||keys.has('s')||keys.has('arrowdown'))return 'Brake held'
 if(keys.has('w')||keys.has('arrowup'))return ''
 const pedal=arrows?'↑':'W'
 if(s.ego.gear===-1)return 'Reverse · Check behind · '+pedal+' to back up'
 return 'Stopped in Drive · '+pedal+' to move when clear'
}