"""TanitRLGym hall 2 and 3: a free standing Unitree G1 and a piece of a car with one door.

  python car_rig.py --robots <unitree_ros/robots> --out <folder>      writes car.xml (MuJoCo), car.bin (TanitGym engine), car.json (3D model, page)

World axes: x forward, y left, z up, ground z = 0, metres. The driver sits at x = 0, y = 0. The door is the left front door, hinged in front.
All sizes of the rig are here. The driver place (wheel, pedals, sitting posture) is the one of hall 1, lifted by LIFT."""
import argparse, json, os, struct
import numpy as np, mujoco
import build_model as H1
from build_model import motor, quat, Ry
def Rx(a): c, s = np.cos(a), np.sin(a); return np.array([[1, 0, 0], [0, c, -s], [0, s, c]])

LIFT = .20-.1119                                  # hall 1 has its heel plate at z = .1119; here the car floor is 200 mm above the ground
FLOOR_Z = .20
# The rig is a slice of the Audi Q4 of TaniWorld at 78 %: the G1 is 1.32 m tall, so it has the proportions of a person of 1.70 m in the real car.
Q4 = .78; Q4X, Q4Y = .105, .2476                    # forward = Q4 * y - Q4X, left = Q4 * |x| - Q4Y, up = Q4 * z  (x, y, z: metres in the car model)
HINGE = np.array([.62, .400]); DOOR_MAX = np.deg2rad(68); DOOR_I = 4.5; DOOR_M = 16.
DOOR = dict(visc=.8, fric=2.6, seal=55., sealAt=.06, latchForce=12., latchK=3000., latchD=60., armAt=.05, lockAt=.008, checkAt=.9076, checkE=1.14, checkW=.07)     # check: a detent holds the door half open, as in every real car
WHEEL_C = H1.WHEEL_C+[0, 0, LIFT]; EASY = np.array([.06, 0, .09])     # easy entry: the wheel moves forward and up while the door is open
RECL = H1.RECLINE
# ---- collision shapes: name, kind, frame (0 car, 1 door, 2 steering wheel: axes of the wheel, x along its axis, 3 steering column: moves with the wheel, does not turn), centre, half sizes or half length, turn, edge radius, stiffness N/m, damping, friction
# kind 0 ground, 1 box with round edges, 2 capsule from a to b
def box(name, lo, hi, r=.01, frame=0, R=None, kn=3e4, dn=150., mu=.8, **k):
    lo, hi = np.array(lo, float), np.array(hi, float); return dict(name=name, kind=1, frame=frame, c=(lo+hi)/2, h=(hi-lo)/2-r, r=r, R=np.eye(3) if R is None else R, kn=kn, dn=dn, mu=mu, **k)
def cap(name, a, b, r, frame=0, kn=2e4, dn=90., mu=.8, **k):
    a, b = np.array(a, float), np.array(b, float); d = b-a; L = np.linalg.norm(d); z = d/L; x = np.cross([0, 1, 0] if abs(z[1]) < .9 else [1, 0, 0], z); x /= np.linalg.norm(x); y = np.cross(z, x)
    return dict(name=name, kind=2, frame=frame, c=(a+b)/2, h=np.array([0, 0, L/2]), r=r, R=np.stack([x, y, z], 1), kn=kn, dn=dn, mu=mu, a=a, b=b, **k)
def tilted(name, c, h, R, **k): c, h = np.array(c, float), np.array(h, float); q = box(name, c-h, c+h, R=R, **k); return q
def along(d, x=(1., 0, 0)):
    """turn whose z axis is d and whose x axis is as near as possible to x"""
    z = np.array(d, float)/np.linalg.norm(d); y = np.cross(z, np.array(x)); y /= np.linalg.norm(y); return np.stack([np.cross(y, z), y, z], 1)
BACK_R = Ry(-RECL); BACK_P = np.array([-.150, 0, .72])                 # point on the surface of the backrest and its turn
RIG = [
    dict(name='ground', kind=0, frame=0, c=np.zeros(3), h=np.zeros(3), r=0., R=np.eye(3), kn=3e4, dn=150., mu=.9),
    box('floor', (-.36, -.42, .14), (.86, .27, FLOOR_Z)),
    # the sill with its rubber edge and the plastic cover below it: the calves lean against them while the robot stands up
    box('sill', (-.42, .255, .10), (.72, .359, .268), r=.012),
    box('sill cover', (-.42, .300, .155), (.72, .402, .196), r=.008),
    box('console', (-.30, -.42, .15), (.53, -.258, .470), r=.015),
    box('seat pan', (-.17, -.235, .29), (.125, .235, .393), r=.03, kn=7e3, dn=220., mu=.5),
    box('seat front', (.10, -.235, .33), (.335, .235, .425), r=.04, kn=7e3, dn=220., mu=.5),
    tilted('backrest', BACK_P+BACK_R@np.array([-.055, 0, .01]), (.055, .22, .31), BACK_R, r=.03, kn=1.2e4, dn=250., mu=.5),
    box('B pillar low', (-.460, .297, .16), (-.291, .455, .80), r=.02),
    tilted('B pillar', (-.375, .294, 1.00), (.075, .044, .205), along((-.10, -.37, 1.)), r=.02),
    # the roof edge down to its outer lip: the robot has to duck under it
    cap('roof rail', (-.385, .222, 1.222), (.05, .241, 1.183), .030),
    cap('roof rail front', (.05, .241, 1.183), (.35, .282, 1.074), .030),
    cap('A pillar', (.35, .282, 1.074), (.70, .341, .896), .030),
    box('hinge pillar', (.660, .240, .20), (.78, .385, .90), r=.015),
    box('dashboard', (.53, -.42, .70), (.82, .240, .86), r=.03),
    box('door low', (-.275, .370, .190), (.640, .460, .690), r=.012, frame=1),
    # outside of the door as it is drawn: waist line, the dish behind the handle, the waist line in front of the dish
    box('door waist', (-.240, .360, .680), (.640, .4525, .737), r=.006, frame=1),
    box('door dish', (-.240, .360, .725), (.640, .4350, .797), r=.006, frame=1),
    box('door waist front', (-.012, .400, .725), (.640, .4465, .768), r=.004, frame=1),
    box('door high', (-.280, .352, .685), (.640, .416, .885), r=.012, frame=1),
    tilted('door glass', (.055, .306, 1.02), (.285, .004, .150), np.array([[1, 0, 0], [0, np.cos(.386), -np.sin(.386)], [0, np.sin(.386), np.cos(.386)]]), r=.003, frame=1),
    # window post: the solid rail at the edge, which the hand holds, and the thin cover in front of it
    cap('door post', (-.309, .362, .88), (-.356, .248, 1.175), .016, frame=1, mu=1.),
    tilted('post cover', (-.276, .3167, 1.03), (.037, .0045, .135), along((-.20, -.36, 1.)), r=.003, frame=1),
    cap('door frame top', (-.356, .245, 1.182), (.06, .252, 1.172), .013, frame=1),
    cap('door frame front', (.06, .252, 1.172), (.363, .290, 1.053), .013, frame=1),
    cap('door frame low', (.363, .290, 1.053), (.605, .350, .925), .013, frame=1),
    # outer handle: the bow with a free opening of 104 mm (the hand is 88 mm wide) and its two solid ends
    box('outer handle', (-.182, .4835, .7415), (-.074, .5010, .7640), r=.005, frame=1, kn=4e4, dn=120., mu=1., grip=1),
    box('handle end rear', (-.226, .4250, .7420), (-.180, .4830, .7655), r=.006, frame=1, kn=4e4, dn=120., mu=1., grip=1),
    box('handle end front', (-.076, .4250, .7375), (-.030, .4860, .7625), r=.006, frame=1, kn=4e4, dn=120., mu=1., grip=1),
    cap('inner handle', (.150, .292, .600), (.215, .292, .750), .0136, frame=1, kn=4e4, dn=120., mu=1., grip=2),
    # steering wheel, everything but the rim (the rim is a torus of its own in the engine). The hands cannot pass through hub, spokes and paddles
    box('hub', (.0, -.041, -.041), (.034, .041, .041), r=.014, frame=2, kn=3e4, dn=100.),
    *[tilted(n, (.008, .080*np.cos(a), .080*np.sin(a)), (.007, .044, .015 if n != 'spoke low' else .018), Rx(a), r=.004, frame=2, kn=3e4, dn=100.) for n, a in (('spoke left', np.deg2rad(-34)), ('spoke right', np.deg2rad(214)), ('spoke low', np.deg2rad(270)))],
    *[box(n, (.0225, y-.026, .001), (.0295, y+.026, .035), r=.003, frame=2, kn=3e4, dn=100.) for n, y in (('paddle left', .070), ('paddle right', -.070))],
    cap('column', (.385, 0, .778), (.600, 0, .726), .037, frame=3),
    cap('stalks', (.391, -.082, .785), (.391, .082, .785), .007, frame=3),
]
GROUPS = ['left hand', 'right hand', 'left foot', 'right foot', 'left shin', 'right shin', 'left thigh', 'right thigh', 'pelvis', 'torso', 'head', 'left arm', 'right arm']
def spheres():
    """contact spheres of the robot: (body, position, radius, group). Hands and soles as in hall 1, the rest from the outlines of the official meshes"""
    # hall 1 needs only the inside of the hand; here back of the hand and wrist can touch door, spokes and handle, too
    back = lambda side, s, g: [(f'{side}_wrist_yaw_link', (x, y*s, z), r, g) for x, y, z, r in ((.060, .004, .020, .020), (.060, .004, -.020, .020), (.104, .010, .027, .0145), (.104, .010, -.027, .0145), (.012, .003, 0., .028))]
    out = [q for q in H1.spheres() if q[3] == 0]+back('left', 1, 0)+[q for q in H1.spheres() if q[3] == 1]+back('right', -1, 1)
    for s, side in ((1, 'left'), (-1, 'right')):
        i = 0 if s > 0 else 1; add = lambda b, p, r, g: out.append((b, (p[0], p[1]*s, p[2]), r, g))
        for x, y in ((-.050, .022), (-.050, -.022), (.045, .026), (.045, -.026), (.122, .020), (.122, -.020)): add(f'{side}_ankle_roll_link', (x, y, -.0234), .012, 2+i)
        for p, r in (((.022, 0, -.005), .042), ((.024, 0, -.12), .038), ((.0, 0, -.25), .034), ((-.001, 0, -.105), .035), ((-.001, 0, -.178), .031)): add(f'{side}_knee_link', p, r, 4+i)
        for b, p, r in (('hip_yaw', (-.012, 0, -.075), .05), ('hip_yaw', (-.035, 0, -.165), .055), ('hip_pitch', (0, .055, -.025), .05), ('hip_roll', (.028, 0, -.070), .05)): add(f'{side}_{b}_link', p, r, 6+i)
    for y in (.045, -.045): out.append(('pelvis', (0, y, -.100), .055, 8))
    out.append(('pelvis', (.005, 0, -.04), .06, 8))
    for y in (.07, -.07): out.append(('torso_link', (-.062, y, .19), .03, 9))
    for y in (.05, -.05): out.append(('torso_link', (-.022, y, .055), .045, 9))
    for y in (.055, -.055): out.append(('torso_link', (.032, y, .20), .052, 9))
    for y in (.075, -.075): out.append(('torso_link', (.0, y, .29), .05, 9))
    out.append(('torso_link', (.005, 0, .415), .078, 10))
    for s, side in ((1, 'left'), (-1, 'right')):
        for b, p, r in (('shoulder_roll', (0, .015, -.03), .042), ('elbow', (.0, .0, .0), .036), ('elbow', (.075, 0, 0), .033), ('wrist_pitch', (.03, 0, 0), .030), ('shoulder_roll', (0, -.002, -.090), .035)): out.append((f'{side}_{b}_link', (p[0], p[1]*s, p[2]), r, 11 if s > 0 else 12))
    return out
def pairs(S):
    """pairs of spheres of the robot that must not pass through each other (soft contact between two links)"""
    idx = {g: [i for i, q in enumerate(S) if q[3] == g] for g in range(13)}; P = []
    # one sphere of the hand for this purpose: the palm; of the foot: middle and toe
    palm = [idx[0][0], idx[1][0]]; foot = [[idx[2][k] for k in (0, 2, 4)]+[idx[2][k] for k in (1, 3, 5)], [idx[3][k] for k in (0, 2, 4)]+[idx[3][k] for k in (1, 3, 5)]]
    for a in (idx[4][:3], ): P += [(i, j) for i in a for j in idx[5][:3]]
    P += [(i, j) for i in idx[6][:2] for j in idx[7][:2]]+[(i, j) for i in idx[4][:1] for j in idx[7][1:2]]+[(i, j) for i in idx[6][1:2] for j in idx[5][:1]]
    P += [(foot[0][k], j) for k in (1, 4) for j in (foot[1][1], foot[1][4], idx[5][2])]+[(foot[1][k], idx[4][2]) for k in (1, 4)]
    for s in (0, 1):
        arm = idx[11+s][1:4]+[palm[s]]
        P += [(i, j) for i in arm for j in idx[6][:2]+idx[7][:2]+idx[4+s][:1]]+[(i, j) for i in arm for j in [idx[9][4+s], idx[9][2+s], idx[8][s]]]
    # the arms cross at large wheel angles
    P += [(i, j) for i in idx[11][1:4]+[idx[0][0], idx[0][2]] for j in idx[12][1:4]+[idx[1][0], idx[1][2]]]
    return P

def build(robots):
    """MuJoCo scene with the same shapes"""
    spec = mujoco.MjSpec.from_file(os.path.join(robots, 'g1_description/g1_29dof_with_hand_rev_1_0.xml'))
    spec.option.timestep = .001; spec.option.integrator = mujoco.mjtIntegrator.mjINT_IMPLICITFAST; spec.option.cone = mujoco.mjtCone.mjCONE_ELLIPTIC; spec.option.iterations = 50
    for g in list(spec.geoms):
        if g.name == 'floor': spec.delete(g)
    for a in list(spec.actuators): spec.delete(a)
    for s in list(spec.sensors): spec.delete(s)
    for g in spec.geoms: g.contype = 0; g.conaffinity = 0
    for j in spec.joints:
        if j.type == mujoco.mjtJoint.mjJNT_FREE: continue
        a, t, kp, kd = motor(j.name); j.armature = a; j.actfrclimited = 1; j.actfrcrange = [-t, t]
        act = spec.add_actuator(name=j.name.replace('_joint', ''), target=j.name, trntype=mujoco.mjtTrn.mjTRN_JOINT)
        act.gaintype = mujoco.mjtGain.mjGAIN_FIXED; act.biastype = mujoco.mjtBias.mjBIAS_AFFINE; act.gainprm[0] = kp; act.biasprm[1] = -kp; act.biasprm[2] = -kd; act.forcelimited = 1; act.forcerange = [-t, t]
    w = spec.worldbody; door = w.add_body(name='door', pos=[HINGE[0], HINGE[1], 0]); door.explicitinertial = True; door.mass = DOOR_M; door.ipos = [-.42, 0, .5]; I = DOOR_I-DOOR_M*.42**2; door.inertia = [2., I+.2, I]
    door.add_joint(name='door', type=mujoco.mjtJoint.mjJNT_HINGE, axis=[0, 0, -1], range=[-.002, DOOR_MAX], limited=1, damping=[DOOR['visc'], 0, 0], frictionloss=DOOR['fric'], solref_limit=[.01, 1.])
    colour = {'seat': [.12, .12, .14, 1], 'backrest': [.12, .12, .14, 1], 'door': [.10, .42, .40, 1], 'ground': [.55, .57, .58, 1], 'outer': [.9, .9, .9, 1], 'inner': [.9, .9, .9, 1], 'door glass': [.6, .8, .9, .25]}
    for q in RIG:
        if q['frame'] > 1: continue
        b = door if q['frame'] else w; p = q['c']-(np.array([*HINGE, 0]) if q['frame'] else 0); c = colour.get(q['name'], colour.get(q['name'].split()[0], [.45, .47, .5, 1]))
        kw = dict(name=q['name'], contype=1, conaffinity=2, condim=4, friction=[q['mu'], .005, .0001], solref=[.006, 1.], solimp=[.95, .99, .001, .5, 2], rgba=c)
        if q['kn'] < 2e4: kw.update(contype=0, conaffinity=0)                    # foam: applied as a true spring, see Foam
        if q['kind'] == 0: b.add_geom(type=mujoco.mjtGeom.mjGEOM_PLANE, size=[4, 4, .1], **kw)
        elif q['kind'] == 1: b.add_geom(type=mujoco.mjtGeom.mjGEOM_BOX, pos=p, quat=quat(q['R']), size=q['h']+q['r'], **kw)
        else: b.add_geom(type=mujoco.mjtGeom.mjGEOM_CAPSULE, pos=p, quat=quat(q['R']), size=[q['r'], q['h'][2], 0], **kw)
    RW = Ry(H1.WHEEL_TILT); col = w.add_body(name='column', mocap=True)
    for q in RIG:                          # hub, spokes, paddles, column. The wheel stands straight here: this check covers the door part
        if q['frame'] < 2: continue
        p, R = (WHEEL_C+EASY+RW@q['c'], RW@q['R']) if q['frame'] == 2 else (q['c']+EASY, q['R']); kw = dict(name=q['name'], pos=p, quat=quat(R), contype=1, conaffinity=2, condim=4, friction=[q['mu'], .005, .0001], solref=[.006, 1.], rgba=[.2, .2, .22, 1])
        if q['kind'] == 1: col.add_geom(type=mujoco.mjtGeom.mjGEOM_BOX, size=q['h']+q['r'], **kw)
        else: col.add_geom(type=mujoco.mjtGeom.mjGEOM_CAPSULE, size=[q['r'], q['h'][2], 0], **kw)
    for i in range(32):
        a, c = 2*np.pi*i/32, 2*np.pi*(i+1)/32; f = [WHEEL_C+EASY+RW@np.array([0, H1.RIM_R*np.cos(t), H1.RIM_R*np.sin(t)]) for t in (a, c)]
        col.add_geom(name=f'rim{i}', type=mujoco.mjtGeom.mjGEOM_CAPSULE, fromto=[*f[0], *f[1]], size=[H1.RIM_r, 0, 0], contype=1, conaffinity=2, friction=[1., .005, .0001], rgba=[.1, .1, .1, 1])
    for i, (bn, p, r, g) in enumerate(spheres()): spec.body(bn).add_geom(name=f'c{i}', type=mujoco.mjtGeom.mjGEOM_SPHERE, pos=p, size=[r, 0, 0], rgba=[1, .35, .1, .8], group=3, contype=2, conaffinity=1, condim=4, friction=[1., .005, .0001])
    w.add_light(pos=[.5, 2.5, 3], dir=[-.1, -.6, -1]); w.add_light(pos=[-2, 1.5, 3], dir=[.5, -.3, -1]); spec.visual.global_.offwidth = 1600; spec.visual.global_.offheight = 1200
    return spec

def seated(h1):
    """sitting posture with both hands on the wheel: result of hall 1"""
    j = json.load(open(h1)); q = np.array(j['q0']); return j, q
def export(m, h1, path):
    """arrays for the engine: header, int32 block, float32 block. Order: see gym/engine/body.h, Model::load"""
    H, qs = seated(h1); bodies = [b for b in range(1, m.nbody) if m.body(b).name not in ('door', 'column')]; idx = {b: i for i, b in enumerate(bodies)}; nb = len(bodies); nd = nb+5; I, F = [], []
    fi = lambda *a: I.extend(int(x) for v in a for x in np.ravel(v)); ff = lambda *a: F.extend(float(x) for v in a for x in np.ravel(v))
    par, axis, Rf, pf, mass, com, inr = [], [], [], [], [], [], []; arm, kp, kd, tl, lo, hi, vl = (np.zeros(nd) for _ in range(7)); names = []
    for i, b in enumerate(bodies):
        par.append(idx.get(m.body_parentid[b], -1)); R = np.zeros(9); mujoco.mju_quat2Mat(R, m.body_quat[b]); Rf.append(R if i else np.eye(3).ravel()); pf.append(m.body_pos[b].copy() if i else np.zeros(3)); mass.append(m.body_mass[b]); com.append(m.body_ipos[b].copy())
        Q = np.zeros(9); mujoco.mju_quat2Mat(Q, m.body_iquat[b]); Q = Q.reshape(3, 3); T = Q@np.diag(m.body_inertia[b])@Q.T; inr.append([T[0,0], T[1,1], T[2,2], T[0,1], T[0,2], T[1,2]])
        if i == 0: axis.append(-1); continue
        j = m.body_jntadr[b]; ax = m.jnt_axis[j]; axis.append(int(np.argmax(ax))); k = 5+i; n = m.joint(j).name; arm[k], tl[k], kp[k], kd[k] = motor(n); lo[k], hi[k] = m.jnt_range[j]; vl[k] = {25.: 37., 88.: 32., 139.: 20., 50.: 37., 5.: 22.}.get(tl[k], 20.); names.append(n.replace('_joint', ''))
    S = spheres(); PR = pairs(S); bid = {m.body(b).name: i for b, i in idx.items()}
    # foot contact spheres of hall 1 use the same pedals; geometry of wheel and pedals from hall 1
    fi([nb, nd, len(S), len(RIG), len(PR)], par, axis, [bid[s[0]] for s in S], [s[3] for s in S], [q['kind'] for q in RIG], [q['frame'] for q in RIG], [q.get('grip', 0) for q in RIG], PR)
    ff(Rf, pf, mass, com, inr, arm, kp, kd, tl, lo, hi, vl, [s[1] for s in S], [s[2] for s in S])
    for q in RIG: ff(q['c'], q['h'], q['R'], [q['r'], q['kn'], q['dn'], q['mu']])
    ff(HINGE, [DOOR_I, DOOR_MAX], [DOOR[k] for k in ('visc', 'fric', 'seal', 'sealAt', 'latchForce', 'latchK', 'latchD', 'armAt', 'lockAt')], WHEEL_C, EASY, [H1.WHEEL_TILT, H1.RIM_R, H1.RIM_r, .018+.004, .22, .045, .025])
    piv = np.array(H['pivot']); Iy = .0052+.003+.55*(.0549**2+.1178**2); mgx = .55*9.81
    ff([piv[0], piv[2]+LIFT, H1.THROTTLE_Y, H1.BRAKE_Y], H1.FACE, [H1.FACE_TILT], H1.FACE_H, [Iy, .436332, 7.0, -.025, .06, .025, 15.55, -.02, .12, .04, mgx*-.0549, mgx*.1178])
    ff(np.array(H['restP'])+[0, 0, LIFT], np.array(H['restR']).reshape(3, 3)[:, 2])
    raw = struct.pack('<4sii', b'TGC1', len(I), len(F))+np.array(I, '<i4').tobytes()+np.array(F, '<f4').tobytes(); open(path+'.bin', 'wb').write(raw)
    clean = lambda q: {k: (np.round(v, 5).tolist() if isinstance(v, np.ndarray) else v) for k, v in q.items()}
    json.dump(dict(bodies=[m.body(b).name for b in bodies], joints=names, seated=qs.tolist(), seatedU=H['u0'], rig=[clean(q) for q in RIG], hinge=HINGE.tolist(), doorMax=DOOR_MAX, wheel=dict(center=WHEEL_C.tolist(), easy=EASY.tolist(), tilt=H1.WHEEL_TILT, R=H1.RIM_R, r=H1.RIM_r), pivot=[piv[0], 0, piv[2]+LIFT], lift=LIFT, floorZ=FLOOR_Z, recline=RECL,
        backP=BACK_P.tolist(), kp=kp[6:].tolist(), kd=kd[6:].tolist(), limit=tl[6:].tolist(), lo=lo[6:].tolist(), hi=hi[6:].tolist(), spheres=[[bid[s[0]], *s[1], s[2], s[3]] for s in S]), open(path+'.json', 'w'), indent=1)
    print('exported', nb, 'bodies', nd, 'dofs', len(S), 'spheres', len(RIG), 'shapes', len(PR), 'pairs', len(raw), 'bytes, mass', round(sum(mass), 2))

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--h1', required=True, help='g1.json of hall 1'); ap.add_argument('--out', required=True); A = ap.parse_args()
    os.makedirs(A.out, exist_ok=True); spec = build(A.robots); m = spec.compile(); export(m, A.h1, os.path.join(A.out, 'car'))
