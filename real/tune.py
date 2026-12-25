"""Fine correction of the depth pictures: the small error at measured points that are visible is spread smoothly over the picture.
python tune.py <clip>   (after depth.py; changes depth/*.npz once)"""
import sys, json, numpy as np, cv2
from concurrent.futures import ThreadPoolExecutor
from common import *
c=sys.argv[1]; D=WORK+c+'/'; z=np.load(D+'scene.npz'); K=z['keys']; P=z['points'][(z['track']>=4)&(z['error']<1.2)]; f=z['K'][0,0]
def one(i):
    p=f'{D}depth/{K[i]:05d}.npz'; g=dict(np.load(p)); 
    if 'tuned' in g: return None
    d=g['depth'].astype(np.float32); h,w=d.shape; X=P@z['R'][i].T+z['t'][i]; X=X[(X[:,2]>2)&(X[:,2]<90)]; u=X[:,0]/X[:,2]*f+W/2; v=X[:,1]/X[:,2]*f+H/2; ok=(u>4)&(u<W-4)&(v>4)&(v<760); iu=(u[ok]*w/W).astype(int); iv=(v[ok]*h/H).astype(int); Z=X[ok,2]; free=cv2.imread(f'{D}um/{K[i]:05d}.png',-1)[v[ok].astype(int),u[ok].astype(int)]==0
    r=np.log(d[iv,iu]/Z); g8=free&(np.abs(r)<np.where(Z<30,.12,.18)); before=np.median(np.abs(r[g8])); A=np.zeros((h,w),np.float32); B=np.zeros((h,w),np.float32); np.add.at(A,(iv[g8],iu[g8]),r[g8]); np.add.at(B,(iv[g8],iu[g8]),1); num=np.zeros_like(A); den=np.full_like(A,1e-6)
    # fine where there are many points, coarse elsewhere
    for s,q in ((12,1.),(30,.25),(80,.03)): num+=q*cv2.GaussianBlur(A,(0,0),s)*s*s; den+=q*(cv2.GaussianBlur(B,(0,0),s)*s*s)
    k=num/(den+.02); d2=d*np.exp(-np.clip(k,-.15,.15)); after=np.median(np.abs(np.log(d2[iv,iu]/Z)[g8])); g['depth']=d2.astype(np.float16); g['tuned']=np.array(1); np.savez_compressed(p,**g); return before,after
with ThreadPoolExecutor(10) as ex: r=[x for x in ex.map(one,range(len(K))) if x]
if r: print(c,'typical error at visible points before and after',np.round(np.median(np.array(r),0)*100,2),'%')
