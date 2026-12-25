# 63 · Crossing the curb and starting in a queue

[Watch both pedestrians from street to sidewalk](../evidence/TaniWorld-ped63.mp4) · [Inspect a frame pair](../evidence/ped63-comparison.jpg) · [Open the frame checks](../evidence/ped63-film.json) · [Open the motion tests](../evidence/ped63-tests.json)

## The reported toe and turn defects

The shoes were part of the same captured surface as the lower body. The earlier walking deformation bent them and exaggerated the pitch of the original pose. The crossing state also reversed the pedestrian's heading immediately after arrival.

In [footfall.js](../src/footfall.js) the two legs are traced from their soles across coincident vertices at UV seams. Rigid shoe transforms account for the original sole angles. Each stride stores the support foot in world space. The swing travels over the curb and the heel and toe sample local elevation. Knees, coat and arms blend farther up the body. The same pose is used in the camera, shadow, depth and instance passes. The crossing path now curves onto the sidewalk. The walker slows, takes a settling step, pauses and turns gradually. The return still respects the signal.

Both featured walkers previously changed heading by **180° in a single simulation tick**. The largest observed change is now **2.34° at 60 Hz**. The 22-second film aligns the two runs at each curb arrival, since the landing times changed. It contains 440 paired frames at 20 fps. Sampled instance and depth renders included the lower legs. In a separate 114-second test, three walkers completed 12 crossings. Horizontal slip of their planted model anchors was below 1e-10 mm per tick. That checks the constraint numerically. It cannot rule out individual shoe vertices intersecting a curb or a coat intersecting a leg. Only two underlying pedestrian scans have this fit.

## Other road users

Select **Traffic & pedestrians → Traffic response → Progressive starts** and restart the scenario. New interactive runs use that setting. Reference runs remain available. Different rise rates govern car, truck, bus and bicycle starts. Rate limiting applies only to positive traction and leaves emergency braking and active passing decisions intact. A short brake light hold reduces flicker. The cyclist's distance advances a pedal cycle and a small lean. Full rider articulation remains open. Labels now include more of the crossing phase and the actors' motion and light states.

| Check | Result | Remaining issue |
| --- | --- | --- |
| Four 160-second blocked-junction and release cases | 14 of 14 monitored crossings completed. Zero reported contacts, overlaps, red entries or emergency clamps | Peak deceleration still reached 7.2 m/s² |
| Four paired 36-second route pilot tests | Peak first-tick motor acceleration fell from 2.70 to 0.109 m/s² or less. Zero contacts or clamps | Peak positive jerk fell from 162 to 6.52 m/s³ on three routes and 88.01 on the fourth. The 99th percentile increased to about 6 as the ramp spread across more ticks |
| Bicycle test | Yielding lasted 52 ticks versus 48. Both cases completed without contact | A single encounter gives limited coverage |

Reproduce with `node tools/motion63.mjs`, `node tools/people63.mjs --disk` and `node tools/encode63.mjs`. The latter two require Chrome, Playwright, FFmpeg and ffprobe. The film uses the archived display code for both cases. These are simulator behavior checks. No learned driver was evaluated here.
