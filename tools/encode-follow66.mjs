import {readFile,writeFile} from 'node:fs/promises'
import {spawnSync} from 'node:child_process'
import {digest} from './cases.mjs'
import assert from 'node:assert/strict'
const dir='comparison66/follow',file='evidence/TaniWorld-follow66.mp4'
const {info,poses}=JSON.parse(await readFile('evidence/follow66.json'))
let ass=(await readFile('comparison66/vehicle.ass','utf8')).split('Dialogue:')[0]
const fmt=t=>'0:00:'+Math.floor(t/10).toString().padStart(2,'0')+'.'+t%10+'0'
function line(x,y,msg,colour='F9F5ED',size=24,t=0,end=poses.length){
 ass+='Dialogue: 0,'+fmt(t)+','+fmt(end)+',Line,,0,0,0,,{\\pos('+x+','+y+')\\fs'+size+'\\c&H'+colour+'&\\b1}'+msg+'\n'
}
line(20,13,'TaniWorld','BDE65F',38)
line(219,18,'Following the wagon     /     Q4 route pilot','FBF6F0',29)
line(20,61,'ORIGINAL SCAN','7DC0FF')
line(992,61,'FITTED LENSES AND BODY PANELS','BDE65F')
line(1512,23,'0.66     /     CAM_F0     /     10 Hz','C9BAA6',23)
for(const [i,p]of poses.entries()){
 const value=(n)=>n.toFixed(1)
 const items=[
 [20,'Time    '+value(p.sec)+' s'],
 [250,'Q4    '+value(3.6*p.egoV)+' km/h'],
 [550,'Wagon    '+value(3.6*p.leadV)+' km/h'],
 [910,'Centre distance    '+value(p.distance)+' m'],
 [1340,p.brake?'Brake lamps on':'Brake lamps off',p.brake?'7F86FF':'C9BAA6'],
 [1660,'Signal    '+p.signal,{red:'7F86FF',green:'BDE65F',amber:'7DC0FF'}[p.signal]]
 ]
 for(const [x,text,col]of items)line(x,626,text,col,24,i,i+1)
}
await writeFile(dir+'/data.ass',ass)
function run(tool,args){
 const r=spawnSync(tool,args,{windowsHide:true,encoding:'utf8'})
 assert.equal(r.status,0,r.stderr.slice(-600))
 return r.stdout
}
const filter='[0:v]pad=972:512:0:0:color=0x101920[a];[a][1:v]hstack=inputs=2,pad=1972:678:20:96:color=0x101920,ass='+dir+'/data.ass[out]'
const args=['scan','separated'].flatMap(name=>['-f','mjpeg','-framerate',String(info.fps),'-i',dir+'/'+name+'.mjpg'])
run('ffmpeg',['-hide_banner','-loglevel','error','-y',...args,'-filter_complex',filter,'-map','[out]','-c:v','libx264','-preset','veryfast','-threads','4','-crf','15','-pix_fmt','yuv420p','-movflags','+faststart',file])
const {streams}=JSON.parse(run('ffprobe',['-v','error','-count_frames','-show_entries','stream=codec_name,nb_read_frames,duration,width,height','-of','json',file]))
assert.equal(Number(streams[0].nb_read_frames),poses.length)
assert.equal(Number(streams[0].duration),poses.length/info.fps)
const review={streams,sha256:digest(await readFile(file))}
await writeFile('evidence/follow66-review.json',JSON.stringify(review,null,2))
console.log(review)
