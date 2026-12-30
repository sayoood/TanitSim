// tanitcar: trains the robots of halls 2 and 3 (get into the car, drive, get out again) on the processor.
//   tanitcar train <car.bin> <plans.bin> <out.bin> [key=value ...]    keys: envs steps iters epochs mb lr threads parts h1 h2 c1 c2 std seed kl gamma snap resume log seconds only w_pose ...
//     look=<policy of hall 4> only=2: hands and feet practise in live traffic
//     algo=ppo|spo|awr|a2c; drives=<drives.bin> drive=<share of driving> chain=<how often a finished part continues with the next>
//     teacher=<policy.bin> teacher2=<policy.bin for driving> bc=<weight, below 0: only the teacher> bcend=<seconds until the weight has faded to 0>
//   tanitcar show  <car.bin> <plans.bin> resume=<policy.bin> out=<file> [phase=<s> only= seconds= n=]  writes the states of a few robots for pictures
//   tanitcar remote <car.bin> <plans.bin> - cabs= look= resume= [cab= veh= seconds= seed= own=1]  hall 5: one drive, the robot is moved by another simulator (gym/tools/truck-mujoco.py)
//   tanitcar eval  <car.bin> <plans.bin> resume=<policy.bin> [rounds=]  whole task from the start, without exploration
#include "car_env.h"
#include "learn.h"
#include "run.h"
#include <map>
#include <string>
#undef far
#undef near
#include "look_env.h"
#include <mutex>
#ifdef HALL5
#include <io.h>
#include <fcntl.h>
#endif
typedef learn::Worker<car::Env> Work;
// Hall 4: hands and feet practise in live traffic (key look=<policy of the looking brain>). The looking brain drives, the car moves by the real wheel and pedals, and what it wants next goes to hands and feet. Same steps as tg_show_step in lookwasm.cpp
namespace live {
struct Minds { look::World w[W]; float a[W][look::Env::NA], dare[W]; int tick; }; static std::vector<Minds> M; static std::atomic<int> ids{0}; static look::Tables tb; static std::vector<float> m, s, p; static int h1, h2;
#ifdef HALL5
static int tally[2] = {0, 0}; static bool count = false;
#endif
static void load(const uint8_t *b) { const int32_t *h = (const int32_t *)b; const float *q = (const float *)(b + 56); enum { NC = look::Env::NC }; if (h[1] != look::Env::NO || h[2] != look::Env::NA || h[10] != NC) { printf("the policy of the looking brain does not fit\n"); exit(1); } h1 = h[3]; h2 = h[4]; m.assign(q, q + NC); s.assign(q + NC, q + 2 * NC); p.assign(q + 2 * NC, q + 2 * NC + h[5]); 
#ifdef HALL5
  look::fleet().make(); look::SECOND_LOOK = h[13] >> 4 & 15;      // the driver file says what this driver learned with (truck.h)
#endif
  tb.make(); M.resize(8192); }
#ifdef HALL5
static float halt = 0;     // in this share of the situations something stops the vehicle in the middle of the turn. In normal traffic this is so rare that the foot never learned to leave the throttle with the wheel turned far
static float drill = 0;    // this share of the situations is the right turn past cyclists: there the foot must also brake while the hands turn the wheel
static void next(look::World &w) { w.reset(tb, drill > 0 && w.r.p(drill) ? (int)look::TURN : -1); w.haltFor = 0; if (halt > 0 && w.r.p(halt)) w.haltAt = w.r.r(-1, 14), w.haltFor = w.r.r(2.f, 7.f), w.haltTo = w.r.p(.7f) ? 0 : w.r.r(.5f, 2.f); }
static float mix = 0;      // share of the drives in which another vehicle of the family answers to this wheel and these pedals: a tractor without its trailer has the cab of the road train, but it asks for much quicker hands
static void drives(look::World &w, const car::Env &E) { w.which = mix > 0 && w.r.p(mix) ? (int)(w.r.u() * (look::FAMILY - .01f)) : E.veh; } static void cabOf(car::Env &E, int veh) { E.veh = veh; }
#else
static void next(look::World &w) { w.reset(tb); }
static void drives(look::World &, const car::Env &) {} static void cabOf(car::Env &, int) {}
#endif
static void traffic(car::Env &E, car::Env::Block &b) {
  enum { NO = look::Env::NO, NA = look::Env::NA }; if (!b.id) { b.id = ++ids; memset(&M[b.id], 0, sizeof(Minds)); M[b.id].tick = b.id % 5; } Minds &q = M[b.id]; const bool judge = ++q.tick >= 5; if (judge) q.tick = 0;
  for (int l = 0; l < W; l++) { look::World &w = q.w[l]; b.dT[l] = 1e9f; if (b.dt[l] < 1.5f * car::CDT || !w.r.s) { memset(&w, 0, sizeof w); w.r.s = b.rng.next()[l] | 1u; drives(w, E); next(w); q.dare[l] = w.r.p(.4f) ? 0 : w.r.r(0, .5f); for (float &x : q.a[l]) x = 0; continue; }
    w.neck(-9); w.tick(tb, b.s.dq[0][l], look::clampf(b.s.dq[1][l] * 2.2936f, 0, 1), look::clampf(b.s.dq[2][l] * 2.2936f, 0, 1)); if (judge) { float cut, r; int e; w.others(tb, cut); w.judge(tb, cut, r, e);
#ifdef HALL5
      if (e && count && !l) tally[w.right() ? 0 : 1]++;
#endif
      if (e) next(w); } }
  if (judge) { static thread_local vf o[NO], y[NA + 1], z1[512], a1[512], z2[512], a2[512]; float v[NO]; for (int l = 0; l < W; l++) { q.w[l].own(tb, v); for (int i = 0; i < NO; i++) o[i][l] = look::clampf((v[i] - m[i]) * s[i], -6, 6); } Mlp{NO, h1, h2, NA}.forward(p.data(), o, 1, z1, a1, z2, a2, y, 1); for (int l = 0; l < W; l++) { look::World &w = q.w[l]; for (int i = 0; i < NA; i++) q.a[l][i] = y[i][l] + q.dare[l] * w.r.g(); w.decide(tb, q.a[l]); } }
  static const float ahead[5] = {0.f, .1f, .25f, .5f, .9f}; for (int l = 0; l < W; l++) { for (int i = 0; i < 5; i++) { float o[3]; q.w[l].want(tb, ahead[i], o); for (int c = 0; c < 3; c++) b.dr[i][c][l] = o[c]; } b.spd[l] = q.w[l].v; } }
}
struct Header { char magic[4]; int obs, act, h1, h2, nparam, task, iters; double steps; int nc, c1, c2, extra; };      // TGP2: means and scales of all inputs, then the parameters of policy, critic and exploration
// Old policies know 238 inputs. In the integration hall 32 more follow; they get weight 0, so the policy does exactly what it did before. "Columns" are written behind the parameters: 'COLS', number, borders, gates
struct Net { Header h; std::vector<float> m, s, p; Columns c; };
static int polSize(int in, int a, int b, int out) { return Mlp{in, a, b, out}.size(); }
static Net readNet(const char *f) { enum { NO = car::Env::NO, NC = car::Env::NC, NA = car::Env::NA, NP = car::Env::NP }; auto b = file(f); Net q; memcpy(&q.h, b.data(), sizeof q.h); const int no = q.h.obs, nc = q.h.nc; if (memcmp(q.h.magic, "TGP2", 4) || q.h.act != NA || nc != no + NP || (no != NO && no != car::Env::NO0)) { printf("policy does not fit: %s\n", f); exit(1); } const float *p = (const float *)(b.data() + sizeof q.h), *w = p + 2 * nc; size_t at = sizeof q.h + 4 * (2 * (size_t)nc + q.h.nparam);
  if (b.size() >= at + 8 && !memcmp(b.data() + at, "COLS", 4)) { const int *k = (const int *)(b.data() + at) + 1; q.c.n = *k++; for (int i = 0; i <= q.c.n; i++) q.c.at1[i] = *k++; for (int i = 0; i <= q.c.n; i++) q.c.at2[i] = *k++; for (int i = 0; i < q.c.n; i++) q.c.gate[i] = *k++; }
  q.m.assign(NC, 0); q.s.assign(NC, 1); for (int i = 0; i < nc; i++) { int j = i < no ? i : i - no + NO; q.m[j] = p[i]; q.s[j] = p[nc + i]; }
  const int h1 = q.h.h1, h2 = q.h.h2, c1 = q.h.c1, c2 = q.h.c2; q.p.assign(polSize(NO, h1, h2, NA) + polSize(NC, c1, c2, 1) + NA, 0); float *o = q.p.data(); for (int j = 0; j < h1; j++) for (int i = 0; i < no; i++) o[j * NO + i] = w[j * no + i]; int r = polSize(no, h1, h2, NA) - h1 * no; memcpy(o + h1 * NO, w + h1 * no, 4 * r); o += h1 * NO + r; w += h1 * no + r;
  for (int j = 0; j < c1; j++) for (int i = 0; i < nc; i++) o[j * NC + (i < no ? i : i - no + NO)] = w[j * nc + i]; r = polSize(nc, c1, c2, 1) - c1 * nc + NA; memcpy(o + c1 * NC, w + c1 * nc, 4 * r); q.h.obs = NO; q.h.nc = NC; q.h.nparam = (int)q.p.size(); return q; }
// one more column of g1 and g2 units, open when input "gate" is 1. What the network did so far stays the same: the outputs of the new units start at 0
static void grow(Net &q, int g1, int g2, int gate, uint32_t seed) { enum { NO = car::Env::NO, NC = car::Env::NC, NA = car::Env::NA }; const int h1 = q.h.h1, h2 = q.h.h2, H1 = h1 + g1, H2 = h2 + g2; std::vector<float> n(polSize(NO, H1, H2, NA) + polSize(NC, q.h.c1, q.h.c2, 1) + NA, 0); Rng r; r.seed(seed); vf x, y; auto rnd = [&] { r.normal(x, y); return x[0]; };
  const float *w = q.p.data(); float *o = n.data(); for (int j = 0; j < H1; j++) for (int i = 0; i < NO; i++) o[j * NO + i] = j < h1 ? w[j * NO + i] : rnd() * 1.2f / sqrtf(NO); w += h1 * NO; o += H1 * NO; for (int j = 0; j < h1; j++) o[j] = w[j]; w += h1; o += H1;
  for (int j = 0; j < H2; j++) for (int i = 0; i < H1; i++) o[j * H1 + i] = j < h2 ? (i < h1 ? w[j * h1 + i] : 0.f) : rnd() * 1.2f / sqrtf(H1); w += h2 * h1; o += H2 * H1; for (int j = 0; j < h2; j++) o[j] = w[j]; w += h2; o += H2; for (int j = 0; j < NA; j++) for (int i = 0; i < H2; i++) o[j * H2 + i] = i < h2 ? w[j * h2 + i] : rnd() * .01f / sqrtf(H2); w += NA * h2; o += NA * H2; memcpy(o, w, 4 * (q.p.data() + q.p.size() - w));
  Columns &c = q.c; if (!c.n) c.at1[0] = h1, c.at2[0] = h2; c.n++; c.at1[c.n] = H1; c.at2[c.n] = H2; c.gate[c.n - 1] = gate; q.h.h1 = H1; q.h.h2 = H2; q.p = n; q.h.nparam = (int)n.size(); }
// Hall 5: driver places between car and truck (gym/tools/truck-family.py). Every group of robots sits in one of them
struct Cab { std::vector<uint8_t> model, pl; car::Plans P; std::vector<float> key; };
struct Trainer {
  std::vector<Cab> cabs; std::vector<int> seat;                                 // seat: number of the cab of each group
  void place(int i, int k) { seat[i] = k; Cab &c = cabs[k]; E[i]->P = c.P; live::cabOf(*E[i], (int)(16.f * k / (cabs.size() - 1) + .5f)); E[i]->init(c.model.data()); }
  bool stagger = false; int anchor = 0; Rng when; void scatter(int i) { for (int q = 0; q < w[i].nb; q++) w[i].B[q].t = when.uni() * (G.horizon * .98f); }      // the drives do not all begin, and later all end, at the same moment
  void move(int i, int k) { if (seat[i] == k) return; place(i, k); for (int q = 0; q < w[i].nb; q++) w[i].B[q].id = 0, E[i]->reset(w[i].B[q], (vi)-1, false); if (stagger) scatter(i); }      // these robots begin again in another cab
  void readCabs(const std::string &dir, int n) { cabs.resize(n); for (int k = 0; k < n; k++) { const std::string d = dir + "/cab-" + std::to_string(k) + "/"; Cab &c = cabs[k]; c.model = file((d + "car.bin").c_str()); c.pl = file((d + "plans.bin").c_str()); c.P.load(c.pl.data()); c.key.resize((size_t)c.P.n * c.P.len * car::NK); car::Env::prepare(c.model.data(), c.P, c.key.data()); } }
  enum { NC = car::Env::NC, NO = car::Env::NO, NA = car::Env::NA, NS = car::Env::NS };
  std::vector<uint8_t> model, pl, dr; car::Drives D; car::Plans P; std::vector<float> key; int envs = 4096, T = 24, epochs = 2, mb = 8, threads = 8, parts = 0, h1 = 256, h2 = 192, c1 = 256, c2 = 192, seed = 1, mode = 0, only = 0; float lr = 5e-4f, std0 = .5f, kl = .015f, ent = .001f, gamma = .985f, lam = .95f, bc = 0; int algo = learn::PPO, origin = -1; car::Weights G = car::STD;
  typedef Net Policy; Columns cols; float known = 0; int train = 0; std::vector<uint8_t> open; bool still = false; std::vector<uint8_t> sv[2]; std::vector<float> svKey[2]; std::vector<Policy> teachers;      // train: number of the column that learns (0: everything), still: means and scales of the inputs do not change any more
  std::vector<float> avg; float ema = .99f;      // avg: slow average of all parameters over the iterations. It is what gets saved: calmer and better than the newest state
  std::vector<car::Env *> E; std::vector<Work> w; std::vector<uint8_t *> mem; Pool *pool; std::vector<float> p; std::vector<double> om, ov; double on = 1; learn::Adam ad; std::vector<float> am; size_t bytes = 0; double steps = 0, tc = 0, tl = 0, tea = 0; int it = 0;
  void setup() {
    if (parts < 1) parts = 22; int blk = envs / W, nb = (blk + parts - 1) / parts; envs = nb * parts * W; w.resize(parts); E.resize(parts); mem.resize(parts); seat.resize(parts, seat.size() ? seat[0] : 0); pool = new Pool(threads); size_t need = Work::need(nb, T, h1, h2, c1, c2); bytes = (need + sizeof(car::Env)) * parts;
    const int32_t *h = (const int32_t *)pl.data(); P.load((const uint8_t *)h); if (dr.size()) D.load(dr.data()); key.resize((size_t)P.n * P.len * car::NK); car::Env::prepare(model.data(), P, key.data());
    pool->run(parts, [&](int i) { mem[i] = (uint8_t *)_mm_malloc(need, 64); memset(mem[i], 0, need); E[i] = new (_mm_malloc(sizeof(car::Env), 64)) car::Env; E[i]->P = P; E[i]->D = D; E[i]->G = G; E[i]->mode = mode; E[i]->only = only; if (live::h1) E[i]->live = true, E[i]->traffic = live::traffic; E[i]->oneTeacher = teachers.size() == 1;
#ifdef HALL5
      E[i]->anchor = anchor;
#endif
      E[i]->known = known; service(E[i]); if (cabs.size()) place(i, seat[i]); else E[i]->init(model.data()); w[i].init(E[i], mem[i], nb, T, h1, h2, c1, c2, seed * 1000 + i); for (auto &q : teachers) w[i].tt[w[i].nt++] = {q.h.h1, q.h.h2, q.p.data(), q.m.data(), q.s.data(), q.c.n ? &q.c : nullptr}; if (cols.n) w[i].pi.cols = &cols; });
    int n = Work::params(h1, h2, c1, c2); if ((int)p.size() != n) { p.resize(n); learn::initParams<car::Env>(p.data(), h1, h2, c1, c2, logf(std0), seed); } am.resize(2 * n); ad.init(am.data(), n, NA); if (om.empty()) { om.assign(NC, 0); ov.assign(NC, 1); }
    open.assign(n, 1); if (cols.n) { Mlp q{NO, h1, h2, NA, &cols}; Work::openParts(q, train, open.data()); }
  }
#ifdef SERVICE
  void service(car::Env *e) { if (sv[0].empty()) return; e->service = true; static std::mutex mu; std::lock_guard<std::mutex> l(mu); for (int k = 0; k < 2; k++) { e->V[k].load(sv[k].data()); if (svKey[k].empty()) { svKey[k].resize((size_t)e->V[k].n * e->V[k].len * car::NK); car::Env::prepare(model.data(), e->V[k], svKey[k].data()); } e->V[k].k = svKey[k].data(); } }
#else
  void service(car::Env *) {}
#endif
  void stats(bool upd) { if (still && upd) { for (auto &x : w) x.clearObs(); return; } if (upd) { double n = 0; std::vector<double> s(NC, 0), q(NC, 0); for (auto &x : w) { n += x.on; for (int i = 0; i < NC; i++) { s[i] += x.os[i]; q[i] += x.os2[i]; } x.clearObs(); } double cap = on > 4e6 ? 4e6 : on, tot = cap + n; for (int i = 0; i < NC; i++) { double m = s[i] / n, v = q[i] / n - m * m, d = m - om[i]; ov[i] = (ov[i] * cap + v * n + d * d * cap * n / tot) / tot; om[i] += d * n / tot; } on = tot; } for (auto &x : w) for (int i = 0; i < NC; i++) { x.ob_m[i] = (float)om[i]; x.ob_s[i] = (float)(1 / sqrt(ov[i] + 1e-4)); } }
  void collect(double *s) { double t = now(); pool->run(parts, [&](int i) { memset(w[i].st, 0, sizeof w[i].st); w[i].collect(p.data(), gamma); }); tc += now() - t; for (int k = 0; k < NS + 4; k++) { double a = 0; for (auto &x : w) a += x.st[k]; s[k] += a; } steps += (double)envs * T; }
  double learnStep(double &vl) { double t = now(); pool->run(parts, [&](int i) { w[i].gae(gamma, lam); }); double a = 0, b = 0, n = (double)envs * T; for (auto &x : w) { a += x.as; b += x.as2; } float m = a / n, sd = 1 / sqrt(b / n - (a / n) * (a / n) + 1e-8); int np = p.size(); learn::Hyper h{.2f, 1.f, ent, gamma, lam, bc, algo}; double kls = 0, c = 0; vl = 0; tea = 0;
    for (int e = 0; e < epochs; e++) { pool->run(parts, [&](int i) { w[i].shuffle(); }); for (int q = 0; q < mb; q++) { pool->run(parts, [&](int i) { w[i].gradient(p.data(), q, mb, m, sd, h, (float)(n / mb)); }); pool->run(parts, [&](int i) { int lo = (int64_t)np * i / parts, hi = (int64_t)np * (i + 1) / parts; float *g = w[0].grad; for (int k = 1; k < parts; k++) { const float *o = w[k].grad; for (int j = lo; j < hi; j++) g[j] += o[j]; } });
        if (cols.n) { float *gr = w[0].grad; for (int i = 0; i < np; i++) if (!open[i]) gr[i] = 0; } double k = 0, cn = 0, v = 0; for (auto &x : w) { k += x.kl; cn += x.cnt; v += x.vl; tea += x.bl; } k /= cn; vl += v / cn / (epochs * mb); kls += k; c++; if (bc >= 0 && k > kl * 2 && lr > 1e-5f) lr /= 1.5f; else if (k < kl * .5f && lr < 2e-3f) lr *= 1.5f; ad.step(p.data(), w[0].grad, lr, 1.f, w[0].np); for (int i = np - NA; i < np; i++) p[i] = fmaxf(-2.5f, fminf(0.f, p[i])); } } tl += now() - t; tea = sqrt(tea / (n * epochs * NA)); return kls / c; }
  void average() { if (avg.empty()) avg = p; float k = fminf(ema, (1.f + it) / (10.f + it)); for (size_t i = 0; i < p.size(); i++) avg[i] = avg[i] * k + p[i] * (1 - k); }
  void save(const char *f, bool raw = false) { const std::vector<float> &p = raw || avg.empty() ? this->p : avg; FILE *o = fopen(f, "wb"); Header h{{'T', 'G', 'P', '2'}, NO, NA, h1, h2, (int)p.size(), 10, it, steps, NC, c1, c2, origin >= 0 ? origin : algo}; fwrite(&h, sizeof h, 1, o); std::vector<float> a(NC), b(NC); for (int i = 0; i < NC; i++) { a[i] = om[i]; b[i] = 1 / sqrt(ov[i] + 1e-4); } fwrite(a.data(), 4, NC, o); fwrite(b.data(), 4, NC, o); fwrite(p.data(), 4, p.size(), o); if (cols.n) { fwrite("COLS", 1, 4, o); fwrite(&cols.n, 4, 1, o); fwrite(cols.at1, 4, cols.n + 1, o); fwrite(cols.at2, 4, cols.n + 1, o); fwrite(cols.gate, 4, cols.n, o); } fclose(o); }
  static Policy read(const char *f) { return readNet(f); }
  void load(const char *f, int g1 = 0, int g2 = 0, int gate = 0) { Net q = readNet(f); if (g1 > 0) { grow(q, g1, g2, gate, seed * 77 + 5); train = q.c.n; still = true; } cols = q.c; h1 = q.h.h1; h2 = q.h.h2; c1 = q.h.c1; c2 = q.h.c2; om.resize(NC); ov.resize(NC); for (int i = 0; i < NC; i++) { om[i] = q.m[i]; ov[i] = 1. / (q.s[i] * (double)q.s[i]) - 1e-4; } on = 4e6; p = q.p; if (cols.n) return;
    // inputs that were always 0 before (driving, when the policy has never driven) start without influence instead of with a random one
    for (int i = 0; i < NC; i++) if (ov[i] < 1e-8) { om[i] = 0; ov[i] = 1; on = 1e6; if (i < NO) for (int j = 0; j < h1; j++) p[j * NO + i] = 0; float *v = p.data() + Mlp{NO, h1, h2, NA}.size(); for (int j = 0; j < c1; j++) v[j * NC + i] = 0; } }
};
#ifdef HALL5
// One robot in another simulator. Every 20 ms the targets of its 43 motors, the strength of the self aligning torque and the stiffness of the brake pedal go out, the new state of robot, wheel and pedals comes back (binary, float32).
// Brain, traffic and vehicle are the ones of the training. own=1: the same drive with the own physics, without the other simulator
namespace remote {
enum { NOUT = 46, NIN = 3 + 4 + 43 + 49 + 3 + 3 + 2 + 2 + 4 + 2 };
static void send(const float *f, int n) { fwrite(f, 4, n, stdout); fflush(stdout); }
static void world(car::Env &, car::Env::Block &b) {
  float o[NOUT], i[NIN]; for (int j = 0; j < 43; j++) o[j] = b.u.target[6 + j][0]; o[43] = b.u.ffb[0]; o[44] = b.u.pk[0]; o[45] = 0; send(o, NOUT); if (fread(i, 4, NIN, stdin) != NIN) exit(0);
  const float *p = i; auto get = [&](vf &x) { x = (vf){} + *p++; }; for (int k = 0; k < 3; k++) get(b.s.p[k]); for (int k = 0; k < 4; k++) get(b.s.Q[k]); for (int j = 6; j < 49; j++) get(b.s.q[j]); for (int j = 0; j < 49; j++) get(b.s.v[j]); for (int k = 0; k < 3; k++) get(b.s.dq[k]); for (int k = 0; k < 3; k++) get(b.s.dv[k]);
  for (int k = 0; k < 2; k++) get(b.tc.foot[k]); for (int k = 0; k < 2; k++) get(b.tc.hand[k]); get(b.tc.seat); get(b.tc.ground); get(b.tc.hard); get(b.tc.self); for (int k = 0; k < 2; k++) get(b.tc.rim[k]);
}
static int run(Trainer &t, int veh, float T, uint32_t seed, bool own) {
  enum { NO = car::Env::NO, NC = car::Env::NC, NA = car::Env::NA }; _setmode(_fileno(stdout), _O_BINARY); _setmode(_fileno(stdin), _O_BINARY); t.mode = 1; t.envs = W; t.parts = 1; t.threads = 1; t.T = 1; t.G.noise = t.G.push = 0; t.G.muLo = t.G.muHi = .9f; t.G.dfLo = t.G.dfHi = 1; t.G.horizon = 1e9f; t.setup(); t.stats(false);
  car::Env &E = *t.E[0]; if (veh >= 0) E.veh = veh; car::Env::Block &b = t.w[0].B[0]; memset(&b, 0, sizeof b); b.rng.seed(seed * 977 + 13); E.reset(b, (vi)-1, true); E.refs(b); live::count = true;
  for (int k = 0; k < 3; k++) b.s.p[k] = b.ref[k] + (k == 2 ? .003f : 0.f); for (int k = 0; k < 4; k++) b.s.Q[k] = b.ref[3 + k]; for (int j = 0; j < 43; j++) b.s.q[6 + j] = vclamp(b.ref[7 + j], (vf){} + E.M.lo[6 + j], (vf){} + E.M.hi[6 + j]); if (!own) E.world = world;
  std::vector<float> m(NC), s(NC); for (int i = 0; i < NC; i++) { m[i] = t.om[i]; s[i] = 1 / sqrt(t.ov[i] + 1e-4); } Mlp net{NO, t.h1, t.h2, NA, &t.cols}; static vf o[NC], n[NC], y[NA], z1[1024], a1[1024], z2[1024], a2[1024];
  if (!own) { float st[50]; for (int k = 0; k < 3; k++) st[k] = b.s.p[k][0]; for (int k = 0; k < 4; k++) st[3 + k] = b.s.Q[k][0]; for (int j = 0; j < 43; j++) st[7 + j] = b.s.q[6 + j][0]; send(st, 50); }
  double es = 0, ep = 0, slip = 0; long k = 0; float most = 0; bool lost = false; int i = 0; for (; i < T * 50 && !lost; i++) { E.observe(b, o); for (int j = 0; j < NO; j++) n[j] = vclamp((o[j] - m[j]) * s[j], (vf){} - 6.f, (vf){} + 6.f); net.forward(t.p.data(), n, 1, z1, a1, z2, a2, y, 1); vf r; vi d, x; E.step(b, y, r, d, x); lost = d[0] != 0;
    if (i >= 50) { const float e = b.s.dq[0][0] - b.dr[0][0][0]; es += e * e; ep += .5f * (fabsf(b.s.dq[1][0] * 2.2936f - b.dr[0][1][0]) + fabsf(b.s.dq[2][0] * 2.2936f - b.dr[0][2][0])); slip += .5f * (fabsf(b.slip[0][0]) + fabsf(b.slip[1][0])); most = fmaxf(most, fabsf(b.dr[0][0][0])); k++; } }
  if (!own) { float e[NOUT] = {}; e[45] = 1; send(e, NOUT); } k = k ? k : 1; fprintf(stderr, "%s %.2f %.4f %.4f %.4f %.1f %d %d\n", lost ? "lost" : "done", i * .02, 57.2958 * sqrt(es / k), 100 * ep / k, 57.2958 * slip / k, 57.2958 * most, live::tally[0], live::tally[1]); return 0;
}
}
#endif
int main(int c, char **v) {
  if (c < 4) { printf("tanitcar train|eval model plans out [key=value]\n"); return 1; } std::map<std::string, double> a; Trainer t; std::string resume, logp, outp, lookp, cabDir, algo = "ppo", sp[2]; double bcend = 0; for (int i = 4; i < c; i++) { std::string s = v[i]; size_t k = s.find('='); if (k == std::string::npos) continue; if (s.substr(0, k) == "resume") resume = s.substr(k + 1); else if (s.substr(0, k) == "log") logp = s.substr(k + 1); else if (s.substr(0, k) == "out") outp = s.substr(k + 1); else if (s.substr(0, k) == "algo") algo = s.substr(k + 1); else if (s.substr(0, k) == "look") lookp = s.substr(k + 1); else if (s.substr(0, k) == "plans2") sp[0] = s.substr(k + 1); else if (s.substr(0, k) == "plans3") sp[1] = s.substr(k + 1); else if (s.substr(0, k) == "teacher" || s.substr(0, k) == "teacher2") t.teachers.push_back(Trainer::read(s.c_str() + k + 1)); else if (s.substr(0, k) == "cabs") cabDir = s.substr(k + 1); else if (s.substr(0, k) == "drives") t.dr = file(s.c_str() + k + 1); else a[s.substr(0, k)] = atof(s.c_str() + k + 1); }
  auto g = [&](const char *k, double d) { return a.count(k) ? a[k] : d; }; t.model = file(v[2]); t.pl = file(v[3]); fullSpeed(); t.threads = g("threads", 8); t.parts = g("parts", 22); t.envs = g("envs", 4096); t.T = g("steps", 24); t.epochs = g("epochs", 2); t.mb = g("mb", 8); t.lr = g("lr", 5e-4); t.h1 = g("h1", 256); t.h2 = g("h2", 192); t.c1 = g("c1", 256); t.c2 = g("c2", 192); t.std0 = g("std", .5); t.seed = g("seed", 1); t.kl = g("kl", .015); t.ent = g("ent", .001); t.gamma = g("gamma", .985); t.lam = g("lam", .95); t.only = g("only", 0); t.algo = algo == "spo" ? learn::SPO : algo == "awr" ? learn::AWR : algo == "a2c" ? learn::A2C : learn::PPO; t.ema = g("ema", .99); t.bc = g("bc", t.teachers.size() ? -1 : 0); bcend = g("bcend", 0); if (t.teachers.size()) t.origin = t.bc < 0 ? learn::DAGGER : learn::DAGGER_PPO; if (a.count("origin")) t.origin = a["origin"]; const float bc0 = t.bc;
  float *gp = (float *)&t.G; static const char *names[] = {"w_pose", "w_base", "w_ori", "w_feet", "w_hands", "w_chest", "w_door", "w_latch", "w_grip", "w_prog", "w_rate", "w_tau", "w_limit", "w_self", "w_hard", "w_slip", "w_speed", "w_fail", "noise", "push", "muLo", "muHi", "dfLo", "dfHi", "horizon", "leave", "drive", "chain", "w_calm", "w_fine", "serve", "finish", "w_flap", "w_plug"}; for (int i = 0; i < 34; i++) if (a.count(names[i])) gp[i] = a[names[i]]; enum { NS = Trainer::NS, NA = Trainer::NA };
  if (!sp[0].empty()) for (int k = 0; k < 2; k++) t.sv[k] = file(sp[k].c_str());
  if (!cabDir.empty()) { const int n = g("cabcount", 9), k = g("cab", 0); if (n < 2 || k < 0 || k >= n) { printf("cabcount must be at least 2, cab between 0 and cabcount - 1\n"); return 1; } t.readCabs(cabDir, n); t.seat.assign(1, (int)g("cab", 0)); }
  if (!lookp.empty()) live::load(file(lookp.c_str()).data());
  t.anchor = (int)g("anchor", 0);
  std::string mode = v[1]; if (!resume.empty()) { t.load(resume.c_str(), g("grow1", 0), g("grow2", 0), g("gate", car::Env::NO0)); if (a.count("column")) t.train = g("column", 0); t.known = g("known", 0); if (g("still", 0)) t.still = true; if (a.count("std") && mode == "train") for (int i = (int)t.p.size() - NA; i < (int)t.p.size(); i++) t.p[i] = logf(t.std0); }
  if (mode == "eval") { bool ch = g("chaintest", 0); t.mode = ch ? 3 : 1; t.envs = g("envs", 1024); t.G.horizon = g("horizon", ch ? 75 : 30); for (int i = (int)t.p.size() - NA; i < (int)t.p.size(); i++) t.p[i] = -9; t.setup(); t.stats(false); double s[NS + 4] = {}; int n = (int)(t.G.horizon * g("rounds", 1) / car::CDT / t.T) + 1; for (int i = 0; i < n; i++) t.collect(s); double e = s[NS + 2], l = s[1]; if (ch) printf("whole chain %.1f %% (%.0f of %.0f tries), falls or stops %.1f %%, parts done per try %.2f, time %.1f s\n", 100 * s[17] / e, s[17], e, 100 * s[NS + 3] / e, s[16] / e, l / e * car::CDT), printf("drives of the trips: %d ended, %.1f %% of them good (steering below 5 deg, pedals below 5 %%)\n", car::Env::driven[0], 100. * car::Env::driven[1] / fmax(1, car::Env::driven[0])); if (NS > 20 && s[20 % NS] + s[23 % NS] > 0) printf("plug in: %.0f tries, right %.1f %%, way done %.0f %%   finish: %.0f tries, right %.1f %%, way done %.0f %%\n", s[20 % NS], 100 * s[21 % NS] / fmax(1, s[20 % NS]), 100 * s[22 % NS] / fmax(1, s[20 % NS]), s[23 % NS], 100 * s[24 % NS] / fmax(1, s[23 % NS]), 100 * s[25 % NS] / fmax(1, s[23 % NS])); if (s[12]) printf("drive: %.0f tries, finished %.1f %%, steering error %.1f deg, pedal error %.1f %%\n", s[12], 100 * s[13] / s[12], 57.3 * sqrt(s[14] / s[12]), 100 * s[15] / s[12]); printf("tries %.0f  enter %.1f %% (%.0f of %.0f)  leave %.1f %% (%.0f of %.0f)  falls %.1f %%  way done %.0f %%  pelvis error %.0f mm  left hand %.0f mm  door %.1f deg  time %.1f s\n", e, 100 * s[6] / fmax(1, s[8]), s[6], s[8], 100 * s[7] / fmax(1, s[9]), s[7], s[9], 100 * s[NS + 3] / e, 100 * s[10] / e, 1000 * s[2] / l, 1000 * s[3] / l, 57.3 * s[4] / l, l / e * car::CDT); for (int o = 0; o < 2; o++) { printf(o ? "\nnot out, by second of the plan:" : "not in, by second of the plan:"); for (int k = 0; k < 36; k++) if (car::Env::lostAt[o][k]) printf(" %.1f:%d", k * .5, car::Env::lostAt[o][k]); } printf("\n"); return 0; }
  if (mode == "show") { int n = g("n", 8); t.mode = g("loop", 0) ? 2 : 1; t.envs = (n + W - 1) / W * W; t.parts = t.envs / W; t.T = 1; t.G.horizon = 1e9; float ph = g("phase", -1) * 50; int N = g("seconds", 20) * 50; for (int i = (int)t.p.size() - NA; i < (int)t.p.size(); i++) t.p[i] = -9; t.setup(); t.stats(false); FILE *o = fopen(outp.c_str(), "wb"); 
#ifdef SERVICE
    enum { ROW = 80 };
#else
    enum { ROW = 60 };
#endif
    int h[4] = {t.envs, N, ROW, 0}; fwrite(h, 4, 4, o); double s[NS + 4] = {};
    for (int i = 0; i < t.parts; i++) { auto &b = t.w[i].B[0]; t.E[i]->start = ph; t.E[i]->reset(b, (vi)-1, true); }
    for (int k = 0; k < N; k++) { t.collect(s); for (int i = 0; i < t.parts; i++) { auto &b = t.w[i].B[0]; for (int l = 0; l < W; l++) { float r[ROW] = {}; for (int j = 0; j < 3; j++) r[j] = b.s.p[j][l]; for (int j = 0; j < 4; j++) r[3 + j] = b.s.Q[j][l]; for (int j = 0; j < 43; j++) r[7 + j] = b.s.q[6 + j][l]; r[50] = b.s.dq[3][l]; r[51] = b.ph[l]; r[52] = b.dir[l]; r[53] = b.bad[l]; r[54] = b.tc.hand[0][l]; r[55] = b.s.latched[l] != 0; r[56] = b.rate[l]; r[57] = b.rew[l]; r[58] = b.t[l]; r[59] = b.plan[l];
#ifdef SERVICE
      for (int j = 0; j < 3; j++) r[60 + j] = b.s.pp[j][l]; for (int j = 0; j < 4; j++) r[63 + j] = b.s.pQ[j][l]; r[67] = b.s.in[l]; r[68] = b.s.fixed[l] != 0; r[69] = b.s.depth[l]; r[70] = b.s.dq[car::FLAP][l]; r[71] = b.s.shut[l] != 0; r[72] = b.soc[l]; r[73] = b.stop[l] != 0; r[74] = b.tc.plug[0][l]; r[75] = b.tc.press[l]; r[76] = b.tc.guide[l]; r[77] = b.tc.face[l]; r[78] = b.tc.screen[l]; r[79] = b.gap[l];
#endif
      fwrite(r, 4, ROW, o); } } } fclose(o); return 0; }
#ifdef SERVICE
  // record: motions with a little trial and error for gym/tools/world-model.py. One row per robot and 20 ms: the state after the step and the joint targets that were at work during it
  if (mode == "record") { enum { ROW = 184 }; int N = g("seconds", 16) * 50; t.mode = 1; t.envs = g("envs", 1024); t.T = 1; t.G.horizon = 1e9; for (int i = (int)t.p.size() - NA; i < (int)t.p.size(); i++) t.p[i] = logf(t.std0); t.setup(); t.stats(false); FILE *o = fopen(outp.c_str(), "wb"); int h[4] = {t.envs, N, ROW, 0}; fwrite(h, 4, 4, o); double s[NS + 4] = {};
    for (int k = 0; k < N; k++) { t.collect(s); for (int i = 0; i < t.parts; i++) for (int q = 0; q < t.w[i].nb; q++) for (int l = 0; l < W; l++) { auto &b = t.w[i].B[q]; float r[ROW] = {}; int n = 0; auto put = [&](const vf &x) { r[n++] = x[l]; }; auto bit = [&](const vi &x) { r[n++] = x[l] != 0; }; for (auto &x : b.s.p) put(x); for (auto &x : b.s.Q) put(x); for (int j = 6; j < 49; j++) put(b.s.q[j]); for (int j = 0; j < 49; j++) put(b.s.v[j]); for (auto &x : b.s.dq) put(x); for (auto &x : b.s.dv) put(x); for (auto &x : b.s.pp) put(x); for (auto &x : b.s.pQ) put(x);
        bit(b.s.latched); r[n++] = b.s.in[l]; bit(b.s.fixed); bit(b.s.shut); for (int j = 0; j < 2; j++) put(b.tc.foot[j]); for (int j = 0; j < 2; j++) put(b.tc.hand[j]); put(b.tc.seat); put(b.tc.plug[0]); for (int j = 6; j < 49; j++) put(b.u.target[j]); put(b.dir); put(b.ph); put(b.t); if (n > ROW) return 3; fwrite(r, 4, ROW, o); } } fclose(o); printf("%d robots, %d steps, %d numbers\n", t.envs, N, ROW); return 0; }
#endif
#ifdef HALL5
  if (mode == "remote") return remote::run(t, (int)g("veh", -1), g("seconds", 75), (uint32_t)g("seed", 1), g("own", 0) > 0);
#endif
  // roll: another program learns (gym/tools/dream.py), this one only moves the robots. On "go" it reads the parameters from <out>.p, does "steps" steps with every robot and writes inputs, actions, reward and falls to <out>.d
  if (mode == "roll") { t.setup(); t.stats(false); t.save(v[4], true); setvbuf(stdout, nullptr, _IONBF, 0); std::string pf = std::string(v[4]) + ".p", df = std::string(v[4]) + ".d"; printf("ready %d %d %d %d %d %d %d %d\n", t.parts, t.w[0].nb, t.T, W, (int)Trainer::NC, (int)NA, (int)t.p.size(), (int)Trainer::NO); char line[64]; while (fgets(line, 64, stdin) && line[0] == 'g') { FILE *f = fopen(pf.c_str(), "rb"); if (!f || fread(t.p.data(), 4, t.p.size(), f) != t.p.size()) return 2; fclose(f); double s[NS + 4] = {}; t.collect(s); f = fopen(df.c_str(), "wb"); const size_t n = (size_t)t.w[0].nb * t.T; for (auto &x : t.w) { fwrite(x.obs, sizeof(vf), n * Trainer::NC, f); fwrite(x.actn, sizeof(vf), n * NA, f); fwrite(x.adv, sizeof(vf), n, f); fwrite(x.ret, sizeof(vf), n, f); fwrite(x.cut, sizeof(vi), n, f); } fclose(f); printf("ok"); for (double q : s) printf(" %g", q); printf("\n"); } return 0; }
  t.setup(); t.stats(false);
  if (g("stagger", 0)) { t.stagger = true; t.when.seed(t.seed * 131 + 7); for (int i = 0; i < t.parts; i++) t.scatter(i); }
#ifdef HALL5
  live::mix = g("mix", 0); live::drill = g("drill", 0); live::halt = g("halt", 0);
#endif
  int iters = g("iters", 1000), every = g("print", 20), snap = g("snap", 0); double budget = g("seconds", 1e9); FILE *lf = logp.empty() ? nullptr : fopen(logp.c_str(), "w"); printf("%d robots, %d threads, %d steps, policy %d-%d-%d-%d, critic %d-%d-%d-1, %d parameters, %.0f MB\n", t.envs, t.threads, t.T, Trainer::NO, t.h1, t.h2, NA, Trainer::NC, t.c1, t.c2, (int)t.p.size(), t.bytes / 1048576.); fflush(stdout);
  const float kl0 = t.kl, stdend = g("stdend", 0);      // stdend: exploration noise at the end, lowered in the last quarter of the training. The finished policy acts without noise
  // morph=1: the training begins in the car. When the robots in the newest cab steer well enough ("pass" degrees, "sure" of the tries finished), or at the latest after an even share of "late" of the training, half of the groups move on to the next cab; the others stay spread over all cabs behind it
  const bool morph = g("morph", 0) > 0 && t.cabs.size(); int front = morph ? 0 : (int)g("cab", 0); double fs[4] = {}, since = 0; const double pass = g("pass", 5), sure = g("sure", .97), late = g("late", .5); const int last = (int)t.cabs.size() - 1; auto spread = [&] { for (int i = 0; i < t.parts; i++) t.move(i, i % 2 ? front : (i / 2) % (front + 1)); };
  double t0 = now(), s[NS + 4] = {}; for (t.it = 1; t.it <= iters && now() - t0 < budget; t.it++) { double vl, kl, part = budget < 1e8 ? (now() - t0) / budget : t.it / (double)iters; if (bcend > 0 && bc0 > 0) t.bc = bc0 * fmax(0, 1 - (now() - t0) / bcend); t.kl = kl0 * (part < .6 ? 1.f : (float)(1 - (part - .6) * 2)); t.collect(s);
    if (morph) { double q[4] = {}; for (int i = 0; i < t.parts; i++) if (t.seat[i] == front) for (int j = 0; j < 4; j++) q[j] += t.w[i].st[12 + j]; for (int j = 0; j < 4; j++) fs[j] = fs[j] * .97 + q[j]; since += q[0]; if (front < last && ((since > 1500 && fs[1] > sure * fs[0] && 57.3 * sqrt(fs[2] / fs[0]) < pass) || part > late * (front + 1) / last)) { front++; since = 0; for (double &x : fs) x = 0; spread(); if (lf) fprintf(lf, "{\"front\":%d,\"steps\":%.0f}\n", front, t.steps); } }
    kl = t.learnStep(vl); if (stdend > 0 && part > .75) { float v = (float)fmin(1, (part - .75) / .1), top = (1 - v) * logf(.3f) + v * logf(stdend); for (int i = (int)t.p.size() - NA; i < (int)t.p.size(); i++) t.p[i] = fminf(t.p[i], top); } t.stats(true); t.average(); if (snap && t.it % snap == 0) { char q[600]; snprintf(q, sizeof q, "%s.%05d", v[4], t.it); t.save(q); }
    if (t.it % every == 0 || t.it == iters) { double e = fmax(s[NS + 2], 1), l = fmax(s[1], 1), el = now() - t0; float ls = 0; for (int i = 0; i < NA; i++) ls += expf(t.p[t.p.size() - NA + i]) / NA; float bi[20]; for (int k = 0; k < 20; k++) { bi[k] = 0; for (auto *x : t.E) bi[k] += (x->bins[0][k] + x->bins[1][k]) / (2 * t.parts); } int wo = 0; for (int k = 1; k < 20; k++) if (bi[k] > bi[wo]) wo = k;
      char dq[300] = ""; if (s[12]) snprintf(dq, 80, "  steer %.1f deg pedals %.1f %%", 57.3 * sqrt(s[14] / s[12]), 100 * s[15] / s[12]); if (morph) snprintf(dq + strlen(dq), 60, "  cab %d: %.1f deg, %.0f %%", front, 57.3 * sqrt(fs[2] / fmax(1e-9, fs[0])), 100 * fs[1] / fmax(1e-9, fs[0])); if (t.teachers.size()) snprintf(dq + strlen(dq), 40, "  off teacher %.3f", t.tea); if (NS > 20 && s[20 % NS] + s[23 % NS] > 0) snprintf(dq + strlen(dq), 60, "  way: plug in %.0f %% finish %.0f %%", 100 * s[22 % NS] / fmax(1, s[20 % NS]), 100 * s[25 % NS] / fmax(1, s[23 % NS]));
#ifdef SERVICE
      for (int d = 2; d < 4; d++) if (s[14 + 3 * d] > 0) { float b2[20]; int w2 = 0; for (int k = 0; k < 20; k++) { b2[k] = 0; for (auto *x : t.E) b2[k] += x->bins[d][k] / t.parts; if (b2[k] > b2[w2]) w2 = k; } snprintf(dq + strlen(dq), 40, " right %.0f %% hard %.1fs (%.0f%%)", 100 * s[15 + 3 * d] / s[14 + 3 * d], w2 * (t.E[0]->V[d - 2].len - 1) * .02 / 20, 100 * b2[w2]); }
#endif
      printf("%5d %6.0fs %7.1fM %7.0f/s  reward %.3f  fail %5.1f%%  len %3.0f  pelvis %3.0f mm  hand %3.0f mm  door %4.1f deg  plan speed %.2f  hardest %4.1fs (%.0f%%)  kl %.4f lr %.1e std %.2f vl %.3f | sim %.0f%%%s\n", t.it, el, t.steps / 1e6, t.steps / el, s[NS] / s[NS + 1], 100 * s[NS + 3] / e, l / e, 1000 * s[2] / l, 1000 * s[3] / l, 57.3 * s[4] / l, s[5] / l, wo * (t.P.len - 1) * .02 / 20, 100 * bi[wo], kl, t.lr, ls, vl, 100 * t.tc / el, dq); fflush(stdout);
      if (lf) { fprintf(lf, "{\"it\":%d,\"s\":%.1f,\"steps\":%.0f,\"reward\":%.4f,\"fail\":%.2f,\"len\":%.0f,\"pelvis\":%.4f,\"hand\":%.4f,\"door\":%.4f,\"rate\":%.3f,\"steer\":%.4f,\"pedal\":%.4f,\"enter\":%.4f,\"leave\":%.4f,\"way\":[%.4f,%.4f],\"right\":[%.4f,%.4f]}\n", t.it, el, t.steps, s[NS] / s[NS + 1], 100 * s[NS + 3] / e, l / e, s[2] / l, s[3] / l, s[4] / l, s[5] / l, s[12] ? sqrt(s[14] / s[12]) : 0, s[12] ? s[15] / s[12] : 0, s[6] / fmax(1, s[8]), s[7] / fmax(1, s[9]), s[22] / fmax(1, s[20]), s[25] / fmax(1, s[23]), s[21] / fmax(1, s[20]), s[24] / fmax(1, s[23])); fflush(lf); } for (double &x : s) x = 0; if (t.it % (every * 10) == 0) t.save(v[4]); } }
  t.it--; t.save(v[4]); if (g("raw", 0)) t.save((std::string(v[4]) + ".raw").c_str(), true); double el = now() - t0; printf("done: %.1f s, %.1f M control steps (%.0f h of robot time), %.0f control steps/s, peak memory %zu MB\n", el, t.steps / 1e6, t.steps * car::CDT / 3600, t.steps / el, peakMB());
}
