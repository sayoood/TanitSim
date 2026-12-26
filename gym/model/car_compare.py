"""The second model of the TanitGym engine against MuJoCo: same robot, same shapes, same start. Standing, falling, sitting, swinging door.
  python car_compare.py --robots <robots> --h1 <g1.json> --exe <cartest> --bin <car.bin> [--png out.png]"""
import argparse, subprocess, numpy as np, mujoco
import car_rig as C
from build_model import motor
class Foam:
    """soft seat as a true spring and damper on every sphere, the law of the fast engine (a MuJoCo contact has no stiffness in N/m)"""
    def __init__(s, m): s.S = [(m.body(b).id, np.array(p, float), r) for b, p, r, g in C.spheres()]; s.P = [q for q in C.RIG if q['kind'] and q['kn'] < 2e4]; s.J = np.zeros((3, m.nv))
    def apply(s, m, d):
        d.qfrc_applied[:] = 0; load = 0
        for b, p, r in s.S:
            c = d.xpos[b]+d.xmat[b].reshape(3, 3)@p
            for q in s.P:
                e = q['R'].T@(c-q['c']); a = np.abs(e)-q['h']; o = np.maximum(a, 0); L = np.linalg.norm(o)
                if L > r+q['r']: continue
                if L > 1e-6: n, dist = o/L, L
                else: k = int(np.argmax(a)); n = np.eye(3)[k]; dist = a[k]
                n = q['R']@(n*np.where(e < 0, -1, 1)); pen = r+q['r']-dist
                if pen <= 0: continue
                pt = c-n*(r-.5*pen); mujoco.mj_jac(m, d, s.J, None, pt, b); v = s.J@d.qvel; vn = v@n; fn = max(0., q['kn']*pen-q['dn']*vn); vt = v-vn*n; sp = np.sqrt(vt@vt+9e-6); d.qfrc_applied += s.J.T@(n*fn-vt*q['mu']*fn/sp); load += fn
        return load
def run(m, q, dv, T, limp=False):
    d = mujoco.MjData(m); d.qpos[:] = q; d.qvel[m.joint('door').dofadr[0]] = dv; m = m.__copy__() if hasattr(m, '__copy__') else m; m.opt.timestep = .001; foam = Foam(m); out = []; door = m.joint('door').qposadr[0]
    for a in range(m.nu):
        if limp: m.actuator_gainprm[a, 0] = 0; m.actuator_biasprm[a, 1] = 0; m.actuator_biasprm[a, 2] = -.5
        d.ctrl[a] = q[m.jnt_qposadr[m.actuator_trnid[a, 0]]]
    for i in range(int(T*1000)+1):
        if i % 20 == 0: out.append(np.concatenate([[i*.001], d.qpos[:50], [d.qpos[door]]]))
        foam.apply(m, d); mujoco.mj_step(m, d)
    return np.array(out), d
def stand(z=.755, x=-.6, y=1.0, yaw=0., pitch=0.):
    s = np.zeros(43); s[[0, 6]] = -.30; s[[3, 9]] = .62; s[[4, 10]] = -.32; s[15] = s[29] = .2; s[16] = .2; s[30] = -.2; s[18] = s[32] = .6; R = np.array([[np.cos(yaw), -np.sin(yaw), 0], [np.sin(yaw), np.cos(yaw), 0], [0, 0, 1]])@C.Ry(pitch); return np.concatenate([[x, y, z], C.quat(R), s])
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); [ap.add_argument('--'+k, required=k != 'png') for k in ('robots', 'h1', 'exe', 'bin', 'png')]; A = ap.parse_args(); _, seat = C.seated(A.h1); ims = []
    sit = np.concatenate([[0, 0, .47+C.LIFT+.02], C.quat(C.Ry(-C.RECL)), seat[6:49]])
    cases = [('standing with stiff servos', stand(), 0., 0., 2., False), ('falling forward', stand(pitch=.25), 0., 0., 1.5, False), ('limp robot falls beside the car', stand(x=-.05, y=.75, yaw=1.2), .9, 0., 1.5, True), ('sitting on the seat', sit, .9, 0., 2., False), ('door swings from 10 to its end', stand(x=-1.5), .17, 2.2, 1.5, False), ('door is thrown shut', stand(x=-1.5), 1.0, -2.4, 1.5, False)]
    for name, q, door, dv, T, limp in cases:
        m = C.build(A.robots).compile(); full = np.concatenate([q, [door]]) if m.joint('door').qposadr[0] == 50 else None; ref, d = run(m, full, dv, T, limp)
        o = subprocess.run([A.exe, A.bin, 'limp' if limp else 'hold', str(T), *[f'{x:.6f}' for x in q], f'{door}', f'{dv}'], capture_output=True, text=True).stdout.split('\n'); own = np.array([[float(x) for x in l.split()] for l in o if l])
        n = min(len(own), len(ref)); P = own[:n, 1:4]-ref[:n, 1:4]; J = own[:n, 8:51]-ref[:n, 8:51]; dq = own[:n, 51]-ref[:n, 51]; k = min(n-1, 15)
        print(f'{name:34s} pelvis after 0.3 s {1000*np.linalg.norm(P[k]):6.1f} mm, at the end {1000*np.linalg.norm(P[-1]):6.1f} mm (height own {own[n-1, 3]:.3f}, MuJoCo {ref[n-1, 3]:.3f}) | joints rms {np.rad2deg(np.sqrt((J**2).mean())):5.2f} deg | door own {np.rad2deg(own[n-1, 51]):6.2f}, MuJoCo {np.rad2deg(ref[n-1, 51]):6.2f} deg | feet {own[-1, 52]+own[-1, 53]:5.0f} N seat {own[-1, 54]:5.0f} N')
        if A.png:
            r = mujoco.Renderer(m, 420, 560); c = mujoco.MjvCamera(); c.lookat[:] = (0, .5, .5); c.distance = 3; c.azimuth = -140; c.elevation = -15; r.update_scene(d, c); a = r.render().copy(); d.qpos[:50] = own[n-1, 1:51]; d.qpos[50] = own[n-1, 51]; mujoco.mj_forward(m, d); r.update_scene(d, c); ims.append(np.vstack([a, r.render().copy()]))
    if A.png:
        from PIL import Image
        Image.fromarray(np.hstack(ims)).resize((280*len(ims)*6//6, 420)).save(A.png)
