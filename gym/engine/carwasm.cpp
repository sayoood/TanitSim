// Halls 2 and 3 for the browser (and Node): one instance per web worker, no threads inside, no C library, no imports except the memory.
#include "car_env.h"
#include "learn.h"
#define API extern "C" __attribute__((visibility("default")))
extern "C" { extern uint8_t __heap_base;
void *memset(void *d, int c, size_t n) { uint8_t *p = (uint8_t *)d; for (size_t i = 0; i < n; i++) p[i] = (uint8_t)c; return d; }
void *memcpy(void *d, const void *s, size_t n) { uint8_t *a = (uint8_t *)d; const uint8_t *b = (const uint8_t *)s; for (size_t i = 0; i < n; i++) a[i] = b[i]; return d; } }
static uintptr_t top = 0;
API void *tg_alloc(size_t n) { if (!top) top = ((uintptr_t)&__heap_base + 63) & ~(uintptr_t)63; uintptr_t p = top; top = (p + n + 63) & ~(uintptr_t)63; size_t have = __builtin_wasm_memory_size(0) * 65536; if (top > have) { if (__builtin_wasm_memory_grow(0, (top - have + 65535) / 65536) == (size_t)-1) return nullptr; } return (void *)p; }
API size_t tg_bytes() { return top; }
typedef car::Env Env; typedef learn::Worker<Env> Work; enum { NO = Env::NO, NC = Env::NC, NA = Env::NA, NS = Env::NS, NW = sizeof(car::Weights) / 4,
#ifdef SERVICE
  NI = 44 };
#else
  NI = 24 };
#endif
static Columns cols;
static Env *E, *ES; static Work *K; static learn::Adam *A; static float *P; static learn::Hyper H{.2f, 1.f, .001f, .985f, .95f, 0.f, 0}; static double st[NS + 8]; static car::Plans pl; static car::Drives dr;
API int tg_width() { return W; }
// a network that grew with its tasks: number of columns, then their borders in both layers and the inputs that switch them on. Call it before tg_init or tg_show_init
API int *tg_columns() { return &cols.n; }
API int tg_columns_most() { return Columns::MOST; }
// only the units of column k may learn (0: everything); call it after tg_init
static uint8_t *opened; API void tg_train_column(int k) { if (cols.n) { opened = (uint8_t *)tg_alloc(K->pi.size()); Work::openParts(K->pi, k, opened); } }
#ifdef SERVICE
static car::Plans two[2];
// integration hall: the plans of "plug in" and "finish", before tg_init and tg_show_init. serve: share of tries of these two parts, finish: share of the second one
static float gServe = 0, gFinish = .5f; API void tg_service(const uint8_t *model, const uint8_t *a, const uint8_t *b, float serve, float finish) { const uint8_t *f[2] = {a, b}; gServe = serve; gFinish = finish; for (int k = 0; k < 2; k++) { two[k].load(f[k]); float *s = (float *)tg_alloc(4 * (size_t)two[k].n * two[k].len * car::NK); Env::prepare(model, two[k], s); } }
#endif
// algorithm (0 PPO, 1 SPO, 2 AWR, 3 A2C) and weight of the teacher (below 0: only the teacher)
API void tg_algorithm(int k, float bc) { H.algo = k; H.bc = bc; }
// room for a teacher: its parameters, then means and scales of all inputs
API float *tg_teacher(int h1, int h2) { Mlp a{NO, h1, h2, NA}; int n = a.size(); float *p = (float *)tg_alloc(4 * (size_t)(n + 2 * NC)); K->tt[K->nt++] = {h1, h2, p, p + n, p + n + NC}; return p; }
API int tg_size(int k) { static const int s[] = {NO, NC, NA, NS, NW, NI}; return s[k]; }
API int tg_nparam(int h1, int h2, int c1, int c2) { return Work::params(h1, h2, c1, c2); }
static Env *env(const uint8_t *model, const uint8_t *plans, const uint8_t *drives, float drive) {
  if (!pl.n) { pl.load(plans); float *s = (float *)tg_alloc(4 * (size_t)pl.n * pl.len * car::NK); Env::prepare(model, pl, s); if (drives) dr.load(drives); }
  Env *e = (Env *)tg_alloc(sizeof(Env)); memset(e, 0, sizeof(Env)); e->P = pl; e->D = dr; e->G = car::STD; e->G.drive = drive; e->start = -1; e->want = -1;
#ifdef SERVICE
  if (two[0].n) { e->V[0] = two[0]; e->V[1] = two[1]; e->service = true; e->G.serve = gServe; e->G.finish = gFinish; }
#endif
  e->init(model); return e; }
// training: nb blocks of W robots, T steps; only: 0 all parts, 1 enter, -1 leave, 2 drive; drive: share of tries that drive
API int tg_init(const uint8_t *model, const uint8_t *plans, const uint8_t *drives, int nb, int T, int h1, int h2, int c1, int c2, uint32_t seed, int only, float drive) { E = env(model, plans, drives, drive); E->only = only; size_t n = Work::need(nb, T, h1, h2, c1, c2); uint8_t *m = (uint8_t *)tg_alloc(n); if (!m) return 0; memset(m, 0, n); K = (Work *)tg_alloc(sizeof(Work)); memset(K, 0, sizeof(Work)); K->init(E, m, nb, T, h1, h2, c1, c2, seed); if (cols.n) K->pi.cols = &cols; P = (float *)tg_alloc(4 * K->nparam); learn::initParams<Env>(P, h1, h2, c1, c2, slog(.5f), 1); return K->nparam; }
API void tg_start(float *p, int h1, int h2, int c1, int c2, float std, uint32_t seed) { learn::initParams<Env>(p, h1, h2, c1, c2, slog(std), seed); }
API float *tg_weights() { return (float *)&E->G; }
API float *tg_standard() { static car::Weights w; w = car::STD; return (float *)&w; }
API float *tg_params() { return P; }
API float *tg_grad() { return K->grad; }
API float *tg_mean() { return K->ob_m; }
API float *tg_scale() { return K->ob_s; }
API double *tg_os() { return K->os; }
API double *tg_os2() { return K->os2; }
API float *tg_bins() { return E->bins[0]; }
// out: the numbers of Env::log, reward, steps, ended tries, failed tries, observations counted, sum and sum of squares of the advantage
API double *tg_collect() { memset(K->st, 0, sizeof K->st); K->clearObs(); K->collect(P, H.gamma); K->gae(H.gamma, H.lam); for (int i = 0; i < NS + 4; i++) st[i] = K->st[i]; st[NS + 4] = K->on; st[NS + 5] = K->as; st[NS + 6] = K->as2; return st; }
API void tg_shuffle() { K->shuffle(); }
API double *tg_gradient(int mb, int nmb, float am, float asd, float N) { K->gradient(P, mb, nmb, am, asd, H, N); if (opened) for (int i = 0, n = K->pi.size(); i < n; i++) if (!opened[i]) K->grad[i] = 0; st[0] = K->kl; st[1] = K->cnt; st[2] = K->vl; st[3] = K->bl; return st; }
API void tg_adam_init(int n) { A = (learn::Adam *)tg_alloc(sizeof(learn::Adam)); A->init((float *)tg_alloc(8 * (size_t)n), n, NA); }
API void tg_adam(float *p, float *g, float lr, int h1, int h2) { Mlp a{NO, h1, h2, NA}; A->step(p, g, lr, 1.f, a.size()); for (int i = A->n - NA; i < A->n; i++) p[i] = p[i] > 0.f ? 0.f : p[i] < -2.5f ? -2.5f : p[i]; }
// hall: robots that everybody sees. They repeat the whole task for ever: enter, (drive), leave, enter ... A fallen robot lies for 3 s and tries again.
static int nsh, sh1, sh2; static Env::Block *SB; static vf *so; static float *pose, *info, *SP, sm[NC], ss[NC], wins[4096][6];
API int tg_show_init(const uint8_t *model, const uint8_t *plans, const uint8_t *drives, int blocks, int h1, int h2, uint32_t seed, float drive) {
  ES = env(model, plans, drives, drive); ES->mode = 2; ES->G.noise = .5f; ES->G.push = 0; ES->G.muLo = .8f; nsh = blocks; sh1 = h1; sh2 = h2; SB = (Env::Block *)tg_alloc(blocks * sizeof(Env::Block)); so = (vf *)tg_alloc(sizeof(vf) * (2 * NC + NA + 2 * (h1 + h2))); pose = (float *)tg_alloc(4 * (size_t)blocks * W * ES->M.nb * 8); info = (float *)tg_alloc(4 * blocks * W * NI); Mlp pi{NO, h1, h2, NA}; SP = (float *)tg_alloc(4 * (size_t)(pi.size() + NA)); memset(SP, 0, 4 * (size_t)(pi.size() + NA)); memset(SB, 0, blocks * sizeof(Env::Block)); memset(wins, 0, sizeof wins);
  for (int i = 0; i < blocks; i++) { SB[i].rng.seed(seed + i * 7919); ES->reset(SB[i], (vi)-1, true); } for (int i = 0; i < NC; i++) { sm[i] = 0; ss[i] = 1; } return ES->M.nb; }
API float *tg_show_params() { return SP; }
API float *tg_show_mean() { return sm; }
API float *tg_show_scale() { return ss; }
API float *tg_pose() { return pose; }
API float *tg_info() { return info; }
// robot i starts at plan second t (dir 1 enter, 0 drive, -1 leave)
API void tg_show_set(int i, int dir, int plan, float t) { Env::Block &b = SB[i / W]; int l = i % W; vi m = (vi)0; m[l] = -1; int on = ES->only; ES->only = dir > 1 ? dir + 1 : dir ? dir : 2; ES->start = t * 50.f; ES->want = plan >= 0 ? plan % pl.n : -1; ES->reset(b, m, true); ES->start = ES->want = -1; ES->only = on; }
// drive number k belongs to the film in front of robot i
API void tg_show_film(int i, int k) { SB[i / W].film[i % W] = k + 1; }
INL float q1(float x) { return x > 0 ? ssqrt(x) : 0; }
static void quat(const vf *R, int l, float *o) { float a = R[0][l], e = R[4][l], i = R[8][l], w = .5f * q1(1 + a + e + i), qx = .5f * q1(1 + a - e - i), qy = .5f * q1(1 - a + e - i), qz = .5f * q1(1 - a - e + i);
  if (w > .1f) { float f = .25f / w; qx = (R[7][l] - R[5][l]) * f; qy = (R[2][l] - R[6][l]) * f; qz = (R[3][l] - R[1][l]) * f; } else if (qx >= qy && qx >= qz) { float f = .25f / qx; w = (R[7][l] - R[5][l]) * f; qy = (R[1][l] + R[3][l]) * f; qz = (R[2][l] + R[6][l]) * f; } else if (qy >= qz) { float f = .25f / qy; w = (R[2][l] - R[6][l]) * f; qx = (R[1][l] + R[3][l]) * f; qz = (R[5][l] + R[7][l]) * f; } else { float f = .25f / qz; w = (R[3][l] - R[1][l]) * f; qx = (R[2][l] + R[6][l]) * f; qy = (R[5][l] + R[7][l]) * f; }
  o[0] = qx; o[1] = qy; o[2] = qz; o[3] = w; }
// one control step of all shown robots with exploration noise "explore" (0: the plain policy)
API void tg_show_step(float explore) {
  ES->clock += car::CDT; if (ES->D.n && ES->clock >= ES->D.len / ES->D.hz) ES->clock -= ES->D.len / ES->D.hz;
  vf *o = so, *n = o + NC, *y = n + NC, *z1 = y + NA, *a1 = z1 + sh1, *z2 = a1 + sh1, *a2 = z2 + sh2; Mlp pi{NO, sh1, sh2, NA, cols.n ? &cols : nullptr}; const float *ls = SP + pi.size(); int nb = ES->M.nb;
  for (int k = 0; k < nsh; k++) { Env::Block &b = SB[k]; ES->observe(b, o); for (int i = 0; i < NO; i++) n[i] = vclamp((o[i] - sm[i]) * ss[i], (vf)-6.f, (vf)6.f); pi.forward(SP, n, 1, z1, a1, z2, a2, y, 1);
    if (explore > 0) for (int i = 0; i < NA; i += 2) { vf r, s; b.rng.normal(r, s); y[i] += r * (explore * sexp(ls[i])); if (i + 1 < NA) y[i + 1] += s * (explore * sexp(ls[i + 1])); }
    vi before = b.stages, lay = b.limp; vf dir = b.dir; vf r; vi d, x; ES->step(b, y, r, d, x); ES->sim.kinematics(b.s); vi won = b.stages != before, fell = b.limp & ~lay;
    for (int l = 0; l < W; l++) { int id = k * W + l; float *p = pose + (size_t)id * nb * 8; for (int j = 0; j < nb; j++, p += 8) { p[0] = ES->sim.p[j].x[l]; p[1] = ES->sim.p[j].y[l]; p[2] = ES->sim.p[j].z[l]; p[3] = 0; quat(ES->sim.R[j], l, p + 4); }
      if (id < 4096) { if (won[l] && b.stages[l]) wins[id][dir[l] > 1.5f ? (int)dir[l] + 2 : dir[l] > 0 ? 0 : dir[l] < 0 ? 1 : 2]++; if (fell[l]) wins[id][3]++; } const float *w = wins[id < 4096 ? id : 4095];
      float *q = info + id * NI; q[0] = b.s.dq[0][l]; q[1] = b.s.dq[1][l] / .436332f; q[2] = b.s.dq[2][l] / .436332f; q[3] = b.s.dq[3][l]; q[4] = b.easy[l]; q[5] = b.ph[l] / (ES->set(b.dir[l]).len - 1); q[6] = b.dir[l]; q[7] = r[l]; q[8] = b.tc.hand[0][l]; q[9] = b.tc.hand[1][l]; q[10] = b.tc.foot[0][l] + b.tc.foot[1][l]; q[11] = b.tc.seat[l]; q[12] = b.s.latched[l] != 0; q[13] = b.limp[l] != 0; q[14] = b.hold[l]; q[15] = b.tc.power[l]; q[16] = b.dr[0][0][l]; q[17] = b.dr[0][1][l]; q[18] = b.dr[0][2][l]; q[19] = b.spd[l]; for (int c = 0; c < 4; c++) q[20 + c] = w[c];
#ifdef SERVICE
      const vf *pq = b.s.pQ; q[24] = b.s.dq[car::FLAP][l]; for (int c = 0; c < 3; c++) q[25 + c] = b.s.pp[c][l]; q[28] = pq[1][l]; q[29] = pq[2][l]; q[30] = pq[3][l]; q[31] = pq[0][l]; q[32] = b.s.in[l]; q[33] = b.s.fixed[l] != 0; q[34] = b.s.shut[l] != 0; q[35] = b.soc[l]; q[36] = b.stop[l] != 0; q[37] = b.tc.plug[0][l]; q[38] = b.tc.press[l]; q[39] = b.tc.screen[l]; q[40] = b.ref[car::GATE][l]; q[41] = w[4]; q[42] = w[5]; q[43] = b.rate[l];
#endif
    } }
}
