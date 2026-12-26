"""Official Unitree visual meshes -> one light GLB for the hall. Every vertex knows its body (attribute _BODY), so one draw call shows all robots.
  python robot_mesh.py --robots <unitree_ros/robots> --out public/gym-g1.glb
Three levels of detail, two materials (shell, dark) plus face glass and light ring. Axes stay as in the engine: x forward, y left, z up."""
import argparse, json, struct, os, sys, numpy as np, mujoco, trimesh, fast_simplification
from scipy.sparse import coo_matrix
from scipy.sparse.csgraph import connected_components
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
ap = argparse.ArgumentParser(); ap.add_argument('--robots', required=True); ap.add_argument('--out', required=True); ap.add_argument('--tris', default='70000,14000,3200'); ap.add_argument('--only', default=''); A = ap.parse_args()      # --only: just the bodies with one of these words in the name, for a file with one fine version (look-arms.glb: what the eyes of the driver see)
m = mujoco.MjModel.from_xml_path(os.path.join(A.robots, 'g1_description/g1_29dof_with_hand_rev_1_0.xml')); LV = [int(x) for x in A.tris.split(',')]
parts = []
for g in range(m.ngeom):
    if m.geom_type[g] != 7 or m.geom_contype[g]: continue
    i = m.geom_dataid[g]; V = m.mesh_vert[m.mesh_vertadr[i]:m.mesh_vertadr[i]+m.mesh_vertnum[i]].astype(float); F = m.mesh_face[m.mesh_faceadr[i]:m.mesh_faceadr[i]+m.mesh_facenum[i]].astype(int)
    R = np.zeros(9); mujoco.mju_quat2Mat(R, m.geom_quat[g]); V = V@R.reshape(3, 3).T+m.geom_pos[g]; n = m.mesh(i).name; b = m.geom_bodyid[g]-1; dark = m.geom_rgba[g][0] < .5
    mat = 'glass' if n == 'head_link' else 'dark' if dark or 'hand_' in n and not 'palm' in n else 'shell'
    t = trimesh.Trimesh(V, F, process=False); t.merge_vertices(digits_vertex=6); t.update_faces(t.nondegenerate_faces()); parts.append(dict(name=n, body=b, mat=mat, t=t, area=t.area))
if A.only: parts = [p for p in parts if any(w in p['name'] for w in A.only.split(','))]
tot = sum(p['area']**.6*(1.5 if 'hand' in p['name'] else 1.8 if p['name'] in ('head_link', 'logo_link', 'torso_link') else 1) for p in parts)
def cluster(V, F, cell):
    k = np.round(V/cell).astype(np.int64); _, inv = np.unique(k, axis=0, return_inverse=True); inv = inv.ravel(); c = np.bincount(inv); P = np.stack([np.bincount(inv, V[:, i])/c for i in range(3)], 1); G = inv[F]
    G = G[(G[:, 0] != G[:, 1]) & (G[:, 1] != G[:, 2]) & (G[:, 0] != G[:, 2])]; _, u = np.unique(np.sort(G, 1), axis=0, return_index=True); return P, G[np.sort(u)]
def reduce(t, n, small=0.):
    """small loose pieces (screws, inner parts) go first, then edge collapse, then vertex clustering where the scan is too broken for it"""
    if small > 0 and len(t.faces) > n:
        V, F = np.asarray(t.vertices), np.asarray(t.faces); e = np.concatenate([F[:, :2], F[:, 1:]]); k, lab = connected_components(coo_matrix((np.ones(len(e)), (e[:, 0], e[:, 1])), shape=(len(V), len(V))), directed=False)
        lo = np.full((k, 3), 1e9); hi = -lo; np.minimum.at(lo, lab, V); np.maximum.at(hi, lab, V); size = np.linalg.norm(hi-lo, axis=1); ok = size > min(small, size[lab[F[:, 0]]].max()*.6); t = trimesh.Trimesh(V, F[ok[lab[F[:, 0]]]], process=False); t.remove_unreferenced_vertices()
    V, F = np.asarray(t.vertices, np.float32), np.asarray(t.faces, np.int32)
    for agg in (4, 7):
        if len(F) <= n: return V, F
        V, F = fast_simplification.simplify(V, F, target_count=int(n), agg=agg); q = trimesh.Trimesh(V, F, process=False); q.merge_vertices(digits_vertex=5); q.update_faces(q.nondegenerate_faces()); V, F = np.asarray(q.vertices, np.float32), np.asarray(q.faces, np.int32)
    cell = .0008
    while len(F) > n*1.15 and cell < .02: V, F = cluster(V, F, cell); cell *= 1.35
    return V.astype(np.float32), F.astype(np.int32)
def shade(V, F, ang=38):
    """corner normals with a crease angle, then equal corners are welded again"""
    t = trimesh.Trimesh(V, F, process=True); V, F = np.asarray(t.vertices), np.asarray(t.faces); fn = np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]]); ar = np.linalg.norm(fn, axis=1)+1e-20; un = fn/ar[:, None]; adj = [[] for _ in range(len(V))]
    for k, f in enumerate(F):
        for c in f: adj[c].append(k)
    c = np.cos(np.deg2rad(ang)); P, N, I, seen = [], [], [], {}
    for k, f in enumerate(F):
        for v in f:
            a = np.array(adj[v]); s = a[un[a]@un[k] > c]; n = (fn[s]).sum(0); n = n/(np.linalg.norm(n)+1e-20); key = (v, *np.round(n*40).astype(int)); j = seen.get(key)
            if j is None: j = seen[key] = len(P); P.append(V[v]); N.append(n)
            I.append(j)
    return np.array(P, np.float32), np.array(N, np.float32), np.array(I, np.uint32)
buf = b''; views, acc, meshes, nodes = [], [], [], []
def push(a, comp, typ, target, norm=False, mm=False):
    global buf
    buf += b'\0'*(-len(buf) % 4); views.append(dict(buffer=0, byteOffset=len(buf), byteLength=a.nbytes, target=target, **({'byteStride': a.dtype.itemsize*a.shape[1]} if target == 34962 and a.ndim > 1 else {}))); buf += a.tobytes(); d = dict(bufferView=len(views)-1, componentType=comp, count=len(a), type=typ)
    if norm: d['normalized'] = True
    if mm: d['min'] = a.min(0).tolist(); d['max'] = a.max(0).tolist()
    acc.append(d); return len(acc)-1
mats = ['shell', 'dark', 'glass']; rep = []
for lv, budget in enumerate(LV):
    prim = []; nt = 0
    for mi, mat in enumerate(mats):
        P, N, B, I = [], [], [], []; o = 0
        for p in parts:
            if p['mat'] != mat: continue
            w = p['area']**.6*(1.5 if 'hand' in p['name'] else 1.8 if p['name'] in ('head_link', 'logo_link', 'torso_link') else 1)/tot; n = max(12, int(budget*w))
            if lv == 2 and p['name'] == 'logo_link': n = 160
            v, f = reduce(p['t'], n, (.0015 if A.only else .004, .012, .03)[lv]); a, b, i = shade(v, f, 80 if mat == 'glass' else 40 if lv < 2 else 60); P.append(a); N.append(b); B.append(np.full(len(a), p['body'], np.float32)); I.append(i+o); o += len(a)
        if not P: continue
        P, N, B, I = map(np.concatenate, (P, N, B, I)); q = np.zeros((len(N), 4), np.int8); q[:, :3] = np.round(N*127); nt += len(I)//3
        prim.append(dict(attributes=dict(POSITION=push(P, 5126, 'VEC3', 34962, mm=True), NORMAL=push(q, 5120, 'VEC3', 34962, True), _BODY=push(B, 5126, 'SCALAR', 34962)), indices=push(I.astype(np.uint32), 5125, 'SCALAR', 34963), material=mi))
    meshes.append(dict(name=f'lod{lv}', primitives=prim)); nodes.append(dict(name=f'lod{lv}', mesh=lv)); rep.append(nt)
js = dict(asset=dict(version='2.0', copyright='Unitree Robotics, BSD-3-Clause', generator='gym/model/robot_mesh.py'), scene=0, scenes=[dict(nodes=list(range(len(LV))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(buf))],
    materials=[dict(name=n, pbrMetallicRoughness=dict(baseColorFactor=c, metallicFactor=me, roughnessFactor=r)) for n, c, me, r in (('shell', [.62, .63, .65, 1], .15, .38), ('dark', [.03, .031, .034, 1], .1, .5), ('glass', [.006, .007, .009, 1], 0, .08))])
buf += b'\0'*(-len(buf) % 4); j = json.dumps(js, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
open(A.out, 'wb').write(struct.pack('<4sII', b'glTF', 2, 12+8+len(j)+8+len(buf))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(buf), b'BIN\0')+buf); print('triangles', rep, 'file', os.path.getsize(A.out)//1024, 'KB')
