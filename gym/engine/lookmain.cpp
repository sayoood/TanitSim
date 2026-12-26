// tanitlook: trains the looking brain of hall 4 on the processor.
//   tanitlook train <out.bin> [key=value ...]   keys: seconds million envs steps epochs mb lr threads parts h1 h2 c1 c2 std stdend seed kl gamma snap resume log print head=free|fixed|scan|knows|school price only
//   tanitlook drives <drives.bin> policy=<policy.bin> [n= add=<drives of TaniWorld>]   practice drives for hands and feet
//   tanitlook eval  <policy.bin> [tries= seed= head= only=<situation> rule= sky= json=] every robot counts with exactly its first tries, without exploration
//   tanitlook blind|oracle|rules -   yardsticks: goes at once; what is possible with a look into the future; a driver with written rules and the same eyes
//   tanitlook why <policy.bin>       what was known before the accidents
// Settings of the shipped brain and why: docs/notes-117/gym.md
// Built with -DHALL5 (gym/tools/truck-build.ps1) it trains the driver of hall 5 for a whole family of vehicles between car and road train (truck.h). More keys: veh=<number of the vehicle, 0 car .. 16 road train, 17 van, 18 bus, 19 tractor alone, 20 longer trailer>, vlo= vhi= (range),
// morph=1: the training begins with the car and moves the frontier towards the road train whenever the vehicle there is mastered (docs/notes-truck/concept.md)
#include "look_env.h"
#include <mutex>
#include "learn.h"
#include "run.h"
typedef learn::Worker<look::Env> Work;
#ifdef HALL5
static int VEH = 0, VLO = 0, VHI = 0; static void mount(look::World &w) { w.which = VEH; } static float patience(const look::World &w) { return 16 * w.WAIT; } static void mount(look::Env &e) { e.vlo = VLO; e.vhi = VHI; }      // before the first situation begins
#else
static void mount(look::World &) {} static void mount(look::Env &) {} static float patience(const look::World &) { return 16; }
#endif
static const char *NAV[] = {"follow", "left", "right", "merge", "cross", "turn", "turnleft", "zebra", "pass", "round", "rescue"}, *PLACE[] = {"L window", "L mirror", "road", "cabin", "R mirror", "R window"}, *KIND[] = {"-", "car", "truck", "bike", "person", "moto", "ambulance"};
struct Header { char magic[4]; int obs, act, h1, h2, nparam, task, iters; double steps; int nc, c1, c2, extra; };      // TGP2, like the other halls
// The learning step on the graphics card: the experience goes through shared memory to gym/engine/look_gpu.py, the new numbers of the networks come back. Order of the data: parameters, inputs, actions, their means, log probability, advantage, return
struct Card { volatile int *h = nullptr; float *d = nullptr; int nt = 0, np = 0;
  bool open(const char *name, int NT, int NP, const int *q) { char s[200]; snprintf(s, 200, "%sh", name); HANDLE f = OpenFileMappingA(FILE_MAP_ALL_ACCESS, 0, s); if (!f) { printf("no shared memory\n"); return false; } h = (volatile int *)MapViewOfFile(f, FILE_MAP_ALL_ACCESS, 0, 0, 4096); nt = NT; np = NP; size_t n = 4 * ((size_t)NP + (size_t)NT * W * (Work::NC + 2 * Work::NA + 3)); snprintf(s, 200, "%sd", name); f = CreateFileMappingA(INVALID_HANDLE_VALUE, nullptr, PAGE_READWRITE, (DWORD)(n >> 32), (DWORD)n, s); d = (float *)MapViewOfFile(f, FILE_MAP_ALL_ACCESS, 0, 0, n); int k[12] = {NT, Work::NC, Work::NO, Work::NA, NP, q[0], q[1], q[2], q[3], q[4], q[5], Work::first()}; for (int i = 0; i < 12; i++) h[2 + i] = k[i]; return d; }
  float *at(int k) { static const int s[7] = {0, Work::NC, Work::NA, Work::NA, 1, 1, 1}; size_t o = 0; if (k) { o = np; for (int i = 1; i < k; i++) o += (size_t)nt * W * s[i]; } return d + o; }
  volatile float &f(int i) { return ((volatile float *)h)[i]; }
  void ask() { int id = h[0] + 1; std::atomic_thread_fence(std::memory_order_seq_cst); h[0] = id; for (int k = 0; h[1] != id; k++) if (k > 2000) Sleep(1); else _mm_pause(); std::atomic_thread_fence(std::memory_order_seq_cst); } };
struct Trainer {
  enum { NC = look::Env::NC, NO = look::Env::NO, NA = look::Env::NA, NS = look::Env::NS };
  int envs = 1056, T = 64, epochs = 1, mb = 8, threads = 8, parts = 22, h1 = 256, h2 = 160, c1 = 320, c2 = 160, seed = 1, head = 0, only = -1, rule = -1, sky = -1; bool pick = true; float entPick = 0, lrTop = 2e-3f, goMax = 0, lr = 5e-4f, std0 = .6f, kl = .015f, ent = .002f, gamma = .99f, lam = .95f, ema = .98f;
  std::vector<look::Env *> E; std::vector<Work> w; std::vector<uint8_t *> mem; Pool *pool; std::vector<float> p, avg, am; std::vector<double> om, ov; double on = 1, steps = 0, tc = 0, tl = 0; learn::Adam ad; size_t bytes = 0; int it = 0;
  Card card; std::string gpu; bool check = false;
  void setup() { int nb = (envs / W + parts - 1) / parts; envs = nb * parts * W; w.resize(parts); E.resize(parts); mem.resize(parts); pool = new Pool(threads); size_t need = Work::need(nb, T, h1, h2, c1, c2); bytes = need * parts;
    pool->run(parts, [&](int i) { mem[i] = (uint8_t *)_mm_malloc(need, 64); memset(mem[i], 0, need); E[i] = new (_mm_malloc(sizeof(look::Env), 64)) look::Env; E[i]->init(); E[i]->head = head; E[i]->only = only; E[i]->onlyRule = rule; E[i]->onlySky = sky; mount(*E[i]); w[i].init(E[i], mem[i], nb, T, h1, h2, c1, c2, seed * 1000 + i); w[i].pick = pick; });
    int n = Work::params(h1, h2, c1, c2); if ((int)p.size() != n) { p.resize(n); learn::initParams<look::Env>(p.data(), h1, h2, c1, c2, logf(std0), seed); } am.resize(2 * n); ad.init(am.data(), n, NA); if (om.empty()) om.assign(NC, 0), ov.assign(NC, 1); }
  // still: the scales of the inputs stay those of the brain it began with. What the robot is told about its vehicle always keeps its scale: with one single vehicle these numbers never change, and a running scale would blow them up a hundred times
  bool still = false; std::vector<float> tp, tm, ts; int th1 = 0, th2 = 0;
  void teach(const char *f, float a) { Trainer q; q.load(f); tp = q.p; th1 = q.h1; th2 = q.h2; tm.resize(NC); ts.resize(NC); for (int i = 0; i < NC; i++) tm[i] = (float)q.om[i], ts[i] = (float)(1 / sqrt(q.ov[i] + 1e-4)); for (int i = 0; i < parts; i++) w[i].tt[0] = {th1, th2, tp.data(), tm.data(), ts.data()}, w[i].nt = 1;
#ifdef HALL5
    for (auto *e : E) e->anchor = a;
#endif
  }
  void stats(bool upd) { if (upd && still) { for (auto &x : w) x.clearObs(); return; } if (upd) { double n = 0; std::vector<double> s(NC, 0), q(NC, 0); for (auto &x : w) { n += x.on; for (int i = 0; i < NC; i++) s[i] += x.os[i], q[i] += x.os2[i]; x.clearObs(); } double cap = on > 4e6 ? 4e6 : on, tot = cap + n; for (int i = 0; i < NC; i++) {
#ifdef HALL5
        if (i >= NO - look::ND && i < NO) { om[i] = 0; ov[i] = 1; continue; }
#endif
        double m = s[i] / n, v = q[i] / n - m * m, d = m - om[i]; ov[i] = (ov[i] * cap + v * n + d * d * cap * n / tot) / tot; om[i] += d * n / tot; } on = tot; } for (auto &x : w) for (int i = 0; i < NC; i++) x.ob_m[i] = (float)om[i], x.ob_s[i] = (float)(1 / sqrt(ov[i] + 1e-4)); }
  void collect(double *s) { double t = now(); pool->run(parts, [&](int i) { memset(w[i].st, 0, sizeof w[i].st); w[i].collect(p.data(), gamma); }); tc += now() - t; for (int k = 0; k < NS + 4; k++) for (auto &x : w) s[k] += x.st[k]; steps += (double)envs * T; }
  double learnStep(double &vl) { double t = now(); pool->run(parts, [&](int i) { w[i].gae(gamma, lam); }); double a = 0, b = 0, n = (double)envs * T; for (auto &x : w) a += x.as, b += x.as2; float m = a / n, sd = 1 / sqrt(b / n - (a / n) * (a / n) + 1e-8); int np = p.size(); learn::Hyper h{.2f, 1.f, ent, gamma, lam, 0, learn::PPO, entPick}; double kls = 0, c = 0; vl = 0;
    for (int e = 0; e < epochs; e++) { pool->run(parts, [&](int i) { w[i].shuffle(); }); for (int q = 0; q < mb; q++) { pool->run(parts, [&](int i) { w[i].gradient(p.data(), q, mb, m, sd, h, (float)(n / mb)); }); pool->run(parts, [&](int i) { int lo = (int64_t)np * i / parts, hi = (int64_t)np * (i + 1) / parts; float *g = w[0].grad; for (int k = 1; k < parts; k++) { const float *o = w[k].grad; for (int j = lo; j < hi; j++) g[j] += o[j]; } });
        double k = 0, cn = 0, v = 0; for (auto &x : w) k += x.kl, cn += x.cnt, v += x.vl; k /= cn; vl += v / cn / (epochs * mb); kls += k; c++; if (k > kl * 2 && lr > 1e-5f) lr /= 1.5f; else if (k < kl * .5f && lr < 2e-3f) lr *= 1.5f; lr = fminf(lr, lrTop * 1.5f); ad.step(p.data(), w[0].grad, lr, 1.f, w[0].np); for (int i = np - NA; i < np; i++) p[i] = fmaxf(-2.5f, fminf(i == np - NA ? goMax : 0.f, p[i])); } } tl += now() - t; return kls / c; }
  // the same step on the graphics card
  double cardStep(double &vl) { double t = now(); int nb = envs / W / parts, k0 = nb * T; if (!card.h) { int q[6] = {epochs, mb, h1, h2, c1, c2}; if (!card.open(gpu.c_str(), k0 * parts, (int)p.size(), q)) exit(1); }
    pool->run(parts, [&](int i) { Work &x = w[i]; x.gae(gamma, lam); auto put = [&](int k, const vf *v, int m) { memcpy(card.at(k) + (size_t)i * k0 * m * W, v, sizeof(vf) * (size_t)k0 * m); }; put(1, x.obs, NC); put(2, x.actn, NA); put(3, x.mu, NA); put(4, x.logp, 1); put(5, x.adv, 1); put(6, x.ret, 1); }); double a = 0, b = 0, n = (double)envs * T; for (auto &x : w) a += x.as, b += x.as2; float m = a / n, sd = 1 / sqrt(b / n - (a / n) * (a / n) + 1e-8);
    memcpy(card.at(0), p.data(), 4 * p.size()); const float q[10] = {.2f, 1.f, ent, entPick, lr, lrTop, kl, goMax, m, sd}; for (int i = 0; i < 10; i++) card.f(32 + i) = q[i]; card.f(44) = w[0].dare; card.h[15] = check; card.ask();
    if (check) { learn::Hyper h{.2f, 1.f, ent, gamma, lam, 0, learn::PPO, entPick}; for (auto &x : w) x.shuffle(); pool->run(parts, [&](int i) { w[i].gradient(p.data(), 0, 1, m, sd, h, (float)n); }); std::vector<double> g(p.size(), 0); for (auto &x : w) for (size_t i = 0; i < g.size(); i++) g[i] += x.grad[i]; double e = 0, s = 0, big = 0; const float *c = card.at(0); for (size_t i = 0; i < g.size(); i++) e += (g[i] - c[i]) * (g[i] - c[i]), s += g[i] * g[i], big = fmax(big, fabs(g[i] - c[i])); printf("gradient of processor and graphics card: length %.5f, difference %.7f (%.4f %%), largest %.7f\n", sqrt(s), sqrt(e), 100 * sqrt(e / s), big); fflush(stdout); check = false; return cardStep(vl); }
    memcpy(p.data(), card.at(0), 4 * p.size()); lr = card.f(36); vl = card.f(43); tl += now() - t; return card.f(42); }
  void average() { if (avg.empty()) avg = p; float k = fminf(ema, (1.f + it) / (10.f + it)); for (size_t i = 0; i < p.size(); i++) avg[i] = avg[i] * k + p[i] * (1 - k); }
  void save(const char *f) { const std::vector<float> &q = avg.empty() ? p : avg; FILE *o = fopen(f, "wb"); Header h{{'T', 'G', 'P', '2'}, NO, NA, h1, h2, (int)q.size(), 20 + head, it, steps, NC, c1, c2, learn::PPO}; fwrite(&h, sizeof h, 1, o); std::vector<float> a(NC), b(NC); for (int i = 0; i < NC; i++) a[i] = om[i], b[i] = 1 / sqrt(ov[i] + 1e-4); fwrite(a.data(), 4, NC, o); fwrite(b.data(), 4, NC, o); fwrite(q.data(), 4, q.size(), o); fclose(o); }
  // a policy with fewer inputs (the brain of the car) gets the new ones with the weight 0: it does the same as before to the last bit
  void load(const char *f) { auto b = file(f); Header h; memcpy(&h, b.data(), sizeof h); const int no = h.obs, nc = h.nc, more = NO - no; if (memcmp(h.magic, "TGP2", 4) || h.act != NA || nc - no != NC - NO || (more && more != look::ND)) { printf("policy does not fit\n"); exit(1); } h1 = h.h1; h2 = h.h2; c1 = h.c1; c2 = h.c2; head = h.task - 20; const float *q = (const float *)(b.data() + sizeof h), *w = q + 2 * nc; om.resize(NC); ov.resize(NC); on = 4e6;
    auto old = [&](int i) { return i < no ? i : i < NO ? -1 : i - more; }; for (int i = 0; i < NC; i++) { int j = old(i); om[i] = j < 0 ? 0 : q[j]; ov[i] = j < 0 ? 1 : 1. / (q[nc + j] * (double)q[nc + j]) - 1e-4; } if (!more) { p.assign(w, w + h.nparam); return; }
    p.clear(); auto first = [&](int rows, int now, int was) { for (int r = 0; r < rows; r++, w += was) for (int i = 0; i < now; i++) { int j = old(i); p.push_back(j < 0 ? 0.f : w[j]); } }; auto rest = [&](size_t n) { p.insert(p.end(), w, w + n); w += n; }; first(h1, NO, no); rest(h1 + h2 * (h1 + 1) + NA * (h2 + 1)); first(c1, NC, nc); rest(c1 + c2 * (c1 + 1) + c2 + 1 + NA); if ((int)p.size() != Work::params(h1, h2, c1, c2)) { printf("policy has another size than expected\n"); exit(1); } }
};
enum { NS = Trainer::NS, NA = Trainer::NA, PER = look::Env::PER, NZ = look::NZ, NO = Trainer::NO, NC = Trainer::NC };
static double good(const double *s) { double a = 0; int n = 0; for (int k = 0; k < look::NAVS; k++) { const double *q = s + 2 + k * PER; if (q[0] > 0) a += q[1] / q[0], n++; } return n ? 100 * a / n : 0; }
// share of the time with the eyes off the road, looks per minute, seconds per look: mean of the situations
static void eyes(const double *s, double *o) { o[0] = o[1] = o[2] = 0; int n = 0; double off = 0, gl = 0; for (int k = 0; k < look::NAVS; k++) { const double *q = s + 2 + k * PER; if (q[0] <= 0) continue; o[0] += 100 * q[6] / fmax(q[8], 1e-9); o[1] += 60 * q[7] / fmax(q[8], 1e-9); off += q[6] / q[0]; gl += q[7] / q[0]; n++; } if (n) o[0] /= n, o[1] /= n; o[2] = off / fmax(gl, 1e-9); }
static void table(const double *s) { double e[3]; eyes(s, e); printf("right %.1f %%  eyes off the road %.1f %%  looks per minute %.1f  seconds per look %.2f  (mean of the situations)\n", good(s), e[0], e[1], e[2]); for (int k = 0; k < look::NAVS; k++) { const double *q = s + 2 + k * PER; if (!q[0]) continue; double n = q[0] / 100; printf("%-8s tries %5.0f right %5.1f crash %4.1f cut %4.1f red %4.1f never %4.1f | off %4.1f %% looks %.2f of %.2f s |", NAV[k], q[0], q[1] / n, q[2] / n, q[3] / n, q[4] / n, q[5] / n, 100 * q[6] / fmax(1e-9, q[8]), q[7] / q[0], q[6] / fmax(1e-9, q[7])); for (int i = 0; i < NZ; i++) printf(" %s %.0f/%.0f", PLACE[i], q[9 + i] / n, q[9 + NZ + i] / n); printf("\n"); } }
static void drive(const look::Tables &tb, look::World &w, const float *a, float yaw, int &e) { float h[3], cut, r; w.decide(tb, a); for (int i = 0; i < 5; i++) { w.neck(yaw); w.hands(tb, h); w.tick(tb, h[0], h[1], h[2]); } w.others(tb, cut); w.judge(tb, cut, r, e); }
int main(int c, char **v) {
  if (c < 3) { printf("tanitlook train|eval file [key=value]\n"); return 1; } std::map<std::string, std::string> a; for (int i = 3; i < c; i++) { std::string s = v[i]; size_t k = s.find('='); if (k != std::string::npos) a[s.substr(0, k)] = s.substr(k + 1); } auto g = [&](const char *k, double d) { return a.count(k) ? atof(a[k].c_str()) : d; }; auto hd = [&] { return !a.count("head") ? -1 : a["head"] == "fixed" ? look::FIXED : a["head"] == "scan" ? look::SCAN : a["head"] == "knows" ? look::KNOWS : a["head"] == "school" ? look::SCHOOL : look::FREE; };
  Trainer t; fullSpeed(); std::string mode = v[1]; t.threads = g("threads", 8); t.seed = g("seed", 1);
#ifdef HALL5
  look::ASIDE = (float)g("aside", look::ASIDE); look::SHARPEST = (float)g("sharp", look::SHARPEST); look::COVERED = (int)g("cover", 0);      // cover: mirrors that are covered in a test (bits); sharp: how much finer the detector sees the mirrors of a truck; 1: as in the car of hall 4
#endif
  static look::Env E; memset(&E, 0, sizeof E); E.only = E.onlyRule = E.onlySky = -1; E.init(); std::mutex mu;
#ifdef HALL5
  VEH = g("veh", 0); int vlo = g("vlo", a.count("veh") ? VEH : 0), vhi = g("vhi", a.count("veh") ? VEH : look::FAMILY - 1); auto fleet_ = [&](int lo, int hi, float edge) { for (auto *e : t.E) e->vlo = lo, e->vhi = hi, e->edge = edge; }; E.vlo = VLO = vlo; E.vhi = VHI = g("morph", 0) > 0 ? vlo : vhi;
  if (mode == "fleet") { for (int k = 0; k < look::VEHICLES; k++) { const look::Veh &q = look::fleet().v[k]; const look::Tables &b = look::fleet().tb[k]; printf("%2d lam %5.2f length %5.2f width %.2f wheelbase %.2f trailer %.2f | start %.2f m/s2 brake %.2f delay %.2f s | eye %.2f m, mirrors %d%d%d%d%d%d | right turn: cycle path %.1f to %.1f m, people %.1f to %.1f m\n", k, q.lam, q.HL + q.HR, 2 * q.HW, q.AXLE, q.LT, q.A0, q.BMAX, q.LAGB, q.EYE[2], q.has[0], q.has[1], q.has[2], q.has[3], q.has[4], q.has[5], b.in[0][0], b.out[0][0], b.in[0][1], b.out[0][1]); } return 0; }
#endif
  const int only = g("only", -1), sky = g("sky", -1);
  if (mode == "widen") { t.load(a["from"].c_str()); t.save(v[2]); printf("%d inputs\n", (int)NO); return 0; }      // writes a policy with the inputs of this program; what it does stays the same
  // yardsticks. Every one gets the same situations
  if (mode == "blind" || mode == "oracle" || mode == "rules") { double s[NS + 4] = {}; Pool P(t.threads); const int N = g("n", 16); const float m1 = g("m1", .3), old = g("old", 1.8); const bool all = g("knows", 0) > 0;
    P.run(256, [&](int b) { double z[NS + 4] = {}; for (int n = 0; n < N; n++) { static thread_local look::World q; memset(&q, 0, sizeof q); q.r.s = 99991u + 7919u * (b * 64 + n); q.knows = all ? 3 : 0; mount(q); q.reset(E.tb, only, -1, sky); float o[NO]; float tg = -1; for (int e = 0, k = 0; !e; k++) { float A[NA] = {-1.5f}; float yaw = 0;
          if (mode == "blind") A[0] = q.nav == look::FOLLOW ? -1.5f : 1.5f;
          else if (mode == "oracle") { if (q.nav != look::FOLLOW && !q.go && q.ask() && k % 3 == 0) { static thread_local look::World d; d = q; float B[NA] = {1.5f}; int f = 0; while (!f && d.t < q.t + patience(q)) drive(E.tb, d, B, 0, f); if (d.done && !d.why) tg = q.t; } A[0] = tg >= 0 ? 1.5f : -1.5f; }
          else { q.own(E.tb, o); const float *m = o + look::NP, *T = m + look::RS * look::RF; yaw = q.school(); auto ago = [&](int i) { return q.t - q.zt[i]; }; bool ok = true; const int nv = q.nav; if (nv == look::LEFT || nv == look::MERGE) ok = T[0] > 0 && ago(1) < old && ago(0) < 2 * old; else if (nv == look::RIGHT) ok = T[1] > 0 && ago(4) < old && ago(5) < 2 * old; else if (nv == look::CROSS) { bool free = q.signV < -.5f && q.t - q.signT < 4; ok = free || (q.signV < .9f && T[1] > m1 && (q.signV == .3f || T[0] > m1) && ago(0) < 1.4f * old && ago(5) < 1.4f * old && q.line - q.x < 14); } else if (nv == look::TURN) ok = T[1] > m1 && T[2] > m1 && ago(4) < old && q.line - q.x < 13; else if (nv == look::TURNL) ok = T[2] > m1 && q.line - q.x < 14; else if (nv == look::ZEBRA) ok = T[2] > m1 && q.line - q.x < 16; else if (nv == look::PASS) ok = T[2] > m1 && T[0] > 0 && ago(1) < old && q.line - q.x < 12; else if (nv == look::ROUND) ok = T[0] > m1 && q.line - q.x < 9; else ok = m[24 * look::RF] > 0 && T[1] > 0 && ago(4) < 2.5f * old;
            if (ok) A[0] = 1.5f; const float *f = m; if (f[0] && f[2] < 0 && f[3] < .6f) A[1] = .5f;
#ifdef HALL5
            // creep=1: after the decision, too, this driver of a long vehicle looks into the right mirror, and stops before the cycle path when somebody comes
            if (g("creep", 0) > 0 && nv == look::TURN && q.go && !q.done && q.sp < q.s0 + q.mine(E.tb).in[0][0] - 1.f) { const int k = (int)(q.t / .8f) % 3; yaw = k == 2 ? q.PLACE[look::ROAD] : k ? q.PLACE[5] : q.PLACE[4]; A[1] = T[1] < m1 ? 1.f : 0.f; }
#endif
            }
          drive(E.tb, q, A, yaw, e); }
#ifdef HALL5
          if (g("show", 0) > 0 && q.why == 1) { int bi = 0, body = 0; float bd = 1e9f, bx = 0, by = 0; for (int i = 0; i < look::NV; i++) if (q.c[i].on) for (int b = 0; b < q.bodies(); b++) { const look::Pose o = q.pose(b); const float dx = q.c[i].x - o.x, dy = q.c[i].y - o.y, lx = dx * o.c + dy * o.s, ly = -dx * o.s + dy * o.c, ex = fmaxf(fabsf(lx) - o.hl, 0), ey = fmaxf(fabsf(ly) - q.HW, 0), d = ex * ex + ey * ey; if (d < bd) bd = d, bi = i, body = b, bx = lx, by = ly; }
            const look::Car &k = q.c[bi]; bool kn = false; for (auto &m : q.mem) if (m.on && m.hits > 1 && (m.x - k.x) * (m.x - k.x) + (m.y - k.y) * (m.y - k.y) < 16) kn = true; std::lock_guard<std::mutex> l(mu); printf("CRASH %s kind %s body %d at %.1f %.1f (half length %.1f) | %.1f s after go, way %.1f m, v %.1f, angle %.0f | its v %.1f of %.1f, brakes %d, known now %d\n", NAV[q.nav], KIND[k.kind], body, bx, by, q.pose(body).hl, q.t - q.m0, q.sp - q.s0, q.v, q.gam * 57.3f, k.v, k.v0, k.brake, kn); }
#endif
          look::Env::tally(q, z + 2 + q.nav * PER); } std::lock_guard<std::mutex> l(mu); for (int i = 0; i < NS; i++) s[i] += z[i]; });
    printf("%s: ", mode.c_str()); table(s); return 0; }
  // who was hit, and did the robot know about it when it decided
  if (mode == "why") { t.load(v[2]); int head = hd() >= 0 ? hd() : t.head, N = g("n", 4096); E.head = head; Mlp pi{NO, t.h1, t.h2, NA}; double cnt[look::NAVS][look::KINDS][5] = {}, tot[look::NAVS] = {}; Pool P(t.threads); P.run(64, [&](int b) { static thread_local look::World w; memset(&w, 0, sizeof w); w.r.s = 777 + b * 7919; vf o[NO], y[NA], z1[512], a1[512], z2[512], a2[512]; for (int n = 0; n < N / 64; n++) { w.knows = head == look::KNOWS ? 3 : 0; mount(w); w.reset(E.tb, only, g("rule", -1), sky); look::Mem known[look::MT] = {}; float kx = 0, ky = 0, tk = 0; (void)kx; (void)ky; int e = 0; look::Car was[look::NV]; memcpy(was, w.c, sizeof was); for (; !e;) { float q[NO]; w.own(E.tb, q); for (int i = 0; i < NO; i++) o[i] = vclamp((vf)(float)((q[i] - t.om[i]) / sqrt(t.ov[i] + 1e-4)), (vf)-6.f, (vf)6.f); pi.forward(t.p.data(), o, 1, z1, a1, z2, a2, y, 1); float A[NA]; for (int i = 0; i < NA; i++) A[i] = y[i][0]; if (!w.go || w.open()) { memcpy(known, w.mem, sizeof known); memcpy(was, w.c, sizeof was); tk = w.t; } drive(E.tb, w, A, E.headTo(w), e); }
          std::lock_guard<std::mutex> l(mu); tot[w.nav]++; if (w.why == 1 || w.why == 2) { float bd = 1e9f; int bi = 0; for (int i = 0; i < look::NV; i++) if (w.c[i].on) { float dx = w.c[i].x - w.x, dy = w.c[i].y - w.y, d = dx * dx + dy * dy; if (d < bd) bd = d, bi = i; } const look::Car &k = was[bi]; bool kn = false; for (auto &m : known) if (m.on && m.hits > 1 && tk - m.t < 4) { float dx = m.x - k.x, dy = m.y - k.y; if (dx * dx + dy * dy < 25) kn = true; } double *q = cnt[w.nav][w.c[bi].kind]; q[0]++; q[1] += kn; q[2] += w.go == 0; q[3] += k.y > w.y; q[4] += w.why == 1; } } });
    for (int k = 0; k < look::NAVS; k++) for (int j = 1; j < look::KINDS; j++) if (cnt[k][j][0] > .002 * tot[k] && tot[k]) { double *q = cnt[k][j], n = q[0]; printf("%-8s %-9s %4.1f %% of the tries | known at the decision %3.0f %%, robot had not gone yet %3.0f %%, came from the left %3.0f %%, contact %3.0f %%\n", NAV[k], KIND[j], 100 * n / tot[k], 100 * q[1] / n, 100 * q[2] / n, 100 * q[3] / n, 100 * q[4] / n); } return 0; }
  // does the number "how much room" say the truth? Goes at a random moment with full knowledge and compares the number at this moment with the result
  if (mode == "room") { const int N = g("n", 60); static double q[look::NAVS][3][13][3]; Pool P(t.threads); P.run(256, [&](int b) { for (int n = 0; n < N; n++) { static thread_local look::World w; memset(&w, 0, sizeof w); w.r.s = 4242u + 7919u * (b * 64 + n); w.knows = 3; mount(w); w.reset(E.tb, only, -1, sky); if (w.free_()) continue; const float t0 = w.r.r(0, 14); int e = 0; float A[NA] = {-1.5f}, o[NO]; for (; !e && w.t < t0;) drive(E.tb, w, A, 0, e); if (e || w.go || !w.ask() || w.rule == look::RED) continue; w.own(E.tb, o); const float *T = o + look::NP + look::RS * look::RF; float T3[3] = {T[0], T[1], T[2]}; A[0] = 1.5f; for (; !e;) drive(E.tb, w, A, 0, e); std::lock_guard<std::mutex> l(mu); for (int i = 0; i < 3; i++) { float m = 9; for (int j = 0; j < 3; j++) if (j != i) m = fminf(m, T3[j]); if (m < .8f) continue; int k = (int)fminf(12, fmaxf(0, (T3[i] + 1) * 4)); q[w.nav][i][k][0]++; q[w.nav][i][k][1] += w.why == 0; q[w.nav][i][k][2] += w.why == 2; } } });
    for (int k = 0; k < look::NAVS; k++) for (int i = 0; i < 3; i++) { double n = 0; for (int j = 0; j < 12; j++) n += q[k][i][j][0]; if (n < 20) continue; printf("%-8s %-6s", NAV[k], i == 0 ? "left" : i == 1 ? "right" : "ahead"); for (int j = 0; j < 13; j++) printf(" %5.2f:%3.0f%%(%.0f)", j / 4. - 1, 100 * q[k][i][j][1] / fmax(1, q[k][i][j][0]), q[k][i][j][0]); printf("\n"); } return 0; }
  // compares the gradient with small steps in single parameters
  if (mode == "check") { t.envs = 176; t.T = 32;
#ifdef HALL5
    if (a.count("resume")) t.load(a["resume"].c_str());
#endif
    t.setup(); t.stats(false);
#ifdef HALL5
    if (g("anchor", 0) > 0) t.teach(a["resume"].c_str(), (float)g("anchor", 0));
#endif
    double s[NS + 4] = {}; t.collect(s); auto &x = t.w[0]; x.gae(.99f, .95f); x.shuffle(); int n = x.nb * x.T * W; learn::Hyper h{.2f, 0.f, 0.f, .99f, .95f, 0, learn::PPO, 0.f}; std::vector<float> q = t.p; uint32_t rs = t.seed * 77 + 5; auto r = [&] { rs ^= rs << 13; rs ^= rs >> 17; rs ^= rs << 5; return (rs >> 8) / 16777216.f; }; for (int i = 0; i < x.np; i++) q[i] += .02f * (r() - .5f);
    auto loss = [&] { x.gradient(q.data(), 0, 1, 0, 1, h, (float)n); return x.pl; }; loss(); std::vector<float> G(x.grad, x.grad + x.nparam); int last = x.np - NA; for (int k = 0; k < 14; k++) { int i = k < 7 ? last + k : (int)(r() * x.np); float o = q[i], d = .01f; q[i] = o + d; double a_ = loss(); q[i] = o - d; double b_ = loss(); q[i] = o; printf("%s %6d: gradient %+.6f  small step %+.6f\n", k < 7 ? "offset of action" : "parameter       ", k < 7 ? k : i, G[i], (a_ - b_) / (2 * d)); } return 0; }
  look::ERRORS = g("errors", 1);
  if (mode == "eval") { t.load(v[2]); if (hd() >= 0) t.head = hd(); t.envs = g("envs", 4096); t.T = 1; t.seed = g("seed", 999); t.only = only; t.rule = g("rule", -1); t.sky = sky; for (int i = (int)t.p.size() - NA; i < (int)t.p.size(); i++) t.p[i] = -9; t.setup();
#ifdef HALL5
    fleet_(vlo, vhi, 0);
#endif
    t.stats(false); int tries = g("tries", 2); std::vector<int> n(t.envs, 0); double s[NS + 4] = {}; int nb = t.w[0].nb;
    // a robot whose tries are used up does not count any more
#ifdef HALL5
    const int LONG = 600; auto left = [&] { for (int q : n) if (q < tries) return true; return false; };      // a truck may need 58 s for a situation. With a shorter limit the longest tries, most of them failed ones, would not be counted
#else
    const int LONG = 260; auto left = [] { return true; };
#endif
    for (int k = 0; k < LONG * tries + 10 && (k % 50 || left()); k++) { t.pool->run(t.parts, [&](int i) { memset(t.w[i].st, 0, sizeof t.w[i].st); for (int b = 0; b < nb; b++) { auto &B = t.w[i].B[b]; vf raw[NC], o[NC], y[NA], z1[512], a1[512], z2[512], a2[512], r; vi d, x; t.E[i]->observe(B, raw); t.w[i].norm(t.w[i], raw, o); t.w[i].pi.forward(t.p.data(), o, 1, z1, a1, z2, a2, y, 1); t.E[i]->step(B, y, r, d, x); vi en = d | x; if (any(en)) { vi use = en; for (int l = 0; l < W; l++) if (en[l]) { int &q = n[(i * nb + b) * W + l]; if (q >= tries) use[l] = 0; q++; } t.E[i]->log(B, use, d, t.w[i].st); t.E[i]->reset(B, en, false); } } }); for (auto &x : t.w) for (int j = 0; j < NS; j++) s[j] += x.st[j]; }
    if (a.count("json")) { double e[3]; eyes(s, e); FILE *f = fopen(a["json"].c_str(), "w"); fprintf(f, "{\"right\":%.3f,\"off\":%.3f,\"looks\":%.3f,\"length\":%.3f,\"per\":[", good(s), e[0], e[1], e[2]); for (int k = 0; k < look::NAVS; k++) { fprintf(f, "%s[", k ? "," : ""); for (int j = 0; j < PER; j++) fprintf(f, "%s%.3f", j ? "," : "", s[2 + k * PER + j]); fprintf(f, "]"); } fprintf(f, "]}\n"); fclose(f); }
    table(s); return 0; }
  // practice for hands and feet: what wheel and pedals have to do in this traffic. Same file format as the recorded drives of TaniWorld (25 Hz: wheel, throttle, brake, speed), which are put in front
  if (mode == "drives") { t.load(a["policy"].c_str()); t.envs = g("n", 256); t.parts = (t.envs + W - 1) / W; t.T = 1; t.seed = g("seed", 5); for (int i = (int)t.p.size() - NA; i < (int)t.p.size(); i++) t.p[i] = -9; t.setup();
#ifdef HALL5
    fleet_(vlo, vhi, 0);
#endif
    t.stats(false); const int L = 1500; std::vector<int16_t> d((size_t)t.envs * L * 4); auto old = a.count("add") ? file(a["add"].c_str()) : std::vector<uint8_t>(); auto q16 = [](float v, float k) { v *= k; return (int16_t)(v < -32767 ? -32767 : v > 32767 ? 32767 : v); };
    t.pool->run(t.parts, [&](int i) { auto &B = t.w[i].B[0]; look::Env &E = *t.E[i]; int n[W] = {}; for (int s = 0; n[0] < L; s++) { vf raw[NC], o[NC], y[NA], z1[512], a1[512], z2[512], a2[512]; E.observe(B, raw); t.w[i].norm(t.w[i], raw, o); t.w[i].pi.forward(t.p.data(), o, 1, z1, a1, z2, a2, y, 1);
      for (int l = 0; l < W; l++) { look::World &w = B.w[l]; float q[NA], cut, r, h[3], v[3]; for (int k = 0; k < NA; k++) q[k] = y[k][l]; int e; w.decide(E.tb, q); for (int k = 0; k < 5; k++) { w.neck(E.headTo(w)); w.want(E.tb, 0, v); if ((s * 5 + k) % 2 == 0 && n[l] < L) { int16_t *p = &d[((size_t)(i * W + l) * L + n[l]++) * 4]; p[0] = q16(v[0], 8192); p[1] = q16(v[1], 32767); p[2] = q16(v[2], 32767); p[3] = q16(w.v, 256); } w.hands(E.tb, h); w.tick(E.tb, h[0], h[1], h[2]); } w.others(E.tb, cut); w.judge(E.tb, cut, r, e); if (e) w.reset(E.tb); } } });
    int m = 0; const int16_t *od = nullptr; if (old.size()) { const int32_t *h = (const int32_t *)old.data(); m = h[4]; od = (const int16_t *)(h + 8); } int32_t h[8] = {0x31444754, m + t.envs, L, 25, m + t.envs, 0, 0, 0}; FILE *f = fopen(v[2], "wb"); fwrite(h, 4, 8, f); if (m) fwrite(od, 8, (size_t)m * L, f); fwrite(d.data(), 2, d.size(), f); fclose(f); double br = 0, bo = 0, wm = 0; for (size_t i = 0; i < d.size(); i += 4) br += d[i + 2] > 300, bo += d[i + 2] > 300 && d[i + 1] > 300, wm = fmax(wm, abs(d[i])); printf("%d new drives of 60 s and %d of TaniWorld; braking %.1f %% of the time, both pedals %.2f %%, wheel up to %.0f deg\n", t.envs, m, 100 * br / (d.size() / 4), 100 * bo / (d.size() / 4), wm / 8192 * 57.3); return 0; }
  if (a.count("resume")) t.load(a["resume"].c_str()); if (hd() >= 0) t.head = hd(); t.only = only; t.sky = sky; t.parts = g("parts", 22); t.envs = g("envs", t.envs); t.T = g("steps", t.T); t.epochs = g("epochs", t.epochs); t.mb = g("mb", 8); t.lr = g("lr", 5e-4); t.h1 = g("h1", t.h1); t.h2 = g("h2", t.h2); t.c1 = g("c1", t.c1); t.c2 = g("c2", t.c2); t.std0 = g("std", .6); t.kl = g("kl", .015); t.ent = g("ent", .002); t.lam = g("lam", .95); t.goMax = logf(g("gomax", .4)); t.pick = g("pick", .01) > 0;      // gomax: most trying out for "go"
  if (a.count("gpu")) t.gpu = a["gpu"]; t.check = g("check", 0) > 0; t.gamma = g("gamma", .99); t.setup(); t.stats(false);
#ifdef HALL5
  if (a.count("restd")) for (int i = 0; i < 2; i++) t.p[t.p.size() - NA + i] = logf(g("restd", .3));      // the brain of the car has almost stopped trying things out; a new vehicle needs it again
  // hold: during the first millions of decisions only the critic learns. It comes from the car and judges a new vehicle wrongly at first; a driver who listens to it unlearns
  // The frontier: the vehicle that is trained most now. It moves on when "pass" of the last tries with it were right, at the latest when "late" of the training has gone evenly. The other tries are spread over all vehicles behind it, so nothing is forgotten
  t.still = g("still", a.count("resume") ? 1 : 0) > 0; if (g("anchor", 0) > 0) t.teach(a.count("teach") ? a["teach"].c_str() : a["resume"].c_str(), (float)g("anchor", 0));      // anchor: weight of the distance to the brain of the car, see learn.h
  const bool morph = g("morph", 0) > 0; const double pass = g("pass", .82), late = g("late", .6), edge = g("edge", .5); int front = morph ? vlo : vhi; double vt[look::VEHICLES] = {}, vr[look::VEHICLES] = {}, since = 0; const double hold = g("hold", 0) * 1e6; if (morph) fleet_(vlo, vlo, 0); else fleet_(vlo, vhi, vhi > vlo ? edge : 0);
#endif
  const double ease = g("ease", 0), fine0 = g("fine0", 3), fine1 = g("fine", 4);      // fine: price of a mistake; it grows, so that the drivers first dare something and then learn to be careful
  // price: what one second with the eyes off the road costs. It begins only after the robots have learned to drive (price0) and grows until price1. How far it can go without losing safety: docs/notes-117/gym.md
  const double price = g("price", 0), price0 = g("price0", .35), price1 = g("price1", .7);
  const double million = g("million", 0);      // length of the training in millions of decisions instead of seconds: fair when the PC does other things at the same time
  // The trying out becomes calmer from calm0 to calm1 of the training. It has to begin early: while the eyes jump around by chance, they check every side for free, and the brain never learns to want it. When the noise then stops late and suddenly, the looks are gone (docs/notes-116/gym.md)
  // lrend: highest learning rate at the end. The mean change per step (KL) looks harmless while one big step wipes out a skill that is needed only in a few moments, such as looking left when giving way. A falling limit prevents this
  // pick: how much the choice of the place to look at stays open (weight of its entropy), at the beginning and at the end
  // coach: this share of the robots is told about everybody around them at the beginning (none any more at coachend). So the brain first learns to judge gaps, then to get this knowledge with its own eyes
  const double coach = g("coach", 0), coachEnd = g("coachend", .5), lrTop = g("lrtop", 2e-3);
  // wander: the eyes of this share of the robots jump by chance at the beginning (none any more at wanderend). Without them the eyes of all robots soon stay on the road, and the brain never learns what a look into a mirror is worth
  const double wander = g("wander", 0), wanderEnd = g("wanderend", .6);
  // dare: this share of the free robots' looks goes to a place chosen blindly, until dare0 of the training, then falling to none at dareend
  const double dare = g("dare", 0), dare0 = g("dare0", .5), dareEnd = g("dareend", .75);
  // shape, know: extra credit for noticing road users that are near (World::unknown), and for a right idea of the free room (World::wrongIdea); both fall to nothing until shapeend
  const double shape = g("shape", 0), know = g("know", 0), shapeEnd = g("shapeend", .8);
  const double lrEnd = g("lrend", 1e-4), pick0 = g("pick", .01), pick1 = g("pickend", .0005), calm0 = g("calm0", .15), calm1 = g("calm1", .8), calmtop = g("calmtop", .8);
  double budget = g("seconds", 300), stdend = g("stdend", .15), snap = g("snap", 0), next = snap, every = g("print", 15), np = 0; FILE *lf = a.count("log") ? fopen(a["log"].c_str(), "w") : nullptr; printf("%d robots, %d threads, policy %d-%d-%d-%d, %d parameters, %.0f MB\n", t.envs, t.threads, NO, t.h1, t.h2, NA, (int)t.p.size(), t.bytes / 1048576.); const float kl0 = t.kl; double t0 = now(), s[NS + 4] = {};
  // focus: share of the tries that go to the weak situations. Chance of a situation: its share of tries that went wrong lately (it is never quite 0)
  const double focus = g("focus", 0); double tried[look::NAVS] = {}, went[look::NAVS] = {}, had[NS + 4] = {};
  for (t.it = 1;; t.it++) { if (focus > 0) { double q[look::NAVS], sum = 0; for (int k = 0; k < look::NAVS; k++) { q[k] = tried[k] > 50 ? .02 + 1 - went[k] / tried[k] : 1; sum += q[k]; } double at = 0; for (int k = 0; k < look::NAVS; k++) { at += q[k] / sum; for (auto *e : t.E) e->odds[k] = (float)at; } for (auto *e : t.E) e->focus = (float)focus; }
    double el = now() - t0, part = million > 0 ? t.steps / (million * 1e6) : el / budget, vl; if (part >= 1) break; t.kl = kl0 * (part < .6 ? 1.f : (float)(1 - (part - .6) * 1.5)); for (auto *e : t.E) e->ease = ease * fmax(0, 1 - part / .5), e->shape = (float)(shape * fmin(1, fmax(0, (shapeEnd - part) / (.4 * shapeEnd)))), e->know = (float)(know * fmin(1, fmax(0, (shapeEnd - part) / (.4 * shapeEnd)))),  e->effort = g("effort", .001), e->lasting = g("lasting", 0), e->fine = fine0 + (fine1 - fine0) * fmin(1, fmax(0, part - .5) / .4), e->price = price * fmin(1, fmax(0, part - price0) / (price1 - price0)); t.entPick = pick0 > 0 ? (float)exp(log(pick0) + (log(pick1) - log(pick0)) * fmin(1, fmax(0, part - calm0) / (calm1 - calm0))) : 0.f; { int told = (int)(coach * t.parts * fmin(1, fmax(0, 2 * (1 - part / coachEnd))) + .5); int lost = told + (int)(wander * t.parts * fmin(1, fmax(0, 2 * (1 - part / wanderEnd))) + .5); if (t.head == look::FREE) for (int i = 0; i < t.parts; i++) t.E[i]->head = i < told ? (int)look::KNOWS : i < lost && i < t.parts - 1 ? (int)look::WANDER : (int)look::FREE, t.E[i]->quiet = i < lost; } t.lrTop = (float)(lrTop * exp(log(lrEnd / lrTop) * fmin(1, fmax(0, part - .3) / .6))); for (auto &x : t.w) x.dare = (float)(dare * fmin(1, fmax(0, (dareEnd - part) / (dareEnd - dare0)))); memcpy(had, s, sizeof s); t.collect(s);
#ifdef HALL5
    { const int o = NS - look::Env::FL; for (int k = 0; k < look::VEHICLES; k++) { const double n = s[o + 2 * k] - had[o + 2 * k]; vt[k] = vt[k] * .97 + n; vr[k] = vr[k] * .97 + s[o + 2 * k + 1] - had[o + 2 * k + 1]; if (k == front) since += n; }
      if (morph && front < vhi && ((since > 3000 && vr[front] > pass * vt[front]) || part > late * (front - vlo + 1) / (vhi - vlo))) { front++; since = 0; vt[front] = vr[front] = 0; fleet_(vlo, front, (float)edge); if (lf) fprintf(lf, "{\"front\":%d,\"steps\":%.0f}\n", front, t.steps); } }
#endif
    for (int k = 0; k < look::NAVS; k++) { int i = 2 + k * PER; tried[k] = tried[k] * .98 + s[i] - had[i]; went[k] = went[k] * .98 + s[i + 1] - had[i + 1]; }
#ifdef HALL5
    std::vector<float> keep; if (t.steps < hold) keep = t.p;
#endif
    double kl = t.gpu.size() ? t.cardStep(vl) : t.learnStep(vl);
#ifdef HALL5
    if (keep.size()) { const size_t n = Mlp{NO, t.h1, t.h2, NA}.size(); std::copy(keep.begin(), keep.begin() + n, t.p.begin()); std::copy(keep.end() - NA, keep.end(), t.p.end() - NA); }
#endif
    if (part > calm0) { float q = fminf(1, (part - calm0) / (calm1 - calm0)), top = (1 - q) * logf(calmtop) + q * logf(stdend); for (int i = (int)t.p.size() - NA; i < (int)t.p.size(); i++) t.p[i] = fminf(t.p[i], top); } t.stats(true); t.average(); el = now() - t0;
    if (snap && el >= next) { char q[600]; snprintf(q, sizeof q, "%s.%04d", v[2], (int)next); t.save(q); next += snap; }
    if (el >= np) { np += every; double e[3]; eyes(s, e); printf("%5.0f s %6.1f M steps %4.0f k/s  right %5.1f %% off %4.1f |", el, t.steps / 1e6, t.steps / el / 1e3, good(s), e[0]); for (int k = 0; k < look::NAVS; k++) { double *q = s + 2 + k * PER; printf(" %s %.0f", NAV[k], 100 * q[1] / fmax(1, q[0])); } 
#ifdef HALL5
      printf(" | vehicle %d: %.0f, car %.0f", front, 100 * vr[front] / fmax(1, vt[front]), 100 * vr[0] / fmax(1, vt[0]));
      if (lf) { fprintf(lf, "{\"steps\":%.0f,\"vehicles\":[", t.steps); for (int k = 0; k < look::VEHICLES; k++) fprintf(lf, "%s%.4f", k ? "," : "", vt[k] > 1 ? vr[k] / vt[k] : -1); fprintf(lf, "]}\n"); }
#endif
      printf(" | reward %.2f kl %.4f lr %.1e std %.2f\n", s[0] / fmax(1, s[NS + 2]), kl, t.lr, expf(t.p[t.p.size() - NA])); fflush(stdout);
      if (lf) { fprintf(lf, "{\"t\":%.1f,\"it\":%d,\"steps\":%.0f,\"right\":%.2f,\"off\":%.2f,\"looks\":%.2f,\"length\":%.3f,\"reward\":%.4f,\"nav\":[", el, t.it, t.steps, good(s), e[0], e[1], e[2], s[0] / fmax(1, s[NS + 2])); for (int k = 0; k < look::NAVS; k++) { double *q = s + 2 + k * PER, n = fmax(1, q[0]); fprintf(lf, "%s[%.0f", k ? "," : "", q[0]); for (int j = 1; j < PER; j++) fprintf(lf, ",%.4f", q[j] / n); fprintf(lf, "]"); } fprintf(lf, "]}\n"); fflush(lf); } memset(s, 0, sizeof s); } }
  if (t.card.h) t.card.h[1] = -1; t.save(v[2]); printf("done: %d iterations, %.1f M steps, %.0f s collecting, %.0f s learning\n", t.it - 1, t.steps / 1e6, t.tc, t.tl); return 0;
}
