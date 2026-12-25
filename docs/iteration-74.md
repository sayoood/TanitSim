# 74 · Central Boulevard at street level

[Watch the Q4 crossing restart](../evidence/TaniWorld-standing72.mp4) · [Watch the tight turn and reverse](../evidence/TaniWorld-recover73.mp4) · [Compare the new windows in motion](../evidence/TaniWorld-windows74.mp4)

## The keyboard stop at 02:19

Save any active recording and reload [TaniWorld](http://127.0.0.1:4173/). Press **W** or **Up** to resume from the crossing. In **Drive**, **D** or **Right** turns right. If the car is against a curb, release power and check behind. Tap **X** at rest for reverse, follow any steering cue, then use **W** or **Up** briefly to back out. Brake to a stop with **S** or **Down** and tap **X** again for Drive.

The screenshot showed the Q4 at a diagonal across the crossing. It contained no key log. Two reconstructions revealed different problems. An overhanging corner of the body could trigger an [early curb collision](iteration-72.md). At a tighter angle, [automatic steering return](iteration-73.md) could turn the front tire into the curb during an attempted reverse. The Q4 uses tire contact at these corners and the keyboard holds the actual wheel angle for the first 2.25 m of retreat unless the driver steers. The existing controls and physics fixes remain in this release.

The [Chrome keyboard regression](../tools/key74.mjs) exercised both cases on this build. It drove from the normal start with default traffic and used the page reset between runs. The tests retained collision checks throughout. The videos linked above are the earlier before-and-after tests. The stills and [installed state log](../evidence/key74-installed.json) are from 0.74.

| Manual Q4 in Chrome | Input sequence | Installed result |
|---|---|---|
| [At the green light](../evidence/key74-installed-standing72-8340.jpg) | W at 139 s, D 1.5 s later | [33.08 m in 4 s](../evidence/key74-installed-standing72-8580.jpg), no contact |
| Front-right tire touches the curb | D after 0.9 s, stop, X, W for 1 s | [2.12 m backwards](../evidence/key74-installed-recover73-8566.jpg), no additional contact |

The [staging log](../evidence/key74-stage.json) and installation reproduced the 176 and 179 archived states. The checker compares tick, model, position, heading, speed, steering, throttle, gear, distance, contacts, pause, event and emergency clamp count. Only the sign of a zero is normalized because JSON drops it. These cases cover the first right turn. The prior [795-input sweep](../evidence/sweep73.json) covers additional timing variations on an empty road. They cannot rule out every possible jam.

## What changed in the scene

![Same camera on the old and new gallery](../evidence/windows74.jpg)

The Barcelona and Paris street references supplied for this project show windows behind heavy framing, shop signs below the first residential floor, parked traffic and intermittent tree reflections. I used the [CAUE Paris guide to commercial frontages](https://www.caue75.fr/conseil-aux-particuliers/l-abecedaire-du-particulier/devanture-commerciale) for the separation between building, fittings and signage. The [Delamain bookshop reference](https://etvoila.paris/lieux/librairie-delamain/) informed the book displays. These are original simulated shops. The streets do not reconstruct those addresses.

The [bay generator](../src/display-case.js) creates solid piers, cornices, timber, doors with pull bars, counters, lamps, display furniture, books, packages, fabric rolls and merchandise. I moved the ground-floor backing volume in by 1.38 m so the recess can occupy the first 1.24 m. The window and door glass are on separate planes. The upper frontage retains the corresponding part of its existing texture. The 211 bays include corner returns. They comprise 32 confectioners, 26 textile stores, 29 cafés, 33 bookshops, 35 delis, 24 galleries, 15 snack bars and 17 pharmacies.

I generated [comptoir74.png](../public/comptoir74.png) with ImageGen for the surface artwork and finishes. Its 16 tiles contain printed artwork, labels and material detail. Store names use separately rendered lettering. The [geometry tests](../tests/display74.test.mjs) pin the artwork digest. No YouTube frames, SAM 3D meshes or model checkpoints were added in this iteration. Glass uses the shared street elevation and tree texture as reflection proxies. The [window shader](../src/storefront.js) projects the viewing ray onto the pendant plane for local glow. The [street-glass code](../src/street-glass.js) shares the existing reflection atlas. These approximations do not reproduce the full lighting of a measured shop interior.

## What the camera records

[Previous capture](../evidence/shop74-old.json) · [Staging](../evidence/shop74-stage.json) · [Installed capture](../evidence/shop74-installed.json) · [Verification](../evidence/review74.json)

The 14 s comparison starts with the simulator driver covering 63.02 m in the Q4. The right-facing camera has 67° yaw, 84° horizontal field of view and 1.55 m height. Frames span ticks 60–418 at two ticks per video frame. The final two shots each move a test camera 4.8 m alongside a stationary shop. Daylight and wet-night scans use 83° horizontal field of view. The camera slides are inspections, separate from driving. Chrome rendered both sequences from the original geometry for each build. The [checker](../tools/review74.mjs) verified the motion traces and individual JPEG hashes before encoding 420 paired frames at 30 fps. This is a fixed-step comparison with no REFe steering.

[Gallery](../evidence/shop74-installed-display5.jpg) · [Confectionery](../evidence/shop74-installed-wide0.jpg) · [Bookshop at night](../evidence/shop74-installed-lit3.jpg) · [Intersection](../evidence/shop74-installed-turn0.jpg) · [Wet intersection](../evidence/shop74-installed-turn1.jpg)

Each close-up samples 37 axial depths on row 368 of a 1280 × 720 depth map, starting at column 100 in steps of 30. The pipeline skips the clear panes and returns the first opaque surface in centimetres. All 296 old readings were 282 cm. The new gallery reads 271–403 cm, the bookshop 269–403 cm and the deli 271–326 cm. All eight displays have at least four distinct depths. Every sampled depth matched across staging and installation. All 16 mapped views retained the same set of instance IDs as 0.73. The window contents are static background, ID 0. This test checks visibility of IDs and selected depths, without asserting pixelwise mask equivalence.

The first lighting pass left the bookshop too dark. The same 1100 × 480 crop starting at (110, 40) had median grayscale intensity 10/255 in the [dim pass](../evidence/shop74-dim-lit3.jpg), 61 after correction and 70 in [0.73](../evidence/shop74-old-lit3.jpg). The final pass also varies shelf arrangements. This exposure check uses encoded grayscale values. Photometric calibration remains open.

## Rendering cost and repeatability

The [initial full-detail pass](../evidence/shop74-full.json) submitted over two million extra triangles in the front view. I added two distance bands beyond the near meshes. From 42 m the shop uses simplified round parts. From 88 m the cabinet groups are solid bundles. The same choice applies to RGB and depth across all cameras for the tick. The mesh buffers use 32-bit positions, normalized UVs, colors and normals, plus half-precision material data. The 24 shared opaque geometries occupy 11,005,464 bytes of vertex and index arrays. This excludes textures, glass, instance buffers, driver overhead and other scene assets. The [three-band intermediate pass](../evidence/shop74-bands.json) used 18,237,672 bytes before further simplification and packing. The artwork PNG is 3,759,315 bytes on disk.

| Daytime inspection | 0.73 triangles | First pass | Installed | Extra triangles removed | Installed draw calls |
|---|---:|---:|---:|---:|---:|
| Front | 2,639,116 | 4,744,010 | 3,075,870 | 79.3% | 833 |
| Turning view | 1,579,108 | 3,161,666 | 1,999,878 | 73.4% | 565 |
| Cross street | 1,389,169 | 2,755,651 | 1,757,607 | 73.0% | 492 |

These are Three.js counts for the reported pass. The first-pass design also differs in item placement, glass and lighting. The percentage measures the net reduction of the increase over 0.73. The final front view still submits 436,754 more triangles and 44 more draws than 0.73.

The [separate timing run](../tools/cost74.mjs) used local headless Chrome with the RTX 4060, ANGLE D3D11 and Balanced rendering at 1280 × 720. A fresh Q4 followed the simulator driver for 360 fixed ticks per mode. Every measured state matched the baseline. The table excludes the first 120 frames for warm-up. Drone intervals include waiting for the browser animation callback. Sensor times include physics, scene update, the pinhole front render and synchronous JPEG readback. The two modes ran separately.

| Mode | [0.73 median / p95](../evidence/cost74-old.json) | [Staged median / p95](../evidence/cost74-stage.json) | [Installed median / p95](../evidence/cost74-installed.json) | Installed throughput |
|---|---:|---:|---:|---:|
| Drone | 17.9 / 18.2 ms | 17.9 / 18.2 ms | 17.8 / 18.2 ms | 56.26 callbacks/s |
| Single front JPEG | 17.0 / 21.0 ms | 17.2 / 18.2 ms | 17.6 / 18.7 ms | 56.35 frames/s |

The median JPEG cost rose 0.6 ms on the installation. These short runs do not establish a sustained 60 fps or faster tail latency. The other, 32-frame inspection probe starts after several camera switches and map captures. Its installed front median was 25.2 ms, versus 14.4 ms in staging. The installed inspection ran alongside the regression suite. The dedicated moving-camera runs above were separate from those tests.

**Repeatability.** The installed sequence matched 415 of 420 staged JPEGs byte for byte. FFmpeg reported SSIM of 1.000000 at six decimals, so I also compared the decoded RGB pixels of the remaining five pairs. They differed at 42, 33, 23, 47 and 19 pixels respectively out of 921,600 per frame, with maximum per-channel error 3/255. The cause remains unisolated. These measurements establish neither bit-exact rendering nor photorealism.

## Review and next tests

| Check | Result | Remaining gap |
|---|---|---|
| Keyboard and collision regression | 2/2 traces, 355/355 samples, 297/297 installed automated tests | More corner geometries and input timings |
| Recess depth | 8/8 displays, 16/16 matched sets of actor IDs | Inspect oblique rays and transition distances across all rigs |
| Triangle increase reduced by at least 65% | 3/3 views | Reduce the remaining geometry and measure four simultaneous cameras |
| Strict repeatability | 415/420 identical JPEGs | Isolate the differing pixels before claiming exact reproducibility |
| Photorealism | Open | Repeated shelf patterns and stylized product shapes are visible up close. Glass omits dynamic vehicle reflections. Upper floors and distant scenery still use existing approximations. |
| REFe below 100 ms with full fidelity | Open | This release changes what the cameras see. No model retest or new accuracy claim. The [previous comparison](iteration-73.md) rejected staggered views for live use. |

The checker is a programmatic cross-check plus visual inspection. There is no independent human sign-off. No Spark workload or precision setting changed in this iteration.

## Reproduction

Run in a working copy with Node dependencies, Chrome, FFmpeg and ffprobe. The reference mode substitutes [four checksummed 0.73 modules](../tools/display-73.json). The archived full-detail and dim results document intermediate code. The comparison scripts use those historical files as inputs. Original MJPEG streams are regenerated locally in the comparison74 folder. Use a separate working copy to preserve the published measurements.

```powershell
node --test tests/*.test.mjs
node tools/shop74.mjs --disk --ref --film
node tools/shop74.mjs --disk --film
node tools/key74.mjs --disk
node tools/cost74.mjs --disk --ref
node tools/cost74.mjs --disk
node tools/review74.mjs
```

To compare a second deployment, run the three current-build capture tools there with the additional flag `--installed`, using the same evidence and comparison74 directories. Then run `node tools/review74.mjs --installed`. The flag labels the run. The server comes from the specific project copy containing the capture script.

[Browser captures](../tools/shop74.mjs) · [Geometry](../src/display-case.js) · [Materials and instance updates](../src/storefront.js) · [Night exposure inputs](../evidence/shop74-dim.json)
