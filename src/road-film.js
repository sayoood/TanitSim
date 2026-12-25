// A tile of correlated deposition, in vehicle coordinates. Filtered mip levels
// keep the speckles from shimmering in a moving camera. No per-frame work.
export const filmSize=512
export function deposits(seed=475613){
 const n=filmSize,data=new Float32Array(n*n)
 function unit(){
  seed=(Math.imul(seed,1664525)+1013904223)>>>0
  return seed/4294967296
 }
 function octave(w,h,gain){
  const grid=Float32Array.from({length:w*h},unit)
  for(let y=0;y<n;y++){
   let v=y*h/n
   const j=Math.floor(v),a=j*w,b=((j+1)%h)*w
   v-=j;v*=v*(3-2*v)
   for(let x=0;x<n;x++){
    let u=x*w/n
    const l=Math.floor(u),r=(l+1)%w
    u-=l;u*=u*(3-2*u)
    const p=grid[a+l]*(1-u)+grid[a+r]*u,q=grid[b+l]*(1-u)+grid[b+r]*u
    data[y*n+x]+=gain*((1-v)*p+v*q-.5)
   }
  }
 }
 octave(8,8,.22);octave(24,16,.22);octave(66,48,.30)
 octave(124,136,.31);octave(244,242,.23);octave(512,512,.30)
 // Dry spray deposits on the lower panels and along the shoulder.
 for(let i=0;i<1900;i++){
  const x=Math.floor(unit()*n),y=Math.floor(unit()*n)
  const r=1+3.4*unit()**5,alpha=unit()*.55
  for(let j=-4;j<=4;j++)for(let k=-4;k<=4;k++){
   let index=((j+y+n)%n)*n+(k+x+n)%n
   data[index]+=alpha*Math.max(0,1-(j*j+k*k)/(r*r))
  }
 }
 return Uint8Array.from(data,a=>Math.round(255*Math.max(0,Math.min(1,.46+a))))
}
export const filmHeader=`
 uniform sampler2D residue;
 uniform float filmLevel;
 uniform vec2 depositionSeed;
`
export const filmLayer=`
 if(filmLevel>0.){
  // Stretch downwash below the side windows, denser spray aft of the
  // front wheel. Sample in metres so translating the car never moves grit.
  vec3 axis=abs(geometric*mat3(viewMatrix)*basis);
  vec3 blend=axis*axis; blend*=blend; blend/=max(.001,dot(blend,vec3(1.)));
  vec2 seed=depositionSeed+vec2(13.13*rearRim.x,7.77*rearRim.y);
  vec2 sideUV=shell.zy+vec2(.11*shell.x,0.);
  vec2 endUV=shell.xy+vec2(.17*shell.z,0.);
  vec3 cover=vec3(texture2D(residue,sideUV*.66+seed).r,
                  texture2D(residue,shell.xz*.66+seed).r,
                  texture2D(residue,endUV*.66+seed).r);
  float spot=dot(blend,cover);
  float wash=texture2D(residue,vec2(z+shell.x+.037*y,y*.23)+seed).r;
  float road=1.-smoothstep(.2,1.26,y);
  float streak=.19*wash+.81*spot;
  float grain=pow(clamp(streak+.09,0.,1.),3.);
  float dirt=(.094+.53*road+.127*tailSurface)*grain;
  float wiped=1.-smoothstep(.382,.394,length(vec2(shell.x,y-rearRim.x+.068)));
  float dust=glazing*(.146-.101*backPane*wiped)*grain;
  float bodyFilm=dirt*(1.-surround)*(1.-housing*.64)*(1.-wheel*.43);
  float coating=clamp(filmLevel*(.83+.24*depositionSeed.x)*(dust+bodyFilm),0.,.49)*exposed;
  vec3 silt=vec3(.135,.119,.099)*(.025+.76*day);
  outgoingLight=mix(outgoingLight,silt,coating);
 }
`
