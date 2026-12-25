// TanitRLGym: the driving task for the robots, and PPO. One Worker owns a set of robots and is used by one thread (native) or one web worker.
#pragma once
#include "sim.h"
#include "nn.h"
enum { NACT = 43, NPV = 5, NOBS = 3 * NACT + 30, SUB = 4 };
#ifndef LEG
#define LEG 1.f
#endif
static constexpr float CDT = .02f;                                       // 50 Hz policy, 4 x 5 ms physics, as Unitree does it
INL vf vatan2(vf y, vf x) { vf ax = vabs(x), ay = vabs(y), mx = vmax(ax, ay) + 1e-20f, a = vmin(ax, ay) / mx, s = a * a, r = ((-0.0464964749f * s + 0.15931422f) * s - 0.327622764f) * s * a + a; r = sel(ay > ax, 1.57079637f - r, r); r = sel(x < 0.f, 3.14159274f - r, r); return sel(y < 0.f, -r, r); }

struct Goal {                                                            // what is rewarded and what is punished; the page shows these as sliders
  float steer, throttle, brake, grip, slip, rate, torque, speed, posture, foot, lost, both;
  float ampLo, ampHi, ffbLo, ffbHi, muLo, muHi, noise, push;            // push: share of drives that start before a braking event
  // variation of the training drives and of the hardware
  float horizon;                                                          // episode length in s
  float touch;                                                            // hands and forearms too close to thighs and chest
};
struct Traces { int n, len; const int16_t *d; int first, count; float hz;       // [trace][time][4]: wheel (rad / 8192), throttle, brake (/ 32767), speed (m/s / 256)
  const int16_t *at(int k, int i) const { return d + (size_t)(k * len + (i < 0 ? 0 : i >= len ? len - 1 : i)) * 4; } };
struct Block {                                                            // W robots
  State s; vf a[NACT]; vf ref[NPV][3]; vi tr; vf t0, t, amp, tamp, ffb, mu, cush, pk, dz, lost, ret, len, e2[3], spd, slip[2], strength; Touch tc; vf rew, dy; vf gain[8]; Rng rng;
};
struct Env {
  Model M; Sim sim; Traces T; Goal G; int nev; int32_t ev[4096];          // braking events: trace << 16 | time index
  float scale[NACT], u0[MAXD], phi0[2]; float w0[NACT]; int wristL, wristR, footR;
  // balanced posture: strong servos hold it, then each motor target moves by torque / kp
  void init(const uint8_t *blob) {
    M.load(blob); sim.m = &M; sim.h = .005f; float kp[MAXD], kd[MAXD], tl[MAXD]; for (int i = 6; i < M.nd; i++) { kp[i] = M.kp[i]; kd[i] = M.kd[i]; tl[i] = M.tl[i]; bool fin = M.kp[i] < 2.f; if (!fin) { M.kp[i] *= 40; M.kd[i] *= 6; M.tl[i] = 1e6f; } }
    State s; Ctrl c; Touch t; for (int i = 0; i < M.nd; i++) { s.q[i] = (vf)M.q0[i]; s.v[i] = (vf)0.f; c.target[i] = (vf)(M.kp[i] < 2.f && i >= 6 ? M.u0[i] : M.q0[i]); } for (int i = 0; i < NDEV; i++) s.dq[i] = s.dv[i] = (vf)0.f; c.ffb = (vf)3.f; c.mu = (vf)1.f;
    for (int i = 0; i < 1200; i++) sim.step(s, c, t);
    for (int i = 0; i < M.nd; i++) M.q0[i] = s.q[i][0];
    for (int i = 6; i < M.nd; i++) { bool fin = kp[i] < 2.f; u0[i] = fin ? M.u0[i] : M.q0[i] + sim.tau[i][0] / kp[i]; M.kp[i] = kp[i]; M.kd[i] = kd[i]; M.tl[i] = tl[i]; }
    wristL = wristR = footR = 0; for (int k = 0; k < M.ns; k++) { if (M.sgrp[k] == 0 && !wristL) wristL = M.sbody[k]; if (M.sgrp[k] == 1 && !wristR) wristR = M.sbody[k]; if (M.sgrp[k] == 3) footR = M.sbody[k]; }
    for (int i = 0; i < NACT; i++) { int j = i + 6, d = j - 6; float x = .5f; if (d < 12) { int k = d % 6; x = k == 4 ? .35f : k == 5 ? .15f : k == 0 || k == 3 ? .3f : .2f; if (d < 6) x *= .4f; else x *= LEG; } else if (d < 15) x = .12f; else if (M.kp[j] < 2.f) x = .35f; scale[i] = x; }
    for (int i = 0; i < NACT; i++) w0[i] = i < 6 ? 1.f : i < 12 ? .15f : i < 15 ? 3.f : M.kp[i + 6] < 2.f ? .15f : .03f;
    nev = 0; for (int k = T.first; k < T.first + T.count; k++) for (int i = 50, last = -99; i < T.len - (int)(T.hz * 6); i++) if (T.at(k, i)[2] > 1600 && T.at(k, i - 1)[2] <= 1600 && i - last > 20 && nev < 4096) { ev[nev++] = k << 16 | i; last = i; }
    sim.kinematics(s); vf ph[2]; hands(ph); phi0[0] = ph[0][0]; phi0[1] = ph[1][0];
  }
  // angle of each hand on the wheel, about the wheel axis
  void hands(vf *ph) { for (int k = 0; k < 2; k++) { int b = k ? wristR : wristL; const vf *Q = sim.R[b]; float g[3] = {.106f, k ? .038f : -.038f, 0}; V3 c = {sim.p[b].x + Q[0] * g[0] + Q[1] * g[1], sim.p[b].y + Q[3] * g[0] + Q[4] * g[1], sim.p[b].z + Q[6] * g[0] + Q[7] * g[1]}, e = c - v3(M.wc); vf up = e.x * -M.wa[2] + e.z * M.wa[0]; ph[k] = vatan2(up, e.y); } }
  // How deep hands and forearms are inside the safety zone of thighs and chest, sum over all pairs, 1 = 50 mm. The engine has no contact between
  // the parts of the robot, so this punishment keeps them apart. Sizes from the official meshes, with 8 mm of air (16 mm at the thighs), checked by gym/model/clearance.py:
  // thigh = capsule of 50 mm from the hip yaw link to the knee, wrist 30 mm, palm 40 mm, forearm 33 mm, chest = rounded box 150 x 206 mm.
  vf near() {
    static const float need[5] = {.100f, .096f, .096f, .096f, .106f}; vf s = (vf)0.f; const vf z = (vf)0.f; V3 hip[2] = {sim.p[3], sim.p[9]}, knee[2] = {sim.p[4], sim.p[10]}; const vf *B = sim.R[15];
    for (int k = 0; k < 2; k++) { int w = k ? wristR : wristL; const vf *Q = sim.R[w], *F = sim.R[w - 3]; V3 pt[5] = {{sim.p[w - 3].x + F[0] * .08f, sim.p[w - 3].y + F[3] * .08f, sim.p[w - 3].z + F[6] * .08f}, sim.p[w - 2], sim.p[w - 1], sim.p[w], {sim.p[w].x + Q[0] * .085f, sim.p[w].y + Q[3] * .085f, sim.p[w].z + Q[6] * .085f}};
      for (int l = 0; l < 2; l++) { V3 a = knee[l] - hip[l]; vf aa = 1.f / dot(a, a); for (int i = 0; i < 5; i++) { V3 e = pt[i] - hip[l]; vf t = vclamp(dot(e, a) * aa, (vf)-.4f, (vf)1.f); e = e - a * t; s += vclamp((need[i] - vsqrt(dot(e, e) + 1e-9f)) * 20.f, z, (vf)2.f); } }
      for (int i = 0; i < 2; i++) { V3 e = sim.p[w - 3] - sim.p[15]; float x = i * .08f; e = {e.x + F[0] * x, e.y + F[3] * x, e.z + F[6] * x};      // elbow and middle of the forearm, in the frame of the chest
        vf dx = vabs(B[0] * e.x + B[3] * e.y + B[6] * e.z - .008f) - .055f, dy = vabs(B[1] * e.x + B[4] * e.y + B[7] * e.z) - .083f, ox = vmax(dx, z), oy = vmax(dy, z);
        s += vclamp((.041f + .02f - vsqrt(ox * ox + oy * oy + 1e-9f) - vmin(vmax(dx, dy), z)) * 20.f, z, (vf)2.f); } }
    return s;
  }
  void refs(Block &b) {                                                   // reference now and in the near future, for every lane
    static const float ahead[NPV] = {0.f, .1f, .25f, .5f, .9f};
    for (int k = 0; k < NPV; k++) for (int l = 0; l < W; l++) {
      float t = b.t[l] + ahead[k], q = (b.t0[l] + t) * T.hz, r = t < 1.f ? t * t * (3 - 2 * t) : 1.f; int i = (int)q; float f = q - i; const int16_t *A = T.at(b.tr[l], i), *B = T.at(b.tr[l], i + 1);
      b.ref[k][0][l] = (A[0] + (B[0] - A[0]) * f) * (1.f / 8192) * b.amp[l] * r; b.ref[k][1][l] = (A[1] + (B[1] - A[1]) * f) * (1.f / 32767) * b.tamp[l] * r; b.ref[k][2][l] = (A[2] + (B[2] - A[2]) * f) * (1.f / 32767) * b.tamp[l] * r; if (!k) b.spd[l] = A[3] * (1.f / 256);
    }
  }
  void reset(Block &b, vi m, bool first) {
    vf u = b.rng.uni(), v = b.rng.uni(), am = b.rng.range(G.ampLo, G.ampHi), sg = sel(b.rng.uni() < .5f, (vf)-1.f, (vf)1.f), f = b.rng.range(G.ffbLo, G.ffbHi), mu = b.rng.range(G.muLo, G.muHi), ta = b.rng.range(.8f, 1.2f), st = b.rng.range(1.f - .1f * G.noise, 1.f + .1f * G.noise), tf = b.rng.uni(); float span = T.len / T.hz - G.horizon - 1.f; if (span < 0) span = 0;
    b.tr = m ? T.first + toi(vfloor(u * (float)T.count)) : b.tr; b.t0 = sel(m, v * span, b.t0);
    // half of the drives start shortly before a braking event, otherwise braking is seen too rarely
    vf ee = b.rng.uni(); for (int l = 0; l < W; l++) if (m[l] && nev && ee[l] < G.push) { int e = ev[(int)(u[l] * nev)]; float t = (e & 0xffff) / T.hz - 1.f - v[l] * (G.horizon - 4.f); b.tr[l] = e >> 16; b.t0[l] = t < 0 ? 0 : t > span ? span : t; } b.amp = sel(m, am * sg, b.amp); b.tamp = sel(m, ta, b.tamp); b.ffb = sel(m, f, b.ffb); b.mu = sel(m, mu, b.mu); b.strength = sel(m, st, b.strength); const float N = G.noise; vf r1 = b.rng.uni(), r2 = b.rng.uni(), r3 = b.rng.uni(); b.cush = sel(m, 1.f + N * (r1 * 2.f - .6f), b.cush); b.pk = sel(m, 1.f + N * (r2 * .5f - .2f), b.pk); b.dz = sel(m, N * (r3 - .5f) * .012f, b.dz); vf z = (vf)0.f;
    b.t = sel(m, first ? tf * G.horizon * 0.f : z, b.t); b.lost = sel(m, z, b.lost); b.ret = sel(m, z, b.ret); b.len = sel(m, z, b.len); for (int i = 0; i < 3; i++) b.e2[i] = sel(m, z, b.e2[i]); b.slip[0] = sel(m, z, b.slip[0]); b.slip[1] = sel(m, z, b.slip[1]);
    for (int i = 0; i < M.nd; i++) { b.s.q[i] = sel(m, M.q0[i] + (i < 6 ? 0.f : .01f) * (b.rng.uni() - .5f), b.s.q[i]); b.s.v[i] = sel(m, z, b.s.v[i]); }
    // a third of the drives start with the right foot lifted and turned somewhere above the pedals: the robot learns to find its place again
    { static const float off[6][2] = {{-.28f, .02f}, {-.15f, .15f}, {-.2f, .2f}, {-.2f, .2f}, {-.35f, .45f}, {-.15f, .15f}}; vi w = m & (b.rng.uni() < .35f * G.noise);
      for (int k = 0; k < 6; k++) { int i = 12 + k; b.s.q[i] = sel(w, vclamp(b.s.q[i] + b.rng.range(off[k][0], off[k][1]), (vf)M.lo[i], (vf)M.hi[i]), b.s.q[i]); } }
    for (int i = 0; i < NDEV; i++) { b.s.dq[i] = sel(m, z, b.s.dq[i]); b.s.dv[i] = sel(m, z, b.s.dv[i]); } for (int i = 0; i < NACT; i++) b.a[i] = sel(m, z, b.a[i]);
  }
  void observe(Block &b, vf *o) {
    int n = 0; const float ns = G.noise; vf r1, r2; auto nz = [&](float s) { b.rng.normal(r1, r2); return r1 * (s * ns); };
    for (int i = 0; i < NACT; i++) o[n++] = b.s.q[i + 6] - M.q0[i + 6] + nz(.005f);
    for (int i = 0; i < NACT; i++) o[n++] = (b.s.v[i + 6] + r2 * (.1f * ns)) * .1f;
    for (int i = 0; i < NACT; i++) o[n++] = b.a[i] * .3f;
    o[n++] = b.s.dq[0]; o[n++] = b.s.dv[0] * .2f; for (int k = 1; k < 3; k++) { o[n++] = b.s.dq[k] * (1.f / .436f); o[n++] = b.s.dv[k] * .2f; }
    for (int k = 0; k < 3; k++) o[n++] = b.ref[0][k];
    o[n++] = (b.ref[0][0] - b.s.dq[0]) * 3.f; for (int k = 1; k < 3; k++) o[n++] = (b.ref[0][k] - b.s.dq[k] * (1.f / .436f)) * 2.f;
    for (int p = 1; p < NPV; p++) { o[n++] = (b.ref[p][0] - b.ref[0][0]) * 2.f; if (p > 1) { o[n++] = b.ref[p][1]; o[n++] = b.ref[p][2]; } }
    for (int k = 0; k < 2; k++) o[n++] = vmin(b.tc.hand[k] * .02f, (vf)3.f); for (int k = 1; k < 3; k++) o[n++] = vmin(b.tc.foot[k] * .05f, (vf)4.f);
    o[n++] = b.slip[0] * 2.f; o[n++] = b.slip[1] * 2.f; o[n++] = b.ffb * .3f; o[n++] = b.tc.heel * .01f;
    while (n < NOBS) o[n++] = (vf)0.f;
  }
  // one control step; act: 43 actions in units of scale. returns reward; done: ended by failure, out: ended by time
  void step(Block &b, const vf *act, vf &rew, vi &done, vi &out) {
    Ctrl c; vf rate = (vf)0.f, tq = (vf)0.f, sp = (vf)0.f, po = (vf)0.f; c.ffb = b.ffb * vmin(.4f + b.spd * .06f, (vf)1.4f); c.mu = b.mu; c.cush = b.cush; c.pk = b.pk; c.dz = b.dz;
    for (int i = 0; i < 6; i++) c.target[i] = (vf)0.f;
    for (int i = 0; i < NACT; i++) { vf a = vclamp(act[i], (vf)-6.f, (vf)6.f), d = a - b.a[i]; rate += d * d; b.a[i] = a; int j = i + 6; c.target[j] = vclamp(u0[j] + a * scale[i] * b.strength, (vf)(M.lo[j] - .3f), (vf)(M.hi[j] + .3f)); }
    vf hf[2] = {(vf)0.f, (vf)0.f};
    for (int k = 0; k < SUB; k++) { sim.step(b.s, c, b.tc); hf[0] += b.tc.hand[0] * (1.f / SUB); hf[1] += b.tc.hand[1] * (1.f / SUB); }
    b.tc.hand[0] = hf[0]; b.tc.hand[1] = hf[1];
    for (int i = 0; i < NACT; i++) { int j = i + 6; vf x = sim.tau[j] * (1.f / M.tl[j]), v = b.s.v[j], q = b.s.q[j] - M.q0[j]; tq += x * x; sp += v * v; po += w0[i] * q * q; }
    b.t += CDT; refs(b);
    vf ph[2]; hands(ph); for (int k = 0; k < 2; k++) { vf d = ph[k] - phi0[k] - b.s.dq[0]; d = d - 6.2831853f * vfloor(d * .159154943f + .5f); b.slip[k] = d; }
    vf es = b.s.dq[0] - b.ref[0][0], et = b.s.dq[1] * (1.f / .436f) - b.ref[0][1], eb = b.s.dq[2] * (1.f / .436f) - b.ref[0][2];
    auto two = [](vf e, float f, float g) { vf a = e * f, h = e * g; return .5f * vexp(-a * a) + .3f * vexp(-h * h) + .2f / (1.f + h * h * .25f); };
    vf r = (vf)0.f - G.touch * near() + G.steer * two(es, 12.f, 2.5f) + G.throttle * two(et, 12.f, 3.f) + G.brake * two(eb, 12.f, 3.f);
    r -= G.throttle * .4f * vabs(et) + G.brake * 1.2f * vabs(eb) + G.steer * .3f * vmin(vabs(es), (vf)1.5f);
    r += G.grip * .5f * (vmin(hf[0] * .04f, (vf)1.f) + vmin(hf[1] * .04f, (vf)1.f)) - G.slip * (vmin(b.slip[0] * b.slip[0], (vf)1.f) + vmin(b.slip[1] * b.slip[1], (vf)1.f));
    r -= G.rate * rate * (1.f / NACT) + G.torque * tq * (1.f / NACT) + G.speed * sp * (.01f / NACT) + G.posture * po;
    vf want = sel((b.ref[2][2] > .03f) | ((b.ref[3][2] > .03f) & (b.ref[0][1] < .05f)), (vf)M.by, (vf)M.ty), dy = sim.p[footR].y - want; b.dy = dy;
    // and the ball of the foot belongs where the plate of this pedal should stand now (without this some runs hold the foot in front of the brake and never press it)
    { const vf *Q = sim.R[footR]; float e = M.fh[2] - .055f, hx = M.face[0] + M.fts * e, hz = M.face[2] + M.ftc * e; vi br = want > (vf)(.5f * (M.by + M.ty));
      vf th = sel(br, b.ref[0][2], b.ref[0][1]) * .436f, dx = sim.p[footR].x + Q[0] * .085f - Q[2] * .0354f - (M.px + hx + hz * th);
      r += G.foot * (.5f * vexp(-dy * dy * 1200.f - dx * dx * 500.f) + .5f - 4.f * vmin(vabs(dy), (vf).2f) - 3.f * vmin(vabs(dx), (vf).2f)); } r -= G.both * vmin(b.s.dq[1], b.s.dq[2]) * 4.f;
    vi off = ((hf[0] < 1.f) | (hf[1] < 1.f)) | (vabs(es) > 1.2f); b.lost = sel(off, b.lost + CDT, vmax(b.lost - CDT, (vf)0.f)); done = b.lost > .5f; for (int i = 0; i < M.nd; i += 7) done |= ((vi)b.s.q[i] & 0x7f800000) == 0x7f800000;
    r = sel(done, r - G.lost, r); r = sel(((vi)r & 0x7f800000) == 0x7f800000, (vf)0.f, r); rew = r; b.rew = r; out = b.t >= G.horizon - 1e-4f; out &= ~done;
    b.ret += r; b.len += 1.f; b.e2[0] += es * es; b.e2[1] += et * et; b.e2[2] += eb * eb;
  }
};
struct Stats { double ret, len, e2[3], eps, fails, steps, rew, slip; void clear() { zero(this, sizeof *this); } void add(const Stats &o) { for (size_t i = 0; i < sizeof(Stats) / 8; i++) ((double *)this)[i] += ((const double *)&o)[i]; } };
struct Hyper { float clip, vcoef, ent, gamma, lam; };
enum { BB = 16 };
struct Worker {
  Env *E; int nb, T, h1, h2; Block *B; Mlp pi, vn; int np, nparam;               // params: actor, critic, log std
  vf *obs, *actn, *logp, *val, *rew, *adv, *ret; vi *cut; int *perm; vf *sc; float *grad; Rng rng; Stats st; float ob_m[NOBS], ob_s[NOBS]; double os[NOBS], os2[NOBS], on; double kl, vl, cnt, as, as2, pl; vf *mu;
  static size_t need(int nb, int T, int h1, int h2) {
    Mlp p{NOBS, h1, h2, NACT}, v{NOBS, h1, h2, 1}; size_t n = nb, t = T, f = sizeof(vf); return nb * sizeof(Block) + f * (n * t * (NOBS + NACT + NACT + 6) + n * 2 + (size_t)BB * (NOBS + 3 * NACT + 8 + 6 * (h1 + h2))) + 4 * n * t + 4 * (size_t)(p.size() + v.size() + NACT) + 4096;
  }
  static int params(int h1, int h2) { Mlp p{NOBS, h1, h2, NACT}, v{NOBS, h1, h2, 1}; return p.size() + v.size() + NACT; }
  void init(Env *e, uint8_t *mem, int n, int t, int a, int b, uint32_t seed) {
    E = e; nb = n; T = t; h1 = a; h2 = b; pi = {NOBS, a, b, NACT}; vn = {NOBS, a, b, 1}; np = pi.size(); nparam = params(a, b); uint8_t *p = (uint8_t *)(((uintptr_t)mem + 63) & ~(uintptr_t)63);
    auto take = [&](size_t s) { uint8_t *r = p; p += (s + 63) & ~(size_t)63; return r; }; size_t f = sizeof(vf), nt = (size_t)n * t;
    B = (Block *)take(n * sizeof(Block)); obs = (vf *)take(f * nt * NOBS); actn = (vf *)take(f * nt * NACT); mu = (vf *)take(f * nt * NACT); logp = (vf *)take(f * nt); val = (vf *)take(f * (nt + n)); rew = (vf *)take(f * nt); adv = (vf *)take(f * nt); ret = (vf *)take(f * nt); cut = (vi *)take(f * nt); perm = (int *)take(4 * nt); sc = (vf *)take(f * BB * (NOBS + 3 * NACT + 8 + 6 * (a + b))); grad = (float *)take(4 * nparam);
    rng.seed(seed); for (int i = 0; i < n; i++) { zero(&B[i], sizeof(Block)); B[i].rng.seed(seed * 7919u + i * 104729u + 13u); E->reset(B[i], (vi)-1, true); E->refs(B[i]); } for (int i = 0; i < NOBS; i++) { ob_m[i] = 0; ob_s[i] = 1; } clearObs(); st.clear();
  }
  void clearObs() { zero(os, sizeof os); zero(os2, sizeof os2); on = 0; }
  void normal(Rng &r, vf *x, int n) { for (int i = 0; i < n; i += 2) { vf a, b; r.normal(a, b); x[i] = a; if (i + 1 < n) x[i + 1] = b; } }
  // policy and value for one block; o: raw observation, n: normalised copy
  __attribute__((always_inline)) inline void norm(const vf *o, vf *n) { for (int i = 0; i < NOBS; i++) n[i] = vclamp((o[i] - ob_m[i]) * ob_s[i], (vf)-6.f, (vf)6.f); }
  void collect(const float *P, float gamma) {                         // T steps with all robots; exploration noise from the log std at the end of P
    vf z1[512], a1[512], z2[512], a2[512], m[NACT], e[NACT], v; const float *ls = P + nparam - NACT; float sd[NACT], c0 = 0; for (int i = 0; i < NACT; i++) { sd[i] = sexp(ls[i]); c0 -= ls[i] + .918938533f; }
    for (int b = 0; b < nb; b++) { Block &K = B[b];
      for (int t = 0; t < T; t++) { size_t k = (size_t)b * T + t; vf *o = obs + k * NOBS, raw[NOBS]; E->observe(K, raw);
        for (int i = 0; i < NOBS; i++) { float s = 0, q = 0; for (int l = 0; l < W; l += 4) { s += raw[i][l]; q += raw[i][l] * raw[i][l]; } os[i] += s; os2[i] += q; } on += (W + 3) / 4;
        norm(raw, o); pi.forward(P, o, 1, z1, a1, z2, a2, m, 1); vn.forward(P + np, o, 1, z1, a1, z2, a2, &v, 1); normal(K.rng, e, NACT); vf lp = (vf)c0, *A = actn + k * NACT, *MU = mu + k * NACT; for (int i = 0; i < NACT; i++) { A[i] = m[i] + e[i] * sd[i]; MU[i] = m[i]; lp -= .5f * e[i] * e[i]; }
        logp[k] = lp; val[k + b] = v; vf r; vi d, x; E->step(K, A, r, d, x); st.rew += sum(r); st.steps += W; st.slip += sum(vabs(K.slip[0]) + vabs(K.slip[1])) * .5;
        r = r * (1.f - gamma); r = sel(x, r + gamma * v, r); rew[k] = r; vi en = d | x; cut[k] = en;
        if (any(en)) { for (int l = 0; l < W; l++) if (en[l]) { st.eps++; st.fails += d[l] != 0; st.ret += K.ret[l]; st.len += K.len[l]; for (int i = 0; i < 3; i++) st.e2[i] += K.e2[i][l]; } E->reset(K, en, false); E->refs(K); } }
      vf raw[NOBS], o[NOBS]; E->observe(K, raw); norm(raw, o); vn.forward(P + np, o, 1, z1, a1, z2, a2, &v, 1); val[(size_t)b * T + T + b] = v; }
  }
  static float sum(vf a) { float s = 0; for (int k = 0; k < W; k++) s += a[k]; return s; }
  void gae(float gamma, float lam) { as = as2 = 0; for (int b = 0; b < nb; b++) { vf g = (vf)0.f; for (int t = T - 1; t >= 0; t--) { size_t k = (size_t)b * T + t; vf nx = sel(cut[k], (vf)0.f, val[k + b + 1]), d = rew[k] + gamma * nx - val[k + b]; g = d + gamma * lam * sel(cut[k], (vf)0.f, g); adv[k] = g; ret[k] = g + val[k + b]; as += sum(g); as2 += sum(g * g); } } }
  void shuffle() { int n = nb * T; for (int i = 0; i < n; i++) perm[i] = i; for (int i = n - 1; i > 0; i--) { uint32_t r = rng.next()[0]; int j = (int)(((uint64_t)r * (i + 1)) >> 32), x = perm[i]; perm[i] = perm[j]; perm[j] = x; } }
  // adds the gradient of this worker's part of mini batch mb of nmb; am, asd: mean and deviation of the advantages over all workers; N: samples in the whole mini batch
  void gradient(const float *P, int mb, int nmb, float am, float asd, const Hyper &h, float N) {
    zero(grad, 4 * nparam); kl = vl = cnt = pl = 0; int n = nb * T, i0 = (int)((int64_t)n * mb / nmb), i1 = (int)((int64_t)n * (mb + 1) / nmb); const float *ls = P + nparam - NACT; float isd[NACT], c0 = 0; for (int i = 0; i < NACT; i++) { isd[i] = sexp(-ls[i]); c0 -= ls[i] + .918938533f; } vf gls[NACT]; for (int i = 0; i < NACT; i++) gls[i] = (vf)0.f; const float iN = 1.f / N;
    for (int s = i0; s < i1; s += BB) { int m = i1 - s < BB ? i1 - s : BB; vf *X = sc, *Y = X + BB * NOBS, *D = Y + BB * NACT, *z1 = D + BB * (NACT + 4), *a1 = z1 + BB * h1, *z2 = a1 + BB * h1, *a2 = z2 + BB * h2, *d1 = a2 + BB * h2, *d2 = d1 + BB * h1;
      for (int b = 0; b < m; b++) { const vf *o = obs + (size_t)perm[s + b] * NOBS; for (int i = 0; i < NOBS; i++) X[i * m + b] = o[i]; }
      pi.forward(P, X, m, z1, a1, z2, a2, Y, m);
      for (int b = 0; b < m; b++) { size_t k = perm[s + b]; const vf *A = actn + k * NACT, *MU = mu + k * NACT; vf lp = (vf)c0, q = (vf)0.f, e[NACT]; for (int i = 0; i < NACT; i++) { e[i] = (A[i] - Y[i * m + b]) * isd[i]; lp -= .5f * e[i] * e[i]; vf dm = (MU[i] - Y[i * m + b]) * isd[i]; q += .5f * dm * dm; }
        vf ad = (adv[k] - am) * asd, r = vexp(vclamp(lp - logp[k], (vf)-10.f, (vf)10.f)), u = r * ad, c = vclamp(r, (vf)(1.f - h.clip), (vf)(1.f + h.clip)) * ad; vf g = sel(u <= c, -u, (vf)0.f) * iN;    // d loss / d logp
        pl -= sum(vmin(u, c)) * iN; kl += sum(q); cnt += W; for (int i = 0; i < NACT; i++) { D[i * m + b] = g * e[i] * isd[i]; gls[i] += g * (e[i] * e[i] - 1.f); } }
      pi.backward(P, grad, X, m, z1, a1, z2, a2, D, d1, d2, m);
      vn.forward(P + np, X, m, z1, a1, z2, a2, Y, m); for (int b = 0; b < m; b++) { size_t k = perm[s + b]; vf d = Y[b] - ret[k]; vl += sum(d * d); D[b] = d * (2.f * h.vcoef * iN); } vn.backward(P + np, grad + np, X, m, z1, a1, z2, a2, D, d1, d2, m); }
    for (int i = 0; i < NACT; i++) grad[nparam - NACT + i] = sum(gls[i]) - h.ent * (cnt * iN);
  }
};
struct Adam { float *m, *v; int n; float b1p, b2p; void init(float *a, int k) { m = a; v = a + k; n = k; b1p = b2p = 1; zero(a, 8 * (size_t)k); }
  // actor [0, na) + log std (the last NACT) and critic are clipped apart
  void step(float *P, float *g, float lr, float maxn, int na) { double s = 0, sc = 0; int e = n - NACT; for (int i = 0; i < n; i++) (i < na || i >= e ? s : sc) += (double)g[i] * g[i]; float nn = ssqrt((float)s), nc = ssqrt((float)sc), c = nn > maxn ? maxn / nn : 1.f, cc = nc > maxn ? maxn / nc : 1.f; b1p *= .9f; b2p *= .999f; float a = lr * ssqrt(1 - b2p) / (1 - b1p); for (int i = 0; i < n; i++) { float x = g[i] * (i < na || i >= e ? c : cc); m[i] = .9f * m[i] + .1f * x; v[i] = .999f * v[i] + .001f * x * x; P[i] -= a * m[i] / (ssqrt(v[i]) + 1e-8f); } } };
static void initParams(float *P, int h1, int h2, float logstd, uint32_t seed) {
  Rng r; r.seed(seed); int q = 0; float *p = P; auto lay = [&](int o, int i, float g) { float s = g / ssqrt((float)i); for (int k = 0; k < o * i; k++) { vf a, b; r.normal(a, b); *p++ = a[0] * s; } for (int k = 0; k < o; k++) *p++ = 0; }; (void)q;
  lay(h1, NOBS, 1.2f); lay(h2, h1, 1.2f); lay(NACT, h2, .01f); lay(h1, NOBS, 1.2f); lay(h2, h1, 1.2f); lay(1, h2, .5f); for (int i = 0; i < NACT; i++) *p++ = logstd;
}
