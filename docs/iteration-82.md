# 82 · Keyboard turning and wheel alignment in camera labels

[Watch the keyboard test](../evidence/TaniWorld-crossing82.mp4) · [Watch REFe and depth in rain](../evidence/TaniWorld-repeat82.mp4) · [Review the measurements](../evidence/summary82.json)

## Driving from the crossing

Save any active recording and reload [TaniWorld](http://127.0.0.1:4173/). Use **K** to select keyboard control if necessary. At the position in the screenshot, check that the crossing is clear. Start forward with **↑** or **W**. Let the front wheels clear the corner before adding **→** or **D**. The first video shows the difference between starting a turn early and allowing clearance.

If the Q4 actually catches a curb, release the accelerator and steering keys. Tap **X** at rest and check for **R**. If the prompt says **Hold Z**, do that while stopped until the reverse prompt appears. Release Z and check behind. Use **↑** briefly to back up, **↓** to brake and **X** at rest to return to Drive. The alignment aid moves the steering only.

The original key history was unavailable. The [reconstruction](iteration-72.md) places the Q4 at 53.33 m trip distance, 54.22 degrees into the turn, on Central Boulevard at 02:19. An earlier collision test extended mirror width down to curb height. It held the Q4 still when a wheel could clear the corner. The [wheel clearance and steering fixes](iteration-79.md) remain active. This release adds a separate correction to rendered wheel positions.

| Chrome test on the installed build | Result | Contacts |
|---|---|---:|
| Restart, then steer right | 33.08 m forward in four seconds | 0 |
| Early right turn, select reverse | 2.12 m backwards before braking | 1 |
| Early turn with steering trapped, align and reverse | 2.12 m backwards before braking | 1 |

The [key events](../evidence/arrows82.json) reproduce 527 recorded states from three separate trials. Each trial starts from the same spawn. The video starts each at the crossing. It includes a full-accelerator stress test that exceeds the displayed speed limit. Both contact trials finish in Drive without a reset during recovery. The test covers these approaches only.

## Why some depth edges were wrong

A second depth render with a stationary scene changed 132 pixels and five instance IDs in [one early sample](../evidence/inspect82-base.json). The largest depth change was 5.66 m at an occlusion boundary. Four groups of wheels still had old instance transforms when the GPU drew them. [Reading the buffers](../evidence/inspect82-uploads.json) found 101 mismatched floats. Disabling rolling wheels removed the discrepancy in that sample.

The pinned Three.js r180 [renderer](https://raw.githubusercontent.com/mrdoob/three.js/r180/src/renderers/WebGLRenderer.js) builds the main render list before advancing its frame counter. The [shadow pass](https://raw.githubusercontent.com/mrdoob/three.js/r180/src/renderers/webgl/WebGLShadowMap.js) can upload an instance buffer under the next counter value. [WebGLObjects](https://raw.githubusercontent.com/mrdoob/three.js/r180/src/renderers/webgl/WebGLObjects.js) uses that value to avoid repeated uploads. A changed pose could then reuse the shadow pass's upload even after a wheel moved.

The [view update](../src/view.js) advances that cache counter before changing pose. It adds no drawing passes or synchronous readbacks to driving. The counter now includes pose updates and should never be used to calculate FPS. Recheck this dependency when upgrading Three.js.

| First render vs immediate repeat | [0.81](../evidence/pose82-before.json) | [0.82 staged](../evidence/pose82-after.json) | [0.82 installed](../evidence/pose82-installed.json) |
|---|---:|---:|---:|
| Affected camera views out of 36 | 16 | 0 | 0 |
| Stale wheel buffers out of 208 observations | 45 | 0 | 0 |
| Depth pixels differing | 1,575 | 0 | 0 |
| Instance pixels differing | 87 | 0 | 0 |

All 36 first renders on the installed build also matched both stable 0.81 PNGs byte for byte. The [browser regression](../tools/pose82.mjs) changes pose after a dry shadow pass, including reverse and long replay seeks across rain, snow, night and dry views. It covers four calibrated cameras on one RTX 4060 with Chrome and ANGLE D3D11. It measures internal consistency. Absolute geometric accuracy and other GPUs require separate testing.

## Assisted REFe in rain

Two independent browser sessions ran a Q4 with four 960 × 512 C1 cameras. The research bridge uses mixed FP16 and FP32 TensorRT with a CUDA graph on the PC. A short acceleration preview and a front-image shoulder estimator change the controls. Both runs retained the REFe candidate selection and used discrete commands without route geometry. The route from point 5 to 6 was deliberately stopped after 30 simulated seconds. Neither run tested destination arrival or unassisted driving.

| Measure | [Run C](../evidence/stone82-rainc-review.json) | [Run D](../evidence/stone82-raind-review.json) |
|---|---:|---:|
| Progress | 182.51 m | 180.43 m |
| Smallest body margin to lane boundary | 40.28 cm | 40.26 cm |
| Contacts and emergency clamps | 0 | 0 |
| Steering corrections out of 301 decisions | 248 | 246 |
| Absolute shoulder offset error, 95th percentile | 2.94 cm | 2.95 cm |
| Inference median / 95th percentile | 171.92 / 178.06 ms | 171.95 / 177.23 ms |
| Request median / 95th percentile | 182.1 / 190.1 ms | 181.8 / 187.6 ms |
| Requests below 100 ms | 0 | 0 |
| Wall time including camera startup through recording stop | 73.01 s | 72.01 s |

The video plays at 10 Hz simulation time. The left panel is the original recorded camera. The right panel is a color scale from [regenerated 16-bit depth and instance maps](../evidence/maps82-rainc.zip). Values are axial centimetres before conversion to video. The [map log](../evidence/maps82-rainc.json) compares all four regenerated JPEGs with the original inputs at each pose. 300 of 301 front and 1,202 of 1,204 total JPEGs match. One rear image at 0.1 s and one front image at 1.7 s differ. The video flags the front exception. Use the original camera recordings for precise model comparisons.

## Why a stationary camera check cannot guarantee a repeat drive

Two fresh fixed-pose profiles with the optional startup check matched 1,204 out of 1,204 archived JPEGs each. In a separate instrumented pass, 0.81 and 0.82 matched each other on all 324 images at four stages including the HDR buffer, WebGL output, canvas and JPEG. Both had the same rear-camera exception against the archived run. Another cold profile changed one HDR, three WebGL, three canvas and two JPEG hashes relative to the first profile. This places some variation before JPEG encoding. The exact upstream cause remains open.

The two actual 0.82 closed loops both passed the stationary test. At 1.7 seconds, unchanged ego inputs and identical front, right and rear images accompanied a difference in one 8 × 8 region of the left image. Throttle differed by 0.00000104. Ego inputs and steering differed at 1.8 s. The first different candidate index came at 3.1 s. The two drives then sampled different poses, so the 177 matching winner indices out of 301 are descriptive only. They cannot measure engine parity.

[Offline sensitivity test](../tools/sensitivity82.py) · [Raw output comparisons](../evidence/sensitivity82.json)

| Input pair | Changed RGB pixels out of 491,520 | Maximum channel change | Native FP32 peak selected path shift | Mixed TensorRT peak shift |
|---|---:|---:|---:|---:|
| Rear at 0.1 s, earlier rain trials | 22 | 1 of 255 | 0.0129 mm | 0.4502 mm |
| Left at 1.7 s, runs C and D | 42 | 3 of 255 | 0.0063 mm | 0.3364 mm |

These are peak horizontal distances at corresponding plan points, with the other inputs held fixed. The rear JPEG from the interrupted earlier trial was reconstructed and matched against its recorded SHA-256. All four TensorRT output arrays reproduced their live hashes. All four inputs selected the same winner on both engines. Changing precision shifted the selected plan by up to 6.70 mm on this small sample. This rules out byte parity here. It cannot establish a driving quality loss rate. No precision mode or default changed.

## Review and reproduction

The local and installed test suites each passed 315 of 315 tests. [The evidence checker](../tools/review82.mjs) independently recomputes part hashes, 602 raw output hashes, edge measurements against the offline estimates, 602 PNG checks including CRC and decode, 428 keyboard film states and both movie hashes. There was no separate human sign-off.

| Release question | Score | Follow-up |
|---|---|---|
| Can the Q4 leave this crossing? | 3/3 reconstructed maneuvers | Broaden approach angles with approaching traffic |
| Are first-pass labels stable? | 36/36 views | Repeat on a second graphics backend |
| Do stationary checks predict identical live drives? | 0/1 paired trials | Keep the original camera inputs in every model comparison |
| Does assisted driving stay inside the lane? | 2/2 runs for 30 s | Repeat without the shoulder correction and with more seeds |
| Does the bridge meet the time budget? | 0/602 requests below 100 ms | Keep mixed precision optional and profile the encoder separately |
| Does this demonstrate photographic realism? | Unscored | Validate appearance against matched real camera samples |

For an offline check in the installed project, run `node tools/review82.mjs`. For a live browser check, use a test workspace with Chrome and Playwright Core. Run `node tools/pose82.mjs trial --disk` for the label test. The regression uses a dedicated test tag to preserve the published results. Run `node tools/arrows82.mjs` and `node tools/crossing-proof.mjs 82` in a scratch copy for the keyboard film. These regenerate evidence files and use the local server on port 4173. The REFe study additionally needs the verified private checkpoint, engine and PC environment. Use a fresh name for each run of `tools/run77.mjs --experiment=edge --weather=rain --reuse --check`. The two early harness launches ended before recording while the optional stationary check was pending. The corrected harness waits for recording. Only complete trials C and D enter the measurements above.
