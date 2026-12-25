// Compare simple image statistics on a fixed near-field road crop.
// Use only the user's locally staged references if explicitly selected.
import {readFileSync as read, writeFileSync as write} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {strict as assert} from 'node:assert'
const pre=process.argv[2]||'pre11',post=process.argv[3]||'tune11b'
const hasRef=process.argv.includes('--local-reference')
for(const n of [pre,post])assert.match(n,/^[a-zA-Z0-9-]+$/)
const a=JSON.parse(read(pre+'.json')),b=JSON.parse(read(post+'.json'))
function measure(name){
 // Equal angular *fractions* of each image only. No intrinsic match.
 const data=execFileSync('ffmpeg',['-v','error','-i',name,'-vf','scale=810:384:flags=area,crop=180:66:315:302','-pix_fmt','gray','-f','rawvideo','pipe:1'],{windowsHide:true})
 assert.equal(data.length,180*66)
 const L=[],grad=[],tiles=[]
 for(let j=0;j<66;j+=11)for(let i=0;i<180;i+=12){
  let s=0
  for(let y=j;y<j+11;y++)for(let x=i;x<i+12;x++){
   const k=y*180+x
   s+=data[k]
   L.push(data[k])
   if(x)grad.push(Math.abs(data[k]-data[k-1]))
   if(y)grad.push(Math.abs(data[k]-data[k-180]))
  }
  tiles.push(s/132)
 }
 const mean=arr=>arr.reduce((s,n)=>s+n,0)/arr.length
 const std=arr=>{const m=mean(arr);return Math.sqrt(mean(arr.map(n=>(n-m)**2)))}
 return {mean:mean(L),sd:std(L),neighbour:mean(grad),tileDeviation:std(tiles)}
}
const records=[]
for(let i=0;i<b.length;i++){
 for(const key of ['zone','tick','weather','x','z','s','h'])assert.deepEqual(a[i][key],b[i][key])
 const row={...b[i],index:i}
 assert.equal(row.error,0)
 if([0,2,4,6,8,9,10,11].includes(i)){
  row.before=measure(pre+'-sample'+i+'.jpg')
  row.after=measure(post+'-sample'+i+'.jpg')
 }
 records.push(row)
}
const comparison={records}
if(hasRef)comparison.reference=[7,63].map(t=>({t,...measure('references/road'+t+'.jpg')}))
write('evidence/pavement-stats.json',JSON.stringify(comparison,null,2))
console.table(records.filter(x=>x.after).map(x=>[x.index,+x.before.mean.toFixed(2),+x.after.mean.toFixed(2),+x.before.neighbour.toFixed(3),+x.after.neighbour.toFixed(3),+x.before.tileDeviation.toFixed(2),+x.after.tileDeviation.toFixed(2)]))
console.log(comparison.reference)

