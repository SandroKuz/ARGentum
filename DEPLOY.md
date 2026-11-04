# ARdesign — Деплой на cloudvps.by (BeCloud)

> Провайдер: **cloudvps.by (BeCloud)** · Ubuntu 22.04/24.04 · Node 22 LTS · Nginx · systemd
> *Имена скриптов `setup-hoster-by.sh` / `deploy-hoster.sh` — legacy от первоначального плана hoster.by; функционал актуален для cloudvps.by.*

---

## 1. Первый деплой (один раз)

```bash
# 1. Клонировать репозиторий
git clone https://github.com/SandroKuz/ARGentum.git /var/www/ardesign
cd /var/www/ardesign

# 2. Запустить скрипт настройки (ставит Node, Nginx, pm2, создаёт юзера ardesign)
sudo bash deploy/setup-hoster-by.sh

# 3. Заполнить переменные окружения
cp .env.example .env
nano .env   # заполните JWT_SECRET, API-ключи (см. раздел ниже)

# 4. Создать базу данных и залить демо-данные
mkdir -p data
npm run seed

# 5. Собрать фронтенд
npm run build

# 6. Запустить сервис
sudo systemctl enable ardesign
sudo systemctl start ardesign
sudo systemctl status ardesign
```

---

## 2. Обновление (каждый деплой)

```bash
cd /var/www/ardesign
git pull origin main
npm ci --omit=dev
npm run build
sudo systemctl restart ardesign
```

Или одной командой:
```bash
bash deploy/deploy-hoster.sh
```

---

## 3. Переменные окружения (.env)

| Переменная | Обязательная | Где взять |
|---|---|---|
| `JWT_SECRET` | ✅ | `node -e "console.log(require('crypto').randomBytes(64).toString('hex'))"` |
| `NODE_ENV` | ✅ | `production` |
| `APP_URL` | ✅ | `https://ardesign.by` |
| `GEMINI_API_KEY` | ✅ для AI | [aistudio.google.com](https://aistudio.google.com) → Get API key (бесплатно) |
| `MESHY_API_KEY` | ✅ для 3D | [meshy.ai](https://meshy.ai) → Dashboard → API Keys (100 моделей/мес бесплатно) |
| `R2_ACCOUNT_ID` | ✅ для загрузки | Cloudflare Dashboard → R2 |
| `R2_ACCESS_KEY_ID` | ✅ | Cloudflare → R2 → Manage API Tokens |
| `R2_SECRET_ACCESS_KEY` | ✅ | То же |
| `R2_BUCKET` | ✅ | `ardesign-models` |
| `R2_PUBLIC_URL` | ✅ | `https://pub-xxxx.r2.dev` (после включения Public Access) |
| `BEPAID_SHOP_ID` | Для оплаты | [bepaid.by](https://bepaid.by) → Личный кабинет |
| `BEPAID_SHOP_KEY` | Для оплаты | То же |
| `VAPID_PUBLIC_KEY` | Для push | `npx web-push generate-vapid-keys` |
| `VAPID_PRIVATE_KEY` | Для push | То же |
| `VAPID_EMAIL` | Для push | `mailto:admin@ardesign.by` |
| `VITE_METRICA_ID` | Для аналитики | [metrika.yandex.ru](https://metrika.yandex.ru) → Счётчик |
| `SMTP_HOST` | Для email | Ваш SMTP-провайдер (необязательно) |

**Минимальный .env для запуска:**
```bash
JWT_SECRET=<64-символьный-hex>
NODE_ENV=production
APP_URL=https://ardesign.by
PORT=3000
```

---

## 4. Nginx конфигурация

```nginx
# /etc/nginx/sites-available/ardesign
server {
    listen 80;
    server_name ardesign.by www.ardesign.by;
    return 301 https://$host$request_uri;
}

server {
    listen 443 ssl http2;
    server_name ardesign.by www.ardesign.by;

    ssl_certificate     /etc/letsencrypt/live/ardesign.by/fullchain.pem;
    ssl_certificate_key /etc/letsencrypt/live/ardesign.by/privkey.pem;
    ssl_protocols       TLSv1.2 TLSv1.3;
    ssl_ciphers         HIGH:!aNULL:!MD5;

    # GLB/3D files — aggressive caching
    location ~* \.(glb|gltf|bin)$ {
        proxy_pass http://127.0.0.1:3000;
        proxy_cache_valid 200 7d;
        add_header Cache-Control "public, max-age=604800, immutable";
    }

    # Static assets — long cache
    location ~* \.(js|css|woff2|png|svg|ico|webmanifest)$ {
        proxy_pass http://127.0.0.1:3000;
        add_header Cache-Control "public, max-age=31536000, immutable";
    }

    # API + app
    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
        client_max_body_size 20m;
    }
}
```

```bash
sudo ln -s /etc/nginx/sites-available/ardesign /etc/nginx/sites-enabled/
sudo certbot --nginx -d ardesign.by -d www.ardesign.by
sudo nginx -t && sudo systemctl reload nginx
```

---

## 5. systemd сервис

```ini
# /etc/systemd/system/ardesign.service
[Unit]
Description=ARdesign Web App
After=network.target

[Service]
Type=simple
User=ardesign
WorkingDirectory=/var/www/ardesign
ExecStart=/usr/bin/node --max-old-space-size=512 -r dotenv/config /var/www/ardesign/server.js
Restart=on-failure
RestartSec=5
StandardOutput=journal
StandardError=journal
Environment=NODE_ENV=production

[Install]
WantedBy=multi-user.target
```

```bash
sudo systemctl daemon-reload
sudo systemctl enable ardesign
sudo systemctl start ardesign
# Просмотр логов:
journalctl -u ardesign -f
```

---

## 6. Разработка локально

```bash
# Клонировать + установить зависимости
git clone https://github.com/SandroKuz/ARGentum.git
cd ARGentum
npm install

# Создать .env (минимум)
echo "JWT_SECRET=$(node -e \"console.log(require('crypto').randomBytes(64).toString('hex'))\")" > .env
echo "NODE_ENV=development" >> .env

# Залить демо-данные (после первого старта сервера)
npm run server &    # стартует backend на :3000 (создаст data/ardesign.db)
sleep 3
npm run seed        # заливает 8 демо-продуктов

# Запустить всё сразу
npm run dev         # backend :3000 + frontend Vite :5173 одновременно
```

**Открыть:** http://localhost:5173

---

## 7. Часто встречающиеся ошибки

| Ошибка | Причина | Решение |
|---|---|---|
| `API error: 503 — 3D генерация не настроена` | `MESHY_API_KEY` не задан | Добавить в .env или использовать ручную загрузку GLB |
| `API error: 503 — Загрузка не настроена` | R2 ключи не заданы | Добавить R2_* в .env |
| `API error: 401 Unauthorized` | JWT_SECRET не задан или истёк токен | Задать JWT_SECRET, перезайти |
| Пустой каталог | БД пустая | `npm run seed` |
| AR не запускается на ПК | WebXR только мобильный | Открыть на телефоне или использовать QR |
| `EADDRINUSE :3000` | Порт занят | `lsof -i :3000` → `kill -9 PID` |

---

## 8. Мониторинг

```bash
# Быстрый health check
bash scripts/health-check.sh

# Качество кода
bash scripts/monitor.sh

# Безопасность
npm run scan:security
```

---

## 9. Бэкап и восстановление (БД + 3D-модели)

`deploy/backup.sh` ставится в cron (03:00) скриптами `setup-hoster-by.sh` и
`update.sh`. Каждую ночь: онлайн-снимок SQLite + архив `public/models/uploads`
(модели и фото продавцов), хранение 14 дней в `/var/backups/ardesign/`.

> Урок 2026: прежний бэкап копировал только БД и на тот же сервер — при
> остановке сервера загруженные модели пропали. **Держите копию вне сервера.**

```bash
# Ручной запуск + проверка
sudo bash /var/www/ardesign/deploy/backup.sh && tail -3 /var/log/ardesign-backup.log

# Забрать бэкапы к себе (раз в неделю минимум)
scp -r root@<IP>:/var/backups/ardesign ./ardesign-backups

# Авто-копия вне сервера: установить rclone, настроить remote и указать его
echo 'BACKUP_RCLONE_REMOTE=myremote:ardesign-backups' | sudo tee /etc/default/ardesign-backup
```

### Восстановление из бэкапа

```bash
sudo systemctl stop ardesign
cd /var/www/ardesign
gunzip -c /var/backups/ardesign/db_YYYYMMDD_HHMM.sqlite.gz > database.db
rm -f database.db-wal database.db-shm
tar -xzf /var/backups/ardesign/uploads_YYYYMMDD_HHMM.tar.gz -C public/models
chown -R ardesign:ardesign database.db public/models/uploads
sudo systemctl start ardesign && curl -s localhost:3000/api/health
```

### Перенос со старого сервера (если он ещё доступен)

```bash
# на СТАРОМ сервере
sudo bash /var/www/ardesign/deploy/backup.sh     # или вручную:
#   sqlite3 /var/www/ardesign/database.db ".backup /root/db.sqlite"
#   tar -czf /root/uploads.tar.gz -C /var/www/ardesign/public/models uploads
# затем scp на новый сервер и шаги «Восстановление» выше
```
