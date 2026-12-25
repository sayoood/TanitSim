// Small studio separate from the traffic benchmark. It loads the production
// car factory and the same three.js distribution served by the simulator.
import {launch} from './browser.mjs'
import {writeFile} from 'node:fs/promises'
import assert from 'node:assert/strict'
export async function studio(setup){
 const errors=[]
 const session=await launch(1600,920,'?studio=q4',async p=>{
  p.on('pageerror',err=>errors.push(String(err)))
  await p.route('**/?studio=q4',route=>route.fulfill({contentType:'text/html',body:`<!doctype html>
   <script type="importmap">{"imports":{"three":"./vendor/three.module.min.js"}}</script>
   <style>body{margin:0}</style><canvas id="world"></canvas>
   <script type="module">
    import {makeA6} from './src/a6.js'
    import {loadQ4} from './src/q4.js'
    await loadQ4()
    const driver=makeA6(false,true)
    driver.inside(false)
    window.lab={view:{driver}}
    window.ready=await driver.ready
   </script>`}))
  if(setup)await setup(p)
 })
 return {...session,errors}
}
if(process.argv[1]?.endsWith('q4-studio.mjs')){
 const {page,close,errors}=await studio()
 try{
  const result=await page.evaluate(async()=>{
   const T=await import('three')
   const r=new T.WebGLRenderer({canvas:document.querySelector('#world'),antialias:true,preserveDrawingBuffer:true})
   r.setSize(1600,920)
   r.toneMapping=T.ACESFilmicToneMapping;r.toneMappingExposure=1.11
   const scene=new T.Scene(),camera=new T.PerspectiveCamera(26,1600/920,.05,110)
   const d=lab.view.driver,car=d.car
   scene.add(car)
   const stage=new T.Scene()
   stage.background=new T.Color(.26,.281,.31)
   const light=(x,y,z,w,h,p,cl)=>{
    const panel=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({color:new T.Color(cl).multiplyScalar(p),side:T.DoubleSide}))
    panel.position.set(x,y,z);panel.lookAt(0,.68,0);stage.add(panel)
   }
   for(const s of [-1,1]){
    light(4*s,3.8,0,9,.55,4,0xe2edff)
    light(4*s,.49,0,10,1.9,.05,0x909fb8)
    light(5*s,1.5,2.1,.37,4,2.9,0xffffff)
    light(0,2.84,5*s,5,.79,3.6,0xffece2)
    light(0,1.01,5*s,5,1.6,.035,0x6a7280)
   }
   light(0,5,0,4.7,7,2.4,0xffffff)
   light(0,-3,0,16,16,.22,0x777777)
   const pm=new T.PMREMGenerator(r)
   scene.environment=pm.fromScene(stage,.018,.1,45).texture
   scene.background=new T.Color(0xd4dce4)
   const floor=new T.Mesh(new T.PlaneGeometry(200,200),new T.MeshStandardMaterial({color:0x848893,roughness:.48,metalness:.18}))
   floor.rotation.x=-Math.PI/2;floor.receiveShadow=true;floor.position.y=-.002;scene.add(floor)
   scene.fog=new T.Fog(0xd4dce4,10,26)
   r.shadowMap.enabled=true;r.shadowMap.type=T.PCFSoftShadowMap
   const key=new T.DirectionalLight(0xfff0db,2.02)
   key.position.set(-5.4,7,-2.36);key.castShadow=true;key.shadow.mapSize.set(2048,2048)
   Object.assign(key.shadow.camera,{left:-4,right:4,bottom:-4,top:4,near:1,far:16})
   key.shadow.camera.updateProjectionMatrix();key.shadow.normalBias=.007
   scene.add(key)
   const rim=new T.DirectionalLight(0xd6e8ff,1.22)
   rim.position.set(1.7,2,4.1);scene.add(rim)
   car.traverse(o=>{if(o.isMesh&&!o.material.transparent){o.castShadow=true;o.receiveShadow=true}})
   window.shoot=([name,a,y,dist])=>{
    if(name==='night'){
     scene.background.set(0x10121b);scene.environmentIntensity=.105
     key.intensity=.23;rim.intensity=.22;r.toneMappingExposure=.8
     d.update({indicator:1,braking:1,steer:.22,wheelTravel:.3},.3,1,true,{tick:1},{})
     const parts=['Rear','Mirror','Front'].map(k=>car.getObjectByName('Body_'+k+'DRL1').material)
     if(!parts.every(m=>m.emissive.getHex()===0xff9010&&m.emissiveIntensity===3.4))throw Error('Incorrect right turn emissive')
     if(car.getObjectByName('Body_RearDRL0').material.emissive.getHex()===0xff9010)throw Error('Flashing both indicators')
     for(const {pivot,spin,front} of d.axle){
      if(pivot.rotation.y!==(front?-.22:0)||Math.abs(spin.rotation.x+.3/.375175)>1e-8)throw Error('Wheel motion')
     }
    }
    camera.position.set(dist*Math.sin(a),y,dist*Math.cos(a));camera.lookAt(0,.76,0)
    r.render(scene,camera)
    return {image:r.domElement.toDataURL('image/jpeg',.974).split(',')[1],error:r.getContext().getError()}
   }
   return {model:car.name}
  })
  for(const spec of [['rear',.72,1.73,7.36],['profile',Math.PI/2,.86,7.65],['front',2.45,1.53,7.36],['roof',-2.27,5.75,6.6],['hatch',0,1.37,6.51],['night',.55,1.24,6.85]]){
   const f=await page.evaluate(spec=>shoot(spec),spec)
   assert.equal(f.error,0);assert.deepEqual(errors,[])
   await writeFile('evidence/q4-53-studio-'+spec[0]+'.jpg',Buffer.from(f.image,'base64'))
  }
  console.log(result)
 }finally{await close()}
}
