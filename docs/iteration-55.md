# Why two Market runs diverged

[Market right turn · two launches](../evidence/TaniWorld-repeat55.mp4) · [Per-tick data and archive hashes](../evidence/repeat55.json) · [Earlier controller tests](iteration-54.md) · [Low-speed correction](iteration-56.md)

**A match at launch did not predict an identical drive.** Two clean Chrome processes saw identical camera JPEGs on the first observation. At 0.1 s the front, right and rear images differed. The chosen trajectory and controls changed at that step. The first sampled state difference appeared at 0.15 s. At 0.6 s the winning proposal index differed too. Both drives crossed on red.

## How to check a launch

In **Navigator**, choose **REFe · synchronized → Sync JPEGs → Standard**, then **Camera startup → Check repeatability**. The default skips this check. The test takes nine stationary sets and continues up to fifteen if the last four disagree. It compares all four encoded views. Cancel or Escape returns to the previous drive. A warning allows the drive to continue if the check fails. No check image is used as the first observation. The simulation starts with a new capture and compares it against the last check set.

The first recording part stores elapsed time, the per-pair change masks, the first live comparison and the verdict. The bits for front, left, right and rear are 1, 2, 4 and 8. The [browser checks](../evidence/control55.json) covered both ways to cancel before model dispatch. The panel probed bridge availability at /runtime on opening. No observation was submitted. [Navigator screenshot](../evidence/nav55.jpg)

## Closed drives

A6 Sportback, 9 → 8, reference dynamics, short horizon with DDC, both signal positions, standard JPEGs, calibrated four-camera C1, FP16 TensorRT vision and FP32 planning, six 60 Hz simulation ticks per response. No simulator pilot drove these runs. Each film pane plays the actual 960 × 512 front stream in simulation time and holds the last image after termination.

| Run | Stationary test | Red crossing tick | End | Replies | Median / p95 latency |
| --- | --- | ---: | --- | ---: | --- |
| 0.54 archive | Off | 574 | Vehicle contact | 134 | 188.7 / 199.8 ms |
| 0.54 installed repeat | Off | 572 | Vehicle contact | 113 | 193.6 / 202.8 ms |
| 0.55 A | Matched, 2.539 s | 571 | Vehicle contact after 54.03 m | 112 | 189.7 / 199.3 ms |
| 0.55 B | Matched, 2.500 s | 597 | Off route after 69.03 m, one traffic clamp | 153 | 187.7 / 199.3 ms |
| 0.55 installed | Matched, 2.561 s | 573 | Vehicle contact after 54.05 m | 113 | 190.3 / 206.5 ms |

Across the three checked launches none of 378 replies met 100 ms. The two A/B change masks began with 10 twice, followed by six unchanged comparisons. The installed run began with 8 twice. All three live first masks were zero. The [installed repeat](../evidence/difference55-i.json) matched the archive on all views through the first nine sets examined by the pixel test. The complete sequence first diverged at tick 60. Equal terminal ticks in two runs do not establish equal drives.

## Separate rendering from encoding

The [fixed-pose probe](../tools/probe55.mjs) reused 16 saved world states and rendered four new camera images each time on the RTX 4060. It compared each later observation to the first pass at that exact pose.

| Probe | Changed RGBA | Changed JPEGs | JPEGs matching archive, including first pass |
| --- | ---: | ---: | ---: |
| [First launch](../evidence/probe55-baseline.json) | 60/320 | 40/320 | 376/384 |
| [Second launch](../evidence/probe55-second.json) | 0/320 | 0/320 | 384/384 |
| [No raw read](../evidence/probe55-serial.json) | Unmeasured | 54/192 | 238/256 |
| [Ten preparatory sets](../evidence/probe55-prime.json) | Unmeasured | 0/192 | 256/256 |
| [Ten sets and raw read](../evidence/probe55-prime-raw.json) | 0/192 | 0/192 | 256/256 |

Where RGBA was measured, the maximum difference was one 8-bit channel level. No changed JPEG came from an identical measured input. A [two-pose HDR probe](../evidence/probe55-layers.json) also saw first-pass differences upstream of the lens pass for all eight camera/pose pairs. It adds synchronous readback and changes timing. This evidence does not isolate a particular driver, shader or render stage as the cause. The successful stationary tests did not remove sensitivity in a moving drive.

## Split-GPU research

The [offline calculation](../tools/split_score.py) assigns two current cameras to each worker. For a common query each returns the local attention mean and log of the sum of exponential weights. A softmax over the two log sums restores each worker's share of the global normalization. The coordinator combines the means and keeps residual connections and nonlinear layers in order. This identity holds in exact arithmetic. It changes floating point reduction order.

Previously the second worker would send 4,198,400 bytes including visual tokens. Holding projected keys and values locally costs 30 MiB per worker. The new design needs 266,240 initial bytes and four sequential exchanges of 65,536 bytes out and 67,584 back. The total **798,720 bytes per decision** is 81.0% smaller, excluding camera delivery and protocol overhead. At an assumed 2.5 Gbit/s this payload alone needs at least 2.56 ms. Round trips, host copies and synchronization add time.

The [42 observations](../evidence/split55.json) sample six evenly spaced recorded decisions from each of the seven updated drives. All four fresh images were used. Both workers ran **serially on the PC**. No traffic was sent to the Spark. The constitution check found another project using the GPU. No lease, job, file or service was created there.

* Serial compute median was 180.47 ms and p95 was 196.20 ms over 41 warm samples. The previous partition measured about 179.66 ms median on the same components. Each vision pair alone took about 81 ms median. No two-host latency has been measured.
* Compared with the previous paired computation, all 42 selected paths and controls agreed. Maximum score-logit change was 0.0000596. None of the raw tensor pairs matched exactly.
* Against native FP32, all 42 proposal indices agreed and 41 of 42 pedal categories agreed. Maximum point displacement was 22.64 mm. One unmarked-road launch changed from 0.06681 throttle to coast. The [follow-up](iteration-56.md) tests that discrepancy directly. This split remains offline.

## Reproduction and review

Run `node tools/repeat55.mjs a b i` then `node tools/quick-film.mjs --repeat55`. The tools verify trajectory controls, archive hashes, shared settings, sampled states, terminal conditions and frame count. [Raw pixel comparison](../tools/difference55.py) uses Pillow on the saved JPEGs. Use `python tools/split-score-test.py` for the double precision CPU identity tests and `python tools/split-test55.py` with the verified PC engine and weights for the full comparison. Two CPU checks and 215 simulator tests passed on 0.55.

Independent review scored the diagnostics 8/10 and speed 3.5/10. The reviewer confirmed the three changed camera streams, 120 decoded pixels differing by one level between A and B at tick 6, and the discontinuity at rest. The UI now explicitly warns that the drive continues after a mismatch. Scores express engineering judgment.

