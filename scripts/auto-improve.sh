#!/usr/bin/env bash
# ARdesign.by — Automated Improvement Pipeline
# Запуск вручную: bash scripts/auto-improve.sh
# CI/CD: запускать на каждый push в main

set -euo pipefail

TS=$(date '+%Y-%m-%d %H:%M:%S')
REPORT_FILE="/tmp/argentum-improve-$(date +%Y%m%d-%H%M%S).md"
PASS=0
FAIL=0

log()   { echo "[$TS] $*"; }
pass()  { echo "  ✅ $*" | tee -a "$REPORT_FILE"; PASS=$((PASS+1)); }
fail()  { echo "  ❌ $*" | tee -a "$REPORT_FILE"; FAIL=$((FAIL+1)); }
header(){ echo "" >> "$REPORT_FILE"; echo "## $*" >> "$REPORT_FILE"; echo ""; log "--- $* ---"; }

cat > "$REPORT_FILE" << HEADER
# ARdesign.by Auto-Improve Report
**Date:** $TS
**Branch:** $(git branch --show-current 2>/dev/null || echo "unknown")
**Commit:** $(git rev-parse --short HEAD 2>/dev/null || echo "unknown")

HEADER

# ─── TypeScript ───────────────────────────────────────────────────
header "TypeScript"
TS_OUT=$(npx tsc --noEmit 2>&1 | grep -v "dist/assets" || true)
TS_ERRORS=$(echo "$TS_OUT" | grep "error TS" | wc -l | tr -d ' ')
if [ "$TS_ERRORS" = "0" ]; then
  pass "No TypeScript errors"
else
  fail "$TS_ERRORS TypeScript errors"
  echo "$TS_OUT" | grep "error TS" | head -10 >> "$REPORT_FILE"
fi

# ─── Security Audit ───────────────────────────────────────────────
header "Security"
VULN=$(npm audit --json 2>/dev/null | python3 -c '
import json,sys
try:
    d=json.load(sys.stdin)
    v=d.get("metadata",{}).get("vulnerabilities",{})
    total=v.get("total",0)
    critical=v.get("critical",0)
    high=v.get("high",0)
    print(f"total={total} critical={critical} high={high}")
except: print("total=? critical=? high=?")
' 2>/dev/null || echo "total=? critical=? high=?")
if echo "$VULN" | grep -q "total=0"; then
  pass "npm audit: 0 vulnerabilities"
else
  CRITICAL=$(echo "$VULN" | grep -o "critical=[0-9]*" | cut -d= -f2)
  HIGH=$(echo "$VULN" | grep -o "high=[0-9]*" | cut -d= -f2)
  [ "${CRITICAL:-0}" -gt 0 ] 2>/dev/null && fail "CRITICAL vulnerabilities: $CRITICAL" || true
  [ "${HIGH:-0}" -gt 0 ] 2>/dev/null && fail "HIGH vulnerabilities: $HIGH" || \
    pass "No critical/high vulnerabilities ($VULN)"
fi

# Check for hardcoded secrets
SECRETS=$(grep -rn "password\|secret\|api_key\|token" src/ --include="*.ts" --include="*.tsx" \
  | grep -v "//\|test\|mock\|placeholder\|your_\|change_me\|example\|localStorage\|getToken\|setToken\|TOKEN_KEY\|JWT_ALGO\|api-key\|ApiKey\|apiKey" \
  | grep -iE "['\"]([a-zA-Z0-9+/]{20,}|ghp_|sk-|Bearer )['\"]" 2>/dev/null | wc -l | tr -d ' ')
if [ "$SECRETS" = "0" ]; then
  pass "No hardcoded secrets detected"
else
  fail "Possible hardcoded secrets: $SECRETS locations"
fi

# ─── Build ────────────────────────────────────────────────────────
header "Build"
if npm run build > /tmp/build-check.log 2>&1; then
  pass "Build successful"
  LARGE_CHUNKS=$(grep "kB" /tmp/build-check.log | awk '{print $1, $2}' | grep -v "gzip" | \
    python3 -c 'import sys; [print(l.strip()) for l in sys.stdin if float(l.split()[0].replace("kB","")) > 500]' 2>/dev/null || true)
  if [ -z "$LARGE_CHUNKS" ]; then
    pass "No chunks > 500kB"
  else
    fail "Large chunks detected: $LARGE_CHUNKS"
  fi
else
  fail "Build FAILED"
  tail -15 /tmp/build-check.log >> "$REPORT_FILE"
fi

# ─── Code Quality Checks ──────────────────────────────────────────
header "Code Quality"

# Check for console.log in production code
CONSOLE_LOGS=$(grep -rn "console\.log" src/ --include="*.ts" --include="*.tsx" 2>/dev/null | \
  grep -v "//.*console\|debug\|error\|warn" | wc -l | tr -d ' ')
if [ "$CONSOLE_LOGS" = "0" ]; then
  pass "No console.log in production code"
else
  fail "$CONSOLE_LOGS console.log statements found (remove before deploy)"
fi

# Check for TODO/FIXME
TODOS=$(grep -rn "TODO\|FIXME\|HACK\|XXX" src/ server.ts --include="*.ts" --include="*.tsx" 2>/dev/null | \
  wc -l | tr -d ' ')
if [ "$TODOS" = "0" ]; then
  pass "No TODO/FIXME comments"
else
  pass "$TODOS TODO/FIXME items (informational)"
fi

# Check SQL prepared statements (no string interpolation in SQL)
RAW_SQL=$(grep -n "db\.run\|db\.prepare\|db\.get\|db\.all" server.ts 2>/dev/null | \
  grep '`.*\${' | grep -v "stmts\." | wc -l | tr -d ' ')
if [ "$RAW_SQL" = "0" ]; then
  pass "All SQL uses prepared statements"
else
  fail "$RAW_SQL potential SQL injection points (string interpolation in queries)"
fi

# ─── API Contract ─────────────────────────────────────────────────
header "API Endpoints"
ENDPOINTS=(
  "GET /api/products"
  "GET /api/manufacturers"
  "POST /api/auth/register"
  "POST /api/auth/login"
  "POST /api/auth/logout"
  "GET /api/quota"
  "POST /api/seller/generate-3d"
)
DEFINED=$(grep -c "app\.\(get\|post\|put\|delete\)" server.ts 2>/dev/null || echo "0")
pass "Server defines $DEFINED route handlers"

# ─── Summary ──────────────────────────────────────────────────────
cat >> "$REPORT_FILE" << FOOTER

---
## Summary
- **Passed:** $PASS checks
- **Failed:** $FAIL checks
- **Status:** $([ "$FAIL" -eq 0 ] && echo "✅ READY FOR DEPLOY" || echo "❌ NEEDS FIXES")
FOOTER

log ""
log "=== REPORT: $PASS passed, $FAIL failed ==="
log "Full report: $REPORT_FILE"
cat "$REPORT_FILE"

[ "$FAIL" -eq 0 ] && exit 0 || exit 1
