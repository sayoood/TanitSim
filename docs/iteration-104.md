# TaniWorld business presentation

[Open the player](showcase.html) · [Full HD MP4](../evidence/TaniWorld-Business.mp4) · [720p MP4](../evidence/TaniWorld-Business-720p.mp4) · [Previous six-minute edition](../evidence/TaniWorld-Edition.mp4)

The business edition runs 7 minutes 36 seconds. Its 15 chapters include the original Graph editor and Tanit Garage demonstrations, followed by 96 additional seconds before the closing drive. The three shorter films remain individually selectable. Both MP4 files have embedded chapters for compatible players. The local player also provides direct chapter buttons.

| Start | Chapter | What the viewer sees |
|---|---|---|
| 04:38 | Run graph | Input wiring and live telemetry |
| 04:56 | Tanit Garage | Bay selection, reverse parking, a ramp and parallel parking |
| 05:38 | Ramps and parking | An EV charging bay, uphill start, controlled descent and stop |
| 06:12 | TanitRL Gym | Recorded actions from a learned speed controller, with cumulative reward |
| 06:30 | Orchard Circle | A Q4 follows the third exit in daylight and continues at night |
| 06:50 | REFe comparison | Two camera comparisons at matched poses with native FP32 predictions |
| 07:14 | Repeat a drive | Closing sequence and credits |

## What the footage demonstrates

The new hill starts use a [scripted parking pilot](iteration-102.md). The [TanitRL Gym replay](iteration-98.md) uses the earlier level-force model, before ramp gravity was introduced. The new Orchard Circle drive is from version 0.103.0 with the route pilot. The hour changes between the two shots. The [REFe comparison](orchard-compare.html) uses recorded camera images and offline inference. The film includes earlier simulator builds and trials at simulation speed. None of the video frame rates measure the live inference rate.

The [new driving sequence](../tools/studio104.mjs) samples every second physics tick for 600 frames between ticks 900 and 2098. The [capture log](../evidence/studio104.json) records the poses and lighting change. The [comparison sequence](../tools/compare104.mjs) operates the same divider as the interactive review. [Edit decisions](../tools/program104.py), [titling and assembly](../tools/premiere89.py) and [music and stereo mix](../tools/score89.py) use the local production footage. The edit reuses existing intermediate clips in cuts89 and cuts93. The delivered MP4 files play independently of these intermediates.

## Verification

The full-size file is 854,619,305 bytes. The smaller version is 174,004,472 bytes. [Container and digest checks](../evidence/moviecheck104.json) verified 13,680 H.264 frames at 30 fps, a 456-second stereo AAC track at 48 kHz, and 15 chapter timestamps in both files. A [full decode](../evidence/decode104.json) measured −15.9 LUFS integrated and −1.7 dBFS true peak for each. The two delivered files were SHA-256 checked against their local masters.

The [installed player test](../evidence/viewer104-installed.json) visited all 22 chapter selections across the main film and three shorts at each of two browser widths. [Desktop](../evidence/viewer104-installed-1440.jpg) · [Phone width](../evidence/viewer104-installed-390.jpg). Both tests ran in Chrome on the PC.
