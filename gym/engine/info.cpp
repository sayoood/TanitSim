// prints the engine's rest posture, motor target offsets and action scales as JSON (used by gym/model/transfer.py and by the page)
#include "goals.h"
#include <stdio.h>
#include <vector>
int main(int c, char **v) { FILE *f = fopen(v[1], "rb"); static uint8_t b[1 << 20]; fread(b, 1, sizeof b, f); static int16_t none[64]; Env *e = new Env; e->T = {1, 1, none, 0, 0, 25}; e->G = GOALS[0]; e->init(b); auto p = [&](const char *n, float *x, int k) { printf("\"%s\":[", n); for (int i = 0; i < k; i++) printf("%s%.6g", i ? "," : "", x[i]); printf("]"); };
  printf("{"); p("engine_q0", e->M.q0, e->M.nd); printf(","); e->u0[0] = e->u0[1] = e->u0[2] = e->u0[3] = e->u0[4] = e->u0[5] = 0; p("engine_u0", e->u0, e->M.nd); printf(","); p("scale", e->scale, NACT); printf(","); p("phi0", e->phi0, 2); printf("}\n"); }
