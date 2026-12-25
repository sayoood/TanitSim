import {openAsBlob} from 'node:fs'
import {readFile,writeFile} from 'node:fs/promises'
import {openTimeline} from '../src/timeline.js'
import {replayAudio} from '../src/audio-export.js'
import {initialMix} from '../src/audio.js'
import {digest} from './cases.mjs'
const {updated}=JSON.parse(await readFile('evidence/tires59-turn.json'))
const sources=[]
for(const f of updated.files){
 if(digest(await readFile(f.path))!==f.sha256)throw Error('Archive changed')
 sources.push(await openAsBlob(f.path))
}
const run=await openTimeline(sources)
const mix=initialMix(),start=performance.now()
const pcm=Buffer.from(await (await replayAudio(run,'cabin',mix)).arrayBuffer())
const seconds=(pcm.length-44)/192000
const elapsed=(performance.now()-start)/1000
let peak=0,left=0,right=0
for(let i=44;i<pcm.length;i+=4){
 const l=pcm.readInt16LE(i),r=pcm.readInt16LE(i+2)
 peak=Math.max(peak,Math.abs(l),Math.abs(r));left+=l*l;right+=r*r
}
if(seconds!==80||peak>=32767||left===0||right===0)throw Error('Unexpected mix')
const result={seconds,elapsed,peak,left:Math.sqrt(left/seconds/48000),right:Math.sqrt(right/seconds/48000),mix,sha256:digest(pcm)}
console.log(result)
await writeFile('evidence/audio61-q4.wav',pcm)
await writeFile('evidence/audio61-q4.json',JSON.stringify(result,null,2))
