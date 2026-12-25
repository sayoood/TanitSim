import {zones,length,at,random} from './sim.js'
import {farmsteads} from './parcels.js'

export const first=zones[5].s-73,last=length-321
const styles=['old-farmhouse','red-brick-cottage','european-house','italian-stone-farmhouse']
// Consume the existing 713 stream in exactly the original order, including
// the construction site that uses the rest of this random sequence.
export function planVillage(){
 const rng=random(713),choose=()=>styles[Math.floor(rng()*styles.length)]
 const houses=[],farms=[]
 for(const side of [-1,1]){
  for(let s=first+11+side*4;s<length-342;s+=19.3+rng()*11){
   const variant=choose(),d=side*(12.42+rng()*3.04),scale=.878+rng()*.213,angle=side*Math.PI/2+(rng()-.5)*.24
   const hedges=[]
   for(let j=-5;j<6;j+=1.17)hedges.push([s+j,side*(5.93+rng()*.33),-.1,4.4+rng()*4,rng()*4])
   const treeH=rng()<.41?6+rng()*5:0
   houses.push({s,side,variant,d,angle,scale,hedges,treeH})
  }
  for(const s of farmsteads[side]){
   const off=23+rng()*12,variant=choose(),trees=[]
   for(let j=-17;j<=17;j+=4)trees.push([s+j,side*(off+11+rng()*4),10+rng()*6,-.05])
   farms.push({s,side,off,variant,trees})
  }
 }
 return {houses,farms,rng}
}

const powerStart=zones[4].s-90
const distance=(s,pitch)=>Math.abs(s-pitch*Math.round(s/pitch))
const poles=(s,side)=>side<0?distance(s-powerStart,37):Infinity
export function entrances(houses){
 const gates=[],left=houses.filter(h=>h.side<0).length
 for(const [i,h] of houses.entries()){
  const {s,side}=h,dir=i%2?1:-1
  // The drive is off-axis to leave room for the front garden and
  // avoid running into the house. Leave the existing marker posts in place.
  const moves=[5.7,-5.7,6.6,-6.6,4.8,-4.8,7.4,-7.4,3.8,-3.8,2.4,-2.4,0,8.5,-8.5]
  for(const move of moves){
   const t=s+move*dir
   if(t<first+5||t>last-6||distance(t,22)<3.54||poles(t,side)<4.35)continue
   if(gates.some(g=>g.side===side&&Math.abs(t-g.s)<12))continue
   const point=at(t,side*6.02)
   gates.push({s:t,side,house:s,style:(i*7+Math.floor(i/4))%3,point,number:side<0?1+i*2:2+2*(i-left)})
   break
  }
 }
 return gates
}
export function driveway(gates,s,side,margin=0){
 if(s<first||s>last)return false
 return gates.some(g=>g.side===side&&Math.abs(s-g.s)<3.18+margin)
}
// Wall vertices follow the road. End panels turn into recessed gateposts.
// Keep the coping clear of the utility line along the left shoulder.
export const setback=side=>side<0?4.65:5.09
export function runs(gates,side){
 const parts=[],d=setback(side)
 let start={s:first,d}
 for(const g of gates.filter(x=>x.side===side).sort((a,b)=>a.s-b.s).concat(null)){
  const end={s:g?g.s-3.68:last,d}
  const n=Math.ceil((end.s-start.s)/1.31)
  const points=Array.from({length:n+1},(_,i)=>({s:start.s+(end.s-start.s)*i/n,d}))
  if(parts.length)points.unshift({s:start.s-1.74,d:6.02})
  if(g)points.push({s:g.s-1.94,d:6.02})
  parts.push(points)
  if(g)start={s:g.s+3.68,d}
 }
 return parts
}
