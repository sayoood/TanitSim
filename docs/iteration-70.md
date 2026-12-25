# 70 · Pause, turn and resume

[See the turn before and after the junction repair](../evidence/TaniWorld-keyboard69.mp4) · [Measured browser checks](../evidence/hold70-installed.json) · [REFe and browser review](../evidence/review70.json)

## Keyboard driving

On Central Boulevard, **W** or **Up** applies power. **A/D** or **Left/Right** steers. **P** pauses or resumes. When the car is stopped against an obstacle, tap **X** and use **W** to reverse. To return to Drive, stop and tap **X** again. The first side street is a short branch with a marked end. [Junction geometry and limits](iteration-69.md)

[Watch both keyboard trials](../evidence/TaniWorld-resume70.mp4) · [Installed keyboard log](../evidence/roll70-installed.json) · [Staging log](../evidence/roll70-stage.json) · [Browser test](../tools/roll70.mjs)

![Drone and front view at the pause](../evidence/resume70.jpg)

The [earlier fix](iteration-69.md) removed the false collision across clear asphalt. This follow-up exercised that junction with the normal browser clock and default traffic. The Q4 was already turning when the test pressed P, held the steering key through the pause and pressed P again. The car stayed at its actual velocity and heading during the pause. The contact count stayed at zero after both turns. These were high-speed regression exercises. They do not demonstrate safe approach speeds or autonomous yielding at a crossing.

| Installed run | Heading at pause | Held interval sampled | East position after turn | Contacts |
|---|---:|---:|---:|---:|
| [W and D](../evidence/roll70-installed-w-pause.jpg) | 45.1° | 1.123 s | [26.17 m](../evidence/roll70-installed-w-exit.jpg) | 0 |
| [Up and Right](../evidence/roll70-installed-ArrowUp-pause.jpg) | 46.9° | 1.109 s | [26.17 m](../evidence/roll70-installed-ArrowUp-exit.jpg) | 0 |

The two panes are separate keyboard runs. The [video renderer](../tools/film70.mjs) used their recorded key events on the 60 Hz simulation clock. It verified 151 and 152 sampled states against live browser logs, including position, speed, steering, contacts and heading. The [encoder](../tools/encode70.mjs) presents the runs at 30 fps, holds the measured pauses to the nearest video frame and holds the last right-hand image for two extra frames. [Video metadata](../evidence/resume70.json)

## A stationary car can still see moving traffic

The renderer now retains the paused scene in the browser compositor. A car waiting in Drive continues to simulate traffic, draw frames and run the camera schedule. The reduction in draw calls applies to an explicit pause and the end of replay. A change to view, camera, environment, dimensions, quality, selected frame or outstanding controller request refreshes the display. This also covers a replay image that finishes decoding after a seek. The change adds no saved render target or per-frame readback.

The [Chrome test](../tools/hold70.mjs) counted calls to the four WebGL draw methods on the world canvas. The browser ran in headless mode on the RTX 4060, starting at 1280 × 784 in Balanced mode. It uses window animation callbacks, the real keyboard handler and a newly recorded Q4 clip. Each measurement starts after at least four callbacks to allow the view to settle.

| Paused view | Refreshes | Draw calls in 0.69 | Draw calls in installed 0.70 |
|---|---:|---:|---:|
| Drive, drone | 60 | 85,560 | 0 |
| Front | 8 | 9,832 | 0 |
| Cabin | 8 | 19,584 | 0 |
| Sensor | 8 | 9,824 | 0 |
| Recording, Eco | 24 | 21,816 | 0 |
| 3D replay, Eco | 24 | 21,816 | 0 |
| Recorded JPEG | 24 | 0 | 0 |

All 16 intervals retained their paused tick. The two captured [paused](../evidence/hold70-installed-pause.jpg) and [retained](../evidence/hold70-installed-retained.jpg) screenshots matched byte for byte. Switching to [Front](../evidence/hold70-installed-front.jpg) produced a different image. Refreshes and physics resumed after leaving replay. The trials used separate launches, so the exact tick at which P arrived varied. Draw call counts do not measure power savings. Browser compositing and input handling continue.

[0.69 log](../evidence/hold70-before.json) · [Staging log](../evidence/hold70-after.json) · [Installed log](../evidence/hold70-installed.json)

## REFe speed and fidelity

The [one-return experiment](../tools/pair70.py) ran the real C1 model on 90 four-camera observations. They comprise six samples each from seven earlier drives, plus 24 daytime and 24 nighttime observations of a Q4 following traffic. These time-correlated images reuse [the seven drives](../evidence/guard56.json), [day](../evidence/surface-inference67.json) and [night](../evidence/surface-inference68.json) saved native FP32 results. This measures inference on archived inputs. It does not evaluate closed-loop success or the new graphics build.

Every worker decodes two current JPEGs at 960 × 512. The vision engines have mixed FP16 and FP32 arithmetic. The four camera views retain the same 1,920 patch locations each. The two workers compute local attention means, normalization terms and projected visual features using the [paired attention identity](iteration-33.md). CUDA graphs replay fixed-shape work with new inputs. The first development run failed a comparison because the static position and register tensors had to stay allocated for graph replay. The revised code keeps them alive and checked both worker outputs against a second eager TensorRT execution context at 15 evenly spaced observations.

The front and left cameras run on the coordinator. The right and rear camera worker returns its features once. This avoids [four sequential query exchanges](iteration-55.md) but uses more bytes. The local test ran these workers **serially on the same PC** and copied the response through pinned host memory. No packets went to the Spark. The constitution check showed an active extraction lease on the shared machine. No service or model was changed there.

### Numerical result

The compressed returns keep register means and log normalizers in FP32. Only the projected right and rear features for scoring change precision. The 8-bit version uses a signed integer per value and one FP32 step per block of 64 values. The maximum absolute value in the block maps to 127. The 16-bit version casts those features to FP16. Neither mode quantizes the reference model.

| Configuration | Return bytes | Serial median | Serial p95 | Full decisions below 100 ms |
|---|---:|---:|---:|---:|
| Installed four-camera TensorRT graph | Local | 173.56 ms | 178.28 ms | 0/90 |
| Two workers with FP32 return | 4,198,400 | 179.47 ms | 183.60 ms | 0/90 |
| Two workers with FP16 scoring features | 2,232,320 | 179.21 ms | 183.50 ms | 0/90 |
| Two workers with 8-bit scoring features | 1,310,720 | 179.08 ms | 183.34 ms | 0/90 |

Timings start with JPEGs in memory and include control readout. The installed engine uses four decoding threads and includes rig validation. The split timings sum separately synchronized phases with two decoder threads, excluding rig validation and research checks. The experiment alternates full-engine and split order, reverses worker order and rotates the return formats. Timing excludes scene rendering, camera acquisition, HTTP, model loading and warmup. Performance depends on PC load. In a separate preliminary trial the PC worker plus final head took a median 147.69 ms. The table comes from the full comparison with pre-test GPU utilization samples of 25%, 2% and 3%.

* All four configurations matched the top proposal and pedal category of native FP32 in 90/90 observations. None matched its complete output digest or exact controls. The largest displacement between corresponding waypoints was 0.116 m during the night approach at tick 1410. The largest normalized control difference was 0.00246.
* Both compressed returns matched the FP32 return’s selected trajectory coordinates and controls exactly in 90/90 observations. The winning scores changed by up to 0.0000181 and 0.0003614 respectively. These are sample comparisons. A score change can still flip a close ranking. The standard engine remains unchanged and native FP32 remains the reference.
* The 8-bit return cuts the single-response bytes by 68.8%. Its **PC portion alone** took 92.54 ms median and 94.93 ms p95. This excludes the entire second worker. To reach the control deadline both workers would have to complete before the final head starts. At a hypothetical 2.5 Gbit/s without protocol overhead, after subtracting the two uploaded JPEGs, response bytes and measured final head, the second worker would have 88.43 ms median. Browser costs and network overhead would reduce this further. No live two-device result exists. No timing here establishes a 10 Hz control loop.

### Alternative tested and rejected

[Token Merging](https://arxiv.org/abs/2210.09461) and [Token Pooling](https://arxiv.org/abs/2110.03860) motivated a [separate spatial screening experiment](../tools/patches70.py). Instead of a learned grouping, this trial used static groups with one original position per group. It retained the class and register tokens, then restored a 32 × 60 feature grid per camera before the position and planning heads. The 24 decisions are three commands on each of eight development frames, with the older controller. They are separate from the 90-observation comparison.

The full PyTorch autocast trunk matched 24/24 FP32 winners. Selecting alternate patches immediately matched 8. Keeping the full front view and taking one patch per 2 × 2 group elsewhere after two transformer blocks matched 18, the best reduced result. The worst displacement in that version was 2.86 m. None of the eleven reductions was installed.

[Full screen output](../evidence/patches70-screen.json) · [Worker results](../evidence/pair70.json) · [Recalculation script](../tools/review70.mjs)

### Reproduction

Run the browser checks with the project dependencies and GPU-enabled Chrome. The reference flag selects the [archived modules](../tools/display-69.json). The installed flag labels measurements taken from the installed project. The Python experiments require the existing private C1 checkpoint, recorded samples, PC TensorRT engines and verified Python environment. The reports contain no weights or engines.

```text
node tools/hold70.mjs --disk --ref
node tools/hold70.mjs --disk
node tools/hold70.mjs --disk --installed
node tools/roll70.mjs --disk
node tools/roll70.mjs --disk --installed
node tools/film70.mjs --disk
node tools/encode70.mjs
python -B tools/patches70.py
python -B tools/pair70.py
node tools/review70.mjs
node --test tests/*.test.mjs
```

All 282 simulator tests passed on staging and on the G drive installation. The numerical and browser checks are automated. They do not measure photorealism or establish closed-loop driving ability.