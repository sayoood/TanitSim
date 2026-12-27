"""Imagined points (grow.py) stood for the unseen sides of the houses. Where a clean body stands now (blender/houses.py) they are left out: a limit of 0 means never drawn, pack.py drops them.
python clearhouses.py <clip> <world> <houses.json> [margin=0.9] [way=<yard.npz>] [from=2] [to=115] [wide=26] [all=1]     again: the points of the last run come back first
way: between these places along the street everything beside the houses is modelled too (street3d.py): there all imagined points go, and the flat points of carpet.py, because the clean ground is sharper"""
import sys, os, json, math, numpy as np, torch
from common import *
c,world,hs,*r=sys.argv[1:]; o=dict(margin=.9,way='',to=115.,wide=26.,all=0.,near=1.); o['from']=2.; [o.__setitem__(k,v if k=='way' else float(v)) for k,v in (a.split('=') for a in r)]; f=WORK+c+'/'+world+'/world.pt'; Q=torch.load(f,map_location='cpu',weights_only=False); L=Q['limit']
if Q.get('housed'): w=Q.pop('housed'); L['cone'][w['i']]=w['cone']
P=Q['splats']['means'].numpy(); nf=int(Q['filmed']); n1=len(P)-int(Q.get('carpet',0)); idx=np.arange(nf,n1); X=P[idx]; hit=np.zeros(len(idx),bool); g=o['margin']
for h in json.load(open(hs)):
    d=X[:,:2]-np.array(h['o']); x=d@np.array(h['X']); y=d@np.array(h['Y']); Lx,Ly=h['Lx'],h['Ly']; t=math.tan(math.radians(h['tilt'])); near=(x>-g)&(x<Lx+g)&(y>-g)&(y<Ly+g); u=np.minimum(x,Lx-x); v=np.minimum(y,Ly-y); top=h['eaves']+(np.minimum(u,v) if h.get('roof')=='hip' else u if h['ridge']=='y' else v)*t+g; q=near&(X[:,2]>h['ground']+.45)&(X[:,2]<top); hit|=q; print(h['name'],int(q.sum()),end='  ')
carpet=np.zeros(0,int)
if o['way']:
    from scipy.spatial import cKDTree
    y=np.load(o['way']); wp,wt,ws=y['wp'],y['wt'],y['ws']; tree=cKDTree(wp); zone=L['zone'].numpy()[idx] if 'zone' in L else np.zeros(len(idx))
    def there(p): _,k=tree.query(p[:,:2]); d=p[:,:2]-wp[k]; side=-d[:,0]*wt[k,1]+d[:,1]*wt[k,0]; return (ws[k]>o['from'])&(ws[k]<o['to'])&((np.abs(side)<o['wide'])|(o['from']<0)&(ws[k]<40)&(np.abs(side)<90))
    a=(zone==0)&there(X); print('\nimagined points beside the street',int(a.sum())); hit|=a; carpet=np.arange(n1,len(P)); carpet=carpet[there(P[carpet])]; print('flat points of the road',len(carpet))
if o['all']: hit[:]=True; carpet=np.arange(n1,len(P))   # everything beside the film is modelled: no imagined point is left
    # a filmed point that the film saw from afar only does not come close as a blur: a little nearer than that the body stands there alone (houses.py)
if o['all']:
    C=np.load(WORK+c+'/pose.npz')['C']; from scipy.spatial import cKDTree as KD
    far=KD(C).query(P[:nf])[0]; new=np.where(far>10,far*.95,0.).astype(np.float32); Q['near0']=Q.get('near0',L['near'][:nf].clone()); L['near'][:nf]=torch.maximum(Q['near0'],torch.tensor(new)) if o['near'] else Q['near0']; print('filmed points with a least distance',int((new>0).sum()))
i=idx[hit&(L['cone'][idx].numpy()>0)]; i=np.r_[i,carpet]; Q['housed']=dict(i=torch.tensor(i),cone=L['cone'][i].clone()); L['cone'][i]=0.; torch.save(Q,f+'.new'); os.replace(f+'.new',f); print('\nimagined points replaced by bodies',len(i),'of',len(idx))
