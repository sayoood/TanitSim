import {wardrobe} from './pedestrians.js'
export const vehicles=[
 // name, extent (incl mirrors), height, length, plate Y, tail light x,y
 ['realistic-modern-car',2.03,1.46,4.64,.627,.703,.835],
 ['black-car',2,1.419,4.64,.535,.718,.802],
 ['luxury-station-wagon',2.04,1.512,4.73,.676,.745,.868],
 ['cream-hatchback-car',1.939,1.51,4.17,.65,.733,.914],
 ['brown-hatchback-car',1.946,1.513,4.16,.621,.731,.902],
 ['white-delivery-van',2.11,2.24,5.04,.61,.867,.903],
]
export const extras=['walking-pedestrian-man','walking-pedestrian-woman','cyclist-riding-road-bike']
export const kindIndex=id=>[2,4,0,1,3,5,1,0,3,2,4,1,0,3,5,2,1][id%17]
export const dimensions=Object.fromEntries([
 ...wardrobe.map(([name,w,h,d])=>[name,[w,h,d]]),
 ...vehicles.map(v=>[v[0],v.slice(1,4)]),
 [extras[0],[.684,1.817,.818]],[extras[1],[.729,1.68,.522]],[extras[2],[.584,1.652,1.781]],
 ['white-box-truck',[2.45,3.18,6.32]],
 ['city-transit-bus',[2.53,3.18,10.83]],
 ['a6',[2.137,1.467,4.928]],
 ['avant',[2.137,1.527,4.928]],
 ['q4',[2.108,1.632,4.588]],
 ['football',[.218,.218,.218]],['roll',[.69,.69,1.66]],['wheel',[.255,.786,.786]],['chicane',[.446,1.11,1.563]],
 ['chicane-end',[.446,2.122,1.563]],['child',[.494,1.308,.589]],['march-board',[.724,2.4,.974]],
 ['land-surveyor',[.58,1.836,.5]],['female-construction-worker',[.622,1.71,.32]],['cone',[.414,.75,.414]],
 ['fox',[.26,.56,1.10]],['carton',[.56,.42,.66]],['triangle',[.50,.45,.16]],
 ['concept',[2.21,1.31,4.357]]
])
export const isAudi=model=>model==='a6'||model==='avant'||model==='q4'
export const rearOffset=e=>e?.model==='q4'?1.324:isAudi(e?.model)?1.475:1.4
export const wheelbase=e=>e?.model==='q4'?2.764:2*rearOffset(e)
export const egoSize=e=>dimensions[isAudi(e?.model)?e.model:'concept']
export function variant(kind,id){
 if(kind==='person'&&id>=8700&&id<=8702)return id===8701?'female-construction-worker':'land-surveyor'
 if(kind==='chicane'&&[8840,8849,8850,8859].includes(id))return 'chicane-end'
 if(kind==='person'&&id===8800)return 'child'
 if(kind==='person'&&[8801,8804,8807,8810].includes(id))return 'march-board'
 if(['cone','football','roll','wheel','chicane','fox','carton','triangle'].includes(kind))return kind
 return kind==='truck'?'white-box-truck':kind==='bus'?'city-transit-bus':kind==='person'?extras[id%2]:kind==='cyclist'?extras[2]:kind==='ego'?'concept':vehicles[kindIndex(id)][0]
}

