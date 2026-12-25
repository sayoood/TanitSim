import * as T from 'three'
import {texture,mat} from './models.js'
import {random,at,crosses} from './sim.js'
import {halfWidth} from './promenade.js'

const {PI,cos,sin,abs}=Math
// Horizontal centres, pitch, half-width, count, vertical centres, pitch,
// half-height and number of storeys above the commercial ground floor.
// Each grid is used for both the stonework and night-time illumination.
export const bayGrid=[
 [.142,.183,.041,5,.445,.209,.068,3],
 [.115,.191,.069,5,.443,.221,.079,3],
 [.14,.184,.042,5,.452,.205,.065,3],
 [.126,.151,.038,6,.45,.207,.064,3],
 [.207,.313,.051,3,.413,.232,.078,3],
 [.198,.31,.081,3,.415,.232,.075,3],
 [.192,.324,.054,3,.591,.301,.087,2],
 [.193,.309,.051,3,.585,.309,.107,2]
]
export function storefronts(A,tile){
 return bayGrid.map((g,i)=>{
  const t=i<4?tile(A.facades,i%2,i>>1,2,2):A.atelier.clone()
  if(i>=4){
   // Unequal rows. Insets prevent bleed between shops at adjacent mips.
   const top=i<6,low=top?672:1251,high=top?3:679
   t.repeat.set(619/1254,(low-high)/1254)
   t.offset.set(((i%2)*627+4)/1254,1-low/1254)
  }
  return new T.MeshStandardMaterial({map:t,emissiveMap:t,roughness:.72})
 })
}
function grille(){
 const map=texture((c,w,h)=>{
  c.strokeStyle='#2e2925';c.lineWidth=7
  c.beginPath()
  for(let i=0;i<16;i++){
   const x=(i+.5)*w/16
   c.moveTo(x,0);c.lineTo(x,h)
   if(i%2===0){c.moveTo(x+31,h*.48);c.ellipse(x+16,h*.48,15,54,0,0,2*PI)}
  }
  for(const y of [6,29,h-13,h-32]){c.moveTo(0,y);c.lineTo(w,y)}
  c.stroke()
 },512,192)
 return new T.MeshStandardMaterial({map,alphaTest:.38,side:T.DoubleSide,roughness:.52,metalness:.4})
}
export function frontage({geom,put,faces,displays,illuminance,cement,metal,pole,wall,roof,primers}){
 const r=random(59934),walls=[]
 const trim=grille()
 const sunshade=[0x752824,0x353942,0x233d30,0x323136,0x7e2736,0x0d4233,0x454954,0x285138].map(n=>mat(n))
 const red=mat(0x9f4b32),flue=mat(0x775449),green=mat(0x375020),iron=mat(0x332e2c,.52,.33)
 const cross=new T.MeshStandardMaterial({color:0x10864d,emissive:0x15ef71})
 for(const m of [...faces,trim,cross]){
  const o=new T.InstancedMesh(geom.plane,m,1)
  o.position.y=-20;o.frustumCulled=false;o.receiveShadow=true;primers.add(o)
 }
 function bay({x,z,turn,w,h,type,variant=0,corner=false}){
  walls.push({x,z,turn,w,h,type,corner})
  const co=cos(turn),si=sin(turn),awning=sunshade[type]
  const local=(m,X,Y,Z,W,H,D,shape='box',pitch=0,ry=0)=>
    put(shape,m,x+co*X+si*Z,Y+.145,z+co*Z-si*X,W,H,D,turn+ry,pitch)
  const plane=(m,X,Y,Z,W,H,ry=0)=>local(m,X,Y,Z,W,H,1,'plane',0,ry)
  const highBand=displays.bay(type,x,z,turn,w,h)
  local(faces[type],0,(highBand+h)*.5,.035,w,h-highBand,1,'upper'+type)
  const [first,step,wide,count,base,dy,high,floors]=bayGrid[type]
  for(const a of [-1,1])local(cement,a*(w*.5-.084),h*.5,.072,.135,h,.168)
  local(roof,-w*.5+.247,h*.5,.171,.053,h,.053,'cyl')
  for(let b=1.5;b<h;b+=3.14)local(iron,-w*.5+.247,b,.171,.066,.056,.066,'cyl')
  local(cement,0,h-.078,.131,w+.04,.185,.294)
  local(cement,0,h-.31,.107,w,.071,.188)
  if(type<6){
   const centre=0,width=w*.843
   if(type<4||variant%3===0){
    const extension=type<4?.87+r()*.56:.59
    const y=highBand-.013
    local(awning,centre,y,.07+.5*extension,width,.067,extension*1.042,'box',.232)
    local(awning,centre,y-.116*extension-.119,.06+extension,width,.241,.077)
    for(const a of [-1,1])local(iron,centre+a*width*.464,y-.235,.054+extension*.5,.043,.041,extension*1.062,'box',-.21)
   }
  }
  if(type===7&&!corner){
   const a=w*.349
   local(iron,a,3.98,.93,.062,.079,1.81)
   for(const k of [.9,1.43])local(iron,a,3.63,k,.031,.684,.043)
   for(const [W,H] of [[.352,1.179],[1.179,.367]]){
    local(green,a,3.228,1.192,.21,H+.12,W+.12)
    local(cross,a,3.228,1.192,.233,H,W)
   }
  }
  if(corner)return
  for(let k=0;k<floors;k++){
   const y=(base+k*dy)*h
   const bottom=y-high*h
   if(type===1||type===5){
    local(cement,0,bottom-.102,.116,w-.098,.139,.264)
    if(type===5)for(let i=0;i<count+1;i++)local(cement,(first+(i-.5)*step-.5)*w,y,.099,.272,h*dy,.166)
   }else{
    for(let i=0;i<count;i++){
     const X=(first+i*step-.5)*w
     const W=2*wide*w+.243
     local(cement,X,bottom-.076,.158,W+.21,.126,.305)
     local(cement,X,y+high*h+.104,.117,W+.157,.165,.191)
     if((type!==4&&type!==7)||k===0||i===0){
      const ext=k===0&&type%2===0?.655:.266
      local(cement,X,bottom-.061,ext*.5,W+.138,.115,ext+.04)
      plane(trim,X,bottom+.486,ext+.035,W,.978)
      local(iron,X,bottom+.961,ext+.035,W,.036,.047)
      for(const a of [-1,1]){
       local(iron,X+a*W*.49,bottom+.96,ext*.5,.042,.041,ext+.09)
       local(iron,X+a*W*.49,bottom+.482,ext,.031,.962,.056)
      }
      if(r()<.147){
       local(red,X,bottom+.623,ext+.15,.804,.17,.236)
       for(let j=0;j<3;j++)local(green,X-.253+j*.256,bottom+.754,ext+.153,.17,.123,.163,'hill')
      }
     }
    }
   }
  }
 }
 function chimney(x,z,w,h,d){
  const offset=(r()-.5)*w*.77
  put('box',flue,x+offset,h+.697,z+d*.168,1.33,1.703,.591)
  put('box',cement,x+offset,h+1.564,z+d*.168,1.545,.112,.699)
  for(let i=-1;i<=1;i++)put('cyl',red,x+offset+i*.425,h+1.869,z+d*.168,.139,.59,.139)
  if(r()<.4){
   const tx=x+offset*.74
   put('cyl',iron,tx,h+1.387,z-d*.25,.026,3.123,.026)
   put('box',metal,tx,h+2.757,z-d*.25,.037,.039,1.44)
   for(let j=-2;j<=2;j++)put('box',metal,tx,h+2.757,z-d*.25+.28*j,1.095-j*.143,.032,.029)
  }
 }
 return {bay,chimney,walls,update(day,photo=false){
  // Thin ironwork takes partial coverage in the photographic mode.
  if(trim.alphaToCoverage!==photo){trim.alphaToCoverage=photo;trim.needsUpdate=true}
  cross.emissiveIntensity=1.07+(1-day)*1.95
  displays.day.value=day
 }}
}

// Lateral shopping streets. All dimensions in metres. Only two eastern
// throats open onto the boulevard. Keep trees out of the widening apron.
export function crossBlocks({paris,crown,kit,front,geom,put,cellAt,A,paving,orchard,illuminance,cement,pole,metal,wall,roof,sunlit,beam}){
 const r=random(144029)
 const slate=mat(0x5c5550),tar=mat(0x433f37),cable=mat(0x292622),gate=mat(0x242322)
 const bx=(m,x,y,z,w,h,d)=>put('box',m,x,y,z,w,h,d)
 const post=(m,x,y,z,r,h)=>put('cyl',m,x,y,z,r,h,r)
 const prop=(key,x,y,z,a,k=1)=>{
  for(const [i,p] of A.fleet[key].entries()){
   const name=key+i
   geom[name]=p.geometry
   put(name,p.material,x,y,z,k,k,k,a)
  }
 }
 const walk=geom.promenadePavers=new T.PlaneGeometry()
 const uv=walk.attributes.uv
 for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3.54,uv.getY(i)*2.12)
 const seq=[7,0,4,3,6,2,5,1]
 for(const [j,s] of crosses.entries()){
  const z=at(s).z
  for(const dir of [-1,1]){
   const link=j!==0&&dir===1
   const end=link?138:100
   const width=x=>link?halfWidth(x):7.5
   cellAt(s)
   for(const a of [-1,1]){
    const turn=a>0?PI:0
    const base=dir>0?j:5+j
    const order=(base*3+(a>0?2:5))%8
    const streetY=x=>link&&x>=60.5?.146:.153
    const hazard=dir<0?[35,48,61,74,87]:[36.1,64.66,93.22,121.78]
    const pits=[],occupied=[]
    for(let i=0,x=31.28;x<end-.02;i++){
     const type=seq[(order+i*(j===0?3:1))%8]
     let w=type>=4?11.23+r()*2.38:14.11+r()*3.43
     if(x+w+8>end)w=end-x
     const offset=width(x+w)+(link&&x+w>119?9.24:5.362)+r()*.61
     const X=(x+.5*w)*dir,F=z+a*offset,D=15.74,h=type>=6?10.26+1.04*r():13.067+2.886*r()
     const Z=F+.5*a*D
     // The first 1.24 m of ground floor belongs to the window bays.
     // Keep the rear face closed and leave room for both side returns.
     bx(wall,X,h*.715,Z,w-.02,h*.57,D)
     bx(wall,X,h*.215,Z+a*.69,w-2.78,h*.43,D-1.38)
     kit.shadow(X,F,w*2.15,2.41,turn,.176)
     bx(cement,X,h+.063,Z,w+.15,.282,D+.24)
     bx(slate,X,h+.318,Z,w-.087,.263,D-.24)
     bx(roof,X,h+.751,Z,w-.73,.692,D-1.566)
     front.chimney(X,Z,w,h+.14,D)
     crown?.({x:X,z:Z,turn,w,d:D,y:h+.20,type,corners:x+w>=end-.03?[dir*(a>0?-1:1)]:[]})
     front.bay({x:X,z:F,turn,w:w-.02,h:h-.138,type,variant:i+j+(a>0?2:0)})
     if(i===0||link&&x>72||x+w>=end-.03){
      for(const side of [-1,1]){
       if(side===-1&&i===0){bx(wall,X-dir*(w*.5-.05),h*.215,Z+a*.69,.075,h*.43,D-1.38);continue}
       const t=side*dir
       front.bay({x:X+t*(w*.5-.007),z:Z,turn:t*PI*.5,w:D-.033,h:h-.145,type:(type+3)%6,corner:true})
      }
     }else for(const t of [-1,1])bx(wall,X+t*(w*.5-.05),h*.215,Z+a*.69,.075,h*.43,D-1.38)
     x+=w
    }
    const last=link?60.5:103
    const n=Math.ceil((last-13.8)/10.23),L=(last-13.8)/n
    for(let i=0;i<n;i++){
     const x=dir*(13.8+(i+.5)*L)
     put('promenadePavers',paving,x,.151,z+a*10.91,L+.003,6.753,1,0,-PI/2)
     bx(cement,x,.078,z+a*7.58,L+.001,.178,.192)
     for(let k=-2;k<=2;k++)bx(tar,x+k*L/5,.169,z+a*7.58,.018,.009,.181)
    }
    for(let x=22.54+(a===1?4:0);x<end-2;x+=14.65+r()*3.176){
     const Z=z+a*(width(x)+1.15),X=x*dir
     if(hazard.some(t=>abs(t-x)<1.8))continue
     pits.push(x)
     const h=7.41+r()*3.12
     kit.treePit(X,Z,streetY(x))
     orchard.plant(Math.floor(r()*3),X,streetY(x)+.008,Z,h*.655,h,r()*PI,true)
     if(r()<.64){
      const U=x-3.68
      if(hazard.some(t=>abs(t-U)<1.55))continue
      kit.bench(U*dir,streetY(U),z+a*(width(U)+1.168),turn);occupied.push(U)
     }else if(!hazard.some(t=>abs(t-x+2.61)<1.19)){
      const U=x-2.61,Z=z+a*(width(U)+.86)
      occupied.push(U)
      paris.bin(U*dir,streetY(U)-.02,Z)
      kit.shadow(U*dir,Z,.88,1.04)
     }
    }
    for(let x=18.45;x<end-1;x+=2.76){
     if(link&&x>119)break
     if(pits.some(t=>abs(t-x)<1.067)||occupied.some(t=>abs(t-x)<1.21)||hazard.some(t=>abs(t-x)<.86))continue
     const X=x*dir,Z=z+a*(width(x)+.4)
     if(x<33||x>51&&x<70){
      kit.shadow(X,Z,.61,.618)
      post(pole,X,.625,Z,.056,.932)
      post(metal,X,1.087,Z,.069,.076)
      post(metal,X,.301,Z,.089,.323)
     }
    }
    for(let x=36.1;x<end-8;x+=28.56){
     const X=x*dir,Z=z+a*(width(x)+.461)
     if(dir===1){
      kit.shadow(X,Z,1.09,1.09)
      post(pole,X,4.183,Z,.081,8.29)
      post(pole,X,1.093,Z,.137,2.116)
      beam(metal,{x:X,y:8.095,z:Z},{x:X,y:8.587,z:Z-2.09*a},.089)
      bx(pole,X,8.543,Z-2.365*a,.382,.152,1.174)
      bx(sunlit,X,8.443,Z-2.365*a,.316,.061,.975)
      illuminance.add(X,8.352,Z-2.365*a,194)
     }
     const U=x+6.32
     kit.shadow(dir*U,z+a*(width(U)+4.22),2.08,1.212)
     prop('planter',dir*U,streetY(U),z+a*(width(U)+4.22),turn,1.139)
     for(let k=-3;k<=3;k++)prop('hedge',dir*U+.184*k,.599,z+a*(width(U)+4.22),turn+k,1.57+r()*.481)
    }
    if(a===-1){
     let prev
     for(let t=0;t<=18;t++){
      const u=t/18
      const next={x:dir*(53.61+5.33*u),z:z+32*(u-.5),y:10.34-1.62*4*u*(1-u)}
      if(prev)beam(cable,prev,next,.024)
      prev=next
     }
    }
   }
   if(dir===1&&!link){
    // The eastern railway portal backs the Central turn.
    for(const a of [-1,1]){
     bx(wall,114.1,3.98,z+a*15.331,27.896,8.025,15.65)
     bx(cement,100.16,4.43,z+a*10.716,.545,8.81,6.406)
     for(let k=0;k<6;k++)bx(sunlit,102.7+k*4,5.755,z+a*4.68,1.39,.068,.328)
    }
    bx(gate,128,4,z,2,8.4,17.1)
    bx(slate,113.71,7.17,z,27.814,2.665,51.57)
    for(let k=-22;k<=22;k++)bx(pole,100.57,9.011,z+k,.096,1.224,.1)
    for(const y of [8.764,9.57])bx(metal,100.57,y,z,.082,.084,44.01)
   }
  }
 }
}

