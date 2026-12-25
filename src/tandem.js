// The glass UV grid is monotone even along the curved sill. Sweep the
// two contact strips in that metric chart and sample the actual pane loft.
import {amplitude} from './wipers.js'
export const blades=[
 {x:-.606,start:.068,end:.744,lift:.052,rest:.014,travel:1.415},
 {x:.092,start:.083,end:.663,lift:.048,rest:.052,travel:1.196}
]
export function point(b,r,angle,offset=b.lift){
 const a=b.rest+angle*b.travel/amplitude,c=Math.cos(a),s=Math.sin(a)
 return [b.x+r*c-offset*s,-.024+r*s+offset*c]
}
export const contactShader=blades.map(b=>`{
 vec2 q=point-vec2(${b.x},-.024);
 float radial=dot(q,q)-${b.lift}*${b.lift};
 if(radial>=${b.start*b.start}&&radial<=${b.end*b.end}){
  float t=atan(q.y,q.x)-atan(${b.lift},sqrt(radial))-${b.rest};
  wiped=min(wiped,passed(t*angleMax/${b.travel}));
 }
}`).join('\n')
