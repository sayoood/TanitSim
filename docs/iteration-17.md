# TaniWorld 0.17 · Freight Pass

[Motorway film](../evidence/TaniWorld-freight.mp4) · [Paired front feeds](../evidence/TaniWorld-pair.mp4) · [Closing run](../evidence/TaniWorld-pass-close.zip) · [Yielding run](../evidence/TaniWorld-pass-yield.zip) · [Decision summary](../evidence/freight-pair.json)

Select **Freight Pass** and **Route pilot**. The first car to come up from behind on the right decides whether to pass a slower delivery truck. Try a starting offset of **56 m** under Traffic to reproduce a canceled signal. The normal starting offset is 49 m. A6 overtaking can be disabled or applied to other starts. The original thirteen starts retain their previous traffic behavior by default. Camera and driver input modes are unchanged.

![The same car approaching two different ego trajectories](../evidence/freight-pair.jpg)

## A controlled comparison

Each 12-second example has 241 states and 363 images from three views. The 960 × 512 front feed includes 121 depth and instance pairs. Select **front** in Replay, open Analysis with **I** and select a blue timeline entry. **Export lane decisions** downloads the underlying records. In the example ZIPs car 5203 starts 56 m behind the ego. Both drives share identical ego, vehicle and pedestrian state at all 81 sampled times through tick 240. All 123 RGB files and 41 pairs of maps through that tick compared byte-for-byte equal. The only commanded change is to release the accelerator and request 15.5% brake for ticks 240–409 of the second drive, then give control back to the route pilot.

| Observation | [Keep accelerating](../evidence/TaniWorld-pass-close.csv) | [Yield briefly](../evidence/TaniWorld-pass-yield.csv) |
| --- | ---: | ---: |
| First left signal | Tick 283, 4.717 s | Tick 259, 4.317 s |
| Decision | Cancel at 341, 5.683 s | Commit at 325, 5.417 s |
| Rear bumper gap at decision | 21.11 m | 26.33 m |
| Established in passing lane | Did not cross during this recording | Tick 530, 8.833 s |
| Distance covered by ego | 229.59 m | 177.53 m |
| Contacts / traffic interventions | 0 / 0 | 0 / 0 |

In the first case, the projected follower acceleration reached −3.109 m/s², exceeding the permitted braking magnitude of 3.1 m/s². The signal was withdrawn. In the second case, the follower left space and car 5203 moved across. The interval shown in the film uses the archived 10 Hz front feeds. Each outline encloses the car's visible pixels in that feed. The graphs use actual lateral positions.

## Model and implementation

The longitudinal calculation follows the [Intelligent Driver Model](https://traffic-simulation.de/info/info_IDM.html). With speed v, free speed V, comfortable acceleration a, braking parameter b, desired headway T and net gap g, the target gap is 2.37 m plus the positive part of vT + v(v − vLead)/(2√(ab)). The requested acceleration is a × (1 − (v/V)⁴ − (targetGap/g)²). Acceleration and braking are bounded before integration. The simplified [MOBIL lane-change model](https://traffic-simulation.de/info/info_MOBIL.html) inspired the benefit calculation. Each car compares its change in acceleration with the penalty it would impose on the new follower, weighted by the courtesy setting. A keep-right bias, a reservation against conflicting swaps, front and rear closing motion, room to finish the maneuver and a recheck delay constrain individual decisions. A stopped car can veto a change. The two freight trucks may return to the outside lane but do not initiate an overtake.

Drivers re-evaluate throughout the 66-tick announcement. A commitment enters a 206-step lateral move with quintic fraction 10u³ − 15u⁴ + 6u⁵. The car occupies both lanes during the crossing. An early reversal eases the rate of that fraction, limiting the sudden yaw seen in the initial prototype. A cubic B-spline through four-metre centreline samples supplies the motorway pose. Two travel-distance corrections per tick preserve the requested ground speed through the bend and lane change. A separate 141 m smooth taper ends upstream of the transition to the rural corridor. Braking-distance constraints now propagate through the initial traffic order so a driver approaching a stationary starting car has room to brake.

The recorded decision time is the tick being integrated. Signal, commit and cancellation fields describe the pre-move traffic state. Completion fields use the accepted end pose of that tick. Lane 0 denotes the passing lane and lane 1 the outer lane relative to the direction of travel. Actor −1 refers to ego. Rear gaps and modeled follower accelerations refer to the target lane. Blank CSV cells mean no corresponding observation. All nearby events can be exported. The timeline highlights ego-related maneuvers and the scenario vehicle 5203.

The original [CC0 truck mesh](https://mint.gg/free-3d-models/white-box-truck) now carries two alternative cargo bodies with original texture work, separate lamp clusters, plates, corner strips, hinges, support rails and bumper. It remains a rigid visual model with static wheels. Collision and annotation volumes are boxes. The outside-lane freight speed, approach offset, follower limit, density and courtesy are controls for experiments. These are engineering assumptions, with no calibration to a naturalistic traffic dataset.

## Motion audit

[54-run results](../evidence/overtakes.json). Each 56 s route uses one of three seeds, three traffic configurations and six approach and braking conditions. The recorded analysis counts every 60 Hz simulation tick. The sweeps turned off pedestrians and district, overhead and circulating traffic to isolate the motorway. The paired recordings separately kept those actors enabled. The 54 drives covered **69.947 km** and included 718 commitments, 700 completions and 30 cancellations. Some maneuvers were in progress at the end of their run. There were zero reported ego contacts or emergency interventions. The sampled A6 checks found no actor overlap, median intersection or width exceedance. Width checks use the half-width at the actor centre. They do not prove continuous swept clearance.

| Metric | Result |
| --- | ---: |
| Peak lateral offset rate | 2.021 m/s |
| Peak second derivative of lateral offset | 1.812 m/s² |
| Maximum modeled follower braking at commitment | 2.432 m/s² |
| Minimum distance between ego and 5203 footprints | 1.611 m |
| Maximum pilot braking magnitude in the sweep, excluding scripted overrides | 4.227 m/s² |
| Maximum ground-speed error over stations 695–2498 m | 0.000031 m/s |
| Maximum ground-speed error through station 2507 m | 0.116 m/s |

The earlier path advanced road station directly and produced speed spikes through a bend. In an independent four-actor test, the corrected maximum speed discrepancy fell from 1.04 m/s to 0.000013 m/s on the spline portion. The last few metres at the boundary with the legacy rural model still show a discrepancy. The worst finite difference of scalar ground speed reached 9.025 m/s² there, versus 7.2 m/s² up to station 2498. The lateral figures measure lane offset only and exclude centripetal acceleration. The earlier station 2306 false full-brake event involved a truck that was still abreast and would be clear before the taper. Correcting that prediction and anticipating the lower speed limit reduced peak deceleration in these trials.

### Late cut-in limitation

A deliberate challenge with a 90-tick full-throttle steer into the path of car 5203, followed by full braking, triggers a nonphysical traffic stop. The overlap guard forces 5203 from 21.84 m/s to rest at tick 122. The contact count is zero. This illustrates why contacts alone are insufficient. Replay marks such interventions separately with a speed loss. Each guard event in the archive stores the source participant, blocker when identifiable, exact tick, pose, speed change and cause. Test tools can inspect the traffic_interventions column alongside contacts. These stops prevent interpenetration. They do not model impact mechanics or constitute a successful avoidance.

## Compute and review

The [66 s wall-clock drive](../evidence/continuous-maps1-optics-zone13-66.json) retained default traffic, six 960 × 512 optical feeds at 10 Hz and depth plus actor IDs on CAM_F0. Chrome on the RTX 4060 displayed 59.87 fps at Balanced 1280 × 720, with 25.6 ms at the 95th percentile and a 65.7 ms worst display interval. Over 66.0054 s wall time the simulator advanced 3,960 ticks. All 3,966 JPEGs and 661 label pairs were present without timing gaps. Eight clips totaled 523.83 MB. The active queue reached 15 MiB and sampled main-thread JavaScript heap reached 224 MiB. The final flush took another 230 ms. The route pilot supplied controls. GPU and worker memory and native REFe inference are outside this result.

All 92 automated tests passed. The reviewer reproduced the initial stopped-leader clamp, abrupt retreat, curvature error, terminal taper and repeat-lap truck issues. Retests after the fixes included a 700 s stopped-ego drive and default compatibility checks for all prior starts. The continuing development score remains **80/100** including version 16 native evidence. With only this version's checks, the rubric awards 75/100 after the timed trial. Internal sensor geometry and timing 25, appearance 10, driving behavior 10, throughput evidence 15, replay 10 and integration 5. Real appearance and traffic remain at half credit.

For reproduction run `node tools/overtakes.mjs --long`, `node tools/freight-record.mjs`, `node tools/pair-film.mjs`, `node tools/evidence.mjs --freight` and `node tools/continuous.mjs 66 13 --lens --maps=1`. The two films use deterministic stepping or archive playback and are independent of wall-clock benchmarking.

