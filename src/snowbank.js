import * as T from 'three'
import {at,width,clamp} from './sim.js'
import {first,last} from './court-layout.js'

// Store only the scalar grain used by the road and verge, including mipmaps.
export function granularTexture(image){
 const {width:w,height:h}=image
 const canvas=document.createElement('canvas')
 canvas.width=w;canvas.height=h
 const g=canvas.getContext('2d')
 g.drawImage(image,0,0)
 const p=g.getImageData(0,0,w,h).data
 const data=new Uint8Array(w*h)
 for(let i=0;i<data.length;i++)data[i]=(p[4*i]+2*p[4*i+1]+p[4*i+2]+2)>>2
 const tex=new T.DataTexture(data,w,h,T.RedFormat)
 tex.wrapS=tex.wrapT=T.MirroredRepeatWrapping
 tex.generateMipmaps=true
 tex.minFilter=T.LinearMipmapLinearFilter;tex.magFilter=T.LinearFilter
 tex.anisotropy=4;tex.needsUpdate=true
 return tex
}

const {abs,sin,min}=Math
const slices=[.035,.166,.34,.49,.695,.94,1.25,1.50]
const form=[0,.24,.64,.91,1,.69,.32,0]
export function bankProfile(gates,s,side){
 // Leave the entire swept entrance and the road open.
 let gap=min(s-first,last-s)
 for(const gate of gates)if(gate.side===side)gap=min(gap,abs(gate.s-s)-3.54)
 const ramp=clamp(gap/1.53,0,1)
 const height=ramp*(.281+.086*sin(.42*s+side)+.049*sin(s*1.12)+.037*sin(4.31*s+side*2))
 return slices.map((d,i)=>{
  const o=sin(2.12*s+side*2.7+i*.593)
  const rough=.031*sin(s*7.9+side+2*i)+.018*o
  const offset=d+.039*(1+o)+.037*(1+sin(s*.81+i*.933))
  const y=form[i]?height*form[i]+ramp*rough-.07*(1-ramp):-.07
  return {d:side*(width(s)+offset),y}
 })
}

export function bankGeometry(gates,lo,hi){
 const p=[],uv=[],tri=[],bands=slices.length,n=Math.ceil((hi-lo)/.34)
 for(const side of [-1,1]){
  for(let i=0;i<=n;i++){
   const s=lo+(hi-lo)*i/n
   for(const [j,{d,y}] of bankProfile(gates,s,side).entries()){
    const a=at(s,d),k=p.length/3
    p.push(a.x,y,a.z)
    uv.push((abs(d)+y*.28)/1.62,s/1.87)
    if(i&&j){
     const u=k-1-bands,v=k-bands
     if(side>0)tri.push(u,v,k-1,k-1,v,k)
     else tri.push(u,k-1,v,v,k-1,k)
    }
   }
  }
 }
 const geo=new T.BufferGeometry()
 geo.setAttribute('position',new T.Float32BufferAttribute(p,3))
 geo.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
 geo.setIndex(tri)
 geo.computeVertexNormals()
 return geo
}

export function snowbanks(parent,gates,grains){
 const group=new T.Group()
 parent.add(group)
 group.name='Stone Lane • ploughed verges'
 const material=new T.MeshStandardMaterial({roughness:.964,map:grains})
 material.onBeforeCompile=shader=>{
  shader.vertexShader='varying float driftHeight;\n'+shader.vertexShader.replace('#include <begin_vertex>',
   '#include <begin_vertex>\ndriftHeight=position.y;')
  shader.fragmentShader='varying float driftHeight;\n'+shader.fragmentShader.replace('#include <map_fragment>',`
   float crust=texture2D(map,vMapUv).r;
   float silt=texture2D(map,vMapUv*vec2(.55,.28)+.17).r;
   float dirt=smoothstep(.03,.17,driftHeight+.21*(silt-.625));
   vec3 tint=mix(vec3(.32,.288,.253),vec3(.867,.922,.954),.45+.55*dirt);
   diffuseColor.rgb*=tint*clamp(.89+.95*(crust-.63)+.48*(silt-.63),.39,1.19);`)
 }
 group.visible=false
 return w=>{
  const amount=w.roadWeather===true?clamp((w.snow-.15)/.78,0,1):0
  group.visible=amount>0
  if(!group.visible)return
  if(!group.children.length){
   for(let s=first;s<last;s+=96){
    const piece=new T.Mesh(bankGeometry(gates,s,min(s+96,last)),material)
    piece.receiveShadow=true
    group.add(piece)
   }
  }
  group.scale.y=amount
  group.position.y=-.068*(1-amount)
 }
}
