// Writes src/ops-town-table.js: stops, distances and times of the service area, measured on the real roads and pavements of TaniWorld.
// The fast mode (studies, agents, weeks of experience) then drives the same trips as the world mode without building the world.
//   node --import ./tools/test-scene.mjs tools/ops-town-table.mjs [check]
import {readFileSync,writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {siteWorld} from '../src/site.js'
import {tableOf} from '../src/ops-path.js'
const file=fileURLToPath(new URL('../src/ops-town-table.js',import.meta.url)),t=tableOf(siteWorld('ring'))
const text='// Made by tools/ops-town-table.mjs from the roads and pavements of TaniWorld. Do not edit by hand; tests/ops-world.test.mjs compares it with the world.\nexport default '+JSON.stringify(t)+'\n'
if(process.argv[2]==='check'){const ok=readFileSync(file,'utf8').replaceAll('\r','')===text;console.log(ok?'same':'different');process.exit(ok?0:1)}
writeFileSync(file,text);console.log(t.taxi.stops.length,'taxi stops,',t.foot.stops.length,'pavement stops,',text.length,'bytes')
