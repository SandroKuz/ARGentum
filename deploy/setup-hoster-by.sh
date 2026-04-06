#!/usr/bin/env bash
# ================================================================
#  ARdesign.by — Первоначальная настройка сервера hoster.by
#  OS: Ubuntu 22.04 LTS / Ubuntu 24.04 LTS
#  Запуск: sudo bash setup-hoster-by.sh
# ================================================================
set -euo pipefail

DOMAIN="ardesign.by"
APP_USER="ardesign"
APP_DIR="/var/www/ardesign"
NODE_VERSION="22"

RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; NC='\033[0m'
log()  { echo -e "${GREEN}▸ $*${NC}"; }
warn() { echo -e "${YELLOW}⚠  $*${NC}"; }
die()  { echo -e "${RED}✗ $*${NC}"; exit 1; }

[[ $EUID -ne 0 ]] && die "Запустите от root: sudo bash $0"

log "=== ARdesign.by Setup для hoster.by ==="
log "Домен: $DOMAIN | Директория: $APP_DIR"

# ── 1. Обновление системы ────────────────────────────────────────
log "Обновление пакетов..."
apt-get update -qq && apt-get upgrade -y -qq

# ── 2. Базовые инструменты ───────────────────────────────────────
log "Установка базовых пакетов..."
apt-get install -y -qq \
  curl wget git unzip htop \
  ufw fail2ban \
  nginx certbot python3-certbot-nginx \
  build-essential

# ── 3. Node.js LTS ───────────────────────────────────────────────
log "Установка Node.js $NODE_VERSION LTS..."
curl -fsSL https://deb.nodesource.com/setup_${NODE_VERSION}.x | bash -
apt-get install -y nodejs
node --version && npm --version

# ── 4. Пользователь приложения ───────────────────────────────────
log "Создание пользователя $APP_USER..."
id "$APP_USER" &>/dev/null || useradd -m -s /bin/bash "$APP_USER"
mkdir -p "$APP_DIR"
chown "$APP_USER:$APP_USER" "$APP_DIR"

# ── 5. Firewall (UFW) ────────────────────────────────────────────
log "Настройка UFW..."
ufw --force reset
ufw default deny incoming
ufw default allow outgoing
ufw allow ssh
ufw allow 80/tcp
ufw allow 443/tcp
ufw --force enable
ufw status

# ── 6. Fail2ban ──────────────────────────────────────────────────
log "Настройка fail2ban..."
cat > /etc/fail2ban/jail.local <<'EOF'
[DEFAULT]
bantime  = 3600
findtime = 600
maxretry = 5

[sshd]
enabled = true

[nginx-http-auth]
enabled = true

[nginx-limit-req]
enabled  = true
filter   = nginx-limit-req
logpath  = /var/log/nginx/error.log
maxretry = 10
EOF
systemctl enable fail2ban && systemctl restart fail2ban

# ── 7. Nginx конфигурация ────────────────────────────────────────
log "Настройка nginx..."
cat > /etc/nginx/sites-available/ardesign <<EOF
server {
    listen 80;
    server_name $DOMAIN www.$DOMAIN;
    location /.well-known/acme-challenge/ { root /var/www/certbot; }
    location / { return 301 https://\$host\$request_uri; }
}

server {
    listen 443 ssl http2;
    server_name $DOMAIN www.$DOMAIN;

    ssl_certificate     /etc/letsencrypt/live/$DOMAIN/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/$DOMAIN/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         ECDHE-ECDSA-AES128-GCM-SHA256:ECDHE-RSA-AES128-GCM-SHA256:ECDHE-ECDSA-AES256-GCM-SHA384:ECDHE-RSA-AES256-GCM-SHA384;
    ssl_session_cache   shared:SSL:10m;
    ssl_session_timeout 1d;
    ssl_stapling        on;
    ssl_stapling_verify on;

    add_header Strict-Transport-Security "max-age=31536000; includeSubDomains; preload" always;
    add_header X-Frame-Options DENY always;
    add_header X-Content-Type-Options nosniff always;
    add_header Referrer-Policy "strict-origin-when-cross-origin" always;

    root $APP_DIR/dist;
    index index.html;

    # GLB/GLTF модели — долгий кэш
    location ~* \.(glb|gltf|usdz)$ {
        root $APP_DIR/public;
        expires 30d;
        add_header Cache-Control "public, immutable";
        add_header Access-Control-Allow-Origin "*";
        gzip off; # бинарные файлы не сжимаем
    }

    # Статика — долгий кэш
    location /assets/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
        gzip_static on;
    }

    # security.txt
    location /.well-known/security.txt { alias $APP_DIR/public/security.txt; }

    # API → Node.js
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
        client_max_body_size 20m;
    }

    # SPA
    location / {
        try_files \$uri \$uri/ /index.html;
        expires -1;
        add_header Cache-Control "no-store";
    }

    location ~ /\. { deny all; }

    gzip on;
    gzip_vary on;
    gzip_types text/plain text/css application/json application/javascript text/xml application/xml image/svg+xml;
    client_max_body_size 20m;
    access_log /var/log/nginx/ardesign-access.log;
    error_log  /var/log/nginx/ardesign-error.log;
}
EOF

ln -sf /etc/nginx/sites-available/ardesign /etc/nginx/sites-enabled/
rm -f /etc/nginx/sites-enabled/default
nginx -t && systemctl reload nginx

# ── 8. SSL Let's Encrypt ─────────────────────────────────────────
log "Получение SSL-сертификата..."
mkdir -p /var/www/certbot
warn "Убедитесь что DNS A-запись $DOMAIN → $(curl -s ifconfig.me) настроена!"
read -rp "Нажмите Enter после настройки DNS, Ctrl+C для отмены..."
certbot --nginx -d "$DOMAIN" -d "www.$DOMAIN" \
  --non-interactive --agree-tos \
  --email "admin@$DOMAIN" \
  --redirect

# Автообновление
echo "0 12 * * * root certbot renew --quiet --post-hook 'systemctl reload nginx'" \
  > /etc/cron.d/certbot-renew

# ── 9. Systemd сервис ────────────────────────────────────────────
log "Настройка systemd-сервиса..."
cat > /etc/systemd/system/ardesign.service <<EOF
[Unit]
Description=ARdesign.by Node.js
After=network.target

[Service]
Type=simple
User=$APP_USER
WorkingDirectory=$APP_DIR
ExecStart=/usr/bin/node --import tsx $APP_DIR/server.ts
Restart=always
RestartSec=5
Environment=NODE_ENV=production
EnvironmentFile=$APP_DIR/.env
StandardOutput=journal
StandardError=journal
SyslogIdentifier=ardesign
NoNewPrivileges=true
PrivateTmp=true
ProtectSystem=strict
ReadWritePaths=$APP_DIR
LimitNOFILE=65536

[Install]
WantedBy=multi-user.target
EOF

systemctl daemon-reload
systemctl enable ardesign

# ── 10. Логротация ───────────────────────────────────────────────
cat > /etc/logrotate.d/ardesign <<'EOF'
/var/log/nginx/ardesign-*.log {
    daily
    missingok
    rotate 30
    compress
    delaycompress
    notifempty
    sharedscripts
    postrotate
        [ -f /var/run/nginx.pid ] && kill -USR1 $(cat /var/run/nginx.pid)
    endscript
}
EOF

# ── 11. Резервные копии БД ───────────────────────────────────────
log "Настройка бэкапов SQLite..."
mkdir -p /var/backups/ardesign
cat > /usr/local/bin/ardesign-backup.sh <<EOF
#!/bin/bash
BACKUP_DIR=/var/backups/ardesign
DB_FILE=$APP_DIR/database.db
DATE=\$(date +%Y%m%d_%H%M)
sqlite3 "\$DB_FILE" ".backup '\$BACKUP_DIR/db_\$DATE.sqlite'"
find "\$BACKUP_DIR" -name "*.sqlite" -mtime +30 -delete
echo "[\$DATE] Backup OK: \$BACKUP_DIR/db_\$DATE.sqlite" >> /var/log/ardesign-backup.log
EOF
chmod +x /usr/local/bin/ardesign-backup.sh
echo "0 3 * * * root /usr/local/bin/ardesign-backup.sh" > /etc/cron.d/ardesign-backup

log "=== Настройка завершена ==="
echo ""
echo "Следующие шаги:"
echo "  1. Скопируйте файлы: scp -r ./dist $APP_USER@$DOMAIN:$APP_DIR/"
echo "  2. Создайте .env: cp .env.example $APP_DIR/.env && nano $APP_DIR/.env"
echo "  3. Запустите сервис: systemctl start ardesign"
echo "  4. Проверьте: systemctl status ardesign"
echo "  5. Откройте: https://$DOMAIN"
