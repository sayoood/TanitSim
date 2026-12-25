# Promenade road markings and the Q4 right turn

In **Weather & time → Promenade markings** select **Solid centre + arrows** before the trip. The original dashed line remains the default. The alternative adds raised, weathered directional arrows to both entrances. Each is 4 m long, 0.70 m wide with a 0.15 m stem. The plan dimensions use [Cerema, IISR part 7, annex B.2](https://equipementsdelaroute.cerema.fr/IMG/pdf/IISR_7ePARTIE_VC_20160215_cle217e65.pdf#page=59) as a reference. Placement and 4 mm thickness are simulation choices. These markings do not change navigation, contact or steering.

[Compare both runs on video](../evidence/TaniWorld-paint60.mp4) · [Dashed](../evidence/paint60-dashed.jpg) · [Solid](../evidence/paint60-solid.jpg) · [Replay](../evidence/paint60-replay.jpg)

## Did clearer paint change REFe’s driving?

Both continuations restore the [previous Q4 test](iteration-59.md) at tick 2232 (37.2 s). The dashed restart reproduced all four original input image hashes at that tick. Adding paint changed all four. From there each arm received straight commands and independent fresh images every 0.1 s of simulated time, with physics at 60 Hz. Neither had contact or a brake intervention during the continuation. Neither completed the exit. These are paired continuations of a run with camera brake enabled, so they cannot establish unassisted turn performance.

| Marking | Decisions | First centre error > 1.85 m | Off route at | Final x | Median / p95 response |
|---|---:|---:|---:|---:|---:|
| Dashed | 425 | 49.97 s | 79.67 s | 33.507 m | 192.3 / 210.0 ms |
| Solid + arrows | 419 | 48.15 s | 79.08 s | 36.166 m | 182.5 / 189.3 ms |

Neither reached x > 37 m. None of the 844 replies met 100 ms. CPU tests overlapped part of the dashed run, so this comparison cannot attribute latency changes to paint. See the [measurements](../evidence/paint60.json), [paired test](../tools/fork59.mjs) and [frame verification](../tools/fork-film59.mjs), both with `--paint60`.

## Where the selected path conflicts with the road

On the straight receiving section the centre line is z = 92 m. The [lane audit](../tools/market-lanes.mjs) projects each selected proposal from two possible longitudinal origins, 1.4 m and the Q4's 1.324 m rear offset. Before rear-axle crossing, 119 dashed and 60 solid proposals scored at least 0.99 for driving direction while entering the opposing half under both projections. Body centres crossed at ticks 4636 and 4602. This is a geometric diagnostic, separate from the training metric. See [the full measurements](../evidence/market-lanes60.json).

For model investigation use the [CSV index](../evidence/training60.csv) or [JSON index](../evidence/training60.json) of **the original 80 s drive**. The [indexer](../tools/training60.mjs) ties each sample to four archived camera paths and hashes. At 99 decisions between ticks 3330 and 4668 the body centre was still on the intended half but the high-scoring path entered the opposing half under both projections. At 61 it went at least 1 m inside. The body centre crossed at 4670, the rear axle at 4759. Only two disjoint four-second windows fit the selected samples (ticks 4248 and 4488). All come from one incident. Keep this entire drive and its branches in the same split.

## Verification

238 automated checks passed. Fourteen targeted checks were repeated on the installation. A [browser test](../evidence/paint60-browser.json) verified the preset, trip lock and replay. The [short pilot recording](../evidence/paint60-pilot.zip) is a simulator-driver rendering check, with nine rows and 20 images. The paired REFe test above supplies the driving evidence.
