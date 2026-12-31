"""Packs the building made by ops-hall.py for the page: the baked light becomes a picture (square root, 8 bit), the models become
smaller (normals in bytes, picture places in 16 bit; three.js reads this as KHR_mesh_quantization).
  python tools/ops-hall-pack.py <folder with the raw files> public"""
import sys, json, struct, numpy as np
from PIL import Image
src, dst = sys.argv[1], sys.argv[2]
a = np.load(src+'/light.npy'); lit = a.sum(-1) > 0
# soft filter over neighbours of the same part (the noise was removed before with the denoiser of Blender, tools/ops-hall-light.py)
def blur(a, m, n=1):
    for _ in range(n):
        s = np.zeros_like(a); w = np.zeros(a.shape[:2], np.float32)
        for dy, dx, k in ((0, 0, 4), (0, 1, 2), (0, -1, 2), (1, 0, 2), (-1, 0, 2), (1, 1, 1), (-1, -1, 1), (1, -1, 1), (-1, 1, 1)):
            q = np.roll(a, (dy, dx), (0, 1)); near = np.abs(np.log((q.sum(-1)+.02)/(a.sum(-1)+.02))) < .5; f = k*np.roll(m, (dy, dx), (0, 1))*near; s += q*f[..., None]; w += f
        a = np.where(w[..., None] > 0, s/np.maximum(w, 1e-6)[..., None], a)
    return a
a = blur(a, lit, 1); TOP = 4.; b = (np.sqrt(np.clip(a/TOP, 0, 1))*255+.5).astype(np.uint8)[::-1]
Image.fromarray(b).save(dst+'/ops-hall-light.webp', quality=88, method=6); print('light', [round(float(np.percentile(a[lit], q)), 3) for q in (5, 50, 95, 99.5)], 'clipped', round(float((a[lit].max(-1) > TOP).mean()), 4))
def pack(name):
    d = open(f'{src}/{name}-raw.glb', 'rb').read(); n = struct.unpack('<I', d[12:16])[0]; g = json.loads(d[20:20+n]); B = d[28+n:]; out = bytearray(); views = []; done = {}
    def view(data, target=None, stride=None):
        while len(out) % 4: out.append(0)
        v = {'buffer': 0, 'byteOffset': len(out), 'byteLength': len(data)}
        if target: v['target'] = target
        if stride: v['byteStride'] = stride
        out.extend(data); views.append(v); return len(views)-1
    def read(i):
        c = g['accessors'][i]; v = g['bufferViews'][c['bufferView']]; t = {5121: np.uint8, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}[c['componentType']]; k = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[c['type']]
        return np.frombuffer(B, t, c['count']*k, v.get('byteOffset', 0)+c.get('byteOffset', 0)).reshape(c['count'], k)
    A = []
    def acc(o, data, target, stride=None): o = dict(o); o['bufferView'] = view(data, target, stride); o['byteOffset'] = 0; A.append(o); return len(A)-1
    for m in g['meshes']:
        for p in m['primitives']:
            for k, i in list(p['attributes'].items()):
                if k not in ('POSITION', 'NORMAL', 'TEXCOORD_0', 'TEXCOORD_1'): del p['attributes'][k]; continue
                c = g['accessors'][i]; q = read(i)
                if k == 'NORMAL': b_ = np.zeros((len(q), 4), np.int8); b_[:, :3] = np.round(q*127); p['attributes'][k] = acc({'componentType': 5120, 'normalized': True, 'count': len(q), 'type': 'VEC3'}, b_.tobytes(), 34962, 4)
                elif k.startswith('TEX') and q.min() >= 0 and q.max() <= 1: p['attributes'][k] = acc({'componentType': 5123, 'normalized': True, 'count': len(q), 'type': 'VEC2'}, np.round(q*65535).astype(np.uint16).tobytes(), 34962, 4)
                else: p['attributes'][k] = acc({x: c[x] for x in ('componentType', 'count', 'type', 'min', 'max') if x in c}, q.tobytes(), 34962)
            q = read(p['indices']); c = g['accessors'][p['indices']]; p['indices'] = acc({'componentType': c['componentType'], 'count': c['count'], 'type': 'SCALAR'}, q.tobytes(), 34963)
    g['accessors'], g['bufferViews'] = A, views; g['buffers'] = [{'byteLength': len(out)}]; g['extensionsUsed'] = sorted(set(g.get('extensionsUsed', []))|{'KHR_mesh_quantization'}); g['extensionsRequired'] = ['KHR_mesh_quantization']; g.pop('images', None); g.pop('textures', None); g.pop('samplers', None)
    for m in g['materials']:
        for k in ('emissiveTexture', 'occlusionTexture', 'normalTexture'): m.pop(k, None)
        for k in ('baseColorTexture', 'metallicRoughnessTexture'): m.get('pbrMetallicRoughness', {}).pop(k, None)
    j = json.dumps(g, separators=(',', ':')).encode(); j += b' '*(-len(j) % 4); out += b'\0'*(-len(out) % 4)
    open(f'{dst}/{name}.glb', 'wb').write(struct.pack('<III', 0x46546C67, 2, 28+len(j)+len(out))+struct.pack('<II', len(j), 0x4E4F534A)+j+struct.pack('<II', len(out), 0x004E4942)+bytes(out)); print(name, len(d), '->', 28+len(j)+len(out), [m['name'] for m in g['meshes']], len(g['materials']))
pack('ops-hall'); pack('ops-desk')
