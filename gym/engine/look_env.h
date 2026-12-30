// TanitRLGym hall 4: learn where to look while driving. The "looking brain": ten decisions per second.
// It decides three things: where the head turns, when the manoeuvre starts ("go"), how much slower than allowed the car drives.
// Steering and pedals are not its business: a path follower says what wheel and pedals should do, and hands and feet do it (in the hall the policy of hall 3 with the
// whole body physics, during the training a model of its delay and errors). The car moves by what the wheel and the pedals really do, not by what was wanted.
// Nothing in the reward says where to look. The robot only knows what its eye has recognised, with the misses and errors of a real detector (look_eye.h, measured), and keeps it as a mental map.
// Axes: x forward, y left, metres of a real car, seconds, radians. Right-hand traffic, driver on the left. Directions of windows, posts and mirrors are measured in the 3D model of the rig.
#pragma once
#include "nn.h"
#include "look_eye.h"
namespace look {
enum { NV = 16, NZ = 6, MT = 16, MS = 12, RS = 25, RF = 7, NT = 3, NP = 37, NR = RS * RF + NT, NM = NR + NZ + 6 };      // other road users, places to look at, remembered ones, of these on the display; mental map: roles, numbers per role, room left/right/ahead, all numbers
enum Nav { FOLLOW, LEFT, RIGHT, MERGE, CROSS, TURN, TURNL, ZEBRA, PASS, ROUND, RESCUE, NAVS };      // RESCUE: like FOLLOW, but an ambulance comes from behind. The robot only hears a siren (World::siren)
enum Rule { NONE, GIVEWAY, PRIORITY, RED, GREEN, EQUAL, ZEBRAS };               // EQUAL: no sign, who comes from the right goes first
enum Kind { NOTHING, CAR, TRUCK, BIKE, PED, MOTO, AMB, KINDS };
enum Head { FREE, FIXED, SCAN, KNOWS, SCHOOL, WANDER };                                // WANDER: only during the training, the eyes jump by chance, so that the brain learns what each look is worth. SCHOOL: for comparison, looks as a driving school teaches it, written by hand for each situation. KNOWS: for comparison, the brain is told about every road user
enum Stream { ALONE, LANE_LEFT, LANE_RIGHT, FROM_LEFT, FROM_RIGHT, BIKES, ONCOMING, RING, WALK, PARKED, STREAMS };      // traffic without end: a car that has gone far away comes back at the other end behind a new gap
static constexpr float PI = 3.14159265f, DEG = PI / 180, DT = .1f, TICK = .02f, LANE = 3.5f, HL = 2.3f, HW = 1.f, AXLE = 2.76f, REAR = 1.38f, FOV = 35 * DEG, HOLD = .4f, NECK = 110 * DEG, NECKV = 5.f, NECKA = 30.f;
static constexpr float EYE[3] = {.09f, .385f, 1.28f}, MIR[3][2] = {{.6f, 1.f}, {.6f, -1.f}, {.576f, -.054f}};      // eye; middle of the left, right and cabin mirror (forward, left) from the middle of the car
static constexpr float PLACE[NZ] = {1.52f, .86f, 0.f, -.55f, -1.22f, -1.46f};  // where the head turns to for: left window, left mirror, road, cabin mirror, right mirror, right window
enum { ROAD = 2 };
static constexpr float CORNER = 3.6f;                                          // the houses end this far before the line: from the line a driver can see along the side road, as at a real crossing
static constexpr float WMAX = 2.6f;                                            // steering by wire: 13 : 1 around the middle, 147 degrees at the lock
// numbers of the car that hall 5 replaces by those of its vehicle (truck.h): rear end, way until the rear end is through, how it brakes, plans and turns
static constexpr float HR = HL, CLR = 0, SOFT = 900, BMAX = 9, ACC = 2.3f, START = .45f, STOP2 = 9, STOPT = .3f, EASE2 = 4.8f, EASET = .5f, CALM = 7.5f, PULL = 2.6f, VTOP = 99, VTURN = 4.3f, VTURNL = 6.f, VROUND = 6.6f, VPASS = 7.5f, LCT = 3.2f, EXT = 0, WAIT = 1, GAP = 1, ROOM = 0, HEAD = 0, POFF = 0, PBACK = 13, SW = 0;
static constexpr float RL = 11.5f, RE = 14.f, RA = .9045f, RCY = 1.75f, RCX = 15.9f;      // roundabout: radius of its lane and of the way in, half of the arc for "straight on", middle (left of the own lane, behind the line)
struct Pose { float x, y, s, c, hl; };                                         // one body of the own vehicle: middle, direction, half length
struct Rnd { uint32_t s; uint32_t next() { s ^= s << 13; s ^= s >> 17; s ^= s << 5; return s; } float u() { return (next() >> 8) * (1.f / 16777216.f); } float r(float a, float b) { return a + (b - a) * u(); } bool p(float q) { return u() < q; } float g() { return (u() + u() + u() - 1.5f) * 2.f; } };
INL float clampf(float v, float a, float b) { return v < a ? a : v > b ? b : v; }
INL float maxf(float a, float b) { return a > b ? a : b; } INL float minf(float a, float b) { return a < b ? a : b; } INL float absf(float a) { return a < 0 ? -a : a; }
INL void sc(float a, float &s, float &c) { vf x = (vf)a, p, q; vsincos(x, p, q); s = p[0]; c = q[0]; }
INL float wrap(float a) { while (a > PI) a -= 2 * PI; while (a < -PI) a += 2 * PI; return a; }
static inline float atn2(float y, float x) { float ax = absf(x), ay = absf(y), mx = maxf(ax, ay) + 1e-20f, a = minf(ax, ay) / mx, s = a * a, r = ((-0.0464964749f * s + 0.15931422f) * s - 0.327622764f) * s * a + a; if (ay > ax) r = 1.57079637f - r; if (x < 0) r = PI - r; return y < 0 ? -r : r; }
INL float handWheel(float road) { float a = absf(road), w = WMAX * (1 - sexp(-5 * a)); return road < 0 ? -w : w; }
INL float roadWheel(float hand) { float a = minf(absf(hand), WMAX * .985f), r = -slog(1 - a / WMAX) * .2f; return hand < 0 ? -r : r; }
#ifdef HALL5
#include "truck.h"
#define VEHICLE : Veh
#else
#define VEHICLE
enum { VIEWS = 4, ND = 0 };
#endif
struct Size { float hl, hw, top; };
INL Size sizeOf(int kind, int col) { return kind == TRUCK ? (col & 1 ? Size{5.9f, 1.26f, 3.55f} : Size{2.96f, 1.f, 2.66f}) : kind == AMB ? Size{2.96f, 1.f, 2.8f} : kind == BIKE ? Size{.9f, .3f, 1.78f} : kind == MOTO ? Size{1.05f, .38f, 1.65f} : kind == PED ? Size{.25f, .28f, 1.72f} : Size{2.3f, .93f, 1.5f}; }
struct Car { float x, y, v, h, hl, hw, top, v0, brakeAt, brakeFor, s, d, eb; int kind, brake, on, col, st, sig, way; float em, ex, ey, ek; };      // h: heading; brakeAt: moment of a sudden braking, -1: waits at the line of the side road; em, ex, ey, ek: errors of the detector that last (look_eye.h); people: moment at which they begin to walk; s, way: place on the way through the roundabout; d: metres driven; eb: error of the eye that stays the same for a while; sig: indicator
struct Mem { float x, y, vx, vy, p, q, w, t; int on, kind, flag, hits, miss; float P[3], Q[4], V[3]; };       // a remembered road user (Kalman filter): place, speed, when it was last seen; P, Q, V: how uncertain place, both together, and speed are (xx, xy, yy); p, q, w: their means
struct Det { float x, y, vx, vy, sp, sv; int kind, flag; };                   // one recognised road user in one picture: place, speed (street), their errors; flag 1: brakes, 2: indicates that it leaves
// Ways as tables: every curve is a row of pieces with constant curvature, smoothed over a few metres
struct Way { enum { N = 128 }; float x[N], y[N], h[N], k[N], ds, L;
  void make(int n, const float *kk, const float *ll, float ramp) { L = ramp; for (int i = 0; i < n; i++) L += ll[i]; ds = L / (N - 1); auto I = [&](float s) { float o = ramp / 2, r = 0; for (int i = 0; i < n; i++) { float a = clampf(s - o, 0, ll[i]); r += a * kk[i]; o += ll[i]; } return r; };      // integral of the curvature
    float X = 0, Y = 0, H = 0; for (int i = 0; i < N; i++) { float s = i * ds, q = (I(s + ramp / 2) - I(s - ramp / 2)) / ramp; x[i] = X; y[i] = Y; h[i] = H; k[i] = q; float sn, cs; sc(H + q * ds * .5f, sn, cs); X += cs * ds; Y += sn * ds; H += q * ds; } }
  void at(float s, float &px, float &py, float &ph, float &pk) const { if (s <= 0) { px = s; py = ph = pk = 0; return; } float f = s / ds; if (f < N - 1) { int i = (int)f; float g = f - i; auto l = [&](const float *a) { return a[i] + (a[i + 1] - a[i]) * g; }; px = l(x); py = l(y); ph = l(h); pk = l(k); return; } float sn, cs, m = s - L; sc(h[N - 1], sn, cs); px = x[N - 1] + cs * m; py = y[N - 1] + sn * m; ph = h[N - 1]; pk = 0; } };
struct Tables { Way right, left, ring[3]; float in[2][2], out[2][2], ringM[3]; bool ok = false;      // turns; ring: leaves one exit earlier (N to W), straight on, one later. in, out: metres on the way of a turn (0 right, 1 left) between which the own car stands in the first or second conflict zone
#ifdef HALL5
  // Right turn: which part of the cycle path tractor and trailer block, for every half metre of the way. back, front: metres after the start of the way; back > 1e8: nothing blocked
  enum { SW_ = 84 }; float back[SW_], front[SW_];
  // the same for a vehicle with a trailer: it drives the way once, and the zones are where any part of it has been
  void make(Veh V = Veh()) { if (ok) return; const float q1 = 7 + V.EXT, q2 = 9 + V.EXT; { float k[1] = {-1 / q1}, l[1] = {q1 * PI / 2}; right.make(1, k, l, 4); } { float k[1] = {1 / q2}, l[1] = {q2 * PI / 2}; left.make(1, k, l, 4); } for (int q = 0; q < 3; q++) { float k[3] = {-1 / RE, 1 / RL, -1 / RE}, l[3] = {RE * RA, RL * (2 * RA + (q - 1) * PI / 2), RE * RA}; ring[q].make(3, k, l, 3); ringM[q] = 1.5f + RE * RA + RL * 7 * DEG; }
    const float lo[2][2] = {{-3.6f, -6.6f - V.EXT}, {2.4f, 5.9f + V.EXT}}, hi[2][2] = {{-1.9f, -5.2f - V.EXT}, {4.6f, 7.3f + V.EXT}}; for (int w = 0; w < 2; w++) { for (int z = 0; z < 2; z++) in[w][z] = 1e9f, out[w][z] = 0; const Way &W_ = w ? left : right; V.straight(0, -8, 0); for (float s = -8; s < 64; s += .1f) { float px, py, ph, pk, sn, cs; W_.at(s, px, py, ph, pk); V.pull(1, pk, ph, px, py, .1f); const int at = !w && s > -2.05f ? (int)((s + 2.05f) * 10) : -1; const bool keep = at >= 0 && at % 5 == 0 && at / 5 < SW_; if (keep) back[at / 5] = 1e9f, front[at / 5] = -1e9f;
      if (keep) for (int b = 0; b < 1 + V.trailer(); b++) { sc(b ? V.th : ph, sn, cs); float X[4], Y[4]; const float A_[4] = {1, 1, -1, -1}, B_[4] = {1, -1, -1, 1}; for (int i = 0; i < 4; i++) { const float f = b ? A_[i] * V.half() : V.REAR + A_[i] * V.HL, g = B_[i] * V.HW; X[i] = (b ? V.tx : px) + f * cs - g * sn; Y[i] = (b ? V.ty : py) + f * sn + g * cs; }
        for (int i = 0; i < 4; i++) { const int j = (i + 1) % 4; const float d = Y[j] - Y[i]; float t0 = 0, t1 = 1; if (absf(d) < 1e-5f) { if (absf(Y[i] + 2.75f) > .6f) continue; } else { const float u = (-3.35f - Y[i]) / d, v_ = (-2.15f - Y[i]) / d; t0 = maxf(t0, minf(u, v_)); t1 = minf(t1, maxf(u, v_)); if (t0 > t1) continue; } const float x0 = X[i] + (X[j] - X[i]) * t0, x1 = X[i] + (X[j] - X[i]) * t1; back[at / 5] = minf(back[at / 5], minf(x0, x1)); front[at / 5] = maxf(front[at / 5], maxf(x0, x1)); } }
      for (int b = 0; b < 1 + V.trailer(); b++) { sc(b ? V.th : ph, sn, cs); float a = 1e9f, e = -1e9f; for (int i = 0; i < 4; i++) { float f = b ? (i & 1 ? V.half() : -V.half()) : i & 1 ? V.REAR + V.HL : V.REAR - V.HL, g = i & 2 ? V.HW : -V.HW, y = (b ? V.ty : py) + f * sn + g * cs; a = minf(a, y); e = maxf(e, y); } for (int z = 0; z < 2; z++) if (e > lo[w][z] && a < hi[w][z]) { in[w][z] = minf(in[w][z], s); out[w][z] = maxf(out[w][z], s); } } } } ok = true; } };
struct Fleet { Veh v[VEHICLES]; Tables tb[VEHICLES]; bool ok; void make() { if (ok) return; for (int k = 0; k < VEHICLES; k++) { v[k] = k < FAMILY ? vehicle(k / (FAMILY - 1.f)) : stranger(k); tb[k].ok = false; tb[k].make(v[k]); } ok = true; } };
alignas(64) inline uint8_t FLEET[sizeof(Fleet)]; INL Fleet &fleet() { return *(Fleet *)FLEET; }
#else
  void make() { if (ok) return; { float k[1] = {-1 / 7.f}, l[1] = {7 * PI / 2}; right.make(1, k, l, 4); } { float k[1] = {1 / 9.f}, l[1] = {9 * PI / 2}; left.make(1, k, l, 4); } for (int q = 0; q < 3; q++) { float k[3] = {-1 / RE, 1 / RL, -1 / RE}, l[3] = {RE * RA, RL * (2 * RA + (q - 1) * PI / 2), RE * RA}; ring[q].make(3, k, l, 3); }
    // zones across the way: right turn: cycle path (y -1.9 to -3.6), people (-5.2 to -6.6); left turn: lane of the oncoming cars (2.4 to 4.6), people (5.9 to 7.3)
    const float lo[2][2] = {{-3.6f, -6.6f}, {2.4f, 5.9f}}, hi[2][2] = {{-1.9f, -5.2f}, {4.6f, 7.3f}}; for (int w = 0; w < 2; w++) for (int z = 0; z < 2; z++) { in[w][z] = 1e9f; out[w][z] = 0; const Way &W_ = w ? left : right; for (float s = -8; s < 40; s += .1f) { float px, py, ph, pk, sn, cs; W_.at(s, px, py, ph, pk); sc(ph, sn, cs); float a = 1e9f, b = -1e9f; for (int i = 0; i < 4; i++) { float f = i & 1 ? REAR + HL : REAR - HL, g = i & 2 ? HW : -HW, y = py + f * sn + g * cs; a = minf(a, y); b = maxf(b, y); } if (b > lo[w][z] && a < hi[w][z]) { in[w][z] = minf(in[w][z], s); out[w][z] = maxf(out[w][z], s); } } } ok = true; } };
#endif
struct World VEHICLE {
  Rnd r; Car c[NV]; Mem mem[MT]; Det ghost; float ghS, late; int nav, rule, go, done, prog, wall, why, goMask, sky, glances, own_, needless; float siren, sirenAt, sirenFor, pot, t, v, vref, line, laneEnd, yaw, yawv, side, m0, slow, light, cross0, still, T, will, signV, signT, zt[NZ], gaze[NZ], held, off, body, away;
  float x, y, psi, rx, ry, wh, gas, brk;                                       // middle of the car, heading, rear axle; wheel (right = plus) and pedals as they really are
  float sv[STREAMS], sm[STREAMS], sl[STREAMS]; int knows; float ease, gz, gzT;                       // streams: speed, mean free time between two cars (on top of the least), least
  float s0, len, sp, gf, bf, gw, bw, pz, tauW, tauP, nw, ng, ob0, ob1; int path;             // path: start, length, progress; pedals: what the foot should do now (gf, bf), what the driving needs (gw, bw), time until the foot is over the other pedal (pz); delay and errors of the hands in the training; ob: rear and front end of the thing in the way
  // sky: 0 day, 1 dusk, 2 night, 3 rain, 4 fog. own_: the picture of a real detector is used instead of the model of its errors
#ifdef HALL5
  float crowd = 0;                                                              // only while practising: up to this share less room between the cyclists at a right turn
  int who, second; float right_;      // who: the road user who had to brake hardest because of us; second: 1 after the line, when the driver has to decide again; right_: seconds that the eyes have spent on the right side lately, fading with a time constant of 6 s
  float strict;            // only while practising a right turn: braking (m/s2) of a cyclist that already counts as a mistake; 0: 3.8 as in every test
  float trapAt; int trapOn;      // only while practising, see trap()
  float stood;                   // seconds that the truck has been standing on the cycle path
  float haltAt, haltFor, haltTo;      // halt: only while hands and feet practise (carmain.cpp), a sudden stop in the middle of a turn: metres after its start, seconds, speed
  int which;                                                                    // number of the vehicle in the fleet; the one who starts a situation chooses it
  const Tables &mine(const Tables &) const { return fleet().tb[which]; } void take() { static_cast<Veh &>(*this) = fleet().v[which]; }
  bool plain(float a, float d) const { return !blocked(a) && over(a, d, 1.5f) > .5f; }
  int bodies() const { return 1 + trailer(); } Pose pose(int b) const { Pose p; p.x = b ? tx : x; p.y = b ? ty : y; p.hl = b ? half() : HL; sc(b ? th : psi, p.s, p.c); return p; }
#else
  static const Tables &mine(const Tables &tb) { return tb; } static void take() {} static bool plain(float a, float) { return !blocked(a); }
  static constexpr int bodies() { return 1; } Pose pose(int) const { Pose p; p.x = x; p.y = y; p.hl = HL; sc(psi, p.s, p.c); return p; }
#endif
  bool town() const { return nav >= CROSS && nav <= ROUND; } bool free_() const { return nav == FOLLOW || nav == RESCUE; }
  int kindOf() { float q = r.u(); return q < .15f ? TRUCK : q < .27f ? MOTO : CAR; }
  // -------------------------------------------------------------- a new situation
  Car &put(int i, float px, float py, float pv, float ph, int kind) { Car &k = c[i]; int col = (int)(r.next() % 8); Size s = sizeOf(kind, col); k = {px, py, pv, ph, s.hl, s.hw, s.top, pv, 1e9f, 0, 0, r.r(0, 9), r.g(), kind, 0, 1, col, 0, 0, 0}; return k; }
  float gapTime(int s) { return sl[s] - (sm[s] + ease) * slog(1 - .97f * r.u()); }        // free time in front of the next car of this stream
  void lane(int i, float px, int s) { Car &k = put(i, px, s == LANE_LEFT ? LANE : -LANE, sv[s] + r.r(-.7f, .7f), 0, kindOf()); k.st = s; if (k.kind == MOTO) k.y += r.r(-.7f, .7f); }
  // a row of cars on a road across (0 from the left, 1 from the right)
  void walker(int &n, float px, float py, float dir, bool alongX, float wait) { if (n >= NV) return; bool child = r.p(.15f); float w = child ? r.r(1.2f, 2.6f) : r.r(.9f, 1.7f); Car &a = put(n++, px, py, wait > 0 ? 0 : w, alongX ? (dir > 0 ? 0 : PI) : dir * PI / 2, PED); a.v0 = w; a.brakeAt = wait; a.st = WALK; if (child) a.col = 3; else if (a.col == 3) a.col = 0; if (a.col > 5) a.col -= 6; }
  float ringTime(const Tables &tb, const Car &k) const { return (mine(tb).ringM[k.way % 3] + (k.way >= 3 ? RL * PI / 2 : 0) - k.s) / maxf(sv[RING], 1); }      // seconds until this car reaches the place where both ways into the ring have joined
  void ringPut(const Tables &tb, int i, float tm) { Car &k = put(i, 0, 0, sv[RING], 0, r.p(.12f) ? MOTO : r.p(.12f) ? TRUCK : CAR); if (k.kind == TRUCK) { k.col &= ~1; Size s = sizeOf(TRUCK, 0); k.hl = s.hl; k.hw = s.hw; k.top = s.top; } float q = r.u(); k.way = q < .30f ? 1 : q < .45f ? 2 : q < .68f ? 0 : q < .84f ? 4 : 5; k.st = RING; k.s = 0; k.s = ringTime(tb, k) * sv[RING] - tm * sv[RING]; ringPlace(tb, k); }      // ways: 0 to 2 from the left (leaves before us, straight on, later), 4 comes towards us and leaves before us, 5 towards us and to our right
  void ringPlace(const Tables &tb, Car &k) const { const Way &w = mine(tb).ring[k.way % 3]; float px, py, ph, pk, x0 = -mine(tb).ring[1].x[Way::N - 1] / 2; w.at(k.s, px, py, ph, pk); px += x0; py -= RCY; if (k.way < 3) { k.x = line + RCX + py; k.y = RCY - px; k.h = wrap(ph - PI / 2); } else { k.x = line + RCX - px; k.y = RCY - py; k.h = wrap(ph + PI); } float end = w.L - RE * RA - 5; k.sig = k.s > end - 6 && k.s < w.L ? -1 : 0; }
#ifdef HALL5
#define CROWD * (crowd > 0 ? 1 - crowd * r.u() : 1.f)
#define HARD_ (strict > 0 && nav == TURN && lam > 0 ? strict : 3.8f)
#define GOING (go || second)      // a truck that waits before the cycle path and stands too far forward is to blame, too
#else
#define CROWD
#define HARD_ 3.8f
#define GOING go
#endif
  void reset(const Tables &tb, int want = -1, int wantRule = -1, int wantSky = -1) {
#ifdef HALL5
    const float kh = T == 0 ? 0 : hand;
#endif
    const bool begin = T == 0; const float kg = gf, kb = bf, kz = pz, k0 = gas, k1 = brk, k2 = wh;      // hands and feet stay where they are when the next situation begins
    take(); zero(c, sizeof c); zero(mem, sizeof mem); float q = r.u(); static constexpr float SHARE[NAVS] = {.07f, .09f, .09f, .08f, .16f, .10f, .11f, .08f, .08f, .09f, .05f}; nav = 0; while (nav < NAVS - 1 && q > SHARE[nav]) q -= SHARE[nav++]; if (want >= 0) nav = want;      // the difficult ones more often
    q = r.u(); sky = q < .40f ? 0 : q < .55f ? 1 : q < .70f ? 2 : q < .85f ? 3 : 4; if (wantSky >= 0) sky = wantSky;
    rule = NONE; go = done = prog = why = goMask = path = glances = needless = 0; siren = 0; sirenAt = nav == RESCUE ? 1e9f : r.p(.12f) ? r.r(.5f, 8) : 1e9f; sirenFor = r.r(4, 8); t = held = off = body = away = 0; x = y = psi = 0; rx = -REAR; ry = 0; wh = 0; sp = 0; slow = 0; side = m0 = 0; line = laneEnd = light = 1e9f; wall = 0; still = 0; will = 0; signV = 0; signT = -99; ob0 = ob1 = 1e9f; if (begin) yaw = r.r(-.1f, .1f), yawv = 0;      // the head stays where it is, too
    gzT = -1; if (begin) gz = 0; for (int i = 0; i < NZ; i++) gaze[i] = 0, zt[i] = -99;
#ifdef HALL5
    right_ = 0;
#endif
    tauW = r.r(.03f, .12f); tauP = r.r(.03f, .15f); nw = ng = 0;
    int n = 0; vref = town() ? r.r(8, 13) : free_() ? r.r(12, 28) : r.r(16, 30); if (sky == 4) vref = minf(vref, town() ? 10.f : 20.f); vref = minf(vref, VTOP); v = vref; cross0 = r.r(0, 2);
    if (!town()) {
      // the car ahead in the own lane; sometimes it brakes hard
      if (r.p(free_() ? .85f : .65f)) { Car &a = put(n++, r.r(18, 32) + v * (.8f + HEAD) + 4 * HEAD, 0, v * r.r(.86f, 1.f), 0, kindOf()); if (r.p(free_() ? .5f : .25f)) a.brakeAt = r.r(1.5f, 9), a.brakeFor = r.r(1.5f, 3.5f); }
      side = nav == LEFT || nav == MERGE ? 1.f : -1.f; if (nav == MERGE) laneEnd = r.r(110, 200) + v * 2 + 7 * ROOM;
      // behind us in the own lane: an ambulance, or somebody who is only fast
      if (nav == RESCUE) { float w = v + r.r(6, 11); Car &a = put(n++, -r.r(4, 11) * (w - v) - 12 - CLR, 0, w, 0, AMB); a.v0 = w; } else if (r.p(.45f)) { float w = v + r.r(0, 9); Car &a = put(n++, -r.r(3, 11) * (w - v + 1) - 12 - CLR, 0, w, 0, r.p(.3f) ? TRUCK : CAR); a.v0 = w; if (a.kind == TRUCK) a.col &= ~1, a.hl = 2.96f, a.hw = 1, a.top = 2.66f; }
      // the lanes beside: endless streams, on the left often faster from behind, on the right slower. Some drivers follow closely
      for (int q3 = -1; q3 <= 1; q3 += 2) { bool goal = q3 == side; if (nav == MERGE && !goal) continue; if (!goal && r.p(.4f)) continue; int st = q3 > 0 ? LANE_LEFT : LANE_RIGHT; sv[st] = maxf(6, v + (q3 > 0 ? r.r(-3, 9) : r.r(-6, 3))); sm[st] = (goal ? free_() ? r.r(1.f, 3.f) : r.r(.4f, 1.9f) : 3) * GAP; sl[st] = .55f; int most = goal ? 8 : 4; float px = 95 - r.u() * 30; for (int i = 0; i < most && n < NV && px > -125; i++) { lane(n, px, st); px -= c[n].hl + 2.3f + 2 + sv[st] * gapTime(st); n++; } }
      T = (nav == FOLLOW ? 13 : nav == RESCUE ? 24 : 20) * WAIT;
    } else {
      line = r.r(28, 55) + ROOM; wall = 1; T = 26 * WAIT; float q2 = r.u(); if (nav == TURN || nav == TURNL) rule = q2 < .5f ? GREEN : PRIORITY; else if (nav == CROSS) rule = q2 < .44f ? GIVEWAY : q2 < .70f ? EQUAL : q2 < .79f ? PRIORITY : q2 < .91f ? RED : GREEN; else rule = nav == ZEBRA ? ZEBRAS : nav == ROUND ? GIVEWAY : NONE; if (wantRule >= 0 && (nav == CROSS || nav == TURN || nav == TURNL)) rule = wantRule; if (rule == RED) light = r.r(4, 11);
      if (nav == CROSS) for (int q3 = 0; q3 < 2; q3++) {                         // 0: from the left (nearer lane), 1: from the right
        bool stop = rule == PRIORITY || rule == GREEN || (rule == EQUAL && !q3); int st = q3 ? FROM_RIGHT : FROM_LEFT; float lx = line + 3 + LANE * (.5f + q3), dir = q3 ? 1.f : -1.f; sv[st] = r.r(8, 14); sm[st] = (rule == EQUAL ? r.r(.8f, 3.2f) : r.r(1.5f, 5.f)) * GAP; sl[st] = .9f; float at = stop ? r.r(5, 7) : r.r(-3, 4); int most = stop ? 2 : 5;
        for (int i = 0; i < most && n < NV; i++) { Car &a = put(n++, lx, -dir * sv[st] * at, sv[st], dir * PI / 2, kindOf()); if (stop) a.brakeAt = -1; else a.st = st; at += (a.hl + 4.5f) / sv[st] + gapTime(st); } }
      if (nav == TURN) { sv[BIKES] = r.r(3.6f, 6.6f); sm[BIKES] = r.r(.7f, 4.f) * GAP CROWD; sl[BIKES] = .8f; if (!r.p(.15f)) { float px = x + r.r(-6 - CLR, 34 + ROOM); for (int i = 0; i < 6 && n < NV; i++) { put(n++, px, -2.75f, sv[BIKES] + r.r(-.15f, .15f), 0, BIKE).st = BIKES; px -= 1.8f + sv[BIKES] * gapTime(BIKES); } }
        if (r.p(.55f)) for (int i = 1 + (int)(r.u() * 3); i > 0; i--) { bool fw = r.p(.5f); walker(n, EXT + (fw ? line + 2 - r.r(-3, 14) : line + 11 + r.r(-3, 14)), -5.9f - EXT + r.r(-.5f, .5f), fw ? 1.f : -1.f, true, 0); } }
      if (nav == TURNL) { sv[ONCOMING] = r.r(8, 14); sm[ONCOMING] = r.r(1.2f, 4.5f) * GAP; sl[ONCOMING] = .9f; float px = line + r.r(5, 40); for (int i = 0; i < 6 && n < NV - 4; i++) { put(n, px, LANE, sv[ONCOMING], PI, kindOf()).st = ONCOMING; px += c[n].hl + 4.5f + sv[ONCOMING] * gapTime(ONCOMING); n++; } if (r.p(.6f)) for (int i = 1 + (int)(r.u() * 3); i > 0; i--) { bool fw = r.p(.5f); walker(n, EXT + (fw ? line + 2 - r.r(-3, 16) : line + 11 + r.r(-3, 16)), 6.6f + EXT + r.r(-.4f, .4f), fw ? 1.f : -1.f, true, 0); } }
      if (nav == ZEBRA) { for (int i = 1 + (int)(r.u() * 4); i > 0; i--) { bool l = r.p(.5f); float in = r.r(-1, 9), w = r.p(.25f) ? r.p(.35f) ? 1e8f : r.r(1.5f, 6) : 0; int j = n; walker(n, line + r.r(.9f, 3.4f), 0, l ? -1.f : 1.f, false, w); if (j < n) c[j].y = (l ? 1 : -1) * ((l ? 5.9f : 4.4f) + (w > 0 ? 0 : maxf(0, in) * c[j].v0)); }
        float px = line - r.r(6, 9); for (int i = 0; i < 4 && n < NV; i++) { if (r.p(.75f)) { Car &a = put(n++, px, -3.05f, 0, 0, r.p(.3f) ? TRUCK : CAR); if (a.kind == TRUCK) a.col &= ~1, a.hl = 2.96f, a.hw = 1, a.top = 2.66f; a.st = PARKED; a.v0 = 0; } px -= 6.6f; } }
      if (nav == PASS) { ob0 = line + 7 + POFF; Car &a = put(n++, 0, -.75f, 0, 0, r.p(.7f) ? TRUCK : CAR); if (a.kind == TRUCK) a.col &= ~1, a.hl = 2.96f, a.hw = 1, a.top = 2.66f; a.x = ob0 + a.hl; ob1 = ob0 + 2 * a.hl; a.st = PARKED; a.v0 = 0; a.sig = 2; for (int i = 0; i < 2; i++) if (r.p(.6f)) { Car &b = put(n++, i ? ob1 + r.r(4, 9) : line - r.r(4, 14), -3.05f, 0, 0, CAR); b.st = PARKED; b.v0 = 0; }
        sv[ONCOMING] = r.r(7, 12); sm[ONCOMING] = r.r(2.5f, 7.f) * GAP; sl[ONCOMING] = 1; float px = line + r.r(8, 60); for (int i = 0; i < 6 && n < NV - 1; i++) { put(n, px, LANE, sv[ONCOMING], PI, kindOf()).st = ONCOMING; px += c[n].hl + 4.5f + sv[ONCOMING] * gapTime(ONCOMING); n++; }
        if (r.p(.35f) && n < NV) { float w = r.r(9, 13); Car &b = put(n++, -w * r.r(3, 9) - CLR, LANE * .62f, w, 0, r.p(.6f) ? MOTO : BIKE); if (b.kind == BIKE) b.v = b.v0 = r.r(5, 8); } T = 32 * WAIT; }      // somebody comes from behind and wants to pass, too
      if (nav == ROUND) { sv[RING] = r.r(6, 8.5f); sm[RING] = r.r(.8f, 3.4f) * GAP; sl[RING] = 1.1f; float tm = r.r(-2, 3); for (int i = 0; i < 7 && n < NV; i++) { ringPut(tb, n, tm); tm += (c[n].hl + 3.5f) / sv[RING] + gapTime(RING); n++; } T = 28 * WAIT; }
      // a car ahead that drives through. Sometimes it brakes hard, so looking away from the road is not free of danger in town either
      if ((nav == CROSS || nav == TURN || nav == TURNL) && r.p(.5f) && n < NV) { Car &a = put(n++, r.r(16, 26) + v * HEAD, 0, v, 0, CAR); a.v0 = v * r.r(.8f, 1.1f); if (r.p(.45f)) a.brakeAt = r.r(.6f, 4), a.brakeFor = r.r(.8f, 2.4f); }
    }
    gf = gw = drag(v) / push(v); bf = bw = pz = 0; gas = gf; brk = 0; if (!begin) gf = kg, bf = kb, pz = kz, gas = k0, brk = k1, wh = k2;
#ifdef HALL5
    straight(psi, rx, ry); bp = brk; eg = gas; hand = kh; wp = 0; cut = kh; if (cut != 0) wh = 0;
#endif
    if (!own_) see(tb); else roll();
  }
  // -------------------------------------------------------------- the eye
  static bool ray(const Car &k, float sh, float ch, float ox, float oy, float dx, float dy, float &best) {
    float px = ox - k.x, py = oy - k.y, lx = px * ch + py * sh, ly = -px * sh + py * ch, ex = dx * ch + dy * sh, ey = -dx * sh + dy * ch, a = 0, b = best; const float o[2] = {lx, ly}, e[2] = {ex, ey}, m[2] = {k.hl, k.hw};
    for (int i = 0; i < 2; i++) { float d = absf(e[i]) < 1e-6f ? 1e-6f : e[i], t1 = (-m[i] - o[i]) / d, t2 = (m[i] - o[i]) / d; if (t1 > t2) { float q = t1; t1 = t2; t2 = q; } if (t1 > a) a = t1; if (t2 < b) b = t2; } if (a > b || a <= 0) return false; best = a; return true; }
  // posts and seats of the own car in this direction (degrees, left = plus), measured in the 3D model at the height of the horizon
#ifndef HALL5
  static bool blocked(float a) { a /= DEG; return (a > 22 && a < 31) || (a > 37.5f && a < 43.5f) || a > 119 || (a < -47 && a > -57) || (a < -61.5f && a > -67) || a < -101; }
  // Mirrors. The two outside are slightly curved (radius 1.4 m), as in a real car: they show 26 degrees on the left and 21 on the right, beginning at the own flank. The one in the cabin is flat: true size, straight back, but nothing beside the car.
  // A thing in the direction d (from the mirror) appears for the eye in the direction a, "small" times smaller
  static constexpr float MA[3] = {49 * DEG, -70 * DEG, -42 * DEG}, MW[3] = {5 * DEG, 2.5f * DEG, 9.5f * DEG}, SMALL[3] = {2.6f, 4.2f, 1.f}, SHIFT[3] = {.77f, -.72f, 0};
  static bool mirror(int m, float d, float &a) { d = m == 1 ? wrap(-PI - d) : wrap(PI - d); a = d / SMALL[m] - SHIFT[m] * MW[m]; bool in = absf(a) < MW[m]; a += MA[m]; return in; }
#endif
  Car house(int k) const { Car w{}; w.hl = 22; w.hw = 12; w.x = line - (nav == ROUND ? 9.f : CORNER) - 22; w.y = k ? 7.5f + 12 : -(6.5f + 12); if (nav == TURN || nav == TURNL) w.y += k ? EXT : -EXT; return w; }
  bool walls() const { return nav == CROSS || nav == TURN || nav == TURNL || nav == ROUND; }
  void signAt(float &sx, float &sy) const { bool l = rule == RED || rule == GREEN; sx = line + (l ? 11.f : rule == ZEBRAS ? -.4f : .5f); sy = l ? 0.f : -3.5f; }
  float signOf() const { return rule == RED ? 1.f : rule == GIVEWAY ? .6f : rule == EQUAL ? .3f : rule == ZEBRAS ? .15f : -.8f; }
  // everything that can be seen in this moment: calls f(road user, view 0 direct 1 left 2 right 3 cabin mirror, direction for the eye, width in pixels of the detector, visible share, distance)
  template <class F> void views(F f) const {
    float sn, cs; sc(psi, sn, cs); float sh[NV], ch[NV]; for (int i = 0; i < NV; i++) if (c[i].on) sc(c[i].h, sh[i], ch[i]);
#ifdef HALL5
    const Pose tr = pose(1); Car box{}; box.x = tr.x; box.y = tr.y; box.hl = tr.hl; box.hw = HW;      // the own trailer hides what is behind it
#endif
    for (int k = 0; k < NV; k++) { const Car &o = c[k]; if (!o.on) continue; for (int m = 0; m < VIEWS; m++) { const float *P = m ? MIR[m - 1] : EYE; float wx = x + P[0] * cs - P[1] * sn, wy = y + P[0] * sn + P[1] * cs, dx = o.x - wx, dy = o.y - wy, d2 = dx * dx + dy * dy; if (d2 > 150 * 150.f || d2 < .3f) continue; float d = ssqrt(d2), b = wrap(atn2(dy, dx) - psi), a = b;
#ifdef HALL5
        float show = 1, far = d; if (m && (!has[m - 1] || (COVERED >> (m - 1) & 1))) continue; if (m == 6) { const float qx = o.x - x, qy = o.y - y; if (!corner(qx * cs + qy * sn, -qx * sn + qy * cs)) continue; a = MA[5]; far = ssqrt(d2 + 4.8f); } else if (m) { if (!mirror(m - 1, b, a)) continue; } else if ((show = over(a, d, o.top)) < .15f) continue;      // the front mirror hangs 2.5 m above the road
#else
        constexpr float show = 1; const float far = d; if (m && !mirror(m - 1, b, a)) continue;
#endif
        if (absf(wrap(a - yaw)) > FOV) continue;
        float ux = dx / d, uy = dy / d, wide = o.hl * absf(-ux * sh[k] + uy * ch[k]) + o.hw * absf(ux * ch[k] + uy * sh[k]), g = m ? SMALL[m - 1] : 1.f, px = 2 * wide / far / g * PXR; int seen = 0;
#ifdef HALL5
        if (m) px *= SHARP;
#endif
        const int N = 5;
        for (int i = 0; i < N; i++) { float u = (i - 2) * .42f * wide, ex = dx - uy * u, ey = dy + ux * u, l = ssqrt(ex * ex + ey * ey), best = 1e9f; if (!m && blocked(a + u / d)) continue; ex /= l; ey /= l; if (!ray(o, sh[k], ch[k], wx, wy, ex, ey, best)) { best = l; } best -= .05f; bool hid = false; for (int j = 0; j < NV && !hid; j++) if (j != k && c[j].on && c[j].top > (o.kind == PED || o.kind == BIKE ? 1.4f : .5f)) hid = ray(c[j], sh[j], ch[j], wx, wy, ex, ey, best); if (!hid && walls()) for (int j = 0; j < 2 && !hid; j++) hid = ray(house(j), 0, 1, wx, wy, ex, ey, best);
#ifdef HALL5
          if (!hid && m && trailer()) hid = ray(box, tr.s, tr.c, wx, wy, ex, ey, best);
#endif
          seen += !hid; }
        if (seen) f(k, m, a, px, seen / (float)N * show, d); } } }
  // one picture through the model of the detector: misses, errors and ghosts as measured (look_eye.h)
  void see(const Tables &tb) {
    roll(); if (knows == 3) { for (float &z : zt) z = t; int n = 0; zero(mem, sizeof mem); for (int i = 0; i < NV; i++) if (c[i].on && absf(c[i].x - x) < 120 && absf(c[i].y - y) < 70) { float sn, cs; sc(c[i].h, sn, cs); mem[n++] = {c[i].x, c[i].y, c[i].v * cs, c[i].v * sn, .01f, 0, .01f, t, 1, c[i].kind, (c[i].brake ? 1 : 0) | (c[i].sig == -1 ? 2 : 0), 9, 0, {.01f, 0, .01f}, {0, 0, 0, 0}, {.01f, 0, .01f}}; } if (rule && line - x < 40) signV = signOf(), signT = t; return; }
    Det q[24]; int n = 0; views([&](int k, int m, float a, float px, float seen, float d) { Car &o = c[k]; const Eye &E = eyeOf(o.kind, m); float s = px * SKY[sky][0]; if (!o.em) o.em = r.g(), o.eb = r.g(), o.ex = r.g(), o.ey = r.g(), o.ek = r.u(); auto on = [&](float &e, Slow z) { e = z.keep * e + ssqrt(1 - z.keep * z.keep) * r.g(); return z.slow * e + ssqrt(1 - z.slow * z.slow) * r.g(); }; if (normalShare(on(o.em, MISS)) > hitRate(E, s, seen)) return; if (r.p(.1f)) o.ek = r.u();      // the errors last, see look_eye.h
      for (int again = 0; again < 2; again++) { if (n == 24 || (again && r.u() > SECOND * ERRORS)) return; float sn, cs, wx, wy, sd = d * (E.d0 + E.d1 / maxf(s, 2)), sb = d * E.b / PXR * (m ? SMALL[m - 1]
#ifdef HALL5
        / SHARP
#endif
        : 1), sp_, cp, e1 = on(o.eb, FAR_), ux, uy, g = (E.v0 + E.v1 / maxf(s, 2)) * ERRORS + .02f; sd = sd * ERRORS + .02f; sb = sb * ERRORS + .02f; sc(psi, sp_, cp); const float *P = m ? MIR[m - 1] : EYE; wx = x + P[0] * cp - P[1] * sp_; wy = y + P[0] * sp_ + P[1] * cp; ux = (o.x - wx) / d; uy = (o.y - wy) / d; sc(o.h, sn, cs); float e2 = r.g(), vf = o.v * (cs * cp + sn * sp_), vs = o.v * (sn * cp - cs * sp_) * (ERRORS ? ACROSS[m > 0] : 1); sd = minf(sd, d * .5f);
      q[n++] = {o.x + ux * sd * e1 - uy * sb * e2, o.y + uy * sd * e1 + ux * sb * e2, vf * cp - vs * sp_ + g * on(o.ex, FAST), vf * sp_ + vs * cp + g * on(o.ey, FAST), ssqrt(sd * sd + sb * sb), g, o.ek < E.mix * ERRORS ? confused(o.kind) : o.kind, (o.brake && r.u() < .9f ? 1 : 0) | (o.sig == -1 && s > 14 ? 2 : 0)}; } });
    if (ghS > 0 && r.u() > ghS) ghS = 0; if (ghS <= 0 && r.u() < GHOST / RUN * ERRORS) { float a = yaw + psi + r.r(-.5f, .5f), d = r.r(8, 60), sn, cs; sc(a, sn, cs); ghost = {x + d * cs, y + d * sn, r.g() * 3, r.g() * 3, d * .1f, 3, r.p(.53f) ? CAR : PED, 0}; ghS = r.p(LONG) ? .85f : .15f; }      // something that is not there; it often stays for a while
    if (ghS > 0 && n < 24 && absf(wrap(atn2(ghost.y - y, ghost.x - x) - psi - yaw)) < FOV) q[n++] = ghost;
    float s = 0; if (rule && rule != EQUAL) { float sx, sy; signAt(sx, sy); float dx = sx - x, dy = sy - y, d = ssqrt(dx * dx + dy * dy), a = wrap(atn2(dy, dx) - psi); if (dx > 1 && absf(wrap(a - yaw)) < FOV && !blocked(a) && r.u() < hitRate(SIGNEYE, .62f / d * PXR * SKY[sky][0], 1)) s = signOf(); } else if (rule == EQUAL && absf(yaw) < .5f && line - x < 32 && x < line) s = signOf();      // near the crossing and still no sign to be seen
    late = 0; sense(q, n, s); }
  // remembered road users move on; in the roundabout they follow its curve
  void roll() { for (Mem &m : mem) if (m.on) { if (nav == ROUND) { float dx = m.x - line - RCX, dy = m.y - RCY, d = ssqrt(dx * dx + dy * dy); if (d > 7 && d < 14.2f) { float w = (dx * m.vy - dy * m.vx) / d, a = w * DT / d, sn, cs; if (w > 1) { sc(a, sn, cs); m.x = line + RCX + dx * cs - dy * sn; m.y = RCY + dx * sn + dy * cs; float vx = m.vx; m.vx = vx * cs - m.vy * sn; m.vy = vx * sn + m.vy * cs; } } else { m.x += m.vx * DT; m.y += m.vy * DT; } } else { m.x += m.vx * DT; m.y += m.vy * DT; } { float *P = m.P, *Q = m.Q, *V = m.V; P[0] += 2 * Q[0] * DT + V[0] * DT * DT + .01f; P[1] += (Q[1] + Q[2]) * DT + V[1] * DT * DT; P[2] += 2 * Q[3] * DT + V[2] * DT * DT + .01f; Q[0] += V[0] * DT; Q[1] += V[1] * DT; Q[2] += V[1] * DT; Q[3] += V[2] * DT; V[0] += AGIL; V[2] += AGIL; m.p = .5f * (P[0] + P[2]); m.q = .5f * (Q[0] + Q[3]); m.w = .5f * (V[0] + V[2]); } } }
  static int group(int k) { return k == PED ? 1 : k == BIKE || k == MOTO ? 2 : 3; }
#ifdef HALL5
  // The driver sees where the cycle path is and expects a cyclist near it to stay on it: two more measurements for the filter, the place across the road (0.35 m) and no speed across it (0.2 m/s).
  // The direction to somebody in a mirror is known much better than the distance, so the place across the road also corrects the distance along it
  static constexpr float CYCLE = -2.75f;
  void onPath(Mem &m) const {
    float *P = m.P, *Q = m.Q, *V = m.V, d = CYCLE - m.y; if (group(m.kind) != 2 || absf(m.vy) > absf(m.vx) + 1 || d * d > 1 + 6 * P[2]) return;
    { const float s = 1 / (P[2] + .12f), a = P[1], b = P[2], c = Q[2], e = Q[3]; m.x += a * s * d; m.y += b * s * d; m.vx += c * s * d; m.vy += e * s * d; P[0] -= a * a * s; P[1] -= a * b * s; P[2] -= b * b * s; Q[0] -= a * c * s; Q[1] -= a * e * s; Q[2] -= b * c * s; Q[3] -= b * e * s; V[0] -= c * c * s; V[1] -= c * e * s; V[2] -= e * e * s; }
    { const float s = 1 / (V[2] + .04f), a = Q[1], b = Q[3], c = V[1], e = V[2]; d = -m.vy; m.x += a * s * d; m.y += b * s * d; m.vx += c * s * d; m.vy += e * s * d; P[0] -= a * a * s; P[1] -= a * b * s; P[2] -= b * b * s; Q[0] -= a * c * s; Q[1] -= a * e * s; Q[2] -= b * c * s; Q[3] -= b * e * s; V[0] -= c * c * s; V[1] -= c * e * s; V[2] -= e * e * s; }
    m.p = .5f * (P[0] + P[2]); m.q = .5f * (Q[0] + Q[3]); m.w = .5f * (V[0] + V[2]); }
#endif
  // what one picture shows is joined with what the robot remembers. The same code is used with the real detector
  void sense(const Det *q, int n, float sign) {
    bool used[MT] = {}; if (sign) signV = sign, signT = t;
    float sn_, cs_; sc(psi, sn_, cs_); const float ex0 = x + EYE[0] * cs_ - EYE[1] * sn_, ey0 = y + EYE[0] * sn_ + EYE[1] * cs_;
    for (int i = 0; i < n; i++) { const Det &d = q[i]; int best = -1; float bc = 9; for (int j = 0; j < MT; j++) if (mem[j].on && !used[j]) { const Mem &m = mem[j]; float dx = d.x - m.x + m.vx * late, dy = d.y - m.y + m.vy * late, e = (dx * dx + dy * dy) / (m.p + d.sp * d.sp + .6f) + (group(d.kind) == group(m.kind) ? 0 : 3.5f); if (e < bc) bc = e, best = j; }
      // direction to it (u) is measured much better than the distance: two different errors
      float ux = d.x - ex0, uy = d.y - ey0, far = ssqrt(ux * ux + uy * uy) + .01f, rr = d.sp * d.sp, st = minf(d.sp, SIDE0 + SIDE1 * far), rt = st * st; ux /= far; uy /= far; const float Rxx = rr * ux * ux + rt * uy * uy, Rxy = (rr - rt) * ux * uy, Ryy = rr * uy * uy + rt * ux * ux;
      if (best < 0) { float old = 1e9f; for (int j = 0; j < MT; j++) { float a = mem[j].on ? (mem[j].hits < 2 ? mem[j].t - 50 : mem[j].t) : -1e9f; if (!used[j] && a < old) old = a, best = j; } if (best < 0) continue; mem[best] = {d.x + d.vx * late, d.y + d.vy * late, d.vx, d.vy, d.sp * d.sp, 0, d.sv * d.sv, t, 1, d.kind, d.flag, 1, 0, {Rxx, Rxy, Ryy}, {0, 0, 0, 0}, {d.sv * d.sv, 0, d.sv * d.sv}}; used[best] = true; continue; }
      Mem &m = mem[best]; used[best] = true; float *P = m.P, *Q = m.Q, *V = m.V;
      { float a = P[0] + Rxx, b = P[1] + Rxy, c = P[2] + Ryy, det = 1 / (a * c - b * b), ia = c * det, ib = -b * det, ic = a * det, ex = d.x - m.x + m.vx * late, ey = d.y - m.y + m.vy * late, gx = ia * ex + ib * ey, gy = ib * ex + ic * ey;
        m.x += P[0] * gx + P[1] * gy; m.y += P[1] * gx + P[2] * gy; m.vx += Q[0] * gx + Q[2] * gy; m.vy += Q[1] * gx + Q[3] * gy;
        float A = P[0] * ia + P[1] * ib, B = P[0] * ib + P[1] * ic, C = P[1] * ia + P[2] * ib, D = P[1] * ib + P[2] * ic, E = Q[0] * ia + Q[2] * ib, F = Q[0] * ib + Q[2] * ic, G = Q[1] * ia + Q[3] * ib, H = Q[1] * ib + Q[3] * ic;
        V[0] -= E * Q[0] + F * Q[2]; V[1] -= E * Q[1] + F * Q[3]; V[2] -= G * Q[1] + H * Q[3]; float q0 = Q[0], q1 = Q[1], q2 = Q[2], q3 = Q[3], p0 = P[0], p1 = P[1], p2 = P[2]; Q[0] -= A * q0 + B * q2; Q[1] -= A * q1 + B * q3; Q[2] -= C * q0 + D * q2; Q[3] -= C * q1 + D * q3; P[0] -= A * p0 + B * p1; P[1] -= A * p1 + B * p2; P[2] -= C * p1 + D * p2; }
      { float r = d.sv * d.sv * (1 + AGAIN * m.hits), a = V[0] + r, b = V[1], c = V[2] + r, det = 1 / (a * c - b * b), ia = c * det, ib = -b * det, ic = a * det, ex = d.vx - m.vx, ey = d.vy - m.vy, gx = ia * ex + ib * ey, gy = ib * ex + ic * ey;
        m.x += Q[0] * gx + Q[1] * gy; m.y += Q[2] * gx + Q[3] * gy; m.vx += V[0] * gx + V[1] * gy; m.vy += V[1] * gx + V[2] * gy;
        float A = Q[0] * ia + Q[1] * ib, B = Q[0] * ib + Q[1] * ic, C = Q[2] * ia + Q[3] * ib, D = Q[2] * ib + Q[3] * ic, E = V[0] * ia + V[1] * ib, F = V[0] * ib + V[1] * ic, G = V[1] * ia + V[2] * ib, H = V[1] * ib + V[2] * ic;
        P[0] -= A * Q[0] + B * Q[1]; P[1] -= A * Q[2] + B * Q[3]; P[2] -= C * Q[2] + D * Q[3]; float v0 = V[0], v1 = V[1], v2 = V[2]; Q[0] -= A * v0 + B * v1; Q[1] -= A * v1 + B * v2; Q[2] -= C * v0 + D * v1; Q[3] -= C * v1 + D * v2; V[0] -= E * v0 + F * v1; V[1] -= E * v1 + F * v2; V[2] -= G * v1 + H * v2; }
      // the errors last (look_eye.h): some doubt always stays
      { float a = DOUBT * rr + .005f - (P[0] * ux * ux + 2 * P[1] * ux * uy + P[2] * uy * uy), b = DOUBT * rt + .005f - (P[0] * uy * uy - 2 * P[1] * ux * uy + P[2] * ux * ux), f = maxf(.02f, DOUBTV * d.sv * d.sv); a = maxf(a, 0); b = maxf(b, 0); P[0] += a * ux * ux + b * uy * uy; P[1] += (a - b) * ux * uy; P[2] += a * uy * uy + b * ux * ux; V[0] = maxf(V[0], f); V[2] = maxf(V[2], f); }
      m.p = .5f * (P[0] + P[2]); m.q = .5f * (Q[0] + Q[3]); m.w = .5f * (V[0] + V[2]); m.t = t; if (d.kind == m.kind || m.hits < 3 || d.kind == AMB) m.kind = d.kind; m.flag = d.flag; if (m.hits < 9) m.hits++; m.miss = 0; }
#ifdef HALL5
    if (SECOND_LOOK & 2 && lam > 0 && nav == TURN) for (int j = 0; j < MT; j++) if (mem[j].on && used[j]) onPath(mem[j]);
#endif
    // what should be in plain view but is not found for a while was a ghost, or it has gone. Twins of the same thing are joined
    float sn, cs; sc(psi, sn, cs); for (int j = 0; j < MT; j++) if (mem[j].on && !used[j]) { Mem &m = mem[j]; if (t - m.t > 4.f) { m.on = 0; continue; } float dx = m.x - x - EYE[0] * cs + EYE[1] * sn, dy = m.y - y - EYE[0] * sn - EYE[1] * cs, a = wrap(atn2(dy, dx) - psi), d = ssqrt(dx * dx + dy * dy); if (absf(wrap(a - yaw)) < FOV * .85f && plain(a, d) && 1.6f / d * PXR > 14 && ++m.miss > PATIENCE[m.hits < 3 ? 0 : m.hits < 9 ? 1 : 2]) { m.on = 0; continue; } for (int i = 0; i < MT; i++) if (i != j && used[i] && mem[i].on && group(mem[i].kind) == group(m.kind)) { float ex = mem[i].x - m.x, ey = mem[i].y - m.y; if (ex * ex + ey * ey < (m.kind == PED ? .4f : 3.f)) { m.on = 0; break; } } } }
  static int zone(float a) { a /= DEG; return a > 70 ? 0 : a > 28 ? 1 : a > -16 ? 2 : a > -46 ? 3 : a > -81 ? 4 : 5; }
  // -------------------------------------------------------------- the car
#ifndef HALL5
  static float drag(float v) { return .12f + .0006f * v * v; } static float push(float v) { return minf(4.5f, 95 / maxf(v, 1)); }
#endif
  const Way *way(const Tables &tb) const { return path == 2 ? &mine(tb).right : path == 3 ? &mine(tb).left : path == 5 ? &mine(tb).ring[1] : nullptr; }
  static void bend(float u, float len, float d, float &y, float &q, float &w) { u = clampf(u, 0, 1); float u2 = u * u; y = d * u2 * u * (10 - 15 * u + 6 * u2); q = 30 * u2 * (1 - u) * (1 - u) / len * d; w = (60 * u - 180 * u2 + 120 * u2 * u) / (len * len) * d; }
  // reference path at progress s (metres after its start): place, heading, curvature
  void ref(const Tables &tb, float s, float &px, float &py, float &ph, float &pk) const {
    if (path == 1) { float q, w; bend((s - s0) / len, len, side * LANE, py, q, w); px = s; ph = atn2(q, 1); pk = w; return; }
    if (path == 4) { float y1, q1, w1, y2, q2, w2; bend((s - s0) / len, len, ASIDE, y1, q1, w1); bend((s - ob1 - REAR + .5f) / PBACK, PBACK, ASIDE, y2, q2, w2); px = s; py = y1 - y2; ph = atn2(q1 - q2, 1); pk = w1 - w2; return; }
    if (const Way *w = way(tb)) if (s > s0) { w->at(s - s0, px, py, ph, pk); px += s0; return; }
    px = s; py = done && !town() ? side * LANE : 0; ph = pk = 0; }
  static constexpr float ASIDE = 2.95f;                                          // how far the car moves to the left around the thing in the way
  float wheelFor(float k) const { return handWheel(-atn2(AXLE * k * (1 + v * v / SOFT), 1)); }
  // One foot for two pedals: it leaves one pedal, moves over, then presses the other. Without this rule the wish changed at once from brake to throttle, and the robot stood on both.
  static void foot(float &g, float &b, float &z, float gw, float bw) { if (gw > 0 && b > 0) { b = b < .02f ? 0 : b - maxf(.05f, b * .16f) * minf(1, b / .05f + .2f); if (b < 0) b = 0; z = .16f; } else if (bw > 0 && g > 0) { g = g < .02f ? 0 : g - maxf(.06f, g * .22f); if (g < 0) g = 0; z = .12f; } else if (z > 0) z -= TICK; else { g += clampf((gw - g) * .13f, -.12f, .05f); b += clampf((bw - b) * .15f, -.08f, .08f); if (g < .002f) g = 0; if (b < .002f) b = 0; } }
  // what wheel (radians, right = plus), throttle and brake (0..1) should do in "ahead" seconds: the numbers that the hands and feet get
  void want(const Tables &tb, float ahead, float *o) const {
    float px, py, ph, pk, sn, cs; ref(tb, sp, px, py, ph, pk); sc(ph, sn, cs); float e = -(rx - px) * sn + (ry - py) * cs, ep = wrap(psi - ph), vv = maxf(v, 3), w = 1.15f, fb = -(w * w / (vv * vv)) * e - 1.8f * w / vv * ep, k2; ref(tb, sp + v * (ahead + .06f), px, py, ph, k2); o[0] = clampf(wheelFor(k2 + clampf(fb, -.08f, .08f) * (1 - .5f * minf(ahead, 1))), -2.5f, 2.5f);
#ifdef HALL5
    { const float lim = WR * (ahead + TICK); o[0] = clampf(wp + clampf(o[0] - wp, -lim, lim) + handover(t + ahead), -2.5f, 2.5f); }
#endif
    float g = gf, b = bf, z = pz; for (int i = (int)(ahead * 50 + .5f); i > 0; i--) foot(g, b, z, gw, bw); o[1] = g; o[2] = b; }
  float turnSpeed() const { return nav == TURN ? VTURN : nav == TURNL ? VTURNL : nav == ROUND ? VROUND : nav == PASS ? VPASS : vref; }      // how fast the car may be on the way through this situation
  // speed that the car should have now; called every 20 ms
  void tick(const Tables &tb, float wheel, float throttle, float brake) {
#ifdef HALL5
    hand = wheel; { float q[3]; want(tb, 0, q); wp = q[0] - handover(t); wheel -= handover(t); }
#endif
    wh = wheel; gas = throttle; brk = brake; float vt = vref; if (town() && !done && rx > line - 27 - ROOM) vt = minf(vt, turnSpeed()); float stop = go || done || free_() ? 1e9f : (nav == MERGE ? laneEnd - x - 6 : line - x - HL - .6f) - EASET * v;
#ifdef HALL5
    if (SECOND_LOOK & 1 && path == 2 && lam > 0 && stop < 1e8f && v * v / STOP2 + STOPT * v >= line - x - HL - .4f) stop = ahead_() - .1f - EASET * v;      // too late for the line: the truck rolls on and waits before the cycle path
#endif
    if (stop < 1e8f) vt = minf(vt, ssqrt(EASE2 * maxf(stop, 0)));
#ifdef HALL5
    if (haltFor > 0 && go && !done && way_() && sp - s0 > haltAt) vt = minf(vt, haltTo), haltFor -= TICK;
#endif
    vt *= 1 - slow; float want = clampf((vt - v) * 2.f, -CALM, PULL), d = drag(v), h = vt < .3f && v < .4f ? .25f : 0; float n = want + d; gw = n > .06f ? clampf(n / push(v), 0, 1) : 0; bw = n < -.22f ? clampf(-n / BMAX, 0, 1) : 0; if (h > 0) gw = 0, bw = maxf(bw, h); foot(gf, bf, pz, gw, bw);
#ifdef HALL5
    bp += (brk - bp) * TICK / maxf(LAGB, TICK); eg += (gas - eg) * TICK / maxf(LAGE, TICK); float a = eg * push(v) - bp * BMAX - (v > .05f ? d : 0);      // air brakes and a big engine answer late
#else
    float a = gas * push(v) - brk * 9 - (v > .05f ? d : 0);
#endif
    v = maxf(0, v + a * TICK); float k = roadWheel(-wh), sn, cs; sc(k, sn, cs); k = sn / cs / (AXLE * (1 + v * v / SOFT)); psi = wrap(psi + v * k * TICK); sc(psi, sn, cs); rx += v * cs * TICK; ry += v * sn * TICK; x = rx + REAR * cs; y = ry + REAR * sn;
#ifdef HALL5
    ay += (v * v * k - ay) * TICK / .25f; if (absf(ay) > ROLL && !why) why = 6; pull(v, v * k, psi, rx, ry, TICK);
#endif
    if (way(tb) && sp >= s0) { float px, py, ph, pk; ref(tb, sp, px, py, ph, pk); float a_, b_; sc(ph, a_, b_); sp += v * TICK * (cs * b_ + sn * a_) + ((rx - px) * b_ + (ry - py) * a_) * .05f; } else sp = rx; }
  float gapAhead(float &va) const { float g = 1e9f; va = 0; for (int i = 0; i < NV; i++) { const Car &k = c[i]; if (!k.on || absf(k.h) > 1 || absf(k.y - y) > k.hw + HW * .8f || k.x < x) continue; float d = k.x - k.hl - x - HL; if (d < g) g = d, va = k.v; } return g; }
#ifdef HALL5
  bool touch(float m) const { float cp, sp_, ct, st; sc(psi, sp_, cp); sc(th, st, ct); const int nt = trailer() ? (int)(half() / 1.05f) : -1; const float dt_ = nt > 0 ? (half() - CR) / nt : 0; for (int i = 0; i < NV; i++) { const Car &k = c[i]; if (!k.on || absf(k.x - x) > 10 + HR || absf(k.y - y) > 10 + HR) continue; float ch, sh; sc(k.h, sh, ch);
      auto hit = [&](float px, float py) { px -= k.x; py -= k.y; float lx = absf(px * ch + py * sh) - k.hl, ly = absf(-px * sh + py * ch) - k.hw, ex = maxf(lx, 0), ey = maxf(ly, 0); return ex * ex + ey * ey < (CR + m) * (CR + m); };
      for (int j = -CN; j <= CN; j++) if (hit(x + j * CO * cp, y + j * CO * sp_)) return true; for (int j = -nt; j <= nt; j++) if (hit(tx + j * dt_ * ct, ty + j * dt_ * st)) return true; } return false; }
#else
  bool touch(float m) const { float cp, sp_; sc(psi, sp_, cp); for (int i = 0; i < NV; i++) { const Car &k = c[i]; if (!k.on || absf(k.x - x) > 10 || absf(k.y - y) > 10) continue; float ch, sh; sc(k.h, sh, ch); for (int j = -1; j <= 1; j++) { float px = x + j * 1.35f * cp - k.x, py = y + j * 1.35f * sp_ - k.y, lx = absf(px * ch + py * sh) - k.hl, ly = absf(-px * sh + py * ch) - k.hw, ex = maxf(lx, 0), ey = maxf(ly, 0); if (ex * ex + ey * ey < (.95f + m) * (.95f + m)) return true; } } return false; }
#endif
  // -------------------------------------------------------------- one decision (0.1 s) in three parts
  // a driver can change the mind at a crossing or before a turn as long as the car can still stop at the line
  bool ask() const { return t >= cross0 && !done; }
#ifdef HALL5
  // everything longer than the car needs so much time for a turn that its driver may also change the mind there, up to the line
  bool open() const { return ask() && (!go || (town() && (!path || (lam > 0 && way_())) && (v * v / STOP2 + STOPT * v < line - x - HL - .4f || before()))); }
  // At a right turn a driver of a long vehicle looks into the right mirror again while turning in, and stops before the cycle path when somebody comes. So the decision stays open up to the last place where that is possible
  float ahead_() const { return s0 + fleet().tb[which].in[0][0] - .5f - sp; }      // way of the front to the cycle path
  bool before() const { return SECOND_LOOK & 1 && lam > 0 && path == 2 && v * v / STOP2 + STOPT * v < ahead_(); } bool way_() const { return path == 2 || path == 3 || path == 5; }
#else
  bool open() const { return ask() && (!go || (town() && !path && v * v / STOP2 + STOPT * v < line - x - HL - .4f)); }
#endif
  // a: go, drive slower, then for each of the six places how much the robot wants to see it: the strongest wish wins. So it can try left and right in the same learning step, which one single number for the angle cannot
  void decide(const Tables &tb, const float *a) {
    if (t - gzT > HOLD - .01f) { int b = 0; for (int i = 1; i < NZ; i++) if (a[2 + i] > a[2 + b]) b = i; gz = PLACE[b]; gzT = t; }      // the eyes stay at one place for at least 0.4 s, as with people. This also makes trying out useful
    const bool op = open(); if (op) will += .35f * (clampf(a[0], -1.5f, 1.5f) - will); if (op && go && will < 0) go = 0;      // the wish to go has to last for about 0.3 s, so that chance alone does not start anything
#ifdef HALL5
    // Too late to stop at the line: from here the truck rolls to the cycle path, and its driver has to decide a second time. Without a new decision it waits there
    if (!path) second = 0; else if (SECOND_LOOK & 1 && go && !second && path == 2 && lam > 0 && v * v / STOP2 + STOPT * v >= line - x - HL - .4f) second = 1, go = 0, will = minf(will, 0);
#endif
    if (will > .5f && ask() && !go) { go = 1; m0 = t; goMask = 0; for (int i = 0; i < NZ; i++) if (t - zt[i] < 3.f) goMask |= 1 << i; if (nav == FOLLOW) needless = 1; if (!town()) { path = 1; s0 = rx; len = clampf(v * LCT, 16, 90 + 3 * ROOM); } }
    if (go && !path) { if (nav == TURN && rx < line - 4.2f) path = 2, s0 = line - 4.2f; if (nav == TURNL && rx < line + 8.25f + EXT - mine(tb).left.x[Way::N - 1]) path = 3, s0 = line + 8.25f + EXT - mine(tb).left.x[Way::N - 1]; if (nav == ROUND && rx < line + RCX - mine(tb).ring[1].x[Way::N - 1] / 2) path = 5, s0 = line + RCX - mine(tb).ring[1].x[Way::N - 1] / 2; if (nav == PASS && rx > line - 12) path = 4, s0 = maxf(rx, line - 4.3f), len = maxf(9.5f, ob0 - s0 - 3.1f); }
    slow = clampf(a[1], 0, 1);
#ifdef HALL5
    // While crossing the cycle path the wish "slower" counts from -.5 on. Everywhere else it rests at about -.5 and has no effect below 0, so trying out never showed what stopping is good for
    if (SECOND_LOOK & 1 && second && go && !done) slow = clampf(a[1] + .5f, 0, 1);
#endif
  }
  // the looking of a driving school: before a lane change cabin mirror, outside mirror, window, road; at a crossing left, right, road when the car is near the line; before a turn right cabin mirror, right mirror, right window, road; from time to time into the cabin mirror
  float school() const { const float L = PLACE[0], ML_ = PLACE[1], F = PLACE[2], C = PLACE[3], MR_ = PLACE[4], RI = PLACE[5]; if (free_()) { int k = (int)(t / .7f) % 6; return k == 5 ? C : k == 2 && t > 1 ? MR_ : F; } if (done || (go && !open())) return F; float d = line - x; int k = (int)(t / .8f); if (nav == CROSS) { if (d > 15 || signV < -.5f) return F; const float q[3] = {L, RI, F}; return q[k % 3]; } if (nav == TURN) { const float q[4] = {C, MR_, RI, F}; return d > 30 ? F : q[k % 4]; } if (nav == TURNL) { const float q[4] = {F, ML_, F, L}; return d > 25 ? F : q[k % 4]; } if (nav == ZEBRA) { const float q[4] = {F, L, F, RI}; return d > 14 ? F : q[k % 4]; } if (nav == PASS) { const float q[4] = {C, ML_, F, F}; return d > 25 ? F : q[k % 4]; } if (nav == ROUND) { return d > 18 || k % 3 == 2 ? F : k % 3 ? L : ML_; } const float q[4] = {C, side > 0 ? ML_ : MR_, side > 0 ? L : RI, F}; return q[(int)(t / .7f) % 4]; }
  void neck(float f) { float want = f > -5 ? f : gz, sv_ = clampf((want - yaw) * 9, -NECKV, NECKV); yawv += clampf(sv_ - yawv, -NECKA * TICK, NECKA * TICK); yaw = clampf(yaw + yawv * TICK, -NECK, NECK); }
#ifdef HALL5
#define HAND hand
#else
#define HAND wh
#endif
  void hands(const Tables &tb, float *o) { float w[3]; want(tb, 0, w); nw += -nw * TICK * 2 + r.g() * .0025f; ng += -ng * TICK * 2 + r.g() * .0022f; const float h = HAND; o[0] = h + (w[0] + nw - h) * TICK / tauW; o[1] = clampf(gas + (w[1] - gas) * TICK / tauP + (w[1] > .02f ? ng * .1f : 0), 0, 1); o[2] = clampf(brk + (w[2] - brk) * TICK / tauP + (w[2] > .02f ? ng * .1f : 0), 0, 1); }      // stands for the hands and feet during the training: delay and small errors
#ifdef HALL5
  // A long vehicle that stands or moves at an angle blocks the way of others where its outline cuts their path, even when its middle is beside or behind them. Returns the nearest such place ahead (metres), 1e9: none.
  // While the vehicle turns, this place comes towards them, so they brake as for something that stands there.
  // lx, ly: middle of the body in the axes of the road user, z, s: cosine and sine of the angle between them, w: half width of the path
  float flank(float lx, float ly, float z, float s, float hl, float w) const { const float a[5] = {1, 1, -1, -1, 1}, b[5] = {1, -1, -1, 1, 1}; float lo = 1e9f, hi = -1e9f; for (int i = 0; i < 4; i++) { float px = lx + a[i] * hl * z - b[i] * HW * s, py = ly + a[i] * hl * s + b[i] * HW * z, qx = lx + a[i + 1] * hl * z - b[i + 1] * HW * s, qy = ly + a[i + 1] * hl * s + b[i + 1] * HW * z, d = qy - py, t0 = 0, t1 = 1; if (absf(d) < 1e-5f) { if (absf(py) > w) continue; } else { float u = (-w - py) / d, v_ = (w - py) / d; if (u > v_) { float e = u; u = v_; v_ = e; } t0 = maxf(t0, u); t1 = minf(t1, v_); if (t0 > t1) continue; } const float x0 = px + (qx - px) * t0, x1 = px + (qx - px) * t1; lo = minf(lo, minf(x0, x1)); hi = maxf(hi, maxf(x0, x1)); } return hi < 0 ? 1e9f : lo; }
#endif
#ifdef HALL5
  // the same in the roundabout: metres along the circle to the place where the outline of the body cuts the way of car k
  float flankRing(const Car &k, const Pose &B) const { const float cx = line + RCX, ax = k.x - cx, ay = k.y - RCY, d1 = ssqrt(ax * ax + ay * ay), w = k.hw + .3f; if (d1 > 16 || d1 < 4) return 1e9f; float lo = 1e9f; const int n = (int)(B.hl * 1.2f) + 1; for (int i = -n; i <= n; i++) for (int j = -1; j <= 1; j += 2) { const float u = B.hl * i / n, v_ = HW * j, px = B.x + u * B.c - v_ * B.s - cx, py = B.y + u * B.s + v_ * B.c - RCY, d = ssqrt(px * px + py * py); if (absf(d - d1) > w) continue; const float a = atn2(ax * py - ay * px, ax * px + ay * py); if (a > 0 && a < 1.8f) lo = minf(lo, a * d1); } return lo; }
#endif
#ifdef HALL5
#define BLAME who = i;
#else
#define BLAME
#endif
  void others(const Tables &tb, float &cut) {
#ifdef HALL5
    if (SECOND_LOOK & 1) stepBack(tb);
#endif
    cut = 0; const int nb = bodies(); Pose B[2]; for (int b = 0; b < nb; b++) B[b] = pose(b); for (int i = 0; i < NV; i++) { Car &k = c[i]; if (!k.on || k.st == PARKED) continue; float ac = clampf((k.v0 - k.v) * .6f, -2, 1.5f); bool hard = false; float sh, ch; sc(k.h, sh, ch);
      if (k.kind == PED) { if (t < k.brakeAt) { k.v = 0; continue; } bool stop = false; for (int b = 0; b < nb; b++) { const float so = B[b].s, co = B[b].c, hl = B[b].hl; float dx = B[b].x - k.x, dy = B[b].y - k.y, lx = dx * ch + dy * sh, ly = -dx * sh + dy * ch, s = absf(so * ch - co * sh), z = absf(co * ch + so * sh), ahead = hl * z + HW * s, wide = hl * s + HW * z; stop |= lx > 0 && lx < ahead + 1.1f && absf(ly) < wide + .25f;
#ifdef HALL5
          if (lam > 0 && absf(lx) < hl + 4) stop |= flank(lx, ly, co * ch + so * sh, so * ch - co * sh, hl, .45f) < 1.3f;
#endif
          } if (stop && go && v > .6f) cut = maxf(cut, 5); k.v = stop ? 0 : k.v0; k.x += k.v * ch * DT; k.y += k.v * sh * DT; k.d += k.v * DT; if (absf(k.y) > 14 || k.x < line - 30 || k.x > line + 42) k.on = 0; continue; }      // people walk on, but nobody walks into a car
      if (absf(k.h) < 1 && k.st != RING) { float g = 1e9f, va = 0; for (int j = 0; j < NV; j++) { if (j == i || !c[j].on || absf(c[j].y - k.y) > (k.kind == BIKE || k.kind == MOTO ? k.hw + c[j].hw + .2f : 1.6f) || c[j].x <= k.x || absf(c[j].h) > 1) continue; float d = c[j].x - c[j].hl - k.x - k.hl; if (d < g) g = d, va = c[j].v; }
        for (int b = 0; b < nb; b++) if (absf(B[b].y - k.y) < k.hw + HW - .25f && B[b].x > k.x && (!town() || nav == PASS)) { float d = B[b].x - B[b].hl - k.x - k.hl; if (d < g) { g = d; va = v; float dv = k.v - v, need = dv > 0 ? dv * dv / (2 * maxf(g, .3f)) : 0; if (go && need > cut) cut = need; if (go && g < k.v * .25f && dv > -1) cut = maxf(cut, 5); } }
        if (g < 1e8f && k.st != BIKES) { float s = 2 + k.v * (k.st ? .5f : 1.1f) + maxf(k.v * (k.v - va) / 6, 0); ac = minf(ac, 1.6f * (1 - (s > 0 ? s * s : 0) / maxf(g * g, .5f))); } ac = clampf(ac, -7, 1.6f); }
      if (t >= k.brakeAt && k.brakeAt >= 0 && t < k.brakeAt + k.brakeFor) ac = -6, hard = true;
      if (k.brakeAt == -1 && k.y * sh < 0 && absf(k.y) > 5.f + k.hl) { float to = absf(k.y) - 5.5f - k.hl; for (int j = 0; j < i; j++) if (c[j].on && c[j].brakeAt == -1 && absf(c[j].x - k.x) < 1 && c[j].y * k.y > 0 && absf(c[j].y) < absf(k.y)) to = minf(to, absf(k.y) - absf(c[j].y) - k.hl - c[j].hl - 1.5f); float vs = ssqrt(5 * maxf(to, 0)); if (k.v > vs) ac = maxf((vs - k.v) / DT, -8.f); else if (to < 25) ac = minf(ac, 0); }
      // Everybody whose way our car blocks brakes after a moment of surprise, and only as much as needed until our car is gone. Whoever makes them brake hard did not give way. Cars that leave the roundabout before us (ways 0 and 4) never cross our way
      if (k.st == FROM_LEFT || k.st == FROM_RIGHT || k.st == ONCOMING || (k.st == RING && k.way != 0 && k.way != 4) || k.st == BIKES) { float worst = -1; for (int b = 0; b < nb; b++) { const float so = B[b].s, co = B[b].c, hl = B[b].hl; float dx = B[b].x - k.x, dy = B[b].y - k.y, lx = dx * ch + dy * sh, ly = -dx * sh + dy * ch, s = so * ch - co * sh, z = co * ch + so * sh; if (k.st == RING) { float ax = k.x - line - RCX, ay = k.y - RCY, bx = B[b].x - line - RCX, by = B[b].y - RCY, d1 = ssqrt(ax * ax + ay * ay), d2 = ssqrt(bx * bx + by * by); if (d1 < 14 && d2 < 17) { float a = atn2(ax * by - ay * bx, ax * bx + ay * by); lx = a * RL; ly = d1 - d2; float tx = -by / maxf(d2, .1f), ty = bx / maxf(d2, .1f); s = so * tx - co * ty; z = co * tx + so * ty; } }
        float ahead = hl * absf(z) + HW * absf(s), wide = k.hw + hl * absf(s) + HW * absf(z) - .1f, d = lx - ahead - k.hl; if (lx > 0 && d < 45 && absf(ly) < wide && k.v > 1) { float vl = v * s, vz = v * z, gone = minf((wide - ly * (vl < 0 ? -1.f : 1.f)) / maxf(absf(vl) + .6f, 1.f), 5), late = k.v * gone - d - maxf(vz, 0) * gone + .4f, dv = k.v - maxf(vz, 0), need = late > 0 && dv > 0 ? minf(2 * late / (gone * gone), dv * dv / (2 * maxf(d - .3f, .2f))) : 0; worst = maxf(worst, need); }
#ifdef HALL5
        if (lam > 0 && k.st == RING && b == nb - 1 && lx > 0 && z > .9f && absf(ly) < wide && d < 40) { const float s_ = 2 + k.v * .5f + maxf(k.v * (k.v - v * z) / 6, 0); ac = clampf(minf(ac, 1.6f * (1 - s_ * s_ / maxf(maxf(d, .3f) * maxf(d, .3f), .5f))), -7, 1.6f); }      // whoever drives behind keeps a distance
        if (lam > 0 && absf(s) > .05f && k.v > .3f && absf(ly) < hl + 2) { const float at = k.st == RING ? flankRing(k, B[b]) : flank(lx, ly, z, s, hl, k.hw + .3f); if (at < 45) { const float d_ = at - k.hl, need = k.v * k.v / (2 * maxf(d_ - .3f, .2f)); worst = maxf(worst, need); } }
        // Whoever has nearly stopped beside the truck stays there until it is gone. Without this line such a cyclist started again and again for half a second and crept into the side of the trailer
        if (SECOND_LOOK & 1 && lam > 0 && k.st == BIKES && k.v < 1 && absf(s) > .05f && absf(ly) < hl + 2 && flank(lx, ly, z, s, hl, k.hw + .3f) - k.hl < .8f) ac = minf(ac, -3.f);
        if (k.st == BIKES && k.way) ac = -3;      // see stepBack()
#endif
        } if (worst >= 0) { if (GOING && worst > cut) { cut = worst; BLAME } k.brakeFor += DT; if (k.brakeFor > .45f && worst > .3f) ac = minf(ac, -minf(worst * 1.15f, 7.5f)), hard = worst > 1.5f; } else k.brakeFor = 0; }
      k.v = maxf(0, k.v + ac * DT); k.brake = ac < -1.2f || hard || (k.brakeAt == -1 && k.v < .5f); k.d += k.v * DT; if (k.st == RING) { k.s += k.v * DT; for (int j = 0; j < NV; j++) if (j != i && c[j].on && c[j].st == RING && c[j].way == k.way && c[j].s > k.s && c[j].s - k.s < c[j].hl + k.hl + 1.5f) k.v = minf(k.v, c[j].v * .8f); ringPlace(tb, k); } else { k.x += k.v * ch * DT; k.y += k.v * sh * DT; }
      if (rule == RED && t > light - 2.5f && (k.st == FROM_LEFT || k.st == FROM_RIGHT)) k.brakeAt = -1;              // before our light turns green, the others get red
      if (k.kind == AMB && absf(k.y - y) < 2 && k.x < x && x - k.x < 11 + CLR + k.v * .4f) held += DT;
      if (k.st) again(tb, i); } }
  // a car of a stream that is far away begins again at the other end
  void again(const Tables &tb, int i) { Car &k = c[i]; const int s = k.st; float far = -1e9f, near = 1e9f; if (s == LANE_LEFT || s == LANE_RIGHT) { float d = k.x - x; if (d < 115 && d > -145) return; for (int j = 0; j < NV; j++) if (j != i && c[j].on && c[j].st == s) far = maxf(far, c[j].x + c[j].hl), near = minf(near, c[j].x - c[j].hl); bool back = d > 0; lane(i, 0, s); float room = c[i].hl + 2 + sv[s] * gapTime(s); c[i].x = back ? minf(near, x - 85) - room : maxf(far, x + 85) + room; if (absf(c[i].x - x) > 140) c[i].x = x + (back ? -139.f : 112.f), c[i].v = c[i].v0; return; }
    if (s == BIKES) { if (k.x < line + 22) return; for (int j = 0; j < NV; j++) if (j != i && c[j].on && c[j].st == s) near = minf(near, c[j].x); float v1 = sv[s]; put(i, minf(near, x - 14 - CLR) - 1.8f - v1 * gapTime(s), -2.75f, v1 + r.r(-.15f, .15f), 0, BIKE).st = s; return; }
    if (s == ONCOMING) { if (k.x > x - 30) return; for (int j = 0; j < NV; j++) if (j != i && c[j].on && c[j].st == s) far = maxf(far, c[j].x + c[j].hl); Car &a = put(i, 0, LANE, sv[s], PI, kindOf()); a.st = s; a.x = maxf(far, x + 95) + a.hl + 2 + sv[s] * gapTime(s); return; }
    if (s == RING) { if (k.s < mine(tb).ring[k.way % 3].L + 30) return; float tm = 0; for (int j = 0; j < NV; j++) if (j != i && c[j].on && c[j].st == s) tm = maxf(tm, ringTime(tb, c[j])); ringPut(tb, i, maxf(tm, 4) + 6.f / sv[s] + gapTime(s)); return; }
    if (s != FROM_LEFT && s != FROM_RIGHT) return; float dir = s == FROM_RIGHT ? 1.f : -1.f; if (k.y * dir < 45) return; for (int j = 0; j < NV; j++) if (j != i && c[j].on && c[j].st == s) near = minf(near, c[j].y * dir - c[j].hl); float lx = k.x, h = k.h; Car &a = put(i, lx, 0, sv[s], h, kindOf()); a.st = s; a.y = dir * (minf(near, -48.f) - a.hl - 2 - sv[s] * gapTime(s)); if (rule == RED && t > light - 2.5f) a.brakeAt = -1; }
  // The reward: progress, time while something is still to be done, a wrong start or a crash, a very small price for the effort of the neck, and "price" for every second in which the eyes are not on the road. Not a word about where or when to look. end: 1 mistake, 2 done, 3 time over
  // why: 1 crash, 2 somebody had to brake hard, 3 red light, 5 the ambulance was held up
  void judge(const Tables &tb, float cut, float &rew, int &end, float fine = 4, float effort = .001f, float price = 0, float lasting = 0) {
    const bool ask_ = ask(); if (go && !done) { if ((path == 1 && sp >= s0 + len) || (way(tb) && sp > s0 + way(tb)->L * .97f + CLR) || (path == 4 && rx > ob1 + PBACK) || (nav == CROSS && x > line + 3 + 2 * LANE + HL + CLR) || (nav == ZEBRA && x > line + 4 + HL + CLR)) done = 1; if (done && path == 1) path = 0; }
    // The robot hears a siren, louder when it is near, but not where it comes from. Now and then it belongs to an ambulance on another road: only a look into the mirror tells
    siren = 0; if (nav == RESCUE) { for (const Car &k : c) if (k.on && k.kind == AMB) siren = clampf(1 - absf(k.x - x) / 140, 0, 1); } else if (t > sirenAt && t < sirenAt + sirenFor) siren = .55f * (1 - absf(2 * (t - sirenAt) / sirenFor - 1));
    if (rule == RED && t > light) rule = GREEN; if (rule == RED && x > line - HL && !why && !done) why = 3; t += DT; if (touch(.12f) && !why) why = 1; if (cut > HARD_ && GOING && !why) why = 2; if (nav == RESCUE && held > 5 && !done && !why) why = 5;
    end = 0; rew = .008f * minf(v / (town() ? minf(8.f, turnSpeed()) : vref), 1.f); if (!free_() && ask_) rew -= town() ? (v < 1 ? .006f : .002f) : .010f;      // time costs a little, but driving up to a crossing slowly is not waiting
    if (nav == RESCUE && !done && held > 0) rew -= .03f; 
#ifdef HALL5
    if (needless == 1) needless = 2, rew -= ASIDE;
#else
    if (needless == 1) needless = 2, rew -= 1.2f;
#endif
    int z = zone(yaw); if (z != ROAD) { if (body == 0) glances++; body = .3f; off += DT; away += DT; rew -= price * DT * (1 + lasting * maxf(0, away - .8f)); } else body = maxf(0, body - DT); if (body < .05f) body = away = 0;      // away: length of this look. After .8 s every further second costs more than the one before
    rew -= .0008f * absf(yawv) + effort * absf(yaw); if (why) rew -= fine, end = 1; if (done && !prog) prog = 1, rew += nav == FOLLOW ? 0.f : 1.f, still = t; if (!end && done && nav != FOLLOW && t > still + .8f) end = 2; if (!end && t >= T) { end = 3; if (nav != FOLLOW && !done) rew -= 3.f, end = 4; }      // time over without having done it

#ifdef HALL5
    right_ += (z > 3 ? DT : 0) - right_ * (DT / 6);
#endif
    gaze[z] += DT; if (absf(yawv) < 2.f) zt[z] = t; if (!end && !own_) see(tb); }
  // How much the robot does not know about the road users around it: the nearer one is, the more it counts; 0 when all of them are in its memory at the right place. The training may pay for the change of this number (Env::shape).
  // Because only the change counts, and not the state, the best way to drive stays the same (potential-based shaping, Ng, Harada and Russell 1999); only the way to it becomes shorter. It does not say where to look.
  float unknown() const { if (knows == 3) return 0; float s = 0; for (int i = 0; i < NV; i++) { const Car &k = c[i]; if (!k.on || k.st == PARKED) continue; float dx = k.x - x, dy = k.y - y, d = ssqrt(dx * dx + dy * dy); if (d > 70) continue; float best = 1; for (const Mem &m : mem) if (m.on && t - m.t < 3) { float ex = m.x - k.x, ey = m.y - k.y; best = minf(best, (ssqrt(ex * ex + ey * ey) - 1) / (2 + .06f * d)); } s += sexp(-d / 22) * maxf(best, 0); } return s; }
  bool right() const { return !why && (nav == FOLLOW ? !needless : done); }
  // -------------------------------------------------------------- numbers for the networks
  void own(const Tables &tb, float *o) const { zero(o, 4 * NP); o[0] = yaw / 1.92f; o[1] = yawv / 4; o[2] = v / 15; o[3] = vref / 15; const bool q1 = ask() || done || town(); o[4 + (q1 && nav != RESCUE ? nav : (int)FOLLOW)] = 1; o[14] = line < 1e8f ? clampf((line - x) / 50, -1, 1.5f) : 1.5f; o[15] = laneEnd < 1e8f ? clampf((laneEnd - x) / 150, -1, 2) : 2; o[16] = (float)go; o[17] = (float)done; o[18] = go ? clampf((t - m0) / 3, 0, 2) : 0; o[19] = clampf((t - cross0) / 10, -1, 2); o[20 + zone(gz)] = 1; o[26] = ask() ? 1.f : 0.f; o[27] = slow; o[28] = will; o[29] = wh / 2; o[30] = brk; o[31] = psi; o[32] = clampf((y - (done && !town() ? side * LANE : 0)) / 3.5f, -2, 2); o[33] = clampf((t - gzT) / HOLD, 0, 2); o[34] = sky == 2 ? 1.f : sky == 1 ? .5f : 0.f; o[35] = sky == 4 ? 1.f : sky == 3 ? .5f : 0.f; o[36] = siren;
    // the mental map: remembered road users sorted by the role they play for the driver; then for six places how long ago the robot looked there, and the last sign (red, give way, none, zebra, free) with its age
    o += NP; Rel q[MT]; roles(tb, q, known(q), o);
    float *z = o + NR; for (int i = 0; i < NZ; i++) z[i] = clampf((t - zt[i]) / 2, 0, 2); for (int i = 0; i < 5; i++) z[NZ + i] = 0; if (signV) z[NZ + (signV > .9f ? 0 : signV > .5f ? 1 : signV > .2f ? 2 : signV > 0 ? 3 : 4)] = 1; z[NZ + 5] = clampf((t - signT) / 4, 0, 2);
#ifdef HALL5
    // In a right turn nobody asks when the driver last looked out of the left window. There this number says how much it has looked to the right lately: 2 nothing, 0 for 2 s and more. So it can learn to look long enough before it goes
    if (SECOND_LOOK & 8 && lam > 0 && nav == TURN) z[0] = 2 - minf(2, right_);
    tell(z + NZ + 6);
#endif
  }
  // Roles: 0 ahead, 1 behind in the own lane; 2 ahead, 3 and 4 behind in the lane to the left; 5, 6, 7 the same on the right; 8 to 10 the next ones from the left road or in the roundabout, 11 to 13 from the right road, 14 to 16 the next cyclists at the turn; 17, 18 oncoming; 19, 20 people from the left, 21, 22 from the right; 23 a thing that stands in the way; 24 ambulance
  // Numbers: there is one; free distance; difference of speed; where ways cross: seconds between "I am through" and "it is here", and between "I am there" and "it is gone" (the way is free when the first is above 0 or the second below 0); lanes: time until it is here; how old this knowledge is; a mark: brakes, indicates, truck
  // Three numbers more, left, right and ahead: how much room the tightest known one of this side leaves if the robot goes now (seconds where ways cross, tens of metres beside; 2: nobody known). Somebody who was never seen is not in it, and which side counts under which traffic rule is for the robot to learn.
  struct Rel { float x, y, vx, vy, hl, age; int kind, flag; };
  int known(Rel *q) const { int n = 0; for (int i = 0; i < MT; i++) if (mem[i].on && mem[i].hits > 1 && t - mem[i].t < 4.f) { const Mem &m = mem[i]; q[n++] = {m.x, m.y, m.vx, m.vy, sizeOf(m.kind, 0).hl, t - m.t, m.kind, m.flag}; } return n; }
  int truth(Rel *q) const { int n = 0; for (int i = 0; i < NV; i++) if (c[i].on) { const Car &k = c[i]; float sh, ch; sc(k.h, sh, ch); q[n++] = {k.x, k.y, k.v * ch, k.v * sh, k.hl, 0, k.kind, (k.brake ? 1 : 0) | (k.sig == -1 ? 2 : 0)}; } return n; }
  // How far the robot's idea of the free room (left, right, ahead) and of who is there at all is from the truth: 0 when the mental map says the same as reality. For the training only (Env::know), used like World::unknown
  float wrongIdea(const Tables &tb) const { if (knows == 3) return 0; Rel q[NV]; float a[NR], b[NR], s = 0; roles(tb, q, known(q), a); roles(tb, q, truth(q), b); for (int i = 0; i < NT; i++) s += .5f * absf(a[RS * RF + i] - b[RS * RF + i]); for (int i = 0; i < RS; i++) s += (a[i * RF] > .5f) != (b[i * RF] > .5f) ? .25f : 0; return s; }
  // how long the own car needs for this way when it goes now: a driver knows how fast the own car gets away
  float need(float s, float vm) const { if (s <= 0) return 0; const float a = ACC, w = maxf(v, .3f), t0 = v < 1 ? START : .15f; s -= v * t0; if (s <= 0) return t0; if (w >= vm) return t0 + s / w; float d = (vm * vm - v * v) / (2 * a); return t0 + (s < d ? (ssqrt(v * v + 2 * a * s) - v) / a : (vm - v) / a + (s - d) / vm); }
#ifdef HALL5
  // How hard (m/s2) does somebody on the cycle path have to brake when the truck goes on now? An experienced driver knows how the trailer cuts the corner. x: front of the cyclist, w: speed.
  // The cyclist rides on until the truck blocks the path, needs 0.45 s to react, and then has to stop before the part that tractor or trailer cover
  // Practice for a standoff: when the front is trapAt metres beyond the edge of the cycle path, a cyclist stands beside the truck where the trailer will pass in 2.5 to 6 m
  void trap(const Tables &tb) {
    if (trapAt <= 0 || trapOn || nav != TURN || !second || !go || done || ahead_() > -trapAt) return; const Tables &m = mine(tb); int i = (int)((sp - s0 + 2) * 2) + 5 + (int)(r.u() * 7); if (i >= Tables::SW_) i = Tables::SW_ - 1;
    int j = -1; for (int n = 0; n < NV; n++) if (c[n].on && c[n].st == BIKES && (j < 0 || c[n].x < c[j].x)) j = n; trapOn = 1; if (j < 0 || m.back[i] > 1e8f) return; Car &k = put(j, s0 + m.back[i] - .6f, -2.75f, 0, 0, BIKE); k.st = BIKES; k.v0 = 0; }
  // Truck and cyclist stand and wait for each other. After the truck has stood for two seconds, whoever stands where tractor or trailer will pass walks back until there are two metres of room, and waits there until the truck is through
  void stepBack(const Tables &tb) {
    stood = SECOND_LOOK & 1 && STEP_BACK && lam > 0 && nav == TURN && second && !done && v < .15f && ahead_() < 0 ? stood + DT : 0; if (nav != TURN || !(SECOND_LOOK & 1) || lam <= 0) return;
    for (Car &k : c) if (k.on && k.st == BIKES && k.v < .3f) { if (stood > 2 && squeeze(tb, k.x + 2.9f, .1f, turnSpeed()) > 8.9f) k.x -= 1.2f * DT, k.v = 0, k.way = 1; if (k.way && (done || !second)) k.way = 0; }
    // whoever comes from behind stops behind them and does not ride through them
    for (Car &k : c) if (k.on && k.st == BIKES && !k.way && k.v > 0) for (const Car &o : c) if (o.on && o.st == BIKES && o.way && o.x > k.x + 1) k.v = minf(k.v, ssqrt(4 * maxf(o.x - k.x - 2.3f, 0))); }
  float squeeze(const Tables &tb, float cx, float w, float vm) const {
    const Tables &m = mine(tb); const float s0_ = line - 4.2f, to = s0_ - (path ? sp : rx), p = cx - s0_; float te = -1, worst = 0;
    for (int i = 0; i < Tables::SW_; i++) { const float s = -2 + .5f * i + to; if (s < -.5f || m.back[i] > 1e8f) continue; const float at = need(s, vm); if (te < 0) { te = at; const float rear = p - 1.8f + w * at; if (rear > m.front[i] - .3f) return 0; if (p + w * at > m.back[i]) return 9; } const float d = m.back[i] - .3f - p - w * minf(at, te + .45f); worst = maxf(worst, d < .2f ? 9 : minf(w * w / (2 * d), 9)); }
    return worst; }
#endif
  void roles(const Tables &tb, const Rel *q, int n, float *o) const { zero(o, 4 * NR); float key[RS], tight[NT] = {2, 2, 2}; for (float &k : key) k = 1e9f; const bool tw = town(); const float base = done && !tw ? side * LANE : 0, vm = turnSpeed();
    auto put_ = [&](int first, int count, float k, const float *f) { int j = first + count; if (k >= key[j - 1]) return; for (j--; j > first && key[j - 1] > k; j--) { key[j] = key[j - 1]; for (int i = 0; i < RF; i++) o[j * RF + i] = o[(j - 1) * RF + i]; } key[j] = k; for (int i = 0; i < RF; i++) o[j * RF + i] = f[i]; };
    // two ways cross: d metres until its front reaches the zone, l metres until its end has left it, w its speed; the own car enters the zone after "in" metres and has left it after "out"
    auto meet = [&](float *f, float d, float l, float w, float in, float out) { w = maxf(w, .4f); f[1] = clampf(d / 25, -1, 3); f[2] = w / 10; f[3] = clampf((d / w - need(out, vm)) / 4, -2, 2); f[4] = clampf((l / w - need(in, vm)) / 4, -2, 2); return maxf(f[3], -f[4]) * 2; };
    for (int i = 0; i < n; i++) { const Rel &c = q[i]; float dx = c.x - x, dy = c.y - (tw ? 0 : base), f[RF] = {1}, w = ssqrt(c.vx * c.vx + c.vy * c.vy); f[5] = c.age / 2; f[6] = c.flag & 2 ? -1.f : c.flag & 1 ? 1.f : 0.f;
      if (c.kind == PED) { bool l; float d, in, out; if (nav == ZEBRA) { l = c.vy < -.2f || (absf(c.vy) <= .2f && c.y > 0); d = (l ? c.y : -c.y) - 1.6f; if (d < -3.6f || absf(c.x - line - 2) > 5) continue; in = line + .2f - x - HL; out = line + 4 + HL + CLR - x; w = absf(c.vy); } else if (nav == TURN || nav == TURNL) { int k = nav == TURNL; float m = line + EXT + (k ? 8.25f : 4.75f); l = c.vx > 0; d = (l ? m - c.x : c.x - m) - 1.6f - (l ? 2 * SW : 0); if (d < -3.6f || (k ? c.y < 4 : c.y > -3.8f)) continue; float s1 = (k ? line + 8.25f + EXT - mine(tb).left.x[Way::N - 1] : line - 4.2f) - (path ? sp : rx); in = s1 + mine(tb).in[k][1]; out = s1 + mine(tb).out[k][1]; w = absf(c.vx); } else continue;
        f[6] = w < .3f; float g = meet(f, d, d + 3.7f + 2 * SW, w, in, out); if (f[6] > .5f) f[3] = f[4] = clampf(d / 4, -2, 2), g = 2; tight[2] = minf(tight[2], g); put_(l ? 19 : 21, 2, absf(d), f); continue; }
      if (nav == TURN && (c.kind == BIKE || (c.kind == MOTO && c.y < -1.9f))) { float d = line + 1.5f - c.x; if (d < -4) continue; float s1 = line - 4.2f - (path ? sp : rx); float g = meet(f, d - 1.1f, d + 5.4f, maxf(c.vx, .5f), s1 + mine(tb).in[0][0], s1 + mine(tb).out[0][0]); f[1] = clampf(d / 15, -1, 3); f[2] = (c.vx - v) / 10; if (path && sp > s0 + mine(tb).out[0][0]) g = 2;
#ifdef HALL5
        else if (SECOND_LOOK & 4 && lam > 0) g = (3 - squeeze(tb, c.x + .9f, maxf(c.vx, .5f), vm)) / 1.5f;      // 2: nobody has to brake, 0: 3 m/s2, -2: 6 m/s2 and more
#endif
        tight[1] = minf(tight[1], g); put_(14, 3, absf(d), f); continue; }
      if (nav == ROUND && c.x > line - 6) { float ax = c.x - line - RCX, ay = c.y - RCY, d1 = ssqrt(ax * ax + ay * ay), a = atn2(ay, ax), d; if (a < -100 * DEG) a += 2 * PI; if (d1 < 15.5f) { d = (188 * DEG - a) * RL; if (a < -25 * DEG) continue; } else if (ay > 12 && c.vy < 0) d = ay - 13 + (188 - 118) * DEG * RL; else continue; if (d < -9) continue; if ((c.flag & 2) && a > 75 * DEG && a < 175 * DEG) f[6] = -1; float s1 = line - 4.14f - (path ? sp : rx), g = meet(f, d - c.hl, d + c.hl + 4, maxf(w, 1), s1 + 3.5f, s1 + 15 + CLR); if (!path && f[6] > -.5f) tight[0] = minf(tight[0], g); put_(8, 3, absf(d), f); continue; }
      if (nav == CROSS && c.x > line && absf(c.x - line - 6.5f) < 6 && (absf(c.vy) > 1 || absf(c.y) > 4)) { bool l = absf(c.vy) > 1 ? c.vy < 0 : c.y > 0; float d = l ? c.y : -c.y; if (d + c.hl < -1.5f) continue; float g = meet(f, d - c.hl - 1.2f, d + c.hl + 1.2f, absf(c.vy), c.x - 1 - HL - x, c.x + 1 + HL + CLR - x); f[1] = clampf(d / 25, -1, 3); tight[!l] = minf(tight[!l], g); put_(l ? 8 : 11, 3, absf(d), f); continue; }
      if (tw && c.y > 1.9f && c.y < 5.3f && (c.vx < -.8f || (w < .8f && dx > 0))) { if (nav != TURNL && nav != PASS) continue; float in, out, d, l; if (nav == TURNL) { float s1 = line + 8.25f + EXT - mine(tb).left.x[Way::N - 1] - (path ? sp : rx); in = s1 + mine(tb).in[1][0]; out = s1 + mine(tb).out[1][0]; d = c.x - c.hl - line - 9.6f - .8f * EXT; l = c.x + c.hl - line - 3 - .1f * EXT; if (l < -3 || (path && sp > s0 + mine(tb).out[1][0])) continue; } else { if (dx + c.hl < -HL) continue; float back = ob1 + PBACK - 4 + .5f * CLR; in = maxf(0, line - 1 - x); out = back - x + HL; d = c.x - c.hl - back - HL; l = c.x + c.hl - maxf(x + HL, line + 1); if (path && x > ob1 + PBACK - 4 + .5f * CLR) continue; } tight[2] = minf(tight[2], meet(f, d, l, maxf(-c.vx, .8f), in, out)); put_(17, 2, absf(dx), f); continue; }
      if (nav == PASS && w < 1.2f && c.y < 1 && c.y > -1.9f && dx > 0) { f[1] = clampf((dx - c.hl - HL) / 30, -1, 3); put_(23, 1, dx, f); continue; }
      if (tw && c.y < -1.9f && nav != TURN) continue; if (c.kind == AMB) { float g = -dx - c.hl - HR; f[1] = clampf(g / 30, -1, 3); f[2] = (c.vx - v) / 10; put_(24, 1, absf(dx), f); }
      int ln = dy > 1.75f ? (dy < 5.3f ? 1 : -1) : dy < -1.75f ? (dy > -5.3f ? 2 : -1) : 0; if (ln < 0) continue; if (absf(c.vx) < 1 && absf(c.vy) > 1.2f) continue; bool front = dx > 0; float g = absf(dx) - c.hl - (front ? HL : HR), dv = c.vx - v; if (ln == 0 && !front && tw && nav != PASS) continue; f[1] = clampf(g / 30, -.3f, 3); f[2] = dv / 10; f[3] = clampf(g / maxf(front ? -dv : dv, .5f) / 5, -.2f, 2); f[4] = c.kind == TRUCK ? 1.f : c.kind == MOTO || c.kind == BIKE ? -1.f : 0.f;
      int first = ln == 0 ? (front ? 0 : 1) : (ln == 1 ? 2 : 5) + (front ? 0 : 1), cnt = ln && !front ? 2 : 1; if (ln && (!tw || (nav == PASS && !front))) tight[ln - 1] = minf(tight[ln - 1], (g - 3 - (front ? 1.2f * maxf(-dv, 0) : 2.f * maxf(dv, 0))) / 10); put_(first, cnt, absf(dx), f); } for (int i = 0; i < NT; i++) o[RS * RF + i] = clampf(tight[i], -2, 2); }
  // the critic is only used while learning, so it may know everything
  enum { MORE = 14 };
  void all(const Tables &tb, float *p) const { zero(p, 4 * MORE); if (rule) p[rule - 1] = 1; p[6] = rule == RED ? clampf((light - t) / 8, 0, 1.5f) : 0; float va, g = gapAhead(va); p[7] = clampf(g / 50, 0, 2); p[8] = g < 1e8f ? (va - v) / 10 : 0; p[9] = y / 3.5f; p[10] = nav == RESCUE; p[11] = held / 5; p[12] = clampf((T - t) / 10, 0, 2); p[13] = (float)(needless != 0); Rel q[NV]; roles(tb, q, truth(q), p + MORE); }
};
struct Env {
  #ifdef HALL5
  enum { FL = 2 * VEHICLES };                                                   // tries and right ones of every vehicle, at the end of the log
  // vlo, vhi: numbers of the vehicles for this group of drivers; edge: this share of the tries takes the last one of them (the frontier of the training)
  // guide: help for the eyes, only while practising. In a right turn, from 15 m before the line until the front is 5 m beyond the edge of the cycle path, it pays for every moment that the eyes are on the right side and takes back what fades (right_, at most 2 s count). Waiting longer earns nothing. The detector often overlooks the same cyclist for three seconds, so one short look finds little
  // harsh: a mistake in a right turn costs this many times as much as elsewhere
  // drill: this share of the tries practises the right turn past cyclists; crowd: World::crowd there
  int vlo = 0, vhi = 0; float edge = 0, drill = 0, crowd = 0, guide = 0, harsh = 1, hit = 1, yield = 0, strict = 0, stuck = 0, haste = 1; int choose(Rnd &r) const { const float u = r.u(), q = r.u(); return u < edge ? vhi : vlo + (int)(q * .9999f * (vhi - vlo + 1)); }
#else
  enum { FL = 0 };
#endif
  enum { NO = NP + NM + ND, NC = NO + World::MORE + NR, NA = 2 + NZ, PICK = 2, PER = 9 + 2 * NZ, NS = 2 + NAVS * PER + FL };      // numbers for the log per situation: tries, right, crash, cut off, red light, never started, seconds with the eyes off the road, looks away from the road, seconds; then places looked at in the 3 s before the start, time per place
  struct Block { Rng rng; vf ret, len; World w[W]; };
  Tables tb; int head = FREE, only = -1, onlyRule = -1, onlySky = -1; bool quiet = false; float focus = 0, effort = .001f, fine = 4, ease = 0, price = 0, lasting = 0, shape = 0, know = 0, odds[NAVS] = {};                    // focus: this share of the tries practises the situations that go wrong most often now; odds: their chances, added up to 1. shape: weight of World::unknown; ease: longer gaps, only at the beginning of a training
  static constexpr float ROUNDS[7] = {0.f, .86f, 1.52f, 0.f, -.55f, -1.22f, -1.46f};      // SCAN: always the same round: road, left mirror, left window, road, cabin mirror, right mirror, right window, 0.6 s each
  void init() {
#ifdef HALL5
    fleet().make();
#endif
    tb.make(); const float e = tb.ring[0].ds; (void)e; for (int q = 0; q < 3; q++) tb.ringM[q] = 1.5f + RE * RA + RL * 7 * DEG; if (!fine) fine = 4; if (!effort) effort = .001f; }
  void reset(Block &b, vi m, bool first) { for (int l = 0; l < W; l++) if (m[l]) { if (first) { b.w[l].r.s = b.rng.next()[l] | 1u; } b.w[l].knows = head == KNOWS ? 3 : 0; b.w[l].ease = ease * b.w[l].r.u(); int k = only; if (focus > 0 && only < 0 && b.w[l].r.p(focus)) { float u = b.w[l].r.u(); k = 0; while (k < NAVS - 1 && u > odds[k]) k++; }
#ifdef HALL5
      b.w[l].which = choose(b.w[l].r); if (drill > 0 && only < 0 && b.w[l].r.p(drill)) k = TURN; b.w[l].crowd = k == TURN ? crowd : 0; b.w[l].strict = strict;
#endif
      b.w[l].reset(tb, k, onlyRule, onlySky);
#ifdef HALL5
      { World &w = b.w[l]; w.trapOn = 0; w.trapAt = stuck > 0 && w.nav == TURN && w.lam > 0 && w.r.p(stuck) ? w.r.r(.5f, 3.f) : 0; }
#endif
      b.w[l].pot = idea(b.w[l]); } b.ret = sel(m, (vf)0.f, b.ret); b.len = sel(m, (vf)0.f, b.len); }
  void observe(Block &b, vf *o) { float q[NC]; for (int l = 0; l < W; l++) { b.w[l].own(tb, q); b.w[l].all(tb, q + NO); for (int i = 0; i < NC; i++) o[i][l] = q[i]; } }
  float idea(const World &w) const { return (shape > 0 ? shape * w.unknown() : 0.f) + (know > 0 ? know * w.wrongIdea(tb) : 0.f); }
  float headTo(const World &w) const { return head == FREE || head == WANDER ? -9.f : head == FIXED || head == KNOWS ? 0.f : head == SCHOOL ? w.school() : ROUNDS[(int)(w.t / .6f) % 7]; }
  void step(Block &b, const vf *a, vf &reward, vi &done, vi &timeout) {
    for (int l = 0; l < W; l++) { World &w = b.w[l]; float q[NA], h[3], cut, r; int e; for (int i = 0; i < NA; i++) q[i] = a[i][l]; if (head == WANDER) { const bool road = w.r.p(.45f); for (int i = 0; i < NZ; i++) q[PICK + i] = i == ROAD ? (road ? 2.f : -1.f) : w.r.u(); }
#ifdef HALL5
      auto looks = [&] { return guide > 0 && w.nav == TURN && w.lam > 0 && !w.done && w.line - w.x - w.HL < 15 && (!w.go || w.open() || (w.second && w.ahead_() > -5)); }; const bool early = looks(); const float had = w.right_;
#endif
      w.decide(tb, q); for (int k = 0; k < 5; k++) { w.neck(headTo(w)); w.hands(tb, h); w.tick(tb, h[0], h[1], h[2]); } w.others(tb, cut); 
#ifdef HALL5
      if (w.trapAt > 0) w.trap(tb);
      w.judge(tb, cut, r, e, w.nav == TURN && w.lam > 0 ? fine * harsh : fine, effort, price, lasting); if (w.why == 1 && e == 1 && w.nav == TURN && w.lam > 0) r -= (hit - 1) * fine * harsh;
      if (haste > 1 && w.nav == TURN && w.lam > 0 && !w.done && w.ask()) r -= (haste - 1) * (w.v < 1 ? .006f : .002f);      // haste: waiting costs this many times as much
      // yield: only while practising. Every metre costs while a cyclist stands where tractor or trailer will pass. A contact alone is too rare to learn from
      if (yield > 0 && w.nav == TURN && w.lam > 0 && w.second && w.go && !w.done) for (const Car &k : w.c) if (k.on && k.st == BIKES && k.v < 1 && w.squeeze(tb, k.x + .9f, .1f, w.turnSpeed()) > 8.9f) { r -= yield * w.v * DT; break; }
      if (early && looks()) r += guide * .5f * (minf(2, w.right_) - minf(2, had));
#else
      w.judge(tb, cut, r, e, fine, effort, price, lasting);
#endif
      if (shape + know > 0) { float u = e ? 0 : idea(w); r += w.pot - .99f * u; w.pot = u; } reward[l] = r; done[l] = e == 1 || e == 2 || e == 4 ? -1 : 0; timeout[l] = e == 3 ? -1 : 0; }
    b.ret += reward; b.len += 1.f; }
  // which actions have an effect now: go only while something is to be started, the interest in the six places only when the eyes may jump again
  vi works(Block &b, int i) const { vi r; for (int l = 0; l < W; l++) { const World &w = b.w[l]; r[l] = i == 0 ? (w.open() ? -1 : 0) : i == 1 ? -1 : (head == FREE && w.t - w.gzT > HOLD - .01f ? -1 : 0); } return r; }
  vi count(Block &b, vi en) { return en; }
  vi teacher(Block &b) { return (vi)0; }
#ifdef HALL5
  // how strongly a driver is held near the brain of the car: the more its vehicle is still a car, the more
  float anchor = 0; vf anchorOf(Block &b) const { vf r; for (int l = 0; l < W; l++) r[l] = anchor * maxf(0, 1 - b.w[l].which / (float)(FAMILY - 1)); return r; }
#endif
  static void tally(const World &w, double *q) { q[0]++; q[1] += w.right(); q[2] += w.why == 1 || w.why == 6; q[3] += w.why == 2; q[4] += w.why == 3; q[5] += !w.why && !w.right(); q[5] += w.why == 5; q[6] += w.off; q[7] += w.glances; q[8] += w.t; float g = 1e-6f; for (int i = 0; i < NZ; i++) g += w.gaze[i]; for (int i = 0; i < NZ; i++) { q[9 + i] += w.go && (w.goMask >> i & 1); q[9 + NZ + i] += w.gaze[i] / g; } }
  void log(Block &b, vi en, vi d, double *s) { if (quiet) return; for (int l = 0; l < W; l++) if (en[l]) { s[0] += b.ret[l]; s[1] += b.len[l]; tally(b.w[l], s + 2 + b.w[l].nav * PER);
#ifdef HALL5
      double *f = s + NS - FL + 2 * b.w[l].which; f[0]++; f[1] += b.w[l].right();
#endif
    } }
};
}
