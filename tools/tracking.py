"""Per-observation C1 feedback for the simulator. No map, signal or actor data."""
import math

TRACKER = "arc-ddc-v2"
LEGACY = "arc-ddc-v1"


def clamp(x, low, high):
    return min(high, max(low, x))


def feedback(ego):
    return 'tire_steering_angle' in ego


def kinematics(ego):
    vx, vy = ego['vx'], ego['vy']
    ax, steer = ego['ax'], ego.get('tire_steering_angle', 0.)
    values = [vx, vy, ax, ego['ay'], 10*ego['yaw_rate'], steer, math.hypot(vx, vy)]
    if not all(map(math.isfinite, values)) or abs(steer) > .571:
        raise ValueError('Invalid C1 dynamics')
    if feedback(ego):
        values[2] = clamp(ax, -3.5, 2.5)
    return values


def rank(p, enabled):
    # Preserve the legacy operation order for previous C1 captures.
    value = p[:, 0]*p[:, 1]*(5*p[:, 2]+5*p[:, 3]+2*p[:, 4])/12
    if not enabled:
        return value
    if p.shape[-1] != 6:
        raise ValueError('Expected C1 direction score')
    return value * p[:, 5]


def pursue(path, speed, wheelbase, *, tracker=TRACKER):
    # Rear-axle reference. C1 XY axes are forward and left, at 0.2 s intervals.
    target = clamp(3.5 + .5 * speed, 3.5, 12.)
    x = y = total = 0.
    for point in path:
        dx, dy = float(point[0])-x, float(point[1])-y
        step = math.hypot(dx, dy)
        if step + total >= target:
            t = (target-total)/step
            x, y = x + t*dx, y + t*dy
            break
        total += step
        x, y = float(point[0]), float(point[1])
    radius = math.hypot(x, y)
    weight = clamp((radius-1.5)/2., 0., 1.)
    weight *= weight*(3.-2.*weight)
    steer = 0. if x <= 0. or radius <= 1.5 else weight*clamp(
        -math.atan2(2*wheelbase*y, x*x+y*y)/.57, -.78, .78)

    # Speed centered at 0.4 s. The simulator removes 0.13 + 0.00115*v²
    # m/s² before applying longitudinal control. Compensate that loss once.
    dx = float(path[2][0])-float(path[0][0])
    dy = float(path[2][1])-float(path[0][1])
    if tracker == LEGACY:
        desired = min(32., math.hypot(dx,dy)/.4) if dx > 0 else 0.
        resistance = float(desired > .05)
    elif tracker == TRACKER:
        # A lateral wobble at rest cannot justify forward acceleration.
        # Ignore the first 2 mm of forward support in the upper bound.
        # Once the bound exceeds the chord the measured speed is unchanged.
        desired = min(32., math.hypot(dx,dy)/.4, 2.*max(0.,dx-.002)/.4)
        w = clamp((desired-.025)/.05, 0., 1.)
        resistance = w*w*(3.-2.*w)
    else:
        raise ValueError("Unrecognized feedback controller")
    error = desired-speed
    force = error*(2.25 if error > 0 else 1.9)
    force += resistance*(.13+.00115*speed*abs(speed))
    return dict(steer=steer, throttle=clamp(force/4.3,0.,1.), brake=clamp(-force/9.5,0.,1.))

