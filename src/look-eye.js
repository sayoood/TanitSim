// Hall 4: the detector that a robot sees with. From the picture of its eye and two older ones to a list of road users and signs with their place in the street. No three.js here: runs in a web worker, on the page and in Node.
import {K,RIG,SEATS,EYE_RIG,bearing,pitchOf,rayOf,viewOf,wrap} from './look-geometry.js'
export const EW=512,EH=320,STEP=.2,KINDS=['car','truck','bike','person','moto','ambulance','give way','priority','red','green','zebra'],KIND=[1,2,3,4,5,6],RULE=[1,2,3,4,6]
const half=h=>{const s=h&32768?-1:1,e=h>>10&31,f=h&1023;return e===0?s*f*2**-24:s*(1+f/1024)*2**(e-15)}
export class EyeNet{
 // wasm: bytes of look-eye.wasm, bin: bytes of look-eye.bin
 static async make(wasm,bin){const e=new EyeNet(),{instance}=await WebAssembly.instantiate(wasm,{}),x=e.x=instance.exports,h=new DataView(bin.buffer??bin,bin.byteOffset??0);if(h.getUint32(0,false)!==0x54455945)throw Error('not a detector file');const c=[0,1,2,3,4].map(i=>h.getInt32(4+4*i,true)),n=h.getInt32(24,true);if(x.te_init(...c)!==n)throw Error('the detector file does not fit');e.c=c;const m=x.memory.buffer,P=new Float32Array(m,x.te_params(),n);for(let i=0;i<n;i++)P[i]=half(h.getUint16(28+2*i,true));e.picture=new Uint8Array(m,x.te_picture(),EW*EH*4);e.older=new Uint8Array(m,x.te_old(),EW*EH/2);e.grid=new Float32Array(m,x.te_grid(),2*2*33*21);e.know=new Float32Array(m,x.te_know(),4);e.out=new Float32Array(m,x.te_out(),48*16);e.past=[];return e}
 forget(){this.past=[]}
 // rgba: picture; flip: lowest row first; s: {t, yaw (head), psi (car), v, L (lens, from lookOf), half (half of the horizontal angle)}. Answer: [{kind, chance, x, y, w, h, dist, sd, step, vx, vy, sv, brake, sign}]
 run(rgba,s,{flip=false,least=.4}={}){
  this.picture.set(rgba);const small=new Uint8Array(EW*EH/4);this.x.te_small(this.x.te_old(),flip?1:0);small.set(this.older.subarray(0,small.length));this.past=this.past.filter(p=>p.t<s.t-1e-4&&s.t-p.t<.7);
  // the two older pictures: those next to 0.2 and 0.4 s ago; without them the present one takes their place
  const near=d=>{let b=null;for(const p of this.past)if(Math.abs(s.t-p.t-d)<.09&&(!b||Math.abs(s.t-p.t-d)<Math.abs(s.t-b.t-d)))b=p;return b},a=near(STEP),b=near(2*STEP),has=a&&b,now={small,yaw:s.yaw,psi:s.psi,t:s.t};[has?a:now,has?b:now].forEach((p,k)=>{this.older.set(p.small,k*small.length);this.turn(s,p,this.grid.subarray(k*2*33*21))})
  this.know.set([Math.sin(s.yaw),Math.cos(s.yaw),s.v/15,has?1:0]);this.past.push(now);if(this.past.length>8)this.past.shift();const n=this.x.te_run(flip?1:0,least),o=[];for(let i=0;i<n;i++){const q=this.out.subarray(i*16);o.push({kind:q[0],chance:q[1],x:q[2],y:q[3],w:q[4],h:q[5],dist:q[6],sd:q[7],step:q[8],vx:q[9],vy:q[10],sv:q[11],brake:q[12],sign:q[13]})}return o
 }
 // where the things of the present picture were in the older one, if only the head and the car had turned
 turn(s,p,g){const w=EW/2,h=EH/2,c=Math.cos,n=Math.sin,q=s.yaw+s.psi-p.yaw-p.psi,a=Math.max(1e-3,s.L.a),[ox,oy]=s.L.out,p1=pitchOf(s.yaw),p0=pitchOf(p.yaw);for(let j=0;j<21;j++)for(let i=0;i<33;i++){let X=((8*i+.5)/w*2-1)*ox,Y=(1-(8*j+.5)/h*2)*oy,r=Math.hypot(X,Y)+1e-9,k=Math.tan(Math.min(1.54,r*a))/(a*r),Z=-1;X*=k;Y*=k;[Y,Z]=[c(p1)*Y-n(p1)*Z,n(p1)*Y+c(p1)*Z];[X,Z]=[c(q)*X+n(q)*Z,-n(q)*X+c(q)*Z];[Y,Z]=[c(p0)*Y+n(p0)*Z,-n(p0)*Y+c(p0)*Z];const o=2*(j*33+i);if(-Z<1e-2){g[o]=g[o+1]=-9e3;continue}X/=-Z;Y/=-Z;r=Math.hypot(X,Y)+1e-9;k=Math.atan(a*r)/(a*r);g[o]=(X*k/ox+1)/2*w-.5;g[o+1]=(1-Y*k/oy)/2*h-.5}}
}
// from the answers of the detector to places in the street. s as above, with x, y (middle of the car) and at (place of the eye in the rig). Rows as "Det" of the engine: x, y, vx, vy, error of the place, error of the speed, kind, flag
// SURE: the detector believes its own answers too much. Real error by stated error on 6,976 test pictures (gym/eye/measure.py): distance 1.3, speed 1.7
const SURE=[1.3,1.7]
export function toStreet(found,s){
 const rows=[];let rule=0,best=0;const at=s.at??EYE_RIG,c=Math.cos(s.psi),n=Math.sin(s.psi)
 for(const d of found){if(d.kind>5){if(d.chance>best){best=d.chance;rule=RULE[d.kind-6]}continue}const x=d.x/EW*2-1,y=1-d.y/EH*2,view=viewOf(s.L,x,y,s.yaw,s.half,at),b=wrap(bearing(s.L,x,y,s.yaw,s.half,view,at)+d.step),e=view?SEATS[view-1]:[(at[0]-RIG[0])/K,(at[1]-RIG[1])/K],X=e[0]+d.dist*Math.cos(b),Y=e[1]+d.dist*Math.sin(b);rows.push({view,b,chance:d.chance,x:s.x+X*c-Y*n,y:s.y+X*n+Y*c,vx:d.vx*c-d.vy*n,vy:d.vx*n+d.vy*c,sp:Math.min(d.dist*.5,Math.hypot(d.dist*d.sd*SURE[0],d.dist*.004)),sv:Math.min(6,d.sv*SURE[1]),kind:KIND[d.kind],flag:(d.brake>.5?1:0)|(d.sign>.5?2:0),box:[d.x-d.w/2,d.y-d.h/2,d.x+d.w/2,d.y+d.h/2],dist:d.dist})}
 return {rows,rule,chance:best}
}
// number the engine works with for a sign (World::signOf)
export const signOf=rule=>rule===3?1:rule===1?.6:rule===5?.3:rule===6?.15:rule?-.8:0
export {rayOf}
