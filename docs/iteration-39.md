# Earlier braking at Orchard Circle

[Watch both queues for 16 seconds](../evidence/TaniWorld-Orchard-following.mp4) · [Route only](../evidence/orbit-39-0.jpg) · [Curve preview](../evidence/orbit-39-1.jpg)

Open **Traffic & pedestrians → Orchard following**. The browser starts with **Curve preview**. Choose **Route only** and **Apply & restart** to reproduce the earlier behavior. Historical recordings retain their stored positions. Unspecified settings in older physics scripts retain route-only following.

The reference run left a nearly stationary vehicle in the path of circulating traffic. The exit assigned by the map matcher placed it on another branch. At tick 2036, the overlap check reduced car 4006 from 5.58 m/s to rest in one 60 Hz step. Repeated attempts to move into the shrinking gap caused more abrupt corrections.

The [updated traffic model](../src/circulation.js) combines two measures.

- A stale map projection can leave a moving car waiting for someone who has already departed. When estimating the distance to the ego vehicle, a circulating car takes the larger of the mapped gap and the straight-line center distance less 2.5 m of lateral allowance.
- For an ego speed up to 1.8 m/s, circulating traffic samples its curved path at 0.5 m spacing, up to 18 m ahead. It checks oriented bodies with a 14 cm margin, refines the first obstruction four times, reserves another 1.04 m and reduces target speed before contact. The final overlap check remains active.

The first measure also changes following at higher speeds. The [comparison](../evidence/orbit-preview-39.json) uses exactly the same recorded controls from [three earlier drives](iteration-38.md). The nearest car at 45 s changed from 4006 to 4005 because the latter stopped earlier. The other car queued behind it.

| Stored native commands | Route only | Curve preview |
| --- | ---: | ---: |
| Sudden traffic corrections | 14 | 0 |
| Peak circulating deceleration | 334.58 m/s² | 7.20 m/s² |
| Closest circulating car at 45 s | 0.011 m | 1.174 m |
| Smallest circulating clearance below 0.1 m/s before the contact reset | 0.011 m | 1.154 m |
| Ego contact tick | 4087 | 4087 |

The [film](../tools/orbit-film.mjs) renders both cases in the browser at 15 frames per simulated second. The labels describe the shown interval of 29–45 s. [Frame checks](../evidence/orbit-film-39.json) compare stored positions. No fresh REFe predictions were requested for this comparison. All three archived command sets still ended in splitter contact. New traffic can change the camera images that a fresh drive would receive.

Across [27 simulator-pilot cases](../evidence/circle-preview-39.json) with three exit choices and nine traffic configurations, all completed the tested loop segment. The runs totaled 12.14 km in 2,208 simulated seconds. The harness counted 658 entries, 382 passes, zero abrupt corrections and zero overlap, short-gap, road-boundary or contact flags. These sampled checks do not prove continuous collision avoidance. [A separate test](../tests/orbit-preview.test.mjs) holds the car for 20 s, then scripts a short reverse and a forward recovery. The follower restarts and advances more than 20 m with zero reported contacts or corrections. This is a scripted physics test. The actual REFe model was given no reverse command or recovery assistance.

Reproduce with `node tools/orbit-preview.mjs`, `node tools/orbits.mjs 9 --preview` and `node tools/orbit-film.mjs --disk`. The film uses Chrome, FFmpeg and Segoe UI on this PC.
