# TaniWorld 0.89.1 · Driver view and presentation film

[Open the presentation player](showcase.html) · [Watch in Full HD](../evidence/TaniWorld-Showcase.mp4) · [Watch in 720p](../evidence/TaniWorld-Showcase-720p.mp4) · [View the title frame](../evidence/showcase89.jpg)

## Presenting the film

The five-minute film follows a drive from the driver's seat to a saved decision. It shows what an autonomy team can change between runs, what gets recorded and how to inspect a failure. The instrumental score and driving sounds leave room for a presenter. The on-screen captions also carry the story when the room is muted.

Open the player locally in Chrome or Edge with the adjacent evidence folder in place. Press **1** to begin, **F** for full screen and a number to move directly to a topic. For a presentation on another computer, take either self-contained MP4. Both have embedded chapters for compatible players. Test playback on that machine before presenting.

| Key | Start | What to show |
| --- | --- | --- |
| 1 | 00:00 | The connected world and the three workflows |
| 2 | 00:24 | Keyboard driving, the Audi cockpit, suspension comparison and a rainy drive |
| 3 | 01:04 | Choose endpoints, check lane guidance and watch the route pilot turn and negotiate a roundabout |
| 4 | 01:34 | Change priority on the same narrow road, then test workers, a ball and child, a crowd and falling objects |
| 5 | 02:34 | Snow, wet streets at night and the connected campus reconstruction |
| 6 | 03:02 | Camera settings and aligned colour, depth and actor IDs recorded on one clock |
| 7 | 03:38 | Archived REFe shadow and closed-loop trials, with an example of a missed turn |
| 8 | 04:10 | Scrub a run, inspect a saved image and export three levels of driving labels |
| 9 | 04:38 | Repeat the trip with a changed condition and close the demonstration |

**For a two-minute meeting**, press 2 for the driver experience, 4 for the two priority cases, then 6 for the data pipeline and 8 for replay. For a technical audience, let chapter 7 play through. The value of that sequence is that an engineer can investigate a bad decision on the same timeline as the sensor inputs.

## What the camera now sees

Press **3** in the [simulator](http://127.0.0.1:4173/) to enter Cabin. The standard Audi Road angle places the horizon above the dash, retains the instruments and shows the upper wheel and hub. **Page Up / Page Down** adjust height between −4 and +16 cm. The default lift is +8 cm. **J** cycles Road, Cockpit and Passenger display. The Q4 exterior and A6 interior remain paired.

| Installed build | Comparison |
| --- | --- |
| [Motorway](../evidence/cabin89-installed-road.jpg) | [City street](../evidence/cabin89-installed-city.jpg) |
| [Low seat](../evidence/cabin89-installed-lower.jpg) | [High seat](../evidence/cabin89-installed-higher.jpg) |
| [Mid sweep](../evidence/cabin89-installed-wipe.jpg) | [Upper sweep](../evidence/cabin89-installed-peak.jpg) |

The driver view uses a 63° vertical field of view, a −13.4° pitch and a 192 mm setback from the previous eye point. These are viewing choices for the cockpit. The calibrated REFe cameras retain their separate mount definitions. The centre mirror has a rounded housing, a shaded glass edge, a windscreen mount and a live, horizontally flipped rear view rendered at 704 × 192 with two-sample antialiasing. It uses a dedicated camera and approximates mirror optics. The upper glass seal and headliner frame the view.

The two blades have distinct pivots, lengths and travel. Their arms, hinges, spoilers and rubber strips move with the sweep. The wet-glass shader uses the same path parameters to compute how long each location has been exposed to rain since the blade passed. Auto, intermittent, low and high settings share the park behaviour. This is a geometric and visual approximation of wiping. It does not model rubber deformation or a fluid film.

## How to read the evidence

The film combines fresh renders with prior simulator captures. The driving sequences use actual simulation state and scripted camera motion. The instrument and rain shots show the updated cabin. The [suspension comparison](../evidence/TaniWorld-motion88.mp4) predates the new seat framing. The [hazard scenarios](iteration-87.md) use the built-in route pilot. The [recording](../evidence/campus88.zip) supplies all three aligned images in the sensor comparison. The false colours encode decoded depth and object IDs. Projected replay boxes can include occluded actors.

The REFe sequences are historical C1 trials shown in simulation time. The camera-assisted run stopped for red and crossed on green, then missed the instructed turn. See the [trial evidence](iteration-59.md) and [driving labels](iteration-61.md). The film makes no new wall-clock latency, model parity or safety claim. A 30 fps movie can contain a 5 Hz sensor stream or a slower-than-real-time inference run.

The [3DGS crossing notes](iteration-88.md) explain the scan extent, image timings and depth limitations. Keep the [scan attribution](campus88-license.md) with the project. The Q4 exterior came from a user-supplied USDZ. The asset's commercial distribution rights have not been independently verified. Review the project asset permissions before distributing the film externally.

## Verification and reproduction

The installed regression suite passed 359 tests. The [paired sweep test](../tests/tandem89.test.mjs) samples 201 phases and 26 positions per blade, checks separation in the windscreen coordinate system and verifies that the inverse sweep reconstructs the original angle within 1e-10. The [browser capture](../tools/cabin89.mjs) exercised six cockpit configurations with Chrome and an RTX 4060. No page or console errors were observed in that check.

Both films contain 9,000 H.264 frames at 30 fps and 300 seconds of stereo AAC at 48 kHz. The Full HD master measures approximately −15.9 LUFS integrated and −1.7 dBTP. Both files passed full decode checks. The [player test](../tools/moviecheck89.mjs) checked media metadata, jumped to each chapter in Chrome, tested narrow and desktop layout widths and opened the compact file. The installed files matched the staging hashes.

| File | Bytes | SHA-256 |
| --- | ---: | --- |
| 1920 × 1080 | 656,004,181 | `a13e4fcd1392e02738a95f79b99ad0eef51a79c021dcd2a913ee387631879efc` |
| 1280 × 720 | 115,932,435 | `64680c162a7381667f00cc3a2926c974592e559a258f75e45445d3befc9594ed` |

For media verification alone run `node tools/moviecheck89.mjs` with FFprobe, Chrome and playwright-core available. To recreate the film, use a separate working copy with an empty cuts89 folder and the source recordings referenced in [the running order](../tools/program89.py). Some intermediate audio and map files are cached. Rendering requires Node 24, playwright-core, Chrome, Python with NumPy and an FFmpeg build with libass, libx264 and NVENC. The last step overwrites the output movies in that working copy.

```powershell
node tools/cinema89.mjs --disk
node tools/studio89.mjs --disk
node tools/session89.mjs
python tools/score89.py
python tools/premiere89.py
python tools/premiere89.py final
node tools/moviecheck89.mjs
```

[Driving capture](../tools/cinema89.mjs) · [Interface capture](../tools/studio89.mjs) · [Matched sound and sensor maps](../tools/session89.mjs) · [Original score](../tools/score89.py) · [Titles and edit](../tools/premiere89.py)
