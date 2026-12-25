// The engine for the browser (and Node): one instance per web worker, no threads inside, no C library, no imports except the memory.
#include "goals.h"
#define API extern "C" __attribute__((visibility("default")))
extern "C" { extern uint8_t __heap_base;
void *memset(void *d, int c, size_t n) { uint8_t *p = (uint8_t *)d; for (size_t i = 0; i < n; i++) p[i] = (uint8_t)c; return d; }
void *memcpy(void *d, const void *s, size_t n) { uint8_t *a = (uint8_t *)d; const uint8_t *b = (const uint8_t *)s; for (size_t i = 0; i < n; i++) a[i] = b[i]; return d; } }
static uintptr_t top = 0;
API void *tg_alloc(size_t n) { if (!top) top = ((uintptr_t)&__heap_base + 63) & ~(uintptr_t)63; uintptr_t p = top; top = (p + n + 63) & ~(uintptr_t)63; size_t have = __builtin_wasm_memory_size(0) * 65536; if (top > have) { if (__builtin_wasm_memory_grow(0, (top - have + 65535) / 65536) == (size_t)-1) return nullptr; } return (void *)p; }
API size_t tg_bytes() { return top; }
static Env *E; static Worker *K; static Env *ES; static Worker *Sh; static Adam *A; static float *P; static Hyper H{.2f, 1.f, .002f, .97f, .95f}; static double st[16];
static Traces tr;
API int tg_width() { return W; }
API int tg_nobs() { return NOBS; }
API int tg_nact() { return NACT; }
API int tg_nparam(int h1, int h2) { return Worker::params(h1, h2); }
static Env *env(const uint8_t *model, const uint8_t *traces, int goal) { const int32_t *h = (const int32_t *)traces; tr.n = h[1]; tr.len = h[2]; tr.hz = (float)h[3]; tr.first = 0; tr.count = h[4]; tr.d = (const int16_t *)(h + 8); Env *e = (Env *)tg_alloc(sizeof(Env)); memset(e, 0, sizeof(Env)); e->T = tr; e->G = GOALS[goal]; e->init(model); return e; }
API float *tg_goal(int k) { return (float *)&GOALS[k]; }
API int tg_goals() { return sizeof GOALS / sizeof GOALS[0]; }
API float *tg_weights() { return (float *)&E->G; }
API float *tg_hyper() { return (float *)&H; }
// training: nb blocks of W robots, T steps
API int tg_init(const uint8_t *model, const uint8_t *traces, int nb, int T, int h1, int h2, uint32_t seed, int goal) { E = env(model, traces, goal); size_t n = Worker::need(nb, T, h1, h2); uint8_t *m = (uint8_t *)tg_alloc(n); if (!m) return 0; memset(m, 0, n); K = (Worker *)tg_alloc(sizeof(Worker)); K->init(E, m, nb, T, h1, h2, seed); P = (float *)tg_alloc(4 * K->nparam); initParams(P, h1, h2, slog(.4f), 1); return K->nparam; }
API void tg_start(float *p, int h1, int h2, float std, uint32_t seed) { initParams(p, h1, h2, slog(std), seed); }
API void tg_restart() { for (int i = 0; i < K->nb; i++) { E->reset(K->B[i], (vi)-1, true); E->refs(K->B[i]); } }
API float *tg_params() { return P; }
API float *tg_grad() { return K->grad; }
API float *tg_mean() { return K->ob_m; }
API float *tg_scale() { return K->ob_s; }
API double *tg_os() { return K->os; }
API double *tg_os2() { return K->os2; }
// out: rew steps eps fails ret len e2 x3 slip on as as2
API double *tg_collect() { K->st.clear(); K->clearObs(); K->collect(P, H.gamma); K->gae(H.gamma, H.lam); const Stats &s = K->st; double v[] = {s.rew, s.steps, s.eps, s.fails, s.ret, s.len, s.e2[0], s.e2[1], s.e2[2], s.slip, K->on, K->as, K->as2}; for (int i = 0; i < 13; i++) st[i] = v[i]; return st; }
API void tg_shuffle() { K->shuffle(); }
API double *tg_gradient(int mb, int nmb, float am, float asd, float N) { K->gradient(P, mb, nmb, am, asd, H, N); st[0] = K->kl; st[1] = K->cnt; st[2] = K->vl; return st; }
API void tg_adam_init(int n) { A = (Adam *)tg_alloc(sizeof(Adam)); A->init((float *)tg_alloc(8 * (size_t)n), n); }
API void tg_adam(float *p, float *g, float lr, int h1, int h2) { Mlp a{NOBS, h1, h2, NACT}; A->step(p, g, lr, 1.f, a.size()); for (int i = A->n - NACT; i < A->n; i++) p[i] = p[i] > 0.f ? 0.f : p[i] < -3.f ? -3.f : p[i]; }
// hall: robots that everybody sees. They follow the clock of the film on their monitor.
static int nsh, sh1, sh2; static Block *SB; static vf *so; static float *pose, *info, *SP, sm[NOBS], ss[NOBS];
enum { NP = MAXB * 8, NI = 16 };
API int tg_show_init(const uint8_t *model, const uint8_t *traces, int blocks, int h1, int h2, uint32_t seed) { ES = env(model, traces, 0); nsh = blocks; sh1 = h1; sh2 = h2; SB = (Block *)tg_alloc(blocks * sizeof(Block)); so = (vf *)tg_alloc(sizeof(vf) * (2 * NOBS + NACT + 2 * (h1 + h2))); pose = (float *)tg_alloc(4 * (size_t)blocks * W * ES->M.nb * 8); info = (float *)tg_alloc(4 * blocks * W * NI); SP = (float *)tg_alloc(4 * (size_t)Worker::params(h1, h2)); memset(SB, 0, blocks * sizeof(Block)); for (int i = 0; i < blocks; i++) { SB[i].rng.seed(seed + i * 7919); ES->reset(SB[i], (vi)-1, true); } for (int i = 0; i < NOBS; i++) { sm[i] = 0; ss[i] = 1; } return ES->M.nb; }
API float *tg_show_params() { return SP; }
API float *tg_show_mean() { return sm; }
API float *tg_show_scale() { return ss; }
API float *tg_show_weights() { return (float *)&ES->G; }
API float *tg_pose() { return pose; }
API float *tg_info() { return info; }
API void tg_show_set(int i, int trace, float t, float amp, float ffb) { Block &b = SB[i / W]; int l = i % W; vi m = (vi)0; m[l] = -1; float ns = ES->G.noise; ES->G.noise = 0; ES->reset(b, m, true); ES->G.noise = ns; b.tr[l] = trace; b.t0[l] = t; b.amp[l] = amp; b.tamp[l] = 1; b.ffb[l] = ffb; b.mu[l] = 1; b.strength[l] = 1; b.cush[l] = 1; b.pk[l] = 1; b.dz[l] = 0; ES->refs(b); }
INL float q1(float x) { return x > 0 ? ssqrt(x) : 0; }
// one control step of all shown robots with exploration noise "explore" (0: the plain policy). mode 0: policy, 1: motors hold the rest posture
API void tg_show_step(float explore, int mode) {
  vf *o = so, *n = o + NOBS, *y = n + NOBS, *z1 = y + NACT, *a1 = z1 + sh1, *z2 = a1 + sh1, *a2 = z2 + sh2; Mlp pi{NOBS, sh1, sh2, NACT}; const float *ls = SP + Worker::params(sh1, sh2) - NACT; int nb = ES->M.nb;
  for (int k = 0; k < nsh; k++) { Block &b = SB[k]; ES->observe(b, o); for (int i = 0; i < NOBS; i++) n[i] = vclamp((o[i] - sm[i]) * ss[i], (vf)-6.f, (vf)6.f);
    if (mode == 1) for (int i = 0; i < NACT; i++) y[i] = (vf)0.f; else pi.forward(SP, n, 1, z1, a1, z2, a2, y, 1);
    if (explore > 0) for (int i = 0; i < NACT; i += 2) { vf r, s; b.rng.normal(r, s); y[i] += r * (explore * sexp(ls[i])); if (i + 1 < NACT) y[i + 1] += s * (explore * sexp(ls[i + 1])); }
    vf r; vi d, x; ES->step(b, y, r, d, x); ES->sim.kinematics(b.s);
    for (int l = 0; l < W; l++) { float *p = pose + (size_t)(k * W + l) * nb * 8;
      for (int j = 0; j < nb; j++, p += 8) { const vf *R = ES->sim.R[j]; float a = R[0][l], e = R[4][l], i = R[8][l], w = .5f * q1(1 + a + e + i), qx = .5f * q1(1 + a - e - i), qy = .5f * q1(1 - a + e - i), qz = .5f * q1(1 - a - e + i);
        if (w > .1f) { float f = .25f / w; qx = (R[7][l] - R[5][l]) * f; qy = (R[2][l] - R[6][l]) * f; qz = (R[3][l] - R[1][l]) * f; } else if (qx >= qy && qx >= qz) { float f = .25f / qx; w = (R[7][l] - R[5][l]) * f; qy = (R[1][l] + R[3][l]) * f; qz = (R[2][l] + R[6][l]) * f; } else if (qy >= qz) { float f = .25f / qy; w = (R[2][l] - R[6][l]) * f; qx = (R[1][l] + R[3][l]) * f; qz = (R[5][l] + R[7][l]) * f; } else { float f = .25f / qz; w = (R[3][l] - R[1][l]) * f; qx = (R[2][l] + R[6][l]) * f; qy = (R[5][l] + R[7][l]) * f; }
        p[0] = ES->sim.p[j].x[l]; p[1] = ES->sim.p[j].y[l]; p[2] = ES->sim.p[j].z[l]; p[3] = 0; p[4] = qx; p[5] = qy; p[6] = qz; p[7] = w; }
      float *q = info + (k * W + l) * NI; q[0] = b.s.dq[0][l]; q[1] = b.s.dq[1][l] / .436332f; q[2] = b.s.dq[2][l] / .436332f; for (int c = 0; c < 3; c++) q[3 + c] = b.ref[0][c][l]; q[6] = r[l]; q[7] = b.tc.hand[0][l]; q[8] = b.tc.hand[1][l]; q[9] = b.tc.foot[1][l]; q[10] = b.tc.foot[2][l]; q[11] = b.t0[l] + b.t[l]; q[12] = (float)b.tr[l]; q[13] = d[l] ? 1 : 0; q[14] = b.tc.power[l]; q[15] = b.spd[l]; }
    vi end = d | (b.t0 + b.t > ES->T.len / ES->T.hz - 1.5f); if (any(end)) { vi tk = b.tr; vf t0 = b.t0 + b.t, am = b.amp, ff = b.ffb; ES->reset(b, end, true); b.tr = tk; b.amp = am; b.ffb = ff; b.tamp = b.mu = b.strength = b.cush = b.pk = (vf)1.f; b.dz = (vf)0.f; b.t0 = sel(end, sel(t0 > ES->T.len / ES->T.hz - 1.5f, (vf)0.f, t0), b.t0); ES->refs(b); } }
}
