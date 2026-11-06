#!/usr/bin/env bash
# Скачивает стоковые видео и фото Pexels (лицензия Pexels: бесплатно для коммерции,
# без атрибуции; нельзя выдавать людей на фото за клиентов/отзывы) и готовит из них
# размытые подложки. Медиа не коммитятся (assets/pexels/ в .gitignore) — список и
# ссылки в ASSETS.md. Запуск: bash tools/fetch-pexels.sh
set -euo pipefail
cd "$(dirname "$0")/.."
OUT=assets/pexels
mkdir -p "$OUT"

vid() { # id variant name
  [ -s "$OUT/$3.mp4" ] || curl -sSfL -o "$OUT/$3.mp4" "https://videos.pexels.com/video-files/$1/$1-$2.mp4"
}
img() { # id name
  [ -s "$OUT/$2.jpg" ] || curl -sSfL -A "curl/8" -o "$OUT/$2.jpg" \
    "https://images.pexels.com/photos/$1/pexels-photo-$1.jpeg?auto=compress&cs=tinysrgb&w=1920"
}

# Видео — одна семья (съёмка Alena Darmel): дом, пустая комната, реакции.
vid 7646537 hd_1080_1920_25fps v-walk      # семья идёт к новому дому (вертикаль)
vid 7646536 hd_1080_1920_25fps v-look      # семья стоит и смотрит на дом (вертикаль)
vid 7646496 hd_1920_1080_25fps v-room      # семья радуется в пустой комнате
vid 7646494 hd_1920_1080_25fps v-awe       # мама и папа: «вау» в прихожей
vid 7646539 hd_1920_1080_25fps v-box       # дочка смеётся в коробке

# Фото.
img 29278168 p-shell     # проём в недострое (газоблок/керамоблок) — сюда встаёт входная дверь
img 8469938  p-doorway   # белый проём без двери, черновая отделка — межкомнатная дверь
img 7865621  p-room      # пустая комната, деревянный пол — диван и кресло
img 7642204  p-mum       # мама в восторге (та же семья)
img 7642201  p-kids      # дочки выглядывают из-за двери (та же семья)

# Подложки за телефоном: заранее размытые и чуть затемнённые (не CSS-фильтры на футаже).
convert "$OUT/p-shell.jpg" -resize 50% -blur 0x18 -modulate 80,85 -quality 80 "$OUT/p-shell-blur.jpg"
convert "$OUT/p-room.jpg"  -resize 50% -blur 0x18 -modulate 85,85 -quality 80 "$OUT/p-room-blur.jpg"
ls -la "$OUT"
