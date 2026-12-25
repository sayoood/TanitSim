import {soundFrame} from './audio.js'
import {RoadSynth} from './road-synth.js'

// A deterministic 48 kHz stereo mix. The end timestamp is exclusive.
export function wavHeader(frames,rate=48000){
 const bytes=new Uint8Array(44),view=new DataView(bytes.buffer)
 const word=(offset,value)=>view.setUint32(offset,value,true)
 const short=(offset,value)=>view.setUint16(offset,value,true)
 const text=(offset,value)=>bytes.set(new TextEncoder().encode(value),offset)
 text(0,'RIFF');word(4,36+4*frames);text(8,'WAVEfmt ');word(16,16)
 short(20,1);short(22,2);word(24,rate);word(28,rate*4);short(32,4);short(34,16)
 text(36,'data');word(40,4*frames)
 return bytes
}
export function audioRenderer(){
 const synth=new RoadSynth(48000),left=new Float32Array(128),right=new Float32Array(128)
 return (state,count)=>{
  const pcm=new Int16Array(count*2)
  synth.set(state)
  for(let i=0;i<count;i+=128){
   const n=Math.min(128,count-i)
   if(n===128)synth.render(left,right)
   else synth.render(left.subarray(0,n),right.subarray(0,n))
   for(let j=0;j<n;j++){
    pcm[(i+j)*2]=Math.round(32767*left[j])
    pcm[(i+j)*2+1]=Math.round(32767*right[j])
   }
  }
  return pcm
 }
}
export async function replayAudio(run,view,settings,{cancelled=()=>false,progress=()=>{}}={}){
 const mix={...settings},rows=run.rows
 const total=800*(rows.at(-1).tick-rows[0].tick)
 if(!Number.isSafeInteger(total)||total<=0)throw Error('At least two timestamps required')
 if(total>48000*1800)throw Error('Please export shorter ZIP parts, up to 30 minutes per WAV')
 const chunks=[wavHeader(total)],render=audioRenderer()
 let page=-1,frames,group=[]
 for(let i=0;i<rows.length-1;i++){
  if(cancelled())throw Error('Audio export cancelled')
  const r=rows[i]
  if(!run.files&&r.page!==page){frames=await run.readPage(r.page);page=r.page}
  const f=run.files?run.get(i):frames[i-run.pages[page].first]
  const ticks=rows[i+1].tick-r.tick
  if(!f||f.tick!==r.tick||ticks<1||ticks>60)throw Error('Invalid audio time step')
  group.push(render(soundFrame(f,f.weather??{},view,mix),800*ticks))
  if(group.length>=64){
   chunks.push(new Blob(group));group=[]
   progress(Math.round(100*i/rows.length))
   await new Promise(resolve=>setTimeout(resolve,0))
  }
 }
 return new Blob([...chunks,...group],{type:'audio/wav'})
}
