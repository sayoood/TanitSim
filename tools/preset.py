"""Verify the synthetic camera profile against the calibration stored in C1."""
import math

import numpy as np
from scipy.spatial.transform import Rotation


def exact_profile(rows, model):
    if not any(c.get('profile') == 'c1-caltech' for c in rows):
        return None
    config = model.cfg
    if tuple(c['name'] for c in rows) != tuple(config.cameras):
        raise ValueError('Wrong C1 camera order')
    base = Rotation.from_matrix([[0, 0, 1], [-1, 0, 0], [0, -1, 0]])
    baked = model.baked_calib()
    for c, expected in zip(rows, baked):
        if (c.get('profile'), c['width'], c['height'], c['fps'], c['exposure'], c.get('optics'),
            c.get('auto')) != ('c1-caltech', 960, 512, 10, 1, True, False):
            raise ValueError('Bad C1 profile')
        lens = c['distortion']
        if (lens.get('model') != 'brown-conrady' or any(c.get(k, 0)!=0 for k in ('sigma','vignette','noise','veil','cornerK'))
            or not math.isclose(c['fov'],math.degrees(2*math.atan(.5*config.cam_native_w/config.cam_fx)),abs_tol=1.e-10)):
            raise ValueError('Unexpected lens or response')
        cal = c['K']
        sx, sy = config.cam_native_w/c['width'], config.cam_native_h/c['height']
        orient = Rotation.from_euler("ZYX", [-c["yaw"], -c["pitch"], -c["roll"]], degrees=True) * base
        x,y,z,w = orient.as_quat()
        q = np.array([w,x,y,z])
        if q @ expected[-4:] < 0:
            q = -q
        values = [cal[0][0]*sx, cal[1][1]*sy, cal[0][2]*sx, cal[1][2]*sy,
                  lens['k1'],lens['k2'],lens['p1'],lens['p2'],lens['k3'],
                  c['forward']+1.4,-c['right'],c['up'],*q]
        if (not np.allclose(values,expected,rtol=0,atol=1.e-10) or
            not np.array_equal([cal[0][1],cal[1][0],*cal[2]],[0,0,0,0,1])):
            raise ValueError('Camera does not match the stored C1 calibration')
    # Select the identical representation, including quaternion signs.
    return baked
