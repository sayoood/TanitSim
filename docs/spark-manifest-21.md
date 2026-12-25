# DGX Spark · C1 reference check 21a

20 December 2026, Europe/Berlin. Project tanitsima, owner codex:TaniWorld, shared mode. The host constitution v1.1 matched the Drive master (SHA-256 35d83207773f73722c17fbf63c9aefb56aaf9828c27ee3b3a968dce05dab96f9).

## Work performed

The Windows PC prepared a private reference subset from REFe-shadow.zip and its comparison file. It checked the supplied P5C checkpoint against the authenticated Hugging Face repository before transferring it. Only that checkpoint was staged in the shared HF cache, using a single blob and a snapshot symlink. No token, credential file or complete recording was staged. The source remains in Sayood/tanitad-refe-p5c revision a7609477ab47631f5fc798da1479cceb57139d37 at p5c/c1/model_final.pt. SHA-256 f09949e2a5f2f9661ad47457e77ddfd10f49117d64e095487809c1d04f7a34a4. No new weights were produced.

The capped user units used the spark-tanitsima- prefix. c1setup21 prepared Python 3.12 and PyTorch 2.11.0+cu130 in an isolated venv. c1cache21 staged the shared checkpoint. stage21 unpacked the script bundle and the 36-sample ZIP. c1check21a acquired the atomic light lease and ran eager and captured FP32 on the same GB10 with two CPU cores, MemoryMax 4 GiB, PyTorch cap 3.75 GiB and an inference timeout of 480 s. The run lasted 57.433 s beginning at 09:40:28. Peak allocated tensor memory was 1,716.5 MiB. A single loaded telemetry sample showed 2,805 MiB process memory, 114.13 GiB available, 96% GPU load at 2,372 MHz and 95.63 W with event bits clear. The other sample was idle. Their arithmetic mean is unsuitable for energy estimation.

## Banking and verification

Windows Git repository spark-code-bank holds source revision 5c7e9e5b792c292b04de3796ca7c42c3120aae97. The PC retained the original reference fixtures and scripts. The source archive digest was 22cb282ba1fb27edb5c446c8568ca83ee5df5a8388340d6ef682a77d5be65db1 and the sample ZIP digest was f8b8f28970d08b791df51684137ba34e0582f0ab186b4cfa63841a7ad7621b65. Both checked on the host. Windows fetched this small run over SSH, verified the three uncompressed hashes against the host, compressed the log with zstd, verified decompression byte for byte and verified the Drive copies under TanitSimA/evidence.

| Saved output | SHA-256 |
| --- | --- |
| [Configuration](../evidence/spark21a-config.json) | 5393f16e403626e1352f67928a3418fa7ac8cf5c3f18b86673e122771527a49d |
| [Measurements](../evidence/spark21a-metrics.json) | 8eab2adeea77d66a4a3a1feb75b2a8b48d7aafbd0ef7525b5b4153f59bbb81e3 |
| [Compressed log](../evidence/spark21a-run.log.zst) | 5515af8102843d10154544fb65b3342f7f8c36d3aa39af5126613609b57ae507 |
| Log after decompression | 0001d46868a2fa838c1c8a3a72949c2b5ed000aa1ac9f24c88fa78af3ee01afe |

## Cleanup

After the unit and lease exited, the three raw digests were verified again. The constitution's logged spark_rm removed exactly these directories under /srv/spark/projects/tanitsima, with sizes measured by du -sb.

| Path | Bytes | Basis |
| --- | ---: | --- |
| runs/c1check21a | 270,772 | Verified Drive results |
| scratch/c1-eval21 | 101,311,294 | Rebuild from Git and spark-pack.py |
| scratch/c1-py21 | 4,868,220,827 | Recreate the isolated environment |

At 09:46:04 no GPU process, lease, unit, container or service from this work remained. The project scratch tree contained only its empty tmp directory (8 KiB for the tree). Available memory was 118.8 GiB with no swap in use. Shared package and model caches remain under the host's normal retention rules.
