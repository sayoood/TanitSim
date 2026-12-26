"""Fit of the outer skin of the front left fender (the numbers SURF_C of charge_params.py).

  python charge_fit.py public/look-rig.glb

Samples the outward looking triangles of `car-paint` around the flap (x .70..0.90, z .62..0.80), keeps x .72..0.88, z .64..0.77 and fits y = poly(x, z) of degree 4
(x, z scaled by 0.1 round (0.8, 0.705)). Prints the residuals and the list for charge_params.py. The build itself uses the triangles of the rig (facets) and takes this
polynomial only where no triangle is found."""
import sys, numpy as np, trimesh
s = trimesh.load(sys.argv[1], force='scene'); g = s.geometry['car-paint']; v = g.vertices; f = g.faces; c = v[f].mean(1); fn = g.face_normals
X0, X1, Z0, Z1 = .70, .90, .62, .80
m = (fn[:, 1] > .3) & (c[:, 1] > .4) & (v[f][:, :, 0].max(1) > X0) & (v[f][:, :, 0].min(1) < X1) & (v[f][:, :, 2].max(1) > Z0) & (v[f][:, :, 2].min(1) < Z1)
rng = np.random.default_rng(1); pts = []
for t in v[f[m]]:
    a = rng.random((60, 2)); a = np.where(a.sum(1, keepdims=True) > 1, 1-a, a); pts.append(t[0]+a[:, :1]*(t[1]-t[0])+a[:, 1:]*(t[2]-t[0]))
P = np.vstack(pts); P = P[(P[:, 0] > .72) & (P[:, 0] < .88) & (P[:, 2] > .64) & (P[:, 2] < .77)]
feats = lambda x, z, d: np.stack([((x-.8)/.1)**i*((z-.705)/.1)**j for i in range(d+1) for j in range(d+1-i)], 1)
for d in (2, 3, 4):
    A = feats(P[:, 0], P[:, 2], d); w, *_ = np.linalg.lstsq(A, P[:, 1], rcond=None); r = A@w-P[:, 1]; print('degree', d, 'max', round(abs(r).max()*1e3, 2), 'mm  rms', round(r.std()*1e3, 2), 'mm')
A = feats(P[:, 0], P[:, 2], 4); w, *_ = np.linalg.lstsq(A, P[:, 1], rcond=None); print([round(float(q), 7) for q in w])
