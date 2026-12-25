"""Score, sound mix and assembly of the 0.111 report. Original music, 104 BPM.

python film111.py folder out.mp4 [ffmpeg video options, default -c:v copy]
"""
import sys,json,wave,subprocess,os,math
import numpy as np
folder,out=sys.argv[1],sys.argv[2]
shots=json.load(open(os.path.join(folder,'order.json'),encoding='utf-8'))
R=48000;starts=[];t=0
for s in shots:starts.append(t);t+=s['seconds']
total=t;N=int((total+.5)*R)
rng=np.random.default_rng(111);tau=2*np.pi
def clock(d):return np.arange(int(d*R))/R
mix=np.zeros((N,2),np.float32);send=np.zeros((N,2),np.float32)
def put(at,x,gain=1.,pan=0.,wet=0.):
    i=int(at*R);n=min(N-i,len(x))
    if n<=0 or i<0:return
    l,r=np.cos((pan+1)*np.pi/4),np.sin((pan+1)*np.pi/4)
    s=np.stack([x[:n]*l,x[:n]*r],1).astype(np.float32)*gain if x.ndim==1 else x[:n]*gain
    mix[i:i+n]+=s;
    if wet:send[i:i+n]+=s*wet
hz=lambda n:440*2**((n-69)/12)
def env(t,a,r):return np.minimum(1,t/a)*np.minimum(1,np.maximum(0,(t[-1]-t))/r)
def lowpass(x,f):
    X=np.fft.rfft(x);q=np.fft.rfftfreq(len(x),1/R);return np.fft.irfft(X/(1+(q/f)**4)**.5,len(x))
BEAT=60/104;BAR=4*BEAT
# E minor, one chord every two bars.
chords=[(40,[52,59,64,67,71]),(36,[52,55,60,64,71]),(43,[55,59,62,67,74]),(38,[54,57,62,66,69]),(33,[52,57,60,64,72]),(36,[55,60,64,67,71]),(35,[54,59,63,66,71]),(40,[52,59,64,66,71])]
def pad(notes,d,bright):
    t=clock(d);x=np.zeros((len(t),2))
    for n in notes:
        for det,p in((-.045,-.7),(.04,.7),(.0,.0)):
            f=hz(n+det);ph=rng.random()*tau;s=sum(np.sin(tau*f*k*t+ph*k)/k**1.55 for k in range(1,7))
            x+=np.stack([s*(1-p*.6),s*(1+p*.6)],1)
    e=env(t,1.3,1.5)[:,None];x=np.stack([lowpass(x[:,i],420+1500*bright) for i in(0,1)],1);return (x*e*.012).astype(np.float32)
def pluck(n,d=1.3):
    t=clock(d);f=hz(n);return (np.sin(tau*f*t+1.6*np.exp(-9*t)*np.sin(tau*2*f*t))+.25*np.sin(tau*2.003*f*t))*np.exp(-3.6*t)*env(t,.004,.2)
def bass(n,d):
    t=clock(d);f=hz(n);return (np.sin(tau*f*t)+.35*np.sin(tau*2*f*t)*np.exp(-2*t)+.10*np.sin(tau*3*f*t)*np.exp(-4*t))*env(t,.012,.09)*np.exp(-.7*t)
def kick():
    t=clock(.42);return np.sin(tau*(47*t+1.7*(1-np.exp(-38*t))))*np.exp(-9*t)
def snap():
    t=clock(.22);x=rng.standard_normal(len(t));X=np.fft.rfft(x);q=np.fft.rfftfreq(len(x),1/R);x=np.fft.irfft(X*np.exp(-((q-2300)/1500)**2),len(x));return x/np.abs(x).max()*np.exp(-24*t)
def hat(d=.06):
    t=clock(d);return np.diff(rng.standard_normal(len(t)),prepend=0)*np.exp(-70*t)*.5
def rise(d=2.4):
    t=clock(d);x=lowpass(rng.standard_normal(len(t)),2600)*(t/d)**3;return x/np.abs(x).max()
def boom():
    t=clock(3.2);return np.sin(tau*(38*t+2.2*(1-np.exp(-10*t))))*np.exp(-1.5*t)*env(t,.004,.6)
KICK,SNAP=kick(),snap()
# Energy of each chapter, by the first letter of the shot.
level={'a':.7,'b':.85,'c':.58,'d':.7,'e':1.,'f':.55,'g':.62,'h':.9,'i':.5,'j':.8,'k':.6,'l':.35}
def energy(time):
    i=max(0,np.searchsorted(starts,time,'right')-1);q=shots[min(i,len(shots)-1)];return q['sound'][0] if q.get('sound') else level.get(q['id'][0],.6)
bars=int(total/BAR)
for b in range(bars):
    at=b*BAR;e=energy(at+.2);root,notes=chords[(b//2)%8];last=at>total-11
    if b%2==0:put(at,pad(notes,2*BAR+1.4,e),1.0,wet=.5)
    if last:
        if b%2==0:put(at,bass(root,BAR*2),.12)
        continue
    if at>7.5:
        for k in range(4):
            if e>=.5 or k==0:put(at+k*BEAT,KICK,.30*e)
            if e>=.6 and k%2:put(at+k*BEAT,SNAP,.10*e,.1,.25)
        if e>=.55:
            for k in range(8):put(at+k*BEAT/2+(.012 if k%2 else 0),hat(),(.055 if k%2 else .028)*e,.35 if k%2 else -.3)
        for k,(o,d) in enumerate([(0,1.4),(1.5,.5),(2,.9),(3,.9)] if e>=.55 else [(0,3.6)]):put(at+o*BEAT,bass(root+(7 if k==3 and b%2 else 0),d*BEAT),.20)
    pattern=[0,2,4,1,3,4,2,3] if b%2 else [0,2,3,4,2,1,3,4]
    for k,i in enumerate(pattern):
        if e<.5 and k%2:continue
        n=notes[i]+12+(12 if e>.8 and k%4==3 else 0);put(at+k*BEAT/2,pluck(n),.045+.03*e,-.55+1.1*(k%5)/4,.7)
# Chapter openings.
for i,s in enumerate(shots):
    if i and s['id'][0]!=shots[i-1]['id'][0]:
        put(starts[i]-2.4,rise(),.055,wet=.4);put(starts[i],boom(),.26,wet=.2)
put(.4,boom(),.22,wet=.3)
# Simple stereo reverb by convolution with decaying noise.
L=int(2.6*R);ir=rng.standard_normal((L,2))*np.exp(-np.arange(L)/R*2.4)[:,None];ir[:int(.012*R)]=0;n=1
while n<N+L:n*=2
for c in(0,1):
    x=np.fft.irfft(np.fft.rfft(send[:,c],n)*np.fft.rfft(lowpass(ir[:,c],5200),n),n)[:N];mix[:,c]+=(x*.018).astype(np.float32)
# Simulator sound of each shot, louder in the event chapter.
gain={'a':.34,'b':.36,'c':.44,'d':.40,'e':.66,'f':.42,'g':.32,'h':.52,'j':.44,'l':.16}
road=np.zeros((N,2),np.float32)
for s,at in zip(shots,starts):
    f=os.path.join(folder,s['id']+'.wav')
    if not os.path.exists(f):continue
    w=wave.open(f);x=np.frombuffer(w.readframes(w.getnframes()),np.int16).reshape(-1,2).astype(np.float32)/32768
    n=min(len(x),int(s['seconds']*R));x=x[:n].copy();k=int(.35*R);x[:k]*=np.linspace(0,1,k)[:,None];x[-k:]*=np.linspace(1,0,k)[:,None]
    i=int(at*R);n=min(n,N-i);road[i:i+n]+=x[:n]*(s['sound'][1] if s.get('sound') else gain.get(s['id'][0],.32))
# The music gives way to the street while events run.
duck=np.interp(np.arange(N)/R,[v for i,a in enumerate(starts) for v in(a,a+shots[i]['seconds']-.01)],[s['sound'][2] if s.get('sound') else .70 if s['id'][0]=='e' else 1. for s in shots for _ in(0,1)])
y=mix*duck[:,None]*1.0+road
k=int(3*R);y[-k:]*=np.linspace(1,0,k)[:,None];y=np.tanh(y*1.25)/1.25;y*=.89/max(1e-6,np.abs(y).max())
a=os.path.join(folder,'mix.wav')
with wave.open(a,'wb') as w:w.setnchannels(2);w.setsampwidth(2);w.setframerate(R);w.writeframes((y[:int(total*R)]*32767).astype(np.int16).tobytes())
meta=os.path.join(folder,'chapters.txt');names=[]
for s,at in zip(shots,starts):
    c=s.get('chapterName')
    if c and(not names or names[-1][1]!=c):names.append((at,c))
with open(meta,'w',encoding='utf-8') as f:
    f.write(';FFMETADATA1\ntitle=TaniWorld %s report\n'%('0.112' if '0112' in out else '0.111'))
    for i,(at,c) in enumerate(names):f.write('[CHAPTER]\nTIMEBASE=1/1000\nSTART=%d\nEND=%d\ntitle=%s\n'%(at*1000,(names[i+1][0] if i+1<len(names) else total)*1000,c))
json.dump([[round(a,2),c] for a,c in names],open(os.path.join(folder,'chapters.json'),'w'))
# Join the encoded shots through a pipe, so no second copy is written.
extra=sys.argv[3:] or ['-c:v','copy']
p=subprocess.Popen(['ffmpeg','-v','error','-y','-r','60','-f','h264','-i','pipe:0','-i',a,'-i',meta,'-map','0:v','-map','1:a','-map_metadata','2','-map_chapters','2',*extra,'-af','loudnorm=I=-16:TP=-1.5:LRA=9','-ar','48000','-c:a','aac','-b:a','256k','-movflags','+faststart',out],stdin=subprocess.PIPE)
for s in shots:
    with open(os.path.join(folder,s['id']+'.h264'),'rb') as f:
        while True:
            b=f.read(1<<22)
            if not b:break
            p.stdin.write(b)
p.stdin.close()
if p.wait():raise SystemExit('ffmpeg failed')
print(out,round(total,2),'s',len(names),'chapters')
