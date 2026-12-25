# TaniWorld · Intersections, continuous capture and lighting

[Watch the 48-second evidence drive](../evidence/TaniWorld-challenges.mp4) or [inspect the clip timeline](../evidence/challenges-timeline.json). A [contact sheet](../evidence/scenes.jpg) shows individual frames. The drive is encoded from fixed steps at 30 FPS, 1600 × 900. Frame rate measurements use separate wall-clock trials. Native REFe runs are identified separately.

| Movie time | View and test |
| --- | --- |
| 0–7 s | Front camera, cyclist from behind a parked van at Canal Passage |
| 7–15 s | Chase view, signal stop and crossing traffic at Market Crossing |
| 15–20 s | Roadworks, survey staff, excavator, lane closure and crane |
| 20–26 s | Center-seat cockpit with operating rear-view display through Stone Lane |
| 26–32 s | Circle approach against the setting sun |
| 32–38 s | Wet pavement, shop lighting and sunset |
| 38–44 s | Moving cars and lights after dark |
| 44–48 s | Snowfall and tire tracks |

## Actor behavior

Three cross streets now carry configurable perpendicular flows, with green, amber and all-red intervals. Each approach estimates its stopping distance and time remaining to clear. It reserves a release through the stop line, tracks leaders and checks pedestrians and conflicting traffic. Roadway actors use projected oriented bounds at the proposed step. Side-road vehicles are recycled after leaving the 117 m approach extent. The render pool uses stable object IDs and each respawn receives a new trackId and born tick. Follow trackId across clips. The main route remains a closed corridor. Ego street turns are still limited.

The cyclist at Canal Passage starts conditionally, accounting for approach speed and availability of a gap. A parked delivery van can hide the rider. The bicycle model accelerates, anticipates crossing conflicts and eases to a stop on the far side. A missed opportunity is marked inhibited in the trace and displayed to the driver. This is a scripted test with reactive speed choices. The built-in route pilot sees ground truth and can yield before visual detection. The neural planner receives no actor list.

The first new intersection run exposed an ego stop target that ceased to apply immediately after a small overshoot. The controller now retains the stop until clearance. A bench was also moved away from the side crossing. The independent reviewer found late deceleration in a five-car side queue, traffic entering the junction too close to a green handover and hard cyclist stops. Revised time-to-clear and yield logic passed the reviewer's 21 side-speed and 18 cyclist checks.

The [traffic harness](../evidence/traffic.json) then ran ten 90-second scenarios. It observed 388 side-road passes and zero detected vehicle or walker overlaps, pilot or traffic red-line crossings, reported ego contacts or emergency clamps. The highest observed car braking rate was 7.2 m/s². Test settings and spawn counts are in the log. The 450-second regression completed 5,011 m. Unit and integration checks covered stop-line clearance, the conditional cyclist, reverse handover, rear-axle motion, geared speed limits, contact handling, recording and replay.

## Continuous recording

Each numbered clip belongs to a session with one schedule origin. At 60 Hz simulation time, a camera at rate f samples tick origin + ceil(60 i / f). Rotations happen before sampling the boundary tick. The preceding clip retains responsibility for any pending shadow response. A [delayed response fixture](../evidence/rotation-fixture.json) held a request through rotation, then confirmed it was saved against tick 0 of part 1 while part 2 began at tick 60. The fixture never drove the car. Manual stops retain an explicit pending-at-stop marker.

The recorder transfers JPEG buffers to a packing worker that emits an uncompressed ZIP and returns a Blob handle. This shifts the CPU copy and archive calculation away from the display thread. Each file retains its own manifest. Raw state records every third simulation tick and at additional sensor ticks. The storage budget is approximate. Session accounting reserves outstanding encoder bytes at rotation, then reconciles the final Blob size. Use exported data for long-term storage. Numbered parts currently open separately.

| Test on RTX 4060, Balanced, 1280 × 720 | Display FPS | Sim / wall | p95 frame | Worst frame | Sampled JS heap start → peak → end |
| --- | ---: | ---: | ---: | ---: | --- |
| [Display only, 60 s](../evidence/display-only.json) | 59.85 | 1.0000 | 17.8 ms | 148.0 ms | 101 → 108 → 85 MiB |
| [Continuous, 60 s early build](../evidence/continuous-60.json) | 59.67 | 0.9997 | 22.6 ms | 171.1 ms | 77 → 168 → 94 MiB |
| [Continuous, 90 s with new scene](../evidence/continuous-90.json) | 59.70 | 0.9997 | 23.2 ms | 292.8 ms | 102 → 174 → 86 MiB |

The 90-second trial recorded six 960 × 512 cameras at 10 Hz. It read back all 5,400 scheduled frames over 14 parts totaling 910,186,688 bytes. Both the shared camera schedule and 20 Hz state rows joined without gaps or duplicates. Two frames exceeded 50 ms. The queue estimate peaked at 56.25 MiB. The results are warm browser trials under route control. Heap samples exclude worker, browser process, GPU and driver allocations. Larger rigs, long endurance trials and the full weather range require separate measurements.

[Projection tests](../evidence/calibration.json), [mixed-rate capture](../evidence/mixed-rate.json) and [fresh replay](../evidence/review.json) passed again. The camera test recorded 152 images across four rates. The landmark maximum remained 0.067 pixels.

## Native FP32 at Canal Passage

[Watch four synchronized camera streams](../evidence/REFe-canal.mp4), [import the clip](../evidence/REFe-canal.zip) or [inspect the trajectories, commands and encounter](../evidence/refe-canal.json). REFe P5C C1 and the waypoint controller drove 51.91 m in 12 simulated seconds. The browser waited for 120 predictions and applied all 120 throttle and brake pairs. Recording includes 121 sets of four 960 × 512 images with the initial and final observations. The synchronous clock held while waiting. Median round-trip prediction time was 1,219 ms, p95 was 1,263 ms. The run through saving took 161.65 s, or 0.074× wall time. The 10 Hz movie replays the simulation clock.

The ego car slowed from 8.01 m/s at 4.6 s to 0.18 m/s at 6.5 s while the cyclist crossed. It subsequently accelerated. The simulator reported zero contacts. Minimum sampled center distance was 3.89 m at 9.7 s, with the cyclist stationary at lateral offset −3.03 m. That separation measures body centers. The rider remained stopped until the recording ended. A single encounter cannot isolate the cause of the model's braking.

**Lane departure** occurred despite the absence of a contact. On this straight, the left edge of the oriented ego bounds is x − 1.105 |cos h| − 2.1785 |sin h|, with x = 0 at the road center. It crossed into the opposing half at 37 of the 120 prediction instants, beginning at 8.3 s and reaching 0.446 m across at 10.3 s. This is a useful failure case to retain. The test did not use an oracle steering override or reduced precision.

## Rendering

The road shader uses surface normals, roughness, tire corridors, dark patches, snow and a reflected view on wet pavement. The reflection contribution increases toward grazing incidence. This approximation draws on the discussion of [wet material response by Sébastien Lagarde](https://www.fxguide.com/fxfeatured/game-environments-partc/). The scene uses local irradiance estimates from nearby lamps and the closest traffic, vehicle light sprites with a low-beam cutoff, and variation in the illuminated window masks. The sky combines HDR cloud radiance, a sun direction control, a horizon gradient and a time-dependent twilight color. Night and wet lighting are art-directed approximations. The pool shape under some headlights is too strong. A volumetric transport and radiometric reference comparison remains necessary.

The third build adds irregular terrain, overhead cables, masonry, provincial houses and detailed worksite equipment. [Asset sources and changes](assets.md) include GLB texture repacking. Worker poses and equipment are static. Cyclist legs, traffic wheels and leaves still need additional animation. Snow uses fixed wheel tracks and has limited accumulation on other surfaces.

## Review

An independent reviewer scored the prototype **80/100** for the measured operating point, including the prior verified native C1 integration. The biggest remaining gaps are scene realism and behavior coverage. Sustained frame delivery, replay consistency and sensor geometry have narrow demonstrated conditions. The score does not establish real-world model performance or automotive qualification.
