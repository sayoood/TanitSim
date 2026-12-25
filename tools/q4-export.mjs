// Standalone, inspectable rest pose. The browser constructs its articulated version directly.
import {studio} from './q4-studio.mjs'
import {readFile,writeFile} from 'node:fs/promises'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
const exporter=await readFile('node_modules/three/examples/jsm/exporters/GLTFExporter.js','utf8')
const {page,close}=await studio(async p=>{
 await p.route('**/vendor/a6-exporter.js',route=>route.fulfill({contentType:'text/javascript',body:exporter}))
})
try{
 const stats=await page.evaluate(async()=>{
  const {GLTFExporter}=await import('./vendor/a6-exporter.js')
  const {GLTFLoader}=await import('./vendor/GLTFLoader.js')
  const T=await import('three')
  const d=lab.view.driver
  if(!d.axle||!await d.ready)throw Error('Missing Audi assembly')
  // Render-target textures have no portable sampler. Retain the panels with black faces.
  d.refresh?.()
  const scene=d.car.clone(true)
  scene.position.set(0,0,0);scene.rotation.set(0,0,0)
  const exclude=[]
  scene.traverse(o=>{
   o.visible=true
   if(!o.isMesh)return
   if(o.material.transparent&&!o.material.name.startsWith('Q4 '))exclude.push(o)
   if(o.name==='A6 windshield blade')exclude.push(o)
   if(o.material.map?.isRenderTargetTexture)o.material=new T.MeshStandardMaterial({color:0x151720,roughness:.27,metalness:.27})
  })
  for(const o of exclude)o.removeFromParent()
  scene.updateMatrixWorld(true)
  const data=await new GLTFExporter().parseAsync(scene,{binary:true,trs:true,onlyVisible:true})
  const reloaded=(await new GLTFLoader().parseAsync(data,'')).scene
  let meshes=0,triangles=0
  const assemblies=[]
  reloaded.updateMatrixWorld(true)
  reloaded.traverse(o=>{
   if(o.name)assemblies.push(o.name)
   if(o.isMesh){
    meshes++
    const g=o.geometry
    triangles+=(g.index?.count??g.attributes.position.count)/3
    if(!g.attributes.position.array.every(Number.isFinite))throw Error('Invalid vertex')
   }
  })
  const dims=new T.Box3().setFromObject(reloaded,true).getSize(new T.Vector3()).toArray()
  window.bytes=new Uint8Array(data)
  return {meshes,triangles,assemblies,dims,length:data.byteLength}
 })
 console.log(stats)
 assert.equal(stats.assemblies.filter(v=>/knuckle/i.test(v)).length,4)
 assert.ok(stats.assemblies.some(v=>/Steering/i.test(v)))
 for(const [i,t] of [2.108,1.632,4.588].entries())assert.ok(Math.abs(stats.dims[i]-t)<.0001)
 const chunks=[]
 for(let i=0;i<stats.length;i+=1048576){
  const block=await page.evaluate(n=>new Promise(resolve=>{
   const reader=new FileReader()
   reader.onload=()=>resolve(reader.result.split(',')[1])
   reader.readAsDataURL(new Blob([bytes.subarray(n,n+1048576)]))
  }),i)
  chunks.push(Buffer.from(block,'base64'))
 }
 const model=Buffer.concat(chunks)
 assert.equal(model.length,stats.length)
 assert.equal(model.subarray(0,4).toString(),'glTF')
 stats.sha256=createHash('sha256').update(model).digest('hex')
 await writeFile('evidence/TaniWorld-Q4-53.glb',model)
 await writeFile('evidence/q4-53-export.json',JSON.stringify(stats,null,2))
}finally{await close()}
