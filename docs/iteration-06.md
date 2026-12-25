# TaniWorld · Continuous replay and run analysis

[Watch the playback](../evidence/TaniWorld-analysis.mp4) · [Open the seven-part session](../evidence/TaniWorld-session.tar) · [Inspect C1](../evidence/refe-analysis.jpg) · [Download C1 measurements](../evidence/refe-canal.csv)

## Using a recording

Open **Replay** and select **Play session**. **Export TAR** keeps every numbered ZIP intact in one file. Select **Import recording** to open that file elsewhere, choose all the numbered ZIPs together in any order, or open a single ZIP. Only local files and the current browser profile are used. Open **Individual clips** for separate ZIP export, playback or deletion. A missing clip can leave a session incomplete. Remaining individual parts are still readable.

Select a sensor, scrub the timeline or click the speed plot. Teal shows absolute speed normalized to the largest observed speed or 5 m/s, whichever is greater. Red shows the brake command. The colored ticks mark events. Vertical dividers mark clip boundaries. The time slider uses the sensor clock even when samples are unevenly spaced. Use the left and right arrow keys to step between stored states. Press **I** or **Analysis** for event navigation, the selected state's measurements and **Export CSV**.

A camera is held between its own exposures. Boxes and exposure readings refer to the displayed JPEG. The map, speed and analysis panel refer to the current playhead. For example, the C1 screenshot shows tick 621 at 10.35 s and the preceding front image at 10.30 s. The display waits for JPEG decoding before committing new image metadata. A rapid series of seeks is combined, with the most recent request winning. Missing or damaged files can interrupt playback. Display rate is limited by storage and decoding.

## Why the archive is segmented

The recorder writes individual stored ZIPs with state metadata and JPEGs. A TAR export consists of short USTAR headers, the original ZIP Blobs and padding. It requires no full-session ZIP recompression or multi-gigabyte JavaScript byte array. General TAR tools can extract the parts. The in-app TAR reader accepts its own constrained format. It does not accept arbitrary compressed or repackaged archives.

A worker reads each ZIP, checks local and central directory agreement, entry names, byte ranges, CRC32, camera profiles and request timing. Modern session metadata also has to agree on the rig, session, mode, world, road, actor configuration and clock. Each expected state and exposure is checked against the shared origin. Modern single parts can be inspected without the rest of the session. Older archives without a shared schedule retain compatibility checks. A checksum detects accidental damage. Import only trusted files.

For a multipart recording, the worker scans the manifest in UTF-8 bytes and indexes camera files by byte offset. The player retains metric rows and offsets in memory. It retrieves actor states in pages of up to 80 rows, normally up to 2 MiB of serialized data, and prefetches an approaching page. At most four complete pages are cached. Raw JPEGs come from the original Blob ranges. The page cap excludes the metric index, worker, pending reads, image decoder and browser storage. The worker reads one complete ZIP at a time. Single-clip playback keeps all frames and the source buffer.

Capture accepts up to 180,000 state rows or 4,096 parts in a continuous session, subject to the selected storage limit and encoder capacity. Import rejects sessions over 5 GiB and individual ZIPs over 280 MiB. These are input limits. Devices can run out of memory or disk space earlier. The role of each setting is described in the [camera report](iteration-05.md).

## Measurement definitions

- **Clearance** is the smallest horizontal distance between sampled oriented rectangles for the ego and nearby vehicles, people, cyclists and parked vehicles. The implementation uses separating axes for overlaps and point-to-edge distances for disjoint rectangles. It uses recorded rest-pose dimensions including mirrors. Buildings, trees, static barriers and individual animated limbs are outside this metric. Candidate centers are within 220 m on each world axis.
- **Projected time to contact** extrapolates the recorded speeds and headings of both participants for up to 4 s. On each separating axis, solve for times when the absolute relative displacement is at most the sum of the two projected half-extents. The earliest time in the intersection of those four intervals is the projected contact time. A blank indicates no such time within the horizon. Curves, future braking, rotating boxes and anticipated yields can change the result.
- **Center margin** measures the signed lateral distance from the ego footprint to the main route center, the median edge on the expressway or the divider on the two-way Promenade. It assumes the forward main itinerary, skips the roundabout and excludes transition maneuvers. Negative values indicate an intrusion beyond that boundary. This does not classify arbitrary lane changes.
- **Signals** use the recorded state at the first sample across a stop bar on one of the four modeled approaches. Main bars are 12.69 m and crossing-road bars are 15 m from their intersection. Changes between two samples are ambiguous.
- **Event thresholds** flag a contact-count increase, a red crossing, travel-direction acceleration below −3.5 m/s², projected contact in less than 2 s, clearance below 0.75 m, center margin below −0.01 m or travel over the indicated limit by more than 1 km/h. Each condition groups occurrences separated by at most 0.4 s and selects the largest excursion. These are exploratory filters.
- **Plan differences** compare the 5th and 20th predicted rear-axle positions against the subsequent driven rear axle at exactly +60 and +240 ticks. The body center is 1.4 m ahead of the rear axle. Both the plan origin and the later recorded body pose use their own headings for this transformation. Missing future samples are omitted. The comparison includes feedback and replanning effects. It is not an expert ground-truth score. The panel identifies the plan stored at the current state. CSV output associates eventual responses with the tick that requested them, separately from the active prediction tick.

## Findings

The [native FP32 Canal run](../evidence/REFe-canal.zip) contains 120 responses and 12 s of simulated motion. The prior [cyclist report](iteration-03.md) describes the inference settings and limitations. Reanalysis produced these results.

| Observation | Result |
| --- | ---: |
| Distance and reported contacts | 51.910 m and 0 |
| Minimum projected contact time | 1.136 s at 9.55 s, car 9 |
| Minimum center margin | −0.446 m at 10.35 s |
| Minimum sampled footprint clearance | 0.387 m at 10.50 s, car 9 |
| Independently computed cyclist footprint clearance | 1.826 m at 9.45 s |
| Mean 1 s plan difference | 0.377 m over 111 pairs |
| Mean 4 s plan difference | 9.209 m over 81 pairs |

The closest approach involved an oncoming car after the cyclist encounter. The projected contact did not result in a recorded collision. The discrepancy at four seconds warrants targeted tests with complete plan histories and an independently defined driving objective. These results cannot establish model safety or production fitness.

The [session fixture](../evidence/session.json) used three cameras at 13, 7 and 1 Hz. It captured 282 images and 427 state rows over 13.317 s in seven clips. The independent reviewer opened the parts in reverse order, matched all states and JPEGs to the originals, and checked 999 held-image selections. The browser test separately verifies sampled JPEG hashes against the exported files, every [CSV tick](../evidence/session.csv), jump-to-event behavior and seek ordering. A synthetic split at tick 66 is the explicit check for a slow camera held across a clip boundary. The illustrated recording happens to split on aligned ticks.

The movie is an offline capture of the actual replay interface at 20 output frames per simulated second. The first shot uses the three-camera session and the second uses the stored C1 run. The header labels identify the recordings. A [per-frame trace](../evidence/analysis-movie.json) gives the displayed state and source image tick.


## Three-minute capture and replay measurement

[Full log](../evidence/endurance.json) from an RTX 4060, Chrome, Balanced 1280 × 720, Palm Promenade, route pilot and six 960 × 512 optical sensors at 10 Hz each. The 180.009 wall seconds contained 180 simulated seconds. We read back 10,806 of 10,806 expected JPEGs and 3,601 state rows across 17 parts totaling 1,075,341,955 bytes. The browser displayed 59.79 frames/s on average. Frame times were 28.1 ms at the 95th percentile, 32.7 ms at the 99th and 188 ms at worst. Five intervals exceeded 50 ms.

The temporary profile assembled the original parts into a 1,075,356,160-byte TAR, read them back in reverse order, and built the index in 2.80 s including bundling and splitting. Seventy nonsequential image seeks took 10.6 ms median, 15.9 ms at the 95th percentile and 73.9 ms at worst. The replay retained four of 52 decoded pages at the end. During 24 seconds of continuous front-camera playback it advanced through 480 state changes across four parts, with no skipped state detected. This measured segment did not play all 180 seconds end to end.

Sampled JavaScript heap peaked at 190 MiB during recording and 220 MiB during replay. The pending image estimate peaked at 45 MiB. Those samples exclude native, graphics and worker memory. The large endurance archive stayed in a disposable browser profile. The smaller seven-part session above is provided for inspection.
