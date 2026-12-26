"""TanitRLGym hall 5: what the curved mirrors of the truck show, by reflecting rays, and whether that covers the fields of UN R46.

  python gym/tools/truck-mirrors.py [--json out.json]

Prints the rows of the table T in gym/engine/truck.h: direction of the mirror for the eye (degrees), half of its width (degrees), how many times smaller things look, offset.
The engine uses a straight line for "direction of a thing -> direction in the mirror". The largest error of this line is printed, too.
Axes: x forward, y left, z up, metres of the real truck, from the middle of the tractor on the ground."""
import argparse, json, numpy as np
EYE = np.array([1.92, .62, 2.45]); HW = 1.275
# middle of the glass, radius of the curve, width and height of the glass, edge of the picture that lies next to the own flank (degrees inwards from straight back)
MIRRORS = {
  'left main (II)': dict(at=(2.57, 1.45, 2.35), r=1.3, w=.20, h=.40, inner=-3., side=1),
  'right main (II)': dict(at=(2.57, -1.45, 2.35), r=1.3, w=.20, h=.40, inner=-3., side=-1),
  'left wide (IV)': dict(at=(2.57, 1.45, 2.02), r=.35, w=.20, h=.20, inner=-3., side=1),
  'right wide (IV)': dict(at=(2.57, -1.45, 2.02), r=.35, w=.20, h=.20, inner=-3., side=-1)}
KERB = dict(at=(3.15, -1.0, 2.55), r=.30, size=.24)
R2D = 180/np.pi

def unit(v): return v/np.linalg.norm(v, axis=-1, keepdims=True)
def picture(m, turn, n=81):
    """top view. turn: direction of the middle of the glass. Returns direction for the eye and direction of the thing (outwards from straight back), degrees"""
    c = np.array(m['at'][:2]); e = EYE[:2]; half = np.arcsin(m['w']/2/m['r']); s = np.linspace(-half, half, n); a = turn+s; N = np.stack([np.cos(a), np.sin(a)], 1); mid = c-m['r']*np.array([np.cos(turn), np.sin(turn)]); P = mid+m['r']*N
    u = unit(P-e); facing = (u*N).sum(1) < 0; o = u-2*(u*N).sum(1)[:, None]*N; view = np.arctan2(u[:, 1], u[:, 0])*R2D; d = np.arctan2(o[:, 1], o[:, 0])*R2D; out = (180-d % 360) if m['side'] > 0 else (d % 360-180); return view, out, facing
def aim(m):
    """turns the glass until the picture begins "inner" degrees inside the own flank"""
    lo, hi = (np.pi-1.2, np.pi+1.2); best = None
    for t in np.linspace(lo, hi, 4801):
        v, o, f = picture(m, t, 21)
        if f.all() and (best is None or abs(o.min()-m['inner']) < best[0]): best = (abs(o.min()-m['inner']), t)
    return best[1]
def needs(kind, m):
    """directions (outwards from straight back) that UN R46 asks for: 15.2.4.2 (II), 15.2.4.4 (IV). Distances count from the eye, widths from the side of the vehicle"""
    x, y = m['at'][0], abs(m['at'][1]); back = lambda dist, wide: np.degrees(np.arctan2(HW+wide-y, x-(EYE[0]-dist)))
    return max(back(30, 5), back(4, 1)) if kind == 'II' else max(back(25, 15), back(10, 15), back(1.5, 4.5))
ap = argparse.ArgumentParser(); ap.add_argument('--json'); A = ap.parse_args(); out = {}
for name, m in MIRRORS.items():
    t = aim(m); v, o, f = picture(m, t); mid = (v.max()+v.min())/2; half = (v.max()-v.min())/2; want = needs('II' if '(II)' in name else 'IV', m)
    # engine: a = d / SMALL - SHIFT * MW, with d = wrap(PI - direction) on the left and wrap(-PI - direction) on the right; d is therefore +out on the left and -out on the right
    d = o*m['side']; k, b = np.polyfit(d, v-mid, 1); small = 1/k; shift = -b/half; err = np.abs((v-mid)-(k*d+b)).max()
    out[name] = dict(direction=round(float(mid), 2), half=round(float(half), 2), small=round(float(small), 2), shift=round(float(shift), 3)); print(f"{name:16s} {{{mid:.1f}f, {half:.2f}f, {small:.2f}f, {shift:.2f}f}}   shows {o.min():5.1f} to {o.max():5.1f} degrees outwards from straight back, R46 needs up to {want:4.1f}: {'yes' if o.max() >= want else 'NO'}   straight line wrong by at most {err:.2f} of {2*half:.1f} degrees")
# front and kerb mirror in 3D: which part of the ground around the front right corner can the eye see in it, and how small is a person there
g = KERB; c = np.array(g['at']); best = None
def ground(n0):
    a = unit(np.cross(n0, [0, 0, 1.])); b = np.cross(a, n0); q = np.linspace(-g['size']/2, g['size']/2, 41); U, V = np.meshgrid(q, q); keep = U**2+V**2 <= (g['size']/2)**2; U, V = U[keep], V[keep]; N = unit(np.sqrt(g['r']**2-U**2-V**2)[:, None]*n0+U[:, None]*a+V[:, None]*b); P = c-g['r']*n0+g['r']*N; u = unit(P-EYE); k = (u*N).sum(1); o = u-2*k[:, None]*N; ok = (k < 0) & (o[:, 2] < -.05); h = P[ok]-o[ok]*(P[ok][:, 2]/o[ok][:, 2])[:, None]; return h[:, :2], u
def share(h):
    x, y = np.meshgrid(np.arange(-.2, 5., .25), np.arange(-3.8, 1.3, .25)); x, y = x.ravel(), y.ravel(); need = ((x > 2.97) & (x < 4.97)) | ((y < -HW) & (y > -HW-2) & (x > EYE[0]-1.75) & (x < EYE[0]+1)); x, y = x[need], y[need]
    if not len(h): return 0
    return float((np.sqrt(((x[:, None]-h[None, :, 0])**2+(y[:, None]-h[None, :, 1])**2)).min(1) < .35).mean())
for az in np.radians(np.arange(60, 200, 10)):
    for el in np.radians(np.arange(-70, 0, 7)):
        h, u = ground(np.array([np.cos(el)*np.cos(az), np.cos(el)*np.sin(az), np.sin(el)])); q = share(h)
        if best is None or q > best[0]: best = (q, az, el, u)
q, az, el, u = best; v = np.degrees(np.arctan2(u[:, 1], u[:, 0])); D = np.linalg.norm(c-EYE); far = 2.2; seen = .56*g['r']/(2*far+g['r'])/(D+g['r']*far/(2*far+g['r'])); small = .56/far/seen
out['front and kerb (V, VI)'] = dict(direction=round(float((v.max()+v.min())/2), 2), half=round(float((v.max()-v.min())/2), 2), small=round(float(small), 2), covered=round(q, 3))
print(f"front and kerb   {{{(v.max()+v.min())/2:.1f}f, {(v.max()-v.min())/2:.2f}f, {small:.1f}f, 0}}   one glass covers {100*q:.0f} % of the fields V and VI near the front right corner; a person 2.2 m below it is {seen*366:.1f} pixels wide for the detector")
if A.json: json.dump(out, open(A.json, 'w'), indent=1)
