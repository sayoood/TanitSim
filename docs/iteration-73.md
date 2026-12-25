# 73 · Keyboard recovery at the Q4 crossing

[Watch the same keys on both builds](../evidence/TaniWorld-recover73.mp4) · [See the unblocked crossing from 0.72](iteration-72.md) · [Inspect REFe camera timing](../evidence/TaniWorld-compare73.html)

![Two Q4s after the same reverse command](../evidence/recover73.jpg)

### Driving the installed build

Save any active recording and reload TaniWorld. At the first right turn on Central Boulevard, **W + D** or **Up + Right** takes the turn. If the Q4 stops against a real curb, release the accelerator, check behind and tap **X** at rest. The gear should show **R**. Briefly press **W** or **Up** to back out. If the status line suggests **A** or **D**, hold the suggested direction before applying power. Brake with **S** or **Down**, stop, and tap **X** again to return to Drive.

Two problems can look alike from the drone camera. The [earlier test](iteration-72.md) identified a false curb collision under a body overhang. That fix remains active. This test takes the corner more tightly and gets real tire contact. When the driver released D, the keyboard tried to center the wheels. The simulator rejected the next centering step because it swung the tire into the paving. On each reverse attempt, that steering step and the backward movement were attempted together and both were rejected.

The new [keyboard handler](../src/keyboard.js) retains the current wheel angle after a Q4 tire stop at a short street corner. It keeps that angle for up to 2.25 m of retreat, about half the vehicle length. Steering input takes priority. Forward motion, returning to Drive after backing, a different obstacle or a break in keyboard control releases the hold. A and D remain available while stopped. Wheel, gamepad, simulator driver and REFe controls are unchanged. Recording stores the command that actually reached the physics step.

The steering suggestion compares the existing angle and, when needed, full lock to either side. It samples 90 poses along the constant-curvature reversing arc, spaced 25 mm apart, and checks the steering sweep against the static corner. This is a geometric cue. It does not check for a moving pedestrian or car behind you. The simulator continues to test vehicle and pedestrian contacts on every step. The driver chooses the gear, direction and throttle.

### Browser test with normal traffic

[Previous build](../evidence/recover73-old.json) · [Staging](../evidence/recover73-stage.json) · [Installed](../evidence/recover73-installed.json) · [Video verification](../evidence/recovery-check73.json)

The screenshot had no key trace. These are reconstructions. The [browser test](../tools/recover73.mjs) drove from the default start, waited on the crossing until 02:19, applied power and began turning right 0.90 s later. Both builds reached the same front-right tire contact at tick 8416. Each released both keys, selected reverse one second later, waited 0.5 s, then applied full power for one second for a repeatable stress test. Brake application brought both cars to a stop before selecting Drive. This exercises the keyboard handler at 60 simulation ticks/s in Chrome with explicit clock advancement.

| Measurement | 0.72 | Installed 0.73 |
|---|---:|---:|
| Initial tire angle | 32.56° | 32.56° |
| Angle at reverse throttle | 19.24° | 32.56° |
| Distance under reverse power | 0.00 m | 2.12 m |
| Distance including braking | 0.00 m | 2.98 m |
| Speed at end of reverse power | 0.00 m/s | −4.16 m/s |
| Emergency traffic clamps | 0 | 0 |

The [encoder](../tools/encode73.mjs) checked the original JPEG digests, tick spacing and matching contact poses before encoding 141 frames at 30 fps. Every recorded state matched between staging and installation. Of 141 frame pairs, 11 matched byte for byte. Mean SSIM was 0.9999995 and minimum SSIM was 0.999997. SSIM measures repeatability here. It cannot establish realism.

### Sweep of turning inputs

The [sweep](../tools/sweep73.mjs) varied steering onset from 0 to 104 ticks in steps of two and duration from 12 to 54 ticks in steps of three. It applied full power from the same stationary diagonal pose on an empty road. Of 795 combinations, 704 produced a contact within 150 ticks and were used for recovery. Several command sequences reach the same contact. These counts describe the selected cases and do not estimate the probability of getting stuck in ordinary driving.

| Outcome during 1 s of reverse | Automatic centering | Retain angle | Follow the displayed cue |
|---|---:|---:|---:|
| No movement | 24 | 0 | 0 |
| Travel under 1 m | 89 | 6 | 0 |
| Additional contact onset | 167 | 10 | 0 |
| Shortest retreat | 0 m | 0.36 m | 2.12 m |

[All inputs and results](../evidence/sweep73.json) · [Regression tests](../tests/keyboard73.test.mjs)

The last column uses an explicit direction in ten cases. In each trial the test allowed 35 ticks to set steering before applying power. It checked the tire and body pose against the corner after every step. No test disabled a collision or teleported the vehicle. The tested starts cover this Q4 corner in one direction. Other road layouts, models, moving obstacles and different steering sequences remain outside the sweep. The installed and staged suites each passed all 294 tests.

The [arrow-key drive on the installed server](../tools/escape73.mjs) used a shorter right steering input with default traffic. It reached a rear-right tire stop, waited 4.4 seconds, then used X, Right and Up according to the displayed cue. The Q4 reversed 2.98 m including braking, switched back to Drive and cleared the warning without a second contact. [Status at rest](../evidence/escape73-key.jpg) · [After backing out](../evidence/escape73-clear.jpg) · [Key and pose log](../evidence/escape73.json)

## REFe timing with moving cameras

[Open the offline comparison](../evidence/TaniWorld-compare73.html) · [Independent recalculation](../evidence/review73.json) · [Native outputs](../evidence/native73.json) · [Camera scheduling outputs](../evidence/cadence73.json)

![Comparison viewer with the original front frame and diverging predicted paths](../evidence/compare73.jpg)

**Keep the four cameras current.** The most serious error from carrying older views appeared during a turn. At tick 714 the front view was current, yet the chosen trajectory differed from native by as much as 9.48 m at corresponding waypoints. The front-priority schedule picked the same plan on only 16 of 32 turn observations. Its median processing time crossed below 100 ms. Its p95 missed that threshold, and the loss of agreement rules it out for the live bridge.

### Method

This is an offline replay of archived feedback inputs from iteration 54. The 0.73 keyboard update and current street appearance were not part of those recordings. For each of seven scenarios, select 32 contiguous 10 Hz observations around the maximum absolute recorded yaw rate, moving the window inward at the clip boundary. These are deliberately selected clips. They cannot establish general driving quality. The experiment replayed original JPEG bytes, navigation commands and ego kinematics with the same C1 checkpoint, current arc tracker and DDC ranking. The native run used FP32 with TF32 disabled. All other runs used TensorRT mixed precision for vision and the FP32 planner. The installed bridge and camera settings are unchanged.

The [Deep Feature Flow paper](https://openaccess.thecvf.com/content_cvpr_2017/papers/Zhu_Deep_Feature_Flow_CVPR_2017_paper.pdf) uses optical flow to propagate features between key frames. This experiment measured a simpler baseline to isolate the cost of camera age. It stores the most recent image tokens per camera without warping. It does not extrapolate object motion or align features for vehicle rotation. Every decision recomputes the C1 planner on all four sets of tokens with current ego state and command. Each clip starts with all cameras fresh. The archive timestamps and rig must stay aligned and each camera's age is logged.

| PC path | Median | p95 | Below 100 ms | Same plan ID as native | Same pedal category | Largest path gap |
|---|---:|---:|---:|---:|---:|---:|
| Native FP32 | 1140.83 ms | 1152.61 ms | 0/224 | Reference | Reference | Reference |
| All four fresh, installed graph | 173.38 ms | 179.42 ms | 0/224 | 223 | 224 | 1.04 m |
| All fresh, two serial pairs | 179.10 ms | 186.20 ms | 0/224 | 223 | 224 | 1.04 m |
| Front every frame, rotate left, right and rear | 96.16 ms | 101.52 ms | 205/224 | 188 | 223 | 9.48 m |
| Alternate front/rear and left/right | 95.79 ms | 102.26 ms | 206/224 | 171 | 218 | 9.70 m |
| Installed FP32 review | 172.63 ms | 178.79 ms | 0/224 | 223 | 224 | 1.04 m |
| Experimental control review | 172.82 ms | 1309.44 ms | 0/224 | 224 | 224 | 0.098 m |

Times start with the in-memory JPEG packet and end after synchronized control readout. They include decoding of the views actually used and exclude archive reads, image rendering, acquisition, transport, model loading, warmup and the final diagnostic hashes. The native reference, two review passes and four interleaved comparison arms were timed separately on the same PC. Small median differences between experiments can reflect system load. Figures include all seven first-frame refreshes. The front-priority schedule can use 200 ms old features. Alternating pairs can use 100 ms old front features. Input age is measured at observation time, before adding compute time. Neither supplies four fresh 10 Hz views.

“Same plan” compares the winning candidate index. “Same pedal category” groups positive throttle, positive brake and coast. Path gaps compare corresponding forward and left coordinates of the 20 predicted waypoints in metres. They are differences between predictions, not measured distance from the road. None of the four unreviewed TensorRT arms reproduced exact FP32 controls on any of the 224 observations. With the same pair encoder running all cameras fresh, the front-priority arm agreed on 180 of 217 subsequent winners. That comparison excludes the seven identical starting decisions and helps isolate the camera reuse effect.

### Quality review

The installed [FP32 review](../tools/guard73.py) reran native inference at a top-two score gap of 0.0001 or less. It triggered twice and missed the change on the unmarked road at tick 96. There, the graph picked plan 16, native picked 18, and the graph's gap was 0.00022835. The maximum separation from the native path reached 1.04 m. [Review trace](../evidence/guard73.json)

The experimental [control comparison](../tools/decision73.py) keeps the 0.0001 rule. For gaps up to 0.001 it also computes what both leading candidates would command. It reruns native if they steer to opposite sides, request different pedal categories or differ by at least 0.05 on any normalized control. All comparisons use current camera images. The thresholds are experimental choices made after seeing the missed decision. This makes the 224-frame replay a development set. [Control comparison trace](../evidence/decision73.json)

The control comparison caught tick 96. It reproduced 224/224 winning indices but exact controls and raw output hashes on only the 23 native reruns. The worst normalized control delta was 0.00462. Median processing time for those reruns was 1309.83 ms. The installed review triggered just twice, taking 1578.37 and 1302.64 ms. Its p95 hides these long responses.

The supplementary check reused the [earlier PC sample](iteration-70.md), excluding five matching archive and tick pairs. The remaining 85 observations came from previously studied recordings. The existing graph already matched 85/85 winners. The new review spent 21 additional native passes for the same winner count, with a p95 of 1318.15 ms and a worst path gap of 0.116 m. The two samples provide no evidence for perfect generalization. **No camera reuse or new review policy was enabled in driving.** Neither variant achieved four fresh views, native parity and sub-100 ms latency together. The test used the local RTX 4060 only. No Spark inference, live route completion, perception accuracy or autonomous driving improvement is claimed.

The separate JavaScript checker reads the raw outputs and source manifests, verifies digests, timestamps, camera ages, reference paths, rerun decisions and numerical summaries. Chrome exercised all six modes across seven clips, narrow layout, frame stepping and playback. The standalone viewer includes the original CAM_F0 images. Older features are marked by their simulated age.

### Reproduce

From the project directory with Node dependencies, Chrome, FFmpeg and ffprobe available, run the following. The arrow-key check expects this build already running on local port 4173. The video encoder uses both previous and current frame streams. Use the existing PC inference environment and the same verified local checkpoint, TensorRT plans, engine dependencies and iteration 54, 67, 68 and 70 inputs for the GPU passes. The large private model and plans are excluded from the installation. The viewer itself is self-contained.

```powershell
node --test tests/*.test.mjs
node tools/sweep73.mjs
node tools/recover73.mjs --disk --ref
node tools/recover73.mjs --disk
node tools/encode73.mjs
node tools/escape73.mjs
python -B tools/sequence73.py
python -B tools/cadence73.py
python -B tools/guard73.py
python -B tools/decision73.py
node tools/review73.mjs
node tools/view73.mjs
```

[Sequence selection](../tools/sequence73.py) · [Camera scheduling](../tools/cadence73.py) · [Raw output review](../tools/review73.mjs) · [Arrow-key check](../tools/escape73.mjs) · [Viewer check](../tools/view73.mjs)

