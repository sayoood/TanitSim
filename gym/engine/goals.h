// training goals the user can choose
#pragma once
#include "gym.h"
//                      steer thr  brk  grip slip rate torq speed post foot lost both  amp lo/hi  ffb lo/hi  mu lo/hi  noise push horizon touch
static const Goal GOALS[] = {
  /* 0 full drive   */ {1.0f, .6f, .6f, .15f, .30f, .020f, .15f, .10f, .05f, .80f, 4.f, .5f, .60f, 1.15f, .5f, 4.0f, .7f, 1.2f, 1.f, .5f, 20.f, .5f},
  /* 1 steering     */ {1.6f, .0f, .0f, .15f, .30f, .020f, .15f, .10f, .10f, .00f, 4.f, .0f, .60f, 1.15f, .5f, 4.0f, .7f, 1.2f, 1.f, .5f, 20.f, .5f},
  /* 2 pedals       */ {0.3f, 1.f, 1.f, .10f, .20f, .020f, .15f, .10f, .05f, .80f, 4.f, .5f, .00f, 0.20f, .5f, 4.0f, .7f, 1.2f, 1.f, .5f, 20.f, .5f},
  /* 3 smooth       */ {1.0f, .6f, .6f, .15f, .30f, .120f, .40f, .50f, .05f, .80f, 4.f, .5f, .60f, 1.15f, .5f, 4.0f, .7f, 1.2f, 1.f, .5f, 20.f, .5f},
  /* 4 strong wheel */ {1.2f, .5f, .5f, .15f, .40f, .020f, .10f, .10f, .05f, .80f, 4.f, .5f, .60f, 1.15f, 3.f, 8.0f, .5f, 1.2f, 1.f, .5f, 20.f, .5f},
};
