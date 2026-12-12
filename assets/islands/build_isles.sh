#!/bin/sh
set -eu
GT=${1:?usage: build_isles.sh <gltf-transform> <work dir>}
WORK=$2
HERE=$(cd "$(dirname "$0")" && pwd)
PH="$HERE/../polyhaven"
OUT="$HERE/../../web/src/assets/models/isles"
mkdir -p "$WORK" "$OUT"
python3 "$PH/fetch.py" island_tree_01 island_tree_02

tree() {
  blender -b --python "$HERE/crown_tree.py" -- "$PH/src/$1/$1_1k.gltf" "$WORK/$1.glb" 1200 500 0.05
  "$GT" optimize "$WORK/$1.glb" "$OUT/$1.glb" --compress meshopt --texture-compress webp --texture-size 256 --simplify false
}

tree island_tree_01
tree island_tree_02
