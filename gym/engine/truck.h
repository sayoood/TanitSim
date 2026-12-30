// TanitRLGym hall 5: one family of vehicles between the car of hall 4 (lam = 0) and a 40 t tractor with semi-trailer (lam = 1).
// Only compiled with -DHALL5, inside the namespace of look_env.h, which then takes every size and every law of motion from this struct: World inherits it, so its members hide the constants of the car with the same names.
// With lam = 0 every number is the one of the car. Real sizes in metres, seconds, radians; sources and what is only assumed: docs/notes-truck/concept.md
#pragma once
enum { MIRRORS = 6, VIEWS = MIRRORS + 1, ND = 16 };                             // mirrors: 0 left main, 1 right main, 2 cabin (small vehicles only), 3 left wide angle, 4 right wide angle, 5 front and kerb; ND: numbers that tell the brain which vehicle it drives
inline float ASIDE = 3;                                                          // price of making way for an ambulance that is not there. In hall 4 it is 1.2: a brain that learns many vehicles then settles on moving aside for every siren, and never comes back
inline float SHARPEST = 3;                                                       // of the truck. The colour camera of the G1 has about 1400 pixels per radian, 3.8 times as many as the picture of the detector
inline int COVERED = 0;                                                          // only for tests: these mirrors (bit 0 left main .. bit 5 front and kerb) are covered, and nobody tells the driver
inline int SECOND_LOOK = 0;                                                       // right turn past cyclists. 1: after the line the driver has to decide a second time, before the cycle path; 2: the driver expects cyclists near the cycle path to stay on it; 4: it judges how hard a cyclist would have to brake; 8: it knows how long it has looked to the right (15: all)
inline bool STEP_BACK = true;      // with rule 1: a cyclist steps back from a truck that has stood on the cycle path for two seconds. back=0 in truck-look.exe turns this off to measure what it changes
struct Veh {
  float lam = 0;
  float HL = 2.3f, HW = 1.f, AXLE = 2.76f, REAR = 1.38f;                        // half length and half width of the towing vehicle, wheelbase, rear axle behind the middle
  float HR = 2.3f, CLR = 0, OFF = 0, LT = 0, TF = 0, TB = 0;                    // rear end behind the middle when everything is straight; HR - HL; coupling in front of the rear axle; coupling to the middle of the trailer axles, to the front and to the rear of the trailer. LT = 0: no trailer
  float WMAX = 2.6f, RK = 5.f;                                                  // steering by wire: largest angle of the hand wheel; WMAX * RK is the ratio around the middle
  float A0 = 4.5f, PW = 95.f, D0 = .12f, D2 = .0006f, BMAX = 9.f, LAGB = 0, LAGE = 0, SOFT = 900.f;      // best acceleration, power per mass (W/kg), rolling and air drag, full braking, delays of brake and engine, speed squared at which the vehicle needs twice the steering angle
  float SLIP = 0;                                                               // angle at which the tyres of the trailer run outwards, per lateral acceleration (rad s2/m)
  float ACC = 2.3f, START = .45f, STOP2 = 9.f, STOPT = .3f, EASE2 = 4.8f, EASET = .5f, CALM = 7.5f, PULL = 2.6f, ROLL = 1e9f, VTOP = 99.f;      // how the driver plans: acceleration, delay, braking, hardest planned braking and acceleration; lateral acceleration at which it tips over; top speed
  float VTURN = 4.3f, VTURNL = 6.f, VROUND = 6.6f, VPASS = 7.5f, LCT = 3.2f;    // speeds on the way through a turn; seconds for a lane change
  float EXT = 0, WAIT = 1.f, GAP = 1.f, ROOM = 0, HEAD = 0, POFF = 0, PBACK = 13.f, SW = 0;      // at a turn the side road lies this much deeper (kerbs for trucks); longer limit of time, longer gaps, longer way to the line, more distance ahead (s), passing: way to the obstacle, way back; how far the trailer cuts the corner
  float CR = .95f, CO = 1.35f; int CN = 1;                                      // circles that stand for the outline of the towing vehicle: radius, distance, number on each side of the middle one
  float EYE[3] = {.09f, .385f, 1.28f}, MIR[MIRRORS][2] = {{.6f, 1.f}, {.6f, -1.f}, {.576f, -.054f}, {.6f, 1.f}, {.6f, -1.f}, {.6f, -1.f}}, PLACE[NZ] = {1.52f, .86f, 0.f, -.55f, -1.22f, -1.46f};
  float MA[MIRRORS] = {49 * DEG, -70 * DEG, -42 * DEG}, MW[MIRRORS] = {5 * DEG, 2.5f * DEG, 9.5f * DEG}, SMALL[MIRRORS] = {2.6f, 4.2f, 1.f, 1.f, 1.f, 1.f}, SHIFT[MIRRORS] = {.77f, -.72f, 0};
  float POST[4][2] = {{22, 31}, {37.5f, 43.5f}, {-57, -47}, {-67, -61.5f}}, BACKL = 119, BACKR = -101, SILL[3] = {0, 0, 0};      // posts (degrees), last direction of the windows, how fast the lower edge of the windows falls with the distance: ahead, left, right (0: no limit)
  int has[MIRRORS] = {1, 1, 1, 0, 0, 0};
  // Sharp middle of the eye. The detector gets the whole picture at 366 pixels per radian; that is a visual acuity of 0.11, and the mirrors of a truck show things five times smaller. When the robot looks into a mirror,
  // the detector therefore also gets the part around the glass as the camera took it, SHARP times finer. The car keeps the eye of hall 4 (1)
  float SHARP = 1;
  // Hand wheel between two situations. A situation of a truck often ends while the wheel is still turned far. The next one begins on a straight road, and with the old angle the vehicle would shoot off sideways, a jolt that belongs to
  // the cut and not to driving. So the wheel is handed over: it goes back to the middle at a human speed while the new situation already runs (cut: angle at the end of the old one). The same rule holds for every vehicle of this hall, the car too. WR: fastest turn of the wheel that is asked for (rad/s)
  float WR = 12.f, hand = 0, cut = 0, wp = 0;
  float handover(float t) const { if (cut == 0) return 0; const float u = t / (.3f + (cut < 0 ? -cut : cut) / 2.2f); return u >= 1 ? 0 : cut * (1 - u * u * (3 - 2 * u)); }
  // moving parts: angle between towing vehicle and trailer, heading and middle of the trailer, brake pressure, engine, lateral acceleration (smooth)
  float gam = 0, gamv = 0, th = 0, tx = 0, ty = 0, bp = 0, eg = 0, ay = 0;

  bool trailer() const { return LT > 0; } float half() const { return .5f * (TF + TB); }      // half length of the trailer
  float handWheel(float road) const { float a = road < 0 ? -road : road, w = WMAX * (1 - sexp(-RK * a)); return road < 0 ? -w : w; }
  float roadWheel(float hand) const { float b = hand < 0 ? -hand : hand, a = minf(b, WMAX * .985f), r = -slog(1 - a / WMAX) / RK; return hand < 0 ? -r : r; }
  float drag(float v) const { return D0 + D2 * v * v; } float push(float v) const { return minf(A0, PW / maxf(v, 1)); }
  bool blocked(float a) const { a /= DEG; for (const auto &p : POST) if (a > p[0] && a < p[1]) return true; return a > BACKL || a < BACKR; }
  // a thing in the direction d (from the mirror) appears for the eye in the direction a. Mirrors on the left turn the picture the other way round than those on the right
  bool mirror(int m, float d, float &a) const { d = m == 1 || m == 4 ? wrap(-PI - d) : wrap(PI - d); a = d / SMALL[m] - SHIFT[m] * MW[m]; bool in = absf(a) < MW[m]; a += MA[m]; return in; }
  // Share of a thing of the height "top" that shows above the lower edge of the windows. From the high seat of a truck a child in front of the cab or a cyclist beside it cannot be seen at all
  float over(float a, float d, float top) const { if (SILL[0] <= 0) return 1; float g = absf(a) / (60 * DEG), k = g > 1 ? 1 : g, s = SILL[0] + ((a > 0 ? SILL[1] : SILL[2]) - SILL[0]) * k; return clampf((top - (EYE[2] - s * d)) / top, 0, 1); }
  // the front and kerb mirror shows the ground around the front right corner: 2 m in front of the cab, 2 m beside it (UN R46, classes V and VI). lx, ly: place in the axes of the cab
  bool corner(float lx, float ly) const { return (lx > HL - .3f && lx < HL + 2.3f && ly < HW + .3f && ly > -HW - 2.3f) || (ly < -HW + .2f && ly > -HW - 2.3f && lx > EYE[0] - 2.f && lx < HL + .1f); }
  // The trailer follows its coupling. Slowly its axles run along their own direction and it cuts the corner; at speed its tyres need an angle to hold it, and it runs further outwards
  void pull(float v, float w, float psi, float rx, float ry, float dt) { if (!trailer()) return; float s, c, st, ct; sc(gam, s, c); const float rate = (v * (s + SLIP * ay) + OFF * w * c) / LT; gamv = w - rate; th = wrap(th + rate * dt); gam = wrap(psi - th); sc(psi, s, c); sc(th, st, ct); const float m = .5f * (TB - TF); tx = rx + OFF * c - m * ct; ty = ry + OFF * s - m * st; }
  void straight(float psi, float rx, float ry) { gam = gamv = ay = bp = eg = 0; th = psi; tx = rx; ty = ry; pull(0, 0, psi, rx, ry, 0); }
  // what the brain is told about its vehicle. All numbers are 0 for the car: a brain that never saw them does exactly the same as before
  void tell(float *o) const { o[0] = AXLE - 2.76f; o[1] = (HL - 2.3f) * 1.5f; o[2] = (HR - 2.3f) / 11; o[3] = (HW - 1) * 3.6f; o[4] = (4.5f - A0) / 3.5f; o[5] = (9 - BMAX) / 2.5f; o[6] = LAGB * 3; o[7] = LAGE * 3; o[8] = (EYE[2] - 1.28f) / 1.17f; o[9] = EXT / 5; o[10] = 1.f - has[2]; o[11] = (float)has[3]; o[12] = (float)has[5]; o[13] = gam; o[14] = gamv * 2; o[15] = LT / 7.63f; }
  void finish() { HR = trailer() ? maxf(HL, REAR - OFF + TB) : HL; CLR = HR - HL; }
};
// Driver place: mirrors, windows, how fast the wheel can be turned. cab: 0 car, 1 high cab. Fields follow UN R46: no view through the cargo, so no cabin mirror above 3.5 t; wide angle mirrors above 3.5 t; front and kerb mirror above 7.5 t
static inline void glasses(Veh &v, float cab, bool inner, bool wide, bool front) {
  const Veh c; auto L = [&](float a, float b) { return a + (b - a) * cab; }; v.EYE[0] = L(c.EYE[0], 1.92f); v.EYE[1] = L(c.EYE[1], .62f); v.EYE[2] = L(c.EYE[2], 2.45f); const float mir[MIRRORS][2] = {{2.57f, 1.45f}, {2.57f, -1.45f}, {.576f, -.054f}, {2.57f, 1.45f}, {2.57f, -1.45f}, {3.15f, -1.0f}}, pl[NZ] = {1.52f, .90f, 0, -.72f, -1.265f, -1.50f};
  for (int i = 0; i < NZ; i++) v.PLACE[i] = inner ? c.PLACE[i] : L(c.PLACE[i], pl[i]);
  for (int i = 0; i < MIRRORS; i++) for (int k = 0; k < 2; k++) v.MIR[i][k] = L(c.MIR[i][k], mir[i][k]);
  // direction, half width, scale and offset of the pictures in the mirrors: gym/tools/truck-mirrors.py (rays on curved glass; radius 1.3, 1.3, -, 0.35, 0.35, 0.3 m)
  const float T[MIRRORS][4] = {{51.6f, 4.63f, 2.90f, .75f}, {-72.4f, 2.02f, 5.38f, -.69f}, {-42.f, 9.5f, 1.f, 0}, {51.1f, 3.95f, 9.35f, .81f}, {-72.2f, 1.62f, 21.42f, -.78f}, {-52.8f, 3.35f, 15.5f, 0}};
  for (int i = 0; i < MIRRORS; i++) { const float *t = T[i]; const bool own = i < 3; v.MA[i] = own ? L(c.MA[i], t[0] * DEG) : i == 5 ? t[0] * DEG : L(c.MA[i - 3], t[0] * DEG); v.MW[i] = own ? L(c.MW[i], t[1] * DEG) : t[1] * DEG; v.SMALL[i] = own ? L(c.SMALL[i], t[2]) : t[2]; v.SHIFT[i] = own ? L(c.SHIFT[i], t[3]) : t[3]; }
  v.WR = L(12.f, 8.f);                                                          // belongs to the wheel and not to the length of the vehicle: a tractor without its trailer has the large, heavy wheel of the road train
  v.SHARP = SHARPEST > 0 ? L(1, SHARPEST) : 1; v.has[2] = inner; v.has[3] = v.has[4] = wide; v.has[5] = front;
  const float P[4][2] = {{40, 48}, {49, 60}, {-75, -69}, {-84, -76}}; for (int i = 0; i < 4; i++) for (int k = 0; k < 2; k++) v.POST[i][k] = L(c.POST[i][k], P[i][k]); v.BACKL = L(119, 108); v.BACKR = L(-101, -108);
  v.SILL[0] = L(1.2f, .60f); v.SILL[1] = L(1.6f, 1.17f); v.SILL[2] = L(1.2f, .38f); }
// Mass and what follows from it. m: 0 car of 2 t, 1 road train of 40 t. Accelerations and delays: UN R13, SAE 2020-01-0882, power 320 kW
// UNDER: understeer gradient (rad per g) of the car of hall 4 and of a tractor (Tagesson 2014, table 3.1); SIDESLIP: the same for the tyres of a laden trailer, one divided by a cornering coefficient of 6.7 per rad
static constexpr float UNDER[2] = {.030084f, .08f}, SIDESLIP = .15f;
static inline void heavy(Veh &v, float m) {
  auto L = [&](float a, float b) { return a + (b - a) * m; }; auto G = [&](float a, float b) { return a * sexp(m * slog(b / a)); };
  v.A0 = G(4.5f, 1.f); v.PW = G(95.f, 8.f); v.D0 = L(.12f, .06f); v.D2 = G(.0006f, .0001f); v.BMAX = L(9.f, 6.5f); v.LAGB = .35f * m; v.LAGE = .3f * m; v.SOFT = 9.81f * v.AXLE / L(UNDER[0], UNDER[1]); v.SLIP = SIDESLIP / 9.81f; v.ACC = G(2.3f, .75f); v.START = L(.45f, .8f);
  v.STOP2 = L(9.f, 6.f); v.STOPT = L(.3f, .7f); v.EASE2 = L(4.8f, 3.4f); v.EASET = L(.5f, .9f); v.CALM = L(7.5f, 5.5f); v.PULL = L(2.6f, 1.2f); v.ROLL = m > .3f ? 3.4f + 6 * (1 - m) : 1e9f; v.VTOP = m > .3f ? 24.f : 40.f; v.HEAD = .5f * m; }
// What depends on the length. e: 0 car, 1 longest vehicle
static inline void place(Veh &v, float e) { auto L = [&](float a, float b) { return a + (b - a) * e; }; const float q = e < 1 ? 1 - (1 - e) * (1 - e) : e; v.EXT = 5 * e; v.WAIT = L(1.f, 1.8f); v.GAP = L(1.f, 2.4f); v.ROOM = 20 * e; v.POFF = 9 * q; v.PBACK = L(13, 22); v.SW = 1.2f * e; v.LCT = L(3.2f, 5.f); v.VTURN = L(4.3f, 3.8f); v.VTURNL = L(6.f, 4.6f); v.VROUND = L(6.6f, 4.3f); v.VPASS = 7.5f - 2.5f * q; v.finish(); }
// The family. Lengths grow evenly; the trailer appears at lam = .5 (before that the vehicle is a van or a lorry) and grows to its full length; the mass grows fast at first, as it does between a car of 2 t and a lorry of 12 t
static inline Veh vehicle(float lam) {
  Veh v; if (!(lam > 0)) return v; v.lam = lam; auto L = [&](float a, float b) { return a + (b - a) * lam; }; const float s = clampf((lam - .4f) / .6f, 0, 1);
  v.HL = L(2.3f, 2.97f); v.HW = L(1.f, 1.275f); v.AXLE = L(2.76f, 3.7f); v.REAR = L(1.38f, 2.13f); if (s > .16f) v.OFF = .6f, v.LT = 7.63f * s, v.TF = 1.67f * s, v.TB = 12.f * s; v.RK = L(5.f, 7.7f); v.CR = L(.95f, 1.2f); v.CO = L(1.35f, 1.75f);
  glasses(v, lam, lam < .15f, lam >= .25f, lam >= .4f); heavy(v, 1 - (1 - lam) * (1 - lam)); place(v, lam); return v; }
// Vehicles that are not on this line. The brain never sees them during the training: a van, a city bus without a joint, a tractor without its trailer, a longer trailer
enum { FAMILY = 17, VAN = FAMILY, BUS, SOLO, LONGER, VEHICLES };
static inline Veh stranger(int k) { Veh v;
  if (k == VAN) { v.HL = 2.96f; v.HW = 1.f; v.AXLE = 3.67f; v.REAR = 1.75f; v.RK = 5.6f; v.CR = 1.f; v.CO = 1.9f; glasses(v, .3f, false, false, false); heavy(v, .28f); place(v, .15f); }
  if (k == BUS) { v.HL = 6.f; v.HW = 1.275f; v.AXLE = 5.9f; v.REAR = 2.6f; v.RK = 5.5f;      // turning circle 22.97 m between walls as a 12 m city bus has it (mean lock 43.5 degrees). With the first value (7) it was 26 m: more than the 25 m of (EU) 1230/2012, and it did not get through the roundabout
    v.CR = 1.25f; v.CO = 2.38f; v.CN = 2; glasses(v, .7f, false, true, true); heavy(v, .6f); place(v, .8f); for (auto &m : v.MIR) m[0] += 3.f; v.EYE[0] += 3.f; }
  if (k == SOLO) { v = vehicle(1); v.LT = v.OFF = v.TF = v.TB = 0; heavy(v, .45f); place(v, .4f); }
  if (k == LONGER) { v = vehicle(1); v.LT = 8.9f; v.TB = 13.3f; place(v, 1.08f); }
  v.lam = -1; return v; }
