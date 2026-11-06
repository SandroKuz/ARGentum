#!/usr/bin/env bash
# Обрезает прозрачные поля у рендеров моделей и кладёт их в assets/models.
# usage: bash tools/trim-models.sh <папка с рендерами render-models.cjs>
set -euo pipefail
cd "$(dirname "$0")/.."
SRC="$1"
mkdir -p assets/models
for f in "$SRC"/*.png; do
  n="$(basename "$f")"
  convert "$f" -trim +repage -resize '1100x1100>' -strip "assets/models/$n"
done
cp "$SRC/dimensions.json" assets/models/dimensions.json
identify -format '%f %wx%h\n' assets/models/*.png
