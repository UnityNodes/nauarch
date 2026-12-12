#!/bin/sh
set -eu
SRC=${1:?usage: build_fleet.sh <poly haven gltf dir> <cannon_01 gltf> <work dir> <gltf-transform>}
CANNON=$2
WORK=$3
GT=$4
HERE=$(cd "$(dirname "$0")" && pwd)
OUT="$HERE/../../web/src/assets/models/fleet"
mkdir -p "$WORK/captain" "$WORK/nauarch" "$WORK/final"

normalize() {
  blender -b --python "$HERE/normalize_ph.py" -- "$1/$2/$2_1k.gltf" "$3"
}

guns() {
  blender -b --python "$HERE/add_guns.py" -- "$1" "$CANNON" "$2" "$3" "$4" "$5" ${6:-}
}

for m in ship_pinnace dutch_ship_medium dutch_ship_large_01 dutch_ship_large_02; do
  normalize "$SRC" "$m" "$WORK/captain/norm-$m.glb"
  python3 "$HERE/nauarch_livery.py" "$SRC/$m" "$WORK/nauarch/$m"
  normalize "$WORK/nauarch" "$m" "$WORK/nauarch/norm-$m.glb"
done

cp "$WORK/captain/norm-dutch_ship_medium.glb" "$WORK/captain/ship-1.glb"
guns "$WORK/captain/norm-dutch_ship_large_01.glb" "$WORK/captain/ship-2.glb" "0.38:3" "-0.26:0.18" 2.0
guns "$WORK/captain/norm-dutch_ship_large_02.glb" "$WORK/captain/ship-3.glb" "0.38:5" "-0.28:0.22" 2.0
guns "$WORK/captain/norm-ship_pinnace.glb" "$WORK/captain/ship-4.glb" "0.5:6" "-0.3:0.22" 2.0
guns "$WORK/captain/norm-ship_pinnace.glb" "$WORK/captain/ship-5.glb" "0.52:7,0.34:6" "-0.32:0.24" 2.1 gild

cp "$WORK/nauarch/norm-dutch_ship_medium.glb" "$WORK/nauarch/nauarch-1.glb"
guns "$WORK/nauarch/norm-dutch_ship_large_01.glb" "$WORK/nauarch/nauarch-2.glb" "0.38:3" "-0.26:0.18" 2.0
guns "$WORK/nauarch/norm-dutch_ship_large_02.glb" "$WORK/nauarch/nauarch-3.glb" "0.38:5" "-0.28:0.22" 2.0
guns "$WORK/nauarch/norm-ship_pinnace.glb" "$WORK/nauarch/nauarch-4.glb" "0.5:6,0.34:5" "-0.3:0.22" 2.0

for f in "$WORK"/captain/ship-?.glb "$WORK"/nauarch/nauarch-?.glb; do
  "$GT" optimize "$f" "$OUT/$(basename "$f")" --compress meshopt --texture-compress webp --texture-size 512 --join false --flatten false --instance false
done
