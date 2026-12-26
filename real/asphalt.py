"""Surface of tar for the page: a film from a moving car never shows it sharp. Made from packed stones, without any picture, and tuned in grain size and strength
against sharp road pictures (tar.py measures both in the same way, in millimetres on the road).
python asphalt.py [gain=1,1,1,1,1]     gain for grains of 4-8, 8-16, 16-32, 32-64 and 64-256 mm  ->  public/road-grain.jpg   red: how light, green: how high; 1024 dots of 2.5 mm, repeats without a seam"""
import sys, os, numpy as np, cv2
from scipy.spatial import cKDTree
o=dict(gain='1,1,1,1,1',out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','road-grain.jpg')); [o.__setitem__(*a.split('=',1)) for a in sys.argv[1:]]
N,MM=1024,2.5; L=N*MM; r=np.random.default_rng(119)
def stones(size,seed):
    """a packed layer: places on a shaken grid, borders half way between neighbours; returns distance to the border, number of the stone, distance to the middle"""
    q=np.random.default_rng(seed); n=int(round(L/size)); s=L/n; g=np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2); g=(g+.5+(q.random(g.shape)-.5)*1.05)*s%L; y,x=np.mgrid[0:N,0:N]; d,i=cKDTree(g,boxsize=L).query(np.stack([(x+.5)*MM,(y+.5)*MM],-1).reshape(-1,2),k=2,workers=8); return (d[:,1]-d[:,0]).reshape(N,N)/s,i[:,0].reshape(N,N),d[:,0].reshape(N,N)/s,n*n
light=np.zeros((N,N)); high=np.zeros((N,N))
for size,share,seed in ((14.,.55,1),(9.,.75,2),(5.5,1.,3)):
    # big stones first; where one is missing, the smaller layer below shows
    e,i,d,n=stones(size,seed); q=np.random.default_rng(seed+50); there=(q.random(n)<share)[i]&(e>.10); tone=q.normal(0,1,n); tone=np.where(q.random(n)<.05,2.6+q.random(n),tone)[i]; dome=np.clip(1-d*1.5,0,1)**.5; free=light==0
    light=np.where(there&free,1.0+.42*tone*np.minimum(1,(e-.10)*5),light); high=np.where(there&free,(.45+.55*size/14)*dome,high)
light=np.where(light==0,-1.35,light)   # tar between the stones is dark
def noise(size,seed): q=np.random.default_rng(seed).normal(size=(N,N)); f=np.hypot(*np.meshgrid(np.fft.fftfreq(N,MM),np.fft.fftfreq(N,MM))); a=np.fft.ifft2(np.fft.fft2(q)*np.exp(-.5*(np.log(np.maximum(f,1e-6)*size)/.45)**2)).real; return a/a.std()
light=(light-light.mean())/light.std()+.5*noise(45,7)+.5*noise(90,8)+.45*noise(180,9)
# strength of every grain size
F=np.fft.fft2(light-light.mean()); f=np.hypot(*np.meshgrid(np.fft.fftfreq(N,MM),np.fft.fftfreq(N,MM))); size=1/np.maximum(f,1e-6); at=np.log2([6,12,24,48,128]); g=np.array([float(v) for v in o['gain'].split(',')]); a=np.fft.ifft2(F*np.interp(np.log2(np.clip(size,5,300)),at,g)).real
a=np.sign(a)*np.minimum(np.abs(a),4*a.std()); a/=4*a.std()
im=np.dstack([np.zeros((N,N)),np.clip(high,0,1),a*.5+.5]); cv2.imwrite(o['out'],(im*255+.5).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,95,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]); print('written',round(os.path.getsize(o['out'])/1e6,2),'MB, one step of strength 1 is',round(float(a.std()),3))
