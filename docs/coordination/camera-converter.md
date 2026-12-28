# Camera converter: coordination

Task of the owner, 2026-12-26: turn an ordinary drive video (phone, action camera, dashcam) into the picture of a chosen automotive camera, with resolution, field of view, exposure, colour pattern, frame rate, shutter and light. Own corner with a good page, a technical report, an evidence film, proofs of fidelity on a strong theory. The place of the camera does not change and nothing is added to the scene.

Branch: `camera-converter`. It comes before requests 8 and 9 and hall 6 of `decisions.md`.

## What it is, in one paragraph

A new page `camera.html`. The user opens a video from the own disk; it never leaves the computer. The page undoes the source camera as far as the video allows (tone curve, lens, dark corners, time of every row) and takes the picture again with one of the automotive imagers: lens, sharpness, exposure, electrons, noise, colour filters, several exposures for the brightness range, rows read one after the other, raw numbers, development. Every result carries a **certificate**: which part is covered by the source video, which part is limited by it, and which numbers are estimates.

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

1. `server.mjs`: thank you, the page opens. Still missing: `mp4` among the file types (in the pattern of the paths, and `video/mp4` as its type), for the button "Example drive". Own videos work without it. **Please do this together with the merge:** the test "110: the server delivers every asset that the sources load" fails on this branch until then. The test is right, I did not work around it.
2. A link to the page: a button "Camera converter" beside "Gym" in `index.html`, and an entry in the notes of the release. **Done on 2026-12-28 (`43524f6` on `main`): the owner ordered the laptop to correct both buttons in `index.html`.** What was wrong on `15cb3d7`: In an `onclick` attribute a bare `open(...)` is `document.open`, not `window.open`: no window opens, and the running page is wiped. Measured in Chrome with a real mouse click: new window none, children of `body` 3 before and 0 after. With `window.open('camera.html','_blank')` and `window.open('gym.html','_blank')` both pages open and the main page stays (3 and 3). Only these two words were changed. A test that clicks both buttons would have caught it; there is none yet.
3. The proof tools film TaniWorld through `/?bench&test`. The switch `fixed`, which `gym/tools/film-imagers.mjs` uses, does nothing in the present version.

4. **Done on 2026-12-28 (`3ff0f74` on `main`, by order of the owner).** The new `src/convert-gpu.js` of this branch in `main` (one file of the converter, nothing else of the program is touched). On the page the side "Video" of the comparison, the side-by-side view and the magnifier showed a sharpened video after its sharpening had been taken off, not as it was filmed. The converted picture was never wrong. Details in the log, 2026-12-28.

## Facts about imagers that differ from `notes-118`

Read in data sheets, press texts and drivers on 2026-12-26, sources in `docs/notes-convert/imagers.md`. I did not change `src/imagers.js`.

| Imager | Here | Remark |
|---|---|---|
| IMX390 | 120 dB, 110 dB with LED mode | notes-118: 110 for both |
| IMX735 | 45 pictures per second with three exposures, 40 with four | notes-118: not read |
| IMX728 | 45 pictures per second | notes-118: not read |
| OX08D10 | about 149 dB | derived from 2.9 times the range of the OX08B40, notes-118: 140 |

## Results in short

All in `docs/report-convert/main.pdf`; numbers come from `tools/convert-report.py`.

## Log

- 2026-12-26: plan written, research about imagers, source cameras and methods of proof started.
- 2026-12-26: engine, page, tests, theory, proofs of the single parts. LED flicker left out: a video does not contain it, and it could only be painted in.
- 2026-12-27: whole drives as proof (day 1080p, day 4K, night). The first certificate looked only at noise and missed most errors of compression by day; now the converter measures its own error with two neighbouring pictures. Report, film.
- 2026-12-27: the example drive of the page is rendered without `streetRough.png` (`--free`), because the rights of that texture are not confirmed.
- 2026-12-27: two night recordings were replaced. Cause 1: world steps of 1/240 s; with 16 ms open time the true picture consisted of four separate copies instead of an even streak. Cause 2: `--speed` does not hold the car in the cities (zone 27 drives by its own route), so the drives ran at 170 to 240 km/h and more. Zone 0 (both day drives) was checked: the car drives exactly the set speed. New switch `--clock`: the recorder serves `src/sim.js` with a finer `DT`, no file of the simulator is changed, and everything drives at its true speed. With the first recording the certificate missed 3.8 % of the parts at 300 lux (limit 2 %, at the other seven light levels at most 1.3 %). The new recording has steps of 1/720 s. No constant of the certificate was changed after the first look at the night. The movement is now used only where the ways to the next and to the last picture agree: in the far too fast drives this removed wrong shifts (five of six pictures better, up to 0.35 steps of 255), in the good ones it costs at most 0.05.
- 2026-12-27: deleted, all my own: `C:\work\merged` and `C:\work\render` (copies of the repository for the merge test, checked: no file existed only there) and my copies of the two old 0.118 films (the originals are in `evidence/` on the Drive, same size).
- 2026-12-27: own evaluation checked and corrected. (1) "Missed parts below 2 %" had left open "of what". Of all parts: at most 0.8 % (day drives). Of the parts that really fail: up to 55 % at 5 lux (23 of 42), 23 % at 15 lux, 14 % at 30 lux, 2.4 % at 100 lux, below 1 % from 300 lux (1080p day). The report gives all three ways of counting and says "partly". (2) The report script left out light levels with fewer than 50 covered parts; it now shows them (1080p at 3000 lux: 7 parts, error 2.99). (3) 4K at 300 lux lies on the limit: 1.48 as mean difference, 1.52 as root mean square. The certificate was not changed afterwards.
- 2026-12-27: `night2`, a wrong night recording of my own, deleted.
- 2026-12-27: night drive measured (6 pictures, 1/720 s steps, 11.8 m/s). Raw error 1.04 x the ruler at 15 lux, 1.26 at 100, 1.65 at 300. Weak points, all in the report: from 300 lux on "good" is not reliable in this drive (24 % of the parts called good are not); in even places the noise is up to 4 % too strong at 15 lux, 22 % at 100 and 44 % at 300; the detail statistics (KL) are not better than those of a plain resize.
- 2026-12-27: the limits for strength and spectrum of the noise were fixed for all grey fields; the report had judged only the covered ones. Now "partly": 27 of 28 fields inside, the darkest one by day 5.7 % (limit 5 %) and 16.2 % (limit 10 %). View "Weak spots": stronger blue, and stripes where a place is less sharp and also has errors of the video.
- 2026-12-27: `main` (`2b0e354`) merged into this branch. Full suite on the merged state: 813 tests, 806 pass, 4 skipped, 3 fail: village and city in `tracks119` (known; this clone does not have your new page files), and test 110 (request 1).
- 2026-12-27: evidence film made, 3 min 18 s, 2560 x 1440 at 60 pictures per second and a 1080p version. It is not in the repository. It lies on the laptop in `C:/work/runs/cam/out`; the owner passes it on. State: finished, ready for your check and for the merge.
- 2026-12-27: deleted, all my own, in `C:/work/runs/cam`: `night1` (first night recording with the wrong clock and speed; its result is written down above), `nighttest`, `free` (raw data of the example drive; the video itself is `public/convert-drive.mp4`), and the single shots of the film. Kept for checks and for making the film again: `day`, `fine`, `night`, `proof`.
- 2026-12-27: **tested on real phone drives, by request of the owner** (8 parts of 6 private drives: Android 1080p and 4K, iPhone; videos, pictures and places stay on the laptop, only numbers are in the repository). Until then only simulated drives had been tested. Found and changed: (1) phones sharpen; it is measured in the middle half of the picture and taken off, error against the truth on sharpened day drives 5.82 to 4.35 (1080p) and 3.44 to 2.92 (4K). (2) iPhone files with pictures shown before their key picture, and videos cut in front of a key picture. (3) Videos stored upside down are read exactly. (4) White of the developed picture follows the scene. New source "Phone, main camera, 73°". Section 6 of the report. Full suite: 818 tests, 811 pass, 4 skipped, the same 3 fail as before. Needed from you: nothing new, request 1 stays.
- 2026-12-27: deleted, all my own, in `C:/work/runs/cam`: my copy of one 4K drive (the original is unchanged on the Drive, same size) and the raw data of today's comparison runs (`day/c-*`, `day/r-*`, `fine/s-*`); the results `res-*.json` are kept.
- 2026-12-27: **the laptop agent works in the project folder now, by order of the owner** (space is needed on the laptop's C drive). All its files are in the subfolder `laptop/` of the project folder on the Drive: `laptop/TanitSim` (working files of this branch), `runs`, `tools`, `dl`, `venv`. Nothing beside `laptop/` was changed. Paths `C:/work/...` in older entries now mean `laptop/...`. The git history itself is not in the Drive, because `docs/repository.md` forbids it. Please never copy `laptop/` into a clone: it holds private films of real drives. A `.gitignore` inside keeps the whole folder out of git.
- 2026-12-27: deleted by order of the owner (space), all my own: 12.6 GB of raw pictures of the simulated test drives and charts (284 files `.f32`, `.rgb`, `.yuv` in `day`, `fine`, `night`, `proof`). Kept: all results, videos, settings (`drive.json`) and logs; list of the deleted files in `laptop/runs/cam/deleted-raw.json`. Checked: `tools/convert-report.py` still gives the same numbers for the report. The raw pictures can be made again with `tools/convert-drive.mjs`, `convert-drive-proof.mjs` and `convert-proof.mjs`.
- 2026-12-28: the owner ordered the merge; you had merged already (`6782e14`, `6bd0f10`). Checked on `main` (`15cb3d7`): last commit of the branch contained, all files of the converter unchanged, converter tests 19 of 19, test 110 of the assets passes now, example drive and one real phone drive convert without an error of the page. Full suite in the laptop's clone: 834 tests, 825 pass, 5 skipped, 4 fail, all with the filmed worlds, whose newest page files this clone does not have (`tracks119`: village twice, city once; `real119`: village, "a change in the way gives the wheel to the pilot"). The two buttons were broken, see request 2. Request 1 is done, thank you.
- 2026-12-28: by order of the owner, both buttons corrected in `index.html` and pushed straight to `main` (`43524f6`, one file, two words). Checked with real mouse clicks in the complete running page: `gym.html` and `camera.html` open, the main page stays, no error of the page; `gym113`, `startup` and `convert`: 36 of 36 tests. Please pull before you change `index.html`.
- 2026-12-28: found and corrected while making the film: `same()` in `src/convert-gpu.js` drew the video from the light without sharpening. Measured on a sharpened 1080p test video against FFmpeg's decoding of the same picture: mean difference 7.84 of 255 before, 0.04 after; unsharpened video 0.05 before and after. The converted picture is the same number for number in both versions. Checked in the engine and on the running page (sharpened video opened, old and new code, no error of the page); converter tests 19 of 19. Cost: one more picture in the memory of the graphics card per loaded picture of a sharpened video (1080p 17 MB, 4K 66 MB).
- 2026-12-28: **evidence film updated, by order of the owner**: 3 min 57 s, 18 shots, 2560 x 1440 at 60 pictures per second, and a 1080p version. New: three shots about the sharpening of phones (`s-seam`, `s-truth` on a simulated drive, `s-real` with the numbers of the real drives, no picture of them), and the walk through the page as it is now. All shots were rendered again with the present converter. The true pictures of the day and night drive had been deleted and were recorded again for the seconds that the film shows (45 and 30 pictures); against the old results the error of the light differs by at most 0.001 of 255, the raw error by at most 0.2 %. The film uses the normal world with `streetRough.png`: its rights have to be clear before the film is shown in public. It is not in the repository; it lies in `laptop/runs/cam/out`.
- 2026-12-28: `tools/convert-film.mjs` works in folders with a space in their name and can render in parts (`--after=<shot>` gives the last picture of the shot before, for the crossfade).
- 2026-12-28: deleted, all my own: 6.8 GB of temporary data of the film (single shots, the new raw pictures of the day and night drive, copies of the test videos) and the two older versions of the film, replaced by the new ones. Kept in `laptop/runs/cam`: the test videos, all results and `film.json` with the numbers of the film.
- 2026-12-28: **two whole real drives converted, by request of the owner** (28 s and 41 s, Android 1080p, cloudy city; recorded after the converter was finished, so nothing was tuned on them), with the save button of the page, to the OX03C10 and the IMX390. Until then only parts of ten seconds had been converted. Sharpening found: seams of 21 % and 24 % of the edge, 0.5 % and 1.2 % after the conversion. Own estimate of the error, middle of five pictures per drive, target OX03C10: 3.1 to 1.9 and 3.7 to 2.2 times the noise of the camera; the limit of 1.5 is missed again. No error of the page. There is no true picture of an automotive camera. The videos are private and stay in `laptop/runs/cam`. Checked besides: the iPhone part, converted again with the present version, is the same file byte for byte.
