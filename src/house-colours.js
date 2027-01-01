// Colours of the houses of the large map. Apart from houses.js, which needs a
// browser, so that the light of the street (street-light.js) can use them in tests.
export const WALL={brick:0,darkBrick:1,tanBrick:2,plaster:3,sandstone:4,concrete:5,clay:6,slate:7,wood:8,tile:9,plasterA:10,plasterB:11,block:12,tileCn:13,panelCn:14,concreteA:15,stain:20}
export const rng=a=>{a|=0;return ()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return ((t^t>>>14)>>>0)/4294967296}}
export const pick=(r,a)=>a[Math.floor(r()*a.length)]
export const PLASTERS=[[.52,.49,.43],[.55,.47,.33],[.47,.38,.30],[.45,.48,.44],[.56,.55,.51],[.42,.46,.50],[.54,.51,.38],[.50,.46,.45],[.46,.49,.47],[.38,.40,.41],[.60,.57,.48]]
export const BRICKS=[[.175,.16,.155,WALL.brick],[.145,.135,.13,WALL.darkBrick],[.30,.285,.265,WALL.tanBrick],[.40,.41,.41,WALL.tanBrick],[.11,.105,.10,WALL.darkBrick],[.36,.33,.28,WALL.block],[.44,.42,.38,WALL.block]]
export const SKINS=[[.82,.72,.60,WALL.panelCn],[.78,.68,.62,WALL.panelCn],[.60,.62,.66,WALL.panelCn],[.84,.82,.76,WALL.panelCn],[.62,.60,.58,WALL.concreteA],[.80,.76,.62,WALL.tileCn],[.74,.72,.68,WALL.tileCn],[.82,.70,.56,WALL.plasterB]]
/** Mean colour of the walls of a house: the same first draws as in the functions that build it. */
export function toneOf(b){
 const r=rng(b.seed+7)
 if(b.style==='de'){const timbered=r()<.42,p=pick(r,PLASTERS);return timbered?[.50,.47,.42]:p.map(v=>v*.92)}
 if(b.style==='us'){const vary=.85+.3*rng(b.seed+3)();return pick(r,BRICKS).slice(0,3).map(v=>v*vary)}
 if(b.style==='cn')return pick(r,SKINS).slice(0,3)
 return [.50,.51,.51]
}
