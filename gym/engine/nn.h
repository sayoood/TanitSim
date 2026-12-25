// Small dense networks for many robots at once. Data layout [feature][block], one block = W robots, so physics and network share registers.
#pragma once
#include "vec.h"
// activation: x for x > 0, x / (1 - x) below: like ELU, but without exp
INL vf act(vf x) { return x > 0.f ? x : x / (1.f - x); }
INL vf dact(vf x) { vf r = 1.f / (1.f - x); return x > 0.f ? (vf)1.f : r * r; }

// Y[j][b] (+)= sum_i w[j * sj + i * si] X[i][b],  j < nj, i < ni, b < nb.  6 x 2 register block
template <int J, int B> __attribute__((always_inline)) inline void kern(const float *w, int sj, int si, const vf *X, int ldx, vf *Y, int ldy, int ni, bool add) {
  vf a[J][B]; for (int j = 0; j < J; j++) for (int b = 0; b < B; b++) a[j][b] = add ? Y[j * ldy + b] : (vf)0.f;
  for (int i = 0; i < ni; i++) { const vf *x = X + i * ldx; const float *q = w + i * si;
#pragma unroll
    for (int j = 0; j < J; j++) { vf c = (vf)q[j * sj];
#pragma unroll
      for (int b = 0; b < B; b++) a[j][b] += c * x[b]; } }
  for (int j = 0; j < J; j++) for (int b = 0; b < B; b++) Y[j * ldy + b] = a[j][b];
}
static void mul(const float *w, int sj, int si, const vf *X, int ldx, vf *Y, int ldy, int nj, int ni, int nb, bool add) {
  int j = 0;
  for (; j + 6 <= nj; j += 6) { int b = 0; for (; b + 2 <= nb; b += 2) kern<6, 2>(w + j * sj, sj, si, X + b, ldx, Y + j * ldy + b, ldy, ni, add); for (; b < nb; b++) kern<6, 1>(w + j * sj, sj, si, X + b, ldx, Y + j * ldy + b, ldy, ni, add); }
  for (; j < nj; j++) { int b = 0; for (; b + 2 <= nb; b += 2) kern<1, 2>(w + j * sj, sj, si, X + b, ldx, Y + j * ldy + b, ldy, ni, add); for (; b < nb; b++) kern<1, 1>(w + j * sj, sj, si, X + b, ldx, Y + j * ldy + b, ldy, ni, add); }
}
// G[j * ni + i] += sum_b D[j][b] . X[i][b]
static void outer(float *G, const vf *D, int ldd, const vf *X, int ldx, int nj, int ni, int nb) {
  int j = 0;
  auto sum = [](vf a) { float s = 0; for (int k = 0; k < W; k++) s += a[k]; return s; };
  for (; j + 4 <= nj; j += 4) { int i = 0;
    for (; i + 3 <= ni; i += 3) { vf a[4][3] = {}; for (int b = 0; b < nb; b++) {
#pragma unroll
        for (int p = 0; p < 4; p++) { vf d = D[(j + p) * ldd + b];
#pragma unroll
          for (int q = 0; q < 3; q++) a[p][q] += d * X[(i + q) * ldx + b]; } }
      for (int p = 0; p < 4; p++) for (int q = 0; q < 3; q++) G[(j + p) * ni + i + q] += sum(a[p][q]); }
    for (; i < ni; i++) { vf a[4] = {}; for (int b = 0; b < nb; b++) for (int p = 0; p < 4; p++) a[p] += D[(j + p) * ldd + b] * X[i * ldx + b]; for (int p = 0; p < 4; p++) G[(j + p) * ni + i] += sum(a[p]); } }
  for (; j < nj; j++) for (int i = 0; i < ni; i++) { vf a = (vf)0.f; for (int b = 0; b < nb; b++) a += D[j * ldd + b] * X[i * ldx + b]; G[j * ni + i] += sum(a); }
}
// A network that grows with its tasks (after the progressive networks of Rusu et al. 2016, inside one ordinary network). Every new skill gets its own units ("column") at the end of both layers.
// They may read everything that is already there; nothing old reads them; and they are multiplied by an input that is 1 only in tasks that want them. So the old skills stay the same to the last bit.
struct Columns { enum { MOST = 6 }; int n = 0, at1[MOST + 1], at2[MOST + 1], gate[MOST];      // column k (from 1): units at1[k-1]..at1[k]-1 of layer 1, at2[k-1]..at2[k]-1 of layer 2, its input gate[k-1]
  int own1(int j) const { int c = 0; while (c < n && j >= at1[c]) c++; return c; } int own2(int j) const { int c = 0; while (c < n && j >= at2[c]) c++; return c; } };
struct Mlp {                                                            // in -> h1 -> h2 -> out, parameters flat: W1 b1 W2 b2 W3 b3
  int in, h1, h2, out; const Columns *cols = nullptr;
  int size() const { return h1 * (in + 1) + h2 * (h1 + 1) + out * (h2 + 1); }
  // z1, z2: inputs of the activations, a1, a2: outputs (scratch, [h][nb])
  void forward(const float *p, const vf *X, int ldx, vf *z1, vf *a1, vf *z2, vf *a2, vf *Y, int nb) const {
    const float *q = p; mul(q, in, 1, X, ldx, z1, nb, h1, in, nb, false); q += h1 * in; for (int j = 0; j < h1; j++) for (int b = 0; b < nb; b++) { vf z = z1[j * nb + b] + q[j]; z1[j * nb + b] = z; a1[j * nb + b] = act(z); } q += h1;
    mul(q, h1, 1, a1, nb, z2, nb, h2, h1, nb, false); q += h2 * h1; for (int j = 0; j < h2; j++) for (int b = 0; b < nb; b++) { vf z = z2[j * nb + b] + q[j]; z2[j * nb + b] = z; a2[j * nb + b] = act(z); } q += h2; if (cols) for (int c = 0; c < cols->n; c++) for (int j = cols->at2[c]; j < cols->at2[c + 1]; j++) for (int b = 0; b < nb; b++) a2[j * nb + b] *= X[cols->gate[c] * ldx + b];
    mul(q, h2, 1, a2, nb, Y, nb, out, h2, nb, false); q += out * h2; for (int j = 0; j < out; j++) for (int b = 0; b < nb; b++) Y[j * nb + b] += q[j];
  }
  // dY: loss gradient at the output; adds to g; d1, d2 scratch
  void backward(const float *p, float *g, const vf *X, int ldx, const vf *z1, const vf *a1, const vf *z2, const vf *a2, const vf *dY, vf *d1, vf *d2, int nb) const {
    auto sum = [](vf a) { float s = 0; for (int k = 0; k < W; k++) s += a[k]; return s; };
    const float *w2 = p + h1 * (in + 1), *w3 = w2 + h2 * (h1 + 1); float *g2 = g + h1 * (in + 1), *g3 = g2 + h2 * (h1 + 1);
    outer(g3, dY, nb, a2, nb, out, h2, nb); for (int j = 0; j < out; j++) { vf s = (vf)0.f; for (int b = 0; b < nb; b++) s += dY[j * nb + b]; g3[out * h2 + j] += sum(s); }
    mul(w3, 1, h2, dY, nb, d2, nb, h2, out, nb, false); for (int j = 0; j < h2; j++) { vf s = (vf)0.f; for (int b = 0; b < nb; b++) { vf d = d2[j * nb + b] * dact(z2[j * nb + b]); if (cols && j >= cols->at2[0]) d *= X[cols->gate[cols->own2(j) - 1] * ldx + b]; d2[j * nb + b] = d; s += d; } g2[h2 * h1 + j] += sum(s); }
    outer(g2, d2, nb, a1, nb, h2, h1, nb);
    mul(w2, 1, h1, d2, nb, d1, nb, h1, h2, nb, false); for (int j = 0; j < h1; j++) { vf s = (vf)0.f; for (int b = 0; b < nb; b++) { vf d = d1[j * nb + b] * dact(z1[j * nb + b]); d1[j * nb + b] = d; s += d; } g[h1 * in + j] += sum(s); }
    outer(g, d1, nb, X, ldx, h1, in, nb);
  }
};
