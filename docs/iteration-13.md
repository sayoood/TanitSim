# Browser wheel and pedal input

The [calibration film](../evidence/TaniWorld-wheel.mp4) shows two **simulated controllers** in Chrome. It covers the five calibration steps, motion, disconnection and recovery. No physical wheel was connected for these checks.

## Set up a rig

1. Install and calibrate your particular devices according to the manufacturer's instructions. The browser has to see them through the [Gamepad API](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad_API/Using_the_Gamepad_API). If a unit stays hidden, focus the page and press a button on that unit. Use the vendor's connection instructions. For example, the [Fanatec CSL Elite Pedals V2 manual](https://assets.fanatec.com/fanatec-pwa/image/upload/downloads-prod/pdfs/CSL-EP-V2-Manual-EN.pdf#page=19) warns against connecting that pedal set over USB and RJ12 at the same time. Your exact model may differ.
2. Select Manual or Manual + shadow. Before recording, choose **Settings → Calibrate wheel & pedals**. Driving is held during setup. Center the wheel and release both pedals. Save that position, then hold each steering limit and each full pedal input in turn. Use **Live input channels** to see raw values. If multiple channels move together, select the intended channel. Devices marked D1, D2, etc. refer to the current browser slots.
3. At **Check response** verify steering direction and each pedal individually. Make sure physical braking only raises the brake gauge. For combined pedals, check each side of the common resting point. Check again if you change the driver, hardware or device profile. Browser IDs and channel counts can stay the same even when the channel order changes. The simulator cannot infer this change.
4. Tune the two dead zones and steering response. Enter the total physical wheel travel in degrees for the calibrated range. This controls the rotation displayed in the cockpit. It does not configure the physical device. Default travel is 900°. The simulated actuator still has its own rate and steering limits.
5. Center, release both pedals and select **Save & use wheel**. The tab keeps the brake on until neutral has been observed for at least 300 ms of wall time. Hold **Space** to override with full brake. Use **K** to return to the keyboard. Use **X** at rest for reverse and **Q**, **E**, **B** for the indicators and hazards.

If browser access is denied or devices are missing, use keyboard control. Profiles persist on this browser origin if local storage is available. The program opens in keyboard mode after a reload and the stored wheel profile needs to be selected again. Device names stay in the local profile outside the recording. The input implementation has no native driver, HID bypass, force feedback or hardware configuration support.

## Mapping and interlock

An input is identified by the browser's ID, mapping, number of axes and buttons, channel type and channel index. The [slot index](https://developer.mozilla.org/en-US/docs/Web/API/Gamepad/index) is only a display hint. Different devices may therefore swap slots. Identical device signatures cannot be resolved safely and require disambiguation outside the browser.

Steering saves the center and each side separately. Pedals can come from independent axes, analog buttons or opposite sides of one combined axis. A normalized fraction is the signed excursion from rest divided by the signed calibration range. This handles inverted devices and different left and right limits. On each side the fraction is clamped, then the response is max(0, fraction − dead zone) / (1 − dead zone). Steering also raises the resulting magnitude to a configurable power. The cockpit uses linear calibrated travel before response shaping.

Missing or invalid inputs and focus loss command zero steering, zero gas and full brake in wheel mode. Resuming requires stable neutral. The interlock checks raw calibrated travel in addition to the shaped response. It allows up to 5% steering and 4% pedal travel, subject to tighter output thresholds of 4% and 1.2% respectively. A held accelerator cannot re-arm the tested configuration. Device reports that silently freeze at an otherwise valid value are a remaining limitation. Browser sampling may also deliver the same hardware reading to multiple integration steps.

## Recording and measurement

The [example ZIP](../evidence/TaniWorld-wheel.zip) contains 98 front JPEGs at 10 Hz and 196 state samples at 20 Hz. Each state carries the normalized post-override wheel reading when active. The addition of a short command history captures intervening wheel ticks. In **Analysis** select **Export wheel inputs · 60 Hz** for the separate [command CSV](../evidence/wheel-inputs.csv). The 60 Hz clock refers to simulation steps. It does not certify hardware polling latency. A recording starts with the latest known input and records only the intervals driven with a wheel. Keyboard activity leaves gaps.

[Browser test](../evidence/wheel-test.json) · [CPU reconstruction](../evidence/wheel-reconstruction.json) · [Calibration](../evidence/wheel-inputs.jpg) · [Disconnection](../evidence/wheel-disconnected.jpg)

| Check | Result |
|---|---|
| Input and recording | 586 ticks from 12 to 597. All exported rows match the archive |
| States | 421 ready, 96 missing, 66 waiting for neutral and 3 without focus |
| Recording on the move | 85.49% throttle before and after the transition. Motion continued |
| Simulated pedal loss | First missing tick 301 at 11.970 m/s. Stopped at tick 375, 7.276 m farther |
| Recovery | Held pedal prevented motion. Neutral restored control. Keyboard override also drove the car |
| Motion reconstruction | 196 of 196 poses and dynamics checked after reproducing the scripted lead-in. Maximum numerical difference 1.78 × 10⁻¹⁵ |
| Clip boundary | A unit test keeps a one-tick dropout in the 60 Hz export even when both adjoining state rows omit it |

The movie is an offline capture of the real UI driven by simulated API samples, 334 frames at 20 fps. It holds setup screens for legibility. The driving portion advances in controlled increments. It does not measure live input lag. The full suite passed 71 tests.

