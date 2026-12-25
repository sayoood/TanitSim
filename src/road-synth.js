// Identical bounded stereo renderer for AudioWorklet and offline recording.
// The transfer functions are artistic approximations. All gains are relative.
const tau=2*Math.PI
const notes=[[0,7,10,14,12,10,7,5,-2,5,9,12,14,9,5,2],[0,3,7,10,5,12,10,7,-5,2,7,10,12,14,15,12]]
const sine=new Float32Array(4096)
for(let i=0;i<4096;i++)sine[i]=Math.sin(i*tau/4096)
const wave=x=>sine[(x*4096)&4095]
const low=(hz,rate)=>1-Math.exp(-tau*hz/rate)
const defaults={level:0,hz:52,drive:0,road:0,wind:0,wet:0,snow:0,rain:0,slip:0,wipe:0,cab:0,radio:0,traffic:0,inside:false}
const params=['level','drive','hz','road','wind','wet','snow','rain','slip','wipe','cab','radio','traffic']
const voice=()=>({id:null,gain:0,left:0,right:0,hz:42,phase:0,roll:0})
export class RoadSynth{
 constructor(rate){
  this.rate=rate
  this.incr=1/rate
  this.speed=low(9,rate)
  this.filters=[low(92,rate),low(420,rate),low(2010,rate),low(6600,rate)]
  this.a={...defaults}
  this.b=defaults
  this.fleet=Array.from({length:4},()=>({...voice(),target:voice()}))
  this.seed=13579
  this.i=0;this.nextBeat=0;this.beat=0;this.note=0;this.env=0;this.bass=0
  this.l=0;this.r=0;this.air=0;this.mid=0;this.lo=0;this.hi=0
  this.motor=0;this.click=0;this.ring=0;this.burst=0;this.glass=0;this.dwell=0
  this.damp=low(13000,rate)
  // Two early reflections and damped cross feedback. Delays assume sound
  // travels at 343 m/s, with fixed representative path lengths in metres.
  this.early=Math.round(rate*4.9/343)
  this.delayL=new Float32Array(Math.round(rate*12.7/343))
  this.delayR=new Float32Array(Math.round(rate*15.3/343))
  this.roomL=this.roomR=0
  this.wall=low(2350,rate)
  this.clickDecay=Math.exp(-63/rate)
  this.popDecay=Math.exp(-130/rate)
  this.musicDecay=Math.exp(-4.3/rate)
 }
 random(){
  let s=this.seed
  s^=s<<13;s^=s>>>17;s^=s<<5
  this.seed=s
  return s/2147483648
 }
 set(b){
  if(this.b.garage&&(!b?.garage||b.tick<this.b.tick||b.tick-this.b.tick>24)){
   this.delayL.fill(0);this.delayR.fill(0);this.roomL=this.roomR=0
  }
  if(!b){this.b=defaults;this.dwell=0;this.click=0;return}
  const prev=this.b
  const gap=b.tick-(prev.tick??b.tick)
  if(gap<0||gap>24)this.click=0
  else if(b.cab&&b.indicator&&b.indicator!==prev.indicator){
   this.click=b.indicator>0?1:.72;this.ring=0
  }
  this.dwell=this.rate*.45
  this.b=b
  if(b.station!==prev.station){this.nextBeat=this.i;this.beat=0;this.env=0}
  const available=this.fleet.filter(v=>!b.vehicles.some(a=>a.id===v.id))
  for(const v of available){v.target.left=0;v.target.right=0}
  for(const a of b.vehicles){
   const v=this.fleet.find(v=>v.id===a.id)??available.shift()
   v.id=a.id
   const strength=a.gain*(b.inside?.46:1)
   v.target={left:strength*Math.sqrt((1-a.pan)*.5),right:strength*Math.sqrt((1+a.pan)*.5),
    hz:a.hz,roll:a.roll}
  }
 }
 render(left,right){
  if(this.dwell<=0&&this.a.level<.00001){left.fill(0);right.fill(0);return}
  const b=this.b,a=this.a,k=this.speed,dt=this.incr
  const [f0,f1,f2,f3]=this.filters
  const dampTarget=low(b.inside?2200:13500,this.rate)
  // Block-rate smoothing for slow targets, sample-rate for master and pitch.
  const blend=1-Math.exp(-left.length*dt*28)
  for(const key of params)if(key!=='hz'&&key!=='level')a[key]+=blend*(b[key]-a[key])
  const road=a.road*(b.inside?.71:1),wind=a.wind*(b.inside?.48:1)
  for(let n=0;n<left.length;n++,this.i++){
   a.level+=k*((this.dwell-- > 0?b.level:0)-a.level)
   a.hz+=k*(b.hz-a.hz)
   this.damp+=k*(dampTarget-this.damp)
   const u=this.random(),v=this.random()
   this.air+=f0*(v-this.air)
   this.lo+=f0*(u-this.lo)
   this.mid+=f1*(u-this.mid)
   this.hi+=f2*(u-this.hi)
   this.glass+=f3*(v-this.glass)
   const gravel=this.mid-this.lo,hiss=this.hi-this.mid,spray=this.glass-this.hi
   this.motor+=a.hz*dt
   if(this.motor>=1)this.motor--
   const p=this.motor
   const electric=a.drive*(.078*wave(p)+.032*wave(2*p)+.022*wave(p*(b.regen?5:4))+.012*wave(8*p))
   if(v>.996)this.burst=Math.abs(u)
   this.burst*=this.popDecay
   const dry=.58*gravel+.15*hiss+.022*(u-this.hi)
   const tyre=road*((1-.68*a.snow)*dry+a.snow*(.36*this.lo+.17*gravel+.48*hiss*this.burst)+
    a.wet*(.23*spray+.19*hiss)+a.slip*(.16*u+.1*wave(6*p)))
   const windscreen=wind*(1.12*this.air+.24*gravel+.042*spray)+a.rain*(.047*this.glass+.18*this.burst*v)
   const centre=electric+tyre+windscreen
   let x=0,y=0
   for(let j=0;j<4;j++){
    const car=this.fleet[j],t=car.target
    car.left+=(t.left-car.left)*k;car.right+=(t.right-car.right)*k
    if(car.left+car.right<.0001)continue
    car.hz+=(t.hz-car.hz)*k;car.roll+=(t.roll-car.roll)*k
    car.phase+=car.hz*dt
    if(car.phase>=1)car.phase--
    const z=car.phase
    const engine=.12*wave(z)+.055*wave(2*z)+.033*wave(3*z)+.018*wave(5*z)
    const carSound=engine+(.23*gravel+.18*hiss+.045*(j%2?u:v))*car.roll
    x+=car.left*carSound;y+=car.right*carSound
   }
   const side=road*(.028+.04*a.wet)*v+wind*.22*this.lo
   let directL=centre+side+x*a.traffic,directR=centre-side+y*a.traffic
   if(b.garage){
    const l=this.delayL,r=this.delayR,i=this.i%l.length,j=this.i%r.length
    this.roomL+=this.wall*(l[i]-this.roomL)
    this.roomR+=this.wall*(r[j]-this.roomR)
    const send=b.inside?.31:.72
    l[i]=directL+.59*this.roomR;r[j]=directR+.54*this.roomL
    directL+=send*(.34*l[(i+l.length-this.early)%l.length]+.47*this.roomL)
    directR+=send*(.32*r[(j+r.length-this.early)%r.length]+.47*this.roomR)
   }
   this.l+=this.damp*(directL-this.l)
   this.r+=this.damp*(directR-this.r)
   // Instrument relay, blade friction, two original arpeggiated radio programs.
   this.ring+=(b.indicator>0?1210:870)*dt
   const relay=this.click*(.22*wave(this.ring)+.11*u+.06*wave(1.7*this.ring))
   this.click*=this.clickDecay
   const blade=a.wipe*(.18*hiss+.26*gravel+.038*wave(this.i*dt*93))
   let music=0
   if(b.station&&this.i>=this.nextBeat){
    const scale=notes[b.station===2?1:0]
    this.pitch=(b.station===2?196:220)*2**(scale[this.beat%16]/12)
    this.root=(b.station===2?98:110)*(this.beat%16<8?1:.75)
    this.nextBeat=this.i+Math.round(this.rate*(b.station===2?.21:.316))
    this.beat++;this.env=1
   }
   if(this.env>.0001){
    this.note+=this.pitch*dt;this.bass+=this.root*dt
    music=a.radio*this.env*(.16*wave(this.note)+.054*wave(2*this.note)+.11*wave(this.bass))
    this.env*=this.musicDecay
   }
   const cabin=(relay+blade)*a.cab+music
   const l=(this.l+cabin)*a.level,r=(this.r+cabin)*a.level
   left[n]=l/(1+Math.abs(l));right[n]=r/(1+Math.abs(r))
  }
 }
}
