// Asset, rest bounds in metres and the two normalized shoe frames (see footfall).
export const wardrobe=[
 ["man-in-shorts",0.6698,1.81,0.3589,[[0,0,0.03696,0.14348,0.30916],[0,0,0.03726,-0.14336,0.30911]]],
 ["indian-businessman-in-suit",0.4976,1.79,0.3681,[[0,0,0.05066,0.16026,0.29098],[0,0.00023,0.05033,-0.16047,0.29145]]],
 ["chinese-man-in-casual-clothes",0.6191,1.74,0.3497,[[0,0.00009,0.03708,0.14197,0.30276],[0,0,0.03743,-0.14294,0.30299]]],
 ["female-office-worker",0.5625,1.68,0.3149,[[0,0.00027,0.02741,0.0871,0.21749],[0,0,0.02806,-0.0761,0.21888]]],
 ["man-in-jeans",0.5851,1.86,0.3671,[[0,0,0.0408,0.13635,0.3205],[0,0.00006,0.04018,-0.13907,0.31727]]]
]
export const outfit=new Map(wardrobe.map(row=>[row[0],row]))
// Rotate the cast without touching the random sequence for motion and placement.
export function wardrobeFor(id,cfg){
 if(cfg.wardrobe===2)return {}
 const count=cfg.wardrobe===1?wardrobe.length:wardrobe.length+2
 const pick=((id*3+(cfg.seed|0))%count+count)%count
 return pick>=wardrobe.length?{}:{appearance:wardrobe[pick][0]}
}
