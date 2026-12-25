// One robot, the policy of halls 2 and 3, and another simulator: this program computes what the robot sees and the targets of its motors,
// gym/model/car_transfer.py moves the robot in MuJoCo. Every 20 ms: 43 joint targets and "easy" go out, the new state comes back (binary, float32).
//   cartransfer <car.bin> <plans.bin> <policy.bin> <dir: 1 enter, -1 leave> <plan 0..11> <seconds>
#include "car_env.h"
#include "nn.h"
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <io.h>
#include <fcntl.h>
#include <vector>
static std::vector<uint8_t> file(const char *n) { FILE *f = fopen(n, "rb"); if (!f) exit(2); std::vector<uint8_t> b; fseek(f, 0, SEEK_END); b.resize(ftell(f)); rewind(f); if (fread(b.data(), 1, b.size(), f) != b.size()) exit(2); fclose(f); return b; }
typedef car::Env Env; enum { NB = 3 + 4 + 43 + 6 + 43 + 2 + 1 + 2 + 2 + 2 + 4 + 2 };
static void send(const float *f, int n) { fwrite(f, 4, n, stdout); fflush(stdout); }
static void world(Env &e, Env::Block &b) {
  float o[45], i[NB]; for (int j = 0; j < 43; j++) o[j] = b.u.target[6 + j][0]; o[43] = b.easy[0]; o[44] = 0; send(o, 45); if (fread(i, 4, NB, stdin) != NB) exit(0);
  const float *p = i; auto get = [&](vf &x) { x = (vf)*p++; }; for (int k = 0; k < 3; k++) get(b.s.p[k]); for (int k = 0; k < 4; k++) get(b.s.Q[k]); for (int j = 6; j < 49; j++) get(b.s.q[j]); for (int j = 0; j < 49; j++) get(b.s.v[j]); get(b.s.dq[3]); get(b.s.dv[3]); b.s.latched = (vi)-(int)(*p++ > .5f);
  for (int k = 0; k < 2; k++) get(b.tc.foot[k]); for (int k = 0; k < 2; k++) get(b.tc.hand[k]); for (int k = 0; k < 2; k++) get(b.tc.pull[k]); get(b.tc.seat); get(b.tc.ground); get(b.tc.hard); get(b.tc.self); for (int k = 0; k < 2; k++) get(b.tc.rim[k]);
}
int main(int c, char **a) {
  if (c < 7) return 1; _setmode(_fileno(stdout), _O_BINARY); _setmode(_fileno(stdin), _O_BINARY); auto model = file(a[1]), plan = file(a[2]), pol = file(a[3]); int dir = atoi(a[4]), which = atoi(a[5]); float T = atof(a[6]);
  car::Plans P; const int32_t *h = (const int32_t *)plan.data(); P.load((const uint8_t *)h); std::vector<float> key((size_t)P.n * P.len * car::NK); Env::prepare(model.data(), P, key.data());
  static Env E; E.P = P; E.G = car::STD; E.G.noise = 0; E.G.push = 0; E.G.muLo = E.G.muHi = .9f; E.G.dfLo = E.G.dfHi = 1.f; E.G.horizon = T; E.mode = 1; E.only = dir; E.init(model.data()); static Env::Block b; memset(&b, 0, sizeof b); b.rng.seed(5); E.want = which; E.start = dir > 0 ? 0 : P.len - 1; E.reset(b, (vi)-1, true);
  E.refs(b); for (int k = 0; k < 3; k++) b.s.p[k] = b.ref[k] + (k == 2 ? .003f : 0.f); for (int k = 0; k < 4; k++) b.s.Q[k] = b.ref[3 + k]; for (int j = 0; j < 43; j++) b.s.q[6 + j] = vclamp(b.ref[7 + j], (vf)E.M.lo[6 + j], (vf)E.M.hi[6 + j]);
  E.world = world; int hd[14]; memcpy(hd, pol.data(), 56); int h1 = hd[3], h2 = hd[4]; enum { NO = Env::NO, NC = Env::NC, NA = Env::NA }; const float *m = (const float *)(pol.data() + 56), *s = m + NC, *W_ = s + NC; Mlp net{NO, h1, h2, NA}; static vf o[NC], n[NC], y[NA], z1[1024], a1[1024], z2[1024], a2[1024];
  float st[51]; for (int k = 0; k < 3; k++) st[k] = b.s.p[k][0]; for (int k = 0; k < 4; k++) st[3 + k] = b.s.Q[k][0]; for (int j = 0; j < 43; j++) st[7 + j] = b.s.q[6 + j][0]; st[50] = b.s.dq[3][0]; send(st, 51);
  for (int i = 0; i < T * 50; i++) { E.observe(b, o); for (int k = 0; k < NO; k++) n[k] = vclamp((o[k] - m[k]) * s[k], (vf)-6.f, (vf)6.f); net.forward(W_, n, 1, z1, a1, z2, a2, y, 1); vf r; vi d, x; E.step(b, y, r, d, x); if (d[0] || b.good[0]) { fprintf(stderr, "%s %.2f %.3f\n", b.good[0] ? "done" : "fail", b.t[0], b.ph[0] / (P.len - 1)); float e[45] = {}; e[44] = b.good[0] ? 1.f : 2.f; send(e, 45); return 0; } }
  fprintf(stderr, "late %.2f %.3f\n", b.t[0], b.ph[0] / (P.len - 1)); float e[45] = {}; e[44] = 3; send(e, 45); return 0;
}
