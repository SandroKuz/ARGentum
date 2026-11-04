#!/usr/bin/env bash
# ================================================================
#  ARdesign — первичная настройка + деплой на чистый Ubuntu VPS
#  Провайдер: cloudvps.by (BeCloud) · OS: Ubuntu 24.04 / 22.04 LTS
#  Запуск: из КОРНЯ склонированного репозитория, от root:
#     sudo bash deploy/setup-hoster-by.sh
#  (имя файла историческое; скрипт провайдер-агностичен)
# ================================================================
set -euo pipefail

DOMAIN="ardesign.by"
APP_USER="ardesign"
APP_DIR="/var/www/ardesign"
NODE_VERSION="22"

# Корень репозитория = родитель каталога этого скрипта
REPO_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
log()  { echo -e "${GREEN}▸ $*${NC}"; }
warn() { echo -e "${YELLOW}⚠  $*${NC}"; }
die()  { echo -e "${RED}✗ $*${NC}"; exit 1; }

[[ $EUID -ne 0 ]] && die "Запустите от root: sudo bash deploy/setup-hoster-by.sh"
[[ -f "$REPO_DIR/server.ts" ]] || die "server.ts не найден в $REPO_DIR — запускайте из корня склонированного репозитория"

log "=== ARdesign setup + deploy ==="
log "Репозиторий: $REPO_DIR | Домен: $DOMAIN | App dir: $APP_DIR"

# ── 1. Система ───────────────────────────────────────────────────
log "Обновление пакетов..."
export DEBIAN_FRONTEND=noninteractive
apt-get update -qq && apt-get upgrade -y -qq

# ── 2. Базовые пакеты ────────────────────────────────────────────
log "Установка базовых пакетов..."
apt-get install -y -qq \
  curl wget git unzip htop rsync \
  ufw fail2ban \
  nginx certbot python3-certbot-nginx \
  build-essential python3 sqlite3

# ── 3. Node.js LTS ───────────────────────────────────────────────
if ! command -v node >/dev/null || [[ "$(node -v 2>/dev/null | cut -dv -f2 | cut -d. -f1)" != "$NODE_VERSION" ]]; then
  log "Установка Node.js $NODE_VERSION LTS..."
  curl -fsSL "https://deb.nodesource.com/setup_${NODE_VERSION}.x" | bash -
  apt-get install -y nodejs
fi
log "Node $(node -v) / npm $(npm -v)"

# ── 4. Пользователь приложения ───────────────────────────────────
log "Пользователь $APP_USER + каталог $APP_DIR..."
id "$APP_USER" &>/dev/null || useradd -m -s /bin/bash "$APP_USER"
mkdir -p "$APP_DIR"

# ── 5. Деплой кода (repo → APP_DIR) ──────────────────────────────
log "Копирование кода в $APP_DIR..."
rsync -a --delete \
  --exclude='.git' --exclude='node_modules' --exclude='dist' \
  --exclude='.env' --exclude='.env.production' \
  --exclude='*.db' --exclude='*.db-*' \
  "$REPO_DIR/" "$APP_DIR/"
chown -R "$APP_USER:$APP_USER" "$APP_DIR"

# ── 6. .env.production (генерируем, если нет) ─────────────────────
ENV_FILE="$APP_DIR/.env.production"
if [[ ! -f "$ENV_FILE" ]]; then
  log "Генерация $ENV_FILE (JWT_SECRET — случайный)..."
  JWT="$(openssl rand -hex 32)"
  INVITE="$(openssl rand -hex 8)"
  cat > "$ENV_FILE" <<EOF
# Сгенерировано setup-скриптом $(date -u +%Y-%m-%dT%H:%M:%SZ)
NODE_ENV=production
PORT=3000
HOST=127.0.0.1
JWT_SECRET=$JWT
ALLOWED_ORIGINS=https://$DOMAIN,https://www.$DOMAIN
APP_URL=https://$DOMAIN
API_URL=https://$DOMAIN

# Закрытая бета: сайт показывает Coming Soon с email-capture.
# СНЯТЬ (CLOSED_BETA=0 или удалить) ТОЛЬКО после подтверждения БелГИЭ на бумаге.
CLOSED_BETA=1
CLOSED_BETA_INVITE_CODE=$INVITE

# ── Заполнить по мере подключения сервисов (можно позже) ──
# BEPAID_SHOP_ID=
# BEPAID_SHOP_KEY=
# R2_BUCKET=
# R2_ACCESS_KEY_ID=
# R2_SECRET_ACCESS_KEY=
# R2_ENDPOINT=
# SMTP_HOST=
# SMTP_USER=
# SMTP_PASS=
# MESHY_API_KEY=
# GEMINI_API_KEY=
# SENTRY_DSN=
EOF
  chown "$APP_USER:$APP_USER" "$ENV_FILE"
  chmod 600 "$ENV_FILE"
  warn "Invite-код закрытой беты: $INVITE  (вход: https://$DOMAIN/?invite=$INVITE)"
else
  log ".env.production уже есть — не трогаю"
fi

# ── 7. Сборка (от имени app-пользователя) ────────────────────────
log "npm ci + build + USDZ (это 2-5 минут)..."
sudo -u "$APP_USER" bash -lc "cd '$APP_DIR' && npm ci --include=dev && npm run build && npm run convert:usdz" \
  || die "Сборка упала — смотрите вывод выше"

# ── 8. UFW ───────────────────────────────────────────────────────
log "Файрвол UFW..."
ufw --force reset >/dev/null
ufw default deny incoming >/dev/null
ufw default allow outgoing >/dev/null
ufw allow ssh >/dev/null
ufw allow 80/tcp >/dev/null
ufw allow 443/tcp >/dev/null
ufw --force enable
ufw status

# ── 9. fail2ban ──────────────────────────────────────────────────
log "fail2ban..."
cat > /etc/fail2ban/jail.local <<'EOF'
[DEFAULT]
bantime  = 3600
findtime = 600
maxretry = 5
[sshd]
enabled = true
EOF
systemctl enable fail2ban >/dev/null && systemctl restart fail2ban

# ── 10. Nginx (HTTP-first; SSL добавит certbot позже) ────────────
log "Nginx (HTTP)..."
mkdir -p /var/www/certbot
cat > /etc/nginx/sites-available/ardesign <<EOF
server {
    listen 80;
    listen [::]:80;
    server_name $DOMAIN www.$DOMAIN;

    location /.well-known/acme-challenge/ { root /var/www/certbot; }

    root $APP_DIR/dist;
    index index.html;

    location ^~ /models/ {
        # Serves BOTH GLB models AND thumbnail JPGs uploaded at runtime to
        # public/models/uploads/. ^~ takes precedence over the SPA «location /»
        # fallback (which has root=dist) so runtime uploads are served
        # immediately — без деплоя. Раньше .jpg-превью попадали в «location /»
        # (root dist) и 404-ились, пока сборка не копировала public→dist.
        # MIME берётся из глобального /etc/nginx/mime.types (jpg→image/jpeg,
        # glb→model/gltf-binary — последний добавляется ниже в этом скрипте +
        # в deploy/update.sh). НЕ объявляем types{} здесь: блок types полностью
        # перекрыл бы глобальный map → jpg отдавался бы octet-stream.
        root $APP_DIR/public;
        try_files \$uri =404;
        expires 30d;
        add_header Cache-Control "public, immutable";
        add_header Access-Control-Allow-Origin "*";
        gzip off;
    }
    location /assets/ { expires 1y; add_header Cache-Control "public, immutable"; gzip_static on; }

    # /api/import/ — долгие операции (catalog-парсинг 25 страниц): 120с.
    location /api/import/ {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Host \$host;
        proxy_set_header   X-Real-IP \$remote_addr;
        proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto \$scheme;
        proxy_read_timeout 120s;
        proxy_buffering    off;
        client_max_body_size 64m;
    }

    location /api/ {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Upgrade \$http_upgrade;
        proxy_set_header   Connection 'upgrade';
        proxy_set_header   Host \$host;
        proxy_set_header   X-Real-IP \$remote_addr;
        proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto \$scheme;
        proxy_read_timeout 30s;
        proxy_buffering    off;
        client_max_body_size 64m;
    }
    location /ws { proxy_pass http://127.0.0.1:3000; proxy_http_version 1.1; proxy_set_header Upgrade \$http_upgrade; proxy_set_header Connection "upgrade"; proxy_set_header Host \$host; }

    # HTML-маршруты → Node (НЕ статический index.html). Иначе серверная
    # SEO-инъекция (verification-метатеги, per-product мета/JSON-LD,
    # CLOSED_BETA заглушка) обходится nginx'ом — краулер видит голый
    # dist/index.html без метатегов. Реальные файлы (assets, models, og)
    # обслуживают свои location выше; всё остальное проксируется в Node.
    location / { try_files \$uri @node; }
    location @node {
        proxy_pass         http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header   Host \$host;
        proxy_set_header   X-Real-IP \$remote_addr;
        proxy_set_header   X-Forwarded-For \$proxy_add_x_forwarded_for;
        proxy_set_header   X-Forwarded-Proto \$scheme;
        proxy_read_timeout 30s;
    }
    location ~ /\. { deny all; }

    gzip on; gzip_vary on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;
    client_max_body_size 64m;
    access_log /var/log/nginx/ardesign-access.log;
    error_log  /var/log/nginx/ardesign-error.log;
}
EOF
ln -sf /etc/nginx/sites-available/ardesign /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
# GLB MIME в глобальный mime.types — нужно для AR (Scene Viewer) И для нашего
# location ^~ /models/ (он наследует глобальный map). Без этого .glb отдаётся
# как octet-stream → белый экран в AR.
if [ -f /etc/nginx/mime.types ] && ! grep -q 'model/gltf-binary' /etc/nginx/mime.types; then
  sed -i '/^}/i\    model/gltf-binary                glb;\n    model/gltf+json                 gltf;\n    model/vnd.usdz+zip                usdz;' /etc/nginx/mime.types
fi
nginx -t && systemctl reload nginx

# ── 11. systemd-сервис ───────────────────────────────────────────
log "systemd-сервис ardesign..."
TSX_BIN="$APP_DIR/node_modules/.bin/tsx"
[[ -x "$TSX_BIN" ]] || die "tsx не найден ($TSX_BIN) — npm ci с devDeps не отработал"
cat > /etc/systemd/system/ardesign.service <<EOF
[Unit]
Description=ARdesign Node.js
After=network.target

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR
ExecStart=$TSX_BIN server.ts
Restart=always
RestartSec=5
EnvironmentFile=$APP_DIR/.env.production
StandardOutput=journal
StandardError=journal
SyslogIdentifier=ardesign
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=$APP_DIR
# HOME внутрь APP_DIR: Playwright/Chromium пишут профиль и кеш в \$HOME/.cache.
# Под ProtectSystem=strict только APP_DIR writable, поэтому /home/ardesign
# read-only → Chromium не запускался («playwright returned null»). Теперь
# браузер ставится в APP_DIR/.cache/ms-playwright и стартует под hardening.
Environment=HOME=$APP_DIR
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
EOF
systemctl daemon-reload
systemctl enable ardesign
systemctl restart ardesign
sleep 3

# ── 12. Логротация + бэкап SQLite ────────────────────────────────
cat > /etc/logrotate.d/ardesign <<'EOF'
/var/log/nginx/ardesign-*.log {
    daily missingok rotate 30 compress delaycompress notifempty sharedscripts
    postrotate [ -f /var/run/nginx.pid ] && kill -USR1 $(cat /var/run/nginx.pid); endscript
}
EOF
# Бэкап БД + загруженных моделей (deploy/backup.sh — версионируется в репо).
# Раньше копировалась только БД и на тот же сервер → модели терялись вместе
# с сервером. Off-site: задайте BACKUP_RCLONE_REMOTE в /etc/default/ardesign-backup.
mkdir -p /var/backups/ardesign
command -v sqlite3 >/dev/null 2>&1 || apt-get install -y sqlite3
touch /etc/default/ardesign-backup
echo "0 3 * * * root set -a; . /etc/default/ardesign-backup; set +a; APP_DIR=$APP_DIR bash $APP_DIR/deploy/backup.sh" > /etc/cron.d/ardesign-backup

# ── 13. Smoke ────────────────────────────────────────────────────
log "Проверка сервиса..."
if curl -fsS http://127.0.0.1:3000/api/health >/dev/null 2>&1; then
  log "✓ /api/health отвечает — Node-сервис жив"
else
  warn "Сервис не ответил на /api/health. Логи: journalctl -u ardesign -n 50 --no-pager"
fi

echo ""
log "=== Готово (HTTP). Дальше: ==="
echo "  1. Прописать DNS A-записи $DOMAIN, www, api → $(curl -s ifconfig.me 2>/dev/null || echo 'IP_СЕРВЕРА')"
echo "  2. Дождаться propagation (dig +short $DOMAIN должен вернуть IP сервера)"
echo "  3. Выпустить TLS:"
echo "       certbot --nginx -d $DOMAIN -d www.$DOMAIN --non-interactive --agree-tos -m admin@$DOMAIN --redirect"
echo "       echo \"0 12 * * * root certbot renew --quiet --post-hook 'systemctl reload nginx'\" > /etc/cron.d/certbot-renew"
echo "  4. Проверить: curl -I https://$DOMAIN  и  curl https://$DOMAIN/api/health"
echo "  5. Статус: systemctl status ardesign --no-pager"
echo ""
warn "CLOSED_BETA=1 → сайт показывает Coming Soon. Снять ТОЛЬКО после БелГИЭ."
