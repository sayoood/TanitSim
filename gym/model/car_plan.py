"""TanitRLGym hall 2: motion plan for getting into the car. Steps, hands, door and seat as key points, joints by inverse kinematics.

  python car_plan.py --robots <robots> --h1 <g1.json> --out <folder> [--n 16] [--png sheet.png]

The plan is quasi static: it knows nothing about forces. It serves the training as a guide (what comes next) and as a store of starting states.
Leaving the car is the same plan backwards. Several plans with other starting places are made (--n)."""
import argparse, json, os, struct, sys, numpy as np, mujoco
from multiprocessing import Pool
import car_rig as C
from build_model import FINGERS
DT = .02
ease = lambda x: (lambda t: t*t*t*(10-15*t+6*t*t))(np.clip(x, 0, 1))
def track(keys):
    """piecewise minimum jerk through (time, value)"""
    T = [k[0] for k in keys]; V = [np.atleast_1d(np.asarray(k[1], float)) for k in keys]
    def f(t):
        if t <= T[0]: return V[0]
        for i in range(len(T)-1):
            if t < T[i+1]: return V[i]+(V[i+1]-V[i])*ease((t-T[i])/(T[i+1]-T[i]))
        return V[-1]
    return f
def Rz(a): c, s = np.cos(a), np.sin(a); return np.array([[c, -s, 0], [s, c, 0], [0, 0, 1]])
def Rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])
def door_point(p, th): """point fixed to the door, given in the closed position"""; h = np.array([*C.HINGE, 0]); return h+Rz(-th)@(np.asarray(p, float)-h)
D = np.deg2rad
prim = {q['name']: q for q in C.RIG}
HANDLE = prim['outer handle']['c']; INNER = (prim['inner handle']['a']+prim['inner handle']['b'])/2; POST = prim['door post']; PO = POST['a']*.80+POST['b']*.20

class Ik:
    def __init__(s, m):
        s.m = m; s.d = mujoco.MjData(m); s.nv = m.nv; s.door = m.joint('door'); s.b = lambda n: m.body(n).id; s.Jp = np.zeros((3, m.nv)); s.Jr = np.zeros((3, m.nv)); s.lo = np.full(m.nq, -9.); s.hi = np.full(m.nq, 9.)
        for j in range(m.njnt):
            if m.jnt_type[j] == 3 and m.jnt_limited[j]: a = m.jnt_qposadr[j]; s.lo[a], s.hi[a] = m.jnt_range[j]+[.02, -.02]
        s.free = np.ones(m.nv, bool); s.free[s.door.dofadr[0]] = False
        for j in range(m.njnt):
            if 'hand_' in m.joint(j).name: s.free[m.jnt_dofadr[j]] = False
    def solve(s, q, door, tasks, post, wpost, iters=8):
        m, d = s.m, s.d; d.qpos[:] = q; d.qpos[s.door.qposadr[0]] = door
        for _ in range(iters):
            mujoco.mj_kinematics(m, d); mujoco.mj_comPos(m, d); H = np.eye(s.nv)*1e-4; g = np.zeros(s.nv)
            for k in tasks:
                for r, J, w in k(m, d, s): W = np.broadcast_to(np.asarray(w, float), r.shape); H += J.T@(W[:, None]*J); g += J.T@(W*r)
            r = post-d.qpos[7:50]; i = np.arange(6, 49); H[i, i] += wpost; g[i] += wpost*r
            f = s.free; dx = np.zeros(s.nv); dx[f] = np.linalg.solve(H[np.ix_(f, f)], g[f]); n = np.abs(dx).max(); dx *= min(1, .35/max(n, 1e-9)); mujoco.mj_integratePos(m, d.qpos, dx, 1.); d.qpos[7:50] = np.clip(d.qpos[7:50], s.lo[7:50], s.hi[7:50])
            if n < 2e-4: break
        mujoco.mj_kinematics(m, d); mujoco.mj_comPos(m, d); return d.qpos.copy()
def rotvec(R):
    w = np.array([R[2, 1]-R[1, 2], R[0, 2]-R[2, 0], R[1, 0]-R[0, 1]])/2; s = np.linalg.norm(w); c = (np.trace(R)-1)/2; return w if s < 1e-8 else w/s*np.arctan2(s, c)
def pos(body, off, target, w):
    def f(m, d, s): b = s.b(body); p = d.xpos[b]+d.xmat[b].reshape(3, 3)@off; mujoco.mj_jac(m, d, s.Jp, None, p, b); return [(target-p, s.Jp.copy(), w)]
    return f
def ori(body, R, w):
    def f(m, d, s): b = s.b(body); mujoco.mj_jacBody(m, d, None, s.Jr, b); return [(rotvec(R@d.xmat[b].reshape(3, 3).T), s.Jr.copy(), w)]
    return f
def axis(body, a, target, w, sign=False):
    """axis a of the body points along target (turn about the axis stays free); sign: either direction"""
    def f(m, d, s): b = s.b(body); v = d.xmat[b].reshape(3, 3)@a; t = target if not sign or v@target > 0 else -target; mujoco.mj_jacBody(m, d, None, s.Jr, b); return [(np.cross(v, t)*(1 if v@t > 0 else 1.5), s.Jr.copy(), w)]
    return f
def com(target, w):
    def f(m, d, s): mujoco.mj_jacSubtreeCom(m, d, s.Jp, 1); return [((target-d.subtree_com[1])[:2], s.Jp[:2].copy(), w)]
    return f
def elbow(k, w):
    """the elbow stays beside the body, never in front of or inside the chest"""
    side = 1 if k == 'L' else -1; e = ('left' if k == 'L' else 'right')+'_elbow_link'
    def f(m, d, s): b, c = s.b(e), s.b('torso_link'); g = d.xpos[c]+d.xmat[c].reshape(3, 3)@np.array([-.03, .20*side, .06]); mujoco.mj_jacBody(m, d, s.Jp, None, b); return [(g-d.xpos[b], s.Jp.copy(), w)]
    return f
SOLE = np.array([.035, 0, -.0354])
class Plan:
    """key points of one way into the car. start: x, y, yaw of the pelvis"""
    def __init__(s, start=(-.62, .98, -45.), seed=0):
        r = np.random.default_rng(seed); s.foot = {}; x, y, a = start; a = D(a); side = lambda k: np.array([-np.sin(a), np.cos(a)])*.105*(1 if k == 'L' else -1)
        # steps: foot, start, end, x, y, yaw (degrees). x, y: point under the ankle
        s.steps = dict(L=[], R=[]); s.first = {k: (*(np.array([x, y])+side(k)), a) for k in 'LR'}
        A = [('L', .50, .95, -.425, .880, -38), ('R', 1.05, 1.50, -.530, .715, -38), ('L', 1.60, 2.05, -.390, .865, -35), ('L', 5.22, 5.58, -.510, .820, -8), ('R', 5.62, 5.98, -.560, .610, -6)]      # the last two: a step back and a turn, so that the elbow has room beside the body when the hand takes the edge of the door
        B = [('R', 6.70, 7.15, -.410, .690, -8), ('L', 7.25, 7.70, -.270, .845, 18), ('R', 7.80, 8.25, -.115, .665, 38), ('L', 8.35, 8.80, -.130, .710, 72), ('R', 8.90, 9.35, .130, .462, 75), ('L', 9.45, 9.85, -.040, .462, 78)]
        for f, t0, t1, px, py, yaw in A+B: s.steps[f].append((t0, t1, px, py, D(yaw)))
        s.T = 18.0; s.sit0, s.sit1 = 10.1, 11.2
        s.door = track([(0, 0), (3.35, 0), (4.75, D(28)), (6.2, D(28)), (7.7, D(52)), (11.6, D(52)), (14.9, D(50)), (16.2, D(1.5)), (16.35, 0)])
        s.lhand = [(0, None), (1.6, None), (2.1, ('handle', .15)), (2.6, ('handle', .06)), (3.0, ('handle', 0)), (4.98, ('handle', 0)), (5.14, ('handle', .08)), (5.62, ('way', (-.37, .87, .94))), (6.15, ('post', .05)), (6.35, ('post', 0)), (8.35, ('post', 0)), (8.6, ('post', .06)), (9.2, None), (13.7, None), (14.35, ('inner', .07)), (14.65, ('inner', 0)), (16.50, ('inner', 0)), (16.72, ('inner', .07)), (17.18, ('wheel', .075)), (17.30, ('wheel', .075)), (17.65, ('wheel', 0)), (18.0, ('wheel', 0))]
        s.rhand = [(0, None), (15.9, None), (16.8, ('wheel', .075)), (17.30, ('wheel', .075)), (17.65, ('wheel', 0)), (18.0, ('wheel', 0))]      # beside the rim until the wheel has arrived, then from outside on to it
        s.lgrip = track([(0, 0), (1.7, 0), (2.3, .1), (3.02, .1), (3.32, 1), (4.75, 1), (4.98, 0), (5.4, .1), (6.25, .1), (6.5, 1), (8.15, 1), (8.35, 0), (14.0, 0), (14.3, .1), (14.68, .1), (14.93, 1), (16.32, 1), (16.5, 0), (17.62, 0), (17.9, 1)]); s.rgrip = track([(0, 0), (17.62, 0), (17.9, 1)])
        # body: pitch and roll of the trunk (degrees, forward and to the right), extra turn of the chest
        s.lean = track([(0, (3, 0, 0)), (1.6, (6, 0, 0)), (2.6, (20, 0, -16)), (3.3, (18, 0, -16)), (4.3, (2, 0, 2)), (4.75, (-2, 0, 4)), (5.2, (-6, 2, -6)), (5.7, (-3, 0, -8)), (6.2, (0, 0, -16)), (6.9, (2, 0, -10)), (7.8, (6, 0, 18)), (8.5, (6, 0, 0)), (10.0, (10, 0, 0)), (10.6, (50, 0, 0)), (11.2, (28, 0, 0)), (11.75, (-6, 0, 0)), (12.2, (-13, 0, 0)), (12.6, (-10, 4, 0)), (13.05, (-9, 13, 0)), (13.45, (-9, 11, 0)), (13.95, (-6, 0, 0)), (14.5, (2, -24, 22)), (15.0, (2, -24, 22)), (16.0, (-6, -6, 6)), (16.6, (-12, 0, 0)), (18.0, (-12, 0, 0))])
        s.seat = track([(10.1, (.02, .47, .735)), (10.65, (.045, .27, .640)), (11.2, (.060, .130, .553)), (11.7, (.048, .115, .548)), (12.4, (.022, .058, .552)), (13.0, (.006, .012, .554)), (13.4, (0, 0, .556)), (14.5, (.0, .035, .556)), (16.0, (0, .0, .557)), (18.0, (0, 0, .5545))]); s.yaw = track([(10.1, D(77)), (11.2, D(68)), (11.6, D(62)), (12.45, D(36)), (13.6, D(2)), (18.0, 0)])
        s.pit = track([(10.1, D(8)), (10.7, D(24)), (11.3, D(4)), (11.9, D(-16)), (13.1, D(-20)), (13.5, D(-14)), (18.0, D(-12))]); s.onseat = track([(10.85, 0), (11.25, 1)]); s.sitting = track([(10.1, 0), (11.1, 1)]); s.driver = track([(13.1, 0), (13.7, 1)]); s.rest = track([(11.95, 0), (12.7, 1)]); s.wrap = track([(5.5, D(28)), (6.4, D(30)), (7.7, D(45)), (8.6, D(50))])      # direction of the fingers against the door: they lie outside on the edge of the door, the thumb inside
        s.guard = track([(4.4, 0), (5.1, 1), (8.3, 1), (9.0, 0)]); s.tuck = track([(10.15, 0), (10.62, 1), (11.0, 1), (11.6, 0)])      # arms hang down beside the knees while the trunk leans forward: their weight brings the centre of mass over the feet
        # legs over the sill: ankle positions relative to the car, yaw and pitch of the sole
        s.legs = dict(R=[(11.30, None), (11.62, (.220, .440, .335, 55, -10)), (11.92, (.360, .270, .385, 35, -20)), (12.18, (.480, .060, .350, 10, -30)), (12.42, 'final')], L=[(12.55, None), (12.87, (.090, .460, .335, 45, -10)), (13.17, (.310, .310, .385, 25, -20)), (13.45, (.480, .170, .360, 5, -30)), (13.75, 'final')])
    def footpose(s, k, t):
        """position under the ankle, yaw, height of the sole, stance?"""
        c = s.first[k]; z = 0; st = True
        for t0, t1, x, y, a in s.steps[k]:
            if t >= t1: c = (x, y, a); continue
            if t > t0: u = ease((t-t0)/(t1-t0)); z = .07*np.sin(np.pi*min(1, (t-t0)/(t1-t0)))**1.0; c = tuple(np.array(c)+(np.array([x, y, a])-c)*u); st = False
            break
        return np.array(c), z, st
def smooth(X, sd):
    k = np.exp(-.5*(np.arange(-3*sd, 3*sd+1)/sd)**2); k /= k.sum(); n = len(k)//2; Y = np.concatenate([np.repeat(X[:1], n, 0), X, np.repeat(X[-1:], n, 0)]); return np.stack([np.convolve(Y[:, j], k, 'valid') for j in range(X.shape[1])], 1)
def solve_plan(arg):
    Q = one_pass(arg, None)
    for sd in (9, 6): Q = one_pass(arg, smooth(Q[:, 7:50], sd))
    Q[:, 7:50] = smooth(Q[:, 7:50], 2); return Q
def one_pass(arg, near):
    robots, h1, start, seed = arg; m = C.build(robots).compile(); ik = Ik(m); P = Plan(start, seed); H, qs = C.seated(h1); m.eq_active0[:] = 0 if m.neq else m.eq_active0
    seated = qs[6:49].copy(); stand = np.zeros(43); stand[[0, 6]] = -.30; stand[[3, 9]] = .62; stand[[4, 10]] = -.32; stand[15], stand[29] = .15, .15; stand[16], stand[30] = .22, -.22; stand[18] = stand[32] = 1.05; lap = seated.copy(); lap[[15, 29]] = -.33; lap[16], lap[30] = .34, -.34; lap[[17, 31]] = 0; lap[[18, 32]] = .10; lap[19:22] = 0; lap[33:36] = 0; lap[29], lap[30], lap[32] = .62, -.38, -.78; guard = stand.copy(); guard[29:36] = 0; guard[29], guard[30], guard[31], guard[32] = .45, -.15, .60, -.95; tuck = lap.copy(); rest = seated.copy(); rest[15:22] = rest[29:36] = 0; rest[[15, 29]] = -.12; rest[16], rest[30] = .28, -.28; rest[[18, 32]] = .30; tuck[[15, 29]] = -.80; tuck[16], tuck[30] = .22, -.02; tuck[[18, 32]] = .45; jn = [m.joint(j).name for j in range(1, m.njnt) if m.joint(j).name != 'door']; ji = {n: i for i, n in enumerate(jn)}
    fing = np.zeros(43); isf = np.array(['hand_' in n for n in jn])
    for n, v in FINGERS.items(): fing[ji[f'left_hand_{n}_joint']] = v; fing[ji[f'right_hand_{n}_joint']] = v if n == 'thumb_0' else -v
    # final poses of the feet from hall 1
    d = ik.d; d.qpos[:3] = [0, 0, .47+C.LIFT]; d.qpos[3:7] = C.quat(C.Ry(-C.RECL)); d.qpos[7:50] = seated; mujoco.mj_kinematics(m, d); fin = {k: (d.xpos[m.body(f'{n}_ankle_roll_link').id].copy(), d.xmat[m.body(f'{n}_ankle_roll_link').id].reshape(3, 3).copy()) for k, n in (('L', 'left'), ('R', 'right'))}; hw = {k: (d.xpos[m.body(f'{n}_wrist_yaw_link').id].copy(), d.xmat[m.body(f'{n}_wrist_yaw_link').id].reshape(3, 3).copy()) for k, n in (('L', 'left'), ('R', 'right'))}
    q = np.zeros(m.nq); q[:3] = [start[0], start[1], .755]; q[3:7] = C.quat(Rz(D(start[2]))); q[7:50] = stand; N = int(round(P.T/DT))+1; out = []; G = np.array([.112, 0, 0]); prev_foot = {}
    grasp = {'L': np.array([.106, -.036, 0]), 'R': np.array([.106, .036, 0])}
    for i in range(N):
        t = i*DT; th = float(P.door(t)[0]); lean = P.lean(t); sit = float(P.sitting(t)[0]); drv = float(P.driver(t)[0]); T = []; fp = {k: P.footpose(k, t) for k in 'LR'}; walking = t < P.sit0
        yawb = (fp['L'][0][2]+fp['R'][0][2])/2 if walking else float(P.yaw(t)[0])
        for k, n in (('L', 'left'), ('R', 'right')):
            (x, y, a), z, st = fp[k]; Rf = Rz(a); p = np.array([x, y, .0354+z]); wp = 4e3
            L = P.legs[k]
            if t > L[0][0]:
                if k not in prev_foot: prev_foot[k] = (p.copy(), a)
                p0, a0 = prev_foot[k]; keys = [(L[0][0], p0, Rz(a0))]+[(q_[0], *( (np.array(q_[1][:3]), Rz(D(q_[1][3]))@C.Ry(D(q_[1][4]))) if q_[1] != 'final' else fin[k])) for q_ in L[1:]]
                if t >= keys[-1][0]: p, Rf = keys[-1][1], keys[-1][2]
                else:
                    j = max(jj for jj in range(len(keys)-1) if t >= keys[jj][0]); ta, tb = keys[j][0], keys[j+1][0]; u = (t-ta)/(tb-ta); pts = [kk[1] for kk in keys]; pm = pts[max(j-1, 0)]; pn = pts[min(j+2, len(pts)-1)]; m0 = (pts[j+1]-pm)/2 if j > 0 else np.zeros(3); m1 = (pn-pts[j])/2 if j+2 < len(pts) else np.zeros(3)
                    p = (2*u**3-3*u**2+1)*pts[j]+(u**3-2*u**2+u)*m0+(-2*u**3+3*u**2)*pts[j+1]+(u**3-u**2)*m1; r = rotvec(keys[j+1][2]@keys[j][2].T); e = ease(u); an = np.linalg.norm(r); Rf = (keys[j][2] if an < 1e-6 else axang(r/an, an*e)@keys[j][2])
            T.append(pos(f'{n}_ankle_roll_link', np.zeros(3), p, wp)); T.append(ori(f'{n}_ankle_roll_link', Rf, 150.))
        pc = np.zeros(3)
        if walking:
            c = {k: np.array([fp[k][0][0]+.03*np.cos(fp[k][0][2]), fp[k][0][1]+.03*np.sin(fp[k][0][2])]) for k in 'LR'}; w = P_support(P, t); cm = c['L']*w+c['R']*(1-w); T.append(com(np.array([*cm, 0]), 900.)); T.append(ori('pelvis', Rz(yawb)@C.Ry(D(lean[0]*.35)), 60.)); T.append(pos('pelvis', np.zeros(3), np.array([0, 0, .745-.0006*lean[0]]), np.array([0, 0, 800.])))
        else:
            s_ = P.seat(t); w0 = np.clip((t-P.sit0)/.25, 0, 1); T.append(pos('pelvis', np.zeros(3), s_, 1500.*np.array([w0, w0, 1]))); T.append(ori('pelvis', Rz(yawb)@C.Ry(float(P.pit(t)[0])), 100.)); os_ = float(P.onseat(t)[0])
            if os_ < 1: c = (fp['L'][0][:2]+fp['R'][0][:2])/2+np.array([.02*np.cos(yawb), .02*np.sin(yawb)]); T.append(com(np.array([*c, 0]), 500.*(1-os_)*(1-w0*.7)))
        T.append(ori('torso_link', Rz(yawb+D(lean[2]))@C.Ry(D(lean[0]))@Rx(D(lean[1])), 25.))
        w_ = np.full(43, drv); w_[15:22] = w_[29:36] = float(P.rest(t)[0]); post = stand*(1-sit)+(lap*(1-w_)+rest*w_)*sit; tk = float(P.guard(t)[0]); post = post*(1-tk)+guard*tk; tk = float(P.tuck(t)[0]); post = post*(1-tk)+tuck*tk; wpost = np.full(43, .4); grips = {'L': float(P.lgrip(t)[0]), 'R': float(P.rgrip(t)[0])}
        for k, n, keys in (('L', 'left', P.lhand), ('R', 'right', P.rhand)):
            j = max(jj for jj in range(len(keys)) if t >= keys[jj][0]-1e-9); a = keys[j][1]; b = keys[j+1][1] if j+1 < len(keys) else a; e = ease((t-keys[j][0])/(keys[j+1][0]-keys[j][0])) if j+1 < len(keys) else 0
            for kk, w in ((a, 1-e), (b, e)):
                if kk is None or w < 1e-3: continue
                what, off = kk; b_ = f'{n}_wrist_yaw_link'; s1 = 1 if k == 'L' else -1; w2 = w if a is None or b is None else (w if a == b or w > 0 else 0)
                if what == 'wheel': T.append(pos(b_, np.zeros(3), hw[k][0]+hw[k][1][:, 1]*s1*off, 1200*w2)); T.append(ori(b_, hw[k][1], 30*w2)); continue
                if what == 'way': T.append(pos(b_, grasp[k], np.array(off), 700*w2)); T.append(axis(b_, np.array([0, 0, 1.]), Rz(-th)@(POST['b']-POST['a'])/np.linalg.norm(POST['b']-POST['a']), 30*w2)); T.append(axis(b_, np.array([1., 0, 0]), Rz(float(P.wrap(t)[0])-th)@np.array([1., 0, 0]), 10*w2)); T.append(elbow(k, 60*w2)); continue      # turned as it will hold the post
                if what == 'sill': T.append(pos(b_, np.array([.09, 0, 0]), np.array([.30, .30, .60]), 60*w2)); continue
                if what == 'handle': p, tan, nor, free = door_point(HANDLE, th), Rz(-th)@np.array([1., 0, 0]), Rz(-th)@np.array([0, -.35, 0]), np.array([0, 0, -1.])
                elif what == 'post': p, tan, nor, free = door_point(PO, th), Rz(-th)@(POST['b']-POST['a'])/np.linalg.norm(POST['b']-POST['a']), Rz(float(P.wrap(t)[0])-th)@np.array([1., 0, 0]), np.zeros(3); T.append(elbow(k, 60*w2))
                else: q_ = prim['inner handle']; p, tan, nor, free = door_point(INNER, th), Rz(-th)@(q_['a']-q_['b'])/np.linalg.norm(q_['b']-q_['a']), Rz(-th)@np.array([.85, .50, 0]), np.zeros(3)
                nx = nor+free; nx /= np.linalg.norm(nx); away = -nx if what == 'post' else np.cross(tan, nx); T.append(pos(b_, grasp[k], p+away*off, 2500*w2)); T.append(axis(b_, np.array([0, 0, 1.]), tan, 40*w2)); T.append(axis(b_, np.array([1., 0, 0]), nx, 4*w2))
            wa = 1. if (a is None and b is None) else .05; idx = [ji[f'{n}_{x}_joint'] for x in ('shoulder_pitch', 'shoulder_roll', 'shoulder_yaw', 'elbow', 'wrist_roll', 'wrist_pitch', 'wrist_yaw')]
            wpost[idx] = wa*4 if a is None and b is None else (.3+3.*(e if b is None else (1-e) if a is None else 0))
            f = np.array([(k == 'L') == x.startswith('left') and 'hand_' in x for x in jn]); q[7:50][f] = fing[f]*grips[k]*.92
        wpost[isf] = 0; wpost[[ji['waist_roll_joint'], ji['waist_pitch_joint'], ji['waist_yaw_joint']]] = 1.; wleg = [ji[f'{n}_hip_yaw_joint'] for n in ('left', 'right')]+[ji[f'{n}_hip_roll_joint'] for n in ('left', 'right')]; wpost[wleg] = 1.5
        if near is not None: post = near[i]; wpost = np.where(isf, 0, 6.)
        q = ik.solve(q, th, T, post, wpost, 30 if i == 0 else 10); out.append(np.concatenate([q[:50], [th, grips['L'], grips['R'], ik.d.subtree_com[1][0], ik.d.subtree_com[1][1]]]))
    return np.array(out)
def axang(a, t): K = np.array([[0, -a[2], a[1]], [a[2], 0, -a[0]], [-a[1], a[0], 0]]); return np.eye(3)+np.sin(t)*K+(1-np.cos(t))*K@K
def P_support(P, t):
    """share of the weight on the left foot: sways towards the standing foot in the middle of each step"""
    ev = sorted([(t0, t1, 'L') for t0, t1, *_ in P.steps['L']]+[(t0, t1, 'R') for t0, t1, *_ in P.steps['R']]); keys = [(0, .5)]
    for i, (t0, t1, k) in enumerate(ev):
        if i == 0 or t0-ev[i-1][1] > .4: keys += [(t0-.35, .5), (t0-.12, .5+(.12 if k == 'L' else -.12)*-1)]
        keys += [((t0+t1)/2, .24 if k == 'L' else .76)]
        if i+1 == len(ev) or ev[i+1][0]-t1 > .4: keys += [(t1+.30, .5)]
    return float(track(keys)(t)[0])
ARM = ('shoulder_pitch', 'shoulder_roll', 'shoulder_yaw', 'elbow', 'wrist_roll', 'wrist_pitch', 'wrist_yaw'); STEP, NWH = 2.5, 125
def wheel_table(robots, h1):
    """posture of both arms for every wheel angle from -155 to 155 degrees with the hands fixed to the rim, sitting still. The hand may turn about the rim like about a bar.
    Arms, chest, legs, steering column, door and dashboard keep clear of each other. Returns [angle][14 joints] and the largest errors"""
    from scipy.optimize import least_squares
    m = C.build(robots).compile(); d = mujoco.MjData(m); H, qs = C.seated(h1); W = C.Ry(C.H1.WHEEL_TILT); wc = C.WHEEL_C; jn = [m.joint(j).name for j in range(1, m.njnt) if m.joint(j).name != 'door']; d.qpos[:3] = [0, 0, .47+C.LIFT]; d.qpos[3:7] = C.quat(C.Ry(-C.RECL)); d.qpos[7:50] = qs[6:49]; mujoco.mj_kinematics(m, d)
    S = C.spheres(); ids = np.array([m.body(s[0]).id for s in S]); off = np.array([s[1] for s in S]); rad = np.array([s[2] for s in S]); grp = np.array([s[3] for s in S]); PR = np.array([p for p in C.pairs(S) if grp[p[0]] in (0, 1, 11, 12) or grp[p[1]] in (0, 1, 11, 12)]); arm = np.nonzero((grp > 10))[0]
    side = []
    for s, k in (('left', 1), ('right', -1)):
        b = m.body(f'{s}_wrist_yaw_link').id; idx = [7+jn.index(f'{s}_{a}_joint') for a in ARM]; lim = np.array([m.jnt_range[m.joint(f'{s}_{a}_joint').id] for a in ARM]); g = np.array([.106, -.038*k, 0]); R0 = d.xmat[b].reshape(3, 3).copy(); side.append((b, idx, lim, g, W.T@(d.xpos[b]+R0@g-wc), W.T@R0))
    I = side[0][1]+side[1][1]; lo = np.concatenate([q[2][:, 0] for q in side])+.03; hi = np.concatenate([q[2][:, 1] for q in side])-.03; x0 = d.qpos[I].copy()
    def clear():
        c = d.xpos[ids]+np.einsum('nij,nj->ni', d.xmat[ids].reshape(-1, 3, 3), off); r = [np.maximum(0, rad[PR[:, 0]]+rad[PR[:, 1]]+.006-np.linalg.norm(c[PR[:, 0]]-c[PR[:, 1]], axis=1))]
        for p in C.RIG:
            if not p['kind'] or p['frame'] == 2 or p['name'].startswith(('seat', 'back')): continue
            x = (c[arm]-p['c'])@p['R']; a = np.abs(x)-p['h']; o = np.maximum(a, 0); L = np.linalg.norm(o, axis=1); r.append(np.maximum(0, rad[arm]+p['r']+.004-np.where(L < 1e-6, a.max(1), L)))
        return np.concatenate(r)
    out = np.zeros((NWH, 14)); mid = NWH//2; worst = [0, 0, 0]
    for sg in (1, -1):
        x = x1 = x0.copy()
        for n in range(0, mid+1):
            t = np.deg2rad(n*STEP*sg); G = W@Rx(t)
            def f(z, parts=False):
                d.qpos[I] = z; mujoco.mj_kinematics(m, d); r = []; e_ = []
                for b, _, _, g, g0, R0 in side: R = d.xmat[b].reshape(3, 3); e = wc+G@g0-(d.xpos[b]+R@g); a = np.cross(R[:, 2], G@R0[:, 2]); r += [e*60, a*2, [R[:, 0]@(G@R0)[:, 1]*.15]]; e_ += [np.linalg.norm(e), np.linalg.norm(a)]
                c = clear(); return (e_, c.max()) if parts else np.concatenate(r+[c*40, (z-2*x+x1)*.25, (z-x0)*.015])
            z = least_squares(f, np.clip(2*x-x1, lo+1e-3, hi-1e-3), bounds=(lo, hi)).x; x1, x = x, z; e, c = f(z, True); worst = [max(worst[0], e[0], e[2]), max(worst[1], e[1], e[3]), max(worst[2], c)]; out[mid+n*sg] = z
        d.qpos[I] = x0
    return out, worst
SOFT, LIMIT = ('seat pan', 'seat front', 'backrest'), 25.      # mm
def check(m, Q):
    """depth of every sphere of the robot in the parts of the car and in other links, worst case in mm"""
    d = mujoco.MjData(m); S = C.spheres(); PR = C.pairs(S); RW = C.Ry(C.H1.WHEEL_TILT); ids = [m.body(s[0]).id for s in S]; worst = {}
    for i, q in enumerate(Q[::2]):
        d.qpos[:50] = q[:50]; d.qpos[50] = q[50]; mujoco.mj_kinematics(m, d); c = np.array([d.xpos[b]+d.xmat[b].reshape(3, 3)@np.array(s[1]) for b, s in zip(ids, S)]); th = q[50]
        for p in C.RIG:
            if not p['kind']: continue
            h = np.array([*C.HINGE, 0]); ea = C.EASY*np.clip((855-2*i)/35, 0, 1); e = (c-h)@Rz(th).T+h if p['frame'] == 1 else (c-C.WHEEL_C-ea)@RW if p['frame'] == 2 else c-ea if p['frame'] == 3 else c; x = (e-p['c'])@p['R']; a = np.abs(x)-p['h']; o = np.maximum(a, 0); L = np.linalg.norm(o, axis=1); L = np.where(L < 1e-6, a.max(1), L); pen = np.array([s[2] for s in S])+p['r']-L
            for j in np.nonzero(pen > (.03 if p['kn'] < 2e4 else .008))[0]:
                if p.get('grip') and S[j][3] < 2: continue
                k = (p['name'], C.GROUPS[S[j][3]]); worst[k] = max(worst.get(k, (0, 0)), (pen[j]*1000, i*2*DT))
        ea = C.EASY*np.clip((855-2*i)/35, 0, 1); x = (c-C.WHEEL_C-ea)@RW; rim = np.array([s[2] for s in S])+C.H1.RIM_r-np.hypot(x[:, 0], np.hypot(x[:, 1], x[:, 2])-C.H1.RIM_R)
        for j in np.nonzero(rim > .008)[0]:
            k = ('rim', C.GROUPS[S[j][3]]); worst[k] = max(worst.get(k, (0, 0)), (rim[j]*1000, i*2*DT))
        for a_, b_ in PR:
            pen = S[a_][2]+S[b_][2]-np.linalg.norm(c[a_]-c[b_])
            if pen > .012: k = ('self', C.GROUPS[S[a_][3]]+' / '+C.GROUPS[S[b_][3]]); worst[k] = max(worst.get(k, (0, 0)), (pen*1000, i*2*DT))
    return worst
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--h1', required=True); ap.add_argument('--out', required=True); ap.add_argument('--n', type=int, default=16); ap.add_argument('--png'); ap.add_argument('--anyway', action='store_true'); ap.add_argument('--jobs', type=int, default=6); A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
    r = np.random.default_rng(5); starts = [(-.62, .98, -45.)]+[(-.62+r.uniform(-.10, .06), .98+r.uniform(-.07, .10), -45+r.uniform(-22, 22)) for _ in range(A.n-1)]; job = [(A.robots, A.h1, s, i) for i, s in enumerate(starts)]
    if A.n > 1:
        with Pool(min(A.n, A.jobs)) as p: Q = p.map(solve_plan, job)
    else: Q = [solve_plan(job[0])]
    np.save(A.out+'/plan.npy', np.array(Q)); m = C.build(A.robots).compile(); print(len(Q), 'plans of', Q[0].shape[0], 'states;', 'largest step of a joint', round(float(np.abs(np.diff(Q[0][:, 7:36], axis=0)).max()), 3), 'rad per 20 ms')
    for k, v in sorted(check(m, Q[0]).items(), key=lambda x: -x[1][0])[:16]: print('  touches', k, '%.0f mm at %.2f s' % v)
    # a plan in which links pass through each other or through the hard car is refused: the physics can only push the robot away from it, not make it plausible
    bad = [(i, k, v) for i, q in enumerate(Q) for k, v in check(m, q).items() if k[0] not in SOFT and v[0] > LIMIT]
    for i, k, v in bad: print('NOT PLAUSIBLE: plan', i, k, '%.0f mm at %.2f s' % v)
    if bad and not A.anyway: raise SystemExit('plans.bin was not written')
    if A.png:
        from PIL import Image, ImageDraw
        R = mujoco.Renderer(m, 420, 560); m.geom_rgba[[g for g in range(m.ngeom) if m.body(m.geom_bodyid[g]).name == 'door' and 'handle' not in m.geom(g).name], 3] = .18; d = mujoco.MjData(m); ims = []
        for t in np.linspace(0, Q[0].shape[0]-1, 24).astype(int):
            d.qpos[:50] = Q[0][t][:50]; d.qpos[50] = Q[0][t][50]; mujoco.mj_forward(m, d); c = mujoco.MjvCamera(); c.lookat[:] = (0, .45, .6); c.distance = 2.5; c.azimuth = -125 if t*DT < 10.5 else -160; c.elevation = -22; R.update_scene(d, c); im = Image.fromarray(R.render()); ImageDraw.Draw(im).text((8, 6), '%.1f s' % (t*DT), fill=(255, 80, 60)); ims.append(np.array(im))
        Image.fromarray(np.vstack([np.hstack(ims[i:i+6]) for i in range(0, 24, 6)])).resize((2000, 1000)).save(A.png)
    # for the engine: closed fingers, then pelvis, orientation, joints, door, left and right grip
    jn = [m.joint(j).name for j in range(1, m.njnt) if m.joint(j).name != 'door']; closed = np.zeros(14)
    table, worst = wheel_table(A.robots, A.h1); print('arms at the wheel: hands off the rim by at most %.1f mm, %.1f degrees; parts closer than the margin by %.1f mm; largest step %.3f rad per degree' % (worst[0]*1000, np.degrees(worst[1]), worst[2]*1000, np.abs(np.diff(table, axis=0)).max()/STEP))
    for h, side in enumerate(('left', 'right')):
        for n, v in FINGERS.items(): closed[h*7+jn.index(f'{side}_hand_{n}_joint')-(22 if h == 0 else 36)] = v if n == 'thumb_0' or h == 0 else -v
    B = np.array(Q)[:, :, :53].astype('<f4'); open(A.out+'/plans.bin', 'wb').write(struct.pack('<4siii', b'TGL1', len(B), B.shape[1], NWH)+closed.astype('<f4').tobytes()+B.tobytes()+table.astype('<f4').tobytes()); print('plans.bin', round(os.path.getsize(A.out+'/plans.bin')/1e6, 2), 'MB')
