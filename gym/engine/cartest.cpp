// Checks of the second model (free robot and car door) against MuJoCo. Prints one line per 20 ms: gym/model/car_compare.py reads it.
//   cartest <car.bin> <case> <seconds> <q: p3 Q4 joints43 door> [v: 50]      cartest <car.bin> speed
#include "body.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <vector>
#include <chrono>
int main(int c, char **a) {
  FILE *f = fopen(a[1], "rb"); if (!f) return 1; std::vector<uint8_t> b(1 << 20); b.resize(fread(b.data(), 1, b.size(), f)); fclose(f); static car::Model M; if (!M.load(b.data())) { printf("bad model\n"); return 1; } static car::Sim S; S.m = &M; S.h = .005f; static car::State s; static car::Ctrl u; car::Touch t;
  if (!strcmp(a[2], "speed")) { memset(&s, 0, sizeof s); s.p[2] = (vf).79f; s.Q[0] = (vf)1.f; s.latched = (vi)-1; Rng r; r.seed(3); for (int j = 6; j < M.nd; j++) { s.q[j] = r.range(-.1f, .1f); u.target[j] = s.q[j]; } auto t0 = std::chrono::steady_clock::now(); int n = 60000; for (int i = 0; i < n; i++) { S.step(s, u, t); if (i % 400 == 399) { s.p[0] = r.range(-.6f, .3f); s.p[1] = r.range(.2f, 1.f); s.p[2] = (vf).8f; for (int k = 0; k < 4; k++) s.Q[k] = (vf)(k ? 0.f : 1.f); for (int j = 0; j < M.nd; j++) s.v[j] = (vf)0.f; for (int j = 6; j < M.nd; j++) s.q[j] = r.range(-.1f, .1f); } } double e = std::chrono::duration<double>(std::chrono::steady_clock::now() - t0).count(); printf("%.0f robot steps of 5 ms per second on one thread, %.2f us for %d robots, z %.3f\n", n * (double)W / e, e / n * 1e6, W, s.p[2][0]); return 0; }
  double T = atof(a[3]); int k = 4; memset(&s, 0, sizeof s); auto nx = [&] { return k < c ? (float)atof(a[k++]) : 0.f; }; for (int i = 0; i < 3; i++) s.p[i] = (vf)nx(); for (int i = 0; i < 4; i++) s.Q[i] = (vf)nx(); for (int j = 6; j < M.nd; j++) { s.q[j] = (vf)nx(); u.target[j] = s.q[j]; } s.dq[3] = (vf)nx(); s.dv[3] = (vf)nx(); s.latched = (vi)(s.dq[3] < .001f); bool limp = !strcmp(a[2], "limp"); if (limp) for (int j = 6; j < M.nd; j++) { M.kp[j] = 0; M.kd[j] = .5f; }
  int n = (int)(T / S.h + .5); for (int i = 0; i <= n; i++) { if (i % 4 == 0) { printf("%.3f", i * S.h); for (int q = 0; q < 3; q++) printf(" %.5f", s.p[q][0]); for (int q = 0; q < 4; q++) printf(" %.5f", s.Q[q][0]); for (int j = 6; j < M.nd; j++) printf(" %.4f", s.q[j][0]); printf(" %.5f %.1f %.1f %.1f %.1f %.1f\n", s.dq[3][0], t.foot[0][0], t.foot[1][0], t.seat[0], t.ground[0], t.hard[0]); } S.step(s, u, t); }
}
