// Plan of the operation center: sizes and places. OpenDRIVE axes: x east, y north, metres. One source for roads, walls, pictures and tests.
const {PI}=Math
export const X0=-1030,FLOOR=.55
export const ROAD={y:1090,south:1098,north:1124,half:53,r:7,lane:4.4}             // access ends at y; the yard loop runs between south and north
export const HALL={x:X0,y:1158,w:76,d:42,h:11.5}                                   // middle and size; the entrance looks south to the yard
export const hallBox={x0:HALL.x-HALL.w/2,x1:HALL.x+HALL.w/2,y0:HALL.y-HALL.d/2,y1:HALL.y+HALL.d/2}
export const PLAZA={x0:X0-57,x1:X0+58.4,y0:1127,y1:hallBox.y0}
// Charging places under the solar roof: row A is reached from the south lane, row B from the north lane. h: nose direction (OpenDRIVE)
export const bays=[]
for(let i=0;i<24;i++){const x=X0+39-i*3.4+.1-(i>11?1.0:0);bays.push({x,y:1116.8,h:-PI/2,row:'B'})}
for(let i=0;i<24;i++){const x=X0-39+i*3.4-.1+(i>11?1.0:0);if(x<X0-8.4||x>X0+14)bays.push({x,y:1105.2,h:PI/2,row:'A'})}   // the others lie behind the gate junction
export const CANOPY={x0:X0-43,x1:X0+43,y0:1101.6,y1:1120.4,h:4.6}
// Two places in each row have a column of the roof beside them, 1.1 m from the middle: too narrow for the taxi, they stay empty
export const columns=[-42,-21,.0,21,42]
for(const b of bays)b.tight=columns.some(x=>Math.abs(X0+x-b.x)<1.6)
// Docks at the front of the hall: bots west of the door, humanoids east of it
export const docks={bot:[],humanoid:[]}
// The second row stands on the gaps of the first, so that everybody can drive out forwards
for(let r=0;r<2;r++)for(let i=0;i<20;i++)docks.bot.push({x:X0-9-i*1.45-(1-r)*.725,y:PLAZA.y1-(r?1.05:3.0),h:-PI/2})
for(let r=0;r<2;r++)for(let i=0;i<15;i++)docks.humanoid.push({x:X0+10+i*1.7+(1-r)*.85,y:PLAZA.y1-(r?.9:2.8),h:-PI/2})
export const DOOR={w:7.2}
// Desks of the control room, hall axes: x east, z south, y up from the floor, metres; a: turn about the vertical axis (0 looks north to the wall).
// Three rows on steps in front of the wall and one row for the shift lead. The first operator sits in the middle of the first row.
export const seats=[]
for(const [r,n,y,pitch] of [[22,7,0,2.95],[26.4,8,.35,2.95],[30.8,9,.70,2.95],[35.4,3,1.05,3.6]]){const row=[];for(let i=0;i<n;i++){const a=(i-(n-1)/2)*pitch/r;row.push({x:r*Math.sin(a),z:-(30-r*Math.cos(a)),y,a,lead:r>35})}seats.push(...row.sort((p,q)=>Math.abs(p.a)-Math.abs(q.a)||p.a-q.a))}
export const DESK_CHAIR=.62   // the operator sits this far behind the middle of the desk
export const incidentChairs=[...[8.6,11,13.4].map(y=>({x:27.85,z:-y,a:-PI/2})),...[8.6,11,13.4].map(y=>({x:31.95,z:-y,a:PI/2})),{x:29.9,z:-6.75,a:0}]
export const roundTable={x:-30,z:-11,r:1.7,y:.872}
// Rooms inside, same axes
export const rooms={
 control:{x0:-22.8,x1:22.8,z0:-20.7,z1:8.5,name:'Control room'},
 incident:{x0:22.8,x1:37.6,z0:-20.7,z1:-.6,name:'Incident room'},
 scenario:{x0:-37.6,x1:-22.8,z0:-20.7,z1:-.6,name:'Scenario room'},
 lobby:{x0:-37.6,x1:37.6,z0:8.5,z1:20.7,name:'Entrance'},
 training:{x0:22.8,x1:37.6,z0:-.4,z1:8.4,name:'Training room'},
 service:{x0:-37.6,x1:-22.8,z0:-.4,z1:8.4,name:'Workshop'}
}
export const info={name:'Operation Center',tag:'Robotaxis, bots and robots under supervision'}
/** Walls that a car can touch: [x, y, w along x, l along y, height, kind] */
export function walls(){
 const {x0,x1,y0,y1}=hallBox,c=(x0+x1)/2,t=.5,d=DOOR.w/2,h=HALL.h
 const out=[[c,y1,HALL.w,t,h,'building'],[x0,(y0+y1)/2,t,HALL.d,h,'building'],[x1,(y0+y1)/2,t,HALL.d,h,'building'],[(x0+c-d)/2,y0,c-d-x0,t,h,'building'],[(x1+c+d)/2,y0,x1-c-d,t,h,'building'],[c,y0+.1,DOOR.w,.12,3,'building']]
 for(const b of bays)if(b.row==='B')out.push([b.x,1111,.55,.45,1.8,'pump'])
 for(const x of columns)for(const y of [1103.4,1118.6])out.push([X0+x,y,.34,.34,CANOPY.h,'pole'])
 return out
}
