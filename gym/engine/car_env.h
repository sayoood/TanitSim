// TanitRLGym halls 2 and 3: get into the car, drive it, get out again. One policy for all three.
// The robot knows where the car, the door and the seat are (no camera). A motion plan says what comes next; the policy adds corrections to the
// joint angles of the plan and has to do everything the plan does not know: balance, forces, friction, the weight of the door.
// The time of the plan is not a clock: it waits when the robot is behind, for example when the door is not open yet.
#pragma once
#include "body.h"
namespace car {
// Hall 5 (-DHALL5): the same body in other cabs. NVE numbers more tell the policy which wheel and pedals it holds; they are 0 in the car
#ifdef HALL5
enum { NVE = 10 };
#else
enum { NVE = 0 };
#endif
static constexpr float CDT = .02f; enum { SUB = 4, NK = 18, NBIN = 20, NF0 = 53,
#ifdef SERVICE
  NF = 64, NSV = 32, PARTS = 4 };
// Integration hall: more parts of the mission, each with its own plans: 2 = to the car's charging socket, open the flap, take the plug, push it in; 3 = watch until the battery is full, stop, pull it out, put it back, shut the flap.
// A plan state has 11 more numbers: [53] flap angle, [54..56] place and [57..60] turn of the plug, [61] where the plug is (0 holder, 1 hand, 2 socket and locked, 3 socket and free), [62] speed of the plan, [63] what it waits for (1 battery full, 2 a finger on the display)
enum { FLAPQ = 53, PLUGP = 54, PLUGQ = 57, PLUGW = 61, PACE = 62, GATE = 63 };
static constexpr float CHARGE = .10f, SOC0 = .20f;                            // time lapse: 10 % of the battery per second. A real car needs about 20 minutes for the same
#else
  NF = 53, NSV = 0, PARTS = 2 };
#endif
struct Weights { float pose, base, ori, feet, hands, chest, door, latch, grip, prog, rate, tau, limit, self, hard, slip, speed, fail; float noise, push, muLo, muHi, dfLo, dfHi, horizon, leave, drive, chain, calm, fine, serve = 0, finish = .5f, flapw = .7f, plugw = 1.f; };      // serve: share of tries of the service parts (integration hall), finish: share of part 3 among them      // leave: share of tries that get out; drive: share that drive; chain: how often a finished part continues with the next one; calm: against swaying that the plan does not ask for; fine: the last centimetres of a hand to handle and wheel
static constexpr Weights STD = {.6f, .9f, .5f, .9f, .9f, .4f, 1.0f, .3f, .4f, 2.f, .016f, .15f, 2.f, .4f, .25f, .25f, .005f, 4.f, 1.f, 1.f, .6f, 1.1f, .6f, 1.5f, 8.f, .5f, 0.f, .5f, .08f, .5f};
struct Plans { int n = 0, len = 0, nw = 0, nf = NF0; const float *f = nullptr, *wheel = nullptr; float *k = nullptr; float closed[14];
  void load(const uint8_t *b) { const int32_t *h = (const int32_t *)b; n = h[1]; len = h[2]; nw = h[3]; nf = ((const char *)b)[3] == '2' ? NF : NF0; const float *q = (const float *)(h + 4); for (int i = 0; i < 14; i++) closed[i] = q[i]; f = q + 14; wheel = f + (size_t)n * len * nf; }      // wheel: posture of both arms for every wheel angle, 2.5 degrees apart, hands fixed to the rim
  const float *at(int p, int i) const { return f + ((size_t)p * len + (i < 0 ? 0 : i >= len ? len - 1 : i)) * nf; } const float *key(int p, int i) const { return k + ((size_t)p * len + (i < 0 ? 0 : i >= len ? len - 1 : i)) * NK; } };
struct Drives { int n = 0, len = 0; float hz = 25; const int16_t *d = nullptr; const int16_t *at(int k, int i) const { return d + (size_t)(k * len + (i < 0 ? 0 : i >= len ? len - 1 : i)) * 4; }      // [drive][time][4]: wheel (rad / 8192), throttle, brake (/ 32767), speed (m/s / 256)
  void load(const uint8_t *b) { const int32_t *h = (const int32_t *)b; n = h[4]; len = h[2]; hz = (float)h[3]; d = (const int16_t *)(h + 8); } };
INL vf vatan2(vf y, vf x) { vf ax = vabs(x), ay = vabs(y), mx = vmax(ax, ay) + 1e-20f, a = vmin(ax, ay) / mx, s = a * a, r = ((-0.0464964749f * s + 0.15931422f) * s - 0.327622764f) * s * a + a; r = sel(ay > ax, 1.57079637f - r, r); r = sel(x < 0.f, 3.14159274f - r, r); return sel(y < 0.f, -r, r); }
INL int joint(int i) { return i < 22 ? i : i + 7; }                       // body motor i (29) -> joint (43)
enum { FL = 6, FR = 12, TORSO = 15, HL = 22, HR = 36 };
struct Env {
  enum { NV = 5, NA = 31, NO0 = 9 + 29 * 4 + NA + 12 + 12 + 6 + 9 + 5 + 5 + 7 + 2 + 9 + 3 * NV, NO = NO0 + NSV + NVE, NP = 10, NC = NO + NP, NS = 20 + (NSV ? 6 : 0) };
  struct Block { State s; Ctrl u; Touch tc; Rng rng; vf a[NA]; vf ref[NF], nxt[NF], far[NF], key[NK]; vf ph, dir, rate; vi plan; vf t, ret, len, err[4], bad, mu, df, str, easy, pushT, dev[3]; V3 push; vf rew, part[8], stuck, hold, dr[NV][3], t0, amp, tamp, dt, dT, ffb, slip[2], spd, lost, limpT; vi tr, good, limp, stages, film, seen, drove; int id;
#ifdef SERVICE
    vf soc, gap, load, stand; vi stop, dropped;      // battery (0..1), distance between plug and the hand that should hold it, charging was ended at the display, load on both feet one step ago (-1: just started), the same as a mean of the last 0.2 s
#endif
  };      // film: number of the drive on the screen in front of this car + 1 (only in the hall)
#ifdef HALL5
  int veh = 0; float cab[10] = {}, heavy = 0; const uint8_t *blob = nullptr;      // heavy: 0 wheel and pedals of the car, 1 those of the truck
  // What the wheel gives back, car and truck: share of the self aligning torque at rest, growth with the speed (s/m), how fast it levels off with the angle (1/rad). With the spring and the friction of the cab this follows the curves
  // measured in a Volvo FH and in a Volvo tractor; gym/tools/truck-real.py compares them. BRAKE_AT: the pedal of an air brake gets stiffer up to this angle, there it has twice the stiffness of its start
  static constexpr float WHEEL[6] = {.4f, .9f, .06f, .0227f, 1.25f, 3.57f}, BRAKE_AT = .33f;
#endif
  Model M; Sim sim; Plans P; Drives D; Weights G; int mode = 0; float scale[NA], dscale[NA], phi0[2] = {0, 0}; void (*world)(Env &, Block &) = nullptr, (*traffic)(Env &, Block &) = nullptr; float bins[PARTS][NBIN], hz[3], hi[3], po[3], start = -1, clock = 0; int only = 0, want = -1; bool live = false;      // mode 0 training, 1 one part from its start, 2 show: everything in a loop, 3 test of the whole chain; only: 0 all, 1 enter, -1 leave, 2 drive; want: number of the plan (-1: any); world: another simulator that moves the robot for 20 ms (check against MuJoCo)
#ifdef SERVICE
  Plans V[2]; bool service = false;                                          // plans of the parts 2 and 3
  const Plans &set(float dir) const { return dir > 1.5f ? V[dir > 2.5f] : P; }
  vf lens(Block &b) { vf r; for (int l = 0; l < W; l++) r[l] = set(b.dir[l]).len; return r; }
#else
  static constexpr bool service = false; const Plans &set(float) const { return P; } vf lens(Block &) { return (vf)(float)P.len; }
#endif
  static INL vi serving(const Block &b) { return service_() ? (vi)(b.dir > 1.5f) : (vi){}; } static constexpr bool service_() { return NSV > 0; }
  static void keys(const Sim &S, vf *k) { static const float sole[3] = {.035f, 0, -.0354f}, pl[3] = {.106f, -.036f, 0}, pr[3] = {.106f, .036f, 0}; V3 q[4] = {S.at(FL, sole), S.at(FR, sole), S.at(HL, pl), S.at(HR, pr)}; for (int i = 0; i < 4; i++) { k[3 * i] = q[i].x; k[3 * i + 1] = q[i].y; k[3 * i + 2] = q[i].z; } const vf *R = S.R[TORSO]; for (int i = 0; i < 3; i++) { k[12 + i] = R[3 * i]; k[15 + i] = R[3 * i + 2]; } }
  enum { PLUGW_ = 61 }; float rest[11] = {0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0};      // the plug hangs in its holder, the flap is shut
  // key points of every state of the plans, once for all workers
  static void prepare(const uint8_t *blob, Plans &P, float *store) { static Model M; static Sim S; M.load(blob); S.m = &M; S.h = .005f; P.k = store; State s; zero(&s, sizeof s); int N = P.n * P.len; for (int i = 0; i < N; i += W) { for (int l = 0; l < W; l++) { const float *f = P.f + (size_t)(i + l < N ? i + l : N - 1) * P.nf; for (int k = 0; k < 3; k++) s.p[k][l] = f[k]; for (int k = 0; k < 4; k++) s.Q[k][l] = f[3 + k]; for (int k = 0; k < 43; k++) s.q[6 + k][l] = f[7 + k]; } S.kinematics(s); vf k[NK]; keys(S, k); for (int l = 0; l < W && i + l < N; l++) for (int j = 0; j < NK; j++) store[(size_t)(i + l) * NK + j] = k[j][l]; } }
#ifdef SERVICE
  float endAt[2][7];
  // place of the plug when it is in the holder (0) or in the socket (1): turned like the seat, its front at full depth
  void seated(int k, float *o) const { const float *a = M.S.seat[k], *n = a + 3, *u = a + 6; const float y[3] = {u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]}, R[9] = {n[0], y[0], u[0], n[1], y[1], u[1], n[2], y[2], u[2]}, *t = M.S.tip; for (int i = 0; i < 3; i++) o[i] = a[i] + n[i] * M.S.depth - (R[3 * i] * t[0] + R[3 * i + 1] * t[1] + R[3 * i + 2] * t[2]);
    float w = 1 + R[0] + R[4] + R[8]; if (w > .1f) { w = .5f * ssqrt(w); o[3] = w; o[4] = (R[7] - R[5]) / (4 * w); o[5] = (R[2] - R[6]) / (4 * w); o[6] = (R[3] - R[1]) / (4 * w); } else if (R[0] >= R[4] && R[0] >= R[8]) { float x = .5f * ssqrt(1 + R[0] - R[4] - R[8]); o[4] = x; o[3] = (R[7] - R[5]) / (4 * x); o[5] = (R[1] + R[3]) / (4 * x); o[6] = (R[2] + R[6]) / (4 * x); } else if (R[4] >= R[8]) { float x = .5f * ssqrt(1 + R[4] - R[0] - R[8]); o[5] = x; o[3] = (R[2] - R[6]) / (4 * x); o[4] = (R[1] + R[3]) / (4 * x); o[6] = (R[5] + R[7]) / (4 * x); } else { float x = .5f * ssqrt(1 + R[8] - R[0] - R[4]); o[6] = x; o[3] = (R[3] - R[1]) / (4 * x); o[4] = (R[2] + R[6]) / (4 * x); o[5] = (R[5] + R[7]) / (4 * x); } }
#endif
  void init(const uint8_t *blob) {
#ifdef HALL5
    M.load(blob); this->blob = blob; { const float q[10] = {(M.wR - .135f) * 40, (M.wtilt - .2443461f) * 2.7f, (M.wc[0] - .345f) * 17, (M.wc[2] - .7881f) * 50, (M.wI - .022f) * 60, (M.wk - .22f) * 1.7f, (M.wd - .045f) * 18, M.tk - 7.f, (M.bk - 15.55f) * .034f, veh / 16.f}; heavy = M.wk > .2205f ? (M.wk - .22f) / .58f : 0; for (int i = 0; i < 10; i++) cab[i] = q[i] > -.002f && q[i] < .002f ? 0 : q[i]; }
#else
    M.load(blob);
#endif
   sim.m = &M; sim.h = .005f; for (int i = 0; i < 29; i++) { int d = joint(i) + 6; scale[i] = .25f * M.tl[d] / M.kp[d]; } scale[29] = scale[30] = .5f; for (int d = 0; d < PARTS; d++) for (int b = 0; b < NBIN; b++) bins[d][b] = 1.f / NBIN;
    for (int i = 0; i < M.np; i++) { const Prim &q = M.prim[i]; if (q.grip == 1 || q.grip == 2) for (int k = 0; k < 3; k++) (q.grip == 1 ? hz : hi)[k] = q.c[k]; } po[0] = -.305f; po[1] = .311f; po[2] = 1.01f;
#ifdef SERVICE
    if (M.S.mass > 0) seated(0, rest + 1), seated(0, endAt[0]), seated(1, endAt[1]); else M.S.mass = 1, M.S.Ip = .01f, M.S.I = .01f, M.S.axis[2] = 1, M.S.depth = .045f;
#endif
   
    // driving: own reach of the actions. The trunk stays nearly still, the arms follow their table
    for (int i = 0; i < NA; i++) { int k = i % 6; dscale[i] = i < 12 ? (k == 4 ? .35f : k == 5 ? .15f : k == 0 || k == 3 ? .3f : .2f) * (i < 6 ? .4f : 1.f) : i < 15 ? .06f : .3f; }
    if (P.n) { State s; zero(&s, sizeof s); const float *f = P.at(0, P.len - 1); for (int k = 0; k < 3; k++) s.p[k] = (vf)f[k]; for (int k = 0; k < 4; k++) s.Q[k] = (vf)f[3 + k]; for (int k = 0; k < 43; k++) s.q[6 + k] = (vf)f[7 + k]; sim.kinematics(s); vf ph[2]; hands(ph); phi0[0] = ph[0][0]; phi0[1] = ph[1][0]; }
  }
  void look(Block &b, vf ph, vf *r, vf *key) { vf x = vclamp(ph, (vf)0.f, lens(b) - 1.f); vi i = toi(x); vf f = x - tof(i); for (int l = 0; l < W; l++) { const Plans &P = set(b.dir[l]); const float *A = P.at(b.plan[l], i[l]), *B = P.at(b.plan[l], i[l] + 1); float g = f[l], sg = 0; for (int k = 3; k < 7; k++) sg += A[k] * B[k]; sg = sg < 0 ? -1.f : 1.f; for (int k = 0; k < P.nf; k++) r[k][l] = k < PLUGW_ ? A[k] + ((k > 2 && k < 7 ? sg : 1.f) * B[k] - A[k]) * g : A[k]; for (int k = P.nf; k < NF; k++) r[k][l] = rest[k - NF0]; if (key) { const float *C = P.key(b.plan[l], i[l]), *D = P.key(b.plan[l], i[l] + 1); for (int k = 0; k < NK; k++) key[k][l] = C[k] + (D[k] - C[k]) * g; } } }
  // angle of each hand on the wheel, about the wheel axis
  void hands(vf *ph) { for (int k = 0; k < 2; k++) { int b = k ? HR : HL; float g[3] = {.106f, k ? .038f : -.038f, 0}; V3 e = sim.at(b, g) - v3(M.wc); ph[k] = vatan2(e.x * -M.wa[2] + e.z * M.wa[0], e.y); } }
  // while driving the guide of the arms is not a point of the plan but the posture that belongs to the wheel angle (a table made by inverse kinematics)
  static constexpr float TURN = 2.5744f;                                      // 147.5 degrees: further the arms do not reach
  static INL int armJoint(int i) { return i < 7 ? 15 + i : 22 + i; }          // 0..13 -> joint (43)
  void arms(vf q, vf *r) { vf x = vclamp(q, (vf)-TURN, (vf)TURN) * (57.29578f / 2.5f) + .5f * (P.nw - 1); vi i = toi(x); vf f = x - tof(i); for (int l = 0; l < W; l++) { const float *A = P.wheel + 14 * i[l], *B = A + 14; float g = f[l]; for (int k = 0; k < 14; k++) r[k][l] = A[k] + (B[k] - A[k]) * g; } }
  void grips(Block &b, vi m) { if (!any(m) || !P.nw) return; vf u[14], v[14]; arms(b.s.dq[0], u); arms(b.dr[1][0], v); for (int i = 0; i < 14; i++) { int j = 7 + armJoint(i); b.ref[j] = sel(m, u[i], b.ref[j]); b.nxt[j] = sel(m, v[i], b.nxt[j]); }
    vf sn, cs; vsincos(vclamp(b.s.dq[0], (vf)-TURN, (vf)TURN), sn, cs); const V3 wa = v3(M.wa), wc = v3(M.wc); for (int h = 0; h < 2; h++) { vf *k = b.key + 6 + 3 * h, o[3]; for (int l = 0; l < W; l++) for (int i = 0; i < 3; i++) o[i][l] = P.key(b.plan[l], P.len - 1)[6 + 3 * h + i]; V3 e = V3{o[0], o[1], o[2]} - wc; vf x = dot(e, wa); V3 q = e - wa * x, p = wc + wa * x + q * cs + cross(wa, q) * sn; k[0] = sel(m, p.x, k[0]); k[1] = sel(m, p.y, k[1]); k[2] = sel(m, p.z, k[2]); } }
  // what the wheel and the pedals should do now and in the near future
  void drive(Block &b, vi m) { static const float ahead[NV] = {0.f, .1f, .25f, .5f, .9f}; if (live) return;      // hall 4: the traffic world fills b.dr and b.spd itself
    for (int l = 0; l < W; l++) for (int k = 0; k < NV; k++) { if (!m[l] || !D.n) { for (int c = 0; c < 3; c++) b.dr[k][c][l] = 0; continue; }
      float t = b.dt[l] + ahead[k], e = b.dT[l] - t, q = (b.t0[l] + t) * D.hz, u = t < 1.f ? t * t * (3 - 2 * t) : 1.f, v = e <= 0 ? 0.f : e < 1.5f ? (e / 1.5f) * (e / 1.5f) * (3 - 2 * e / 1.5f) : 1.f; if (mode == 2) while (q >= D.len) q -= D.len; int i = (int)q; float f = q - i; const int16_t *A = D.at(b.tr[l], i), *B = D.at(b.tr[l], i + 1);
      b.dr[k][0][l] = (A[0] + (B[0] - A[0]) * f) * (1.f / 8192) * b.amp[l] * u * v; b.dr[k][1][l] = (A[1] + (B[1] - A[1]) * f) * (1.f / 32767) * b.tamp[l] * u * v; b.dr[k][2][l] = (A[2] + (B[2] - A[2]) * f) * (1.f / 32767) * b.tamp[l] * u * v + (1 - v) * .35f * (e > -.5f ? 1.f : e > -1.f ? 2.f * (e + 1.f) : 0.f); if (!k) b.spd[l] = A[3] * (1.f / 256) * v; } }
  // the next part of the task begins for the robots m
  void part(Block &b, vi m, vf to) { vf u = b.rng.uni(), v = b.rng.uni(), w = b.rng.uni(), x = b.rng.uni(), y = b.rng.uni(), q = b.rng.uni(); b.dir = sel(m, to, b.dir); vi d = m & (to == 0.f); float T_ = mode == 2 ? 20.f : mode ? 14.f : G.horizon, sp = D.len / D.hz - T_ - 2.f; if (sp < 0) sp = 0;
    b.tr = d ? toi(vfloor(u * (float)D.n)) : b.tr; b.t0 = sel(d, v * sp, b.t0); b.amp = sel(d, (.6f + .47f * w) * sel(x < .5f, (vf)-1.f, (vf)1.f), b.amp); b.tamp = sel(d, .8f + .4f * y, b.tamp); b.ffb = sel(d, .5f + 3.5f * q, b.ffb); b.dt = sel(m, (vf)0.f, b.dt); b.dT = sel(d, mode ? (vf)T_ : sel(x * 2.f - vfloor(x * 2.f) < .4f, 3.f + v * (T_ - 4.f), (vf)1e3f), b.dT); if (mode == 2) { vi fl = d & (b.film > 0); b.tr = fl ? b.film - 1 : b.tr; b.t0 = sel(fl, (vf)clock, b.t0); b.amp = sel(fl, (vf)1.f, b.amp); b.tamp = sel(fl, (vf)1.f, b.tamp); }      // in the hall the film on the screen says what to drive
    b.lost = sel(m, (vf)0.f, b.lost); b.hold = sel(m, (vf)0.f, b.hold); b.stuck = sel(m, (vf)0.f, b.stuck); b.bad = sel(m, (vf)0.f, b.bad); }
  vf speedOf(Block &b, vf ph) { vf q = pace(ph, b.dir); return service_() ? sel(serving(b), b.ref[NF - 2], q) : q; }
  // slower where it matters: from inside the door is pushed open at half speed, so that the door check can catch it; one leg after the other over the sill; hands on and off the wheel
  static vf pace(vf ph, vf dir) { return sel((dir < 0.f) & (ph > 710.f) & (ph < 822.f), (vf).5f, sel((ph > 520.f) & (ph < 700.f), (vf).65f, sel(ph > 820.f, (vf).6f, (vf)1.f))); }
  // the plan at this moment. The place of the left hand on the door follows the real angle of the door, not the planned one
  void refs(Block &b) { look(b, b.ph, b.ref, b.key); look(b, b.ph + b.dir * 15.f, b.nxt, nullptr); look(b, b.ph + b.dir * 40.f, b.far, nullptr);
    vf d = sel((b.ref[51] > .5f) | (b.nxt[51] > .5f), vclamp(b.s.dq[3] - b.ref[50], (vf)-.3f, (vf).3f), (vf)0.f), s, c; vsincos(d, s, c); vf x = b.key[6] - M.hinge[0], y = b.key[7] - M.hinge[1]; b.key[6] = M.hinge[0] + x * c + y * s; b.key[7] = M.hinge[1] + y * c - x * s; grips(b, b.dir == 0.f); }
  void reset(Block &b, vi m, bool first) {
    const float N = G.noise; vf z = (vf)0.f, u0 = b.rng.uni(), u1 = b.rng.uni(), u2 = b.rng.uni(), u3 = b.rng.uni(), w3 = z, w4 = z; if (service_() && G.serve > 0) w3 = b.rng.uni(), w4 = b.rng.uni(); auto put = [&](vf &x, vf v) { x = sel(m, v, x); };
    for (int l = 0; l < W; l++) if (m[l]) { b.plan[l] = want >= 0 ? want : (int)(u0[l] * P.n); int d = only ? (only == 2 ? 0 : only > 2 ? only - 1 : only) : mode > 1 ? 1 : service && w3[l] < G.serve ? (w4[l] < G.finish ? 3 : 2) : u1[l] < G.drive ? 0 : u1[l] < G.drive + (1.f - G.drive) * G.leave ? -1 : 1; b.dir[l] = d; const Plans &P = set((float)d); if (mode) { b.ph[l] = start >= 0 ? start : d > 0 ? 0.f : (float)(P.len - 1); continue; } if (!d) { b.ph[l] = (float)(P.len - 1); continue; }
        float x = u2[l], c = 0; int q = 0; const float *B = bins[d < 0 ? 1 : d > 1 ? d : 0]; for (; q < NBIN - 1; q++) { c += B[q]; if (x < c) break; } float ph = (q + u3[l]) * (P.len - 1) / NBIN - (d < 0 ? -25.f : 25.f) * u0[l]; b.ph[l] = ph < 0 ? 0.f : ph > P.len - 1 ? P.len - 1 : ph; }
    part(b, m, b.dir); vi mid = m & (b.dir == 0.f) & (b.rng.uni() < .6f) & (vi)-(int)(mode == 0 && D.n > 0); b.dt = sel(mid, (vf)1.f, b.dt); if (any(mid)) drive(b, b.dir == 0.f); const vf w0 = sel(mid, b.dr[0][0], z);      // practice also begins in the middle of a drive, with the wheel already turned
    b.s.dq[0] = sel(m, w0, b.s.dq[0]); b.s.dq[3] = sel(m, (vf)0.f, b.s.dq[3]); refs(b); const vf dl = sel((b.ref[50] > .75f) & (b.ref[51] < .1f) & (b.rng.uni() < .3f) & (vi)-(int)(mode == 0), b.rng.range(-.06f, .24f), z); vf v0[NF], v1[NF]; look(b, b.ph - 1.f, v0, nullptr); look(b, b.ph + 1.f, v1, nullptr); const vi sv = serving(b); vf iv = sel(sv, (vf)1.f, b.dir) * 25.f * speedOf(b, b.ph);
    // a closed hand must not start inside the rim or the handle: the contact would hold it on the wrong side for ever
    vf Nh = sel(vmax(b.ref[51], b.ref[52]) > .15f, (vf)(.15f * N), (vf)N);
    for (int k = 0; k < 3; k++) { put(b.s.p[k], b.ref[k] + Nh * b.rng.range(-.012f, .012f) + (k == 2 ? .003f : 0.f)); put(b.s.v[k], (v1[k] - v0[k]) * iv); }
    vf n = z; for (int k = 0; k < 4; k++) { vf q = b.ref[3 + k] + Nh * b.rng.range(-.015f, .015f); put(b.s.Q[k], q); n += b.s.Q[k] * b.s.Q[k]; } n = 1.f / vsqrt(n); for (int k = 0; k < 4; k++) b.s.Q[k] *= n; for (int k = 3; k < 6; k++) put(b.s.v[k], z);
    for (int j = 0; j < 43; j++) { put(b.s.q[6 + j], vclamp(b.ref[7 + j] + Nh * b.rng.range(-.03f, .03f), (vf)M.lo[6 + j], (vf)M.hi[6 + j])); put(b.s.v[6 + j], (v1[7 + j] - v0[7 + j]) * iv); }
    for (int d = 0; d < ND; d++) { put(b.s.dq[d], d ? z : w0); put(b.s.dv[d], z); } put(b.s.dq[3], vclamp(b.ref[50] + dl, z, (vf)M.dMax)); refs(b); vi shut = b.ref[50] < .004f; b.s.latched = m ? shut : b.s.latched; b.s.armed = m ? ~shut : b.s.armed; put(b.s.dv[3], sel(shut, z, (v1[50] - v0[50]) * iv));
    for (int i = 0; i < NA; i++) put(b.a[i], z); put(b.mu, b.rng.range(G.muLo, G.muHi)); put(b.df, b.rng.range(G.dfLo, G.dfHi)); put(b.str, 1.f + N * b.rng.range(-.08f, .08f)); put(b.easy, vclamp((855.f - b.ph) * (1.f / 35.f), z, (vf)1.f)); put(b.t, z); put(b.ret, z); put(b.len, z); put(b.bad, z); put(b.stuck, z); put(b.rate, (vf)1.f); for (int k = 0; k < 4; k++) put(b.err[k], z); put(b.pushT, b.rng.range(1.f, 4.f)); put(b.push.x, z); put(b.push.y, z); put(b.push.z, z); b.good = m ? 0 : b.good; b.limp = m ? 0 : b.limp; b.stages = m ? 0 : b.stages; b.drove = m ? 0 : b.drove; put(b.slip[0], z); put(b.slip[1], z); put(b.limpT, z);
#ifdef SERVICE
    begin(b, m);
#endif
  }
#ifdef SERVICE
  // flap, plug and battery as the plan wants them at this moment
  void begin(Block &b, vi m) {
    const vf z = (vf)0.f; State &s = b.s; vf w = b.ref[PLUGW]; auto put = [&](vf &x, vf v) { x = sel(m, v, x); }; vi hand = (w > .5f) & (w < 1.5f), sock = w > 1.5f; put(s.dq[FLAP], b.ref[FLAPQ]); for (int k = 0; k < 6; k++) { put(s.dq[PLUG + k], z); put(s.dv[PLUG + k], z); } for (int k = 0; k < 3; k++) put(s.pp[k], b.ref[PLUGP + k]); for (int k = 0; k < 4; k++) put(s.pQ[k], b.ref[PLUGQ + k]);
    s.in = m ? (hand ? (vi){} : sock ? (vi)(vi{} + 2) : (vi)(vi{} + 1)) : s.in; s.fixed = m ? (vi)((w > 1.5f) & (w < 2.5f)) : s.fixed; s.shut = m ? (vi)(b.ref[FLAPQ] < .004f) : s.shut; s.ready = m ? (vi)-1 : s.ready; put(s.depth, sel(hand, z, (vf)M.S.depth)); put(b.gap, z); put(b.load, (vf)-1.f); put(b.stand, z); b.dropped = m ? (vi){} : b.dropped;
    vi third = b.dir > 2.5f; b.stop = m ? (vi)(third & (w != 2.f)) : b.stop; put(b.soc, sel(third, sel(w == 2.f, SOC0 + (1.f - SOC0) * b.rng.uni(), (vf)1.f), (vf)SOC0)); if (mode) put(b.soc, (vf)SOC0);
    // a plug in the hand starts exactly as far from the hand as in the plan, although the body starts with noise
    if (any(m & hand)) { vf Rr[9], q[4]; V3 h0 = planHand(b), h1; sim.kinematics(s); static const float g[3] = {.106f, -.036f, 0}; h1 = sim.at(HL, g); s.pp[0] = sel(m & hand, s.pp[0] + h1.x - h0.x, s.pp[0]); s.pp[1] = sel(m & hand, s.pp[1] + h1.y - h0.y, s.pp[1]); s.pp[2] = sel(m & hand, s.pp[2] + h1.z - h0.z, s.pp[2]); 
      if (mode == 0) { vf c[4], sn, cs, n = z; const float amp[3] = {.55f, .40f, .40f}; vf far_ = sel(vsqrt((s.pp[0] - endAt[0][0]) * (s.pp[0] - endAt[0][0]) + (s.pp[1] - endAt[0][1]) * (s.pp[1] - endAt[0][1])) < .09f, z, one_()) * sel(vsqrt((s.pp[0] - endAt[1][0]) * (s.pp[0] - endAt[1][0]) + (s.pp[1] - endAt[1][1]) * (s.pp[1] - endAt[1][1])) < .07f, z, one_()) * sel(b.rng.uni() < .7f, one_(), z); q[0] = (vf)1.f; for (int i = 0; i < 3; i++) q[1 + i] = far_ * b.rng.range(-.5f * amp[i], .5f * amp[i]);      // not when it is still in a hole
        const vf *Q = s.pQ; c[0] = Q[0] * q[0] - Q[1] * q[1] - Q[2] * q[2] - Q[3] * q[3]; c[1] = Q[0] * q[1] + Q[1] * q[0] + Q[2] * q[3] - Q[3] * q[2]; c[2] = Q[0] * q[2] - Q[1] * q[3] + Q[2] * q[0] + Q[3] * q[1]; c[3] = Q[0] * q[3] + Q[1] * q[2] - Q[2] * q[1] + Q[3] * q[0]; for (int i = 0; i < 4; i++) n += c[i] * c[i]; n = 1.f / vsqrt(n + 1e-9f); for (int i = 0; i < 4; i++) s.pQ[i] = sel(m & hand, c[i] * n, s.pQ[i]); (void)sn; (void)cs; }
      (void)Rr; (void)q; }
  }
  static vf one_() { return (vf)1.f; }
  // direction in which the front of the plug points
  static vf Q8(const Block &b, int i) { vf R[9]; Sim::rot(b.s.pQ, R); return R[3 * i]; }
  V3 planHand(Block &b) { return {b.key[6], b.key[7], b.key[8]}; }
#endif
  V3 atDoor(const float *c, vf q) { vf s, k; vsincos(q, s, k); float x = c[0] - M.hinge[0], y = c[1] - M.hinge[1]; return {M.hinge[0] + x * k + y * s, M.hinge[1] + y * k - x * s, (vf)c[2]}; }
  static V3 in(const vf *R, V3 v) { return {R[0] * v.x + R[3] * v.y + R[6] * v.z, R[1] * v.x + R[4] * v.y + R[7] * v.z, R[2] * v.x + R[5] * v.y + R[8] * v.z}; }
  static V3 turn(const vf *a, const vf *b) { vf w = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3], s = sel(w < 0.f, (vf)-2.f, (vf)2.f); return {(a[1] * b[0] - a[0] * b[1] - a[2] * b[3] + a[3] * b[2]) * s, (a[2] * b[0] - a[0] * b[2] - a[3] * b[1] + a[1] * b[3]) * s, (a[3] * b[0] - a[0] * b[3] - a[1] * b[2] + a[2] * b[1]) * s}; }      // turn from b to a, world axes, 2 sin(half angle)
  void observe(Block &b, vf *o) {
    int n = 0; const float ns = G.noise; vf r1, r2; auto nz = [&](float s) { b.rng.normal(r1, r2); return r1 * (s * ns); }; sim.kinematics(b.s); vi dv = b.dir == 0.f; drive(b, dv); grips(b, dv); const vf *R = sim.R[0]; auto v3o = [&](V3 v, float k) { o[n++] = v.x * k; o[n++] = v.y * k; o[n++] = v.z * k; };
    o[n++] = R[6] + nz(.01f); o[n++] = R[7] + r2 * (.01f * ns); o[n++] = R[8]; V3 w = in(R, {b.s.v[3], b.s.v[4], b.s.v[5]}), v = in(R, {b.s.v[0], b.s.v[1], b.s.v[2]}); w.x += nz(.05f); w.y += r2 * (.05f * ns); v.x += nz(.03f); v.y += r2 * (.03f * ns); v3o(w, .3f); v3o(v, 1.f);
    for (int i = 0; i < 29; i++) { int j = joint(i); vf q = b.s.q[6 + j] + nz(.005f); o[n++] = q; o[n++] = b.ref[7 + j] - q; o[n++] = (b.s.v[6 + j] + r2 * (.15f * ns)) * .1f; o[n++] = b.nxt[7 + j] - b.ref[7 + j]; } for (int i = 0; i < NA; i++) o[n++] = b.a[i] * .3f;
    V3 pp = sim.p[0]; auto at = [&](const vf *r) { return in(R, {r[0] - pp.x, r[1] - pp.y, r[2] - pp.z}); }; v3o(at(b.ref), 3.f); v3o(at(b.nxt), 2.f); v3o(at(b.far), 1.f); v3o(in(R, turn(b.ref + 3, b.s.Q)), 1.5f);
    vf k[NK]; keys(sim, k); for (int i = 0; i < 4; i++) v3o(in(R, {b.key[3 * i] - k[3 * i], b.key[3 * i + 1] - k[3 * i + 1], b.key[3 * i + 2] - k[3 * i + 2]}), 3.f);
    vf th = b.s.dq[3]; o[n++] = th; o[n++] = b.s.dv[3] * .4f; o[n++] = sel(b.s.latched, (vf)1.f, (vf)0.f); o[n++] = (b.ref[50] - th) * 2.f; o[n++] = b.nxt[50] - b.ref[50]; o[n++] = b.easy;
    V3 h = {k[6], k[7], k[8]}; v3o(in(R, atDoor(hz, th) - h), 1.5f); v3o(in(R, atDoor(po, th) - h), 1.5f); v3o(in(R, atDoor(hi, th) - h), 1.5f);
    o[n++] = pp.x; o[n++] = pp.y; o[n++] = pp.z * 2.f; o[n++] = R[0]; o[n++] = R[3];
    vf p = b.ph * (1.f / P.len), s, c; vsincos(p * 6.2831853f, s, c); o[n++] = s; o[n++] = c; vsincos(p * 25.132741f, s, c); o[n++] = s; o[n++] = c; o[n++] = b.dir;
    for (int i = 0; i < 2; i++) o[n++] = vmin(b.tc.foot[i] * .005f, (vf)3.f); for (int i = 0; i < 2; i++) o[n++] = vmin(b.tc.hand[i] * .03f, (vf)3.f); o[n++] = vmin(b.tc.seat * .004f, (vf)3.f); o[n++] = b.ref[51]; o[n++] = b.ref[52]; o[n++] = b.nxt[51] - b.ref[51]; o[n++] = b.rate;
    auto on = [&](vf x) { o[n++] = sel(dv, x, (vf)0.f); }; on((vf)1.f); on(b.s.dq[0]); on(b.s.dv[0] * .1f); for (int k = 1; k < 3; k++) { on(b.s.dq[k] * 2.3f); on(b.s.dv[k] * .2f); } on(b.slip[0] * 2.f); on(b.slip[1] * 2.f); on((b.dr[0][0] - b.s.dq[0]) * 3.f); for (int c = 1; c < 3; c++) on((b.dr[0][c] - b.s.dq[c] * 2.2936f) * 2.f);      // the error itself. It made no difference to the learning curve, see docs/notes-114/gym.md, section 5
    for (int k = 1; k < NV; k++) { on((b.dr[k][0] - b.dr[0][0]) * 2.f); for (int c = 1; c < 3; c++) on(b.dr[k][c]); }
#ifdef HALL5
    for (int i = 0; i < NVE; i++) o[n++] = (vf)cab[i];
#endif
#ifdef SERVICE
    { const vi sv = serving(b); if (!any(sv)) for (int i = 0; i < NSV; i++) o[n++] = (vf)0.f; else { auto os = [&](vf x) { o[n++] = sel(sv, vclamp(x, (vf)-5.f, (vf)5.f), (vf)0.f); }; auto ov = [&](V3 v, float f) { os(v.x * f); os(v.y * f); os(v.z * f); }; const State &s = b.s; const Service &C = M.S; vf Q[9], Qr[9]; Sim::rot(s.pQ, Q); vf qr[4], nn = (vf)0.f; for (int i = 0; i < 4; i++) { qr[i] = b.ref[PLUGQ + i]; nn += qr[i] * qr[i]; } nn = 1.f / vsqrt(nn + 1e-9f); for (int i = 0; i < 4; i++) qr[i] *= nn;
      V3 pl = {s.pp[0], s.pp[1], s.pp[2]}, hl = {k[6], k[7], k[8]}, hr = {k[9], k[10], k[11]}, tip = {pl.x + Q[0] * C.tip[0] + Q[1] * C.tip[1] + Q[2] * C.tip[2], pl.y + Q[3] * C.tip[0] + Q[4] * C.tip[1] + Q[5] * C.tip[2], pl.z + Q[6] * C.tip[0] + Q[7] * C.tip[1] + Q[8] * C.tip[2]};
      os((vf)1.f); ov(in(R, pl - hl), 8.f); ov(in(R, turn(qr, s.pQ)), 2.f); ov(in(R, V3{b.ref[PLUGP], b.ref[PLUGP + 1], b.ref[PLUGP + 2]} - pl), 6.f); ov(in(R, v3(C.seat[1]) - tip), 5.f); ov(in(R, v3(C.seat[0]) - tip), 3.f); ov(in(R, v3(C.hinge) - hr), 2.f);
      os(sel(s.in == 1, (vf)1.f, (vf)0.f)); os(sel(s.in == 2, (vf)1.f, (vf)0.f)); os(sel(s.fixed, (vf)1.f, (vf)0.f)); os(s.depth * 20.f); os(s.dq[FLAP]); os(s.dv[FLAP] * .3f); os(sel(s.shut, (vf)1.f, (vf)0.f)); os((b.ref[FLAPQ] - s.dq[FLAP]) * 2.f); os(b.nxt[FLAPQ] - b.ref[FLAPQ]); os(b.soc); os(sel(b.stop, (vf)1.f, (vf)0.f)); os(vmin(b.tc.plug[0] * .03f, (vf)3.f)); os(sel(b.dir > 2.5f, (vf)1.f, (vf)0.f)); } }
#endif
    // only for the critic: what no sensor of the robot tells
    o[n++] = b.mu; o[n++] = b.df; o[n++] = b.str * 5.f; o[n++] = b.push.x * .03f; o[n++] = b.push.y * .03f; o[n++] = vmin(b.tc.self * .02f, (vf)3.f); o[n++] = vmin(b.tc.hard * .01f, (vf)3.f); o[n++] = vmin(b.tc.pull[0] * .05f, (vf)3.f); o[n++] = b.t * .1f; o[n++] = b.bad * 3.f;
  }
  void step(Block &b, const vf *act, vf &rew, vi &done, vi &out) {
    const vf z = (vf)0.f, one = (vf)1.f; vf rate = z; Ctrl &c = b.u; const vi dv = b.dir == 0.f; vf a[NA]; for (int i = 0; i < NA; i++) { a[i] = vclamp(act[i], (vf)-5.f, (vf)5.f); vf d = a[i] - b.a[i]; rate += d * d; b.a[i] = a[i]; }
    vf cmd[14]; if (any(dv) && P.nw) arms(b.dr[0][0] * .4f + b.dr[1][0] * .6f, cmd);      // driving: the arms go to the posture of the wheel angle that is wanted in 60 ms
    for (int i = 0; i < 29; i++) { int j = joint(i), k = i - 15; vf base = b.nxt[7 + j] * .13f + b.ref[7 + j] * .87f; if (k >= 0 && any(dv) && P.nw) base = sel(dv, cmd[k], base); c.target[6 + j] = vclamp(base + a[i] * sel(dv, (vf)dscale[i], (vf)scale[i]) * b.str, (vf)(M.lo[6 + j] - .4f), (vf)(M.hi[6 + j] + .4f)); }
    for (int h = 0; h < 2; h++) { vf w = b.ref[51 + h], g = vclamp(w + a[29 + h] * .5f * (.15f + .85f * w), z, one);       // a hand that the plan wants open stays nearly open: early fists missed the handle, late ones got caught on it
      for (int k = 0; k < 7; k++) c.target[6 + (h ? 36 : 22) + k] = P.closed[h * 7 + k] * g * 1.35f; }
    if (any(b.limp)) for (int j = 6; j < 49; j++) c.target[j] = sel(b.limp, b.s.q[j], c.target[j]);      // after a fall the motors only brake
    c.mu = b.mu; c.fric = b.df; c.ffb = sel(dv, b.ffb * vmin(.4f + b.spd * .06f, (vf)1.4f) / (1.f + vabs(b.s.dq[0]) * 1.25f), (vf).5f);      // the self aligning torque levels off at about 4 N m, as with power steering
#ifdef HALL5
    if (heavy > 0) { const float h = heavy, *w = WHEEL; c.ffb = sel(dv, b.ffb * vmin(w[0] + (w[1] - w[0]) * h + b.spd * (w[2] + (w[3] - w[2]) * h), (vf)1.4f) / (1.f + vabs(b.s.dq[0]) * (w[4] + (w[5] - w[4]) * h)), (vf).5f); c.pk = 1.f + h * vmin(b.s.dq[2] * b.s.dq[2] * (1 / (BRAKE_AT * BRAKE_AT)), one); }
#endif
    vi sit = b.s.latched & (b.tc.seat > 80.f) & (b.s.p[1] < .2f); b.easy = vclamp(b.easy + sel(sit, (vf)(-CDT / .9f), (vf)(CDT / .9f)), z, one); c.easy = b.easy;
    b.pushT -= CDT; vi kick = b.pushT < 0.f; if (any(kick) && G.push > 0) { vf r1, r2; b.rng.normal(r1, r2); vi on = b.pushT < -.15f; b.push.x = sel(kick, sel(b.push.x == 0.f, r1 * (25.f * G.push), b.push.x), b.push.x); b.push.y = sel(kick, sel(b.push.y == 0.f, r2 * (25.f * G.push), b.push.y), b.push.y); b.push.x = sel(on, z, b.push.x); b.push.y = sel(on, z, b.push.y); b.pushT = sel(on, b.rng.range(1.5f, 5.f), b.pushT); } c.push = b.push;
    const vi sv = serving(b);
#ifdef SERVICE
    vf fPlug = z, fFace = z, fGuide = z, fScreen = z; c.serve = sv; if (any(sv)) { b.s.free = (b.s.in == 1) | b.stop; }
#endif
    vf foot[2] = {z, z}, hand[2] = {z, z}, rim[2] = {z, z}, self = z, hard = z, ground = z, seat = z; if (world) { world(*this, b); for (int i = 0; i < 2; i++) { foot[i] = b.tc.foot[i]; hand[i] = b.tc.hand[i]; rim[i] = b.tc.rim[i]; } self = b.tc.self; hard = b.tc.hard; ground = b.tc.ground; seat = b.tc.seat; } else for (int k = 0; k < SUB; k++) { sim.step(b.s, c, b.tc); for (int i = 0; i < 2; i++) { foot[i] += b.tc.foot[i] * .25f; hand[i] += b.tc.hand[i] * .25f; rim[i] += b.tc.rim[i] * .25f; } self += b.tc.self * .25f; hard += b.tc.hard * .25f; ground += b.tc.ground * .25f; seat += b.tc.seat * .25f;
#ifdef SERVICE
      fPlug += b.tc.plug[0] * .25f; fFace += b.tc.face * .25f; fGuide += b.tc.guide * .25f; fScreen += b.tc.screen * .25f;
#endif
    }
    for (int i = 0; i < 2; i++) { b.tc.foot[i] = foot[i]; b.tc.hand[i] = hand[i]; b.tc.rim[i] = rim[i]; } b.tc.self = self; b.tc.hard = hard; b.tc.ground = ground; b.tc.seat = seat;
    #ifdef SERVICE
    b.tc.plug[0] = fPlug; b.tc.face = fFace; b.tc.guide = fGuide; b.tc.screen = fScreen; if (any(sv)) { vi on = sv & (b.s.in == 2) & b.s.fixed; b.soc = sel(on, vmin(b.soc + CHARGE * CDT, one), b.soc); b.stop |= sv & (b.dir > 2.5f) & (fScreen > .8f) & (b.soc >= 1.f); }      // a finger on "stop" ends the charging and opens the lock of the plug
#endif
    b.ph = vclamp(b.ph + sel(sv, one, b.dir) * speedOf(b, b.ph) * sel(b.limp, z, b.rate), z, lens(b) - 1.f); refs(b); b.t += CDT; b.dt += CDT;
    // errors against the plan
    sim.kinematics(b.s); vf k[NK]; keys(sim, k); V3 pp = sim.p[0], e = {b.ref[0] - pp.x, b.ref[1] - pp.y, b.ref[2] - pp.z}, w = turn(b.ref + 3, b.s.Q); vf ep = dot(e, e), eo = dot(w, w), ef = z, eh[2] = {z, z}, ec = z; for (int i = 0; i < 6; i++) { vf d = b.key[i] - k[i]; ef += d * d; } for (int h = 0; h < 2; h++) for (int i = 0; i < 3; i++) { vf d = b.key[6 + 3 * h + i] - k[6 + 3 * h + i]; eh[h] += d * d; } for (int i = 12; i < 18; i++) { vf d = b.key[i] - k[i]; ec += d * d; }
    // speed that the plan asks for (its next 0.3 s): everything else is swaying. Robots lost their balance on the seat and threw their arms about, see docs/iteration-115.md
    const vf flow = sel(dv, z, b.rate * speedOf(b, b.ph) * (1.f / .3f)), pq = sel(sv, z, b.ph); V3 wr = turn(b.nxt + 3, b.ref + 3), dw = {b.s.v[3] - wr.x * flow, b.s.v[4] - wr.y * flow, b.s.v[5] - wr.z * flow}, du = {b.s.v[0] - (b.nxt[0] - b.ref[0]) * flow, b.s.v[1] - (b.nxt[1] - b.ref[1]) * flow, b.s.v[2] - (b.nxt[2] - b.ref[2]) * flow}; vf sway = vmin(dot(dw, dw), (vf)9.f) + 5.f * vmin(dot(du, du), one);
    vf ej = z, tq = z, li = z, sp = z, ew[2] = {z, z}; for (int i = 0; i < 29; i++) { int j = 6 + joint(i); vf d = b.s.q[j] - b.ref[1 + j]; if (i > 14) ew[i > 21] += d * d; vf x = sim.tau[j] * (1.f / M.tl[j]); ej += d * d * (i < 12 ? 1.f : .6f); tq += x * x; vf v = b.s.v[j] - (b.nxt[1 + j] - b.ref[1 + j]) * flow; sp += v * v; li += vmax(vabs(b.s.q[j] - .5f * (M.lo[j] + M.hi[j])) - .47f * (M.hi[j] - M.lo[j]), z); }
#ifdef SERVICE
    if (any(sv)) { vi ih = sv & (b.ref[PLUGW] > .5f) & (b.ref[PLUGW] < 1.5f); V3 a = {b.ref[PLUGP] - b.s.pp[0], b.ref[PLUGP + 1] - b.s.pp[1], b.ref[PLUGP + 2] - b.s.pp[2]}, q = turn(b.ref + PLUGQ, b.s.pQ); eh[0] = sel(ih, dot(a, a), eh[0]); ew[0] = sel(ih, dot(q, q), ew[0]); }      // while it holds the plug, the place of the plug counts and not that of the hand
#endif
    vf ed = b.ref[50] - b.s.dq[3], ad = vabs(ed); vi want = b.ref[50] < .004f, hold = b.ref[51] > .9f; vf hl = vsqrt(eh[0] + 1e-9f), hr = vsqrt(eh[1] + 1e-9f), pe = vsqrt(ep + 1e-9f);
    // the plan waits for the robot. Beside the wheel and over the sill it waits for the last centimetres: hands got caught in the rim and feet behind the sill, because the plan had already moved on
    vf near = sel((pq > 856.f) & (pq < 892.f), (vf)24.f, (vf)10.f), step_ = sel((pq > 562.f) & (pq < 692.f), (vf)10.f, (vf)5.f);
    vf lag = vmax(pe * 4.5f, vmax(ad * 3.5f, sel(b.nxt[51] > b.ref[51] + .02f, hl * 30.f, sel(hold, hl * 12.f, sel(pq > 820.f, hl * near, hl * 2.5f)))));      // a hand that is about to close must first be there, to about 40 mm
    lag = vmax(lag, sel(b.nxt[52] > b.ref[52] + .02f, hr * 30.f, sel(b.ref[52] > .9f, hr * 12.f, sel(pq > 820.f, hr * near, sel(sv, hr * 5.f, z))))); vi op = (b.dir > 0.f) == (b.ph < .5f * P.len);                       // the half of the plan in which the door is opened; in the other half it is closed
    lag = vmax(lag, sel(sel(op, (vf)1.f, z) * sel(~want & b.s.latched, (vf)1.6f, z) + sel(op, z, (vf)1.f) * sel(want & ~b.s.latched, (vf)1.6f, z) > 0.f, (vf)1.6f, z)); lag = vmax(lag, vsqrt(ef + 1e-9f) * step_); vf rs = z; vi idle = sv & (vi){}, fallen = sv & (vi){};
#ifdef SERVICE
    if (any(sv)) { State &s = b.s; vf w = b.ref[PLUGW], w1 = b.nxt[PLUGW], ef_ = vabs(b.ref[FLAPQ] - s.dq[FLAP]); V3 dp = {b.ref[PLUGP] - s.pp[0], b.ref[PLUGP + 1] - s.pp[1], b.ref[PLUGP + 2] - s.pp[2]}; vf lp = vsqrt(dot(dp, dp) + 1e-9f); vi inHand = (w > .5f) & (w < 1.5f), sock = w > 1.5f, shutw = b.ref[FLAPQ] < .004f; V3 tq = turn(b.ref + PLUGQ, s.pQ); vf lt = vsqrt(dot(tq, tq) + 1e-9f); V3 eF = dp + cross(tq, V3{Q8(b, 0), Q8(b, 1), Q8(b, 2)}) * M.S.tip[0]; vf te = dot(eF, eF);      // te: front of the plug against its place in the plan. With 15 degrees too much it is 4 cm beside the hole although the hand is right
      // the plan waits: for the flap, for the plug, until it is locked or free, for the battery, for the finger on the display
      vf g = vmax(ef_ * 2.f, sel(inHand | sock, lp * 26.f, lp * 10.f)); 
      // in front of the hole the plan waits until the plug is in line with it: at 5 mm it moves at half speed, at 8 mm or 10 degrees it stands still. Pushing 10 mm beside the hole got robots stuck at its rim
      vf fit = one;
      { V3 e, n; vf Q9[9]; Sim::rot(s.pQ, Q9); V3 tp = {s.pp[0] + Q9[0] * M.S.tip[0], s.pp[1] + Q9[3] * M.S.tip[0], s.pp[2] + Q9[6] * M.S.tip[0]}; vi t3 = b.dir > 2.5f; auto pick = [&](int i) { return sel(t3, (vf)M.S.seat[0][i], (vf)M.S.seat[1][i]); }; auto ends = [&](int i) { return sel(t3, (vf)endAt[0][i], (vf)endAt[1][i]); }; n = {pick(3), pick(4), pick(5)}; e = tp - V3{pick(0), pick(1), pick(2)}; e = e - n * dot(e, n); vf side = vsqrt(dot(e, e) + 1e-9f);
        V3 left = V3{ends(0), ends(1), ends(2)} - V3{b.ref[PLUGP], b.ref[PLUGP + 1], b.ref[PLUGP + 2]}; vf out = dot(left, n); V3 off_ = left - n * out; vi close = inHand & (s.in == 0) & (out < .062f) & (dot(off_, off_) < 1e-4f); g = vmax(g, sel(close, side * 190.f + vmax(lt - .06f, z) * 15.f, z)); fit = sel(~inHand | (s.in != 0), one, sel(close, .4f * vexp(side * side * -12000.f) + .3f * vexp(lt * lt * -20.f) + .3f * vexp(lt * lt * -120.f), (vf).4f)); }      // fit: fine alignment in front of the hole
      g = vmax(g, sel((w == 2.f) & ~s.fixed & ~b.stop, (vf)1.6f, z));      // after a tap on Stop the lock is open, also when the plan has it closed for some moments more
      g = vmax(g, sel(shutw & ~s.shut, (vf)1.6f, z)); g = vmax(g, sel(~shutw & s.shut, (vf)1.6f, z)); idle = sv & (b.ref[GATE] == 1.f) & (b.soc < 1.f); g = vmax(g, sel(idle | ((w == 3.f) & ~b.stop), (vf)1.6f, z)); lag = sel(sv, vmax(lag, g), lag);
      // taking the plug out of the car: the fingers close only when the hand is at the middle of the grip. Robots that closed them 35 mm too far back got the plug out, but it hung forward and did not find its holder any more
      vf slid = vsqrt(eh[0] + 1e-9f); vi grab = (b.dir > 2.5f) & (w == 3.f) & (b.ph * CDT > 5.8f); lag = sel(grab, vmax(lag, (slid - .010f) * 120.f), lag);      // slid: hand against its place in the plan. At 23 mm the plan stands still
      // reward: flap and plug where the plan wants them, in the right state; pushing against the rim of the hole costs
      vi right = (shutw == s.shut) & (inHand ? (vi)(s.in == 0) | (vi)(lp < .02f) : sock ? (vi)(s.in == 2) & (((w == 2.f) == s.fixed) | b.stop) : (vi)(s.in == 1));
      rs = G.flapw * (.6f * vexp(ef_ * ef_ * -40.f) + .4f * vexp(ef_ * ef_ * -4.f)) + G.plugw * (.25f * vexp(lp * lp * -60.f) + .2f * vexp(lp * lp * -500.f) + .3f * vexp(te * -300.f) + .5f * vexp(te * -4000.f) + .2f * vexp(lt * lt * -6.f) + .3f * vexp(lt * lt * -60.f)) + G.latch * sel(right, one, z) - .5f * vmin(b.tc.face * .05f, one) - .1f * vmin(b.tc.guide * .01f, one) + 1.4f * fit;
      // the last centimetres of a finger: right hand at the flap (part 2) and at the display (part 3), left hand when it shuts the flap
      { vf t = b.ph * CDT; vi t3 = b.dir > 2.5f, rf = t3 ? (vi)((t > .9f) & (t < 2.6f)) : (vi)((t > 5.6f) & (t < 9.1f)), lf = t3 & (t > 16.8f) & (t < 19.f); auto tip = [&](vf e) { return .5f * vexp(e * -250.f) + .5f * vexp(e * -2500.f); }; rs += .8f * sel(rf, tip(eh[1]), one) + .4f * sel(lf, tip(eh[0]), one); }
      V3 hp = V3{k[6], k[7], k[8]} - V3{s.pp[0], s.pp[1], s.pp[2]}; vf held = vsqrt(dot(hp, hp) + 1e-9f); b.gap = sel(inHand, held, z); rs += .4f * sel(inHand, vexp(held * held * -400.f), one) + .4f * sel(inHand, vexp(held * held * -2500.f), one) + sel(grab, .4f * vexp(slid * slid * -400.f) + .8f * vexp(slid * slid * -5000.f), (vf)1.2f); fallen = sv & inHand & (s.in == 0) & (lp > .12f) & (held > .11f); b.dropped = b.dropped | fallen; }
#endif
    b.rate = sel(dv, one, vclamp(1.9f - 1.2f * lag, z, one));
    vf slip = z; for (int f = 0; f < 2; f++) { V3 q = {k[3 * f], k[3 * f + 1], k[3 * f + 2]}; V3 v = sim.vel(f ? FR : FL, q); slip += sel(foot[f] > 20.f, vmin(v.x * v.x + v.y * v.y, one), z); }
    vf r = G.pose * vexp(ej * -.45f) + G.base * vexp(ep * -45.f) + G.ori * vexp(eo * -8.f) + G.feet * vexp(ef * -45.f) + G.hands * (.65f * vexp(eh[0] * -90.f) + .35f * sel((pq > 790.f) | sv, vexp(eh[1] * -90.f), vexp(eh[1] * -20.f))) + G.chest * vexp(ec * -5.f);
    vf dr = G.door * (.6f * vexp(ad * ad * -60.f) + .4f * vexp(ad * ad * -6.f)) + G.latch * sel((op & (want | ~b.s.latched)) | (~op & (~want | b.s.latched)), one, sel(op, vclamp(vmax(b.tc.pull[0], b.tc.pull[1]) * (.6f / M.latchF), z, (vf).6f), .6f - vmin(b.s.dq[3] * 5.f, (vf).6f))), gr = G.grip * (.6f * sel(hold, vmin(hand[0] * .08f, one), one) + .4f * sel(b.ref[52] > .9f, vmin(hand[1] * .08f, one), one)) + G.prog * b.rate + G.fine * (.6f * sel((b.ref[51] > .05f) | (b.nxt[51] > .05f), vexp(eh[0] * -1500.f - ew[0] * 1.5f), one) + .4f * sel((b.ref[52] > .05f) | (b.nxt[52] > .05f), vexp(eh[1] * -1500.f - ew[1] * 1.5f), one));      // the last term: 25 mm beside handle, post or rim is already worth much less
    vf pen = G.rate * rate + G.tau * tq * (1.f / 29) + G.limit * li + G.self * vmin(self * .01f, (vf)2.f) + G.hard * vmin(vmax(hard - 40.f, z) * .01f, (vf)2.f) + G.slip * slip + G.speed * sp * .1f + G.calm * sway; r = r + sel(sv, rs, dr) + gr - pen;
#ifdef SERVICE
    // standing calmly: a load on the feet that jumps from step to step is trembling. Robots that got full marks while they trembled at the end never came to rest, so their mission never counted as finished. They bounced in the knees with 6 Hz, a swing that the controller itself kept up: at rest the speed of the joints costs too
    if (any(sv)) { vf F = foot[0] + foot[1], jump = vmin(vabs(F - b.load) * .01f, (vf)2.f); b.stand += (F - b.stand) * .1f; vi end = b.ph > lens(b) - 12.f, rest = end | idle; r -= sel(sv & (b.load >= 0.f), jump * sel(rest, (vf).45f, (vf).15f) + G.rate * rate * sel(rest, (vf)4.f, one) + sel(rest, .03f * vmin(sp, (vf)25.f), z), z); r += sel(sv & end & b.good, one, z); b.load = F; }
#endif
    // driving: wheel and pedals follow the drive; the same numbers as in hall 1, scaled to the height of the other parts
    vi lostw = b.good & 0; if (any(dv)) { if (traffic) traffic(*this, b); drive(b, dv); vf hp[2]; hands(hp); for (int h = 0; h < 2; h++) { vf d = hp[h] - phi0[h] - b.s.dq[0]; b.slip[h] = sel(dv, d - 6.2831853f * vfloor(d * .159154943f + .5f), z); }
      vf es = b.s.dq[0] - b.dr[0][0], et = b.s.dq[1] * 2.2936f - b.dr[0][1], eb = b.s.dq[2] * 2.2936f - b.dr[0][2]; auto two = [](vf e, float f, float g) { vf a = e * f, h = e * g; return .5f * vexp(-a * a) + .3f * vexp(-h * h) + .2f / (1.f + h * h * .25f); };
      vf q = two(es, 12.f, 2.5f) + .6f * two(et, 12.f, 3.f) + .6f * two(eb, 12.f, 3.f) - .24f * vabs(et) - .72f * vabs(eb) - .3f * vmin(vabs(es), (vf)1.5f);
      // both hands hold the rim at the point they gripped; this point turns with the wheel. Until build 0.114 nothing asked for this, and one hand hung in the air
      vf away = z; for (int h = 0; h < 2; h++) { V3 g = V3{k[6 + 3 * h], k[7 + 3 * h], k[8 + 3 * h]} - v3(M.wc); vf x = dot(g, v3(M.wa)); V3 u = g - v3(M.wa) * x; vf y = vsqrt(dot(u, u) + 1e-12f) - (NVE ? M.wR - .01f : .125f); away = vmax(away, vsqrt(x * x + y * y + 1e-12f)); q += .22f * vexp(eh[h] * -300.f) + .22f * vexp(eh[h] * -3000.f) + .14f * vmin(rim[h] * .05f, one); }
      q += .2f * vexp(ec * -20.f);
      vf wy = sel((b.dr[2][2] > .03f) | ((b.dr[3][2] > .03f) & (b.dr[0][1] < .05f)), (vf)M.by, (vf)M.ty), dy = sim.p[FR].y - wy; const vf *Q = sim.R[FR]; float ex = M.fh[2] - .055f, hx = M.face[0] + M.fts * ex, hzz = M.face[2] + M.ftc * ex; vi br = wy > (vf)(.5f * (M.by + M.ty)); vf thp = sel(br, b.dr[0][2], b.dr[0][1]) * .436f, dx = sim.p[FR].x + Q[0] * .085f - Q[2] * .0354f - (M.px + hx + hzz * thp);
      q += .8f * (.5f * vexp(-dy * dy * 1200.f - dx * dx * 500.f) + .5f - 4.f * vmin(vabs(dy), (vf).2f) - 3.f * vmin(vabs(dx), (vf).2f)) - 2.f * vmin(b.s.dq[1], b.s.dq[2]) + .15f * vmin(b.tc.pedal[0] * .02f, one) + .15f * vexp(ep * -60.f) + .1f * vexp(eo * -8.f);
      r = sel(dv, 2.4f * q - pen, r); vi free = (away > .06f) | (vabs(es) > 1.2f); b.lost = sel(dv & free, b.lost + CDT, vmax(b.lost - CDT, z)); lostw = dv & (b.lost > .6f); b.err[0] += z; vi lg = dv & (b.dt > 1.f); vf n = CDT / vmax(b.dt - 1.f, (vf)CDT), p = b.part[6]; b.part[6] = sel(lg, vsqrt(p * p + (es * es - p * p) * n + 1e-12f), p); b.part[7] = sel(lg, b.part[7] + (.5f * (vabs(et) + vabs(eb)) - b.part[7]) * n, b.part[7]); }      // over the whole drive: mean square of the steering error, mean pedal error
    vi off = (pe > .32f) | (eo > .75f) | (ground > 15.f) | (ad > .60f); off |= fallen; b.stuck = sel((b.rate < .15f) & ~idle, b.stuck + CDT, z); if (mode) off = (ground > 15.f) | fallen; off &= ~b.limp; b.bad = sel(off, b.bad + CDT, vmax(b.bad - CDT, z)); done = b.bad > (mode ? .3f : .12f); if (!mode) done |= b.stuck > 3.f; done |= lostw; done |= ((vi)b.s.p[2] & 0x7f800000) == 0x7f800000; done |= ((vi)b.s.q[20] & 0x7f800000) == 0x7f800000; done |= vabs(b.s.v[0]) > 30.f;
    r = sel(done, r - G.fail, r); r = sel(((vi)r & 0x7f800000) == 0x7f800000, z, r); rew = r; b.rew = r; b.part[0] = vexp(ep * -45.f); b.part[1] = vexp(ef * -45.f); b.part[2] = vexp(eh[0] * -90.f); b.part[3] = vexp(ad * ad * -60.f); b.part[4] = vexp(ej * -.45f); b.part[5] = pen;
    vi in_ = b.s.latched & (seat > 100.f) & (b.s.p[1] < .10f) & (vabs(b.s.p[0]) < .12f) & (eh[0] < .0012f) & (eh[1] < .0012f) & (rim[0] > 1.f) & (rim[1] > 1.f), ou = b.s.latched & (b.s.p[2] > .62f) & (b.s.p[1] > .62f) & (foot[0] + foot[1] > 200.f) & (pe < .3f); b.good = (b.dir > 0.f ? in_ : ou) & (b.dir > 0.f ? b.ph > (vf)(P.len - 12.f) : b.ph < 12.f); b.good = dv ? (vi)(b.dt > b.dT + 1.f) : b.good;
#ifdef SERVICE
    if (any(sv)) { vi two_ = (b.s.in == 2) & b.s.fixed & ~b.s.shut, three = (b.s.in == 1) & b.s.shut & b.stop; b.good = sv ? (vi)(b.ph > lens(b) - 12.f) & (b.stand > 200.f) & (pe < .3f) & (b.dir > 2.5f ? three : two_) : b.good; }
#endif
    // a finished part continues with the next one: enter - (drive) - leave - enter ...
    b.hold = sel(b.good, b.hold + CDT, z); vf wait = (vf)(mode == 2 || (mode == 3 && service) ? 1.19f : .4f); vi go = b.good & (b.hold >= wait) & (b.hold - CDT < wait) & ~done; if (any(go) && mode != 1) { if (!mode) go &= b.rng.uni() < G.chain; b.stages -= go; if (mode == 3) { vi e = go & dv, ok = e & (b.part[6] < TRIP_STEER) & (b.part[7] < TRIP_PEDAL); b.drove = (b.drove & ~e) | ok; for (int l = 0; l < W; l++) if (e[l] && !b.seen[l]) { __atomic_fetch_add(&driven[0], 1, __ATOMIC_RELAXED); if (ok[l]) __atomic_fetch_add(&driven[1], 1, __ATOMIC_RELAXED); } } vi nx = mode == 3 ? go & (service ? b.dir != 3.f : b.dir >= 0.f) : go; vf to = sel(b.dir > 0.f, (vf)(D.n && G.drive > 0 ? 0.f : -1.f), sel(dv, (vf)-1.f, (vf)(service ? 2.f : 1.f)));
#ifdef SERVICE
      { vi a3 = b.dir > 2.5f, a2 = sv & ~a3; to = sel(a3, one, sel(a2, (vf)3.f, to)); b.ph = sel(nx & (a3 | (to > 1.5f)), z, b.ph); vi fresh = nx & (b.dir < 0.f) & (vi)-(int)service; if (any(fresh)) { b.soc = sel(fresh, (vf)SOC0, b.soc); b.stop &= ~fresh; } }
#endif
      part(b, nx, to); refs(b);
#ifdef SERVICE
      { vi fresh = nx & (b.dir > 1.5f) & (b.dir < 2.5f); if (any(fresh)) begin(b, fresh); }
#endif
    }
    // show (mode 2): a fallen robot lies for 3 s, then it tries again
    out = b.t >= G.horizon - 1e-4f; if (mode == 1) out |= b.good & (~sv | (vi)(b.hold > 1.19f)); if (mode == 3) out |= b.good & (service ? b.dir == 3.f : b.dir < 0.f) & (b.hold > (service ? 1.19f : .39f));      // the same time of standing still as in the hall
    if (mode == 2) { b.limp |= done | (b.stuck > 9.f); b.limpT = sel(b.limp, b.limpT + CDT, z); vi up = b.limpT > 3.2f; if (any(up)) { reset(b, up, false); refs(b); } out = b.good & 0; done = out; } out &= ~done; b.ret += r; b.len += 1.f; b.err[0] += pe; b.err[1] += hl; b.err[2] += ad; b.err[3] += b.rate;
  }
  // a whole trip only counts when its drive was good: steering error below 5 degrees (root mean square), pedals below 5 % (mean). Without this rule a robot that only holds the wheel passed 98 % of the trips
  static constexpr float TRIP_STEER = .0873f, TRIP_PEDAL = .05f; static inline int driven[2] = {0, 0};      // tests of the whole trip: drives that came to their end, and good ones
  static inline int lostAt[2][36] = {};      // tests: tries that did not reach the end, by the place in the plan (half seconds)
  // numbers for the log: return, length, mean errors (pelvis m, left hand m, door rad), speed of the plan, good ends enter / leave, tries enter / leave, phase reached
  // tests count one try of every robot: of a second one the end of the test would show only the early failures
  vi count(Block &b, vi en) { vi c = mode ? en & ~b.seen : en; b.seen |= en; return c; }
  void log(Block &b, vi en, vi d, double *s) { for (int l = 0; l < W; l++) if (en[l]) { s[0] += b.ret[l]; s[1] += b.len[l]; for (int i = 0; i < 4; i++) s[2 + i] += b.err[i][l]; int o = b.dir[l] < 0; if (service_() && b.dir[l] > 1.5f) { int q = 20 + 3 * (b.dir[l] > 2.5f); s[q] += 1; s[q + 1] += b.good[l] != 0; s[q + 2] += b.ph[l] / (set(b.dir[l]).len - 1); } else if (b.dir[l] != 0) { s[6 + o] += b.good[l] != 0; s[8 + o] += 1; } else { s[12] += 1; s[13] += b.good[l] != 0 || !d[l]; s[14] += b.part[6][l] * b.part[6][l]; s[15] += b.part[7][l]; } s[16] += b.stages[l]; s[17] += service ? b.stages[l] >= 5 && b.drove[l] : D.n && G.drive > 0 ? b.stages[l] >= 3 && b.drove[l] : b.stages[l] >= 2; float x = b.ph[l] / (set(b.dir[l]).len - 1); s[10] += o ? 1 - x : x; if (mode && b.dir[l] != 0 && !b.good[l] && b.dir[l] < 1.5f) __atomic_fetch_add(&lostAt[o][(int)(x * 35.99f)], 1, __ATOMIC_RELAXED); if (!mode && b.dir[l] != 0) { int q = (int)(x * NBIN); q = q >= NBIN ? NBIN - 1 : q; float *B = bins[b.dir[l] > 1.5f ? (int)b.dir[l] : o], a = .003f, t = 0; for (int k = 0; k < NBIN; k++) { B[k] = B[k] * (1 - a) + a * (d[l] ? (k == q ? .8f : 0.f) + .2f / NBIN : 1.f / NBIN); t += B[k]; } for (int k = 0; k < NBIN; k++) B[k] /= t; } } }
#ifdef HALL5
  // Hands and feet are held near those of the car driver (key anchor= with teacher= and bc=). In the car the teacher is always asked, in the truck never, in between with the chance (1 - lam) to the power "anchor": on average a weight that falls from 1 to 0
  int anchor = 0;
#endif
  vi teacher(Block &b) {
#ifdef HALL5
    if (anchor > 0) { float w = 1; for (int i = 0; i < anchor; i++) w *= 1 - veh / 16.f; return ~(vi)(b.rng.uni() < w); }
#endif
    vi t = (vi)(b.dir == 0.f) & 1 & (vi)-(int)(!oneTeacher); if (service_()) t = serving(b) ? ((vi)(b.dir < known) & 1) - 1 : t; return t; } bool oneTeacher = false; float known = 0;                // 0: door and seat, 1: driving, -1: nobody (a part of the service that is new). known: parts of the service below this number belong to the old skills. oneTeacher: one policy knows both
};
}
