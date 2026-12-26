"""The steering wheel of hall 4 for the cabin of the main simulator: python cabin_wheel.py public/look-rig.glb public/cabin-wheel.glb
Turns it from the frame of the rig (x forward, y left, z up, size 0.78) into that of src/a6-cabin.js (x right, y up, z to the driver, metres), adds texture coordinates in metres for the leather."""
import sys, json, struct, numpy as np
src, dst = sys.argv[1:3]; b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; g = json.loads(b[20:20+n]); data = b[28+n:]; K, R = .78, .135
def read(i):
    a = g['accessors'][i]; v = g['bufferViews'][a['bufferView']]; t = {5120: 'i1', 5121: 'u1', 5122: 'i2', 5123: 'u2', 5125: 'u4', 5126: 'f4'}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]; o = v.get('byteOffset', 0)+a.get('byteOffset', 0); s = v.get('byteStride', 0) or np.dtype(t).itemsize*c
    q = np.lib.stride_tricks.as_strided(np.frombuffer(data, t, offset=o, count=(s*(a['count']-1))//np.dtype(t).itemsize+c), (a['count'], c), (s, np.dtype(t).itemsize)).astype('f4'); return q/{5120: 127, 5121: 255, 5122: 32767}.get(a['componentType'], 1) if a.get('normalized') else q
out, views, acc, meshes, nodes = b'', [], [], [], []
def put(a, kind, target, norm=False, box=False):
    global out
    a = np.ascontiguousarray(a); out += b'\0'*(-len(out) % 4); views.append(dict(buffer=0, byteOffset=len(out), byteLength=a.nbytes, target=target, **({'byteStride': a.strides[0]} if target == 34962 else {}))); out += a.tobytes(); q = dict(bufferView=len(views)-1, componentType={'f4': 5126, 'u4': 5125, 'i2': 5122, 'u1': 5121, 'u2': 5123}[a.dtype.str[1:]], count=len(a), type=kind)
    if norm: q['normalized'] = True
    if box: q['min'], q['max'] = a.min(0).tolist(), a.max(0).tolist()
    acc.append(q); return len(acc)-1
for x in g['nodes']:
    m = x.get('name', '')
    if not m.startswith('wheel-') or 'mesh' not in x: continue
    p = g['meshes'][x['mesh']]['primitives'][0]; A = p['attributes']; P, N, O = read(A['POSITION']), read(A['NORMAL'])[:, :3], read(A['_AO']); I = read(p['indices']).astype('u4').ravel(); turn = lambda v: np.stack([-v[:, 1], v[:, 2], -v[:, 0]], 1); Q, M = turn(P)/K, turn(N); mat = m[6:]
    a = np.arctan2(P[:, 2], P[:, 1]); r = np.hypot(P[:, 1], P[:, 2])-R
    uv = np.stack([a*R/K, np.arctan2(P[:, 0], r)*.015/K], 1) if mat in ('rimskin', 'marker') else read(A['TEXCOORD_0']) if 'TEXCOORD_0' in A else Q[:, :2]; ao = np.clip(O[:, :1], 0, 1)
    at = dict(POSITION=put(Q.astype('<f4'), 'VEC3', 34962, box=True), NORMAL=put(np.concatenate([np.round(M*32767), np.zeros((len(M), 1))], 1).astype('<i2'), 'VEC3', 34962, True), TEXCOORD_0=put(uv.astype('<f4'), 'VEC2', 34962), COLOR_0=put(np.round(np.concatenate([ao, ao, ao, np.ones_like(ao)], 1)*255).astype('u1'), 'VEC4', 34962, True))
    meshes.append(dict(primitives=[dict(attributes=at, indices=put(I.astype('<u4') if len(P) > 65535 else I.astype('<u2'), 'SCALAR', 34963))])); nodes.append(dict(mesh=len(meshes)-1, name=mat)); print(mat, len(P), len(I)//3, 'light', round(float(ao.mean()), 2))
out += b'\0'*(-len(out) % 4); j = json.dumps(dict(asset=dict(version='2.0', generator='gym/model/cabin_wheel.py'), extensionsUsed=['KHR_mesh_quantization'], extensionsRequired=['KHR_mesh_quantization'], scene=0, scenes=[dict(nodes=list(range(len(nodes))))], nodes=nodes, meshes=meshes, accessors=acc, bufferViews=views, buffers=[dict(byteLength=len(out))]), separators=(',', ':')).encode(); j += b' '*(-len(j) % 4)
open(dst, 'wb').write(struct.pack('<4sII', b'glTF', 2, 28+len(j)+len(out))+struct.pack('<I4s', len(j), b'JSON')+j+struct.pack('<I4s', len(out), b'BIN\0')+out); print('%.2f MB' % ((28+len(j)+len(out))/1e6))
