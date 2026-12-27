"""Measures pictures of the camera converter: sharpness on slanted edges (method of ISO 12233), place of round spots, noise, noise spectrum. Input: float32 pictures, height x width x 3, linear light."""
import numpy as np

def load(name,w,h,c=3):return np.fromfile(name,'f4').reshape(h,w,c)

def edge_mtf(roi,over=4):
    """roi: brightness, one nearly vertical edge. Returns frequencies (cycles per pixel) and MTF."""
    h,w=roi.shape;d=np.diff(roi,axis=1);win=np.hamming(w-1);x=np.arange(w-1)+.5
    def centres(weight):return (d*weight*x).sum(1)/(d*weight).sum(1)
    c=centres(win);y=np.arange(h);k=np.polyfit(y,c,1)
    for _ in range(3):
        m=np.polyval(k,y);weight=np.array([np.interp(x-m[j]+(w-1)/2,np.arange(w-1)+.5,win,0,0) for j in range(h)]);c=centres(weight);k=np.polyfit(y,c,1)
    m=np.polyval(k,y);pos=(np.arange(w)[None,:]-m[:,None])*np.cos(np.arctan(k[0]));lo=-w/2+2;n=int((w-4)*over);b=np.floor((pos-lo)*over).astype(int);ok=(b>=0)&(b<n)
    s=np.bincount(b[ok],roi[ok],n);q=np.bincount(b[ok],minlength=n);t=np.arange(n);esf=np.interp(t,t[q>0],s[q>0]/q[q>0]);lsf=np.zeros(n);lsf[1:-1]=(esf[2:]-esf[:-2])/2
    p=np.argmax(np.abs(np.convolve(lsf,np.ones(5)/5,'same')));u=np.arange(n)-p;half=min(p,n-1-p);lsf=lsf*np.where(np.abs(u)<half,.54+.46*np.cos(np.pi*u/half),0)
    F=np.abs(np.fft.rfft(lsf,n*4));F/=F[0];f=np.fft.rfftfreq(n*4)*over;den=np.sinc(f/over*2/1)  # the difference over two steps has its own MTF
    ok=f<=1;return f[ok],F[ok]/np.maximum(.1,np.abs(den[ok]))*1

def mtf50(f,m):
    i=np.argmax(m<.5);return float(f[i-1]+(m[i-1]-.5)/(m[i-1]-m[i])*(f[i]-f[i-1]))

def spots(im,places,r=9):
    """centre of round bright spots near the given places (x, y), by a weighted mean above the local ground"""
    out=[]
    for x,y in places:
        i,j=int(round(x)),int(round(y))
        if i-r<0 or j-r<0 or i+r+1>im.shape[1] or j+r+1>im.shape[0]:out.append((np.nan,np.nan));continue
        q=im[j-r:j+r+1,i-r:i+r+1].astype(float);q=q-np.median(np.concatenate([q[0],q[-1],q[:,0],q[:,-1]]));q[q<.12*q.max()]=0;Y,X=np.mgrid[-r:r+1,-r:r+1];s=q.sum();out.append((i+(q*X).sum()/s,j+(q*Y).sum()/s))
    return np.array(out)
