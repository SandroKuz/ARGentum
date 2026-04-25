---
name: "dependency-auditor"
description: "Use when the user asks about npm vulnerabilities, dependency security, license compliance, outdated packages, or supply chain risk. Scans package.json and lock files."
---

# Dependency Auditor

**Tier:** POWERFUL
**Category:** Engineering
**Domain:** Dependency Management & Security

## Overview

Comprehensive toolkit for auditing dependencies: vulnerabilities, license compliance, outdated packages, and supply chain risk. Supports JavaScript/Node.js, Python, Go, and more.

## Quick Start

```bash
# npm built-in audit
npm audit --audit-level=high

# Check outdated
npm outdated

# License check (requires license-checker)
npx license-checker --summary --excludePrivatePackages

# Find unused dependencies
npx depcheck .
```

## Vulnerability Triage

Priority order:
1. **Critical/High** — fix immediately, block merge
2. **Moderate** — fix within sprint
3. **Low** — fix in next cleanup cycle

```bash
# Fix automatically where possible
npm audit fix

# Force fix (may have breaking changes — test first)
npm audit fix --force

# View full vulnerability detail
npm audit --json | jq '.vulnerabilities | to_entries[] | select(.value.severity == "high")'
```

## License Compliance

Risk levels for an MIT-licensed project:
- Safe: MIT, ISC, BSD-2-Clause, BSD-3-Clause, Apache-2.0
- Review: LGPL (can link, but distributing modified versions has obligations)
- Block: GPL, AGPL (copyleft contamination risk)
- Flag: Unknown, UNLICENSED

```bash
# Find non-permissive licenses
npx license-checker --onlyAllow 'MIT;ISC;BSD-2-Clause;BSD-3-Clause;Apache-2.0;CC0-1.0;0BSD'
```

## Outdated Dependency Strategy

```bash
# See what's outdated
npm outdated

# Update patch versions (safe)
npm update

# Interactive major version upgrade
npx npm-check-updates -i
```

Upgrade order:
1. Patch updates → safe, apply immediately
2. Minor updates → usually safe, test and apply
3. Major updates → breaking changes possible, plan and test thoroughly

## Supply Chain Red Flags

- Package with no license
- Package with very few downloads but critical position in dep tree
- Package that recently changed maintainers
- Package with no public repository
- Packages with names similar to popular packages (typosquatting)

## ARGentum-Specific Checks

```bash
# Check JWT library is pinned and secure
npm list jsonwebtoken

# Verify bcrypt rounds config (not in deps, but in code)
grep -n "bcrypt\|rounds" server.ts

# Check helmet is current (security headers)
npm list helmet

# Check express-rate-limit is current
npm list express-rate-limit
```

## Output Format

Produce a report:
```
## Dependency Audit Report

### Security
- HIGH: 0 vulnerabilities
- MODERATE: 2 vulnerabilities (lodash-related, fix available)
- LOW: 1 vulnerability (acceptable, no fix available)

### License Compliance
- All dependencies: MIT/ISC/Apache — COMPLIANT

### Outdated (major versions behind)
- react 18 → 19 (breaking, plan migration)
- typescript 4 → 5 (breaking, plan migration)

### Unused Dependencies
- lodash — not found in imports (remove)
```
