# Tanit Garage · Smoother ramp control

[Presentation player](showcase.html) · [Hill starts, 34 seconds](../evidence/Tanit-Hill-Start-102.mp4) · [Parking, 52 seconds](../evidence/Tanit-Garage-100.mp4) · [Grade physics and Gym training](iteration-101.md)

In [TaniWorld](http://127.0.0.1:4173/), choose **Tanit Garage → Connecting ramps**. With **Parking pilot** and **Gravity & rollback**, select **Pilot pace**. Standard retains the original response. Smooth provides a choice of 7, 8, 9 or 10 km/h. This setting only applies to the scripted ramp pilot. It does not filter manual or external control inputs. To view the learned controller, open **Replay → Play TanitRL hill start · P2 to P1**.

## In the cabin

[The new display](../evidence/comfort102-installed-cabin.jpg) uses the garage geometry for its floor plan. Gold shows the destination, turquoise the car. Ramps run across the display in the direction of travel. Parking aisles use north up. The cluster shows signed grade and clearance. The passenger screen shows deck height and destination. The usual road navigation returns when leaving the garage.

The [browser test](../tools/comfort102.mjs) sampled the actual centre display texture at the start, on the ramp, in an aisle and on a city street. In the descent the car marker moved from horizontal pixel 65 to 275. The target remained visible. Switching to street mode removed the parking colours.

[Controls](../evidence/comfort102-installed-menu.jpg) · [Front view](../evidence/comfort102-installed-front.jpg) · [Installed run](../evidence/comfort102-installed.json)

## Control experiment

The [scripted controller](../src/ramp-control.js) receives current speed, acceleration, grade, remaining longitudinal distance and requested speed. It recomputes a safe approach speed from the positive solution of d = v² / (2a) + τv with a = 1.05 m/s² and τ = 0.78 s. It aims 0.025 m/s below the selected ceiling and reduces the usable gap by 55 mm. Acceleration changes by up to 0.05 m/s² per 60 Hz tick. The pedal calculation compensates for grade, drag and rolling resistance. Motor and brake commands still go through the simulator drivetrain and grip limits.

The [TanitRL sweep](../tools/hill-sweep102.mjs) repeated the [previous 432 cases](../evidence/hill-sweep101.json) using the same vehicle, two ramp directions, 18 start positions, three grip levels and four requested speeds. The previous learned controller used one action per 12 ticks. The scripted controller used one per tick. Both were measured at 60 Hz. The comparison changes both controller design and action frequency. It cannot isolate the contribution of either one.

| Metric across 432 runs | Learned policy at 5 Hz | Scripted control at 60 Hz |
| --- | ---: | ---: |
| Settled on the target landing | 432 | 432 |
| Contact events | 0 | 0 |
| Runs above their requested speed | 135 | 0 |
| Runs above 10 km/h | 0 | 0 |
| Largest excess above the requested speed | 0.064 m/s | 0 |
| Peak acceleration change per second | 293.56 m/s³ | 3.00002 m/s³ or less |
| Largest simulated distance to target when settled | 18.33 cm | 0.14 cm |

[Results](../evidence/hill-sweep102.json) include a second check on the earlier 24 examples. All 24 completed without exceeding the requested speed. Both sets were available during development. These are deterministic regression results on the same straight geometry. They do not measure performance on unfamiliar ramps, moving cross traffic, driving by vision or real-world parking precision.

## Recording and presentation

At a selected 9 km/h, the [installed run](../evidence/comfort102-installed.json) reached 8.91 km/h, collected 93 front-camera images and 93 maps at 4 Hz in 23 simulated seconds and reached the landing with zero contacts. The replay restored the selected pace and final tick 1,380. Invalid pace metadata was rejected. The staged and installed measurements matched. The menu screenshot was byte-identical. The JPEGs of the front and cabin views differed slightly, with PSNR of 58.9 and 87.8 dB respectively. Those are screenshots of the user interface. This is not a sensor parity measurement.

The [film](../tools/film102.mjs) uses a Q4 with the A6 cabin, Comfort suspension and the 9 km/h setting. The two drives begin on the slope, each 13 horizontal metres from the usual starting pose. The 17-second ascent starts on P1 and the 17-second descent starts on P3. Both end at rest on P2. The film draws the speed trace at 30 Hz, samples peak speed and jerk at 60 Hz, and uses the simulated stereo sound at 48 kHz with presentation gain and limiting. It was captured at fixed simulation steps. Playback speed gives no estimate of real-time camera throughput.

[Film results](../evidence/film102.json) · [Full decode and checksum](../evidence/review102.json) · [Player checks](../evidence/viewer102-installed.json) · [Desktop](../evidence/viewer102-installed-1440.jpg) · [Phone layout](../evidence/viewer102-installed-390.jpg)

The [presentation player](showcase.html) preserves all 11 chapters of the six-minute tour, including Graph and Tanit Garage. The three shorter films are independently selectable in that player. All 18 chapter transitions worked at 1440 and 390 CSS pixels in Chrome. Playback was tested at phone width on the PC. The two extra regression tests exercise all 48 combinations of ramps, selectable starts and smooth speeds plus invalid settings. The installed build passed all 404 JavaScript tests and the Python Gymnasium integration checks.
