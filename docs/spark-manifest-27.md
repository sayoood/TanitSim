# DGX Spark · GB10 TensorRT run ledger

20 December 2026, Berlin. Project tanitsima, owner codex:TaniWorld, shared mode. The supplied v1.1 constitution and the master previously matched at 35d83207773f73722c17fbf63c9aefb56aaf9828c27ee3b3a968dce05dab96f9. The host started with 118.7 GiB available, about 3.4 TB free and zero active leases. All run and scratch paths below are relative to /srv/spark/projects/tanitsima.

## What ran

The bounded user unit spark-tanitsima-c1setup27 installed PyTorch 2.11.0+cu130, NumPy 2.5.5, Pillow 13, SciPy 1.18.1, ONNX 1.22 and TensorRT cu13 bindings and libraries 10.16.1.11 in scratch/c1-py27. The two stage units checked code and sample hashes. Both compute units used the train lock, 22 GiB declared lease, 14 GiB cgroup memory limit, zero swap allowance, four CPU cores, 8 GiB GPU budget and a 3.75 GiB PyTorch allocator limit. Each worker was bounded to 480 seconds. Workspace was 512 MiB with no KV cache. Only the existing shared HF checkpoint was read. The serialized plans and ONNX model stayed in RAM.

- spark-tanitsima-c1check27a started at 11:04:29. Worker time 29.917 s. TensorRT rejected the requested 1,536 MiB tactic limit, so its effective value is unknown. The reported config reflects the request. The buffer length check also failed before inference. No numerical results from this attempt were used.
- spark-tanitsima-c1check27b started at 11:05:47. Worker time 68.079 s. Both workspace and the revised 1,024 MiB tactic pool were checked by readback. The plan was measured using its buffer protocol. Three telemetry points spanning initialization, build and inference showed at least 109.08 GiB available and no active event bits. One loaded observation showed 3,053 MiB process usage at 96% GPU and 94.36 W. This sample count cannot establish energy per prediction.

## Bank on the PC and Drive

Local Git repository spark-code-bank contains 2e362ae4453c7d871c6d7c808b98302c933a46e4 and 03fca891e1acc79a5afa4c0478b404c41dbc0f20. The code archives had SHA-256 d2f606cdd3dafdbecf0a027069a8380607d55e9f9381236705311b4cb66f31d1 and 8cf17b3ea510eaeb5fb7bef7c3e22c318d4494093edf0e9507e88ae1b65ae46c. Both used the same sample ZIP as iteration 24, SHA-256 79cf2a09010b41e962a5581f7ce87a1699a9a355b93cfa0da6985a6cf19c3155.

All five raw files were hashed on the host. The PC verified the SSH transfer, checked both compressed logs by decompression and verified the Drive copies under TanitSimA/evidence.

| Artifact | SHA-256 |
| --- | --- |
| [27a configuration](../evidence/spark27a-config.json) | c4ab17c647a192653cb8b20a6721f3edd033b21e172998761a6f263d8f017975 |
| 27a raw log | 2b86b79255b11bb8d24471b194df9bc798752342172a931316e46f238e6ef2fd |
| [27a compressed log](../evidence/spark27a-run.log.zst) | fd8d927326bea9e1ed5548dcf15db366845db1556b66ef7e556e69b4e6f21f67 |
| [27b configuration](../evidence/spark27b-config.json) | 0e8da5c55a9973ac84e0b601f9d229b47e90abc861a07144e510607e734239c0 |
| [27b metrics](../evidence/spark27b-metrics.json) | 54289e81b0fc5247d098dfcbd92cbd0f8a3788f32bcbd15d22d6ff3c9f77770f |
| 27b raw log | 064dccad75d2c721a84f46d1ced05634db735c560648f7274fd06c8ded1d6655 |
| [27b compressed log](../evidence/spark27b-run.log.zst) | d37b8f8993415d1b0372872d82b6fe5c0b78e5e61c0f21f15fb5542ddf6730f4 |

## Release

Following a second host hash check, logged spark_rm removed runs/c1check27a (4,170 bytes), runs/c1check27b (805,314 bytes), scratch/c1-eval27 (196,448,432 bytes) and scratch/c1-py27 (8,044,794,052 bytes). At 11:08:16 the checks showed no remaining leases, GPU processes, project containers or Spark user units. Project scratch was 8 KiB. Available memory returned to 118.6 GiB. The shared checkpoint and shared caches remain untouched by cleanup. No Spark service is running.

