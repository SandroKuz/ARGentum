#!/usr/bin/env bash
# ARdesign.by — Automated Health Check & Bug Monitor
# Запуск: bash scripts/health-check.sh
# Cron:   */15 * * * * cd /var/www/argentum && bash scripts/health-check.sh >> /var/log/argentum/health.log 2>&1

set -euo pipefail

BASE_URL="${BASE_URL:-http://localhost:3000}"
LOG_FILE="${LOG_FILE:-/tmp/argentum-health.log}"
ALERT_EMAIL="${ALERT_EMAIL:-admin@ardesign.by}"
TS=$(date '+%Y-%m-%d %H:%M:%S')
ERRORS=0
WARNINGS=0

log()   { echo "[$TS] $*" | tee -a "$LOG_FILE"; }
ok()    { echo "[$TS] ✅ $*" | tee -a "$LOG_FILE"; }
warn()  { echo "[$TS] ⚠️  $*" | tee -a "$LOG_FILE"; WARNINGS=$((WARNINGS+1)); }
error() { echo "[$TS] ❌ $*" | tee -a "$LOG_FILE"; ERRORS=$((ERRORS+1)); }

log "=== ARdesign.by Health Check ==="

# ─── 1. API Endpoints ─────────────────────────────────────────────
check_endpoint() {
  local name="$1" url="$2" expected="${3:-200}"
  local status
  status=$(curl -s -o /dev/null -w "%{http_code}" --max-time 10 "$url" 2>/dev/null || echo "000")
  if [ "$status" = "$expected" ]; then
    ok "API $name → $status"
  else
    error "API $name → $status (expected $expected)"
  fi
}

check_endpoint "products"        "$BASE_URL/api/products"
check_endpoint "manufacturers"   "$BASE_URL/api/manufacturers"
check_endpoint "quota-unauth"    "$BASE_URL/api/quota"         "200"
check_endpoint "health"          "$BASE_URL/api/health"        "200"

# ─── 2. Product Count ─────────────────────────────────────────────
PRODUCT_COUNT=$(curl -s "$BASE_URL/api/products" 2>/dev/null | python3 -c 'import json,sys; print(len(json.load(sys.stdin)))' 2>/dev/null || echo "0")
if [ "$PRODUCT_COUNT" -gt 0 ] 2>/dev/null; then
  ok "Products in DB: $PRODUCT_COUNT"
else
  warn "No active products found"
fi

# ─── 3. TypeScript Check ──────────────────────────────────────────
if command -v npx >/dev/null 2>&1; then
  TS_ERRORS=$(npx tsc --noEmit 2>&1 | grep -v "dist/assets" | grep "error TS" | wc -l | tr -d ' ')
  if [ "$TS_ERRORS" = "0" ]; then
    ok "TypeScript: 0 errors"
  else
    error "TypeScript: $TS_ERRORS errors found"
    npx tsc --noEmit 2>&1 | grep -v "dist/assets" | grep "error TS" | head -5 | while read -r line; do
      error "  $line"
    done
  fi
fi

# ─── 4. npm audit ─────────────────────────────────────────────────
if command -v npm >/dev/null 2>&1; then
  VULN_COUNT=$(npm audit --json 2>/dev/null | python3 -c '
import json,sys
try:
    d = json.load(sys.stdin)
    print(d.get("metadata",{}).get("vulnerabilities",{}).get("total",0))
except: print("?")
' 2>/dev/null || echo "?")
  if [ "$VULN_COUNT" = "0" ]; then
    ok "npm audit: 0 vulnerabilities"
  else
    warn "npm audit: $VULN_COUNT vulnerabilities found"
  fi
fi

# ─── 5. Build Test ────────────────────────────────────────────────
if [ "${CHECK_BUILD:-false}" = "true" ]; then
  if npm run build > /tmp/build.log 2>&1; then
    ok "Build: success"
    BUILD_SIZE=$(du -sh dist/ 2>/dev/null | cut -f1)
    ok "Build size: $BUILD_SIZE"
  else
    error "Build: FAILED"
    tail -20 /tmp/build.log | while read -r line; do error "  $line"; done
  fi
fi

# ─── 6. Database Integrity ────────────────────────────────────────
DB_FILE="${DB_FILE:-./ardesign.db}"
if [ -f "$DB_FILE" ]; then
  DB_SIZE=$(du -sh "$DB_FILE" | cut -f1)
  ok "Database: $DB_FILE ($DB_SIZE)"
  # Check WAL mode
  WAL=$(sqlite3 "$DB_FILE" "PRAGMA journal_mode;" 2>/dev/null || echo "unknown")
  if [ "$WAL" = "wal" ]; then
    ok "DB journal mode: WAL ✓"
  else
    warn "DB journal mode: $WAL (recommend WAL)"
  fi
else
  warn "Database file not found: $DB_FILE"
fi

# ─── 7. Disk Space ────────────────────────────────────────────────
DISK_PCT=$(df . | awk 'NR==2 {gsub(/%/,""); print $5}' 2>/dev/null || echo "0")
if [ "$DISK_PCT" -lt 80 ] 2>/dev/null; then
  ok "Disk usage: ${DISK_PCT}%"
elif [ "$DISK_PCT" -lt 90 ] 2>/dev/null; then
  warn "Disk usage: ${DISK_PCT}% (approaching limit)"
else
  error "Disk usage: ${DISK_PCT}% — CRITICAL"
fi

# ─── 8. Summary ───────────────────────────────────────────────────
log ""
log "=== SUMMARY: $ERRORS errors, $WARNINGS warnings ==="

if [ "$ERRORS" -gt 0 ]; then
  log "STATUS: UNHEALTHY ❌"
  # Send alert (if mail configured)
  if command -v mail >/dev/null 2>&1 && [ -n "$ALERT_EMAIL" ]; then
    tail -30 "$LOG_FILE" | mail -s "🚨 ARdesign.by Health Alert: $ERRORS errors" "$ALERT_EMAIL" 2>/dev/null || true
  fi
  exit 1
elif [ "$WARNINGS" -gt 0 ]; then
  log "STATUS: DEGRADED ⚠️"
  exit 0
else
  log "STATUS: HEALTHY ✅"
  exit 0
fi
