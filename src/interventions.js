// An NPC may hit the non-penetration guard even when the ego never
// attempts an intersecting pose. Keep these discrete resets separate.
export const causes=['stop line','following gap','overlap guard','pedestrian gap','roundabout','promenade','cross street']
export function blockActor(sim,actor,target,overlaps,margin=0){
 if(overlaps(target,sim.ego,margin))return sim.ego
 return sim.cars.find(a=>a!==actor&&overlaps(target,a,margin))??sim.people.find(p=>p!==actor&&overlaps(target,p,margin))
}
export function intervene(sim,actor,before,after,reason,other){
 const recent=sim.interventions??=[]
 // At most one guard event per participant per tick. Prefer an actual
 // blocker over a speed clamp at the same tick.
 const id=actor.trackId??actor.id
 const prior=recent.at(-1),repeat=prior?.tick===sim.tick&&prior.actor===id
 const event={tick:sim.tick,actor:id,before,after,reason,blocker:other===sim.ego?-1:other?.trackId??other?.id??null,
              x:actor.x,z:actor.z,h:actor.h}
 if(repeat){recent[recent.length-1]=event;return}
 sim.emergencyClamps++
 recent.push(event)
 if(recent.length>1024)recent.splice(0,512)
}
