"""How real do pictures look for which no true picture exists? Compares sets of pictures with the film: KID and FID with the usual Inception network, and
how well a detector that never saw our data finds the same road users.
python side.py <clip> <out.json> <weights of the Inception network> <name=folder> [name=folder ...]
The film set: all used film pictures, cut to the part above the bonnet; our sets are cut in the same way."""
import sys, os, json, glob, numpy as np, torch, cv2, torchvision, torch.nn.functional as F
from common import *
c,out,weights,*sets=sys.argv[1:]; dev='cuda'; D=WORK+c+'/'; cut=(slice(0,750),slice(0,1920))
def network():
    """the Inception network of the FID papers (weights: pytorch-fid)"""
    from torchvision.models.inception import InceptionA,InceptionC,InceptionE,inception_v3
    class A(InceptionA):
        def forward(s,x): b=s.branch5x5_2(s.branch5x5_1(x)); d=s.branch3x3dbl_3(s.branch3x3dbl_2(s.branch3x3dbl_1(x))); return torch.cat([s.branch1x1(x),b,d,s.branch_pool(F.avg_pool2d(x,3,1,1,count_include_pad=False))],1)
    class C(InceptionC):
        def forward(s,x):
            b=s.branch7x7_3(s.branch7x7_2(s.branch7x7_1(x))); d=x
            for m in (s.branch7x7dbl_1,s.branch7x7dbl_2,s.branch7x7dbl_3,s.branch7x7dbl_4,s.branch7x7dbl_5): d=m(d)
            return torch.cat([s.branch1x1(x),b,d,s.branch_pool(F.avg_pool2d(x,3,1,1,count_include_pad=False))],1)
    class E(InceptionE):
        def __init__(s,ch,largest): super().__init__(ch); s.largest=largest
        def forward(s,x): b=s.branch3x3_1(x); b=torch.cat([s.branch3x3_2a(b),s.branch3x3_2b(b)],1); d=s.branch3x3dbl_2(s.branch3x3dbl_1(x)); d=torch.cat([s.branch3x3dbl_3a(d),s.branch3x3dbl_3b(d)],1); p=F.max_pool2d(x,3,1,1) if s.largest else F.avg_pool2d(x,3,1,1,count_include_pad=False); return torch.cat([s.branch1x1(x),b,d,s.branch_pool(p)],1)
    n=inception_v3(num_classes=1008,aux_logits=False,weights=None,init_weights=False); n.Mixed_5b=A(192,32); n.Mixed_5c=A(256,64); n.Mixed_5d=A(288,64); n.Mixed_6b=C(768,128); n.Mixed_6c=C(768,160); n.Mixed_6d=C(768,160); n.Mixed_6e=C(768,192); n.Mixed_7b=E(1280,False); n.Mixed_7c=E(2048,True); n.load_state_dict(torch.load(weights,map_location='cpu',weights_only=True)); n.fc=torch.nn.Identity(); n.dropout=torch.nn.Identity(); n.transform_input=False; return n.eval().to(dev)
N=network()
@torch.no_grad()
def features(files):
    """two overlapping square-like halves per picture, so that street detail is not lost in 299 pixels"""
    q=[]
    for f in files:
        im=cv2.cvtColor(cv2.imread(f),cv2.COLOR_BGR2RGB)[cut]; im=torch.from_numpy(im).to(dev).permute(2,0,1).float()/255; x=torch.stack([im[:,:,a:a+800] for a in (0,560,1120)]); x=F.interpolate(x,(299,299),mode='bilinear',antialias=True); q.append(N(x*2-1).cpu())
    return torch.cat(q).double().numpy()
def fid(a,b): from_=lambda x:(x.mean(0),np.cov(x,rowvar=False)); (m1,s1),(m2,s2)=from_(a),from_(b); e=np.linalg.eigvals(s1@s2); return float(((m1-m2)**2).sum()+np.trace(s1)+np.trace(s2)-2*np.sqrt(np.maximum(e.real,0)).sum())
def kid(a,b,parts=100,n=100):
    rng=np.random.default_rng(1); k=lambda x,y:(x@y.T/x.shape[1]+1)**3; v=[]
    for _ in range(parts): x=a[rng.choice(len(a),min(n,len(a)),False)]; y=b[rng.choice(len(b),min(n,len(b)),False)]; kx,ky,kc=k(x,x),k(y,y),k(x,y); m,l=len(x),len(y); v.append((kx.sum()-np.trace(kx))/(m*(m-1))+(ky.sum()-np.trace(ky))/(l*(l-1))-2*kc.mean())
    return float(np.mean(v))*1000,float(np.std(v))*1000
keys=np.load(D+'scene.npz')['keys']; film=features([f'{D}u/{k:05d}.jpg' for k in keys]); res=json.load(open(out)) if os.path.exists(out) else {}
# the film against itself: the two halves of the drive in turns of 25 pictures show how large the numbers are for real pictures of the same street
g=np.repeat((np.arange(len(keys))//25)%2,3); res['film against film']=dict(fid=round(fid(film[g==0],film[g==1]),1),kid=round(kid(film[g==0],film[g==1])[0],2),n=len(keys))
for s in sets:
    name,folder=s.split('='); f=features(sorted(glob.glob(folder+'/*.jpg'))); a,b=kid(f,film); res[name]=dict(fid=round(fid(f,film),1),kid=round(a,2),kid_spread=round(b,2),n=len(f)//3); print(c,name,res[name],flush=True)
json.dump(res,open(out,'w'),indent=1); print('film against film',res['film against film'])
