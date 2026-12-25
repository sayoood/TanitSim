import {coat,lineConcrete,sealed,runs,lightRows,mounting} from './deck-field.js'
import * as T from 'three'
import {planGarage,H,Z,rampSurface,tasks} from './garage.js'
import {deckGuidance,chevrons} from './deck-guidance.js'
import {texture} from './models.js'

const {sin,cos,PI}=Math
const paint=[0x087d82,0xdb6326,0x4574b4]
const group=(root,y=0)=>{const a=new T.Group();a.position.y=y;root.add(a);return a}
// Capture the installed, fully assembled deck once per layout. Always use
// the starting deck, including on the ramp, so playback order cannot affect it.
function makeProbe(renderer,scene,root,level){
 const interior=new T.Scene()
 const cube=new T.WebGLCubeRenderTarget(128,{type:T.HalfFloatType})
 const capture=new T.CubeCamera(.08,65,cube)
 capture.position.set(.13,level*H+1.29,Z+5.23)
 interior.add(new T.HemisphereLight(0xe4eeff,0xded8c8,1.96))
 interior.add(root)
 try{
  capture.update(renderer,interior)
  return cube
 }catch(err){
  cube.dispose()
  throw err
 }finally{scene.add(root)}
}
export function parkingWorld(scene,A,renderer){
 let setup=null,probe=null
 const root=group(scene);root.position.z=Z;root.visible=false
 const box=new T.BoxGeometry(),cyl=new T.CylinderGeometry(.5,.5,1,12)
 const slab=sealed(new T.MeshStandardMaterial({roughness:.72,metalness:.035,map:A.forms}))
 function build(index){
  const {job,bays,barriers,cars}=planGarage(index)
  const cache=new Map(),disposable=[],textures=[],groups=[],batches=new Map()
  function material(color,map=null,light=0){
   const key=color+'-'+(map?.id||0)+'-'+light
   if(!cache.has(key)){
    const m=new T.MeshStandardMaterial({color,map,roughness:.77,emissive:light?color:0,emissiveIntensity:light})
    cache.set(key,m)
   }
   return cache.get(key)
  }
  const concrete=material(0xd0d5d6,A.viaduct),steel=material(0x53656e),black=material(0x18202b),red=material(0xb22d17),yellow=material(0xecac24),white=material(0xdde1d6),bulb=material(0xe4f6ff,null,4.7)
  lineConcrete(concrete)
  coat(black);coat(red);coat(yellow)
  const zinc=coat(material(0xb2b9bc)),door=coat(material(0x788791))
  zinc.metalness=.45;zinc.roughness=.39
  door.metalness=.29;door.roughness=.51
  function add(root,m,x,y,z,w,h,d,ry=0,rx=0,rz=0,g=box){
   const k=[root.id,m.id,g.id].join('-')
   if(!batches.has(k))batches.set(k,{root,m,g,matrices:[]})
   const q=new T.Quaternion().setFromEuler(new T.Euler(rx,ry,rz,'YXZ'))
   batches.get(k).matrices.push(new T.Matrix4().compose(new T.Vector3(x,y,z),q,new T.Vector3(w,h,d)))
  }
  function sign(root,x,y,z,w,h,yaw,text,background,flat=false){
   const k='s'+text+background+'-'+w+'-'+h+'-'+flat
   if(!cache.has(k)){
    const map=texture((c,W,D)=>{
     c.fillStyle=background;c.fillRect(0,0,W,D)
     c.fillStyle='#f1f8fb';c.font='bold '+Math.floor(D*.65)+'px Segoe UI';c.textAlign='center';c.textBaseline='middle'
     c.fillText(text,W*.5,D*.46,W*.91)
    },512,Math.max(64,Math.round(512*h/w)))
    textures.push(map)
    cache.set(k,new T.MeshStandardMaterial({map,roughness:.78,emissiveMap:map,emissive:0xffffff,emissiveIntensity:flat?.025:.15}))
   }
   add(root,cache.get(k),x,y,z,w,h,.014,yaw,flat?-PI/2:0)
  }
  for(let level=0;level<3;level++){
   const shell=group(root,level*H),lid=group(shell),trim=coat(material(paint[level])),code='#'+paint[level].toString(16).padStart(6,'0')
   groups.push({shell,lid,runway:group(shell)})
   const base=(...args)=>add(shell,...args)
   const top=(...args)=>add(lid,...args)
   // Real openings in both intermediate slabs, with matching ramp webs.
   for(const [x,z,w,d] of [[-6.25,0,33.5,50],[20.65,0,.7,50],[15.4,20,9.8,10],[15.4,-20,9.8,10]]){
    base(slab,x,-.1,z,w,.2,d)
    top(concrete,x,3.39,z,w,.12,d)
   }
   if(level===2)top(concrete,15.4,3.39,0,9.8,.12,30)
   for(const b of barriers.filter(b=>b.level===level)){
    const {x,l,kind}=b,z=b.z-Z,w=kind==='ramp wall'?.35:b.w
    if(kind==='ramp end')continue
    if(kind==='charger'){
     // The plinth, socket, lead and pistol grip stay inside the horizontal
     // footprint used by the collision solver, including the cable bow.
     base(black,x,.05,z,w,.1,l)
     base(steel,x+.048,.74,z,.28,1.455,.506)
     base(white,x+.032,1.075,z,.276,.92,.544)
     base(trim,x-.111,1.105,z,.019,.78,.49)
     base(black,x-.123,1.213,z,.016,.391,.407)
     sign(shell,x-.137,1.287,z,.348,.09,-PI/2,'22 kW     /     AC','#0b1c28')
     sign(shell,x-.136,1.162,z,.314,.065,-PI/2,'DISPONIBLE','#006952')
     base(material(0x5dffc1,null,1.4),x-.135,1.063,z,.009,.012,.329)
     base(zinc,x-.114,1.461,z,.039,.037,.528)
     for(const side of [-1,1]){
      base(black,x-.118,.887,z+side*.151,.15,.035,.15,0,0,PI/2,cyl)
      base(zinc,x-.136,.887,z+side*.151,.11,.015,.11,0,0,PI/2,cyl)
      base(black,x-.149,.887,z+side*.151,.088,.021,.088,0,0,PI/2,cyl)
     }
     base(black,x-.154,.801,z+.166,.055,.194,.058,-.04,-.22,.058)
     base(white,x-.168,.826,z+.166,.032,.111,.063,0,-.22,.058)
     const curve=new T.CatmullRomCurve3([
      [-.156,.887,-.151],[-.172,.575,-.219],[-.165,.248,-.174],
      [-.15,.166,-.017],[-.164,.242,.183],[-.172,.466,.226],[-.156,.76,.178]
     ].map(a=>new T.Vector3(...a)))
     const lead=new T.TubeGeometry(curve,48,.015,8,false)
     add(shell,black,x,0,z,1,1,1,0,0,0,lead)
     disposable.push(lead)
    }else if(kind==='column'){
     base(concrete,x,1.765,z,w,3.53,l)
     base(trim,x,1.46,z,w+.012,1.48,l+.012)
     base(black,x,.39,z,w+.03,.76,l+.03)
     for(const side of [-1,1]){
      base(yellow,x+side*(w*.5-.032),.44,z,.078,.82,l+.04)
      base(yellow,x,.61,z,w+.037,.09,l+.037)
      sign(shell,x,1.65,z+side*(l*.5+.016),.48,.29,side===1?0:PI,'P'+(level+1),code)
     }
    }else{
     const low=kind==='kerb'
     base(concrete,x,low?.11:H/2,z,w,low?.22:H,l)
     if(!low){
      base(trim,x,1.43,z,w+.015,.72,l+.015)
      base(black,x,.116,z,w+.022,.232,l+.022)
      if(kind==='lift'||kind==='services'){
       const face=x+w/2,lift=kind==='lift'
       base(steel,face+.033,1.14,z,.06,2.28,2.04)
       base(black,face+.065,1.11,z,.016,2.22,1.92)
       for(const side of [-1,1]){
        const mid=z+.47*side
        base(lift?zinc:door,face+.083,1.1,mid,.016,2.17,.92)
        base(zinc,face+.098,.179,mid,.018,.28,.91)
        if(!lift){
         base(steel,face+.096,1.59,mid,.015,.6,.246)
         base(black,face+.106,1.59,mid,.016,.545,.197)
         base(zinc,face+.106,1.03,mid,.018,.07,.87)
         base(black,face+.133,1.05,mid,.052,.054,.78)
         for(const y of [.44,1.12,1.86])base(zinc,face+.099,y,z+.94*side,.026,.148,.037)
        }
       }
       base(zinc,face+.08,.009,z,.155,.018,2.01)
       base(black,face+.088,2.295,z,.162,.09,2.08)
       base(bulb,face+.141,2.254,z,.04,.027,1.85)
       sign(shell,face+.076,2.57,z,2.12,.41,PI/2,lift?'↑   ASCENSEURS':'SERVICE','#1a2631')
       if(lift){
        base(steel,face+.027,1.19,z-1.21,.034,.53,.154)
        for(const y of [1.13,1.27])base(bulb,face+.051,y,z-1.21,.049,.019,.049,0,0,PI/2,cyl)
        sign(shell,face+.045,1.44,z-1.98,.97,.68,PI/2,'P'+(level+1),code)
       }
      }
     }else base(yellow,x,.23,z,w,.02,l)
    }
   }
   for(const b of bays.filter(b=>b.level===level)){
    const z=b.z-Z,direction=b.h
    const stripe=(side,fwd,w,l,m,y=.008)=>base(m,b.x+side*cos(direction)+fwd*sin(direction),y,z+side*sin(direction)-fwd*cos(direction),w,.009,l,-direction)
    if(b.target)stripe(0,0,b.w-.05,b.l-.04,trim,.002)
    for(const k of [-1,1]){
     stripe(k*(b.w/2-.022),0,.044,b.l,b.target?yellow:white)
     stripe(k*(b.w/2-.18),-b.l/2+.04,.29,.08,b.target?yellow:white,.014)
     if(b.target)stripe(0,k*(b.l/2-.037),b.w,.074,yellow,.015)
    }
    const baySign=b.target&&job.charge?'EV  ⚡':b.target&&job.wide?'♿   '+b.id:b.id
    sign(shell,b.x,.027,z,b.w*.46,.46,-direction,baySign,b.target?code:'#394449',true)
    if(level<2){
     const x=b.x+(b.x>0?-2.56:2.56)
     top(steel,x,3.16,z,.032,.58,.032)
     top(black,x,2.86,z,.163,.118,.185)
     top(material(cars.some(a=>a.level===level&&a.x===b.x&&a.z===b.z)?0xff4436:0x49ff94,null,2.25),x,2.803,z,.122,.07,.124,0,0,0,cyl)
    }
   }
   for(const s of [-1,1]){
    for(const z of [-18,-6,6,18]){
     const x=s>0?20.86:-22.86
     sign(shell,x,1.44,z,3.52,.68,-s*PI/2,'P'+(level+1)+'   /   '+(s>0?'B':'A'),code)
    }
    const guide=deckGuidance(level,s)
    for(const [x,text] of [[guide.inbound,'P'+(level+1)+'    /    A · B'],[guide.outbound,guide.approach],[15.4,guide.landing]]){
     sign(shell,x,1.46,s*24.965,5.75,.65,guide.yaw,text,code)
    }
    // Two one-way aisles. Approach signs face the driver in the
    // corresponding aisle. Use the far side of the ramp board on exit.
    const z=s*14.7
    for(const x of [guide.inbound,guide.outbound]){
     for(const side of [-1,1])top(steel,x+side*1.41,3.13,z,.031,.61,.031)
     top(black,x,2.81,z,3.69,.67,.092)
     if(x===guide.outbound)sign(lid,x,2.81,z-s*.055,3.6,.59,guide.yaw,guide.aisle,'#102d35')
     else sign(lid,x,2.81,z+s*.055,3.6,.59,guide.yaw+PI,'↑    P'+(level+1)+'    /    A · B',code)
    }
    if(guide.target){
     for(const side of [-1,1])top(steel,15.4+side*1.42,3.05,s*15.42,.041,.65,.041)
     top(black,15.4,2.81,s*15.42,3.78,.66,.095)
     sign(lid,15.4,2.81,s*15.48,3.7,.58,guide.yaw+PI,'↑    '+guide.target+'     /     10 km/h','#102d35')
     sign(lid,15.4,2.81,s*15.36,3.7,.58,guide.yaw,guide.landing,code)
     // Heading into the ramp, keep right of the dashed centre line.
     for(const side of [-1,1]){
      const x=15.4+side*2.37
      const dir=side
      base(white,x,.008,s*17.4,.15,.011,1.68)
      for(const wing of chevrons(dir))base(white,x+wing.x,.013,s*17.4+wing.z,.146,.01,.87,wing.yaw)
     }
    }
   }
   for(const z of [-21,-15,-9,-3,3,9,15,21]){
    top(concrete,-6.15,3.28,z,33.1,.39,.33)
    for(const side of [-1,1]){
     top(steel,side*3.1,2.996,z,.051,.23,.093)
     top(steel,side*3.1,2.924,z,.57,.062,.1)
    }
   }
   for(const x of runs){
    for(const z of lightRows){
     top(steel,x,mounting+.097,z,2.19,.13,.282)
     top(bulb,x,mounting+.019,z,2.05,.038,.19)
     for(const side of [-1,1]){
      top(zinc,x+side*1.04,mounting+.057,z,.091,.119,.256)
      top(zinc,x,mounting+.038,z+side*.109,2.02,.049,.022)
     }
    }
   }
   for(const x of [-16.1,-3.22,-3.02,3.21,6.6]){
    top(x===-3.02?steel:red,x,3.005,0,.105,50,.105,0,PI/2,0,cyl)
    for(let z=-24;z<25;z+=3)top(steel,x,3.005,z,.13,.064,.13,0,PI/2,0,cyl)
   }
   // Steel cable ladders run parallel to the sprinklers. The lower
   // flange is above the direction boards. Keep the two end openings free.
   for(const x of [-15.29,-3.69,3.69]){
    top(steel,x,2.978,0,.39,.036,49.94)
    for(const side of [-1,1]){
     top(zinc,x+side*.196,3.016,0,.032,.108,49.94)
     top(zinc,x+side*.196,2.963,0,.052,.026,49.94)
    }
    for(let i=-8;i<=8;i++){
     const z=i*3+.68
     for(const side of [-1,1])top(steel,x+.252*side,3.101,z,.025,.423,.04)
     top(zinc,x,2.913,z,.568,.059,.071)
     top(steel,x,3.013,z+.12,.455,.14,.123)
    }
   }
   for(const x of [-16.1,-3.22,3.21,6.6])for(const z of [-19.5,-13.5,-7.5,-1.5,4.5,10.5,16.5,22.5]){
    top(steel,x,2.96,z,.091,.119,.091,0,0,0,cyl)
    top(zinc,x,2.89,z,.038,.071,.038,0,0,0,cyl)
    top(red,x,2.845,z,.106,.017,.106,0,0,0,cyl)
   }
   for(const x of [-7.62,7.62]){
    for(let n=-4;n<4;n++){
     const z=n*6+3
     top(door,x,2.915,z,.662,.295,5.973)
     top(zinc,x,2.915,z-2.95,.702,.326,.074)
     for(const side of [-1,1]){
      top(steel,x+side*.361,3.026,z-1.6,.035,.583,.037)
      top(zinc,x+side*.324,2.784,z,.052,.041,5.91)
     }
     top(zinc,x,2.727,z-1.6,.786,.038,.08)
     if(n%2===0){
      top(black,x,2.763,z+.196,.47,.018,1.14)
      for(let j=0;j<13;j++)top(zinc,x,2.742,z-.29+j*.081,.484,.033,.036,0,-.36)
     }
    }
   }
   for(const s of [-1,1]){
    // Recessed service panels on the end wall, with a metal frame,
    // a glazed extinguisher cabinet and a separate fire call point.
    for(const x of [-6.6,6.6]){
     const dz=24.955*s
     base(steel,x,1.11,dz,.659,1.18,.067)
     base(red,x,1.11,dz-s*.043,.597,1.12,.029)
     base(black,x,1.09,dz-s*.059,.376,.887,.011)
     base(red,x,1.003,dz-s*.066,.271,.632,.072,0,0,0,cyl)
     base(zinc,x,1.051,dz-s*.11,.23,.17,.011)
     base(steel,x,1.372,dz-s*.081,.058,.131,.039)
     base(red,x,1.412,dz-s*.084,.206,.037,.048)
     base(zinc,x+.259,1.103,dz-s*.081,.024,.185,.033)
     sign(shell,x,1.971,dz-s*.032,.898,.245,s===1?PI:0,'EXTINCTEUR','#ae231b')
     base(red,x-.524,1.245,dz,.208,.213,.061)
     base(white,x-.524,1.24,dz-s*.037,.137,.08,.019)
     base(steel,x-.524,2.314,dz,.036,1.94,.035)
     base(steel,x,2.44,dz,.94,.068,.168)
     base(bulb,x,2.41,dz-s*.038,.87,.024,.096)
    }
   }
   for(const x of [-13.5,0]){
    for(const z of [-18.5,-7.3,7.3,18.5]){
     const side=x===0?1:-1
     base(white,x,.008,z,.208,.011,1.68)
     for(const wing of chevrons(side))base(white,x+wing.x,.019,z+wing.z,.17,.009,.91,wing.yaw)
    }
   }
   for(const x of [10.5,20.3])for(let i=-3;i<=3;i++)base(yellow,x,.55,i*4.4,.393,.11,3.3)
   if(level===0||level===2){
    const z=level===0?-14.94:14.94
    base(concrete,15.4,1.73,z,9.62,3.46,.12)
    base(trim,15.4,1.3,z,9.62,.49,.143)
    sign(shell,15.4,1.47,z+Math.sign(z)*.089,3,.43,z<0?PI:0,'NO ENTRY','#ae271c')
   }
  }
  for(let k=0;k<2;k++){
   const {shell,runway}=groups[k]
   for(let j=0;j<60;j++){
    const a=-15+j*.5,b=a+.5,dy=rampSurface(b).y-rampSurface(a).y
    const y=(rampSurface(a).y+rampSurface(b).y)*.5
    add(runway,slab,15.4,y-.09,(a+b)*.5,9.8,.18,Math.hypot(.5,dy)+.005,0,-Math.atan2(dy,.5))
    if(j%4<=1)add(runway,yellow,15.4,y+.01,(a+b)*.5,.112,.012,.51,0,-Math.atan2(dy,.5))
    const angle=-Math.atan2(dy,.5),mid=(a+b)*.5
    for(const side of [-1,1]){
     const x=15.4+side*4.68
     add(runway,steel,x,y+.31,mid,.101,.21,Math.hypot(.5,dy)+.004,0,angle)
     if(j%6===2){
      add(runway,black,x-side*.063,y+.31,mid,.036,.16,.29,0,angle)
      add(runway,material(0xffc15a,null,.95),x-side*.086,y+.32,mid,.019,.101,.18,0,angle)
     }
     if(j%12===6){
      add(runway,black,x,y+2.35,mid,.162,.178,2.45,0,angle)
      add(runway,bulb,x-side*.086,y+2.35,mid,.031,.123,2.33,0,angle)
     }
    }
   }
  }
  for(const {root,m,g,matrices} of batches.values()){
   const inst=new T.InstancedMesh(g,m,matrices.length)
   matrices.forEach((v,i)=>inst.setMatrixAt(i,v))
   inst.castShadow=m===concrete||m===black||m===door
   inst.receiveShadow=true;root.add(inst)
  }
  return {index,groups,dispose(){
   root.traverse(o=>{if(o.isInstancedMesh)o.dispose()})
   root.clear()
   for(const m of cache.values())m.dispose()
   for(const t of textures)t.dispose()
   for(const g of disposable)g.dispose()
  }}
 }
 return {get active(){return root.visible},update(e){
  const p=e.parking
  root.visible=!!p
  if(!p){if(probe)scene.environment=A.sky;return}
  if(setup?.index!==p.index){
   scene.environment=A.sky
   probe?.dispose();probe=null
   setup?.dispose();setup=build(p.index)
  }
  for(const {shell,lid,runway} of setup.groups)shell.visible=lid.visible=runway.visible=true
  probe??=makeProbe(renderer,scene,root,tasks[p.index].level)
  scene.environment=probe.texture
 },cut(e,open){
  if(e.parking)for(const [i,{shell,lid,runway}] of setup.groups.entries()){
   const p=e.parking
   runway.visible=!open||e.x<10.5||Math.abs(e.z-Z)>15||i===Math.round((p.y-rampSurface(e.z-Z).y)/H)
   shell.visible=!open||i<e.parking.level
   lid.visible=!open
  }
 }}
}
