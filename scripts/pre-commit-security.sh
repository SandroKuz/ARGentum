#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  ARdesign Pre-Commit Security Hook
#  Runs BEFORE every git commit — no API key needed, pure static analysis.
#  Blocks commit if CRITICAL patterns are found.
#
#  Install:  cp scripts/pre-commit-security.sh .git/hooks/pre-commit && chmod +x .git/hooks/pre-commit
#  Or run:   bash scripts/install-hooks.sh
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail

RED='\033[0;31m'; YELLOW='\033[1;33m'; GREEN='\033[0;32m'; CYAN='\033[0;36m'; NC='\033[0m'

CRITICAL=0
HIGH=0
WARNINGS=()

print_banner() {
  echo -e "\n${CYAN}┌─────────────────────────────────────────────────────┐"
  echo -e "│  ARdesign Pre-Commit Security Check                  │"
  echo -e "└─────────────────────────────────────────────────────┘${NC}"
}

flag_critical() { CRITICAL=$((CRITICAL+1)); WARNINGS+=("${RED}[CRITICAL]${NC} $1"); }
flag_high()     { HIGH=$((HIGH+1));         WARNINGS+=("${YELLOW}[HIGH]${NC}     $1"); }

# ── 1. Collect staged .ts/.tsx/.js files ─────────────────────────────────────
STAGED=$(git diff --cached --name-only --diff-filter=ACM | grep -E '\.(ts|tsx|js|mjs)$' || true)
if [ -z "$STAGED" ]; then
  echo -e "${GREEN}✓ No JS/TS files staged — skipping security check${NC}"
  exit 0
fi

print_banner
echo "Scanning $(echo "$STAGED" | wc -w | tr -d ' ') staged file(s)..."

# ── 2. Pattern checks ─────────────────────────────────────────────────────────
for FILE in $STAGED; do
  [ -f "$FILE" ] || continue
  CONTENT=$(git show ":$FILE" 2>/dev/null) || continue

  # ── CRITICAL patterns ────────────────────────────────────────────────────
  # SQL string concatenation (direct injection risk)
  if echo "$CONTENT" | grep -qE 'prepare\(`[^`]*\$\{(req\.|body\.|params\.|query\.|user\.)'; then
    flag_critical "$FILE: SQL query with template literal interpolation (SQLi risk)"
  fi
  if echo "$CONTENT" | grep -qE '(SELECT|INSERT|UPDATE|DELETE)[^;`'"'"'"]*\+[^;`]*req\.(params|query|body)' ; then
    flag_critical "$FILE: SQL query concatenated with request data"
  fi

  # eval / Function constructor
  if echo "$CONTENT" | grep -qE '(^|[^a-zA-Z])eval\s*\(' ; then
    flag_critical "$FILE: eval() detected"
  fi
  if echo "$CONTENT" | grep -qP 'new\s+Function\s*\(' 2>/dev/null || \
     echo "$CONTENT" | grep -qE 'new Function\s*\('; then
    flag_critical "$FILE: new Function() constructor detected"
  fi

  # Hardcoded secrets
  if echo "$CONTENT" | grep -qiE '(password|secret|api_key|apikey|private_key)\s*=\s*["'"'"'][a-zA-Z0-9+/=]{12,}'; then
    flag_critical "$FILE: Possible hardcoded secret/credential"
  fi
  if echo "$CONTENT" | grep -qE '(sk-ant-|sk-proj-)[a-zA-Z0-9]{20,}'; then
    flag_critical "$FILE: Anthropic API key literal in code"
  fi
  if echo "$CONTENT" | grep -qE 'JWT_SECRET\s*=\s*["'"'"'][^"'"'"']{8,}'; then
    flag_critical "$FILE: Hardcoded JWT secret"
  fi

  # dangerouslySetInnerHTML
  if echo "$CONTENT" | grep -qE 'dangerouslySetInnerHTML\s*=\s*\{'; then
    flag_critical "$FILE: dangerouslySetInnerHTML — potential XSS"
  fi

  # ── HIGH patterns ────────────────────────────────────────────────────────
  # Direct use of req.params/query/body in URLs without sanitization
  if echo "$CONTENT" | grep -qE 'fetch\(`[^`]*\$\{req\.(params|query|body)'; then
    flag_high "$FILE: req data interpolated into fetch() URL (SSRF/path traversal)"
  fi

  # innerHTML assignment
  if echo "$CONTENT" | grep -qE '\.innerHTML\s*=' ; then
    flag_high "$FILE: innerHTML assignment (XSS risk)"
  fi

  # open redirect
  if echo "$CONTENT" | grep -qE 'res\.redirect\(.*req\.(query|body|params)'; then
    flag_high "$FILE: Open redirect — res.redirect() with user-controlled value"
  fi

  # Missing auth on router-level (pattern: router.X without authenticate)
  # This is noisy — only flag POST/DELETE/PATCH without auth in routes/
  if echo "$FILE" | grep -qE '^routes/'; then
    if echo "$CONTENT" | grep -qE "router\.(post|delete|patch)\(['\"]" && \
       ! echo "$CONTENT" | grep -qE 'authenticate|requireSeller|requireAdmin'; then
      flag_high "$FILE: route file may have unauthenticated mutations"
    fi
  fi

  # process.env used as SQL param (misuse)
  if echo "$CONTENT" | grep -qE 'db\.prepare.*\$\{process\.env'; then
    flag_high "$FILE: process.env interpolated into SQL statement"
  fi

  # http:// external API call in server code (should be https)
  if echo "$FILE" | grep -qE '^(routes|server|lib)/'; then
    if echo "$CONTENT" | grep -qE "fetch\(['\"]http://(?!localhost)" ; then
      flag_high "$FILE: http:// (not https) external fetch in server code"
    fi
  fi
done

# ── 3. Report ─────────────────────────────────────────────────────────────────
echo ""
if [ ${#WARNINGS[@]} -eq 0 ]; then
  echo -e "${GREEN}✓ Security check PASSED — no critical patterns found${NC}"
  exit 0
fi

echo -e "${RED}Security issues found:${NC}"
for W in "${WARNINGS[@]}"; do
  echo -e "  $W"
done
echo ""
echo -e "Critical: ${CRITICAL}  High: ${HIGH}"
echo ""

if [ $CRITICAL -gt 0 ]; then
  echo -e "${RED}✗ Commit BLOCKED — $CRITICAL critical issue(s) must be fixed first.${NC}"
  echo -e "  To bypass (NOT recommended): git commit --no-verify"
  exit 1
fi

if [ $HIGH -gt 3 ]; then
  echo -e "${YELLOW}⚠ Commit BLOCKED — $HIGH high-severity issues found. Review before committing.${NC}"
  echo -e "  To bypass: git commit --no-verify"
  exit 1
fi

echo -e "${YELLOW}⚠ High-severity findings exist. Proceeding but please review.${NC}"
exit 0
