"""Soft light for the hall, computed once by ray tracing: ambient occlusion per vertex (attribute _AO) of robot and driver place in the rest posture,
and the shadow of one driver place on the floor (public/gym-shadow.png).  python bake_ao.py <g1.json> <pose.json> <gym-g1.glb> <gym-place.glb> <shadow.png>"""
import sys, json, struct, numpy as np, trimesh
from PIL import Image, ImageFilter
g1, posef, robot, place, shadow = sys.argv[1:6]; G = json.load(open(g1)); Q = json.load(open(posef)); rng = np.random.default_rng(3)
CT = {5120: 'i1', 5121: 'u1', 5123: '<u2', 5125: '<u4', 5126: '<f4'}; NC = dict(SCALAR=1, VEC2=2, VEC3=3, VEC4=4)
class Glb:
    def __init__(s, p):
        b = open(p, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; s.p = p; s.j = json.loads(b[20:20+n]); s.b = bytearray(b[28+n:])
    def get(s, i):
        a = s.j['accessors'][i]; v = s.j['bufferViews'][a['bufferView']]; t = np.dtype(CT[a['componentType']]); c = NC[a['type']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0); st = v.get('byteStride', t.itemsize*c); n = a['count']
        r = np.frombuffer(bytes(s.b[o:o+st*(n-1)+t.itemsize*c]), 'u1'); r = np.lib.stride_tricks.as_strided(r, (n, t.itemsize*c), (st, 1)).copy().view(t).reshape(n, c); return r[:, 0] if c == 1 else r
    def add(s, a, name, prim):
        a4 = np.zeros((len(a), 4), 'u1'); a4[:, 0] = np.clip(np.round(a*255), 0, 255); s.b += b'\0'*(-len(s.b) % 4); s.j['bufferViews'].append(dict(buffer=0, byteOffset=len(s.b), byteLength=a4.nbytes, byteStride=4, target=34962)); s.b += a4.tobytes(); s.j['accessors'].append(dict(bufferView=len(s.j['bufferViews'])-1, componentType=5121, normalized=True, count=len(a), type='SCALAR')); prim['attributes'][name] = len(s.j['accessors'])-1
    def save(s): s.j['buffers'][0]['byteLength'] = len(s.b); s.b += b'\0'*(-len(s.b) % 4); j = json.dumps(s.j, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4); open(s.p, 'wb').write(struct.pack('<4sII', b'glTF', 2, 20+len(j)+8+len(s.b))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(s.b), b'BIN\0')+bytes(s.b))
R, P = Glb(robot), Glb(place); QR = np.array(Q['R']).reshape(-1, 3, 3); Qp = np.array(Q['p'])
def Ry(a): c, s = np.cos(a), np.sin(a); return np.array([[c, 0, s], [0, 1, 0], [-s, 0, c]])
off = {'wheel': (Ry(G['wheel']['tilt']), np.array(G['wheel']['center'])), 'throttle': (np.eye(3), np.array([G['pivot'][0], G['pedalY'][0], G['pivot'][2]])), 'brake': (np.eye(3), np.array([G['pivot'][0], G['pedalY'][1], G['pivot'][2]]))}
items = []                                                                # (file, primitive, world position, normal, faces, blocks light)
for n in R.j['nodes']:
    for pr in R.j['meshes'][n['mesh']]['primitives']:
        a = pr['attributes']; b = R.get(a['_BODY']).astype(int); p = np.einsum('nij,nj->ni', QR[b], R.get(a['POSITION']))+Qp[b]; k = np.einsum('nij,nj->ni', QR[b], R.get(a['NORMAL'])[:, :3]/127.); items.append((R, pr, p, k, R.get(pr['indices']).reshape(-1, 3), n['name'] == 'lod1'))
for n in P.j['nodes']:
    if 'mesh' not in n: continue
    M, t = off.get(n['name'].replace('_low', ''), (np.eye(3), np.zeros(3)))
    for pr in P.j['meshes'][n['mesh']]['primitives']: a = pr['attributes']; items.append((P, pr, P.get(a['POSITION'])@M.T+t, P.get(a['NORMAL'])@M.T, P.get(pr['indices']).reshape(-1, 3), '_low' not in n['name']))
V, F, o = [], [], 0
for _, _, p, _, f, s in items:
    if s: V.append(p); F.append(f+o); o += len(p)
V.append(np.array([[-9, -9, 0], [9, -9, 0], [9, 9, 0], [-9, 9, 0]], float)); F.append(np.array([[0, 1, 2], [0, 2, 3]])+o); S = trimesh.Trimesh(np.vstack(V), np.vstack(F), process=False); ray = trimesh.ray.ray_pyembree.RayMeshIntersector(S)
def occ(p, n, N, far):
    """cosine weighted visibility with a soft distance limit"""
    n = n/(np.linalg.norm(n, axis=1, keepdims=True)+1e-9); s = np.zeros(len(p)); t = np.where(np.abs(n[:, :1]) > .7, [[0, 1, 0]], [[1, 0, 0]]); u = np.cross(n, t); u /= np.linalg.norm(u, axis=1, keepdims=True); v = np.cross(n, u)
    for k in range(N):
        r = np.sqrt((k+rng.random(len(p)))/N); a = 2*np.pi*(k*.618034+rng.random(len(p))*.25); d = u*(r*np.cos(a))[:, None]+v*(r*np.sin(a))[:, None]+n*np.sqrt(np.maximum(0, 1-r*r))[:, None]; q = p+n*.0025+d*.0005
        loc, idx, _ = ray.intersects_location(q, d, multiple_hits=False); h = np.full(len(p), 1e9); h[idx] = np.linalg.norm(loc-q[idx], axis=1); s += np.clip(h/far, 0, 1)**.7
    return s/N
seen = 0
for f, pr, p, n, _, _ in items: a = occ(p, n, 48, .55); f.add(.08+.92*a, '_AO', pr); seen += len(p)
R.save(); P.save(); print('vertices', seen)
X0, X1, Y0, Y1, W, H = -1., 2., -1., 1., 384, 256; gx, gy = np.meshgrid(X0+(np.arange(W)+.5)*(X1-X0)/W, Y1-(np.arange(H)+.5)*(Y1-Y0)/H); p = np.stack([gx.ravel(), gy.ravel(), np.full(W*H, .001)], 1); a = occ(p, np.tile([[0, 0, 1.]], (W*H, 1)), 160, 1.6).reshape(H, W)
e = np.minimum.reduce([(gx-X0)/.25, (X1-gx)/.25, (gy-Y0)/.2, (Y1-gy)/.2]).clip(0, 1); a = 1-(1-a)*e; Image.fromarray((a*255).astype('u1')).filter(ImageFilter.GaussianBlur(.8)).save(shadow); print('shadow', a.min(), a.mean())
