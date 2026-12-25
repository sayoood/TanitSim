// Hall 4: the detector for the pictures of a robot's eye, computed on the processor. Same network as gym/eye/net.py; layout [channel][row][column], W columns per register.
#pragma once
#include "nn.h"
namespace eye {
enum { PW = 512, PH = 320, SW = 256, SH = 160, GW = 64, GH = 40, NO = 23, NK = 11, MOST = 48, DET = 16 };
struct Map { float *p; int c, h, w; float *at(int k) const { return p + (size_t)k * h * w; } };
INL vf lu(const float *p) { vf v; __builtin_memcpy(&v, p, sizeof v); return v; }
INL void su(float *p, vf v) { __builtin_memcpy(p, &v, sizeof v); }
struct Net {
  int c[5]; const float *w0, *w; float *mem, *cur, *line; size_t cap;
  static size_t weights(const int *c) { auto sep = [](size_t a, size_t b, size_t k) { return a * k * k + a + a * b + b; }; size_t a = c[0], b = c[1], d = c[2], e = c[3], f = c[4]; return a * 28 + sep(a + 2, b, 3) + sep(b, b, 3) + sep(b, d, 3) + 3 * sep(d, d, 3) + sep(d, e, 5) + 4 * sep(e, e, 5) + e * 5 + sep(e, f, 5) + 3 * sep(f, f, 5) + e * (f + 1) + sep(e, e, 5) + d * (e + 1) + 2 * sep(d, d, 3) + d * (d + 1) + NO * (d + 1); }
  static size_t need(const int *c) { return ((size_t)(c[0] + 2 + 3 + 2) * SW * SH + 4 * (size_t)c[1] * 128 * 80 + 14 * (size_t)c[2] * GW * GH + 14 * (size_t)c[3] * 32 * 20 + 10 * (size_t)c[4] * 160 + NO * GW * GH + 64 * 1024); }
  Map make(int c_, int h, int w_) { Map m{cur, c_, h, w_}; cur += ((size_t)c_ * h * w_ + 15) & ~(size_t)15; return m; }
  // every channel for itself, k x k, step 1 or 2, zeros around the picture
  void depth(const Map &x, const Map &y, int k, int st) {
    const float *q = w, *b = w + x.c * k * k; w = b + x.c; const int r = k / 2, n = x.w + 2 * r + 2 * W; float *z = line, *ev = line + n * (k + 1), *od = ev + (n + 16) * k; (void)z;
    static const float zero_[PW + 64] = {};
    for (int ch = 0; ch < x.c; ch++, q += k * k) { const float *s = x.at(ch); float *o = y.at(ch); const vf bb = (vf)b[ch];
      for (int i = 0; i < y.h; i++, o += y.w) { const float *row[5]; const float *e_[5], *o_[5];
        for (int j = 0; j < k; j++) { int yy = i * st + j - r; const float *src = yy < 0 || yy >= x.h ? nullptr : s + yy * x.w; if (st == 1) { float *t = line + j * n; if (src) { for (int a = 0; a < r; a++) t[a] = t[r + x.w + a] = 0; __builtin_memcpy(t + r, src, 4 * x.w); row[j] = t; } else row[j] = zero_; } else { float *e1 = ev + j * (n + 16), *o1 = od + j * (n + 16); int half = x.w / 2 + r + 2; if (src) { for (int a = 0; a < half; a++) { int p = 2 * a - r, p1 = p + 1; e1[a] = p >= 0 && p < x.w ? src[p] : 0; o1[a] = p1 >= 0 && p1 < x.w ? src[p1] : 0; } e_[j] = e1; o_[j] = o1; } else e_[j] = o_[j] = zero_; } }
        if (st == 1) for (int a = 0; a < y.w; a += W) { vf v = bb; const float *t = q; for (int j = 0; j < k; j++) for (int l = 0; l < k; l++) v += *t++ * lu(row[j] + a + l); su(o + a, v); }
        else for (int a = 0; a < y.w; a += W) { vf v = bb; const float *t = q; for (int j = 0; j < k; j++) for (int l = 0; l < k; l++) v += *t++ * lu((l & 1 ? o_[j] : e_[j]) + a + l / 2); su(o + a, v); } } } }
  // mixes the channels in every place. act: negative values become zero
  void mix(const Map &x, const Map &y, bool act_) { const float *q = w, *b = w + (size_t)x.c * y.c; w = b + y.c; const int n = x.h * x.w / W, T = 32; const vf *X = (const vf *)x.p; vf *Y = (vf *)y.p;
    for (int t = 0; t < n; t += T) { int m = n - t < T ? n - t : T; mul(q, x.c, 1, X + t, n, Y + t, n, y.c, x.c, m, false); for (int j = 0; j < y.c; j++) { vf *o = Y + (size_t)j * n + t; const vf bb = (vf)b[j]; if (act_) for (int i = 0; i < m; i++) o[i] = vmax(o[i] + bb, (vf)0.f); else for (int i = 0; i < m; i++) o[i] += bb; } } }
  void add(const Map &a, const Map &b) { vf *p = (vf *)a.p; const vf *q = (const vf *)b.p; for (size_t i = 0, n = (size_t)a.c * a.h * a.w / W; i < n; i++) p[i] += q[i]; }
  Map sep(const Map &x, int b, int k = 3, int st = 1) { Map o = make(b, x.h / st, x.w / st); float *keep = cur; Map d = make(x.c, x.h / st, x.w / st); depth(x, d, k, st); mix(d, o, true); if (b == x.c && st == 1) add(o, x); cur = keep; return o; }
  Map up(const Map &x) { Map o = make(x.c, x.h * 2, x.w * 2); for (int k = 0; k < x.c; k++) for (int i = 0; i < o.h; i++) { const float *s = x.at(k) + i / 2 * x.w; float *d = o.at(k) + i * o.w; for (int j = 0; j < o.w; j++) d[j] = s[j / 2]; } return o; }
  // img: 3 x 320 x 512, already 2 x - 0.9; old: 2 x 160 x 256, the same; know: 4 numbers. Answer: 23 x 40 x 64
  Map run(const float *img, const float *old, const float *know) {
    w = w0; cur = mem; Map x = make(c[0] + 2, SH, SW); { Map in{const_cast<float *>(img), 3, PH, PW}; const float *q = w, *b = w + c[0] * 27; w = b + c[0]; vf *X = (vf *)line; const int nb = SW / W; static float pad[3 * 3][PW + 4]; for (int i = 0; i < SH; i++) { for (int ch = 0; ch < 3; ch++) for (int j = 0; j < 3; j++) { int yy = 2 * i + j - 1; float *t = pad[ch * 3 + j]; if (yy < 0 || yy >= PH) { for (int a = 0; a < PW + 4; a++) t[a] = 0; } else { t[0] = 0; __builtin_memcpy(t + 1, in.at(ch) + yy * PW, 4 * PW); t[PW + 1] = t[PW + 2] = t[PW + 3] = 0; } for (int l = 0; l < 3; l++) { float *o = (float *)(X + (ch * 9 + j * 3 + l) * nb); for (int a = 0; a < SW; a++) o[a] = t[2 * a + l]; } }
        vf *Y = X + 27 * nb; mul(q, 27, 1, X, nb, Y, nb, c[0], 27, nb, false); for (int j = 0; j < c[0]; j++) { vf *o = (vf *)(x.at(j) + i * SW); for (int a = 0; a < nb; a++) o[a] = vmax(Y[j * nb + a] + b[j], (vf)0.f); } } __builtin_memcpy(x.at(c[0]), old, 4 * 2 * SW * SH); }
    x = sep(x, c[1], 3, 2); x = sep(x, c[1]); Map x8 = sep(x, c[2], 3, 2); for (int i = 0; i < 3; i++) x8 = sep(x8, c[2]); Map x16 = sep(x8, c[3], 5, 2); for (int i = 0; i < 4; i++) x16 = sep(x16, c[3], 5);
    for (int j = 0; j < c[3]; j++) { float s = w[c[3] * 4 + j]; for (int i = 0; i < 4; i++) s += w[j * 4 + i] * know[i]; vf *o = (vf *)x16.at(j); for (int i = 0; i < x16.h * x16.w / W; i++) o[i] += s; } w += c[3] * 5;
    Map x32 = sep(x16, c[4], 5, 2); for (int i = 0; i < 3; i++) x32 = sep(x32, c[4], 5); Map l = make(c[3], x32.h, x32.w); mix(x32, l, false); Map y = up(l); add(y, x16); y = sep(y, c[3], 5); l = make(c[2], y.h, y.w); mix(y, l, false); y = up(l); add(y, x8); y = sep(y, c[2]); y = sep(y, c[2]); l = make(c[2], y.h, y.w); mix(y, l, true); Map o = make(NO, GH, GW); mix(l, o, false); return o; }
  // the highest places of the map: [kind, chance, middle x, y, width, height (pixels), distance, its uncertainty (share), step to the true bearing, speed forward, left, its uncertainty, chance of brake light, of indicator]
  static int found(const Map &o, float *out, float least) {
    static float best[2][GH + 2][GW + 2]; static uint8_t kind[2][GH][GW]; for (int g = 0; g < 2; g++) for (int i = 0; i < GH + 2; i++) for (int j = 0; j < GW + 2; j++) best[g][i][j] = -99; for (int k = 0; k < NK; k++) { int g = k > 5; const float *p = o.at(k); for (int i = 0; i < GH; i++) for (int j = 0; j < GW; j++) if (p[i * GW + j] > best[g][i + 1][j + 1]) best[g][i + 1][j + 1] = p[i * GW + j], kind[g][i][j] = k; }
    int n = 0; float lim = slog(least / (1 - least)); auto sig = [](float v) { return 1 / (1 + sexp(-v)); };
    for (int g = 0; g < 2; g++) for (int i = 0; i < GH; i++) for (int j = 0; j < GW; j++) { float v = best[g][i + 1][j + 1]; if (v < lim) continue; bool top = true; for (int a = 0; a < 3 && top; a++) for (int b = 0; b < 3; b++) { float u = best[g][i + a][j + b]; if (u > v || (u == v && a * 3 + b < 4)) { top = false; break; } } if (!top) continue; int at = n; if (n == MOST) { at = 0; for (int q = 1; q < MOST; q++) if (out[q * DET + 1] < out[at * DET + 1]) at = q; if (out[at * DET + 1] > sig(v)) continue; } else n++;
      auto f = [&](int k) { return o.at(k)[i * GW + j]; }; float *r = out + at * DET; auto cl = [](float a, float lo, float hi) { return a < lo ? lo : a > hi ? hi : a; }; r[0] = kind[g][i][j]; r[1] = sig(v); r[2] = (j + f(11)) * 8; r[3] = (i + f(12)) * 8; r[4] = 16 * sexp(cl(f(13), -3, 4)); r[5] = 16 * sexp(cl(f(14), -3, 4)); r[6] = 20 * sexp(cl(f(15), -4, 3)); r[7] = sexp(cl(f(16), -6, 2)); r[8] = f(17) * .1f; r[9] = f(18) * 10; r[10] = f(19) * 10; r[11] = sexp(cl(f(20), -3, 4)); r[12] = sig(f(21)); r[13] = sig(f(22)); }
    return n; }
};
}
