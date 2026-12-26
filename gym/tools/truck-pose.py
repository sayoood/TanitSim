"""TanitRLGym hall 5: the seated robot, the pedals and the poses of all bodies in one cab, for pictures made with Blender.

  python gym/tools/truck-pose.py --robots <unitree_ros/robots> --cabs <folder of truck-family.py> --k 8 --out robot.npz"""
import argparse, json, os, struct, sys, numpy as np
HERE = os.path.dirname(os.path.abspath(__file__)); ROOT = os.path.join(HERE, '..', '..'); sys.path.insert(0, os.path.join(ROOT, 'gym', 'model'))
import mujoco, car_rig as C
ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--cabs', required=True); ap.add_argument('--k', type=int, default=8); ap.add_argument('--out', required=True); O = ap.parse_args(); d_ = os.path.join(O.cabs, f'cab-{O.k}')
raw = open(os.path.join(d_, 'plans.bin'), 'rb').read(); _, n, rows, nwh = struct.unpack_from('<4siii', raw, 0); row = np.frombuffer(raw, '<f4', 53, 16+56); J = json.load(open(os.path.join(d_, 'car.json')))
m = C.build(O.robots).compile(); d = mujoco.MjData(m); free = [j for j in range(m.njnt) if m.jnt_type[j] == mujoco.mjtJoint.mjJNT_FREE][0]; a = m.jnt_qposadr[free]; d.qpos[a:a+7] = row[:7]
for name, v in zip(J['joints'], row[7:50]): d.qpos[m.joint(name+'_joint').qposadr[0]] = v
mujoco.mj_kinematics(m, d); ids = [m.body(b).id for b in J['bodies']]; P, R = d.xpos[ids].copy(), d.xmat[ids].reshape(-1, 3, 3).copy()
CT = {5120: 'i1', 5121: 'u1', 5122: '<i2', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
def glb(p):
    b = open(p, 'rb').read(); k = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20+k]); q = b[28+k:]
    def get(i): a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0); st = v.get('byteStride', t.itemsize*c); r = np.frombuffer(q[o:o+st*(a['count']-1)+t.itemsize*c], 'u1'); r = np.lib.stride_tricks.as_strided(r, (a['count'], t.itemsize*c), (st, 1)).copy().view(t).reshape(-1, c); return r[:, 0] if c == 1 else r
    for nd in j['nodes']:
        if 'mesh' in nd:
            for pr in j['meshes'][nd['mesh']]['primitives']: yield nd.get('name'), j['materials'][pr['material']]['name'] if 'material' in pr else '-', {x: get(y) for x, y in pr['attributes'].items()}, get(pr['indices']).reshape(-1, 3)
out = {}
for name, mat, at, f in glb(os.path.join(ROOT, 'public', 'gym-g1.glb')):
    if name != 'lod0': continue
    b = at['_BODY'].astype(int); v = np.einsum('nij,nj->ni', R[b], at['POSITION'])+P[b]; out[f'robot-{mat}/v'] = v.astype('f4'); out[f'robot-{mat}/f'] = f.astype('u4')
G = json.load(open(os.path.join(d_, 'g1.json')))
for name, mat, at, f in glb(os.path.join(ROOT, 'public', 'gym-place.glb')):
    if name in ('throttle', 'brake'): p = [J['pivot'][0], G['pedalY'][0 if name == 'throttle' else 1], J['pivot'][2]]; out[f'{name}-{mat}/v'] = (at['POSITION']+p).astype('f4'); out[f'{name}-{mat}/f'] = f.astype('u4')
out['pose/p'], out['pose/R'] = P, R; np.savez(O.out, **out); print({k: v.shape for k, v in out.items() if k.endswith('/v')}); print('head', np.round(P[J['bodies'].index('torso_link')], 3))
