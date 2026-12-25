#!/usr/bin/env bash
# Run only from a named, capped project systemd unit via Windows.
set -eo pipefail
source /srv/spark/env.sh
spark_project tanitsima codex:TaniWorld
D=$SPARK_ROOT/projects/$SPARK_PROJECT
cd "$D"
cat "$SPARK_ROOT/MODE" 2>/dev/null || echo SHARED
if grep -q '^SINGLE ' "$SPARK_ROOT/MODE" 2>/dev/null && ! grep -q '^SINGLE tanitsima ' "$SPARK_ROOT/MODE"; then exit 75; fi
awk '/^MemAvailable:/{exit ($2 < 20*1048576)}' /proc/meminfo
test "$(df --output=avail -BG / | tail -1 | tr -dc 0-9)" -ge 500
for f in "$SPARK_ROOT"/leases/*.lease; do if test -f "$f"; then cat "$f"; fi; done
light=$(awk -F= '/^mem_budget_gib=/{m=$2}/^gpu=light$/{s+=m}END{print s+0}' /dev/null $(find "$SPARK_ROOT/leases" -maxdepth 1 -name '*.lease'))
total=$(awk -F= '/^mem_budget_gib=/{s+=$2}END{print s+0}' /dev/null $(find "$SPARK_ROOT/leases" -maxdepth 1 -name '*.lease'))

T=${1:?pass-the-run-id}
[[ $T =~ ^c1check[0-9]+[a-z]$ ]] || exit 64
U=spark-$SPARK_PROJECT-$T
test "${INVOCATION_ID:-}" != "" || exit 70
test "$light" -le 8 && test "$total" -le 86 || exit 75
if grep -h -E '^gpu=(train|serve)$' "$SPARK_ROOT"/leases/*.lease 2>/dev/null; then exit 75; fi
export R=$D/runs/$T
L=$SPARK_ROOT/leases/${SPARK_PROJECT}__$T.lease
mkdir "$R"
( set -o noclobber; printf '%s\n' "project=$SPARK_PROJECT" "task=$T" "owner=$OWNER" "started=$(date -Is)" "expected_end=$(date -Is -d '+10 minutes')" "mem_budget_gib=8" "cpu_cores=2" "gpu=light" "handle=systemd:$U" "bank_to=drive:TanitSimA/evidence,git:PC/spark-code-bank" > "$L" ) || exit 75
trap 'rm -f -- "$L"' EXIT
trap 'exit 143' TERM INT
export TANI_EVAL_PRECISION=1
export TANI_REFE_WEIGHTS="$HF_HOME/hub/models--Sayood--tanitad-refe-p5c/snapshots/a7609477ab47631f5fc798da1479cceb57139d37/p5c/c1/model_final.pt"
export OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=2 MKL_NUM_THREADS=2 PYTHONNOUSERSITE=1
export CUDA_CACHE_PATH="$D/scratch/c1-eval24/cuda"
cd "$D/scratch/c1-eval24"
echo "$SAMPLES_SHA  samples.zip"|sha256sum --check --quiet
timeout -k 60 480s "$D/scratch/c1-py24/bin/python" -B -u spark-eval.py 2>&1 | sed -u "s/^/$OWNER $U /" | tee "$R/run.log"
sha256sum "$R/config.json" "$R/metrics.json" "$R/run.log"

