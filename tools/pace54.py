"""Isolated test bridge for trip-refe --pace54. Does not change the standard launcher."""
from pathlib import Path
import math
import runpy


def preview(path, speed, control):
    """Accelerate only with forward support and continuing progress through 3 s."""
    x0, y0 = path[0][:2]
    x2, y2 = path[2][:2]
    v04 = math.hypot(x2-x0, y2-y0)/.4
    if (control['brake'] > 0 or x2 <= x0 or v04 <= max(.05, speed)
            or path[14][0] <= path[9][0]+speed or speed >= 32):
        return control
    # Fit x(t)=v*t+a*t^2/2 at t=2. Blend only positive acceleration requests.
    a = max(0., min(2.1, .9*(.5*path[9][0]-speed)))
    if a <= 0:
        return control
    force = .13+.00115*speed*abs(speed)+a
    return dict(control, throttle=max(control['throttle'], min(1.,force/4.3)))


if __name__ == '__main__':
    import refe
    finish = refe.finish

    def preview_finish(traj, score, vx, *args, **kwargs):
        kwargs['tracker'] = 'arc-ddc-v1'
        u = finish(traj, score, vx, *args, **kwargs)
        p = u['plan']
        if p.get('tracker') != 'arc-ddc-v1':
            raise ValueError('This test requires the feedback tracker')
        p['accelerator'] = 'forward-fit-2s-v1'
        return preview(p['trajectory'], vx, u)

    refe.finish = preview_finish
    runpy.run_path(str(Path(__file__).with_name('bridge.py')), run_name='__main__')
