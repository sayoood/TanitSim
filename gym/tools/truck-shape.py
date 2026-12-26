"""TanitRLGym hall 5: small tools to build smooth shapes, used by truck-rig.py inside Blender. A part is (V, N, F): points, one normal per point, triangles.
Blender is only needed for cutting (boolean) and for the triangles of flat outlines."""
import numpy as np, bpy, bmesh
from mathutils.geometry import delaunay_2d_cdt
A = lambda *a: np.array(a, float)
def unit(v): return v/(np.linalg.norm(v, axis=-1, keepdims=True)+1e-12)
def Rx(a): c, s = np.cos(a), np.sin(a); return A([1, 0, 0], [0, c, -s], [0, s, c])
def Ry(a): c, s = np.cos(a), np.sin(a); return A([c, 0, s], [0, 1, 0], [-s, 0, c])
def Rz(a): c, s = np.cos(a), np.sin(a); return A([c, -s, 0], [s, c, 0], [0, 0, 1])
def frame(n, up=(0, 0, 1)):
    """turn whose x axis is n and whose z axis is as near as possible to up"""
    x = unit(A(*n)); y = unit(np.cross(A(*up), x)); return np.stack([x, y, np.cross(x, y)], 1)
def move(p, R=None, t=(0, 0, 0)): V, N, F = p; R = np.eye(3) if R is None else R; return V@R.T+A(*t), N@R.T, F
def mirror(p, axis=1): V, N, F = p; s = np.ones(3); s[axis] = -1; return V*s, N*s, F[:, ::-1]
def join(ps):
    V, N, F, o = [], [], [], 0
    for v, n, f in ps: V.append(v); N.append(n); F.append(f+o); o += len(v)
    return np.vstack(V), np.vstack(N), np.vstack(F)
def face_normals(V, F): return np.cross(V[F[:, 1]]-V[F[:, 0]], V[F[:, 2]]-V[F[:, 0]])
def smooth(V, F, angle=35.):
    """normals from the triangles around each point; edges sharper than the angle stay sharp"""
    q = np.round(V, 5); _, w = np.unique(q, axis=0, return_inverse=True); w = w.ravel(); n = face_normals(V, F); keep = np.linalg.norm(n, axis=1) > 1e-12; F, n = F[keep], n[keep]; u = unit(n); c = np.cos(np.radians(angle))
    corner = w[F].ravel(); face = np.repeat(np.arange(len(F)), 3); order = np.argsort(corner, kind='stable'); cs = corner[order]; start = np.searchsorted(cs, corner); count = np.searchsorted(cs, corner, side='right')-start; out = np.zeros((len(corner), 3)); k = 0
    while True:
        go = np.nonzero(count > k)[0]
        if not len(go): break
        other = face[order[start[go]+k]]; ok = (u[other]*u[face[go]]).sum(1) > c; out[go[ok]] += n[other[ok]]; k += 1
    out = unit(out); key = np.concatenate([q[F].reshape(-1, 3), np.round(out, 3)], 1); _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True); return V[F].reshape(-1, 3)[first], out[first], inv.reshape(-1, 3)
def rbox(lo, hi, r=.01, n=2, R=None, t=(0, 0, 0)):
    """box with round edges. n: steps of a quarter circle / 2"""
    lo, hi = A(*lo), A(*hi); lo, hi = np.minimum(lo, hi), np.maximum(lo, hi); r = min(r, .499*(hi-lo).min()); a = np.linspace(-np.pi/4, 0, n+1); s = np.concatenate([a, -a[::-1]]); side = np.concatenate([np.zeros(n+1, int), np.ones(n+1, int)]); m = len(s); core = np.stack([lo+r, hi-r]); parts = []
    i, j = np.meshgrid(np.arange(m), np.arange(m), indexing='ij'); f = np.arange(m*m).reshape(m, m); q = np.stack([f[:-1, :-1], f[1:, :-1], f[1:, 1:], f[:-1, 1:]], -1).reshape(-1, 4); tri = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]])
    for ax in range(3):
        b, c = (ax+1) % 3, (ax+2) % 3
        for sg in (0, 1):
            d = np.zeros((m*m, 3)); d[:, ax] = 2*sg-1; d[:, b] = np.tan(s[i.ravel()]); d[:, c] = np.tan(s[j.ravel()]); d = unit(d); p = np.zeros((m*m, 3)); p[:, ax] = core[sg, ax]; p[:, b] = core[side[i.ravel()], b]; p[:, c] = core[side[j.ravel()], c]; parts.append((p+r*d, d, tri if sg else tri[:, ::-1]))
    return move(join(parts), R, t)
def outline_split(P, closed, angle=32.):
    """points and normals along a 2D outline (outside on the right hand when walking along it); corners sharper than the angle are doubled. Returns points, normals, pairs that form a strip"""
    P = A(*P); n = len(P); d = np.roll(P, -1, 0)-P if closed else np.diff(P, axis=0); d = unit(d); e = np.stack([d[:, 1], -d[:, 0]], 1); pts, nor, seg = [], [], []; m = len(e); c = np.cos(np.radians(angle))
    for i in range(m):
        a, b = e[i], e[i]
        if closed or i > 0:
            if e[i-1]@e[i] > c: a = unit(e[i-1]+e[i])
        if closed or i < m-1:
            if e[(i+1) % m]@e[i] > c: b = unit(e[(i+1) % m]+e[i])
        seg.append((len(pts), len(pts)+1)); pts += [P[i], P[(i+1) % n]]; nor += [a, b]
    return np.array(pts), np.array(nor), seg
def lathe(profile, n=32, R=None, t=(0, 0, 0)):
    """body of revolution around the x axis. profile: (x, radius), outside on the left hand, so a closed body goes from its back over the largest radius to its front"""
    P, M, seg = outline_split(profile[::-1], False); a = np.linspace(0, 2*np.pi, n+1); c, s = np.cos(a), np.sin(a); k = len(P); V = np.stack([np.repeat(P[:, :1], n+1, 1), P[:, 1:]*c, P[:, 1:]*s], -1).reshape(-1, 3); N = np.stack([np.repeat(M[:, :1], n+1, 1), M[:, 1:]*c, M[:, 1:]*s], -1).reshape(-1, 3); F = []
    for i, j in seg:
        o = np.arange(n); x, y = i*(n+1)+o, j*(n+1)+o; F += [np.stack([x, x+1, y], 1), np.stack([x+1, y+1, y], 1)]
    F = np.concatenate(F); g = face_normals(V, F); ok = np.linalg.norm(g, axis=1) > 1e-13; F, g = F[ok], g[ok]; back = (g*N[F].sum(1)).sum(1) < 0; F[back] = F[back][:, ::-1]; return move((V, N, F), R, t)
def spline(P, n=8, closed=False):
    """smooth curve through the points (centripetal enough for our purpose: Catmull-Rom)"""
    P = A(*P); m = len(P); g = (lambda i: P[i % m]) if closed else (lambda i: P[0]*2-P[1] if i < 0 else P[-1]*2-P[-2] if i >= m else P[i]); out = []
    for i in range(m if closed else m-1):
        p0, p1, p2, p3 = g(i-1), g(i), g(i+1), g(i+2)
        for u in np.arange(n)/n: out.append(.5*(2*p1+(p2-p0)*u+(2*p0-5*p1+4*p2-p3)*u*u+(3*p1-p0-3*p2+p3)*u**3))
    return np.array(out if closed else out+[P[-1]])
def round_poly(P, r, n=5, same=False):
    """corners of a closed outline replaced by arcs. r: one radius or one per corner. same: every corner gives n+1 points, also straight ones"""
    P = A(*P); m = len(P); r = np.broadcast_to(np.array(r, float), (m,)); out = []
    for i in range(m):
        a, b, c = P[i-1], P[i], P[(i+1) % m]; u, v = unit(a-b), unit(c-b); h = np.arccos(np.clip(u@v, -1, 1))/2
        if r[i] <= 0 or h > np.pi/2-.02: out += [b]*(n+1 if same else 1); continue
        cut = min(r[i]/np.tan(h), .49*np.linalg.norm(a-b), .49*np.linalg.norm(c-b)); q = cut*np.tan(h); o = b+unit(u+v)*q/np.sin(h); s, e = b+u*cut-o, b+v*cut-o; w = np.arctan2(s[0]*e[1]-s[1]*e[0], s@e)
        for k in range(n+1): x = w*k/n; out.append(o+A(s[0]*np.cos(x)-s[1]*np.sin(x), s[0]*np.sin(x)+s[1]*np.cos(x)))
    return np.array(out)
def dense(P, step, closed=False):
    P = A(*P); Q = np.vstack([P, P[:1]]) if closed else P; out = []
    for a, b in zip(Q[:-1], Q[1:]): k = max(1, int(np.ceil(np.linalg.norm(b-a)/step))); out += [a+(b-a)*i/k for i in range(k)]
    return np.array(out if closed else out+[Q[-1]])
def circle(r, n): a = np.arange(n)*2*np.pi/n; return np.stack([r*np.cos(a), r*np.sin(a)], 1)[::-1]
def rect(w, h, r, n=2): return round_poly([(-w/2, -h/2), (-w/2, h/2), (w/2, h/2), (w/2, -h/2)], r, n)
def sweep(path, section, closed=False, up=None, caps=True):
    """a section (closed 2D outline) moved along a path. Without "up" the frame turns as little as possible; with it the first axis of the section stays square to up"""
    P = A(*path); m = len(P); d = unit(np.roll(P, -1, 0)-np.roll(P, 1, 0)) if closed else unit(np.gradient(P, axis=0)); S, M, seg = outline_split(section, True); k = len(S); U = np.zeros((m, 3))
    if up is None:
        u = unit(np.cross(d[0], [0, 0, 1.] if abs(d[0][2]) < .9 else [1., 0, 0])); U[0] = u
        for i in range(1, m): u = unit(u-d[i]*(u@d[i])); U[i] = u
        if closed:            # spread the rest of the turn over the whole ring
            e = unit(u-d[0]*(u@d[0])); w = np.arctan2(np.cross(e, U[0])@d[0], e@U[0])
            for i in range(m): x = w*i/m; U[i] = U[i]*np.cos(x)+np.cross(d[i], U[i])*np.sin(x)
    else: up = np.broadcast_to(A(*up) if np.ndim(up) == 1 else up, (m, 3)); U = unit(np.cross(up, d))
    W = np.cross(d, U); V = P[:, None]+U[:, None]*S[None, :, :1]+W[:, None]*S[None, :, 1:]; N = U[:, None]*M[None, :, :1]+W[:, None]*M[None, :, 1:]; F = []; r = m if closed else m-1; o = np.arange(r)
    for i, j in seg: a, b = o*k+i, ((o+1) % m)*k+i; c, e = o*k+j, ((o+1) % m)*k+j; F += [np.stack([a, b, c], 1), np.stack([b, e, c], 1)]
    V, N, F = V.reshape(-1, 3), N.reshape(-1, 3), np.concatenate(F); g = face_normals(V, F); back = (g*N[F].sum(1)).sum(1) < 0; F[back] = F[back][:, ::-1]; parts = [(V, N, F)]
    if caps and not closed:
        q = A(*section)
        for i, s in ((0, -1), (m-1, 1)):
            v = P[i]+U[i]*q[:, :1]+W[i]*q[:, 1:]; v = np.vstack([v, v.mean(0)]); f = np.stack([np.arange(len(q)), np.roll(np.arange(len(q)), -1), np.full(len(q), len(q))], 1); g = face_normals(v, f).sum(0)
            if g@(d[i]*s) < 0: f = f[:, ::-1]
            parts.append((v, np.tile(d[i]*s, (len(v), 1)), f))
    return join(parts)
def tube(path, r, n=10, closed=False, caps=True): return sweep(path, circle(r, n), closed, caps=caps)
def loft(sections, closed=True, caps=True, angle=35.):
    """skin over outlines with equal numbers of points (3D)"""
    S = A(*sections); m, k, _ = S.shape; V = S.reshape(-1, 3); i, j = np.meshgrid(np.arange(m-1), np.arange(k if closed else k-1), indexing='ij'); a = i*k+j; b = i*k+(j+1) % k; F = np.concatenate([np.stack([a, b, a+k], -1).reshape(-1, 3), np.stack([b, b+k, a+k], -1).reshape(-1, 3)])
    if closed and caps:
        for s, o in ((0, 1), ((m-1)*k, -1)): V = np.vstack([V, V[s:s+k].mean(0)]); c = len(V)-1; f = np.stack([s+np.arange(k), s+np.roll(np.arange(k), -1), np.full(k, c)], 1); F = np.vstack([F, f[:, ::-o]])
    if closed and (V[F[:, 0]]*face_normals(V, F)).sum() < 0: F = F[:, ::-1]
    return smooth(V, F, angle)
def fill(outline, step=0, holes=()):
    """triangles inside a flat outline, with a grid of points in between so that the patch can be bent"""
    rings = [A(*outline)]+[A(*h) for h in holes]; P, E = [], []
    for r in rings: o = len(P); P += list(r); E += [(o+i, o+(i+1) % len(r)) for i in range(len(r))]
    if step:
        lo, hi = rings[0].min(0), rings[0].max(0); x, y = np.meshgrid(np.arange(lo[0]+step/2, hi[0], step), np.arange(lo[1]+step/2, hi[1], step)); g = np.stack([x.ravel(), y.ravel()], 1); d = polygon(g, rings[0])
        for h in rings[1:]: d = np.maximum(d, -polygon(g, h))
        P += list(g[d < -.35*step])
    v, _, f, *_ = delaunay_2d_cdt([tuple(map(float, p)) for p in P], E, [], 1, 1e-7); V = np.array([tuple(p) for p in v]); F = np.array([tuple(q) for q in f], int)
    if holes: c = V[F].mean(1); F = F[np.all([polygon(c, A(*h)) > 0 for h in holes], 0)]
    a = V[F]; w = (a[:, 1, 0]-a[:, 0, 0])*(a[:, 2, 1]-a[:, 0, 1])-(a[:, 1, 1]-a[:, 0, 1])*(a[:, 2, 0]-a[:, 0, 0]); F = F[np.abs(w) > 1e-12]; w = w[np.abs(w) > 1e-12]; F[w < 0] = F[w < 0][:, ::-1]; return V, F
def polygon(p, P):
    """signed distance to a closed outline, negative inside"""
    out = np.empty(len(p)); Q = np.roll(P, -1, 0); e = Q-P; L = (e*e).sum(1)+1e-18
    for s in range(0, len(p), 20000):
        q = p[s:s+20000, None]; w = q-P[None]; t = np.clip((w*e).sum(-1)/L, 0, 1); d = ((w-e*t[..., None])**2).sum(-1).min(1); y = q[..., 1]; up = (P[:, 1] <= y) & (Q[:, 1] > y); dn = (P[:, 1] > y) & (Q[:, 1] <= y); c = e[:, 0]*w[..., 1]-e[:, 1]*w[..., 0]; wind = (up & (c > 0)).sum(1)-(dn & (c < 0)).sum(1); out[s:s+20000] = np.sqrt(d)*np.where(wind != 0, -1, 1)
    return out
class Shell:
    """Outer skin of a cab from two outlines: side view (x, z) and front view (w, z), w counted from the middle of the cab. bow, corner: how far the front bends back towards the sides, and the radius of its corners"""
    def __init__(s, side, front, mid, W, bow, corner, blend=.035): s.side, s.front, s.mid, s.W, s.bow, s.corner, s.k = side, front, mid, W, bow, corner, blend
    def back(s, w): a = np.abs(w); c = np.clip(a-(s.W-s.corner), 0, s.corner); return s.bow*(a/s.W)**2+s.corner-np.sqrt(np.maximum(s.corner**2-c*c, 0))+np.maximum(a-s.W, 0)*4
    def f(s, P):
        w = P[:, 1]-s.mid; a = polygon(np.stack([P[:, 0]+s.back(w), P[:, 2]], 1), s.side); b = polygon(np.stack([w, P[:, 2]], 1), s.front); h = np.clip(.5+.5*(a-b)/s.k, 0, 1); return b+(a-b)*h+s.k*h*(1-h)
    def n(s, P, e=2e-3): return unit(np.stack([s.f(P+d)-s.f(P-d) for d in np.eye(3)*e], 1))
    def solve(s, a, b, level=0., n=24):
        """point between a (inside) and b (outside) where the distance is level"""
        lo, hi = np.zeros(len(a)), np.ones(len(a))
        for _ in range(n): m = (lo+hi)/2; out = s.f(a+(b-a)*m[:, None]) > level; hi = np.where(out, m, hi); lo = np.where(out, lo, m)
        return a+(b-a)*((lo+hi)/2)[:, None]
    def on(s, view, q, inset=0.):
        """places a flat outline on the skin. view: left, right (x, z), front (w, z), top (x, w)"""
        q = A(*q); o = np.ones(len(q))
        if view in ('left', 'right'): g = 1 if view == 'left' else -1; a = np.stack([q[:, 0], s.mid+0*o, q[:, 1]], 1); b = a+A(0, 1.6*g, 0)
        elif view == 'front': a = np.stack([-.2*o, s.mid+q[:, 0], q[:, 1]], 1); b = a+A(2.4, 0, 0)
        else: a = np.stack([q[:, 0], s.mid+q[:, 1], .9*o], 1); b = a+A(0, 0, 1.4)
        p = s.solve(a, b, -inset)
        if view == 'front' and inset > .02:                                    # far out at the round corner the straight way in misses the smaller shell; there the back of a recess stays 14 cm behind the skin
            t = s.solve(a, b, 0.); far = t[:, 0]-p[:, 0] > .16; p[far] = t[far]-A(.14, 0, 0)
        return p
    def patch(s, view, outline, inset=.004, step=.05, holes=(), out=None):
        V2, F = fill(outline, step, holes); V = s.on(view, V2, inset); N = s.n(V); g = face_normals(V, F); back = (g*N[F].sum(1)).sum(1) < 0; F[back] = F[back][:, ::-1]; return V, N, F
    def line(s, view, path, r=.0028, closed=False, inset=0., step=.03, n=6, flat=None):
        """seam, seal or strip along a path on the skin"""
        P = s.on(view, dense(path, step, closed), inset); return tube(P, r, n, closed) if flat is None else sweep(P, rect(flat[0], flat[1], min(flat)*.45, 2), closed, up=s.n(P))
    def solid(s, step, thick, lo, hi, core):
        """watertight skin of the given thickness as one mesh: outside, and inside turned round"""
        lo, hi, c0, c1 = A(*lo), A(*hi), A(*core[0]), A(*core[1]); ax = [np.linspace(lo[i], hi[i], int(np.ceil((hi[i]-lo[i])/step))+1) for i in range(3)]; Q, F, o = [], [], 0
        for i in range(3):
            b, c = (i+1) % 3, (i+2) % 3; u, v = np.meshgrid(ax[b], ax[c], indexing='ij'); m, k = u.shape; g = np.arange(m*k).reshape(m, k); q = np.stack([g[:-1, :-1], g[1:, :-1], g[1:, 1:], g[:-1, 1:]], -1).reshape(-1, 4)
            for sg, x in ((0, lo[i]), (1, hi[i])): p = np.zeros((m*k, 3)); p[:, i] = x; p[:, b] = u.ravel(); p[:, c] = v.ravel(); t = np.concatenate([q[:, [0, 1, 2]], q[:, [0, 2, 3]]]); Q.append(p); F.append((t if sg else t[:, ::-1])+o); o += m*k
        Q = np.vstack(Q); F = np.vstack(F); _, first, inv = np.unique(np.round(Q, 6), axis=0, return_index=True, return_inverse=True); Q = Q[first]; F = inv.ravel()[F]; C = np.clip(Q, c0, c1); out = s.solve(C, Q, 0.); ins = s.solve(C, Q, -thick); return np.vstack([out, ins]), np.vstack([F, F[:, ::-1]+len(Q)])
# ---------------------------------------------------------------- cutting with Blender
def obj(V, F, name='o'):
    m = bpy.data.meshes.new(name); m.from_pydata(np.asarray(V, float).tolist(), [], np.asarray(F).tolist()); m.validate(); o = bpy.data.objects.new(name, m); bpy.context.scene.collection.objects.link(o); return o
def prism(outline, view, a, b, mid=0.):
    """flat outline pulled from a to b along the line of sight. view as in Shell.on"""
    V, F = fill(outline); n = len(V); P = np.vstack([V, V]); d = np.concatenate([np.full(n, a), np.full(n, b)]); P3 = np.stack([P[:, 0], d, P[:, 1]], 1) if view == 'side' else np.stack([d, mid+P[:, 0], P[:, 1]], 1) if view == 'front' else np.stack([P[:, 0], mid+P[:, 1], d], 1)
    e = np.sort(F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2), 1); full = F[:, [0, 1, 1, 2, 2, 0]].reshape(-1, 2); _, inv, cnt = np.unique(e, axis=0, return_inverse=True, return_counts=True); rim = full[cnt[inv.ravel()] == 1]; G = np.vstack([F, F[:, ::-1]+n, np.stack([rim[:, 1], rim[:, 0], rim[:, 0]+n], 1), np.stack([rim[:, 1], rim[:, 0]+n, rim[:, 1]+n], 1)])
    if (P3[G[:, 0]]*face_normals(P3, G)).sum() < 0: G = G[:, ::-1]
    return P3, G
def cube(lo, hi): lo, hi = A(*lo), A(*hi); V = np.array([[x, y, z] for x in (lo[0], hi[0]) for y in (lo[1], hi[1]) for z in (lo[2], hi[2])]); return V, np.array([[0, 1, 3], [0, 3, 2], [4, 6, 7], [4, 7, 5], [0, 4, 5], [0, 5, 1], [2, 3, 7], [2, 7, 6], [0, 2, 6], [0, 6, 4], [1, 5, 7], [1, 7, 3]])
def cut(o, cutters, planes=()):
    """takes the cutters (V, F) away from object o, splits its faces at the planes (point, normal); returns points and triangles"""
    for V, F in cutters:
        c = obj(V, F, 'cut'); m = o.modifiers.new('b', 'BOOLEAN'); m.operation = 'DIFFERENCE'; m.solver = 'EXACT'; m.object = c; me = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); o.modifiers.clear(); o.data = me; bpy.data.objects.remove(c)
    b = bmesh.new(); b.from_mesh(o.data)
    for p, n in planes: bmesh.ops.bisect_plane(b, geom=b.verts[:]+b.edges[:]+b.faces[:], plane_co=p, plane_no=n, dist=1e-6)
    bmesh.ops.triangulate(b, faces=b.faces[:]); b.verts.index_update(); V = np.array([v.co[:] for v in b.verts]); F = np.array([[v.index for v in f.verts] for f in b.faces]); b.free(); bpy.data.objects.remove(o); return V, F
def text(word, size, depth=.002):
    """letters lying in the plane (first axis to the right, second up)"""
    c = bpy.data.curves.new('t', 'FONT'); c.body = word; c.size = size; c.extrude = depth; c.align_x = 'CENTER'; c.align_y = 'CENTER'; c.space_character = 1.15; c.resolution_u = 3; o = bpy.data.objects.new('t', c); bpy.context.scene.collection.objects.link(o); m = bpy.data.meshes.new_from_object(o.evaluated_get(bpy.context.evaluated_depsgraph_get())); m.calc_loop_triangles(); V = np.array([v.co[:] for v in m.vertices]); F = np.array([t.vertices[:] for t in m.loop_triangles]); bpy.data.objects.remove(o); return smooth(V, F, 30)
