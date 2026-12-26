"""Integration hall: physics numbers and contact shapes of the charging station, the flap and the plug. Takes the finished model of robot and car (rig-model.bin) and adds them to it.

  python charge_rig.py <rig-model.bin> <out.bin>

The first part of the file stays as it is, so robot and car are exactly those of hall 3. All geometry comes from charge_params.py. Numbers marked (est.) are estimates.
Simplified on purpose: the plug goes in with about 12 N. The standard for real CCS plugs allows up to 100 N; more than the small three-finger hand of the G1 can hold."""
import json, os, struct, sys, numpy as np, charge_params as K
UP = np.array([0, 0, 1.]); D = np.deg2rad
_h = json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'charge_parts.json'), encoding='utf8'))['flap']['hinge']; AXIS = np.array(_h['axis_down'])      # the pin follows the skin, 15 degrees from vertical. A positive angle about AXIS opens the flap
HINGE = np.array(_h['point'])+AXIS*((K.FLAP_C[1]-_h['point'][2])/AXIS[2]); N = K.surf_normal(K.FLAP_C[0], K.FLAP_C[1]); TILT = float(np.arctan2(N[2], N[1]))      # the skin leans back by about 14 degrees here
def box(name, c, h, R=np.eye(3), r=.004, frame=0, kn=2e4, dn=90., mu=.6, grip=0): return dict(name=name, kind=1, frame=frame, grip=grip, c=np.array(c, float), h=np.array(h, float)-r, r=r, R=np.array(R, float), kn=kn, dn=dn, mu=mu)
def cap(name, a, b, r, frame=0, kn=2e4, dn=90., mu=.8, grip=0):
    a, b = np.array(a, float), np.array(b, float); z = (b-a)/np.linalg.norm(b-a); x = np.cross([0, 1., 0], z); x = np.array([1., 0, 0]) if np.linalg.norm(x) < 1e-6 else x/np.linalg.norm(x); return dict(name=name, kind=2, frame=frame, grip=grip, c=(a+b)/2, h=np.array([0, 0, np.linalg.norm(b-a)/2]), r=r, R=np.stack([x, np.cross(z, x), z], 1), kn=kn, dn=dn, mu=mu)
def slab(name, x0, x1, z0, z1, t, out=0., **k):
    """flat piece along the skin of the fender: from x0 to x1, z0 to z1, thickness t, its outer face "out" metres in front of the skin"""
    R = np.stack([[1., 0, 0], [0, np.cos(TILT), np.sin(TILT)], [0, -np.sin(TILT), np.cos(TILT)]], 1); zm = (z0+z1)/2; xm = (x0+x1)/2; p = np.array([xm, float(K.surf_y(np.clip(xm, .73, .89), np.clip(zm, .64, .77))), zm]); return box(name, p+R[:, 1]*(out-t/2), [(x1-x0)/2, t/2, (z1-z0)/2/np.cos(TILT)], R, **k)
def shapes():
    a = D(K.ST_YAW); R = np.array([[np.cos(a), -np.sin(a), 0], [np.sin(a), np.cos(a), 0], [0, 0, 1]]); L = lambda *p: np.array(K.st_to_rig(p)); x0, x1 = K.FLAP_C[0]-K.CUT_W/2, K.FLAP_C[0]+K.CUT_W/2; z0, z1 = K.FLAP_C[1]-K.CUT_H/2, K.FLAP_C[1]+K.CUT_H/2; well = K.SOCKET_Y-K.PLATE_BEHIND
    return [box('station', L(0, 0, K.ST_H/2), [K.ST_D/2, K.ST_W/2, K.ST_H/2], R, r=.01), box('display', L(K.ST_FACE+.001, 0, K.DISPLAY_Z), [.004, K.DISPLAY_W/2, K.DISPLAY_H/2], R, r=.002, grip=3), cap('cable arm', K.st_to_rig(K.ARM_BASE), K.st_to_rig(K.ARM_TIP), .022),
        box('fender low', [.80, .40, (.42+z0)/2], [.15, .07, (z0-.42)/2]), slab('fender top', .65, .95, z1, .83, .05), slab('fender rear', .65, x0, z0, z1, .05), slab('fender front', x1, .95, z0, z1, .05),
        box('well', [K.FLAP_C[0], well-.02, K.FLAP_C[1]], [K.CUT_W/2, .02, K.CUT_H/2]), box('socket', [K.SOCKET_X, K.SOCKET_Y-.008, K.SOCKET_ZC-.0104], [.030, .008, .038], r=.003),
        slab('flap', K.FLAP_C[0]-K.FLAP_W/2, K.FLAP_C[0]+K.FLAP_W/2, K.FLAP_C[1]-K.FLAP_H/2, K.FLAP_C[1]+K.FLAP_H/2, K.FLAP_T+K.LINER_T, r=.002, frame=4),
        cap('grip', [K.GRIP_X0+.012, 0, 0], [K.GRIP_X1, 0, 0], K.GRIP_R, frame=5, mu=1.), box('head', [(K.HEAD_X0+K.SHOULDER_X)/2, 0, -.0104], [(K.SHOULDER_X-K.HEAD_X0)/2, .031, .039], r=.008, frame=5, mu=1.), cap('boot', [K.BOOT_X, 0, 0], [K.GRIP_X0, 0, 0], .0135, frame=5, mu=.8)]
SEAT = [np.concatenate([[*K.FACE_CENTRE, K.HOLSTER_Z], [*K.INS_DIR, 0.], UP]), np.concatenate([[K.SOCKET_X, K.SOCKET_Y, K.SOCKET_ZC], [0, -1., 0], UP])]
# order: struct Service in gym/engine/body.h
SERVICE = dict(hinge=HINGE, axis=AXIS, open=D(110.), inertia=.002, friction=.02, pop=D(24.), popK=.5, press=5.,                 # flap (est.): springs out by 24 degrees when it is pressed with 5 N, like the push-to-open flaps of today's cars
    tip=[K.NOSE_X, 0, 0], mass=K.PLUG_MASS, Ip=.004, depth=K.NOSE_LEN, seat=SEAT, pull=[5., 12.], lat=8000., wire=[K.CABLE_AT_PLUG, 0, 0], out=K.st_to_rig(K.ARM_TIP), lift=2., wireK=60., wireD=.5, len=1.0)      # plug and cable (est.)
def add(blob):
    """robot and car as they are + service shapes at the end of the list of shapes + the numbers of flap and plug at the end of the file"""
    magic, ni, nf = struct.unpack('<4sii', blob[:12]); I = np.frombuffer(blob, '<i4', ni, 12).tolist(); F = np.frombuffer(blob, '<f4', nf, 12+4*ni); nb, nd, ns, np_, nq = I[:5]; a = 5+2*nb+2*ns; S = shapes(); k = I[a:a+np_]; f = I[a+np_:a+2*np_]; g = I[a+2*np_:a+3*np_]
    I2 = [nb, nd, ns, np_+len(S), nq]+I[5:a]+k+[s['kind'] for s in S]+f+[s['frame'] for s in S]+g+[s['grip'] for s in S]+I[a+3*np_:]; at = 22*nb+7*nd+4*ns+19*np_
    P = np.concatenate([np.concatenate([s['c'], s['h'], s['R'].ravel(), [s['r'], s['kn'], s['dn'], s['mu']]]) for s in S]); V = np.concatenate([np.ravel(v) for v in SERVICE.values()]); F2 = np.concatenate([F[:at], P, F[at:], V]).astype('<f4')
    return struct.pack('<4sii', magic, len(I2), len(F2))+np.array(I2, '<i4').tobytes()+F2.tobytes(), len(S), len(V)
if __name__ == '__main__':
    b, n, v = add(open(sys.argv[1], 'rb').read()); open(sys.argv[2], 'wb').write(b); print(f'{n} shapes and {v} numbers added,', len(b), 'bytes; skin leans by %.1f degrees; hinge' % np.rad2deg(TILT), HINGE.round(4))
