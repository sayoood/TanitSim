// TanitGym engine, second model: a free robot (standing, walking, falling, sitting) and a piece of a car with one door. W robots at once.
//
// The method is the one of sim.h: every contact is a linear force law that is implicit in the next velocity and joins the link as a 6x6
// "contact inertia". New here:
//   - free base (three slides and a rotation in world axes, orientation as quaternion), so the robot can fall in every direction
//   - the whole body touches the world: spheres on the robot against boxes, capsules and the ground
//   - the door is the fourth device: its angle is an unknown of the same linear system, so a hand on the handle and the door move together
//   - latch, seal, friction and end stop of the door
//   - soft contacts between links of the robot (explicit springs: they do not change the pattern of the matrix)
#pragma once
#include "sim.h"
namespace car {
// Integration hall (compile with -DSERVICE): two more things that hands can move, the charging flap of the car (one angle) and the charging plug (a free body with six speeds).
// They are unknowns of the same linear system as the robot and the door. Nothing is glued to the hand: the plug is held by contact and friction alone.
#ifdef SERVICE
enum { NDEV = 11, NPRIM = 72 };
#else
enum { NDEV = 4, NPRIM = 40 };
#endif
enum { MB = 48, MD = 56, MS = 96, MR = 24, ND = NDEV, FLAP = 4, PLUG = 5, MP = NPRIM, MQ = 128, NG = 13 };      // devices: 0 wheel, 1 throttle, 2 brake, 3 door
// door check, as in every real car: a detent holds the door half open. Angle (52 degrees), depth of the well (J), half width (rad): at most 14 N m
static constexpr float CHECK_AT = .9076f, CHECK_E = 1.14f, CHECK_W = .07f;
struct Prim { int kind, door, grip; float c[3], h[3], R[9], r, kn, dn, mu, bound; };
// Charging: numbers from gym/model/charge_rig.py. Plug frame: origin in the middle of the grip, x points into the socket, z up. seat[0] holder of the station, seat[1] socket of the car: middle of the mouth, direction of insertion, up
struct Service { float hinge[3], axis[3], open, I, fric, pop, popK, press;      // flap: point and axis of the hinge (turns open with plus), largest angle, inertia, friction; it is pressed to open: springs out to the angle "pop"
  float tip[3], mass, Ip, depth, seat[2][9], pull[2], lat, wire[3], out[3], lift, wireK, wireD, len; };      // plug: middle of its front, mass, inertia, depth when it is in; force to pull it out of holder and socket; stiffness of the guide; cable: place on the plug, outlet of the station, share of the weight carried by the lift (N), stiffness, damping, free length
struct Model {
  int nb, nd, ns, np, nq, par[MB], axis[MB], sbody[MS], sgrp[MS], pa[MQ], pb[MQ];
  float Rf[MB][9], pf[MB][3], mass[MB], com[MB][3], inr[MB][6], arm[MD], kp[MD], kd[MD], tl[MD], lo[MD], hi[MD], vl[MD], spos[MS][3], srad[MS]; Prim prim[MP];
  float hinge[2], dI, dMax, dVisc, dFric, dSeal, dSealAt, latchF, latchK, latchD, armAt, lockAt, wc[3], easy[3], wtilt, wR, wr, wI, wk, wd, wf;
  float px, pz, ty, by, face[3], ftilt, fh[3], pI, pmax, tk, tref, td, tf, bk, bref, bd, bf, gx, gz, restp[3], restn[3];
  int depth[MD], chain[MD][MR], dmask[MD]; bool rid[MB]; float wa[3], ftc, fts, total;
  Service S;
  int gfirst[NG], gcount[NG], gbody[NG]; float gc[NG][3], gr[NG];           // groups of spheres: body and bounding sphere (only when one body carries the group, otherwise gbody = -1)
  static bool reach(int g) { return g < 2 || g > 10; }      // hands and forearms can touch flap and plug
  bool load(const uint8_t *p) {
    const int32_t *h = (const int32_t *)p; if (h[0] != 0x31434754) return false; const int32_t *I = h + 3; const float *F = (const float *)(I + h[1]), *Fe = F + h[2];
    nb = *I++; nd = *I++; ns = *I++; np = *I++; nq = *I++; if (nb > MB || nd > MD || ns > MS || np > MP || nq > MQ) return false;
    for (int i = 0; i < nb; i++) par[i] = *I++; for (int i = 0; i < nb; i++) axis[i] = *I++; for (int i = 0; i < ns; i++) sbody[i] = *I++; for (int i = 0; i < ns; i++) sgrp[i] = *I++;
    for (int i = 0; i < np; i++) prim[i].kind = *I++; for (int i = 0; i < np; i++) prim[i].door = *I++; for (int i = 0; i < np; i++) prim[i].grip = *I++; for (int i = 0; i < nq; i++) { pa[i] = *I++; pb[i] = *I++; }
    auto g = [&](float *d, int n) { for (int i = 0; i < n; i++) d[i] = *F++; };
    g(Rf[0], 9 * nb); g(pf[0], 3 * nb); g(mass, nb); g(com[0], 3 * nb); g(inr[0], 6 * nb); g(arm, nd); g(kp, nd); g(kd, nd); g(tl, nd); g(lo, nd); g(hi, nd); g(vl, nd); g(spos[0], 3 * ns); g(srad, ns);
    for (int i = 0; i < np; i++) { Prim &q = prim[i]; g(q.c, 3); g(q.h, 3); g(q.R, 9); g(&q.r, 4); q.bound = q.kind ? ssqrt(q.h[0] * q.h[0] + q.h[1] * q.h[1] + q.h[2] * q.h[2]) + q.r : 1e9f; }
    g(hinge, 13); g(wc, 3); g(easy, 3); g(&wtilt, 7); g(&px, 4); g(face, 3); g(&ftilt, 1); g(fh, 3); g(&pI, 12); g(restp, 3); g(restn, 3); zero(&S, sizeof S); if (ND > 4 && Fe - F >= (long)(sizeof(Service) / 4)) g((float *)&S, sizeof(Service) / 4);
    vf s, c; vsincos((vf)wtilt, s, c); wa[0] = c[0]; wa[1] = 0; wa[2] = -s[0]; vsincos((vf)ftilt, s, c); fts = s[0]; ftc = c[0];
    for (int j = 0; j < nd; j++) { int n = 0, t[MR]; if (j < 6) for (int k = j; k >= 0; k--) t[n++] = k; else { for (int b = j - 5; b > 0; b = par[b]) t[n++] = b + 5; for (int k = 5; k >= 0; k--) t[n++] = k; } depth[j] = n; for (int k = 0; k < n; k++) chain[j][k] = t[n - 1 - k]; dmask[j] = 0; }
    // devices a link can touch: hands the wheel, right foot the pedals, everything the door
    for (int s = 0; s < ns; s++) for (int b = sbody[s]; b >= 0; b = par[b]) { int m = 8 | 1 | (sgrp[s] == 3 ? 6 : 0) | (ND > 4 && reach(sgrp[s]) ? ((1 << ND) - 1) & ~15 : 0); if (b) dmask[b + 5] |= m; else for (int k = 0; k < 6; k++) dmask[k] |= m; }
    total = 0; for (int b = 0; b < nb; b++) { total += mass[b]; rid[b] = true; for (int k = 0; k < 9; k++) if (Rf[b][k] != (k % 4 ? 0.f : 1.f)) rid[b] = false; }
    for (int k = 0; k < NG; k++) gcount[k] = 0; for (int s = 0; s < ns; s++) { int k = sgrp[s]; if (!gcount[k]) gfirst[k] = s; gcount[k]++; }
    // hands: all spheres lie within 130 mm of a point in the palm; feet and shins: one body each
    for (int k = 0; k < NG; k++) { gbody[k] = sbody[gfirst[k]]; float c[3] = {0, 0, 0}, r = 0; bool one = true; int n = gcount[k]; for (int i = 0; i < n; i++) { int s = gfirst[k] + i; one &= sbody[s] == gbody[k]; for (int d = 0; d < 3; d++) c[d] += spos[s][d] / n; }
      if (k < 2) { c[0] = .115f; c[1] = 0; c[2] = 0; r = .135f; one = true; } else for (int i = 0; i < n; i++) { int s = gfirst[k] + i; float x = 0; for (int d = 0; d < 3; d++) x += (spos[s][d] - c[d]) * (spos[s][d] - c[d]); x = ssqrt(x) + srad[s]; if (x > r) r = x; }
      if (!one) gbody[k] = -1; for (int d = 0; d < 3; d++) gc[k][d] = c[d]; gr[k] = r; }
    return true;
  }
};
struct State { vf p[3], Q[4], q[MD], v[MD], dq[ND], dv[ND]; vi latched, armed;
#ifdef SERVICE
  vf pp[3], pQ[4]; vi in, fixed, shut, ready, free; vf depth;      // plug: place and turn, in: 0 nowhere, 1 in the holder, 2 in the socket (being pushed in or all the way), fixed: locked at full depth, free: the lock may open; flap: shut, ready to be pressed open
#endif
};      // p, Q (w x y z): pelvis; q[6..]: joints; v[0..2] velocity of the pelvis, v[3..5] turning rate, both in world axes
struct Ctrl { vf target[MD]; vf mu = (vf)1.f, fric = (vf)1.f, easy = (vf)1.f, ffb = (vf)0.f, pk = (vf)1.f; V3 push = {(vf)0.f, (vf)0.f, (vf)0.f};
#ifdef SERVICE
  vi serve = {};      // robots that are in the service part. The plug of the others hangs still in its holder
#endif
};      // mu: friction of soles and hands, fric: friction of the door, easy: 1 = wheel in the entry position, push: force on the chest
struct Touch { vf foot[2], hand[2], rim[2], pull[2], seat, sole[2], ground, hard, self, power, pedal[ND];
#ifdef SERVICE
  vf plug[2], flap, press, guide, face, screen;      // force of each hand on the plug, on the flap, pressing the flap inwards, sideways force in holder or socket, plug against the face beside the hole, a hand on the display
#endif
};   // foot: load on ground or floor; hand: force between hand and door or rim of the wheel; rim: only the rim; pull: force on outer and inner handle, outward; seat: load on the seat; ground: load of everything but the soles on the ground; hard: load of head, trunk and legs on hard parts of the car

struct Sim {
  const Model *m; float h;
  vf R[MB][9]; V3 p[MB], vw[MB], vv[MB], aw[MB], av[MB], Sa[MD], Sl[MD], fw[MB], fv[MB]; K6 K[MB]; V3 dW[MB][ND], dV[MB][ND]; vf L[MD][MR], Ld[MD][ND], rhs[MD], Dd[ND][ND], drhs[ND], tau[MD]; V3 sc[MS];

  static void rot(const vf *q, vf *R) { vf w = q[0], x = q[1], y = q[2], z = q[3]; R[0] = 1.f - 2.f * (y * y + z * z); R[1] = 2.f * (x * y - w * z); R[2] = 2.f * (x * z + w * y); R[3] = 2.f * (x * y + w * z); R[4] = 1.f - 2.f * (x * x + z * z); R[5] = 2.f * (y * z - w * x); R[6] = 2.f * (x * z - w * y); R[7] = 2.f * (y * z + w * x); R[8] = 1.f - 2.f * (x * x + y * y); }
  void kinematics(const State &s) {
    const Model &M = *m; const vf z = (vf)0.f, o = (vf)1.f; rot(s.Q, R[0]); V3 pp = {s.p[0], s.p[1], s.p[2]}; p[0] = pp;
    V3 e[3] = {{o, z, z}, {z, o, z}, {z, z, o}}; for (int k = 0; k < 3; k++) { Sa[k] = {z, z, z}; Sl[k] = e[k]; Sa[3 + k] = e[k]; Sl[3 + k] = cross(pp, e[k]); }
    V3 v = {s.v[0], s.v[1], s.v[2]}, w = {s.v[3], s.v[4], s.v[5]}; vw[0] = w; vv[0] = v + cross(pp, w); aw[0] = {z, z, z}; av[0] = cross(v, w); av[0].z += 9.81f;
    for (int b = 1; b < M.nb; b++) {
      int f = M.par[b], ax = M.axis[b], d = b + 5; const vf *P = R[f]; const float *q = M.Rf[b], *o = M.pf[b]; vf *Q = R[b], T[9], sn, cs;
      if (M.rid[b]) for (int k = 0; k < 9; k++) T[k] = P[k]; else for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) T[3 * i + j] = P[3 * i] * q[j] + P[3 * i + 1] * q[3 + j] + P[3 * i + 2] * q[6 + j];
      p[b] = {p[f].x + P[0] * o[0] + P[1] * o[1] + P[2] * o[2], p[f].y + P[3] * o[0] + P[4] * o[1] + P[5] * o[2], p[f].z + P[6] * o[0] + P[7] * o[1] + P[8] * o[2]};
      vsincos(s.q[d], sn, cs); int u = (ax + 1) % 3, x = (ax + 2) % 3; for (int i = 0; i < 3; i++) { vf a = T[3 * i + u], c = T[3 * i + x]; Q[3 * i + ax] = T[3 * i + ax]; Q[3 * i + u] = a * cs + c * sn; Q[3 * i + x] = c * cs - a * sn; }
      V3 a = {T[ax], T[3 + ax], T[6 + ax]}, l = cross(p[b], a); Sa[d] = a; Sl[d] = l; vf qd = s.v[d];
      aw[b] = aw[f] + cross(vw[f], a) * qd; av[b] = av[f] + (cross(vw[f], l) + cross(vv[f], a)) * qd; vw[b] = vw[f] + a * qd; vv[b] = vv[f] + l * qd;
    }
  }
  V3 at(int b, const float *o) const { const vf *Q = R[b]; return {p[b].x + Q[0] * o[0] + Q[1] * o[1] + Q[2] * o[2], p[b].y + Q[3] * o[0] + Q[4] * o[1] + Q[5] * o[2], p[b].z + Q[6] * o[0] + Q[7] * o[1] + Q[8] * o[2]}; }
  V3 vel(int b, V3 c) const { return vv[b] + cross(vw[b], c); }
  INL void mulK(const K6 &K, V3 a, V3 l, V3 &fw, V3 &fv) {
    fw = {K.A[0] * a.x + K.A[3] * a.y + K.A[4] * a.z + K.B[0] * l.x + K.B[1] * l.y + K.B[2] * l.z, K.A[3] * a.x + K.A[1] * a.y + K.A[5] * a.z + K.B[3] * l.x + K.B[4] * l.y + K.B[5] * l.z, K.A[4] * a.x + K.A[5] * a.y + K.A[2] * a.z + K.B[6] * l.x + K.B[7] * l.y + K.B[8] * l.z};
    fv = {K.B[0] * a.x + K.B[3] * a.y + K.B[6] * a.z + K.C[0] * l.x + K.C[3] * l.y + K.C[4] * l.z, K.B[1] * a.x + K.B[4] * a.y + K.B[7] * a.z + K.C[3] * l.x + K.C[1] * l.y + K.C[5] * l.z, K.B[2] * a.x + K.B[5] * a.y + K.B[8] * a.z + K.C[4] * l.x + K.C[5] * l.y + K.C[2] * l.z};
  }
  void inertias() {
    const Model &M = *m; const vf z = (vf)0.f;
    for (int b = 0; b < M.nb; b++) {
      const vf *Q = R[b]; const float *I = M.inr[b]; float ms = M.mass[b]; V3 c0 = at(b, M.com[b]);
      vf T[9]; for (int i = 0; i < 3; i++) { const vf *r = Q + 3 * i; T[3 * i] = r[0] * I[0] + r[1] * I[3] + r[2] * I[4]; T[3 * i + 1] = r[0] * I[3] + r[1] * I[1] + r[2] * I[5]; T[3 * i + 2] = r[0] * I[4] + r[1] * I[5] + r[2] * I[2]; }
      auto e = [&](int i, int j) { return T[3 * i] * Q[3 * j] + T[3 * i + 1] * Q[3 * j + 1] + T[3 * i + 2] * Q[3 * j + 2]; };
      V3 mc = c0 * (vf)ms; K6 &k = K[b]; vf xx = mc.x * c0.x, yy = mc.y * c0.y, zz = mc.z * c0.z;
      k.A[0] = e(0, 0) + yy + zz; k.A[1] = e(1, 1) + xx + zz; k.A[2] = e(2, 2) + xx + yy; k.A[3] = e(0, 1) - mc.x * c0.y; k.A[4] = e(0, 2) - mc.x * c0.z; k.A[5] = e(1, 2) - mc.y * c0.z;
      k.B[0] = k.B[4] = k.B[8] = z; k.B[1] = -mc.z; k.B[2] = mc.y; k.B[3] = mc.z; k.B[5] = -mc.x; k.B[6] = -mc.y; k.B[7] = mc.x; k.C[0] = k.C[1] = k.C[2] = (vf)ms; k.C[3] = k.C[4] = k.C[5] = z;
      V3 w = vw[b], v = vv[b], al = aw[b], ac = av[b], H, G, a1, a2;
      H = V3{k.A[0] * w.x + k.A[3] * w.y + k.A[4] * w.z, k.A[3] * w.x + k.A[1] * w.y + k.A[5] * w.z, k.A[4] * w.x + k.A[5] * w.y + k.A[2] * w.z} + cross(mc, v); G = v * (vf)ms - cross(mc, w);
      a1 = V3{k.A[0] * al.x + k.A[3] * al.y + k.A[4] * al.z, k.A[3] * al.x + k.A[1] * al.y + k.A[5] * al.z, k.A[4] * al.x + k.A[5] * al.y + k.A[2] * al.z} + cross(mc, ac); a2 = ac * (vf)ms - cross(mc, al);
      fw[b] = (a1 + cross(w, H) + cross(v, G)) * (vf)-1.f; fv[b] = (a2 + cross(w, G)) * (vf)-1.f; for (int d = 0; d < ND; d++) dW[b][d] = dV[b][d] = {z, z, z};
    }
  }
  // contact of link b at point c, normal n (towards the link), depth pen; the surface moves with ud * (speed of device d), d < 0: fixed. Returns the force on the link
  __attribute__((always_inline)) inline V3 contact(int b, V3 c, V3 n, vf pen, vi on, vf kn, float dn, vf mu, int d, V3 ud, vf s, vf &fsum) {
    const vf hh = (vf)h, z = (vf)0.f; V3 rel = vel(b, c); if (d >= 0) rel = rel - (ND > 4 && d == PLUG ? ud : ud * s);      // for the plug ud is the speed of its surface
    vf vn = dot(rel, n), cn = h * kn + dn, fn = kn * pen - cn * vn; on &= (fn > 0.f); if (!any(on)) return {z, z, z};
    fn = sel(on, fn, z); cn = sel(on, cn, z); fsum += fn; V3 vt = rel - n * vn; vf sp = vsqrt(dot(vt, vt) + 9e-6f), ct = mu * fn / sp;
    V3 F = n * fn - vt * ct, Mo = cross(c, F); fw[b] = fw[b] + Mo; fv[b] = fv[b] + F;
    vf pm = hh * ct, pn = hh * (cn - ct); K6 &k = K[b]; V3 mc = c * pm, w = cross(c, n), wn = w * pn, nn = n * pn; vf xx = mc.x * c.x, yy = mc.y * c.y, zz = mc.z * c.z;
    k.A[0] += yy + zz + wn.x * w.x; k.A[1] += xx + zz + wn.y * w.y; k.A[2] += xx + yy + wn.z * w.z; k.A[3] += wn.x * w.y - mc.x * c.y; k.A[4] += wn.x * w.z - mc.x * c.z; k.A[5] += wn.y * w.z - mc.y * c.z;
    k.B[0] += wn.x * n.x; k.B[1] += wn.x * n.y - mc.z; k.B[2] += wn.x * n.z + mc.y; k.B[3] += wn.y * n.x + mc.z; k.B[4] += wn.y * n.y; k.B[5] += wn.y * n.z - mc.x; k.B[6] += wn.z * n.x - mc.y; k.B[7] += wn.z * n.y + mc.x; k.B[8] += wn.z * n.z;
    k.C[0] += pm + nn.x * n.x; k.C[1] += pm + nn.y * n.y; k.C[2] += pm + nn.z * n.z; k.C[3] += nn.x * n.y; k.C[4] += nn.x * n.z; k.C[5] += nn.y * n.z;
#ifdef SERVICE
    if (d == PLUG) { V3 r = c - pp_; V3 u[6]; axes(r, u); for (int k = 0; k < 6; k++) { V3 Du = u[k] * pm + n * (pn * dot(n, u[k])); dV[b][PLUG + k] = dV[b][PLUG + k] - Du; dW[b][PLUG + k] = dW[b][PLUG + k] - cross(c, Du); for (int j = 0; j <= k; j++) Dd[PLUG + k][PLUG + j] += dot(u[j], Du); drhs[PLUG + k] -= dot(u[k], F) * hh; } return F; }
#endif
    if (d >= 0) { V3 Du = ud * pm + n * (pn * dot(n, ud)); dV[b][d] = dV[b][d] - Du; dW[b][d] = dW[b][d] - cross(c, Du); Dd[d][d] += dot(ud, Du); drhs[d] -= dot(ud, F) * hh; }
    return F;
  }
#ifdef SERVICE
  V3 pp_; vf Rp[9];                                                            // place and axes of the plug at this moment
  static void axes(V3 r, V3 *u) { const vf z = (vf)0.f, o = (vf)1.f; u[0] = {o, z, z}; u[1] = {z, o, z}; u[2] = {z, z, o}; u[3] = {z, -r.z, r.y}; u[4] = {r.z, z, -r.x}; u[5] = {-r.y, r.x, z}; }      // speed of the point at r for each of the six speeds of the plug
  V3 onPlug(const float *o) const { return {pp_.x + Rp[0] * o[0] + Rp[1] * o[1] + Rp[2] * o[2], pp_.y + Rp[3] * o[0] + Rp[4] * o[1] + Rp[5] * o[2], pp_.z + Rp[6] * o[0] + Rp[7] * o[1] + Rp[8] * o[2]}; }
  static V3 plugSpeed(const State &s, V3 r) { return V3{s.dv[PLUG], s.dv[PLUG + 1], s.dv[PLUG + 2]} + cross(V3{s.dv[PLUG + 3], s.dv[PLUG + 4], s.dv[PLUG + 5]}, r); }
  // force F on the plug at the place r (from its middle) that grows with the speed there: across n with cl, along n with ca (both already contain the stiffness times the time step)
  void hold(V3 r, V3 F, vf cl, vf ca, V3 n) { const vf hh = (vf)h; V3 u[6]; axes(r, u); for (int k = 0; k < 6; k++) { V3 Cu = u[k] * cl + n * ((ca - cl) * dot(n, u[k])); for (int j = 0; j <= k; j++) Dd[PLUG + k][PLUG + j] += hh * dot(u[j], Cu); drhs[PLUG + k] += hh * dot(u[k], F); } }
  // Plug in the holder (0) or in the socket (1). Outside the hole its front meets the face. The hole has a bevel: within 5 mm and 9 degrees the plug finds its way in. Inside it is guided; at full depth it locks
  void mate(State &s, const Ctrl &u, Touch &t) {
    const Service &C = m->S; const vf z = (vf)0.f, hh = (vf)h; const V3 zero3 = {z, z, z};
    { // weight, cable: the lift carries most of its weight, the rest pulls softly towards the outlet
      V3 r = onPlug(C.wire) - pp_, e = v3(C.out) - (pp_ + r); vf L = vsqrt(dot(e, e) + 1e-9f); V3 q = e * (1.f / L); vf over = vmax(L - C.len, z); V3 v = plugSpeed(s, r); for (int k = 0; k < 3; k++) { Dd[PLUG + k][PLUG + k] += C.mass; Dd[PLUG + 3 + k][PLUG + 3 + k] += C.Ip; } drhs[PLUG + 2] -= hh * (C.mass * 9.81f); V3 F = q * (over * C.wireK) + V3{z, z, (vf)C.lift} - v * (vf)C.wireD; hold(r, F, (vf)C.wireD, (vf)C.wireD, q);
      V3 w = {s.dv[PLUG + 3], s.dv[PLUG + 4], s.dv[PLUG + 5]}; const float dr = .004f; for (int k = 0; k < 3; k++) Dd[PLUG + 3 + k][PLUG + 3 + k] += hh * dr; drhs[PLUG + 3] -= hh * dr * w.x; drhs[PLUG + 4] -= hh * dr * w.y; drhs[PLUG + 5] -= hh * dr * w.z; }
    { vf low = .03f - pp_.z; vi on = low > 0.f; if (any(on)) hold(zero3, {z, z, sel(on, 8e3f * low - (hh * 8e3f + 40.f) * s.dv[PLUG + 2], z)}, z, sel(on, hh * 8e3f + 40.f, z), {z, z, (vf)1.f}); }      // dropped: it lies on the floor
    V3 fwd = {Rp[0], Rp[3], Rp[6]}, up = {Rp[2], Rp[5], Rp[8]}, rt = onPlug(C.tip) - pp_, tp = pp_ + rt; vi was = s.in; s.depth = z; vi now = s.in;
    for (int k = 0; k < 2; k++) { const V3 a = v3(C.seat[k]), n = v3(C.seat[k] + 3), nu = v3(C.seat[k] + 6); V3 e = tp - a; vf d = dot(e, n); V3 l = e - n * d; vf l2 = dot(l, l); vi mine = was == k + 1; if (k && !any(mine | ((d > -.03f) & (l2 < .01f)))) continue; if (!k && !any(mine | ((d > -.03f) & (l2 < .01f)))) continue;
      vi enter = (was == 0) & (d > 0.f) & (d < .012f) & (l2 < 2.5e-5f) & (dot(fwd, n) > .9877f) & (dot(up, nu) > .9877f); if (k && ND > 4) enter &= s.dq[FLAP] > .9f; vi leave = mine & (d < -.002f) & ~s.fixed; now = enter ? (vi)(vi{} + (k + 1)) : leave ? (vi){} : now; vi in = mine | enter; vf v = z;
      if (any(in)) { const float kl = C.lat, dl = 25.f; vf g = vclamp(d * 50.f, (vf).05f, (vf)1.f); const V3 off[3] = {rt, rt - fwd * (vf)C.depth, rt + up * (vf).03f}; for (int q = 0; q < 3; q++) { V3 want = q == 0 ? n * d : q == 1 ? n * (d - C.depth) : n * d + nu * (vf).03f, x = pp_ + off[q] - a - want; x = x - n * dot(x, n); V3 vq = plugSpeed(s, off[q]); vq = vq - n * dot(vq, n); vf w = sel(in, q ? g : (vf)1.f, z), c = w * (hh * kl + dl); V3 F = x * (-kl * w) - vq * c; hold(off[q], F, c, z, n); if (!q) t.guide += vsqrt(dot(F, F)); }
        vf va = dot(plugSpeed(s, rt), n), fr = (vf)C.pull[k] * vclamp(d * (1.f / C.depth), (vf).25f, (vf)1.f), c = sel(in, fr / vmax(vabs(va), (vf).02f), z), f = -c * va, over = d - C.depth; vi end = in & ((over > 0.f) | s.fixed); const float ks = 2e4f, ds = 60.f; f += sel(end, -ks * over - (hh * ks + ds) * va, z); c += sel(end, (vf)(hf() * ks + ds), z); hold(rt, n * f, z, c, n);
        vi full = in & (d > C.depth - .002f) & ~s.free; s.fixed |= full; s.depth = sel(in, d, s.depth); }
      vi block = ~in & (d > 0.f) & (d < .04f) & (l2 < .0016f); if (any(block)) { vf va = dot(plugSpeed(s, rt), n), fn = vmax(2e4f * d + (hh * 2e4f + 60.f) * va, z); V3 vq = plugSpeed(s, rt); vq = vq - n * va; vf ct = .25f * fn / vsqrt(dot(vq, vq) + 1e-5f); fn = sel(block, fn, z); ct = sel(block, ct, z); hold(rt, n * -fn - vq * ct, ct, sel(block & (fn > 0.f), (vf)(hf() * 2e4f + 60.f), z), n); t.face += fn; } }
    s.fixed &= ~s.free; s.in = now;
  }
  float hf() const { return h; }
#endif
#ifdef SERVICE
  static bool served(const Ctrl &u) { return any(u.serve); }
#else
  static bool served(const Ctrl &) { return false; }
#endif
  // distance of point c (in the frame of the shape's owner) to the core of shape q: closest point and distance; for boxes also from inside
  INL void closest(const Prim &q, V3 c, V3 &n, vf &dist) {
    const float *R = q.R; const vf z = (vf)0.f; V3 e = {c.x - q.c[0], c.y - q.c[1], c.z - q.c[2]};
    if (q.kind == 2) { vf t = vclamp(e.x * R[2] + e.y * R[5] + e.z * R[8], (vf)-q.h[2], (vf)q.h[2]); V3 a = {e.x - t * R[2], e.y - t * R[5], e.z - t * R[8]}; dist = vsqrt(dot(a, a) + 1e-12f); n = a * (1.f / dist); return; }
    vf x = e.x * R[0] + e.y * R[3] + e.z * R[6], y = e.x * R[1] + e.y * R[4] + e.z * R[7], w = e.x * R[2] + e.y * R[5] + e.z * R[8];
    vf ax = vabs(x) - q.h[0], ay = vabs(y) - q.h[1], az = vabs(w) - q.h[2]; vf qx = vmax(ax, z), qy = vmax(ay, z), qz = vmax(az, z), dd = qx * qx + qy * qy + qz * qz; vi in = dd < 1e-10f; dist = vsqrt(dd + 1e-12f); vf id = 1.f / dist;
    vf nx = qx * id, ny = qy * id, nz = qz * id; if (any(in)) { vf mx = vmax(ax, vmax(ay, az)); vi ix = in & (ax >= mx), iy = in & ~ix & (ay >= mx), iz = in & ~ix & ~iy; nx = sel(in, sel(ix, (vf)1.f, z), nx); ny = sel(in, sel(iy, (vf)1.f, z), ny); nz = sel(in, sel(iz, (vf)1.f, z), nz); dist = sel(in, mx, dist); }
    nx = sel(x < 0.f, -nx, nx); ny = sel(y < 0.f, -ny, ny); nz = sel(w < 0.f, -nz, nz); n = {nx * R[0] + ny * R[1] + nz * R[2], nx * R[3] + ny * R[4] + nz * R[5], nx * R[6] + ny * R[7] + nz * R[8]};
  }
  void contacts(const State &s, const Ctrl &u, Touch &t) {
    const Model &M = *m; const vf z = (vf)0.f; zero(&t, sizeof t); vf ds, dc; vsincos(s.dq[3], ds, dc); const float hx = M.hinge[0], hy = M.hinge[1]; const V3 none = {z, z, z};
    for (int i = 0; i < M.ns; i++) sc[i] = at(M.sbody[i], M.spos[i]);
    auto toDoor = [&](V3 c) { vf x = c.x - hx, y = c.y - hy; return V3{x * dc - y * ds + hx, x * ds + y * dc + hy, c.z}; };      // turns by +angle: the door in its closed position
    auto fromDoor = [&](V3 n) { return V3{n.x * dc + n.y * ds, n.y * dc - n.x * ds, n.z}; };
    // shapes of the wheel (hub, spokes, paddles) live in the axes of the wheel: x along its axis, turned by its angle; those of the column only move with it
    vf ws, wq; vsincos(s.dq[0], ws, wq); const float ct = M.wa[0], st = -M.wa[2];
    vf ez = u.easy; V3 wa = v3(M.wa), wc = {M.wc[0] + ez * M.easy[0], M.wc[1] + ez * M.easy[1], M.wc[2] + ez * M.easy[2]};
    auto toWheel = [&](V3 c) { V3 e = c - wc; vf x = e.x * ct - e.z * st, y = e.x * st + e.z * ct; return V3{x, e.y * wq + y * ws, y * wq - e.y * ws}; };
    auto fromWheel = [&](V3 n) { vf y = n.y * wq - n.z * ws, x = n.y * ws + n.z * wq; return V3{n.x * ct + x * st, y, x * ct - n.x * st}; };
    const V3 wm = {ez * M.easy[0], ez * M.easy[1], ez * M.easy[2]}; auto into = [&](int f, V3 c) { return f == 0 ? c : f == 1 ? toDoor(c) : f == 2 ? toWheel(c) : c - wm; };
#ifdef SERVICE
    vf fs_, fc_; vsincos(s.dq[FLAP], fs_, fc_); const V3 fh = v3(M.S.hinge), fa = v3(M.S.axis); auto spin = [&](V3 e, vf sn) { return e * fc_ + cross(fa, e) * sn + fa * (dot(fa, e) * (1.f - fc_)); };      // turn about the hinge of the flap
    rot(s.pQ, Rp); pp_ = {s.pp[0], s.pp[1], s.pp[2]}; auto toPlug = [&](V3 c) { V3 e = c - pp_; return V3{Rp[0] * e.x + Rp[3] * e.y + Rp[6] * e.z, Rp[1] * e.x + Rp[4] * e.y + Rp[7] * e.z, Rp[2] * e.x + Rp[5] * e.y + Rp[8] * e.z}; }; auto fromPlug = [&](V3 n) { return V3{Rp[0] * n.x + Rp[1] * n.y + Rp[2] * n.z, Rp[3] * n.x + Rp[4] * n.y + Rp[5] * n.z, Rp[6] * n.x + Rp[7] * n.y + Rp[8] * n.z}; };
    auto place = [&](int f, V3 c) { return f < 4 ? into(f, c) : f == 4 ? fh + spin(c - fh, -fs_) : toPlug(c); }; enum { NF_ = 6 };
#else
    auto place = into; enum { NF_ = 4 };
#endif
    vf sf[2], cf[2]; V3 fc[2]; for (int k = 0; k < 2; k++) { vf a, b; vsincos(s.dq[1 + k], a, b); sf[k] = a * M.ftc + b * M.fts; cf[k] = b * M.ftc - a * M.fts; fc[k] = {M.px + b * M.face[0] + a * M.face[2], (vf)(k ? M.by : M.ty), M.pz - a * M.face[0] + b * M.face[2]}; }
    for (int g = 0; g < NG; g++) {
      const int f0 = M.gfirst[g], n0 = M.gcount[g]; const bool hand = g < 2, foot = g == 2 || g == 3; const bool near = hand || g == 4 || g == 5 || g == 6 || g == 7 || g > 10; V3 gcf[NF_]; float gr = M.gr[g]; bool one = M.gbody[g] >= 0; if (one) { V3 c = at(M.gbody[g], M.gc[g]); for (int f = 0; f < NF_; f++) gcf[f] = place(f, c); }      // near: parts that can reach the wheel
      { // ground
        const Prim &q = M.prim[0]; vf mu = q.mu * u.mu; for (int i = f0; i < f0 + n0; i++) { float r = M.srad[i]; V3 c = sc[i]; vf pen = r - c.z; vi on = pen > 0.f; if (!any(on)) continue; vf f = z; contact(M.sbody[i], {c.x, c.y, c.z - (r - .5f * pen)}, {z, z, (vf)1.f}, pen, on, (vf)q.kn, q.dn, mu, -1, none, z, f); if (foot) { t.foot[g - 2] += f; t.sole[g - 2] += f; } else t.ground += f; } }
      for (int k = 1; k < M.np; k++) { const Prim &q = M.prim[k]; if (q.door > 1 && !near) continue; if (ND > 4 && q.door > 3 && (!Model::reach(g) || !served(u))) continue;
        if (one) { V3 e = gcf[q.door]; e.x -= q.c[0]; e.y -= q.c[1]; e.z -= q.c[2]; float b = gr + q.bound; if (!any(dot(e, e) < b * b)) continue; V3 n; vf d; closest(q, gcf[q.door], n, d); if (!any(d < gr + q.r)) continue; }
        for (int i = f0; i < f0 + n0; i++) { V3 cw = sc[i], c = place(q.door, cw), n; vf d; if (!one) { V3 e = {c.x - q.c[0], c.y - q.c[1], c.z - q.c[2]}; float b = M.srad[i] + q.bound; if (!any(dot(e, e) < b * b)) continue; }
          closest(q, c, n, d); float r = M.srad[i]; vf pen = r + q.r - d; vi on = pen > 0.f; if (!any(on)) continue; if (q.door == 1) n = fromDoor(n); else if (q.door == 2) n = fromWheel(n); V3 cp = cw - n * (r - .5f * pen); vf f = z, mu = hand || foot ? q.mu * u.mu : (vf)q.mu;
          if (q.door == 2) contact(M.sbody[i], cp, n, pen, on, (vf)q.kn, q.dn, mu, 0, cross(wa, cp - wc), s.dv[0], f);
#ifdef SERVICE
          else if (q.door == 4) { n = spin(n, fs_); cp = cw - n * (r - .5f * pen); V3 F = contact(M.sbody[i], cp, n, pen, on, (vf)q.kn, q.dn, mu, FLAP, cross(fa, cp - fh), s.dv[FLAP], f); t.flap += f; if (hand) t.hand[g] += f; t.press += vmax(dot(cross(fa, cp - fh), F), z) * (1.f / .1f); }      // part of the force that turns the flap shut, at 10 cm from the hinge
          else if (q.door == 5) { n = fromPlug(n); cp = cw - n * (r - .5f * pen); contact(M.sbody[i], cp, n, pen, on, (vf)q.kn, q.dn, mu, PLUG, plugSpeed(s, cp - pp_), z, f); if (hand) { t.plug[g] += f; t.hand[g] += f; } }
          else if (q.door == 0 && q.grip == 3) { contact(M.sbody[i], cp, n, pen, on, (vf)q.kn, q.dn, mu, -1, none, z, f); if (hand) t.screen += f; }
#endif
          else if (q.door == 3) contact(M.sbody[i], cp, n, pen, on, (vf)q.kn, q.dn, mu, -1, none, z, f);
          else if (q.door) { V3 ud = {cp.y - hy, hx - cp.x, z}, F = contact(M.sbody[i], cp, n, pen, on, (vf)q.kn, q.dn, mu, 3, ud, s.dv[3], f); if (hand) t.hand[g] += f; else t.hard += f; if (q.grip && hand) t.pull[q.grip - 1] -= F.y * dc + F.x * ds; }      // outward part of the force on the door. Only a hand works the latch: a forearm that leaned on the inner handle kept the door unlocked
          else { contact(M.sbody[i], cp, n, pen, on, (vf)q.kn, q.dn, mu, -1, none, z, f); if (foot && (k == 1 || k == 2)) t.foot[g - 2] += f; else if (q.kn < 2e4f) t.seat += f; else if (!hand && k > 2) t.hard += f; } } }
      // rim of the wheel: hands, forearms and thighs
      if (near) for (int i = f0; i < f0 + n0; i++) { float r = M.srad[i], rr = M.wr + r; V3 c = sc[i], e = c - wc; vf x = dot(e, wa); V3 qv = e - wa * x; vf rho = vsqrt(dot(qv, qv) + 1e-12f), y = rho - M.wR, dd = x * x + y * y; vi on = dd < rr * rr; if (!any(on)) continue;
          vf ds = vsqrt(dd + 1e-12f), pen = rr - ds, ir = 1.f / rho, id = 1.f / ds; V3 er = qv * ir, n = wa * (x * id) + er * (y * id), cp = c - n * (r - .5f * pen), ud = cross(wa, cp - wc); vf f = z; contact(M.sbody[i], cp, n, pen, on, (vf)4e4f, 120.f, u.mu, 0, ud, s.dv[0], f); t.pedal[0] += f; if (hand) { t.hand[g] += f; t.rim[g] += f; } }
      if (g == 2) for (int i = f0; i < f0 + n0; i++) { float r = M.srad[i]; V3 c = sc[i], n = v3(M.restn), e = c - v3(M.restp); vf d = dot(e, n); V3 l = e - n * d; vf pen = r - d; vi on = (pen > 0.f) & (dot(l, l) < .0144f) & (pen < .05f); if (any(on)) { vf f = z; contact(M.sbody[i], c - n * (r - .5f * pen), n, pen, on, (vf)3e4f, 150.f, (vf).8f, -1, none, z, f); } }
      if (g == 3) for (int i = f0; i < f0 + n0; i++) for (int k = 0; k < 2; k++) { float r = M.srad[i]; V3 c = sc[i], e = c - fc[k]; vf lx = e.x * cf[k] - e.z * sf[k], lz = e.x * sf[k] + e.z * cf[k], ly = e.y;
          vf qx = lx - vclamp(lx, (vf)-M.fh[0], (vf)M.fh[0]), qy = ly - vclamp(ly, (vf)-M.fh[1], (vf)M.fh[1]), qz = lz - vclamp(lz, (vf)-M.fh[2], (vf)M.fh[2]), dd = qx * qx + qy * qy + qz * qz; vi on = dd < r * r; if (!any(on)) continue;
          vi in = dd < 1e-10f; vf dl = vsqrt(dd + 1e-12f), id = 1.f / dl, pen = sel(in, r + lx + M.fh[0], r - dl), nx = sel(in, (vf)-1.f, qx * id), ny = sel(in, z, qy * id), nz = sel(in, z, qz * id); V3 n = {nx * cf[k] + nz * sf[k], ny, nz * cf[k] - nx * sf[k]}, cp = c - n * (r - .5f * pen), ud = {cp.z - M.pz, z, M.px - cp.x};
          contact(M.sbody[i], cp, n, pen, on, (vf)3e4f, 150.f, (vf).8f, 1 + k, ud, s.dv[1 + k], t.pedal[1 + k]); }
    }
    // links of the robot against each other: explicit springs, no friction
    for (int k = 0; k < M.nq; k++) { int i = M.pa[k], j = M.pb[k], a = M.sbody[i], b = M.sbody[j]; V3 e = sc[i] - sc[j]; float rr = M.srad[i] + M.srad[j]; vf dd = dot(e, e); vi on = dd < rr * rr; if (!any(on)) continue; vf d = vsqrt(dd + 1e-9f), pen = rr - d; V3 n = e * (1.f / d), c = sc[j] + n * (M.srad[j] - .5f * pen); vf vn = dot(vel(a, c) - vel(b, c), n), f = sel(on, vclamp(6e3f * pen - 30.f * vn, z, (vf)250.f), z); V3 F = n * f, Mo = cross(c, F); fw[a] = fw[a] + Mo; fv[a] = fv[a] + F; fw[b] = fw[b] - Mo; fv[b] = fv[b] - F; t.self += f; }
    fw[15] = fw[15] + cross(p[15], u.push); fv[15] = fv[15] + u.push;
  }
  void step(State &s, const Ctrl &u, Touch &t) {
    const Model &M = *m; const int nd = M.nd, nb = M.nb; const float hf = h; const vf hh = (vf)hf, z = (vf)0.f;
    kinematics(s); inertias(); for (int i = 0; i < ND; i++) { drhs[i] = z; for (int j = 0; j < ND; j++) Dd[i][j] = z; } contacts(s, u, t);
#ifdef SERVICE
    if (any(u.serve)) mate(s, u, t); else for (int k = 0; k < 6; k++) Dd[PLUG + k][PLUG + k] += 1.f;
#endif
    for (int b = nb - 1; b > 0; b--) { int f = M.par[b]; K6 &k = K[f]; const K6 &c = K[b]; for (int i = 0; i < 6; i++) { k.A[i] += c.A[i]; k.C[i] += c.C[i]; } for (int i = 0; i < 9; i++) k.B[i] += c.B[i]; fw[f] = fw[f] + fw[b]; fv[f] = fv[f] + fv[b]; int dm = M.dmask[b + 5]; for (int d = 0; d < ND; d++) if (dm >> d & 1) { dW[f][d] = dW[f][d] + dW[b][d]; dV[f][d] = dV[f][d] + dV[b][d]; } }
    vf pw = z;
    for (int j = 0; j < nd; j++) {
      int b = j < 6 ? 0 : j - 5, n = M.depth[j]; V3 a = Sa[j], l = Sl[j], Fw, Fv; mulK(K[b], a, l, Fw, Fv); const int *ch = M.chain[j]; for (int k = 0; k < n; k++) { int i = ch[k]; L[j][k] = dot(Sa[i], Fw) + dot(Sl[i], Fv); }
      int dm = M.dmask[j]; for (int d = 0; d < ND; d++) if (dm >> d & 1) Ld[j][d] = dot(a, dW[b][d]) + dot(l, dV[b][d]); vf r = dot(a, fw[b]) + dot(l, fv[b]), dg = (vf)M.arm[j];
      if (j >= 6) { vf q = s.q[j], v = s.v[j]; float kp = M.kp[j], kd = M.kd[j], tl = M.tl[j]; vf tq = kp * (u.target[j] - q - hh * v) - kd * v, tm = tl * vclamp(2.f * (1.f - vabs(v) * (1.f / M.vl[j])), z, (vf)1.f); tm = sel(v * tq > 0.f, tm, (vf)tl);
        vi sat = vabs(tq) > tm; tq = vclamp(tq, -tm, tm); tau[j] = tq; r += tq; dg += sel(sat, z, (vf)(hf * (kd + hf * kp))); pw += vabs(tq * v);
        vf under = M.lo[j] - q, over = q - M.hi[j]; vi lu = under > 0.f, lv = over > 0.f; if (any(lu | lv)) { float kl = 20.f * kp + 20.f, dl = 2.f * kd; vf e = sel(lu, under, -over); vi on = lu | lv; r += sel(on, kl * (e - hh * v) - dl * v, z); dg += sel(on, (vf)(hf * (dl + hf * kl)), z); } }
      L[j][n - 1] += dg; rhs[j] = r * hh;
    }
    t.power = pw;
    { vf q = s.dq[0], v = s.dv[0], k = M.wk + u.ffb, d = M.wd + M.wf / vmax(vabs(v), (vf).05f) + u.ffb * .05f; Dd[0][0] += M.wI + hh * (d + hh * k); drhs[0] += hh * (-k * (q + hh * v) - d * v); }
    for (int i = 0; i < 2; i++) { vf k = (i ? M.bk : M.tk) * u.pk; float rf = i ? M.bref : M.tref, dm = i ? M.bd : M.td, fr = i ? M.bf : M.tf; vf q = s.dq[1 + i], v = s.dv[1 + i], d = dm + fr / vmax(vabs(v), (vf).05f), sn, cs; vsincos(q, sn, cs); vf r = -k * (q - rf + hh * v) - d * v + (M.gx * cs + M.gz * sn), g = M.pI + hh * (d + hf * k);
      vf un = -q, ov = q - M.pmax; vi lu = un > 0.f, on = lu | (ov > 0.f); const float kl = 1500.f, dl = 6.f; r += sel(on, kl * (sel(lu, un, -ov) - hh * v) - dl * v, z); g += sel(on, (vf)(hf * (dl + hf * kl)), z); Dd[1 + i][1 + i] += g; drhs[1 + i] += r * hh; }
    { // door: friction, seal, latch, end stop
      vf q = s.dq[3], v = s.dv[3], d = M.dVisc + M.dFric * u.fric / vmax(vabs(v), (vf).05f), r = -d * v, g = M.dI + hh * d, ck = (q - CHECK_AT) * (1.f / CHECK_W), ce = vexp(vclamp(-ck * ck, (vf)-20.f, z)) * u.fric; r -= ce * (ck * (2.f * CHECK_E / CHECK_W) + 4.f * v); g += ce * (hh * 4.f); vf se = M.dSealAt - q; vi on = (se > 0.f) & ~s.latched; r += sel(on, M.dSeal * (se - hh * v) - 1.f * v, z); g += sel(on, (vf)(hf * (1.f + hf * M.dSeal)), z);
      vf ov = q - M.dMax; on = (ov > 0.f) | (q < 0.f) | s.latched; vf e = sel(s.latched | (q < 0.f), -q, -ov), kl = sel(s.latched | (q < 0.f), (vf)M.latchK, (vf)900.f), dl = sel(s.latched | (q < 0.f), (vf)M.latchD, (vf)130.f); r += sel(on, kl * (e - hh * v) - dl * v, z); g += sel(on, hf * (dl + hf * kl), z); Dd[3][3] += g; drhs[3] += r * hh; }
#ifdef SERVICE
    { // charging flap: friction, spring that lifts it a little when it is not shut, end stop
      const Service &C = M.S; vf q = s.dq[FLAP], v = s.dv[FLAP], d = .01f + C.fric / vmax(vabs(v), (vf).1f), r = -d * v, g = C.I + hh * d; vi low = (q < C.pop) & ~s.shut; r += sel(low, C.popK * (C.pop - q - hh * v), z); g += sel(low, (vf)(hf * hf * C.popK), z); vf ov = q - C.open; vi on = (ov > 0.f) | (q < 0.f) | s.shut; vf e = sel(s.shut | (q < 0.f), -q, -ov); const float kl = 60.f, dl = .25f; r += sel(on, kl * (e - hh * v) - dl * v, z); g += sel(on, (vf)(hf * (dl + hf * kl)), z); Dd[FLAP][FLAP] += g; drhs[FLAP] += r * hh; }
#endif
    for (int j = nd - 1; j >= 0; j--) {
      const int n = M.depth[j] - 1, dm = M.dmask[j]; const int *ch = M.chain[j]; vf inv = 1.f / L[j][n], rj = rhs[j]; vf *Lj = L[j]; Lj[n] = inv;
      for (int k = n - 1; k >= 0; k--) { int i = ch[k]; vf l = Lj[k] * inv, *Li = L[i]; for (int q = 0; q <= k; q++) Li[q] -= l * Lj[q]; rhs[i] -= l * rj; for (int d = 0; d < ND; d++) if (dm >> d & 1) Ld[i][d] -= l * Ld[j][d]; }
      for (int d = 0; d < ND; d++) if (dm >> d & 1) { vf l = Ld[j][d] * inv; for (int e = 0; e <= d; e++) if (dm >> e & 1) Dd[d][e] -= l * Ld[j][e]; drhs[d] -= l * rj; }
    }
    vf dx[ND]; for (int i = ND - 1; i >= 0; i--) { vf iv = 1.f / Dd[i][i]; Dd[i][i] = iv; for (int j = i - 1; j >= 0; j--) { vf l = Dd[i][j] * iv; for (int k = 0; k <= j; k++) Dd[j][k] -= l * Dd[i][k]; drhs[j] -= l * drhs[i]; } }
    for (int i = 0; i < ND; i++) { vf r = drhs[i]; for (int k = 0; k < i; k++) r -= Dd[i][k] * dx[k]; dx[i] = r * Dd[i][i]; }
    for (int j = 0; j < nd; j++) { const int n = M.depth[j] - 1, dm = M.dmask[j]; const int *ch = M.chain[j]; vf r = rhs[j]; for (int k = 0; k < n; k++) r -= L[j][k] * rhs[ch[k]]; for (int d = 0; d < ND; d++) if (dm >> d & 1) r -= Ld[j][d] * dx[d]; rhs[j] = r * L[j][n]; }
    for (int j = 0; j < nd; j++) { vf v = vclamp(s.v[j] + rhs[j], (vf)-60.f, (vf)60.f); s.v[j] = v; if (j > 5) s.q[j] += hh * v; }
    for (int k = 0; k < 3; k++) s.p[k] += hh * s.v[k];
    { vf x = s.v[3], y = s.v[4], w = s.v[5], *q = s.Q, a = q[0], b = q[1], c = q[2], d = q[3]; const float k = .5f * hf; vf n0 = a - k * (x * b + y * c + w * d), n1 = b + k * (x * a + y * d - w * c), n2 = c + k * (y * a + w * b - x * d), n3 = d + k * (w * a + x * c - y * b), in = 1.f / vsqrt(n0 * n0 + n1 * n1 + n2 * n2 + n3 * n3); q[0] = n0 * in; q[1] = n1 * in; q[2] = n2 * in; q[3] = n3 * in; }
    for (int d = 0; d < ND; d++) { vf v = vclamp(s.dv[d] + dx[d], (vf)-60.f, (vf)60.f); s.dv[d] = v; s.dq[d] += hh * v; }
#ifdef SERVICE
    { vf *q = s.pQ, x = s.dv[PLUG + 3], y = s.dv[PLUG + 4], w = s.dv[PLUG + 5], a = q[0], b = q[1], c = q[2], d = q[3]; const float k = .5f * hf; for (int i = 0; i < 3; i++) s.pp[i] += hh * s.dv[PLUG + i]; vf n0 = a - k * (x * b + y * c + w * d), n1 = b + k * (x * a + y * d - w * c), n2 = c + k * (y * a + w * b - x * d), n3 = d + k * (w * a + x * c - y * b), in = 1.f / vsqrt(n0 * n0 + n1 * n1 + n2 * n2 + n3 * n3); q[0] = n0 * in; q[1] = n1 * in; q[2] = n2 * in; q[3] = n3 * in;
      // flap: pressed while it is shut, it is released and springs out; pushed home again, it locks and has to be let go before it can be pressed open
      vi let = s.shut & s.ready & (t.press > M.S.press); s.shut &= ~let; s.ready = (s.ready & ~let) | (s.shut & (t.press < 1.5f)) | (~s.shut & (s.dq[FLAP] > .8f * M.S.pop)); vi home = ~s.shut & s.ready & (s.dq[FLAP] < .012f); s.shut |= home; s.ready &= ~home; }
#endif
    // the latch opens electrically when a hand pulls at the outer handle or presses the inner one outwards; it locks when the armed door is closed. A hand that pulls the door shut does not keep the latch open, only one that works the handle
    vi open = s.latched & ((t.pull[0] > M.latchF) | (t.pull[1] > M.latchF)); s.latched &= ~open; s.armed |= (s.dq[3] > M.armAt) | (~s.latched & (s.dq[3] < M.lockAt) & (vmax(t.pull[0], t.pull[1]) < 3.f)); vi lock = s.armed & (s.dq[3] < M.lockAt); s.latched |= lock; s.armed &= ~lock;
  }
};
}
