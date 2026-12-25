# DGX Spark · precision comparison 24a

20 December 2026 in Berlin. The project was tanitsima, owner codex:TaniWorld, shared mode. The constitution v1.1 SHA-256 matched the master at 35d83207773f73722c17fbf63c9aefb56aaf9828c27ee3b3a968dce05dab96f9. The host started with 118.7 GiB available, no swap in use, no active lease and about 3.4 TB free.

## Bounded work

The PC assembled 40 observations from ten previously saved TaniWorld ZIP files, including 39 distinct sets of JPEG bytes. Only this fixture and the code archive were transferred. The checkpoint came from the existing shared HF cache, SHA-256 f09949e2a5f2f9661ad47457e77ddfd10f49117d64e095487809c1d04f7a34a4. No tokens or additional weights were sent. No model or dataset was created on the host.

All user units had the spark-tanitsima- prefix. c1setup24 prepared an isolated venv in 165 s using PyTorch 2.11.0+cu130, NumPy 2.5.5, Pillow 13.0.0 and SciPy 1.18.1. stage24 verified both archive hashes. c1check24a acquired an atomic 8 GiB light lease at 10:28:43 with two CPU cores, 4 GiB MemoryMax, zero swap allowance, 3.75 GiB PyTorch allocator limit and a 480 s process deadline. The worker ran for 107.448 s. Maximum allocated tensor memory across all modes was 1,645.73 MiB. Three loaded telemetry observations 31 s apart showed 2,071 MiB process memory, 88–96% GPU usage at 2,346–2,496 MHz, 72.55–94.37 W, clear event bits and at least 114.32 GiB available. The arithmetic power mean includes an idle sample. It cannot establish energy per prediction.

## Banking

The PC repository spark-code-bank holds commit ca89cc1fea41f6dbb16eff77eac9850e5f85bedd. The source tar SHA-256 was e704d41974aa81269ed912e6568288338cae6b0f22e62d1b3ef97b1e24cc5a71. The sample ZIP SHA-256 was 79cf2a09010b41e962a5581f7ce87a1699a9a355b93cfa0da6985a6cf19c3155. Both were checked on the host. The three outputs were hashed on the host, transferred via SSH and verified on Windows before copying to Drive. The PC verified log compression by decompression and checked destination hashes.

| Drive result | SHA-256 |
| --- | --- |
| [Configuration](../evidence/spark24a-config.json) | 109ff543b3b5e21182ac7ad6bd15268307ed6766cc1378b16117dd4d1eb155ca |
| [Metrics](../evidence/spark24a-metrics.json) | 85b718cfdd5ffd65063832acd60a0b086d9320f534351d270cea8d75dce24bb1 |
| [Log](../evidence/spark24a-run.log.zst) | ffd65168891af84af8865cf7a5bfdae57a2368298ccb48ea9004b47892a374a5 |
| Decompressed log | 3bd1d6fdb997202ecca747c071ffe9bb872b9d5f9880390386be77b6857ba0bf |

## Cleanup

After the unit and lease exited, the host rechecked the three original hashes and the logged spark_rm removed exactly the following paths under /srv/spark/projects/tanitsima.

| Directory | Bytes measured by du -sb | Recovery |
| --- | ---: | --- |
| runs/c1check24a | 2,084,306 | Verified Drive results |
| scratch/c1-eval24 | 374,001,161 | PC Git, saved clips and precision-pack.py |
| scratch/c1-py24 | 4,866,552,639 | Isolated venv recipe above |

At 10:35:10 there were no project units, leases, containers, services or GPU processes. The scratch tree occupied 8 KiB. Available memory returned to 118.7 GiB with no swap in use. Normal shared package and checkpoint caches remain. All ONNX and TensorRT engine work for the subsequent comparison is local to the Windows PC.

