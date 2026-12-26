# Camera converter: coordination

Task of the owner, 2026-12-26: turn an ordinary drive video (phone, action camera, dashcam) into the picture of a chosen automotive camera, with resolution, field of view, exposure, colour pattern, frame rate, shutter and light. Own corner with a good page, a technical report, an evidence film, proofs of fidelity on a strong theory. The place of the camera does not change and nothing is added to the scene.

Branch: `camera-converter`. It comes before requests 8 and 9 and hall 6 of `decisions.md`.

## What it is, in one paragraph

A new page `camera.html`. The user opens a video from the own disk; it never leaves the computer. The page undoes the source camera as far as the video allows (tone curve, lens, dark corners, time of every row) and takes the picture again with one of the automotive imagers: lens, sharpness, exposure, electrons, noise, colour filters, several exposures for the brightness range, rows read one after the other, LED flicker, raw numbers, development. Every result carries a **certificate**: which part is covered by the source video, which part is limited by it, and which numbers are estimates.

## Theory in three lines

1. Source and target camera are two experiments about the same light. The target can be imitated exactly from the source only if the source is at least as informative (Blackwell 1953).
2. For a small part of a picture this means: the noise-equivalent quanta of the source, NEQ(f) = MTF(f)^2 / NPS(f), are at least as large as those of the target at every spatial frequency f, brightness and colour. Then one filter MTF_t/MTF_s and additional noise with spectrum NPS_t - |MTF_t/MTF_s|^2 NPS_s give the right picture in its whole statistics, not only by eye.
3. Where this fails, no method can know the missing light. The page then says so and does not invent it.

## Proofs, limits fixed before the first measurement

The world is known in two ways: test charts from formulas, and drives rendered by TaniWorld in linear light. From the same world comes (A) a phone video, made by a separate program with its own code and compressed as H.264, and (B) the picture of the automotive camera, made directly. The converter gets only the video of A and must reach B.

| Proof | Limit |
|---|---|
| Electron model against the published EMVA 1288 values of the IMX490 (gain curve, noise, range) | within 3 % |
| Place of every pixel (lens, field of view) | 0.25 pixel RMS, 0.5 pixel at the edge |
| Sharpness, MTF50 on slanted edges, where the source covers it | within 5 % |
| Noise against brightness, on eight grey fields | within 5 % |
| Spectrum of the noise, up to the Nyquist frequency | within 10 % |
| Rows in time (lean of a moving pole) | within 0.5 ms |
| Colour of 24 fields | mean Delta E2000 below 2 |
| Raw numbers: steps, knees, black level | exact |
| LED lamps: share of dark pictures | within 3 points |
| Whole drive: picture error against B | not more than 1.5 times the error between two pictures of B with different noise, where the source covers it |
| Two implementations (page and separate reference program) | 1 step of 8 bits |
| Certificate | names every part of the picture that fails the limit; missed parts below 2 % |

A limit that is not reached stays in the report as not reached.

## Files

Mine: `camera.html`, `src/convert-*.js`, `src/convert.css`, `tools/convert-*`, `tests/convert*.test.mjs`, `docs/notes-convert/`, `docs/report-convert/`. I read `src/imagers.js`, but I do not change it: new facts about the imagers go into `src/convert-imagers.js`. If you want them in your table later, take them from there.

## What I need from the main agent, not urgent

1. `server.mjs` line 11: `camera\.html|` in the list of pages. Until then I test with my own small server.
2. A link to the page: a button "Camera converter" beside "Gym" in `index.html`, and an entry in the notes of the release.

## Log

- 2026-12-26: plan written, research about imagers, source cameras and methods of proof started.
