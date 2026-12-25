import {batch,tile} from './court-mesh.js'
import {random,at} from './sim.js'
const {cos,sin,PI}=Math
const paint=[[.91,.956,.984],[.96,1.08,1.27],[.819,.941,1.01],[.862,.844,.808]]
const stone=[1.08,1.16,1.17],iron=[.073,.099,.125],sash=[.75,.814,.87]
const shutters=[[.55,.724,.792],[.335,.435,.666],[1.38,.609,.366],[.719,1.216,.826]]
const roofs=[[.656,.611,.58],[.796,.789,.928],[.41,.4,.42],[.811,.711,.77]]
const shadow=[.551,.551,.917,.917]
export function housePose(h){
 const style=['red-brick-cottage','old-farmhouse','european-house','italian-stone-farmhouse'].indexOf(h.variant)
 const d=h.side*Math.max(13.45,Math.abs(h.d))
 const p=at(h.s,d)
 return {p,style,turn:-p.h-h.side*PI/2+(h.angle-h.side*PI/2)*.47}
}

// Local axes per elevation, outward is +Z. Walls are separated at every
// opening, down to the inside face of the stone reveal. No window decals.
export function homeDimensions(style){
 const across=[3,4,3,4][style],W=[8.19,11.3,9.52,12.41][style],D=[6.23,7.53,7.24,7.84][style]
 return {across,W,D,doorX:((style===3?2:1)+.5-across/2)*W/across}
}
export function house(style){
 const {quad,end}=batch(),rand=random(89+style)
 const {across,W,D}=homeDimensions(style)
 const H=[3.56,6.17,6.72,6.39][style],wall=style===1?2:0
 const rise=[2.84,2.38,3.54,2.68][style]
 const roof=roofs[style],tone=paint[style],trim=shutters[style]
 let co=1,si=0,Z=D/2,paneId=0
 const pt=(x,y,z)=>[x*co+z*si,y,-x*si+z*co]
 function surface(x1,y1,x2,y2,z,kind,col,ao){
  if(x2<=x1||y2<=y1)return
  const w=Math.min(.99,(x2-x1)/3.2),h=Math.min(.99,(y2-y1)/2.82)
  const layer=kind<0?-(++paneId+.25):0
  const uv=kind<0?[layer,0,layer-.4,0,layer-.4,1,layer,1]:tile(kind,(1-w)*rand(),(1-h)*rand(),w,h)
  quad(pt(x1,y1,z),pt(x2,y1,z),pt(x2,y2,z),pt(x1,y2,z),uv,col,ao)
 }
 // Shallow mouldings have four returns and a front. Their backs are flush.
 function strip(x,y,z,w,h,d,id,col,ao){
  const l=x-w/2,r=x+w/2,b=y-h/2,t=y+h/2,f=z+d
  surface(l,b,r,t,f,id,col,ao)
  const uv=tile(id,.12,.19,.53,.2),s=[.45,.89,1,.6]
  quad(pt(l,b,z),pt(l,b,f),pt(l,t,f),pt(l,t,z),uv,col,s)
  quad(pt(r,b,f),pt(r,b,z),pt(r,t,z),pt(r,t,f),uv,col,[.87,.49,.59,1])
  quad(pt(l,t,f),pt(r,t,f),pt(r,t,z),pt(l,t,z),uv,col)
  quad(pt(l,b,z),pt(r,b,z),pt(r,b,f),pt(l,b,f),uv,col,s)
 }
 function opening(x,b,h,door,shut){
  const l=x-.576,r=x+.576,t=b+h,z=Z-.196,id=door?3:-1
  const col=door?trim:[.109,.158,.203]
  const frame=door?iron:sash
  surface(l,b,r,t,z,id,col,shadow)
  for(const s of [-1,1]){
   strip(x+s*.612,b+h/2,z,.135,h+.09,.267,0,stone)
   strip(x+s*.507,b+h/2,z,.063,h,.041,0,frame)
   if(!door&&shut){
    // Hinges, two recessed panels, straps, rim and holdback.
    const u=x+s*.979
    strip(u,b+h*.5,Z,.51,h,.104,3,trim,shadow)
    for(const dy of [.135,h-.135,h*.49])strip(u,b+dy,Z+.104,.51,.069,.032,3,trim)
    for(const f of [-1,1])strip(u+f*.23,b+h*.5,Z+.104,.048,h,.03,3,trim)
    for(const f of [.18,.83])strip(x+s*.753,b+h*f,Z+.136,.166,.039,.037,0,iron)
   }
  }
  strip(x,t+.096,z,1.466,.205,.28,0,stone)
  strip(x,b-.042,z,1.483,.123,.383,0,stone)
  if(door){
   for(const f of [.22,.77])strip(x,b+h*f,z+.008,.814,.757,.043,3,trim)
   strip(x+.353,b+.947,z+.063,.174,.064,.061,0,[.711,.408,.131])
   strip(x,.076,Z,1.72,.164,.544,2,stone)
  }else{
   strip(x,b+h/2,z,.046,h,.067,0,sash)
   for(const f of [.324,.66])strip(x,b+h*f,z,1.07,.043,.059,0,sash)
  }
 }
 for(const facing of [0,1,2,-1]){
  co=cos(facing*PI/2);si=sin(facing*PI/2)
  const gable=Math.abs(facing)===1,front=facing===0
  const span=gable?D:W,n=gable?2:across,pitch=span/n
  Z=(gable?W:D)/2
  const levels=style===0?1:2
  for(let level=0;level<levels;level++){
   const lo=level?H/2:-.123,hi=level||levels===1?H:H/2
   for(let j=0;j<n;j++){
    const a=-span/2+pitch*j,b=a+pitch,x=(a+b)/2
    const door=front&&level===0&&j===(style===3?2:1)
    const y=door?.18:level?lo+.724:.76,h=door?2.287:1.591
    const blank=(gable&&((level+j+style)%3===1))||(!front&&!gable&&j%2===0)
    if(blank)surface(a,lo,b,hi,Z,wall,tone,shadow)
    else{
     surface(a,lo,b,y,Z,wall,tone,shadow)
     surface(a,y,x-.56,y+h,Z,wall,tone)
     surface(x+.56,y,b,y+h,Z,wall,tone)
     surface(a,y+h,b,hi,Z,wall,tone,[.74,.74,.591,.591])
     opening(x,y,h,door,front||j!==0&&style>0)
    }
    if(!door)strip(x,.136,Z,pitch,.453,.061,2,[.57,.601,.619],shadow)
   }
  }
  if(gable){
   const half=span/2
   const uv=tile(wall)
   quad(pt(-half,H,Z),pt(half,H,Z),pt(.026,H+rise,Z),pt(-.026,H+rise,Z),uv,tone,[.686,.686,.41,.41])
   strip(0,H+.98,Z,.38,.56,.09,3,iron)
   for(let j=-2;j<3;j++)strip(0,H+.98+.084*j,Z+.09,.37,.036,.029,3,trim)
  }
  for(const s of [-1,1]){
   const x=s*(span*.5-.114)
   for(let j=0;j<Math.ceil(H/.483);j++){
    const h=H/Math.ceil(H/.483)
    strip(x,(j+.5)*h,Z,j%2?.274:.381,h-.013,.054,0,stone)
   }
   if(!gable){
    strip(s*(span/2-.353),H/2,Z+.033,.088,H,.107,0,[.205,.228,.201])
    for(const y of [.46,2.88,H-.32])strip(s*(span/2-.353),y,Z+.128,.138,.059,.028,0,iron)
   }
  }

  if(!gable){
   strip(0,H-.118,Z,W+.22,.15,.13,0,stone)
   strip(0,H-.029,Z,W+.43,.124,.236,0,iron)
   const tiles=Math.ceil(W/3.5),w=W+.46
   for(let j=0;j<tiles;j++){
    const a=-w*.5+j*w/tiles,b=a+w/tiles
    for(let i=0;i<2;i++){
     const v=t=>pt(t,H-.052+i*(rise+.086)/2,(Z+.267)*(1-i/2))
     const u=t=>pt(t,H-.052+(i+1)*(rise+.086)/2,(Z+.267)*(1-(i+1)/2))
     quad(v(a),v(b),u(b),u(a),tile(1),roof)
    }
   }
   for(const s of [-1,1]){
    const x=s*w/2
    const a=pt(x,H-.052,Z+.267),b=pt(x,H+rise+.034,0),c=pt(x,H+rise-.073,0),d=pt(x,H-.155,Z+.267)
    if(s>0)quad(a,d,c,b,tile(1),roof)
    else quad(a,b,c,d,tile(1),roof)
   }
  }
 }
 co=1;si=0
 const ridge=H+rise
 // Chimney stack including the returns and flue caps.
 const offset=W*(style%2?.313:-.298)
 for(const i of [0,1,2,-1]){
  co=cos(i*PI/2);si=sin(i*PI/2)
  const x=co*offset,z=si*offset+.306
  surface(x-.306,ridge-.461,x+.306,ridge+.907,z,2,[.827,.816,.705])
  strip(x,ridge+.814,z,.663,.162,.055,0,stone)
  for(const s of [-1,1])strip(x+s*.147,ridge+.993,z-.413,.192,.204,.186,1,roof)
 }
 co=1;si=0
 strip(0,ridge+.032,-.112,W+.477,.113,.224,1,roof)
 return end()
}
