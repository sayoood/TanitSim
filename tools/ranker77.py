"""Experimental reranking of the model's own paths with a localized route.
The network is unchanged. No object, road-edge or signal states are used.
"""
import numpy as np
from horizon77 import command


def route_rank(raw, winner, vx, base, nav):
    points=np.array(nav['routeAhead'],dtype=np.float64)
    if points.shape!=(29,2) or not np.isfinite(points).all() or abs(points).max()>48:
        raise ValueError('Expected finite forward route in rear-axle coordinates')
    # Evaluate each path at the distance used for steering. The corresponding
    # map target is measured from the vehicle centre, then expressed at the axle.
    horizon=min(12.,max(3.5,3.5+.5*vx))
    at=(horizon-float(nav['rear']))*2.
    if not 0<=at<28:
        raise ValueError('Invalid rear offset')
    ref=points[int(at)]+(at%1)*(points[int(at)+1]-points[int(at)])
    paths=raw[:,:60].reshape(-1,20,3).astype(np.float64)
    prob=1/(1+np.exp(-raw[:,60:].astype(np.float64)))
    rank=prob[:,0]*prob[:,1]*(5*prob[:,2]+5*prob[:,3]+2*prob[:,4])/12*prob[:,5]
    xy=np.pad(paths[:,:,:2],((0,0),(1,0),(0,0)))
    s=np.pad(np.cumsum(np.linalg.norm(np.diff(xy,axis=1),axis=2),axis=1),((0,0),(1,0)))
    j=np.arange(len(paths))
    k=np.clip((s<horizon).sum(axis=1),1,20)
    a=np.clip((horizon-s[j,k-1])/np.maximum(1e-8,s[j,k]-s[j,k-1]),0.,1.)
    pos=xy[j,k-1]+a[:,None]*(xy[j,k]-xy[j,k-1])
    err=np.linalg.norm(pos-ref,axis=1)
    # Reject alternatives with poor individual safety heads or too little
    # path support. Keep the original ranking when the model wants to stop.
    valid=(rank>=.88*rank[winner])&(prob[:,0]>=prob[winner,0]-.045)&(prob[:,3]>=prob[winner,3]-.10)
    valid&=(prob[:,1]>=prob[winner,1]-.03)&(prob[:,5]>=prob[winner,5]-.04)&(s[:,-1]>=horizon)&(pos[:,0]>0)
    valid[winner]=True
    value=np.where(valid,rank-.65*err,-np.inf)
    pick=int(np.argmax(value)) if s[winner,-1]>=horizon else winner
    act=command(paths[pick],vx,base)
    return dict(index=pick,predicted_score=float(rank[pick]),ddc=float(prob[pick,5]),trajectory=paths[pick].tolist()),act,dict(
        valid=int(valid.sum()),before=float(err[winner]),after=float(err[pick]),reference=ref.tolist())


def intervene(nav, request, vx, base):
    """Single-path route assistance when anticipated lateral miss exceeds 18 cm."""
    from math import atan2, tan
    L = min(12., max(3.5, 3.5+.5*vx))
    at = (L-float(nav['rear']))*2.
    points = np.asarray(nav['routeAhead'],dtype=np.float64)
    if points.shape!=(29,2) or not np.isfinite(points).all() or abs(points).max()>48 or not 0<=at<28:
        raise ValueError('Invalid localized route')
    x,y=points[int(at)]+(at%1)*(points[int(at)+1]-points[int(at)])
    # For pure pursuit, the circle through the target obeys
    # y = -tan(wheelAngle) * chord^2 / (2 * wheelbase).
    miss=float(y+tan(request*.57)*(x*x+y*y)/(2*base))
    center=max(-.78,min(.78,-atan2(2*base*y,x*x+y*y)/.57))
    corrected=center if abs(miss)>.18 and x>0 else request
    return corrected,dict(requested=request,center=center,miss=miss,reference=[float(x),float(y)])


def smooth(nav,request,vx,base,tire):
    """Retain the C1 winner, constrain steering about the map and bound the slew."""
    _,metrics=intervene(nav,request,vx,base)
    center=metrics['center']
    desired=max(center-.012,min(center+.012,request))
    # Limit the steering contribution to the change in lateral acceleration.
    # This approximation uses fixed speed over one 100 ms model step.
    change=min(.075,.1*1.1*base/(.57*max(1.,vx*vx)))
    prior=-tire/.57
    steer=max(prior-change,min(prior+change,desired))
    return max(-.78,min(.78,steer)),metrics
