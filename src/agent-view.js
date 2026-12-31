// The 3D picture of a run of an agent. The page gets the start and the commands of the run and drives it once more, step
// by step, with the same simulation: nothing is sent but a few numbers. Used by the agent corner (agent.html) and, without
// a window, by agent/page.mjs for the tool "look".
import {makeView,skies,droneDefault} from './view.js'
import {openCase,begin,prepare,repeat} from './agent-run.js'
export async function stage(canvas){
 const v=await makeView(canvas);let sim=null,run=null,look={...skies,hour:13},view='drone',drone={...droneDefault},ready=Promise.resolve(),turn=0
 const fresh=()=>run.model?openCase(structuredClone(run.model),run.seed??1):begin(run.o)
 const draw=()=>{if(!sim)return;v.update(sim,look);v.show(sim,look,view,drone)}
 return {
  get sim(){return sim},get run(){return run},get time(){return sim?sim.tick/60:0},get length(){return run?run.commands.length/60:0},v,
  /** Opens a run {model|o, seed, commands}. */
  open(r){const my=++turn;return ready=ready.catch(()=>{}).then(async()=>{if(my!==turn)return false;run=r;await prepare(r.o);sim=fresh();await v.prepareSite(sim);draw();await v.actors.ready?.();draw();return true})},
  /** Goes to a moment; backwards means from the start again. */
  seek(t,{paint=true}={}){if(!sim)return;const n=Math.max(0,Math.min(run.commands.length,Math.round(t*60)));if(n<sim.tick)sim=fresh();repeat(sim,run.commands,n);if(paint)draw()},
  set(o){if(o.view)view=o.view;if(o.weather)look={...skies,hour:13,...o.weather};if(o.drone)drone={...droneDefault,...o.drone};if(o.draw!==false)draw()},
  settled:()=>ready,draw
 }
}
// Without a window: agent.html?view has only the canvas.
if(typeof document!=='undefined'&&new URLSearchParams(location.search).has('view')){
 document.body.className='bare';globalThis.agentStage=await stage(document.getElementById('world')).catch(e=>{globalThis.agentFault=e?.message??String(e);throw e})
}
