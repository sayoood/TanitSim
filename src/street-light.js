// Light that the walls of a street throw on each other, for the houses of the
// large map, build 0.121. The first town has had this since 0.108 (factors.js),
// but only for walls at right angles around one place.
//
// For every second metre of ground near houses it is known how much of the sky
// the walls cover, and with which colour: four fields, one for each side the
// walls face to (+x, -x, +z, -z). A wall at an angle counts for two of them. The
// sun is not in it, so one field serves every hour and every camera. The share
// follows from the height of the walls seen over the horizon, nearest wall
// first: f = (sin2 of the upper edge - sin2 of what hides it) / rays.
//
// A field is made per cell of the map and kept. Around the car 5 x 5 cells lie
// in one picture on the graphics card, always the same for the same place.
import * as T from 'three'
import {toneOf} from './house-colours.js'
const {PI,sin,cos,min,max,abs,hypot,ceil,floor,round,sqrt}=Math
export const STEP=2,REACH=46,RAYS=72,SPAN=2
const TURN=RAYS/(2*PI),DX=new Float64Array(RAYS),DZ=new Float64Array(RAYS);for(let i=0;i<RAYS;i++){DX[i]=cos((i+.5)/TURN);DZ[i]=sin((i+.5)/TURN)}
const GLASS=.80   // share of a front that is wall and not window

/** Walls of houses: middle, normal, half width, height over its ground, colour. */
export function wallsOf(buildings){
 const out=[]
 for(const b of buildings){
  const [r,g,c]=toneOf(b).map(v=>v*GLASS),s=sin(b.h),k=cos(b.h)
  // Across is (cos,sin), along is (sin,-cos), as in unseen.js.
  for(const [nx,nz,out_,half] of [[s,-k,b.l/2,b.w/2],[-s,k,b.l/2,b.w/2],[k,s,b.w/2,b.l/2],[-k,-s,b.w/2,b.l/2]])out.push({x:b.x+nx*out_,z:b.z+nz*out_,nx,nz,half,h:b.height,r,g,b:c})
 }
 return out
}
/** One point of the ground: [r,g,b,share] for walls that face +x, -x, +z, -z. */
export function bakePoint(px,pz,walls,out,room){
 // Per direction a list of the walls behind each other, nearest first.
 const {dist,top,near,owner,heads,link}=room;let n=0;heads.fill(0)
 for(let w=0;w<walls.length;w++){
  const a=walls[w],X=px-a.x,Z=pz-a.z,gap=X*a.nx+Z*a.nz;if(gap<=.02||gap>=REACH)continue
  const along=X*-a.nz+Z*a.nx,side=max(0,abs(along)-a.half),far2=gap*gap+side*side;if(far2>=REACH*REACH)continue
  const fade=min(1,(REACH*REACH-far2)/(REACH*REACH-900))
  // Directions from the point to both ends of the wall. Seen from its front, the wall goes by less than half a turn.
  let a0=Math.atan2(a.z+a.nx*a.half-pz,a.x-a.nz*a.half-px),a1=Math.atan2(a.z-a.nx*a.half-pz,a.x+a.nz*a.half-px),d=a1-a0;if(d>PI)d-=2*PI;else if(d<-PI)d+=2*PI;if(d<0){a0=a1;d=-d}
  const b0=a0*TURN,b1=b0+d*TURN
  for(let b=floor(b0);b<b1;b++){
   const part=min(b+1,b1)-max(b,b0),i=((b%RAYS)+RAYS)%RAYS,down=-(DX[i]*a.nx+DZ[i]*a.nz);if(part<=0||down<.02)continue
   const r=gap/down,slot=++n;dist[slot]=r;top[slot]=a.h*a.h/(a.h*a.h+r*r);near[slot]=part*fade;owner[slot]=w
   let before=0,next=heads[i];while(next&&dist[next]<r){before=next;next=link[next]}if(before)link[before]=slot;else heads[i]=slot;link[slot]=next
  }
 }
 out.fill(0);if(!n)return false
 for(let ray=0;ray<RAYS;ray++)for(let s=heads[ray],sky=0;s;s=link[s]){
  const rise=top[s]-sky;if(rise<=0)continue
  const a=walls[owner[s]],f=rise*near[s]/RAYS;sky+=rise*near[s]
  const wx=a.nx*a.nx,wz=a.nz*a.nz,kx=a.nx>0?0:4,kz=a.nz>0?8:12
  out[kx]+=f*wx*a.r;out[kx+1]+=f*wx*a.g;out[kx+2]+=f*wx*a.b;out[kx+3]+=f*wx
  out[kz]+=f*wz*a.r;out[kz+1]+=f*wz*a.g;out[kz+2]+=f*wz*a.b;out[kz+3]+=f*wz
 }
 return true
}
export const workroom=()=>{const n=RAYS*400;return {dist:new Float32Array(n),top:new Float32Array(n),near:new Float32Array(n),owner:new Uint32Array(n),link:new Uint32Array(n),heads:new Uint32Array(RAYS)}}

export function streetLight(size){
 const per=size/STEP,room=workroom(),point=new Float64Array(16);if(per!==round(per))throw Error('The cells must be a multiple of the step')
 const side=(2*SPAN+1)*per,data=new Uint8Array(side*side*16),texture=new T.DataTexture(data,side*2,side*2,T.RGBAFormat,T.UnsignedByteType)
 texture.minFilter=texture.magFilter=T.LinearFilter
 const empty=new Uint8Array(0),stats={cells:0,ms:0,longest:0,moved:0}
 let walls=[],grid=new Map(),fields=new Map(),open=new Map(),at=null
 const key=(i,j)=>i+','+j
 function load(buildings){
  walls=wallsOf(buildings);grid=new Map();fields=new Map();open=new Map();at=null
  for(const a of walls){const r=a.half+REACH;for(let i=floor((a.x-r)/size);i<=floor((a.x+r)/size);i++)for(let j=floor((a.z-r)/size);j<=floor((a.z+r)/size);j++){const k=key(i,j);(grid.get(k)??grid.set(k,[]).get(k)).push(a)}}
 }
 /** Works on one cell. until: clock time at which to stop (rows are kept), Infinity: finish. True when the cell is there. */
 function bake(i,j,until){
  const k=key(i,j);if(fields.has(k))return true
  const near=grid.get(k);if(!near){fields.set(k,empty);return true}
  let o=open.get(k);if(!o)open.set(k,o={data:new Uint8Array(per*per*16),row:0,any:false});const t0=performance.now()
  for(;o.row<per;o.row++){
   if(o.row&&performance.now()>until){stats.ms+=performance.now()-t0;return false}
   const pz=j*size+(o.row+.5)*STEP,some=near.filter(a=>abs(a.z-pz)<a.half*abs(a.nx)+REACH)
   if(some.length)for(let x=0;x<per;x++){
    if(!bakePoint(i*size+(x+.5)*STEP,pz,some,point,room))continue
    o.any=true;const p=(o.row*per+x)*16;for(let c=0;c<16;c++)o.data[p+c]=round(255*min(1,point[c]*(c%4===3?1.56:4)))
   }
  }
  const ms=performance.now()-t0;stats.ms+=ms;stats.longest=max(stats.longest,ms);stats.cells++
  fields.set(k,o.any?o.data:empty);open.delete(k);return true
 }
 /** Puts the cells around a place into the picture, then prepares those beyond for up to one millisecond. */
 function update(e){
  const ci=floor(e.x/size),cj=floor(e.z/size),k=key(ci,cj)
  if(k!==at){
   at=k;stats.moved++;data.fill(0)
   for(let a=-SPAN;a<=SPAN;a++)for(let b=-SPAN;b<=SPAN;b++){
    bake(ci+a,cj+b,Infinity);const f=fields.get(key(ci+a,cj+b));if(!f.length)continue
    const X=(a+SPAN)*per,Z=(b+SPAN)*per
    for(let z=0;z<per;z++)for(let x=0;x<per;x++){const p=(z*per+x)*16;if(!(f[p+3]||f[p+7]||f[p+11]||f[p+15]))continue;for(let q=0;q<4;q++){const o=((Z+z+(q>>1)*side)*2*side+X+x+(q&1)*side)*4;data[o]=f[p+q*4];data[o+1]=f[p+q*4+1];data[o+2]=f[p+q*4+2];data[o+3]=f[p+q*4+3]}}
   }
   texture.needsUpdate=true;frame.set((ci+.5)*size,(cj+.5)*size,1/(side*STEP),1/(side*STEP))
  }else{
   const until=performance.now()+1;ring:for(let a=-SPAN-1;a<=SPAN+1;a++)for(let b=-SPAN-1;b<=SPAN+1;b++)if(max(abs(a),abs(b))>SPAN&&!bake(ci+a,cj+b,until))break ring
  }
 }
 const frame=new T.Vector4(0,0,0,0)
 return {load,update,texture,frame,stats}
}
/** GLSL for daylight.js: light from sunlit walls, and the sky that they hide. p: place, N: normal, L: to the sun, all in the world. */
export const streetGLSL=`
 uniform vec4 fieldFrame; uniform vec2 fieldLand; // middle x z, one over its size; 1 on the large map, height of the ground
 void streetBounce(vec3 p,vec3 N,vec3 L,vec3 sun,float strength,inout vec3 light,inout vec3 glossLight){
  float over=p.y-fieldLand.y;
  // Half a metre in front of a wall: behind it the field belongs to the next street.
  vec2 xy=(p.xz+N.xz*.9-fieldFrame.xy)*fieldFrame.zw+.5;
  float fade=(1.-smoothstep(.40,.48,max(abs(xy.x-.5),abs(xy.y-.5))))*(1.-smoothstep(14.,30.,over))*strength;
  if(fade<.002)return;
  vec4 a=textureLod(urbanAtlas,.5*xy,0.),b=textureLod(urbanAtlas,.5*xy+vec2(.5,0.),0.),c=textureLod(urbanAtlas,.5*xy+vec2(0.,.5),0.),d=textureLod(urbanAtlas,.5*xy+.5,0.);
  vec4 seen=clamp(vec4(a.w,b.w,c.w,d.w)/1.56,0.,.5);if(dot(seen,vec4(1.))<.002)return;
  // The field is for level ground. An upright surface sees a wall that covers the share s of the sky with sqrt(s(1-s)).
  vec4 faces=max(vec4(-N.x,N.x,-N.z,N.z),0.),upright=min(sqrt((1.-seen)/max(seen,.004)),5.),weight=max(N.y,0.)+faces*upright;
  // Low sun only reaches the upper part of a wall across a narrow street.
  vec4 lit=min(max(vec4(L.x,-L.x,L.z,-L.z),0.),vec4(max(0.,1.5*L.y)));
  float rise=smoothstep(2.,15.,over),hidden=clamp(dot(seen,weight),0.,.85)*(1.-.8*rise);
  vec3 tone=(mat4(a,b,c,d)*(weight*lit)).rgb*.25*(1.-.45*rise),shadeTone=(mat4(a,b,c,d)*weight).rgb*.25;
  // What a wall hides of the sky it gives back in part: it stands in the light of the same sky.
  vec3 back=light*min(shadeTone*.55,.5)*(1.-.8*rise);
  light=mix(light,light*(1.-.80*hidden)+back+tone*sun,fade);
  glossLight*=1.-.80*hidden*fade;
 }
`
