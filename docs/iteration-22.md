# Iteration 22 · Navigator

[Route panel](../evidence/navigator-panel.jpg) · [Watch the recorded turn](../evidence/TaniWorld-navigator.mp4) · [Browser check](../evidence/trip-browser.json) · [Pilot clip 1](../evidence/TaniWorld-navigator-1.zip) · [Pilot clip 2](../evidence/TaniWorld-navigator-2.zip)

## Use it

Open Navigator with **N**, choose two different landmarks and review the route. Choose the simulator pilot for automatic recording or synchronized REFe for a closed-loop test with the supplied local bridge. Recording can be off, up to 1 GiB or up to 4 GiB. If a browser storage, encoder or session limit is reached, recording can end before the route. The manual Record control also works during a trip. A new trip always starts at tick zero.

## Route generation

The planner uses directed sections of the existing road network. Thirteen departure choices and fourteen finishes give 170 different valid pairs. East and west exits share the Orchard Circle start. The return Promenade starts at North Gate. Entry from the main circuit goes through Market. Northbound and return lanes have different coordinates. The direction of a landmark matters, so the preview can include a long circuit. Arbitrary coordinates and unrestricted turns at every cross street are outside this first version.

Lane and connector samples are approximately 1.8 m apart. Cumulative Euclidean length is the station coordinate. The tracker projects the car onto nearby path segments in a bounded window, so a nearby parallel road cannot advance an entire loop. The short circular turn uses a smooth lateral transition into the adjoining lane. Approach commands are indexed to selected exits and turns. Averaging the bend angle over several metres suppresses rapid command changes.

**Simulator pilot.** A speed envelope follows the lower of the local speed limit, braking constraint, traffic rules and remaining stopping distance. Pure pursuit tracks the lane. The pilot has access to simulation state. Completion requires a stop close to the endpoint, in the intended direction.

**Synchronized REFe.** Only four C1 JPEGs with calibration, the ego motion vector, timestamp and navigation command enter the loopback adapter. Left, straight, right and unknown occupy the four one-hot positions. The road polyline, remaining distance, actor list, signal state and pilot controls stay outside the model input. The adapter selects controls using its normal waypoint tracker. A response is held for six physics ticks. With no stop class in C1, success means a forward crossing of the final directed gate within the lateral and heading tolerance. It does not imply a parking manoeuvre. There is no pilot substitution. The test pauses on failure. Contact, a sustained route departure, 45 simulated seconds without one metre of forward progress and bridge loss are distinct outcomes.

**Replay.** The itinerary is stored in each part, remaining distance and navigation are stored on each state, and the final clip carries the precise end tick, outcome, speed and error. Frame schedules stay unchanged. Merging parts verifies the itinerary and restores the last part's terminal record. The final state sample may precede the terminal tick by one or two physics steps. The camera view contains no HUD.

## Results

| Test | Result |
| --- | --- |
| [All clear-road routes](../evidence/navigator-clear.json) | 170 / 170 stopped at the destination over 432.83 km, no reported contact or clamp |
| [Default traffic sample](../evidence/navigator-traffic.json) | 19 / 19 over 14.98 km, no reported contact or clamp, peak measured ego braking 6.44 m/s² |
| Browser pilot | Museum Turn → Palm Promenade, 224.419 m, 38.617 simulated seconds, speed zero, 0.241 m remaining |
| Recorded pilot | 387 images at 960 × 512, 773 states, two parts, last sample tick 2316, end tick 2317 |
| Negative transport test | Forced HTTP 503 at all three Orchard exits, expected commands and camera order, zero ticks integrated |
| Independent checks | Seven additional traffic and seed combinations, all 773 recorded pilot states reconstructed, maximum kinematic discrepancy 1.42 × 10⁻¹⁴ |

The route sweeps run the physics directly. The recorded pilot film plays at sensor time. Its fixed-step capture harness accelerates the browser clock between samples, so this test establishes neither display FPS nor live performance.

## Native bridge evidence

[First REFe film](../evidence/REFe-nav-2-11.mp4) · [Measurements](../evidence/REFe-nav-2-11.json) · [Clip 1](../evidence/REFe-nav-2-11-1.zip) · [Clip 2](../evidence/REFe-nav-2-11-2.zip)

Orchard Circle → Cider Lane used the four calibrated cameras with native C1 FP32 and no route pilot. The adapter returned 168 predictions, all with the right command. The reviewer reconstructed all 1,008 control ticks and 337 sampled states with maximum horizontal discrepancy 1.34 × 10⁻¹⁵ m. The 169th request failed, so capture stopped at 16.8 simulated seconds with 44.09 m traveled, 156.74 m remaining, no contact, and no arrival. The browser reported a connection timeout. The original recording carries only a generic failure marker and cannot establish a root cause. Median successful latency was 1,188 ms. No request met 400 ms.

A serial server can wait indefinitely on a preconnected socket that sends no bytes. A new one-second idle read bound allowed a second test connection to succeed after 0.94 s. CORS preflight can be reused for 600 s. Failed requests now record a sanitized category and elapsed time. The physics reconstruction for a failed connection naturally stays in driving state until the transport event is applied.

## Review and limits

Independent review found a discontinuous connector join, rapid bend instruction changes, loss of a final event across clip boundaries, a false stationary gate crossing and a recording restart that could retain stale route metadata. Corrections passed targeted checks. Seven new automated tests exercise geometry, policy inputs, a stationary non-crossing, progress timeout, arrival validation, queue spawn and error categories. Cumulative internal score remains **80/100**. The reviewer assigned **72.5/100** using only this iteration's evidence. No claim is made for automotive validation or native real-time success.

## Repeat after bounding the idle connection

[Repeat film](../evidence/REFe-nav-2-11-repeat.mp4) · [Measured run](../evidence/REFe-nav-2-11-repeat.json)

The fresh browser test received 420 native replies with no transport errors in 42 simulated seconds. Including save time it took 559.697 wall seconds. Median response was 1,198 ms and p95 was 1,234.3 ms. No reply met 400 ms. The reviewer compared the overlapping section of the first attempt and the repeat, confirming identical bytes for 676 JPEGs and identical selected predictions and controls in all 168 common replies, excluding timing. The recording does not contain unselected predictions.

At tick 1671 the car stopped. It remained still for 14.15 s through the test limit, short of the 45 s no-progress timeout. It traveled 44.431 m with 156.404 m remaining and no contact. Its final 141 replies supplied 1.274–2.259% throttle with zero brake. The reference resistance at launch requires more than 3.023% on level road. This failed trip motivated a [separate physics experiment](iteration-23.md).
