"""Original instrumental score at 120 BPM. Mix in matched simulator sound."""
import wave,math,subprocess
from pathlib import Path
import numpy as np
import sys
tour='--tour' in sys.argv
extended='--extended' in sys.argv or tour
if tour:from program104 import show,chapters,offset
elif extended:from program93 import show,chapters,offset
else:from program89 import show,chapters,offset
folder=Path('cuts104' if tour else 'cuts93' if extended else 'cuts89')
folder.mkdir(exist_ok=True)
R=24000;N=offset(len(show))
rng=np.random.default_rng(35890)
a=np.zeros(((N+7)*R,2),dtype=np.float32)
pi=np.pi
def clock(d):return np.arange(int(d*R))/R
def hit(t,sound,gain,pan=0):
 i=round(t*R)
 if i<0:sound=sound[-i:];i=0
 if i>=len(a):return
 n=min(len(a)-i,len(sound))
 for j,b in enumerate([-1,1]):a[i:i+n,j]+=sound[:n]*(gain*np.sqrt(.5+.5*pan*b))
def hz(note):return 440*2**((note-69)/12)
def taper(t,attack,tail):
 return np.minimum(1,t/attack)*np.minimum(1,(t[-1]-t)/tail)
def noise(t,k=1):
 return np.interp(t*R/k,np.arange(int(len(t)/k+2)),rng.standard_normal(int(len(t)/k+2)))
def tone(at,note,d,gain,pan=0,pad=False):
 t=clock(d);p=t*hz(note)*2*pi
 if pad:
  for sign in (-1,1):
   q=p*(1+sign*.0031)+.09*np.sin(2*pi*.59*t)+rng.random()*2*pi
   chord=np.sin(q)+.25*np.sin(q*2)+.113*np.sin(q*3)+.043*np.sin(q*4)
   hit(at,chord*taper(t,.68,.94),gain*.62,sign*.59+pan*.27)
 else:
  fm=1.44*np.exp(-11*t)*np.sin(2*p)
  pluck=(np.sin(p+fm)+.29*np.sin(2.001*p)+.09*np.sin(3.008*p))*np.exp(-3.1*t/d)
  hit(at,pluck*taper(t,.006,.22),gain,pan)
def whoosh(at):
 t=clock(2);h=noise(t,79)+.42*noise(t,13)+.12*noise(t)
 h*=np.exp(-3.5*np.abs(t-1.42))*taper(t,.35,.4)
 hit(at-1.42,h,.073,-.56);hit(at-1.39,h,.068,.62)
 t=clock(3.2)
 hit(at,np.sin(2*pi*(45*t+1.6*(1-np.exp(-14*t))))*taper(t,.016,.3)*np.exp(-1.7*t),.17)
t=clock(.54)
kick=(np.sin(2*pi*(51*t+1.83*(1-np.exp(-41*t))))+.066*noise(t)*np.exp(-120*t))*np.exp(-9*t)*taper(t,.002,.07)
t=clock(.29)
clap=(.2*np.sin(t*196*2*pi)+.17*noise(t,8)+.3*noise(t,2)+.11*noise(t))*np.exp(-18*t)*taper(t,.002,.08)
t=clock(.149);nh=noise(t);hat=np.diff(nh,prepend=0)*np.exp(-47*t)*taper(t,.002,.04)
# Extended piano voicings over a moving bass. One unit is two bars.
chords=[(38,[50,57,60,64,65]),(34,[53,57,60,62,65]),(41,[53,57,60,64,67]),(36,[52,55,60,62,67]),
        (31,[50,55,58,62,65]),(34,[50,57,60,62,65]),(38,[53,57,60,64,69]),(36,[52,55,60,62,67])]
motif=[0,2,1,3,2,4,1,2,0,3,2,4,2,1,3,2]
for a0 in list(chapters)[1:]:whoosh(offset(a0))
for i in range(math.ceil(N/4)):
 at=i*4
 root,notes=chords[i%8]
 if at>=N-4:continue
 if at>=N-8:root,notes=38,[50,57,62,64,69]
 quiet=at<8 or 46<=at<=64 or 148<=at<=156 or 180<=at<190 or 244<=at<254 or at>=N-10 or extended and 276<=at<296 or tour and (338<=at<350 or 408<=at<434)
 high=66<=at<148 or 204<=at<242 or 270<=at<N-10
 for j,m in enumerate(notes):
  tone(at+j*.055,m,5.08,.044 if j<3 else .028,rng.uniform(-.63,.63),True)
 if high:
  tone(at,notes[-1]+12,4.85,.012,-.2,True)
  tone(at+1.88,notes[1]+12,2.7,.019,.35,True)
 for j in range(8):
  start=at+j*.5
  if start>N-3:continue
  if not quiet:
   if high or j%2==0:hit(start,kick,.30 if high else .24)
   if j%2==1:hit(start+.009,clap,.114 if high else .078,.12)
   hit(start+.25,hat,rng.uniform(.018,.034),-.38 if j%2 else .35)
   if high:hit(start+.38,hat,.009,.52)
  if (not quiet and j%2==0) or j==0:
   dur=.91 if not quiet else 3.75
   t=clock(dur);q=hz(root+(7 if j==6 and i%2 else 0))*2*pi*t
   hit(start,(np.sin(q)+.29*np.sin(2*q)+.094*np.sin(3*q))*taper(t,.082,.24)*np.exp(-.6*t),.156 if not quiet else .11)
 for j in range(16):
  if quiet and j not in [0,6,12] or not high and j%2==1:continue
  if i%4==3 and j>=13:continue
  n=notes[motif[(j+(2 if i%3==2 else 0))%16]]
  tone(at+j*.25,n+12,1.42 if quiet else .94,(.071 if j%4==0 else .035)*rng.uniform(.8,1.09),.55*math.sin(1.33*j))
 if i%4 in [0,1] and not quiet or at in [0,N-8]:
  for j,m in enumerate([notes[3],notes[2],notes[1]]):
   tone(at+[0,1.48,2.78][j],m+12,2.97,.062- .008*j,.33-.33*j)
# Cross-channel reflections with different delays and decorrelated early tail.
a=a[:R*N]
for lag,g in [(.187,.12),(.375,.168),(.503,.087),(.749,.078),(.883,.053),(1.132,.047)]:
 k=round(lag*R)
 a[k:]+=g*a[:-k,::-1]
F=48000
x=np.arange(N*R)/R
duck=np.ones(len(x))
for i,(name,start,d,style,_,_) in enumerate(show):
 f=Path('cuts89',name+'.wav')
 if tour and name=='orchard':f=folder/'orchard.wav'
 if tour and name in ('@Tanit-Hill-Start-102','@Tanit-Garage-100'):
  f=folder/(name[1:]+'.wav')
  if start==0:
   subprocess.run(['ffmpeg','-v','error','-y','-i',str(Path('evidence')/(name[1:]+'.mp4')),'-vn','-ar',str(F),'-ac','2','-c:a','pcm_s16le',str(f)],check=True)
  assert f.exists()
 if not f.exists():continue
 at=offset(i)
 with wave.open(str(f),'rb') as stream:
  stream.setpos(round(start*F))
  pcm=np.frombuffer(stream.readframes(d*F),'<i2').reshape(-1,2)/32768
 pcm=.5*(pcm[::2]+pcm[1::2]);l=len(pcm)
 gain=np.minimum(9,(.048 if name=='wipe' else .027)/(np.sqrt(np.mean(pcm**2))+1e-8))
 env=taper(clock(d),.54,.56)[:l]
 if name=='wipe':a[at*R:at*R+l]*=(1-.41*env[:,None])
 a[at*R:at*R+l]+=gain*pcm*env[:,None]
a*=taper(x,1.1,6)[:,None]
def wav(filename,mix):
 with wave.open(filename,'wb') as f:
  f.setparams((2,2,R,0,'NONE',''))
  f.writeframes((np.tanh(1.58*mix)*29200).astype('<i2').tobytes())
wav(str(folder/'score.wav'),a)
subprocess.run(['ffmpeg','-v','error','-y','-i',str(folder/'score.wav'),'-af','highpass=f=32,loudnorm=I=-16:LRA=10:TP=-1.7','-ar','48000',str(folder/'mix.wav')],check=True)
