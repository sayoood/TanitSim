// The filmed road users of both drives must move like real ones: no jumps, also not in the first and last pictures in which they are cut by the border.
// The worlds stay on the computer of the owner; without them these tests are left out.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
for(const clip of ['village','city']){
 const file=new URL('../public/real/'+clip+'/scene.json',import.meta.url),there=existsSync(file)
 test(clip+': filmed road users move without jumps',{skip:!there&&'the filmed street is not on this computer'},()=>{
  const s=JSON.parse(readFileSync(file));let moving=0
  for(const a of s.actors){
   if(a.still||!a.path||a.path.t.length<5)continue;moving++;const p=a.path
   const v=p.t.slice(1).map((t,i)=>[(p.x[i+1]-p.x[i])/(t-p.t[i]),(p.z[i+1]-p.z[i])/(t-p.t[i])]);let worst=0
   for(let i=1;i<v.length;i++)worst=Math.max(worst,Math.hypot(v[i][0]-v[i-1][0],v[i][1]-v[i-1][1])/(p.t[i+1]-p.t[i]))
   assert.ok(worst<30,`road user ${a.id} (${a.kind}) jumps: ${worst.toFixed(0)} m/s²`)
  }
  assert.ok(moving>3,'too few moving road users')
 })
}
