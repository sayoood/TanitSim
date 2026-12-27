// The filmed road users of both drives must move like real ones: no jumps, also not in the first and last pictures in which they are cut by the border.
// The worlds stay on the computer of the owner; without them these tests are left out.
import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {parseWorld} from '../src/real-splats.js'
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
 const world=new URL('../public/real/'+clip+'/world.tsr',import.meta.url)
 test(clip+': the filmed points of a parked car fill its box',{skip:!existsSync(world)&&'the filmed street is not on this computer'},()=>{
  // a box that stands metres away from its points hides, paints and replaces the wrong things (real/parkfit.py)
  const b=readFileSync(world),w=parseWorld(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength)),s=JSON.parse(readFileSync(file)),cars=new Map(s.actors.filter(a=>a.still&&a.n&&a.kind!=='person').map(a=>[a.n,{a,at:[]}]))
  for(let i=0;i<w.n;i++){const c=cars.get(w.object[i]);if(c&&w.colour[i*4+3]>60)c.at.push([w.points[i*3],w.points[i*3+1],w.points[i*3+2]])}
  let looked=0;for(const {a,at} of cars.values()){if(at.length<300)continue;looked++;const z=at.map(p=>p[2]).sort((p,q)=>p-q),middle=(z[at.length*.02|0]+z[at.length*.98|0])/2,inside=at.filter(p=>Math.abs(p[2])<a.size[0]/2+.35&&Math.abs(p[0])<a.size[1]/2+.35).length/at.length
   assert.ok(inside>.85,`car ${a.id}: only ${(inside*100).toFixed(0)} % of its points are inside its box`);assert.ok(Math.abs(middle)<a.size[0]*.32,`car ${a.id}: its points lie ${middle.toFixed(1)} m from the middle of its box`)}
  assert.ok(looked>0,'cars with enough points: '+looked)
 })
}
test('the picture tells which car a pixel belongs to, also where the numbers of two cars are mixed',async()=>{
 const {onCar}=await import('../src/real-splats.js'),{whose}=await import('../src/real-detail.js'),big=[4.5,1.8,1.5],near=(a,b,e=.05)=>assert.ok(Math.abs(a-b)<e,a+' instead of '+b)
 // own axes of a car: right, up, back. From behind at the height of the lamps the view meets the tail, higher up the slanted rear window
 near(onCar([0,.7,12],[0,0,-1],big),12-2.25);const pane=12-onCar([0,1.2,12],[0,0,-1],big);assert.ok(pane>1.3&&pane<2.1,'rear window at '+pane)
 assert.equal(onCar([0,1.7,12],[0,0,-1],big),1e9);near(onCar([6,.5,0],[-1,0,0],big),5.1);near(onCar([0,1.2,12],[0,0,-1],big,true),12-2.25)
 // three parked cars in a row on the way of the view (page axes: x right, z back, heading 0 = to -z)
 const cars=[[30,-10],[33,-40],[36,-16]].map(([n,z])=>({n,x:0,y:0,z,h:0,size:big})),find=whose(cars),eye=[0,.7,0],ahead=[0,0,-1]
 assert.equal(find(30,eye,ahead,7.8),30);assert.equal(find(33,eye,ahead,8.2),30,'a mean of 30 and 36 is not car 33');assert.equal(find(33.4,eye,ahead,13.2),36);assert.equal(find(33,eye,ahead,37.7),33)
})
