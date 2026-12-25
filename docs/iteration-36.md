# Roundabout signs and route instructions

[Watch seven recorded drives](../evidence/TaniWorld-REFe-turns.mp4) · [Check the mesh](../evidence/turn-mesh-36.json) · [Inspect the corrected turn](../evidence/turn-2-11-24-route36.json)

## What the camera saw

The earlier splitter marker was invisible to a driver leaving the circle. From that side it looked like an empty pole. The new sign is a closed two-sided plate, blue on approach and metal on exit. The back has rails, clamps and a weathered finish. Direction arrows, pointed exit panels and yield signs now have backs matching their silhouettes. A small depth offset prevents distant lettering and arrows from breaking up against the supporting metal. Paint follows the two tangents and round caps of each tapered splitter. Its color uses the existing scanned surface masks and changes with moisture and snow.

The square blue marker draws on the [French J5 marker description](https://www.legifrance.gouv.fr/codes/article_lc/LEGIARTI000049319420/) and [Cerema roundabout guidance](https://www.cerema.fr/system/files/documents/2017/12/Rapport-giratoires-tramways.pdf#page=30). This is an original simulation asset. The 656 mm panel size comes from the existing collision model. No claim of regulatory certification is made.

| Fixed camera pose | Previous | Installed |
| --- | --- | --- |
| Entering | [Before](../evidence/island-34-entry.jpg) | [After](../evidence/island-36-entry.jpg) |
| Leaving | [Before](../evidence/island-34-reverse.jpg) | [After](../evidence/island-36-reverse.jpg) |
| Snow | [Before](../evidence/island-34-snow.jpg) | [After](../evidence/island-36-snow.jpg) |
| Rain at dusk | [Before](../evidence/island-34-dusk.jpg) | [After](../evidence/island-36-dusk.jpg) |

The [view test](../tools/island-study.mjs) reapplies archived controls at 60 Hz. Eight matched poses including rear and side views differed by less than 3 × 10⁻¹⁴ in the combined position and heading check. The [installed GPU run](../evidence/island-36.json) had no WebGL errors. Remaining issues include uniform planting, few vehicle types and conspicuous winter ground and tree transitions. The camera comparison uses the final sign depth offset. The recorded drives below preceded this last cosmetic adjustment.

## Seven independent closed-loop trials

All runs used REFe C1 with FP16 vision, the CUDA graph and FP32 driving head, four 960 × 512 images at 10 Hz and the standard rolling resistance. Wall times include saving and exclude browser and bridge launch. Each row represents one trial. Rendering differences can alter the subsequent closed loop.

| Route and build | Decisions | Simulated / wall s | Driven | Outcome |
| --- | ---: | ---: | ---: | --- |
| [Orchard 34, 10 Hz](../evidence/turn-2-11-6.json) | 209 | 20.82 / 59.46 | 48.40 m | Entry island, conservative stop |
| [Orchard 34, 2.5 Hz](../evidence/turn-2-11-24.json) | 102 | 40.80 / 38.94 | 89.02 m | Exit island, conservative stop |
| [Orchard 35, 10 Hz](../evidence/turn-2-11-6-island35.json) | 165 | 16.48 / 45.98 | 47.87 m | Entry island, mesh overlap |
| [Orchard 35, 2.5 Hz](../evidence/turn-2-11-24-island35.json) | 76 | 30.33 / 25.09 | 89.37 m | Exit island, mesh overlap |
| [Orchard 36, 2.5 Hz](../evidence/turn-2-11-24-route36.json) | 76 | 30.02 / 30.39 | 89.22 m | Exit island, mesh overlap |
| [Museum 34, 10 Hz](../evidence/turn-9-8-6.json) | 154 | 15.35 / 41.55 | 61.28 m | Off route, one emergency clamp |
| [Museum 34, 2.5 Hz](../evidence/turn-9-8-24.json) | 139 | 55.43 / 52.32 | 60.97 m | Off route |

**No REFe trial here reached its destination.** Both Museum runs crossed the stop line on red under Replay's detector. The traffic clamp at tick 720 affected the faster planner run. The two simulator pilot tests reached Cider Lane and Mill Road at rest without contact. The pilot has route geometry, which the camera stack does not receive.

The first 43.1 seconds of the film compare signs at both rates. Part two repeats the slower 35 drive beside the 36 correction and the two Museum drives. Each pane displays actual recorded front images at 10 Hz and the most recent decision. ISLAND RISK means at least one sampled point on that selected four-second path intersects the modeled island under a curvature-based steering estimate. The check is retrospective. The marker does not control braking. Images are held and labeled after termination.

## What changed in Navigator

In build 35 the drifting car was temporarily matched to the through road. On the first-exit trip this produced four wrong straight commands at ticks 1704, 1728, 1752 and 1776. Navigator now retains the selected exit using projected distance along the itinerary. It covers the first, second and third exits. In the new run all 76 decisions received right. Contact still occurred at tick 1801. The trial does not isolate a causal effect of the command change. Camera trajectories had already diverged before the first corrected command.

The importer checks recorded turn fields against the planned distance and still reads previous versions. It distinguishes the contact tick from the last state sample. The [audit](../tools/turn-audit.mjs) reassembled 26 ZIPs in reverse order, checked 8,388 images by schedule, rebuilt 12,554 physics ticks and compared 4,189 state samples. The four ZIPs from the corrected run are available for Replay. Load [one](../evidence/REFe-nav-2-11-trt-graph-fast-ticks24-route36-1.zip), [two](../evidence/REFe-nav-2-11-trt-graph-fast-ticks24-route36-2.zip), [three](../evidence/REFe-nav-2-11-trt-graph-fast-ticks24-route36-3.zip) and [four](../evidence/REFe-nav-2-11-trt-graph-fast-ticks24-route36-4.zip) together. The working directory retains the other large capture sets. The published project includes their compact audits, hashes and film.

The [independent mesh check](../tools/review-triangles.mjs) clips the transformed ego triangles against the low island solids at accepted and rejected poses. Run `node tools/review-triangles.mjs --turns`. All five last accepted poses were clear. At the attempted poses the intersecting triangle counts in table order were 0, 0, 1, 28 and 34. This is a fixed-phase check. It cannot certify continuous contact between ticks. The physical collision profile remains conservative.

## Numerical sensitivity

On identical camera packets, [Orchard](../evidence/route-audit-36-orchard.json) had 74/76 matching proposals versus native FP32 and [Museum 10 Hz](../evidence/route-audit-36-museum.json) had 153/154. The maximum waypoint differences were 2.511 m and 1.237 m. One of 230 control vectors matched exactly. No raw output digest matched. This is a comparison at recorded states. It does not show how an independent native drive would have ended.

The independent reviewer scored the combined iteration 80/100 including previously earned throughput credit and 72.5/100 without it. The 152 regression tests passed after corrections to through guidance, distance validation, contact timing and historical import. The next acceptance test is to reduce high-impact numerical changes without losing the raw FP16 option.
