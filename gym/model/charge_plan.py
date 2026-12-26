"""Integration hall: motion plans for charging the car. Part 2: walk to the socket, open the flap, take the plug, push it in. Part 3: watch until the battery is full, stop at the
display, pull the plug out, put it back, shut the flap, walk back. Steps, hands, flap and plug as key points, joints by inverse kinematics, as in car_plan.py.

  python charge_plan.py --robots <robots> --out <folder> [--n 12] [--png sheet.png]

Every plan begins and ends where the plan with the same number in plans.bin (getting in and out) begins, so the parts can follow each other. Output: service2.bin, service3.bin, 64 numbers per state:
[0..52] as in plans.bin, [53] flap angle, [54..56] place and [57..60] turn of the plug, [61] where the plug is (0 holder, 1 hand, 2 socket and locked, 3 socket and free), [62] speed, [63] what the plan waits for."""
import argparse, os, struct, numpy as np, mujoco
from multiprocessing import Pool
import car_rig as C, car_plan as P, charge_params as K, charge_rig as G
from car_plan import DT, D, Rz, ease, track, pos, ori, axis, com, elbow
from build_model import FINGERS
UP = np.array([0, 0, 1.]); DOWN = -UP
SO = np.array([K.SOCKET_X, K.SOCKET_Y, K.SOCKET_ZC]); INTO = np.array([0, -1., 0]); HO = np.array([*K.FACE_CENTRE, K.HOLSTER_Z]); INH = np.array([*K.INS_DIR, 0.])      # mouth of socket and holder, direction of insertion
HINGE = G.HINGE; SIDE = np.cross([1., 0, 0], G.AXIS); FREE = K.HINGE_X-(K.FLAP_C[0]-K.FLAP_W/2); POP, OPEN = D(24), D(105)
frame = lambda d: np.stack([d, np.cross(UP, d), UP], 1)                       # axes of the plug: x = direction of insertion, z up
seat = lambda o, d, out: o-d*(K.SHOULDER_X+out)                               # middle of the grip when the plug is "out" metres before its end
def on_flap(r, th, off=0.):
    """point of the flap at the distance r from the hinge when it is open by th; off: in front of its outer face (+) or behind it (-)"""
    X = np.array([1., 0, 0]); a = -X*np.cos(th)+SIDE*np.sin(th); n = X*np.sin(th)+SIDE*np.cos(th); return HINGE+a*r+n*off      # SIDE: out of the car, square to the pin
def slerp(A, B, u):
    r = P.rotvec(B@A.T); n = np.linalg.norm(r); return A if n < 1e-7 else P.axang(r/n, n*u)@A
class Way:
    """steps of one part. stand: where the robot stands (x, y, yaw in degrees)"""
    def __init__(s, start):
        s.steps = dict(L=[], R=[]); s.now = start; s.first = {k: s.foot(start, k) for k in 'LR'}; s.t = 0.; s.last = 'R'; s.trunk = [(0, (3, 0, 0))]
    @staticmethod
    def foot(p, k): x, y, a = p; a = D(a); return (x-np.sin(a)*.105*(1 if k == 'L' else -1), y+np.cos(a)*.105*(1 if k == 'L' else -1), a)
    def go(s, stands, T=.48, first=None):
        """one foot after the other to the next stand; the last stand gets both feet"""
        f = first or ('L' if s.last == 'R' else 'R'); t = s.t
        for p in list(stands)+[stands[-1]]: s.steps[f].append((t+.06, t+T, *s.foot(p, f))); s.last = f; f = 'R' if f == 'L' else 'L'; t += T
        s.now = stands[-1]; s.t = t+.12; return s.t
    def turn(s, to, n=4, T=.46):
        x, y, a = s.now; X, Y, A = to; f = 'L' if A > a else 'R'; return s.go([(x+(X-x)*u, y+(Y-y)*u, a+(A-a)*u) for u in np.linspace(1/n, 1, n)], T, f)
    def wait(s, dt): s.t += dt; return s.t
    footpose = P.Plan.footpose
A1, A2, A3, A4 = (.700, .885, -88.), (.835, .955, -92.), (.700, .840, -8.), (.700, .990, 2.)        # at the flap, at the socket with the plug, at the station, waiting in front of the display
# a hand: list of (time, what). what: None (hangs), or a function of time giving (point of the hand, target, [(axis of the hand, direction, weight)...], weight)
def part2(start):
    w = Way(start); x, y, a = start; b = [(-.555, .985, -25), (-.42, .975, -6), (-.25, .955, 0), (-.08, .94, 0), (.09, .93, 0), (.26, .92, 0), (.41, .91, -8), (.55, .90, -30), (.65, .892, -56), (.705, .887, -78), A1]
    w.t = .25; w.go([(q[0]+(x+.62)*max(0, 1-(i+1)/4), q[1]+(y-.98)*max(0, 1-(i+1)/4), q[2]+(a+45)*max(0, 1-(i+1)/3)) for i, q in enumerate(b)], .46); e = {}
    e['reach'] = w.t-.35; e['press'] = e['reach']+.80; e['pressed'] = e['press']+.30; e['away'] = e['pressed']+.30; e['popped'] = e['pressed']+.40; e['behind0'] = e['away']+.45; e['behind'] = e['behind0']+.40; e['swing'] = e['behind']+1.30; e['off'] = e['swing']+.35
    w.t = e['off']-.10; w.turn(A3, 5); e['hold0'] = w.t-.75; e['hold1'] = w.t+.40; e['hold'] = e['hold1']+.45; e['closed'] = e['hold']+.40; e['pull'] = e['closed']+.90; w.t = e['pull']-.15; w.turn(A2, 5); e['front'] = w.t+.15; e['line'] = e['front']+.55; e['in'] = e['line']+1.20; e['sure'] = e['in']+.30; e['open'] = e['sure']+.35; e['leave'] = e['open']+.80
    w.t = e['leave']-.1; w.turn(A4, 5); e['end'] = w.t+.5; return w, e
def part3(start):
    w = Way(A4); w.first = {k: w.foot(w.now, k) for k in 'LR'}; e = dict(full=.80); e['tap0'] = 1.55; e['tap'] = 2.0; e['tapped'] = 2.35; e['back'] = 2.75; w.t = 3.0; w.turn(A2, 5); e['hold0'] = w.t-.70; e['hold1'] = w.t+.40; e['hold'] = e['hold1']+.45; e['closed'] = e['hold']+.40; e['pull'] = e['closed']+1.0; w.t = e['pull']-.10; w.turn(A3, 5)
    e['front'] = w.t+.15; e['line'] = e['front']+.55; e['in'] = e['line']+1.10; e['sure'] = e['in']+.25; e['open'] = e['sure']+.35; e['leave'] = e['open']+.80; w.t = e['leave']+.25; w.turn(A1, 4); e['beside'] = w.t+.05; e['touch'] = e['beside']+.35; e['push'] = e['touch']+1.15; e['shut'] = e['push']+.45; e['gone'] = e['shut']+.45
    w.t = e['gone']-.15; x, y, a = start; b = [(.69, .915, -113), (.60, .935, -145), (.47, .95, -170), (.32, .96, -180), (.15, .97, -180), (-.02, .975, -180), (-.19, .98, -180), (-.36, .98, -165), (-.50, .985, -135), (-.59, .985, -100), (-.62, .98, -70), (-.62, .98, -45)]
    n = len(b); w.go([(q[0]+(x+.62)*max(0, 1-(n-1-i)/4), q[1]+(y-.98)*max(0, 1-(n-1-i)/4), q[2]+(a+45)*max(0, 1-(n-1-i)/3)) for i, q in enumerate(b)], .46, 'R'); e['end'] = w.t+.4; return w, e
def carry(t, t0, t1, a, b):
    """the plug from one mouth to the other: on an arc around the robot, a little higher in the middle. a, b: (mouth, direction, distance out)"""
    u = float(ease((t-t0)/(t1-t0))); pa, pb = seat(*a), seat(*b); c = np.array([.79, .905, 0]); va, vb = pa-c, pb-c; ra, rb = np.hypot(*va[:2]), np.hypot(*vb[:2]); fa, fb = np.arctan2(va[1], va[0]), np.arctan2(vb[1], vb[0]); f = fa+(fb-fa)*u; r = ra+(rb-ra)*u
    z = pa[2]+(pb[2]-pa[2])*u+.03*np.sin(np.pi*u); return c*[1, 1, 0]+np.array([r*np.cos(f), r*np.sin(f), z]), slerp(frame(a[1]), frame(b[1]), u)
OUT = K.NOSE_LEN+.030                                                          # free of the mouth by 30 mm
def things(part, e, t):
    """flap angle, plug (place, axes), where it is, speed of the plan, what it waits for"""
    S, H = (SO, INTO), (HO, INH); v, g = 1., 0
    if part == 2:
        th = float(track([(0, 0), (e['pressed'], 0), (e['popped'], POP), (e['behind']+.05, POP), (e['swing'], OPEN)])(t)[0])
        if t < e['closed']: p, R, w = seat(*H, 0), frame(INH), 0
        elif t < e['pull']: p, R, w = seat(*H, OUT*float(ease((t-e['closed'])/(e['pull']-e['closed'])))), frame(INH), 1
        elif t < e['front']: p, R = carry(t, e['pull'], e['front'], (*H, OUT), (*S, OUT)); w = 1
        elif t < e['in']: p, R, w = seat(*S, OUT*(1-float(ease((t-e['front']-.25)/(e['in']-e['front']-.25))))), frame(INTO), 1
        else: p, R, w = seat(*S, 0), frame(INTO), 2
        if e['line']-.1 < t < e['in']+.1: v = .7
        if e['press']-.2 < t < e['pressed']+.1: v = .7
    else:
        th = float(track([(0, OPEN), (e['touch'], OPEN), (e['push'], D(6)), (e['shut'], 0)])(t)[0])
        if t < e['tapped']: p, R, w = seat(*S, 0), frame(INTO), 2
        elif t < e['closed']: p, R, w = seat(*S, 0), frame(INTO), 3
        elif t < e['pull']: p, R, w = seat(*S, OUT*float(ease((t-e['closed'])/(e['pull']-e['closed'])))), frame(INTO), 1
        elif t < e['front']: p, R = carry(t, e['pull'], e['front'], (*S, OUT), (*H, OUT)); w = 1
        elif t < e['in']: p, R, w = seat(*H, OUT*(1-float(ease((t-e['front']-.25)/(e['in']-e['front']-.25))))), frame(INH), 1
        else: p, R, w = seat(*H, 0), frame(INH), 0
        if e['line']-.1 < t < e['in']+.1: v = .7
        g = 1 if e['full']-.05 < t < e['full']+.05 else 2 if e['tap']-.1 < t < e['tapped'] else 0
        if t < e['full']: g = 1 if t > e['full']-.05 else 0
    return th, p, R, w, v, g
def quat(R):
    q = np.zeros(4); mujoco.mju_mat2Quat(q, np.ascontiguousarray(R).ravel()); return q
TIP = {}
def tips(m):
    """middle of the two fingertips of each hand in the axes of the wrist, hand open"""
    if TIP: return
    d = mujoco.MjData(m); mujoco.mj_kinematics(m, d)
    for k, n in (('L', 'left'), ('R', 'right')):
        b = m.body(f'{n}_wrist_yaw_link').id; X = []
        for bn, p, r, g in C.spheres():
            if bn.startswith(n) and ('index_1' in bn or 'middle_1' in bn): i = m.body(bn).id; X.append((d.xpos[i]+d.xmat[i].reshape(3, 3)@np.array(p)-d.xpos[b])@d.xmat[b].reshape(3, 3))
        X = np.array(X); TIP[k] = X[X[:, 0] > X[:, 0].max()-.012].mean(0); TIP['r'] = min(r for bn, p, r, g in C.spheres() if 'index_1' in bn)
def hands(part, e, t, p, R, th):
    """targets of both hands at this moment: list of (time, target) for left and right; target: (point of the hand, place, axes, weight)"""
    d = R[:, 0]; GL, GR = np.array([.106, -.036, 0]), np.array([.106, .036, 0]); side = np.cross(d, UP)      # overhand: palm down, fingers to the right of the plug, thumb to the nose
    grip = lambda off, out=0.: (GL, p+UP*off-side*out, [([0, 0, 1.], -d, 40.), ([1., 0, 0], side*.62+DOWN*.78, 10.)], 2500.)      # out: beside the plug, on the side of the left hand
    fd = lambda v: np.array(v, float)/np.linalg.norm(v)
    if part == 2:
        r = FREE-.016; pr = lambda off: (TIP['R'], on_flap(r, 0, off), [([1., 0, 0], fd([.42, -.90, -.10]), 12.), ([0, 0, 1.], UP, 6.)], 2500.)
        be = lambda q, off, x=0: (TIP['R'], on_flap(q, th, off)+np.array([x, 0, 0]), [([1., 0, 0], fd([.92, -.36, -.12]), 12.), ([0, 0, 1.], UP, 6.)], 2500.)
        right = [(0, None), (e['reach'], None), (e['press']-.05, pr(.030)), (e['pressed']-.12, pr(TIP['r']-.003)), (e['pressed'], pr(TIP['r']-.003)), (e['away'], pr(.075)), (e['behind0'], (TIP['R'], on_flap(FREE+.036, 0, .028), [([1., 0, 0], fd([.92, -.36, -.12]), 12.), ([0, 0, 1.], UP, 6.)], 2500.)), (e['behind'], be(FREE-.022, -.004-TIP['r'])), (e['swing'], be(FREE-.022, -.004-TIP['r'])), (e['off'], be(FREE-.01, -.060)), (e['off']+.6, None), (99, None)]
        left = [(0, None), (e['hold0']+.10, None), (e['hold1']-.40, grip(.16, .20)), (e['hold1'], grip(.095)), (e['hold'], grip(0)), (e['open'], grip(0)), (e['open']+.35, grip(.095)), (e['open']+.75, grip(.16, .16)), (e['leave']+.75, None), (99, None)]
        gl = [(0, 0), (e['hold']-.05, 0), (e['closed']-.08, 1), (e['sure'], 1), (e['open']-.05, 0)]; gr = [(0, 0)]
    else:
        c = np.array(K.st_to_rig((K.ST_FACE, .030, K.DISPLAY_Z-.035))); n = -INH; tap = lambda off: (TIP['R'], c+n*off, [([1., 0, 0], fd(INH*.95+DOWN*.12), 14.), ([0, 0, 1.], UP, 6.)], 2500.)
        sh = lambda q, off: (TIP['L'], on_flap(q, th, off), [([1., 0, 0], fd([-.40, -.90, -.10]), 12.), ([0, 0, 1.], UP, 6.)], 2500.)
        right = [(0, None), (e['tap0']-.6, None), (e['tap0'], tap(.045)), (e['tap'], tap(TIP['r']-.002)), (e['tapped'], tap(TIP['r']-.002)), (e['back'], tap(.07)), (e['back']+.6, None), (99, None)]
        left = [(0, None), (e['hold0']-.25, None), (e['hold1']-.45, grip(.16, .16)), (e['hold1'], grip(.095)), (e['hold'], grip(0)), (e['open'], grip(0)), (e['open']+.33, grip(.095)), (e['open']+.75, grip(.16, .20)), (e['leave']+.75, None), (e['beside']-.5, None), (e['beside'], sh(FREE-.020, .055)), (e['touch'], sh(FREE-.020, TIP['r'])), (e['push'], sh(FREE-.022, TIP['r'])), (e['shut'], sh(FREE-.022, TIP['r']-.004)), (e['gone'], sh(FREE-.022, .10)), (e['gone']+.6, None), (999, None)]
        gl = [(0, 0), (e['hold']-.05, 0), (e['closed']-.08, 1), (e['sure'], 1), (e['open']-.05, 0)]; gr = [(0, 0)]
    return left, right, float(track(gl)(t)[0]), float(track(gr)(t)[0])
def solve(arg):
    Q = one(arg, None)
    for sd in (9, 6): Q = one(arg, P.smooth(Q[:, 7:50], sd))
    Q[:, 7:50] = P.smooth(Q[:, 7:50], 2); return Q
def one(arg, near):
    robots, h1, start, part = arg; m = C.build(robots).compile(); m.eq_active0[:] = 0 if m.neq else m.eq_active0; ik = P.Ik(m); tips(m); W, e = (part2 if part == 2 else part3)(start); N = int(round(e['end']/DT))+1
    stand = np.zeros(43); stand[[0, 6]] = -.30; stand[[3, 9]] = .62; stand[[4, 10]] = -.32; stand[15], stand[29] = .15, .15; stand[16], stand[30] = .22, -.22; stand[18] = stand[32] = 1.05; jn = [m.joint(j).name for j in range(1, m.njnt) if m.joint(j).name != 'door']; ji = {n: i for i, n in enumerate(jn)}; fing = np.zeros(43); isf = np.array(['hand_' in n for n in jn])
    for n, v in FINGERS.items(): fing[ji[f'left_hand_{n}_joint']] = v; fing[ji[f'right_hand_{n}_joint']] = v if n == 'thumb_0' else -v
    q = np.zeros(m.nq); s0 = W.first; q[:3] = [(s0['L'][0]+s0['R'][0])/2, (s0['L'][1]+s0['R'][1])/2, .755]; q[3:7] = C.quat(Rz(s0['L'][2])); q[7:50] = stand; out = []
    if part == 2: lean = track([(0, (3, 0, 0)), (1, (4, 0, 0)), (e['reach'], (4, 0, 0)), (e['press'], (10, 0, 8)), (e['swing'], (10, 0, 14)), (e['off']+.5, (4, 0, 0)), (e['hold0'], (4, 0, 14)), (e['hold'], (12, 0, 20)), (e['pull'], (5, 0, 14)), (e['front'], (6, 0, 0)), (e['in'], (12, 0, -8)), (e['leave'], (4, 0, 0)), (e['end'], (3, 0, 16))])
    else: lean = track([(0, (3, 0, 16)), (e['full'], (3, 0, 16)), (e['tap'], (8, 0, 34)), (e['back']+.4, (4, 0, 0)), (e['hold'], (12, 0, -8)), (e['pull'], (5, 0, -4)), (e['front'], (5, 0, 14)), (e['in'], (12, 0, 20)), (e['leave'], (4, 0, 0)), (e['beside'], (8, 0, -6)), (e['shut'], (12, 0, -12)), (e['gone']+.4, (4, 0, 0)), (e['end'], (3, 0, 0))])
    n, front, rear = (0, 0), (-.35, -.10), (.45, .0)                          # where the free arm hangs (change of shoulder pitch and roll): away from the tail of the plug
    tuck = (.55, .06)
    if part == 2: back = dict(L=track([(e['reach']-1.6, n), (e['reach']-.7, front), (e['swing'], front), (e['off']+.25, rear), (e['hold0']+.15, rear), (e['hold0']+.6, n)]), R=track([(e['off']+.5, n), (e['hold0']-.3, tuck), (e['pull']+.4, tuck), (e['front'], (.12, .10)), (e['leave']+.2, (.12, .10)), (e['leave']+.9, tuck), (e['end']-.6, tuck), (e['end'], n)]))
    else: back = dict(R=track([(0, n), (e['back'], n), (e['back']+.6, tuck), (e['hold0'], tuck), (e['hold0']+.7, (.12, .10)), (e['pull']+.5, (.12, .10)), (e['front'], tuck), (e['beside']-.3, tuck), (e['beside']+.4, n)]), L=track([(e['open'], n), (e['open']+.3, rear), (e['leave']+1.1, rear), (e['leave']+1.7, front), (e['beside']-.6, front), (e['beside'], n)]))
    for i in range(N):
        t = i*DT; th, pp, R, where, v, g = things(part, e, t); l = lean(t); T = []; fp = {k: W.footpose(k, t) for k in 'LR'}; yb = (fp['L'][0][2]+fp['R'][0][2])/2
        for k, n in (('L', 'left'), ('R', 'right')): (x, y, a), z, st = fp[k]; T.append(pos(f'{n}_ankle_roll_link', np.zeros(3), np.array([x, y, .0354+z]), 4e3)); T.append(ori(f'{n}_ankle_roll_link', Rz(a), 150.))
        c = {k: np.array([fp[k][0][0]+.03*np.cos(fp[k][0][2]), fp[k][0][1]+.03*np.sin(fp[k][0][2])]) for k in 'LR'}; w = P.P_support(W, t); T.append(com(np.array([*(c['L']*w+c['R']*(1-w)), 0]), 900.)); T.append(ori('pelvis', Rz(yb+D(l[2]*.2))@C.Ry(D(l[0]*.35)), 60.)); T.append(pos('pelvis', np.zeros(3), np.array([0, 0, .745-.0006*l[0]]), np.array([0, 0, 800.])))
        T.append(ori('torso_link', Rz(yb+D(l[2]))@C.Ry(D(l[0])), 25.)); L, Rr, gl, gr = hands(part, e, t, pp, R, th); post = stand.copy(); wpost = np.full(43, .4)
        for k, n, keys in (('L', 'left', L), ('R', 'right', Rr)):
            j = max(jj for jj in range(len(keys)) if t >= keys[jj][0]-1e-9); a = keys[j][1]; b = keys[j+1][1] if j+1 < len(keys) else a; u = float(ease((t-keys[j][0])/(keys[j+1][0]-keys[j][0]))) if j+1 < len(keys) else 0.; bd = f'{n}_wrist_yaw_link'
            if a is not None and b is not None and a[0] is b[0]: T.append(pos(bd, a[0], a[1]+(b[1]-a[1])*u, a[3])); [T.append(axis(bd, np.array(q0[0]), (lambda z_: z_/np.linalg.norm(z_))(np.array(q0[1])*(1-u)+np.array(q1[1])*u), q0[2])) for q0, q1 in zip(a[2], b[2])]
            else:
                for kk, ww in ((a, 1-u), (b, u)):
                    if kk is None or ww < 1e-3: continue
                    T.append(pos(bd, kk[0], kk[1], kk[3]*ww**2)); [T.append(axis(bd, np.array(q0[0]), np.array(q0[1])/np.linalg.norm(q0[1]), q0[2]*ww)) for q0 in kk[2]]
            idx = [ji[f'{n}_{x}_joint'] for x in P.ARM]; post[idx[:2]] += back[k](t); wpost[idx] = 4. if a is None and b is None else .3+3.*(u if b is None else (1-u) if a is None else 0); f = np.array([(k == 'L') == x.startswith('left') and 'hand_' in x for x in jn]); q[7:50][f] = fing[f]*(gl if k == 'L' else gr)*.92
        wpost[isf] = 0; wpost[[ji['waist_roll_joint'], ji['waist_pitch_joint'], ji['waist_yaw_joint']]] = 1.; wpost[[ji[f'{n}_hip_{x}_joint'] for n in ('left', 'right') for x in ('yaw', 'roll')]] = 1.5
        if near is not None: post = near[i]; wpost = np.where(isf, 0, 6.)
        q = ik.solve(q, 0., T, post, wpost, 30 if i == 0 else 10); out.append(np.concatenate([q[:50], [0., gl, gr, th], pp, quat(R), [where, v, g]]))
    Q = np.array(out); s = np.sign((Q[1:, 57:61]*Q[:-1, 57:61]).sum(1)); Q[1:, 57:61] *= np.cumprod(s)[:, None]; return Q
def check(m, Q, e, part):
    """depth of the robot in the parts of car, station, flap and plug (the shapes of the physics, charge_rig.py) and of its links in each other, worst case in mm. Not counted: fingers at the thing they are meant to touch"""
    d = mujoco.MjData(m); S = C.spheres(); PR = C.pairs(S); ids = [m.body(s[0]).id for s in S]; rad = np.array([s[2] for s in S]); off = np.array([s[1] for s in S]); worst = {}; shapes = [p for p in C.RIG if p['kind'] and p['frame'] < 2]+G.shapes(); Rp = np.zeros(9)
    for i, q in enumerate(Q[::2]):
        t = i*2*DT; d.qpos[:50] = q[:50]; mujoco.mj_kinematics(m, d); c = d.xpos[ids]+np.einsum('nij,nj->ni', d.xmat[ids].reshape(-1, 3, 3), off); mujoco.mju_quat2Mat(Rp, q[57:61]); grab = e['hold']-.12 < t < e['open']+.12
        for p in shapes:
            w = c
            if p['frame'] == 4: w = (c-G.HINGE)@P.axang(G.AXIS, q[53])+G.HINGE
            if p['frame'] == 5: w = (c-q[54:57])@Rp.reshape(3, 3)
            x = (w-p['c'])@p['R']; a = np.abs(x)-p['h']; o = np.maximum(a, 0); L = np.linalg.norm(o, axis=1); L = np.where(L < 1e-6, a.max(1), L); pen = rad+p['r']-L
            for j in np.nonzero(pen > (.008 if p['frame'] < 4 else .003))[0]:
                g = C.GROUPS[S[j][3]]
                if (p['frame'] == 5 and g == 'left hand' and grab) or p['name'] == 'display' or (p['name'] == 'flap' and g == ('right hand' if part == 2 else 'left hand') and pen[j] < .012): continue
                k = (p['name'], g); worst[k] = max(worst.get(k, (0, 0)), (pen[j]*1000, t))
        for a_, b_ in PR:
            pen = rad[a_]+rad[b_]-np.linalg.norm(c[a_]-c[b_])
            if pen > .012: k = ('self', C.GROUPS[S[a_][3]]+' / '+C.GROUPS[S[b_][3]]); worst[k] = max(worst.get(k, (0, 0)), (pen*1000, t))
    return worst
def solids(): return [p for p in G.shapes() if p['frame'] < 4]
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--h1', default=''); ap.add_argument('--out', required=True); ap.add_argument('--n', type=int, default=12); ap.add_argument('--png'); ap.add_argument('--jobs', type=int, default=4); A = ap.parse_args(); os.makedirs(A.out, exist_ok=True)
    r = np.random.default_rng(5); starts = [(-.62, .98, -45.)]+[(-.62+r.uniform(-.10, .06), .98+r.uniform(-.07, .10), -45+r.uniform(-22, 22)) for _ in range(max(A.n, 12)-1)]; starts = starts[:A.n]; m = C.build(A.robots).compile()
    for part in (2, 3):
        job = [(A.robots, A.h1, s, part) for s in starts]
        if A.n > 1:
            with Pool(min(A.n, A.jobs)) as p: Q = p.map(solve, job)
        else: Q = [solve(job[0])]
        n = max(len(q) for q in Q); Q = np.array([np.concatenate([q, np.repeat(q[-1:], n-len(q), 0)]) for q in Q]); np.save(f'{A.out}/service{part}.npy', Q); _, e = (part2 if part == 2 else part3)(starts[0]); print('part', part, len(Q), 'plans of', n, 'states (%.1f s);' % (n*DT), 'largest step of a joint', round(float(np.abs(np.diff(Q[0][:, 7:36], axis=0)).max()), 3), 'rad per 20 ms;', {k: round(float(v), 2) for k, v in e.items()})
        for j, q in enumerate(Q):
            for k, v in sorted(check(m, q, (part2 if part == 2 else part3)(starts[j])[1], part).items(), key=lambda x: -x[1][0])[:6]: print('  plan', j, 'touches', k, '%.0f mm at %.2f s' % v)
        # does the hand reach its goals?
        d = mujoco.MjData(m); bad = 0; b = m.body('left_wrist_yaw_link').id
        for q in Q[0]:
            d.qpos[:50] = q[:50]; mujoco.mj_kinematics(m, d)
            if q[61] == 1: bad = max(bad, np.linalg.norm(d.xpos[b]+d.xmat[b].reshape(3, 3)@[.106, -.036, 0]-q[54:57]))
        print('  hand away from the grip while it holds the plug: at most %.1f mm' % (bad*1000))
        if A.png:
            from PIL import Image, ImageDraw
            sp = C.build(A.robots); w = sp.worldbody; X = [w.add_body(name='plug', mocap=True), w.add_body(name='flap', mocap=True)]; X[0].add_geom(type=mujoco.mjtGeom.mjGEOM_CAPSULE, size=[.0178, .060, 0], quat=C.quat(C.Ry(np.pi/2)), rgba=[1, .55, 0, 1], contype=0, conaffinity=0); X[0].add_geom(type=mujoco.mjtGeom.mjGEOM_BOX, pos=[.115, 0, -.012], size=[.055, .028, .034], rgba=[.9, .4, 0, 1], contype=0, conaffinity=0); X[1].add_geom(type=mujoco.mjtGeom.mjGEOM_BOX, pos=[-FREE/2, 0, 0], size=[FREE/2, .003, K.FLAP_H/2], rgba=[.1, .8, .7, 1], contype=0, conaffinity=0)
            for s in solids(): w.add_geom(type=mujoco.mjtGeom.mjGEOM_BOX if s['kind'] == 1 else mujoco.mjtGeom.mjGEOM_CAPSULE, pos=s['c'], quat=C.quat(s['R']), size=s['h']+s['r'] if s['kind'] == 1 else [s['r'], s['h'][2], 0], rgba=[.35, .4, .45, .28 if s['name'] in ('station', 'cable arm') else 1], contype=0, conaffinity=0)
            w.add_geom(type=mujoco.mjtGeom.mjGEOM_BOX, pos=SO, size=[.03, .003, .03], rgba=[0, 1, 0, 1], contype=0, conaffinity=0); w.add_geom(type=mujoco.mjtGeom.mjGEOM_BOX, pos=K.st_to_rig((K.ST_FACE, 0, K.DISPLAY_Z)), quat=C.quat(Rz(D(K.ST_YAW))), size=[.004, .1, .06], rgba=[.2, .6, 1, 1], contype=0, conaffinity=0); mm = sp.compile(); R = mujoco.Renderer(mm, 420, 480); dd = mujoco.MjData(mm); ims = []
            for t in np.linspace(0, n-1, 32).astype(int):
                dd.qpos[:50] = Q[0][t][:50]; dd.mocap_pos[mm.body('plug').mocapid[0]] = Q[0][t][54:57]; dd.mocap_quat[mm.body('plug').mocapid[0]] = Q[0][t][57:61]; dd.mocap_pos[mm.body('flap').mocapid[0]] = HINGE; dd.mocap_quat[mm.body('flap').mocapid[0]] = C.quat(P.axang(G.AXIS, Q[0][t][53])); mujoco.mj_forward(mm, dd); c = mujoco.MjvCamera(); c.lookat[:] = (Q[0][t][0]*.7+.25, .72, .72); c.distance = 1.7; c.azimuth = 318; c.elevation = -24; R.update_scene(dd, c); im = Image.fromarray(R.render()); ImageDraw.Draw(im).text((8, 6), '%.1f s' % (t*DT), fill=(255, 80, 60)); ims.append(np.array(im))
            Image.fromarray(np.vstack([np.hstack(ims[i:i+8]) for i in range(0, 32, 8)])).resize((2400, 1050)).save(A.png.replace('.png', f'{part}.png'))
        B = Q.astype('<f4'); closed = np.frombuffer(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../public/rig-plans.bin'), 'rb').read(16+56)[16:], '<f4'); open(f'{A.out}/service{part}.bin', 'wb').write(struct.pack('<4siii', b'TGL2', len(B), B.shape[1], 0)+closed.tobytes()+B.tobytes()); print('  service%d.bin' % part, round(B.nbytes/1e6, 2), 'MB')
