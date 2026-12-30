// Hall 4 for the browser (and Node): the looking brain learns here, and in the hall it drives together with the whole body physics of hall 3.
// One instance per web worker, no threads inside, no C library, no imports except the memory. Same names as carwasm.cpp where the meaning is the same.
#include "car_env.h"
#include "learn.h"
#include "look_env.h"
#define API extern "C" __attribute__((visibility("default")))
extern "C" { extern uint8_t __heap_base;
void *memset(void *d, int c, size_t n) { uint8_t *p = (uint8_t *)d; for (size_t i = 0; i < n; i++) p[i] = (uint8_t)c; return d; }
void *memcpy(void *d, const void *s, size_t n) { uint8_t *a = (uint8_t *)d; const uint8_t *b = (const uint8_t *)s; for (size_t i = 0; i < n; i++) a[i] = b[i]; return d; } }
static uintptr_t top = 0;
API void *tg_alloc(size_t n) { if (!top) top = ((uintptr_t)&__heap_base + 63) & ~(uintptr_t)63; uintptr_t p = top; top = (p + n + 63) & ~(uintptr_t)63; size_t have = __builtin_wasm_memory_size(0) * 65536; if (top > have) { if (__builtin_wasm_memory_grow(0, (top - have + 65535) / 65536) == (size_t)-1) return nullptr; } return (void *)p; }
API size_t tg_bytes() { return top; }
typedef look::Env Env; typedef learn::Worker<Env> Work; typedef car::Env Body; enum { NO = Env::NO, NC = Env::NC, NA = Env::NA, NS = Env::NS, BO = Body::NO, BC = Body::NC, BA = Body::NA, NV = look::NV, INFO = 24,
#ifdef HALL5
  LOOK = 60,      // hall 5: 16 numbers more about the vehicle and its trailer
#else
  LOOK = 44,
#endif
  NI = INFO + LOOK + NV * 8 + look::MS * 4 };
static Env *E; static Work *K; static learn::Adam *A; static float *P; static learn::Hyper H{.2f, 1.f, .002f, .99f, .95f, 0.f, 0}; static double st[NS + 8];
API int tg_width() { return W; }
API int tg_size(int k) { static const int s[] = {NO, NC, NA, NS, NI, INFO, LOOK, NV, look::MS, BO, BC, BA, Env::PER, look::NZ, look::NAVS}; return s[k]; }
#ifdef HALL5
API int tl_family(int k) { static const int s[] = {look::ND, look::FAMILY, look::VEHICLES}; return s[k]; }
// the drivers that learn here get vehicles lo..hi; share "edge" of the tries goes to vehicle hi
API void tl_range(int lo, int hi, float edge) { E->vlo = lo; E->vhi = hi; E->edge = edge; }
// what this driver learned with at a right turn (SECOND_LOOK in truck.h). Its file says so, see longer() in src/truck-core.js
API void tl_second(int on) { look::SECOND_LOOK = on; }
#endif
// ---- learning
static int ownHead = 0;
API int tg_init(int nb, int T, int h1, int h2, int c1, int c2, uint32_t seed, int head, int only) { E = (Env *)tg_alloc(sizeof(Env)); memset(E, 0, sizeof(Env)); E->only = only; E->onlyRule = E->onlySky = -1; E->init(); E->head = head; ownHead = head; size_t n = Work::need(nb, T, h1, h2, c1, c2); uint8_t *m = (uint8_t *)tg_alloc(n); if (!m) return 0; memset(m, 0, n); K = (Work *)tg_alloc(sizeof(Work)); memset(K, 0, sizeof(Work)); K->init(E, m, nb, T, h1, h2, c1, c2, seed); K->pick = true; P = (float *)tg_alloc(4 * K->nparam); learn::initParams<Env>(P, h1, h2, c1, c2, slog(.6f), 1); return K->nparam; }
// fine: price of a mistake; open: how much the choice of the place to look at stays open (weight of its entropy); price: what a second with the eyes off the road costs
API void tl_lead(float fine, float open, float price, float lasting) { H.entPick = open; E->fine = fine; E->price = price; E->lasting = lasting; }
API float *tl_odds() { return E->odds; }
API void tl_focus(float share) { E->focus = share; }      // this share of the tries practises situation k with the chance odds[k] - odds[k - 1]
API void tl_shape(float k, float know) { E->shape = k; E->know = know; }
// At the beginning of a training: 1 this group of drivers is told about everybody around it, 2 its eyes jump by chance. Its results do not count. dare: share of the looks of the others that goes to a place chosen blindly
API void tl_coach(int on, float dare) { E->head = on == 1 ? (int)look::KNOWS : on == 2 ? (int)look::WANDER : ownHead; E->quiet = on > 0; K->dare = dare; }
API void tg_start(float *p, int h1, int h2, int c1, int c2, float std, uint32_t seed) { learn::initParams<Env>(p, h1, h2, c1, c2, slog(std), seed); }
API float *tg_params() { return P; }
API float *tg_grad() { return K->grad; }
API float *tg_mean() { return K->ob_m; }
API float *tg_scale() { return K->ob_s; }
API double *tg_os() { return K->os; }
API double *tg_os2() { return K->os2; }
// out: the numbers of Env::log, reward, steps, ended tries, failed tries, observations counted, sum and sum of squares of the advantage
API double *tg_collect() { memset(K->st, 0, sizeof K->st); K->clearObs(); K->collect(P, H.gamma); K->gae(H.gamma, H.lam); for (int i = 0; i < NS + 4; i++) st[i] = K->st[i]; st[NS + 4] = K->on; st[NS + 5] = K->as; st[NS + 6] = K->as2; return st; }
API void tg_shuffle() { K->shuffle(); }
API double *tg_gradient(int mb, int nmb, float am, float asd, float N) { K->gradient(P, mb, nmb, am, asd, H, N); st[0] = K->kl; st[1] = K->cnt; st[2] = K->vl; st[3] = 0; return st; }
API void tg_adam_init(int n) { A = (learn::Adam *)tg_alloc(sizeof(learn::Adam)); A->init((float *)tg_alloc(8 * (size_t)n), n, NA); }
API void tg_adam(float *p, float *g, float lr, int h1, int h2, float most) { Mlp a{NO, h1, h2, NA}; A->step(p, g, lr, 1.f, a.size()); for (int i = A->n - NA; i < A->n; i++) { float t = i == A->n - NA && most > -.916f ? -.916f : most; p[i] = p[i] > t ? t : p[i] < -2.5f ? -2.5f : p[i]; } }      // -0.916 = log 0.4: "go" is not shaken so strongly, that costs precision
// ---- hall: every robot has its own body, its own car and its own traffic. It drives one situation after the other for ever.
struct Mind { look::World w; int tick, scene, only, rule, sky, own; float a[NA], fade, seen[3], tally[4], lastWhy; };      // tally: right, wrong, situations, steering error
static car::Plans pl; static Body *B; static look::Tables tb; static Mind *M; static int nsh, bh1, bh2, lh1, lh2, order = 0; static Body::Block *SB; static vf *so; static float *pose, *info, *SP, *LP, sm[BC], ss[BC], lm[NC], ls[NC]; static float headMode = 0;
#ifdef HALL5
// Hall 5: every group of W robots sits in one of up to 16 driver places (gym/tools/truck-family.py) and drives one vehicle of the family
static Body *cabs[16]; static int ncab = 0, seat[1024], drives[1024];
static void sit(Body *b, const uint8_t *model, const uint8_t *plans) { memset(b, 0, sizeof(Body)); b->P.load(plans); float *s = (float *)tg_alloc(4 * (size_t)b->P.n * b->P.len * car::NK); Body::prepare(model, b->P, s); b->G = car::STD; b->live = true; b->start = -1; b->want = -1; b->init(model); b->mode = 2; b->only = 2; b->G.noise = .5f; b->G.push = 0; b->G.muLo = .8f; }
#endif
// a robot with a real detector starts every situation without any knowledge about the road users
static void begin(Mind &m, int nav, int rule, int sky) { m.w.own_ = 0; m.w.reset(tb, nav, rule, sky); m.w.own_ = m.own; if (m.own) { memset(m.w.mem, 0, sizeof m.w.mem); m.w.signV = 0; m.w.signT = -99; } }
static float headTo(const look::World &w) { return headMode < .5f ? -9.f : headMode < 1.5f ? 0.f : headMode < 2.5f ? Env::ROUNDS[(int)(w.t / .6f) % 7] : headMode < 3.5f ? 0.f : w.school(); }
static void targets(int k) { static const float ahead[5] = {0.f, .1f, .25f, .5f, .9f}; Body::Block &b = SB[k]; for (int l = 0; l < W; l++) { const look::World &w = M[k * W + l].w; for (int i = 0; i < 5; i++) { float o[3]; w.want(tb, ahead[i], o); for (int c = 0; c < 3; c++) b.dr[i][c][l] = o[c]; } b.spd[l] = w.v; } }
API int tg_show_init(const uint8_t *model, const uint8_t *plans, int blocks, int h1, int h2, int k1, int k2, uint32_t seed) {
  pl.load(plans); float *s = (float *)tg_alloc(4 * (size_t)pl.n * pl.len * car::NK); Body::prepare(model, pl, s); B = (Body *)tg_alloc(sizeof(Body)); memset(B, 0, sizeof(Body)); B->P = pl; B->G = car::STD; B->live = true; B->start = -1; B->want = -1; B->init(model); B->mode = 2; B->only = 2; B->G.noise = .5f; B->G.push = 0; B->G.muLo = .8f; tb.make();
#ifdef HALL5
  look::fleet().make(); cabs[0] = B; ncab = 1; memset(seat, 0, sizeof seat); memset(drives, 0, sizeof drives);
#endif
  nsh = blocks; bh1 = h1; bh2 = h2; lh1 = k1; lh2 = k2; SB = (Body::Block *)tg_alloc(blocks * sizeof(Body::Block)); memset(SB, 0, blocks * sizeof(Body::Block)); int big = 2 * (h1 + h2) > 2 * (k1 + k2) ? 2 * (h1 + h2) : 2 * (k1 + k2), in = BC > NC ? BC : NC; so = (vf *)tg_alloc(sizeof(vf) * (2 * in + BA + big)); M = (Mind *)tg_alloc(blocks * W * sizeof(Mind)); memset(M, 0, blocks * W * sizeof(Mind));
  pose = (float *)tg_alloc(4 * (size_t)blocks * W * B->M.nb * 8); info = (float *)tg_alloc(4 * (size_t)blocks * W * NI); memset(info, 0, 4 * (size_t)blocks * W * NI); Mlp pi{BO, h1, h2, BA}, li{NO, k1, k2, NA}; SP = (float *)tg_alloc(4 * (size_t)(pi.size() + BA)); memset(SP, 0, 4 * (size_t)(pi.size() + BA)); LP = (float *)tg_alloc(4 * (size_t)(li.size() + NA)); memset(LP, 0, 4 * (size_t)(li.size() + NA)); for (int i = 0; i < BC; i++) sm[i] = 0, ss[i] = 1; for (int i = 0; i < NC; i++) lm[i] = 0, ls[i] = 1;
  for (int k = 0; k < blocks; k++) { SB[k].rng.seed(seed + k * 7919); for (int l = 0; l < W; l++) { Mind &m = M[k * W + l]; m.w.r.s = SB[k].rng.next()[l] | 1u; m.only = m.rule = m.sky = -1; m.tick = (k * W + l) % 5; m.w.reset(tb); m.fade = 1; } targets(k); B->reset(SB[k], (vi)-1, true); SB[k].dT = (vf)1e9f; } return B->M.nb; }
#ifdef HALL5
// one more driver place; returns its number. All places have the same parts
API int tl_cab(const uint8_t *model, const uint8_t *plans) { if (ncab == 16) return -1; Body *b = (Body *)tg_alloc(sizeof(Body)); if (!b) return -1; sit(b, model, plans); if (b->M.nb != B->M.nb) return -1; cabs[ncab] = b; return ncab++; }
// the robots of group k change into another vehicle (0 car .. 16 road train, then the strangers) and the driver place that belongs to it, and begin again
API void tl_vehicle(int k, int veh) {
  if (veh < 0 || veh >= look::VEHICLES) return; float lam = look::fleet().v[veh].lam; if (lam < 0) lam = veh == look::VAN ? .3f : veh == look::BUS ? .8f : 1.f; seat[k] = (int)(lam * (ncab - 1) + .5f); drives[k] = veh; Body *b = cabs[seat[k]]; b->veh = (int)(16.f * seat[k] / (ncab > 1 ? ncab - 1 : 1) + .5f); b->init(b->blob);
  for (int l = 0; l < W; l++) { Mind &m = M[k * W + l]; m.w.which = veh; m.w.hand = 0; begin(m, m.only, m.rule, m.sky); m.scene++; m.fade = 0; for (float &a : m.a) a = 0; for (float &q : m.tally) q = 0; } targets(k); b->reset(SB[k], (vi)-1, false); SB[k].dT = (vf)1e9f; }
#endif
API float *tg_show_params() { return SP; }
API float *tg_show_mean() { return sm; }
API float *tg_show_scale() { return ss; }
API float *tl_show_params() { return LP; }
API float *tl_show_mean() { return lm; }
API float *tl_show_scale() { return ls; }
API float *tg_pose() { return pose; }
API float *tg_info() { return info; }
// 0 free, 1 fixed, 2 always the same round, 3 told about every car, 4 as a driving school teaches it (enum Head in look_env.h)
API void tl_head(int k) { headMode = (float)k; for (int i = 0; i < nsh * W; i++) M[i].w.knows = k == look::KNOWS ? 3 : 0; }
// robot i gets only this situation, this rule and this weather from now on (-1: everything); now: begin at once
static int ideal = 0; API void tl_ideal(int on) { ideal = on; }      // for tests: the car follows the simple model of hands and feet from the training instead of the wheel and pedals that the body moves
API void tl_only(int i, int nav, int rule, int sky, int now) { Mind &m = M[i]; m.only = nav; m.rule = rule; m.sky = sky; if (now) { begin(m, nav, rule, sky); m.scene++; m.fade = 0; for (float &a : m.a) a = 0; } }
// Robot i sees with the detector (1) instead of the model of its errors (0). tl_det: place for up to 24 rows x, y, vx, vy, error of the place, error of the speed, kind, flag.
// tl_sense: n rows, sign (number of World::signOf, 0: none), t: time of the situation at which the picture was taken; scene: number of the situation in which it was taken, answers from an earlier one are thrown away
static float det[24 * 8];
API float *tl_det() { return det; }
API void tl_own(int i, int on) { M[i].own = on; M[i].w.own_ = on; }
API int tl_sense(int i, int n, float sign, float t, int scene) { Mind &m = M[i]; look::World &w = m.w; if ((m.scene & 1023) != scene || !w.own_) return 0; float age = look::clampf(w.t + m.tick * look::TICK - t, 0, .8f); look::Det q[24]; if (n > 24) n = 24; for (int k = 0; k < n; k++) { const float *d = det + k * 8; q[k] = {d[0], d[1], d[2], d[3], d[4], d[5], (int)d[6], (int)d[7]}; }
  if (!sign && w.nav == look::CROSS && look::absf(w.yaw) < .5f && w.line - w.x < 25 && w.x < w.line && w.t - w.signT > 3) sign = .3f;      // near the crossing and no sign to be seen: right before left
  w.late = age; w.sense(q, n, sign); w.late = 0; return 1; }      // late: the memory goes back to the moment of the picture with its own speed of the road user, not with the one that the detector guessed
// 0: the model of the detector makes no errors (for comparisons)
API void tl_errors(float k) { look::ERRORS = k; }
API void tl_tally() { for (int i = 0; i < nsh * W; i++) for (float &t : M[i].tally) t = 0; }
API void tl_seed(int i, uint32_t s) { M[i].w.r.s = s | 1u; }
INL float q1(float x) { return x > 0 ? ssqrt(x) : 0; }
static void quat(const vf *R, int l, float *o) { float a = R[0][l], e = R[4][l], i = R[8][l], w = .5f * q1(1 + a + e + i), qx = .5f * q1(1 + a - e - i), qy = .5f * q1(1 - a + e - i), qz = .5f * q1(1 - a - e + i);
  if (w > .1f) { float f = .25f / w; qx = (R[7][l] - R[5][l]) * f; qy = (R[2][l] - R[6][l]) * f; qz = (R[3][l] - R[1][l]) * f; } else if (qx >= qy && qx >= qz) { float f = .25f / qx; w = (R[7][l] - R[5][l]) * f; qy = (R[1][l] + R[3][l]) * f; qz = (R[2][l] + R[6][l]) * f; } else if (qy >= qz) { float f = .25f / qy; w = (R[2][l] - R[6][l]) * f; qx = (R[1][l] + R[3][l]) * f; qz = (R[5][l] + R[7][l]) * f; } else { float f = .25f / qz; w = (R[3][l] - R[1][l]) * f; qx = (R[2][l] + R[6][l]) * f; qy = (R[5][l] + R[7][l]) * f; }
  o[0] = qx; o[1] = qy; o[2] = qz; o[3] = w; }
// 20 ms of the hall. explore: how much the looking brain tries out (0: not at all)
API void tg_show_step(float explore) {
  enum { BIG = BC > NC ? (int)BC : (int)NC }; vf *o = so, *n = o + BIG, *y = n + BIG; { vf *z = y + BA; Mlp li{NO, lh1, lh2, NA}; const float *sd = LP + li.size(); float q[NC];
    // looking brain: ten times per second, every robot at its own moment
    for (int k = 0; k < nsh; k++) { bool any_ = false; for (int l = 0; l < W; l++) if (M[k * W + l].tick == 0) { any_ = true; M[k * W + l].w.own(tb, q); for (int i = 0; i < NO; i++) o[i][l] = vclamp((vf)((q[i] - lm[i]) * ls[i]), (vf)-6.f, (vf)6.f)[0]; } if (any_) { li.forward(LP, o, 1, z, z + lh1, z + 2 * lh1, z + 2 * lh1 + lh2, y, 1); vf g[NA + 1]; for (int i = 0; i < NA; i += 2) SB[k].rng.normal(g[i], g[i + 1]); for (int l = 0; l < W; l++) { Mind &m = M[k * W + l]; if (m.tick) continue; for (int i = 0; i < NA; i++) m.a[i] = y[i][l] + (explore <= 0 ? 0 : i < Env::PICK ? g[i][l] * explore * sexp(sd[i]) : -explore * slog(-slog(m.w.r.u() * .9999f + 5e-5f))); m.w.decide(tb, m.a); } } } }
  vf *z1 = y + BA, *a1 = z1 + bh1, *z2 = a1 + bh1, *a2 = z2 + bh2; Mlp pi{BO, bh1, bh2, BA}; int nb = B->M.nb;
  for (int k = 0; k < nsh; k++) {
#ifdef HALL5
    Body *const B = cabs[seat[k]];
#endif
    Body::Block &b = SB[k]; targets(k); B->observe(b, o); for (int i = 0; i < BO; i++) n[i] = vclamp((o[i] - sm[i]) * ss[i], (vf)-6.f, (vf)6.f); pi.forward(SP, n, 1, z1, a1, z2, a2, y, 1); vi lay = b.limp; vf r; vi d, x; B->step(b, y, r, d, x); B->sim.kinematics(b.s); b.dT = (vf)1e9f;
    for (int l = 0; l < W; l++) { int id = k * W + l; Mind &m = M[id]; look::World &w = m.w; float *p = pose + (size_t)id * nb * 8; for (int j = 0; j < nb; j++, p += 8) { p[0] = B->sim.p[j].x[l]; p[1] = B->sim.p[j].y[l]; p[2] = B->sim.p[j].z[l]; p[3] = 0; quat(B->sim.R[j], l, p + 4); }
      // the car moves by what the wheel and the pedals really do
      float wheel = b.s.dq[0][l], th = look::clampf(b.s.dq[1][l] * 2.2936f, 0, 1), br = look::clampf(b.s.dq[2][l] * 2.2936f, 0, 1); if (ideal) { float h[3]; w.hands(tb, h); wheel = h[0]; th = h[1]; br = h[2]; } w.neck(headTo(w)); w.tick(tb, wheel, th, br); m.fade = look::minf(1, m.fade + .05f); int e = 0; float sub = m.tick * look::TICK + look::TICK;
      if (++m.tick == 5) { m.tick = 0; sub = 0; float cut, rw; w.others(tb, cut); w.judge(tb, cut, rw, e); if (w.own_ && !e) w.roll(); if (b.limp[l] && !lay[l]) e = 1, w.why = 4; } float es = b.dr[0][0][l] - wheel; m.tally[3] += (es * es - m.tally[3]) * .002f;
      if (e) { bool ok = w.right(); m.tally[ok ? 0 : 1]++; m.tally[2]++; m.seen[0] = (float)w.nav; m.seen[1] = ok ? 1.f : -1.f; m.seen[2] = 0; m.lastWhy = (float)w.why; begin(m, m.only, m.rule, m.sky); m.scene++; m.fade = 0; for (float &a : m.a) a = 0; sub = 0; } m.seen[2] += look::TICK;
      float *q = info + (size_t)id * NI; q[0] = wheel; q[1] = b.s.dq[1][l] / .436332f; q[2] = b.s.dq[2][l] / .436332f; q[3] = 0; q[4] = b.easy[l]; q[5] = 1; q[6] = 0; q[7] = r[l]; q[8] = b.tc.hand[0][l]; q[9] = b.tc.hand[1][l]; q[10] = b.tc.foot[0][l] + b.tc.foot[1][l]; q[11] = b.tc.seat[l]; q[12] = 1; q[13] = b.limp[l] != 0 ? 2.f : m.seen[1] < 0 && m.seen[2] < 1.4f ? 1.f : 0.f; q[14] = m.seen[1] > 0 ? look::maxf(0, .25f - m.seen[2] * .2f) : 0;      // lights of the place: red after a mistake, white after a right decision
       q[15] = b.tc.power[l]; q[16] = b.dr[0][0][l]; q[17] = b.dr[0][1][l]; q[18] = b.dr[0][2][l]; q[19] = w.v; q[20] = m.tally[0]; q[21] = m.tally[1]; q[22] = m.tally[2]; q[23] = ssqrt(m.tally[3]);
      q += INFO; q[0] = w.x; q[1] = w.y; q[2] = w.psi; q[3] = w.v; q[4] = w.yaw; q[5] = w.yawv; q[6] = (float)w.nav; q[7] = (float)w.rule; q[8] = (float)w.go; q[9] = (float)w.done; q[10] = w.line < 1e8f ? w.line : -999; q[11] = w.laneEnd < 1e8f ? w.laneEnd : -999; q[12] = w.light < 1e8f ? w.light - w.t : 0; q[13] = (float)w.why; q[14] = w.t; q[15] = (float)(m.scene & 1023); q[16] = w.will; q[17] = w.slow; q[18] = w.ask(); q[19] = m.fade; q[20] = m.seen[0]; q[21] = m.seen[1]; q[22] = m.seen[2]; q[23] = w.signV; for (int i = 0; i < look::NZ; i++) q[24 + i] = look::minf(9, w.t - w.zt[i]); q[30] = (float)w.goMask; q[31] = w.go ? w.t - w.m0 : -1; q[32] = m.a[0]; q[33] = m.a[1]; q[34] = w.gz; q[35] = w.vref; q[36] = (float)w.path; q[37] = w.sp; q[38] = w.t - w.signT < 9 ? w.t - w.signT : 9; q[39] = w.side; q[40] = (float)w.sky; q[41] = m.lastWhy; q[42] = w.siren; q[43] = w.off;
#ifdef HALL5
      q[44] = (float)w.which; q[45] = w.lam; q[46] = w.gam; q[47] = w.th; q[48] = w.tx; q[49] = w.ty; q[50] = w.bp; q[51] = w.eg; q[52] = w.ay; q[53] = w.ROLL < 1e8f ? w.ay / w.ROLL : 0; q[54] = w.LT; q[55] = w.HL; q[56] = w.HR; q[57] = w.half(); q[58] = w.EYE[2]; q[59] = (float)seat[k];
#endif
      q += LOOK; for (int i = 0; i < NV; i++, q += 8) { const look::Car &c = w.c[i]; float sn, cs; look::sc(c.h, sn, cs); q[0] = c.on ? c.x + c.v * cs * sub : 0; q[1] = c.on ? c.y + c.v * sn * sub : 0; q[2] = c.h; q[3] = c.d + c.v * sub; q[4] = c.on ? (float)c.kind : 0; q[5] = (float)c.col; q[6] = (float)((c.brake ? 1 : 0) | (c.sig == -1 ? 2 : 0) | (c.sig == 2 ? 4 : 0)); q[7] = c.v; }
      float cp, sp; look::sc(w.psi, sp, cp); for (int i = 0, j = 0; i < look::MS; i++, q += 4) { q[3] = 0; while (j < look::MT && !(w.mem[j].on && w.mem[j].hits > 1 && w.t - w.mem[j].t < 4)) j++; if (j == look::MT) continue; const look::Mem &c = w.mem[j++]; float a = w.t - c.t + sub, dx = c.x + c.vx * sub - w.x, dy = c.y + c.vy * sub - w.y; q[0] = dx * cp + dy * sp; q[1] = -dx * sp + dy * cp; q[2] = a; q[3] = (float)c.kind; } } }
}
