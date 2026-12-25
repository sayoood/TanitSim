# Iteration 21 · Junction recovery and Spark measurements

[Before and after film](../evidence/TaniWorld-junction.mp4) · [75 second comparison](../evidence/TaniWorld-junction-4500.jpg) · [Raw film states](../evidence/junction-film.json) · [Spark manifest](spark-manifest-21.md)

## Repeat launch and simulation recovery

A second Windows launch previously failed with EADDRINUSE. The launcher now verifies five responses on loopback, including the actual landing page and physics script, within 2.4 seconds. It opens the running copy on the original port. The check compared bytes, used no redirects and succeeded on the user's existing 4173 instance. An unrelated listener stays untouched. An alternate port creates a different browser storage origin, so use 4173 for existing recordings.

The screenshot showed manual mode and a stationary car at about 190 m. Its exact inputs are unknown. An independent reviewer reproduced a circular wait in which car and walker each yielded to the other. The 25 s film compares the same deterministic driver on two builds, including a cut forward to elapsed time 75 s. At that point the previous walker was frozen at 3.10 m lateral. The revised walker was at 8.68 m and moving at 1.90 m/s. Its follower waited at 170.35 m instead of blocking the crossing. Manual driving remains under human control.

The new queue check requires space beyond the far stripe, accounting for bumper length, headway, lane and conservative stopping travel. Walkers begin early enough in the clearance phase. Transverse queues check the complete crossing before release, then their swept lane after commitment. Resting queues skip a late launch just before amber. A companion spawn correction bounds initial speed near a blocked stop. Physical contact guards stay enabled.

## What was measured

- [Earlier sweep](../evidence/junction-before.json) and [corrected sweep](../evidence/junction-after.json) hold a driver at three targets for four seeds and release the car at 80 s. Across 12 runs of 132 s, 26,622 stopped main-road vehicle ticks overlapped a zebra before the change. The new count was zero. Maximum continuous stopping anywhere in the junction dropped from 47.45 s to zero. After release 82 rear bumpers cleared the far stripe. Both sweeps counted 82. The improvement was clearing the crossing while waiting. This sweep excludes side traffic from its stripe counters.
- [Independent approach checks](../tests/junction.test.mjs) cover an additional side-road conflict and the keyboard sequence. The driver pressed W on ticks 0–235 and 1170–1295, braked on ticks 816–1169 and from 1296 through 5999 and coasted in between. The car reached 189.95077 m. Following the switch to pilot at 100 s it traveled another 387.93 m by 160 s. No sustained zebra or junction blockage, red entry, overlap with walker 1001, contact or emergency clamp was found in the four retests. A driver physically parked on the crossing at 177.6 m prevents legal walker entry until release.
- [Traffic sweep](../evidence/traffic-junction.json) covers 15 default and two dense starts over 90 s each, with 711 side passes and zero counted overlaps, red entries, contact events or clamps. These broader traffic counters use the older station convention. The junction checks above use front and rear extents. Coverage is finite.

## Is native C1 real time on the DGX Spark?

No. [All 36 paired measurements](../evidence/spark21a-metrics.json) used four 960 × 512 images at each tick from the wet keyboard run and the straight instruction. The independent reviewer verified all 144 JPEGs against the drive. The test excluded network transfer, startup, archive access and digest generation. CUDA synchronizations bounded preparation, model and selection.

| FP32 path on GB10 | Median | p95 | Network forward median | Within 100 ms |
| --- | ---: | ---: | ---: | ---: |
| Eager | 693.61 ms | 698.17 ms | 685.30 ms | 0 / 36 |
| Graph with parallel JPEG and cached geometry | 690.72 ms | 696.71 ms | 682.91 ms | 0 / 36 |

The graph saved 0.42% at the median. No sample reached even 400 ms. All graph raw output hashes, plans and control values equalled the same-device eager results. Against Windows FP32 the path index agreed in all 36, but zero raw hashes and zero full selected outputs matched. The largest horizontal endpoint difference was 0.01181 mm and the largest normalized control difference was 0.000002623. [PyTorch's numerical accuracy guidance](https://docs.pytorch.org/docs/stable/notes/numerical_accuracy.html) explains why arithmetic across implementations can differ. The exact acceptance criterion rules out replacing the Windows reference on that evidence.

A 10 Hz loop requires nearly 7× current Spark speed before transport. Eliminating preprocessing alone would leave 685 ms. The next performance experiment should isolate the dense vision backbone, track the complete trajectory and score tensors, and test the same bytes across hardware. Smaller inputs, low precision and asynchronous stale actions change the contract. The production selection remains native full-resolution FP32. These timing results apply to the offline camera evaluation only.

## Review

The reviewer independently checked startup mocks, driver recovery, the fixture and the paired outcomes. Cumulative engineering score **80/100** carries forward the prior endurance and native trials. No new credit for photorealism, safety validation or on-time control. The updated four launcher tests passed, including a deliberately incomplete server.
