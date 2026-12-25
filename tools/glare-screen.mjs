// Independent flat target. Place the lamp in front of an unlit housing,
// then put an occluder one metre in front of the lamp and test each angle.
export async function screenTest(page){
 return page.evaluate(async()=>{
  const T=await import('three')
  const {headlightGlare}=await import('./src/glare.js')
  const scene=new T.Scene(),eye=new T.PerspectiveCamera(40,1,.05,60)
  const r=new T.WebGLRenderer({antialias:true})
  r.setSize(256,256,false)
  const gl=r.getContext()
  const group=new T.Group()
  const tex=new T.DataTexture(new Uint8Array([255,255,255,255]),1,1)
  tex.needsUpdate=true
  const m=new T.SpriteMaterial({map:tex,transparent:true,depthTest:true,depthWrite:false,blending:T.AdditiveBlending,opacity:.93})
  const flare=new T.Sprite(m)
  flare.scale.set(2.42,1.92,1)
  flare.position.z=-.1
  group.add(flare)
  scene.add(group)
  const opaque=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshBasicMaterial({color:0,side:T.DoubleSide}))
  scene.add(opaque)
  const lens=headlightGlare()
  lens(group,true)
  const pixels=new Uint8Array(4*256*256)
  function measure(yaw,plane){
   group.rotation.y=yaw*Math.PI/180
   group.position.set(.1*Math.sin(group.rotation.y),0,.1*Math.cos(group.rotation.y))
   eye.position.set(0,0,-6);eye.lookAt(0,0,0)
   opaque.position.z=plane
   r.render(scene,eye)
   gl.readPixels(0,0,256,256,gl.RGBA,gl.UNSIGNED_BYTE,pixels)
   let sum=0,peak=0
   for(let j=0;j<pixels.length;j+=4){
    sum+=pixels[j];peak=Math.max(peak,pixels[j])
   }
   return {yaw,plane,sum,peak,error:gl.getError()}
  }
  const visible=[0,25,50,62,70,80,87,90,120,180].map(angle=>measure(angle,1))
  const depth=[.5,.1,0,-.08,-.2,-.4,-.5,-1].map(z=>measure(0,z))
  lens(group,false)
  const reset=flare.material===m
  // Two lamps recessed 6 cm behind their own opaque body panel.
  // Place the neutral board between the camera and both surfaces.
  const second=flare.clone()
  flare.position.x=-.63;second.position.x=.63
  const housing=new T.Mesh(new T.PlaneGeometry(5,5),new T.MeshStandardMaterial({color:0,side:T.DoubleSide}))
  housing.geometry.translate(0,0,-.16)
  group.add(second,housing)
  const plain=measure(0,1)
  const optical=headlightGlare()
  optical(group,true,housing)
  const host=[1,-.08,-.2,-1].map(z=>measure(0,z))
  r.dispose()
  return {visible,depth,reset,plain,host}
 })
}
