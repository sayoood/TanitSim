# Street materials and contact reporting · 0.23

[Matched views](../evidence/TaniWorld-streets.mp4) · [Earlier measurements](../evidence/street-22.json) · [Revised measurements](../evidence/street-23.json) · [Signal crops](../evidence/street-23-lenses.png)

## Surface and lighting changes

The street shader combines albedo and normal detail from a scanned road with two independent asphalt scans, a roughness channel and a small scalar variation map. The last map uses four road-only quadrilaterals in three local driving frames. A planar projective map rectifies each area, a running median-based estimator removes the broad lighting gradient, and a clipped residual with a tapered boundary prevents hard joins. The 128 × 128 patches describe relative contrast. They do not measure roughness, depth or reflectance. The shader uses one packed 1024 × 1024 texture through the existing roughness sampler. The pavers use a separate scan. [Asset sources](assets.md) document acquisition and limits.

Realistic driving footage requires geometric consistency across time and between cameras. The corner mesh follows two depressed crossing approaches. The pedestrian elevation rule and the surface share the same ground-height function. A reviewer caught a gap under the curved nose. The underlay now reaches the widest point and the regression test measures its coverage. Paving texture uses the dominant face axis to avoid vertical streaks. The yellow tactile areas are shader details. They are not resolved as individual raised features in the depth buffer.

Traffic heads now have recessed rims, shaped visors and filtered LED patterns. The lighting pass softens the transition at the low-beam cutoff. Sixteen calibrated front-camera checks covered red and green, main and side roads, two positions and two ranges. Each had 14–131 pixels passing the intended color threshold and zero passing the opposite threshold. The earlier lens had 16–143. Filtering still reduces the size of some bright regions. This pixel check does not validate traffic-light recognition, exposure response or real photometry.

## Measured rendering cost

The comparison film uses eleven fixed browser views at identical ticks, camera positions and ego coordinates. It is a sequence of paired stills. Both sets used the RTX 4060, ANGLE D3D11 and Balanced quality. The new city views add 6–12 draw calls and 14,424–29,862 triangles. Highway, country, circle and promenade draw and triangle counts are unchanged. No test frame had a contact or GL error. A separate 240-frame direct render loop at 1600 × 900 measured 181.45 frames/s in the final build and 199.24 in the earlier pass. Each pass flushed after groups of six frames. These single runs include variation in machine load. They omit display pacing, recorders and policy inference. They cannot establish sustained simulation rate. The signal study and rendering procedure are in tools/street-study.mjs.

## What stopped the autonomous vehicle

[Native repeat](iteration-22.md) · [Open-loop calculation](../evidence/rolling-study.json) · [Fresh closed-loop film](../evidence/REFe-nav-2-11-smooth.mp4) · [Trial](../evidence/REFe-nav-2-11-smooth.json) · [Reconstruction](../evidence/smooth-contact.json)

With the same 141 recorded commands from the original standstill, the reference model remained stopped. An experimental smooth resistance law advanced 1.841 m. It scales rolling resistance with tanh(4 |v|) near rest, following the form of the [MathWorks rolling resistance model](https://www.mathworks.com/help/releases/r2025a/pdf_doc/sdl/sdl_ref.pdf#page=471). This choice of parameters needs vehicle calibration. The default retains the previous law.

The live trial used the original FP32 planner, the smooth physics option and the earlier road, pavement and plaza modules. There were 158 successful replies with a median of 1,229 ms, 316 recorded states and 15.767 simulated seconds in 216.28 wall seconds. It ended in contact at 43.199 m traveled, 157.636 m from the goal. The ego vehicle straddled the center line. Opposing vehicle 9 was forcibly stopped twice by the overlap guard, including a jump from 8.07 m/s to rest at tick 938. There was no successful arrival. The oncoming traffic needs earlier evasive braking. Changing the resistance alone is insufficient.

The last sampled state was tick 945. The older archive's route end says contact at tick 946. Re-simulating the 158 recorded commands recovered vehicle 9 and the attempted pose at 0.455 m/s. The four checked kinematic fields agreed to within 3.0 × 10⁻¹⁵ at command times. The independent reviewer also checked all 316 states. New recordings preserve the terminal pose, count and rejected impact pose in the route end. Replay counts a post-sample event exactly once and annotates the final row with dedicated CSV columns. Older clips show the event time with unknown fields left blank. No extra image or fictitious sample is generated.

## Review

All 129 automated tests passed. The internal review holds at **80/100 cumulative** with **10/20 for visuals** and **10/20 for traffic**. Repeating facades, vegetation, static interiors, shadows, pedestrians, wet reflections and ungainly forced stops remain visible. For future object work, [SAM 3D](https://ai.meta.com/blog/sam-3d/) can propose a mesh from an isolated prop. A mesh still needs multiview inspection, scale checks, masks, real collision surfaces and independent material capture. No inferred hidden geometry was used to generate ground truth here.

