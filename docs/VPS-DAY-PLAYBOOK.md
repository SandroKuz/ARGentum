# VPS-Day Playbook — день когда покупаешь VPS

> **Провайдер: cloudvps.by** (облачный VPS на дата-центре **BeCloud**, РБ).
> hoster.by отпал — cloudvps по комплаенсу даже лучше: BeCloud = national-grade
> РБ ЦОД Tier III+, закрывает закон 1019/2024 (PII на территории РБ). См.
> анализ провайдера ниже.
> **Тип:** это ОБЛАЧНЫЙ VPS (KVM-виртуалка на облачной платформе), не «кусок
> одной коробки». Плюсы: resize на лету (под scaling-триггеры), снапшоты,
> обычно выше аптайм. Для деплоя разницы НОЛЬ — тот же Ubuntu + root + SSH.
> ⚠️ «Облачный» ≠ авто-HA: это всё равно один инстанс, если не доплатил за
> отказоустойчивость. Реальные плюсы — resize + снапшоты + гибкий биллинг.
> **Когда читать**: за 30 минут до покупки. Распечатать или открыть на 2-м экране.
> **Цель**: за 90 минут от «купил» до «ardesign.by показывает Coming Soon с email capture».
> **Premortem context**: закрывает Risk #1 (VPS procrastination — most common solo-founder failure).
> **Companion**: `deploy/setup-hoster-by.sh` (главный скрипт — Ubuntu-агностичен, имя историческое, пойдёт на любом Ubuntu+root), `docs/DEPLOY-RUNBOOK.md` (полный 11-step), `docs/legal/BANK-APPLICATION-PACK.md` (параллельно идут).

## Контроль-панель (ISPmanager / FastPanel)?

**НЕ брать. Чистый Ubuntu без панелей.** ISPmanager/FastPanel — для shared/LAMP/PHP-хостинга (домены, почта, MySQL, FTP через GUI). Наш стек — один Node-app + SQLite + git+systemd+nginx; всё, что делает панель, уже автоматизировано `setup-hoster-by.sh`. Панель = +attack surface (root-веб-сервис на сервере с ПД, регулярные CVE), конфликт с нашим nginx-конфигом, config drift вне git. Польза ≈ 0.
Вместо панели (бесплатно, по делу): **Cloudflare-прокси** (DDoS+CDN+скрытие IP) · **UptimeRobot/BetterStack** (пинг `/api/health`, алерт в Telegram) · **снапшоты cloudvps** (если в тарифе).

## Anti-procrastination rule

**НЕ полировать код перед покупкой VPS.** Покупка VPS = триггер начала regulatory clock (БелГИЭ T-90). Каждый день промедления = 1 день launch slip.

Если есть пункты «надо доделать» — делать ПОСЛЕ provisioning, не до. Code on localhost ≠ launch progress.

## Pre-flight checklist (5 min)

- [ ] Открыт `claude/continue-session-E1ypC` или новая сессия Claude Code
- [ ] Под рукой: телефон с +375-номером (для SMS-подтверждения)
- [ ] Под рукой: банковская карта (можно personal на этапе VPS — миграция на business card после открытия счёта ООО). Промокод **VPSON** (бесплатный перенос + 1 мес в подарок)
- [ ] Открыт конфигуратор cloudvps.by → VPS
- [ ] Открыта эта инструкция

## Step 0 — Проверить ДО оплаты (cloudvps.by, ты из РБ — сайт откроется)

1. **Точная цена** конфигурации 4 vCPU / 8 GB / 100 GB NVMe в конфигураторе (ориентир 50–120 BYN/мес — вероятно дешевле hoster.by 250).
2. **Ubuntu 24.04 LTS** в образах (если только 22.04 — скрипт тоже сработает, но 24.04 предпочтительно).
3. **Выделенный IPv4** в комплекте (нужен для домена + TLS).
4. **Снапшоты/бэкап** — есть ли авто-снапшоты, входят в цену или доплата.
5. **DDoS-защита** на канале (или закрываем Cloudflare-прокси).
6. **Закрывающие документы на ООО «АйСоур»** (счёт + акт) — для бухгалтерии и «белого» расхода под банк-комплаенс (premortem #6).

Если пункты 1–3 ок — берём.

## Step 1 — Купить VPS (10 min)

**Конфигуратор cloudvps.by** — собрать ровно:

| Параметр | Min | Recommended |
|---|---|---|
| CPU | 2 vCPU | 4 vCPU |
| RAM | 4 GB | 8 GB |
| Диск | 60 GB NVMe | 100 GB NVMe |
| Bandwidth | — | до 3 Гбит/с, 5 ТБ трафика (с запасом) |
| OS | Ubuntu 22.04 LTS | **Ubuntu 24.04 LTS** |
| Location | BeCloud, РБ (1019/2024) | BeCloud, РБ |
| Цена | ~50 BYN/мес `[уточнить]` | ~80–120 BYN/мес `[уточнить]` |

Промокод **VPSON** при заказе (бесплатный перенос + 1 мес в подарок).

**ВАЖНО**: выбрать **Ubuntu 24.04 LTS** (не Debian/CentOS — `setup-hoster-by.sh` под Ubuntu).
**ВАЖНО**: дата-центр должен быть **BeCloud / РБ** (не РФ/EU) — закон 1019/2024 требует PII residency. У cloudvps это BeCloud по умолчанию ✓.

После оплаты/деплоя инстанса получишь:
- IP-адрес сервера (например `45.84.221.X`)
- Пароль root (или сразу загруженный SSH-ключ — у облачных часто есть опция указать ключ при создании)
- SSH порт (обычно 22)

## Step 2 — Привязать домен ardesign.by (5 min)

В кабинете регистратора домена ardesign.by → DNS:

Заменить **A-записи** на IP нового VPS:

```
@           A    45.84.221.X     TTL 300
www         A    45.84.221.X     TTL 300
api         A    45.84.221.X     TTL 300
```

Делать у того регистратора, где куплен домен. TTL 300 для быстрого propagation сегодня; потом увеличить до 3600. Если решишь ставить Cloudflare-прокси — A-записи прописываются в Cloudflare, а у регистратора меняются NS на cloudflare'овские (это отдельный шаг, можно после запуска).

**Не ждать DNS propagation** — следующие шаги делаются по IP.

## Step 3 — Первичный SSH-доступ + создание sudo-user (10 min)

С твоей dev-машины (Linux):

```bash
# Заменить IP на свой
VPS_IP=45.84.221.X
ssh root@$VPS_IP   # ввести пароль из письма cloudvps (или сразу зайдёт по SSH-ключу, если указал ключ при создании инстанса)
```

После входа — **сразу сменить пароль root**:

```bash
passwd
# ввести длинный новый пароль (24+ символа) — сохранить в password manager
```

Создать non-root sudo пользователя `sandro`:

```bash
adduser sandro
# при запросе пароля — ввести другой длинный пароль
usermod -aG sudo sandro
```

Скопировать SSH-ключ с твоей dev-машины (открыть второй терминал на dev):

```bash
# на dev-машине:
ssh-copy-id -i ~/.ssh/id_ed25519.pub sandro@45.84.221.X
# (если id_ed25519 нет → ssh-keygen -t ed25519 сначала)
```

Проверить вход без пароля:

```bash
ssh sandro@45.84.221.X
# должно зайти без пароля
```

Запретить root-вход + парольный вход (на сервере, под `sandro`):

```bash
sudo sed -i 's/^#*PermitRootLogin .*/PermitRootLogin no/' /etc/ssh/sshd_config
sudo sed -i 's/^#*PasswordAuthentication .*/PasswordAuthentication no/' /etc/ssh/sshd_config
sudo systemctl restart ssh
```

⚠️ **Важно**: ПЕРЕД отключением парольного входа убедись что SSH-ключ работает — потеряешь доступ к серверу иначе.

## Step 4 — Запустить setup-hoster-by.sh (15 min)

На VPS (под `sandro`):

```bash
# Клонировать репозиторий — public branch
git clone https://github.com/SandroKuz/ARGentum.git
cd ARGentum
git checkout claude/continue-session-E1ypC

# Запустить главный setup-скрипт
sudo bash deploy/setup-hoster-by.sh
```

Скрипт автоматически:
- Обновит систему (`apt update && apt upgrade`)
- Установит Node 22, nginx, certbot, ufw, fail2ban
- Создаст app-user `ardesign` + директорию `/var/www/ardesign`
- Скопирует туда код
- Установит npm зависимости
- Соберёт фронт `npm run build`
- Сконвертирует USDZ `npm run convert:usdz`
- Настроит systemd unit `ardesign.service`
- Настроит nginx с reverse proxy на :3000
- Откроет порты 80/443 в ufw

Время выполнения: 10-15 минут (зависит от скорости сервера).

## Step 5 — Заполнить .env.production (10 min)

```bash
cd /var/www/ardesign
sudo cp .env.production.example .env.production
sudo nano .env.production
```

**ОБЯЗАТЕЛЬНО заполнить** (без них сервер не стартует в `NODE_ENV=production`):

```bash
NODE_ENV=production
PORT=3000
HOST=127.0.0.1

# Generate с твоей dev-машины:
#   openssl rand -hex 32
JWT_SECRET=<вставить-результат>

ALLOWED_ORIGINS=https://ardesign.by,https://www.ardesign.by
APP_URL=https://ardesign.by
API_URL=https://ardesign.by

# Включить closed-beta до получения БелГИЭ confirmation
# (см. premortem Risk #7 — public launch только после БелГИЭ paper)
CLOSED_BETA=1
```

**Опционально** (но рекомендуется к Day 0):

```bash
# Sentry — error tracking (sentry.io → создать project)
SENTRY_DSN=https://...@o.../...
VITE_SENTRY_DSN=https://...@o.../...

# Yandex.Metrica (после consent gate)
VITE_METRICA_ID=12345678

# Cookie security
COOKIE_SECURE=1
```

**Оставить пустым** на Day 0, заполнить когда сервисы открыты:

```bash
# BePaid — заполнится после merchant approval (8-12 weeks)
BEPAID_SHOP_ID=
BEPAID_SHOP_KEY=

# Cloudflare R2 — заполнить когда нужен seller upload (week 2-3)
R2_BUCKET=
R2_ACCESS_KEY_ID=
R2_SECRET_ACCESS_KEY=
R2_ENDPOINT=

# SMTP — заполнить когда email-кампания нужна
SMTP_HOST=
SMTP_USER=
SMTP_PASS=

# Meshy AI — основной API key
MESHY_API_KEY=

# Gemini — для AI-designer
GEMINI_API_KEY=
```

Сохранить (`Ctrl+O`, `Enter`, `Ctrl+X`), выставить permissions:

```bash
sudo chown ardesign:ardesign /var/www/ardesign/.env.production
sudo chmod 600 /var/www/ardesign/.env.production
```

## Step 6 — Запустить + получить TLS-сертификат (10 min)

```bash
sudo systemctl enable ardesign
sudo systemctl start ardesign
sudo systemctl status ardesign  # должен быть active (running)
```

Получить Let's Encrypt cert:

```bash
sudo certbot --nginx -d ardesign.by -d www.ardesign.by --email admin@ardesign.by --agree-tos --no-eff-email
```

Certbot спросит про redirect HTTP→HTTPS — выбрать **2** (forced redirect).

Проверить:

```bash
curl -I https://ardesign.by
# должно быть HTTP/2 200 (или 503 если CLOSED_BETA=1 и нет invite-кода)
curl https://ardesign.by/api/health
# должно быть {"ok":true,"status":"ok",...}
```

## Step 7 — Smoke-tests (5 min)

```bash
cd /var/www/ardesign
sudo -u ardesign bash scripts/smoke.sh
```

Скрипт проверит:
- `/api/health` отвечает 200 `ok=true`
- `/api/products?category=entrance` отвечает массивом
- `/api/auth/me` отвечает 401 без токена
- TLS-сертификат валиден
- Frontend сервится (HTML с `<model-viewer>` тегом)

Если хоть один FAIL — стоп, фиксить **сейчас**, не «потом».

## Step 8 — Финальный commit + push с production-флагом

С dev-машины:

```bash
cd ~/ARGentum
git pull origin claude/continue-session-E1ypC

# Создать тег v0.1.0-beta для launch tracking
git tag -a v0.1.0-beta -m "First production deploy on cloudvps.by (BeCloud) VPS"
git push origin v0.1.0-beta
```

## Что сделать после VPS-day (Day +1, +2, +3)

### Day +1 — БелГИЭ заявка

Теперь когда есть юр.адрес + домен + VPS — подать через portal **belgie.by** или через юриста в Бресте:

- Заявление о регистрации информационной услуги
- Регистрационные документы ООО (та же папка что в банк)
- Описание услуги: ARdesign WebAR-каталог
- Контакты ответственного лица: founder

Срок процедуры: 4-8 недель. Без БелГИЭ confirmation — **не снимать `CLOSED_BETA=1`**.

### Day +2 — BePaid merchant + ЕРИП параллельно

Когда банк-счёт открыт (через 1-10 недель из BANK-APPLICATION-PACK):

- **BePaid**: bepaid.by → merchant application + бизнес-план + сертификат банка
- **ЕРИП**: bgpb.by → АИС «Расчёт» → договор присоединения

Подать ОДНОВРЕМЕННО. ЕРИП ввести в production первым (manual invoicing) пока BePaid одобряют.

### Day +3 — Sentry + Yandex.Metrica + R2

- sentry.io → создать project `ardesign-prod`
- VITE_METRICA_ID получить из metrica.yandex.com
- Cloudflare R2 bucket `ardesign-models` с custom domain

Каждое — 30 минут конфигурации, обновить `.env.production`, restart сервиса:

```bash
sudo systemctl restart ardesign
```

## Безопасность Day 0

После Step 6 включить **fail2ban** (если не включён `setup-hoster-by.sh`):

```bash
sudo systemctl enable fail2ban
sudo systemctl start fail2ban
```

Проверить UFW:

```bash
sudo ufw status
# Должно показать allow 80/tcp, allow 443/tcp, allow 22/tcp (или твой SSH-порт), и больше ничего
```

## Backup стратегия (Day 0 baseline)

```bash
# Cron для daily SQLite backup
sudo crontab -e
# добавить:
0 3 * * * cp /var/www/ardesign/ardesign.db /var/www/ardesign-backup/ardesign-$(date +\%Y\%m\%d).db && find /var/www/ardesign-backup/ -name 'ardesign-*.db' -mtime +30 -delete
```

Offsite backup на дев-машину (с твоей dev):

```bash
# Cron на dev-машине
0 4 * * * scp sandro@45.84.221.X:/var/www/ardesign-backup/ardesign-$(date +\%Y\%m\%d).db ~/argentum-backups/
```

## Если что-то пошло не так

**Сервис не стартует:**

```bash
sudo journalctl -u ardesign -n 100 --no-pager
```

Чаще всего:
- Не указан `JWT_SECRET` в `.env.production` → сервер `die`-ает на старте
- `ALLOWED_ORIGINS` не содержит домен → CORS блокирует
- Порт 3000 уже занят → `sudo lsof -i :3000`

**Nginx 502:**

```bash
sudo systemctl status nginx
sudo tail -100 /var/log/nginx/error.log
```

Чаще всего:
- ardesign.service не запустился (см. выше)
- Wrong upstream port в `/etc/nginx/sites-available/ardesign`

**Certbot fails:**

```bash
# DNS ещё не propagated
dig +short ardesign.by
# должно вернуть IP VPS
```

Если DNS ещё не пришёл — подождать 30-60 мин, повторить.

**SSH lock-out:**

В кабинете cloudvps есть **VNC / rescue-консоль** (у облачных VPS почти всегда). Зайти через неё, восстановить SSH config:

```bash
sudo sed -i 's/^PasswordAuthentication no/PasswordAuthentication yes/' /etc/ssh/sshd_config
sudo systemctl restart ssh
```

Войти, исправить, снова отключить пароль.

## Контрольный список конца Day 0

- [ ] VPS куплен, IP получен
- [ ] DNS A-записи прописаны
- [ ] SSH root отключён, sudo-user работает
- [ ] `setup-hoster-by.sh` отработал без ошибок
- [ ] `.env.production` заполнен (минимум: JWT_SECRET, ALLOWED_ORIGINS, APP_URL, CLOSED_BETA=1)
- [ ] systemd `ardesign.service` running
- [ ] HTTPS работает (Let's Encrypt cert)
- [ ] `/api/health` отвечает 200 ok=true
- [ ] `smoke.sh` PASS
- [ ] Cron для backup настроен
- [ ] `v0.1.0-beta` тег запушен

**Если всё ✓** — VPS-day закрыт. Завтра — банк-обход (BANK-APPLICATION-PACK).

## Бюджет Day 0

- VPS cloudvps.by (BeCloud) ~50–120 BYN/мес `[уточнить в конфигураторе]`, **первый мес бесплатно по промо VPSON**
- Domain ardesign.by — уже куплен
- TLS-cert — бесплатно (Let's Encrypt)
- Cloudflare-прокси / UptimeRobot — бесплатно (вместо платной панели)
- Sentry Free tier — бесплатно
- **Итого Day 0: 0 BYN** (первый месяц VPS по промо), далее ~50–120 BYN/мес

## После Day 0 не забыть

- Снять `CLOSED_BETA=1` ТОЛЬКО после БелГИЭ confirmation на бумаге
- BePaid + ЕРИП — параллельно, не sequentially (premortem #5)
- Не давать dev.by/Habr deep-dive interview pre-launch (premortem #8)
- Sunday rule — да, действительно держать (premortem #3)

---

*Generated 14 May 2026 в рамках premortem mitigation #1. Companion: `deploy/setup-hoster-by.sh` (главный скрипт), `docs/legal/BANK-APPLICATION-PACK.md` (параллельно идёт).*
