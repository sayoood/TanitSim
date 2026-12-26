"""Hall 4: makes the people for the street around the robots from the poses of people-bake.mjs.

  python people_pack.py <folder of people-bake.mjs> <public folder> <folder with node_modules/meshoptimizer>

Writes public/look-people.bin, look-people.jpg (pictures of clothes and faces, 4 x 4 fields) and look-people-a.jpg (where hair is transparent).
Every person has one set of triangles for all phases of the movement, thinned with a limit for the error in several phases at once, in a fine and a coarse version. Stands of bikes are taken away.
File: length of the head (uint32), head (JSON), then per mesh: uv (uint16 x 2), colour and class (uint8 x 4), wheel (uint8, 1 front, 2 rear), padded, triangles (uint16), padded; at the end the phases of all meshes: x, y, z in 1/8192 m and the direction of the surface as two signed bytes (int16 x 4)."""
import sys, os, json, struct, subprocess, tempfile, numpy as np
from PIL import Image
src, pub, tools = sys.argv[1:4]; TILE = 1024; CLASS = dict(cloth=0, metal=1, paint=2, photo=3, hair=4, front=5, rear=6, rubber=7, visor=8)
NODE = """
import fs from 'node:fs';const [,,tools,a,b]=process.argv,{MeshoptSimplifier:S}=await import('file:///'+tools.replaceAll('\\\\','/')+'/node_modules/meshoptimizer/index.js');await S.ready;const d=fs.readFileSync(a),[nv,ni,na,target]=new Uint32Array(d.buffer.slice(d.byteOffset,d.byteOffset+16)),[err]=new Float32Array(d.buffer.slice(d.byteOffset+16,d.byteOffset+20)),sloppy=err<0;let o=d.byteOffset+20;const f=n=>{const r=new Float32Array(d.buffer.slice(o,o+4*n));o+=4*n;return r},P=f(3*nv),A=f(na*nv),w=[...f(na)],I=new Uint32Array(d.buffer.slice(o,o+4*ni));
const [q]=sloppy?S.simplifySloppy(I,P,3,null,target,.06):S.simplifyWithAttributes(I,P,3,A,na,w,null,target,err,['ErrorAbsolute','Prune']);fs.writeFileSync(b,Buffer.from(q.buffer,q.byteOffset,q.byteLength))"""
tmp = tempfile.mkdtemp(); js = os.path.join(tmp, 's.mjs'); open(js, 'w').write(NODE)
def thin(p, attr, w, f, target, err):
    a, b = os.path.join(tmp, 'a'), os.path.join(tmp, 'b'); open(a, 'wb').write(struct.pack('<IIIIf', len(p), f.size, attr.shape[1], target*3, err)+p.astype('<f4').tobytes()+attr.astype('<f4').tobytes()+np.array(w, '<f4').tobytes()+f.astype('<u4').tobytes()); subprocess.run(['node', js, tools, a, b], check=True); return np.fromfile(b, '<u4').reshape(-1, 3)
# colours of parts whose pictures are not taken along, and what kind of surface a material is
PAINT = dict(moto0='c8a010', moto1='a3161a', moto2=None); DARK = ('black', 'plastic', 'seat', 'saddle', 'foam', 'mate', 'rubber'); SHINY = ('chrome', 'alu', 'silver', 'steel', 'bolts', 'brakedisc', 'mirror', 'metal')
def kind(name, who):
    n, hx = name.split(':')[0], name.split(':')[1][-6:]; c = lambda h: tuple(int(h[i:i+2], 16) for i in (0, 2, 4)); l = n.lower()
    if 'tire' in l or 'tyre' in l or 'rubber' in l: return c('17181a'), 'rubber'
    if 'visor' in l: return c('0b0c0e'), 'visor'
    if 'brakelight' in l or 'taillight' in l or 'rearlight' in l: return c('b01512'), 'rear'
    if 'light' in l or 'lamp' in l: return c('e8e8e0'), 'front'
    if 'black_chrome' in l or any(k in l for k in DARK): return c('1b1c1f') if hx in ('ffffff', '000000') else c(hx), 'cloth'
    if any(k in l for k in SHINY): return c('b9bcc0'), 'metal'
    if l.startswith('frame'): return c(hx), 'paint'
    return c(PAINT[who]) if PAINT.get(who) else c(hx), 'paint'
def octa(n):
    n = n/np.maximum(np.abs(n).sum(-1, keepdims=True), 1e-9); q = n[..., :2].copy(); s = n[..., 2] < 0; k = np.where(n[..., :2] >= 0, 1., -1.); q[s] = ((1-np.abs(n[..., [1, 0]]))*k)[s]; e = np.clip(np.round(q*127), -127, 127).astype(int); return ((e[..., 0]+128) | (e[..., 1]+128) << 8).astype('<u2').view('<i2')
atlas = Image.new('RGB', (4*TILE, 4*TILE), (90, 80, 70)); alpha = Image.new('L', (TILE, TILE), 255); slots = {}; head, blob, frames, first = [], bytearray(), [], 0
def slot(path):
    im = Image.open(path).convert('RGBA'); key = hash(im.tobytes())
    if key not in slots:
        k = slots[key] = len(slots); assert k < 16, 'too many pictures'; a = np.asarray(im).copy(); al = a[..., 3]
        if al.min() < 250:      # the colour of transparent places flows in from the hair, so that no light seam appears
            q = a[..., :3].astype(float); w = (al > 100).astype(float); Q, Wt = q*w[..., None], w.copy()
            for r in (2, 6, 18, 54):
                from scipy.ndimage import uniform_filter
                b = np.stack([uniform_filter(Q[..., i], r) for i in range(3)], -1); c = uniform_filter(Wt, r); m = (Wt < .5) & (c > 1e-3); Q[m] = (b/np.maximum(c, 1e-6)[..., None])[m]; Wt[m] = 1
            a[..., :3] = np.clip(np.where(Wt[..., None] > .5, Q, q), 0, 255)
        atlas.paste(Image.fromarray(a[..., :3]).resize((TILE, TILE), Image.LANCZOS), (k % 4*TILE, k//4*TILE)); alpha.paste(Image.fromarray(al).resize((TILE//4, TILE//4), Image.LANCZOS), (k % 4*TILE//4, k//4*TILE//4))
    return slots[key]
def pad(b): return b+b'\0'*(-len(b) % 4)
for nm in [f[:-5] for f in sorted(os.listdir(src)) if f.endswith('.json')]:
    J = json.load(open(os.path.join(src, nm+'.json'))); rd = lambda e, t, *s: np.fromfile(os.path.join(src, nm+'.'+e), t).reshape(*s); n, F = J['count'], J['phases']; pos, nor, uv, mat, wheel, f = rd('pos', '<f4', F, n, 3).astype(float), rd('nor', '<f4', F, n, 3).astype(float), rd('uv', '<f4', n, 2).astype(float), rd('mat', 'u1', n), rd('wheel', 'u1', n), rd('idx', '<u4', -1, 3).astype(int)
    col = np.zeros((n, 4), int)
    for k, name in enumerate(J['names']):
        m = mat == k
        if name.startswith('photo'):
            s = slot(os.path.join(src, f'{nm}.{k}.png')); u = uv[m] % 1.; u = np.clip(u, .002, .998); u[:, 1] = 1-u[:, 1] if dict(map(tuple, J['flip']))[k] else u[:, 1]; uv[m] = (u+[s % 4, s//4])/4; col[m] = (255, 255, 255, CLASS['hair' if '-hair' in name else 'photo'])
        else: c, q = kind(name, nm); col[m] = (*c, CLASS[q])
    # stands: parts that touch the ground, do not move with the pedals and do not belong to a wheel or the person
    if J['kind'] != 'walk':
        w = np.unique(np.round(pos[0], 4), axis=0, return_inverse=True)[1].ravel(); from scipy.sparse import coo_matrix; from scipy.sparse.csgraph import connected_components
        g = w[f]; e = np.vstack([g[:, :2], g[:, 1:]]); comp = connected_components(coo_matrix((np.ones(len(e)), e.T), (w.max()+1,)*2), directed=False)[1][w]; bad = np.zeros(comp.max()+1, bool)
        for c in np.unique(comp):
            i = comp == c; z = pos[0, i, 2]; bad[c] = z.min() < .13 and not wheel[i].any() and col[i, 3].max() not in (3, 4) and np.ptp(pos[:, i], axis=0).max() < 1e-3 and np.ptp(z) < .5
        f = f[~bad[comp[f[:, 0]]]]; print(nm, 'stands taken away:', int(bad.sum()), 'parts')
    at = [0, F//4, F//2, 3*F//4] if F > 1 else [0]; attr = np.hstack([nor[0], uv*6]+[pos[k] for k in at[1:]]); wt = [.012]*3+[.02]*2+[1.]*3*(len(at)-1)
    for fine in (1, 0):
        I = []; person = col[f[:, 0], 3] >= 3; person &= col[f[:, 0], 3] <= 4
        for sel, share in ((person, .62), (~person, .38 if person.any() else 0)):
            for hair in (0, 1):
                s = sel & ((col[f[:, 0], 3] == 4) == bool(hair))
                if not s.any(): continue
                total = (6200 if J['kind'] != 'walk' else 4200) if fine else (900 if J['kind'] != 'walk' else 520); g = f[s]; most = int(total*(share if J['kind'] != 'walk' else 1)*(.25 if hair else 1)); I.append(thin(pos[0], attr, wt, g, most, .004 if fine else .03 if J['kind'] == 'walk' or share == .62 else -1) if len(g) > most else g)
        g = np.vstack(I); v, inv = np.unique(g.ravel(), return_inverse=True); g = inv.reshape(-1, 3); nv = len(v); a = len(blob)
        blob += pad(np.round(uv[v]*65535).astype('<u2').tobytes()+col[v].astype('u1').tobytes()+wheel[v].astype('u1').tobytes()); blob += pad(g.astype('<u2').tobytes())
        q = np.empty((F, nv, 4), '<i2'); q[..., :3] = np.clip(np.round(pos[:, v]*8192), -32767, 32767); q[..., 3] = octa(nor[:, v]); frames.append(q.reshape(-1, 4)); head.append(dict(name=nm+('-hi' if fine else '-lo'), kind=J['kind'], vertices=nv, triangles=len(g), at=a, first=first, phases=F, cycle=round(J['cycle'], 3), hub=[[round(x, 4) for x in h] for h in J['hub']])); first += nv*F; print(' ', head[-1]['name'], 'triangles', len(f), '->', len(g), 'corners', nv)
A = np.vstack(frames); h = json.dumps(dict(classes=list(CLASS), frames=len(A), meshes=head), separators=(',', ':')).encode(); h += b' '*(-len(h) % 4); open(os.path.join(pub, 'look-people.bin'), 'wb').write(struct.pack('<I', len(h))+h+bytes(blob)+A.tobytes()); atlas.save(os.path.join(pub, 'look-people.jpg'), quality=86, optimize=True); alpha.save(os.path.join(pub, 'look-people-a.jpg'), quality=90)
print('pictures', len(slots), 'file', round((len(h)+len(blob)+A.nbytes)/1e6, 2), 'MB, atlas', round(os.path.getsize(os.path.join(pub, 'look-people.jpg'))/1e6, 2), 'MB')
