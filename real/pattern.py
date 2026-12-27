"""What stands still in the windscreen (scratches, the edge of the dashboard, blocks of the video coding) is no part of the street.
The middle of all missing parts at the same dot of the film picture finds it. It goes to the picture of the windscreen, so the exact replay still shows it, and leaves the street.
python pattern.py <clip> <world> <folder of real/plates.mjs>  ->  <work>/<clip>/pattern.npy, public/real/<clip>/glass.jpg, glass-dark.jpg    then: detail.py"""
import sys, os, json, numpy as np, cv2, torch
from concurrent.futures import ThreadPoolExecutor
from common import *
from dots import undot
def moves(D,n):
    """where the pattern stands in every film picture: right, down (dots of 1920 x 1080), strength"""
    q=np.load(D+'pattern-at.npz'); a=np.tile([0.,0.,1.],(n,1)); a[q['picture']]=np.c_[q['shift'][:,::-1],q['power']]; return a
def runout(a,over=130):
    """the film ends above the bonnet of the filming car; what the windscreen adds or takes there runs out softly below that line instead of ending at once"""
    a=np.array(a,np.float32); b=a.reshape(H,W,-1); far=np.abs(b[720:820]-b[900]).max(-1)>.004; last=np.where(far.any(0),819-far[::-1].argmax(0),784); last=np.clip(cv2.erode(last.astype(np.float32)[None],np.ones((1,9)))[0]-3,740,816).astype(int)
    keep=cv2.GaussianBlur(np.stack([b[last-i,np.arange(W)] for i in range(4)]).mean(0)[None],(0,0),10).reshape(W,-1); y=np.arange(H)[:,None]; w=np.where(y>last,.5+.5*np.cos(np.pi*np.clip((y-last)/over,0,1)),0)[...,None]
    return np.where((y>last)[...,None],b[900]+(keep-b[900])*w,b).reshape(a.shape)
def windscreen(D,W0,OUT):
    """pictures of the windscreen for the page: light that it adds, and light that it takes; with the fixed pattern when pattern.py has run"""
    T=torch.sigmoid(W0['glassT']-4)[0,0].numpy(); V=torch.sigmoid(W0['glassV'])[0].permute(1,2,0).numpy(); f=D+'pattern.npy'
    if os.path.exists(f):
        M=np.load(f)/255; V=cv2.resize(V.astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR)+M; T=cv2.resize(T.astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR)+np.clip(-V,0,1).mean(-1)/.42
    V=runout(V) if V.shape[0]==H else V; T=runout(T) if T.shape[0]==H else T
    q=[1,97,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]; cv2.imwrite(OUT+'glass.jpg',cv2.cvtColor((np.clip(V,0,1)*255+.5).astype(np.uint8),cv2.COLOR_RGB2BGR),q); cv2.imwrite(OUT+'glass-dark.jpg',(np.clip(T,0,1)*255*4+.5).clip(0,255).astype(np.uint8),q)
if __name__=='__main__':
    c,world,folder=sys.argv[1:4]; D=WORK+c+'/'; OUT=PUBLIC+c+'/'; W0=torch.load(D+world+'/world.pt',map_location='cpu',weights_only=False); keys=np.load(D+'scene.npz')['keys']; dots=np.load(D+'dots.npy',mmap_mode='r'); look=W0['look'].numpy().astype(np.float32); up=lambda a: cv2.resize(a.astype(np.float32),(W,H),interpolation=cv2.INTER_LINEAR).reshape(H,W,-1)
    dark=1-up(torch.sigmoid(W0['glassT']-4)[0,0].numpy()); glass=up(torch.sigmoid(W0['glassV'])[0].permute(1,2,0).numpy()); hood=cv2.dilate((cv2.imread(D+'uhood.png',0)>0).astype(np.uint8),np.ones((5,5)))>0
    def one(i):
        base=cv2.imread(f'{folder}/{i:04d}.png')[...,::-1].astype(np.float32)/255; I=undot(cv2.imread(f'{D}u/{keys[i]:05d}.jpg')[...,::-1].astype(np.float32),dots[i])/255; r=(I-glass)/dark-np.exp(look[i,:3])*base-look[i,3:]; m=cv2.dilate((label(c,keys[i])>0).astype(np.uint8),np.ones((25,25)))>0; a=np.clip(np.round(r*510),-127,127).astype(np.int8); a[m]=-128; return a
    idx=[i for i in range(len(keys)) if os.path.exists(f'{folder}/{i:04d}.png')]
    with ThreadPoolExecutor(6) as p: R=np.stack(list(p.map(one,idx)))
    # The phone steadies its picture, so the reflection wanders by some dots from picture to picture. Its place is found in every picture, then the pattern is averaged again, sharper each time
    Y0,Y1,B=int(H*.42),int(np.flatnonzero(hood.mean(1)<.5).max())-4,48; HP=lambda a: a-cv2.GaussianBlur(a,(0,0),12); free=np.clip((~hood[Y0:Y1]).astype(np.float32),0,1)
    def fine(k):
        a=R[k,Y0:Y1].astype(np.float32); bad=(a==-128).all(-1); a=a.mean(-1)/2; a[bad]=0; return np.clip(HP(a),-6,6)*free
    with ThreadPoolExecutor(6) as p: Q=list(p.map(fine,range(len(idx))))
    shift=np.zeros((len(idx),2),int); fit=np.zeros(len(idx))
    def middle():
        M=np.zeros((H,W,3),np.float32)
        def strip(y):
            h=min(30,H-y); a=np.full((len(idx),h,W,3),999,np.int16)
            for k,(dy,dx) in enumerate(shift):
                y0,y1=max(0,y+dy),min(H,y+h+dy); x0,x1=max(0,dx),min(W,W+dx)
                if y1>y0: a[k,y0-y-dy:y1-y-dy,x0-dx:x1-dx]=R[k,y0:y1,x0:x1]
            a[a==-128]=999; n=(a[...,0]!=999).sum(0); a.sort(0); a[a==999]=0; s=np.concatenate([np.zeros((1,)+a.shape[1:],np.int32),np.cumsum(a,0,dtype=np.int32)]); lo=(n*.3).astype(int); hi=np.maximum(np.ceil(n*.7).astype(int),lo+1).clip(max=len(idx)); at=lambda k: np.take_along_axis(s,np.broadcast_to(k[None,...,None],(1,)+a.shape[1:]),0)[0]; M[y:y+h]=np.where((n>25)[...,None],(at(hi)-at(lo))/(hi-lo)[...,None],0)
        with ThreadPoolExecutor(4) as p: list(p.map(strip,range(0,H,30)))
        M=np.nan_to_num(M)/2; M[hood]=0; return M
    M=middle()
    for turn in range(4):
        T_=(HP(M[Y0:Y1].mean(-1))*free)[B:-B,B:-B].astype(np.float32); T_[np.abs(T_)<.25]=0
        with ThreadPoolExecutor(6) as p: maps=np.stack(list(p.map(lambda k: cv2.matchTemplate(Q[k].astype(np.float32),T_,cv2.TM_CCOEFF_NORMED),range(len(idx)))))
        # along the straight edge the place is not certain: the way over time with the best sum wins, where a wide step from one picture to the next costs
        n_=maps.shape[1]; m_=maps[:,::2,::2]; h_=m_.shape[1]; best=m_[0].copy(); back=[]; g_=np.arange(-7,8); pay=.0022*(g_*2.)**2/10
        def spread(a):
            out=np.full(a.shape,-9.,np.float32); arg=np.zeros(a.shape,np.int16)
            for j,u in enumerate(g_): b=np.full(a.shape,-9.,np.float32); b[max(0,-u):h_-max(0,u)]=a[max(0,u):h_+min(0,u)]-pay[j]; m=b>out; out[m]=b[m]; arg[m]=u
            return out,arg
        for k in range(1,len(m_)): a1,u1=spread(best); a2,u2=spread(a1.T); a2,u2=a2.T,u2.T; back.append((u1,u2)); best=a2+m_[k]
        y,x=np.unravel_index(best.argmax(),best.shape); way=[(y,x)]
        for u1,u2 in reversed(back): x2=x+u2[y,x]; y2=y+u1[y,x2]; y,x=y2,x2; way.append((y,x))
        A=[]
        for k,(y,x) in enumerate(reversed(way)): y0,x0=max(0,2*y-2),max(0,2*x-2); w_=maps[k,y0:2*y+3,x0:2*x+3]; j=np.unravel_index(w_.argmax(),w_.shape); A.append((y0+j[0]-B,x0+j[1]-B,w_.max()))
        A=np.array(A)
        fit=A[:,2]; s=A[:,:2]; s=s-np.median(s[fit>.05],0) if (fit>.05).any() else s*0; shift=np.round(s).astype(int); M=middle(); print('round',turn,'fit',np.percentile(fit,[5,50,95]).round(3).tolist(),'moves by',np.abs(shift).max(0).tolist(),'dots, usual',np.abs(shift).mean(0).round(1).tolist(),'largest part of the pattern',np.percentile(np.abs(M[Y0:Y1][~hood[Y0:Y1]]),[90,99,99.9]).round(1).tolist(),flush=True)
    # how strong it is in every picture
    P_=HP(M[Y0:Y1].mean(-1)); power=[]
    for k,(dy,dx) in enumerate(shift): a=np.roll(np.roll(P_,dy,0),dx,1)*free; m=np.abs(a)>1; power.append(float(np.clip((a[m]*Q[k][m]).sum()/max((a[m]**2).sum(),1e-6),.3,1.7)) if m.sum()>300 else 1.)
    power=np.array(power); print('strength',np.percentile(power,[5,50,95]).round(2).tolist()); np.save(D+'pattern.npy',M); np.savez(D+'pattern-at.npz',picture=np.array(idx),shift=shift,power=power/np.median(power),V=torch.sigmoid(W0['glassV'])[0].permute(1,2,0).numpy(),T=torch.sigmoid(W0['glassT']-4)[0,0].numpy()); windscreen(D,W0,OUT); cv2.imwrite(D+'pattern.jpg',np.clip(M[...,::-1]*10+128,0,255).astype(np.uint8))
