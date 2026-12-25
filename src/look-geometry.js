// Hall 4: from a pixel of the eye picture to a direction in the street, directly or by way of a mirror. Used for the labels of the detector and for its answers. No three.js here, so tests can use it in Node.
// Rig axes and car axes: x forward, y left, z up. The rig is the car at 78 %, its origin lies at RIG in the plan.
import {unwarpPoint,warpPoint} from './camera-look.js'
export const K=.78,RIG=[-.105,-.300],EYE=[.09,.385,1.28],SEATS=[[.60,1.,1.17],[.60,-1.,1.17],[.576,-.054,1.41]]
// Mirrors in the rig: middle of the glass and the direction in which the driver sees its middle. The two outside are curved, radius 1.4 m of the real car; the one in the cabin is flat.
export const EYE_RIG=[-.035,0,1.],GLASS=[[.364,.480,.913],[.364,-1.080,.913],[.344,-.342,1.102]],LOOKS=[[170,-.035],[-172.5,-.035],[180,-.036]],CURVE=1/(1.4*K)
const unit=v=>{const l=Math.hypot(...v);return v.map(x=>x/l)},dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2]
export const NORMALS=GLASS.map((c,i)=>{const v=unit(c.map((x,k)=>x-EYE_RIG[k])),a=LOOKS[i][0]*Math.PI/180,d=unit([Math.cos(a),Math.sin(a),LOOKS[i][1]]);return unit(d.map((x,k)=>x-v[k]))})
export const pitchOf=yaw=>-.055-.05*Math.min(1,Math.abs(yaw)),wrap=a=>a-2*Math.PI*Math.round(a/(2*Math.PI))
// direction (car axes) of a point of the picture. x, y: -1..1, right and up; L: lens (lookOf), half: half of the horizontal angle
export function rayOf(L,x,y,yaw,half){const [a,b]=unwarpPoint(L,x,y),t=Math.tan(half),r=[a*t,b*t*L.height/L.width,-1],p=pitchOf(yaw),cp=Math.cos(p),sp=Math.sin(p),cy=Math.cos(yaw),sy=Math.sin(yaw),Y=cp*r[1]-sp*r[2],Z=sp*r[1]+cp*r[2];return unit([-(-sy*r[0]+cy*Z),-(cy*r[0]+sy*Z),Y])}
// place in the picture of a direction (car axes), or null behind the head
export function pointOf(L,d,yaw,half){const X=-d[1],Y=d[2],Z=-d[0],p=pitchOf(yaw),cp=Math.cos(p),sp=Math.sin(p),cy=Math.cos(yaw),sy=Math.sin(yaw),x=cy*X-sy*Z,z=sy*X+cy*Z,y=cp*Y+sp*z,w=-sp*Y+cp*z;if(w>-1e-3)return null;const t=Math.tan(half);return warpPoint(L,-x/w/t,-y/w/t*L.width/L.height)}
// direction in which mirror k shows the street to the eye e (rig) that looks in direction d
export function mirrorRay(k,e,d){const c=GLASS[k],n=NORMALS[k],t=dot([0,1,2].map(i=>c[i]-e[i]),n)/dot(d,n),p=e.map((v,i)=>v+d[i]*t),m=k===2?n:unit(n.map((v,i)=>v+(p[i]-c[i])*CURVE)),s=dot(d,m);return d.map((v,i)=>v-2*s*m[i])}
// bearing (0 straight ahead, left positive) of the thing at this point of the picture. view: 0 seen directly, 1..3 in the left, right, cabin mirror. at: place of the eye in the rig
export function bearing(L,x,y,yaw,half,view,at=EYE_RIG){const d=rayOf(L,x,y,yaw,half),r=view?mirrorRay(view-1,at,d):d;return Math.atan2(r[1],r[0])}
// which mirror a point of the picture belongs to (0: none): the ray meets the glass inside its outline. Half sizes of the glass in the rig, sideways and up
const HALF=[[.092,.064],[.092,.064],[.086,.026]]
export function viewOf(L,x,y,yaw,half,at=EYE_RIG){const d=rayOf(L,x,y,yaw,half);for(let k=0;k<3;k++){const c=GLASS[k],n=NORMALS[k],q=dot(d,n);if(q>-1e-3)continue;const t=dot([0,1,2].map(i=>c[i]-at[i]),n)/q;if(t<0)continue;const p=at.map((v,i)=>v+d[i]*t-c[i]),u=unit([-n[1],n[0],0]),v=[n[1]*u[2]-n[2]*u[1],n[2]*u[0]-n[0]*u[2],n[0]*u[1]-n[1]*u[0]];if(Math.abs(dot(p,u))<HALF[k][0]&&Math.abs(dot(p,v))<HALF[k][1])return k+1}return 0}
// from bearing and distance to the place in the street. car: {x, y, psi}; at: place of the eye in the rig
export function placeOf(car,view,b,dist,at=EYE_RIG){const s=view?SEATS[view-1]:[(at[0]-RIG[0])/K,(at[1]-RIG[1])/K],c=Math.cos(car.psi),n=Math.sin(car.psi),a=b+car.psi;return [car.x+s[0]*c-s[1]*n+dist*Math.cos(a),car.y+s[0]*n+s[1]*c+dist*Math.sin(a)]}
