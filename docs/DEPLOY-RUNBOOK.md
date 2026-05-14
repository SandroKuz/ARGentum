# ARdesign — Deploy Day Runbook

> Юр.: ООО «АйСоур», УНП 291943813, г. Брест.
> Цель: первый production-деплой проходит **скучно** (no surprises).
> Ожидаемое время: 60-90 минут от пустого VPS до зелёного `npm run smoke`.

---

## Pre-flight checklist (за 24 часа до деплоя)

### Покупки и регистрации
- [ ] **Альфа-Банк**: счёт открыт, IBAN получен (см. `BANK-ANALYSIS.md` день-1)
- [ ] **МТБанк**: резервный счёт открыт
- [ ] **BePaid**: контракт подписан, sandbox `SHOP_ID` + `SHOP_KEY` получены, прошли тест транзакции
- [ ] **hoster.by Cloud-3** (35 BYN/мес): VPS приобретён, IP-адрес записан, root-пароль получен (см. `PILOT-PLAYBOOK.md`)
- [ ] **Домен ardesign.by**: куплен, NS делегирован на Cloudflare
- [ ] **Cloudflare**: account создан, DNS records на VPS IP (A-записи + AAAA если IPv6)
- [ ] **Cloudflare**: SSL мode = "Full (strict)"; включить "Always Use HTTPS"
- [ ] **Cloudflare R2**: bucket `ardesign-models` создан, API token с read+write правами
- [ ] **Meshy AI**: ключ получен ($20/мес стартовый план)
- [ ] **Google AI Studio**: Gemini ключ получен (free tier)
- [ ] **Sentry**: проект создан, DSN получен (free tier)
- [ ] **SMTP**: транзакционная почта подключена (рекомендую SMTP.com, Mailtrap или собственный — через hoster.by)
- [ ] **VAPID keys**: сгенерированы локально через `npx web-push generate-vapid-keys` и сохранены в безопасном месте
- [ ] **Yandex.Metrica**: счётчик создан под ardesign.by
- [ ] **Yandex.Webmaster**: верификация запрошена (нужен токен → потом в env)
- [ ] **Google Search Console**: то же самое
- [ ] **БелГИЭ**: заявление подано (15 кал. дней рассмотрение, можно параллельно с деплоем)

---

## Шаг 1 — bootstrap VPS (на Cloud-3)

```bash
# Локально (с твоего ноутбука)
ssh-copy-id root@<VPS-IP>          # копирует ssh ключ — больше пароли не нужны
ssh root@<VPS-IP>

# На VPS
adduser ardesign                   # создать non-root пользователя
usermod -aG sudo ardesign          # добавить в sudoers
mkdir -p /home/ardesign/.ssh
cp ~/.ssh/authorized_keys /home/ardesign/.ssh/
chown -R ardesign:ardesign /home/ardesign/.ssh
chmod 700 /home/ardesign/.ssh
chmod 600 /home/ardesign/.ssh/authorized_keys

# Запретить root SSH
sed -i 's/#PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config
sed -i 's/PermitRootLogin yes/PermitRootLogin no/' /etc/ssh/sshd_config
systemctl restart sshd

# Выйти и зайти как ardesign
exit
ssh ardesign@<VPS-IP>
```

## Шаг 2 — выполнить setup-скрипт

```bash
# На VPS как ardesign
git clone https://github.com/SandroKuz/ARGentum.git /tmp/argentum
cd /tmp/argentum
sudo bash deploy/setup-hoster-by.sh
```

Скрипт делает:
- apt update + Node.js 22 + nginx + certbot + ufw
- создаёт `/var/www/ardesign` владелец = ardesign:www-data
- настраивает ufw (22 + 80 + 443)
- регистрирует systemd service `ardesign.service`
- регистрирует security-scan.timer для еженедельной проверки

## Шаг 3 — сертификат Let's Encrypt

```bash
sudo certbot --nginx -d ardesign.by -d www.ardesign.by --email admin@ardesign.by --agree-tos --no-eff-email
```

Cloudflare должен быть в режиме "Full (strict)" — иначе будет redirect loop.

## Шаг 4 — env vars

```bash
cd /var/www/ardesign
cp /tmp/argentum/.env.production.example .env.production
nano .env.production
```

Заполнить ВСЕ `REPLACE_*` плейсхолдеры из pre-flight checklist выше. Особое внимание:
- `JWT_SECRET` — `openssl rand -hex 32`
- `ALLOWED_ORIGINS=https://ardesign.by,https://www.ardesign.by`
- `APP_URL=https://ardesign.by`
- `BEPAID_SHOP_ID/KEY` — production keys, не sandbox

`chmod 600 .env.production` — никогда `644`.

## Шаг 5 — фронтенд build с frontend env vars

Frontend читает `VITE_*` env vars **только при сборке**, не runtime. Нужно ребилдить если меняются.

```bash
cd /var/www/ardesign
git fetch origin main && git reset --hard origin/main
echo "VITE_METRICA_ID=<id>" > .env.production.local
echo "VITE_YANDEX_VERIFY=<token>" >> .env.production.local
echo "VITE_GOOGLE_VERIFY=<token>" >> .env.production.local
echo "VITE_SENTRY_DSN=<dsn>" >> .env.production.local
npm ci --production=false
npm run build
```

## Шаг 6 — first deploy

```bash
sudo systemctl daemon-reload
sudo systemctl enable ardesign
sudo systemctl start ardesign
sudo systemctl status ardesign      # должно быть "active (running)"
sudo journalctl -u ardesign -n 50   # проверить boot-лог
```

В логе ищем:
- ✓ DB initialised
- ✓ Schema migrations applied
- ⚠ Если предупреждения о env vars — вернуться к шагу 4

## Шаг 7 — seed манufacturers

```bash
cd /var/www/ardesign
DATABASE_URL=/var/www/ardesign/database.db npm run seed:manufacturers
```

Должно показать `Inserted: 15 · Skipped: 0 · Total: 15`.

## Шаг 8 — smoke test

```bash
BASE_URL=https://ardesign.by npm run smoke
```

Все 6 секций должны быть зелёные:
- Health & infra (200, application/json)
- SEO assets (sitemap, robots, llms — 200)
- Catalog API (4 endpoints)
- SPA fallback (HTML on /)
- Auth boundaries (401 без auth)
- Security headers (HSTS + CSP)

Если любой fail — диагностика по выводу + `sudo journalctl -u ardesign -n 200`.

## Шаг 9 — Yandex.Webmaster + Google Search Console

После Step 5 (rebuild с verification tokens) — отправить sitemap:
- https://webmaster.yandex.ru → добавить ardesign.by → подтвердить через verification meta → отправить sitemap https://ardesign.by/sitemap.xml
- https://search.google.com/search-console → то же

## Шаг 10 — BePaid webhook URL

В дашборде bePaid:
- Notification URL: `https://ardesign.by/api/payments/webhook`
- Success URL: `https://ardesign.by/billing?success=1`
- Decline URL: `https://ardesign.by/billing?error=1`

## Шаг 11 — финальный smoke + опубликовать seed-партнёр

- Зарегистрировать тестового пользователя через `/register`
- Сделать тестовую оплату Pro через `/billing` (sandbox-карта BePaid)
- Webhook должен прилететь, payment_orders должен пометиться `paid`
- audit_log должен содержать `plan_upgrade`

После всего: убрать тестовую запись из БД ИЛИ оставить как demo-data.

---

## Update flow (после первого деплоя)

```bash
# Локально — push в main
git push origin claude/continue-session-XXXXX
# Merge PR на GitHub → main

# На VPS
cd /var/www/ardesign
sudo bash deploy/deploy-hoster.sh
```

`deploy-hoster.sh` делает:
1. git fetch + reset --hard origin/main
2. npm ci + npm run build
3. systemctl restart ardesign
4. wait 5s + smoke check на /api/health
5. notification в Telegram если NOTIFY_WEBHOOK задан

---

## Rollback (если деплой плохой)

```bash
cd /var/www/ardesign
git log --oneline -5                          # найти previous good commit
git reset --hard <prev-sha>
npm run build
sudo systemctl restart ardesign
```

DB rollback: snapshots от hoster.by (15 BYN/мес) — restore из dashboard.

---

## Расписание мониторинга после launch

| Cadence | Что | Где |
|---|---|---|
| ежедневно 06:00 UTC | npm audit + EarlyBird + SQL-grep | GitHub Action `security-watch.yml` |
| ежеминутно (cron на VPS) | bash scripts/monitor-api.sh | systemd timer (см. deploy/) |
| еженедельно (понедельник) | Manual review: Sentry events, audit_log anomalies | Manual |
| ежемесячно | npm outdated → upgrade plan | Manual |

---

## Checklist для первой клиентской недели

- [ ] Sentry alerts настроены: error rate > 1%/час → email
- [ ] Yandex.Metrica goals трекаются (см. `src/lib/metrica.ts`)
- [ ] BePaid sandbox webhook → переключить на live-mode
- [ ] Cookie banner показывается на первом visit
- [ ] OG-cards рендерятся для трендового товара (тест: открой /m/1 в TG-preview)
- [ ] Проверь `/legal/refund` отображается + footer ссылка работает
- [ ] Зарегистрировать платёжку для бухгалтера (отчётность по подпискам)
