// What can happen to a driverless system besides a critical moment: questions, blocked ways, passengers, faults, radio, attacks.
// rate: events for one kilometre (km), one trip (trip) or one hour in service (h) at "Events" = 1.
// self: share that the system solves alone and the median seconds it needs. task: work for an operator (ops-config.js).
// then: what follows after the work. report: class of UN R185 Annex 3. All rates without a source are assumptions.
const all=['taxi','bot','humanoid']
export const events={
 question:{name:'Question: is this way right?',who:all,km:{taxi:.143,bot:.20,humanoid:.25},self:[.8,6],task:'question',holds:true,then:'go',group:'way',src:'Cruise 2023: one in 4 to 5 miles, 80 % solved alone',w:c=>c.snow?2:c.rain?1.3:1},
 blocked:{name:'Way is blocked',who:all,km:{taxi:.007,bot:.012,humanoid:.010},self:[.25,25],task:'release',holds:true,then:'go',group:'way',report:'remote',burst:true,reserve:240},
 officer:{name:'Police officer gives signs',who:['taxi'],km:{taxi:.0008},task:'release',holds:true,then:'go',group:'way',report:'remote',reserve:180},
 stuck:{name:'Stuck',who:all,km:{taxi:.0012,bot:.012,humanoid:.008},self:[.35,20],task:'help',holds:true,then:'go',team:.12,group:'way',report:'remote',w:c=>c.snow?5:1},
 dark:{name:'Traffic lights are off',who:['taxi','bot'],km:{taxi:.0012,bot:.0012},task:'question',holds:true,then:'go',group:'way',burst:true},
 emergency:{name:'Emergency vehicle comes',who:['taxi'],km:{taxi:.004},self:[.97,9],task:'question',holds:true,then:'go',group:'way'},
 belt:{name:'Guest without belt',who:['taxi'],trip:{taxi:.05},self:[.85,14],task:'talk',holds:true,then:'go',group:'people'},
 wish:{name:'Guest presses the stop button',who:['taxi'],trip:{taxi:.012},task:'stop',holds:true,then:'end',group:'people',stamp:'stop wish'},
 medical:{name:'Guest feels ill',who:['taxi'],trip:{taxi:.0008},task:'medical',holds:true,then:'end',group:'people',red:true},
 lost:{name:'Something was left in the car',who:['taxi'],trip:{taxi:.012},task:'talk',then:'go',group:'people'},
 absent:{name:'Nobody takes the delivery',who:['bot'],trip:{bot:.04},task:'talk',holds:true,then:'go',group:'people'},
 crowd:{name:'People play with the robot',who:['bot','humanoid'],km:{bot:.012,humanoid:.03},self:[.7,20],task:'talk',holds:true,then:'go',group:'people',w:c=>c.day?1:.4},
 door:{name:'Door or lid does not close',who:['taxi','bot'],trip:{taxi:.004,bot:.004},self:[.5,12],task:'help',holds:true,then:'go',team:.1,group:'fault'},
 dirt:{name:'Sensor is dirty',who:all,km:{taxi:.0012,bot:.002,humanoid:.001},task:'question',then:'service',group:'fault',report:'failure',w:c=>c.rain||c.snow?3:1},
 fault:{name:'Fault: safe stop',who:all,km:{taxi:.0006,bot:.0015,humanoid:.003},task:'stop',holds:true,mrc:true,then:'service',team:.3,group:'fault',report:'mrc'},
 silent:{name:'Fault that nobody reports',who:all,h:{taxi:.006,bot:.006,humanoid:.006},silent:true,group:'fault',report:'failure'},
 tyre:{name:'Flat tyre',who:['taxi','bot'],km:{taxi:.00004,bot:.0001},task:'stop',holds:true,mrc:true,then:'service',team:1,group:'fault',report:'mrc'},
 fall:{name:'Robot fell',who:['bot','humanoid'],km:{bot:.002,humanoid:.012},self:[.6,18],task:'help',holds:true,then:'go',team:.4,group:'fault',report:'failure',w:c=>c.snow?5:c.rain?1.8:1},
 link:{name:'Radio link lost',who:all,h:{taxi:.012,bot:.02,humanoid:.012},link:true,group:'net',report:'comms'},
 attack:{name:'Command without a valid signature',who:all,h:{taxi:.0006,bot:.0006,humanoid:.0006},attack:true,group:'net',report:'cyber'},
 odd:{name:'Weather leaves the allowed range',who:all,task:'stop',holds:true,mrc:true,then:'home',group:'way',report:'mrc'},
 critical:{name:'Critical moment',who:all,km:{taxi:.0004,bot:.0010,humanoid:.0012},critical:true,group:'critical',src:'assumption, far above real accident rates; most end without contact'}
}
for(const k in events)events[k].id=k
export const groups={way:'On the way',people:'People',fault:'Technical faults',net:'Radio and attacks',critical:'Critical moments'}
/** Proposals of a system for a blocked way. safe: is it right to release it? The operator sees the same picture and decides. */
export const proposals={
 taxi:[['Pass on the left over the solid line when the other lane is free',.86],['Wait and try again in 60 s',1],['Turn and take another way',.97]],
 bot:[['Use the cycle path for 6 m at walking pace',.84],['Wait until the pavement is free',1],['Cross to the other pavement',.93]],
 humanoid:[['Walk around on the road side, 3 m',.82],['Wait',1],['Take the other pavement',.95]]
}
