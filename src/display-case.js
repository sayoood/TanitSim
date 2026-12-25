// Local +Z points toward the sidewalk. Walls, furniture, stock and
// mouldings have separate surfaces. The atlas supplies ink and grain.
import * as T from 'three'
import {random} from './sim.js'

export function detailBand(distanceSquared){
 return distanceSquared<42**2?0:distanceSquared<88**2?1:2
}

export const cut=[.331,.332,.345,.344,.316,.311,.394,.407]
export const depth=1.24,span=15,height=4
export const trades=[
 ['MAISON LEROUX','AUX DEUX LIONS','CHOCOLAT D’OR'],
 ['MAISON DU TISSU','LA MERCERIE','LIN ET SOIE'],
 ['CAFÉ DES ARTS','CAFÉ DES HALLES','LE PETIT ZINC'],
 ['LIBRAIRIE DU PASSAGE','LE LIVRE OUVERT','LES BELLES LETTRES'],
 ['TRAITEUR AUGUSTE','LA MAISON FINE','ÉPICERIE DU MARCHÉ'],
 ['GALERIE VERDE','ATELIER DU CADRE','LES ESTAMPES'],
 ['SNACK DU MIDI','CHEZ LÉON','LE COMPTOIR'],
 ['PHARMACIE','PHARMACIE','PHARMACIE']
]
export const palette=[0x782633,0x353d49,0x21463f,0x283139,0x793140,0x135340,0x244e72,0xe7e6db]
const box=new T.BoxGeometry(),plane=new T.PlaneGeometry()
const cyl=new T.CylinderGeometry(.5,.5,1,10),globe=new T.SphereGeometry(.5,12,8)
const white=0xffffff,black=0x20201f,bronze=0xddae63
// The finish attribute encodes the printed tile, roughness, metallic
// fraction and linear lamp output. Room bounce is baked per face.
function batch(lod=0){
 const p=[],n=[],uv=[],color=[],finish=[],index=[]
 const v=new T.Vector3(),rot=new T.Euler(),tint=new T.Color()
 function add(x,y,z,w,h,d,c,tex=-1,emit=0,rough=.64,metal=0,g=box,ry=0,rx=0,rz=0){
  if(lod){
   // Below a pixel at typical sensor resolution. Preserve the outline,
   // frames, glazing and depth of every window in all distance bands.
   if(lod===2&&Math.max(w,h)<.232&&emit<1)return
   if(lod===2&&Math.min(w,h)<.058&&emit<1)return
   if(lod===1&&Math.max(w,h)<.065)return
   if(g===cyl||g===globe)g=box
  }
  const at=p.length/3,att=g.attributes
  rot.set(rx,ry,rz,'YXZ')
  tint.set(c)
  for(let i=0;i<att.position.count;i++){
   v.fromBufferAttribute(att.position,i)
   v.set(v.x*w,v.y*h,v.z*d).applyEuler(rot)
   p.push(v.x+x,v.y+y,v.z+z)
   v.fromBufferAttribute(att.normal,i)
   const main=v.z>.99
   v.set(v.x/w,v.y/h,v.z/d).normalize().applyEuler(rot)
   n.push(v.x,v.y,v.z)
   const printed=tex>=0&&tex<12||tex>=16
   const tile=printed&&!main?-1:tex
   let u=att.uv.getX(i),b=att.uv.getY(i)
   if(tile>=0&&tile<16){
    const a=tile>=12?.082:.022
    u=(tile%4+a+u*(1-2*a))*.25
    b=(3-(tile>>2)+a+b*(1-2*a))*.25
   }
   uv.push(u,b)
   // Shelf occlusion and light falloff from the row of downlights.
   const sx=Math.abs(x)
   const spot=Math.min(Math.abs(sx-1.73),Math.abs(sx-3.54),Math.abs(sx-4.91))
   const shade=emit>1||z>-.12?1:Math.max(.47,.98-.29*spot+.088*(y-2))
   const mult=shade*(printed&&!main?.48:1)*(emit>1?1:v.y<-.6?.53:Math.abs(v.x)>.6?.82:1)
   color.push(mult*tint.r,mult*tint.g,mult*tint.b)
   finish.push(tile,rough,metal,emit)
  }
  for(const k of g.index.array)index.push(at+k)
 }
 function build(name){
  const g=new T.BufferGeometry()
  g.name=name
  // Preserve the actual geometry and calibrated depths at float32. Only
  // compress shading inputs. Half floats represent all tile indices exactly.
  const unorm=a=>a.map(v=>Math.round(Math.min(1,Math.max(0,v))*65535))
  g.setAttribute('position',new T.Float32BufferAttribute(p,3))
  g.setAttribute('normal',new T.Int16BufferAttribute(n.map(v=>Math.round(v*32767)),3,true))
  g.setAttribute('uv',new T.Uint16BufferAttribute(unorm(uv),2,true))
  g.setAttribute('color',new T.Uint16BufferAttribute(unorm(color),3,true))
  g.setAttribute('finish',new T.Float16BufferAttribute(finish.map(v=>T.DataUtils.toHalfFloat(v)),4))
  g.setIndex(index);g.computeBoundingBox();g.computeBoundingSphere()
  return g
 }
 return {add,build}
}

export function upperPlane(type){
 const g=new T.PlaneGeometry()
 const uv=g.attributes.uv
 for(let i=0;i<4;i++)uv.setY(i,cut[type]+uv.getY(i)*(1-cut[type]))
 return g
}
export const hasPendants=i=>[0,2,3,4].includes(i)
export const globeY=2.354
export function panes(lamps=false){
 const set=batch()
 const pane=(x,y,z,w,h)=>set.add(x,y,z,w,h,1,white,lamps?1:-1,0,.14,.08,plane)
 for(const dir of [-1,1]){
  pane(dir*3.227,1.899,.044,4.62,2.50)
  pane(dir*.384,1.57,-.241,.694,2.065)
 }
 pane(0,2.912,-.241,1.51,.462)
 return set.build('Shop • window glass')
}
export function storefront(type,lod=0){
 const {add:b,build}=batch(lod),paint=palette[type],pale=type===7
 const r=random(971*type+4186)
 const gold=(x,y,z,w,h,d)=>b(x,y,z,w,h,d,white,14,.034,.32,.72)
 const timber=(x,y,z,w,h,d)=>b(x,y,z,w,h,d,white,12,.052,.56)
 const post=(x,y,z,w,h,d)=>b(x,y,z,w,h,d,paint,-1,.008,.38,.07)
 const limestone=(x,y,z,w,h,d)=>b(x,y,z,w,h,d,white,15,.01,.79)
 b(0,1.98,-1.207,11.44,3.98,.066,pale?0xe5ddd3:0x8c653e,15,.05)
 b(0,.054,-.52,11.45,.09,1.45,0xcac0b4,15,.015)
 b(0,3.173,-.49,11.55,.09,1.45,0xcfc3ab,15,.057)
 b(0,.16,-1.135,11.38,.118,.098,black)
 for(const side of [-1,1]){
  const X=x=>side*x
  // Solid corner piers keep recesses on adjoining façades separate.
  limestone(X(6.592),2,-.478,1.816,4,1.08)
  limestone(X(6.592),.219,.099,1.816,.438,.109)
  for(let n=1;n<9;n++)b(X(6.593),.447+n*.401,.068,1.81,.012,.021,0x897a68)
  post(X(5.888),1.96,.144,.737,3.885,.262)
  post(X(5.691),1.963,.269,.211,3.905,.066)
  post(X(6.174),1.955,.268,.097,3.883,.058)
  gold(X(5.985),1.936,.281,.015,2.611,.009)
  post(X(.84),1.664,.096,.173,3.161,.284)
  post(X(.84),1.635,.262,.248,3.137,.063)
  post(X(.839),1.66,-.16,.121,3.12,.42)
  post(X(3.229),.364,.086,4.643,.589,.272)
  post(X(3.229),.644,.198,4.727,.084,.201)
  post(X(3.229),.124,.186,4.725,.152,.184)
  for(let j=0;j<3;j++){
   const x=X(1.7+j*1.53)
   b(x,.38,.231,1.451,.338,.039,pale?0xc7c8bb:0x161713)
   post(x,.38,.258,1.409,.304,.03)
  }
  for(const x of [1.01,3.23,5.48]){
   post(X(x),1.92,.09,.071,2.52,.118)
   gold(X(x)+.012,1.91,.158,.014,2.5,.015)
  }
  post(X(3.24),2.77,.087,4.62,.075,.117)
  // Recessed door leaves with pull bars, mounting plates and brass kick rails.
  post(X(.391),.31,-.246,.785,.461,.095)
  for(const x of [.041,.74])post(X(x),1.37,-.216,.061,2.54,.085)
  gold(X(.398),.229,-.193,.677,.158,.016)
  gold(X(.115),1.253,-.096,.036,.65,.039)
  for(const y of [.976,1.539])gold(X(.115),y,-.163,.057,.046,.138)
  gold(X(.851),2.104,.309,.137,.215,.033)
  for(let k=0;k<4;k++)b(X(.85),2.046+.036*k,.328,.085,.011,.01,black)
 }
 post(0,2.63,-.212,1.61,.111,.144)
 post(0,3.522,.107,12.41,.701,.318)
 post(0,3.22,.19,12.59,.094,.341)
 post(0,3.847,.19,12.67,.092,.35)
 limestone(0,3.945,.099,15,.13,.348)
 gold(0,3.285,.275,12.223,.022,.028)
 gold(0,3.806,.275,12.223,.022,.028)
 b(0,3.556,.292,6.09,.516,.027,white,16+type,.175,.44)

 const bookColors=[0xf3dfac,0x732f1e,0x3b584a,0x76504d,0xbd6e29,0x212433,0xded1b5,0xa7976d]
 const variation=random(1193*type+789),counter=random(3793*type+51)
 const pick=()=>bookColors[Math.floor(r()*bookColors.length)]
 function picture(x,y,z,w,h,id){
  timber(x,y,z,w,h,.076)
  gold(x,y,z+.04,w-.052,h-.052,.019)
  b(x,y,z+.053,w-.112,h-.112,.016,0xeeddb9,-1,.21)
  b(x,y,z+.071,w-.206,h-.206,.031,white,id,.3)
 }
 // A wall cabinet beyond the doors with brass rails.
 picture(0,1.9,-1.15,.82,1.23,type%4)
 timber(0,.499,-.995,1.65,.814,.347)
 for(const x of [-.54,0,.54]){
  post(x,.473,-.795,.49,.655,.063)
  gold(x,.711,-.744,.142,.023,.046)
 }
 for(const s of [-1,1]){
  const X=x=>s*x
  // Wall washers and pendants, each on a physical fitting.
  for(const x of [1.73,3.54,4.91]){
   b(X(x),3.084,-.56,.21,.091,.21,black,-1,0,.38,.54,cyl)
   b(X(x),3.032,-.56,.149,.019,.149,0xffdca2,-1,4,.28,.05,cyl)
  }
  if(hasPendants(type)){
   for(const x of [1.82,4.37]){
    const z=-.354,y=globeY+.163
    gold(X(x),(y+3.15)/2,z,.019,3.15-y,.019)
    b(X(x),y,z,.097,.129,.097,bronze,-1,.024,.33,.72,cyl)
    b(X(x),y-.163,z,.271,.269,.271,0xffcd86,-1,2.38,.29,0,globe)
   }
  }
  if(type===5){
   // Gilded deep frames at the back and easels in the foreground.
   for(let j=0;j<3;j++){
    const x=X(1.69+j*1.48)
    picture(x,1.968,-1.152,1.218,1.69,(j+(s<0?2:0))%4)
    if(j===1&&s>0)continue
    for(const dir of [-1,1])timber(x+dir*.258,.797,-.432,.054,1.45,.063)
    timber(x,.752,-.338,.897,.062,.214)
    picture(x,1.221,-.333,.736,.875,(j+(s<0?1:3))%4)
   }
   continue
  }
  const cabinet=pale?0xe1e6e1:0x6a4830
  b(X(3.21),1.527,-1.122,4.64,2.72,.091,cabinet,-1,.154)
  for(const x of [.972,2.46,3.956,5.451])b(X(x),1.596,-.933,.052,2.577,.341,pale?white:0x83533a,-1,.065)
  for(let k=0;k<5;k++){
   const h=.823+.405*k
   b(X(3.207),h,-.914,4.562,lod===2?.058:.044,.33,pale?white:0x76402a,-1,.104)
   gold(X(3.207),h-.004,-.743,4.56,.015,.017)
   for(let j=0;j<3;j++){
    const base=1.054+j*1.499
    // At range, consolidate a compartment into one solid behind the glass.
    // Keep the content RNG aligned with both nearer representations.
    if(lod===2){
     const n=type===1?5:type===3?20:[2,4,6].includes(type)?10:6
     for(let q=0;q<n;q++)r()
     const c=bookColors[(j*19+5*k)%8]
     b(X(base+.676),h+.153,-.937,1.321,.247,.257,
      pale?0xe1dcc8:type===0?0xc2a779:c,-1,.222)
     continue
    }
    if(type===1){
     for(let q=0;q<5;q++){
      const c=pick()
      b(X(base+.13+q*.272),h+.145,-.928,.242,.337,.246,c,-1,.32,.88,0,cyl,0,Math.PI/2)
      b(X(base+.13+q*.272),h+.145,-.757,.071,.016,.071,0x46342a,-1,.076,.79,0,cyl,0,Math.PI/2)
     }
    }else if(type===3){
     for(let q=0;q<10;q++){
      const ht=.183+r()*.178
      const c=pick()
      const inset=variation()*.071
      if(variation()>.072)b(X(base+.042+q*.135),h+.021+ht*.5,-.915-inset,.128,ht,.246,c,-2,.24)
     }
    }else if(type===2||type===6||type===4){
     for(let q=0;q<5;q++){
      const ht=.139+r()*.097,x=X(base+.123+q*.268)
      const c=pick()
      if(variation()<.105)continue
      b(x,h+.022+ht*.5,-.914,.143,ht,.148,c,-1,.196,.24,.1,cyl)
      b(x,h+.055+ht,-.914,.06,.076,.06,0x645129,-1,.049,.37,.31,cyl)
      b(x,h+.136,-.837,.112,.08,.019,0xeeddb9,-1,.213)
     }
    }else{
     for(let q=0;q<6;q++){
      const size=.194+r()*.138
      const inset=variation()*.074
      if(variation()>.077)b(X(base+.103+q*.224),h+.021+size*.5,-.908-inset,.203,size,.217,white,(pale?8:4)+(q+j*2+k)%4,.328,.6,0,box,(variation()-.5)*.084)
     }
    }
   }
  }
  const timberTone=type===7?0xf9f8ee:0x69402a
  if(type===2){
   // Wood stools and marble café counters.
   for(const x of [1.464,2.614,3.825,4.975]){
    const z=-.334
    b(X(x),.581,z,.082,.97,.082,black,-1,.021,.41,.42,cyl)
    b(X(x),1.066,z,.577,.051,.572,white,15,.15,.4,0,cyl)
    b(X(x),1.151,z,.091,.121,.091,white,-1,.28,.33,0,cyl)
    b(X(x),1.222,z,.103,.015,.103,0x2d1915,-1,.05,.33,0,cyl)
    gold(X(x+.351),.44,z,.036,.69,.038)
    b(X(x+.351),.78,z,.266,.065,.266,0xb85f3e,-1,.18,.39,0,cyl)
   }
   continue
  }
  b(X(3.23),.51,-.387,4.56,.849,.542,timberTone,-1,.109)
  b(X(3.23),.925,-.38,4.575,.076,.596,white,15,.148)
  for(let j=0;j<2;j++){
   const y=.957+j*.357,z=-.242-j*.284
   if(j===1)b(X(3.239),y-.172,z,4.562,.34,.241,timberTone,-1,.151)
   const number=type===1?9:type===3?14:17
   if(lod===2){
    for(let i=0;i<3;i++){
     const x=X(1.746+1.482*i)
     b(x,y+.119,z,1.443,.238,.174,pale?0xe1dcc8:type===1||type===3?bookColors[(i+j*3)%8]:0xc2a779,-1,.29)
    }
    const draws=(number-(s<0?1:0)-(type===7?1:0))*(type===1?4:2)
    for(let i=0;i<draws;i++)r()
    continue
   }
   for(let i=0;i<number;i++){
    if(i===4&&s<0||i===6&&type===7)continue
    const width=4.49/number, x=X(1.001+width*(i+.5)),ht=width*(.63+r()*.41)
    const label=(type===3?0:pale?8:4)+Math.floor(counter()*4)
    if(type===1){
     for(let f=0;f<3;f++)b(x,y+.046+f*.092,z,width*.952,.091,.235,pick(),-1,.159,.84)
    }else{
     const yaw=(r()-.5)*.24
     const style=counter()
     if(type===3){
      // Mix displayed editions, horizontal piles and spine-out hardbacks.
      // Keep rear tier covers above the foreground stacks.
      if(style<(j?.19:.36)){
       const count=2+Math.floor(counter()*4)
       for(let layer=0;layer<count;layer++){
        const c=bookColors[Math.floor(counter()*8)]
        b(x,y+.019+layer*.038,z,.257,.038,.196,c,-2,.292,.58,0,box,(counter()-.5)*.19)
       }
      }else if(style<.55){
       for(let l=0;l<4;l++){
        const size=.203+counter()*.084
        b(x+(l-1.5)*.059,y+size*.5,z,.055,size,.154,bookColors[Math.floor(counter()*8)],-2,.35)
       }
      }else{
       const size=.268+counter()*.065
       b(x,y+size*.5,z,.211,size,.057,white,label,.29,.51,0,box,yaw)
       timber(x,y+.09,z-.052,.061,.18,.043)
      }
     }else if(style<.16){
      const size=.121+counter()*.082
      const c=pale?0xd4e7e8:0x83512c
      b(x,y+size*.5,z,.142,size,.141,c,-1,.295,.33,.13,cyl)
      b(x,y+size+.016,z,.147,.032,.148,pale?white:bronze,-1,.12,.43,.33,cyl)
      b(x,y+size*.47,z+.071,.091,size*.58,.011,white,label,.292)
     }else if(style>.207){
      b(x,y+.5*ht,z,width*(.58+counter()*.29),ht,.155,white,label,.265,.524,0,box,yaw)
     }
    }
   }
  }
  for(const x of [1.43,3.386,5.111]){
   gold(X(x),1.011,-.095,.012,.1,.014)
   b(X(x),1.073,-.095,.13,.063,.01,0xf1dfbb,-1,.247)
  }
 }
 return build('Shop • '+trades[type][0])
}
