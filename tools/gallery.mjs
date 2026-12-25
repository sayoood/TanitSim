import {launch} from './browser.mjs'
import {writeFile,readdir} from 'node:fs/promises'
const {page,close}=await launch(1450,900,'?test')
const files=(await readdir('public')).filter(s=>s.endsWith('.glb')).filter(s=>process.argv[2]?s.startsWith(process.argv[2]):!s.startsWith('prop_'))
try{
 const output=await page.evaluate(async ({files,front})=>{
  const T=await import('three'),{GLTFLoader}=await import('./vendor/GLTFLoader.js')
  const canvas=document.createElement('canvas'),ctx=canvas.getContext('2d')
  canvas.width=1440;canvas.height=312*Math.ceil(files.length/3)
  const r=lab.view.renderer
  r.setSize(478,280,false);r.toneMappingExposure=1
  const scene=new T.Scene()
  scene.environment=lab.view.scene.environment;scene.environmentIntensity=.85;scene.background=new T.Color(0x919ca5)
  const sun=new T.DirectionalLight(0xffeed9,3.8);sun.position.set(-5,9,3)
  scene.add(sun,new T.HemisphereLight(0xe4f1ff,0xdac6a9,.84))
  const cam=new T.PerspectiveCamera(33,478/280,.005,150)
  const result=[]
  for(const [i,name] of files.entries()){
   const obj=(await new GLTFLoader().loadAsync('public/'+name)).scene
   scene.add(obj);const box=new T.Box3().setFromObject(obj),size=box.getSize(new T.Vector3())
   obj.position.sub(box.getCenter(new T.Vector3()))
   const s=Math.max(size.y*1.35,size.x,size.z)
   if(front)cam.position.set(-s*.53,s*.23,s*1.22)
   else cam.position.set(s*.8,s*.38,-s*1.06);cam.lookAt(0,0,0)
   r.render(scene,cam)
   const x=i%3*480,y=Math.floor(i/3)*312
   ctx.drawImage(r.domElement,x,y)
   ctx.fillStyle='white';ctx.font='16px Segoe UI';ctx.fillText(name+'    '+size.toArray().map(n=>n.toFixed(2)).join('  '),x+2,y+302)
   result.push([name,size.toArray(),r.info.render.triangles])
   scene.remove(obj)
  }
  return {result,img:canvas.toDataURL('image/jpeg',.92)}
 },{files,front:process.argv[3]==='front'})
 console.log(output.result)
 await writeFile((process.argv[2]||'vehicle')+'gallery.jpg',Buffer.from(output.img.split(',')[1],'base64'))
}finally{await close()}
