# Source cameras: phone, action camera, dashcam, video site

Research date 2026-12-26. Purpose: input values for a program that converts ordinary drive videos into the picture of a chosen automotive camera.

**Labels**
- **PUB** = published by the linked source. **DER** = calculated, formula shown. **EST** = estimate.
- **R** = I read the page, file or driver source itself. **S** = I only saw it in a search summary; check it before quoting.
- "Profile" = lens calibration file from the public Gyroflow collection, made by users with a checkerboard, licence CC0-1.0. The angles are DER from the stored lens values, not quoted by the makers.
- Angles are H / V / D (horizontal / vertical / diagonal) in degrees, for a 16:9 picture unless noted.

**Formulas used**
- F1, angle from a lens profile (OpenCV fisheye): r/f = t(1 + k1 t^2 + k2 t^4 + k3 t^6 + k4 t^8), solved for the ray angle t at the picture edge.
- F2, angle from "35 mm" focal length f35 and stabilisation crop c, 4:3 sensor, 16:9 video over the full sensor width: H = 2 atan(17.307 / (f35 c)). 17.307 mm = 0.8 x 43.267 mm / 2.
- F3, crop: c = fx(stabilised) / fx(unstabilised), same picture width.
- F4, readout time = rows x HMAX / pixel clock.
- F5, 16:9 dashcam, stated diagonal D, equisolid lens: H = 4 asin(0.8716 sin(D/4)), V = 4 asin(0.4903 sin(D/4)).

---

## 0. Start values for the program (built from the tables below)

Use these only when the file has no better information. All are DER or EST; the basis is named.

| Quantity | Phone, 1x lens | Phone, ultra-wide | GoPro "Wide" 16:9 | 4K dashcam | Basis |
|---|---|---|---|---|---|
| Horizontal angle, stabilisation on | 57-65 deg | 92-100 deg | 109 deg | not applicable | 1.2, 2.1 |
| Horizontal angle, stabilisation off | 67-75 deg | 100-110 deg | 116-118 deg | 112-137 deg | 1.2, 2.1, 3.2 |
| Lens shape | nearly straight-line | nearly straight-line | nearly equidistant fisheye | nearly equisolid fisheye | 1.3, 2.2, 3.2 |
| Readout time, full frame | 3-16 ms | 5-16 ms | 8-17 ms (HERO6-8 only) | 11-32 ms | 1.4, 2.3, 3.4 |
| Bitrate of the original file | 8-53 Mbps | same | up to 120 Mbps | 25-60 Mbps | 1.6, 2.4, 3.1 |
| Bitrate after YouTube, 1080p H.264 | 3.05-3.84 Mbps | same | same | same | 4.2 |

**Order of trust:** (1) metadata in the original file, (2) known camera and mode from these tables, (3) blind estimate from the pictures. A clip from a video site has lost the metadata, so only (2) and (3) remain.

---

## 1. Smartphones

### 1.1 Sensor and lens (maker's data)

| Phone, camera | Value | Label | Read | Source |
|---|---|---|---|---|
| iPhone 13 main / ultra-wide | F1.6 / F2.4, 120 deg | PUB | R | https://support.apple.com/en-gb/111872 |
| iPhone 13 main, pixel | 1.7 um | PUB | S | https://www.apple.com/newsroom/2021/09/apple-introduces-iphone-13-and-iphone-13-mini/ |
| iPhone 14 Pro Max main | 48 MP, 24 mm, F1.78 | PUB | R | https://support.apple.com/en-gb/111846 |
| iPhone 14 Pro Max ultra-wide | 12 MP, 13 mm, F2.2, 120 deg | PUB | R | https://support.apple.com/en-gb/111846 |
| iPhone 14 Pro main, pixel | 2.44 um after 2x2 binning (1.22 um single, DER 2.44/2) | PUB | S | https://www.apple.com/newsroom/2022/09/apple-debuts-iphone-14-pro-and-iphone-14-pro-max/ |
| iPhone 15 main / ultra-wide | 48 MP, 26 mm, F1.6 / 12 MP, 13 mm, F2.4, 120 deg | PUB | R | https://support.apple.com/en-gb/111831 |
| iPhone 15, pixel | not found | - | - | - |
| iPhone 15 Pro main / ultra-wide | 48 MP, 24 mm, F1.78 / 12 MP, 13 mm, F2.2, 120 deg | PUB | R | https://support.apple.com/en-gb/111829 |
| iPhone 16 Pro main / ultra-wide | 48 MP, 24 mm, F1.78 / 48 MP, 13 mm, F2.2, 120 deg | PUB | R | https://support.apple.com/en-gb/121031 |
| iPhone 16 Pro ultra-wide, pixel | 0.7 um, 1.4 um after 2x2 binning | PUB | S | https://petapixel.com/2024/10/03/iphone-16-pros-ultra-wide-explained-understanding-the-give-and-take |
| iPhone 17 Pro main / ultra-wide / tele | 48 MP, 24 mm, F1.78 / 48 MP, 13 mm, F2.2, 120 deg / 48 MP, 100 mm, F2.8 | PUB | R | https://support.apple.com/en-gb/125090 |
| Pixel 10 Pro main | F1.68, 82 deg, 1/1.3 inch | PUB | R | https://store.google.com/us/product/pixel_10_pro_specs |
| Pixel 10 Pro ultra-wide | 48 MP, F1.7, 123 deg, 1/2.51 inch | PUB | R | https://store.google.com/us/product/pixel_10_pro_specs |
| Pixel 9 main | 50 MP, F1.68, 82 deg, 1/1.31 inch | PUB | S | https://store.google.com/us/product/pixel_9_specs |
| Pixel 7, Pixel 8, pixel size | not found | - | - | - |
| Galaxy S22 Ultra main | 108 MP, 1/1.33 inch, 0.8 um | PUB | R | https://www.notebookcheck.net/Samsung-Galaxy-S22-Ultra-S22-S22-camera-hardware-details-revealed.599149.0.html |
| Galaxy S22 / S22+ main | 50 MP (GN3), 1/1.56 inch | PUB | R | same page as above |
| Galaxy S22-S24 main (GN3), pixel | 1.0 um, F1.8, listed as 23 or 24 mm (sources disagree) | PUB | S | search summary only, no single page confirmed |
| Galaxy S24 Ultra / S25 Ultra main | 200 MP, F1.7, 0.6 um, up to 2.4 um after binning | PUB | S | search summary only, no single page confirmed |

Which binning a phone uses in each video mode is **not found** for any model.

### 1.2 Viewing angle in video (measured)

Medians of 16:9 profiles, formula F1. Kept: calibration error up to 2 px, no add-on lens. Range in brackets. Each median **mixes stabilised and unstabilised files**, so the range matters more than the middle value.

Source for the whole table: https://github.com/gyroflow/lens_profiles (R, DER)

| Phone | Lens | Mode | Files | H median (range) | V median | D median |
|---|---|---|---|---|---|---|
| iPhone 13 family | main | 4K | 20 | 61.0 (56.4-68.4) | 37.2 | 67.9 |
| iPhone 13 family | main | 1080p | 8 | 58.5 (56.6-60.0) | 35.5 | 64.2 |
| iPhone 13 family | ultra-wide | 4K | 4 | 98.0 (96.8-107.0) | 65.8 | 105.5 |
| iPhone 14 | main | 4K | 5 | 67.5 (61.6-69.1) | 42.4 | 72.4 |
| iPhone 14 Pro | main | 4K | 10 | 62.3 (60.5-72.9) | 38.1 | 68.2 |
| iPhone 14 Pro | ultra-wide | 4K | 5 | 103.5 (96.9-106.6) | 72.9 | 110.0 |
| iPhone 15 | main | 4K | 2 | 58.2 (57.2-59.2) | 35.3 | 64.0 |
| iPhone 15 Pro | main | 4K | 10 | 64.2 (61.6-74.3) | 39.0 | 71.3 |
| iPhone 15 Pro | ultra-wide | 4K | 4 | 101.9 (96.6-106.5) | 69.9 | 110.2 |
| iPhone 17 Pro, raw | main | 4K | 1 | 67.1 | 41.1 | 72.9 |
| iPhone 17 Pro, raw | ultra-wide | 4K | 1 | 100.5 | 68.5 | 108.6 |
| Pixel 7 family | main | 4K | 8 | 62.8 (54.2-72.0) | 38.0 | 70.5 |
| Pixel 8 family | main | 4K | 5 | 65.0 (57.1-68.8) | 39.9 | 72.8 |
| Pixel 8 family | ultra-wide | 4K | 2 | 109.2 (108.2-110.3) | 76.2 | 116.1 |
| Galaxy S22 family | main | 4K | 13 | 72.2 (61.6-77.0) | 45.0 | 80.6 |
| Galaxy S22 family | ultra-wide | 4K | 4 | 98.8 (97.4-99.9) | 66.7 | 106.8 |
| Galaxy S23 family | main | 4K | 11 | 68.4 (50.3-74.9) | 42.3 | 76.0 |
| Galaxy S23 family | ultra-wide | 4K | 7 | 99.3 (92.1-103.6) | 67.2 | 106.6 |
| Galaxy S24 family | main | 4K | 9 | 69.9 (60.6-74.4) | 43.3 | 77.8 |
| Galaxy S24 family | ultra-wide | 4K | 5 | 100.0 (90.6-100.3) | 67.7 | 107.3 |
| Galaxy S25 Ultra | main | 4K | 2 | 70.3 (70.1-70.5) | 43.5 | 78.4 |
| Galaxy S25 Ultra | ultra-wide | 4K | 4 | 98.8 (98.6-101.3) | 67.0 | 106.8 |
| Galaxy A53 5G (mid-range) | main | 1080p | 1 | 72.5 | 44.4 | - |
| Redmi Note 12 Pro 5G (mid-range) | main | 4K | 1 | 71.4 | 43.9 | 79.8 |

iPhone 16, Pixel 9, Pixel 10: **not found** (no usable file).

**Stabilisation crop** (DER, F3, same source)

| Phone, main lens, 4K | fx stabilised / unstabilised at width 3840 | Crop |
|---|---|---|
| iPhone 14 Pro | 3079-3168 / 2545-2600 px | about 1.22x |
| iPhone 14 Pro ultra-wide | 1680-1707 / 1460 px | about 1.16x |
| iPhone 15 Pro | 3095-3177 / 2476-2607 px | about 1.25x |
| Pixel 7 | 3359 / 2629 px | about 1.28x |
| Galaxy S24 Ultra | app video against raw video | about 1.2x |

**Check of formula F2 against measured files** (DER)

| Case | F2 | Measured |
|---|---|---|
| 24 mm, crop 1.0 | H 71.6 | 71.5-72.9 (iPhone 14 Pro) |
| 24 mm, crop 1.2 | H 62.0 | 60.5-62.8 (iPhone 14 Pro) |
| 26 mm, crop 1.0 | H 67.3 | 67.5 median (iPhone 14) |
| 13 mm, crop 1.0 | H 106.2, D 113.6 | 106.5, D 116.5 (iPhone 14 Pro) |
| 23 mm, crop 1.0 | H 73.9 | 70.1-70.5 (Galaxy S25 Ultra): 3.5 deg off |

So the f35 value alone gives H within about 1-4 deg once the crop is known. The crop itself changes H by about 10 deg, so it is the larger unknown. The advertised "120 deg" ultra-wide is 106 deg horizontally at most in 16:9 video.

### 1.3 Lens values, examples (OpenCV fisheye, width 3840)

| Camera | fx (px) | k1, k2, k3, k4 | Label | Read | Source |
|---|---|---|---|---|---|
| iPhone 14 Pro main 4K24 | 3155.1 | 0.323, 3.4573, -23.5204, 50.1941 | PUB | R | https://github.com/gyroflow/lens_profiles |
| iPhone 15 Pro ultra-wide | 1462.7 | 0.2881, 0.1002, 0.4233, -0.3291 | PUB | R | https://github.com/gyroflow/lens_profiles |
| Galaxy S25 Ultra 23 mm | 2655.2 | 0.5962, -1.3759, 4.7675, -5.41 | PUB | R | https://github.com/gyroflow/lens_profiles |
| Galaxy S25 Ultra 14 mm | 1633.3 | 0.3671, 0.0683, 0.1773, -0.0512 | PUB | R | https://github.com/gyroflow/lens_profiles |

k1 near 1/3 means an almost straight-line picture (tan t = t + t^3/3 + ...). Phones correct the lens before they write the video.

### 1.4 Readout time (rolling shutter)

| Phone, camera, mode | Full-frame time (ms) | Label | Read | Source |
|---|---|---|---|---|
| iPhone 15 Pro 24 mm, 4K ProRes Log, 300 Hz strobe | 5.3 | PUB | R | https://www.cined.com/iphone-15-pro-lab-test-rolling-shutter-dynamic-range-and-exposure-latitude/ |
| iPhone 15 Pro 13 mm | 4.7 | PUB | R | same |
| iPhone 15 Pro 77 mm / Pro Max 120 mm / front | 5 / 5 / 9.3 | PUB | R | same |
| iPhone 17 Pro 24 mm, ProRes RAW, all modes | below 3 | PUB | R | https://www.cined.com/?p=435533 |
| iPhone 17 Pro 13 mm, 17:9 / 16:9 / full sensor | 5.6 / 6 / 7.4 | PUB | R | same |
| iPhone 17 Pro 100 mm, 17:9 / 16:9 / full sensor | 5.6 / 5.8 / 7.5 | PUB | R | same |

Values typed into Gyroflow profiles by users. The method is unknown, so treat them as weak evidence (PUB, R, https://github.com/gyroflow/lens_profiles):

| Phone, camera | Time (ms) | Remark |
|---|---|---|
| iPhone 14 main 4K60 | 15.99 | close to the 16.7 ms frame time |
| iPhone 12 raw, main / ultra-wide | 6.6 / 15.7 | |
| iPhone 17 Pro raw, main / ultra-wide / tele | 3.51 / 8.52 / 8.52 | main conflicts slightly with "below 3" from CineD |
| Galaxy S22 Ultra main 4K24 | 15.2 | |
| Galaxy S23 main 4K24 raw / 4:3 | 11.07 / 15.50 | |
| Galaxy S23 ultra-wide 4K24 raw | 14.09 | |
| Galaxy S23 Ultra ultra-wide, full sensor | 8.0 and 12.0 | two users disagree |
| Galaxy S25 Ultra, all four lenses | 14.5 | the same number everywhere, probably one value typed for all |
| Pixel 8 main, full sensor, 2K raw | 4.53 | 2K readout, not 4K |

Strobe-measured values for Galaxy, Pixel, iPhone 13, 14 and 16: **not found**.

### 1.5 Exposure control

| Item | Value | Label | Read | Source |
|---|---|---|---|---|
| Default frame rate, iPhone | 30 fps | PUB | S | https://support.apple.com/guide/iphone/change-video-recording-settings-iphc1827d32f/15.0/ios |
| Low light, "Auto FPS" | drops from 30 (optionally 60) to 24 fps | PUB | S | same |
| Lens switching while recording | on unless "Lock Camera" is set (iPhone 13, 14) | PUB | S | same |
| ISO in daylight, phone raw app with automatic exposure | about 20, up to about 10,000 at night | PUB | S | https://arxiv.org/pdf/2409.17924 |
| Exposure time of phone video in daylight | not found (no measured distribution) | - | - | - |

What follows (DER): the makers list one F-number per camera, so the lens opening is fixed. Bright light can only be handled by a short exposure or low ISO, and real clips can therefore have very little motion blur. A data set with exposure times per frame exists (iPhone 15 Pro, Galaxy S20 FE, Pixel 5; also readout time for the two Android phones; CC BY-SA 4.0, 1.9 GB): https://zenodo.org/records/10848124 (R). I did not download it; the page itself lists no numbers.

### 1.6 Codec and bitrate

| Phone, mode | Bitrate | Label | Read | Source |
|---|---|---|---|---|
| iPhone, HEVC 1080p30 | 60 MB/min = 8.0 Mbps (DER x 8/60) | PUB | S | https://ios.gadgethacks.com/how-to/turn-off-hdr-video-recording-your-iphone-12-12-pro-reduce-file-sizes-increase-compatibility-0346557/ |
| iPhone, HEVC 4K30 / 4K30 HDR | 170 / 190 MB/min = 22.7 / 25.3 Mbps | PUB | S | same |
| iPhone, HEVC 4K60 | 400 MB/min = 53 Mbps | PUB | S | same |
| iPhone, H.264 1080p30 / 4K30 | 130 / 375 MB/min = 17.3 / 50 Mbps | PUB | S | same |
| Galaxy S9+ (2018), H.264 4K60 / 4K30 | 72 / 41 Mbps | PUB | S | https://m.gsmarena.com/samsung_galaxy_s9-review-1734p8.php |
| Galaxy S9+ (2018), H.264 1080p60 / 1080p30 | 27.5 / 13.3 Mbps, HEVC about half | PUB | S | same |
| 10 phones, older, H.264 1080p | mean 17.8 Mbps, range 11.1-27.5 | DER mean of the paper's table | R | https://ar5iv.labs.arxiv.org/html/1903.09141 |
| Galaxy S22-S25, Pixel 7-10 | not found | - | - | - |
| Codecs, iPhone 13-17 | HEVC, H.264; ProRes on Pro; ProRes RAW on 17 Pro | PUB | R | https://support.apple.com/en-gb/125090 |
| Codecs, Pixel 10 Pro | HEVC, H.264, AV1, VP9; 10-bit HDR | PUB | R | https://store.google.com/us/product/pixel_10_pro_specs |

### 1.7 Brightness curves

| Curve | Formula | Label | Read | Source |
|---|---|---|---|---|
| BT.709 | V = 4.5 L for L < 0.018; else V = 1.099 L^0.45 - 0.099 | PUB | R (Wikipedia, not the ITU text) | https://en.wikipedia.org/wiki/Rec._709 |
| HLG (BT.2100) | E' = sqrt(3E) for E <= 1/12; else a ln(12E - b) + c; a = 0.17883277, b = 0.28466892, c = 0.55991073 | PUB | R (Wikipedia, not the ITU text) | https://en.wikipedia.org/wiki/Hybrid_log%E2%80%93gamma |
| Apple Log | P = 0 for R < R0; 47.28711236 (R - R0)^2 for R0 <= R < 0.01; else 0.08550479 log2(R + 0.00964052) + 0.69336945; R0 = -0.05641088 | PUB | R | https://raw.githubusercontent.com/colour-science/colour/develop/colour/models/rgb/transfer_functions/apple_log_profile.py |
| sRGB | 12.92 L for L <= 0.0031308; else 1.055 L^(1/2.4) - 0.055 | PUB | R (Wikipedia, not the IEC text) | https://en.wikipedia.org/wiki/SRGB |
| BT.709 against sRGB curve | RMS difference 0.036, largest 0.062 of full scale (20001 even steps of linear light) | DER | - | the two formulas above |
| Local tone mapping of the normal camera app | not found | - | - | - |

**Warning:** normal phone video is tone-mapped by an unpublished, scene-dependent method. Reversing the standard curve does **not** give true scene light. CineD could not switch off noise reduction either, and calls its own dynamic range figure for the iPhone 15 Pro unreliable (R, link in 1.4). Phone log or raw video is the only phone source here with a known curve.

---

## 2. Action cameras

### 2.1 Official GoPro angles

GoPro calls these numbers estimates. The pages need JavaScript, so I saw them only in search summaries (PUB, S). Column "Check" is my own calculation from official Gyroflow profiles (DER, F1, R, https://github.com/gyroflow/lens_profiles).

| Mode, 16:9 | HyperSmooth off, H/V/D | HERO13, HyperSmooth on, H/V/D | Check (off) |
|---|---|---|---|
| HyperView | 122 / 108 / 151 | 113 / 100 / 141 | - |
| SuperView | 121 / 93 / 148 | 113 / 86 / 138 | - |
| Wide | 118 / 69 / 133 | 109 / 63 / 123 | 115.7 / 67.7 / 130.1 |
| Linear | 92 / 61 / 100 | 87 / 56 / 95 | 92.7 / 60.9 / 100.7 |
| Wide 4:3 | 121 / 93 / 147 (HERO11) | - | 120.6 / 92.8 / 147.8 |
| Linear 4:3 | 92 / 76 / 105 (HERO11) | - | 92.5 / 76.1 / 105.3 |

Official pages:
- HERO13: https://community.gopro.com/s/article/HERO13-Black-Digital-Lenses-FOV-Information
- HERO12: https://community.gopro.com/s/article/HERO12-Black-Digital-Lenses-FOV-Information
- HERO11: https://community.gopro.com/s/article/HERO11-Black-Digital-Lenses-FOV-Information
- HERO10: https://community.gopro.com/s/article/HERO10-Black-Digital-Lenses-FOV-Informations
- HERO9: https://community.gopro.com/s/article/HERO9-Black-Digital-Lenses-FOV-Information

The two independent sources agree within 3 deg. SuperView and HyperView stretch the picture unevenly, so one lens formula cannot describe them.

### 2.2 Lens values (OpenCV fisheye)

| Camera, mode | Size | fx (px) | k1, k2, k3, k4 | Error (px) | Label | Read | Source |
|---|---|---|---|---|---|---|---|
| GoPro HERO9/10/11 Wide 16:9 | 3840x2160 | 1796.3 | 0.0342, 0.0677, -0.0741, 0.0299 | 0.27 | PUB | R | https://github.com/gyroflow/lens_profiles |
| GoPro HERO9/10/11 Wide 4:3 | 5312x3984 | 2373.2 | 0.0329, 0.0557, -0.0384, 0.0069 | - | PUB | R | same |
| GoPro HERO11 Wide 8:7 | 5312x4648 | 2357.1 | 0.0314, 0.0597, -0.0434, 0.0099 | - | PUB | R | same |
| GoPro HERO9/10/11 Linear 16:9 | 5312x2988 | 2532.6 | 0.3503, 0.0307, 0.2982, -0.159 | - | PUB | R | same |
| DJI Osmo Action 3 | - | 1402.5 | 0.2803, -0.0557, 0.0044, -0.0091 | 0.32 | PUB | R | same |
| Insta360 Ace Pro 1080p Ultra | 1920x1080 | 942.2 | 0.0793, 0.0281, -0.013, -0.0009 | 0.28 | PUB | R | same |
| DJI Osmo Action 4, 5 Pro | not found | - | - | - | - | - | no profile in the collection |

DJI Action 3, 4K 16:9: 124.7-127.6 / 77.6-78.8 / 140-142 (DER, R). Insta360 Ace Pro, 1080p Ultra: 107.8 / 64 / 121.3 (DER, R).

### 2.3 Readout time

| Camera | Time (ms) | Label | Read | Source |
|---|---|---|---|---|
| RunCam 5, 4K30, 1 kHz LED | 15.850 +/- 0.011 | PUB | R | https://github.com/gyroflow/rollingshutter |
| GoPro HERO8 Black | 17 | PUB | R | https://raw.githubusercontent.com/OpenDroneMap/ODM/master/opendm/rollingshutter.py |
| GoPro HERO4 Black | 30 in this source; 17.1 in a profile "estimated from footage" (Wide, 4K30): conflict | PUB | R | same; https://github.com/gyroflow/lens_profiles |
| GoPro HERO6 / HERO7 Black, 16:9 Wide, no stabilisation | 8.34 | PUB, user-typed | R | https://github.com/gyroflow/lens_profiles |
| GoPro HERO6 / HERO7 Black, 4:3 Wide, no stabilisation | 11.11 | PUB, user-typed | R | same |
| DJI Osmo Action 6, 4K60 | 8.9 | EST by the user from footage | R | same |
| Insta360 GO 2, 2688x2688, 50 fps | 16.88 | PUB, user-typed | R | same |
| GoPro HERO9-13, DJI Action 4 / 5 Pro, Insta360 Ace | **not found** | - | - | - |

**Better route for original GoPro files:** the metadata track holds the value for each clip. Field SROT = readout time in ms, SHUT = exposure time in s, ISOE = ISO, ZFOV = diagonal angle, VFOV = lens mode, POLY and ZMPL = lens curve (PUB, R, https://raw.githubusercontent.com/gopro/gpmf-parser/main/README.md). Reader: gopro/gpmf-parser, Apache-2.0. A re-encoded web clip does not have this track. The Gyroflow manual names GoPro as an example of cameras that already correct rolling shutter themselves (R, https://docs.gyroflow.xyz/app/getting-started/basic-usage/stabilization), so the distortion left in the picture may be smaller than SROT suggests. Test this on a real file before applying it.

### 2.4 Sensor, exposure, bitrate

| Camera | Value | Label | Read | Source |
|---|---|---|---|---|
| DJI Osmo Action 4 | 1/1.3 inch, 155 deg (axis not stated), F2.8, ISO 100-12800, shutter 1/8000 s to frame limit, max 130 Mbps, H.264/HEVC | PUB | R | https://www.dji.com/global/mobile/osmo-action-4/specs |
| DJI Osmo Action 5 Pro | 1/1.3 inch, 155 deg, F2.8, ISO 100-51200, max 120 Mbps, HEVC | PUB | R | https://www.dji.com/au/osmo-action-5-pro/specs |
| GoPro HERO12 / HERO13 | max 120 Mbps (setting "High"), 10-bit from 4K upwards | PUB | S | https://cliftoncameras.co.uk/uploads/downloads/Product%20Specifications/GoPro/GoPro%20Hero13%20Black%20Full%20Spec.pdf |
| GoPro HERO13, setting "Standard" (default) | about half of High, 40-65% by mode; not GoPro's figure | EST | S | https://havecamerawilltravel.com/action/gopro-hero13-black-bitrate-charts/ |

### 2.5 Log curves

| Curve | Formula | Label | Read | Source |
|---|---|---|---|---|
| GP-Log2 | V = log(599 L + 1) / log(600), Rec.2020 colours | PUB | R | https://gopro.github.io/labs/log/ |
| GP-Log (HERO12/13) | same form, base 400 | PUB, community | S | https://github.com/xtremestuff/protune-transforms |
| D-Log M | no published formula found | - | S | https://arxiv.org/abs/2611.32172 |

---

## 3. Dashcams

### 3.1 Models

| Model | Sensor, lens | Stated angle | Video | Bitrate | Label | Read | Source |
|---|---|---|---|---|---|---|---|
| BlackVue DR970X Plus II front | STARVIS 2, 8.4 MP | **D 146, H 125, V 68** | 4K30 H.265/H.264 | 60 / 25 / 12 / 8 Mbps by setting | PUB | R | https://manual.blackvue.com/?p=9807 |
| BlackVue DR970X-2CH IR front | - | **D 155, H 130, V 70** | 4K30 | - | PUB | R | https://manual.blackvue.com/?p=5264 |
| 70mai A810 | IMX678, F1.8 | 150, axis not stated | 4K60/30/25 | not stated | PUB | R | https://www.70mai.com/a810/ |
| 70mai A810 | - | - | 4K30 | average 31 Mbps | PUB | S | https://dashcamtalk.com/70mai-a810/ |
| 70mai A800S | IMX415, F1.8 | 140, axis not stated | 4K | not stated | PUB | R | https://70mai.com/a800s |
| 70mai A500S | IMX335, F1.8 | 140, axis not stated | 2592x1944, 30 fps | 24.8 Mbps | PUB | S | https://dashcamtalk.com/70mai-dash-cam-pro-plus-a500s/ |
| Viofo A229 Pro front | IMX678, F1.8 | 140, axis not stated | 4K30 | average 57 Mbps | PUB | S | https://dashcamtalk.com/viofo-a229-pro/ |
| Viofo A119 Mini 2 | IMX675, F1.6 | 140, axis not stated | 1440p30 | average 30 Mbps | PUB | S | search summary only |
| Viofo A129 Plus Duo | IMX335 F1.6 / rear IMX307 F1.6 | 140 / 160 | - | - | PUB | S | search summary only |
| Viofo A129 Pro Duo | IMX317 F1.8 / rear IMX291 | 130 | - | - | PUB | S | search summary only |
| Nextbase 622GW | OS08A10 | 140 | 4K30, 1440p60, 1080p120 | not found | PUB | S | search summary only |
| Thinkware U3000 | IMX678 / rear IMX335 | 152 (a shop says 156 diagonal) | 4K30 | 30 Mbps | PUB | S | search summary only |
| Vantrue E1 Pro | IMX678, F1.8 | 158, axis not stated | 4K30 | average 32 Mbps | PUB | S | https://dashcamtalk.com/vantrue-e1-pro/ |
| Vantrue N4 Pro front | IMX678 | not found | 4K30 | average 32 Mbps | PUB | S | https://dashcamtalk.com/vantrue-n4-pro/ |
| Garmin X310 | not found | **140 diagonal** (shops and reviews) | 4K30, 1080p120 | not found | PUB | S | https://www.bestbuy.com/product/garmin-dash-cam-x310-4k-touchscreen-dash-cam-with-a-140-degree-field-of-view-and-built-in-clarity-polarizer-black/JXF9YF4G55 |

### 3.2 From the advertised angle to the horizontal angle (DER, F5)

| Stated diagonal | H / V equisolid | H / V equidistant | Check |
|---|---|---|---|
| 130 | 111.7 / 61.1 | 113.3 / 63.7 | |
| 140 | 120.0 / 65.3 | 122.0 / 68.6 | |
| 146 | 124.9 / 67.8 | 127.2 / 71.6 | BlackVue states 125 / 68: agrees |
| 150 | 128.2 / 69.5 | 130.7 / 73.5 | |
| 155 | 132.3 / 71.5 | 135.1 / 76.0 | BlackVue states 130 / 70: 2 deg off |
| 160 | 136.3 / 73.5 | 139.5 / 78.4 | |

Reading the advertised number as horizontal instead of diagonal gives about 20 deg too much. Only BlackVue states all three axes; for the others "diagonal" is an assumption.

Measured lens (profile): BlackVue DR900X Plus, fx 2005.7 px at width 3840, k = -0.1198, 0.043, -0.0088, -0.0037, error 2.1 px, angles 121.8 / 64.1 / 148.4 (DER, R, https://github.com/gyroflow/lens_profiles). The error is just above my 2 px limit; use with care.

### 3.3 Sensors

| Sensor | Pixel (um) | Diagonal (mm) | Sensitivity | Saturation, min | Max fps | Label | Read | Source |
|---|---|---|---|---|---|---|---|---|
| IMX415 | 1.45 | 6.43 | 2048 digit (F5.6, 1/30 s, 12 bit) | 3895 digit | 60.3 (12 bit), 90.9 (10 bit) | PUB | R | https://www.1stvision.com/cameras/sensor_specs/IMX415-AAQR_Flyer.pdf |
| IMX678 | 2.0 | 8.86 | 14815 / 16309 digit/lx/s | 3895 digit | 60 / 72 | PUB | R | https://1stvision.com/cameras/sensor_specs/IMX678-AAQR_AAQR1_Flyer.pdf |
| IMX335 | 2.0 | 6.52 | 2200 digit (F5.6, 1/30 s) | 3895 digit | 60 (10 bit) | PUB | R | https://www.stemmer-imagingusa.com/userfiles/product_files/imx335lln_lqn_flyer.pdf |
| IMX290 / 291 | 2.9 | 6.46 | 1300 mV (F5.6, 1/30 s) | 914 mV | 60 (12 bit), 120 (10 bit) | PUB | R | https://www.pierro-astro.com/images/fichiers/IMX290.pdf |
| IMX307 | 2.9 | 6.46 | not found | not found | - | PUB | S | search summary only |

Charge figures come from astronomy cameras with the same sensor, not from Sony:

| Sensor | Full well | Read noise | Label | Read | Source |
|---|---|---|---|---|---|
| IMX678 | 11.27 ke- | 0.6 e- (best case, high gain) | PUB | R | https://www.zwoastro.com/product/zwo-asi678mc/ |
| IMX290 | 14.6 ke- | 1.0-3.2 e- | PUB | S | search summary of the ZWO ASI290 manual |
| IMX415, IMX335, IMX307 | not found | not found | - | - | - |

Conversion, IMX678 at lowest gain: 11270 e- / 3895 digit = about 2.9 e- per 12-bit digit (DER; mixes two sources, so EST quality).

### 3.4 Readout time (DER, F4)

| Sensor, link setting | Row time (us) | Rows | Full frame (ms) | Read | Source of HMAX and clock |
|---|---|---|---|---|---|
| IMX415, 4 lanes, 891 Mbps | 1100 / 74.25 MHz = 14.81 | 2160 | 32.0 | R | https://github.com/torvalds/linux/blob/master/drivers/media/i2c/imx415.c |
| IMX415, 4 lanes, 1440 Mbps | 533 / 72 MHz = 7.40 | 2160 | 16.0 | R | same |
| IMX415, fastest (90.9 fps, 2250 lines) | 4.89 | 2160 | 10.6 | R | flyer in 3.3 |
| IMX335 | 550 / 74.25 MHz = 7.41 | 1944 | 14.4 | R | https://github.com/torvalds/linux/blob/master/drivers/media/i2c/imx335.c |
| IMX290 / 291, 60 fps | 2200 / 148.5 MHz = 14.81 | 1080 | 16.0 | R | https://github.com/torvalds/linux/blob/master/drivers/media/i2c/imx290.c |
| IMX678, 891 Mbps | 1100 / 74.25 MHz = 14.81 | 2160 | 32.0 | R | https://github.com/will127534/imx678-v4l2-driver |
| IMX678, 1782 Mbps | 550 / 74.25 MHz = 7.41 | 2160 | 16.0 | R | same |
| IMX678, 2376 Mbps | 396 / 74.25 MHz = 5.33 | 2160 | 11.5 | R | same |

**A dashcam maker's real link setting is not public, and I found no strobe measurement of any dashcam.** The range 11-32 ms is therefore what the sensor can do, not what a given dashcam does. One open conflict: the IMX678 driver allows 366 clocks (4.93 us, about 90 fps), while Sony's flyer says 72 fps at most.

---

## 4. Video sites

### 4.1 What YouTube asks for (upload)

PUB, R, https://support.google.com/youtube/answer/1722171?hl=en

| Size | SDR, 24-30 / 48-60 fps (Mbps) | HDR, 24-30 / 48-60 fps (Mbps) |
|---|---|---|
| 2160p | 35-45 / 53-68 | 44-56 / 66-85 |
| 1440p | 16 / 24 | 20 / 30 |
| 1080p | 8 / 12 | 10 / 15 |
| 720p | 5 / 7.5 | 6.5 / 9.5 |

### 4.2 What YouTube delivers

| Item | Value | Label | Read | Source |
|---|---|---|---|---|
| 1080p H.264, mean of 10 phones | 3410 kbps, range 3050-3835 | DER mean of the paper's table | R | https://ar5iv.labs.arxiv.org/html/1903.09141 |
| The same videos before upload | 17825 kbps, range 11056-27466 | DER mean | R | same |
| Ratio delivered / original, 1080p | 0.19 | DER 3410 / 17825 | R | same |
| Bits per pixel at 1080p30 | 0.055 delivered, 0.287 original (30 fps assumed) | DER rate / (1920 x 1080 x 30) | R | same |
| 720p H.264, mean of 9 phones | 1821 kbps delivered, 9017 original | DER mean | R | same |
| One video, 1080p H.264 / VP9 / AV1 | 3931 / 2469 / 2170 kbps | PUB | S | https://gist.github.com/MartinEesmaa/2f4b261cb90a47e9c41ba115a011a4aa (exact list not confirmed) |
| The same video, 1440p AV1 / 2160p VP9 | 6818 / 16604 kbps | PUB | S | same |

### 4.3 Quality after YouTube (VMAF, 0-100)

PUB, R, https://arxiv.org/pdf/2511.18686, Table XIV

| Size | H.264 | VP9 | AV1 |
|---|---|---|---|
| 720p | 75.82 | 85.13 | 84.96 |
| 1080p | 80.42 | 87.95 | 88.03 |
| 1440p | not offered | 88.53 | 86.81 |
| 2160p | not offered | 93.03 | 93.92 |

The paper also says uploads of 1440p and more get VP9 whatever their popularity, while small channels get H.264 at 1080p and below. **For source clips: prefer the VP9 or AV1 version over H.264, and the largest true size on offer.**

Two limits. The clips are video games recorded at 1080p. For the test they were enlarged to 8K before upload, so the 1440p and 2160p rows are scores for enlarged 1080p pictures; real 4K road video holds more detail and will probably score lower (EST). The gap between H.264 and VP9 at 1080p (7.5 points) is the solid result.

Loss of fine detail (MTF or high-frequency energy) after a YouTube re-encode: **not found** as a number. It can be measured in-house by encoding a known clip at 0.055 bits per pixel.

---

## 5. Estimating an unknown camera from the pictures

### 5.1 Viewing angle and lens shape

Median vertical angle error in degrees. "Straight" = undistorted pictures, "Bent" = pictures with lens distortion. Values from the AnyCalib paper, which tests all methods the same way (PUB, R, https://ar5iv.labs.arxiv.org/html/2503.12701).

| Method | Straight: Stanford2D3D / TartanAir / MegaDepth / LaMAR | Bent: MegaDepth / ScanNet++ / Mono |
|---|---|---|
| GeoCalib | 3.23 / 4.91 / 4.56 / 3.09 | 4.55 / 10.11 / 7.90 |
| AnyCalib, general model | 2.95 / 4.06 / 3.57 / 2.81 | 3.55 / 4.26 / 3.66 |
| MoGe | 4.33 / 1.61 / 2.16 / 1.97 | not tested |
| WildCamera | 10.26 / 19.25 / 2.90 (trained on it) / 2.85 | not tested |

Older methods, from the GeoCalib paper (PUB, R, https://arxiv.org/html/2409.06704v2), same four "straight" sets:

| Method | Median vertical angle error (deg) |
|---|---|
| DeepCalib (retrained) | 6.67 / 8.07 / 11.14 / 10.93 |
| Perspective Fields | 7.79 / 6.04 / 10.98 / 15.15 |
| Vanishing points (UVP) | 3.65 / 9.15 / 10.92 / 5.57 |

What an angle error means (DER, relative focal error = tan(V/2) / tan((V - e)/2) - 1): 3.5 deg is about 11% in focal length for a phone (V = 37 deg) and about 7% for a dashcam (V = 65 deg). None of these sets is road video from behind a windscreen: accuracy there is **not found**.

### 5.2 Calibration from the drive itself

| Method | Accuracy | Condition | Label | Read | Source |
|---|---|---|---|---|---|
| Chawla 2020, structure from motion on driving video, KITTI | median error fx 1.67%, fy 0.53%, cx 0.72%, cy 0.52%, k1 11.4%, k2 34.0% | needs turns: about 5 turns or 30 s of turning | PUB | R | https://ar5iv.labs.arxiv.org/html/2012.08375 |
| Same, Oxford, no GPS | fx 6.6%, fy 6.4% with the car body masked; 13.9%, 19.0% without | same | PUB | R | same |
| Straight driving | lens distortion cannot be recovered (proven for two pictures in pure forward motion) | - | PUB | R | https://ar5iv.labs.arxiv.org/html/1907.13185 |
| GLOMAP / COLMAP | pose scores only, no focal length error reported | works with unknown lens data | PUB | R | https://ar5iv.labs.arxiv.org/html/2407.20219 |

**Mask the bonnet, dashboard and any overlay text, and use the parts of the drive with turns.**

### 5.3 Readout time from video

| Method | Accuracy | Label | Read | Source |
|---|---|---|---|---|
| Rolling Shutter Self-Calibration 2026, five variants | median error of readout / frame time: 0.048-0.179 (WHU set), 0.061-0.137 (TUM set) | PUB | R (table layout damaged in the text copy, order of variants uncertain) | https://arxiv.org/pdf/2608.01509 |
| The same at 30 fps | best about 1.6-2.0 ms, worst about 6.0 ms | DER ratio x 33.4 ms | - | same |

Neither test set is driving video (from memory, no source). 2 ms is good enough to tell a 5 ms phone from a 30 ms dashcam, but not to separate 14 ms from 16 ms.

### 5.4 Brightness curve

| Method | Accuracy (RMSE, full scale = 1) | Label | Read | Source |
|---|---|---|---|---|
| Lin 2004 (edge colours), single picture, day / night | 0.156 / 0.174 | PUB, re-implemented by others | R | https://ar5iv.labs.arxiv.org/html/2010.04009 |
| CRFNet, day / night | 0.161 / 0.241 | PUB, re-implemented by others | R | same |
| Sharma 2020, day / night | 0.041 / 0.052 | PUB, authors' own result | R | same |
| EMoR, 3 / 6 parameters (how well the model can describe a real curve, not a blind estimate) | 0.0090 / below 0.0020 | DER 2^-6.8, 2^-9.0 from the bits in the text | R | https://cave.cs.columbia.edu/old/publications/pdfs/Grossberg_PAMI04.pdf |
| EMoR, share of the variation in 201 real curves | more than 99.5% with 3 parameters | PUB | R | same |

**Finding:** taking sRGB when the truth is BT.709 costs 0.036 (section 1.7). That is about the error of the best blind method and about a quarter of the error of Lin 2004. The comparison is rough, because the papers tested other cameras and curves. Still, assuming the standard curve named in the file is the better default than a blind estimate. It does not solve phone tone mapping (1.7).

### 5.5 Noise

| Method | What it gives | Accuracy | Label | Read | Source |
|---|---|---|---|---|---|
| Liu 2008 | noise against brightness from one picture, as an upper bound | tested on 17 synthetic pictures (true mean 0.0645) and one Canon 10D scene, 29 shots; the error table is an image I could not read | PUB | R | https://people.csail.mit.edu/celiu/pdfs/denoise_TPAMI.pdf |
| Foi 2008 | signal-dependent plus constant noise with clipping, for **raw** data | not found | PUB | S | https://www.cs.tut.fi/~foi/papers/Azzari2018-ModEstSigDepCorrNoise.pdf (later paper of the group) |

Both assume noise that was not cleaned or compressed. Phone, dashcam and web video is both. What they measure there is what is left after cleaning, not the sensor noise.

### 5.6 Sharpness from natural edges

| Item | Value | Label | Read | Source |
|---|---|---|---|---|
| NS-SFR on driving sets, MTF50 | Woodscape 0.31-0.35, LMS 0.15-0.18 cycles/pixel | PUB | R | https://arxiv.org/html/2401.05232v1 |
| Usable edges | contrast 0.1-0.9; 0 and 45 deg removed; more than 20 edges per ring | PUB | R | same |
| Error against the ISO 12233 chart | not reported | - | R | same |

### 5.7 Earlier compression

| Item | Value | Label | Read | Source |
|---|---|---|---|---|
| Detecting a second HEVC encode with B-frames | 80.06% correct | PUB | S | https://www.ncbi.nlm.nih.gov/pmc/articles/PMC12295784/ |
| Estimating the first bitrate or quantiser of web clips | not found | - | - | - |

### 5.8 Licence and size

Licence from the GitHub record or licence file, sizes from the release files (PUB, R, 2026-12-26).

| Tool | Licence | Size | Commercial use | Source |
|---|---|---|---|---|
| GeoCalib | code Apache-2.0, weights CC BY 4.0 | 116 MB per model | yes, name the authors | https://github.com/cvg/GeoCalib |
| AnyCalib | code and weights Apache-2.0 | 1281 MB per model | yes | https://github.com/javrtg/AnyCalib |
| MoGe | MIT in the main licence file (I read only its start) | not checked | probably, read the rest first | https://github.com/microsoft/MoGe |
| WildCamera | Apache-2.0 (code) | not checked | weights not checked | https://github.com/ShngJZ/WildCamera |
| COLMAP | new BSD; some optional parts have other licences | - | yes, check the optional parts | https://github.com/colmap/colmap |
| GLOMAP | BSD-3-Clause, repository archived | - | yes | https://github.com/colmap/glomap |
| Perspective Fields | Adobe Research licence | not checked | **no** | https://github.com/jinlinyi/PerspectiveFields |
| UniK3D | CC BY-NC-SA 4.0 | not checked | **no** | https://github.com/lpiccinelli-eth/UniK3D |
| DeepCalib | no licence stated | not checked | **no permission given** | https://github.com/alexvbogdan/DeepCalib |
| Rolling Shutter Self-Calibration | no licence stated | not checked | **no permission given** | https://github.com/Yongcong-Zhang/RSSC |
| Gyroflow program / lens profiles | GPL-3.0 / CC0-1.0 | 126 MB / 5.3 MB repository | profiles yes; program under GPL terms | https://github.com/gyroflow/lens_profiles |
| gpmf-parser | Apache-2.0 | - | yes | https://github.com/gopro/gpmf-parser |

---

## 6. Gaps

| Missing | Why it matters | How to close it |
|---|---|---|
| Readout time: HERO9-13, DJI Action 4/5, Insta360 Ace, every dashcam, Galaxy and Pixel (measured) | sets how strongly the picture leans at speed | GoPro: read SROT from an original file. Others: film a flickering LED |
| Exposure time of phone video in daylight | sets the motion blur that cannot be removed | exposure list in https://zenodo.org/records/10848124, or own recordings |
| Phone tone mapping | blocks a true reversal to scene light | record log or raw, or show a grey chart |
| Fine-detail loss on video sites | sets the highest target resolution that is honest | own encode test at 0.055 bits per pixel |
| Bitrate of current Galaxy and Pixel phones | codec model | read it from a file with ffprobe |
| Full well and read noise of IMX415, IMX335, IMX307 | noise model of dashcams | EMVA 1288 report of an industrial camera with the same sensor |
| Accuracy of all blind methods on compressed road video | the claimed fidelity depends on it | test on footage with a known lens |
| Which axis the advertised dashcam angle means | about 20 deg of horizontal angle | calibrate one unit, or trust BlackVue only |

## 7. Pages I could not open

viofo.com (too many requests), dashcamtalk.com (verification page), gsmarena.com (paid robot access), havecamerawilltravel.com (403), GoPro community pages (need JavaScript). I did not work around any of these. Values from them are marked S.

**Link test, 2026-12-26:** 79 of the 85 addresses answered a plain request normally. Six did not: cliftoncameras.co.uk (522), havecamerawilltravel.com (403), petapixel.com (403), zenodo.org (403, but it opened in the page reader), bestbuy.com and cs.tut.fi (no answer). An address that answers can still show a verification page, as dashcamtalk.com does. Rows that say "search summary only" have **no link at all** and must be confirmed before they are quoted.
