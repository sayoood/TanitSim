// The Q4 clears the highest 151 mm junction tile. Bound each rolling tire
// up to that plane and test the whole polygon against the paving outline.
import {overlap,slices} from './contact.js'
import {cornerOutline} from './corner.js'
import {hubs} from './q4-profile.js'
import {market} from './q4-market.js'
const profile={hubs,market}
const tile=cornerOutline()
const names=['body','front left','front right','rear left','rear right']

// Return the nearby sidewalk quadrant in Promenade coordinates. Do not
// change any other road edge, median, contact with traffic or route check.
export function marketPatch(p){
 if(p.model!=='q4'||p.x<7||p.x>18.6)return null
 const z0=p.z> -47?92:-186,dz=p.z-z0
 if(Math.abs(dz)<4.8||Math.abs(dz)>14.4)return null
 return {z0,sign:dz<0?-1:1}
}
export function tireAtCorner(p,steer,patch=marketPatch(p)){
 if(!patch)return null
 const {z0,sign,side=1}=patch
 for(const [i,poly] of slices(p,steer,'market',profile).entries()){
  if(!poly.length)continue
  const local=poly.map(([x,z])=>[side*x,sign*(z-z0)])
  if(sign!==side)local.reverse()
  if(overlap(local,tile))return names[i]
 }
 return null
}
// A vehicle corner on this patch is covered by tireAtCorner above. Continue
// to enforce the existing rectangular boundary beyond the mesh ends.
export function onCornerTile(x,z,patch){
 if(!patch||x<9.71||x>15.8)return false
 const d=(z-patch.z0)*patch.sign
 return d>=7.5&&d<=11.65
}
