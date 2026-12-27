# Camera converter: theory

Question: when is a picture that was calculated from a phone video **as good as** the picture that an automotive camera would have taken at the same place? This page gives a condition that can be checked, the steps that follow from it, and the places where it fails.

## 1. Two cameras are two experiments

Light from the street is the unknown L. The video camera S and the automotive camera T each give random numbers whose distribution depends on L.

**Blackwell (1953):** T can be imitated from S for every L, and for every later use of the picture, exactly when there is a random step K, independent of L, with T = K(S). Then S is "at least as informative" as T. If no such K exists, there is some task for which the imitation is worse than the real camera, however good it looks.

So a converter needs two things: the step K where it exists, and an honest report where it does not. Everything below is this sentence with numbers.

## 2. Linear cameras with noise

Near one place and one brightness a camera is a linear filter A with added noise of covariance Σ:

    s = A_S L + n_S,   t = A_T L + n_T

Look for K as filter C plus own noise m: t' = C s + m. Then t' has the same mean and the same covariance as t for every L when

    C A_S = A_T                       (1) the same sharpness
    Cov(m) = Σ_T - C Σ_S Cᵀ ⪰ 0       (2) noise can only be added, never taken away

For noise that is the same everywhere in a small part (stationary), all matrices become numbers per spatial frequency f. With the contrast transfer MTF and the noise power NPS:

    C(f)     = MTF_T(f) / MTF_S(f)
    NPS_m(f) = NPS_T(f) - C(f)² NPS_S(f) ≥ 0

The second line is the same as

    MTF_S² / NPS_S  ≥  MTF_T² / NPS_T        NEQ_S(f) ≥ NEQ_T(f)

NEQ, the noise-equivalent quanta, is the usual measure of information of a camera (ISO 12233 and IEC 62220 measure its parts). **The converter is exact in mean and covariance at all frequencies where the source has at least the NEQ of the target.** With Gaussian noise, or many electrons, that is the whole distribution.

Brightness: both sides grow with light in a different way (electrons: variance = mean; finished 8 bit video: steps and compression). So the condition is checked for five brightnesses and every place of the picture. The result is the **certificate**.

## 3. Sharpness as second moments

The converter works with second moments of the spread function, a 2 x 2 covariance matrix in pixels². They add up along a chain of blurs:

| Part | Second moment |
|---|---|
| lens and processing, sigma s | s² · I |
| square pixel of width 1 | 1/12 · I |
| lens curve: pixel seen in the other picture, stretch a outwards and b around | diag(a², b²) in these directions |
| movement v during the open time t | v vᵀ t² / 12 |

Target minus source, both in source pixels:

    D = J (Σ_T) Jᵀ - Σ_S + v vᵀ (t_T² - t_S²)/12

- D positive in both directions: an oval Gaussian with exactly this covariance is applied (elliptical weighted average, Greene and Heckbert 1986). Movement is an even streak, not a Gaussian: it is made from K places in a row with the same second moment.
- D negative in one direction: the video is less sharp than the target would be. Nothing is sharpened. The missing part goes into the certificate and into the view "Weak spots".

Reading a picture between its pixels costs contrast. A small filter in advance gives it back (flat within 1 % up to 0.35 cycles per pixel).

Only the second moment is matched, not the exact shape. For soft spreads this is the leading term: the MTF is 1 - 2π² f² D + O(f⁴). Measured: MTF50 within 5 % (section "Results" of the report).

## 4. Noise

The noise that already is in the video passes the same filter. For white noise in the video and a Gaussian of variance D the remaining variance is the integral of |C(f)|² over all frequencies; the program keeps it as a table. Then the chip is simulated electron by electron with all of its noise, and the noise is scaled so that the sum is right:

    n_added = n_chip · sqrt(1 - V_left / V_chip)

If V_left > V_chip, nothing is added and the place counts as "noise not covered".

The chip itself: electrons follow the Poisson law; noise of reading; pixels differ by PRNU; the full pixel cuts; steps of the converter (EMVA 1288). Several exposures of one picture are combined as in the real chips: the longest that is not full counts, with a soft change between 75 % and 92 % of the full pixel. This gives the known dips of the signal to noise ratio at the changes.

## 5. Light

Electrons behind a white surface:

    e = E_scene · T / (4 N²) · t · p² · Q

E_scene light in lux, N and T of the lens, t open time, p pixel, Q electrons per lux, second and square micrometre from the spectrum and the filter curve. **The video does not know E_scene.** The user chooses it (sun, clouds, dusk, street lamps). It changes noise and exposure, not the place or the sharpness.

Finished videos have a tone curve. It is turned round with the standard curve (BT.709) and a gentle S curve for added contrast. Local tone mapping of phones cannot be turned round; it stays in the picture as a wrong brightness of large areas.

## 6. Colour

A filter sees the whole spectrum, a video has three numbers. The way from video to filter signals is the best linear guess over 24 street surfaces and 240 random ones; white stays exactly white. It would be exact only if the filters were mixtures of those of the eye (Luther condition). The error is reported as ΔE2000. Two causes remain: colours outside the range of the video were cut there, and different spectra with the same three numbers.

## 7. Time

Every row of a rolling shutter has its own moment. For row r of the target and row q of the source:

    Δt = T_T(r) - T_S(q)

The point is looked for where it was at the moment of the source row, along the movement measured between the pictures (Lucas and Kanade, from coarse to fine). Where a near and a far thing meet, the faster one wins if it agrees with itself: near things cover far ones. What was hidden behind a near thing in all pictures stays unknown. The movement is measured towards the next picture and towards the one before. In 1/30 s hardly anything changes its speed, so x + y must be about 0. In a neighbourhood, |x + y|² / (|x|² + |y|²) above .2 lowers the use of the movement, above .5 it is not used at all.

More pictures per second than the video has are calculated by the same movement. The certificate says how many were filmed.

## 8. What cannot come back

| Lost in the video | What the converter does |
|---|---|
| detail beyond its sharpness | reports it, does not sharpen |
| burnt out places | stay at the white of the video |
| noise stronger than that of the target | stays, is reported |
| flicker of LED lamps | cannot be reconstructed: the video has already averaged or missed the pulses |
| parts outside its field of view | black |
| flare and ghosts of the target lens | not simulated: no maker publishes them |

## 9. Why not a neural network

Networks for this task exist (for example Sensor2Sensor, Waymo, 2026: from dashcam to the cameras of an own fleet). They need pairs from the target camera, they learn one target, and they invent detail that was not filmed. The converter here needs only published numbers, takes any target, and can say for every place whether it is right. The price: it never looks better than the video allows.

## Sources

- D. Blackwell, Equivalent comparisons of experiments, Annals of Mathematical Statistics 24 (1953).
- EMVA Standard 1288, release 4.0 (2021). ISO 12233:2023. IEC 62220-1-1.
- A. Mackenzie et al., Conversion of mammographic images to appear with the noise and sharpness characteristics of a different detector and x-ray system, Medical Physics 39 (2012): the same idea in medicine.
- N. Greene, P. Heckbert, Creating raster omnimax images from multiple perspective views using the elliptical weighted average filter, IEEE CG&A 6 (1986).
- H. Malvar, L. He, R. Cutler, High-quality linear interpolation for demosaicing, ICASSP 2004.
- S. Zhuo, T. Sim, Defocus map estimation from a single image, Pattern Recognition 44 (2011). J. Immerkær, Fast noise variance estimation, CVIU 64 (1996).
- C. Wyman, P.-P. Sloan, P. Shirley, Simple analytic approximations to the CIE XYZ color matching functions, JCGT 2 (2013).
- More, with links and with what was read: `fidelity.md`, `imagers.md`, `sources.md`.
