// tanitgym: trains the drivers on the processor, without PyTorch and without a graphics card.
//   tanitgym train <model.bin> <traces.bin> <out.bin> [key=value ...]     keys: envs steps iters epochs mb lr goal threads h1 h2 std seed kl snap resume log seconds w_steer ...
//   tanitgym bench <model.bin> <traces.bin>
#include "goals.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <string>
#include <map>
#include <vector>
#include <thread>
#include <atomic>
#include <chrono>
#include <functional>
#include <immintrin.h>
#ifdef _WIN32
#include <windows.h>
#include <psapi.h>
#endif
static double now() { return std::chrono::duration<double>(std::chrono::steady_clock::now().time_since_epoch()).count(); }
static std::vector<uint8_t> file(const char *p) { FILE *f = fopen(p, "rb"); if (!f) { printf("cannot open %s\n", p); exit(1); } fseek(f, 0, SEEK_END); long n = ftell(f); rewind(f); std::vector<uint8_t> b(n); if (fread(b.data(), 1, n, f) != (size_t)n) exit(1); fclose(f); return b; }
// Windows moves programs without a window to the slow cores and a low clock. This asks for full speed.
static void fullSpeed() {
#ifdef _WIN32
  PROCESS_POWER_THROTTLING_STATE s{PROCESS_POWER_THROTTLING_CURRENT_VERSION, PROCESS_POWER_THROTTLING_EXECUTION_SPEED, 0}; SetProcessInformation(GetCurrentProcess(), ProcessPowerThrottling, &s, sizeof s);
#endif
}
// Fast and slow cores share the work: every thread takes the next portion when it is ready. The result depends on the portions, not on the threads.
struct Pool { int n, m = 0; std::vector<std::thread> t; std::atomic<int> gen{0}, left{0}, next{0}; std::atomic<bool> stop{false}; std::function<void(int)> f;
  Pool(int k) : n(k) { for (int i = 1; i < n; i++) t.emplace_back([this] { int g = 0; for (;;) { int s = 0; while (gen.load(std::memory_order_acquire) == g) { if (++s < 4000) _mm_pause(); else std::this_thread::yield(); } g++; if (stop) return; work(); left.fetch_sub(1); } }); }
  void work() { for (int k; (k = next.fetch_add(1)) < m;) f(k); }
  void run(int parts, std::function<void(int)> g) { f = std::move(g); m = parts; next = 0; left = n - 1; gen.fetch_add(1, std::memory_order_release); work(); while (left.load()) _mm_pause(); }
  ~Pool() { stop = true; gen.fetch_add(1); for (auto &x : t) x.join(); } };
static size_t peakMB() {
#ifdef _WIN32
  PROCESS_MEMORY_COUNTERS c; GetProcessMemoryInfo(GetCurrentProcess(), &c, sizeof c); return c.PeakWorkingSetSize >> 20;
#else
  return 0;
#endif
}
struct Header { char magic[4]; int obs, act, h1, h2, nparam, goal, iters; double steps; };
struct Trainer {
  std::vector<uint8_t> model, tr; int envs = 2048, T = 24, epochs = 3, mb = 4, goal = 0, threads, parts = 0, h1 = 128, h2 = 128, seed = 1; float lr = 1e-3f, std0 = .5f, kl = .012f, ent = .002f, gamma = .97f, lam = .95f; Goal G; bool test = false;
  std::vector<Env *> E; std::vector<Worker> w; std::vector<uint8_t *> mem; Pool *pool; std::vector<float> P; std::vector<double> om, ov; double on = 1; Adam ad; std::vector<float> am; size_t bytes = 0; double steps = 0; int it = 0; double tc = 0, tl = 0;
  void setup() {
    if (parts < 1) parts = threads; int blk = envs / W, nb = (blk + parts - 1) / parts; envs = nb * parts * W; w.resize(parts); E.resize(parts); mem.resize(parts); pool = new Pool(threads); size_t need = Worker::need(nb, T, h1, h2); bytes = (need + sizeof(Env)) * parts;
    const int32_t *h = (const int32_t *)tr.data(); Traces t; t.n = h[1]; t.len = h[2]; t.hz = (float)h[3]; int train = h[4]; t.first = test ? train : 0; t.count = test ? t.n - train : train; t.d = (const int16_t *)(h + 8);
    pool->run(parts, [&](int i) { mem[i] = (uint8_t *)_mm_malloc(need, 64); memset(mem[i], 0, need); E[i] = new (_mm_malloc(sizeof(Env), 64)) Env; E[i]->T = t; E[i]->G = G; E[i]->init(model.data()); w[i].init(E[i], mem[i], nb, T, h1, h2, seed * 1000 + i); });
    int n = Worker::params(h1, h2); if ((int)P.size() != n) { P.resize(n); initParams(P.data(), h1, h2, logf(std0), seed); } am.resize(2 * n); ad.init(am.data(), n); if (om.empty()) { om.assign(NOBS, 0); ov.assign(NOBS, 1); }
  }
  void stats(bool upd) { if (upd) { double n = 0; std::vector<double> s(NOBS, 0), q(NOBS, 0); for (auto &x : w) { n += x.on; for (int i = 0; i < NOBS; i++) { s[i] += x.os[i]; q[i] += x.os2[i]; } x.clearObs(); } double cap = on > 4e6 ? 4e6 : on, tot = cap + n; for (int i = 0; i < NOBS; i++) { double m = s[i] / n, v = q[i] / n - m * m, d = m - om[i]; ov[i] = (ov[i] * cap + v * n + d * d * cap * n / tot) / tot; om[i] += d * n / tot; } on = tot; }
    for (auto &x : w) for (int i = 0; i < NOBS; i++) { x.ob_m[i] = (float)om[i]; x.ob_s[i] = (float)(1 / sqrt(ov[i] + 1e-4)); } }
  Stats collect() { double t = now(); pool->run(parts, [&](int i) { w[i].st.clear(); w[i].collect(P.data(), gamma); }); tc += now() - t; Stats s; s.clear(); for (auto &x : w) s.add(x.st); steps += s.steps; return s; }
  double learn(double &vl) { double t = now(); pool->run(parts, [&](int i) { w[i].gae(gamma, lam); }); double a = 0, b = 0, n = (double)envs * T; for (auto &x : w) { a += x.as; b += x.as2; } float m = a / n, sd = 1 / sqrt(b / n - (a / n) * (a / n) + 1e-8), kk = 0; int np = P.size(); Hyper h{.2f, 1.f, ent, gamma, lam}; double kls = 0, c = 0; vl = 0;
    for (int e = 0; e < epochs; e++) { pool->run(parts, [&](int i) { w[i].shuffle(); }); for (int q = 0; q < mb; q++) { pool->run(parts, [&](int i) { w[i].gradient(P.data(), q, mb, m, sd, h, (float)(n / mb)); });
        pool->run(parts, [&](int i) { int lo = (int64_t)np * i / parts, hi = (int64_t)np * (i + 1) / parts; float *g = w[0].grad; for (int k = 1; k < parts; k++) { const float *o = w[k].grad; for (int j = lo; j < hi; j++) g[j] += o[j]; } });
        double k = 0, cn = 0, v = 0; for (auto &x : w) { k += x.kl; cn += x.cnt; v += x.vl; } k /= cn; vl += v / cn / (epochs * mb); kls += k; c++; kk = k; if (kk > kl * 2 && lr > 1e-5f) lr /= 1.5f; else if (kk < kl * .5f && lr < 3e-3f) lr *= 1.5f; ad.step(P.data(), w[0].grad, lr, 1.f, w[0].np); for (int i = np - NACT; i < np; i++) P[i] = fmaxf(-3.f, fminf(0.f, P[i])); } }
    tl += now() - t; return kls / c; }
  void save(const char *p) { FILE *f = fopen(p, "wb"); Header h{{'T', 'G', 'P', '1'}, NOBS, NACT, h1, h2, (int)P.size(), goal, it, steps}; fwrite(&h, sizeof h, 1, f); std::vector<float> a(NOBS), b(NOBS); for (int i = 0; i < NOBS; i++) { a[i] = om[i]; b[i] = 1 / sqrt(ov[i] + 1e-4); } fwrite(a.data(), 4, NOBS, f); fwrite(b.data(), 4, NOBS, f); fwrite(P.data(), 4, P.size(), f); fclose(f); }
  void load(const char *p) { auto b = file(p); Header h; memcpy(&h, b.data(), sizeof h); h1 = h.h1; h2 = h.h2; const float *f = (const float *)(b.data() + sizeof h); om.resize(NOBS); ov.resize(NOBS); for (int i = 0; i < NOBS; i++) { om[i] = f[i]; ov[i] = 1. / (f[NOBS + i] * (double)f[NOBS + i]) - 1e-4; } on = 4e6; P.assign(f + 2 * NOBS, f + 2 * NOBS + h.nparam); }
};
static double D(double x) { return x * 57.29578; }
int main(int c, char **v) {
  if (c < 4) { printf("tanitgym train|eval|bench model traces out [key=value]\n"); return 1; }
  std::map<std::string, double> a; std::string resume, logp; for (int i = 4; i < c; i++) { std::string s = v[i]; size_t k = s.find('='); if (k == std::string::npos) continue; if (s.substr(0, k) == "resume") resume = s.substr(k + 1); else if (s.substr(0, k) == "log") logp = s.substr(k + 1); else a[s.substr(0, k)] = atof(s.c_str() + k + 1); }
  auto g = [&](const char *k, double d) { return a.count(k) ? a[k] : d; };
  Trainer t; t.model = file(v[2]); t.tr = file(v[3]); int hw = std::thread::hardware_concurrency(); t.threads = g("threads", hw); t.parts = g("parts", 0); fullSpeed(); t.envs = g("envs", 4096); t.T = g("steps", 24); t.epochs = g("epochs", 3); t.mb = g("mb", 4); t.lr = g("lr", 1e-3); t.goal = g("goal", 0); t.h1 = g("h1", 128); t.h2 = g("h2", 128); t.std0 = g("std", .5); t.seed = g("seed", 1); t.kl = g("kl", .012); t.ent = g("ent", .002); t.gamma = g("gamma", .97); t.G = GOALS[t.goal];
  float *gp = (float *)&t.G; static const char *names[] = {"w_steer", "w_throttle", "w_brake", "w_grip", "w_slip", "w_rate", "w_torque", "w_speed", "w_posture", "w_foot", "w_lost", "w_both", "ampLo", "ampHi", "ffbLo", "ffbHi", "muLo", "muHi", "noise", "push", "horizon", "w_touch"}; for (int i = 0; i < 22; i++) if (a.count(names[i])) gp[i] = a[names[i]];
  std::string mode = v[1]; if (!resume.empty()) t.load(resume.c_str());
  if (mode == "eval") { t.test = g("test", 1); t.load(v[4 - 1 + 0 * 0] == v[3] ? resume.c_str() : resume.c_str()); for (int i = (int)t.P.size() - NACT; i < (int)t.P.size(); i++) t.P[i] = -9; t.G.noise = g("noise", 1); t.G.ampLo = g("ampLo", 1); t.G.ampHi = g("ampHi", 1); t.setup(); t.stats(false); Stats s; s.clear(); int n = (int)(t.G.horizon / CDT) / t.T + 1; for (int i = 0; i < n * (int)g("rounds", 2); i++) s.add(t.collect()); double e = s.eps, l = s.len; printf("episodes %.0f  lost the wheel %.2f %%  steering error %.2f deg  throttle %.3f  brake %.3f  hand slip %.1f deg  reward %.3f\n", e, 100 * s.fails / e, D(sqrt(s.e2[0] / l)), sqrt(s.e2[1] / l), sqrt(s.e2[2] / l), D(s.slip / s.steps), s.rew / s.steps); return 0; }
  if (mode == "check") {                                                  // analytic gradient against finite differences
    t.threads = 1; t.envs = 64; t.T = 8; t.setup(); t.stats(false); t.collect(); t.stats(true); t.collect(); Worker &w = t.w[0]; w.gae(t.gamma, t.lam); w.shuffle(); double n = t.envs * t.T; float m = w.as / n, sd = 1 / sqrt(w.as2 / n - m * m); Hyper h{.2f, 1.f, 0.f, t.gamma, t.lam};
    for (auto &x : t.P) x += .02f * ((rand() % 1000) / 1000.f - .5f); w.gradient(t.P.data(), 0, 1, m, sd, h, n); std::vector<float> g(w.grad, w.grad + t.P.size()); int np = t.P.size();
    for (int k = 0; k < 16; k++) { int i = k < 12 ? (int)(((long long)rand() * 32768 + rand()) % np) : np - 1 - k; float p = t.P[i], e = 3e-3f; auto L = [&] { w.gradient(t.P.data(), 0, 1, m, sd, h, n); return w.pl + w.vl / n; }; t.P[i] = p + e; double a = L(); t.P[i] = p - e; double b = L(); t.P[i] = p; printf("param %6d analytic %+.5f numeric %+.5f\n", i, g[i], (a - b) / (2 * e)); } return 0; }
  t.setup(); t.stats(false); int iters = g("iters", 300); double budget = g("seconds", 1e9), every = g("print", 10); int snap = g("snap", 0); auto shot = [&] { char q[600]; snprintf(q, sizeof q, "%s.%05d", v[4], t.it); t.save(q); }; FILE *lf = logp.empty() ? nullptr : fopen(logp.c_str(), "w");
  printf("%d robots, %d threads, %d steps, network %d-%d, %d parameters, %.1f MB for all robots and the learner, model %s\n", t.envs, t.threads, t.T, t.h1, t.h2, (int)t.P.size(), t.bytes / 1048576., mode.c_str());
  double t0 = now(); Stats acc; acc.clear(); for (t.it = 1; t.it <= iters && now() - t0 < budget; t.it++) { Stats s = t.collect(); double vl = 0, kl = 0; if (mode == "train") { kl = t.learn(vl); t.stats(true); if (snap && (t.it % snap == 0 || (t.it < snap && t.it % (snap / 4 ? snap / 4 : 1) == 0))) shot(); } acc.add(s);
    if (t.it % (int)every == 0 || t.it == iters) { double e = fmax(acc.eps, 1), l = fmax(acc.len, 1), el = now() - t0; float ls = 0; for (int i = 0; i < NACT; i++) ls += expf(t.P[t.P.size() - NACT + i]) / NACT;
      printf("%4d %6.1fs  %6.1fM steps  %7.0f steps/s  reward %.3f  steer %5.1f deg  thr %.3f  brk %.3f  slip %4.1f  lost %4.1f%%  len %3.0f  kl %.4f lr %.1e std %.2f vl %.3f | sim %.0f%% learn %.0f%%\n", t.it, el, t.steps / 1e6, t.steps / el, acc.rew / acc.steps, D(sqrt(acc.e2[0] / l)), sqrt(acc.e2[1] / l), sqrt(acc.e2[2] / l), D(acc.slip / acc.steps), 100 * acc.fails / e, l / e, kl, t.lr, ls, vl, 100 * t.tc / el, 100 * t.tl / el); fflush(stdout);
      if (lf) { fprintf(lf, "{\"it\":%d,\"s\":%.2f,\"steps\":%.0f,\"reward\":%.4f,\"steer\":%.3f,\"thr\":%.4f,\"brk\":%.4f,\"slip\":%.2f,\"lost\":%.2f,\"len\":%.0f}\n", t.it, el, t.steps, acc.rew / acc.steps, D(sqrt(acc.e2[0] / l)), sqrt(acc.e2[1] / l), sqrt(acc.e2[2] / l), D(acc.slip / acc.steps), 100 * acc.fails / e, l / e); fflush(lf); } acc.clear(); } }
  t.it--; if (mode == "train") t.save(v[4 - 1 + 1] && strchr(v[4], '=') == nullptr ? v[4] : "policy.bin"); double el = now() - t0; printf("done: %.1f s, %.1f M control steps (%.0f h of robot time), %.0f control steps/s = %.2f M physics steps/s, peak memory %zu MB\n", el, t.steps / 1e6, t.steps * CDT / 3600, t.steps / el, t.steps * SUB / el / 1e6, peakMB());
}
