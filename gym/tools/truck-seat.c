// The inner loop of truck-mujoco.py in C: soft seat and step of MuJoCo. The same law and the same order as class Seat there, which stays as the reference (truck-mujoco.py --slow).
// Built by truck-mujoco.py with "python -m ziglang cc". No header of MuJoCo is needed: its functions and arrays come as pointers.
#include <math.h>
typedef double D;
typedef void (*Step)(const void *m, void *d);
typedef void (*Push)(const void *m, void *d, const D *force, const D *torque, const D *point, int body, D *target);
typedef struct {
  const void *m; void *d; Step vel, step; Push push;
  const D *xpos, *xmat, *cvel, *com; D *applied;          // arrays of mjData
  int nv, spheres, pads; const int *body, *root;          // body of every sphere; root body of every sphere
  const D *p, *r;                                         // sphere: place in its body, radius
  const D *c, *h, *R, *pr, *kn, *dn, *mu;                 // pad: middle, half sizes, axes (rows x columns), radius of the edge, stiffness, damping, friction
} Seat;
static D seat(const Seat *s) {
  static const D none[3] = {0, 0, 0}; D sum = 0, C[256][3]; if (s->spheres > 256) return NAN;
  s->vel(s->m, s->d);
  for (int i = 0; i < s->spheres; i++) { const D *X = s->xmat+9*s->body[i], *x = s->xpos+3*s->body[i], *q = s->p+3*i; for (int a = 0; a < 3; a++) C[i][a] = x[a]+X[3*a]*q[0]+X[3*a+1]*q[1]+X[3*a+2]*q[2]; }
  for (int k = 0; k < s->pads; k++) for (int i = 0; i < s->spheres; i++) {
    const D *R = s->R+9*k, *ck = s->c+3*k, *h = s->h+3*k; D e[3], a[3], o[3], l = 0;
    for (int j = 0; j < 3; j++) { e[j] = 0; for (int b = 0; b < 3; b++) e[j] += (C[i][b]-ck[b])*R[3*b+j]; a[j] = fabs(e[j])-h[j]; o[j] = a[j] > 0 ? a[j] : 0; l += o[j]*o[j]; }
    l = sqrt(l); if (!(l < s->r[i]+s->pr[k])) continue;
    D g[3], dist = l; if (l <= 1e-6) { int j = 0; if (a[1] > a[j]) j = 1; if (a[2] > a[j]) j = 2; g[0] = g[1] = g[2] = 0; g[j] = 1; dist = a[j]; } else for (int j = 0; j < 3; j++) g[j] = o[j]/(l > 1e-9 ? l : 1e-9);
    D n[3], pt[3], F[3], v[3], vt[3], vn = 0, t2 = 0; for (int b = 0; b < 3; b++) { n[b] = 0; for (int j = 0; j < 3; j++) n[b] += R[3*b+j]*(e[j] < 0 ? -g[j] : g[j]); }
    const D pen = s->r[i]+s->pr[k]-dist, *w = s->cvel+6*s->body[i], *com = s->com+3*s->root[i]; D q[3]; for (int b = 0; b < 3; b++) { pt[b] = C[i][b]-n[b]*(s->r[i]-.5*pen); q[b] = pt[b]-com[b]; }
    v[0] = w[3]+w[1]*q[2]-w[2]*q[1]; v[1] = w[4]+w[2]*q[0]-w[0]*q[2]; v[2] = w[5]+w[0]*q[1]-w[1]*q[0]; for (int b = 0; b < 3; b++) vn += v[b]*n[b];
    D fn = s->kn[k]*pen-s->dn[k]*vn; if (fn < 0) fn = 0; for (int b = 0; b < 3; b++) { vt[b] = v[b]-vn*n[b]; t2 += vt[b]*vt[b]; }
    const D f = s->mu[k]*fn/sqrt(t2+9e-6); for (int b = 0; b < 3; b++) F[b] = n[b]*fn-vt[b]*f;
    s->push(s->m, s->d, F, none, pt, s->body[i], s->applied); sum += fn;
  }
  return sum;
}
// n steps; returns the sum of the seat forces
#ifdef _WIN32
__declspec(dllexport)
#endif
D run(const Seat *s, int n) { D sum = 0; for (int q = 0; q < n; q++) { for (int i = 0; i < s->nv; i++) s->applied[i] = 0; sum += seat(s); s->step(s->m, s->d); } return sum; }
