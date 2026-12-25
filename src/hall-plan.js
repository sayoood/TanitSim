// TanitRLGym as a building of TaniWorld: one plan for the roads, the walls that cars can hit, the picture and the robots.
// Hall axes: x east, z towards the entrance (south), the places look to -z, the big wall stands at the north end.
// OpenDRIVE: x east, y north. world z = origin.z - y. The hall has its own origin (CX, CY) in OpenDRIVE.
import {layout,PX,AISLE} from './gym-layout.js'
const {PI}=Math
export const PLACES=320
export const L=layout(PLACES)
// Wider than the page: a 7 m corridor on each side, so that the loop of cars fits.
export const W=L.W+6,D=L.D,H=L.H
export const Z0=-D/2-3,Z1=D/2-3              // north wall (big wall), south wall (gates)
export const CX=150,CY=1003.6               // hall centre in OpenDRIVE metres
export const FLOOR=1.84                     // height of the floor, as the road in front
export const FEED=[150,886]                 // T junction on Feldstraße
export const SIDE=L.cols/2*PX+AISLE/2+(W/2-(L.cols/2*PX+AISLE/2))/2   // centre of the side corridor
export const GATE=6.4                        // width of both gates
export const GATE_B=SIDE                     // x of the exit gate
// Speeds on the hall roads (m/s): 9 km/h inside, 20 km/h on the forecourt
export const SPEED_IN=2.5,SPEED_COURT=5.6
export const LANE=3.8
export const R1=6.5,R2=6
export const STOP_Z=-33                      // the pilot stops here, facing the big wall
export const TURN_Z=STOP_Z-R1                // the cross corridor in front of the wall
export const COURT=[150,935]                 // junction on the forecourt
export const yOf=z=>CY-z, xOf=x=>CX+x
// Pose of the stop place and the middle of the big wall, in OpenDRIVE
export const stop={x:CX,y:yOf(STOP_Z),h:PI/2}
// The three pieces of the loop as plans for Builder.road
export function loopPlans(){
 const yStop=yOf(STOP_Z),xB=xOf(GATE_B),yE=yOf(Z1)-13   // end of the loop: 13 m south of the exit gate
 const across=xB-R2-(CX+R1)
 return {
  inn:{start:[CX,COURT[1]+9,PI/2],plan:[['L',yStop-(COURT[1]+9)]]},
  loop:{start:[CX,yStop,PI/2],plan:[['A',R1*PI/2,-1/R1],['L',across],['A',R2*PI/2,-1/R2],['L',yOf(TURN_Z)-R2-yE]]},
  out:{start:[xB,yE,-PI/2],end:[COURT[0]+9,COURT[1],PI]}
 }
}
// Boxes that cars can hit, in hall axes: [x,z,w,l,height,kind]
export function boxes(){
 const out=[],t=.5,gA=GATE/2,gB=GATE/2
 out.push([0,Z0,W,t,H,'building'],[-W/2,(Z0+Z1)/2,t,D,H,'building'],[W/2,(Z0+Z1)/2,t,D,H,'building'])
 // south wall with the two gates
 const seg=(a,b)=>out.push([(a+b)/2,Z1,b-a,t,H,'building'])
 seg(-W/2,-gA);seg(gA,GATE_B-gB);seg(GATE_B+gB,W/2)
 // rows of places, four blocks per side
 const blocks=[],rz=L.rowZ,per=5
 for(let b=0;b*per<L.rows;b++){const a=rz[b*per]+3.3/2,c=rz[Math.min(L.rows-1,b*per+per-1)]-3.3/2;blocks.push([a,c])}
 const x0=AISLE/2+.02,x1=L.cols/2*PX+AISLE/2
 for(const [a,c] of blocks)for(const s of [-1,1])out.push([s*(x0+x1)/2,(a+c)/2,x1-x0,a-c,1.9,'robots'])
 return out
}
export const info={name:'TanitRLGym',w:W,d:D,cx:CX,cy:CY,floor:FLOOR}
