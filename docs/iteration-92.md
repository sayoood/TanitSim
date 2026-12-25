# Tanit Garage

[Choose a task](../evidence/garage92-release-menu.png) · [Watch five manoeuvres](../evidence/Tanit-Garage.mp4) · [Open the sample recording](../evidence/garage92-release.zip) · [Inspect all 15 results](../evidence/garage92-results.json)

**Garage** in the top navigation opens the selector. On narrower displays use the parking icon. Choose the driver and **Start scenario** or **Start & record**. In Manual use **X** at rest to change direction, **W** for propulsion and **S** to brake. **G** opens the [zoomable floor plan](../evidence/garage92-release-map.png). The [Parking graph](iteration-91.md) adds live measurements to the [driving display](../evidence/garage92-release-drive.png). Return to the road using the location menu.

| Area | Test cases |
| --- | --- |
| P1 | Reverse, drive in, charging point, wider accessible bay, pedestrian crossing |
| P2 | 60° forward and reverse, tight bay between cars, pillar beside the entrance |
| P3 | Parallel parking to the left and right |
| Ramps | P1 ↔ P2 and P2 ↔ P3, both directions |

## Geometry and scoring

The three 44 × 50 m decks have 3.65 m vertical spacing. Each 28 m ramp has a 3 m transition at both ends and a 14.6% central grade. Elevation, pitch and bank propagate into vehicle and camera poses. Gravity along the grade and tyre deformation are outside this model. The cutaway drone hides the ceiling and floors above the current deck. Sensor cameras retain the building. Colour bands, signed destinations and overhead service runs draw on photographic references including [JHK's Lammermarkt project in Leiden](https://www.archdaily.com/881403/lammermarkt-parking-garage-jhk-architecten). This is a designed facility with known dimensions. There has been no survey or validation against a physical building. It is loaded as a separate test area.

The Q4 uses a 2.764 m wheelbase and a 2.108 × 4.588 m footprint with mirrors. Contact checks compare oriented rectangles at each step. Clearance is a horizontal distance to a wall, column, other obstacle or actor on the active deck. The target check requires containment of the entire rectangle, heading error below 4°, speed below 0.01 m/s and the correct deck. A past contact remains in the total. Count a clean pass only when contacts are zero. Neither rectangle clearance nor the vehicle model certifies a real-world parking margin.

## Test evidence

The [reference pilot](../src/garage.js) follows steering arcs from fixed starting poses, uses integrated travel, stops to change steering and waits for the crossing pedestrian. Run [the review](../tools/review92.mjs) with Node to reproduce each 1,200-tick trial. All 15 Q4 trials reached their targets with zero contacts. The largest final position error was 15.2 mm. The smallest measured gap was 249.5 mm in the pillar scenario. These results characterize the built-in geometric pilot. Changing start poses, obstacles or dynamics can invalidate its plan.

A separate [test controller](../tools/parking-feedback92.mjs) received 131 observations, each with four rendered JPEGs, through a local interception of the browser's synchronous POST. It used the supplied goal and velocity for one reverse park. [The log](../evidence/garage92-loop.json) ends at tick 780, with 9.7 mm centre error, 0.283° heading error and zero contacts. [Final pose](../evidence/garage92-feedback.png). This checks command execution and feedback on the known approach. No camera perception, REFe inference or real-time latency is claimed.

The [12-second sample](../evidence/garage92-release.zip) contains 241 states and 98 images across two 640 × 360 cameras at 4 Hz, including both endpoints. Each image has centimetre depth and instance IDs. [Replay at six seconds](../evidence/garage92-release-replay.png) was checked in Chrome on the RTX 4060. The test exported 121 labels and rejected changes to the goal, an actor and the clearance. A repeat with simultaneous GPU film work timed out encoding maps. The isolated check passed. Run timing-sensitive capture separately from large exports.

## Stack contract

The existing local step endpoint on port 8787 receives the ordinary four-camera observation plus a parking object with schema **tani.parking/1**, one-based level, bay identifier, current gear (−1 or 1), action and target. The fields right_m, forward_m, up_m and yaw_right_rad describe the goal relative to the body centre, with positive yaw clockwise. width_m and length_m describe the goal rectangle. Use the goal for parking. The ordinary road command is a compatibility placeholder. Return the matching tick, normalized steer, throttle, brake and a boolean reverse. The car brakes before changing gear. An omitted gear preserves the current parking direction. Road stack modes continue to command forward motion.

The recording stores the task, goal, gear, deck, grade, bank, clearance, longitudinal and lateral error and contacts. Analysis CSV includes parking alignment and clearance. Strategic labels describe the destination, tactical labels give parking or level change and operational labels give body motion. Ground truth stays separate from the controller packet except for the explicitly supplied goal and current deck. For test design and checks see [the regression cases](../tests/garage92.test.mjs) and [the four-camera client](../tools/parking-loop92.mjs).
