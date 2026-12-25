// Usage after tools/streets.mjs has captured both versions at the same poses.
import {spawnSync} from 'node:child_process'
import {readFile,writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
const [before,after]=process.argv.slice(2)
const load=async prefix=>JSON.parse(await readFile(prefix+'.json','utf8'))
const [a,b]=await Promise.all([load(before),load(after)])
assert.equal(a.length,b.length)
for(const [i,row] of a.entries()){
 for(const field of ['zone','tick','camera','weather','pose'])assert.deepEqual(row[field],b[i][field])
}
const pairs=[1,2,7,11]
const args=['-v','error']
for(const n of pairs)for(const p of [before,after])args.push('-i',p+'-'+n+'.jpg')
const graph=pairs.flatMap((n,i)=>[0,1].map(j=>'['+(2*i+j)+':v]scale=960:540:flags=lanczos[p'+(2*i+j)+'];')).join('')
const cmd=graph+pairs.map((n,i)=>'[p'+2*i+'][p'+(2*i+1)+']hstack=inputs=2[row'+i+'];').join('')+pairs.map((n,i)=>'[row'+i+']').join('')+'vstack=inputs='+pairs.length
const out=spawnSync('ffmpeg',[...args,'-filter_complex',cmd,'-frames:v','1','-q:v','2','-y','evidence/street-pairs.jpg'],{windowsHide:true,stdio:'inherit'})
assert.equal(out.status,0)
await writeFile('evidence/street-pairs.json',JSON.stringify({order:pairs,poseMatches:a.length,after:b,before:a},null,2))
console.log(a.length,'identical ticks, poses, camera intrinsics and weather sets')
