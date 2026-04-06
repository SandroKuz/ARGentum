#!/usr/bin/env bash
# ARdesign.by — Production deploy script
# Usage: ./deploy/deploy.sh [--skip-build]
set -euo pipefail

APP_DIR=/var/www/ardesign
SERVICE=ardesign

echo "=== ARdesign.by Deploy ==="

if [[ "${1:-}" != "--skip-build" ]]; then
  echo "▸ Installing deps..."
  npm ci --production=false

  echo "▸ Type check..."
  npx tsc --noEmit

  echo "▸ Building..."
  npm run build
fi

echo "▸ Copying dist..."
sudo rsync -a --delete dist/ $APP_DIR/dist/

echo "▸ Restarting service..."
sudo systemctl restart $SERVICE

echo "▸ Health check..."
sleep 2
curl -sf http://localhost:3000/api/quota > /dev/null && echo "✅ API OK" || echo "❌ API failed"

echo "=== Done ==="
