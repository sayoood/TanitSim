// Still pictures of hall 5 for the notes and the paper. Same tool as the film:
//   node gym/tools/truck-film.mjs <out folder> --shots=truck-pictures.mjs --still=0.5 [--only=id,id]
// Every picture shows a robot that is driving at this moment. f-*: the three parts of the rig figure in the paper (truck-paper.py --shots)
const at=(i,o)=>({robots:16,vehicle:16,threads:4,eye:i,warm:6,secs:4,cam:`(t,T,{hall})=>{const p=hall.layout.st[${i}],h=hall.cab(${i}).LIFT,o=${JSON.stringify(o)};return {x:p.x+o.x,y:o.y+h,z:p.z+o.z,dist:o.dist,az:o.az,el:o.el,fov:o.fov}}`,over:'()=>{}'})
const free=(o,q)=>({robots:36,threads:4,eye:35,warm:4,secs:4,cam:`()=>(${JSON.stringify(o)})`,over:'()=>{}',...q})
const eye=(warm,only,secs=4)=>({robots:4,threads:1,vehicle:16,eye:0,camera:'robot',eyes:true,warm,secs,only:[only],over:"(t,T,{eyePicture})=>{eyePicture(0,0,2560,1440)}"})
export const shots=()=>[
 {id:'hall',...free({x:3,y:1.4,z:-3,dist:21,az:2.72,el:.19,fov:46})},
 {id:'family',...free({x:2,y:1.0,z:-6.9,dist:15,az:2.62,el:.13,fov:50})},
 {id:'wall',...free({x:0,y:2.7,z:4,dist:14,az:.12,el:.10,fov:54})},
 {id:'front',...at(15,{x:.45,y:.40,z:-.3,dist:5.6,az:2.55,el:.12,fov:46})},
 {id:'side',...at(15,{x:.30,y:.40,z:-.3,dist:5.4,az:1.45,el:.10,fov:46})},
 {id:'hands',...at(15,{x:.10,y:.88,z:-.24,dist:1.45,az:2.62,el:.26,fov:46}),only:[[15,5,2,0]],warm:9},
 {id:'feet',...at(15,{x:.04,y:.24,z:-.44,dist:1.0,az:-1.30,el:.26,fov:46})},
 {id:'mirrors',...at(15,{x:.24,y:.84,z:-.34,dist:1.14,az:-1.12,el:.24,fov:58})},
 {id:'eye',...eye(6,[0,5,2,0])},
 {id:'f-front',...at(15,{x:.45,y:.40,z:-.3,dist:5.6,az:2.40,el:.12,fov:46})},
 {id:'f-seat',...at(15,{x:.10,y:.88,z:-.24,dist:1.70,az:2.68,el:.20,fov:46}),only:[[15,5,2,0]],warm:9},
 {id:'f-eye',...eye(7,[0,5,2,0])}]
