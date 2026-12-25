// developer checks: compare with MuJoCo (see gym/model/compare.py) and measure speed
#include "sim.h"
#include <stdio.h>
#include <stdlib.h>
#include <chrono>
static Model M; static Sim S; static State st[64]; static Ctrl ct; static Touch tc;
extern "C" {
__attribute__((visibility("default"))) int tg_load(const uint8_t *p, float h) { S.m = &M; S.h = h; return M.load(p); }
__attribute__((visibility("default"))) void tg_set(const float *q, const float *v, const float *dq, const float *dv) { for (int i = 0; i < M.nd; i++) { st[0].q[i] = q[i]; st[0].v[i] = v[i]; } for (int i = 0; i < 3; i++) { st[0].dq[i] = dq[i]; st[0].dv[i] = dv[i]; } }
__attribute__((visibility("default"))) void tg_get(float *q, float *v, float *dq, float *dv) { for (int i = 0; i < M.nd; i++) { q[i] = st[0].q[i][W - 1]; v[i] = st[0].v[i][W - 1]; } for (int i = 0; i < 3; i++) { dq[i] = st[0].dq[i][W - 1]; dv[i] = st[0].dv[i][W - 1]; } }
__attribute__((visibility("default"))) void tg_step(const float *target, float ffb, float mu, int n, float *touch) { for (int i = 0; i < M.nd; i++) ct.target[i] = target[i]; ct.ffb = ffb; ct.mu = mu; for (int i = 0; i < n; i++) S.step(st[0], ct, tc); touch[0] = tc.hand[0][0]; touch[1] = tc.hand[1][0]; touch[2] = tc.foot[1][0]; touch[3] = tc.foot[2][0]; touch[4] = tc.heel[0]; touch[5] = tc.rim[0][0]; touch[6] = tc.rim[1][0]; }
// mass matrix (nd x nd) and bias forces without contacts
__attribute__((visibility("default"))) void tg_dyn(float *MM, float *bias) {
  S.kinematics(st[0]); S.inertias(); for (int b = M.nb - 1; b > 0; b--) { int f = M.par[b]; for (int i = 0; i < 6; i++) { S.K[f].A[i] += S.K[b].A[i]; S.K[f].C[i] += S.K[b].C[i]; } for (int i = 0; i < 9; i++) S.K[f].B[i] += S.K[b].B[i]; S.fw[f] = S.fw[f] + S.fw[b]; S.fv[f] = S.fv[f] + S.fv[b]; }
  for (int j = 0; j < M.nd; j++) { int b = j < 6 ? 0 : j - 5; V3 Fw, Fv; Sim::mulK(S.K[b], S.Sa[j], S.Sl[j], Fw, Fv); for (int k = 0; k < M.depth[j]; k++) { int i = M.chain[j][k]; float x = (dot(S.Sa[i], Fw) + dot(S.Sl[i], Fv))[0] + (i == j ? M.arm[j] : 0); MM[j * M.nd + i] = MM[i * M.nd + j] = x; } bias[j] = -(dot(S.Sa[j], S.fw[b]) + dot(S.Sl[j], S.fv[b]))[0]; }
}
}
int main(int c, char **v) {
  FILE *f = fopen(v[1], "rb"); static uint8_t b[200000]; fread(b, 1, sizeof b, f); fclose(f); if (!tg_load(b, .005f)) return printf("bad model\n"), 1;
  float z[64] = {}, t[8]; tg_set(M.q0, z, z, z); for (int i = 0; i < 64; i++) st[i] = st[0]; tg_step(M.q0, 1.f, 1.f, 400, t); printf("wheel %.4f thr %.4f brk %.4f hands %.1f %.1f N foot %.1f %.1f heel %.1f\n", st[0].dq[0][0], st[0].dq[1][0], st[0].dq[2][0], t[0], t[1], t[2], t[3], t[4]);
  for (int i = 1; i < 64; i++) st[i] = st[0];
  auto a = std::chrono::steady_clock::now(); int n = 2000; for (int k = 0; k < n; k++) for (int i = 0; i < 64; i++) S.step(st[i], ct, tc); double s = std::chrono::duration<double>(std::chrono::steady_clock::now() - a).count();
  printf("W=%d  %.0f robot-steps/s on one core, %.2f us per robot-step, state %zu bytes per robot, work space %zu KB\n", W, n * 64. * W / s, s * 1e6 / (n * 64. * W), sizeof(State) / W, sizeof(Sim) / 1024);
}
