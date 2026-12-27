# From the trained world to the page files, with the settings in use. Run in this folder; REAL_WORK, PY (Python with torch and cv2) and G (Python with gsplat) come from the environment.
# bash page.sh <village|city> <folder with the modelled street> [port of a running server: also measures the fine structure of the film again]
set -e; c=$1; B=$2; case $c in village) w=w7; a=a2; b=5.6;; city) w=v1; a=a1; b=5;; *) echo "village or city"; exit 1;; esac
$PY -W ignore cut.py $c $w | tail -1
$PY -W ignore pack.py $c $w $a cap=7000000 road=$B chain=.2 blots=17 bonnet=$b | grep "drove\|^points\|chains\|pieces"
$G -W ignore scene.py $c $a | tail -1; node net.mjs $c; $PY -W ignore ends.py $c | tail -1; $PY -W ignore sides.py $c | tail -1; $PY -W ignore ends.py $c | tail -1
$PY -W ignore houses.py $c $w $B/out $B dot=.025 2>&1 | tail -1
[ -n "$3" ] || exit 0
D=$REAL_WORK/$c; mkdir -p $D/plates; rm -f "${D:?}"/plates/*; node plates.mjs $c $D/plates $3 | tail -1; $PY detail.py $c $D/plates | tail -1
