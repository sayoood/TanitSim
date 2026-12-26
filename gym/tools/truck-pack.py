"""Hall 5: packs the two cabs (truck-rig.py) and the nine driver places (truck-family.py) for the page.
  python gym/tools/truck-pack.py --rig <folder with truck.npz, truck-low.npz, van.npz, van-low.npz> --cabs <folder with cab-0 .. cab-8> --out public
truck-rig.bin:  length of the head (u32), head (JSON), then for every mesh: places int16 x 3 (1/8192 m), normals int8 x 3 and soft light uint8 ("fine", for the paint: int16 x 3 and uint16, because steps of half a degree draw saws into its reflections), corners of the triangles uint16 or uint32. Every block starts at a multiple of 4.
truck-cabs.bin: length of the head (u32), head (JSON: numbers of every place), then car.bin and plans.bin of every place."""
import argparse, json, os, struct, numpy as np
SCALE = 8192.
def pad(b): return b+b'\0'*(-len(b) % 4)
def write(path, head, body):
    h = json.dumps(head, separators=(',', ':')).encode(); h += b' '*(-(len(h)) % 4); open(path, 'wb').write(struct.pack('<I', len(h))+h+body); print(f'{path}: {4+len(h)+len(body)} bytes')
def rig(folder):
    meshes, info, body, worst = [], {}, b'', 0
    for style in ('truck', 'van'):
        for low in (0, 1):
            d = np.load(os.path.join(folder, style+('-low' if low else '')+'.npz')); names = sorted({k.rsplit('/', 1)[0] for k in d.files if not k.startswith('info/')})
            if not low: q = d['info/dims']; info[style] = dict(zip(('lam', 'W', 'MID', 'LIFT', 'RW', 'archX', 'archZ', 'LO'), [round(float(v), 5) for v in q])); info[style]['mirrors'] = {k[5:]: [round(float(v), 5) for v in d[k]] for k in d.files if k.startswith('info/') and k != 'info/dims'}
            for n in names:
                v, nn, f, a = d[n+'/v'], d[n+'/n'], d[n+'/f'], d[n+'/a']; assert np.isfinite(v).all() and np.abs(v).max() < 32767/SCALE, (style, n, np.abs(v).max()); assert f.max() < len(v)
                p = np.round(v*SCALE).astype('<i2'); worst = max(worst, np.abs(p/SCALE-v).max()); nn = nn/np.maximum(np.linalg.norm(nn, axis=1, keepdims=True), 1e-9); g, m = n.split('-', 1); big = len(v) > 65535; fine = m == 'paint' and not low
                q = np.concatenate([np.round(nn*32767).astype('<i2').view('<u2'), np.round(np.clip(a, 0, 1)*65535).astype('<u2')[:, None]], 1) if fine else np.concatenate([np.round(nn*127).astype('i1').view('u1'), np.round(np.clip(a, 0, 1)*255).astype('u1')[:, None]], 1)
                meshes.append(dict(style=style, low=low, group=g, material=m, at=len(body), v=len(v), t=len(f), big=int(big), fine=int(fine))); body += pad(p.tobytes())+pad(q.tobytes())+pad(f.astype('<u4' if big else '<u2').tobytes())
    print(f'{len(meshes)} meshes, {sum(m["t"] for m in meshes)} triangles, largest rounding of a place {worst*1000:.3f} mm'); return dict(scale=SCALE, info=info, meshes=meshes), body
def cabs(folder):
    out, body = [], b''
    for k in range(9):
        c = os.path.join(folder, f'cab-{k}'); j = json.load(open(os.path.join(c, 'cab.json'))); m = open(os.path.join(c, 'car.bin'), 'rb').read(); p = open(os.path.join(c, 'plans.bin'), 'rb').read(); q = {i: j[i] for i in ('lam', 'R', 'r', 'tilt', 'centre', 'wheel_mm', 'brake', 'throttle', 'column')}
        q['model'] = [len(body), len(m)]; body += pad(m); q['plans'] = [len(body), len(p)]; body += pad(p); out.append(q)
    return dict(cabs=out), body
if __name__ == '__main__':
    ap = argparse.ArgumentParser(); ap.add_argument('--rig'); ap.add_argument('--cabs'); ap.add_argument('--out', required=True); A = ap.parse_args()
    if A.rig: write(os.path.join(A.out, 'truck-rig.bin'), *rig(A.rig))
    if A.cabs: write(os.path.join(A.out, 'truck-cabs.bin'), *cabs(A.cabs))
