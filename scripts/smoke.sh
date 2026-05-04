#!/usr/bin/env bash
# Post-deploy smoke check — hits every public endpoint that should be live.
# Run after `bash deploy/deploy-hoster.sh` to catch regressions in <60 sec.
#
# Usage:
#   bash scripts/smoke.sh                     # checks https://ardesign.by
#   BASE_URL=http://localhost:3000 bash scripts/smoke.sh   # local dev
#
# Exit code: 0 if all checks pass, non-zero otherwise.
set -u

BASE_URL="${BASE_URL:-https://ardesign.by}"
FAIL=0
PASS=0

ok()   { printf "  \033[32m✓\033[0m %s\n" "$1"; PASS=$((PASS+1)); }
fail() { printf "  \033[31m✗\033[0m %s — %s\n" "$1" "$2"; FAIL=$((FAIL+1)); }

# Helper: assert HTTP status
check_status() {
  local label="$1" url="$2" expected="$3"
  local code
  code=$(curl -sk -o /dev/null -w "%{http_code}" --max-time 10 "$url" || echo 000)
  if [ "$code" = "$expected" ]; then ok "$label ($code)"
  else fail "$label" "expected $expected, got $code"
  fi
}

# Helper: assert content-type prefix
check_type() {
  local label="$1" url="$2" expected="$3"
  local ctype
  ctype=$(curl -skI --max-time 10 "$url" | awk -F': ' 'tolower($1)=="content-type"{print tolower($2)}' | tr -d '\r' | head -1)
  case "$ctype" in
    "$expected"*) ok "$label ($ctype)" ;;
    *) fail "$label" "expected $expected*, got '$ctype'" ;;
  esac
}

# Helper: assert response body contains string
check_body() {
  local label="$1" url="$2" needle="$3"
  if curl -sk --max-time 10 "$url" | grep -q "$needle"; then ok "$label"
  else fail "$label" "body did not contain '$needle'"
  fi
}

echo "Smoke-checking $BASE_URL"
echo

echo "── Health & infra ──"
check_status "GET /api/health"          "$BASE_URL/api/health"   200
check_type   "  Content-Type"           "$BASE_URL/api/health"   application/json
echo

echo "── SEO assets ──"
check_status "GET /sitemap.xml"         "$BASE_URL/sitemap.xml"  200
check_type   "  Content-Type"           "$BASE_URL/sitemap.xml"  application/xml
check_body   "  <urlset>"               "$BASE_URL/sitemap.xml"  "<urlset"
check_status "GET /robots.txt"          "$BASE_URL/robots.txt"   200
check_body   "  AI-bot allowlist"       "$BASE_URL/robots.txt"   "GPTBot"
check_status "GET /llms.txt"            "$BASE_URL/llms.txt"     200
check_body   "  ARdesign in llms.txt"   "$BASE_URL/llms.txt"     "ARdesign"
echo

echo "── Catalog API ──"
check_status "GET /api/products"                           "$BASE_URL/api/products"                  200
check_type   "  Content-Type"                              "$BASE_URL/api/products"                  application/json
check_status "GET /api/products?category=entrance"         "$BASE_URL/api/products?category=entrance" 200
check_status "GET /api/products/trending"                  "$BASE_URL/api/products/trending"         200
check_status "GET /api/manufacturers"                      "$BASE_URL/api/manufacturers"             200
check_status "GET /api/ar/recent"                          "$BASE_URL/api/ar/recent"                 200
echo

echo "── SPA fallback ──"
check_status "GET / (HTML)"             "$BASE_URL/"             200
check_type   "  Content-Type"           "$BASE_URL/"             text/html
check_body   "  React root mount"       "$BASE_URL/"             "id=\"root\""
check_status "GET /doors/entrance"      "$BASE_URL/doors/entrance" 200
check_status "GET /c/minsk/doors/entrance" "$BASE_URL/c/minsk/doors/entrance" 200
check_status "GET /nonexistent-route-xyz"  "$BASE_URL/nonexistent-route-xyz"  200
echo

echo "── Auth boundaries ──"
check_status "POST /api/payments/create (no auth)"  "$BASE_URL/api/payments/create"  401
check_status "GET /api/seller/stats (no auth)"      "$BASE_URL/api/seller/stats"     401
check_status "GET /api/admin/stats (no auth)"       "$BASE_URL/api/admin/stats"      401
echo

echo "── Security headers ──"
HSTS=$(curl -skI --max-time 10 "$BASE_URL/" | grep -i "strict-transport-security" || true)
if [ -n "$HSTS" ]; then ok "  HSTS present"; else
  if [[ "$BASE_URL" == https://* ]]; then fail "  HSTS" "missing on prod URL"; else ok "  HSTS skipped (non-https)"; fi
fi
CSP=$(curl -skI --max-time 10 "$BASE_URL/" | grep -i "content-security-policy" || true)
if [ -n "$CSP" ]; then ok "  CSP present"; else fail "  CSP" "Helmet not active"; fi
echo

echo "── Result ──"
echo "  $PASS pass · $FAIL fail"
[ "$FAIL" -eq 0 ] && echo -e "  \033[32mAll checks green.\033[0m" || echo -e "  \033[31m$FAIL check(s) failed — investigate before declaring deploy successful.\033[0m"
exit "$FAIL"
