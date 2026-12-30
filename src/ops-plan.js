// Plan of the operation center: sizes and places. OpenDRIVE axes: x east, y north, metres. One source for roads, walls, pictures and tests.
const {PI}=Math
export const X0=-1030,FLOOR=.55
export const ROAD={y:1090,south:1098,north:1124,half:47,r:7,lane:4.4}             // access ends at y; the yard loop runs between south and north
export const HALL={x:X0,y:1158,w:76,d:42,h:11.5}                                   // middle and size; the entrance looks south to the yard
export const hallBox={x0:HALL.x-HALL.w/2,x1:HALL.x+HALL.w/2,y0:HALL.y-HALL.d/2,y1:HALL.y+HALL.d/2}
export const PLAZA={x0:X0-52,x1:X0+54,y0:1127,y1:hallBox.y0}
// Charging places under the solar roof: row A is reached from the south lane, row B from the north lane. h: nose direction (OpenDRIVE)
export const bays=[]
for(let i=0;i<24;i++){const x=X0-39+i*3.4-.1+(i>11?1.0:0);bays.push({x,y:1105.2,h:PI/2,row:'A'})}
for(let i=0;i<24;i++){const x=X0+39-i*3.4+.1-(i>11?1.0:0);bays.push({x,y:1116.8,h:-PI/2,row:'B'})}
export const CANOPY={x0:X0-43,x1:X0+43,y0:1101.6,y1:1120.4,h:4.6}
// Docks at the front of the hall: bots west of the door, humanoids east of it
export const docks={bot:[],humanoid:[]}
for(let r=0;r<2;r++)for(let i=0;i<30;i++)docks.bot.push({x:X0-9-i*.95,y:PLAZA.y1-1.1-r*2.1,h:-PI/2})
for(let r=0;r<2;r++)for(let i=0;i<15;i++)docks.humanoid.push({x:X0+10+i*1.7,y:PLAZA.y1-.9-r*1.9,h:-PI/2})
export const DOOR={w:7.2}
// Rooms inside, hall axes: x east, z south, origin in the middle of the hall, metres
export const rooms={
 control:{x0:-22,x1:22,z0:-20,z1:9,name:'Control room'},
 incident:{x0:24,x1:37,z0:-20,z1:-2,name:'Incident room'},
 scenario:{x0:-37,x1:-24,z0:-20,z1:-2,name:'Scenario room'},
 lobby:{x0:-12,x1:12,z0:9,z1:20,name:'Entrance'},
 training:{x0:24,x1:37,z0:1,z1:18,name:'Training room'},
 service:{x0:-37,x1:-24,z0:1,z1:18,name:'Workshop'}
}
export const info={name:'Operation Center',tag:'Robotaxis, bots and robots under supervision'}
/** Walls that a car can touch: [x, y, w along x, l along y, height, kind] */
export function walls(){
 const {x0,x1,y0,y1}=hallBox,c=(x0+x1)/2,t=.5,d=DOOR.w/2,h=HALL.h
 const out=[[c,y1,HALL.w,t,h,'building'],[x0,(y0+y1)/2,t,HALL.d,h,'building'],[x1,(y0+y1)/2,t,HALL.d,h,'building'],[(x0+c-d)/2,y0,c-d-x0,t,h,'building'],[(x1+c+d)/2,y0,x1-c-d,t,h,'building'],[c,y0+.1,DOOR.w,.12,3,'building']]
 for(const b of bays)if(b.row==='A')out.push([b.x,1111,.55,.45,1.8,'pump'])
 for(const x of [-42,-21,.0,21,42])for(const y of [1103.4,1118.6])out.push([X0+x,y,.34,.34,CANOPY.h,'pole'])
 return out
}
