"""Plants on a plain magenta picture -> colour and open places (alpha), in the colours of the film.
python keyplants.py <folder cut/> <name:seed,name:seed,...>   reads <name>-<seed>.png and <name>-film.png, writes <name>.png (BGRA, cut to the plant)"""
import sys, numpy as np, cv2
from scipy.ndimage import distance_transform_edt
D=sys.argv[1]+'/'
for q in sys.argv[2].split(','):
    n,s=q.split(':'); a=cv2.imread(f'{D}{n}-{s}.png').astype(np.float32)/255; b=np.r_[a[:6].reshape(-1,3),a[:,:6].reshape(-1,3),a[:,-6:].reshape(-1,3)]; bg=np.median(b,0)
    # how magenta: red far above green. The background changes slowly in brightness, a plant has nearly equal red and green
    m=a[...,2]-a[...,1]; mb=cv2.GaussianBlur(np.where(m>.6*(bg[2]-bg[1]),m,0),(0,0),25)/np.maximum(cv2.GaussianBlur((m>.6*(bg[2]-bg[1])).astype(np.float32),(0,0),25),1e-3); mb=np.maximum(mb,.55*(bg[2]-bg[1])); al=np.clip(1-(m-.04)/np.maximum(mb-.06,.1),0,1); al=np.clip((al-.08)/.80,0,1)
    back=np.where((al<.05)[...,None],a,0); w=(al<.05).astype(np.float32); back=cv2.GaussianBlur(back,(0,0),12)/np.maximum(cv2.GaussianBlur(w,(0,0),12),1e-3)[...,None]; back=np.where(back.sum(-1,keepdims=True)<.05,bg,back); c=np.clip((a-back*(1-al[...,None]))/np.maximum(al,.15)[...,None],0,1); over=np.maximum(c[...,2]-np.maximum(c[...,1],0)-.05,0); c[...,2]-=over; c[...,0]-=np.maximum(c[...,0]-c[...,1]-.10,0)
    solid=al>.75; ix=distance_transform_edt(~solid,return_distances=False,return_indices=True); near=cv2.GaussianBlur(c[ix[0],ix[1]],(0,0),1.5); k=np.clip((al-.35)/.5,0,1)[...,None]; c=c*k+near*(1-k)
    f=cv2.imread(f'{D}{n}-film.png').astype(np.float32)/255; L=lambda x: cv2.cvtColor(x.astype(np.float32),cv2.COLOR_BGR2LAB); lc=L(c); g=L(f); h,w_=f.shape[:2]; mid=g[int(.15*h):int(.75*h),int(.25*w_):int(.75*w_)].reshape(-1,3); own=lc[solid]; lo,hi=np.quantile(mid,[.1,.9],0); a0,a1=np.quantile(own,[.1,.9],0); gain=np.clip((hi-lo)/np.maximum(a1-a0,1),.55,1.1); t=(lc-(a0+a1)/2)*gain+(lo+hi)/2; t[...,1:]=.35*lc[...,1:]*.6+.65*t[...,1:]; c=np.clip(cv2.cvtColor(t.astype(np.float32),cv2.COLOR_LAB2BGR),0,1)
    ys,xs=np.nonzero(al>.4); y0,y1,x0,x1=max(ys.min()-4,0),np.quantile(ys,.9995).astype(int)+3,max(xs.min()-4,0),xs.max()+5; o=np.dstack([c,al])[y0:y1,x0:x1]; k=min(1.,620/max(o.shape[:2])); o=cv2.resize(o,None,fx=k,fy=k,interpolation=cv2.INTER_AREA) if k<1 else o; cv2.imwrite(f'{D}{n}.png',(np.clip(o,0,1)*255).astype(np.uint8)); print(n,o.shape[:2])
