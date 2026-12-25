// Many small traffic worlds behind a C interface for Python (investigation for hall 4).
#include "look_world.h"
#include <atomic>
#include <condition_variable>
#include <mutex>
#include <thread>
#include <vector>
#define API extern "C" __declspec(dllexport)
using namespace look;
enum { NI = 20 };
struct Pool { std::vector<std::thread> th; std::mutex m; std::condition_variable a, b; int gen = 0, left = 0, n = 0; std::atomic<int> next{0}; void (*f)(int, void *) = nullptr; void *p = nullptr; bool quit = false;
  void start(int k) { for (int i = 0; i < k; i++) th.emplace_back([this] { int g = 0; for (;;) { { std::unique_lock<std::mutex> l(m); a.wait(l, [&] { return quit || gen != g; }); if (quit) return; g = gen; } for (int i; (i = next++) < n;) f(i, p); { std::lock_guard<std::mutex> l(m); if (--left == 0) b.notify_one(); } } }); }
  void run(int k, void (*fn)(int, void *), void *q) { { std::lock_guard<std::mutex> l(m); f = fn; p = q; n = k; next = 0; left = (int)th.size(); gen++; } a.notify_all(); std::unique_lock<std::mutex> l(m); b.wait(l, [&] { return left == 0; }); }
  ~Pool() { { std::lock_guard<std::mutex> l(m); quit = true; } a.notify_all(); for (auto &t : th) t.join(); } };
struct Lib { std::vector<World> w; Pool pool; const float *act, *force; float *own, *crit, *ob, *ret, *map, *rew, *info; uint8_t *pic; int32_t *end; int only = -1; };
static void out(Lib &L, int i) { World &w = L.w[i]; if (L.own) w.own(L.own + (size_t)i * NP); if (L.crit) w.critic(L.crit + (size_t)i * NCR); if (L.map) w.map(L.map + (size_t)i * NM); const View *v[NL] = {&w.now, &w.old[0], &w.old[1]};
  if (L.ob) for (int k = 0; k < NL; k++) memcpy(L.ob + ((size_t)i * NL + k) * K * F, v[k]->ob, sizeof v[k]->ob); if (L.ret) for (int k = 0; k < NL; k++) memcpy(L.ret + ((size_t)i * NL + k) * 2 * COL * C, v[k]->ret, sizeof v[k]->ret); if (L.pic) for (int k = 0; k < NL; k++) memcpy(L.pic + ((size_t)i * NL + k) * 2 * ROW * COL, v[k]->pic, sizeof v[k]->pic); }
static const int CH = 16;
API int lw_sizes(int k) { const int s[] = {COL, ROW, NL, K, F, C, NP, NCR, NA, NI, NV, NM}; return s[k]; }
API void *lw_new(int n, int seed, int threads) { prepare(); Lib *L = new Lib; L->w.resize(n); L->own = L->crit = L->ob = L->ret = L->map = nullptr; L->pic = nullptr; L->pool.start(threads); for (int i = 0; i < n; i++) { memset((void *)&L->w[i], 0, sizeof(World)); L->w[i].r.s = 2463534242u ^ (uint32_t)(seed * 1000003u + i * 7919u + 1); for (int k = 0; k < 9; k++) L->w[i].r.next(); L->w[i].reset(); } return L; }
API void lw_free(void *p) { delete (Lib *)p; }
API void lw_only(void *p, int nav) { Lib &L = *(Lib *)p; L.only = nav; for (auto &w : L.w) w.reset(nav); }
API void lw_out(void *p, float *own, float *crit, float *ob, float *ret, uint8_t *pic, float *map) { Lib &L = *(Lib *)p; L.own = own; L.crit = crit; L.ob = ob; L.ret = ret; L.pic = pic; L.map = map; L.pool.run(((int)L.w.size() + CH - 1) / CH, [](int b, void *q) { Lib &L = *(Lib *)q; for (int i = b * CH; i < (b + 1) * CH && i < (int)L.w.size(); i++) out(L, i); }, p); }
// info of a finished try: situation, rule, why, done, time from the wish to the start, places looked at before the start (bits), time at each of six places, length
API void lw_step(void *p, const float *act, const float *force, float *rew, int32_t *end, float *info) { Lib &L = *(Lib *)p; L.act = act; L.force = force; L.rew = rew; L.end = end; L.info = info; L.pool.run(((int)L.w.size() + CH - 1) / CH, [](int b, void *q) { Lib &L = *(Lib *)q; for (int i = b * CH; i < (b + 1) * CH && i < (int)L.w.size(); i++) { World &w = L.w[i]; int rule = w.rule, e; w.step(L.act + i * NA, L.force ? L.force[i] : -9.f, L.rew[i], e); L.end[i] = e;
  if (e) { float *f = L.info + i * NI; f[0] = w.nav; f[1] = rule; f[2] = w.why; f[3] = w.done; f[4] = w.go ? w.m0 - w.cross0 : -1; f[5] = w.goMask; for (int k = 0; k < 6; k++) f[6 + k] = w.gaze[k]; f[12] = w.t; f[13] = w.x; w.reset(L.only); } out(L, i); } }, p); }
// state of one world for pictures: own car, cars, view
API int lw_state(void *p, int i, float *o) { World &w = ((Lib *)p)->w[i]; int n = 0; for (float v : {w.t, w.x, w.y, w.psi, w.v, w.yaw, (float)w.nav, (float)w.rule, (float)w.go, (float)w.done, w.line, w.laneEnd, (float)w.wall, (float)w.why}) o[n++] = v; for (int k = 0; k < NV; k++) for (float v : {(float)w.c[k].on, w.c[k].x, w.c[k].y, w.c[k].h, w.c[k].v, w.c[k].hl, w.c[k].hw, (float)w.c[k].kind, (float)w.c[k].brake}) o[n++] = v; return n; }
