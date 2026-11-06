#!/usr/bin/env bash
# Собирает «свои» ассеты ролика из репозитория: шрифты, знак, обложки категорий.
# Запуск из корня проекта ролика: bash tools/prepare-brand.sh
set -euo pipefail
cd "$(dirname "$0")/.."
REPO="$(cd ../../.. && pwd)"
mkdir -p assets/fonts assets/categories

# Шрифты бренда (OFL 1.1) — Google Fonts, подмножества cyrillic + latin.
get() { [ -s "$2" ] || curl -sSfL -o "$2" "$1"; }
get https://fonts.gstatic.com/s/onest/v11/gNMKW3F-SZuj7xmb-HY6EQ.woff2 assets/fonts/Onest-cyrillic.woff2
get https://fonts.gstatic.com/s/onest/v11/gNMKW3F-SZuj7xmf-HY.woff2 assets/fonts/Onest-latin.woff2
get https://fonts.gstatic.com/s/tenorsans/v21/bx6ANxqUneKx06UkIXISn3F4Cl2I.woff2 assets/fonts/TenorSans-cyrillic.woff2
get https://fonts.gstatic.com/s/tenorsans/v21/bx6ANxqUneKx06UkIXISn3V4Cg.woff2 assets/fonts/TenorSans-latin.woff2

# Знак: assets/brand/mark.js рисует ленту-бесконечность из точек (геометрия
# src/components/ParticleInfinity.tsx). mark-still.svg — тот же знак кадром.
# Новый логотип — заменить mark.js (API window.ARdesignMark.draw) и mark-still.svg.

# Обложки категорий каталога (те же, что на сайте) — для ленты категорий в AR-интерфейсе.
for c in stairs entrance furniture interior bedroom; do
  convert "$REPO/public/categories/$c.jpg" -resize 360x450^ -gravity center -extent 360x450 -quality 82 "assets/categories/$c.jpg"
done
echo "brand assets ok"
