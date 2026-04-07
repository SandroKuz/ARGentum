#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
# ARGentum Code Monitor — запускать вручную или через cron каждые 15 мин:
#   */15 * * * *  cd /home/user/DesignAR && bash scripts/monitor.sh >> /tmp/argentum-monitor.log 2>&1
# ─────────────────────────────────────────────────────────────────────────────
set -uo pipefail

cd "$(dirname "$0")/.."
TS="$(date '+%Y-%m-%d %H:%M:%S')"
BRANCH="claude/ar-furniture-placement-jGnxo"
FAIL=0

# Helper: count grep matches without failing on 0 results
count_matches() { grep "$@" 2>/dev/null | wc -l | awk '{print $1}'; }

echo ""
echo "═══════════════════════════════════════════════════"
echo "  ARGentum Monitor  [$TS]"
echo "═══════════════════════════════════════════════════"

# 1. TypeScript
echo ""
echo "▸ TypeScript check..."
if npx tsc --noEmit 2>&1; then
  echo "  ✓ TSC: чисто"
else
  echo "  ✗ TSC: ошибки (см. выше)"
  FAIL=1
fi

# 2. Оставшиеся as any в src/
echo ""
echo "▸ Поиск 'as any' в src/..."
ANY_COUNT=$(count_matches -rn "as any" src/ --include="*.tsx" --include="*.ts")
if [ "${ANY_COUNT:-0}" -eq 0 ]; then
  echo "  ✓ as any: 0 вхождений"
else
  echo "  ⚠ as any: $ANY_COUNT вхождений:"
  grep -rn "as any" src/ --include="*.tsx" --include="*.ts" 2>/dev/null || true
fi

# 3. TODO / FIXME / console.log
echo ""
echo "▸ Поиск TODO/FIXME/console.log в src/..."
TODOS=$(count_matches -rn "TODO\|FIXME\|HACK\|console\.log" src/ --include="*.tsx" --include="*.ts")
if [ "${TODOS:-0}" -eq 0 ]; then
  echo "  ✓ Нет незакрытых TODO / console.log"
else
  echo "  ⚠ Найдено $TODOS:"
  grep -rn "TODO\|FIXME\|HACK\|console\.log" src/ --include="*.tsx" --include="*.ts" 2>/dev/null || true
fi

# 4. server.ts as any
echo ""
echo "▸ server.ts as any..."
SRV_ANY=$(count_matches -n "as any" server.ts)
if [ "${SRV_ANY:-0}" -eq 0 ]; then
  echo "  ✓ server.ts: нет as any"
else
  echo "  ⚠ server.ts: $SRV_ANY вхождений as any"
  grep -n "as any" server.ts || true
fi

# 5. Build
echo ""
echo "▸ Production build..."
BUILD_OUT=$(npm run build 2>&1)
if echo "$BUILD_OUT" | grep -q "✓ built"; then
  echo "  ✓ Build: успешно"
elif echo "$BUILD_OUT" | grep -qi "error"; then
  echo "  ✗ Build: ошибка"
  echo "$BUILD_OUT" | grep -i "error" || true
  FAIL=1
else
  echo "  ? Build: неизвестный статус"
fi

# 6. Итог
echo ""
if [ "${FAIL:-0}" -eq 0 ]; then
  echo "✅ Все проверки пройдены — проект здоров"
else
  echo "❌ Обнаружены проблемы — требуется исправление"
fi

echo ""
echo "Ветка: $BRANCH"
echo "Последний коммит: $(git log -1 --oneline)"
echo "───────────────────────────────────────────────────"
