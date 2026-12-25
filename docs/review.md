# Independent review and correction log

The independent reviewer proposed a weighted 100-point rubric and tested the first build. The implementation team scored this iteration against its acceptance tests after corrections. The scores are engineering judgments, not a standardized benchmark.

| Area | Earned / maximum | Evidence and remaining gap |
| --- | --- | --- |
| Sensor fidelity and synchronization | 12.5 / 25 | Six distinct 960 × 512 images at common ticks, a 1–60 Hz scheduler test and stored calibration. Optical and physical sensor accuracy and independent landmark projections still need testing. |
| Visual fidelity | 10 / 20 | Inspect the [drive](../evidence/TaniWorld-drive.mp4). The city has readable signs, traffic, materials and lighting. Vehicles repeat, tree planes intersect, distant hills look generic and pedestrians are simplified. No calibrated sim-to-real comparison. |
| Driving and traffic | 10 / 20 | A 450-second route pilot run covered 4,986 m with no ego contact, observed red stop-line crossing, lane overlap or pedestrian overlap under the implemented checks. Cross traffic, richer behavior and independent swept collisions need work. |
| Performance and memory | 7.5 / 15 | Both minute-long trials met the proposed 30 FPS and 0.98 real-time-factor targets on the tested GPU. Capture still had a 243 ms maximum frame and JS heap growth. No full resource endurance test. |
| Record and replay | 10 / 10 | Ten fresh-context seeks, 60 matching JPEG digests, matching poses, actors and navigation. Truncated archive rejected. Clip limits disclosed. |
| Stack integration | 5 / 10 | Verified local real weights, 31 recorded frames at two input resolutions, short live model trials and manual shadow isolation. Calibration parity, full-resolution closed loop and longer real-model driving remain unverified. |
| **Total** | **55 / 100** | **Working development prototype.** |

A passing aggregate can never establish photorealism, automotive qualification or real-world safety. Real-time results must name the tested operating point. Model results require real inference without ground-truth inputs.

## Corrections from review

The initial independent review found eight red stop-line violations and a pedestrian overlap by traffic vehicles on a 90-second urban run. It also found merged-lane overlap, imprecise collision feedback, a work taper applied outside the work zone, phase mismatch between camera recording and stack requests, and a pole through the speed sign.

The next pass added a stop envelope and progress cap, a merge lookahead and an occupancy veto, corrected accepted-motion feedback and taper scope, aligned the camera clock, isolated locked rigs and moved the sign surface forward. The regression test now checks traffic, not only the ego contact count. The observed 450-second result is seed-specific.

The reviewer also flagged pending bitmap memory and large ZIP limits. The recorder bounds queued uncompressed image data to 128 MiB at a capture tick and a 224 MiB combined conservative image budget. Separate checks apply to completed bytes and total archive size.

## Repeating the review

Run `npm test` and `npm run review`. Inspect the current benchmark, the native-resolution frames, output from the controller and evidence videos. Give no points for an untested capability, half points for a demonstrated subset with known limits and full points only when its acceptance tests are satisfied. Retain the review notes when scores change.

## Iteration 2

The independent reviewer scored the prototype **72.5 / 100** after mixed-rate and landmark checks, including the rerun of native C1 after the axle change. The reviewer independently matched 100 predictions with their four-image ticks, checked 100 midpoint throttle and brake records, and reproduced all 200 subsequent stored ego states from the commands. Read [the second report](iteration-02.md) for measurements and caveats.

| Category | Points | Scope |
| --- | ---: | --- |
| Sensors | 25 / 25 | Internal pinhole tests only. All 152 mixed-rate files and 55 landmarks passed. Physical sensor behavior is open. |
| Visuals | 10 / 20 | The cockpit, rear camera, people, car meshes and street furniture improved. Asset repetition, weak lighting and terrain remain conspicuous. |
| Driving and traffic | 10 / 20 | Nine 90-second tests and a 450-second circuit passed the implemented checks. Cross traffic, rare events and general road routing still need development. |
| Performance | 7.5 / 15 | The one-minute tests sustained simulation time, with frame stalls and substantial memory use. |
| Replay | 10 / 10 | Fresh import, matching JPEGs and states, projected 3D overlays and held-frame timestamps. |
| Stack | 10 / 10 | Real C1 inference and traceable controls, shadow isolation and timeout behavior. The full model uses synchronized stepping well below real time. |

The reviewer reproduced steering through other cars, reverse acceleration during handover, rear-axle slip, crossing conflicts, sharp NPC speed clamps, parked-lane and overpass clipping, sync drift on pause, held-frame ambiguity and overlapping IDs. Corrections used oriented bounds, buffered change of direction, circular-arc integration, signal braking constraints, narrower central supports, clock preservation, source timestamps and separated labels. The updated tests cover selected examples. They leave systematic static collision guarantees and continuous multi-minute recordings open.

## Third review · 80 / 100

Rechecked the moving cross streets, cyclist, continuous recording and replay with the independent reviewer. The categories are 25/25 for internal sensor checks, 10/20 for visuals, 10/20 for traffic, 15/15 for the measured real-time operating point, 10/10 for replay and 10/10 for integration. See [measurements and remaining defects](iteration-03.md). The last category verifies the bridge. The subsequent native cyclist trial exposed a partial lane departure even with zero reported contacts.

## Fourth review · 80 / 100

The independent review of the boulevard confirmed a marked improvement in urban detail. Retained scores are 25/25 for internal sensor checks, 10/20 for appearance, 10/20 for traffic, 15/15 for the measured operating point, 10/10 for replay and 10/10 for integration. See the [fourth report](iteration-04.md). Review exposed a stale green release, a car clipping a signal shaft, a pedestrian spawn overlap, incorrect pedestrian speed in curves, bus stop spacing, a missing reverse itinerary, an asphalt gap and a dense-recording budget risk. The implementation and tests address those examples. The native C1 score uses previous model evidence.


## Fifth review · 80 / 100

The independent reviewer verified 5,406 images across 10 contiguous parts, the optical archive schedule, gains and adaptation rates, and the camera transform against 2,000 sampled Three.js poses. The rubric gives 25/25 for internal sensor checks, 10/20 for appearance, 10/20 for driving and traffic, 15/15 for the measured operating point, 10/10 for replay and 10/10 for integration. Traffic and model evidence carry forward. [Camera results](iteration-05.md) include the cold-start failure and source-image limitations.

The review exposed off-frame box labels, fractional dimensions, off-field metering, correlated noise, malformed measurement handling, hardware capability checks, mixed-size render-target churn and a premature clip stop with large images. The fixes add final image clipping, profile and measurement validation, a framebuffer probe, inverse-projected metering, a per-camera seed, one shared target, a readback deadline and queue-aware clip rotation. A controlled browser fixture reproduced an outstanding queue at the start of a new run. The updated recorder defers capture, handles empty parts and preserves pending work. The memory limits address encoder staging and archive size. They do not bound all browser or GPU allocations.


## Sixth review · 80 / 100

The independent reviewer retained the existing score with broader replay evidence. Scores remain 25/25 for internal sensor checks, 10/20 for appearance, 10/20 for traffic, 15/15 for the measured operating point, 10/10 for replay and 10/10 for integration. The [sixth report](iteration-06.md) details the seven-part comparison, trace and limitations.

Review found incorrect plan coordinates in the initial difference calculation, a missed signal check during turns and on side roads, a reverse braking sign error, and weaker timing validation for individual modern ZIPs. The corrected test suite includes stationary and straight rear-axle references, all four approaches, reversing, corrupted timing and a missing state. The recorder now observes the same state and clip count limits as the reader. Active predictions and subsequent response metadata are distinguished. A direct browser test also caught an out-of-order seek when the first request was already resident. The final request now takes precedence.

## Seventh review · 80 / 100

Independent review retained 25/25 for internal sensor checks, 10/20 for appearance, 10/20 for traffic, 15/15 for the measured operating point, 10/10 for replay and 10/10 for integration. See the [open-road report](iteration-07.md). Prior model and replay evidence carries forward. A separate deterministic CPU replay of the benchmark route and clock covered 2,032 m from A6 through all three bridges, and 912 m from the meadow toward Stone Lane, without observed contact or emergency clamps.

The reviewer reproduced 2.16 m of bumper intrusion at the first median rail. Sharing the renderer's segment geometry with oriented contact tests removed this error. The reviewer verified both approaches. Replay now distinguishes moving bridge cars from parked vehicles and rejects missing model names, invalid elevations and duplicate IDs. Labels deliberately include occluded actors. The reviewer found 99 or more hidden projections among 296 projected overhead boxes in a dense test. The next priority is the mismatch between drivable surface and painted junction at Orchard Circle, including up to 0.56 m of observed island intrusion.


## Eighth review · 80 / 100

Independent review retained 25/25 for internal sensor checks, 10/20 for appearance, 10/20 for driving and traffic, 15/15 for the measured operating point, 10/10 for replay and 10/10 for integration using prior model evidence. The [Orchard report](iteration-08.md) documents the scenarios and reproduction procedure. The reviewer verified member checksums and 912 JPEG dimensions, the 303 CSV rows, and the 50 ms held frame and gain in the screenshot. Independent CPU simulation matched all 303 ego states and 21,816 car poses in the overlapping interval. The 1.71 s estimated time to contact was a forecast. Actual sampled minimum clearance was 3.31 m.

Review and testing led to shared splitter geometry, route recovery after missed exits, a correction to southbound access, startup spacing, earlier stops to clear the yield line, and a braking constraint for late arrivals. Remaining concerns include station discontinuities on unplanned turns, hidden actors behind vegetation appearing in box overlays, repeated house ends, vegetation, markings and limited human activity. The performance report covers capture time before final persistence and a 24 s replay sample, with the browser and GPU identified by the same machine's launch logs.

## Ninth review · 80 / 100

Independent review retained 25/25 for internal sensor checks, 10/20 for appearance, 10/20 for driving and traffic, 15/15 for the previous measured recording configuration, 10/10 for replay and 10/10 for integration. See the [failure investigation](iteration-09.md). The reviewer reproduced the numerical summaries for all three native C1 runs, examined four command-comparison screenshots and linked all 78 checked raw-output hashes to their independent comparisons. The baseline v0.8 archive needed 60 Hz control reconstruction to resolve the impact tick and label. All 46 automated tests passed at v0.9.

The reviewer identified an early centerline crossing that the original analysis range omitted, marker timing errors on the top-down chart, a possible lost contact at the start of a continuation and the need to distinguish consecutive contacts with different participants. The revised tests cover all four straight arms, the between-frame onset and separate vehicle IDs. The improved low-speed tracker still failed to yield. The reviewer found that vehicle 4005 was already circulating and the ego was accelerating across the threshold. After the first contact, an 11 mm separation guard vetoed even tiny movements of the circulating car. The resulting mutual blockage is a simulator limitation.

The rear image at the resumed boundary showed a small difference near a distant construction fence. The reviewer could not determine the exact source from the encoded JPEGs. Recording images and re-rendering them are different operations. Use the original stored camera bytes for repeatable model input.

## Tenth review · 80 / 100

Independent review retained 25/25 for internal sensor checks, 10/20 for appearance, 10/20 for driving and traffic, 15/15 for the calibrated route-pilot capture, 10/10 for replay and 10/10 for integration. See the [camera and merge report](iteration-10.md). The reviewer checked the first 17 seconds and reproduced all 341 ego states, 24,552 car poses, 170 original tracker controls, 684 RGB image dimensions and 40 measured landmark residuals. The four horizon fields cover about 255° in total. Two rear-quarter gaps of roughly 52.5° remain. The ideal 63.71° angle describes the focal length. The distorted horizon extends to roughly 72.26° per camera.

The reviewer reproduced out-of-field tracking predictions incorrectly visible in the lens overlay. After correcting the projection, all 3,021 in-frame projected trajectory points in that retest came from inside the rendered source. New tests reject contradictory saved camera matrices, distortion, pose transforms and timestamps before replay. The recorded numeric calibration and timestamps are authoritative for the trial ZIPs. Their original generic coordinate descriptions predate the expanded lens explanation in subsequent captures. 

The follow-up resumed trial went beyond the review interval and reached the central island twice. More trials with varied traffic are required. Separate the antialiasing and HDR effects from distortion in any image-quality comparison.


## Eleventh review · 80 / 100

Independent rubric results remain 25/25 internal sensor checks, 10/20 appearance, 10/20 traffic, 15/15 recording, 10/10 replay and 10/10 integration. The reviewer confirmed the paired camera poses and 52 covers. Findings included a break in longitudinal markings, overly bright iron at night, blank and repetitive façades, and visible transition stalls. The revision joins the paint, limits the cover's gloss and changes shader preparation. Some city frontage and the wet highlights still need work. See the [road and winter report](iteration-11.md) and its separate timing measurements.

The reviewer also checked 345 consecutive calibrated C1 decisions from version 0.10. All 691 distinct state frames and 49,752 traffic poses reconstructed from controls. The 60 Hz simulation blocked two attempts with its rectangular ego footprint at the island. At the attempted poses a separating plane left at least 19 cm between the assembled car vertices and the island. The nominal circle and actual curb bars also differ by millimeters. The records establish two modeled interventions. They do not establish physical curb strikes. This distinction motivates a lower-body and steered-tire contact check.


## Twelfth review · 80 / 100

Independent review reproduced all 632 counterfactual trace rows and tested the eight rejected poses against the car's visible triangles. It also exposed penetration when steering in place. The reviewer reran the corrected guard over 3,090 accepted poses and confirmed the previous 245 overlaps were gone. Both first stops now have visible tire intersections. The two secondary interventions remain conservative. See the [contact geometry study and native trial](iteration-12.md). Scores carry forward at 25/25 internal sensor checks, 10/20 appearance, 10/20 driving and traffic, 15/15 earlier wall-clock results, 10/10 replay and 10/10 integration. The independent geometry review covers the reapplication of commands. The separate fresh native trial and additional player checks follow that review.


## Thirteenth review · 80 / 100

Independent review reproduced the 196 state frames and all 784 wheel-related sample CSV fields of the first device demonstration. The reviewer found that starting recording reapplied full brake, that leaving replay could reuse a held pedal, and that response curves could conceal a partly pressed accelerator. The revised tests cover all three. A further check found that one-tick control losses could disappear between frames. The final recorder also saves a separate 60 Hz command stream and the cockpit uses calibrated steering rotation. A fresh verification checked 586 CSV commands and reconstructed the final archive. See [wheel and pedal input](iteration-13.md).

The rubric remains 25/25 internal sensor checks, 10/20 appearance, 10/20 driving and traffic, 15/15 previous measured recording configuration, 10/10 replay and 10/10 integration. All controller results use simulated Gamepad API input. Physical steering and pedal calibration on the user's actual rig remain unverified.

## Fourteenth review · 80 / 100

[Shopping streets](iteration-14.md) fill the bare connector blocks and add active footpaths. Independent inspection caught two people walking through corners, identical people on each side, older paths clipping trees and the wrong height on crosswalks. The corrected corner bounds passed a separate 25 s maximum-density test. Clothing variation, foot levels and older path alignment were changed subsequently. Flat display windows and repeated buildings remain visible. The 25/25 internal sensor checks, 10/20 appearance, 10/20 driving and traffic, 15/15 measured throughput, 10/10 replay and 10/10 integration remain an engineering score. This is an internal regression rubric with no external certification.
## Fifteenth review · 80 / 100

The [lighting study](iteration-15.md) includes an independent geometric check with 2,048 directions per receiver. Initial cases exposed energy leaking through parallel walls, excess visibility around corners, disagreement with moving foliage in shadows and bright palm artifacts. The revised 192-ray bake had mean absolute relative coverage error below 0.5% over 396 road probes. This check is limited to the wall geometry. It says nothing about photometric calibration. The internal score keeps the previous six component values and the same limitations.

## Sixteenth review · 80 / 100

[Camera visibility](iteration-16.md) pairs depth and actor IDs with calibrated images. The reviewer reconstructed 241 ego states, 25,305 actor poses and 120 held native predictions. The projection audit found a far-range pixel 14.32 cm outside a rest box. The calibrated 12 s Canal Passage drive had no reported contact but took 163.847 s through save.

## Seventeenth review · 80 / 100

[Freight Pass](iteration-17.md) added lane changes and gap acceptance. Corrections addressed abrupt retreats, stopped leaders, tapers, repeat laps and curvature errors. The test matrix covered 54 drives over 69.947 km. A deliberately abrupt cut-in can still trigger an instantaneous traffic stop. The traffic grade remains 10/20.

## Eighteenth review · 80 / 100

[Cabin and rain](iteration-18.md) covered the blade, windshield contact, moving droplets and replay. Sensor cameras exclude cockpit effects. Twenty camera JPEGs were identical in the isolation check. Visual differences between two of 21 reconstructed cabin frames stayed within the observed repeated-render variation. The test does not establish physical rain optics.

## Nineteenth review · 80 / 100

[Les Vignes](iteration-19.md) includes rooted geometry, controlled wall seams and seasonal planting. Independent checks covered 323 joints and both directions of nine arrows. Repeated leaves and silhouettes remain visible. No real-world photometric acceptance test has been passed.

## Twentieth review · 80 / 100

[Manual driving with shadow inference](iteration-20.md) checks native proposals against a separately recorded 60 Hz driver stream. The reviewer reconstructed 975, 975 and 972 consecutive commands from the three keyboard traces. All live responses missed 400 ms. Initial findings included a wrong path on an arrival jump, permissive handling of missing commands at a multipart boundary and an offline importer accepting inconsistent proof and control fields. All three corrections passed independent retests against the saved evidence.

The continuing rubric gives 25/25 for internal sensor and time checks, 10/20 for appearance, 10/20 for driving and traffic, 15/15 for measured recording throughput, 10/10 for replay and 10/10 for native integration. The short shadow trials by themselves earned 72.5/100 without endurance credit. Full marks in an internal category mean its specified tests have run. They carry no external safety or automotive qualification.


The revised JPEG worker passed an independent failure-injection test with three concurrent source bitmaps. The [210 s trial](../evidence/continuous-cabin-maps1-rain-optics-zone8-210.json) used a fresh disk-backed profile after [two failed attempts](../evidence/wet-stress-failures.json) in isolated contexts. All 28 clip summaries, 27 joins, 211 trace points and the per-clip counts checked out independently. No retry occurred in the successful trial. The current build therefore earns full measured-throughput credit when combined with the separate native trials. All 111 automated tests passed. The long trial included six intervals above 200 ms.

## Twenty-first review · 80 / 100

[The junction and Spark report](iteration-21.md) separates reproducible traffic fixes from the unresolved 100 ms inference target. The reviewer exposed a near-amber launch clamp and a partially matching server. Both passed regression tests after correction. The inherited categories remain 25/25 sensors and clock, 10/20 visuals, 10/20 traffic, 15/15 recording, 10/10 replay, 10/10 integration. The independent estimate for this iteration in isolation was 67.5. This rubric gives no assurance of autonomous driving safety.
## Twenty-second review · 80 / 100

[Navigator](iteration-22.md) passed 170 clear-road and 19 default-traffic trips. Independent review reconstructed the pilot and native records. The native run stopped after a failed request and did not reach its destination. The iteration earned 72.5/100 without inherited throughput credit. No current evidence justifies increasing the visual or autonomous driving scores.

## Twenty-third review · 80 / 100

[The street study](iteration-23.md) compares eleven matching browser views and sixteen red or green signal crops. The reviewer found turf under a ramp and distorted curb mapping. The refreshed image now covers the gap. A reconstructed terminal contact is explicitly visible after the final data sample. Replay and CSV preserve the timing without fabricating a frame. The revised simulator-pilot test saved and reopened both parts with 387 images, 773 states, no contacts and a 24 cm final gap. The injected offline test rejected all three real command encodings with deliberate HTTP 503 responses. Visual and traffic scores remain 10/20 each.

## Twenty-fourth and twenty-fifth reviews · 80 / 100

The reviewer verified the [PC and Spark fixture](iteration-24.md), checked 160 JPEGs and distinguished 39 unique views, 40 timed observations and 120 commands. All 31 available selected plans and controls matched the PC reference. The reviewer independently checked the original [ONNX and TensorRT](iteration-25.md) graphs, tensor files and first engine. Native parallel input later preserved all reference hashes in the sample. Faster engines did not preserve all controls. The internal score remains 80/100 cumulative and 72.5/100 without inherited throughput credit. No real-time native result was obtained.

## Reviews 26–29 · 80 / 100

Completing the [oncoming tests](iteration-26.md) exposed regressions missed by the short trial. The trial rule stays out of normal driving. The [Spark run](iteration-27.md) retained all 120 proposal choices with changed raw outputs. The [street comparison](iteration-28.md) matched pose and weather across 14 pairs. Independent review identified detached winter leaves and excessive light on rain-soaked branches. Both prompted rendering changes. Visual realism and traffic behavior each retain 10/20.

The reviewer verified [the two installed TensorRT paths](iteration-29.md) against the earlier packed engine. Review also identified a decoder buffer race and incomplete replay checks. The bridge now waits for all JPEG workers, including failures. Explicit replay metadata binds requests and results to the recorded clock, policy, selected backend and bounded controls. The 137-test suite passed after revision. The cumulative internal score is 80/100 or 72.5/100 without inherited endurance credit. Neither real-time 10 Hz inference nor a complete REFe trip was established.


## Reviews 30–31 · 80 / 100

Independent review verified [all 120 warmed outputs](iteration-30.md) and found no reason to replace the PC L3 engine. The lower-resolution experiments changed 44 and 73 of the 120 native choices. Both stay offline. The review found that overlay snapshots missed brief periods of brake fallback. The response was to record and cross-check 60 Hz decisions separately. Both reported tampering cases now fail validation, as do the 150 modified cross-clip references.

The [latest synchronized trip](iteration-31.md) crossed the destination with no contact. Reapplying all 246 four-camera responses recovered all 493 sampled poses. This is one straight example at 0.369 times real time. In the shorter live test only 176 of 483 steps had usable replies. The reviewer keeps the score at 80/100 cumulative and 72.5/100 without inherited endurance credit. Full live coverage, mixed-traffic turning, broad model quality validation and sustained real-time capture remain open.


## Review 32 · 80 / 100

Independent reconstruction confirmed the [new recording results](iteration-32.md), including 228 live uses and 255 brake fallback actions. The reviewer identified a pair of different shadow images even on ticks that bypassed the byte converter. The full-drive repeatability failure remains open. A follow-up timing check used alternating blocks of identical inputs for both decoders and found 96 paired wins for the new path. The earlier FP32 check reprocessed a mixed-precision trajectory offline. It cannot certify independent closed-loop parity. Score without inherited endurance credit remains 72.5/100.

## Review 33 · 80 / 100

Independent review recomputed the [camera split](iteration-33.md) comparisons, verified the reduction mathematics, checked 272 kernel reports and confirmed that the paired decoder test used opposing orders in equal counts. The projected 95.32 ms omits communication and input preparation. The actual tests ran serially on one PC. The split path stays offline. The score without prior endurance credit remains 72.5/100.

## Review 34 · 80 / 100

Independent review reproduced all four [synchronized trials](iteration-34.md), including 504 decisions, 3,812 camera images and 5,704 integration steps. The new importer rejects inconsistent pedal histories, concealed misses and invented offline endings. It accepts a manually stopped failed request while paused. The 2.5 Hz setting exceeded 1× generation on a short straight trip. A long drive, measured wall-clock performance and 10 Hz control remain unproven. The score without prior endurance credit remains 72.5/100.

## Reviews 35–36 · 80 / 100

Independent review reproduced the [turn outcomes](iteration-36.md), verified file digests, checked both accepted and rejected poses and identified four incorrect route instructions. The profile stopped two earlier runs conservatively. All three later rejected poses intersected the actual mesh. Guidance now follows the selected itinerary even through a wrong physical map match. Reassembly verifies expected turn fields without invalidating old itineraries. The cumulative score excludes any new credit for these seven unsuccessful REFe drives.

## Review 37 · 80 / 100

Independent review reproduced the [precision switch](iteration-37.md) on the first 476 earlier observations. Three proposals changed to the native choice. Only 90 controls matched exactly. An independent set of fresh drive observations exposed four missed changes and a throttle-to-brake difference. Replay updates engine attribution on seek, and a custom bridge cannot claim the experimental mode under the default setting. The score without prior endurance credit remains 72.5/100.

## Review 38 · 80 / 100

Independent review reproduced [both splitter impacts and the 32.3-second slow interval](iteration-38.md). Applied and newly requested pedals now have separate fields. Score differences retain threshold precision in the CSV. All 159 tests passed. No additional driving or endurance credit. The score without earlier endurance credit remains 72.5/100.

## Review 39 · 80 / 100

Independent review reintegrated all 4,087 ticks using the [native drive commands](iteration-39.md). The new traffic rule eliminated 14 abrupt corrections. It changed which car stopped first. The original island impact persisted. All 27 pilot cases completed. The follow-up test now exercises an actual scripted reverse and recovery through the vehicle physics. The runner prevents a silent zero-case sweep, and new recordings use a different file prefix.

## Review 40 · 80 / 100

The [shared mixed-precision Replay pass](iteration-40.md) reproduced every independent TensorRT result on 40 observations and 120 commands. Independent review recalculated both timing distributions, confirmed the right-turn difference and found an issue reading newer native recordings. Native identity checks now distinguish legacy metadata from an invalid partial identity. The comparison tool also verifies the tracker against the selected trajectory. All 165 tests passed. Score without inherited endurance credit remains 72.5/100.

## Review 41 · 80 / 100

Independent review counted 2,208 camera images, 1,103 states and 138 decisions, checked all seven ZIPs, reconstructed contacts and confirmed the vehicle mesh intersections. The [surface study](iteration-41.md) changed five of ten native selections on matched Right commands. Neither full run completed. The reviewer found a camera-distance-dependent snow mask, missing tire history in the study, cross-clip validation gaps and a delayed overlay in the video. The mask now depends on world position, the test includes six seconds of imprints, recordings validate the option per run and the film samples its captions inside each frame interval. Current short trials alone earn 72.5 without earlier sustained performance credit. The cumulative breakdown is 25/25 internal sensor synchronization, 10/20 visual fidelity, 10/20 driving and traffic, 15/15 performance with prior evidence, 10/10 recording and replay and 10/10 stack integration.


## Review 42 · 80 / 100

Independent review reproduced all 1,958 archived states and 620 decisions from the [four JPEG trials](iteration-42.md) with no contacts or emergency clamps. All 240 same-input JPEGs matched. Comparing the same test to an independent archived render gave 219 of 240 exact matches. Repeated acquisition therefore still needs investigation. The alternative ONNX implementation took 3.81 ms longer per matched observation at the median. Standard remains selected by default. All 178 tests passed. Scores are unchanged at 25/25 sensor synchronization, 10/20 visuals, 10/20 driving and traffic, 15/15 performance with previous endurance evidence, 10/10 recording and replay and 10/10 stack integration. Without earlier endurance credit the score is 72.5/100.


## Review 43 · 80 / 100

[The matched boulevard drives](iteration-43.md) have identical motion traces. Independent review verified 120 sensor JPEGs, 180 held-packet control triples and the 62-tree geometry audit. Ten recorded Straight commands contain eight distinct poses. The revised scene changed three native proposals. The largest displacement was 1.322 m along a mostly longitudinal change. The 4.988 m peak came from a hypothetical Left. All 181 tests passed. The first runs showed a large capture slowdown. Fresh tests in both orders found a 5.85% increase at one static pose. Camera synchronization remains 25/25, visuals 10/20, traffic and driving 10/20, performance 15/15 with prior endurance evidence, recording and replay 10/10 and stack integration 10/10. Current evidence alone earns 72.5/100.


## Review 44 · 80 / 100

Independent review of the [winter study](iteration-44.md) checked all 96 JPEG hashes and decodes, 16 raw 16-bit maps and 72 model control triples. Findings led to less snow on side glass, covered tree wells, a gradual lamp response on parked vehicles and use of the original depth material. The final low-snow lighting change preserved all eight test rows. A 1.555 m change in the native prediction at night deserves a closed-loop test. All 184 tests passed. Score components are sensor synchronization 25/25, visual fidelity 10/20, driving and traffic 10/20, performance 15/15 with inherited endurance credit, recording and replay 10/10 and stack integration 10/10. Current evidence alone earns 72.5/100.

## Iteration 45

[Winter night drive and independent precision check](iteration-45.md). The score stays at 80/100 with prior endurance evidence and 72.5 without it. The shorter planner interval reached the target once. At the longer interval both native and mixed precision missed it. Identical replay observations produced different actuator triples on all 50 comparisons. The visual rating remains 10/20. Glass, paint, vehicle repetition and pedestrian gait need more work.

## Review 46 · 80 / 100

[Vehicle reflections and the fresh drive](iteration-46.md). Independent review found a filename collision between day and night evidence taken at the same tick. The corrected study verified 192 JPEGs and 64 16-bit PNGs, with separate control and reset passes. A second check after the reflected-ray guard matched all 64 calibrated JPEGs. The new drive reached the destination with no reported contact. The option remains experimental. The ratings stay at 25/25 for synchronization, 10/20 for visuals, 10/20 for driving, 15/15 with inherited endurance credit for performance, 10/10 for replay and 10/10 for stack integration. Current evidence alone earns 72.5/100.

## Review 47 · 80 / 100

[The headlight study](iteration-47.md) fixed a grille-shaped cutout and a linear camera tint mismatch found by the reviewer. Independent verification found 65 large brightness discontinuities with the old optics and zero with Lens in the chosen contact patch. The crossing car outside the local lighting region still loses detail. The revised images changed two of eight model selections. The 10 Hz drive crossed the target lane, taking 76.291 seconds through save for 20.767 seconds of simulation. All 186 tests passed. Visual fidelity remains at 10/20. Other categories are unchanged from Review 46. The total is 72.5 without earlier endurance credit.

## Review 48 · 80 / 100

[The side street study](iteration-48.md) verified the lighting change on a queued car, including a weak dry-night result. Independent review identified a discontinuity in the lamp selection around tick 732. The subsequent drive reached the gate and replayed all 415 rows. All 187 tests passed. The visual rating remains 10/20 and the total excluding inherited endurance credit remains 72.5/100.

## Review 49 · 80 / 100

[The crossing study](iteration-49.md) confirmed the lamp discontinuity and reduced the largest fixed-receiver jump from 89 to 4. The moving-camera comparison remains inconclusive. The reviewer found that headlights can shine through queued vehicles and identified windshields as a daylight priority. All 189 tests passed. The rating remains 10/20 for visuals, 72.5/100 without earlier endurance credit.

## Iteration 50 · Audi A6 Sportback e-tron

[Report and reproduction](iteration-50.md). The reviewer checked the GLB, contact profiles, three Orchard exits, replay and the windshield study. The engineering score is 80/100 with inherited endurance credit or 72.5/100 without it. The steering tracker originally assumed a 2.8 m wheelbase. The corrected 2.95 m run reached the gate at 0.410× wall time and then passed replay and tracker checks. FP16 changed five of 248 indices against FP32. Neither zero loss nor wall-time 10 Hz is established. Repeated camera renders can differ at pixel level. Review priorities are cabin illumination, exterior glazing, body seams and credible human and urban detail.
