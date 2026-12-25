// LED lamps are switched on and off many times per second. The eye does not see it. A camera with a very short exposure in bright light can take the picture while the lamp is off: a traffic light looks dark.
// Automotive imagers have a mode against it (LED flicker mitigation). This file gives the traffic lights of a picture the light that arrives in the time the shutter is open.
// One shared uniform for all lamps: x moment (in periods), y time open (in periods, 0: as the eye sees it), z share of a period in which the lamp is on, w not used.
// 100 to 110 times per second is usual (patent texts, docs/notes-118/imagers.md). Estimates: on for 25 % of the time; the shutter is open for 0.4 ms by day and 12 ms at night.
export const LED={value:{x:0,y:0,z:.25,w:0}}
export const RATE=103,ON=.25
export const openFor=dark=>.0004*30**Math.min(1,Math.max(0,dark))
// light of one lamp compared with what the eye sees. start: moment in periods, open: periods, on: share. The same formula as in the shader
export function share(start,open,on=ON){
 if(open<=0)return 1;const s=start-Math.floor(start),until=x=>Math.floor(x)*on+Math.min(on,x-Math.floor(x));return (until(s+open)-until(s))/(open*on)
}
export function setLed(time,dark,seen){const v=LED.value;v.x=seen?(time*RATE)%1024:0;v.y=seen?openFor(dark)*RATE:0;v.z=ON}
export const ledVertex='uniform vec4 uLed;varying float vLed;\nfloat ledUntil(float x){return floor(x)*uLed.z+min(uLed.z,fract(x));}\n'
// every lamp has its own moment: it follows from its place
export const ledStart=`
 vLed=1.;
 #ifdef USE_INSTANCING
 if(uLed.y>0.){float s=fract(uLed.x+fract(sin(dot(floor(instanceMatrix[3].xz*2.),vec2(12.99,78.23)))*4375.85));vLed=min(1.5,(ledUntil(s+uLed.y)-ledUntil(s))/(uLed.y*uLed.z));}
 #endif
`
