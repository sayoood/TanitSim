"""Surface of tar for the page: a film from a moving car never shows it sharp. Made from packed stones, without any picture. Its strength is set by the film at the slowest moments
of a drive (tarfilm.py measures film and page in the same way, in millimetres on the road).
python asphalt.py [out=<jpg>]   ->  public/road-grain.jpg   red: how light, green: how high; 1024 dots of 2 mm, repeats without a seam
Only grains of real stones are in it. Everything wider than 3 cm belongs to the film and the ground picture: a stone picture with spots of 3 to 10 cm looks like a carpet."""
import sys, os, numpy as np, cv2
from scipy.spatial import cKDTree
o=dict(out=os.path.join(os.path.dirname(os.path.abspath(__file__)),'..','public','road-grain.jpg')); [o.__setitem__(*a.split('=',1)) for a in sys.argv[1:]]
N,MM,SUB=1024,2.0,3; n3=N*SUB; mm=MM/SUB; L=N*MM   # drawn three times finer and averaged: a stone keeps its shape when it is only four dots wide
def stones(size,seed):
    """a packed layer: places on a shaken grid; returns distance to the border (share of the size), number of the stone, distance to the middle"""
    q=np.random.default_rng(seed); n=int(round(L/size)); s=L/n; g=np.stack(np.meshgrid(np.arange(n),np.arange(n)),-1).reshape(-1,2); g=(g+.5+(q.random(g.shape)-.5)*.95)*s%L; y,x=np.mgrid[0:n3,0:n3]; d,i=cKDTree(g,boxsize=L).query(np.stack([(x+.5)*mm,(y+.5)*mm],-1).reshape(-1,2),k=2,workers=8); return ((d[:,1]-d[:,0])/s).reshape(n3,n3).astype(np.float32),i[:,0].reshape(n3,n3),(d[:,0]/s).reshape(n3,n3).astype(np.float32),n*n
light=np.full((n3,n3),-.55,np.float32); high=np.zeros((n3,n3),np.float32); free=np.ones((n3,n3),bool)
for size,share,seed in ((10.5,.42,1),(7.5,.62,2),(4.8,.85,3)):
    # worn tops of the stones are a little lighter than the tar between them; few are clearly light or dark. Where a stone is missing, the smaller layer below shows
    e,i,d,n=stones(size,seed); q=np.random.default_rng(seed+50); there=(q.random(n)<share)[i]&(e>.13)&free; t=.25+.55*q.normal(0,1,n); t=np.where(q.random(n)<.03,1.9,t)[i]; edge=np.clip((e-.13)/.22,0,1)
    light=np.where(there,-.55+(t+.55)*edge,light); high=np.where(there,(.45+.5*size/10.5)*np.sqrt(np.clip(1-d*1.5,0,1)),high); free&=~there
small=lambda a: a.reshape(N,SUB,N,SUB).mean((1,3))
light,high=small(light),small(high); light+=np.random.default_rng(7).normal(0,.16,(N,N))
# nothing wider than the stones
F=np.fft.fft2(light-light.mean()); f=np.hypot(*np.meshgrid(np.fft.fftfreq(N,MM),np.fft.fftfreq(N,MM))); a=np.fft.ifft2(F*(1-np.exp(-(f*38)**4))).real
a=np.clip(a,-3.2*a.std(),4*a.std()); a/=4*a.std()
im=np.dstack([np.zeros((N,N)),np.clip(high,0,1),a*.5+.5]); cv2.imwrite(o['out'],(im*255+.5).astype(np.uint8),[cv2.IMWRITE_JPEG_QUALITY,95,cv2.IMWRITE_JPEG_SAMPLING_FACTOR,cv2.IMWRITE_JPEG_SAMPLING_FACTOR_444]); print('written',round(os.path.getsize(o['out'])/1e6,2),'MB, one step of strength 1 is',round(float(a.std()),3))
