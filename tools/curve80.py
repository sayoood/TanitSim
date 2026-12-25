"""Curvature fit to the original winning trajectory. No outside predictions."""
import math


def fit(path, speed, wheelbase, fallback):
    # Fit the curvature of an arc tangent to the vehicle at the rear axle.
    # A Cartesian observation satisfies 2*y = k*(x*x+y*y).
    distance = min(16., 9. + .55 * speed)
    a = b = 0.
    for x, y, _ in path:
        length = math.hypot(x, y)
        if x <= 0. or length < 3.5:
            continue
        w = math.exp(-.5*((length-distance)/2.5)**2)
        a += w*2.*y/(length*length)
        b += w
    if b < .1:
        return fallback
    cap = min(.50, math.atan2(3.2*wheelbase, max(1.,speed**2))/.57)
    return max(-cap, min(cap, -math.atan(wheelbase*a/b)/.57))
