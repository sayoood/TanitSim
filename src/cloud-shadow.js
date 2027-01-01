// Shadows of fair-weather clouds that drift over the land, build 0.121.
// A cloud layer 1100 m up is a fixed pattern of soft patches. Every surface asks
// it in the direction of the sun. Cover comes from the weather, the drift from
// the wind and the time of the simulation: same time and place, same shadow.
// No texture. The same pattern runs here in JavaScript for what belongs to the
// whole picture, such as the glare of the sun (tests/light121.test.mjs).
const {floor,min,max,sin,cos,fround}=Math
const clamp=(v,a=0,b=1)=>max(a,min(b,v)),smooth=(a,b,x)=>{const t=clamp((x-a)/(b-a));return t*t*(3-2*t)}
export const HEIGHT=1100,SIZE=430,DARK=.80
const g=(v,n=5)=>v.toFixed(n)
/** x, y: drift of the layer in metres. z: border between gap and cloud. w: how much of the effect is left (0: none). */
export const sunCloud={x:0,y:0,z:1,w:0}
export function setClouds(w,time,on=true){
 const c=w.clouds??0,all=c+.58*(w.rain??0)+.58*(w.snow??0),wind=3+1.6*(w.wind??2),turn=.38
 // Steady grey covers the sun everywhere: then atmosphere.js dims it for the whole world.
 sunCloud.w=on?smooth(.06,.16,c)*(1-smooth(.50,.80,all))*(1-smooth(.15,.6,w.fog??0)):0
 sunCloud.z=.5+.36*(.5-clamp(c,0,.8))
 const t=time+(w.hour??12)*40;sunCloud.x=t*wind*cos(turn);sunCloud.y=t*wind*sin(turn)
 return sunCloud
}
const fr=x=>x-floor(x)
const hash=(x,y)=>{let a=fround(fr(fround(x*.1031))),b=fround(fr(fround(y*.1031))),c=a;const d=fround(a*(b+33.33)+b*(c+33.33)+c*(a+33.33));a=fround(a+d);b=fround(b+d);c=fround(c+d);return fr(fround(fround(a+b)*c))}
const noise=(x,y)=>{const i=floor(x),j=floor(y),f=x-i,h=y-j,u=f*f*(3-2*f),v=h*h*(3-2*h);return (hash(i,j)*(1-u)+hash(i+1,j)*u)*(1-v)+(hash(i,j+1)*(1-u)+hash(i+1,j+1)*u)*v}
/** Share of the sun that is left at a point (1: full sun). dir: unit vector to the sun. */
export function sunLeft(x,y,z,dir,cloud=sunCloud){
 if(cloud.w<=0)return 1
 const k=(HEIGHT-y)/max(.14,dir.y),X=(x+dir.x*k+cloud.x)/SIZE,Y=(z+dir.z*k+cloud.y)/SIZE
 const n=.56*noise(X,Y)+.28*noise(X*2.13+7.7,Y*2.13-3.1)+.16*noise(X*4.61-2.9,Y*4.61+8.3)
 return 1-DARK*cloud.w*smooth(cloud.z-.03,cloud.z+.06,n)
}
export const cloudGLSL=`
uniform vec4 sunCloud;
float sunShare = 1.; // what the clouds leave of the sun here, set where the sun is added
float cloudHash( vec2 p ) { vec3 a = fract( vec3( p.xyx ) * .1031 ); a += dot( a, a.yzx + 33.33 ); return fract( ( a.x + a.y ) * a.z ); }
float cloudNoise( vec2 p ) { vec2 i = floor( p ), f = p - i; f = f * f * ( 3. - 2. * f ); return mix( mix( cloudHash( i ), cloudHash( i + vec2( 1., 0. ) ), f.x ), mix( cloudHash( i + vec2( 0., 1. ) ), cloudHash( i + 1. ), f.x ), f.y ); }
float sunLeft( vec3 at, vec3 dir ) {
 if ( sunCloud.w <= 0. ) return 1.;
 vec2 q = ( at.xz + dir.xz * ( ${g(HEIGHT,1)} - at.y ) / max( .14, dir.y ) + sunCloud.xy ) / ${g(SIZE,1)};
 float n = .56 * cloudNoise( q ) + .28 * cloudNoise( q * 2.13 + vec2( 7.7, -3.1 ) ) + .16 * cloudNoise( q * 4.61 + vec2( -2.9, 8.3 ) );
 return 1. - ${g(DARK,3)} * sunCloud.w * smoothstep( sunCloud.z - .03, sunCloud.z + .06, n );
}
`
