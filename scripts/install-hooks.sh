#!/usr/bin/env bash
# ─────────────────────────────────────────────────────────────────────────────
#  Install ARdesign security git hooks + log directory
#  Run once from the project root: bash scripts/install-hooks.sh
# ─────────────────────────────────────────────────────────────────────────────
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"

# 1. Pre-commit security hook
cp scripts/pre-commit-security.sh .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
echo "✓ Pre-commit security hook installed → .git/hooks/pre-commit"

# 2. Log directory
mkdir -p logs
touch logs/.gitkeep
echo "✓ logs/ directory created"

echo ""
echo "Done! Security hooks active. Every commit now scans for:"
echo "  • SQL injection / template literal interpolation"
echo "  • Hardcoded secrets (API keys, JWT secrets)"
echo "  • eval() / new Function() / innerHTML"
echo "  • SSRF / path traversal patterns"
echo "  • dangerouslySetInnerHTML (XSS)"
echo "  • Open redirects"
echo ""
echo "To start 24/7 live watcher:"
echo "  ANTHROPIC_API_KEY=sk-... npm run watch:security"
