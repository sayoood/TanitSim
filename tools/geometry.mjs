import {launch} from './browser.mjs'
const {page,close}=await launch(960,512,'?test')
try{
 console.log(await page.evaluate(async()=>{
  const T=await import('three'),{GLTFLoader}=await import('./vendor/GLTFLoader.js')
  const rows=[]
  for(const name of ['concept','walking-pedestrian-man','walking-pedestrian-woman','cyclist-riding-road-bike','prop_power']){
   const {scene}=await new GLTFLoader().loadAsync('public/'+name+'.glb')
   scene.updateMatrixWorld(true)
   scene.traverse(o=>{
    if(o!==scene&&!(/WheelFrontL$|WheelRearR$|SteeringWheel01|Windshield$|Headlights|Taillights$|License|SeatsColor1|SteeringDash$|SteeringEmblem|Mirror$/.test(o.name)))return
    const box=new T.Box3().setFromObject(o,true),size=box.getSize(new T.Vector3())
    const pretty=v=>v.toArray().map(n=>n.toFixed(3)).join('  ')
    rows.push([o===scene?name:o.name,pretty(box.getCenter(new T.Vector3())),pretty(size),pretty(box.min),pretty(box.max)].join('    '))
   })
  }
  return rows.join('\n')
 }))
}finally{await close()}
