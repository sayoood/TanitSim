import {RoadSynth} from './road-synth.js'
class RoadAudio extends AudioWorkletProcessor{
 constructor(){
  super()
  this.synth=new RoadSynth(sampleRate)
  this.port.onmessage=e=>this.synth.set(e.data)
 }
 process(inputs,outputs){
  this.synth.render(outputs[0][0],outputs[0][1])
  return true
 }
}
registerProcessor('taniworld-road',RoadAudio)
