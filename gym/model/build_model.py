"""TanitRLGym: put an official Unitree robot into the Tanit driver place.

  python build_model.py --robots <unitree_ros/robots> --out <folder>

Reads the unmodified Unitree MJCF, adds seat (belt = 6 springs), wheel, throttle and brake, fits the driver place to the
robot by inverse kinematics, and writes
  <out>/g1.xml        reference scene for MuJoCo (simple contact spheres, the same ones the fast engine uses)
  <out>/g1_full.xml   reference scene with Unitree's own collision meshes on the hands and a wheel with spokes
  <out>/g1.bin/json   the same model as flat arrays for the TanitGym engine
World axes: x forward, y left, z up, metres. The wheel turns about its own x axis; a positive angle lifts the left hand: right turn.
Pedal and wheel data (springs, inertia, travel, faces) are those of the TanitDriverBot rig (models/fanatec_rig.xml)."""
import argparse, json, struct, os
import numpy as np, mujoco
from scipy.optimize import least_squares

# ---- Unitree motor data (unitree_rl_mjlab g1_constants.py, Apache-2.0): rotor inertia through the gears, torque limits
def refl(r, g): return r[0]*(g[1]*g[2])**2 + r[1]*g[2]**2 + r[2]
A5020 = refl((.139e-4, .017e-4, .169e-4), (1, 1+46/18, 1+56/16))
A7514 = refl((.489e-4, .098e-4, .533e-4), (1, 4.5, 1+48/22))
A7522 = refl((.489e-4, .109e-4, .738e-4), (1, 4.5, 5))
A4010 = refl((.068e-4, 0, 0), (1, 5, 5))
W, Z = 10*2*np.pi, 2.0
def motor(name):
    """armature, torque limit, kp, kd"""
    for keys, a, t in ((('hip_pitch','hip_yaw','waist_yaw'), A7514, 88.), (('hip_roll','knee'), A7522, 139.), (('waist_roll','waist_pitch','ankle'), 2*A5020, 50.),
                       (('wrist_pitch','wrist_yaw'), A4010, 5.), (('shoulder','elbow','wrist_roll'), A5020, 25.)):
        if any(k in name for k in keys): return a, t, a*W*W, 2*Z*a*W
    # Dex3-1 fingers: limits from the MJCF, gains as in Unitree's teleoperation (kp 1.5, kd 0.2); the rotor inertia is not published: assumption 1e-3
    return 1e-3, 2.45 if 'thumb_0' in name else 1.4, 1.5, .1

RIM_R, RIM_r = .135, .015            # 300 mm wheel, 30 mm rim
RECLINE = np.deg2rad(12); PELVIS_Z = .47
WHEEL_C = np.array([.345, 0, .700]);     # high enough that the hands pass over the thighs in tight turns
WHEEL_TILT = np.deg2rad(14); GRIP_ANGLE = np.deg2rad(8)
PEDAL_X, THROTTLE_Y, BRAKE_Y = .0, -.170, -.050
SEAT_K = (3.0e4, 3.0e4, 4.0e4, 1200., 1200., 1200.); SEAT_D = (500., 500., 700., 25., 25., 25.)
# Pedals: lever arm and travel of the rig, but the plate leans away from the driver, parallel to the sole (as in a car). SOLE: angle of the
# sole above the floor at rest, right and left foot; the plate stands at 90 degrees minus this angle from the vertical.
SOLE_R, SOLE_L = np.deg2rad(56), np.deg2rad(48)
HIT = np.array([-.022, 0, .1950]); FACE_TILT = np.pi/2-SOLE_R          # HIT: where the ball of the foot touches at rest
# The plate reaches from 55 mm above this point down to 15 mm above the heel plate, like the long throttle plate of a car. With a short
# plate the toes could slip under it in a fast change from brake to throttle and the foot was caught there.
FACE_H = np.array([.006, .030, .087]); FACE = HIT+np.array([np.sin(FACE_TILT), 0, np.cos(FACE_TILT)])*(.055-.087)
def Ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c,0,s],[0,1,0],[-s,0,c]])
def quat(R): q = np.zeros(4); mujoco.mju_mat2Quat(q, np.asarray(R, float).ravel()); return q

def spheres():
    """contact spheres: (body, position, radius, group). group 0 left hand, 1 right hand, 2 left foot, 3 right foot, 4 back, 5 thigh"""
    out = []
    for s, side in ((1, 'left'), (-1, 'right')):
        g = 0 if s > 0 else 1
        for x, z in ((.088, .022), (.088, -.022), (.114, .024), (.114, -.024)): out.append((f'{side}_wrist_yaw_link', (x, -.0053*s, z), .012, g))
        for f in ('index', 'middle'):
            for x in (.014, .038): out.append((f'{side}_hand_{f}_0_link', (x, -.0010*s, 0), .012, g))
            for x in (.016, .040): out.append((f'{side}_hand_{f}_1_link', (x, 0, 0), .0092, g))
        for y in (-.014, -.038): out.append((f'{side}_hand_thumb_1_link', (.001, y*s, 0), .012, g))
        for y in (-.016, -.040): out.append((f'{side}_hand_thumb_2_link', (0, y*s, 0), .0092, g))
    for s, side in ((1, 'left'), (-1, 'right')):
        g = 2 if s > 0 else 3
        for x, y in ((-.050, .022), (-.050, -.022), (.060, .026), (.060, -.026), (.122, .020), (.122, -.020), *(((.006, .024), (.006, -.024)) if g == 3 else ())): out.append((f'{side}_ankle_roll_link', (x, y, -.0234), .012, g))
    for y in (.07, -.07): out.append(('torso_link', (-.062, y, .19), .03, 4))
    for side in ('left', 'right'): out.append((f'{side}_hip_yaw_link', (-.012, 0, -.075), .05, 5))
    return out

def build(robots, full=False):
    spec = mujoco.MjSpec.from_file(os.path.join(robots, 'g1_description/g1_29dof_with_hand_rev_1_0.xml'))
    spec.option.timestep = .001; spec.option.integrator = mujoco.mjtIntegrator.mjINT_IMPLICITFAST; spec.option.cone = mujoco.mjtCone.mjCONE_ELLIPTIC
    spec.option.iterations = 50
    for g in list(spec.geoms):
        if g.name == 'floor': spec.delete(g)
    # remove the free base: the pelvis sits on six springs (seat foam and belt)
    pel = spec.body('pelvis')
    for j in list(pel.joints): spec.delete(j)
    for a in list(spec.actuators): spec.delete(a)
    for s in list(spec.sensors): spec.delete(s)
    pel.pos = [0, 0, PELVIS_Z]; pel.quat = quat(Ry(-RECLINE))
    for i, n in enumerate(('x','y','z','rx','ry','rz')):
        pel.add_joint(name='seat_'+n, type=mujoco.mjtJoint.mjJNT_SLIDE if i < 3 else mujoco.mjtJoint.mjJNT_HINGE, axis=np.eye(3)[i % 3], stiffness=[SEAT_K[i], 0, 0], damping=[SEAT_D[i], 0, 0], limited=0)
    for g in spec.geoms:
        g.contype = 0; g.conaffinity = 0
        if full and g.type == mujoco.mjtGeom.mjGEOM_MESH and g.parent.name and ('hand_' in g.parent.name or 'wrist_yaw' in g.parent.name) and 'visual' not in str(g.classname.name) and g.group == 0:
            g.contype = 2; g.conaffinity = 1; g.condim = 4; g.friction = [1.0, .005, .0001]
    for j in spec.joints:
        if j.name.startswith('seat_'): continue
        a, t, kp, kd = motor(j.name); j.armature = a; j.actfrclimited = 1; j.actfrcrange = [-t, t]
        act = spec.add_actuator(name=j.name.replace('_joint', ''), target=j.name, trntype=mujoco.mjtTrn.mjTRN_JOINT)
        act.gaintype = mujoco.mjtGain.mjGAIN_FIXED; act.biastype = mujoco.mjtBias.mjBIAS_AFFINE
        act.gainprm[0] = kp; act.biasprm[1] = -kp; act.biasprm[2] = -kd; act.forcelimited = 1; act.forcerange = [-t, t]
    w = spec.worldbody
    con = dict(contype=1, conaffinity=2, condim=4, friction=[1.0, .005, .0001], solref=[.006, 1.], solimp=[.95, .99, .001, .5, 2])
    # wheel
    b = w.add_body(name='wheel', pos=WHEEL_C, quat=quat(Ry(WHEEL_TILT)))
    b.explicitinertial = True; b.mass = 1.35; b.inertia = [.018, .010, .010]; b.ipos = [0, 0, 0]
    b.add_joint(name='wheel', type=mujoco.mjtJoint.mjJNT_HINGE, axis=[1,0,0], stiffness=[.22,0,0], damping=[.045,0,0], frictionloss=.025, armature=.004, limited=0)
    n = 32
    for i in range(n):
        a, c = 2*np.pi*i/n, 2*np.pi*(i+1)/n
        b.add_geom(name=f'rim{i}', type=mujoco.mjtGeom.mjGEOM_CAPSULE, fromto=[0, RIM_R*np.cos(a), RIM_R*np.sin(a), 0, RIM_R*np.cos(c), RIM_R*np.sin(c)], size=[RIM_r,0,0], rgba=[.1,.1,.1,1], **con)
    for a in np.deg2rad((-20, 200, 270)):
        p = np.array([.012, .085*np.cos(a), .085*np.sin(a)]); q = quat(np.array([[1,0,0],[0,np.cos(a),-np.sin(a)],[0,np.sin(a),np.cos(a)]]))
        kw = con if full else dict(contype=0, conaffinity=0)
        b.add_geom(name=f'spoke{int(round(np.rad2deg(a)))}', type=mujoco.mjtGeom.mjGEOM_BOX, pos=p, quat=q, size=[.004, .045, .013], rgba=[.3,.3,.33,1], **kw)
    b.add_geom(name='hub', type=mujoco.mjtGeom.mjGEOM_CYLINDER, pos=[.02,0,0], quat=quat(Ry(np.pi/2)), size=[.045,.02,0], rgba=[.15,.15,.16,1], contype=0, conaffinity=0)
    # pedals (pivot position is filled in by fit())
    for name, y, k, sr, dmp, fl in (('throttle', THROTTLE_Y, 7.0, -.025, .06, .025), ('brake', BRAKE_Y, 15.55, -.02, .12, .04)):
        b = w.add_body(name=name, pos=[.5, y, .1])
        b.explicitinertial = True; b.mass = .55; b.inertia = [.0045, .0052, .0012]; b.ipos = [-.0549, 0, .1178]
        b.add_joint(name=name, type=mujoco.mjtJoint.mjJNT_HINGE, axis=[0,1,0], range=[0, .436332], limited=1, stiffness=[k,0,0], springref=sr, damping=[dmp,0,0], frictionloss=fl, armature=.003, solref_limit=[.01,1.])
        b.add_geom(name=name+'_face', type=mujoco.mjtGeom.mjGEOM_BOX, pos=FACE, quat=quat(Ry(FACE_TILT)), size=FACE_H, rgba=[.75,.77,.8,1] if name=='throttle' else [.15,.15,.16,1], **con)
        b.add_geom(type=mujoco.mjtGeom.mjGEOM_CAPSULE, fromto=[0,0,0,*(FACE+Ry(FACE_TILT)@[.01,0,0])], size=[.007,0,0], rgba=[.3,.3,.33,1], contype=0, conaffinity=0)
    w.add_geom(name='heel', type=mujoco.mjtGeom.mjGEOM_BOX, pos=[.4,0,.05], size=[.17,.24,.004], rgba=[.55,.57,.6,1], **con)
    w.add_geom(name='footrest', type=mujoco.mjtGeom.mjGEOM_BOX, pos=[.5,.12,.1], size=[.004,.05,.12], rgba=[.55,.57,.6,1], **con)
    w.add_geom(name='backrest', type=mujoco.mjtGeom.mjGEOM_BOX, pos=[-.2,0,.7], size=[.02,.19,.28], rgba=[.1,.1,.12,.6], **con)
    w.add_geom(name='cushion', type=mujoco.mjtGeom.mjGEOM_BOX, pos=[.2,0,.4], size=[.16,.2,.03], rgba=[.1,.1,.12,.6], contype=0, conaffinity=0)   # foam: see Foam
    w.add_geom(name='floor', type=mujoco.mjtGeom.mjGEOM_PLANE, size=[3,3,.1], rgba=[.75,.76,.78,1], contype=0, conaffinity=0)
    w.add_light(pos=[.5,-1.5,2.5], dir=[-.1,.5,-1]); w.add_light(pos=[-1,1.5,2.5], dir=[.4,-.5,-1])
    for i, (bn, p, r, g) in enumerate(spheres()):
        if full and g < 2: continue
        spec.body(bn).add_geom(name=f'c{i}', type=mujoco.mjtGeom.mjGEOM_SPHERE, pos=p, size=[r,0,0], rgba=[1,.35,.1,.8], group=3, contype=2, conaffinity=1, condim=4, friction=[1.0,.005,.0001])
    spec.visual.global_.offwidth = 1600; spec.visual.global_.offheight = 1000
    return spec

ARM = ['shoulder_pitch','shoulder_roll','shoulder_yaw','elbow','wrist_roll','wrist_pitch','wrist_yaw']; LEG = ['hip_pitch','hip_roll','hip_yaw','knee','ankle_pitch','ankle_roll']
GRASP = np.array([.106, -.0380, 0.])   # centre of the closed hand in the left wrist_yaw frame
FINGERS = {'thumb_0': 0., 'thumb_1': .55, 'thumb_2': .85, 'middle_0': -1.05, 'middle_1': -1.25, 'index_0': -1.05, 'index_1': -1.25}

class Fit:
    def __init__(self, m):
        self.m, self.d = m, mujoco.MjData(m)
    def adr(self, n): return self.m.joint(n).qposadr[0]
    def lim(self, n): return self.m.jnt_range[self.m.joint(n).id]
    def arm(self, side, theta, q0, w=.12):
        """arm angles that hold the rim at wheel angle theta without letting go; hand may swivel about the rim"""
        m, d = self.m, self.d; s = 1 if side == 'left' else -1
        a = (GRIP_ANGLE if s > 0 else np.pi-GRIP_ANGLE) + theta          # +theta about +x: left hand goes up?  y->z, so + is counter-clockwise seen from behind the wheel axis
        RW = Ry(WHEEL_TILT); p = WHEEL_C + RW@np.array([0, np.cos(a), np.sin(a)])*RIM_R; t = RW@np.array([0, -np.sin(a), np.cos(a)])*s
        ids = [self.adr(f'{side}_{n}_joint') for n in ARM]; L = np.array([self.lim(f'{side}_{n}_joint') for n in ARM]); b = m.body(f'{side}_wrist_yaw_link').id; g = GRASP*[1, s, 1]
        ax = RW@np.array([1., 0, 0])
        def f(q):
            d.qpos[ids] = q; mujoco.mj_kinematics(m, d); X = d.xmat[b].reshape(3, 3)
            return np.concatenate([(d.xpos[b]+X@g-p)*60, (X[:, 2]-t)*5, (q-q0)*w, [.5*(1-X[:, 0]@ax)]])
        r = least_squares(f, np.clip(q0, L[:, 0]+.04, L[:, 1]-.04), bounds=(L[:, 0]+.03, L[:, 1]-.03)); e = f(r.x)
        return r.x, np.linalg.norm(e[:3])/60, np.rad2deg(np.linalg.norm(e[3:6])/5)

def fit(spec):
    m = spec.compile(); F = Fit(m); d = F.d; out = {}
    s_ = lambda side: 1 if side == 'left' else -1
    for side in ('left', 'right'):
        s = s_(side); q, ep, eo = F.arm(side, 0., np.array([-.45, .25*s, 0, .35, -.2*s, .3, -.2*s])); assert ep < .002 and eo < 3, (ep, eo)
        for n, v in zip(ARM, q): d.qpos[F.adr(f'{side}_{n}_joint')] = out[f'{side}_{n}_joint'] = v
        for n, v in FINGERS.items():
            v = v if n == 'thumb_0' or s > 0 else -v; d.qpos[F.adr(f'{side}_hand_{n}_joint')] = out[f'{side}_hand_{n}_joint'] = v
    # legs: comfortable posture, right foot on the throttle face, left foot on the rest
    for side in ('left', 'right'):
        s = s_(side); b = m.body(f'{side}_ankle_roll_link').id; ids = [F.adr(f'{side}_{n}_joint') for n in LEG]; L = np.array([F.lim(f'{side}_{n}_joint') for n in LEG])
        yt = THROTTLE_Y if s < 0 else .13; foot = Ry(-(SOLE_R if s < 0 else SOLE_L))
        q0 = np.array([-1.50, .05*s, 0, 1.0, -.26 if s < 0 else -.12, 0])
        def f(q):
            d.qpos[ids] = q; mujoco.mj_kinematics(m, d); X = d.xmat[b].reshape(3, 3)
            return np.concatenate([[(d.xpos[b][1]-yt)*30], (X-foot).ravel()*2, (q-q0)*[.6,.3,.3,.6,.1,.3]])
        q = least_squares(f, q0, bounds=(L[:, 0]+.03, L[:, 1]-.03)).x; f(q)
        for n, v in zip(LEG, q): out[f'{side}_{n}_joint'] = v
        out[side+'_ankle'] = d.xpos[b].copy(); out[side+'_footR'] = d.xmat[b].reshape(3, 3).copy()
    # pedal pivot: the ball of the right foot touches the middle of the throttle face at rest
    R, a = out['right_footR'], out['right_ankle']; ball = a+R@np.array([.085, 0, -.0354]); N = Ry(FACE_TILT)
    pivot = ball - HIT + N@np.array([FACE_H[0], 0, 0]); out['pivot'] = np.array([pivot[0]+.001, 0, pivot[2]])
    heel = a+R@np.array([-.050, 0, -.0234]); out['heel_z'] = heel[2]-.012
    Rl, al = out['left_footR'], out['left_ankle']; out['rest_p'] = al+Rl@np.array([.045, 0, -.0354]); out['rest_n'] = -Rl[:, 2]*-1.
    for n in ('throttle', 'brake'): b = spec.body(n); b.pos = [out['pivot'][0], THROTTLE_Y if n == 'throttle' else BRAKE_Y, out['pivot'][2]]
    # floor plate under the heel, foot rest under the left sole, backrest behind the torso spheres
    spec.geom('heel').pos = [out['pivot'][0]-.20, 0, out['heel_z']-.004]     # foot board, 340 mm: the heel stays on it in every posture
    g = spec.geom('footrest'); X = Rl@Ry(0); g.pos = out['rest_p']-Rl[:, 2]*.004; g.quat = quat(Rl@np.array([[0,0,1],[0,1,0],[-1,0,0]]).T); g.size = [.004, .055, .12]
    m2 = spec.compile(); d2 = mujoco.MjData(m2)
    for k, v in out.items():
        if k.endswith('_joint'): d2.qpos[m2.joint(k).qposadr[0]] = v
    mujoco.mj_kinematics(m2, d2); T = m2.body('torso_link').id; X = d2.xmat[T].reshape(3, 3); c = d2.xpos[T]+X@np.array([-.062, 0, .19]); n = X[:, 0]
    bot = [d2.xpos[m2.body(b).id]+d2.xmat[m2.body(b).id].reshape(3, 3)@np.array(p_) - [0, 0, r_] for b, p_, r_, g_ in spheres() if g_ == 5]
    out['cushion_z'] = min(b_[2] for b_ in bot)+.004; g = spec.geom('cushion'); g.pos = [bot[0][0], 0, out['cushion_z']-.03]
    out['back_p'] = c-n*.0305; out['back_n'] = n; g = spec.geom('backrest'); g.pos = out['back_p']-n*.02+X[:, 2]*.02; g.quat = quat(X)
    return out

class Foam:
    """seat foam under the thighs as a true spring and damper (6 kN/m, 200 Ns/m, friction 0.5), the same law as in the fast engine;
    a MuJoCo contact cannot be given a stiffness in N/m"""
    def __init__(self, m, z): self.b = [(m.body(b).id, np.array(p, float), r) for b, p, r, g in spheres() if g == 5]; self.z = z; self.J = np.zeros((3, m.nv))
    def apply(self, m, d):
        d.qfrc_applied[:] = 0
        for b, p, r in self.b:
            c = d.xpos[b]+d.xmat[b].reshape(3, 3)@p; pen = r-(c[2]-self.z)
            if pen <= 0: continue
            c[2] -= r-.5*pen; mujoco.mj_jac(m, d, self.J, None, c, b); v = self.J@d.qvel; fn = max(0., 6e3*pen-200*v[2]); s = np.sqrt(v[0]**2+v[1]**2+9e-6); d.qfrc_applied += self.J.T@np.array([-.5*fn*v[0]/s, -.5*fn*v[1]/s, fn])

def settle(spec, pose):
    """balanced rest posture: strong servos hold the pose, the fingers close with a fixed pull; then every motor target is moved by
    torque / kp, so that the soft Unitree gains carry the same load with action 0"""
    m = spec.compile(); d = mujoco.MjData(m); m.opt.timestep = .001
    for k, v in pose.items():
        if k.endswith('_joint'): d.qpos[m.joint(k).qposadr[0]] = v
    tgt = {}; close = dict(thumb_1=.45, thumb_2=.5, middle_0=-.45, middle_1=-.5, index_0=-.45, index_1=-.5, thumb_0=0.)
    for a in range(m.nu):
        n = m.actuator(a).name; j = m.actuator_trnid[a, 0]; q = d.qpos[m.jnt_qposadr[j]]
        if 'hand_' in n: tgt[n] = q+close[n.split('hand_')[1]]*(1 if n.startswith('left') else -1)
        else: tgt[n] = q; m.actuator_gainprm[a, 0] *= 40; m.actuator_biasprm[a, 1] *= 40; m.actuator_biasprm[a, 2] *= 6; m.actuator_forcelimited[a] = 0; m.jnt_actfrclimited[j] = 0
        d.ctrl[a] = tgt[n]
    d.qpos[m.joint('wheel').qposadr[0]] = 0; m.jnt_stiffness[m.joint('wheel').id] = 3.; foam = Foam(m, pose['cushion_z'])
    for _ in range(3000): foam.apply(m, d); mujoco.mj_step(m, d)
    u0, q0 = {}, {}
    for a in range(m.nu):
        n = m.actuator(a).name; j = m.actuator_trnid[a, 0]; q = d.qpos[m.jnt_qposadr[j]]; kp = motor(m.joint(j).name)[2]; q0[n+'_joint'] = q; u0[n+'_joint'] = tgt[n] if 'hand_' in n else q+d.actuator_force[a]/kp
    seat = [float(d.qpos[m.joint('seat_'+s).qposadr[0]]) for s in ('x','y','z','rx','ry','rz')]
    print('rest: wheel %.2f deg, throttle %.4f brake %.4f rad, seat sink %.1f mm, largest load %s' % (np.rad2deg(d.qpos[m.joint('wheel').qposadr[0]]), d.qpos[m.joint('throttle').qposadr[0]], d.qpos[m.joint('brake').qposadr[0]], -1000*seat[2], max(((abs(d.actuator_force[a])/motor(m.actuator(a).name)[1], m.actuator(a).name) for a in range(m.nu)))))
    return q0, u0, seat

def export(m, pose, path, q0d, u0d, seat):
    """flat little-endian arrays: header of int32 counts, then float32 / int32 blocks in the order of gym/engine/model.h"""
    dev = {'wheel', 'throttle', 'brake'}; bodies = [b for b in range(1, m.nbody) if m.body(b).name not in dev]; idx = {b: i for i, b in enumerate(bodies)}
    nb = len(bodies); nd = 6+nb-1; I, Fl = [], []
    q0 = np.zeros(nd); u0 = np.zeros(nd); q0[:6] = seat; names = []
    def fi(*a): I.extend(int(x) for x in np.concatenate([np.ravel(v) for v in a]))
    def ff(*a): Fl.extend(float(x) for x in np.concatenate([np.ravel(v) for v in a]))
    par, axis = [], []; Rf, pf, mass, com, inr = [], [], [], [], []
    arm, kp, kd, tl, lo, hi, vl = (np.zeros(nd) for _ in range(7))
    for i, b in enumerate(bodies):
        par.append(idx.get(m.body_parentid[b], -1)); R = np.zeros(9); mujoco.mju_quat2Mat(R, m.body_quat[b]); Rf.append(R); pf.append(m.body_pos[b].copy()); mass.append(m.body_mass[b]); com.append(m.body_ipos[b].copy())
        Q = np.zeros(9); mujoco.mju_quat2Mat(Q, m.body_iquat[b]); Q = Q.reshape(3, 3); T = Q@np.diag(m.body_inertia[b])@Q.T; inr.append([T[0,0], T[1,1], T[2,2], T[0,1], T[0,2], T[1,2]])
        if i == 0: axis.append(-1); assert m.body_jntnum[b] == 6; continue
        assert m.body_jntnum[b] == 1; j = m.body_jntadr[b]; ax = m.jnt_axis[j]; assert np.allclose(m.jnt_pos[j], 0) and np.isclose(ax.max(), 1) and np.isclose(np.abs(ax).sum(), 1)
        axis.append(int(np.argmax(ax))); k = 5+i; n = m.joint(j).name; a, t, p_, d_ = motor(n); arm[k], tl[k], kp[k], kd[k] = a, t, p_, d_; lo[k], hi[k] = m.jnt_range[j]; q0[k] = q0d[n]; u0[k] = u0d[n]
        vl[k] = {25.: 37., 88.: 32., 139.: 20., 50.: 37., 5.: 22.}.get(t, 20.); names.append(n.replace('_joint', ''))
    S = spheres(); bid = {m.body(b).name: i for b, i in idx.items()}
    fi([nb, nd, len(S)]); fi(par); fi(axis); fi([bid[s[0]] for s in S]); fi([s[3] for s in S])
    ff(Rf); ff(pf); ff(mass); ff(com); ff(inr); ff(arm, kp, kd, tl, lo, hi, vl, q0); ff(SEAT_K, SEAT_D); ff([s[1] for s in S]); ff([s[2] for s in S])
    ff(WHEEL_C, [WHEEL_TILT, RIM_R, RIM_r, .018+.004, .22, .045, .025])
    piv = pose['pivot']; ff([piv[0], piv[2], THROTTLE_Y, BRAKE_Y], FACE, [FACE_TILT], FACE_H)
    Iy = .0052+.003+.55*(.0549**2+.1178**2); mgx = .55*9.81; ff([Iy, .436332, 7.0, -.025, .06, .025, 15.55, -.02, .12, .04, mgx*-.0549, mgx*.1178])
    ff([pose['heel_z']], pose['rest_p'], -pose['left_footR'][:, 2]*-1., pose['back_p'], pose['back_n'], [pose['cushion_z']], u0)
    raw = struct.pack('<4sii', b'TGM1', len(I), len(Fl))+np.array(I, '<i4').tobytes()+np.array(Fl, '<f4').tobytes(); open(path+'.bin', 'wb').write(raw)
    json.dump(dict(robot='Unitree G1, 29 body motors and two Dex3-1 hands (7 motors each)', source='unitree_ros g1_description/g1_29dof_with_hand_rev_1_0.xml', licence='BSD-3-Clause', bodies=[m.body(b).name for b in bodies], joints=names,
        q0=q0.tolist(), u0=u0.tolist(), kp=kp[6:].tolist(), kd=kd[6:].tolist(), limit=tl[6:].tolist(), wheel=dict(center=WHEEL_C.tolist(), tilt=WHEEL_TILT, R=RIM_R, r=RIM_r), pivot=piv.tolist(), pedalY=[THROTTLE_Y, BRAKE_Y], face=FACE.tolist(), faceTilt=FACE_TILT, faceHalf=FACE_H.tolist(),
        heelZ=float(pose['heel_z']), restP=pose['rest_p'].tolist(), restR=pose['left_footR'].ravel().tolist(), backP=pose['back_p'].tolist(), backN=pose['back_n'].tolist(), recline=RECLINE, cushionZ=float(pose['cushion_z']), pelvisZ=PELVIS_Z), open(path+'.json', 'w'), indent=1)
    print('exported', nb, 'bodies', nd, 'dofs', len(S), 'spheres', len(raw), 'bytes')

if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--out', required=True); ap.add_argument('--png'); A = ap.parse_args()
    spec = build(A.robots); pose = fit(spec); m = spec.compile(); d = mujoco.MjData(m)
    for k, v in pose.items(): print(k, np.round(v, 4).tolist() if np.ndim(v) else round(float(v), 4))
    for k, v in pose.items():
        if k.endswith('_joint'): d.qpos[m.joint(k).qposadr[0]] = v
    mujoco.mj_forward(m, d); print('nq', m.nq, 'nv', m.nv, 'nu', m.nu, 'contacts', d.ncon, 'mass', m.body_mass.sum())
    for c in d.contact[:d.ncon]: print('  contact', m.geom(c.geom1).name, m.geom(c.geom2).name, m.body(m.geom_bodyid[c.geom2]).name, round(c.dist*1000, 2), 'mm')
    os.makedirs(A.out, exist_ok=True); q0d, u0d, seat = settle(spec, pose); export(m, pose, os.path.join(A.out, 'g1'), q0d, u0d, seat)
    for k, v in q0d.items(): d.qpos[m.joint(k).qposadr[0]] = v
    for k, v in zip(('x','y','z','rx','ry','rz'), seat): d.qpos[m.joint('seat_'+k).qposadr[0]] = v
    mujoco.mj_forward(m, d)
    if A.png:
        from PIL import Image
        r = mujoco.Renderer(m, 800, 1200); o = mujoco.MjvOption(); o.geomgroup[3] = 1; ims = []
        for az, el, dist, look in ((90, -5, 1.5, (.2, 0, .5)), (180-35, -20, 1.5, (.2, 0, .55)), (0, -35, .75, (.3, 0, .66)), (60, -10, .7, (.45, -.1, .25))):
            c = mujoco.MjvCamera(); c.lookat[:] = look; c.distance = dist; c.azimuth = az; c.elevation = el; r.update_scene(d, c, o); ims.append(r.render().copy())
        Image.fromarray(np.vstack([np.hstack(ims[:2]), np.hstack(ims[2:])])).resize((1500, 1000)).save(A.png)
