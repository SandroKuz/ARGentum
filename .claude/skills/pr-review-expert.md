---
name: "pr-review-expert"
description: "Use when the user asks to review pull requests, analyze code changes, check for security issues in PRs, or assess code quality of diffs."
---

# PR Review Expert

**Tier:** POWERFUL
**Category:** Engineering
**Domain:** Code Review / Quality Assurance

## Overview

Structured, systematic code review for GitHub PRs and GitLab MRs. Goes beyond style nits — performs blast radius analysis, security scanning, breaking change detection, and test coverage delta calculation. Produces a reviewer-ready report with a 30+ item checklist and prioritized findings.

## Core Capabilities

- **Blast radius analysis** — trace which files, services, and downstream consumers could break
- **Security scan** — SQL injection, XSS, auth bypass, secret exposure, dependency vulns
- **Test coverage delta** — new code vs new tests ratio
- **Breaking change detection** — API contracts, DB schema migrations, config keys
- **Performance impact** — N+1 queries, bundle size regression, memory allocations

## Workflow

### Step 1 — Fetch Context

```bash
PR=123
gh pr view $PR --json title,body,labels,milestone,assignees | jq .
gh pr diff $PR --name-only
gh pr diff $PR > /tmp/pr-$PR.diff
```

### Step 2 — Blast Radius Analysis

```bash
# Find all files importing a changed module
grep -r "from '.*changed-module'" src/ --include="*.ts" -l
# Check if changes cross services
gh pr diff $PR --name-only | cut -d/ -f1-2 | sort -u
```

Blast radius severity:
- CRITICAL — shared library, DB model, auth middleware, API contract
- HIGH — service used by >3 others, shared config
- MEDIUM — single service internal change
- LOW — UI component, test file, docs

### Step 3 — Security Scan

```bash
DIFF=/tmp/pr-$PR.diff
grep -n "query\|execute\|raw(" $DIFF | grep -E '\$\{|f"|%s|format\('
grep -nE "(password|secret|api_key|token)\s*=\s*['\"][^'\"]{8,}" $DIFF
grep -n "dangerouslySetInnerHTML\|innerHTML\s*=" $DIFF
grep -nE "\beval\(|\bexec\(" $DIFF
grep -nE "path\.join\(.*req\.|readFile\(.*req\." $DIFF
```

### Step 4 — Breaking Change Detection

```bash
# REST route removals
grep "^-" /tmp/pr-$PR.diff | grep -E "router\.(get|post|put|delete)\("
# DB destructive ops
grep -E "DROP TABLE|DROP COLUMN|ALTER.*NOT NULL" /tmp/pr-$PR.diff
# New env vars (might be missing in prod)
grep "^+" /tmp/pr-$PR.diff | grep -oE "process\.env\.[A-Z_]+" | sort -u
```

## Review Checklist (30+ items)

```markdown
### Scope
- [ ] PR title accurately describes the change
- [ ] Linked ticket exists and matches scope
- [ ] No unrelated changes

### Blast Radius
- [ ] All files importing changed modules identified
- [ ] DB migrations are reversible
- [ ] New env vars documented

### Security
- [ ] No hardcoded secrets
- [ ] SQL uses parameterized inputs
- [ ] Auth checks on all new endpoints
- [ ] No XSS vectors
- [ ] New deps checked for CVEs

### Tests
- [ ] New public functions have unit tests
- [ ] Error paths tested
- [ ] No tests deleted without reason

### Breaking Changes
- [ ] No API endpoints removed without deprecation
- [ ] No DB columns removed without two-phase migration
- [ ] Backward-compatible for external consumers

### Performance
- [ ] No N+1 query patterns
- [ ] DB indexes for new query patterns
- [ ] Async operations correctly awaited
```

## Output Format

```
## PR Review: [PR Title] (#NUMBER)

Blast Radius: HIGH — changes lib/auth used by 5 services
Security: 1 finding (medium severity)
Tests: Coverage delta +2%
Breaking Changes: None detected

--- MUST FIX (Blocking) ---
1. SQL Injection risk in src/db/users.ts:42

--- SHOULD FIX (Non-blocking) ---
2. Missing auth check on POST /api/admin/reset

--- SUGGESTIONS ---
3. N+1 pattern in src/services/reports.ts:88
```
