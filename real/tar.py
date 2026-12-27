"""How sharp is the tar? Contrast of a road by the size of its grains, seen from above in millimetres, so that film, painted pictures and page can be compared.
python tar.py <clip> <folder with looks and list.json> <folder with page pictures <look>-<picture>.jpg> <out.json> <picture,picture,...> [look,look]
Contrast in percent across the road, 4.5 to 7.5 m in front of the camera, for grains of 4-8, 8-16, 16-32, 32-64, 64-128 and 128-256 mm (median of the pictures)."""
import sys, os, json, numpy as np, cv2
from common import *
SIZES=((4,8),(8,16),(16,32),(32,64),(64,128),(128,256))
def above(im,R,C,K,g,box=(0,0,W,H),near=4.5,far=7.5,half=1.1,mm=2):
    """the road from above, 2 mm per dot"""
    f=R[2,:2]/np.linalg.norm(R[2,:2]); s=np.array([f[1],-f[0]]); u,v=np.meshgrid(np.arange(-half,half,mm/1000),np.arange(far,near,-mm/1000)); X=np.stack([C[0]+f[0]*v+s[0]*u,C[1]+f[1]*v+s[1]*u],-1)
    Z=cv2.remap(g['height'].astype(np.float32),((X[...,0]-g['x0'])/g['step']).astype(np.float32),((X[...,1]-g['y0'])/g['step']).astype(np.float32),cv2.INTER_LINEAR); q=(np.dstack([X,Z])-C)@R.T; px=q[...,0]/q[...,2]*K[0,0]+K[0,2]; py=q[...,1]/q[...,2]*K[1,1]+K[1,2]; h,w=im.shape[:2]
    return cv2.remap(im,((px-box[0])*w/(box[2]-box[0])-.5).astype(np.float32),((py-box[1])*h/(box[3]-box[1])-.5).astype(np.float32),cv2.INTER_CUBIC,borderMode=cv2.BORDER_REPLICATE)
def contrast(t):
    l=t.astype(np.float32)@np.float32([.114,.587,.299]); l=l/np.maximum(cv2.GaussianBlur(l,(0,0),60),1); a=l-l.mean(1,keepdims=True); n=a.shape[1]; P=(np.abs(np.fft.rfft(a*np.hanning(n)[None],axis=1))**2).mean(0)*2/(n*n*.375); fr=np.fft.rfftfreq(n,2.)
    return [float(np.sqrt(P[(fr>=1/b)&(fr<1/a)].sum()))*100 for a,b in SIZES]
if __name__=='__main__':
    c,F,P,out,which=sys.argv[1:6]; F+='/'; D=WORK+c+'/'; z=np.load(D+'scene.npz'); g=np.load(groundfile(c)); keys=z['keys']; box=json.load(open(F+'list.json'))['box']; fr=[int(k) for k in which.split(',')]; looks=sys.argv[6].split(',') if len(sys.argv)>6 else ['evening','night','rain','autumn','sun']
    def row(name,b=None):
        v=[]
        for k in fr:
            i=int(np.flatnonzero(keys==k)[0]); im=cv2.imread(name(k))
            if im is not None: v.append(contrast(above(im,z['R'][i],z['C'][i],z['K'],g,b or (0,0,W,H))))
        return np.median(v,0).round(2).tolist() if v else None
    r=dict(clip=c,pictures=len(fr),sizes=SIZES,film=row(lambda k: f'{D}u/{k:05d}.jpg'),looks={}); print('film',r['film'])
    for l in looks: q=r['looks'][l]=dict(painted=row(lambda k: f"{F}{l}/{k:05d}.png",box),page=row(lambda k: f'{P}/{l}-{k:05d}.jpg')); print(l,q)
    json.dump(r,open(out,'w'),indent=1)
