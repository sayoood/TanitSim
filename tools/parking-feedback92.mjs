// Minimal simulator integration test. Only for the supplied rear-in bay approach.
// Uses the goal and velocity from a received packet. There is no perception or obstacle handling.
export function bayController({tick,parking:{target:g,action},ego:{vx,wheelbase_m}}){
 if(action!=='reverse'||!wheelbase_m)throw Error('Use the rear-in Q4 reference start')
 const angle=Math.abs(g.yaw_right_rad),turn=angle>.009,radius=5.1
 const steer=turn?-Math.sign(g.yaw_right_rad)*Math.atan(wheelbase_m/radius)/.57:0
 const distance=turn?angle*radius:-g.forward_m
 const speed=Math.min(1.25,Math.sqrt(Math.max(0,distance-.009)*1.3))
 const dv=speed-Math.abs(vx)
 const hold=tick<24||(!turn&&distance<.018)
 return {tick,steer,reverse:true,throttle:hold||dv<0?0:Math.min(.4,.046+.8*dv),brake:hold?1:Math.min(1,Math.max(0,-dv*.86))}
}
