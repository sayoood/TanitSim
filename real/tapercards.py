"""Plants are cut out of pictures. Where a branch goes on beyond the border of its picture, the card ends with a straight vertical cut. Here such branches get thinner towards the border and end in a point.
python tapercards.py <folder with houses.bin> [look]   changes the pictures with the gaps (houses-<n>a.png); look: only prints"""
import sys, json, struct, numpy as np, cv2, collections
from scipy.ndimage import distance_transform_edt, label
F=sys.argv[1]+'/'; raw=open(F+'houses.bin','rb').read(); l=struct.unpack_from('<I',raw,4)[0]; h=json.loads(raw[8:8+l]); at=8+l; at+=(4-at%4)%4; n=h['corners']; size=h['page']
U=np.frombuffer(raw,'<f4',3*n,at+12*n).reshape(-1,3); C=np.frombuffer(raw,'<f4',2*n,at+24*n+4*n*3).reshape(-1,2); I=np.frombuffer(raw,'<u4',3*h['triangles'],at+24*n+12*n+8*n+4*n).reshape(-1,3)
card=np.abs(C[I]).max((1,2))>1e-4; T=U[I[card]]; rect=collections.Counter()
pair=T.reshape(-1,3,3); key=[(int(round(t[0,2])),)+tuple(np.round(np.r_[t[:,:2].min(0),t[:,:2].max(0)]*size).astype(int)) for t in pair]
for k in key: rect[k]+=1
print('pictures of plants',len(rect)); page={}
for (g,x0,y0,x1,y1),c in rect.items():
    if not h['holes'][g] or x1-x0<30 or y1-y0<30: continue
    if g not in page: page[g]=[cv2.imread(F+h['holes'][g],cv2.IMREAD_UNCHANGED),0]
    a=page[g][0]; assert a.ndim==2; q=a[y0:y1,x0:x1].copy(); H,W=q.shape; done=[]
    for side in (0,1):
        p=(q if side==0 else q[:,::-1]).copy(); on=(p[:,1:4].max(1)>150); lab,k=label(on)
        for r in range(1,k+1):
            rows=np.where(lab==r)[0]
            if len(rows)<H*.012 or len(rows)>H*.2 or rows.max()>H*.9: continue   # a twig, a hedge that fills its picture, the ground
            reach=int(W*.17); s=p>110; thick=distance_transform_edt(np.pad(s,((0,0),(8,0)),mode='edge'))[:,8:]; core=thick>max(2,len(rows)*.16); part,_=label(core); ids=np.unique(part[rows,1:6]); ids=ids[ids>0]
            if not len(ids): continue
            mass=np.isin(part,ids); mass[:,reach:]=False; top=thick[mass].max(); near=distance_transform_edt(~mass)<=top+2; d=np.arange(W)[None]+.5; need=np.clip(1-d/reach,0,1)*(top+1.5); keep=np.clip(thick-need+.8,0,1); keep=np.where(d<2.5,0,keep); soft=np.minimum(cv2.dilate(keep.astype(np.float32),np.ones((3,3))),1); band=near&(np.broadcast_to(d,q.shape)<reach)
            p=np.where(band,p*np.where(s,keep,soft),p); 
            zone=cv2.dilate(band.astype(np.uint8),np.ones((31,31)))>0; zone[:,int(reach*1.2):]=False; bits,nb=label(p>25); size=np.bincount(bits.ravel(),minlength=nb+1); drop=np.isin(bits,[i for i in np.unique(bits[zone]) if i and size[i]<H*W*.0012 and (bits==i)[zone].sum()>.6*size[i]]); p=np.where(drop,0,p)   # loose bits around it
            done.append((side,int(rows.min()),len(rows)))
        q=p if side==0 else p[:,::-1]
    if done:
        print('page',g,'at',(int(x0),int(y0)),'size',(W,H),'used',c,'branches (side, row, dots)',done); a[y0:y1,x0:x1]=q.astype(np.uint8); page[g][1]=len(sys.argv)<3
for g,(a,ch) in page.items():
    if ch: cv2.imwrite(F+h['holes'][g],a,[cv2.IMWRITE_PNG_COMPRESSION,9]); print('written',h['holes'][g])
