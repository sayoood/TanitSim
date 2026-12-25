// TanitGym engine: articulated robot on a sprung seat, in contact with a steering wheel and two pedals. W robots at once.
//
// One step (all in world axes about the world origin, so nothing is transformed between bodies):
//   1 forward kinematics, velocities, bias accelerations
//   2 every contact becomes a linear force law  f = f0 - D v(next)  : stiffness, damping and friction enter D (implicit Euler)
//   3 D is a 6x6 "contact inertia" of the link it acts on. It is added to the link's rigid body inertia and travels with it through the
//     composite rigid body pass. So any number of contacts costs O(contacts), and the coupled system robot + wheel + pedals stays one
//     sparse symmetric matrix with the pattern of the kinematic tree plus three border columns
//   4 one sparse L'L factorisation, one solve, no iterations
// Stable at 5 ms with stiff contacts, because contact, friction, motor PD, springs and limits are all implicit.
#pragma once
#include "vec.h"
enum { MAXB = 48, MAXD = 56, MAXS = 64, MAXROW = 24, NDEV = 3 };      // devices: 0 wheel, 1 throttle, 2 brake
struct Model {
  int nb, nd, ns; int par[MAXB], axis[MAXB], sbody[MAXS], sgrp[MAXS];
  float Rf[MAXB][9], pf[MAXB][3], mass[MAXB], com[MAXB][3], inr[MAXB][6];
  float arm[MAXD], kp[MAXD], kd[MAXD], tl[MAXD], lo[MAXD], hi[MAXD], vl[MAXD], q0[MAXD], seatK[6], seatD[6], spos[MAXS][3], srad[MAXS];
  float wc[3], wtilt, wR, wr, wI, wk, wd, wf;
  float px, pz, ty, by, face[3], ftilt, fh[3];
  float pI, pmax, tk, tref, td, tf, bk, bref, bd, bf, gx, gz;
  float heelz, restp[3], restn[3], backp[3], backn[3], cushz, u0[MAXD];
  // derived
  int depth[MAXD], chain[MAXD][MAXROW], dmask[MAXD], body0[MAXB]; bool rid[MAXB]; float wa[3], ftc, fts;
  int sfirst[MAXB], scount[MAXB];
  bool load(const uint8_t *p) {
    const int32_t *h = (const int32_t *)p; if (h[0] != 0x314d4754) return false;
    const int32_t *I = h + 3; const float *F = (const float *)(I + h[1]);
    nb = *I++; nd = *I++; ns = *I++; if (nb > MAXB || nd > MAXD || ns > MAXS) return false;
    for (int i = 0; i < nb; i++) par[i] = *I++; for (int i = 0; i < nb; i++) axis[i] = *I++;
    for (int i = 0; i < ns; i++) sbody[i] = *I++; for (int i = 0; i < ns; i++) sgrp[i] = *I++;
    auto g = [&](float *d, int n) { for (int i = 0; i < n; i++) d[i] = *F++; };
    g(Rf[0], 9 * nb); g(pf[0], 3 * nb); g(mass, nb); g(com[0], 3 * nb); g(inr[0], 6 * nb);
    g(arm, nd); g(kp, nd); g(kd, nd); g(tl, nd); g(lo, nd); g(hi, nd); g(vl, nd); g(q0, nd); g(seatK, 6); g(seatD, 6); g(spos[0], 3 * ns); g(srad, ns);
    g(wc, 3); g(&wtilt, 7); g(&px, 4); g(face, 3); g(&ftilt, 1); g(fh, 3); g(&pI, 12); g(&heelz, 1); g(restp, 3); g(restn, 3); g(backp, 3); g(backn, 3); g(&cushz, 1); g(u0, nd);
    vf s, c; vsincos((vf)wtilt, s, c); wa[0] = c[0]; wa[1] = 0; wa[2] = -s[0]; vsincos((vf)ftilt, s, c); fts = s[0]; ftc = c[0];
    for (int j = 0; j < nd; j++) {                                      // chain of ancestor dofs, root first, itself last
      int n = 0, tmp[MAXROW];
      if (j < 6) for (int k = j; k >= 0; k--) tmp[n++] = k;
      else { for (int b = j - 5; b > 0; b = par[b]) tmp[n++] = b + 5; for (int k = 5; k >= 0; k--) tmp[n++] = k; }
      depth[j] = n; for (int k = 0; k < n; k++) chain[j][k] = tmp[n - 1 - k]; dmask[j] = 0;
    }
    for (int s = 0; s < ns; s++) if (sgrp[s] < 2 || sgrp[s] == 3) for (int b = sbody[s]; b >= 0; b = par[b]) { int m = sgrp[s] < 2 ? 1 : 6; if (b) dmask[b + 5] |= m; else for (int k = 0; k < 6; k++) dmask[k] |= m; }
    for (int b = 0; b < nb; b++) { rid[b] = true; for (int k = 0; k < 9; k++) if (Rf[b][k] != (k % 4 ? 0.f : 1.f)) rid[b] = false; scount[b] = 0; sfirst[b] = 0; }
    for (int s = 0; s < ns; s++) { if (!scount[sbody[s]]) sfirst[sbody[s]] = s; scount[sbody[s]]++; }
    return true;
  }
};
struct V3 { vf x, y, z; };
INL V3 operator+(V3 a, V3 b) { return {a.x + b.x, a.y + b.y, a.z + b.z}; }
INL V3 operator-(V3 a, V3 b) { return {a.x - b.x, a.y - b.y, a.z - b.z}; }
INL V3 operator*(V3 a, vf s) { return {a.x * s, a.y * s, a.z * s}; }
INL vf dot(V3 a, V3 b) { return a.x * b.x + a.y * b.y + a.z * b.z; }
INL V3 cross(V3 a, V3 b) { return {a.y * b.z - a.z * b.y, a.z * b.x - a.x * b.z, a.x * b.y - a.y * b.x}; }
INL V3 v3(const float *p) { return {(vf)p[0], (vf)p[1], (vf)p[2]}; }

struct State { vf q[MAXD], v[MAXD], dq[NDEV], dv[NDEV]; };
struct Ctrl { vf target[MAXD]; vf ffb = (vf)2.f, mu = (vf)1.f, cush = (vf)1.f, pk = (vf)1.f, dz = (vf)0.f; };   // joint targets of the motors, force feedback stiffness (Nm/rad), friction of the hands; variation: seat foam, pedal springs (factors), heel plate height (m)
struct Touch { vf hand[2], foot[NDEV], rim[2], heel, power; };         // normal forces (N): hands on the rim, foot on throttle / brake; rim: force weighted rim angle of each hand

// 6x6 symmetric operator on a twist (w, v): [A B; B' C]
struct K6 { vf A[6], B[9], C[6]; };                                      // A, C: xx yy zz xy xz yz
struct Sim {
  const Model *m; float h;
  // work space, one robot batch at a time
  vf R[MAXB][9]; V3 p[MAXB], vw[MAXB], vv[MAXB], aw[MAXB], av[MAXB], Sa[MAXD], Sl[MAXD], fw[MAXB], fv[MAXB]; K6 K[MAXB]; V3 bw[MAXB][2], bv[MAXB][2]; vf Bt[MAXB][6];
  vf L[MAXD][MAXROW], Ld[MAXD][NDEV], rhs[MAXD], Dd[NDEV][NDEV], drhs[NDEV]; vf tau[MAXD];
  V3 wB_w[MAXB][NDEV], wB_v[MAXB][NDEV];

  void kinematics(const State &s) {
    const Model &M = *m;
    // pelvis: three slides in the seat frame, then three hinges
    vf sn, cs; const float *r = M.Rf[0]; vf R0[9]; for (int k = 0; k < 9; k++) R0[k] = (vf)r[k];
    V3 pp = v3(M.pf[0]);
    for (int k = 0; k < 3; k++) { V3 a = {R0[k], R0[3 + k], R0[6 + k]}; pp = pp + a * s.q[k]; Sa[k] = {(vf)0.f, (vf)0.f, (vf)0.f}; Sl[k] = a; }
    for (int k = 0; k < 3; k++) {
      V3 a = {R0[k], R0[3 + k], R0[6 + k]}; Sa[3 + k] = a; Sl[3 + k] = cross(pp, a);
      vsincos(s.q[3 + k], sn, cs); int u = (k + 1) % 3, w = (k + 2) % 3;
      for (int i = 0; i < 3; i++) { vf x = R0[3 * i + u], y = R0[3 * i + w]; R0[3 * i + u] = x * cs + y * sn; R0[3 * i + w] = y * cs - x * sn; }
    }
    for (int k = 0; k < 9; k++) R[0][k] = R0[k]; p[0] = pp;
    V3 w = {(vf)0.f, (vf)0.f, (vf)0.f}, v = w, al = w, ac = {(vf)0.f, (vf)0.f, (vf)9.81f};
    for (int k = 0; k < 6; k++) {
      vf qd = s.v[k]; al = al + cross(w, Sa[k]) * qd; ac = ac + (cross(w, Sl[k]) + cross(v, Sa[k])) * qd;
      w = w + Sa[k] * qd; v = v + Sl[k] * qd;
    }
    vw[0] = w; vv[0] = v; aw[0] = al; av[0] = ac;
    for (int b = 1; b < M.nb; b++) {
      int f = M.par[b], ax = M.axis[b], d = b + 5; const vf *P = R[f]; const float *q = M.Rf[b], *o = M.pf[b]; vf *Q = R[b]; vf T[9];
      if (M.rid[b]) for (int k = 0; k < 9; k++) T[k] = P[k];
      else for (int i = 0; i < 3; i++) for (int j = 0; j < 3; j++) T[3 * i + j] = P[3 * i] * q[j] + P[3 * i + 1] * q[3 + j] + P[3 * i + 2] * q[6 + j];
      p[b] = {p[f].x + P[0] * o[0] + P[1] * o[1] + P[2] * o[2], p[f].y + P[3] * o[0] + P[4] * o[1] + P[5] * o[2], p[f].z + P[6] * o[0] + P[7] * o[1] + P[8] * o[2]};
      vsincos(s.q[d], sn, cs); int u = (ax + 1) % 3, x = (ax + 2) % 3;
      for (int i = 0; i < 3; i++) { vf a = T[3 * i + u], c = T[3 * i + x]; Q[3 * i + ax] = T[3 * i + ax]; Q[3 * i + u] = a * cs + c * sn; Q[3 * i + x] = c * cs - a * sn; }
      V3 a = {T[ax], T[3 + ax], T[6 + ax]}, l = cross(p[b], a); Sa[d] = a; Sl[d] = l; vf qd = s.v[d];
      aw[b] = aw[f] + cross(vw[f], a) * qd; av[b] = av[f] + (cross(vw[f], l) + cross(vv[f], a)) * qd;
      vw[b] = vw[f] + a * qd; vv[b] = vv[f] + l * qd;
    }
  }
  INL void mulK(const K6 &K, V3 a, V3 l, V3 &fw, V3 &fv) {
    fw = {K.A[0] * a.x + K.A[3] * a.y + K.A[4] * a.z + K.B[0] * l.x + K.B[1] * l.y + K.B[2] * l.z, K.A[3] * a.x + K.A[1] * a.y + K.A[5] * a.z + K.B[3] * l.x + K.B[4] * l.y + K.B[5] * l.z,
          K.A[4] * a.x + K.A[5] * a.y + K.A[2] * a.z + K.B[6] * l.x + K.B[7] * l.y + K.B[8] * l.z};
    fv = {K.B[0] * a.x + K.B[3] * a.y + K.B[6] * a.z + K.C[0] * l.x + K.C[3] * l.y + K.C[4] * l.z, K.B[1] * a.x + K.B[4] * a.y + K.B[7] * a.z + K.C[3] * l.x + K.C[1] * l.y + K.C[5] * l.z,
          K.B[2] * a.x + K.B[5] * a.y + K.B[8] * a.z + K.C[4] * l.x + K.C[5] * l.y + K.C[2] * l.z};
  }
  void inertias() {
    const Model &M = *m;
    for (int b = 0; b < M.nb; b++) {
      const vf *Q = R[b]; const float *I = M.inr[b], *c = M.com[b]; float ms = M.mass[b];
      V3 c0 = {p[b].x + Q[0] * c[0] + Q[1] * c[1] + Q[2] * c[2], p[b].y + Q[3] * c[0] + Q[4] * c[1] + Q[5] * c[2], p[b].z + Q[6] * c[0] + Q[7] * c[1] + Q[8] * c[2]};
      vf T[9]; for (int i = 0; i < 3; i++) { const vf *r = Q + 3 * i; T[3 * i] = r[0] * I[0] + r[1] * I[3] + r[2] * I[4]; T[3 * i + 1] = r[0] * I[3] + r[1] * I[1] + r[2] * I[5]; T[3 * i + 2] = r[0] * I[4] + r[1] * I[5] + r[2] * I[2]; }
      auto e = [&](int i, int j) { return T[3 * i] * Q[3 * j] + T[3 * i + 1] * Q[3 * j + 1] + T[3 * i + 2] * Q[3 * j + 2]; };
      V3 mc = c0 * (vf)ms; K6 &k = K[b]; vf xx = mc.x * c0.x, yy = mc.y * c0.y, zz = mc.z * c0.z, z = (vf)0.f;
      k.A[0] = e(0, 0) + yy + zz; k.A[1] = e(1, 1) + xx + zz; k.A[2] = e(2, 2) + xx + yy; k.A[3] = e(0, 1) - mc.x * c0.y; k.A[4] = e(0, 2) - mc.x * c0.z; k.A[5] = e(1, 2) - mc.y * c0.z;
      k.B[0] = k.B[4] = k.B[8] = z; k.B[1] = -mc.z; k.B[2] = mc.y; k.B[3] = mc.z; k.B[5] = -mc.x; k.B[6] = -mc.y; k.B[7] = mc.x;
      k.C[0] = k.C[1] = k.C[2] = (vf)ms; k.C[3] = k.C[4] = k.C[5] = z;
      V3 w = vw[b], v = vv[b], H, G, a1, a2;                            // momentum and bias force (minus: it moves to the right hand side)
      H = V3{k.A[0] * w.x + k.A[3] * w.y + k.A[4] * w.z, k.A[3] * w.x + k.A[1] * w.y + k.A[5] * w.z, k.A[4] * w.x + k.A[5] * w.y + k.A[2] * w.z} + cross(mc, v); G = v * (vf)ms - cross(mc, w);
      V3 al = aw[b], ac = av[b];
      a1 = V3{k.A[0] * al.x + k.A[3] * al.y + k.A[4] * al.z, k.A[3] * al.x + k.A[1] * al.y + k.A[5] * al.z, k.A[4] * al.x + k.A[5] * al.y + k.A[2] * al.z} + cross(mc, ac); a2 = ac * (vf)ms - cross(mc, al);
      fw[b] = (a1 + cross(w, H) + cross(v, G)) * (vf)-1.f; fv[b] = (a2 + cross(w, G)) * (vf)-1.f;
      for (int d = 0; d < NDEV; d++) wB_w[b][d] = wB_v[b][d] = {z, z, z};
    }
  }
  // contact of link b with a surface at point c, normal n (towards the link), depth pen; the surface moves with ud * s (device d) or is fixed (d < 0)
  __attribute__((always_inline)) inline void contact(int b, V3 c, V3 n, vf pen, vi on, vf kn, float dn, vf mu, int d, V3 ud, vf s, vf &fsum) {
    const vf hh = (vf)h; V3 rel = vv[b] + cross(vw[b], c); if (d >= 0) rel = rel - ud * s;
    vf vn = dot(rel, n), cn = h * kn + dn, fn = kn * pen - cn * vn; on &= (fn > 0.f); if (!any(on)) return;
    fn = sel(on, fn, (vf)0.f); cn = sel(on, cn, (vf)0.f); fsum += fn;
    V3 vt = rel - n * vn; vf sp = vsqrt(dot(vt, vt) + 9e-6f), ct = mu * fn / sp;                 // regularised Coulomb friction, creep limit 3 mm/s
    V3 F = n * fn - vt * ct; V3 Mo = cross(c, F); fw[b] = fw[b] + Mo; fv[b] = fv[b] + F;
    // D = ct 1 + (cn - ct) n n'   ->  h D as a point mass at c plus a rank one term
    vf pm = hh * ct, pn = hh * (cn - ct); K6 &k = K[b]; V3 mc = c * pm, w = cross(c, n), wn = w * pn, nn = n * pn;
    vf xx = mc.x * c.x, yy = mc.y * c.y, zz = mc.z * c.z;
    k.A[0] += yy + zz + wn.x * w.x; k.A[1] += xx + zz + wn.y * w.y; k.A[2] += xx + yy + wn.z * w.z; k.A[3] += wn.x * w.y - mc.x * c.y; k.A[4] += wn.x * w.z - mc.x * c.z; k.A[5] += wn.y * w.z - mc.y * c.z;
    k.B[0] += wn.x * n.x; k.B[1] += wn.x * n.y - mc.z; k.B[2] += wn.x * n.z + mc.y; k.B[3] += wn.y * n.x + mc.z; k.B[4] += wn.y * n.y; k.B[5] += wn.y * n.z - mc.x; k.B[6] += wn.z * n.x - mc.y; k.B[7] += wn.z * n.y + mc.x; k.B[8] += wn.z * n.z;
    k.C[0] += pm + nn.x * n.x; k.C[1] += pm + nn.y * n.y; k.C[2] += pm + nn.z * n.z; k.C[3] += nn.x * n.y; k.C[4] += nn.x * n.z; k.C[5] += nn.y * n.z;
    if (d >= 0) { V3 Du = ud * pm + n * (pn * dot(n, ud)); wB_v[b][d] = wB_v[b][d] - Du; wB_w[b][d] = wB_w[b][d] - cross(c, Du); Dd[d][d] += dot(ud, Du); drhs[d] -= dot(ud, F) * hh; }
  }
  void contacts(const State &s, const Ctrl &u, Touch &t) {
    const Model &M = *m; vf z = (vf)0.f; for (int i = 0; i < 2; i++) t.hand[i] = t.rim[i] = z; for (int i = 0; i < NDEV; i++) t.foot[i] = z; t.heel = z;
    V3 wa = v3(M.wa), wc = v3(M.wc); float rs = M.wr;
    vf sf[2], cf[2]; V3 fc[2]; for (int k = 0; k < 2; k++) { vf a, b; vsincos(s.dq[1 + k], a, b); sf[k] = a * M.ftc + b * M.fts; cf[k] = b * M.ftc - a * M.fts; fc[k] = {M.px + b * M.face[0] + a * M.face[2], (vf)(k ? M.by : M.ty), M.pz - a * M.face[0] + b * M.face[2]}; }
    for (int i = 0; i < M.ns; i++) {
      int b = M.sbody[i], g = M.sgrp[i]; const vf *Q = R[b]; const float *o = M.spos[i]; float r = M.srad[i];
      V3 c = {p[b].x + Q[0] * o[0] + Q[1] * o[1] + Q[2] * o[2], p[b].y + Q[3] * o[0] + Q[4] * o[1] + Q[5] * o[2], p[b].z + Q[6] * o[0] + Q[7] * o[1] + Q[8] * o[2]};
      if (g < 2) {                                                         // hand sphere against the torus of the rim
        V3 e = c - wc; vf x = dot(e, wa); V3 q = e - wa * x; vf rho = vsqrt(dot(q, q) + 1e-12f), y = rho - M.wR, dd = x * x + y * y; float rr = rs + r; vi on = dd < rr * rr; if (!any(on)) continue;
        vf ds = vsqrt(dd + 1e-12f), pen = rr - ds, ir = 1.f / rho, id = 1.f / ds; V3 er = q * ir, n = wa * (x * id) + er * (y * id), cp = c - n * (r - 0.5f * pen), ud = cross(wa, cp - wc); vf f0 = t.hand[g];
        contact(b, cp, n, pen, on, (vf)1.5e4f, 60.f, u.mu, 0, ud, s.dv[0], t.hand[g]);
        // rim angle of the touching sphere, measured from the hand's own side, positive towards +x rotation
        t.rim[g] += (t.hand[g] - f0) * (g ? -er.z : er.z);
      } else if (g == 4) { V3 n = v3(M.backn); vf pen = r - dot(c - v3(M.backp), n); vi on = pen > 0.f; if (any(on)) { vf f = z; contact(b, c - n * (r - 0.5f * pen), n, pen, on, (vf)2.0e4f, 300.f, (vf)0.5f, -1, n, z, f); } }
      else if (g == 5) { vf pen = r - (c.z - M.cushz); vi on = pen > 0.f; if (any(on)) { V3 n = {z, z, (vf)1.f}; vf f = z; contact(b, {c.x, c.y, c.z - (r - 0.5f * pen)}, n, pen, on, 6.0e3f * u.cush, 200.f, (vf)0.5f, -1, n, z, f); } }
      else {
        vf pen = r - (c.z - M.heelz - u.dz); vi on = pen > 0.f; if (any(on)) { V3 n = {z, z, (vf)1.f}; contact(b, {c.x, c.y, c.z - (r - 0.5f * pen)}, n, pen, on, (vf)3.0e4f, 150.f, (vf)0.8f, -1, n, z, t.heel); }
        if (g == 2) { V3 n = v3(M.restn); pen = r - dot(c - v3(M.restp), n); on = pen > 0.f; if (any(on)) { vf f = z; contact(b, c - n * (r - 0.5f * pen), n, pen, on, (vf)3.0e4f, 150.f, (vf)0.8f, -1, n, z, f); } }
        else for (int k = 0; k < 2; k++) {                                // pedal face: a box that swings about the pivot
          V3 e = c - fc[k]; vf lx = e.x * cf[k] - e.z * sf[k], lz = e.x * sf[k] + e.z * cf[k], ly = e.y;
          vf qx = lx - vclamp(lx, (vf)-M.fh[0], (vf)M.fh[0]), qy = ly - vclamp(ly, (vf)-M.fh[1], (vf)M.fh[1]), qz = lz - vclamp(lz, (vf)-M.fh[2], (vf)M.fh[2]), dd = qx * qx + qy * qy + qz * qz;
          vi on2 = dd < r * r; if (!any(on2)) continue;
          vi in = dd < 1e-10f; vf ds = vsqrt(dd + 1e-12f), id = 1.f / ds; pen = r - ds; vf nx = sel(in, (vf)-1.f, qx * id), ny = sel(in, z, qy * id), nz = sel(in, z, qz * id); pen = sel(in, r + lx + M.fh[0], pen);
          V3 n = {nx * cf[k] + nz * sf[k], ny, nz * cf[k] - nx * sf[k]}, cp = c - n * (r - 0.5f * pen), ud = {cp.z - M.pz, z, M.px - cp.x};
          contact(b, cp, n, pen, on2, (vf)3.0e4f, 150.f, (vf)0.8f, 1 + k, ud, s.dv[1 + k], t.foot[1 + k]);
        }
      }
    }
    for (int g = 0; g < 2; g++) t.rim[g] = t.rim[g] / vmax(t.hand[g], (vf)1.f);
  }
  void step(State &s, const Ctrl &u, Touch &t) {
    const Model &M = *m; const int nd = M.nd, nb = M.nb; const float hf = h; const vf hh = (vf)hf, z = (vf)0.f;
    kinematics(s); inertias();
    for (int i = 0; i < NDEV; i++) for (int j = 0; j < NDEV; j++) Dd[i][j] = z; for (int i = 0; i < NDEV; i++) drhs[i] = z;
    contacts(s, u, t);
    // composite pass
    for (int b = nb - 1; b > 0; b--) {
      int f = M.par[b]; K6 &k = K[f]; const K6 &c = K[b]; for (int i = 0; i < 6; i++) { k.A[i] += c.A[i]; k.C[i] += c.C[i]; } for (int i = 0; i < 9; i++) k.B[i] += c.B[i];
      fw[f] = fw[f] + fw[b]; fv[f] = fv[f] + fv[b]; int dm = M.dmask[b + 5];
      for (int d = 0; d < NDEV; d++) if (dm >> d & 1) { wB_w[f][d] = wB_w[f][d] + wB_w[b][d]; wB_v[f][d] = wB_v[f][d] + wB_v[b][d]; }
    }
    vf pw = z;
    for (int j = 0; j < nd; j++) {
      int b = j < 6 ? 0 : j - 5, n = M.depth[j]; V3 a = Sa[j], l = Sl[j], Fw, Fv; mulK(K[b], a, l, Fw, Fv);
      const int *ch = M.chain[j]; for (int k = 0; k < n; k++) { int i = ch[k]; L[j][k] = dot(Sa[i], Fw) + dot(Sl[i], Fv); }
      int dm = M.dmask[j]; for (int d = 0; d < NDEV; d++) if (dm >> d & 1) Ld[j][d] = dot(a, wB_w[b][d]) + dot(l, wB_v[b][d]);
      vf r = dot(a, fw[b]) + dot(l, fv[b]), q = s.q[j], v = s.v[j], dg = (vf)M.arm[j];
      if (j < 6) { r += -M.seatK[j] * (q + hh * v) - M.seatD[j] * v; dg += hf * (M.seatD[j] + hf * M.seatK[j]); }
      else {
        // motor: position servo with torque limit, implicit while it is not saturated; the limit falls towards the no-load speed
        float kp = M.kp[j], kd = M.kd[j], tl = M.tl[j]; vf tq = kp * (u.target[j] - q - hh * v) - kd * v, tm = tl * vclamp(2.f * (1.f - vabs(v) * (1.f / M.vl[j])), (vf)0.f, (vf)1.f); tm = sel(v * tq > 0.f, tm, (vf)tl);
        vi sat = vabs(tq) > tm; tq = vclamp(tq, -tm, tm); tau[j] = tq; r += tq; dg += sel(sat, z, (vf)(hf * (kd + hf * kp))); pw += vabs(tq * v);
        vf under = M.lo[j] - q, over = q - M.hi[j]; vi lu = under > 0.f, lv = over > 0.f; if (any(lu | lv)) { float kl = 20.f * kp + 20.f, dl = 2.f * kd; vf e = sel(lu, under, -over); vi on = lu | lv; r += sel(on, kl * (e - hh * v) - dl * v, z); dg += sel(on, (vf)(hf * (dl + hf * kl)), z); }
      }
      L[j][n - 1] += dg; rhs[j] = r * hh;
    }
    t.power = pw;
    { vf q = s.dq[0], v = s.dv[0], k = M.wk + u.ffb, d = M.wd + M.wf / vmax(vabs(v), (vf)0.05f) + u.ffb * 0.05f; Dd[0][0] += M.wI + hh * (d + hh * k); drhs[0] += hh * (-k * (q + hh * v) - d * v); }
    for (int i = 0; i < 2; i++) {
      vf k = (i ? M.bk : M.tk) * u.pk; float rf = i ? M.bref : M.tref, dm = i ? M.bd : M.td, fr = i ? M.bf : M.tf; vf q = s.dq[1 + i], v = s.dv[1 + i], d = dm + fr / vmax(vabs(v), (vf)0.05f), sn, cs; vsincos(q, sn, cs);
      vf r = -k * (q - rf + hh * v) - d * v + (M.gx * cs + M.gz * sn), g = M.pI + hh * (d + hf * k);   // the pedal's own weight: torque about +y is m g x
      vf un = -q, ov = q - M.pmax; vi lu = un > 0.f, on = lu | (ov > 0.f); const float kl = 1500.f, dl = 6.f; r += sel(on, kl * (sel(lu, un, -ov) - hh * v) - dl * v, z); g += sel(on, (vf)(hf * (dl + hf * kl)), z);
      Dd[1 + i][1 + i] += g; drhs[1 + i] += r * hh;
    }
    // sparse L'L: leaves first; the devices are the last to be eliminated
    for (int j = nd - 1; j >= 0; j--) {
      const int n = M.depth[j] - 1, dm = M.dmask[j]; const int *ch = M.chain[j]; vf inv = 1.f / L[j][n], rj = rhs[j]; vf *Lj = L[j]; Lj[n] = inv;
      for (int k = n - 1; k >= 0; k--) { int i = ch[k]; vf l = Lj[k] * inv, *Li = L[i]; for (int q = 0; q <= k; q++) Li[q] -= l * Lj[q]; rhs[i] -= l * rj; for (int d = 0; d < NDEV; d++) if (dm >> d & 1) Ld[i][d] -= l * Ld[j][d]; }
      for (int d = 0; d < NDEV; d++) if (dm >> d & 1) { vf l = Ld[j][d] * inv; for (int e = 0; e <= d; e++) if (dm >> e & 1) Dd[d][e] -= l * Ld[j][e]; drhs[d] -= l * rj; }
    }
    vf dx[NDEV];
    { vf i2 = 1.f / Dd[2][2], a = Dd[2][1] * i2, b = Dd[2][0] * i2; Dd[1][1] -= a * Dd[2][1]; Dd[1][0] -= a * Dd[2][0]; Dd[0][0] -= b * Dd[2][0]; drhs[1] -= a * drhs[2]; drhs[0] -= b * drhs[2];
      vf i1 = 1.f / Dd[1][1], c = Dd[1][0] * i1; Dd[0][0] -= c * Dd[1][0]; drhs[0] -= c * drhs[1];
      dx[0] = drhs[0] / Dd[0][0]; dx[1] = (drhs[1] - Dd[1][0] * dx[0]) * i1; dx[2] = (drhs[2] - Dd[2][0] * dx[0] - Dd[2][1] * dx[1]) * i2; }
    for (int j = 0; j < nd; j++) {
      const int n = M.depth[j] - 1, dm = M.dmask[j]; const int *ch = M.chain[j]; vf r = rhs[j]; for (int k = 0; k < n; k++) r -= L[j][k] * rhs[ch[k]]; for (int d = 0; d < NDEV; d++) if (dm >> d & 1) r -= Ld[j][d] * dx[d];
      rhs[j] = r * L[j][n];
    }
    for (int j = 0; j < nd; j++) { vf v = vclamp(s.v[j] + rhs[j], (vf)-60.f, (vf)60.f); s.v[j] = v; s.q[j] += hh * v; }
    for (int d = 0; d < NDEV; d++) { vf v = vclamp(s.dv[d] + dx[d], (vf)-60.f, (vf)60.f); s.dv[d] = v; s.dq[d] += hh * v; }
  }
};
