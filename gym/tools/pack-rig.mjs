// Sizes of the car rig for the page: car.json (car_rig.py) and g1.json (build_model.py) -> public/rig-model.js.  node gym/tools/pack-rig.mjs <car.json> <g1.json> <out.js>
import {readFileSync,writeFileSync} from 'node:fs'
const [a,b,out]=process.argv.slice(2),c=JSON.parse(readFileSync(a)),g=JSON.parse(readFileSync(b)),r=v=>typeof v==='number'?+v.toFixed(5):Array.isArray(v)?v.map(r):v&&typeof v==='object'?Object.fromEntries(Object.entries(v).map(([k,q])=>[k,r(q)])):v
writeFileSync(out,'// Sizes of the car rig. Made by gym/tools/pack-rig.mjs.\nexport default '+JSON.stringify(r({bodies:c.bodies.map(q=>typeof q==='string'?q:q.name),hinge:c.hinge,doorMax:c.doorMax,wheel:c.wheel,pivot:c.pivot,pedalY:g.pedalY,lift:c.lift,floorZ:c.floorZ}))+'\n')
