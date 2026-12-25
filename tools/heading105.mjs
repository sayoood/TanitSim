// Test only. Estimate the short arc's curvature from both the planned yaw
// and the lateral displacement. All feedback stays in the ego frame.
export function headingSteer(path,speed,base,original){
 const L=Math.min(12,3.5+.5*speed)
 let length=0,sq=0,prod=0,px=0,py=0
 for(const [x,y,a] of path){
  length+=Math.hypot(x-px,y-py)
  if(length>L*1.25)break
  px=x;py=y
  if(x<=0||Math.abs(a)>Math.PI/2)break
  prod+=length*a
  sq+=length**2
 }
 if(sq<1||length<1.5||speed<=1)return original
 const target=-Math.atan(base*prod/sq)/.57
 const gain=.7*Math.min(1,(speed-1)/2,Math.max(0,(length-1.5)/2))
 return Math.min(.78,Math.max(-.78,original+gain*(target-original)))
}
