# How to prove that a camera-to-camera conversion is faithful

Research date 2026-12-26. Scope: ordinary drive video (phone, action camera, dashcam) turned into the picture of a chosen automotive camera. Camera position is not changed and no objects are added.

**Labels**
- **R** = I read the page or the PDF text itself. Many web pages were read through a tool that answers questions about the page, so check the exact wording before quoting.
- **S** = I only saw a search summary. Check it before quoting.
- **M** = from memory, no source.
- **D** = my own derivation or calculation. Not a published statement.
- "not found" = looked for, no source found.

Nothing was downloaded except pages and papers for reading. No dataset, video or model was fetched, so no dataset content was checked by eye.

---

## 0. The short answer

1. **No published standard says how close a simulated camera must be to the real one.** NVIDIA states this openly and used the calibration error of real cameras as its limit instead. [R, NVIDIA](https://developer.nvidia.com/blog/validating-drive-sim-camera-models)
2. The usual way out, and the one to copy, is **"real against real" as the ruler**: the converted picture passes if it differs from the target camera by no more than two real units, or two real recordings, differ from each other. Precedents: [R, NVIDIA](https://developer.nvidia.com/blog/validating-drive-sim-camera-models), [R, lidar model, three identical sensors](https://www.mdpi.com/1424-8220/25/24/7642), [R, detector test with real-real baseline](https://ar5iv.labs.arxiv.org/html/2208.01022).
3. **The closest solved problem is in medical imaging, not in driving.** Mammograms of one detector were converted into the look of another (linearise, blur to the target sharpness, add the missing noise by its spectrum) and checked against real pictures of the target detector: detection threshold differed by 0 to 4 % at normal dose and at most 11 % over five doses. [R, Mackenzie 2012](https://www.osti.gov/biblio/22098856)
4. **Two different claims must be kept apart (D):**
   - *Sensor conformity*: the output has the sharpness, noise, colour pattern, timing and range of the target camera. This can be proven with test charts and data-sheet values.
   - *Scene truth*: the output equals what the target camera would really have recorded in that street. This is limited by what the source video still contains (section 3) and can only be proven with a real recording from both cameras at the same time.
5. **No open dataset was found that has an ordinary phone and an automotive camera recording the same drive at the same moment in raw.** The nearest open ones test lens, field of view and sharpness, but not the change of sensor (section 5). A short own recording with both cameras side by side would close this gap.

---

## 1. Prior art

### 1.1 Physics-based camera models, compared with a real camera

| Work | What was converted or modelled | How fidelity was measured | Result | Licence |
|---|---|---|---|---|
| ISETCam / ISET3d, Pixel 4a (Sony IMX363) | Rendered box scene to raw of a real phone | Colour chart, light fall-off, line spread / MTF by ISO 12233, noise against level (500 patches of 10 x 10 px) | Raw channel values agree to about 9 % after a fitted 3 x 3 matrix. Conversion gain 0.1677 against 0.1707 DV/e- (1.8 %). Fall-off 60 % simulated against 70 % real (microlenses missing). [R](https://ar5iv.labs.arxiv.org/html/2201.07411) | ISETCam MIT [R](https://api.github.com/repos/ISET/isetcam/license) |
| ISETAuto generalisation | Simulated camera pictures to train a car detector | AP@0.5 across real datasets | Simulated to KITTI 0.62, BDD 0.47, Cityscapes 0.59. Real to real: Cityscapes to BDD 0.42, KITTI to Cityscapes 0.35, BDD to KITTI 0.67. So the change between two real datasets is as large as the change from simulation. Bit depth and gamma mattered (>0.1), colour pattern hardly. [R](https://ar5iv.labs.arxiv.org/html/1912.03604) | see ISETCam |
| ISETHDR | Split-pixel and RGBW automotive sensors | Comparison with a Pixel 4a, only by eye | No number. 2,000 scenes. [R](https://arxiv.org/abs/2408.12048) | Code MIT; data licence not stated [R](https://github.com/ISET/isethdrsensor) |
| 13 simulated cameras, object distance at 50 % detection | Lens and sensor varied | Distance against MTF50 | MTF50 from 75 to 125 cy/mm gives about +20 m; bootstrap SD about 10 m. No own check on a real camera. [R](https://arxiv.org/abs/2303.00983) | not checked |
| CARLA camera against real camera (FAU, 2025) | Better optics and tone model for CARLA | Real ISO 12233:2023 and ISO 14524 target and its digital twin; pedestrian target 5 to 100 m | Michelson contrast 112.73 % better and tone curve 85.16 % better than the default model, as stated in the abstract. The default model made the detector look too good. [R](https://cris.fau.de/publications/360588659) | not found |
| NVIDIA DRIVE Sim | Simulated against real car cameras | Lens distortion, position, reprojection, colour chart | Distortion difference on average 0.20 %, at most 0.50 to 0.58 % of the field of view. Position within 3 cm, angle within 0.4 degrees. Reprojection 1.4 / 1.62 px against a 2 px real-world limit. Colour difference avg 0.010, max 0.036 before the ISP, as reported there. **Noise, sharpness and brightness range are not reported.** [R](https://developer.nvidia.com/blog/validating-drive-sim-camera-models) | closed |
| Patent US 12,223,680 | Virtual camera model against calibrated real camera | Charts and raw frames: dynamic range, noise, colour accuracy, rolling shutter, demosaicking, sharpening, tone mapping; measured with Imatest | Requires each value to be within a "threshold delta"; the number is not given. [R, first 80 % of the text](https://patents.google.com/patent/US12223680B2/en) | patent: have it checked before a commercial validation tool copies the workflow |
| Anyverse | Sensor simulation | Colour chart against ISET | No numbers found. [S; page refused access] | closed |
| Applied Intuition, dSPACE | Camera simulation | - | No published camera fidelity number: not found | closed |

### 1.2 Turning finished pictures back into raw

| Work | Result | Licence |
|---|---|---|
| Brooks et al., "Unprocessing" | Noise y ~ N(x, l_read + l_shot x), inverse tone curve, inverse gains that protect highlights. Denoiser trained on it reaches 48.89 dB raw / 40.35 dB sRGB on real Darmstadt pictures. Without a realistic noise model 38.65, without unprocessing 39.02 (sRGB). [R](https://ar5iv.labs.arxiv.org/html/1811.11127) | Apache-2.0 at repository root [R](https://raw.githubusercontent.com/google-research/google-research/master/LICENSE) |
| Invertible ISP | Raw recovery 44.2 to 48.6 dB when the ISP is trained as invertible. On the same pictures Unprocessing gets 26.3 to 30.1, CycleISP 30.2 to 34.5 dB. [R](https://ar5iv.labs.arxiv.org/html/2103.15061) | MIT [R](https://api.github.com/repos/yzxing87/Invertible-ISP/license) |
| CycleISP | see above | non-commercial [R](https://github.com/swz30/CycleISP/blob/master/LICENSE.md) |
| RAW-Diffusion (Sony, 2025) | RGB to raw 30 to 45 dB depending on camera, 25 picture pairs are enough. Detector with 100 real raw pictures: AP 18.2 / 18.0; with converted BDD added: 26.5 / 28.6. [R](https://arxiv.org/html/2411.13150v1) | Apache-2.0 [R](https://github.com/SonyResearch/RAW-Diffusion) |
| ReRAW (Sony, 2025) | 41.0 dB on Nikon night pictures. [S](https://arxiv.org/html/2503.03782v1) | MIT [R](https://api.github.com/repos/SonyResearch/ReRAW/license) |
| CycleR2R, unpaired | Detector trained on simulated raw, tested on real iPhone raw: 59.1 AP; plain inverse 51.1, CycleISP 52.7, RGB baseline 55.6. [R](https://ar5iv.labs.arxiv.org/html/2212.07778) | not found |

**Reading (D):** these numbers are for a *known* ISP or one that was learned from pairs. For an unknown phone or YouTube video the inverse tone curve is a guess, and 26 to 34 dB is the realistic level (rows "Unprocessing" and "CycleISP" in the Invertible ISP paper).

### 1.3 Raw of camera A into raw of camera B

- Nguyen 2014: one global 3 x 3 matrix has a mean error of 1.07e-2 (RMSE), a matrix per light source 0.77e-2, their 3 x 4 version 0.68e-2. Global map: 3.7 to 5.5 % error on white points, 5.3 to 6.6 % on colours. [R](https://www.eecs.yorku.ca/~mbrown/pdf/cvpr2014_raw_to_raw.pdf)
- Afifi 2021 (Galaxy S9 and iPhone X): colour difference 10.2 / 18.8 with one matrix, 6.3 / 6.5 with their network. [R](https://ar5iv.labs.arxiv.org/html/2106.13883) Code MIT, data licence not stated. [R](https://github.com/mahmoudnafifi/raw2raw)
- "Beyond Calibration" 2025: deltaE00 1.76 on NUS; with a light-independent 3 x 3 matrix 3.48, with an extra spectrometer 2.94. [R](https://arxiv.org/html/2506.08650v2)
- MERIT (CVPR 2026): one model for five sensors, adds a loss on the noise-against-brightness curve; +5.56 dB claimed. [R, partly](https://arxiv.org/abs/2603.20836)
- RAWild (2026): physics-based raw simulation across cameras. [S](https://arxiv.org/abs/2605.05941)

### 1.4 Drive video into another camera, and use for training

- **Sensor2Sensor (Waymo, CVPR 2026)** is the closest published goal: one dashcam video into eight car cameras plus lidar, with a diffusion network. FID 6.47, PSNR 19.06 dB, SSIM 0.539, FVD 278, people preferred it in 83 to 85 % of comparisons. It does not model noise, resolution or rolling shutter, and no code release is stated. [R](https://arxiv.org/html/2605.22809v1) **This leaves room for a method that invents nothing and is measured in physical units (D).**
- Sensor Transfer (Carlson 2018): learned exposure, noise, blur and colour cast; detector AP 51.0 to 52.7 (KITTI) and 30.1 to 35.5 (Cityscapes). No fidelity number, only a style loss. [R](https://ar5iv.labs.arxiv.org/html/1809.06256)
- Electron-map thinning on Sony A7M3 raw (2026): person detection mAP real 0.30 +/- 0.02, with correct noise 0.31 +/- 0.01, darkened without noise 0.33 +/- 0.01. **Without the noise step the result looks better than reality.** At strict overlap (AP80) the detector still sees a difference. [R](https://arxiv.org/abs/2605.22455)
- Which effect matters for detectors: distortion, colour and exposure most; noise and demosaicking little. [R](https://ar5iv.labs.arxiv.org/html/2211.08599) For small far objects this does not hold: blur and noise together cost most in a 2026 raw study. [R](https://arxiv.org/abs/2609.38265)

---

## 2. Standards, formulas, tolerances

### 2.1 EMVA 1288, Release 4.0 Linear (the core of the sensor proof)

All from [R, EMVA 1288 R4 Linear](https://www.emva.org/wp-content/uploads/EMVA1288Linear_4.0Release.pdf), equation numbers in brackets. mu_p = photons per pixel, eta = quantum efficiency, K = gain in DN/e-, sd = dark noise in e-, sq2 = 1/12 DN2.

| Quantity | Formula | Eq. |
|---|---|---|
| SNR | eta mu_p / sqrt(sd^2 + sq2/K^2 + eta mu_p) | 21 |
| Photon transfer | s_y^2 = s_y.dark^2 + K (mu_y - mu_y.dark), fitted from 0 to 70 % of saturation | 50 |
| Quantum efficiency | eta = R / K (R = responsivity) | 52 |
| Dark noise | sd = sqrt(s_y.dark^2 - sq2) / K | 53 |
| Sensitivity threshold | mu_p.min = (1/eta) (sqrt(sd^2 + sq2/K^2 + 1/4) + 1/2) | 26 |
| Dynamic range | DR = mu_p.sat / mu_p.min; in dB: 20 log10 | 28 |
| Largest SNR | sqrt(mu_e.sat) | 55 |
| Linearity error | mean absolute relative deviation from the fit, 5 to 95 % of saturation | 62-63 |
| Dark offset spread | DSNU = s_y.dark(spatial) / K | 66 |
| Gain spread | PRNU = sqrt(s_y.50^2 - s_y.dark^2) / (mu_y.50 - mu_y.dark), spatial | 67 |
| Total SNR | eta mu_p / sqrt(sd^2 + DSNU^2 + sq2/K^2 + eta mu_p + PRNU^2 (eta mu_p)^2) | 69 |

Rules in the same document that act as tolerances:
- The linear model may be used only if the local slope of the photon transfer curve deviates by less than **3 %** on average (51).
- Relative uncertainty of a measured variance = **sqrt(2 / (N M))** for N x M pixels (19), so 0.14 % for one megapixel.
- Two pictures per exposure step; at least 50 steps, at least 9 in production.
- Saturation is reached when 0.1 to 0.2 % of pixels are at the maximum.

**HDR and non-linear cameras** (nearly all automotive sensors) need Release 4.0 *General*: noise is referred back to the input, s_p = s_y / (d mu_y / d mu_p) and SNR_p = (mu_p / mu_y)(d mu_y / d mu_p) SNR_y; dynamic range uses the point where SNR_p = 1. [R, EMVA General](https://emva.org/wp-content/uploads/EMVA1288General_4.0Release.pdf)

Example of a target data sheet that is fully measured this way, for the Sony IMX490 (Lucid TRI054S): dynamic range 123.6 dB, largest SNR 50.8 dB, saturation 120,000 e-, threshold 1.5 photons, dark noise 0.54 e-, gain 9.83 DN24/e-, 3.0 um pixels, 2880 x 1860, rolling shutter. [R](https://thinklucid.com/product/triton-5-mp-imx490/) Cross-check (D): 20 log10(sqrt(120000)) = 50.8 dB, so the sheet agrees with eq. 55.

### 2.2 ISO picture-quality standards

| Standard | What it fixes | Status |
|---|---|---|
| ISO 12233 (e-SFR) | Sharpness from a slightly tilted edge. MTF = magnitude of the Fourier transform of the line spread function, which is the derivative of the oversampled edge | Definition M; repeatability numbers in 2.5 |
| ISO 14524 (OECF) | Relation between light on the sensor or scene luminance and code value | S |
| ISO 15739 (noise) | SNR = g L / s, with g = slope of the OECF, reported at 0.13 of the reference luminance; dynamic range = L_sat / L_min with SNR = 1; fixed pattern from at least 8 averaged pictures | [R, Imatest](https://www.imatest.com/imaging/iso-15739/) |
| ISO 17850 (distortion) | Distance between where a grid dot should be (scaled from the centre) and where it is, plotted over picture height; single value = largest peak-to-peak. Error from an uneven chart at most 0.045 % | [R, sample pages](https://cdn.standards.iteh.ai/samples/60819/4ac821d60dc34d91bf1bf4c812a7eb93/ISO-17850-2015.pdf) |
| ISO 17957 (shading) | Colour shading Dc = max sqrt((a*-mean a*)^2 + (b*-mean b*)^2); total = sqrt(range L*^2 + range a*^2 + range b*^2) | [R, sample pages](https://cdn.standards.iteh.ai/samples/31974/9b0e10177963445eabf0ce7d8aaf07c8/ISO-17957-2015.pdf) |

The IEEE P2020 white paper says EMVA 1288 and ISO 12233 alone are not enough for cars, for example because HDR is not covered in ISO 12233. [R](https://www.imatest.com/wp-content/uploads/2021/09/P2020_white_paper.pdf)

### 2.3 IEEE 2020 automotive measures

- The standard: IEEE 2020-2024, approved 2024-12-11, published 2025-03-21, behind a paywall. **Its exact formulas and any limits: not found in open sources.** [S](https://standards.ieee.org/ieee/2020/6765)
- **Contrast detection probability (CDP)**, now called contrast transfer accuracy (CTA) in the standard: probability that the measured contrast lies in a tolerance band around the true one, CDP = Pr[C_in (1 - e) <= C_meas <= C_in (1 + e)]. The DXOMARK paper uses e = 10 %. [R, formula](https://corp.dxomark.com/wp-content/uploads/2023/05/EI_2023_IQSP-309_Valentine-Klein.pdf) Renaming: [R, Image Engineering](https://image-engineering.de/en/resources/image-quality-factors/contrast-transfer-accuracy). Imatest says its own CDP follows an early draft and is not the CTA of the final standard, so name the version used. [S]
- **CSNR** = mean contrast / standard deviation of contrast. [R, same DXOMARK paper](https://corp.dxomark.com/wp-content/uploads/2023/05/EI_2023_IQSP-309_Valentine-Klein.pdf) It still separates cameras where CDP is already saturated. [S]
- Link between both (D): with unbiased Gaussian contrast, CDP = erf(e CSNR / sqrt 2). For e = 10 %: CSNR 10 gives 0.68, 20 gives 0.95, 30 gives 0.997. A converter can therefore be tested on CDP against its own noise model, without a chart recording.
- **Flicker**: flicker modulation index, flicker detection index and modulation mitigation probability (probability that the signal stays within a band around the reference while the lamp pulses). [R, words and variables only](https://www.image-engineering.de/library/image-quality/factors/1278-flicker-mmp) The exact formulas are shown there as pictures: not found as text.
- **Johnson criteria**: about 1.0 line pair on the target for detection and 6.4 for identification at 50 % [S, Wikipedia], recognition 4 [M]. They are known to be weak predictors; the successor (TTP) uses P = (V/V50)^b / (1 + (V/V50)^b) with b about 1.5. [S](https://journals.spiedigitallibrary.org/journals/optical-engineering/volume-43/issue-11/0000/New-metric-for-predicting-target-acquisition-performance/10.1117/1.1799111.full) Use only as a rough range check.
- VDA document on camera simulation tolerance: not found.

### 2.4 Numerical check of these tests (D)

I ran a small simulation (1024 x 1024 px, source read noise 2 e-, target 1.5 e-, light reduced to 30 %):

| Test | Result |
|---|---|
| Add only the missing variance | Variance within 0.4 % of a direct simulation at 5, 50 and 500 e- |
| Add the full target noise on top (common mistake) | Variance 22 to 30 % too high |
| Blur, then add the missing *spectrum* | Noise spectrum 0.97 to 1.02 of the target over 16 frequency rings |
| Blur, then add white noise with the right *total* variance | Total variance exact, but the spectrum is up to 28 % off |

**Consequence:** a check of the standard deviation alone is not enough. The noise spectrum must be part of the proof.

### 2.5 Tolerances one can cite

| Quantity | Defensible limit | Basis |
|---|---|---|
| Sharpness, MTF50 | **+/- 5 %** in good light, up to 10 % otherwise | One real camera, 10 pictures: 0.230 +/- 0.013 cy/px, i.e. 5.7 %. [R, Roland 2015](https://www.imatest.com/wp-content/uploads/2015/02/Slanted-Edge_MTF_Stability_Repeatability.pdf) Raw at ISO 200 3.1 to 4.5 %, at ISO 1600 7.4 to 12.1 %; above 10 % is called serious. [R, Imatest](https://docs.imatest.com/docs/mtf-measurement-consistency) |
| Noise level | **3 %** on flat patches, 10 % in real scenes | Low-dose CT insertion: within 3.2 % on phantoms, 2.0 to 9.7 % on patients. [R, Yu 2012 abstract](https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=ext_id:22805680&resultType=core) |
| Noise spectrum | about **4 %** | Mammography noise model. [S](https://www.osti.gov/biblio/22403174) |
| Photon transfer linearity | **3 %** | EMVA 1288 eq. 51, see 2.1 |
| Conversion gain | about **2 %** | 1.8 % on the Pixel 4a. [R](https://ar5iv.labs.arxiv.org/html/2201.07411) |
| Contrast-detail threshold | **4 %** normal, 11 % worst | [R, Mackenzie 2012](https://www.osti.gov/biblio/22098856) |
| Contrast band for CDP | **+/- 10 %** | [R, DXOMARK](https://corp.dxomark.com/wp-content/uploads/2023/05/EI_2023_IQSP-309_Valentine-Klein.pdf) |
| Lens geometry | **0.5 %** of field of view, **2 px** reprojection | [R, NVIDIA](https://developer.nvidia.com/blog/validating-drive-sim-camera-models) |
| Colour, raw A to raw B | deltaE00 **2 to 3.5** | [R](https://arxiv.org/html/2506.08650v2) |
| Noise histogram, KL divergence | **0.05** acceptable, 0.01 very good | See 4.1 |
| Detector result | inside the real-real spread, there **0.01 to 0.03 mAP** | [R](https://arxiv.org/abs/2605.22455) |

These limits come from measurement repeatability and from earlier conversion studies. None of them is an official acceptance limit for camera simulation.

---

## 3. What a conversion can and cannot restore

### 3.1 Chain and sharpness

For a linear picture of camera A, with s = ratio of collected electrons (B/A):

1. Undo the tone curve, so values are proportional to light.
2. Remap the geometry from lens A to lens B.
3. Blur with **H(f) = MTF_B(f) / MTF_A(f)**. The ratio method was used for mammograms. [R, abstract, Mackenzie 2011](https://openresearch.surrey.ac.uk/permalink/44SUR_INST/15d8lgh/alma99516299902346)
4. Resample to the pixels of B, sample its colour pattern, scale by s.
5. Add the missing noise (3.2), quantise, then apply the ISP of B.

**Limit (D):** this is honest only where MTF_A >= MTF_B at every frequency B can show. Where H > 1 the step is sharpening: it raises noise and restores nothing that was lost. Where MTF_A is near zero, or beyond half the sampling rate of A, the detail does not exist in the source.

Practical rule (D): compare in cycles per degree, not per pixel. A 1080p, 110 degree dashcam cannot become a true 8 MP, 120 degree camera. A 4K phone with a normal lens can become a 2 to 3 MP camera with a wider pixel pitch in angle, but only inside its own field of view: a wider field of view cannot be created, so the outside must stay empty and be marked as "not covered".

### 3.2 Noise

- Flat field, per pixel: **var_add = var_B - s^2 var_A**.
- By spatial frequency: **NPS_add(f) = NPS_B(f) - s^2 H(f)^2 NPS_A(f)**, and this must not be negative. The version without H is in [R, patent US 7,480,365, eq. 4](https://patents.google.com/patent/US7480365), which assumes that the added noise is independent and that frequencies are below Nyquist. The factor H^2 follows from linear filtering (D); checked numerically in 2.4.
- If NPS_add is negative anywhere, the source is noisier than the target. Then only averaging or denoising helps, and the result is an estimate, not a conversion.
- Photon noise is exact by **thinning**: if the count is Poisson with mean L, keeping each electron with probability p gives a Poisson count with mean pL. [M; standard probability] CT version including read noise e^2: I_sim = Binomial(I + e^2, p) + Poisson((1-p) e^2) - e^2; thinning removes correlation between neighbours, which then has to be put back. [R, Elhamiasl and Nuyts 2019](https://johannuyts.github.io/publications/Masoud_Elhamiasl_Fully3D2019.pdf)
- Noise model with clipping: s^2(y) = a y + b, clipped to [0, 1]. [S, Foi 2008, DOI 10.1109/TIP.2008.2001399] Near black and white, clipping biases the mean as well; the measured distribution is a Gaussian plus spikes at 0 and 1. [R, Plotz and Roth 2017](https://arxiv.org/abs/1707.01313)
- In low light a Gaussian read noise is not good enough: a Tukey-lambda model fits real sensors with R^2 0.972 to 0.978 against 0.880 to 0.961, and row noise and quantisation must be modelled separately. [R, ELD](https://ar5iv.labs.arxiv.org/html/2003.12751)

**Compressed video is a special case.** The AV1 authors state that grain and sensor noise are random and cost very many bits, so the grain is removed, described by a few numbers and synthesised again after decoding, with a strength that depends on brightness and an autoregressive pattern. [R](https://norkin.org/pdf/DCC_2018_AV1_film_grain.pdf) So for YouTube or dashcam material (D):
- the original sensor noise is mostly gone and var_A must be *measured* in the decoded video, never taken from the phone's data sheet;
- block and ringing errors remain; they are not noise and would be passed on. Shrinking the picture by a factor of 2 or more reduces them most;
- re-synthesising target noise is accepted practice, but blurred-out texture does not come back.

### 3.3 Clipped highlights and exposure

- Light above saturation is lost. In a 2021 study, common HDR scores were dominated by how well the camera curve was inverted, and methods that restored no highlights at all could compete. So good HDR scores do not prove that highlights were restored. [S, Eilertsen 2021](https://arxiv.org/abs/2108.08713)
- **Rule (D):** mark clipped source pixels, keep them out of every score, and report their share. A 120 to 140 dB target cannot be *proven* from an 8-bit source. What can be shown is that the target model behaves correctly on synthetic HDR input.
- Absolute light level is unknown in finished video. Electrons per pixel need an anchor (sun height, sky, known exposure data, or an assumed scene luminance). State the assumption and show the result for half and double the value (D).

### 3.4 Colour and colour pattern

- A camera records true colour only if its three curves are a linear mix of the eye's curves (Luther condition): X = Q M. How close it comes is given by the Vora value, trace(Q Q+ X X+) / 3, from 0 to 1. Average of 28 real cameras: 0.918; above 0.95 is called acceptable, above 0.99 very good. [R](https://ar5iv.labs.arxiv.org/html/2003.12645)
- The same test works for camera A to camera B (D): the raw values of B follow exactly from those of A only if the curves of B are a linear mix of the curves of A. Put the curves of A and B into the same formula and state the value. The rest is metamerism: two materials that look equal to A can look different to B, and no algorithm can know which it was.
- Special patterns (RCCB, RCCC, RYYB, RGBW, near-infrared) use a clear, yellow or infrared channel that must be *estimated* from RGB. Treat this as a model with an error bar, tested on spectral data (D).
- Bayer pattern: brightness sits at low frequency, colour sits around (0.5, 0), (0, 0.5) and (0.5, 0.5) cycles per pixel. Fine brightness detail overlaps with colour there and causes false colours and zipper patterns. [R, Dubois](https://www.site.uottawa.ca/~edubois/SingleSensorImaging/Bayer_structure/)
- Consequence (D): each target pixel needs real colour information at its place. A source with **2 x 2 or more source pixels per target pixel** has measured all three colours there. Below that, the target pattern is filled with values the source camera itself had guessed, and the typical colour errors of the target will be too weak.

### 3.5 Time: frame rate, shutter, motion blur, flicker

- Row timing: readout time = row time x number of rows, all rows have the same exposure length. [R, Basler](https://docs.baslerweb.com/electronic-shutter-types)
- To change the rolling shutter, each target row v needs the scene at t0 + v t_row,B. The source has it at t0 + v t_row,A. The difference is bridged by interpolated motion between frames. It is exact for a still scene, good for smooth motion, and undefined where something was hidden (D).
- Motion blur: averaging interpolated frames in linear light (9 frames raised to 65), adding clipped highlights, sensor noise and an ISP came close to real blur for training (32.06 dB against 32.53 dB with real blur, 30.12 dB with simple averaging). [R, RSBlur](https://ar5iv.labs.arxiv.org/html/2202.08771) Blur already in the source can only become longer, not shorter (D).
- **LED flicker cannot be recovered.** Lamps pulse faster than the frame rate, so the source holds only its own samples. Target flicker can be *simulated* once pulse frequency and on-share are assumed, and must be labelled as an effect, not as converted content (D).

### 3.6 What may be claimed (D)

| Feature | Provable by charts | Provable for the real scene |
|---|---|---|
| Field of view, distortion | yes | yes, inside the source view |
| Sharpness | yes | yes, where MTF_A >= MTF_B |
| Noise level and spectrum | yes | yes, on unclipped flat areas |
| Resolution, colour pattern, demosaicking | yes | with 2x or more oversampling |
| Bit depth, compression curve | yes | yes, as a data format |
| Brightness range | yes, with synthetic HDR input | only for unclipped pixels |
| Colour of target sensor | yes, with known spectra | with an error bar |
| Rolling shutter, frame rate | yes, with moving bars | smooth motion only |
| LED flicker | yes | no, simulation only |
| Clear / infrared channel | partly | estimate only |

---

## 4. Statistical tests

### 4.1 Distribution distances for noise
- KL divergence between histograms of real and modelled noise is the accepted number. Noise Flow on SIDD: Gaussian 0.394, camera's own noise curve 0.052, Noise Flow 0.008. [R](https://ar5iv.labs.arxiv.org/html/1908.08453) A second study: Gaussian 0.547, Poisson-Gaussian 0.0101, its own network 0.0016. [S](https://arxiv.org/abs/2008.09370)
- Weakness: this only compares single pixel values. It cannot see spatial patterns, row noise or compression blocks. Always add the noise spectrum and a row and column test (D, see 2.4).

### 4.2 Two-sample tests
- MMD, a kernel test with an unbiased estimator (Gretton 2012), and the classifier test, score = |accuracy - 1/2|. [S](https://arxiv.org/abs/2002.09116) Train a small classifier on "converted or real?" patches of the *same* scene; 50 % means it cannot tell.
- A missing significant difference is **not** proof of equality. Use an equivalence test: two one-sided tests, with the limits of table 2.5 fixed *before* the measurement (M, standard statistics).
- Sample size (D): to measure variance to 1 % (one sigma) takes 2 / 0.01^2 = 20,000 independent pixels, 0.45 % takes 100,000. After blur or demosaicking neighbouring pixels are linked and more are needed. Repeat over whole scenes (bootstrap by scene, not by frame).

### 4.3 FID and KID: supporting numbers only
- FID is biased for a limited number of pictures, and the bias depends on the model under test. [S](https://arxiv.org/abs/1911.07023)
- Picture resizing and JPEG quality alone change FID strongly; large "improvements" can be produced just by the JPEG setting. [S, Clean-FID](https://arxiv.org/abs/2104.11222)
- The network shrinks the picture first, so FID cannot see most of what is converted here: fine sharpness, noise, colour pattern (D).

### 4.4 Detector test
- Compare the *distribution* of overlap (IoU) per object, not only mAP. Wasserstein distance per matched scene, with real-against-real splits as the floor. A distance of 0.08 meant about 10 % in performance. [R, Elmquist](https://ar5iv.labs.arxiv.org/html/2208.01022)
- Pass if the detector gap (converted against real) is not larger than the gap between two real recordings. For scale, two real datasets differ by up to 0.3 to 0.4 AP. [R](https://ar5iv.labs.arxiv.org/html/1912.03604)

### 4.5 Sharpness in normal street pictures, without a chart
- Edges in natural scenes can give an e-SFR estimate. Applied to open driving sets: Woodscape MTF50 about 0.31 to 0.35 cy/px, LMS 0.15 to 0.18. The authors note that no driving dataset contains test charts. [R](https://arxiv.org/html/2401.05232v1)
- The method correlates well with ISO 12233. [S](https://library.imaging.org/ei/articles/34/9/IQSP-349) Its exact error: not found. Calibrate it on synthetic scenes first.

---

## 5. Open real data

### 5.1 Usable for public and commercial work

| Source | Licence | Size | Content | Good for | Weak point |
|---|---|---|---|---|---|
| **PandaSet** | CC BY 4.0 [R](https://huggingface.co/datasets/georghess/pandaset) | 44.5 GB | 48,000 pictures, 103 scenes of 8 s, 10 Hz. Five wide cameras (107 degrees) and one narrow front camera (50 degrees), all the same camera model. [R](https://ar5iv.labs.arxiv.org/html/2112.12610) | Convert the narrow picture into the wide one and compare with the *real* wide picture. Focal lengths differ by a factor of about 2.9 (D), so the source is oversampled | Same sensor type on both sides: tests lens, sharpness, resolution, noise scaling, **not** a sensor change. Finished pictures, separate auto exposure, small offset between cameras. The Hugging Face copy is by a third party |
| **comma10k** | MIT [R](https://raw.githubusercontent.com/commaai/comma10k/master/README.md) | about 13.3 GB in all; paired part 4.2 GB | Folder `imgs2`: exactly 1,000 "e"/"f" pairs with the same drive, segment and frame number, from 295 devices (counted from the public file list) [R](https://github.com/commaai/comma10k/tree/master/imgs2) | Second real pair test: two lenses, one moment, very many units. PNG, no video compression step stated | Sensor and exposure not stated. That "f" is the road camera and "e" the wide one is concluded from comma's own file names. Focal lengths 2648 and 567 px for the likely device, ratio 4.7 [R](https://raw.githubusercontent.com/commaai/openpilot/v0.9.7/common/transformations/camera.py) |
| **comma2k19** | MIT [R](https://huggingface.co/datasets/commaai/comma2k19) | about 100 GB | 33 h, 2,019 one-minute parts, HEVC, comma EON (phone-based) | Real phone-type source video with vehicle speed | Sensor not named on the page |
| depth10k (comma) | MIT [R](https://github.com/commaai/depth10k) | not stated | About 10,000 PNG from comma three, 3 frames 50 ms apart | Motion and rolling-shutter tests at 20 fps | One camera |
| CUPAC (Coventry) | CC BY 4.0 [R](https://zenodo.org/records/3383693) | 113 GB in 4 archives | VBOX camera 1080p30 and Samsung S8 video, day and night. [R](https://www.ebi.ac.uk/europepmc/webservices/rest/PMC6931093/fullTextXML) | Real phone drive video with open licence (delta part, 28.6 GB) | Phone and other camera were used in *different* trials, so no pairs |
| L2D (Yaak) | Apache-2.0 [R](https://huggingface.co/datasets/yaak-ai/L2D) | 4.76 TB | Six 1080p cameras, 10 fps, Germany | More target-like pictures | Camera model not stated |
| ZOD (Zenseact) | CC BY-SA 4.0 [R](https://ar5iv.labs.arxiv.org/html/2305.02008) | not stated in the paper | 8 MP (3848 x 2168), 120 x 67 degrees, fish-eye lens, 100,000 frames, 1,473 sequences, faces and plates hidden, lossless PNG available | **Best open look-alike of a modern 8 MP front camera** | Access must be requested [S]. Results made from it must carry the same licence |
| SIDD | MIT [R](https://abdokamel.github.io/sidd) | not stated in GB | 30,000 raw pictures from five phones, with clean reference and noise curves as CSV | Check the noise model for phone sources | Indoor scenes |
| Spectral curves of 28 cameras | see record [S](https://zenodo.org/records/3245883) | small text file | 400 to 720 nm | Colour test between cameras (3.4) | No automotive sensors; licence not checked |

**Drive videos on Wikimedia Commons** ([category page, R](https://commons.wikimedia.org/wiki/Category:Dashcam_videos)):
- "Driving from Blenheim to Havelock": 3840 x 2160, 27 min, 2.63 GB, CC BY 3.0, licence review still pending.
- "City Driving 4K- Krakow Poland 2024": 2560 x 1440, 45 min, 3.95 GB, CC BY 3.0.
- National road 109, Kunlun mountains (Chinese title), own work of the uploader: 3840 x 2160, 2 min 28 s, 1.65 GB, CC BY-SA 4.0. At roughly 90 Mbit/s (D) the least compressed one, so the best source for showing sharpness and noise.
- Camera model not stated for any of them. Number plates and faces need hiding before publication. CC0 drive video: not found.

**Stock sites:** Pexels allows commercial use and editing without naming the author. [R](https://www.pexels.com/license/) Its terms, and those of Pixabay, speak against collecting material for machine learning, so use single clips for showing only. [S]

### 5.2 Not for public evidence

| Source | Licence | Note |
|---|---|---|
| comma5k | Own licence: internal development with comma technology only, no passing on, no derived works, results confidential, 12 months [R](https://huggingface.co/datasets/commaai/comma5k/raw/main/LICENSE.md) | Would technically be ideal (both videos plus frame timing). **Do not use** |
| NVIDIA PhysicalAI-AV | Own licence: internal AV development, not to be passed on, 12 months, sign-in [R](https://huggingface.co/datasets/nvidia/PhysicalAI-Autonomous-Vehicles) | 133 TB, wide and tele front camera, 1080p30 |
| A2D2 | CC BY-ND 4.0, no account needed [R](https://registry.opendata.aws/aev-a2d2/) | Commercial use allowed, but converted versions may not be published |
| Waymo Open | Non-commercial; small extracts in publications allowed [R](https://waymo.com/open/terms/) | Has rolling-shutter timing for each picture: shutter, trigger and readout end [R](https://raw.githubusercontent.com/waymo-research/waymo-open-dataset/master/src/waymo_open_dataset/dataset.proto) |
| Argoverse 2 | CC BY-NC-SA 4.0 [R](https://argoverse.github.io/user-guide/terms_and_conditions.html) | |
| nuScenes, nuImages | CC BY-NC-SA 4.0, paid commercial licence separate [S] | |
| AODRaw | CC BY-NC-SA 4.0, stated for the code [R](https://github.com/lzyhha/AODRaw) | 7,785 raw pictures, 435 GB, `.ARW` files |
| **ROD / RAOD (Sony IMX490, 24-bit raw)** | **not found** | The only larger open automotive raw set; about 16,000 public training pictures [S](https://arxiv.org/abs/2509.13762). Ask the authors before any use |
| MultiRAW | not found | Phone raw (iPhone XSmax, Huawei P30 Pro) and Lucid IMX490 raw in one set, but not recorded at the same time [R](https://ar5iv.labs.arxiv.org/html/2212.07778) |
| commaCarSegments | MIT | No video, vehicle bus data only: not useful |

### 5.3 Special pairs
- Rolling against global shutter through a beam splitter: BS-RSC, 80 video pairs, 1024 x 768, 25 fps. Licence not stated. [R](https://ar5iv.labs.arxiv.org/html/2204.13886)
- Slanted-edge or chart recordings of an automotive camera with open licence: **not found**.
- Phone and automotive camera, same drive, same moment, raw: **not found**.

---

## 6. Recommended proof, in five steps

The order matters: each step only counts if the one before has passed. Fix all limits before measuring.

**Step 0. Entry check of the source (honesty gate).** For each video measure field of view, sharpness, clipped share, noise and compression. Calculate MTF_A / MTF_B, oversampling, and NPS_add. Output: a map "converted / estimated / not covered" for each frame and each feature of table 3.6. This is what separates the tool from networks that invent detail.

**Step 1. Charts with known truth.** Send artificial HDR scenes through the whole converter: tilted edges, grey steps, colour patches with spectra, dot grid, moving bars, pulsing lamp. Measure the output with *independent* standard methods (EMVA photon transfer, e-SFR, ISO 17850, CDP / CSNR) and compare with the data sheet of the target camera. Use other code for measuring than for converting, otherwise the test only confirms itself.
Two routes are needed: (a) scene straight into the target model, (b) scene into a model of the phone including tone curve and video compression, then converted. The difference between (a) and (b) is the true conversion error, and it can be measured exactly because the scene is known.

**Step 2. Real pairs.** PandaSet narrow into wide, then comma10k "f" into "e". Compare with the real target picture only in the shared field of view: sharpness from natural edges, noise spectrum on flat areas, brightness and colour after one fitted exposure and colour matrix, geometry in pixels. Fit on some scenes, judge on others. Ruler: the spread between real cameras of the same type (PandaSet has five wide ones, comma10k 295 devices). This repeats the design of Mackenzie 2012.

**Step 3. Detector.** The same ready-made detector on converted and real target pictures: distribution of overlap and confidence, by object size, with an equivalence test against the real-real spread.

**Step 4. Negative controls.** Show that the tests fail when they should: leave out the noise step, double the noise, use the wrong lens, sharpen instead of blur. Compare with simple resizing as the baseline. A proof without a failing case convinces nobody.

**Missing piece, and how to close it.** Steps 0 to 4 prove sensor conformity, and scene truth for lens and sharpness. They do not prove the change from a phone sensor to an automotive sensor on a real street. That takes one own recording: phone and automotive camera module side by side, both in raw, same moment, plus one tilted-edge and grey-step chart. Until then, the report should say so.

---

## 7. Not found or not settled

- Text of the formulas and any limit values in IEEE 2020-2024 (paywall).
- An official limit for how close a simulated camera must be.
- Licence of ROD / RAOD, MultiRAW, BS-RSC and the ISETHDR scenes.
- Published camera fidelity numbers from Anyverse, Applied Intuition and dSPACE.
- The sensor used for the paired pictures in comma10k (read the picture size after download: 1928 x 1208 would fit AR0231 or OX03C10).
- Error of the natural-scene sharpness method against ISO 12233.
- Pages that refused automatic access and were not tried again: CVF open access, imaging.org library, Medium (Anyverse), ANSI store.
