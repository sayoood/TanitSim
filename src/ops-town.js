// Places of the service area with ways and times between them. The table is measured on the real roads and pavements of TaniWorld
// (tools/ops-town-table.mjs), so that studies and agents drive the same trips without building the world.
import table from './ops-town-table.js'
export const taniTown=()=>table
export const kindTown=(town,kind)=>kind==='taxi'?town.taxi:town.foot
export const geo=(x,z)=>[50+(-z)/111320,10+x/71556]
