// Files for other programs, made inside a helper process: OpenSCENARIO, OpenDRIVE, MCAP and tables.
import {src} from './home.mjs'
import {compile as compileCode} from './stack.mjs'
const [osc,xodr,story,ncap,net,link,run,core]=await Promise.all(['osc.js','xodr.js','story.js','ncap.js','net.js','ros-link.js','agent-run.js','sim.js'].map(f=>import(src(f))))
const mapOf=m=>m.map?.kind==='custom'?{source:m.map.source,net:net.compile(m.map.source)}:ncap.ncapMap()
/** A scenario as text. format: openscenario (XML), openscenario2 (DSL), json */
export function scenarioText({c,model,format,version,map:file}){
 const m=model??run.scene(c);if(format==='json')return JSON.stringify(m,null,1)
 const map=mapOf(m),named=t=>file?t.replace(/"(?:tani:ring|custom\.xodr)"/,'"'+file+'"'):t;return named(format==='openscenario2'?osc.writeOsc2(m):osc.writeOsc1(m,{version:version??osc.OSC_DEFAULT,maps:xodr.roadMaps(map.source),hints:story.exportHints(m,map.net)}))
}
export const mapText=({model,version})=>xodr.writeXodr(mapOf(model??{map:{kind:'ring'}}).source,{version:version??xodr.XODR_DEFAULT})
/** Reads a scenario of the user on the map of the proving ground: XML, DSL or our own JSON. */
export function readScenario({text}){
 const t=text.trimStart(),map=ncap.ncapMap(),m=t.startsWith('<')?osc.parseOsc1(text,{maps:xodr.roadMaps(map.source)}):t.startsWith('{')?JSON.parse(text):osc.parseOsc2(text)
 const model=m.model??m,road=model.map?.kind==='file'?model.map.file:null;if(model.map?.kind!=='custom')model.map={kind:'ring'}
 const wrong=osc.validateModel(model);if(wrong.length)throw Error('The scenario is not complete: '+wrong.slice(0,5).map(w=>w.message??w).join('; '))
 const sim=run.openCase(model,1);for(let i=0;i<30;i++)core.step(sim,{steer:0,throttle:0,brake:0})
 return {model,name:model.name,entities:model.entities.map(e=>e.name+' ('+(e.category??'car')+')'),seconds:model.duration??20,notes:[...(road?['its road file '+road+' is not read: it stands on the roads of the proving ground']:[]),...(m.warnings??model.warnings??[]).slice(0,5).map(w=>w.message??String(w))]}
}
/** Compiles a controller and drives one second with it, so that mistakes show at once. */
export function readCode({text,sample}){const drive=compileCode(text),memory={},out=drive(sample,memory);return {out}}
/** A run once more, recorded as MCAP with the ROS 2 messages of the simulator (no camera pictures). */
export async function mcap({model,o,seed,commands}){
 await run.prepare(o);const sim=model?run.openCase(model,seed):run.begin(o),parts=[],rec=link.createRosLink({transport:link.loopbackPair()[0],mode:'realtime',period:1,rig:()=>[],lidars:()=>[],control:false,seed:seed??o?.seed})
 await rec.open(sim);rec.startRecording(b=>parts.push(Buffer.from(b)))
 for(const c of commands){core.step(sim,run.unpack(c));rec.afterStep(sim)}
 rec.stopRecording();const topics=Object.keys(rec.stats.perTopic);rec.close();return {base64:Buffer.concat(parts).toString('base64'),topics,seconds:+(commands.length/60).toFixed(2)}
}
