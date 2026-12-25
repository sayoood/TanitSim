// The camera model bundled with the local C1 configuration. Dataset
// intrinsics are rescaled from 1920 × 1080 into the actual 960 × 512 raster.
// Pose values are the original quaternions expressed in simulator axes.
export const calibratedProfile='c1-caltech'
export const Kc1=()=>[[772.5,0,480],[0,732.4444444444445,265.48148148148147],[0,0,1]]
export const caltechLens=()=>({model:'brown-conrady',k1:-.356123,k2:.172545,p1:-.00213,p2:.000464,k3:-.05231,cover:1.38})
const layout=[
 ['CAM_F0',.015845052723399974, .27105952795300503,1.498692086468587,.0716672326715586,-1.1397235703934927,1.2932672407661414],
 ['CAM_L0',-.14301533004884703, .25252368699325123,1.5037464761814885,-55.2089196528202,-.9094326433108345,1.3353700112579514],
 ['CAM_R0',.16984766018479558, .22526429523243263,1.506127136781794,55.03742404043143,.1394568861106923,-.8933713931880968],
 ['CAM_B0',-.01454315307533865,-1.9014443985418283,1.4500732895699808,-179.98603274170833,.1762079538523854,.40230324542896256]
]
export function calibratedRig(){
 return layout.map(([name,right,forward,up,yaw,pitch,roll])=>({
  profile:calibratedProfile,name,width:960,height:512,fps:10,fov:63.710264764898525,right,forward,up,yaw,pitch,roll,exposure:1,
  optics:true,auto:false,middleGray:.195,slew:3,cornerK:0,sigma:0,vignette:0,veil:0,noise:0
 }))
}
export const isCalibrated=c=>c?.profile===calibratedProfile
export function matchesCalibrated(c){
 const preset=calibratedRig().find(t=>t.name===c.name)
 return !!preset&&Object.keys(preset).every(k=>preset[k]===c[k])
}
export function isC1Calibration(rig){
 return rig.length===4&&rig.every((c,i)=>layout[i][0]===c.name&&matchesCalibrated(c))
}

// Invert the Brown-Conrady model using the same fixed point update as C1.
// Return the ideal ray in OpenCV optical axes, (+right,+down,+depth).
export function ideal(xd,yd,lens=caltechLens()){
 const {k1,k2,p1,p2,k3}=lens
 let x=xd,y=yd
 for(let i=0;i<20;i++){
  const r=x*x+y*y,den=1+r*(k1+r*(k2+r*k3))
  const tx=2*p1*x*y+p2*(r+2*x*x),ty=p1*(r+2*y*y)+2*p2*x*y
  x=(xd-tx)/den;y=(yd-ty)/den
 }
 return [x,y]
}
export function buildGrid(){
 const K=Kc1(),lens=caltechLens(),{cover}=lens
 const data=new Float32Array(2*960*512)
 // A single 3.75 MiB inverse map is shared by all four camera poses.
 for(let v=0;v<512;v++)for(let u=0;u<960;u++){
  const [x,y]=ideal((u+.5-K[0][2])/K[0][0],(v+.5-K[1][2])/K[1][1],lens)
  const i=2*(u+(511-v)*960)
  data[i]=.5+x*K[0][0]/(960*cover);data[i+1]=.5-y*K[0][0]/(512*cover)
 }
 return data
}
