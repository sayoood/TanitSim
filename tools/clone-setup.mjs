// Brings the files that are not in the public repository into a clone: from the project folder on Google Drive, which every own computer sees.
// node tools/clone-setup.mjs "<project folder on the Drive>" [--check]    copies what is missing, compares sizes and checksums; nothing on the Drive is changed
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
const [,,from,flag]=process.argv,here=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..')
if(!from||!fs.existsSync(path.join(from,'src/sim.js'))){console.log('Give the project folder, for example: node tools/clone-setup.mjs "G:/Meine Ablage/SayBouBase/raw/Projects/TanitSimA"');process.exit(1)}
if(path.resolve(from)===here){console.log('This is the project folder itself; nothing to do.');process.exit(0)}
const list=['public/streetRough.png','public/q4-body.glb','public/look-rig.glb','public/look-rig-shadow.png','public/gym-rig.glb','public/gym-rig-shadow.png','real/streets.json'],sha=f=>createHash('sha256').update(fs.readFileSync(f)).digest('hex')
const walk=d=>fs.existsSync(path.join(from,d))?fs.readdirSync(path.join(from,d),{withFileTypes:true}).flatMap(e=>e.isDirectory()?walk(d+'/'+e.name):[d+'/'+e.name]):[]
list.push(...walk('public/real'),...fs.readdirSync(path.join(from,'real')).filter(f=>/^street-.*\.mjs$/.test(f)).map(f=>'real/'+f))
let bad=0,made=0
for(const f of list){const a=path.join(from,f),b=path.join(here,f);if(!fs.existsSync(a)){console.log('not on the Drive:',f);bad++;continue}
 if(flag!=='--check'&&(!fs.existsSync(b)||fs.statSync(b).size!==fs.statSync(a).size)){fs.mkdirSync(path.dirname(b),{recursive:true});fs.copyFileSync(a,b);made++}
 if(!fs.existsSync(b)||sha(a)!==sha(b)){console.log('differs:',f);bad++}}
console.log(list.length,'private files,',made,'copied,',bad,'problems');process.exit(bad?1:0)
