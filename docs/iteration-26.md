# Oncoming traffic at Orchard Circle

**Decision.** The experimental behavior stays out of the driver menus. The [side-by-side video](../evidence/TaniWorld-oncoming.mp4) shows why the proposal looked promising. Completing the longer adversarial encounters overturned that first result.

## Closed-loop drive

With the early response prototype, smoother rolling resistance and the three frozen street modules from build 22, native C1 issued 220 real right-command predictions over 22 simulated seconds. The recording contains 884 images and 441 states. The two drives first diverge in front-camera bytes and controls or paths at tick 372. The earlier drive ended on contact at tick 946. This [browser run](../evidence/REFe-nav-2-11-oncoming.json) passed that point with zero contacts and zero emergency clamps. It took 319.541 s through saving, traveled 44.53 m and finished at 0.061 m/s with 156.32 m left. This remains a failed trip for progress.

The later rule accounts for the footprint of a stopped car at sharp angles and fades intervention for faster moving intrusions. Reapplying all recorded commands to that revision reproduced 46,748 actor states within 1.14 × 10⁻¹³ and ego position within 6 × 10⁻¹⁵ m. [State check](../evidence/traffic-proof.json). This checks motion on the same recorded inputs. The genuine video used the earlier rule. No claim of identical camera pixels is made.

## Stress tests

On [19 conventional simulator-pilot journeys](../evidence/oncoming-trips-b.json) covering 14.979 km, the later rule reached all destinations without contacts or emergency clamps. The [controlled encounter](../evidence/oncoming.json) at the original failure also cleared. The broader sweep exposed a timing problem. Slowing an opposing vehicle can give a drifting ego car time to enter its path.

The reviewer found nine unresolved slow cases at 360 ticks. I extended each encounter to separation, contact or 1,200 ticks and asserted zero unresolved cases. All nine eventually collided. The final two contacts occurred at ticks 930 and 976. These deliberately uncorrected intrusions test traffic reactions without the planner.

| Ego speeds in m/s | Paired scenarios | Reference contacts | Candidate contacts | Reference clamp cases | Candidate clamp cases |
| --- | ---: | ---: | ---: | ---: | ---: |
| 0.25, 1, 1.8, 2.7 | 192 | 32 | 42 | 25 | 16 |
| 3, 6, 9, 12 | 192 | 118 | 118 | 98 | 98 |

[All paired results](../evidence/drift-sweep.json) include relative speed immediately before contact. This is a kinematic measure, with no injury or impulse interpretation. The candidate introduced ten contacts and avoided none. Future candidates must track both clearance time and closing speed through separation. A lower clamp count alone is insufficient.

Reproduce with `node tools/drift-sweep.mjs`, `node tools/traffic-proof.mjs` and `node tools/trips.mjs --anticipate --file=evidence/oncoming-trips-b.json`. The latter two require the retained recordings and scenario settings. The UI continues to use the reference oncoming behavior.

