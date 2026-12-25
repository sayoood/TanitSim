// Names and geometry for the page:  node gym/tools/pack-model.mjs <g1.json> <drives-list.json> <public/gym-model.js>
import {readFileSync,writeFileSync} from 'node:fs'
import {films} from './film-drives.mjs'
const [,,g,l,out]=process.argv,d=JSON.parse(readFileSync(g)),{train,list}=JSON.parse(readFileSync(l))
const shown=films.map(([z,s],i)=>{const trace=list.findLastIndex(q=>q.zone===z&&q.seed===s);if(trace<0)throw Error('no drive '+z+' '+s);return {file:'gym-drive'+i+'.webm',trace,name:list[trace].name}})
writeFileSync(out,'// Made by gym/tools/pack-model.mjs: names and geometry of the robot and the driver place, list of the recorded drives.\nexport default '+JSON.stringify({nb:d.bodies.length,wheel:d.wheel,pivot:d.pivot,pedalY:d.pedalY,face:d.face,faceTilt:d.faceTilt,faceHalf:d.faceHalf,heelZ:d.heelZ,bodies:d.bodies,joints:d.joints,limit:d.limit,films:shown,train,drives:list.map(q=>[q.name,q.seed])})+'\n');console.log(shown.map(f=>f.trace+' '+f.name).join(', '))
