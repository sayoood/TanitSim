# Checking the body and tires against Orchard Circle

## What the simulator stopped

When judging a planner, a simulated collision can reveal a problem with the contact model. The earlier central-island recording stopped twice, even though a separating plane left at least 19 cm between the island and the visible car vertices. The old 2.21 × 4.357 m rectangle included the mirrors and treated its entire footprint as touching the road. It also replaced 164 individual curb blocks with a circle.

The [contact study film](../evidence/TaniWorld-contact.mp4) re-renders the old controls in the current world, slows the clock to one quarter speed, and freezes **the proposed pose that the integrator rejected**. The player normally shows the last accepted pose after a rejection. Each comparison starts from the same archived controls. After a difference, the later commands are open-loop inputs that the original model issued for another state. They are useful for testing the simulator. They cannot answer what the model would have done with new images.

| Source commands | Original first rejected tick | Revised first rejected tick | Shift | Speed before revised stop | Mesh intersections at revised attempt |
|---|---:|---:|---:|---:|---|
| Original pinhole rig | 856 | 870 | 0.233 s | 2.79 m/s | 2 tire tread triangles against splitter stem |
| Calibrated rig | 1870 | 1888 | 0.300 s | 3.66 m/s | 5 tread and 7 sidewall triangles against curb block 21 |

Both primary contacts were on the left front. At ticks 1870 and 1891 the low profiles clear even the nominal circular boundary by 22.2 and 22.7 cm. The [full control study](../evidence/curb-study.json) compares 1,020 and 2,070 integration steps. Before the first legacy stop, the two runs within each comparison agree in x, z, heading and speed at every step. The first-approach 5 Hz warning predicted the central island on 5 original plans and 3 revised plans before the two runs diverged. The revised warning first appeared at tick 1854. It estimates steering from the yaw change between waypoints, with a low-speed fallback. Obstacles can lie between samples.

The independent [triangle check](../evidence/curb-triangles.json) uses the attempted wheel travel to reconstruct wheel spin at each rejection. For each pose, it transforms 162,770 visible vertices and tests the low triangles of the 213,349-triangle car against the two south splitter extrusions, the 164 blocks and two graded annuli of the main island. It clips triangles in 3D against each obstacle's half-spaces. The synthetic shadow does not participate. **All four original rejected poses had zero such intersections.** The revised repeat stops at ticks 892 and 1918 also had zero intersections at that spin phase. These two stops reflect a conservative rotational envelope. They should not be counted as verified mesh strikes.

## Method

The reduction uses the [adapted car asset](assets.md) with exactly the dimensions and elevation used in the scene. The [profile file](../evidence/curb-profile.json) gives the heights, hub coordinates and local vertices. Asset extraction includes hidden interior details and excludes the quad used for ambient contact shadow.

1. For the two splitter segments, slice the fixed body at absolute world heights of 138 and 139 mm. For the central and terminal loops use 147.5 mm. Keep vertices below the cut and intersections of all triangle edges with the plane. Compute the convex hull of each projection. This can bridge concavities.
2. Fit each hub separately. In the unscaled rotation plane of the wheel a vertex traces radius r. If the curb is d below the hub, the maximum reach along the driving axis is √(r² − d²) for r ≥ d. Sample that function over the hull of lateral position and radius. Restore vertical scale in d, transform both front sections by the actual steering angle and place all five profiles in the world. The four rendered pivots differ slightly from the ideal kinematic bicycle.
3. Rebuild the 164 bars with chord length, overlap, width and height from the renderer. Use the same tapered polygons as the visible splitter. Approximate the sloped apron by expanding the low body support by up to 1.4 m according to height, then testing the 160-sided inner polygon. The 1,024-direction expansion uses a circular reach for the short sloped interval. Maximum excess measured at the midpoint between sampled support directions was 1.18 mm. That diagnostic does not bound the overall physical error. Tall sign faces and poles get conservative full-height tests.
4. Check for interval separation on the edge normals of both convex shapes, following [Eberly's separating-axis method](https://www.geometrictools.com/Documentation/MethodOfSeparatingAxes.pdf#page=2). A conservative early-out excludes distant vehicles. Other vehicles, other streets and the roundabout's outer edges still use simpler boundaries. The solver rejects motion, zeroes speed and records surface, part, attempted wheel angle, attempted pose and prior speed. It keeps a valid steering correction when possible.

The reviewer reproduced steering through a low curb even when body motion had been rejected. That left 113 and 132 accepted states in contact. The revised integrator restores the previous wheel angle when reverting body motion would cause overlap. Every accepted pose now clears the profiles in both reapplications. A regression test holds steering into the curb from rest, records a blocked angle of 0.155 rad at tick 6, keeps the accepted angle at 0.12917 rad and backs away.

The method is a discrete geometric stop at 60 Hz. It has no compliance, curb climbing, suspension impulse, friction model or continuous time-of-impact solve. [Project Chrono's tire models](https://api.projectchrono.org/development/wheeled_tire.html) distinguish rigid contact, handling models and deformable tires. TaniWorld still uses a kinematic bicycle with a geometric guard. Tire marks and the GT boxes serve different purposes and retain their previous approximations.


## Fresh FP32 closed loop

The original smaller P5C C1 checkpoint received four calibrated 960 × 512 images at 10 Hz of **simulation time**, ego motion and the navigation command. The controller used the original tracker. No quantization or alternate steering tracker was enabled. The native run failed to take the second exit.

| Segment | Simulated duration | Distance | Decisions | Median / p95 latency | Wall time through save |
|---|---:|---:|---:|---:|---:|
| [Approach](../evidence/refe-circle-calibrated-curb.json) | 17.0 s | 54.45 m | 170 | 1,219 / 1,232 ms | 228.717 s |
| [Entry](../evidence/refe-circle-calibrated-curb-next.json) | 17.5 s | 21.24 m | 175 | 1,220 / 1,233 ms | 236.992 s |

The simulator waits for the model. The real-time factor across inference and save is about 0.074×. The two segments stored 684 and 704 images. The 4 images, ego and actors at the shared boundary at tick 1020 matched. This was a process restart from a control reconstruction at the segment boundary, not a single uninterrupted session. The steering rejection guard was added during the contact-free approach. It is inactive until a move is rejected. Reconstructing both segments under the final guard matched all 691 distinct state samples and 49,752 car records. The largest numerical difference observed was 9.10 × 10⁻¹³. All 2,070 accepted motion steps cleared the revised curb and traffic checks.

The first stop occurred at **tick 1519**, 25.317 s after departure. The left front tire reached central curb block 22 at a prior speed of 1.30 m/s. Clipping found three sidewall and three tread triangles inside the block. The car advanced about 6 cm after the stop and was stationary at the end. Traffic car 4005 was 3.80 m clear of the accepted car envelope at that first intervention. The minimum actor clearance over the whole run was 1.09 m.

An offline check found 21 predictions with a sampled island overlap before that intervention. The first appeared at tick 1392, 2.12 seconds before the rejected step. That particular predicted overlap was 2.8 seconds into the plan. Forecasts are retrospective geometry tests. They do not use the subsequently realized steering or feed the ground truth into the controller. The previous trial used different road materials and reached the area at a different time. A change in the closed-loop trajectory between those trials cannot be attributed solely to the contact implementation.

- Watch the [approach](../evidence/REFe-circle-calibrated-curb.mp4) and [entry](../evidence/REFe-circle-calibrated-curb-next.mp4). These mosaics play the observed four JPEG streams at 10 Hz including a final 0.1 s hold.
- Import the [first ZIP](../evidence/REFe-circle-calibrated-curb.zip) or [second ZIP](../evidence/REFe-circle-calibrated-curb-next.zip) separately. On the second, select **Analysis → Inspect island stops**. The map shows the rejected pose. The 3D view shows the next recorded state. The [full audit](../evidence/native-curb.json) includes the warning times. Both [approach CSV](../evidence/refe-circle-calibrated-curb.csv) and [entry CSV](../evidence/refe-circle-calibrated-curb-next.csv) include the contact columns.
- For a short inspection, try the [profile replay](../evidence/TaniWorld-curb.zip) and its low left camera. This is a separate open-loop reconstruction of an older control stream. It contains 101 states and 102 images over 5 seconds. The [browser checks](../evidence/curb-player.json) verify five rejected ticks across current, legacy and reconstructed archives. Older records lack an attempted steering angle. Their comparison map explicitly assumes straight wheels.

The 62 automated tests include separate checks for winding, wheel pivot consistency, nominal clearance, both terminal loops, four approaches, steering rollback, recovery and replay. See [asset attribution](assets.md), [review](review.md) and [reproduction commands](../README.md).

