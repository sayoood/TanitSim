"""TanitRLGym hall 5: how far can the robot turn a steering wheel of a given size, tilt and place without letting go?

  python gym/tools/truck-reach.py --robots <unitree_ros/robots> --h1 <g1.json> [--out reach.json] [--jobs 6]

Same inverse kinematics as wheel_table() in gym/model/car_plan.py (hands fixed to the rim, arms clear of chest, legs and column), but for any wheel.
An angle counts as reached when both palms are within 4 mm of their place on the rim, turned by less than 10 degrees, and nothing is closer than allowed by more than 3 mm."""
import argparse, itertools, json, os, sys, numpy as np, mujoco
from multiprocessing import Pool
sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'model'))
import build_model as H1, car_rig as C
from scipy.optimize import least_squares
ARM = ('shoulder_pitch', 'shoulder_roll', 'shoulder_yaw', 'elbow', 'wrist_roll', 'wrist_pitch', 'wrist_yaw')
PALM, TURNED, CLOSE = .004, np.deg2rad(10), .003
_m = {}

def sweep(robots, h1, R, tilt, centre, step=5., most=200.):
    """postures of both arms from 0 to +-most degrees. centre: middle of the wheel in the frame of the car (metres). Returns {degrees: (14 angles, palm error m, turn error rad, overlap m)}"""
    if 'm' not in _m: _m['m'] = C.build(robots).compile()
    m = _m['m']; d = mujoco.MjData(m); _, qs = C.seated(h1); W = H1.Ry(tilt); wc = np.array(centre, float)
    jn = [m.joint(j).name for j in range(1, m.njnt) if m.joint(j).name != 'door']; d.qpos[:3] = [0, 0, H1.PELVIS_Z+C.LIFT]; d.qpos[3:7] = C.quat(H1.Ry(-C.RECL)); d.qpos[7:50] = qs[6:49]
    S = C.spheres(); ids = np.array([m.body(s[0]).id for s in S]); off = np.array([s[1] for s in S]); rad = np.array([s[2] for s in S]); grp = np.array([s[3] for s in S])
    PR = np.array([p for p in C.pairs(S) if grp[p[0]] in (0, 1, 11, 12) or grp[p[1]] in (0, 1, 11, 12)])
    hand = [(m.body(f'{s}_wrist_yaw_link').id, [7+jn.index(f'{s}_{a}_joint') for a in ARM], np.array([.106, -.038*k, 0]), k) for s, k in (('left', 1), ('right', -1))]
    I = hand[0][1]+hand[1][1]; lim = np.concatenate([[m.jnt_range[m.joint(f'{s}_{a}_joint').id] for a in ARM] for s in ('left', 'right')]); lo, hi = lim[:, 0]+.03, lim[:, 1]-.03; x0 = d.qpos[I].copy()
    ax = W@np.array([1., 0, 0]); column = (wc+ax*.05, wc+ax*.26)
    def overlap():
        c = d.xpos[ids]+np.einsum('nij,nj->ni', d.xmat[ids].reshape(-1, 3, 3), off); r = [np.maximum(0, rad[PR[:, 0]]+rad[PR[:, 1]]+.006-np.linalg.norm(c[PR[:, 0]]-c[PR[:, 1]], axis=1))]
        arm = grp > 10; e = c[arm]-column[0]; t = np.clip(e@ax, 0, .21); r.append(np.maximum(0, rad[arm]+.037+.004-np.linalg.norm(e-t[:, None]*ax, axis=1))); return np.concatenate(r)
    def place(k, t):                       # palm and direction of the closed fingers on the rim: nine and three o'clock, 8 degrees up, as in hall 1
        a = (H1.GRIP_ANGLE if k > 0 else np.pi-H1.GRIP_ANGLE)+t; return wc+W@np.array([0, np.cos(a), np.sin(a)])*R, W@np.array([0, -np.sin(a), np.cos(a)])*k
    def errors(z, t):
        d.qpos[I] = z; mujoco.mj_kinematics(m, d); r, e_ = [], []
        for b, _, g, k in hand: X = d.xmat[b].reshape(3, 3); p, u = place(k, t); e = p-(d.xpos[b]+X@g); a = np.cross(X[:, 2], u); r += [e*60, a*2, [.15*(1-X[:, 0]@ax)]]; e_.append((np.linalg.norm(e), np.linalg.norm(a)))
        return r, e_
    out = {}
    def fit(t, x, x1, weight):
        def f(z): r, _ = errors(z, t); return np.concatenate(r+[overlap()*40, (z-2*x+x1)*weight, (z-x0)*.015])
        z = least_squares(f, np.clip(2*x-x1, lo+1e-3, hi-1e-3), bounds=(lo, hi)).x; _, e = errors(z, t); return z, max(e[0][0], e[1][0]), max(e[0][1], e[1][1]), float(overlap().max())
    first = fit(0., x0, x0, .05); out[0.] = first
    for sg in (1, -1):
        x = x1 = first[0]
        for n in range(1, int(most/step)+1): q = fit(np.deg2rad(n*step*sg), x, x1, .25); out[n*step*sg] = q; x1, x = x, q[0]
    return out
def good(q): return q[1] < PALM and q[2] < TURNED and q[3] < CLOSE
def reach(table, step=5.):
    """largest angle to both sides that is reached without a gap, degrees"""
    side = []
    for sg in (1, -1):
        n = 0
        while n*step*sg in table and good(table[n*step*sg]): n += 1
        side.append((n-1)*step)
    return min(side), side
def job(a):
    robots, h1, R, tilt, c = a; t = sweep(robots, h1, R, np.deg2rad(tilt), c); r, s = reach(t); return dict(R=R, tilt=tilt, centre=[round(float(x), 3) for x in c], reach=r, sides=s, palm0=round(t[0.][1]*1000, 1))
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--h1', required=True); ap.add_argument('--out'); ap.add_argument('--jobs', type=int, default=6); ap.add_argument('--R', default='.135,.1605,.180'); ap.add_argument('--tilt', default='14,28,42'); ap.add_argument('--dx', default='-.06,-.02'); ap.add_argument('--dz', default='-.02,.03'); A = ap.parse_args()
    n = lambda s: [float(x) for x in s.split(',')]; todo = [(A.robots, A.h1, .135, 14., tuple(C.WHEEL_C))]+[(A.robots, A.h1, R, t, tuple(C.WHEEL_C+[x, 0, z])) for R, t, x, z in itertools.product(n(A.R), n(A.tilt), n(A.dx), n(A.dz))]
    with Pool(A.jobs) as p: res = p.map(job, todo, chunksize=1)
    print('wheel of the car: %(reach).0f degrees (left %(sides)s)' % res[0])
    for R, t in itertools.product(n(A.R), n(A.tilt)):
        q = sorted((r for r in res[1:] if r['R'] == R and r['tilt'] == t), key=lambda r: -r['reach']); print('rim %.0f mm outside, tilt %2.0f: best %3.0f degrees at %s | others %s' % (2000*(R+.015), t, q[0]['reach'], q[0]['centre'], [r['reach'] for r in q[1:]]))
    if A.out: json.dump(res, open(A.out, 'w'), indent=1)
