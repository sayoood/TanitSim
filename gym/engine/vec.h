// TanitGym engine: W robots in one SIMD register. Own maths, no C library, so that the native build and the browser build share every line.
#pragma once
#include <stdint.h>
#include <stddef.h>
#ifndef W
#define W 8
#endif
#define INL static inline __attribute__((always_inline))
typedef float vf __attribute__((ext_vector_type(W)));
typedef int32_t vi __attribute__((ext_vector_type(W)));
typedef uint32_t vu __attribute__((ext_vector_type(W)));

INL vf sel(vi m, vf a, vf b) { return m ? a : b; }          // m: all bits set = true
INL vf vmin(vf a, vf b) { return a < b ? a : b; }
INL vf vmax(vf a, vf b) { return a > b ? a : b; }
INL vf vabs(vf a) { return (vf)((vi)a & 0x7fffffff); }
INL vf vclamp(vf a, vf lo, vf hi) { return vmin(vmax(a, lo), hi); }
INL vf vsqrt(vf a) { return __builtin_elementwise_sqrt(a); }
INL bool any(vi m) {
#if W == 8 && defined(__AVX2__)
  return __builtin_ia32_movmskps256((__attribute__((vector_size(32))) float)m) != 0;
#else
  return __builtin_reduce_or(m) != 0;
#endif
}
INL float hsum(vf a) { return __builtin_reduce_add((vi)a) * 0.f + [&] { float s = 0; for (int i = 0; i < W; i++) s += a[i]; return s; }(); }
INL vf vfloor(vf a) { return __builtin_elementwise_floor(a); }
INL vi toi(vf a) { return __builtin_convertvector(a, vi); }
INL vf tof(vi a) { return __builtin_convertvector(a, vf); }

// sine and cosine together, |x| below a few thousand, error about 1e-7
INL void vsincos(vf x, vf &s, vf &c) {
  vf k = vfloor(x * 0.636619772f + 0.5f); vi q = toi(k);
  vf r = ((x - k * 1.5703125f) - k * 4.837512969970703125e-4f) - k * 7.54978995489188216e-8f, z = r * r;
  vf ss = r + r * z * (-1.6666654611e-1f + z * (8.3321608736e-3f - z * 1.9515295891e-4f));
  vf cc = 1.f - 0.5f * z + z * z * (4.166664568298827e-2f + z * (-1.388731625493765e-3f + z * 2.443315711809948e-5f));
  vi sw = (q & 1) != 0;
  vf a = sw ? cc : ss, b = sw ? ss : cc;
  s = (vf)((vi)a ^ ((q & 2) << 30)); c = (vf)((vi)b ^ (((q + 1) & 2) << 30));
}
INL vf vexp(vf x) {
  x = vclamp(x, -87.f, 88.f);
  vf k = vfloor(x * 1.44269504088896341f + 0.5f), r = (x - k * 0.693359375f) + k * 2.12194440e-4f;
  vf p = 1.f + r * (1.f + r * (0.5f + r * (1.6666665459e-1f + r * (4.1665795894e-2f + r * (8.3334519073e-3f + r * 1.3981999507e-3f)))));
  return p * (vf)((toi(k) + 127) << 23);
}
INL vf vlog(vf x) {
  vi i = (vi)x; vi e = ((i >> 23) & 255) - 126; vf m = (vf)((i & 0x007fffff) | 0x3f000000);       // m in [0.5, 1)
  vi lo = m < 0.707106781f; e = lo ? e - 1 : e; m = (lo ? m + m : m) - 1.f;
  vf z = m * m, k = tof(e);
  vf p = m * z * (3.3333331174e-1f + m * (-2.4999993993e-1f + m * (2.0000714765e-1f + m * (-1.6668057665e-1f + m * (1.4249322787e-1f + m * (-1.2420140846e-1f + m * (1.1676998740e-1f + m * (-1.1514610310e-1f + m * 7.0376836292e-2f))))))));
  return m - 0.5f * z + p + k * 0.693147181f;
}
INL float sexp(float x) { return vexp((vf)x)[0]; }
INL float slog(float x) { return vlog((vf)x)[0]; }
INL float ssqrt(float x) { return __builtin_sqrtf(x); }

// xoshiro128++, one independent stream per lane
struct Rng {
  vu s[4];
  void seed(uint32_t v) { for (int k = 0; k < 4; k++) for (int i = 0; i < W; i++) { v += 0x9e3779b9u; uint32_t z = v; z = (z ^ (z >> 16)) * 0x85ebca6bu; z = (z ^ (z >> 13)) * 0xc2b2ae35u; s[k][i] = (z ^ (z >> 16)) | 1u; } for (int i = 0; i < 8; i++) next(); }
  INL vu rotl(vu x, int k) { return (x << k) | (x >> (32 - k)); }
  __attribute__((always_inline)) inline vu next() { vu r = rotl(s[0] + s[3], 7) + s[0], t = s[1] << 9; s[2] ^= s[0]; s[3] ^= s[1]; s[1] ^= s[2]; s[0] ^= s[3]; s[2] ^= t; s[3] = rotl(s[3], 11); return r; }
  __attribute__((always_inline)) inline vf uni() { return (vf)(vi)((next() >> 9) | 0x3f800000u) - 1.f; }         // [0, 1)
  __attribute__((always_inline)) inline vf range(float a, float b) { return a + (b - a) * uni(); }
  __attribute__((always_inline)) inline void normal(vf &a, vf &b) { vf r = vsqrt(-2.f * vlog(1.f - uni())), s, c; vsincos(6.283185307f * uni(), s, c); a = r * c; b = r * s; }
};
INL void zero(void *p, size_t n) { __builtin_memset(p, 0, n); }
