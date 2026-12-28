"""Takes ribs out of the painted road: every film picture left its last rows, a little darker, one step of the drive (.3 to 1.5 m) after the other.
python ribs.py <folder with full/yard-<n>.png, yard.npz>    (after yardfill.py, before street3d.py; run it once per yardfill)
Only what is wide across the street (over .3 m) and short along it (under 2 m) goes. Grain, painted lines, manholes, kerbs and patches stay."""
import sys, os, glob, numpy as np, cv2
def ribs(img,road,dot,across=.3,short=.05,long=1.1,most=16.):
    """img: d down, s to the right, 0-255; road: where asphalt is. Gives the picture without ribs"""
    im=img.astype(np.float32); g=lambda a,s,d: cv2.GaussianBlur(a,(0,0),sigmaX=max(s/dot,.3),sigmaY=max(d/dot,.3),borderType=cv2.BORDER_REFLECT)
    grey=im.mean(2); base=cv2.resize(cv2.medianBlur(cv2.resize(np.where(road,grey,np.median(grey[road])).astype(np.uint8),None,fx=.2,fy=.2,interpolation=cv2.INTER_AREA),25),im.shape[1::-1]).astype(np.float32); colour=im.max(2)-im.min(2)
    # tar only: near the usual brightness and nearly grey; a little away from everything else
    tar=road&(np.abs(g(grey,.03,.03)-base)<22)&(g(colour,.06,.06)<40); w=(cv2.erode(tar.astype(np.uint8),np.ones((3,3),np.uint8))>0).astype(np.float32); W=w[...,None]
    fine=g(im*W,short,across)/np.maximum(g(w,short,across),1e-3)[...,None]; wide=g(im*W,long,across)/np.maximum(g(w,long,across),1e-3)[...,None]; d=np.clip(fine-wide,-most,most)
    # near an edge of the tar the means know too little
    sure=np.clip(g(w,short,across)*2-.6,0,1); return np.clip(im-d*(g(tar.astype(np.float32),.04,.04)*sure)[...,None],0,255)
if __name__=='__main__':
    B=sys.argv[1]+'/'; files=sorted(glob.glob(B+'full/yard-*.png'),key=lambda f:int(f.split('-')[-1][:-4])); P=[cv2.imread(f) for f in files]; q=np.load(B+'yard.npz'); img=np.concatenate(P,1); r=q['road'].astype(np.uint8)
    road=cv2.resize(r.T[::-1],img.shape[1::-1],interpolation=cv2.INTER_NEAREST)>0; dot=float(np.load(B+'yard-raw.npz')['dot']); out=ribs(ribs(img,road,dot),road,dot,across=.12,short=.03,long=.5); x=0   # wide ribs, then their thin slanted edges
    for f,p in zip(files,P): cv2.imwrite(f,np.round(out[:,x:x+p.shape[1]]).astype(np.uint8)); x+=p.shape[1]
    print('road',round(float(road.mean()),3),'mean change on the road',round(float(np.abs(out-img)[road].mean()),2),'most',round(float(np.abs(out-img).max()),1))
