#!/bin/bash
# ARdesign — continuous API monitor (runs 24/7 in production)
# Usage: bash scripts/monitor-api.sh [--interval 60] [--base http://127.0.0.1:3000]
# Logs to /var/log/ardesign/monitor.log (or ./logs/monitor.log locally)
# Send alert on failure via Telegram bot (TELEGRAM_TOKEN + CHAT_ID env vars)

INTERVAL=60
BASE="http://127.0.0.1:3000"
LOG_DIR="./logs"
ALERT_COOLDOWN=300   # seconds between repeated alerts

while [[ $# -gt 0 ]]; do
  case $1 in
    --interval) INTERVAL="$2"; shift 2 ;;
    --base)     BASE="$2";     shift 2 ;;
    --log-dir)  LOG_DIR="$2";  shift 2 ;;
    *) shift ;;
  esac
done

mkdir -p "$LOG_DIR"
LOG="$LOG_DIR/monitor.log"
LAST_ALERT=0

log() { echo "[$(date '+%Y-%m-%d %H:%M:%S')] $*" | tee -a "$LOG"; }

alert() {
  local msg="$1"
  local now; now=$(date +%s)
  if (( now - LAST_ALERT > ALERT_COOLDOWN )); then
    LAST_ALERT=$now
    log "ALERT: $msg"
    if [[ -n "$TELEGRAM_TOKEN" && -n "$TELEGRAM_CHAT_ID" ]]; then
      curl -s -X POST "https://api.telegram.org/bot${TELEGRAM_TOKEN}/sendMessage" \
        -d "chat_id=${TELEGRAM_CHAT_ID}" \
        -d "text=🚨 ARdesign ALERT: ${msg}" \
        -d "parse_mode=Markdown" > /dev/null 2>&1
    fi
  fi
}

check_endpoint() {
  local label="$1" url="$2" method="${3:-GET}" body="$4"
  local args=(-s -o /tmp/mon_resp.json -w "%{http_code}" -m 10)
  [[ -n "$body" ]] && args+=(-X POST -H "Content-Type: application/json" -d "$body")
  local code
  code=$("${args[@]}" "$url")
  local resp; resp=$(cat /tmp/mon_resp.json 2>/dev/null)

  if [[ "$code" =~ ^[245] ]]; then
    echo "OK $label → $code"
    return 0
  else
    echo "FAIL $label → $code: $(echo $resp | head -c 80)"
    return 1
  fi
}

log "=== Monitor started (interval=${INTERVAL}s base=$BASE) ==="

consecutive_failures=0

while true; do
  ts=$(date '+%H:%M:%S')
  errors=()

  # ── Core health checks ──────────────────────────
  check_endpoint "catalog"     "$BASE/api/products?limit=1" || errors+=("catalog")
  check_endpoint "product"     "$BASE/api/product/1"        || errors+=("product/1")
  check_endpoint "search"      "$BASE/api/search?q=test"    || errors+=("search")
  check_endpoint "ai-design"   "$BASE/api/ai/design" POST '{"product_name":"test","category":"interior"}' || errors+=("ai/design")
  check_endpoint "push-vapid"  "$BASE/api/push/vapid-key"   || errors+=("push/vapid")

  # ── Auth guard checks ───────────────────────────
  code=$(curl -s -o /dev/null -w "%{http_code}" -m 5 "$BASE/api/admin/stats")
  [[ "$code" == "401" ]] || errors+=("admin-guard-broken(HTTP $code)")

  code=$(curl -s -o /dev/null -w "%{http_code}" -m 5 "$BASE/api/seller/stats")
  [[ "$code" == "401" ]] || errors+=("seller-guard-broken(HTTP $code)")

  # ── DB write test ───────────────────────────────
  TS=$(date +%s)
  REG=$(curl -s -X POST "$BASE/api/auth/register" \
    -H "Content-Type: application/json" \
    -d "{\"email\":\"healthmon_${TS}@ardesign.by\",\"password\":\"Mon1tor99!\",\"consent\":true}" \
    -m 5 2>/dev/null)
  if echo "$REG" | grep -q '"token"'; then
    echo "OK db-write → register OK"
  else
    errors+=("db-write")
    echo "FAIL db-write → $REG"
  fi

  # ── Report ──────────────────────────────────────
  if [[ ${#errors[@]} -eq 0 ]]; then
    consecutive_failures=0
    log "[$ts] OK — all checks passed"
  else
    ((consecutive_failures++))
    joined=$(IFS=', '; echo "${errors[*]}")
    log "[$ts] FAIL (${#errors[@]} errors, consecutive=$consecutive_failures): $joined"
    alert "[$consecutive_failures× consecutive] Errors: $joined — check $BASE"
  fi

  # ── Rotate log (keep last 10k lines) ────────────
  if [[ $(wc -l < "$LOG" 2>/dev/null || echo 0) -gt 10000 ]]; then
    tail -5000 "$LOG" > "$LOG.tmp" && mv "$LOG.tmp" "$LOG"
    log "Log rotated"
  fi

  sleep "$INTERVAL"
done
