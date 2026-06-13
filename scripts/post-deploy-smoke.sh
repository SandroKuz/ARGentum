#!/usr/bin/env bash
# ARdesign — post-deploy smoke check.
#
# Парсит /api/health subsystems-блок и явно показывает каждую критичную систему
# (DB, Telegram bot/chat/webhook, BePaid, R2, SMTP, JWT, APP_URL). Цель: после
# деплоя ОДНА команда → видно, что заработает, а что молча отключено.
#
# Использование:
#   bash scripts/post-deploy-smoke.sh                    # → http://localhost:3000
#   BASE_URL=https://ardesign.by bash scripts/post-deploy-smoke.sh
#
# Exit code:
#   0 — все critical subsystems OK (off = норма для опциональных)
#   1 — есть «error» (jwt/app_url в prod, DB сбой, etc)
#   2 — endpoint недоступен (5xx или timeout)

set -uo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
URL="$BASE_URL/api/health"

green()  { printf '\033[32m✓\033[0m %s\n' "$*"; }
yellow() { printf '\033[33m○\033[0m %s\n' "$*"; }
red()    { printf '\033[31m✗\033[0m %s\n' "$*"; }
dim()    { printf '\033[2m  %s\033[0m\n' "$*"; }

echo ""
echo "═══════════════════════════════════════════════════════════"
echo "  ARdesign — Post-Deploy Smoke Check"
echo "  $URL"
echo "═══════════════════════════════════════════════════════════"
echo ""

# Fetch с timeout. curl сам пишет "000" в %{http_code} при сбое соединения —
# НЕ добавляем `|| echo 000` (иначе "000000"). Пустой → нормализуем в 000.
HTTP_CODE=$(curl -s -o /tmp/ardesign-health.json -w "%{http_code}" --max-time 10 "$URL" 2>/dev/null)
HTTP_CODE="${HTTP_CODE:-000}"

if [ "$HTTP_CODE" = "000" ]; then
  red "Endpoint недоступен — сервер не отвечает (timeout / DNS)."
  dim "Проверь: systemctl status ardesign, nginx -t, журналы."
  exit 2
fi

if [ "$HTTP_CODE" = "503" ]; then
  red "Endpoint вернул 503 (error в health check)."
  cat /tmp/ardesign-health.json | python3 -m json.tool 2>/dev/null || cat /tmp/ardesign-health.json
  exit 2
fi

if [ "$HTTP_CODE" != "200" ]; then
  red "HTTP $HTTP_CODE — ожидался 200."
  exit 2
fi

# Парсим JSON. Нужен python3 (есть на любом Linux-сервере).
if ! command -v python3 >/dev/null 2>&1; then
  red "python3 не найден — парсинг невозможен. Установи: apt install python3"
  cat /tmp/ardesign-health.json
  exit 2
fi

# Summary line. Heredoc вместо `python3 -c` с f-string: backslash в {} f-string
# выражении запрещён в Python <3.12 → SyntaxError → пустой вывод (был баг).
SUMMARY=$(python3 <<'PY'
import json
d = json.load(open("/tmp/ardesign-health.json"))
fields = ["status", "uptime", "products", "users", "inquiries", "mem_mb", "env", "node"]
print("|".join(str(d.get(f, "")) for f in fields))
PY
)
IFS='|' read -r STATUS UPTIME PRODUCTS USERS INQUIRIES MEM_MB ENV NODE <<< "$SUMMARY"

case "$STATUS" in
  ok)    green "Сервер живой · env=$ENV · node=$NODE · uptime=${UPTIME}s · ${MEM_MB}MB" ;;
  error) red   "Сервер вернул status=error" ;;
  *)     yellow "Неизвестный status=$STATUS" ;;
esac
dim "Данные: $PRODUCTS товаров · $USERS юзеров · $INQUIRIES заявок"

echo ""
echo "── Subsystems ─────────────────────────────────────────────"

# Каждый subsystem: ok=зелёный, off=жёлтый (норма для опциональных), error=красный
python3 <<'PY'
import json
d = json.load(open("/tmp/ardesign-health.json"))
subs = d.get("subsystems", {})
names = {
    "db":               ("База данных",          "критично"),
    "jwt":              ("JWT_SECRET",            "критично для auth"),
    "app_url":          ("APP_URL",               "критично для prod URL"),
    "telegram_bot":     ("Telegram BOT_TOKEN",    "для уведомлений + login"),
    "telegram_chat":    ("Telegram CHAT_ID",      "куда падают заявки"),
    "telegram_webhook": ("Telegram WEBHOOK_SECRET","DM боту → пересылка"),
    "bepaid":           ("BePaid (платежи)",      "Pro подписка + кредиты"),
    "r2":               ("Cloudflare R2",         "хранилище GLB"),
    "smtp":             ("SMTP (email)",          "welcome / receipts"),
}
has_error = False
for key, (label, hint) in names.items():
    s = subs.get(key, {})
    status = s.get("status", "?")
    if status == "ok":
        print(f"\033[32m  ✓\033[0m {label:<24} \033[32mok\033[0m")
    elif status == "off":
        print(f"\033[33m  ○\033[0m {label:<24} \033[33moff\033[0m  \033[2m— {hint}\033[0m")
    elif status == "demo":
        print(f"\033[33m  ○\033[0m {label:<24} \033[33mdemo\033[0m  \033[2m— {hint}\033[0m")
    elif status == "dev":
        print(f"\033[33m  ○\033[0m {label:<24} \033[33mdev\033[0m  \033[2m— OK для dev, требуется в prod\033[0m")
    elif status == "error":
        has_error = True
        print(f"\033[31m  ✗\033[0m {label:<24} \033[31mERROR\033[0m  \033[31m← {hint}\033[0m")
    else:
        print(f"\033[2m  ?\033[0m {label:<24} {status}")
import sys
sys.exit(1 if has_error else 0)
PY
EXIT=$?

echo ""
if [ $EXIT -eq 0 ]; then
  green "Smoke check passed. Все критичные системы готовы."
  echo ""
  exit 0
else
  red "Smoke check FAILED — есть critical errors (см. выше)."
  echo ""
  exit 1
fi
