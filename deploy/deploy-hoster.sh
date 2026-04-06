#!/usr/bin/env bash
# ================================================================
#  ARdesign.by — Деплой новой версии на hoster.by
#  Запуск локально: bash deploy/deploy-hoster.sh
#  Или с сервера:   bash deploy/deploy-hoster.sh --on-server
# ================================================================
set -euo pipefail

SERVER="ardesign@ardesign.by"
APP_DIR="/var/www/ardesign"
SERVICE="ardesign"
ON_SERVER=false
[[ "${1:-}" == "--on-server" ]] && ON_SERVER=true

log() { echo "▸ $*"; }

if ! $ON_SERVER; then
  # ── Запуск с ЛОКАЛЬНОЙ машины ─────────────────────────────────
  log "Локальная сборка + push на сервер..."

  log "TypeScript check..."
  npx tsc --noEmit

  log "Build..."
  npm run build

  log "Monitor (quality gate)..."
  bash scripts/monitor.sh

  log "Sync dist/ → сервер..."
  rsync -az --delete --progress \
    dist/               "$SERVER:$APP_DIR/dist/" \
    public/models/      "$SERVER:$APP_DIR/public/models/" \
    server.ts           "$SERVER:$APP_DIR/" \
    package.json        "$SERVER:$APP_DIR/" \
    package-lock.json   "$SERVER:$APP_DIR/"

  log "Restart сервиса на сервере..."
  ssh "$SERVER" "cd $APP_DIR && npm ci --omit=dev && sudo systemctl restart $SERVICE"

  log "Health check..."
  sleep 3
  curl -sf "https://ardesign.by/api/quota" > /dev/null \
    && echo "✅ API OK" || echo "❌ API не отвечает"

  echo ""
  echo "✅ Деплой завершён → https://ardesign.by"
else
  # ── Запуск ПРЯМО НА СЕРВЕРЕ ───────────────────────────────────
  cd "$APP_DIR"
  log "npm ci..."
  npm ci --omit=dev
  log "Restart..."
  sudo systemctl restart "$SERVICE"
  sleep 2
  systemctl is-active "$SERVICE" && echo "✅ Сервис запущен" || echo "❌ Ошибка сервиса"
fi
