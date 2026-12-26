"""Brightness and colour of the phone, per picture: film = drawing x gain + offset, for each colour, in closed form (robust fit). Shared by train.py, baseline.py and bench.py, so that every method gets the same.
Learned by Adam, as is usual, these numbers shook by 9 steps of 255 from picture to picture: its momentum also moves all pictures that are not looked at."""
import torch, torch.nn.functional as F
def fit(base,film,free):
    """base, film: (h,w,3); free: (h,w) pixels that count. Returns log gain and offset (6), or None"""
    small=lambda x: F.avg_pool2d(x.permute(2,0,1)[None],8)[0].flatten(1); x,y=small(base),small(film); ok=(small(free[...,None].float())[0]>.99)&((x-y).abs().amax(0)<.25)
    if ok.sum()<500: return None
    x,y=x[:,ok].double(),y[:,ok].double(); k=.004*x.shape[1]; w=torch.ones_like(x)
    for _ in range(8):
        a=(w*x*x).sum(1)+k; b=(w*x).sum(1); c=w.sum(1)+k; p=(w*x*y).sum(1)+k; q=(w*y).sum(1); d=a*c-b*b; g=(p*c-q*b)/d; l=(a*q-b*p)/d; w=1/((y-g[:,None]*x-l[:,None]).abs()/.02).clamp(min=1)
    return torch.cat([g.clamp(min=.2).log(),l]).float()
def smooth(look,used,soft=1.):
    """a phone does not jump; pictures that were not used get the values of their neighbours"""
    n=len(look); at=torch.tensor(used,device=look.device).float(); d=(torch.arange(n,device=look.device).float()[:,None]-at[None])/soft; d=d-0; k=torch.exp(-.5*d**2); far=k.sum(1)<1e-6; k[far]=(d[far].abs()==d[far].abs().amin(1,keepdim=True)).float(); return (k/k.sum(1,keepdim=True))@look[used]
