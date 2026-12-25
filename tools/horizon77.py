"""Experimental propulsive feedforward from the selected C1 path only."""
import math
from tracking import pursue


def command(path, vx, base):
    raw = pursue(path,vx,base)
    # A shorter segment can imply crawling while the predicted continuation
    # already accelerates. Require consistent forward motion in two windows.
    x = [float(p[0]) for p in path]
    a = min(1.25, 2*(x[11]-2.4*vx)/2.4**2, 2*(x[15]-3.2*vx)/3.2**2)
    if (raw['brake'] > 0 or a <= 0 or vx >= 8 or x[2]-x[0] <= .01
            or min(x[i]-x[i-1] for i in range(3,16)) <= 0
            or x[15]-x[11] < .8*vx or not math.isfinite(a)):
        return raw
    throttle = min(1.,(.13+.00115*vx*abs(vx)+a)/4.3)
    return dict(raw,throttle=max(raw['throttle'],throttle))


def yaw_command(path, vx, base):
    """Use only the winning C1 trajectory, including its predicted headings."""
    from statistics import median
    act = command(path,vx,base)
    # A constant-curvature circular arc gives yaw / chord ≈ curvature.
    # Average robustly over several predictions and reject short chords.
    samples = []
    for x,y,h in path[4:]:
        dist=math.hypot(x,y)
        if x>0 and dist>=3.5:
            samples.append(-math.atan2(2*base*math.sin(h/2),dist)/.57)
        if len(samples)==7:
            break
    if len(samples)>=3:
        limit=min(.50,math.atan2(3.2*base,max(1.,vx*vx))/.57)
        act['steer']=max(-limit,min(limit,median(samples)))
    return act
