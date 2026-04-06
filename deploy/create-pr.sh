#!/usr/bin/env bash
# ================================================================
#  ARdesign.by — Создание Pull Request на GitHub
#  Запуск: GITHUB_TOKEN=ghp_xxx bash deploy/create-pr.sh
# ================================================================
set -euo pipefail

OWNER="SandroKuz"
REPO="DesignAR"
HEAD="claude/ar-furniture-placement-jGnxo"
BASE="main"

TOKEN="${GITHUB_TOKEN:-}"
if [[ -z "$TOKEN" ]]; then
  echo "❌ Задайте GITHUB_TOKEN:"
  echo "   export GITHUB_TOKEN=ghp_..."
  echo "   bash deploy/create-pr.sh"
  exit 1
fi

BODY=$(cat <<'EOF'
## Обзор

Полный цикл подготовки ARdesign.by к production: безопасность (CSO audit), production баги, деплой на **hoster.by** (требование законодательства РБ — сервер ДОЛЖЕН быть в РБ), юридические документы, стратегия 2025-2027.

---

## 🔐 Безопасность (CSO audit — критические исправления)

- **`createAuthToken()` infinite recursion** — JWT был полностью сломан (`return createAuthToken(userId)` вместо `jwt.sign()`), исправлено
- **JWT_SECRET** — бросает ошибку при старте в production если не задан (раньше — только `console.warn`)
- **Hardcoded API ключ** `dsar_live_k8x2mN9pQr4fHjLv7wEsT1cY` в SettingsPage.tsx → HMAC-SHA256 per-seller ключ из `/api/seller/api-key`
- **AdminPage.tsx** — прямой `localStorage.getItem("ardesign_token")` → `apiFetch` wrapper
- **`npm audit fix`** → **0 уязвимостей** (было 3: path-to-regexp ReDoS, picomatch, brace-expansion)
- Чекбокс согласия на форме регистрации (Закон РБ № 99-З, ст. 6)
- `JWT_ALGO` = `"HS256"` перенесён на module scope (был внутри `startServer()`)
- `isProd` на module scope (аналогично)
- `SafeUserRow` type: добавлен `ar_credits: number`

## 🐛 Production баги (/review audit)

- **Bonus race condition** — check+insert теперь атомарные через `db.transaction()` → нельзя получить бонус дважды при параллельных запросах
- **ProductReviews stale state** — `useEffect` с `AbortController`, отменяет fetch при смене `productId`
- **DoorVote optimistic rollback** — при ошибке API откатывает голос (localStorage + state)
- **useSession 401** — `refreshQuota` при 401 логаутит пользователя вместо тихого `catch {}`
- **Quota type sync** — `/api/quota` теперь возвращает `ar_credits`, тип `Quota` обновлён

## 🏗 Deploy на hoster.by (требование законодательства РБ)

**Закон о торговле РБ:** хостинг интернет-магазина ОБЯЗАН находиться в Беларуси.

- `deploy/setup-hoster-by.sh` — полная автонастройка Ubuntu VPS:
  - nginx + SSL Let's Encrypt (certbot auto-renew)
  - systemd ardesign.service с security hardening (`NoNewPrivileges`, `ProtectSystem`)
  - fail2ban (SSH + nginx brute-force защита)
  - UFW firewall (только 22/80/443)
  - Logrotate для nginx логов
  - Cron-бэкап SQLite каждую ночь в `/var/backups/ardesign/`
- `deploy/deploy-hoster.sh` — деплой: TSC + build + monitor → rsync → systemctl restart
- `docs/legal/07-zakonodatelstvo-rb-hosting.md` — полный чек-лист соответствия РБ

## ⚖️ Юридический пакет (7 документов)

- Регистрация ООО + чек-лист ИП
- Публичная оферта (ГК РБ ст. 396)
- Политика конфиденциальности (Закон 99-З)
- Согласие на обработку ПД + DB schema для аудита НЦЗПД
- Договор с продавцом
- Стратегия вступления в ПВТ (0% налог на прибыль)
- Требования законодательства к хостингу в РБ + ЕРИП

## 📋 Стратегия (`docs/STRATEGY.md`)

- Дорожная карта 2025-2027 (Запуск → ПВТ → $150K ARR)
- Монетизация: B2C freemium + B2B тарифы + API лицензии для мебельных магазинов
- Технологическая стратегия: SQLite → PostgreSQL (когда), CDN для GLB-файлов
- Конкурентный анализ: **прямых конкурентов с AR в РБ нет**
- Риски + митигация
- 30-дневный план первых действий (регистрация ООО → hoster.by → ЕРИП → 3 продавца)

## 🤖 AI + 3D Pipeline

- `POST /api/seller/generate-3d` — фото → GLB через Meshy AI (30 сек, $14.50/мес)
- `GET /api/seller/generate-3d/:task_id` — polling статуса генерации
- `DESIGN.md` — дизайн-система для AI-агентов (цвета, типографика, токены, голос)
- `.env.example` обновлён: JWT_SECRET + MESHY_API_KEY с инструкцией генерации

## 🛠 Инфраструктура

- gstack 32 скилла (`~/.claude/skills/gstack`): `/cso`, `/review`, `/qa`, `/ship`, `/autoplan`
- `.claude/settings.json` — PostToolUse: monitor.sh после каждого edit `.ts/.tsx`
- `CLAUDE.md` — skill routing rules (работает из коробки)
- `vite.config.ts` — smart `manualChunks()` → 0 предупреждений о размере чанков
- `public/security.txt` — RFC 9116

## ✅ Тест-план

```bash
# Quality gate (все ✅):
bash scripts/monitor.sh

npx tsc --noEmit && npm run build

# Deploy:
bash deploy/setup-hoster-by.sh   # первый раз на сервере
bash deploy/deploy-hoster.sh     # каждый деплой
```

---

**Законодательство РБ:** hoster.by (Минск) ✅ | домен .by ✅ | Закон 99-З ✅
EOF
)

echo "Создание PR..."
RESPONSE=$(curl -s -X POST \
  "https://api.github.com/repos/$OWNER/$REPO/pulls" \
  -H "Authorization: token $TOKEN" \
  -H "Accept: application/vnd.github.v3+json" \
  -H "Content-Type: application/json" \
  -d "{
    \"title\": \"ARdesign.by: Production-Ready — Security, hoster.by Deploy, Legal RB, Strategy\",
    \"body\": $(echo "$BODY" | python3 -c 'import json,sys; print(json.dumps(sys.stdin.read()))'),
    \"head\": \"$HEAD\",
    \"base\": \"$BASE\"
  }")

PR_URL=$(echo "$RESPONSE" | python3 -c 'import json,sys; d=json.load(sys.stdin); print(d.get("html_url","ERROR: "+str(d)))' 2>/dev/null)
echo "✅ PR создан: $PR_URL"
