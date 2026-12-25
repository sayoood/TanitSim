# TaniWorld 0.88 · Connected campus crossing

[Drive through 3DGS City](../evidence/TaniWorld-campus88.mp4) · [Compare rigid and Comfort suspension](../evidence/TaniWorld-motion88.mp4) · [Open the drive in Replay](../evidence/campus88.zip) · [Current cabin and film](iteration-89.md)

## Drive and inspect

1. Reload the local simulator. Select **3DGS City** and **Route pilot**. The car starts at station 416 m, about 20 m before the first scanned surfaces. The scene continues along the existing road from East Works to Orchard Circle. In **Cameras & drone**, choose **Original road** to compare without the tile. The scan is enabled when the asset loads.
2. Before a trip, choose **Rigid**, **Comfort** or **Sport** under **Suspension** in the same panel. **Rigid** is the default. The other modes move the body, mounted cameras and live mirrors. Drone remains independent. Press **3** for Cabin and use **Page Up** or **Page Down**. Seat adjustment leaves the calibrated rig alone.
3. Press **N** for Navigator. Try Museum Turn to Palm Promenade or East Works to 3DGS City. Press **G** or click the mini-map. Drag to pan, scroll over a point to zoom, or use **+** and **−**. **Overview** fits the trip or road network. **Follow** centers the car. Teal arrows show the recommended lanes. The underline marks the current one. The amber ring marks the destination.
4. The recorder includes the suspension pose, mode, lane recommendation and scan setting. In Replay, the saved cameras show the original images. A free camera renders the archived state with the currently installed assets.

[Overview](../evidence/cabin88-stage-map.png) · [Zoom](../evidence/cabin88-stage-zoom.png) · [Promenade taper](../evidence/cabin88-stage-curb.jpg) · [Bend](../evidence/cabin88-stage-bend.jpg)

The planner supports 197 connected origin and destination pairs. The geometry test checks continuity for all pairs. It does not claim that a driver completed every trip. Pilot checks from East Works to 3DGS City and 3DGS City to A6 Expressway both reached the destination with zero contacts. Lane advice is based on the simulated road layout and active itinerary. Driver commands remain separate. The new kerbs use a continuous bevelled section swept along each changing road width, with recessed joints and separate median edges.

## Motion and sensor geometry

Four wheel masses exchange forces with a sprung body through springs, dampers, anti-roll coupling and travel stops. The body heaves, pitches and rolls around a 0.54 m pivot. Acceleration and lateral acceleration excite pitch and roll. Four semi-implicit steps per 60 Hz simulation tick give a 240 Hz integration rate. The tyres sample a continuous, world-fixed roughness function so front and rear axles encounter the same input at different times.

[Motion trace](../evidence/motion88.json) covers the first 8 seconds of the approach and seconds 16 through 24 of the turn, omitting the stationary red-light wait. Both images at each tick use the same planar state. Peak absolute Comfort values were 1.43° pitch, 1.57° roll and 4.80 mm heave. Spring and inertia values are engineering estimates. The road input is synthetic and there is no coupling back to tyre friction, steering authority or planar acceleration. This is a camera-motion and suspension model, with no measured Q4 handling validation.

## Gaussian rendering

The [SidewalkBench source and changes](campus88-license.md) document a 42 m crop of a real scan. The 15.8 MB tile holds 394,999 oriented Gaussians. The loader unpacks 3D centers, base colour, opacity and six independent covariance terms. The vertex shader projects the covariance through the per-camera perspective Jacobian, adds a pixel filter and factors the result to draw a footprint. The renderer reuses depth order for nearly unchanged optical directions. The original road, vehicle collisions, traffic, speed limit and signs remain under the simulation's control. A spatial fade at the outer edges of the scan and a distance fade reduce popping.

[Original road](../evidence/cabin88-stage-before.jpg) · [Same pose with the scan](../evidence/cabin88-stage-scan.jpg) · [Inside](../evidence/cabin88-stage-inside.jpg) · [Exit](../evidence/cabin88-stage-exit.jpg)

| Calibrated view | Scan on | Original road | Changed depth pixels |
|---|---|---|---:|
| Front | [F0](../evidence/campus88-on-CAM_F0.jpg) | [F0](../evidence/campus88-off-CAM_F0.jpg) | 136,126 |
| Left | [L0](../evidence/campus88-on-CAM_L0.jpg) | [L0](../evidence/campus88-off-CAM_L0.jpg) | 235,145 |
| Right | [R0](../evidence/campus88-on-CAM_R0.jpg) | [R0](../evidence/campus88-off-CAM_R0.jpg) | 312,243 |
| Rear | [B0](../evidence/campus88-on-CAM_B0.jpg) | [B0](../evidence/campus88-off-CAM_B0.jpg) | 29,779 |

The [benchmark](../evidence/campus88.json) used local headless Chrome, ANGLE D3D11 and an RTX 4060. It timed scene update and capture of the four 960 × 512 calibrated JPEG views. Each condition used six warm-up poses and 24 timed poses. The original road measured 31.40 ms median and 44.0 ms p95. The scan measured 38.05 ms median and 45.5 ms p95. An installed repeat measured 33.10 and 38.55 ms median respectively. This small sample excludes REFe, network transfer, UI presentation and raster map export. It does not establish a sustained inference rate.

The 14-second clip uses 20 Hz pose sampling, 5 Hz colour and paired 16-bit maps at 640 × 360. There were 280 poses, 70 camera sets, 140 exported label rows and zero contacts. Recorded and regenerated poses agreed within 1e-8. At one matched four-camera pose the depth maps changed while every actor ID pixel stayed unchanged. Run `node tools/review88.mjs` to check the archive, pixel pairs, hashes, trajectory and frame counts with FFprobe.

The scan is a fitted visual reconstruction. It has baked shadows, some blurred edge details and missing fine branches. Survey accuracy and physically correct relighting have not been established. A splat contributes static ID zero and center depth when filtered opacity reaches 0.26. This approximation differs from both mesh intersection and composited RGB. Scanned objects have no independent collision surfaces. The area is suitable for testing mixed rendering and sensor transitions, with those limitations.
