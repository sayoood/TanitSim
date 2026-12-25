"""The loudspeaker of the dashboard is reflected in the windscreen: a field of regular small dots lies on the road in front of the car. It trembles with the phone, so no
middle value over the drive finds it. But it is regular and asphalt is not: in the spectrum of a small window the dots are single high peaks. They are cut down to the height
of their neighbours. python dots.py <clip> [out.jpg]    writes dots.npy: what to take off each key picture (levels x 10, one byte, for all three colours)"""
import sys, os, cv2, numpy as np
from common import *
X0,X1,Y0,Y1=560,1280,560,860; n=64; st=16; win=np.outer(np.hanning(n+1)[:n],np.hanning(n+1)[:n]).astype(np.float32); fy,fx=np.meshgrid(np.fft.fftfreq(n),np.fft.rfftfreq(n),indexing='ij'); fr=np.hypot(fx,fy); band=(fr>1/16)&(fr<.48); ring=np.clip((fr*n/3).astype(int),0,11)
def dots(c,lim=2.6):
    """c: grey picture part (levels). Returns the regular part of it"""
    h,w=c.shape; hp=c-cv2.GaussianBlur(c,(0,0),8); big=(np.abs(cv2.GaussianBlur(hp,(0,0),2.5))>5)|(np.abs(hp)>32); hp=np.clip(hp,-22,22); hp[cv2.dilate(big.astype(np.uint8),np.ones((5,5)))>0]=0  # lane lines and kerbs are no dots
    a=np.pad(hp,n,mode='reflect').astype(np.float32); ys=np.arange(0,h+n,st); xs=np.arange(0,w+n,st); B=np.stack([a[y:y+n,x:x+n] for y in ys for x in xs])*win; q=np.fft.rfft2(B); m=np.abs(q); med=np.zeros_like(m)
    for r in range(12): s=ring==r; med[:,s]=np.median(m[:,s],axis=1,keepdims=True)
    pk=(m>lim*med)&band; pk=np.stack([cv2.dilate(np.concatenate([p[:,1:2],p],1).astype(np.uint8),np.ones((3,3)))[:,1:] for p in pk])>0; b=np.fft.irfft2(q*np.where(pk&band,1-np.minimum(1,med/np.maximum(m,1e-6)),0),s=(n,n))*win; o=np.zeros_like(a); u=np.zeros_like(a); i=0
    for y in ys:
        for x in xs: o[y:y+n,x:x+n]+=b[i]; u[y:y+n,x:x+n]+=win**2; i+=1
    keep=1-cv2.GaussianBlur(cv2.dilate(big.astype(np.float32),np.ones((5,5))),(0,0),1.5); return (o/np.maximum(u,1e-3))[n:-n,n:-n]*keep
def undot(im,r):
    """takes the dots off a film picture (H,W,3), levels 0..255, in place"""
    im[Y0:Y1,X0:X1]-=r[...,None].astype(np.float32)/10; return im
def part(f): return np.clip(np.rint(dots(cv2.imread(f)[Y0:Y1,X0:X1].astype(np.float32).mean(2))*10),-127,127).astype(np.int8)
if __name__=='__main__':
    from concurrent.futures import ProcessPoolExecutor
    c=sys.argv[1]; D=WORK+c+'/'; keys=np.load(D+'scene.npz')['keys']; names=[f'{D}u/{int(k):05d}.jpg' for k in keys]
    with ProcessPoolExecutor(10) as ex: R=np.stack(list(ex.map(part,names,chunksize=8)))
    np.save(D+'dots.npy',R); s=R.astype(np.float32).std((1,2))/10; print('pictures',len(R),'strength of the dots (levels): middle',np.median(s).round(2),'most',s.max().round(2),'MB',round(R.nbytes/1e6))
    if len(sys.argv)>2:
        O=[]
        for i in np.linspace(5,len(keys)-5,8).astype(int): a=cv2.imread(names[i]).astype(np.float32); p=a[Y0:Y1,X0:X1].copy(); g=cv2.GaussianBlur(p,(0,0),12); undot(a,R[i]); O.append(np.hstack([(p-g)*5+110,(a[Y0:Y1,X0:X1]-g)*5+110]))
        cv2.imwrite(sys.argv[2],np.clip(np.vstack(O),0,255).astype(np.uint8))
