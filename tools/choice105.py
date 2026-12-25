"""Experimental route-assisted selection from the 64 unaltered C1 paths."""
import torch
import numpy as np
from tracking import rank, pursue


def choose(outputs, path, original, ego):
    trajectories, logits = outputs
    prob = logits[0].float().sigmoid()
    score = rank(prob,True).cpu().numpy()
    candidates = trajectories[0].float().cpu().numpy()
    points = np.asarray(path,np.float32)
    assert points.ndim == 2 and points.shape[1] == 2 and 2 <= len(points) <= 68
    assert np.isfinite(points).all() and np.isfinite(score).all() and np.isfinite(candidates).all()
    assert candidates.shape == (64,20,3) and np.argmax(score) == original
    # Match the first 2 s densely. Beyond that point a change in speed
    # affects the reachable distance, so compare lateral fit by arc, not time.
    start=points[:-1]
    delta=np.diff(points,axis=0)
    lengths=np.linalg.norm(delta,axis=1)
    d=candidates[:,:,None,:2]-start
    u=np.clip((d*delta).sum(-1)/np.maximum(lengths**2,1e-6),0,1)
    x=d-u[:,:,:,None]*delta
    err=np.sqrt((x*x).sum(-1).min(-1))
    # Smooth bounded loss; a large miss at t=4 must not swamp the first turn.
    robust=np.sqrt(.16+err**2)-.4
    cost=.45*robust[:,:5].mean(1)+.35*robust[:,5:10].mean(1)+.2*robust[:,10:].mean(1)
    # Candidates with low predicted collision or direction compliance
    # cannot gain admission from route alignment alone.
    p=prob.cpu().numpy()
    allowed=(score>=score[original]-.18)&(p[:,0]>=min(p[original,0],.85))&(p[:,5]>=min(p[original,5],.8))
    allowed[original]=True
    value=np.where(allowed,score-.21*cost,-np.inf)
    winner=int(np.argmax(value))
    path=candidates[winner]
    return dict(original=original,selected=winner,score=float(score[winner]),ddc=float(p[winner,5]),
                route_cost=float(cost[winner]),original_cost=float(cost[original]),
                controls=pursue(path,ego['vx'],ego['wheelbase_m']),trajectory=path.tolist())
