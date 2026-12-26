// Hall 5: the places of the vehicle family as formulas. l = 0: car, 1: road train. The same numbers as in gym/engine/truck.h (physics), gym/tools/truck-family.py (driver places) and gym/tools/truck-rig.py (models).
// Rig axes: x forward, y left, z up, metres at 78 %, hips of the driver at 0. The ground lies "lift" below z = 0. No three.js here, so tests can use it in Node.
export const K=.78,EYE_RIG=[-.035,0,1.],CABS=9
const L=(a,b,l)=>a+(b-a)*l,unit=v=>{const n=Math.hypot(...v);return v.map(x=>x/n)}
// 17 vehicles of the family, then van, bus, tractor alone, longer trailer. lamOf: which driver place; glassOf: which windows and mirrors
export const lamOf=k=>k<17?k/16:[.3,.8,1,1][k-17],glassOf=k=>k<17?k/16:[.3,.7,1,1][k-17],cabOf=k=>Math.floor(lamOf(k)*(CABS-1)+.5),styleOf=k=>{const c=cabOf(k);return c<2?'car':c<5?'van':'truck'}
// at a turn the side road of a long vehicle lies this much deeper (EXT in truck.h). Radius of the four kerbs: near or far corner of the side road, on the left or on the right. No wheel of any vehicle runs over them (swept path of cab and trailer)
export const extOf=k=>k<17?5*k/16:[.75,4,2,5.4][k-17],kerbOf=(E,far,left)=>3+(far?left?4.2*E:.3*E*E:(left?.1:.73)*E*E)
// eye and mirrors (0 left, 1 right, 2 cabin, 3 left wide, 4 right wide, 5 front) in the axes of the real vehicle; bus: the driver sits 3 m further ahead
const ahead=k=>k===18?3:0
export const eyeOf=k=>{const l=glassOf(k);return [L(.09,1.92,l)+ahead(k),L(.385,.62,l),L(1.28,2.45,l)]}
// cab at l: half width, middle, height of the rig above the ground, steering wheel
export const cabAt=l=>({W:K*L(1,1.275,l),MID:-K*L(.385,.62,l),LIFT:K*1.17*l,wheel:{R:L(.135,.1605,l),tilt:L(14,35,l),x:L(.345,.285,l),z:L(.7881,.7681,l)}})
// what hands and feet feel, converted to the size of a real vehicle: N m at the wheel in a tight turn (126 degrees, 11 km/h) and its friction, N at the end of the brake pedal. Laws: WHEEL and BRAKE_AT in gym/engine/car_env.h, measured trucks: gym/tools/truck-real.py
export const forcesAt=l=>{const a=2.2,f=L(.025,.44,l),k=L(.22,.8,l)+2.25*Math.min(L(.4,.9,l)+3*L(.06,.0227,l),1.4)/(1+a*L(1.25,3.57,l));return {tight:(k*a+f)/K**4,friction:f/K**4,brake:L(15.55,45,l)*(1+l)*(.436332+.02)/.195/K**3}}
// mirrors of the van and the truck: middle, normal, radius. TURN: the driver sees the middle of the glass this many degrees outwards from straight back; DOWN: slope of the view
export const TURN=[10.07,-7.5,0,29.9,-27],DOWN=[-.045,-.045,0,-.16,-.16],RADIUS=[1.3,1.3,1e9,.35,.35,.3]
export function mirrorAt(m,l){
 const s=m===1||m===4?-1:1,w=m>2,c=[K*(.51+.14*l)+EYE_RIG[0],s*K*L(1,1.45,l)+cabAt(l).MID,1+K*(-.11+.01*l)-(w?.33*K:0)],v=unit(c.map((x,i)=>x-EYE_RIG[i])),a=(s*180-TURN[m])*Math.PI/180,d=unit([Math.cos(a),Math.sin(a),DOWN[m]])
 return {c,n:unit(d.map((x,i)=>x-v[i])),R:RADIUS[m]*K}
}
// direction in which the eye e sees the street in mirror m when it looks at the point p of the glass
export function reflect(m,l,p,e=EYE_RIG){const {c,n,R}=mirrorAt(m,l),q=unit(n.map((x,i)=>x+(p[i]-c[i])/R)),d=unit(p.map((x,i)=>x-e[i])),s=d[0]*q[0]+d[1]*q[1]+d[2]*q[2];return d.map((x,i)=>x-2*s*q[i])}
// steering by wire: angle of the front wheels for an angle of the hand wheel
export const roadWheel=(hand,l)=>{const a=Math.min(Math.abs(hand),2.6*.985);return Math.sign(hand)*-Math.log(1-a/2.6)/L(5,7.7,l)}
// ---- the same formulas for the graphics card. cabL(): which driver place this robot sits in (0..1)
export const cabGLSL=`
const vec3 EYER=vec3(-.035,0.,1.);
vec3 cabNow(float l){return vec3(${K}*(1.+.275*l),-${K}*(.385+.235*l),${K}*1.17*l);}
vec3 mirC(float l,float s,bool w){return vec3(${K}*(.51+.14*l)-.035,s*${K}*(1.+.45*l)+cabNow(l).y,1.+${K}*(-.11+.01*l)-(w?${(.33*K).toFixed(5)}:0.));}
vec3 mirN(float l,float s,bool w){float a=radians(s>0.?180.-(w?29.9:10.07):-180.+(w?27.:7.5));return normalize(normalize(vec3(cos(a),sin(a),w?-.16:-.045))-normalize(mirC(l,s,w)-EYER));}
mat3 mirF(vec3 n){vec3 u=normalize(cross(vec3(0.,0.,1.),n));return mat3(n,u,cross(n,u));}
`
