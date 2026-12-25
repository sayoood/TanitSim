// The gym as a library for Python and other learners (gym/python/tanitgym.py). All robots step in one call, on all threads.
#include "goals.h"
#include <atomic>
#include <functional>
#include <immintrin.h>
#include <new>
#include <string.h>
#include <thread>
#include <vector>
#define API extern "C" __declspec(dllexport)
struct Gym { Env *E; Block *B; int nb, threads; std::vector<std::thread> t; std::atomic<int> gen{0}, left{0}, next{0}; std::atomic<bool> stop{false}; std::function<void(int)> f;
  void work() { for (int b; (b = next.fetch_add(4)) < nb;) for (int i = b; i < b + 4 && i < nb; i++) f(i); }
  void run(std::function<void(int)> g) { f = std::move(g); next = 0; left = threads - 1; gen.fetch_add(1, std::memory_order_release); work(); while (left.load()) _mm_pause(); }
  void start() { for (int i = 1; i < threads; i++) t.emplace_back([this] { int g = 0; for (;;) { int s = 0; while (gen.load(std::memory_order_acquire) == g) { if (++s < 4000) _mm_pause(); else std::this_thread::yield(); } g++; if (stop) return; work(); left.fetch_sub(1); } }); } };
API int tgp_obs() { return NOBS; }
API int tgp_act() { return NACT; }
API int tgp_width() { return W; }
API void *tgp_make(const uint8_t *model, const uint8_t *traces, int envs, int threads, int goal, int test, uint32_t seed) {
  Gym *g = new Gym; g->nb = (envs + W - 1) / W; g->threads = threads > 0 ? threads : (int)std::thread::hardware_concurrency(); g->E = new (_mm_malloc(sizeof(Env), 64)) Env; memset((void *)g->E, 0, sizeof(Env)); const int32_t *h = (const int32_t *)traces; Traces T; T.n = h[1]; T.len = h[2]; T.hz = (float)h[3]; T.first = test ? h[4] : 0; T.count = test ? h[1] - h[4] : h[4]; T.d = (const int16_t *)(h + 8);
  g->E->T = T; g->E->G = GOALS[goal]; g->E->init(model); g->B = (Block *)_mm_malloc(g->nb * sizeof(Block), 64); memset((void *)g->B, 0, g->nb * sizeof(Block)); for (int i = 0; i < g->nb; i++) g->B[i].rng.seed(seed + i * 104729u); g->start(); return g; }
API float *tgp_goal(void *p) { return (float *)&((Gym *)p)->E->G; }
// every thread works with its own copy of the environment (the solver keeps scratch data in it), refreshed once per call
static Env *mine(Gym *g) { static thread_local Env *E = nullptr; static thread_local Gym *own = nullptr; static thread_local int seen = -1; int k = g->gen.load(); if (!E) E = new (_mm_malloc(sizeof(Env), 64)) Env; if (own != g || seen != k) { memcpy((void *)E, (void *)g->E, sizeof(Env)); E->sim.m = &E->M; own = g; seen = k; } return E; }
static void put(const vf *v, int n, float *o) { for (int i = 0; i < n; i++) for (int l = 0; l < W; l++) o[l * n + i] = v[i][l]; }
API void tgp_reset(void *p, float *obs) { Gym *g = (Gym *)p; g->run([=](int i) { Env *E = mine(g); vf o[NOBS]; E->reset(g->B[i], (vi)-1, true); E->refs(g->B[i]); E->observe(g->B[i], o); put(o, NOBS, obs + (size_t)i * W * NOBS); }); }
// act, obs: [envs][n]. info: [envs][8] = wheel, throttle, brake, their targets, hand slip, speed. Robots that ended start again by themselves; "last" holds their final observation.
API void tgp_step(void *p, const float *act, float *obs, float *last, float *rew, uint8_t *term, uint8_t *trunc, float *info) { Gym *g = (Gym *)p; g->run([=](int i) {
    Env *E = mine(g); Block &b = g->B[i]; vf a[NACT], o[NOBS], r; vi d, x; const float *A = act + (size_t)i * W * NACT; for (int k = 0; k < NACT; k++) for (int l = 0; l < W; l++) a[k][l] = A[l * NACT + k];
    E->step(b, a, r, d, x); size_t q = (size_t)i * W; for (int l = 0; l < W; l++) { rew[q + l] = r[l]; term[q + l] = d[l] != 0; trunc[q + l] = x[l] != 0; if (info) { float *f = info + (q + l) * 8; f[0] = b.s.dq[0][l]; for (int k = 1; k < 3; k++) f[k] = b.s.dq[k][l] / .436332f; for (int k = 0; k < 3; k++) f[3 + k] = b.ref[0][k][l]; f[6] = .5f * (fabsf(b.slip[0][l]) + fabsf(b.slip[1][l])); f[7] = b.spd[l]; } }
    vi e = d | x; if (any(e)) { if (last) { E->observe(b, o); put(o, NOBS, last + q * NOBS); } E->reset(b, e, false); E->refs(b); } E->observe(b, o); put(o, NOBS, obs + q * NOBS); }); }
API void tgp_close(void *p) { Gym *g = (Gym *)p; g->stop = true; g->gen.fetch_add(1); for (auto &t : g->t) t.join(); _mm_free(g->B); _mm_free(g->E); delete g; }
