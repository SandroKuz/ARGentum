#!/usr/bin/env bash
# ================================================================
#  ARdesign — обновление версии НА СЕРВЕРЕ (без переустановки инфры)
#  Запуск на сервере от root из каталога клона:
#     cd ~/ARGentum && git pull && bash deploy/update.sh
#  НЕ трогает nginx/SSL/UFW/.env.production — только код, сборку, сервис.
# ================================================================
set -euo pipefail

APP_DIR="/var/www/ardesign"
APP_USER="ardesign"
SERVICE="ardesign"
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

log() { echo "▸ $*"; }

[[ $EUID -ne 0 ]] && { echo "Запустите от root: sudo bash deploy/update.sh"; exit 1; }
[[ -f "$REPO_DIR/server.ts" ]] || { echo "Запускайте из корня клонированного репо"; exit 1; }

log "Синхронизация кода $REPO_DIR → $APP_DIR (без node_modules/.env/db/nginx)..."
rsync -a --delete \
  --exclude='.git' --exclude='node_modules' --exclude='dist' \
  --exclude='.env' --exclude='.env.production' \
  --exclude='*.db' --exclude='*.db-*' \
  --exclude='public/models/uploads' \
  --exclude='public/models/env' \
  --exclude='.cache' \
  "$REPO_DIR/" "$APP_DIR/"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

log "Зависимости (если менялись) + сборка + USDZ + watermark..."
sudo -u "$APP_USER" bash -lc "cd '$APP_DIR' && npm ci --include=dev && npm run build && npm run convert:usdz"

# HDRI для реалистичного освещения в model-viewer (studio_small_08 от Poly
# Haven, CC0). Заметно качественнее «neutral»-плоского света: дверь/мебель
# получают живые блики и отражения. ~1MB, грузится один раз и кешируется
# браузером на 30 дней (см. nginx /models/ + immutable). Идемпотентно.
HDRI_DIR="$APP_DIR/public/models/env"
HDRI_FILE="$HDRI_DIR/studio_small.hdr"
if [ ! -f "$HDRI_FILE" ]; then
  log "Скачиваю HDRI (Poly Haven CC0 studio_small_08 1k) для реалистичного AR-освещения..."
  sudo -u "$APP_USER" mkdir -p "$HDRI_DIR"
  if sudo -u "$APP_USER" curl -fsSL --max-time 30 \
      -o "$HDRI_FILE.tmp" \
      "https://dl.polyhaven.org/file/ph-assets/HDRIs/hdr/1k/studio_small_08_1k.hdr"; then
    sudo -u "$APP_USER" mv "$HDRI_FILE.tmp" "$HDRI_FILE"
    log "✓ HDRI скачан ($(du -h "$HDRI_FILE" | cut -f1))"
  else
    rm -f "$HDRI_FILE.tmp" 2>/dev/null || true
    log "⚠ HDRI не скачался (не критично — model-viewer упадёт на дефолтный свет)"
  fi
fi

# Playwright Chromium для headless-парсинга JS-сайтов в /api/import/url.
# ВАЖНО: ставим в APP_DIR/.cache (HOME=APP_DIR), т.к. под ProtectSystem=strict
# сервис может писать ТОЛЬКО в APP_DIR. Установка в /home/ardesign/.cache
# (дефолт) делала Chromium нечитаемым/незапускаемым → «playwright returned null».
#
# Systemd drop-in: добавляем HOME=APP_DIR существующему сервису без перезаписи
# основного unit (идемпотентно). Если HOME уже задан — no-op.
DROPIN_DIR="/etc/systemd/system/ardesign.service.d"
if [ ! -f "$DROPIN_DIR/playwright.conf" ] || ! grep -q "HOME=$APP_DIR" "$DROPIN_DIR/playwright.conf" 2>/dev/null; then
  log "Добавляю HOME=$APP_DIR в сервис (нужно для запуска Chromium под hardening)..."
  mkdir -p "$DROPIN_DIR"
  cat > "$DROPIN_DIR/playwright.conf" <<EOF
[Service]
Environment=HOME=$APP_DIR
EOF
  systemctl daemon-reload
fi
log "Playwright Chromium (в APP_DIR/.cache, для импорта JS-сайтов)..."
# Скачиваем ТОЛЬКО если chromium ещё нет в APP_DIR/.cache (rsync теперь
# исключает .cache, поэтому браузер переживает деплой — больше не качается
# заново каждый раз, фидбек «почему каждый деплой 170МБ»).
if ! ls "$APP_DIR/.cache/ms-playwright/chromium-"*/ >/dev/null 2>&1; then
  sudo -u "$APP_USER" env HOME="$APP_DIR" bash -c "cd '$APP_DIR' && npx playwright install chromium" || log "⚠ playwright install упал (некритично)"
else
  log "Playwright Chromium уже установлен (пропуск загрузки)"
fi
# Системные либы Chromium (libnss, fontconfig, etc.) — нужны на свежей VPS.
# apt install --yes только если что-то изменилось; ставим минимальный набор.
if ! dpkg -l | grep -q "libnss3"; then
  apt-get update -qq
  # libasound2 переименован в libasound2t64 на Ubuntu 24.04 — пробуем оба.
  apt-get install -y --no-install-recommends \
    libnss3 libatk1.0-0 libatk-bridge2.0-0 libcups2 libxrandr2 \
    libxkbcommon0 libxdamage1 libpango-1.0-0 libcairo2 \
    fonts-liberation libgbm1 2>/dev/null || log "⚠ часть chromium libs не встала"
  apt-get install -y --no-install-recommends libasound2t64 2>/dev/null \
    || apt-get install -y --no-install-recommends libasound2 2>/dev/null \
    || log "⚠ libasound не встал (звук в Chromium не нужен — некритично)"
fi

# Авто-обработка GLB на деплое ОТКЛЮЧЕНА. Опыт: batch watermark/normalize +
# restore циклы испортили on-disk состояние (.bak оказались битыми, restore
# возвращал мусор). Теперь обработка — ТОЛЬКО на загрузке нового товара
# (seller.ts upload-glb: normalize ВКЛ с гардом геометрии, watermark ВЫКЛ).
# Чистый путь для существующих сломанных моделей — перезалить через UI.
#
# ENABLE_WATERMARK_BATCH=1 — опт-ин для ручного batch (на свой риск, после QA):
if [ "${ENABLE_WATERMARK_BATCH:-}" = "1" ]; then
  log "Применяю watermark к моделям (ENABLE_WATERMARK_BATCH=1)..."
  sudo -u "$APP_USER" bash -lc "cd '$APP_DIR' && npx tsx scripts/watermark-existing.ts" || log "⚠ watermark скрипт упал (некритично, продолжаем)"
else
  log "Авто-обработка GLB на деплое ПРОПУЩЕНА (обработка только при загрузке товара)"
fi

# GLB/USDZ MIME types — Android Scene Viewer (AR) requires model/gltf-binary;
# nginx serves .glb as application/octet-stream by default → AR shows a white
# screen. Add the types to nginx's global mime map (idempotent) and reload.
if [ -f /etc/nginx/mime.types ] && ! grep -q 'model/gltf-binary' /etc/nginx/mime.types; then
  log "Добавляю MIME-типы GLB/USDZ в nginx (нужно для AR / Scene Viewer)..."
  sed -i '/^}/i\    model/gltf-binary                glb;\n    model/gltf+json                 gltf;\n    model/vnd.usdz+zip                usdz;' /etc/nginx/mime.types
  if nginx -t >/dev/null 2>&1; then systemctl reload nginx; log "✓ nginx перезагружен с MIME для GLB"; else echo "⚠ nginx -t не прошёл, перезагрузку пропустил"; fi
fi

# КРИТИЧНО: location ^~ /models/ обслуживает И GLB, И загруженные в рантайме
# .jpg-превью из public/models/uploads/. Старые деплои имели только regex
# `location ~* \.glb$` → .jpg-превью падали в SPA-fallback (root dist) и
# 404-ились, пока сборка не копировала public→dist («фото появлялось только
# после деплоя»). Идемпотентно добавляем блок в живой конфиг, если его нет.
NGINX_SITE=""
for cand in /etc/nginx/sites-available/ardesign /etc/nginx/sites-enabled/ardesign; do
  [ -f "$cand" ] && NGINX_SITE="$cand" && break
done
if [ -n "$NGINX_SITE" ] && ! grep -q 'location \^~ /models/' "$NGINX_SITE"; then
  log "Добавляю nginx location ^~ /models/ (превью+GLB из public/, без деплоя) в $NGINX_SITE..."
  cp "$NGINX_SITE" "$NGINX_SITE.bak.$(date +%s)"
  # Вставляем блок перед КАЖДЫМ 'location / {' (на :80 и :443 server-блоках
  # после certbot). root указываем на $APP_DIR/public.
  awk -v dir="$APP_DIR" '
    /location \/ \{/ {
      print "    location ^~ /models/ {"
      print "        root " dir "/public;"
      print "        try_files $uri =404;"
      print "        expires 30d;"
      print "        add_header Cache-Control \"public, immutable\";"
      print "        add_header Access-Control-Allow-Origin \"*\";"
      print "        gzip off;"
      print "    }"
    }
    { print }
  ' "$NGINX_SITE" > "$NGINX_SITE.tmp" && mv "$NGINX_SITE.tmp" "$NGINX_SITE"
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx
    log "✓ nginx: location ^~ /models/ добавлен, превью теперь грузятся без деплоя"
  else
    echo "⚠ nginx -t не прошёл после правки /models/ — откатываю"
    LATEST_BAK=$(ls -t "$NGINX_SITE".bak.* 2>/dev/null | head -1)
    [ -n "$LATEST_BAK" ] && cp "$LATEST_BAK" "$NGINX_SITE"
  fi
fi

# /api/import/ долгий таймаут 120с (catalog-парсинг). Идемпотентно: если
# нет location /api/import/ — добавляем перед location /api/.
if [ -n "$NGINX_SITE" ] && ! grep -q 'location /api/import/' "$NGINX_SITE"; then
  log "Добавляю nginx location /api/import/ (таймаут 120с для catalog-импорта)..."
  cp "$NGINX_SITE" "$NGINX_SITE.bak.import.$(date +%s)"
  awk '
    /location \/api\/ \{/ && !done {
      print "    location /api/import/ {"
      print "        proxy_pass         http://127.0.0.1:3000;"
      print "        proxy_set_header   Host $host;"
      print "        proxy_set_header   X-Real-IP $remote_addr;"
      print "        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;"
      print "        proxy_set_header   X-Forwarded-Proto $scheme;"
      print "        proxy_read_timeout 120s;"
      print "        proxy_buffering    off;"
      print "        client_max_body_size 64m;"
      print "    }"
      print ""
      done=1
    }
    { print }
  ' "$NGINX_SITE" > "$NGINX_SITE.tmp" && mv "$NGINX_SITE.tmp" "$NGINX_SITE"
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx
    log "✓ nginx: /api/import/ таймаут 120с"
  else
    LATEST=$(ls -t "$NGINX_SITE".bak.import.* 2>/dev/null | head -1)
    [ -n "$LATEST" ] && cp "$LATEST" "$NGINX_SITE"
    echo "⚠ nginx -t не прошёл после /api/import/ — откатил"
  fi
fi

# КРИТИЧНО: client_max_body_size 64m для GLB-загрузок до 50МБ. Старый конфиг
# был 20m → 413 Request Entity Too Large на моделях 29МБ (фидбек). Идемпотентно
# bumpaeem все client_max_body_size до 64m через sed.
if [ -n "$NGINX_SITE" ] && grep -qE "client_max_body_size +(10|20|32|40)m" "$NGINX_SITE"; then
  log "Bump client_max_body_size до 64m в nginx (для загрузки больших GLB)..."
  cp "$NGINX_SITE" "$NGINX_SITE.bak.bodysize.$(date +%s)"
  sed -i -E 's/client_max_body_size +(10|20|32|40)m;/client_max_body_size 64m;/g' "$NGINX_SITE"
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx
    log "✓ nginx: client_max_body_size = 64m"
  else
    LATEST_BAK=$(ls -t "$NGINX_SITE".bak.bodysize.* 2>/dev/null | head -1)
    [ -n "$LATEST_BAK" ] && cp "$LATEST_BAK" "$NGINX_SITE"
    echo "⚠ nginx -t не прошёл после bump body size — откатил"
  fi
fi

# КРИТИЧНО: HTML-маршруты должны идти в Node, а не отдаваться статическим
# dist/index.html. Иначе серверная SEO-инъекция (verification-метатеги,
# per-product мета/JSON-LD, CLOSED_BETA заглушка) обходится nginx'ом —
# краулер Yandex/Google видит голый index.html без метатегов («права не
# подтверждены» хотя curl 127.0.0.1:3000 показывает тег). Переводим
# `location /` на `try_files $uri @node`. Идемпотентно.
if [ -n "$NGINX_SITE" ] && ! grep -q 'location @node' "$NGINX_SITE"; then
  log "Перевожу nginx '/' на проксирование в Node (verification/SEO до краулера)..."
  cp "$NGINX_SITE" "$NGINX_SITE.bak.node.$(date +%s)"
  # Заменяем однострочный `location / { try_files ... /index.html; ... }` на
  # try_files+@node. `$host` и т.п. внутри awk-строк литеральны (awk не
  # раскрывает поля внутри строковых литералов).
  awk '
    /location \/ \{/ && /try_files/ && /index\.html/ {
      print "    location / { try_files $uri @node; }"
      print "    location @node {"
      print "        proxy_pass         http://127.0.0.1:3000;"
      print "        proxy_http_version 1.1;"
      print "        proxy_set_header   Host $host;"
      print "        proxy_set_header   X-Real-IP $remote_addr;"
      print "        proxy_set_header   X-Forwarded-For $proxy_add_x_forwarded_for;"
      print "        proxy_set_header   X-Forwarded-Proto $scheme;"
      print "        proxy_read_timeout 30s;"
      print "    }"
      next
    }
    { print }
  ' "$NGINX_SITE" > "$NGINX_SITE.tmp" && mv "$NGINX_SITE.tmp" "$NGINX_SITE"
  if nginx -t >/dev/null 2>&1; then
    systemctl reload nginx
    log "✓ nginx: '/' → Node (verification-метатеги теперь доходят до краулера)"
  else
    echo "⚠ nginx -t не прошёл после правки '/' — откатываю"
    LATEST_BAK=$(ls -t "$NGINX_SITE".bak.node.* 2>/dev/null | head -1)
    [ -n "$LATEST_BAK" ] && cp "$LATEST_BAK" "$NGINX_SITE"
  fi
fi

# Self-check: print the ACTUAL Content-Type nginx serves for a GLB. Scene Viewer
# (AR) needs 'model/gltf-binary'; anything else (octet-stream) → white screen.
SAMPLE_GLB=$(ls "$APP_DIR/public/models/"*.glb 2>/dev/null | head -1)
if [ -n "$SAMPLE_GLB" ]; then
  CT=$(curl -sk -o /dev/null -w '%{content_type}' -H 'Host: ardesign.by' "https://127.0.0.1/models/$(basename "$SAMPLE_GLB")" 2>/dev/null)
  log "════════════════════════════════════════════════"
  log "ПРОВЕРКА AR (origin): Content-Type для .glb = '${CT:-неизвестно}'"
  if [ "$CT" = "model/gltf-binary" ]; then log "✓ MIME на сервере верный"; else log "✗ MIME на сервере НЕВЕРНЫЙ (нужно model/gltf-binary)"; fi
  # Through Cloudflare with a non-browser UA — this is exactly what Scene Viewer
  # (Google's fetcher) sees. If CF Bot Fight Mode challenges it, the body is an
  # HTML challenge (text/html) or 403/503 → AR white screen.
  PUB=$(curl -s -A "ARDesign-SceneViewer-Probe" -o /dev/null -w '%{content_type}|%{http_code}|%{size_download}' "https://ardesign.by/models/$(basename "$SAMPLE_GLB")?v=6" 2>/dev/null)
  log "ПРОВЕРКА AR (через Cloudflare, как Scene Viewer): ${PUB:-нет ответа}"
  log "  ожидаем: model/gltf-binary|200|<размер>. Если text/html или 403/503 — Cloudflare режет загрузку для AR (Bot Fight Mode)."
  log "════════════════════════════════════════════════"
fi

# Бэкап БД + uploads (идемпотентно: старые серверы получают новый cron с
# бэкапом моделей, а не только БД). Старый скрипт-копию удаляем.
command -v sqlite3 >/dev/null 2>&1 || apt-get install -y sqlite3 >/dev/null 2>&1 || true
touch /etc/default/ardesign-backup
echo "0 3 * * * root set -a; . /etc/default/ardesign-backup; set +a; APP_DIR=$APP_DIR bash $APP_DIR/deploy/backup.sh" > /etc/cron.d/ardesign-backup
rm -f /usr/local/bin/ardesign-backup.sh
log "Бэкап: cron 03:00 → deploy/backup.sh (БД + uploads)"

log "Рестарт сервиса (перечитает свежий dist/index.html)..."
systemctl restart "$SERVICE"
sleep 3

if curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
  log "✓ /api/health отвечает — обновление развёрнуто"
else
  echo "⚠ Сервис не ответил. Логи: journalctl -u $SERVICE -n 50 --no-pager"
  exit 1
fi

# Полный post-deploy smoke — парсит subsystems, показывает что включено
# и что молча off (типичный источник тихих сбоев: TELEGRAM_WEBHOOK_SECRET
# пропал → бот не пересылает заявки, но всё компилируется без ошибок).
if [ -x "$APP_DIR/scripts/post-deploy-smoke.sh" ]; then
  BASE_URL=http://127.0.0.1:3000 bash "$APP_DIR/scripts/post-deploy-smoke.sh" || \
    echo "⚠ Smoke check заметил проблемы (см. выше). Деплой не прерван."
fi
