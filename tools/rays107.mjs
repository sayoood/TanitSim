// Locate inter-session differences on the undistorted scene geometry.
import {launch} from './browser.mjs'
import {readFileSync,writeFileSync} from 'node:fs'
import {createHash} from 'node:crypto'
const {page,close}=await launch(1500,930,'?test&vehicle=q4',null,150000)
try{
 const d=JSON.parse(readFileSync('evidence/drive106-stage-day-new-branch-continuous.json'))
 const result=await page.evaluate(async({hour,cfg,start,rows})=>{
  const T=await import('three')
  const {beginTrip}=await import('./src/navigator.js')
  const {pilot,step}=await import('./src/sim.js')
  const {validateControl}=await import('./src/data.js')
  const {calibratedRig,buildGrid}=await import('./src/calibrated.js'),{rigCost}=await import('./src/rig.js')
  const {skies}=await import('./src/view.js'),w={...skies,hour},v=lab.view,cams=calibratedRig()
  const s=beginTrip(2,12,'pilot',cfg),grid=buildGrid(),targets={1128:[168,250],1170:[327,257]}
  while(s.tick<start)step(s,pilot(s))
  s.trip.driver='refe'
  s.trip.spec={...s.trip.spec,driver:'refe'}
  v.prepareRig(rigCost(cams));v.warm(s,w,cams);v.resetOptics()
  const out=[]
  for(const row of rows.slice(0,11)){
   if(row.tick!==s.tick)throw Error('Wrong trajectory')
   v.update(s,w)
   const image=v.captureRig(s,w,cams,{},true).CAM_L0
   if(targets[s.tick]){
    const [x,y]=targets[s.tick],k=2*((511-y)*960+x)
    v.sensor(s,w,cams[1])
    const ray=new T.Raycaster()
    ray.setFromCamera(new T.Vector2(2*grid[k]-1,2*grid[k+1]-1),v.cam)
    ray.layers.enableAll()
    const meshes=[]
    v.scene.traverseVisible(o=>{if(o.isMesh)meshes.push(o)})
    const hits=ray.intersectObjects(meshes,false).slice(0,25).map(({object:o,point:p,distance,instanceId})=>{
     const m=o.material
     const nearest=s.cars.map(a=>[a.id,Math.hypot(a.x-p.x,a.z-p.z)]).sort((a,b)=>a[1]-b[1])[0]
     return {point:p.toArray(),distance,instanceId,mesh:o.id,name:o.name,geo:o.geometry.type,vertices:o.geometry.attributes.position.count,
      mat:m.id,type:m.type,code:m.customProgramCacheKey?.().slice(0,65),texture:m.map?.image?.width,nearest}
    })
    out.push({tick:s.tick,x,y,hits,image,origin:v.cam.position.toArray(),forward:ray.ray.direction.toArray()})
   }
   v.show(s,w,'front')
   const cmd=validateControl(row.answer,s.tick)
   for(let i=0;i<6;i++)step(s,cmd)
  }
  return out
 },d)
 for(const row of result){
  row.sha=createHash('sha256').update(Buffer.from(row.image.split(',')[1],'base64')).digest('hex')
  delete row.image
  console.log(row.tick,row.hits.slice(0,2))
 }
 writeFileSync('evidence/rays107.json',JSON.stringify(result,null,2))
}finally{await close()}
