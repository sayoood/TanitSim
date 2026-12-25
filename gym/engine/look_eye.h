// Hall 4: how well the robot recognises road users in the picture of its eye. The numbers are those of the trained detector, measured on pictures it has never seen
// (gym/eye/measure.py writes this file). The fast training uses this model; in the hall and in the test with pictures the detector itself is used.
#pragma once
namespace look {
static constexpr float PXR = 366.f;                                            // pixels of the detector picture (512 wide) per radian in the middle
struct Eye { float half, steep, top, d0, d1, b, v0, v1, mix; };               // chance to find something: top / (1 + (half / pixels)^steep); error of the distance (share): d0 + d1 / pixels; of the direction in pixels: b; of the speed in m/s: v0 + v1 / pixels; share of wrong kinds
// measured on 6976 pictures with 17328 road users
static constexpr Eye EYES[4][2] = {      // rows: cars, vans, trucks, bicycles, motorcycles, people, ambulance; columns: seen directly, seen in a mirror
  {{6.326f, 3.359f, 0.9576f, 0.02346f, 0.9538f, 2.239f, 1.389f, 0.f, 0.03582f}, {5.424f, 2.225f, 0.879f, 0.1209f, 0.5425f, 2.172f, 1.626f, 0.9003f, 0.1683f}},
  {{4.211f, 2.408f, 0.9386f, 0.04498f, 0.4593f, 1.62f, 1.272f, 1.967f, 0.1433f}, {5.335f, 1.996f, 0.9626f, 0.1158f, 0.335f, 2.228f, 0.9729f, 0.f, 0.1857f}},
  {{6.413f, 2.124f, 0.7915f, 0.09756f, 0.f, 3.116f, 0.7808f, 0.f, 0.01743f}, {6.413f, 2.124f, 0.7915f, 0.09756f, 0.f, 3.116f, 0.7808f, 0.f, 0.01743f}},
  {{6.326f, 3.359f, 0.9576f, 0.02346f, 0.9538f, 2.239f, 1.389f, 0.f, 0.03582f}, {3.223f, 3.57f, 0.9299f, 0.152f, 0.f, 1.372f, 0.8474f, 8.449f, 0.2706f}}};
static constexpr Eye SIGNEYE = {1.784f, 3.947f, 0.9342f, 0, 0, 0, 0, 0, 0};
static constexpr float SKY[5][1] = {{1.f}, {0.9825f}, {1.122f}, {0.9561f}, {0.8201f}};      // day, dusk, night, rain, fog: things look smaller for the detector by this factor
static constexpr float GHOST = 0.05003f;                                           // chance per picture that it sees something that is not there
static constexpr float SECOND = 0.05001f;                                         // chance that it gives two answers for one thing
static constexpr float ACROSS[2] = {0.766f, 0.766f};                                   // share of the speed across the own direction that it finds: seen directly, in a mirror
// Errors last (gym/eye/lasting.py, 6,240 pictures of drives with the detector itself): what is overlooked now is mostly overlooked in the next picture too, and a wrong speed stays wrong for seconds.
// Agreement of two pictures 0.1, 0.5 and 1.2 s apart: found or not .72, .55, .39; distance .69, .48, .33; speed .93, .85, .77. Each error is a slow part that belongs to the road user, and a part that is new in every picture.
struct Slow { float keep, slow; };                                               // how much of the slow part is left after 0.1 s; its share (the rest is new every time)
static constexpr Slow MISS = {.967f, .975f}, FAR_ = {.93f, .85f}, FAST = {.985f, .949f};
static constexpr float RUN = 1.9f, LONG = .12f;                                  // an invention stays for so many pictures on average; share of those that stay long
// so the memory must not take ten pictures for ten pieces of evidence: this share of the reported error always stays in its doubt (place, speed) ...
static constexpr float DOUBT = .4f, DOUBTV = .1f;
static constexpr int PATIENCE[3] = {2, 8, 15};                                   // ... and somebody in plain view may be overlooked in so many pictures before the robot gives them up (seen fewer than 3 times, fewer than 9 times, often)
static constexpr float AGAIN = 2;                                                 // the detector's speed counts fully only at the first sight, then less with every picture: the memory takes the speed from the movement of the places
static constexpr float SIDE0 = .12f, SIDE1 = .008f;                              // the direction to somebody is known much better than the distance: error across the line of sight in metres, and per metre of distance
static constexpr float AGIL = .3f;                                               // how much a speed may change by itself in 0.1 s
inline float ERRORS = 1;                                                        // 0: everything in view is found and measured exactly (only for comparisons)
inline const Eye &eyeOf(int kind, int view) { return EYES[kind == 4 ? 2 : kind == 3 || kind == 5 ? 1 : kind == 6 ? 3 : 0][view > 0]; }
inline float powi(float x, float y) { return sexp(y * slog(x)); }
inline float hitRate(const Eye &e, float px, float seen) { if (seen < .3f || px < .8f) return 0; if (!ERRORS) return px > e.half ? 1.f : 0.f; return e.top * (seen < .5f ? .7f : 1.f) / (1 + powi(e.half / px, e.steep)); }
inline float normalShare(float x) { float t = 1 / (1 + .2316419f * (x < 0 ? -x : x)), d = .3989423f * sexp(-x * x / 2), p = d * t * (.3193815f + t * (-.3565638f + t * (1.781478f + t * (-1.821256f + t * 1.330274f)))); return x > 0 ? 1 - p : p; }      // share of a normal distribution below x
inline int confused(int kind) { return kind == 1 ? 2 : kind == 2 ? 1 : kind == 3 ? 5 : kind == 4 ? 3 : kind == 5 ? 3 : 2; }
}
